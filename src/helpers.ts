/**
 * Format a percentage value with color class
 */
export function getMetricColorClass(value: number): string {
  if (value >= 90) return 'critical';
  if (value >= 75) return 'warning';
  return 'normal';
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