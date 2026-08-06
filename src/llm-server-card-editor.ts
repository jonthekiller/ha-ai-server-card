/**
 * AI Server Card Editor
 *
 * Pure HTMLElement (no Lit) to avoid any Lit/HA binding issues.
 * Uses native DOM events only. Inspired by jdownloader-card-editor pattern.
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

/** Default server config */
function defaultServer(): ServerConfig {
  return { name: 'Inference Server', connection_type: 'shell_command' };
}

/** Default service config */
function defaultService(index: number): ServiceConfig {
  return {
    name: `Service ${index}`,
    container: `service-${index}`,
  };
}

/** Default display options */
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
    show_tok_iter: true,
    show_ttft: true,
    show_itl: true,
    refresh_interval: 30,
    compact: false,
  };
}

/** Decorator fallback for bundled code */
function customElement(name: string) {
  return function (cls: any) {
    if (!customElements.get(name)) {
      customElements.define(name, cls);
    }
    return cls;
  };
}

/** Tracks a form control for in-place value sync on subsequent renders */
interface SyncedControl {
  readonly ctrl: HTMLElement;
  readonly obj: Record<string, any>;
  readonly key: string;
  readonly type: string;
}

@customElement(EDITOR_NAME)
export class LlmServerCardEditor extends HTMLElement {
  public hass?: any;
  public lovelace?: any;
  public context?: any;

  private _config: Partial<LlmServerCardConfig> & { type: string } = { type: '' };
  private _container: HTMLDivElement | null = null;
  private _expandedServices = new Set<number>();
  private _serviceTabs = new Map<number, string>();
  private _servicesStructKey = '';

  // Tracked form controls for in-place value sync.
  private _syncControls: SyncedControl[] = [];

