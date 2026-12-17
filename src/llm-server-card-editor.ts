/**
 * AI Server Card Editor
 *
 * Pure HTMLElement (no Lit) — native DOM only.
 *
 * IMPORTANT: HA passes a frozen Proxy for `config`. DO NOT mutate it.
 * All handlers mutate `this._config` (our own mutable copy) then emit
 * `config-changed`. HA re-calls setConfig with a new frozen copy.
 */
import { EDITOR_NAME } from './const';
import {
  LlmServerCardConfig,
  ServiceConfig,
  ServerConfig,
  DisplayOptions,
  ServerMetrics,
} from './card-config';

declare global {
  interface HTMLElementEventMap {
    'config-changed': CustomEvent<{ config: LlmServerCardConfig }>;
  }
}

/* ── Defaults ──────────────────────────────────── */

function defaultServer(): ServerConfig {
  return { name: 'Inference Server' };
}

function defaultService(index: number): ServiceConfig {
  return { name: `Service ${index}` };
}

function defaultOptions(): DisplayOptions {
  return {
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
      show_tps: true,
    show_ttft: true,
    show_itl: true,
    refresh_interval: 30,
    compact: false,
  };
}

/* ── Common MDI icons (autocomplete for host action icons) ── */

const MDI_ICON_LIST = [
  'console-line', 'console', 'terminal', 'terminal-square', 'server', 'server-network', 'nginx',
  'refresh', 'refresh-circle', 'restart', 'restart-alert', 'power', 'power-off', 'play', 'stop',
  'pause', 'play-pause', 'sync', 'sync-circle', 'cog', 'cog-outline', 'settings', 'tools',
  'hammer-wrench', 'wrench', 'rocket-launch', 'rocket-launch-outline', 'database', 'database-check',
  'database-export', 'database-import', 'file-document-outline', 'file-document-edit', 'clipboard-text',
  'bell', 'bell-ring', 'notification-clear-all', 'message', 'message-text', 'email', 'share', 'link',
  'lock', 'lock-open', 'shield', 'shield-check', 'shield-alert', 'bug', 'bug-outline', 'magnify',
  'magnify-scan', 'chart-line', 'chart-bar', 'counter', 'timer', 'clock-outline', 'history', 'archive',
  'package', 'package-variant', 'harddisk', 'harddisk-remove', 'memory', 'chip', 'chip-off',
  'thermometer', 'thermometer-high', 'flash', 'battery', 'battery-charging', 'network', 'laptop',
  'monitor', 'desktop-tower', 'router', 'wifi', 'ethernet-cable', 'usb', 'alert', 'alert-circle',
  'alert-circle-outline', 'check', 'check-circle', 'check-all', 'close', 'close-circle', 'plus',
  'minus', 'arrow-up', 'arrow-down', 'swap-horizontal', 'eye', 'eye-off', 'home', 'truck', 'sun',
  'moon', 'cloud-download', 'cloud-upload', 'delete', 'delete-scan', 'trash-can-outline', 'broom',
  'broom-variant', 'vacuum', 'fan', 'snowflake', 'fire',
];

/* ── Decorator fallback ───────────────────────── */

function customElement(name: string) {
  return function (cls: any) {
    if (!customElements.get(name)) customElements.define(name, cls);
    return cls;
  };
}

/* ── Deep clone utility ───────────────────────── */
// HA passes frozen objects. JSON roundtrip strips descriptors entirely.
function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

/* ── Editor class ──────────────────────────────── */

@customElement(EDITOR_NAME)
export class LlmServerCardEditor extends HTMLElement {
  public hass?: any;
  public lovelace?: any;
  public context?: any;

  /* Our own mutable copy — never the original HA Proxy */
  private _config = { type: '' } as any;

  private _container: HTMLDivElement | null = null;
  private _expandedServices = new Set<number>();
  private _serviceTabs = new Map<number, string>();

  /* Track the frozen original so we can detect when HA re-assigns */
  private _lastConfigId = 0;

  /* ── setConfig (called by HA on every edit) ──── */
  public setConfig(config: LlmServerCardConfig): void {
    this._lastConfigId++;

    // Deep clone EVERYTHING — frozen descriptors die in the JSON roundtrip
    const cloned = deepClone(config) as any;

    // Ensure required sections
    const isMulti = Array.isArray(cloned.servers) && cloned.servers.length > 0;

    if (!isMulti && !cloned.server) cloned.server = defaultServer();
    if (!Array.isArray(cloned.services) || cloned.services.length === 0) {
      cloned.services = [defaultService(1)];
      this._expandedServices.clear();
      this._expandedServices.add(0);
      this._serviceTabs.clear();
      this._serviceTabs.set(0, 'basic');
    } else {
      cloned.services.forEach((_: any, i: number) => {
        if (!this._expandedServices.has(i) && !this._serviceTabs.has(i)) {
          this._expandedServices.add(i);
          this._serviceTabs.set(i, 'basic');
        }
      });
    }
    if (!cloned.options) cloned.options = defaultOptions();
    if (!isMulti && cloned.server && !cloned.server.metrics) {
      cloned.server.metrics = {};
    }
    if (isMulti) {
      cloned.servers.forEach((srv: any) => {
        if (!srv.metrics) srv.metrics = {};
      });
    }

    this._config = cloned;
    this._render();
  }

  /* ── Constructor ─────────────────────────────── */
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = this.styles();
    this.shadowRoot!.appendChild(style);

