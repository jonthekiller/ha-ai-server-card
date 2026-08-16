# Workspace: Projets_Perso

## Rules Generales

> [!WARNING] developpement integration Home Assistant
> **HA evolue rapidement.** Avant de push du code Python pour HA:
> 1. Verifie la source officielle: `https://raw.githubusercontent.com/home-assistant/core/dev/homeassistant/`
> 2. Les imports changent entre versions (`AddEntitiesHook` → `AddConfigEntryEntitiesCallback`)
> 3. `DataUpdateCoordinator.data` est read-only (pas d'override `@property`)
> 4. `SensorEntityDescription` n'utilise plus `@dataclass(frozen=True)` mais `frozen_or_thawed=True`
> 5. `SensorEntity` requires `cached_properties=CACHED_PROPERTIES_WITH_ATTR_`
> 6. Utilise `vol.Url()` au lieu de `cv.url`
> 7. Test avec la version cible de HA avant de deploy
> 8. `ServiceResponse` (homeassistant.core) est un alias PEP 695 en HA récentes — PAS appelable. Retourner un dict brut, ne jamais faire `ServiceResponse({...})` (`TypeError: 'typing.TypeAliasType' object is not callable`)

> [!warning] Deploiement HA
> - Fichiers `/config/www/` sont en `root:root` — utilise `sudo tee` via SSH
> - Les resources Lovelace DOIVENT etre enregistrees (3 dots → Resources)
> - L integration Python necessite un redemarrage complet de HA

## Project: ha-ai-server-card

Custom Home Assistant Lovelace card for managing AI inference servers (vLLM, Ollama, etc.).

### Stack
- **TypeScript** + **Lit** (LitElement v3) for the web component
- **Vite** for building
- **HACS-compatible** structure (but currently on private Gitea, not GitHub)

### Directory Structure
```
ha-ai-server-card/
├── src/
│   ├── llm-server-card.ts        # Main card component
│   ├── llm-server-card-editor.ts # Card editor for HA UI
│   ├── card-config.ts            # TypeScript config types
│   ├── const.ts                  # Card name, version constants
│   ├── helpers.ts                # Utilities (formatting, status parsing)
│   ├── styles.ts                 # Mushroom-inspired CSS styles
│   └── types.ts                  # Service status, metrics interfaces
├── dist/llm-server-card.js       # Built output (gitignored, force-added)
├── hacs.json                     # HACS metadata
├── package.json                  # Dependencies: lit, vite, typescript
└── README.md                     # Documentation with examples
```

### Build Commands
```bash
cd ha-ai-server-card
npm run build     # TypeScript compile + Vite bundle → dist/llm-server-card.js
npm run start     # Watch mode for development
```

**NOTE**: `npm run build` fails on WSL due to Windows/WSL path issues with esbuild. Workaround: download Linux node standalone binary:
```bash
cd /tmp && curl -fsSL https://nodejs.org/dist/v22.21.0/node-v22.21.0-linux-x64.tar.gz -o node-linux.tar.gz
tar xzf node-linux.tar.gz
cd ha-ai-server-card
PATH="/tmp/node-v22.21.0-linux-x64/bin:$PATH" /tmp/node-v22.21.0-linux-x64/bin/node /tmp/node-v22.21.0-linux-x64/bin/npm run build
```

### Architecture
- Card communicates with Home Assistant via `hass.callService()` and entity states
- Supports multiple AI services (vLLM, Ollama, llama-server)
- **Server-level shared metrics** (`server.metrics`): GPU, RAM, temperature bars displayed once for all services
- **Per-service metrics** (optional): VRAM, temperature, TPS, context length
- Mushroom-style design: rounded corners, theme-aware colors, progress bars
- Configurable refresh interval, compact mode, show/hide metrics
- **DGX Spark UMA support**: Unified Memory Architecture (CPU+GPU shared pool) — uses `free -m` instead of `nvidia-smi --query-gpu=memory.used`

### Testing
- **Home Assistant instance**: `ssh hassio@192.168.1.181`
- Manual install (HACS convention):
  ```bash
  mkdir -p /config/www/community/ha-ai-server-card
  cp dist/llm-server-card.js /config/www/community/ha-ai-server-card/
  ```
- Register as Module resource: HA → Settings → Devices & Services → Resources
  - URL: `/community/ha-ai-server-card/ha-ai-server-card.js`
  - Type: `Module`
- Add card to dashboard with `type: custom:llm-server-card`

### Critical Patterns
- **Toggle render gate**: Always use `options.show_xxx !== false` — truthy check (`options.show_model &&`) fails when `show_model` is `undefined`.
- **Editor `_makeToggle`**: Sets `obj[key] = cb.checked ? true : false` — never `undefined`.
- **Editor `_makeField` setter**: `strVal = input.value || undefined` — empty strings are destroyed. For entity fields (`model_entity`, `uptime_entity`), use `strVal = input.value ?? ''` or a default like `'sensor.vllm_model'`.
- **Card `_renderServerMetrics`**: Gates each metric individually (`options.show_gpu !== false && metrics.gpu_entity`). The section gate on `show_server_metrics !== false` must also pass before entering.
- **`defaultService()` does NOT include `model_entity` or `uptime_entity`** — these are `undefined` by default in card logic. User must set them via editor or yaml config.
- **`perf.tps`**: Always reference via `_messages.perf.tps` — translations are in `src/translations.ts`.
- **PR targets `master`** — `main` does not exist. Use Gitea MCP (`mcp__local_mcp__Gitea_*`) for PR creation, branch listing, repo ops. Browser tool fails (Chromium not installed).
- **SSH deploy**: `hassio@192.168.1.181` **port `22`** (NOT 2222 — 2222 was a stale/wrong config and the key `~/.ssh/ha_hermes` is rejected there), key `~/.ssh/ha_hermes`. File: `dist/llm-server-card.js` → `remote:/config/www/community/ha-ai-server-card/llm-server-card.js`. Verify with `md5sum` after deploy (matches local).

### Remote Git
- **Gitea (SSH)**: `git@gitea:jonthekiller/ha-ai-server-card.git`
- **SSH config**: alias `gitea` dans `~/.ssh/config` (HostName 192.168.1.181, port **2222**, user `git`, key `~/.ssh/gitea` — clé enregistrée sur le compte Gitea, title "ha-workspace")
- HACS does NOT support Gitea (GitHub only). Manual install required.

### Performance Metrics (vLLM)
- **Sensor**: `$PATH/scripts/spark_${VERSION}_metrics.sh` (JSON: running, waiting, ttft, itl, tokens)
- **TTFT** (Time to First Token) — bar scale 8000ms
- **ITL** (Inter-Token Latency) — bar scale 300ms (replaces KV Cache v1.0)
- **Metrics 2 sensors**: 27B (port 10002), 35B (port 10001)

### Key Files to Read Before Changes
- `src/card-config.ts` - Config type definitions
- `src/types.ts` - Service and metrics interfaces
- `README.md` - Installation and configuration docs

## Project: ha-jdownloader-card

Custom Home Assistant Lovelace card + Python integration for JDownloader 2 via **local deprecated API** (port 3128).

### Architecture (2 parties)
- **Integration Python** (`custom_components/jdownloader/`): poll API locale, expose sensors/services
- **Lovelace Card** (`src/*.ts` → `dist/jdownloader-card.js`): lit sensors, appel services `jdownloader.*`

**NE PAS utiliser MyJDownloader cloud.** Connection directe locale uniquement.

### Integration Python — Regles critiques
> [!WARNING] HA evolue — Toujours verifier la doc/source HA avant de push du code Python
> - Source: `https://github.com/home-assistant/core/tree/dev/homeassistant/`
> - Verifie les imports (`AddEntitiesHook` → `AddConfigEntryEntitiesCallback` en 2025+)
> - `SensorEntity` uses `cached_properties=CACHED_PROPERTIES_WITH_ATTR_`
> - `SensorEntityDescription` uses `frozen_or_thawed=True` (pas `@dataclass(frozen=True)`)
> - `DataUpdateCoordinator.data` est read-only (prop without setter) — pas d'override pas `@property def data`
> - `vol.Url()` au lieu de `cv.url`
> - `aiohttp.ClientTimeout(total=10)` au lieu de `timeout=10` bare int

### Stack
- **TypeScript** + **Lit** (LitElement v3) — carte Lovelace
- **Python** — integration HA (`custom_components/jdownloader/`)
- **Vite** — build card
- API JDownloader dépreciee (port 3128, sans auth, sans HTTPS)

### Directory Structure
```
ha-jdownloader-card/
├── custom_components/jdownloader/  # Integration Python (9 fichiers)
│   ├── manifest.json
│   ├── __init__.py
│   ├── config_flow.py
│   ├── const.py
│   ├── coordinator.py
│   ├── sensor.py
│   ├── services.py
│   ├── services.yaml
│   └── strings.json
├── src/      # Carte Lovelace TypeScript
├── dist/jdownloader-card.js        # Built output (gitignored, force-added)
└── README.md
```

### Sensors (entity_ids defaults)
| Entity | Description |
|--------|-------------|
| `sensor.jdownloader_status` | State (IDLE/ONLINE/offline) |
| `sensor.jdownloader_download_speed` | Bytes/s |
| `sensor.jdownloader_packages` | List of packages with progress |
| `sensor.jdownloader_downloads` | List of individual links |

### Services (domain: `jdownloader`)
| Service | Description | Fields |
|---------|-------------|--------|
| `jdownloader.add_link` | Add links | links, destination_folder, package_name, autostart, priority |
| `jdownloader.start` | Start | — |
| `jdownloader.stop` | Stop | — |
| `jdownloader.pause` | Pause | — |
| `jdownloader.resume` | Resume | — |
| `jdownloader.speed_limit` | Speed limit | speed_limit_kb |

### Build + Deploy
```bash
# Card build
cd ha-jdownloader-card
PATH="/tmp/node-v22.21.0-linux-x64/bin:$PATH" /tmp/node-v22.21.0-linux-x64/bin/npm run build

# Deploy card (needs sudo tee — hassio user has no write perms on root-owned dirs)
cat dist/jdownloader-card.js | ssh hassio@192.168.1.181 "sudo tee /config/www/community/ha-jdownloader-card/jdownloader-card.js > /dev/null"

# Deploy integration
for f in custom_components/jdownloader/*.py custom_components/jdownloader/*.yaml custom_components/jdownloader/*.json; do
  cat "$f" | ssh hassio@192.168.1.181 "sudo tee /config/custom_components/jdownloader/$(basename $f) > /dev/null"
done
```

### Register Lovelace Resource
La carte NE FONCTIONNE PAS sans resource enregistree. Verifier dans HA → Settings → Devices & Services → Resources (3 dots).
- URL: `/community/ha-jdownloader-card/jdownloader-card.js`
- Type: `Module`
- Si manquante, ajouter via API `.storage/lovelace_resources`

### Deploy Integration
```bash
cat dist/jdownloader-card.js | ssh hassio@192.168.1.181 "sudo tee /config/www/community/ha-jdownloader-card/jdownloader-card.js > /dev/null"
```
Redemarrage HA necessaire pour charger l'integration Python.

### Remote Git
- **Gitea (SSH)**: `git@gitea:jonthekiller/ha-jdownloader-card.git`
- **SSH config**: alias `gitea` dans `~/.ssh/config` (HostName 192.168.1.181, port **2222**, user `git`, key `~/.ssh/gitea` — clé permanente enregistrée sur le compte Gitea, title "ha-workspace")
- **Branch**: `main`

---

## Obsidian: Dev-notes Vault

When starting a **new project**, create notes in the `Dev-notes` Obsidian vault following the existing format.

### Vault Structure
```
Dev-notes/
├── 1-Projects/
│   └── <project-slug>/
│       ├── README.md        # Overview, stack, key files
│       ├── context.md       # Architecture, technical details
│       ├── decisions.md     # Design decisions, trade-offs
│       ├── worklog.md       # Session history, progress
│       └── gap-analysis.md  # TODOs, missing features
├── 2-Systems/               # Infrastructure systems
├── 3-Runbooks/              # Operational procedures
├── 4-Knowledge/             # Technical knowledge base
├── 5-Logs/                  # Worklogs, changelogs
└── 6-Archives/              # Completed projects
```

### New Project Checklist
1. Create folder `1-Projects/<project-slug>/` in `Dev-notes` vault
2. Create 5 notes with standard frontmatter:
   ```yaml
   title: <project-name>
   date: <today>
   tags: [project, <tech>, <domain>]
   status: active
   ```
3. Cross-link notes with `[[note-name]]` syntax
4. Link to existing system notes ([[home-assistant]], [[docker]], etc.)
5. Update this AGENTS.md with project-specific details

### Writing Rules (from `writing-rules.md`)
- Short, direct sentences
- Code blocks with language tags
- Use callout blocks: `> [!info]`, `> [!warning]`, `> [!todo]`
- Link notes with `[[note]]` (not file paths)
- Mark uncertain info with `À confirmer` or `TODO`

### MCP Tools Available
- `mcp__Obsidian__note_list` — List notes in vault
- `mcp__Obsidian__note_get` — Read note content
- `mcp__Obsidian__note_create_or_update` — Create/update notes
- `mcp__Obsidian__note_patch_frontmatter` — Update frontmatter