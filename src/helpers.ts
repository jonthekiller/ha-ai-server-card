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

/* ── SparkDash helpers ───────────────────────────────────────────────── */

export interface SparkdashLlmInfo {
  port: number;
  available?: boolean;
  modelId?: string | null;
  models?: string[];
  slots?: { running?: number; waiting?: number; total?: number };
  generationTps?: number | null;
  ttftP95Seconds?: number | null;
  ttftSeconds?: number | null;
  itlP95Seconds?: number | null;
  contextLength?: number | null;
}

export interface SparkdashLauncher {
  id: string;
  name?: string;
  port?: number | null;
}

export interface SparkdashSnapshot {
  sparkId: string;
  /** Timestamp of the last successful fetch */
  fetchedAt: number;
  online: boolean;
  /** SparkDash LLM monitoring is enabled for this unit (false for workers) */
  llmMonitoring: boolean;
  error?: string;
  uptime?: number;
  gpu?: { usage?: number; temperature?: number; vramUsed?: number; vramTotal?: number };
  ram?: { used?: number; total?: number };
  llms: Record<number, SparkdashLlmInfo>;
  launchers?: SparkdashLauncher[];
  launchersFetchedAt?: number;
  /** Launcher run states from `?status=1` (SparkDash SSH probe) */
  launcherStatuses?: Record<string, 'running' | 'stopped' | 'unknown'>;
}

export interface ServicePerf {
  running: number;
  waiting: number;
  ttft: number;
  itl: number;
  tps: number;
}

export interface ServiceView {
  status: ServiceStatus;
  model?: string;
  perf?: ServicePerf;
  uptime?: string;
  sparkdash: boolean;
}

export interface ServerView {
  gpu?: number;
  gpuMemUsed?: number;
  gpuMemTotal?: number;
  ram?: number;
  temp?: number;
}

