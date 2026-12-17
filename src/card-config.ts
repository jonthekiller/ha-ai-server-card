/**
 * Card configuration types
 */

/**
 * Custom action definition
 */
export interface CustomAction {
  /** Display label */
  name: string;
  /** Service to call (e.g. "notify.messenger") */
  service: string;
  /** Optional icon override (e.g. "mdi:message") */
  icon?: string;
}

/**
 * Service configuration
 */
export interface ServiceConfig {
  name: string;
  /** Which server this service belongs to (index into servers[]). Default: 0 */
  server_index?: number;
  // vLLM performance metrics (single JSON sensor) — also provides status, model, uptime
  metrics_entity?: string;
  // Actions (per-service)
  start_service?: string;
  stop_service?: string;
  restart_service?: string;
  // Docker container name on the LLM server — the Logs button opens a
  // full-width log modal (requires the `ai_server` HA integration).
  logs_target?: string;
  // Number of log lines to fetch (1-1000, default 200 — enforced by the service)
  logs_lines?: number;
  // Style
  icon?: string;
  color?: string;
  // SparkDash source (requires the server's `sparkdash` block). When set,
  // status/model/performance come from SparkDash instead of `metrics_entity`.
  sparkdash_port?: number;
  // SparkDash model launcher id — enables Start/Stop through SparkDash
  sparkdash_launcher?: string;
}

/**
 * Server metrics configuration (shared across all services)
 */
export interface ServerMetrics {
  gpu_entity?: string;
  memory_entity?: string;
  temperature_entity?: string;
}

/**
 * SparkDash server-level configuration (URL/token live in HA's ai_server YAML)
 */
export interface ServerSparkdash {
  /** SparkDash spark id, e.g. "gx10" */
  spark_id: string;
  /** Auto-list LLM ports from SparkDash as services (explicit services win) */
  discover?: boolean;
}

/**
 * Server configuration
 */
export interface ServerConfig {
  name: string;
  ip?: string;
  metrics?: ServerMetrics;
  sparkdash?: ServerSparkdash;
  customActions?: CustomAction[];
}

/**
 * Display options
 */
export interface DisplayOptions {
  show_server_metrics?: boolean;
  show_gpu?: boolean;
  show_ram?: boolean;
  show_temp?: boolean;
  show_uptime?: boolean;
  show_model?: boolean;
  show_actions?: boolean;
  show_performance?: boolean;
  show_running?: boolean;
  show_waiting?: boolean;
  show_ttft?: boolean;
  show_itl?: boolean;
  show_tps?: boolean;
  refresh_interval?: number;
  compact?: boolean;
}

/**
 * Main card configuration
 */
export interface LlmServerCardConfig {
  type: string;
  /** Single server (legacy, backward-compatible). Ignored if `servers` is present. */
  server?: ServerConfig;
  /** Multi-server array. Takes priority over `server` when present. */
  servers?: ServerConfig[];
  services: ServiceConfig[];
  options?: DisplayOptions;
  /** Optional card-level title displayed above all server sections */
  title?: string;
}
