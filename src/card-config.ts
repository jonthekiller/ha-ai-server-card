/**
 * Card configuration types
 */

/**
 * Service configuration
 */
export interface ServiceConfig {
  name: string;
  container: string;
  status_entity?: string;
  // GPU metrics
  gpu_entity?: string;
  vram_entity?: string;
  temperature_entity?: string;
  // System metrics
  memory_entity?: string;
  cpu_entity?: string;
  // Inference metrics
  tps_entity?: string;        // tokens per second
  context_entity?: string;    // current context length
  // Info
  model_entity?: string;
  uptime_entity?: string;
  // vLLM performance metrics (single JSON sensor)
  metrics_entity?: string;
  // Actions
  start_service?: string;     // e.g., "shell_command.vllm_start"
  stop_service?: string;      // e.g., "shell_command.vllm_stop"
  restart_service?: string;   // e.g., "shell_command.vllm_restart"
  logs_service?: string;      // e.g., "shell_command.vllm_logs"
  // Style
  icon?: string;
  color?: string;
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
 * Server configuration
 */
export interface ServerConfig {
  name: string;
  ip?: string;
  connection_type?: 'shell_command' | 'ssh_addon' | 'docker_api';
  metrics?: ServerMetrics;
}

/**
 * Display options
 */
export interface DisplayOptions {
  show_gpu?: boolean;
  show_vram?: boolean;
  show_temperature?: boolean;
  show_memory?: boolean;
  show_cpu?: boolean;
  show_tps?: boolean;
  show_context?: boolean;
  show_uptime?: boolean;
  show_model?: boolean;
  show_actions?: boolean;
  refresh_interval?: number;
  compact?: boolean;
}

/**
 * Main card configuration
 */
export interface LlmServerCardConfig {
  type: string;
  title?: string;
  server: ServerConfig;
  services: ServiceConfig[];
  options?: DisplayOptions;
}