import { LitElement, html, css, TemplateResult, CSSResultGroup } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { ifDefined } from 'lit/directives/if-defined.js';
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
} from './helpers';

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
  translate: string;
}

@customElement(CARD_NAME)
export class LlmServerCard extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;
  @property({ type: String }) private _title?: string;
  @state() private _config?: LlmServerCardConfig;
  @state() private _refreshing = false;
  private _refreshInterval?: number;

  public static async getConfigElement(): Promise<HTMLElement> {
    await import('./llm-server-card-editor');
    return document.createElement('llm-server-card-editor') as HTMLElement;
  }

  public static getStubConfig(_hass?: HomeAssistant): Record<string, unknown> {
    return {
      type: `custom:${CARD_NAME}`,
      title: 'AI Server',
      server: {
        name: 'Inference Server',
        connection_type: 'shell_command',
      },
      services: [
        {
          name: 'vLLM',
          container: 'vllm',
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
    if (!config.server) {
      throw new Error('Server configuration is required');
    }
    if (!config.services || !Array.isArray(config.services)) {
      throw new Error('Services array is required');
    }

    this._config = {
      ...config,
      options: {
        show_gpu: true,
        show_memory: true,
        show_cpu: false,
        show_uptime: true,
        show_model: true,
        refresh_interval: DEFAULT_REFRESH_INTERVAL,
        compact: false,
        ...config.options,
      },
    };

    this._setupRefresh();
  }

  public getCardSize(): number {
    if (!this._config) return 1;
    return Math.max(2, this._config.services.length + 1);
  }

  protected render(): TemplateResult {
    if (!this._config || !this.hass) {
      return html``;
    }

    const { server, services, options } = this._config;

    return html`
      <ha-card>
        ${this._renderHeader(server, options)}
        ${this._renderServices(services, options)}
      </ha-card>
    `;
  }

  private _renderHeader(server: ServerConfig, options: DisplayOptions) {
    return html`
      <div class="card-header">
        <div class="header-title">
          <ha-icon icon="mdi:server"></ha-icon>
          <span>${server.name}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          ${server.ip ? html`<span style="font-size: 0.8rem; color: var(--secondary-text-color);">${server.ip}</span>` : ''}
          <button
            class="refresh-btn ${this._refreshing ? 'spinning' : ''}"
            @click=${this._handleRefresh}
            title="Refresh"
          >
            <ha-icon icon="mdi:refresh"></ha-icon>
          </button>
        </div>
      </div>
    `;
  }

  private _renderServices(services: ServiceConfig[], options: DisplayOptions) {
    if (!services.length) {
      return html`
        <div class="empty-state">
          <ha-icon icon="mdi:alert-circle" style="font-size: 2rem;"></ha-icon>
          <p>No services configured</p>
        </div>
      `;
    }

    return html`
      <div class="services-grid ${classMap({ compact: options.compact })}">
        ${services.map((service) => this._renderServiceCard(service, options))}
      </div>
    `;
  }

  private _renderServiceCard(service: ServiceConfig, options: DisplayOptions) {
    const status = this._getServiceStatus(service);
    const icon = service.icon || getServiceIcon(service.name);

    return html`
      <div class="service-card" style="--service-color: ${service.color || 'var(--primary-color)'}">
        <div class="service-header">
          <div class="service-name">
            <ha-icon icon="${icon}"></ha-icon>
            <span>${service.name}</span>
          </div>
          <div class="service-status" title="${status}">
            <span class="status-badge ${status}">
              ${getStatusIcon(status)} ${status}
            </span>
          </div>
        </div>

        ${options.show_model && service.model_entity
          ? html`<div class="service-model">
              <ha-icon icon="mdi:brain" style="width: 12px; height: 12px;"></ha-icon>
              ${this.hass?.states[service.model_entity]?.state || '—'}
            </div>`
          : ''}

        ${this._renderMetrics(service, options)}

        <div class="service-actions">
          ${this._renderAction('start', service.start_service, 'mdi:play', status === 'running')}
          ${this._renderAction('stop', service.stop_service, 'mdi:stop', status === 'stopped')}
          ${this._renderAction('restart', service.restart_service, 'mdi:restart', false)}
          ${this._renderAction('logs', service.logs_service, 'mdi:text-box', false)}
        </div>

        ${options.show_uptime && service.uptime_entity
          ? html`<div class="service-uptime">
              <ha-icon icon="mdi:clock-outline" style="width: 12px; height: 12px;"></ha-icon>
              ${this.hass?.states[service.uptime_entity]?.state || '—'}
            </div>`
          : ''}
      </div>
    `;
  }

  private _renderMetrics(service: ServiceConfig, options: DisplayOptions) {
    const metrics = [];

    if (options.show_gpu && service.gpu_entity) {
      const entity = this.hass?.states[service.gpu_entity];
      if (entity) {
        metrics.push(html`
          <div class="metric-bar">
            <span class="metric-label">
              <ha-icon icon="mdi:chip" style="width: 12px; height: 12px;"></ha-icon>
              GPU
            </span>
            <div class="metric-track">
              <div
                class="metric-fill ${this._getMetricClass(entity.state)}"
                style="width: ${Math.min(100, entity.state)}%"
              ></div>
            </div>
            <span class="metric-value">${entity.state}%</span>
          </div>
        `);
      }
    }

    if (options.show_memory && service.memory_entity) {
      const entity = this.hass?.states[service.memory_entity];
      if (entity) {
        metrics.push(html`
          <div class="metric-bar">
            <span class="metric-label">
              <ha-icon icon="mdi:memory" style="width: 12px; height: 12px;"></ha-icon>
              RAM
            </span>
            <div class="metric-track">
              <div
                class="metric-fill ${this._getMetricClass(entity.state)}"
                style="width: ${Math.min(100, entity.state)}%"
              ></div>
            </div>
            <span class="metric-value">${entity.state}%</span>
          </div>
        `);
      }
    }

    if (options.show_cpu && service.cpu_entity) {
      const entity = this.hass?.states[service.cpu_entity];
      if (entity) {
        metrics.push(html`
          <div class="metric-bar">
            <span class="metric-label">
              <ha-icon icon="mdi:cpu-64-bit" style="width: 12px; height: 12px;"></ha-icon>
              CPU
            </span>
            <div class="metric-track">
              <div
                class="metric-fill ${this._getMetricClass(entity.state)}"
                style="width: ${Math.min(100, entity.state)}%"
              ></div>
            </div>
            <span class="metric-value">${entity.state}%</span>
          </div>
        `);
      }
    }

    if (metrics.length === 0) return html``;

    return html`<div class="metrics-container">${metrics}</div>`;
  }

  private _renderAction(
    action: string,
    service: string | undefined,
    icon: string,
    disabled: boolean
  ) {
    if (!isValidService(service)) return html``;

    const labels: Record<string, string> = {
      start: 'Start',
      stop: 'Stop',
      restart: 'Restart',
      logs: 'Logs',
    };

    return html`
      <ha-icon-button
        .label="${labels[action]}"
        .disabled=${disabled}
        @click=${() => this._handleAction(action, service)}
      >
        <ha-icon icon="${icon}"></ha-icon>
      </ha-icon-button>
    `;
  }

  private _getServiceStatus(service: ServiceConfig): ServiceStatus {
    if (!service.status_entity || !this.hass) return 'unknown';
    const entity = this.hass.states[service.status_entity];
    if (!entity) return 'unknown';

    const lower = entity.state.toLowerCase();
    if (lower.includes('running') || lower === 'on') return 'running';
    if (lower.includes('stopped') || lower.includes('exited') || lower === 'off') return 'stopped';
    if (lower.includes('restarting') || lower.includes('created')) return 'restarting';
    return 'unknown';
  }

  private _getMetricClass(value: string): string {
    const num = parseFloat(value);
    if (num >= 90) return 'critical';
    if (num >= 75) return 'warning';
    return '';
  }

  private async _handleAction(action: string, service: string): Promise<void> {
    if (!this.hass || !isValidService(service)) return;
    const { domain, service: serviceName } = parseService(service);
    try {
      await this.hass.callService(domain, serviceName);
    } catch (err) {
      console.error(`Failed to call ${service}:`, err);
    }
  }

  private async _handleRefresh(): Promise<void> {
    this._refreshing = true;
    // Force HA to re-fetch entity states
    await new Promise((resolve) => setTimeout(resolve, 500));
    this._refreshing = false;
    // Trigger re-render by requesting hass update
    this.updateComplete.then(() => {
      if (this.hass) {
        // The hass object will be updated by HA automatically
      }
    });
  }

  private _setupRefresh(): void {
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

  protected updated(): void {
    // Setup refresh when config changes
    if (this._config) {
      this._setupRefresh();
    }
  }

  protected disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._refreshInterval) {
      clearInterval(this._refreshInterval);
    }
  }

  static get styles(): CSSResultGroup {
    return [
      cardStyles,
      css`
        /* === Services grid === */
        .services-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 12px;
        }

        /* === Service card === */
        .service-card {
          background: var(--card-background-color, var(--secondary-background-color, #ffffff));
          border-radius: 12px;
          padding: 14px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          transition: box-shadow 0.2s ease;
        }

        .service-card:hover {
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
        }

        /* === Service header === */
        .service-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
        }

        .service-name {
          display: flex;
          align-items: center;
          gap: 6px;
          font-weight: 500;
          font-size: 0.95rem;
          color: var(--primary-text-color, #212121);
        }

        /* === Status badge === */
        .status-badge {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 8px;
          border-radius: 12px;
          font-size: 0.7rem;
          font-weight: 500;
          text-transform: capitalize;
        }

        .status-badge.running {
          background: rgba(76, 175, 80, 0.15);
          color: #4caf50;
        }

        .status-badge.stopped {
          background: rgba(244, 67, 54, 0.15);
          color: #f44336;
        }

        .status-badge.restarting {
          background: rgba(255, 152, 0, 0.15);
          color: #ff9800;
        }

        .status-badge.unknown {
          background: rgba(158, 158, 158, 0.15);
          color: #9e9e9e;
        }

        /* === Service model === */
        .service-model {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.8rem;
          color: var(--secondary-text-color, #757575);
          margin-bottom: 8px;
        }

        /* === Metrics === */
        .metrics-container {
          display: flex;
          flex-direction: column;
          gap: 6px;
          margin: 10px 0;
        }

        .metric-bar {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.75rem;
        }

        .metric-label {
          display: flex;
          align-items: center;
          gap: 4px;
          min-width: 36px;
          color: var(--secondary-text-color, #757575);
        }

        .metric-track {
          flex: 1;
          height: 6px;
          background: var(--divider-color, rgba(0, 0, 0, 0.12));
          border-radius: 3px;
          overflow: hidden;
        }

        .metric-fill {
          height: 100%;
          background: var(--primary-color, #03a9f4);
          border-radius: 3px;
          transition: width 0.3s ease;
        }

        .metric-fill.warning {
          background: #ff9800;
        }

        .metric-fill.critical {
          background: #f44336;
        }

        .metric-value {
          min-width: 32px;
          text-align: right;
          color: var(--secondary-text-color, #757575);
        }

        /* === Actions === */
        .service-actions {
          display: flex;
          gap: 4px;
          margin-top: 8px;
        }

        .service-actions ha-icon-button {
          --mdc-icon-button-size: 32px;
          color: var(--secondary-text-color, #757575);
        }

        .service-actions ha-icon-button:hover {
          color: var(--primary-color, #03a9f4);
        }

        .service-actions ha-icon-button[disabled] {
          opacity: 0.3;
          pointer-events: none;
        }

        /* === Uptime === */
        .service-uptime {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 8px;
          font-size: 0.75rem;
          color: var(--secondary-text-color, #757575);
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