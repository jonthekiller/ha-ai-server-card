var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { cardStyles } from './styles';
import { CARD_NAME, CARD_VERSION, DEFAULT_REFRESH_INTERVAL } from './const';
import { getServiceIcon, isValidService, parseService, formatUptime, getMetricColorClass, } from './helpers';
import { translations, getLocale, formatMessage } from './translations';
// Ensure editor custom element is registered and bundled
import './llm-server-card-editor';
console.log(`[llm-server-card] v${CARD_VERSION}`);
let LlmServerCard = class LlmServerCard extends LitElement {
    constructor() {
        super(...arguments);
        this._refreshing = false;
        this._lastUpdate = Date.now();
        this._pendingStatuses = new Map();
        this._expandedServices = new Map();
        this._changedServices = new Set();
        this._previousServiceStatuses = new Map();
    }
    get _messages() {
        const lang = getLocale(this.hass?.language ?? '');
        return translations[lang] ?? translations.en;
    }
    static getConfigElement() {
        return document.createElement('llm-server-card-editor');
    }
    static getStubConfig(_hass) {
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
    setConfig(config) {
        if (!config) {
            throw new Error('Invalid configuration');
        }
        if (!config.server) {
            throw new Error('Server configuration is required');
        }
        if (!config.services || !Array.isArray(config.services)) {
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
                show_tok_iter: true,
                refresh_interval: DEFAULT_REFRESH_INTERVAL,
                compact: false,
                ...config.options,
            },
        };
        this._setupRefresh();
    }
    _renderServerActions(server) {
        if (!server.customActions?.length)
            return html ``;
        return html `
      <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 16px 8px; border-bottom: 1px solid var(--divider-color, rgba(0,0,0,0.12));">
        <span style="font-size:0.7rem; color: var(--secondary-text-color, #757575); font-weight: 500; text-transform: uppercase; letter-spacing: 0.04em; flex-shrink: 0;">
          ${this._messages.action.custom}
        </span>
        ${server.customActions.map((action) => html `<ha-icon-button
            .label="${action.name}"
            title="${action.name}"
            @click=${() => this._handleServerAction(action)}
            @click.stop
          >
            <ha-icon icon="${action.icon ?? 'mdi:console-line'}"></ha-icon>
          </ha-icon-button>`)}
      </div>
    `;
    }
    async _handleServerAction(action) {
        if (!this.hass)
            return;
        const { domain, service: serviceName } = parseService(action.service);
        try {
            await this.hass.callService(domain, serviceName);
            this._showToast(formatMessage(this._messages, 'toast', 'action_executed', { name: action.name, service: this._config.server.name }), 'success');
        }
        catch (err) {
            console.error(`Failed to call ${action.service}:`, err);
            this._showToast(formatMessage(this._messages, 'toast', 'failed', { name: action.name }), 'error');
        }
    }
    getCardSize() {
        if (!this._config)
            return 1;
        return Math.max(3, this._config.services.length + 1);
    }
    render() {
        if (!this._config || !this.hass) {
            return html ``;
        }
        const { server, services, options } = this._config;
        return html `
      <ha-card>
        ${this._renderHeader(server, options)}
        ${server.metrics && options.show_server_metrics !== false ? this._renderServerMetrics(server.metrics, options) : ''}
        ${this._renderServerActions(server)}
        ${this._renderServices(services, options)} ${this._toast ? this._renderToast() : ''}
      </ha-card>
    `;
    }
    _renderServerMetric(icon, label, value, fillPct, colorClass) {
        return html `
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
    _renderServerMetrics(metrics, options) {
        const items = [];
        if (options.show_gpu !== false && metrics.gpu_entity) {
            const entity = this.hass?.states[metrics.gpu_entity];
            if (entity) {
                const val = parseFloat(entity.state) || 0;
                const cls = getMetricColorClass(val);
                items.push(this._renderServerMetric('mdi:chip', this._messages.metric.gpu, `${Math.round(val)}%`, Math.min(100, val), cls));
            }
        }
        if (options.show_ram !== false && metrics.memory_entity) {
            const entity = this.hass?.states[metrics.memory_entity];
            if (entity) {
                const val = parseFloat(entity.state) || 0;
                const cls = getMetricColorClass(val);
                items.push(this._renderServerMetric('mdi:memory', this._messages.metric.ram, `${Math.round(val)}%`, Math.min(100, val), cls));
            }
        }
        if (options.show_temp !== false && metrics.temperature_entity) {
            const entity = this.hass?.states[metrics.temperature_entity];
            if (entity) {
                const temp = parseFloat(entity.state) || 0;
                const pct = Math.min(100, (temp / 100) * 100);
                const cls = getMetricColorClass(pct);
                items.push(this._renderServerMetric('mdi:thermometer', this._messages.metric.temp, `${Math.round(temp)}°C`, pct, cls));
            }
        }
        if (items.length === 0)
            return html ``;
        return html `<div class="server-metrics-grid">${items}</div>`;
    }
    _renderHeader(server, options) {
        return html `
      <div class="card-header">
        <div class="header-title">
          <ha-icon icon="mdi:server"></ha-icon>
          <span>${server.name}</span>
        </div>
        <div class="header-meta">
          ${server.ip ? html `<span>${server.ip}</span>` : ''}
          <span class="header-time" title="${new Date(this._lastUpdate).toLocaleTimeString()}"
            >${this._formatTimeAgo()}</span
          >
          <button
            class="refresh-btn ${this._refreshing ? 'spinning' : ''}"
            @click=${this._handleRefresh}
            title="${this._messages.card.refresh}"
          >
            <ha-icon icon="mdi:refresh"></ha-icon>
          </button>
        </div>
      </div>
    `;
    }
    _formatTimeAgo() {
        const diff = Math.floor((Date.now() - this._lastUpdate) / 1000);
        if (diff < 5)
            return this._messages.card.now;
        if (diff < 60)
            return formatMessage(this._messages, 'card', 'seconds_ago', { n: String(diff) });
        return formatMessage(this._messages, 'card', 'minutes_ago', {
            n: String(Math.floor(diff / 60)),
        });
    }
    _isServiceExpanded(serviceName, compact) {
        return this._expandedServices.get(serviceName) ?? !compact;
    }
    _toggleService(serviceName) {
        const current = this._expandedServices.get(serviceName);
        this._expandedServices.set(serviceName, current === undefined ? false : !current);
        this.requestUpdate();
    }
    _isEntityUnavailable(entity) {
        return !entity || entity.state === 'unavailable' || entity.state === 'unknown';
    }
    _renderServices(services, options) {
        if (!services.length) {
            return html `
        <div class="empty-state">
          <ha-icon icon="mdi:alert-circle" style="font-size: 2rem;"></ha-icon>
          <p>${this._messages.card.empty}</p>
        </div>
      `;
        }
        return html `
      <div class="services-grid ${classMap({ compact: !!options.compact })}">
        ${services.map((service) => this._renderServiceCard(service, options))}
      </div>
    `;
    }
    _renderServiceCard(service, options) {
        const status = this._getServiceStatus(service);
        const icon = service.icon || getServiceIcon(service.name);
        // Model: show_model toggle + model_entity (or fallback to metrics_entity attributes)
        const modelEntity = service.model_entity ? this.hass?.states[service.model_entity] : undefined;
        const modelFromMetrics = service.metrics_entity
            ? this.hass?.states[service.metrics_entity]?.attributes?.model
            : undefined;
        const model = options.show_model !== false ? modelEntity?.state || modelFromMetrics : undefined;
        const expanded = this._isServiceExpanded(service.name, !!options.compact);
        return html `
      <div class="service-card" style="--service-color: ${service.color || 'var(--primary-color)'}">
        <div class="service-header" @click=${() => this._toggleService(service.name)}>
          <div class="service-title">
            <div class="service-icon-circle">
              <ha-icon icon="${icon}"></ha-icon>
            </div>
            <div>
              <div class="service-name">${service.name}</div>
              ${model ? html `<div class="service-subtitle">${model}</div>` : ''}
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
            ${options.show_performance !== false ? this._renderPerformance(service, status) : ''}
            ${this._renderUptime(service, options)}
            ${options.show_actions !== false ? this._renderActions(service, status) : ''}
          </div>
        </div>
      </div>
    `;
    }
    _renderPerformance(service, status) {
        if (!service.metrics_entity || !this.hass || status !== 'running')
            return html ``;
        const entity = this.hass.states[service.metrics_entity];
        if (!entity || entity.state === 'unavailable' || entity.state === 'unknown')
            return html ``;
        const opts = this._config.options;
        const attrs = entity.attributes;
        const running = Number(attrs.running) || 0;
        const waiting = Number(attrs.waiting) || 0;
        const ttft = Number(attrs.ttft) || 0;
        const itl = Number(attrs.itl) || 0;
        const tokens = Number(attrs.tokens) || 0;
        const ttftPct = Math.min(100, (ttft / 8000) * 100);
        const ttftColor = getMetricColorClass(ttftPct);
        const itlPct = Math.min(100, (itl / 300) * 100);
        const itlColor = getMetricColorClass(itlPct);
        const items = [];
        // Grid: Running / Waiting / tok/s
        if (opts.show_running !== false) {
            items.push(html `
        <div class="perf-info">
          <ha-icon icon="mdi:play-circle"></ha-icon>
          <span class="perf-label">${this._messages.perf.running}</span>
          <span class="perf-value">${running}</span>
        </div>
      `);
        }
        if (opts.show_waiting !== false) {
            items.push(html `
        <div class="perf-info ${waiting > 0 ? 'warning' : ''}">
          <ha-icon icon="mdi:clock-outline"></ha-icon>
          <span class="perf-label">${this._messages.perf.waiting}</span>
          <span class="perf-value">${waiting}</span>
        </div>
      `);
        }
        if (opts.show_tok_iter !== false) {
            items.push(html `
        <div class="perf-info">
          <ha-icon icon="mdi:speedometer"></ha-icon>
          <span class="perf-label">${this._messages.perf.tok_iter}</span>
          <span class="perf-value">${tokens}</span>
        </div>
      `);
        }
        // Bars: TTFT / ITL
        if (opts.show_ttft !== false) {
            items.push(html `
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
            items.push(html `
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
        if (items.length === 0)
            return html ``;
        return html `<div class="perf-section"><div class="perf-grid">${items}</div></div>`;
    }
    _renderUptime(service, options) {
        if (options.show_uptime === false)
            return html ``;
        const uptimeEntity = service.uptime_entity
            ? this.hass?.states[service.uptime_entity]
            : undefined;
        const uptimeFromMetrics = service.metrics_entity
            ? this.hass?.states[service.metrics_entity]?.attributes?.uptime
            : undefined;
        const uptimeVal = uptimeEntity?.state || uptimeFromMetrics;
        if (!uptimeVal && !uptimeEntity)
            return html ``;
        const isUnavailable = !uptimeVal || this._isEntityUnavailable(uptimeEntity)
            ? uptimeFromMetrics
                ? false
                : true
            : false;
        const displayUptime = () => {
            if (!uptimeVal)
                return '—';
            const secs = Number(uptimeVal);
            if (!isNaN(secs) && secs > 0)
                return formatUptime(secs);
            return uptimeVal;
        };
        return html `<div class="service-uptime">
      <ha-icon icon="mdi:clock-outline"></ha-icon>
      <span>${displayUptime()}</span>
      ${isUnavailable
            ? html `<ha-icon
              class="entity-warning"
              icon="mdi:alert-circle-outline"
              title="Entity unavailable"
            ></ha-icon>`
            : ''}
    </div>`;
    }
    _renderActions(service, status) {
        const actions = [];
        if (service.start_service) {
            actions.push(this._renderActionButton(this._messages.action.start, 'mdi:play', service.start_service, status === 'running' || status === 'starting' || status === 'restarting', service));
        }
        if (service.stop_service) {
            actions.push(this._renderActionButton(this._messages.action.stop, 'mdi:stop', service.stop_service, status === 'stopped', service));
        }
        if (service.restart_service) {
            actions.push(this._renderActionButton(this._messages.action.restart, 'mdi:restart', service.restart_service, false, service));
        }
        if (service.logs_service) {
            actions.push(this._renderActionButton(this._messages.action.logs, 'mdi:text-box', service.logs_service, false, service));
        }
        if (actions.length === 0)
            return html ``;
        return html `<div class="service-actions">${actions}</div>`;
    }
    _renderActionButton(label, icon, service, disabled, serviceConfig) {
        return html `
      <ha-icon-button
        .label="${label}"
        .disabled=${disabled}
        title="${label}"
        @click=${() => this._handleAction(label, service, serviceConfig)}
        @click.stop
      >
        <ha-icon icon="${icon}"></ha-icon>
      </ha-icon-button>
    `;
    }
    _getServiceStatus(service) {
        // Check pending optimistic status first
        const pending = this._pendingStatuses.get(service.name);
        if (pending) {
            // Clear if HA state has caught up
            if (service.status_entity && this.hass) {
                const entity = this.hass.states[service.status_entity];
                if (entity) {
                    const lower = entity.state.toLowerCase();
                    if ((pending.status === 'restarting' || pending.status === 'starting') &&
                        (lower.includes('running') || lower === 'ready')) {
                        this._clearPendingStatus(service.name);
                    }
                    else if (pending.status === 'stopped' &&
                        (lower.includes('stopped') || lower === 'off' || lower === 'down')) {
                        this._clearPendingStatus(service.name);
                    }
                }
            }
            return pending.status;
        }
        if (!service.status_entity || !this.hass)
            return 'unknown';
        const entity = this.hass.states[service.status_entity];
        if (!entity)
            return 'unknown';
        const lower = entity.state.toLowerCase();
        if (lower.includes('running') || lower === 'on' || lower === 'ready')
            return 'running';
        if (lower.includes('stopped') ||
            lower.includes('exited') ||
            lower === 'off' ||
            lower === 'down')
            return 'stopped';
        if (lower === 'starting')
            return 'starting';
        if (lower.includes('restarting') || lower.includes('created'))
            return 'restarting';
        return 'unknown';
    }
    _setPendingStatus(serviceName, status) {
        this._clearPendingStatus(serviceName);
        const timer = window.setTimeout(() => {
            this._clearPendingStatus(serviceName);
        }, 10000);
        this._pendingStatuses.set(serviceName, { status, timer });
        this.requestUpdate();
    }
    _clearPendingStatus(serviceName) {
        const pending = this._pendingStatuses.get(serviceName);
        if (pending) {
            clearTimeout(pending.timer);
            this._pendingStatuses.delete(serviceName);
        }
    }
    async _handleAction(action, service, serviceConfig) {
        if (!this.hass || !isValidService(service))
            return;
        const { domain, service: serviceName } = parseService(service);
        // Set optimistic status for known actions
        let pendingStatus;
        if (action === 'Start')
            pendingStatus = 'starting';
        else if (action === 'Stop')
            pendingStatus = 'stopped';
        else if (action === 'Restart')
            pendingStatus = 'restarting';
        if (pendingStatus)
            this._setPendingStatus(serviceConfig.name, pendingStatus);
        try {
            await this.hass.callService(domain, serviceName);
            this._showToast(formatMessage(this._messages, 'toast', 'action_executed', { name: action, service: serviceConfig.name }), 'success');
        }
        catch (err) {
            console.error(`Failed to call ${service}:`, err);
            this._clearPendingStatus(serviceConfig.name);
            this._showToast(formatMessage(this._messages, 'toast', 'failed', { name: serviceConfig.name }), 'error');
        }
    }
    _showToast(message, type) {
        this._toast = { message, type };
        setTimeout(() => {
            this._toast = undefined;
        }, 3000);
    }
    _renderToast() {
        return html `
      <div class="card-toast ${this._toast.type}">
        <ha-icon
          icon="${this._toast.type === 'success' ? 'mdi:check-circle' : 'mdi:alert-circle'}"
        ></ha-icon>
        <span>${this._toast.message}</span>
      </div>
    `;
    }
    async _handleRefresh() {
        this._refreshing = true;
        this.requestUpdate();
        await new Promise((resolve) => setTimeout(resolve, 500));
        this._refreshing = false;
        this._lastUpdate = Date.now();
        this.requestUpdate();
    }
    _setupRefresh() {
        if (this._refreshInterval) {
            clearInterval(this._refreshInterval);
        }
        const interval = this._config?.options?.refresh_interval ?? DEFAULT_REFRESH_INTERVAL;
        if (interval > 0) {
            this._refreshInterval = window.setInterval(() => {
                this._handleRefresh();
            }, interval * 1000);
        }
    }
    updated() {
        // Detect status changes for flash animation
        if (this._config && this.hass) {
            const changed = new Set();
            for (const service of this._config.services) {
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
        }
    }
    connectedCallback() {
        super.connectedCallback();
    }
    disconnectedCallback() {
        super.disconnectedCallback();
        if (this._refreshInterval) {
            clearInterval(this._refreshInterval);
        }
        for (const [name] of this._pendingStatuses) {
            this._clearPendingStatus(name);
        }
    }
    static get styles() {
        return [
            cardStyles,
            css `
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
};
__decorate([
    property({ attribute: false })
], LlmServerCard.prototype, "hass", void 0);
__decorate([
    property({ type: String })
], LlmServerCard.prototype, "_title", void 0);
__decorate([
    state()
], LlmServerCard.prototype, "_config", void 0);
__decorate([
    state()
], LlmServerCard.prototype, "_refreshing", void 0);
__decorate([
    state()
], LlmServerCard.prototype, "_toast", void 0);
__decorate([
    state()
], LlmServerCard.prototype, "_lastUpdate", void 0);
LlmServerCard = __decorate([
    customElement(CARD_NAME)
], LlmServerCard);
export { LlmServerCard };
// Register card with Home Assistant
window.customCards =
    window.customCards || [];
window.customCards.push({
    type: CARD_NAME,
    name: 'AI Server Card',
    description: 'Manage AI inference servers with status, metrics, and actions.',
    preview: true,
});
