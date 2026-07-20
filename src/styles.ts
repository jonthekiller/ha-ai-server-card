import { css } from 'lit';

/**
 * Mushroom-inspired card styles
 */
export const cardStyles = css`
  /* === Card container === */
  ha-card {
    padding: 16px;
    font-family: var(--paper-font-common-base, 'Roboto', sans-serif);
  }

  /* === Header === */
  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
  }

  .header-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 1.2rem;
    font-weight: 500;
    color: var(--primary-text-color, #212121);
  }

  .header-icon {
    font-size: 1.4rem;
    color: var(--primary-color, #03a9f4);
  }

  /* === Status badges === */
  .status-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 12px;
    border-radius: 16px;
    font-size: 0.8rem;
    font-weight: 500;
    letter-spacing: 0.02em;
  }

  .status-badge.running {
    background: color-mix(in srgb, var(--primary-color, #03a9f4) 12%, transparent);
    color: var(--primary-color, #03a9f4);
  }

  .status-badge.stopped {
    background: color-mix(in srgb, #f44336 12%, transparent);
    color: #f44336;
  }

  .status-badge.restarting {
    background: color-mix(in srgb, #ff9800 12%, transparent);
    color: #ff9800;
  }

  .status-badge.unknown {
    background: color-mix(in srgb, #9e9e9e 12%, transparent);
    color: #9e9e9e;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    animation: pulse 2s ease-in-out infinite;
  }

  .status-dot.running { background: var(--primary-color, #03a9f4); }
  .status-dot.stopped { background: #f44336; animation: none; }
  .status-dot.restarting { background: #ff9800; }
  .status-dot.unknown { background: #9e9e9e; animation: none; }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.4; }
  }

  /* === Services grid === */
  .services-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 12px;
  }

  /* === Service card === */
  .service-card {
    background: var(--card-background, var(--secondary-background-color, #ffffff));
    border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
    border-radius: 12px;
    padding: 14px;
    transition: box-shadow 0.2s ease;
  }

  .service-card:hover {
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  }

  .service-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
  }

  .service-name {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 1rem;
    font-weight: 500;
    color: var(--primary-text-color, #212121);
  }

  .service-icon {
    font-size: 1.2rem;
    color: var(--primary-color, #03a9f4);
  }

  .service-model {
    font-size: 0.75rem;
    color: var(--secondary-text-color, #757575);
    margin-top: 2px;
  }

  /* === Metrics bars === */
  .metrics-container {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 12px 0;
  }

  .metric-row {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .metric-label {
    display: flex;
    justify-content: space-between;
    font-size: 0.75rem;
    color: var(--secondary-text-color, #757575);
  }

  .metric-bar {
    height: 6px;
    background: var(--divider-color, rgba(0, 0, 0, 0.12));
    border-radius: 3px;
    overflow: hidden;
  }

  .metric-fill {
    height: 100%;
    border-radius: 3px;
    transition: width 0.5s ease;
  }

  .metric-fill.gpu {
    background: linear-gradient(90deg, #4caf50, #2196f3);
  }

  .metric-fill.memory {
    background: linear-gradient(90deg, #2196f3, #9c27b0);
  }

  .metric-fill.cpu {
    background: linear-gradient(90deg, #ff9800, #f44336);
  }

  .metric-fill.warning {
    background: linear-gradient(90deg, #ff9800, #ff5722);
  }

  .metric-fill.critical {
    background: linear-gradient(90deg, #f44336, #b71c1c);
  }

  /* === Action buttons === */
  .action-buttons {
    display: flex;
    gap: 8px;
    margin-top: 12px;
  }

  .action-btn {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 8px 12px;
    border: none;
    border-radius: 8px;
    font-size: 0.8rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s ease;
    color: white;
  }

  .action-btn:active {
    transform: scale(0.95);
  }

  .action-btn.start {
    background: var(--primary-color, #03a9f4);
  }

  .action-btn.stop {
    background: #f44336;
  }

  .action-btn.restart {
    background: #ff9800;
  }

  .action-btn.logs {
    background: #9e9e9e;
  }

  .action-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  /* === Uptime === */
  .uptime {
    font-size: 0.75rem;
    color: var(--secondary-text-color, #757575);
    margin-top: 8px;
    display: flex;
    align-items: center;
    gap: 4px;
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
    to { transform: rotate(360deg); }
  }

  /* === Empty state === */
  .empty-state {
    text-align: center;
    padding: 32px;
    color: var(--secondary-text-color, #757575);
  }

  /* === Compact mode === */
  .compact .services-grid {
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  }

  .compact .service-card {
    padding: 10px;
  }

  .compact .metrics-container {
    margin: 8px 0;
  }

  /* === Refresh button === */
  .refresh-btn {
    background: none;
    border: none;
    cursor: pointer;
    padding: 4px;
    border-radius: 4px;
    color: var(--secondary-text-color, #757575);
    transition: color 0.2s ease;
  }

  .refresh-btn:hover {
    color: var(--primary-color, #03a9f4);
  }

  .refresh-btn.spinning ha-icon {
    animation: spin 1s linear infinite;
  }
`;