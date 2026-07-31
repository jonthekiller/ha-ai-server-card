import { ServiceStatus } from './types';

/**
 * Format a percentage value with color class
 */
export function getMetricColorClass(value: number): string {
  if (value >= 90) return 'critical';
  if (value >= 75) return 'warning';
  return 'normal';
}

/**
 * Format bytes to human readable
 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

/**
 * Format gigabytes
 */
export function formatGigabytes(bytes: number): string {
  return formatBytes(bytes * 1024 * 1024);
}

/**
 * Format temperature with °C
 */
export function formatTemperature(celsius: number): string {
  return `${Math.round(celsius)}°C`;
}

/**
 * Format tokens per second
 */
export function formatTPS(value: number): string {
  return `${Math.round(value)} tok/s`;
}

/**
 * Format context length
 */
export function formatContext(current: number, max: number): string {
  return `${current.toLocaleString()} / ${max.toLocaleString()}`;
}

/**
 * Format uptime string
 */
export function formatUptime(seconds: number): string {
  if (seconds < 0) return 'Unknown';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/**
 * Get status icon for a service
 */
export function getStatusIcon(status: ServiceStatus): string {
  switch (status) {
    case 'running': return 'mdi:check-circle';
    case 'stopped': return 'mdi:cancel';
    case 'restarting': return 'mdi:refresh';
    default: return 'mdi:help-circle';
  }
}

/**
 * Get default icon for a service based on name
 */
export function getServiceIcon(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('vllm') || lower.includes('llm')) return 'mdi:robot';
  if (lower.includes('ollama')) return 'mdi:brain';
  if (lower.includes('diffusion') || lower.includes('comfy')) return 'mdi:image';
  if (lower.includes('llama')) return 'mdi:lambda';
  return 'mdi:server';
}

/**
 * Parse docker status string to ServiceStatus
 */
export function parseDockerStatus(status: string): ServiceStatus {
  const lower = status.toLowerCase();
  if (lower.includes('running')) return 'running';
  if (lower.includes('exited') || lower.includes('dead')) return 'stopped';
  if (lower.includes('restarting') || lower.includes('created')) return 'restarting';
  return 'unknown';
}

/**
 * Debounce function
 */
export function debounce<T extends (...args: unknown[]) => void>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: number | undefined;
  return (...args: Parameters<T>) => {
    clearTimeout(timeout);
    timeout = window.setTimeout(() => func(...args), wait);
  };
}

/**
 * Check if a service string is valid (domain.service)
 */
export function isValidService(service: string | undefined): boolean {
  return !!service && service.includes('.');
}

/**
 * Parse service string to domain and service name
 */
export function parseService(service: string): { domain: string; service: string } {
  const [domain, svc] = service.split('.');
  return { domain, service: svc };
}