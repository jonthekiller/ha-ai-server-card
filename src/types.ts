/**
 * Service status enum
 */
export type ServiceStatus = 'running' | 'stopped' | 'restarting' | 'paused' | 'unknown';

/**
 * GPU metrics data
 */
export interface GpuMetrics {
  usage_percent: number;
  memory_used: number;    // MB
  memory_total: number;   // MB
  temperature: number;    // Celsius
}

/**
 * System metrics data
 */
export interface SystemMetrics {
  cpu_percent: number;
  memory_used: number;    // MB
  memory_total: number;   // MB
}

/**
 * Service information
 */
export interface ServiceInfo {
  name: string;
  status: ServiceStatus;
  container_name: string;
  model?: string;
  gpu_metrics?: GpuMetrics;
  system_metrics?: SystemMetrics;
  uptime?: string;
}

/**
 * Server information
 */
export interface ServerInfo {
  name: string;
  status: ServiceStatus;
  services: ServiceInfo[];
}