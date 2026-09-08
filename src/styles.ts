import { css } from 'lit';

/**
 * Mushroom-inspired card styles - advanced
 */
export const cardStyles = css`
  /* === Card container === */
  ha-card {
    padding: 0;
    overflow: hidden;
    font-family: var(--paper-font-common-base, 'Roboto', sans-serif);
    background: var(--card-background-color, var(--primary-background-color, #ffffff));
  }

  /* === Header === */
  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 16px 12px;
    border-bottom: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
  }

  .header-title {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 1.15rem;
    font-weight: 600;
    color: var(--primary-text-color, #212121);
    line-height: 1;
  }

  .header-title ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--primary-color, #03a9f4);
    width: 20px;
    height: 20px;
    min-width: 20px;
    flex-shrink: 0;
  }

  .header-meta {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 0.8rem;
    color: var(--secondary-text-color, #757575);
  }

  .header-time {
    font-size: 0.7rem;
    color: var(--secondary-text-color, #757575);
    opacity: 0.7;
  }

  /* === Server metrics grid === */
  .server-metrics-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
  }

  /* === Multi-server section header === */
  .server-section-header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px 6px;
    margin-top: 4px;
    border-top: 2px solid var(--divider-color, rgba(0, 0, 0, 0.1));
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--primary-text-color, #212121);
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }

  .server-section-header:first-of-type {
    border-top: none;
    margin-top: 0;
  }

  .server-ip {
    margin-left: auto;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--secondary-text-color, #757575);
    text-transform: none;
    letter-spacing: normal;
  }

  .server-metric-item {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .server-metric-header {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.75rem;
  }

  .server-metric-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    min-width: 20px;
    flex-shrink: 0;
  }

  .server-metric-icon ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    color: var(--secondary-text-color, #757575);
  }

  .server-metric-label {
    color: var(--secondary-text-color, #757575);
    min-width: 32px;
  }

  .server-metric-value {
    margin-left: auto;
    font-weight: 500;
    color: var(--primary-text-color, #212121);
  }

  .server-metric-value.warning {
    color: #ff9800;
  }

  .server-metric-value.critical {
    color: #f44336;
  }

  .server-metric-track {
    height: 6px;
    background: var(--divider-color, rgba(0, 0, 0, 0.08));
    border-radius: 3px;
    overflow: hidden;
  }

  .server-metric-fill {
    height: 100%;
    background: var(--primary-color, #03a9f4);
    border-radius: 3px;
    transition: width 0.4s ease;
  }

  .server-metric-fill.warning {
    background: #ff9800;
  }

  .server-metric-fill.critical {
    background: #f44336;
  }

  /* === Services grid === */
  .services-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 12px;
    padding: 12px 16px 16px;
  }

  .services-grid.compact {
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 8px;
    padding: 8px 16px 12px;
  }

  /* === Service card - Mushroom style === */
  .service-card {
    position: relative;
    background: var(--card-secondary-background-color, var(--secondary-background-color, #f5f5f5));
    border-radius: 12px;
    padding: 14px;
    border-left: 4px solid var(--service-color, var(--primary-color, #03a9f4));
    transition:
      transform 0.2s ease,
      box-shadow 0.2s ease,
      border-color 0.3s ease;
    animation: card-fade-in 0.3s ease-out;
  }

  @keyframes card-fade-in {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .service-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
  }

  /* === Service header with icon circle === */
  .service-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
    cursor: pointer;
    user-select: none;
  }

  .service-header-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .service-header-right ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .service-chevron {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    min-width: 20px;
    color: var(--secondary-text-color, #757575);
    transition: transform 0.2s ease;
  }

  .service-chevron.expanded {
    transform: rotate(180deg);
  }

  /* === Service body (expand/collapse) === */
  .service-body {
    overflow: hidden;
    transition:
      max-height 0.3s ease,
      opacity 0.25s ease;
    max-height: 0;
    opacity: 0;
    pointer-events: none;
  }

  .service-body.expanded {
    max-height: 600px;
    opacity: 1;
    pointer-events: auto;
  }

  .service-title {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .service-icon-circle {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: color-mix(
      in srgb,
      var(--service-color, var(--primary-color, #03a9f4)) 15%,
      transparent
    );
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .service-icon-circle ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--service-color, var(--primary-color, #03a9f4));
    width: 20px;
    height: 20px;
  }

  .service-name {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--primary-text-color, #212121);
    line-height: 1.2;
  }

  .service-subtitle {
    font-size: 0.75rem;
    color: var(--secondary-text-color, #757575);
    margin-top: 2px;
  }

  /* === Status indicator === */
  .status-indicator {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.75rem;
    font-weight: 500;
    padding: 3px 10px;
    border-radius: 12px;
    transition:
      background 0.3s ease,
      transform 0.3s ease;
  }

  .status-indicator.flash {
    animation: status-flash 0.6s ease-out;
  }

  @keyframes status-flash {
    0% {
      transform: scale(1);
    }
    15% {
      transform: scale(1.25);
    }
    40% {
      transform: scale(0.95);
    }
    70% {
      transform: scale(1.05);
    }
    100% {
      transform: scale(1);
    }
  }

  .status-indicator.running {
    background: color-mix(in srgb, #4caf50 12%, transparent);
    color: #4caf50;
  }

  .status-indicator.stopped {
    background: color-mix(in srgb, #f44336 12%, transparent);
    color: #f44336;
  }

  .status-indicator.restarting {
    background: color-mix(in srgb, #ff9800 12%, transparent);
    color: #ff9800;
  }

  .status-indicator.starting {
    background: color-mix(in srgb, #03a9f4 12%, transparent);
    color: #03a9f4;
  }

  .status-indicator.unknown {
    background: color-mix(in srgb, #9e9e9e 12%, transparent);
    color: #9e9e9e;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .status-dot.running {
    background: #4caf50;
    animation: status-pulse 2s ease-in-out infinite;
    box-shadow: 0 0 6px color-mix(in srgb, #4caf50 60%, transparent);
  }

  .status-dot.stopped {
    background: #f44336;
  }

  .status-dot.restarting {
    background: #ff9800;
    animation: status-pulse 1s ease-in-out infinite;
  }

  .status-dot.starting {
    background: #03a9f4;
    animation: status-pulse 1s ease-in-out infinite;
  }

  .status-dot.unknown {
    background: #9e9e9e;
  }

  @keyframes status-pulse {
    0%,
    100% {
      opacity: 1;
      transform: scale(1);
    }
    50% {
      opacity: 0.5;
      transform: scale(0.85);
    }
  }

  /* === Model badge === */
  .model-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 0.7rem;
    color: var(--secondary-text-color, #757575);
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 8%, transparent);
    padding: 2px 8px;
    border-radius: 8px;
    margin-top: 8px;
  }

  .model-badge ha-icon {
    width: 24px;
    height: 24px;
  }

  /* === Metrics container === */
  .metrics-container {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 10px 0;
  }

  /* === Performance section === */
  .perf-section {
    margin: 10px 0 0;
    padding-top: 10px;
    border-top: 1px solid var(--divider-color, rgba(0, 0, 0, 0.08));
  }

  .perf-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .perf-info {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.75rem;
    padding: 6px 8px;
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 6%, transparent);
    border-radius: 8px;
  }

  .perf-info.warning {
    background: color-mix(in srgb, #ff9800 12%, transparent);
  }

  .perf-info ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    min-width: 16px;
    color: var(--primary-color, #03a9f4);
    flex-shrink: 0;
  }

  .perf-info .perf-label {
    color: var(--secondary-text-color, #757575);
    font-size: 0.75rem;
  }

  .perf-info.warning ha-icon {
    color: #ff9800;
  }

  .perf-label {
    color: var(--secondary-text-color, #757575);
  }

  .perf-value {
    margin-left: auto;
    font-weight: 600;
    color: var(--primary-text-color, #212121);
  }

  .perf-bar {
    grid-column: 1 / -1;
  }

  /* === Metric row - Mushroom gauge style === */
  .metric-row {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .metric-header {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.75rem;
  }

  .metric-icon-wrap {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    min-width: 16px;
    flex-shrink: 0;
  }

  .metric-icon-wrap ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    color: var(--secondary-text-color, #757575);
  }

  .metric-label {
    min-width: 36px;
    color: var(--secondary-text-color, #757575);
  }

  .metric-value {
    margin-left: auto;
    font-weight: 500;
    color: var(--primary-text-color, #212121);
  }

  .metric-track {
    height: 6px;
    background: var(--divider-color, rgba(0, 0, 0, 0.08));
    border-radius: 3px;
    overflow: hidden;
  }

  .metric-fill {
    height: 100%;
    border-radius: 3px;
    transition:
      width 0.6s cubic-bezier(0.4, 0, 0.2, 1),
      background 0.4s ease;
  }

  .metric-fill.normal {
    background: linear-gradient(90deg, var(--primary-color, #03a9f4), #4caf50);
  }

  .metric-fill.warning {
    background: linear-gradient(90deg, var(--primary-color, #03a9f4), #ff9800);
  }

  .metric-fill.critical {
    background: linear-gradient(90deg, #ff9800, #f44336);
  }

  /* === Info row (TPS, context) === */
  .info-row {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.75rem;
    color: var(--secondary-text-color, #757575);
    padding: 4px 0;
  }

  .info-row ha-icon {
    width: 24px;
    height: 24px;
    color: var(--primary-color, #03a9f4);
  }

  .info-value {
    font-weight: 500;
    color: var(--primary-text-color, #212121);
  }

  /* === Info grid (multiple info items) === */
  .info-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px 12px;
    margin: 8px 0;
  }

  /* === Action buttons - Mushroom chip style === */
  .service-actions {
    display: flex;
    gap: 6px;
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid var(--divider-color, rgba(0, 0, 0, 0.08));
  }

  .action-chip {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 12px;
    border: none;
    border-radius: 16px;
    font-size: 0.75rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s ease;
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 10%, transparent);
    color: var(--primary-color, #03a9f4);
  }

  .action-chip:hover {
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 20%, transparent);
    transform: scale(1.05);
  }

  .action-chip:active {
    transform: scale(0.95);
  }

  .action-chip:disabled {
    opacity: 0.4;
    cursor: not-allowed;
    transform: none;
  }

  .action-chip.danger {
    background: color-mix(in srgb, #f44336 10%, transparent);
    color: #f44336;
  }

  .action-chip.danger:hover {
    background: color-mix(in srgb, #f44336 20%, transparent);
  }

  .action-chip.warning {
    background: color-mix(in srgb, #ff9800 10%, transparent);
    color: #ff9800;
  }

  .action-chip.warning:hover {
    background: color-mix(in srgb, #ff9800 20%, transparent);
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

  .service-uptime ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    flex-shrink: 0;
  }

  .entity-warning {
    display: flex !important;
    align-items: center !important;
    justify-content: center !important;
    width: 16px !important;
    height: 16px !important;
    color: #ff9800 !important;
    margin-left: 4px;
    flex-shrink: 0;
  }

  /* === Loading state === */
  .loading {
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 32px;
  }

  .loading-spinner {
    width: 24px;
    height: 24px;
    border: 3px solid var(--divider-color, rgba(0, 0, 0, 0.12));
    border-top-color: var(--primary-color, #03a9f4);
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  /* === Empty state === */
  .empty-state {
    text-align: center;
    padding: 32px;
    color: var(--secondary-text-color, #757575);
  }

  /* === Refresh button === */
  .refresh-btn {
    background: none;
    border: none;
    cursor: pointer;
    padding: 4px;
    border-radius: 4px;
    color: var(--secondary-text-color, #757575);
    transition:
      color 0.2s ease,
      transform 0.3s ease;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .refresh-btn ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
  }

  .refresh-btn:hover {
    color: var(--primary-color, #03a9f4);
  }

  .refresh-btn.spinning ha-icon {
    animation: spin 1s linear infinite;
  }

  /* === Toast notification === */
  .card-toast {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px;
    margin: 8px 12px 12px;
    border-radius: 8px;
    font-size: 0.8rem;
    font-weight: 500;
    animation: toast-fade-in 0.3s ease-out;
  }

  .card-toast ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    flex-shrink: 0;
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

  /* === Log viewer modal === */
  .log-modal {
    position: fixed;
    inset: 0;
    z-index: 9999;
    background: color-mix(in srgb, #000 55%, transparent);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    animation: toast-fade-in 0.2s ease-out;
  }

  .log-modal-box {
    display: flex;
    flex-direction: column;
    width: min(1100px, 100%);
    height: min(75vh, 800px);
    background: var(--primary-background-color, #1e1e1e);
    border-radius: 12px;
    overflow: hidden;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  }

  .log-modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--divider-color, rgba(0, 0, 0, 0.2));
    flex-shrink: 0;
  }

  .log-modal-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--primary-text-color, #fff);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .log-modal-title ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    min-width: 20px;
    color: var(--primary-color, #03a9f4);
  }

  .log-modal-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .log-modal-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border: none;
    border-radius: 8px;
    font-size: 0.78rem;
    font-weight: 500;
    font-family: inherit;
    cursor: pointer;
    color: var(--secondary-text-color, #aaa);
    background: color-mix(in srgb, var(--primary-text-color, #fff) 8%, transparent);
    transition:
      background 0.2s ease,
      color 0.2s ease;
  }

  .log-modal-btn:hover:not(:disabled) {
    background: color-mix(in srgb, var(--primary-text-color, #fff) 16%, transparent);
    color: var(--primary-text-color, #fff);
  }

  .log-modal-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .log-modal-btn ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
  }

  .log-modal-btn ha-icon.spinning {
    animation: spin 1s linear infinite;
  }

  .log-modal-btn[active] {
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 25%, transparent);
    color: var(--primary-color, #03a9f4);
  }

  .log-modal-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 16px;
    border-bottom: 1px solid var(--divider-color, rgba(0, 0, 0, 0.2));
    flex-shrink: 0;
  }

  .log-filter-wrap {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
    min-width: 0;
    max-width: 420px;
  }

  .log-filter-wrap > ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    min-width: 16px;
    color: var(--secondary-text-color, #aaa);
  }

  .log-filter {
    width: 100%;
    min-width: 0;
    padding: 6px 26px 6px 10px;
    border-radius: 8px;
    border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.2));
    background: color-mix(in srgb, var(--primary-text-color, #fff) 6%, transparent);
    color: var(--primary-text-color, #fff);
    font-family: inherit;
    font-size: 0.78rem;
    outline: none;
    transition: border-color 0.2s ease;
  }

  .log-filter::placeholder {
    color: var(--secondary-text-color, #aaa);
    opacity: 0.8;
  }

  .log-filter:focus {
    border-color: var(--primary-color, #03a9f4);
  }

  .log-filter:disabled {
    opacity: 0.4;
  }

  .log-filter-clear {
    position: absolute;
    right: 5px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--secondary-text-color, #aaa);
    cursor: pointer;
  }

  .log-filter-clear:hover {
    color: var(--primary-text-color, #fff);
  }

  .log-modal-tools {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .log-count {
    font-size: 0.72rem;
    font-family: var(--font-family-monospace, 'SFMono-Regular', Consolas, monospace);
    color: var(--secondary-text-color, #aaa);
    white-space: nowrap;
  }

  .log-modal-body {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .log-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 12px 16px 16px;
  }

  .log-modal-content {
    margin: 0;
    font-family: var(--font-family-monospace, 'SFMono-Regular', Consolas, 'Liberation Mono',
      Menlo, monospace);
    font-size: 0.72rem;
    line-height: 1.55;
    color: var(--primary-text-color, #d4d4d4);
    white-space: pre-wrap;
    word-break: break-word;
    background: transparent;
  }

  /* Log token highlighting */
  .log-ts {
    color: #7d8590;
  }

  .log-lvl {
    font-weight: 600;
  }

  .log-lvl-error,
  .log-lvl-fatal,
  .log-lvl-critical,
  .log-lvl-severe {
    color: #f85149;
  }

  .log-lvl-warn {
    color: #e3b341;
  }

  .log-lvl-info {
    color: #58a6ff;
  }

  .log-lvl-debug,
  .log-lvl-trace {
    color: #8b949e;
  }

  .log-url {
    color: #58a6ff;
  }

  .log-key {
    color: #7ee0e2;
  }

  .log-str {
    color: #95d5a5;
  }

  .log-num {
    color: #d2b48c;
  }

  .log-err {
    color: #f85149;
  }

  .log-modal-loading {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    height: 100%;
    color: var(--secondary-text-color, #aaa);
    font-size: 0.85rem;
  }

  .log-modal-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    height: 100%;
    color: var(--secondary-text-color, #aaa);
    font-size: 0.85rem;
    text-align: center;
  }

  .log-modal-empty ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
  }

  .log-modal-error-banner {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    margin-bottom: 10px;
    border-radius: 8px;
    font-size: 0.78rem;
    font-weight: 500;
    background: color-mix(in srgb, #f44336 12%, transparent);
    color: #f44336;
  }

  .log-modal-error-banner ha-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    min-width: 18px;
    color: #f44336;
  }
`;
