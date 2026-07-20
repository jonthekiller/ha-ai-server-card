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
  gpu_entity?: string;
  memory_entity?: string;
  cpu_entity?: string;
  model_entity?: string;
  uptime_entity?: string;
  start_service?: string;    // e.g., "shell_command.vllm_start"
  stop_service?: string;     // e.g., "shell_command.vllm_stop"
  restart_service?: string;  // e.g., "shell_command.vllm_restart"
  logs_service?: string;     // e.g., "shell_command.vllm_logs"
  icon?: string;
  color?: string;
}

/**
 * Server configuration
 */
export interface ServerConfig {
  name: string;
  ip?: string;
  connection_type?: 'shell_command' | 'ssh_addon' | 'docker_api';
}

/**
 * Display options
 */
export interface DisplayOptions {
  show_gpu?: boolean;
  show_memory?: boolean;
  show_cpu?: boolean;
  show_uptime?: boolean;
  show_model?: boolean;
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