  public setConfig(config: LlmServerCardConfig): void {
    // Hard deep clone to destroy frozen property descriptors (Object.defineProperty writable:false)
    // Spread { ...obj } copies descriptors, so read-only survives — JSON roundtrip strips them
    this._config = JSON.parse(JSON.stringify({
      type: config.type,
      type: config.type,
      title: config.title,
      server: {
        ...config.server,
        metrics: { ...(config.server as any)?.metrics },
      },
      services: config.services?.map((s: any) => ({ ...s })) ?? [],
      options: {
        show_server_metrics: config.options?.show_server_metrics ?? true,
        show_gpu: config.options?.show_gpu ?? true,
        show_ram: config.options?.show_ram ?? true,
        show_temp: config.options?.show_temp ?? true,
        show_uptime: config.options?.show_uptime ?? true,
        show_model: config.options?.show_model ?? true,
        show_actions: config.options?.show_actions ?? true,
        show_performance: config.options?.show_performance ?? true,
        show_running: config.options?.show_running ?? true,
        show_waiting: config.options?.show_waiting ?? true,
        show_tok_iter: config.options?.show_tok_iter ?? true,
        show_ttft: config.options?.show_ttft ?? true,
        show_itl: config.options?.show_itl ?? true,
        refresh_interval: config.options?.refresh_interval ?? 30,
        compact: config.options?.compact ?? false,
      },
    })) as any;
    // Ensure required sections exist
    if (!this._config.server) this._config.server = defaultServer();
    if (
      !this._config.services ||
      !Array.isArray(this._config.services) ||
      this._config.services!.length === 0
    ) {
      this._config.services = [defaultService(1)];
      this._expandedServices.add(0);
    } else {
      // Auto-expand services that aren't tracked yet
      this._config.services.forEach((_, i) => {
        if (!this._expandedServices.has(i) && !this._serviceTabs.has(i)) {
          this._expandedServices.add(i);
          this._serviceTabs.set(i, 'basic');
        }
      });
    }
    if (!this._config.options) this._config.options = defaultOptions();
    if (!(this._config.server! as any).metrics) {
      (this._config.server! as any).metrics = {};
    } else {
      (this._config.server! as any).metrics = {
        ...(this._config.server! as any).metrics,
      };
    }
    this._render();
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host {
        display: block;
        font-family: var(--paper-font-body_-_font-family, -apple-system, BlinkMacSystemFont, sans-serif);
      }
      .form { padding: 8px 0; }
      .section {
        font-size: 0.75rem;
        font-weight: 600;
        color: var(--primary-color, #529cf6);
        text-transform: uppercase;
        letter-spacing: 0.04em;
        margin: 16px 0 8px 4px;
      }
      .section:first-child { margin-top: 0; }
      .field {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin-bottom: 8px;
      }
      .label {
        font-size: 0.7rem;
        color: var(--secondary-text-color, #888);
        font-weight: 500;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        margin-left: 4px;
      }

      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
        gap: 8px;
        margin-bottom: 8px;
      }
      .tog {
        display: flex;
        align-items: center;
        padding: 6px 0;
        font-size: 0.85rem;
      }
      .tog-label {
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
      }
      .checkbox {
        width: 32px;
        height: 18px;
        cursor: pointer;
        accent-color: var(--primary-color, #529cf6);
      }
      ha-switch.tog-switch {
        --switch-unchecked-button-color: var(--primary-color, #529cf6);
      }
      .sub-section {
        margin: 8px 0;
        padding: 12px;
        border: 1px solid color-mix(in srgb, var(--primary-text-color, #000) 10%, transparent);
        border-radius: 8px;
        background: color-mix(in srgb, var(--card-background-color, #fff) 95%, var(--primary-text-color, #000) 5%);
      }
      .service-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        cursor: pointer;
        padding: 8px 6px;
        background: color-mix(in srgb, var(--card-background-color, #fff) 90%, var(--primary-text-color, #000) 10%);
        border-radius: 8px;
        border: 1px solid color-mix(in srgb, var(--primary-text-color, #000) 10%, transparent);
        margin-bottom: 4px;
        transition: background 0.15s;
      }
      .service-header:hover {
        background: color-mix(in srgb, var(--primary-color, #529cf6) 8%, var(--card-background-color, #fff) 92%);
      }
      .service-header-left {
        display: flex;
        align-items: center;
        gap: 8px;
        flex: 1;
        min-width: 0;
      }
      .service-chevron {
        color: var(--primary-color, #529cf6);
        transition: transform 0.2s;
        font-size: 1.1rem;
      }
      .service-chevron.open {
        transform: rotate(180deg);
      }
      .service-title-text {
        flex: 1;
        font-size: 0.95rem;
        font-weight: 600;
        color: var(--primary-text-color, #000);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .service-body {
        padding: 8px 8px 4px;
      }
      .tabs {
        display: flex;
        gap: 0;
        margin-bottom: 10px;
        border-bottom: 2px solid color-mix(in srgb, var(--primary-text-color, #000) 10%, transparent);
      }
      .tab {
        padding: 6px 14px;
        font-size: 0.8rem;
        font-weight: 500;
        color: var(--secondary-text-color, #888);
        cursor: pointer;
        border-bottom: 2px solid transparent;
        margin-bottom: -2px;
        transition: color 0.15s, border-color 0.15s;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }
      .tab:hover {
        color: var(--primary-color, #529cf6);
      }
      .tab.active {
        color: var(--primary-color, #529cf6);
        border-bottom-color: var(--primary-color, #529cf6);
      }
      .btn-remove {
        background: color-mix(in srgb, #f44336 15%, transparent);
        border: none;
        color: #f44336;
        border-radius: 6px;
        padding: 6px 12px;
        font-size: 0.8rem;
        cursor: pointer;
        font-weight: 500;
      }
      .btn-remove:hover {
        background: color-mix(in srgb, #f44336 25%, transparent);
      }
      .btn-add {
        display: flex;
        align-items: center;
        gap: 6px;
        background: color-mix(in srgb, var(--primary-color, #529cf6) 12%, transparent);
        border: 1px solid var(--primary-color, #529cf6);
        color: var(--primary-color, #529cf6);
        border-radius: 8px;
        padding: 8px 16px;
        font-size: 0.85rem;
        font-weight: 500;
        cursor: pointer;
        margin-top: 8px;
        width: 100%;
        justify-content: center;
      }
      .btn-add:hover {
        background: color-mix(in srgb, var(--primary-color, #529cf6) 20%, transparent);
      }
      .help-box {
        margin-top: 16px;
        padding: 12px;
        background: color-mix(in srgb, var(--primary-color, #529cf6) 6%, transparent);
        border-radius: 8px;
        font-size: 0.8rem;
        color: var(--secondary-text-color, #757575);
        line-height: 1.5;
      }
      .help-box strong {
        color: var(--primary-text-color, #000);
      }
      .entity-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
    `;
    this.shadowRoot!.appendChild(style);

    const container = document.createElement('div');
    container.className = 'form';
    this.shadowRoot!.appendChild(container);
    this._container = container;
  }

  // ── Paul's Frontend API ─────────────────────

  public static async getConfigElement(): Promise<HTMLElement> {
    if (!customElements.get(EDITOR_NAME)) {
      customElements.define(EDITOR_NAME, LlmServerCardEditor);
    }
    return document.createElement(EDITOR_NAME) as HTMLElement;
  }

  public static getStubConfig(
    _hass?: any,
    _entities?: Record<string, unknown>,
  ): Record<string, unknown> {
    return {
      type: `custom:${EDITOR_NAME}`,
      title: 'AI Server',
      server: defaultServer(),
      services: [defaultService(1)],
      options: defaultOptions(),
    };
  }

  // ── Structural change detection ────────────

  /** Determine if structural state changed (service count, expanded/tabs). */
  private _computeStructKey(): string {
    if (!this._config.services) return '';
    return JSON.stringify([
      this._config.services.length,
      [...this._expandedServices].sort(),
      [...this._serviceTabs].sort((a, b) => a[0] - b[0]),
    ]);
  }

  /** Sync form controls in place without full DOM rebuild. */
  private _syncFormControls(): void {
    // Clear tracked controls — they may reference stale frozen objects.
    // We sync from this._config (which is our mutable clone) to the DOM.
    this._rebuildTrackedControls();
  }

  /** Rebuild the tracked controls list by walking existing DOM. */
  private _rebuildTrackedControls(): void {
    if (!this._container) return;
    this._syncControls = [];

    // Collect all ha-textfields
    const textfields = [...this._container.querySelectorAll('ha-textfield')] as HTMLElement[];
    for (const tf of textfields) {
      let name = tf.getAttribute('name');
      const type = tf.getAttribute('type') ?? 'text';
      let target: Record<string, any> = this._config;
      if (name && name.includes('server.')) {
        const k = name.replace('server.', '');
        target = (this._config.server as Record<string, any>) || {};
        name = k;
      } else if (name && name.includes('options.')) {
        const k = name.replace('options.', '');
        target = (this._config.options as Record<string, any>) || {};
        name = k;
      } else if (name && this._config.services) {
        // Service fields — find by service index from parent
        const svcIdx = tf.dataset?.svcIdx;
        if (svcIdx != null) {
          target = this._config.services![Number(svcIdx)] || {};
        }
      }

      if (name && target) {
        const val = target[name];
        (tf as any).value = val != null ? String(val) : '';
        this._track(tf, target, name, type === 'number' ? 'number' : 'text');
      }
    }

    // Collect all ha-selects
    const selects = [...this._container.querySelectorAll('ha-select')] as HTMLElement[];
    for (const haSelect of selects) {
      const dataKey = haSelect.dataset?.syncKey;
      const dataObj = haSelect.dataset?.syncObj;
      if (dataKey) {
        let target: Record<string, any> = this._config;
        if (dataObj === 'server') target = (this._config.server as Record<string, any>) || {};
        else if (dataObj === 'options')
          target = (this._config.options as Record<string, any>) || {};
        const val = target[dataKey];
        const items = haSelect.querySelectorAll('mwc-list-item');
        let matchIdx = 0;
        items.forEach((opt: any, i: number) => {
          const mwcText = (opt as HTMLElement).textContent?.trim() ?? '';
          const valText = String(val);
          if (mwcText === valText) matchIdx = i;
        });
        (haSelect as any).selected = matchIdx;
        this._track(haSelect, target, dataKey, 'select');
      }
    }

    // Collect all ha-switches
    const switches = [...this._container.querySelectorAll('ha-switch')] as HTMLElement[];
    for (const sw of switches) {
      const dataKey = sw.dataset?.syncKey;
      const dataObj = sw.dataset?.syncObj;
      if (dataKey) {
        let target: Record<string, any> = this._config;
        if (dataObj === 'server') target = (this._config.server as Record<string, any>) || {};
        else if (dataObj === 'options')
          target = (this._config.options as Record<string, any>) || {};
        else if (dataObj === 'service') {
          const idx = Number(sw.dataset?.svcIdx);
          if (!Number.isNaN(idx) && this._config.services) {
            target = this._config.services![idx] || {};
          }
        }
        (sw as any).checked = (target as any)[dataKey];
        this._track(sw, target, dataKey, 'switch');
      }
    }

    // Update service header name spans
    const services = this._config.services || [];
    services.forEach((service: ServiceConfig, idx: number) => {
      const span = this._container?.querySelector(
        `[data-service-name="${idx}"]`,
      ) as HTMLSpanElement | null;
      if (span) {
        span.textContent = service.name || `Service ${idx + 1}`;
      }
    });
  }

  /** Register a form control for in-place sync. */
  private _track(control: HTMLElement, obj: Record<string, any>, key: string, type: string): void {
    this._syncControls.push({ ctrl: control, obj, key, type });
  }

  // ── Rendering ─────────────────────────────────

  private _render(): void {
    const container = this._container;
    if (!container) return;

    const c = this._config;
    if (!c || Object.keys(c).length === 0) {
      container.textContent = 'Loading...';
      return;
    }

    // Structural change detection: only rebuild when layout matters
    const structKey = this._computeStructKey();
    if (structKey === this._servicesStructKey && this._syncControls.length > 0) {
      // Only data values changed — sync form controls in place
      this._syncFormControls();
      return;
    }

    // Structural change — full rebuild
    this._servicesStructKey = structKey;
    this._syncControls = [];
    container.innerHTML = '';

    // Title
    container.appendChild(
      this._makeField('title', 'Card Title', 'text', 'AI Server', false, this._config),
    );

    // Server section
    container.appendChild(this._makeSection('Server'));
    const server = c.server || defaultServer();
    container.appendChild(
      this._makeField('name', 'Server name', 'text', 'Inference Server', false, server),
    );
    container.appendChild(this._makeField('ip', 'Server IP (optional)', 'text', '', false, server));
    container.appendChild(
      this._makeSelect(
        'connection_type',
        'Connection type',
        [
          { value: 'shell_command', label: 'Shell Command' },
          { value: 'ssh_addon', label: 'SSH Addon' },
          { value: 'docker_api', label: 'Docker API' },
        ],
        server,
      ),
    );

    // Server metrics
    const metrics: ServerMetrics = (server as any).metrics || {};
    container.appendChild(this._makeSection('Server Metrics (shared across services)', true));
    const metricsDiv = document.createElement('div');
    metricsDiv.className = 'entity-grid';
    metricsDiv.appendChild(this._makeField('gpu_entity', 'GPU entity', 'text', '', false, metrics));
    metricsDiv.appendChild(
      this._makeField('memory_entity', 'Memory entity', 'text', '', false, metrics),
    );
    metricsDiv.appendChild(
      this._makeField('temperature_entity', 'Temperature entity', 'text', '', false, metrics),
    );
    container.appendChild(metricsDiv);

    // Services section
    container.appendChild(this._makeSection('Services'));
    const services = c.services || [];
    services.forEach((service, idx) => {
      container.appendChild(this._renderServiceEditor(service, idx, services.length));
    });
    container.appendChild(this._createAddServiceBtn());

    // Display options
    const opts: DisplayOptions = c.options || defaultOptions();
    container.appendChild(this._makeSection('Display Options'));

    // Refresh interval
    container.appendChild(
      this._makeField('refresh_interval', 'Refresh interval (seconds)', 'number', '30', true, opts),
    );

    // Server metrics (GPU/RAM/Temp)
    container.appendChild(this._makeSection('Server Metrics'));
    const serverMetricsDiv = document.createElement('div');
    serverMetricsDiv.className = 'grid';
    ['show_server_metrics', 'show_gpu', 'show_ram', 'show_temp'].forEach((key) => {
      let label = key
        .replace('show_', '')
        .replace('_', ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
      if (key === 'show_server_metrics') label = 'GPU / RAM / Temp';
      serverMetricsDiv.appendChild(this._makeToggle(key, label, opts));
    });
    container.appendChild(serverMetricsDiv);

    // Service options
    container.appendChild(this._makeSection('Service Display'));
    const serviceGrid = document.createElement('div');
    serviceGrid.className = 'grid';
    ['show_model', 'show_uptime', 'show_actions'].forEach((key) => {
      let label = key
        .replace('show_', '')
        .replace('_', ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
      serviceGrid.appendChild(this._makeToggle(key, label, opts));
    });
    container.appendChild(serviceGrid);

    // Performance metrics
    container.appendChild(this._makeSection('Performance Metrics'));
    const perfDiv = document.createElement('div');
    perfDiv.className = 'grid';
    [
      'show_performance',
      'show_running',
      'show_waiting',
      'show_ttft',
      'show_itl',
      'show_tok_iter',
    ].forEach((key) => {
      let label = key
        .replace('show_', '')
        .replace('_', ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
      if (key === 'show_tok_iter') label = 'Gen tok/s';
      perfDiv.appendChild(this._makeToggle(key, label, opts));
    });
    container.appendChild(perfDiv);

    // Help
    container.appendChild(this._helpBox());
  }

  // ── Service editor ──────────────────────────

  private _renderServiceEditor(
    service: ServiceConfig,
    index: number,
    total: number,
  ): HTMLDivElement {
    const expanded = this._expandedServices.has(index);
    const activeTab = this._serviceTabs.get(index) ?? 'basic';

    const wrapper = document.createElement('div');
    wrapper.className = 'sub-section';

    // ── Collapsible header ──────────────────
    const header = document.createElement('div');
    header.className = 'service-header';
    header.addEventListener('click', (e) => {
      // Don't toggle if clicking the remove button
      if ((e.target as HTMLElement).closest('.btn-remove')) return;
      this._toggleServiceExpand(index);
      this._render();
    });

    const left = document.createElement('div');
    left.className = 'service-header-left';

    // Chevron
    const chevron = document.createElement('span');
    chevron.className = 'service-chevron' + (expanded ? ' open' : '');
    chevron.textContent = '▼';
    left.appendChild(chevron);

    // Service name (editable inline)
    const nameSpan = document.createElement('span');
    nameSpan.className = 'service-title-text';
    nameSpan.dataset.serviceName = String(index);
    nameSpan.textContent = service.name || `Service ${index + 1}`;

    // Double-click to edit name
    nameSpan.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      this._makeNameEditable(nameSpan, service, index);
    });
    left.appendChild(nameSpan);

    header.appendChild(left);

    // Remove button
    const removeBtn = document.createElement('button');
    removeBtn.className = 'btn-remove';
    removeBtn.textContent = '✕';
    removeBtn.title = total > 1 ? 'Remove service' : 'Cannot remove last service';
    removeBtn.disabled = total === 1;
    removeBtn.style.opacity = total === 1 ? '0.3' : '1';
    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const services = this._config.services || [];
      services.splice(index, 1);
      this._config.services = services;
      // Clean up tracking state
      this._expandedServices.delete(index);
      this._serviceTabs.delete(index);
      // Re-index tracked services after removed index
      this._remapServiceState(index);
      this._fireConfigChanged();
      this._render();
    });
    header.appendChild(removeBtn);
    wrapper.appendChild(header);

    // ── Expandable body ─────────────────────
    if (expanded) {
      const body = document.createElement('div');
      body.className = 'service-body';

      // Tabs
      body.appendChild(this._renderTabs(index, activeTab));

      // Tab content
      const tabContent = document.createElement('div');
      switch (activeTab) {
        case 'basic':
          tabContent.appendChild(this._makeTabBasic(service));
          break;
        case 'entities':
          tabContent.appendChild(this._makeTabEntities(service));
          break;
        case 'actions':
          tabContent.appendChild(this._makeTabActions(service));
          break;
      }
      body.appendChild(tabContent);
      wrapper.appendChild(body);
    }

    return wrapper;
  }

  private _makeNameEditable(span: HTMLSpanElement, service: ServiceConfig, index: number): void {
    const parent = span.parentElement;
    if (!parent) return;
    parent.removeChild(span);

    const input = document.createElement('input');
    input.value = service.name || '';
    input.style.width = '100%';

    const finish = () => {
      service.name = input.value.trim() || `Service ${index + 1}`;
      this._fireConfigChanged();
      this._render();
    };

    input.addEventListener('blur', finish);
    input.addEventListener('keydown', (e) => {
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
    if (this._expandedServices.has(index)) {
      this._expandedServices.delete(index);
    } else {
      this._expandedServices.add(index);
    }
  }

  private _remapServiceState(removedIndex: number): void {
    const newExpanded = new Set<number>();
    for (const i of this._expandedServices) {
      if (i < removedIndex) newExpanded.add(i);
      else if (i > removedIndex) newExpanded.add(i - 1);
    }
    this._expandedServices = newExpanded;

    const newTabs = new Map<number, string>();
    for (const [i, tab] of this._serviceTabs) {
      if (i < removedIndex) newTabs.set(i, tab);
      else if (i > removedIndex) newTabs.set(i - 1, tab);
    }
    this._serviceTabs = newTabs;
  }

  // ── Tabs ───────────────────────────────────

  private _renderTabs(index: number, active: string): HTMLDivElement {
    const tabContainer = document.createElement('div');
    tabContainer.className = 'tabs';

    const tabDefs: [string, string][] = [
      ['basic', 'Basic'],
      ['entities', 'Entities'],
      ['actions', 'Actions'],
    ];

    tabDefs.forEach(([key, label]) => {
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

  // ── Tab: Basic ──────────────────────────────

  private _makeTabBasic(service: ServiceConfig): HTMLDivElement {
    const container = document.createElement('div');
    container.appendChild(
      this._makeField('container', 'Container name', 'text', 'my-container', false, service),
    );
    container.appendChild(
      this._makeField(
        'status_entity',
        'Status entity (required)',
        'text',
        'sensor.service_status',
        false,
        service,
      ),
    );

    const styleSection = document.createElement('div');
    styleSection.className = 'label';
    styleSection.style.cssText = 'margin-top:12px;margin-bottom:6px;';
    styleSection.textContent = 'Appearance';
    container.appendChild(styleSection);

    const styleGrid = document.createElement('div');
    styleGrid.className = 'entity-grid';
    styleGrid.appendChild(
      this._makeField('icon', 'Icon (MDI)', 'text', 'mdi:server', false, service),
    );
    styleGrid.appendChild(
      this._makeField('color', 'Color (CSS)', 'text', '#529cf6', false, service),
    );
    container.appendChild(styleGrid);

    return container;
  }

  // ── Tab: Entities ───────────────────────────

  private _makeTabEntities(service: ServiceConfig): HTMLDivElement {
    const container = document.createElement('div');

    const hint = document.createElement('div');
    hint.className = 'label';
    hint.style.marginBottom = '8px';
    hint.textContent = '_entity IDs (leave blank if not needed)';
    container.appendChild(hint);

    // vLLM performance metrics
    const perfLabel = document.createElement('div');
    perfLabel.className = 'label';
    perfLabel.style.cssText = 'margin-bottom:4px;margin-top:4px;';
    perfLabel.textContent = 'Performance';
    container.appendChild(perfLabel);

    const perfGrid = document.createElement('div');
    perfGrid.className = 'entity-grid';
    perfGrid.appendChild(
      this._makeField('metrics_entity', 'vLLM metrics entity', 'text', '', false, service),
    );
    container.appendChild(perfGrid);

    // Info sensors
    const infoLabel = document.createElement('div');
    infoLabel.className = 'label';
    infoLabel.style.cssText = 'margin-bottom:4px;margin-top:8px;';
    infoLabel.textContent = 'Info';
    container.appendChild(infoLabel);

    const infoGrid = document.createElement('div');
    infoGrid.className = 'entity-grid';
    [
      ['model_entity', 'Model entity'],
      ['uptime_entity', 'Uptime entity'],
    ].forEach(([key, lbl]) => {
      infoGrid.appendChild(this._makeField(key, lbl, 'text', '', false, service));
    });
    container.appendChild(infoGrid);

    return container;
  }

  // ── Tab: Actions ────────────────────────────

  private _makeTabActions(service: ServiceConfig): HTMLDivElement {
    const container = document.createElement('div');

    const hint = document.createElement('div');
    hint.className = 'label';
    hint.style.marginBottom = '8px';
    hint.textContent = 'Service calls (HA service id) — leave blank to hide the button.';
    container.appendChild(hint);

    const grid = document.createElement('div');
    grid.className = 'entity-grid';
    const actionKeys: [string, string][] = [
      ['start_service', 'Start'],
      ['stop_service', 'Stop'],
      ['restart_service', 'Restart'],
      ['logs_service', 'Logs'],
    ];
    actionKeys.forEach(([key, lbl]) => {
      grid.appendChild(
        this._makeField(key, lbl, 'text', 'shell_command.service_start', false, service),
      );
    });
    container.appendChild(grid);

    return container;
  }

  // ── Add service button ──────────────────────

  private _createAddServiceBtn(): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.className = 'btn-add';
    btn.textContent = '+ Add Service';
    btn.addEventListener('click', () => {
      const services = this._config.services || [];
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

  // ── Field builders ──────────────────────────

  private _makeField(
    key: string,
    label: string,
    type: string,
    placeholder: string,
    isInt: boolean,
    obj: Record<string, any>,
  ): HTMLDivElement {
    const fieldDiv = document.createElement('div');
    fieldDiv.className = 'field';

    // Try ha-textfield (HA native component); fall back to native <input>
    const useField = customElements.get('ha-textfield') !== undefined;
    let valueEl: HTMLElement | null = null;

    const update = () => {
      if (!valueEl) return;
      const raw = (valueEl as any).value ?? '';
      const val = type === 'number' ? (Number(raw) > 0 ? Number(raw) : '') : raw;
      (obj as any)[key] = val === '' || val === null ? undefined : val;
      this._fireConfigChanged();
    };

    if (useField) {
      const tf = document.createElement('ha-textfield') as HTMLElement;
      valueEl = tf;
      tf.setAttribute('label', label);
      tf.setAttribute('name', key);
      tf.setAttribute('fullwidth', '');
      if (type === 'number') {
        tf.setAttribute('type', 'number');
        tf.setAttribute('min', isInt ? '1' : '0');
      } else {
        tf.setAttribute('type', 'text');
      }
      tf.setAttribute('placeholder', placeholder || '');
      (tf as HTMLElement & { value?: string }).value = obj[key] ?? '';
      tf.addEventListener('valuechanged', update);
      tf.addEventListener('change', update);
      fieldDiv.appendChild(tf);
      this._track(tf, obj, key, type);
      return fieldDiv;
    }

    // Fallback: native input
    const labelEl = document.createElement('label');
    labelEl.className = 'label';
    labelEl.textContent = label;

    const fallbackInput = document.createElement('input') as HTMLInputElement;
    valueEl = fallbackInput;
    fallbackInput.type = type;
    fallbackInput.placeholder = placeholder;
    fallbackInput.value = obj[key] ?? '';
    if (type === 'number') {
      fallbackInput.min = isInt ? '1' : '0';
    }
    fallbackInput.addEventListener('change', update);

    fieldDiv.appendChild(labelEl);
    fieldDiv.appendChild(fallbackInput);
    this._track(fallbackInput as HTMLElement, obj, key, type);
    return fieldDiv;
  }

  private _makeSelect(
    key: string,
    label: string,
    options: { value: string; label: string }[],
    obj: Record<string, any>,
  ): HTMLDivElement {
    const fieldDiv = document.createElement('div');
    fieldDiv.className = 'field';

    const labelEl = document.createElement('label');
    labelEl.className = 'label';
    labelEl.textContent = label;

    const haSelect = document.createElement('ha-select');
    (haSelect as any).label = label;
    const currentVal = obj[key] ?? options[0]?.value ?? '';
    const selectedIdx = options.findIndex((o) => o.value === currentVal);
    options.forEach((opt) => {
      const item = document.createElement('mwc-list-item');
      item.textContent = opt.label;
      haSelect.appendChild(item);
    });
    // Set selection AFTER building options (fix: was setting during loop causing NaN)
    (haSelect as any).selected = selectedIdx;
    haSelect.addEventListener('change', () => {
      const idx = (haSelect as any).selected ?? 0;
      const val = options[idx]?.value ?? options[0]?.value;
      obj[key] = val;
      this._fireConfigChanged();
    });

    fieldDiv.appendChild(labelEl);
    fieldDiv.appendChild(haSelect);
    this._track(haSelect, obj, key, 'select');
    return fieldDiv;
  }

  private _makeToggle(key: string, label: string, obj: Record<string, any>): HTMLDivElement {
    const div = document.createElement('div');

    const lbl = document.createElement('label');
    lbl.className = 'tog-label';

    const sw = document.createElement('ha-switch');
    (sw as any).checked = !!(obj as any)[key];
    sw.addEventListener('change', () => {
      (obj as any)[key] = (sw as any).checked === true ? true : false;
      this._fireConfigChanged();
    });

    const span = document.createElement('span');
    span.textContent = label;

    lbl.appendChild(sw);
    lbl.appendChild(span);
    div.appendChild(lbl);
    this._track(sw, obj, key, 'switch');
    return div;
  }

  // ── Section helpers ─────────────────────────

  private _makeSection(title: string, sub = false): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'section';
    if (sub) div.style.fontSize = '0.7rem';
    div.textContent = title;
    return div;
  }

  private _helpBox(): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'help-box';
    div.innerHTML = `
      <p style="margin: 0 0 6px 0; font-weight: 600; color: var(--primary-text-color, #000);">
        ℹ️ Configuration Help
      </p>
      <p style="margin: 0 0 4px 0;"><strong>Server:</strong> Define your AI server name and connection type.</p>
      <p style="margin: 0 0 4px 0;"><strong>Server Metrics:</strong> Shared metrics (GPU, RAM, temperature) displayed once for all services.</p>
      <p style="margin: 0 0 4px 0;"><strong>Services:</strong> Add each AI service (vLLM, Ollama, etc.) with its container name and associated HA entities.</p>
      <p style="margin: 0 0 4px 0;"><strong>Display Options:</strong> Customize which metrics and info to show.</p>
      <p style="margin: 0; color: var(--secondary-text-color);">Entity IDs can be left blank — the card will show a placeholder when no entity is set.</p>
    `;
    return div;
  }

  private _fireConfigChanged(): void {
    try {
      this.dispatchEvent(
        new CustomEvent('config-changed', {
          bubbles: true,
          composed: true,
          detail: { config: this._config as LlmServerCardConfig },
        }),
      );
    } catch {
      // ignore
    }
  }
}

// Register the custom element immediately
if (!customElements.get(EDITOR_NAME)) {
  customElements.define(EDITOR_NAME, LlmServerCardEditor);
}

export default LlmServerCardEditor;
