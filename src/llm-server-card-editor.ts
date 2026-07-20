import { LitElement, html, TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { EDITOR_NAME } from './const';
import { LlmServerCardConfig, ServiceConfig, ServerConfig } from './card-config';

declare global {
  interface HTMLElementEventMap {
    'config-changed': CustomEvent<{ config: LlmServerCardConfig }>;
  }
}

interface HomeAssistant {
  localize: (key: string) => string;
  resources: Record<string, string>;
}

/**
 * Fire a config-changed event
 */
function fireEvent(
  elem: HTMLElement,
  event: string,
  detail?: Record<string, unknown>
): void {
  const e = new CustomEvent(event, {
    bubbles: true,
    composed: true,
    detail,
  });
  elem.dispatchEvent(e);
}

@customElement(EDITOR_NAME)
export class LlmServerCardEditor extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;
  @property() private _config?: LlmServerCardConfig;
  @state() private _helpersLoaded = false;

  public setConfig(config: LlmServerCardConfig): void {
    this._config = config;
  }

  protected shouldUpdate(): boolean {
    if (!this._helpersLoaded) {
      this._loadHelpers();
      return false;
    }
    return true;
  }

  private _loadHelpers(): void {
    // Load ha-form and related elements
    if (customElements.get('ha-form')) {
      this._helpersLoaded = true;
      return;
    }
    // Wait for HA to provide the form elements
    window.addEventListener('home-assistant-ready', () => {
      this._helpersLoaded = true;
    });
    // Fallback: assume ready after a short delay
    setTimeout(() => {
      this._helpersLoaded = true;
    }, 100);
  }

  protected render(): TemplateResult {
    if (!this.hass || !this._config) {
      return html``;
    }

    return html`
      <ha-form
        .hass=${this.hass}
        .data=${this._config}
        .schema=${this._getSchema()}
        .computeLabel=${this._computeLabel}
        @value-changed=${this._valueChanged}
      ></ha-form>

      ${this._renderHelp()}
    `;
  }

  private _getSchema() {
    return [
      {
        name: 'title',
        selector: { text: {} },
      },
      {
        name: 'server',
        selector: { object: {} },
      },
      {
        name: 'services',
        selector: { object: {} },
      },
      {
        name: 'options',
        selector: { object: {} },
      },
    ];
  }

  private _computeLabel(schema: { name: string }): string {
    const labels: Record<string, string> = {
      title: 'Card Title',
      server: 'Server Configuration',
      services: 'Services Configuration',
      options: 'Display Options',
    };
    return labels[schema.name] || schema.name;
  }

  private _valueChanged(ev: CustomEvent): void {
    if (!this._config) return;
    this._config = ev.detail.value;
    fireEvent(this, 'config-changed', { config: this._config });
  }

  private _renderHelp() {
    return html`
      <div style="margin-top: 16px; padding: 12px; background: var(--secondary-background-color, #f5f5f5); border-radius: 8px; font-size: 0.85rem;">
        <p style="margin: 0 0 8px 0; font-weight: 500;">
          <ha-icon icon="mdi:information" style="width: 16px; height: 16px; vertical-align: middle;"></ha-icon>
          Configuration Help
        </p>
        <p style="margin: 0 0 4px 0; color: var(--secondary-text-color);">
          <strong>Server:</strong> Define your AI server name and connection type.
        </p>
        <p style="margin: 0 0 4px 0; color: var(--secondary-text-color);">
          <strong>Services:</strong> Add each AI service (vLLM, Ollama, etc.) with its container name and associated HA entities.
        </p>
        <p style="margin: 0; color: var(--secondary-text-color);">
          <strong>Options:</strong> Customize display (GPU, memory, CPU metrics) and refresh interval.
        </p>
      </div>
    `;
  }
}