/**
 * Card constants
 */
export const CARD_NAME = 'llm-server-card';
export const CARD_VERSION = '1.0.0';
export const EDITOR_NAME = 'llm-server-card-editor';

/**
 * Default configuration values
 */
export const DEFAULT_REFRESH_INTERVAL = 30; // seconds
export const DEFAULT_SHOW_GPU = true;
export const DEFAULT_SHOW_MEMORY = true;
export const DEFAULT_SHOW_CPU = false;

/**
 * Service status colors
 */
export const STATUS_COLORS = {
  running: '#4caf50',
  stopped: '#f44336',
  restarting: '#ff9800',
  paused: '#2196f3',
  unknown: '#9e9e9e',
} as const;

/**
 * Service status icons
 */
export const STATUS_ICONS = {
  running: 'mdi:check-circle',
  stopped: 'mdi:cancel',
  restarting: 'mdi:refresh',
  paused: 'mdi:pause-circle',
  unknown: 'mdi:help-circle',
} as const;

/**
 * Action service mappings
 */
export const ACTION_ICONS = {
  start: 'mdi:play',
  stop: 'mdi:stop',
  restart: 'mdi:restart',
  logs: 'mdi:text-box',
} as const;