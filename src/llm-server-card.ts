import { LitElement, html, css, TemplateResult, CSSResultGroup } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { cardStyles } from './styles';
import { CARD_NAME, CARD_VERSION, DEFAULT_REFRESH_INTERVAL } from './const';
import {
  LlmServerCardConfig,
  ServiceConfig,
  ServerConfig,
  DisplayOptions,
} from './card-config';
import { ServiceStatus } from './types';
import {
  getStatusIcon,
  getServiceIcon,
  isValidService,
  parseService,
  formatUptime,
  getMetricColorClass,
  highlightLogLine,
  normalizeServers,
  servicesForServer,
  emptySparkdashSnapshot,
  parseSparkdashSnapshot,
  parseSparkdashLaunchers,
  sparkdashDiscoveredServices,
  sparkdashPerf,
  ServiceView,
  ServerView,
  SparkdashSnapshot,
} from './helpers';
import { translations, getLocale, formatMessage, TranslationMessages } from './translations';
// Ensure editor custom element is registered and bundled
import './llm-server-card-editor';

console.log(`[llm-server-card] v${CARD_VERSION}`);

declare global {
  interface HTMLElementEventMap {
    'config-changed': CustomEvent<{ config: LlmServerCardConfig }>;
  }
}

/**
 * Minimal Home Assistant types (avoid custom-card-helpers dependency issues)
 */
interface HassEntity {
  state: string;
  attributes: Record<string, unknown>;
}

interface HomeAssistant {
  states: Record<string, HassEntity>;
  localize: (key: string) => string;
  callService(domain: string, service: string, data?: Record<string, unknown>): Promise<void>;
  callWS(message: Record<string, unknown>): Promise<unknown>;
  translate: string;
  language: string;
  locale?: { language?: string };
}

interface LogFetchResponse {
  logs?: string | null;
  error?: string | null;
}

interface SparkdashApiResponse {
  ok?: boolean;
  status?: number | null;
  data?: unknown;
  error?: string | null;
}

