/**
 * i18n translations for ha-ai-server-card
 */

export interface TranslationMessages {
  status: Record<string, string>;
  card: Record<string, string>;
  toast: Record<string, string>;
  action: Record<string, string>;
  [key: string]: Record<string, string>;
}

export const translations: Record<string, TranslationMessages> = {
  en: {
    status: {
      running: 'Running',
      stopped: 'Stopped',
      starting: 'Starting',
      restarting: 'Restarting',
      unknown: 'Unknown',
    },
    card: {
      empty: 'No services configured',
      refresh: 'Refresh',
      now: 'now',
      seconds_ago: '{n}s ago',
      minutes_ago: '{n}m ago',
      title_default: 'AI Servers',
    },
    toast: {
      start: '{name}: Start',
      stop: '{name}: Stop',
      restart: '{name}: Restart',
      action_executed: '{name} executed on {service}',
      failed: 'Failed: {name}',
    },
    action: {
      start: 'Start',
      stop: 'Stop',
      restart: 'Restart',
      logs: 'Logs',
      custom: 'Custom',
    },
    perf: {
      running: 'Running',
      waiting: 'Waiting',
      tps: 'Gen tok/s',
      ttft: 'TTFT',
      itl: 'ITL',
    },
    metric: {
      gpu: 'GPU',
      ram: 'RAM',
      temp: 'Temp',
    },
    log_modal: {
      title: 'Logs — {name}',
      loading: 'Fetching logs…',
      empty: 'No log output',
      refresh: 'Refresh',
      close: 'Close',
      not_installed:
        'Logs unavailable — install the "ai_server" HA integration and restart HA to enable the log viewer.',
      filter_placeholder: 'Filter lines…',
      no_matches: 'No lines match this filter',
      newest_first: 'Newest first',
      oldest_first: 'Oldest first',
    },
  },
  fr: {
    status: {
      running: 'Actif',
      stopped: 'Arrêté',
      starting: 'Démarrage',
      restarting: 'Redémarrage',
      unknown: 'Inconnu',
    },
    card: {
      empty: 'Aucun service configuré',
      refresh: 'Actualiser',
      now: 'maintenant',
      seconds_ago: 'il y a {n}s',
      minutes_ago: 'il y a {n}min',
      title_default: 'Serveurs AI',
    },
    toast: {
      start: '{name} : Démarrage',
      stop: '{name} : Arrêt',
      restart: '{name} : Redémarrage',
      action_executed: '{name} exécuté sur {service}',
      failed: 'Échec : {name}',
    },
    action: {
      start: 'Démarrer',
      stop: 'Arrêter',
      restart: 'Redémarrer',
      logs: 'Logs',
      custom: 'Personnalisé',
    },
    perf: {
      running: 'En cours',
      waiting: 'En attente',
      tps: 'Gen tok/s',
      ttft: 'TTFT',
      itl: 'ITL',
    },
    metric: {
      gpu: 'GPU',
      ram: 'Mémoire',
      temp: 'Temp',
    },
    log_modal: {
      title: 'Logs — {name}',
      loading: 'Récupération des logs…',
      empty: 'Aucune sortie log',
      refresh: 'Actualiser',
      close: 'Fermer',
      not_installed:
        'Logs indisponibles — installez l’intégration HA « ai_server » puis redémarrez HA pour activer le viewer.',
      filter_placeholder: 'Filtrer les lignes…',
      no_matches: 'Aucune ligne ne correspond au filtre',
      newest_first: 'Récents d’abord',
      oldest_first: 'Anciens d’abord',
    },
  },
};

/**
 * Detect user language from HA (`hass.language`) or browser
 * hass.language is the effective language in priority order:
 *   - backend saved user selected language
 *   - language in local app storage
 *   - browser language
 *   - english (en)
 */
export function getLocale(hassLanguage?: string): string {
  if (hassLanguage && hassLanguage.toLowerCase().startsWith('fr')) return 'fr';
  return 'en';
}

/**
 * Format a translation string with parameters
 */
export function formatMessage(
  messages: TranslationMessages,
  category: string,
  key: string,
  params?: Record<string, string | number>,
): string {
  const msg = messages[category]?.[key] ?? key;
  if (!params) return msg;
  return msg.replace(/\{(.*?)\}/g, (_: string, k: string) => String(params[k] ?? `{${k}}`));
}