    const container = document.createElement('div');
    container.className = 'form';
    this.shadowRoot!.appendChild(container);
    this._container = container;
  }

  /* ── Paul's Frontend API ─────────────────────── */
  public static async getConfigElement(): Promise<HTMLElement> {
    if (!customElements.get(EDITOR_NAME)) {
      customElements.define(EDITOR_NAME, LlmServerCardEditor);
    }
    return document.createElement(EDITOR_NAME);
  }

  public static getStubConfig(): Record<string, unknown> {
    return {
      type: `custom:${EDITOR_NAME}`,
      server: defaultServer(),
      services: [defaultService(1)],
      options: defaultOptions(),
    };
  }

  /* ── Mutation helpers ────────────────────────── */
  // Mutate this._config immutably, emit config-changed.
  // HA will call setConfig again with a fresh frozen copy.

  private _setOption(key: string, value: any): void {
    this._config.options = { ...this._config.options, [key]: value };
    this._fireConfigChanged();
  }

  private _setServer(key: string, value: any): void {
    this._config.server = { ...this._config.server, [key]: value };
    this._fireConfigChanged();
  }

  private _setServerMetric(key: string, value: string): void {
    this._config.server.metrics = {
      ...(this._config.server.metrics as ServerMetrics),
      [key]: value,
    };
    this._fireConfigChanged();
  }

  private _setService(idx: number, key: string, value: any): void {
    const services = [...this._config.services];
    services[idx] = { ...services[idx], [key]: value };
    this._config.services = services;
    this._fireConfigChanged();
  }

  /* ── Multi-server mutation helpers ──────────── */

  private _setServerEntry(idx: number, key: string, value: any): void {
    const servers = [...(this._config.servers || [])];
    servers[idx] = { ...servers[idx], [key]: value };
    this._config.servers = servers;
    this._fireConfigChanged();
  }

  private _setServerEntryMetric(idx: number, key: string, value: string): void {
    const servers = [...(this._config.servers || [])];
    servers[idx] = {
      ...servers[idx],
      metrics: { ...(servers[idx].metrics || {}), [key]: value },
    };
    this._config.servers = servers;
    this._fireConfigChanged();
  }

  /** Apply one SparkDash field to a server, dropping the block when empty. */
  private _withSparkdashField(
    server: ServerConfig,
    key: 'spark_id' | 'discover',
    value: unknown,
  ): ServerConfig {
    const cur: any = { ...(server.sparkdash ?? {}) };
    if (key === 'spark_id') {
      const v = String(value ?? '').trim();
      if (v) cur.spark_id = v;
      else delete cur.spark_id;
    } else {
      cur.discover = value === true;
    }
    if (!cur.spark_id && !cur.discover) {
      const rest = { ...server } as any;
      delete rest.sparkdash;
      return rest as ServerConfig;
    }
    return { ...server, sparkdash: cur };
  }

  private _setServerEntrySparkdash(
    idx: number,
    key: 'spark_id' | 'discover',
    value: unknown,
  ): void {
    const servers = [...(this._config.servers || [])];
    servers[idx] = this._withSparkdashField(servers[idx], key, value);
    this._config.servers = servers;
    this._fireConfigChanged();
  }

  private _setServerSparkdash(key: 'spark_id' | 'discover', value: unknown): void {
    this._config.server = this._withSparkdashField(this._config.server, key, value);
    this._fireConfigChanged();
  }

  private _addServer(): void {
    const servers = [...(this._config.servers || [])];
    // Migrate from single server if first add
    if (servers.length === 0 && this._config.server) {
      servers.push(deepClone(this._config.server));
    }
    servers.push({ name: `Server ${servers.length + 1}` });
    this._config.servers = servers;
    this._config.server = undefined;
    this._fireConfigChanged();
  }

  private _removeServer(idx: number): void {
    const servers = [...(this._config.servers || [])];
    if (servers.length <= 1) return;
    servers.splice(idx, 1);
    // Remap server_index on services
    this._config.services = (this._config.services as any[]).map((s: any) => {
      const si = s.server_index ?? 0;
      if (si === idx) return { ...s, server_index: 0 };
      if (si > idx) return { ...s, server_index: si - 1 };
      return s;
    });
    this._config.servers = servers;
    this._fireConfigChanged();
  }

  /* ── Rendering ───────────────────────────────── */

  private _render(): void {
    const container = this._container!;
    if (!container) return;

    const c = this._config;
    if (!c || Object.keys(c).length === 0) {
      container.textContent = 'Loading...';
      return;
    }

    // Always full rebuild — avoids stale frozen DOM references
    container.innerHTML = '';

    // Shared datalists (referenced by inputs in custom-actions editors)
    const shellCmds = Object.keys((this.hass?.services?.shell_command as any) ?? {});
    const dl = document.createElement('datalist');
    dl.id = 'ha-ai-shell-cmds';
    for (const cmd of shellCmds) {
      const opt = document.createElement('option');
      opt.value = `shell_command.${cmd}`;
      dl.appendChild(opt);
    }
    container.appendChild(dl);

    const iconDl = document.createElement('datalist');
    iconDl.id = 'ha-ai-icons';
    for (const name of MDI_ICON_LIST) {
      const opt = document.createElement('option');
      opt.value = `mdi:${name}`;
      iconDl.appendChild(opt);
    }
    container.appendChild(iconDl);

    // ── Server(s) section ──
    const isMulti = Array.isArray(c.servers) && c.servers.length > 0;

    if (isMulti) {
      container.appendChild(this._section('Servers'));
      const servers: ServerConfig[] = c.servers;
      servers.forEach((srv, si) => {
        const srvWrap = document.createElement('div');
        srvWrap.className = 'sub-section';
        // Header with name + remove
        const hdr = document.createElement('div');
        hdr.className = 'service-header';
        const hdrLeft = document.createElement('span');
        hdrLeft.className = 'service-title-text';
        hdrLeft.textContent = `\u2445 Server ${si + 1}: ${srv.name || 'Unnamed'}`;
        hdr.appendChild(hdrLeft);
        if (servers.length > 1) {
          const btnDel = document.createElement('button');
          btnDel.className = 'btn-remove';
          btnDel.textContent = '\u2715';
          btnDel.addEventListener('click', () => { this._removeServer(si); this._render(); });
          hdr.appendChild(btnDel);
        }
        srvWrap.appendChild(hdr);
        // Fields
        srvWrap.appendChild(
          this._makeField('Name', srv.name ?? '', (v) => { this._setServerEntry(si, 'name', v); }),
        );
        srvWrap.appendChild(
          this._makeField('IP (optional)', (srv as any).ip ?? '', (v) => { this._setServerEntry(si, 'ip', v); }),
        );
        // SparkDash source (URL/token live in HA's ai_server YAML block)
        const sdEntry: any = (srv as any).sparkdash || {};
        srvWrap.appendChild(
          this._makeField(
            'SparkDash spark id (optional — overrides metrics entities)',
            sdEntry.spark_id ?? '',
            (v) => { this._setServerEntrySparkdash(si, 'spark_id', v); },
          ),
        );
        srvWrap.appendChild(
          this._makeToggle(
            'sparkdash-discover',
            'SparkDash: auto-discover LLM ports/models',
            sdEntry.discover === true,
            (v) => { this._setServerEntrySparkdash(si, 'discover', v); },
          ),
        );
        const m: ServerMetrics = (srv as any).metrics || {};
        [
          ['gpu_entity', 'GPU entity'],
          ['memory_entity', 'Memory entity'],
          ['temperature_entity', 'Temperature entity'],
        ].forEach(([key, lbl]) => {
          srvWrap.appendChild(
            this._entityField(lbl, String((m as any)[key] ?? ''), (v) => this._setServerEntryMetric(si, key, v), ['sensor']),
          );
        });
        // Per-server custom actions
        srvWrap.appendChild(
          this._section(`Custom Actions \u2014 Server ${si + 1}`, true),
        );
        this._renderCustomActionsEditor(
          srvWrap,
          () => ((this._config.servers?.[si] as any)?.customActions) ?? [],
          (next) => this._setServerEntry(si, 'customActions', next),
        );
        container.appendChild(srvWrap);
      });
      const addSrvBtn = document.createElement('button');
      addSrvBtn.className = 'btn-add';
      addSrvBtn.textContent = '+ Add Server';
      addSrvBtn.addEventListener('click', () => { this._addServer(); this._render(); });
      container.appendChild(addSrvBtn);
    } else {
    // Server
    container.appendChild(this._section('Server'));
    const server = c.server || defaultServer();
    container.appendChild(
      this._makeField('Server name', server.name ?? '', (v) => this._setServer('name', v)),
    );
    container.appendChild(
      this._makeField('Server IP (optional)', (server as any).ip ?? '', (v) =>
        this._setServer('ip', v),
      ),
    );
    // SparkDash source (URL/token live in HA's ai_server YAML block)
    const sdSingle: any = (server as any).sparkdash || {};
    container.appendChild(
      this._makeField(
        'SparkDash spark id (optional — overrides metrics entities)',
        sdSingle.spark_id ?? '',
        (v) => this._setServerSparkdash('spark_id', v),
      ),
    );
    container.appendChild(
      this._makeToggle(
        'sparkdash-discover',
        'SparkDash: auto-discover LLM ports/models',
        sdSingle.discover === true,
        (v) => this._setServerSparkdash('discover', v),
      ),
    );
    // Server Metrics (shared) — each picker on its own full-width line
    const metrics: ServerMetrics = (server as any).metrics || {};
    container.appendChild(this._section('Server Metrics (shared across services)', true));
    [
      ['gpu_entity', 'GPU entity'],
      ['memory_entity', 'Memory entity'],
      ['temperature_entity', 'Temperature entity'],
    ].forEach(([key, lbl]) => {
      container.appendChild(
        this._entityField(
          lbl,
          String((metrics as any)[key] ?? ''),
          (v) => this._setServerMetric(key, v),
          ['sensor'],
        ),
      );
    });

    // Server Custom Actions (host-level)
    container.appendChild(this._section('Host Custom Actions', true));
    this._renderCustomActionsEditor(
      container,
      () => (((this._config.server as any)?.customActions) ?? []),
      (next) => this._setServer('customActions', next),
    );
    } // end else (single-server)

    // Services
    container.appendChild(this._section('Services'));
    const services = c.services || [];
    services.forEach((svc: ServiceConfig, idx: number) => {
      container.appendChild(this._renderServiceEditor(svc, idx, services.length));
    });
    container.appendChild(this._addServiceBtn());

    // Display Options
    const opts: DisplayOptions = c.options || defaultOptions();
    container.appendChild(this._section('Display Options'));
    container.appendChild(
      this._makeField('Refresh interval (s)', String(opts.refresh_interval ?? 30), (v) =>
        this._setOption('refresh_interval', Number(v) > 0 ? Number(v) : 30),
      ),
    );

    // Server Metrics toggles
    container.appendChild(this._section('Server Metrics'));
    const smDiv = document.createElement('div');
    smDiv.className = 'grid';
    [
      ['show_server_metrics', 'GPU / RAM / Temp'],
      ['show_gpu', 'GPU'],
      ['show_ram', 'RAM'],
      ['show_temp', 'Temperature'],
    ].forEach(([key, label]) => {
      smDiv.appendChild(
        this._makeToggle(key, label, (opts as any)[key], (v) => this._setOption(key, v)),
      );
    });
    container.appendChild(smDiv);

    // Service Display toggles
    container.appendChild(this._section('Service Display'));
    const sdDiv = document.createElement('div');
    sdDiv.className = 'grid';
    [
      ['show_model', 'Model'],
      ['show_uptime', 'Uptime'],
      ['show_actions', 'Actions'],
    ].forEach(([key, label]) => {
      sdDiv.appendChild(
        this._makeToggle(key, label, (opts as any)[key], (v) => this._setOption(key, v)),
      );
    });
    container.appendChild(sdDiv);

    // Performance toggles
    container.appendChild(this._section('Performance Metrics'));
    const pfDiv = document.createElement('div');
    pfDiv.className = 'grid';
    [
      ['show_performance', 'Performance'],
      ['show_running', 'Running'],
      ['show_waiting', 'Waiting'],
      ['show_ttft', 'TTFT'],
      ['show_itl', 'ITL'],
      ['show_tps', 'Gen tok/s'],
    ].forEach(([key, label]) => {
      pfDiv.appendChild(
        this._makeToggle(key, label, (opts as any)[key], (v) => this._setOption(key, v)),
      );
    });
    container.appendChild(pfDiv);

    // Help
    container.appendChild(this._helpBox());
  }

  /* ── Service editor ──────────────────────────── */

  private _renderServiceEditor(
    service: ServiceConfig,
    index: number,
    total: number,
  ): HTMLDivElement {
    const expanded = this._expandedServices.has(index);
    const activeTab = this._serviceTabs.get(index) ?? 'basic';

    const wrapper = document.createElement('div');
    wrapper.className = 'sub-section';

    // ── Header ──
    const header = document.createElement('div');
    header.className = 'service-header';
    header.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.btn-remove')) return;
      this._toggleServiceExpand(index);
      this._render();
    });

    const left = document.createElement('div');
    left.className = 'service-header-left';

    const chevron = document.createElement('span');
    chevron.className = 'service-chevron' + (expanded ? ' open' : '');
    chevron.textContent = '▼';
    left.appendChild(chevron);

    const nameSpan = document.createElement('span');
    nameSpan.className = 'service-title-text';
    nameSpan.dataset.serviceName = String(index);
    nameSpan.textContent = service.name || `Service ${index + 1}`;
    nameSpan.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      this._editNameInline(nameSpan, service, index);
    });
    left.appendChild(nameSpan);
    header.appendChild(left);

    const removeBtn = document.createElement('button');
    removeBtn.className = 'btn-remove';
    removeBtn.textContent = '✕';
    removeBtn.disabled = total === 1;
    removeBtn.style.opacity = total === 1 ? '0.3' : '1';
    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const services = [...this._config.services];
      services.splice(index, 1);
      this._config.services = services;
      this._expandedServices.delete(index);
      this._serviceTabs.delete(index);
      this._remapServiceState(index);
      this._fireConfigChanged();
      this._render();
    });
    header.appendChild(removeBtn);
    wrapper.appendChild(header);

    // ── Body ──
    if (expanded) {
      const body = document.createElement('div');
      body.className = 'service-body';
      body.appendChild(this._tabs(index, activeTab));

      let tabContent: HTMLDivElement;
      switch (activeTab) {
        case 'basic':
          tabContent = this._tabBasic(service, index);
          break;
        case 'entities':
          tabContent = this._tabEntities(service, index);
          break;
        case 'actions':
          tabContent = this._tabActions(service, index);
          break;
        default:
          tabContent = this._tabBasic(service, index);
      }
      body.appendChild(tabContent);
      wrapper.appendChild(body);
    }

    return wrapper;
  }

  private _editNameInline(span: HTMLElement, service: ServiceConfig, idx: number): void {
    if (!span.parentElement) return;
    const parent = span.parentElement;
    parent.removeChild(span);

    const useHa = customElements.get('ha-textfield');
    if (useHa) {
      const tf = document.createElement('ha-textfield') as any;
      tf.value = service.name || '';
      tf.setAttribute('fullwidth', '');
      tf.autofocus = true;

      const finish = () => {
        this._setService(idx, 'name', (tf.value as string).trim() || `Service ${idx + 1}`);
        this._render();
      };
      tf.addEventListener('change', finish);
      tf.addEventListener('keydown', (e: KeyboardEvent) => {
        if (e.key === 'Enter') tf.blur();
        if (e.key === 'Escape') {
          tf.value = service.name || '';
          tf.blur();
        }
      });
      parent.appendChild(tf);
      requestAnimationFrame(() => tf.focus());
      return;
    }

    const input = document.createElement('input');
    input.value = service.name || '';
    input.className = 'inline-edit';

    const finish = () => {
      this._setService(idx, 'name', input.value.trim() || `Service ${idx + 1}`);
      this._render();
    };
    input.addEventListener('blur', finish);
    input.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter') input.blur();
      if (e.key === 'Escape') {
        input.value = service.name || '';
        input.blur();
      }
    });
    parent.appendChild(input);
    input.focus();
    input.select();
  }

  private _toggleServiceExpand(index: number): void {
    if (this._expandedServices.has(index)) this._expandedServices.delete(index);
    else this._expandedServices.add(index);
  }

  private _remapServiceState(removed: number): void {
    const ne = new Set<number>();
    for (const i of this._expandedServices) {
      if (i < removed) ne.add(i);
      else if (i > removed) ne.add(i - 1);
    }
    this._expandedServices = ne;
    const nt = new Map<number, string>();
    for (const [i, tab] of this._serviceTabs) {
      if (i < removed) nt.set(i, tab);
      else if (i > removed) nt.set(i - 1, tab);
    }
    this._serviceTabs = nt;
  }

  /* ── Tabs ──────────────────────────────────── */

  private _tabs(index: number, active: string): HTMLDivElement {
    const tabContainer = document.createElement('div');
    tabContainer.className = 'tabs';
    [
      ['basic', 'Basic'],
      ['entities', 'Entities'],
      ['actions', 'Actions'],
    ].forEach(([key, label]) => {
      const tab = document.createElement('div');
      tab.className = 'tab' + (active === key ? ' active' : '');
      tab.textContent = label;
      tab.addEventListener('click', () => {
        this._serviceTabs.set(index, key);
        this._render();
      });
      tabContainer.appendChild(tab);
    });
    return tabContainer;
  }

  /* ── Tab: Basic ───────────────────────────── */

  private _tabBasic(service: ServiceConfig, idx: number): HTMLDivElement {
    const container = document.createElement('div');

    container.appendChild(
      this._makeField(
        'Service name',
        service.name ?? '',
        (v) => this._setService(idx, 'name', v.trim() || `Service ${idx + 1}`),
      ),
    );

    // server_index dropdown (only in multi-server mode)
    const servers: ServerConfig[] | undefined = this._config.servers;
    if (servers && servers.length > 1) {
      const serverValues = servers.map((_, i) => String(i));
      const serverLabels = servers.map((s, i) => `${i + 1}. ${s.name || `Server ${i + 1}`}`);
      container.appendChild(
        this._makeSelect(
          'Server',
          serverValues,
          serverLabels,
          String(service.server_index ?? 0),
          (v) => this._setService(idx, 'server_index', Number(v)),
        ),
      );
    }

    const styleLabel = document.createElement('div');
    styleLabel.className = 'label';
    styleLabel.style.cssText = 'margin-top:12px;margin-bottom:6px;';
    styleLabel.textContent = 'Appearance';
    container.appendChild(styleLabel);

    const styleGrid = document.createElement('div');
    styleGrid.className = 'entity-grid';
    [
      ['icon', 'Icon (MDI)'],
      ['color', 'Color (CSS)'],
    ].forEach(([key, label]) => {
      styleGrid.appendChild(
        this._makeField(
          label,
          (service as any)[key] ?? (key === 'icon' ? 'mdi:server' : '#529cf6'),
          (v) => this._setService(idx, key, v),
        ),
      );
    });
    container.appendChild(styleGrid);

    // SparkDash source (server must have a SparkDash spark id)
    const sdLabel = document.createElement('div');
    sdLabel.className = 'label';
    sdLabel.style.cssText = 'margin-top:12px;margin-bottom:6px;';
    sdLabel.textContent = 'SparkDash (optional — overrides metrics entity)';
    container.appendChild(sdLabel);

    container.appendChild(
      this._makeField(
        'SparkDash LLM port',
        service.sparkdash_port != null ? String(service.sparkdash_port) : '',
        (v) => {
          const trimmed = v.trim();
          const n = Math.round(Number(trimmed));
          this._setService(
            idx,
            'sparkdash_port',
            trimmed !== '' && Number.isFinite(n) && n > 0 ? n : undefined,
          );
        },
        'number',
      ),
    );
    container.appendChild(
      this._makeField(
        'SparkDash launcher id (enables Start/Stop)',
        service.sparkdash_launcher ?? '',
        (v) => this._setService(idx, 'sparkdash_launcher', v.trim() || undefined),
      ),
    );

    return container;
  }

  /* ── Tab: Entities ────────────────────────── */

  private _tabEntities(service: ServiceConfig, idx: number): HTMLDivElement {
    const container = document.createElement('div');

    const hint = document.createElement('div');
    hint.className = 'label';
    hint.style.marginBottom = '8px';
    hint.textContent = 'Entity IDs (leave blank if not needed)';
    container.appendChild(hint);

    const perfLabel = document.createElement('div');
    perfLabel.className = 'label';
    perfLabel.style.cssText = 'margin-bottom:4px;margin-top:4px;';
    perfLabel.textContent = 'Metrics';
    container.appendChild(perfLabel);

    const perfGrid = document.createElement('div');
    perfGrid.className = 'entity-grid';
    perfGrid.appendChild(
      this._entityField(
        'Metrics entity (JSON sensor — also provides status)',
        (service as any).metrics_entity ?? '',
        (v) => this._setService(idx, 'metrics_entity', v),
        ['sensor'],
      ),
    );
    container.appendChild(perfGrid);

    return container;
  }

  /* ── Tab: Actions ─────────────────────────── */

  private _tabActions(service: ServiceConfig, idx: number): HTMLDivElement {
    const container = document.createElement('div');

    // Log viewer (requires the ai_server HA integration — target = Docker container name)
    const logHint = document.createElement('div');
    logHint.className = 'label';
    logHint.style.cssText = 'margin-bottom:4px;margin-top:4px;';
    logHint.textContent = 'Log viewer (opens a full-width modal — Docker container name on the LLM server)';
    container.appendChild(logHint);
    container.appendChild(
      this._makeField(
        'Logs container (leave blank to hide)',
        (service as any).logs_target ?? '',
        (v) => this._setService(idx, 'logs_target', v.trim() || undefined),
      ),
    );
    container.appendChild(
      this._makeField(
        'Logs lines (1-1000, default 200)',
        (service as any).logs_lines != null ? String(service.logs_lines) : '',
        (v) => {
          const n = Math.round(Number(v));
          this._setService(
            idx,
            'logs_lines',
            Number.isFinite(n) && n > 0 ? Math.min(1000, n) : undefined,
          );
        },
        'number',
      ),
    );

    const hint = document.createElement('div');
    hint.className = 'label';
    hint.style.marginBottom = '8px';
    hint.style.marginTop = '8px';
    hint.textContent = 'Service calls (HA service id) — leave blank to hide.';
    container.appendChild(hint);

    const grid = document.createElement('div');
    grid.className = 'entity-grid';
    [
      ['start_service', 'Start'],
      ['stop_service', 'Stop'],
      ['restart_service', 'Restart'],
    ].forEach(([key, label]) => {
      grid.appendChild(
        this._serviceField(label, (service as any)[key] ?? '', key, (v) =>
          this._setService(idx, key, v),
        ),
      );
    });
    container.appendChild(grid);

    return container;
  }

  /* ── Add service ───────────────────────────── */

  private _addServiceBtn(): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.className = 'btn-add';
    btn.textContent = '+ Add Service';
    btn.addEventListener('click', () => {
      const services = [...this._config.services];
      const newIdx = services.length;
      services.push(defaultService(newIdx + 1));
      this._config.services = services;
      this._expandedServices.add(newIdx);
      this._serviceTabs.set(newIdx, 'basic');
      this._fireConfigChanged();
      this._render();
    });
    return btn;
  }

  /* ── Field builders ────────────────────────── */

  private _makeField(
    label: string,
    value: string,
    onChange: (val: string) => void,
    type: 'text' | 'number' = 'text',
  ): HTMLDivElement {
    const field = document.createElement('div');
    field.className = 'field';

    // Prefer ha-textfield if available
    const haTf = customElements.get('ha-textfield');
    if (haTf) {
      const tf = document.createElement('ha-textfield') as any;
      tf.setAttribute('label', label);
      tf.setAttribute('name', label.toLowerCase().replace(/\s+/g, '-'));
      tf.setAttribute('fullwidth', '');
      tf.value = value;
      if (type === 'number') {
        tf.type = 'number';
        tf.setAttribute('min', '1');
      }
      tf.addEventListener('change', () => onChange(String(tf.value ?? '')));
      field.appendChild(tf);
      return field;
    }

    const labelEl = document.createElement('label');
    labelEl.className = 'label';
    labelEl.textContent = label;

    const input = document.createElement('input');
    input.type = type;
    input.className = 'input-fallback';
    input.placeholder = label;
    input.value = value;
    input.addEventListener('change', () => onChange(input.value));

    field.appendChild(labelEl);
    field.appendChild(input);
    return field;
  }

  private _entityField(
    label: string,
    value: string,
    onChange: (val: string) => void,
    filterEntityTypes?: string[],
  ): HTMLDivElement {
    const field = document.createElement('div');
    field.className = 'field';

    const picker = document.createElement('ha-entity-picker') as any;
    picker.hass = this.hass;
    picker.value = value;
    picker.label = label;
    picker.setAttribute('fullwidth', '');
    if (filterEntityTypes) picker.filterEntityTypes = filterEntityTypes;
    picker.addEventListener('value-changed', () => {
      // ha-entity-picker returns ['entity_id'] array
      onChange(Array.isArray(picker.value) ? picker.value[0] || '' : picker.value || '');
    });
    field.appendChild(picker);
    return field;
  }

  private _makeSelect(
    label: string,
    values: string[],
    labels: string[],
    current: string,
    onChange: (val: string) => void,
  ): HTMLDivElement {
    const field = document.createElement('div');
    field.className = 'field';

    const labelEl = document.createElement('label');
    labelEl.className = 'label';
    labelEl.textContent = label;

    // Use native <select> — ha-select has Material Web init issues in dynamic editors
    const select = document.createElement('select');
    select.className = 'select-fallback';

    values.forEach((val, i) => {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = labels[i];
      if (val === current) opt.selected = true;
      select.appendChild(opt);
    });
    select.addEventListener('change', () => onChange(select.value));

    field.appendChild(labelEl);
    field.appendChild(select);
    return field;
  }

  private _serviceOptions(action: string): string[] {
    if (!this.hass?.services) return [];
    const out: string[] = [];
    const domains = Object.keys(this.hass.services);
    const keyword = action.split('_')[0]; // 'start', 'stop', 'restart'
    for (const domain of domains) {
      const methods = Object.keys(this.hass.services[domain]);
      for (const method of methods) {
        if (method.includes(keyword) || domain === keyword) {
          out.push(`${domain}.${method}`);
        }
      }
    }
    return out.sort();
  }

  private _serviceField(
    label: string,
    value: string,
    action: string,
    onChange: (val: string) => void,
  ): HTMLDivElement {
    const opts = ['', ...this._serviceOptions(action)];
    const lbls = ['—', ...opts.slice(1)];
    return this._makeSelect(label, opts, lbls, value, onChange);
  }

  private _makeToggle(
    key: string,
    label: string,
    checked: boolean,
    onChange: (val: boolean) => void,
  ): HTMLDivElement {
    const div = document.createElement('div');
    const lbl = document.createElement('label');
    lbl.className = 'tog-label';

    const sw = document.createElement('ha-switch');
    (sw as any).checked = !!checked;
    sw.addEventListener('change', () => onChange((sw as any).checked === true));

    const span = document.createElement('span');
    span.textContent = label;

    lbl.appendChild(sw);
    lbl.appendChild(span);
    div.appendChild(lbl);
    return div;
  }

  /* ── Section helpers ───────────────────────── */

  private _section(title: string, sub = false): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'section';
    if (sub) div.style.fontSize = '0.7rem';
    div.textContent = title;
    return div;
  }

  /* Render a list of custom-actions rows + an Add button into container.
   * `getActions` returns the current array; `setActions` writes a new one. */
  private _renderCustomActionsEditor(
    container: HTMLElement,
    getActions: () => Array<{ name: string; service: string; icon?: string }>,
    setActions: (next: Array<{ name: string; service: string; icon?: string }> | undefined) => void,
  ): void {
    const actions = getActions() ?? [];
    actions.forEach((act, ai) => {
      const row = document.createElement('div');
      row.style.cssText = 'display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 8px;';

      const iname = document.createElement('input');
      iname.value = act.name ?? '';
      iname.placeholder = 'Name';
      iname.className = 'input-fallback';
      iname.style.flex = '1';

      const ico = document.createElement('input');
      ico.value = act.icon || '';
      ico.placeholder = 'mdi:console';
      ico.className = 'input-fallback';
      ico.style.flex = '1';
      ico.setAttribute('list', 'ha-ai-icons');

      const isvc = document.createElement('input');
      isvc.value = act.service ?? '';
      isvc.placeholder = 'shell_command.x';
      isvc.className = 'input-fallback';
      isvc.style.flex = '2';
      isvc.setAttribute('list', 'ha-ai-shell-cmds');

      const bdel = document.createElement('button');
      bdel.textContent = '×';
      bdel.className = 'btn-remove';
      bdel.style.cssText = 'padding: 4px 10px; font-size: 1rem; flex-shrink: 0;';
      bdel.addEventListener('click', () => {
        const filtered = getActions().filter((_, i) => i !== ai);
        setActions(filtered.length ? filtered : undefined);
        this._render();
      });

      const sync = () => {
        const updated = [...getActions()];
        updated[ai] = { name: iname.value, service: isvc.value, icon: ico.value || undefined };
        setActions(updated);
      };
      iname.addEventListener('change', sync);
      ico.addEventListener('change', sync);
      isvc.addEventListener('change', sync);
      row.appendChild(iname);
      row.appendChild(ico);
      row.appendChild(isvc);
      row.appendChild(bdel);
      container.appendChild(row);
    });

    const addBtn = document.createElement('button');
    addBtn.className = 'btn-add';
    addBtn.style.marginTop = '4px';
    addBtn.textContent = '+ Add Host Action';
    addBtn.addEventListener('click', () => {
      const next = [...(getActions() ?? []), { name: 'New Action', service: '' }];
      setActions(next);
      this._render();
    });
    container.appendChild(addBtn);
  }

  private _helpBox(): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'help-box';
    div.innerHTML = `
      <p style="margin: 0 0 6px 0; font-weight: 600; color: var(--primary-text-color, #000);">
        ℹ️ Configuration Help
      </p>
      <p style="margin: 0 0 4px 0;"><strong>Server:</strong> Define your AI server name.</p>
      <p style="margin: 0 0 4px 0;"><strong>Server Metrics:</strong> Shared metrics (GPU, RAM, temperature) displayed once for all services.</p>
      <p style="margin: 0 0 4px 0;"><strong>Services:</strong> Add each AI service with its associated HA entities.</p>
      <p style="margin: 0 0 4px 0;"><strong>Display Options:</strong> Customize which metrics and info to show.</p>
      <p style="margin: 0; color: var(--secondary-text-color);">Entity IDs can be left blank — the card will show a placeholder when no entity is set.</p>
    `;
    return div;
  }

  private _fireConfigChanged(): void {
    this.dispatchEvent(
      new CustomEvent('config-changed', {
        bubbles: true,
        composed: true,
        detail: { config: this._config },
      }),
    );
  }

  /* ── CSS ───────────────────────────────────── */

  private styles(): string {
    return `
      :host { display: block; font-family: var(--paper-font-body_-_font-family, -apple-system, BlinkMacSystemFont, sans-serif); }
      .form { padding: 8px 0; }
      .section {
        font-size: 0.75rem; font-weight: 600; color: var(--primary-color, #529cf6);
        text-transform: uppercase; letter-spacing: 0.04em; margin: 16px 0 8px 4px;
      }
      .section:first-child { margin-top: 0; }
      .field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 8px; }
      .label {
        font-size: 0.8rem; color: var(--secondary-text-color, #757575); font-weight: 500;
        margin-left: 4px;
      }
      .input-fallback,
      .inline-edit {
        padding: 8px 12px; border-radius: 8px;
        border: 1px solid color-mix(in srgb, var(--primary-text-color, #000) 15%, transparent);
        background: var(--card-background-color, #fff);
        color: var(--primary-text-color, #000);
        font-size: 0.9rem; font-family: inherit; outline: none;
        transition: border-color 0.15s;
      }
      .input-fallback:focus,
      .inline-edit:focus {
        border-color: var(--primary-color, #529cf6);
      }
      .select-fallback {
        width: 100%; padding: 8px 32px 8px 12px; border-radius: 8px;
        border: 1px solid color-mix(in srgb, var(--primary-text-color, #000) 15%, transparent);
        background: var(--card-background-color, #fff);
        color: var(--primary-text-color, #000);
        font-size: 0.9rem; font-family: inherit; cursor: pointer; outline: none;
        appearance: none; -webkit-appearance: none;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%23529cf6' stroke-width='2' fill='none'/%3E%3C/svg%3E");
        background-repeat: no-repeat; background-position: right 12px center;
        transition: border-color 0.15s;
      }
      .select-fallback:focus { border-color: var(--primary-color, #529cf6); }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 8px; margin-bottom: 8px; }
      .tog-label { display: flex; align-items: center; gap: 8px; cursor: pointer; }
      ha-switch.tog-switch { --switch-unchecked-button-color: var(--primary-color, #529cf6); }
      .sub-section {
        margin: 8px 0; padding: 12px;
        border: 1px solid color-mix(in srgb, var(--primary-text-color, #000) 10%, transparent);
        border-radius: 8px;
        background: color-mix(in srgb, var(--card-background-color, #fff) 95%, var(--primary-text-color, #000) 5%);
      }
      .service-header {
        display: flex; align-items: center; justify-content: space-between; cursor: pointer;
        padding: 8px 6px;
        background: color-mix(in srgb, var(--card-background-color, #fff) 90%, var(--primary-text-color, #000) 10%);
        border-radius: 8px; border: 1px solid color-mix(in srgb, var(--primary-text-color, #000) 10%, transparent);
        margin-bottom: 4px; transition: background 0.15s;
      }
      .service-header:hover { background: color-mix(in srgb, var(--primary-color, #529cf6) 8%, var(--card-background-color, #fff) 92%); }
      .service-header-left { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; }
      .service-chevron { color: var(--primary-color, #529cf6); transition: transform 0.2s; font-size: 1.1rem; }
      .service-chevron.open { transform: rotate(180deg); }
      .service-title-text { flex: 1; font-size: 0.95rem; font-weight: 600; color: var(--primary-text-color, #000); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .service-body { padding: 8px 8px 4px; }
      .tabs { display: flex; gap: 0; margin-bottom: 10px; border-bottom: 2px solid color-mix(in srgb, var(--primary-text-color, #000) 10%, transparent); }
      .tab {
        padding: 6px 14px; font-size: 0.8rem; font-weight: 500; color: var(--secondary-text-color, #888);
        cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -2px;
        transition: color 0.15s, border-color 0.15s; text-transform: uppercase; letter-spacing: 0.03em;
      }
      .tab:hover { color: var(--primary-color, #529cf6); }
      .tab.active { color: var(--primary-color, #529cf6); border-bottom-color: var(--primary-color, #529cf6); }
      .btn-remove {
        background: color-mix(in srgb, #f44336 15%, transparent); border: none; color: #f44336;
        border-radius: 6px; padding: 6px 12px; font-size: 0.8rem; cursor: pointer; font-weight: 500;
      }
      .btn-remove:hover { background: color-mix(in srgb, #f44336 25%, transparent); }
      .btn-add {
        display: flex; align-items: center; gap: 6px;
        background: color-mix(in srgb, var(--primary-color, #529cf6) 12%, transparent);
        border: 1px solid var(--primary-color, #529cf6); color: var(--primary-color, #529cf6);
        border-radius: 8px; padding: 8px 16px; font-size: 0.85rem; font-weight: 500; cursor: pointer;
        margin-top: 8px; width: 100%; justify-content: center;
      }
      .btn-add:hover { background: color-mix(in srgb, var(--primary-color, #529cf6) 20%, transparent); }
      .help-box {
        margin-top: 16px; padding: 12px;
        background: color-mix(in srgb, var(--primary-color, #529cf6) 6%, transparent);
        border-radius: 8px; font-size: 0.8rem; color: var(--secondary-text-color, #757575); line-height: 1.5;
      }
      .help-box strong { color: var(--primary-text-color, #000); }
      .entity-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      ha-entity-picker { min-width: 0; }
      .service-field { margin-bottom: 4px; }
      .service-field ha-combo-box {
        --mdc-typography-overline-font-size: 0.65rem;
        height: 35px;
      }
    `;
  }
}

// Register
if (!customElements.get(EDITOR_NAME)) {
  customElements.define(EDITOR_NAME, LlmServerCardEditor);
}

export default LlmServerCardEditor;