function _num(v: unknown): number | undefined {
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export function emptySparkdashSnapshot(sparkId: string): SparkdashSnapshot {
  return { sparkId, fetchedAt: 0, online: false, llmMonitoring: false, llms: {} };
}

/** Parse the JSON body of `GET /api/sparks/:id/metrics`. */
export function parseSparkdashSnapshot(sparkId: string, raw: unknown): SparkdashSnapshot {
  const d = (raw ?? {}) as Record<string, any>;
  const m = (d.metrics ?? {}) as Record<string, any>;
  const llms: Record<number, SparkdashLlmInfo> = {};
  if (Array.isArray(m.llm)) {
    for (const entry of m.llm) {
      const port = _num(entry?.port);
      if (port !== undefined && port > 0) {
        llms[port] = { ...(entry as SparkdashLlmInfo), port };
      }
    }
  }
  const gpu = (m.gpu ?? {}) as Record<string, any>;
  const vram = (gpu.vram ?? {}) as Record<string, any>;
  const ram = (m.ram ?? {}) as Record<string, any>;
  const uptime = _num(d.uptime);
  return {
    sparkId,
    fetchedAt: Date.now(),
    online: d.online !== false,
    llmMonitoring: d.llmMonitoring !== false,
    uptime,
    gpu: {
      usage: _num(gpu.usage),
      temperature: _num(gpu.temperature),
      vramUsed: _num(vram.used),
      vramTotal: _num(vram.total),
    },
    ram: { used: _num(ram.used), total: _num(ram.total) },
    llms,
  };
}

/** Parse the JSON body of `GET /api/sparks/:id/llm-launchers[?status=1]`. */
export function parseSparkdashLaunchers(raw: unknown): {
  launchers: SparkdashLauncher[];
  statuses?: Record<string, 'running' | 'stopped' | 'unknown'>;
} {
  const d = (raw ?? {}) as Record<string, any>;
  const launchers = Array.isArray(d.launchers)
    ? d.launchers
        .filter((l: any) => l && typeof l.id === 'string')
        .map((l: any) => ({
          id: l.id as string,
          name: typeof l.name === 'string' ? l.name : undefined,
          port: _num(l.port),
        }))
    : [];
  let statuses: Record<string, 'running' | 'stopped' | 'unknown'> | undefined;
  if (d.statuses && typeof d.statuses === 'object') {
    statuses = {};
    for (const [id, value] of Object.entries(d.statuses)) {
      if (value === 'running' || value === 'stopped' || value === 'unknown') {
        statuses[id] = value;
      }
    }
  }
  return { launchers, statuses };
}

function _bindLauncher(
  llm: SparkdashLlmInfo,
  ports: number[],
  launchers: SparkdashLauncher[],
): string | undefined {
  const byPort = launchers.filter((l) => l.port === llm.port);
  if (byPort.length === 1) return byPort[0].id;
  if (ports.length === 1 && launchers.length === 1) return launchers[0].id;
  const model = (llm.modelId || llm.models?.[0] || '').toLowerCase();
  if (model) {
    const byName = launchers.filter((l) => (l.name ?? '').toLowerCase() === model);
    if (byName.length === 1) return byName[0].id;
  }
  return undefined;
}

/**
 * Build synthetic services from the LLM ports SparkDash reports for a server
 * with `sparkdash.discover`. Explicit services (any service with the same
 * `sparkdash_port` on that server) are never duplicated.
 */
export function sparkdashDiscoveredServices(
  serverIndex: number,
  snapshot: SparkdashSnapshot,
  explicit: ServiceConfig[],
  usedNames: Set<string>,
): ServiceConfig[] {
  const llms = Object.values(snapshot.llms).sort((a, b) => a.port - b.port);
  const launchers = snapshot.launchers ?? [];
  const out: ServiceConfig[] = [];

  // No LLM entries (LLM monitoring off — typically a worker Spark): fall back
  // to the model launchers SparkDash knows for that unit, with Start/Stop.
  if (!llms.length) {
    const coveredLaunchers = new Set(
      explicit
        .filter(
          (s) =>
            (s.server_index ?? 0) === serverIndex &&
            s.sparkdash_launcher &&
            s.sparkdash_port === undefined,
        )
        .map((s) => s.sparkdash_launcher),
    );
    for (const launcher of launchers) {
      if (!launcher.id || coveredLaunchers.has(launcher.id)) continue;
      let name = launcher.name || launcher.id;
      if (usedNames.has(name)) name = `${name} (${launcher.id.slice(0, 6)})`;
      usedNames.add(name);
      out.push({
        name,
        server_index: serverIndex,
        sparkdash_launcher: launcher.id,
      });
    }
    return out;
  }

  const ports = llms.map((l) => l.port);
  const covered = new Set(
    explicit
      .filter((s) => (s.server_index ?? 0) === serverIndex && s.sparkdash_port !== undefined)
      .map((s) => s.sparkdash_port),
  );
  for (const llm of llms) {
    if (covered.has(llm.port)) continue;
    const model = llm.modelId || llm.models?.[0] || undefined;
    let name = model || `Port ${llm.port}`;
    if (usedNames.has(name)) name = `${name} (${llm.port})`;
    usedNames.add(name);
    const launcher = _bindLauncher(llm, ports, launchers);
    out.push({
      name,
      server_index: serverIndex,
      sparkdash_port: llm.port,
      ...(launcher ? { sparkdash_launcher: launcher } : {}),
    });
  }
  return out;
}

/** Convert a SparkDash LLM entry into the card's perf values (TTFT/ITL in ms). */
export function sparkdashPerf(llm: SparkdashLlmInfo | undefined): ServicePerf {
  if (!llm) return { running: 0, waiting: 0, ttft: 0, itl: 0, tps: 0 };
  const ttftSec = _num(llm.ttftP95Seconds) ?? _num(llm.ttftSeconds) ?? 0;
  const itlMs = (_num(llm.itlP95Seconds) ?? 0) * 1000;
  return {
    running: _num(llm.slots?.running) ?? 0,
    waiting: _num(llm.slots?.waiting) ?? 0,
    ttft: ttftSec * 1000,
    itl: itlMs,
    tps: _num(llm.generationTps) ?? 0,
  };
}
