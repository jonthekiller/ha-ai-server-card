import { ServiceStatus } from './types';
import { html, TemplateResult } from 'lit';
import { LlmServerCardConfig, ServerConfig, ServiceConfig } from './card-config';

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
 * Get status icon for a service
 */
export function getStatusIcon(status: ServiceStatus): string {
  switch (status) {
    case 'running':
      return 'mdi:check-circle';
    case 'stopped':
      return 'mdi:cancel';
    case 'restarting':
      return 'mdi:refresh';
    default:
      return 'mdi:help-circle';
  }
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
 * Format uptime seconds to human-readable string (e.g. "2d 3h 15m")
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
 * Lightweight log-line syntax highlighter (no external dependency).
 * Recognizes: timestamps, log levels, URLs, JSON keys/strings, numbers and
 * common error keywords. All content is emitted as lit text nodes, so log
 * output can never inject HTML.
 */
const LOG_TOKEN_RE = new RegExp(
  [
    // ISO-ish timestamp: 2026-08-16T12:00:00.123Z / 2026-08-16 12:00:00
    '(\\d{4}[/-]\\d{2}[/-]\\d{2}[T ]\\d{2}:\\d{2}:\\d{2}(?:[.,]\\d{1,6})?(?:Z|[+-]\\d{2}:?\\d{2})?)',
    // bracketed time: [12:00:00.123]
    '|(\\[\\d{2}:\\d{2}:\\d{2}(?:[.,]\\d{1,6})?\\])',
    // log level word
    '|\\b(ERROR|FATAL|CRITICAL|SEVERE|WARNING|WARN|INFO|DEBUG|TRACE)\\b',
    // URL
    '|(https?://[^\\s"\'`)+,;)]+)',
    // JSON key: "key":
    '|("(?:\\\\.|[^"\\\\])*"(?=\\s*:))',
    // other quoted string
    '|("(?:\\\\.|[^"\\\\])*")',
    // number
    '|(\\d+(?:\\.\\d+)*)',
    // common error keywords
    '|\\b(traceback|exception|refused|denied|killed|segfault)\\b|(time[d]?\\s*out(?:ed)?)',
  ].join(''),
  'gi',
);



function _levelClass(level: string): string {
  return `log-lvl log-lvl-${level.toLowerCase().replace('ing', '')}`;
}

export function highlightLogLine(line: string): TemplateResult {
  if (!line) return html` `;
  const parts: TemplateResult[] = [];
  LOG_TOKEN_RE.lastIndex = 0;
  let last = 0;
  let match: RegExpExecArray | null;
  let guard = 0;
  while ((match = LOG_TOKEN_RE.exec(line)) !== null) {
    if (match.index > last) {
      parts.push(html`${line.slice(last, match.index)}`);
    }
    let cls = 'log-num';
    if (match[1] || match[2]) cls = 'log-ts';
    else if (match[3]) cls = _levelClass(match[3]);
    else if (match[4]) cls = 'log-url';
    else if (match[5]) cls = 'log-key';
    else if (match[6]) cls = 'log-str';
    else if (match[8] || match[9]) cls = 'log-err';
    parts.push(html`<span class="${cls}">${match[0]}</span>`);
    last = match.index + match[0].length;
    // safety valve for pathological lines
    if (++guard > 300) break;
  }
  if (last < line.length) parts.push(html`${line.slice(last)}`);
  return html`${parts}`;
}

/* ── Multi-server helpers ────────────────────────────────────────────── */

/**
 * Normalize server config: returns the `servers[]` array if present,
 * otherwise wraps the legacy `server` field into a single-element array.
 */
export function normalizeServers(config: LlmServerCardConfig): ServerConfig[] {
  if (config.servers && config.servers.length > 0) {
    return config.servers;
  }
  // Backward compat: wrap the legacy single `server` field
  if (config.server) {
    return [config.server];
  }
  return [{ name: config.title || 'Server' }];
}

/**
 * Filter services belonging to a specific server index.
 * Services without `server_index` default to 0.
 */
export function servicesForServer(
  services: ServiceConfig[],
  serverIndex: number,
  totalServers: number,
): ServiceConfig[] {
  return services.filter((s) => {
    const idx = s.server_index ?? 0;
    // Graceful fallback: out-of-range index → 0
    return (idx >= 0 && idx < totalServers ? idx : 0) === serverIndex;
  });
}