@customElement(CARD_NAME)
export class LlmServerCard extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;
  @property({ type: String }) private _title?: string;
  @state() private _config?: LlmServerCardConfig;
  @state() private _refreshing = false;
  @state() private _toast?: { message: string; type: 'success' | 'error' };
  @state() private _lastUpdate = Date.now();
  @state() private _logModal?: {
    target: string;
    serviceName: string;
    logs?: string;
    error?: string;
    loading: boolean;
    filter: string;
    reversed: boolean;
    lines?: number;
    host?: string;
  };
  private _refreshInterval?: number;
  private _refreshIntervalMs = 0;
  private _pendingStatuses = new Map<string, { status: ServiceStatus; timer: number }>();
  private _expandedServices = new Map<string, boolean>();
  private _changedServices = new Set<string>();
  private _previousServiceStatuses = new Map<string, ServiceStatus>();
  private _logFetchSeq = 0;
  private _sparkdashSnapshots = new Map<string, SparkdashSnapshot>();
  private _sparkdashInFlight = false;
  private _sparkdashBootstrapped = false;
  private _sparkdashMissingWarned = false;

  private _onKeydown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this._logModal) {
      this._closeLogs();
    }
  };

  private get _messages(): TranslationMessages {
    const lang = getLocale(this.hass?.language ?? '');
    return translations[lang] ?? translations.en;
  }

  public static getConfigElement(): HTMLElement {
    return document.createElement('llm-server-card-editor') as HTMLElement;
  }

  public static getStubConfig(_hass?: HomeAssistant): Record<string, unknown> {
    return {
      type: `custom:${CARD_NAME}`,
      title: 'AI Server',
      server: {
        name: 'Inference Server',
      },
      services: [
        {
          name: 'vLLM',
          status_entity: 'sensor.vllm_status',
          start_service: 'shell_command.vllm_start',
          stop_service: 'shell_command.vllm_stop',
          restart_service: 'shell_command.vllm_restart',
        },
      ],
    };
  }

  public setConfig(config: LlmServerCardConfig): void {
    if (!config) {
      throw new Error('Invalid configuration');
    }
    if (!config.server && !config.servers) {
      throw new Error('Server or Servers configuration is required');
    }
    if (!config.services) {
      config = { ...config, services: [] };
    }
    if (!Array.isArray(config.services)) {
      throw new Error('Services array is required');
    }

    this._config = {
      ...config,
      options: {
        show_server_metrics: true,
        show_gpu: true,
        show_ram: true,
        show_temp: true,
        show_uptime: true,
        show_model: true,
        show_actions: true,
        show_performance: true,
        show_running: true,
        show_waiting: true,
        show_ttft: true,
        show_itl: true,
        show_tps: true,
        refresh_interval: DEFAULT_REFRESH_INTERVAL,
        compact: false,
        ...config.options,
      },
    };

    this._sparkdashBootstrapped = false;
    this._setupRefresh();
  }

  private _renderServerActions(server: ServerConfig) {
    if (!server.customActions?.length) return html``;
    return html`
      <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 16px 8px; border-bottom: 1px solid var(--divider-color, rgba(0,0,0,0.12));">
        <span style="font-size:0.7rem; color: var(--secondary-text-color, #757575); font-weight: 500; text-transform: uppercase; letter-spacing: 0.04em; flex-shrink: 0;">
          ${this._messages.action.custom}
        </span>
        ${server.customActions.map((action) =>
          html`<ha-icon-button
            .label="${action.name}"
            title="${action.name}"
            @click=${() => this._handleServerAction(action, server)}
            @click.stop
          >
            <ha-icon icon="${action.icon ?? 'mdi:console-line'}"></ha-icon>
          </ha-icon-button>`,
        )}
      </div>
    `;
  }

  private async _handleServerAction(action: { name: string; service: string }, server: ServerConfig): Promise<void> {
    if (!this.hass) return;
    const { domain, service: serviceName } = parseService(action.service);
    try {
      await this.hass.callService(domain, serviceName);
      this._showToast(
        formatMessage(this._messages, 'toast', 'action_executed', { name: action.name, service: server.name }),
        'success',
      );
    } catch (err) {
      console.error(`Failed to call ${action.service}:`, err);
      this._showToast(
        formatMessage(this._messages, 'toast', 'failed', { name: action.name }),
        'error',
      );
    }
  }

  public getCardSize(): number {
    if (!this._config) return 1;
    const servers = normalizeServers(this._config);
    return Math.max(3, this._effectiveServices().length + servers.length + 1);
  }

  /* ── SparkDash source ─────────────────────────────────── */

  private _sparkIds(): string[] {
    if (!this._config) return [];
    const ids = new Set<string>();
    for (const s of normalizeServers(this._config)) {
      if (s.sparkdash?.spark_id) ids.add(s.sparkdash.spark_id);
    }
    return [...ids];
  }

  private _sparkdashIntervalMs(): number {
    const raw = this._config?.options?.refresh_interval ?? DEFAULT_REFRESH_INTERVAL;
    const secs = raw > 0 ? Math.max(5, raw) : DEFAULT_REFRESH_INTERVAL;
    return secs * 1000;
  }

  private _isSnapshotFresh(snap: SparkdashSnapshot): boolean {
    return snap.fetchedAt > 0 && Date.now() - snap.fetchedAt <= 3 * this._sparkdashIntervalMs();
  }

  private async _callSparkdashApi(
    method: 'GET' | 'POST',
    path: string,
    body?: Record<string, unknown>,
  ): Promise<SparkdashApiResponse> {
    if (!this.hass) return { ok: false, error: 'Home Assistant not ready' };
    try {
      const res = await this.hass.callWS({
        type: 'call_service',
        domain: 'ai_server',
        service: 'sparkdash_api',
        service_data: { method, path, ...(body ? { body } : {}) },
        return_response: true,
      });
      const payload = (res as { response?: SparkdashApiResponse } | null)?.response;
      return payload ?? { ok: false, error: 'empty response' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!this._sparkdashMissingWarned && /unknown service|not found/i.test(msg)) {
        this._sparkdashMissingWarned = true;
        console.warn(
          '[llm-server-card] ai_server.sparkdash_api not found — update the ai_server integration',
        );
      }
      return { ok: false, error: msg };
    }
  }

  private async _pollSparkdash(forceLaunchers = false): Promise<void> {
    if (!this.hass) return;
    const ids = this._sparkIds();
    if (!ids.length || this._sparkdashInFlight) return;
    this._sparkdashInFlight = true;
    try {
      await Promise.all(
        ids.map(async (id) => {
          const prev = this._sparkdashSnapshots.get(id) ?? emptySparkdashSnapshot(id);
          const res = await this._callSparkdashApi('GET', `/api/sparks/${id}/metrics`);
          let next: SparkdashSnapshot;
          if (res.ok && res.data) {
            next = parseSparkdashSnapshot(id, res.data);
            next.launchers = prev.launchers;
            next.launcherStatuses = prev.launcherStatuses;
            next.launchersFetchedAt = prev.launchersFetchedAt;
          } else {
            // Keep last good snapshot so the UI can show stale data instead of
            // flickering; freshness check turns it into `unknown` after timeout.
            next = { ...prev, online: false, error: res.error ?? `HTTP ${res.status ?? '?'}` };
          }
          const needLaunchers =
            forceLaunchers ||
            next.launchers === undefined ||
            !next.launchersFetchedAt ||
            Date.now() - next.launchersFetchedAt > 15_000;
          if (needLaunchers) {
            // `?status=1` also returns the launcher running/stopped probe
            const lr = await this._callSparkdashApi(
              'GET',
              `/api/sparks/${id}/llm-launchers?status=1`,
            );
            if (lr.ok && lr.data) {
              const parsed = parseSparkdashLaunchers(lr.data);
              next = {
                ...next,
                launchers: parsed.launchers,
                launcherStatuses: parsed.statuses,
                launchersFetchedAt: Date.now(),
              };
            }
          }
          this._sparkdashSnapshots.set(id, next);
        }),
      );
    } finally {
      this._sparkdashInFlight = false;
    }
    this.requestUpdate();
  }

  private _serverOf(service: ServiceConfig): ServerConfig | undefined {
    if (!this._config) return undefined;
    const servers = normalizeServers(this._config);
    return servers[service.server_index ?? 0] ?? servers[0];
  }

  private _isSparkdashService(service: ServiceConfig): boolean {
    const server = this._serverOf(service);
    return (
      !!server?.sparkdash &&
      (service.sparkdash_port !== undefined || service.sparkdash_launcher !== undefined)
    );
  }

  /** Configured services + services discovered from SparkDash (`discover: true`). */
  private _effectiveServices(): ServiceConfig[] {
    if (!this._config) return [];
    const servers = normalizeServers(this._config);
    const explicit = this._config.services ?? [];
    const out = [...explicit];
    const usedNames = new Set(explicit.map((s) => s.name));
    servers.forEach((server, i) => {
      const sd = server.sparkdash;
      if (!sd?.discover || !sd.spark_id) return;
      const snap = this._sparkdashSnapshots.get(sd.spark_id);
      if (!snap || !snap.online || !this._isSnapshotFresh(snap)) return;
      out.push(...sparkdashDiscoveredServices(i, snap, explicit, usedNames));
    });
    return out;
  }

  private _serverMetricsView(server: ServerConfig): ServerView {
    const out: ServerView = {};
    if (server.sparkdash) {
      const snap = this._sparkdashSnapshots.get(server.sparkdash.spark_id);
      if (!snap || !snap.online || !this._isSnapshotFresh(snap)) return out;
      if (snap.gpu?.usage !== undefined) out.gpu = snap.gpu.usage;
      if (snap.gpu?.temperature !== undefined) out.temp = snap.gpu.temperature;
      if (snap.gpu?.vramUsed !== undefined) out.gpuMemUsed = snap.gpu.vramUsed;
      if (snap.gpu?.vramTotal !== undefined) out.gpuMemTotal = snap.gpu.vramTotal;
      if (snap.ram?.used !== undefined && snap.ram?.total) {
        out.ram = (snap.ram.used / snap.ram.total) * 100;
      }
      return out;
    }
    const metrics = server.metrics;
    if (!metrics || !this.hass) return out;
    if (metrics.gpu_entity) {
      const entity = this.hass.states[metrics.gpu_entity];
      if (entity) out.gpu = parseFloat(entity.state) || 0;
    }
    if (metrics.memory_entity) {
      const entity = this.hass.states[metrics.memory_entity];
      if (entity) out.ram = parseFloat(entity.state) || 0;
    }
    if (metrics.temperature_entity) {
      const entity = this.hass.states[metrics.temperature_entity];
      if (entity) out.temp = parseFloat(entity.state) || 0;
    }
    return out;
  }

  private _entityServiceStatus(service: ServiceConfig): ServiceStatus {
    if (!service.metrics_entity || !this.hass) return 'unknown';
    const entity = this.hass.states[service.metrics_entity];
    if (!entity) return 'unknown';
    const statusAttr = (entity.attributes?.status as string | undefined)?.toLowerCase();
    if (statusAttr === 'healthy') return 'running';
    if (statusAttr === 'stopped') return 'stopped';
    if (statusAttr === 'starting') return 'starting';
    if (statusAttr === 'unhealthy') return 'restarting';
    return 'unknown';
  }

  private _entityPerf(service: ServiceConfig) {
    if (!service.metrics_entity || !this.hass) return undefined;
    const entity = this.hass.states[service.metrics_entity];
    if (!entity || entity.state === 'unavailable' || entity.state === 'unknown') {
      return undefined;
    }
    const attrs = entity.attributes;
    return {
      running: Number(attrs.running) || 0,
      waiting: Number(attrs.waiting) || 0,
      ttft: Number(attrs.ttft) || 0,
      itl: Number(attrs.itl) || 0,
      tps: Number(attrs.tps) || 0,
    };
  }

  /** Compute the view without applying optimistic pending statuses. */
  private _computeServiceView(service: ServiceConfig): ServiceView {
    if (this._isSparkdashService(service)) {
      const server = this._serverOf(service)!;
      const snap = this._sparkdashSnapshots.get(server.sparkdash!.spark_id);
      if (!snap || !snap.online || !this._isSnapshotFresh(snap)) {
        return { status: 'unknown', sparkdash: true };
      }
      // Launcher-only service (no LLM port): status comes from SparkDash's
      // launcher probe (`?status=1`).
      if (service.sparkdash_port === undefined) {
        const state = service.sparkdash_launcher
          ? snap.launcherStatuses?.[service.sparkdash_launcher]
          : undefined;
        return {
          status: state === 'running' ? 'running' : state === 'stopped' ? 'stopped' : 'unknown',
          sparkdash: true,
        };
      }
      const llm = snap.llms[service.sparkdash_port];
      if (!llm) {
        // No LLM entry for this port: SparkDash only reports ports when LLM
        // monitoring is enabled for the unit (worker sparks usually have it
        // off), so an absent entry there means "unknown", not "stopped".
        return { status: snap.llmMonitoring ? 'stopped' : 'unknown', sparkdash: true };
      }
      const running = llm.available === true;
      return {
        status: running ? 'running' : 'stopped',
        model: llm?.modelId || llm?.models?.[0] || undefined,
        perf: running ? sparkdashPerf(llm) : undefined,
        sparkdash: true,
      };
    }
    const uptimeRaw = service.metrics_entity
      ? this.hass?.states[service.metrics_entity]?.attributes?.uptime
      : undefined;
    return {
      status: this._entityServiceStatus(service),
      model: service.metrics_entity
        ? (this.hass?.states[service.metrics_entity]?.attributes?.model as string | undefined)
        : undefined,
      perf: this._entityPerf(service),
      uptime: uptimeRaw !== undefined && uptimeRaw !== null ? String(uptimeRaw) : undefined,
      sparkdash: false,
    };
  }

  private _serviceView(service: ServiceConfig): ServiceView {
    const view = this._computeServiceView(service);
    const pending = this._pendingStatuses.get(service.name);
    if (!pending) return view;
    const confirmed =
      ((pending.status === 'starting' || pending.status === 'restarting') &&
        (view.status === 'running' || view.status === 'starting')) ||
      (pending.status === 'stopped' &&
        (view.status === 'stopped' || view.status === 'restarting'));
    if (confirmed) {
      this._clearPendingStatus(service.name);
      return view;
    }
    return { ...view, status: pending.status };
  }

  protected render(): TemplateResult {
    if (!this._config || !this.hass) {
      return html``;
    }

    const { options } = this._config;
    const servers = normalizeServers(this._config);
    const multiServer = servers.length > 1;

    // Phase 1: server headers + metrics + actions (top)
    const serverBars: TemplateResult[] = servers.map((server, i) => html`
      ${multiServer ? this._renderServerSectionHeader(server) : ''}
      ${(server.metrics || server.sparkdash) && options!.show_server_metrics !== false
        ? this._renderServerMetrics(server, options!)
        : ''}
      ${this._renderServerActions(server)}
    `);

    // Phase 2: services grouped by server (below).
    // Running services float to the top of the card globally: order all
    // services across servers (running first), then re-group contiguously
    // per server so section headers still appear.
    const effectiveServices = this._effectiveServices();
    const flat = servers.flatMap((server, i) =>
      servicesForServer(effectiveServices, i, servers.length).map((s) => ({
        server,
        service: s,
        rank: this._serviceView(s).status === 'running' ? 0 : 1,
      })),
    );
    flat.sort((a, b) => a.rank - b.rank);

    const serviceSections: TemplateResult[] = [];
    for (let i = 0; i < flat.length; ) {
      const server = flat[i].server;
      let j = i;
      while (j < flat.length && flat[j].server === server) j++;
      const svcs = flat.slice(i, j).map((e) => e.service);
      serviceSections.push(html`
        ${multiServer ? this._renderServerSectionHeader(server) : ''}
        ${this._renderServices(svcs, options!)}
      `);
      i = j;
    }

    return html`
      <ha-card>
        ${multiServer
          ? this._renderMultiHeader(servers, options!)
          : this._renderHeader(servers[0], options!)}
        ${serverBars}
        ${serviceSections}
        ${this._toast ? this._renderToast() : ''}
      </ha-card>
      ${this._logModal ? this._renderLogModal() : ''}
    `;
  }

  private _renderServerMetric(
    icon: string,
    label: string,
    value: string,
    fillPct: number,
    colorClass: string,
  ) {
    return html`
      <div class="server-metric-item">
        <div class="server-metric-header">
          <span class="server-metric-icon">
            <ha-icon icon="${icon}"></ha-icon>
          </span>
          <span class="server-metric-label">${label}</span>
          <span class="server-metric-value ${colorClass}">${value}</span>
        </div>
        <div class="server-metric-track">
          <div class="server-metric-fill ${colorClass}" style="width: ${fillPct}%"></div>
        </div>
      </div>
    `;
  }

  private _renderServerMetrics(server: ServerConfig, options: DisplayOptions) {
    const view = this._serverMetricsView(server);
    const items: TemplateResult[] = [];

    if (options.show_gpu !== false && view.gpu !== undefined) {
      const val = view.gpu;
      const cls = getMetricColorClass(val);
      items.push(
        this._renderServerMetric(
          'mdi:chip',
          this._messages.metric.gpu,
          `${Math.round(val)}%`,
          Math.min(100, val),
          cls,
        ),
      );
    }

    if (options.show_ram !== false && view.ram !== undefined) {
      const val = view.ram;
      const cls = getMetricColorClass(val);
      items.push(
        this._renderServerMetric(
          'mdi:memory',
          this._messages.metric.ram,
          `${Math.round(val)}%`,
          Math.min(100, val),
          cls,
        ),
      );
    }

    if (options.show_temp !== false && view.temp !== undefined) {
      const temp = view.temp;
      const pct = Math.min(100, (temp / 100) * 100);
      const cls = getMetricColorClass(pct);
      items.push(
        this._renderServerMetric(
          'mdi:thermometer',
          this._messages.metric.temp,
          `${Math.round(temp)}°C`,
          pct,
          cls,
        ),
      );
    }

    if (items.length === 0) return html``;

    return html`<div class="server-metrics-grid">${items}</div>`;
  }

  private _renderHeader(server: ServerConfig, options: DisplayOptions) {
    return html`
      <div class="card-header">
        <div class="header-title">
          <ha-icon icon="mdi:server"></ha-icon>
          <span>${server.name}</span>
        </div>
        <div class="header-meta">
          ${server.ip ? html`<span>${server.ip}</span>` : ''}
          <span class="header-time" title="${new Date(this._lastUpdate).toLocaleTimeString()}"
            >${this._formatTimeAgo()}</span
          >
          <button
            class="refresh-btn ${this._refreshing ? 'spinning' : ''}"
            @click=${() => this._handleRefresh(true)}
            title="${this._messages.card.refresh}"
          >
            <ha-icon icon="mdi:refresh"></ha-icon>
          </button>
        </div>
      </div>
    `;
  }

  private _renderMultiHeader(servers: ServerConfig[], _options: DisplayOptions) {
    const title = this._config?.title || this._messages.card.title_default || 'AI Servers';
    return html`
      <div class="card-header">
        <div class="header-title">
          <ha-icon icon="mdi:server-network"></ha-icon>
          <span>${title}</span>
        </div>
        <div class="header-meta">
          <span class="header-time" title="${new Date(this._lastUpdate).toLocaleTimeString()}"
            >${this._formatTimeAgo()}</span
          >
          <button
            class="refresh-btn ${this._refreshing ? 'spinning' : ''}"
            @click=${() => this._handleRefresh(true)}
            title="${this._messages.card.refresh}"
          >
            <ha-icon icon="mdi:refresh"></ha-icon>
          </button>
        </div>
      </div>
    `;
  }

  private _renderServerSectionHeader(server: ServerConfig) {
    return html`
      <div class="server-section-header">
        <span>${server.name}</span>
        ${server.ip ? html`<span class="server-ip">${server.ip}</span>` : ''}
      </div>
    `;
  }

  private _formatTimeAgo(): string {
    const diff = Math.floor((Date.now() - this._lastUpdate) / 1000);
    if (diff < 5) return this._messages.card.now;
    if (diff < 60) return formatMessage(this._messages, 'card', 'seconds_ago', { n: String(diff) });
    return formatMessage(this._messages, 'card', 'minutes_ago', {
      n: String(Math.floor(diff / 60)),
    });
  }

  private _isServiceExpanded(serviceName: string, compact: boolean): boolean {
    return this._expandedServices.get(serviceName) ?? !compact;
  }

  private _toggleService(serviceName: string): void {
    const current = this._expandedServices.get(serviceName);
    this._expandedServices.set(serviceName, current === undefined ? false : !current);
    this.requestUpdate();
  }

  private _renderServices(services: ServiceConfig[], options: DisplayOptions) {
    if (!services.length) {
      return html`
        <div class="empty-state">
          <ha-icon icon="mdi:alert-circle" style="font-size: 2rem;"></ha-icon>
          <p>${this._messages.card.empty}</p>
        </div>
      `;
    }

    // Running services first (stable sort keeps relative order for ties)
    const ordered = services
      .map((s) => ({ s, rank: this._serviceView(s).status === 'running' ? 0 : 1 }))
      .sort((a, b) => a.rank - b.rank)
      .map(({ s }) => s);

    return html`
      <div class="services-grid ${classMap({ compact: !!options.compact })}">
        ${ordered.map((service) => this._renderServiceCard(service, options))}
      </div>
    `;
  }

  private _renderServiceCard(service: ServiceConfig, options: DisplayOptions) {
    const view = this._serviceView(service);
    const status = view.status;
    const icon = service.icon || getServiceIcon(service.name);
    const model = options.show_model !== false ? view.model : undefined;
    const expanded = this._isServiceExpanded(service.name, !!options.compact);

    return html`
      <div class="service-card" style="--service-color: ${service.color || 'var(--primary-color)'}">
        <div class="service-header" @click=${() => this._toggleService(service.name)}>
          <div class="service-title">
            <div class="service-icon-circle">
              <ha-icon icon="${icon}"></ha-icon>
            </div>
            <div>
              <div class="service-name">${service.name}</div>
              ${model ? html`<div class="service-subtitle">${model}</div>` : ''}
            </div>
          </div>
          <div class="service-header-right">
            <div
              class="status-indicator ${status}${this._changedServices.has(service.name) ? ' flash' : ''}"
            >
              <span class="status-dot ${status}"></span>
              <span>${this._messages.status[status] ?? status}</span>
            </div>
            <ha-icon
              class="service-chevron ${expanded ? 'expanded' : ''}"
              icon="mdi:chevron-down"
            ></ha-icon>
          </div>
        </div>

        <div class="service-body ${expanded ? 'expanded' : ''}">
          <div class="service-body-inner">
            ${options.show_performance !== false ? this._renderPerformance(view) : ''}
            ${this._renderUptime(view, options)}
            ${options.show_actions !== false ? this._renderActions(service, view) : ''}
          </div>
        </div>
      </div>
    `;
  }

  private _renderPerformance(view: ServiceView) {
    if (view.status !== 'running' || !view.perf) return html``;

    const opts = this._config!.options!;
    const running = view.perf.running;
    const waiting = view.perf.waiting;
    const ttft = view.perf.ttft;
    const itl = view.perf.itl;
    const tps = view.perf.tps;

    const ttftPct = Math.min(100, (ttft / 8000) * 100);
    const ttftColor = getMetricColorClass(ttftPct);
    const itlPct = Math.min(100, (itl / 300) * 100);
    const itlColor = getMetricColorClass(itlPct);

    const items: TemplateResult[] = [];

    // Grid: Running / Waiting / tok/s
    if (opts.show_running !== false) {
      items.push(html`
        <div class="perf-info">
          <ha-icon icon="mdi:play-circle"></ha-icon>
          <span class="perf-label">${this._messages.perf.running}</span>
          <span class="perf-value">${running}</span>
        </div>
      `);
    }
    if (opts.show_waiting !== false) {
      items.push(html`
        <div class="perf-info ${waiting > 0 ? 'warning' : ''}">
          <ha-icon icon="mdi:clock-outline"></ha-icon>
          <span class="perf-label">${this._messages.perf.waiting}</span>
          <span class="perf-value">${waiting}</span>
        </div>
      `);
    }
    if (opts.show_tps !== false) {
      items.push(html`
        <div class="perf-info">
          <ha-icon icon="mdi:speedometer"></ha-icon>
          <span class="perf-label">${this._messages.perf.tps}</span>
          <span class="perf-value">${tps}</span>
        </div>
      `);
    }

    // Bars: TTFT / ITL
    if (opts.show_ttft !== false) {
      items.push(html`
        <div class="metric-row">
          <div class="metric-header">
            <span class="metric-icon-wrap">
              <ha-icon icon="mdi:lightning-bolt"></ha-icon>
            </span>
            <span class="metric-label">${this._messages.perf.ttft}</span>
            <span class="metric-value ${ttftColor}">${Math.round(ttft)}ms</span>
          </div>
          <div class="metric-track">
            <div class="metric-fill ${ttftColor}" style="width: ${ttftPct}%"></div>
          </div>
        </div>
      `);
    }
    if (opts.show_itl !== false) {
      items.push(html`
        <div class="metric-row">
          <div class="metric-header">
            <span class="metric-icon-wrap">
              <ha-icon icon="mdi:speedometer-slow"></ha-icon>
            </span>
            <span class="metric-label">${this._messages.perf.itl}</span>
            <span class="metric-value ${itlColor}">${Math.round(itl)}ms</span>
          </div>
          <div class="metric-track">
            <div class="metric-fill ${itlColor}" style="width: ${itlPct}%"></div>
          </div>
        </div>
      `);
    }

    if (items.length === 0) return html``;

    return html`<div class="perf-section"><div class="perf-grid">${items}</div></div>`;
  }

  private _renderUptime(view: ServiceView, options: DisplayOptions): TemplateResult {
    if (options.show_uptime === false) return html``;

    const uptimeVal = view.uptime;
    if (!uptimeVal) return html``;

    const displayUptime = () => {
      const secs = Number(uptimeVal);
      if (!isNaN(secs) && secs > 0) return formatUptime(secs);
      return uptimeVal;
    };
    return html`<div class="service-uptime">
      <ha-icon icon="mdi:clock-outline"></ha-icon>
      <span>${displayUptime()}</span>
    </div>`;
  }

  private _renderActions(service: ServiceConfig, view: ServiceView) {
    const status = view.status;
    const actions: TemplateResult[] = [];

    if (view.sparkdash) {
      // SparkDash mode: Start/Stop drive the model launcher. No restart
      // endpoint exists upstream — the button is not offered.
      const launcher = service.sparkdash_launcher;
      if (launcher) {
        actions.push(
          this._renderActionButton(
            this._messages.action.start,
            'mdi:play',
            status === 'running' || status === 'starting' || status === 'restarting',
            () => this._handleSparkdashAction(service, 'start'),
          ),
          this._renderActionButton(
            this._messages.action.stop,
            'mdi:stop',
            status === 'stopped',
            () => this._handleSparkdashAction(service, 'stop'),
          ),
        );
      } else {
        const hint = 'SparkDash: set sparkdash_launcher to enable Start/Stop';
        actions.push(
          this._renderActionButton(this._messages.action.start, 'mdi:play', true, () => {}, hint),
          this._renderActionButton(this._messages.action.stop, 'mdi:stop', true, () => {}, hint),
        );
      }
    } else {
      if (service.start_service) {
        actions.push(
          this._renderActionButton(
            this._messages.action.start,
            'mdi:play',
            status === 'running' || status === 'starting' || status === 'restarting',
            () => this._handleAction(this._messages.action.start, service.start_service!, service),
          ),
        );
      }
      if (service.stop_service) {
        actions.push(
          this._renderActionButton(
            this._messages.action.stop,
            'mdi:stop',
            status === 'stopped',
            () => this._handleAction(this._messages.action.stop, service.stop_service!, service),
          ),
        );
      }
      if (service.restart_service) {
        actions.push(
          this._renderActionButton(
            this._messages.action.restart,
            'mdi:restart',
            false,
            () => this._handleAction(this._messages.action.restart, service.restart_service!, service),
          ),
        );
      }
    }
    if (service.logs_target) {
      actions.push(
        html`
          <ha-icon-button
            .label="${this._messages.action.logs}"
            title="${this._messages.action.logs}"
            @click=${() => this._openLogs(service)}
            @click.stop
          >
            <ha-icon icon="mdi:text-box"></ha-icon>
          </ha-icon-button>
        `,
      );
    }
    if (actions.length === 0) return html``;

    return html`<div class="service-actions">${actions}</div>`;
  }

  private _renderActionButton(
    label: string,
    icon: string,
    disabled: boolean,
    onClick: () => void,
    title?: string,
  ) {
    return html`
      <ha-icon-button
        .label="${label}"
        .disabled=${disabled}
        title="${title ?? label}"
        @click=${() => onClick()}
        @click.stop
      >
        <ha-icon icon="${icon}"></ha-icon>
      </ha-icon-button>
    `;
  }

  private _getServiceStatus(service: ServiceConfig): ServiceStatus {
    return this._serviceView(service).status;
  }

  private _setPendingStatus(
    serviceName: string,
    status: ServiceStatus,
    timeoutMs = 10000,
  ): void {
    this._clearPendingStatus(serviceName);
    const timer = window.setTimeout(() => {
      this._clearPendingStatus(serviceName);
      this.requestUpdate();
    }, timeoutMs);
    this._pendingStatuses.set(serviceName, { status, timer });
    this.requestUpdate();
  }

  private _clearPendingStatus(serviceName: string): void {
    const pending = this._pendingStatuses.get(serviceName);
    if (pending) {
      clearTimeout(pending.timer);
      this._pendingStatuses.delete(serviceName);
    }
  }

  private async _handleAction(
    action: string,
    service: string,
    serviceConfig: ServiceConfig,
  ): Promise<void> {
    if (!this.hass || !isValidService(service)) return;
    const { domain, service: serviceName } = parseService(service);

    // Set optimistic status for known actions
    let pendingStatus: ServiceStatus | undefined;
    if (action === 'Start') pendingStatus = 'starting';
    else if (action === 'Stop') pendingStatus = 'stopped';
    else if (action === 'Restart') pendingStatus = 'restarting';

    if (pendingStatus) this._setPendingStatus(serviceConfig.name, pendingStatus);

    try {
      await this.hass.callService(domain, serviceName);
      this._showToast(
        formatMessage(this._messages, 'toast', 'action_executed', { name: action, service: serviceConfig.name }),
        'success',
      );
    } catch (err) {
      console.error(`Failed to call ${service}:`, err);
      this._clearPendingStatus(serviceConfig.name);
      this._showToast(
        formatMessage(this._messages, 'toast', 'failed', { name: serviceConfig.name }),
        'error',
      );
    }
  }

  private async _handleSparkdashAction(
    serviceConfig: ServiceConfig,
    action: 'start' | 'stop',
  ): Promise<void> {
    if (!this.hass) return;
    const server = this._serverOf(serviceConfig);
    const sparkId = server?.sparkdash?.spark_id;
    const launcher = serviceConfig.sparkdash_launcher;
    if (!sparkId || !launcher) return;
    const label = action === 'start' ? this._messages.action.start : this._messages.action.stop;
    this._setPendingStatus(
      serviceConfig.name,
      action === 'start' ? 'starting' : 'stopped',
      action === 'start' ? 15 * 60 * 1000 : 60 * 1000,
    );
    try {
      const res = await this._callSparkdashApi(
        'POST',
        `/api/sparks/${sparkId}/llm-launchers/${launcher}/${action}`,
      );
      if (!res.ok) throw new Error(res.error ?? `HTTP ${res.status ?? '?'}`);
      this._showToast(
        formatMessage(this._messages, 'toast', 'action_executed', {
          name: label,
          service: serviceConfig.name,
        }),
        'success',
      );
      void this._pollSparkdash(true);
    } catch (err) {
      console.error(`SparkDash ${action} failed for ${serviceConfig.name}:`, err);
      this._clearPendingStatus(serviceConfig.name);
      this._showToast(
        formatMessage(this._messages, 'toast', 'failed', { name: serviceConfig.name }),
        'error',
      );
    }
  }

  /* ── Log viewer ─────────────────────────────────── */

  private _openLogs(service: ServiceConfig): void {
    if (!service.logs_target) return;
    // Host/IP of the server this service belongs to (for multi-Spark log fetching)
    const servers = normalizeServers(this._config!);
    const server = servers[service.server_index ?? 0] ?? servers[0];
    const host = server?.ip;
    // Clamp to the range enforced by the ai_server service schema (1-1000);
    // out-of-range/undefined → omit, the service falls back to its default (200).
    const rawLines = service.logs_lines;
    const lines =
      rawLines !== undefined && rawLines >= 1 && rawLines <= 1000
        ? Math.round(rawLines)
        : undefined;
    this._logModal = {
      target: service.logs_target,
      serviceName: service.name,
      loading: true,
      filter: '',
      reversed: true, // newest lines first by default
      lines,
      ...(host ? { host } : {}),
    };
    this.requestUpdate();
    void this._fetchLogs();
  }

  private async _fetchLogs(): Promise<void> {
    const modal = this._logModal;
    if (!modal || !this.hass) return;
    const seq = ++this._logFetchSeq;

    try {
      const res = await this.hass.callWS({
        type: 'call_service',
        domain: 'ai_server',
        service: 'get_logs',
        service_data: {
          target: modal.target,
          ...(modal.lines !== undefined ? { lines: modal.lines } : {}),
          ...(modal.host ? { host: modal.host } : {}),
        },
        return_response: true,
      });
      if (seq !== this._logFetchSeq || !this._logModal) return;

      const payload = (res as { response?: LogFetchResponse } | null)?.response;
      const logs = payload?.logs?.trim() ? payload.logs : undefined;
      const remoteError = payload?.error?.trim() ? payload.error : undefined;

      this._logModal = {
        ...this._logModal,
        loading: false,
        logs,
        error: remoteError ?? (logs ? undefined : this._messages.log_modal.empty),
      };
    } catch (err) {
      if (seq !== this._logFetchSeq || !this._logModal) return;
      console.error('Failed to fetch logs:', err);
      const msg = err instanceof Error ? err.message : String(err);
      const error =
        /unknown command|not found|unknown service/i.test(msg)
          ? formatMessage(this._messages, 'log_modal', 'not_installed')
          : msg;
      this._logModal = { ...this._logModal, loading: false, logs: undefined, error };
    }
    this._resetLogScroll();
    this.requestUpdate();
  }

  private _setLogFilter(value: string): void {
    const m = this._logModal;
    if (!m) return;
    this._logModal = { ...m, filter: value };
    this._resetLogScroll();
  }

  private _toggleLogReverse(): void {
    const m = this._logModal;
    if (!m) return;
    this._logModal = { ...m, reversed: !m.reversed };
    this._resetLogScroll();
  }

  private _resetLogScroll(): void {
    void this.updateComplete.then(() => {
      this.shadowRoot?.querySelector<HTMLElement>('.log-scroll')?.scrollTo({ top: 0 });
    });
  }

  /** Split logs into lines, apply the client-side filter and optional reversal. */
  private _logLines(logs: string): { shown: string[]; total: number; filtered: boolean } {
    const filter = (this._logModal?.filter ?? '').trim().toLowerCase();
    const all = logs.split('\n');
    const lines = filter ? all.filter((l) => l.toLowerCase().includes(filter)) : all;
    return {
      shown: this._logModal?.reversed ? lines.slice().reverse() : lines,
      total: all.length,
      filtered: filter !== '',
    };
  }

  private _closeLogs(): void {
    this._logFetchSeq++;
    this._logModal = undefined;
    this.requestUpdate();
  }

  private _renderLogModal(): TemplateResult {
    const m = this._logModal!;
    const mts = this._messages.log_modal;
    const lines = m.logs ? this._logLines(m.logs) : undefined;
    const canView = !!m.logs && !m.loading;
    return html`
      <div
        class="log-modal"
        @click=${(e: Event) => {
          if (e.target === e.currentTarget) this._closeLogs();
        }}
      >
        <div class="log-modal-box">
          <div class="log-modal-header">
            <div class="log-modal-title">
              <ha-icon icon="mdi:console-line"></ha-icon>
              <span
                >${formatMessage(this._messages, 'log_modal', 'title', {
                  name: m.serviceName,
                })}</span
              >
            </div>
            <div class="log-modal-actions">
              <button
                class="log-modal-btn"
                ?disabled=${m.loading}
                @click=${() => this._fetchLogs()}
              >
                <ha-icon icon="mdi:refresh" class=${classMap({ spinning: m.loading })}></ha-icon>
                <span>${mts.refresh}</span>
              </button>
              <button class="log-modal-btn" @click=${() => this._closeLogs()}>
                <ha-icon icon="mdi:close"></ha-icon>
                <span>${mts.close}</span>
              </button>
            </div>
          </div>
          <div class="log-modal-toolbar">
            <div class="log-filter-wrap">
              <ha-icon icon="mdi:magnify"></ha-icon>
              <input
                class="log-filter"
                type="text"
                placeholder=${mts.filter_placeholder}
                value=${m.filter}
                ?disabled=${!canView}
                @input=${(e: Event) =>
                  this._setLogFilter((e.target as HTMLInputElement).value)}
              />
              ${m.filter
                ? html`<button class="log-filter-clear" @click=${() => this._setLogFilter('')}
                    ><ha-icon icon="mdi:close-circle"></ha-icon></button>`
                : ''}
            </div>
            <div class="log-modal-tools">
              ${canView && lines
                ? html`<span class="log-count"
                    >${lines.filtered
                      ? `${lines.shown.length}/${lines.total}`
                      : lines.total}</span
                  >`
                : ''}
              <button
                class="log-modal-btn"
                ?active=${m.reversed}
                ?disabled=${!canView}
                title=${m.reversed ? mts.oldest_first : mts.newest_first}
                @click=${() => this._toggleLogReverse()}
              >
                <ha-icon icon="mdi:swap-vertical"></ha-icon>
                <span>${m.reversed ? mts.oldest_first : mts.newest_first}</span>
              </button>
            </div>
          </div>
          <div class="log-modal-body">
            ${m.error && m.logs
              ? html`<div class="log-modal-error-banner">
                  <ha-icon icon="mdi:alert-circle"></ha-icon>
                  <span>${m.error}</span>
                </div>`
              : ''}
            <div class="log-scroll">
              ${m.loading
                ? html`<div class="log-modal-loading">
                    <div class="loading-spinner"></div>
                    <span>${mts.loading}</span>
                  </div>`
                : m.logs && lines
                  ? lines.shown.length
                    ? html`<pre class="log-modal-content"
                          >${lines.shown.map((line) => [highlightLogLine(line), '\n'])}</pre
                        >`
                    : html`<div class="log-modal-empty">
                        <ha-icon icon="mdi:magnify-scope-remove"></ha-icon>
                        <span>${mts.no_matches}</span>
                      </div>`
                  : html`<div class="log-modal-empty">
                      <ha-icon icon="mdi:file-cancel-outline"></ha-icon>
                      <span>${m.error ?? mts.empty}</span>
                    </div>`}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private _showToast(message: string, type: 'success' | 'error'): void {
    this._toast = { message, type };
    setTimeout(() => {
      this._toast = undefined;
    }, 3000);
  }

  private _renderToast(): TemplateResult {
    return html`
      <div class="card-toast ${this._toast!.type}">
        <ha-icon
          icon="${this._toast!.type === 'success' ? 'mdi:check-circle' : 'mdi:alert-circle'}"
        ></ha-icon>
        <span>${this._toast!.message}</span>
      </div>
    `;
  }

  private async _handleRefresh(forceLaunchers = false): Promise<void> {
    this._refreshing = true;
    this.requestUpdate();
    await Promise.all([
      this._pollSparkdash(forceLaunchers),
      new Promise((resolve) => setTimeout(resolve, 500)),
    ]);
    this._refreshing = false;
    this._lastUpdate = Date.now();
    this.requestUpdate();
  }

  private _setupRefresh(): void {
    const rawInterval = this._config?.options?.refresh_interval ?? DEFAULT_REFRESH_INTERVAL;
    // SparkDash mode: never poll faster than 5 s (each poll is an HA-side HTTP call)
    const interval =
      rawInterval > 0 && this._sparkIds().length > 0
        ? Math.max(5, rawInterval)
        : rawInterval;
    // Only rebuild the timer when the interval actually changes — HA re-renders
    // the card on every state update, which would otherwise reset the timer
    // endlessly.
    if (interval === this._refreshIntervalMs) return;
    if (this._refreshInterval) {
      clearInterval(this._refreshInterval);
      this._refreshInterval = undefined;
    }
    this._refreshIntervalMs = interval;
    if (interval > 0) {
      this._refreshInterval = window.setInterval(() => {
        void this._handleRefresh();
      }, interval * 1000);
    }
  }

  protected updated(): void {
    // Detect status changes for flash animation
    if (this._config && this.hass) {
      const changed = new Set<string>();
      for (const service of this._effectiveServices()) {
        const currentStatus = this._getServiceStatus(service);
        const prevStatus = this._previousServiceStatuses.get(service.name);
        if (prevStatus !== undefined && prevStatus !== currentStatus) {
          changed.add(service.name);
        }
        this._previousServiceStatuses.set(service.name, currentStatus);
      }
      this._changedServices = changed;
    }
    if (this._config) {
      this._setupRefresh();
      // First data fetch as soon as hass is available (don't wait one interval)
      if (this.hass && !this._sparkdashBootstrapped && this._sparkIds().length > 0) {
        this._sparkdashBootstrapped = true;
        void this._pollSparkdash(true);
      }
    }
  }

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this._onKeydown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this._onKeydown);
    if (this._refreshInterval) {
      clearInterval(this._refreshInterval);
      this._refreshInterval = undefined;
    }
    this._refreshIntervalMs = 0;
    for (const [name] of this._pendingStatuses) {
      this._clearPendingStatus(name);
    }
  }

  static get styles(): CSSResultGroup {
    return [
      cardStyles,
      css`
        /* === Overrides & card-specific === */
        .metric-detail {
          font-size: 0.7rem;
          color: var(--secondary-text-color, #757575);
          text-align: right;
          margin-top: -2px;
        }

        .metric-value-row {
          flex-direction: row;
          align-items: center;
          gap: 8px;
        }

        /* === Action buttons === */
        .service-actions ha-icon-button {
          --mdc-icon-button-size: 36px;
          color: var(--secondary-text-color, #757575);
        }

        .service-actions ha-icon-button ha-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 20px;
          height: 20px;
        }

        .service-actions ha-icon-button:hover:not([disabled]) {
          color: var(--primary-color, #03a9f4);
        }

        .service-actions ha-icon-button[disabled] {
          opacity: 0.3;
          pointer-events: none;
        }

        /* === Toast === */
        .card-toast {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 16px;
          margin: 8px 12px;
          border-radius: 8px;
          font-size: 0.8rem;
          font-weight: 500;
          animation: toast-fade-in 0.3s ease-out;
        }

        .card-toast.success {
          background: color-mix(in srgb, #4caf50 12%, transparent);
          color: #4caf50;
        }

        .card-toast.success ha-icon {
          color: #4caf50;
        }

        .card-toast.error {
          background: color-mix(in srgb, #f44336 12%, transparent);
          color: #f44336;
        }

        .card-toast.error ha-icon {
          color: #f44336;
        }

        .card-toast ha-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 20px;
          height: 20px;
        }

        @keyframes toast-fade-in {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `,
    ];
  }
}

// Register card with Home Assistant
(window as unknown as Record<string, unknown[]>).customCards =
  (window as unknown as Record<string, unknown[]>).customCards || [];
(window as unknown as Record<string, unknown[]>).customCards.push({
  type: CARD_NAME,
  name: 'AI Server Card',
  description: 'Manage AI inference servers with status, metrics, and actions.',
  preview: true,
});
