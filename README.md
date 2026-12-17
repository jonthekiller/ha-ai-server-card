# AI Server Card

A custom Home Assistant Lovelace card for managing AI inference servers. Monitor status, GPU/RAM/temperature metrics, and control services directly from your dashboard.

![Version](https://img.shields.io/badge/version-1.5.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)

## Screenshots

![AI Server Card](docs/screenshot.png)

## Features

- **Service Status** — Real-time status badges (running, stopped, starting, restarting, unknown)
- **Optimistic UI** — Status updates instantly after action (start/stop/restart), reverts on error
- **Toast Notifications** — Visual feedback on every action (success/error)
- **Multi-Server** — Manage multiple physical servers (e.g. 2× DGX Spark) in one card, each with its own metrics and actions
- **Server Metrics** — Shared GPU/RAM/temperature bars per server
- **Per-Service Info** — Model and uptime displayed per service
- **LLM Performance** — Running, waiting, TTFT, ITL (inter-token latency) and live generation rate (Gen tok/s) per service
- **Expand/Collapse** — Collapsible per-service metrics with animated chevron (compact mode collapses by default)
- **Last Updated** — Relative "last update" timestamp in the header
- **Host Custom Actions** — Add arbitrary buttons (with icons) that call any HA service, rendered at the server level
- **Service Controls** — Start, stop, restart with one click; buttons disabled during transitions
- **Log Viewer** — On-demand container log viewer (full-width modal, lightweight syntax highlighting, line filter, newest/oldest order — fetch via the `ai_server` HA integration, nothing deployed on the LLM server)
- **Manual Refresh** — Force-refresh button to sync card with current HA state
- **i18n** — French/English translations auto-detected from HA language (`hass.language`)
- **Mushroom Style** — Clean, modern design matching the Mushroom card ecosystem
- **Configurable** — Custom refresh interval, compact mode, show/hide individual metrics
- **Multi-Service** — Manage multiple AI services (vLLM, Ollama, llama.cpp, ds4-server, etc.)

## Installation

### Manual

1. Copy `dist/llm-server-card.js` to `/config/www/community/ha-ai-server-card/` on your HA instance
2. Add the resource in **Settings → Devices & Services → Helpers → Resources** (or via UI: Dashboard → ⚙️ → Resources)
   - URL: `/community/ha-ai-server-card/llm-server-card.js`
   - Resource Type: `module`
3. Add the card to your dashboard

## Quick Setup

### 1. SSH Key

Copy your SSH private key to HA so it can reach the AI server:

```bash
scp /path/to/ssh_key hassio@YOUR-HA-IP:/config/ssh_ai_server
ssh hassio@YOUR-HA-IP "chmod 600 /config/ssh_ai_server"
```

### 2. Sensors & Commands

Copy `sensors-ai-server.yaml` and `shell_command-ai-server.yaml` to `/config/` on HA, then:

1. **Edit** both files: replace `USER@AI-SERVER-HOST`, paths, and ports with your values
2. **Include** in `configuration.yaml`:
   ```yaml
   sensor: !include sensors-ai-server.yaml
   shell_command: !include shell_command-ai-server.yaml
   ```
3. **Restart** Home Assistant

### 3. LLM Metrics Script (Recommended)

The `scripts/llm_metrics.sh` script provides a single JSON sensor for all inference metrics. It **auto-detects** the backend: vLLM, SGLang, Tensorfold, or ds4-server — and adapts accordingly. Status detection uses Docker health when a container name is provided.

**Setup:**
1. Copy `scripts/llm_metrics.sh` to your AI server (e.g. `/config/scripts/llm_metrics.sh`)
2. **Edit the script**: replace `USER@AI-SERVER-HOST` and `/config/ssh_ai_server` with your actual SSH credentials
3. Make executable: `chmod +x /config/scripts/llm_metrics.sh`
4. Create a sensor in `sensors-ai-server.yaml`:
   ```yaml
   - platform: command_line
     name: "LLM Metrics"
     command: "bash /config/scripts/llm_metrics.sh 10002 'your-model-name'"
      json_attributes:
        - status      # running / stopped / starting / restarting
        - running
        - waiting
        - ttft
        - itl
        - tps
        - model
        - uptime
     scan_interval: 15
     value_template: "{{ value_json.status }}"
   ```

**Usage:** `llm_metrics.sh PORT [MODEL] [DOCKER_CONTAINER] [MODEL_DIR]`
- `PORT` — metrics endpoint port (e.g. `10002`)
- `MODEL` — optional model name (auto-detected from `/v1/models` if omitted)
- `DOCKER_CONTAINER` — optional container name for Docker health-based status
- `MODEL_DIR` — optional model dir for PID file (default: `${MODEL}/`)

**Output:** `{"status":"healthy","running":3,"waiting":0,"ttft":450,"itl":85,"tps":42,"model":"Qwen3.6-27B","uptime":86400}`

| Field | Description |
|-------|-------------|
| `status` | Service status (running, stopped, starting, restarting) |
| `running` | Active requests |
| `waiting` | Queued requests |
| `ttft` | Time to First Token (ms) |
| `itl` | Inter-Token Latency (ms) |
| `tps` | Live generation rate in tok/s (0 when idle) |
| `model` | Serving model (auto-detected from `/v1/models`) |
| `uptime` | Process uptime (seconds) |

### 4. Card Configuration — Single Server (legacy)

```yaml
type: custom:llm-server-card
server:
  name: AI Server
  metrics:  # Shared server-level metrics (displayed once)
    gpu_entity: sensor.ai_gpu_usage
    memory_entity: sensor.ai_uma_memory_usage
    temperature_entity: sensor.ai_gpu_temperature
services:
  - name: "Service 1"
    icon: "mdi:cpu-64-bit"
    color: "#4fc3f7"
    metrics_entity: sensor.llm_metrics_1
    start_service: shell_command.service_1_start
    stop_service: shell_command.service_1_stop
    restart_service: shell_command.service_1_restart
    logs_target: my-model-container   # Docker container name — Log viewer (requires the ai_server integration)
    # logs_lines: 300                  # optional: number of log lines to fetch (1-1000, default 200)
options:
  refresh_interval: 15
  compact: true
```

### 5. Card Configuration — Multi-Server

Define multiple physical servers (e.g. 2× DGX Spark) in a single card. Each server entry can declare its own metrics entities and custom actions. Services are assigned to a server via `server_index` (default `0`).

```yaml
type: custom:llm-server-card
title: "AI Inference"

servers:
  - name: DGX Spark 1
    ip: 192.168.1.100
    metrics:
      gpu_entity: sensor.spark1_gpu_usage
      memory_entity: sensor.spark1_uma_memory_usage
      temperature_entity: sensor.spark1_gpu_temperature
    customActions:
      - name: Hermes WebUI
        service: shell_command.spark1_hermes_restart
        icon: mdi:restart

  - name: DGX Spark 2
    ip: 192.168.1.101
    metrics:
      gpu_entity: sensor.spark2_gpu_usage
      memory_entity: sensor.spark2_uma_memory_usage
      temperature_entity: sensor.spark2_gpu_temperature

services:
  - name: "27B vLLM"
    server_index: 0           # belongs to DGX Spark 1
    metrics_entity: sensor.spark1_metrics_27b
    start_service: shell_command.spark1_27b_start
    stop_service: shell_command.spark1_27b_stop
    logs_target: vllm-27b

  - name: "35B vLLM"
    server_index: 0
    metrics_entity: sensor.spark1_metrics_35b
    start_service: shell_command.spark1_35b_start
    stop_service: shell_command.spark1_35b_stop
    logs_target: vllm-35b

  - name: "ollama llama3"
    server_index: 1           # belongs to DGX Spark 2
    metrics_entity: sensor.spark2_ollama_metrics
    start_service: shell_command.spark2_ollama_start
    stop_service: shell_command.spark2_ollama_stop
    logs_target: ollama

options:
  refresh_interval: 15
  compact: false
```

> **Backward-compat.** If you keep using only `server:` (no `servers:` array), the card behaves exactly like v1.3 — single-server mode, all services assigned to that one server.

In the visual editor:
- A **Servers** section replaces the single-server section when `servers[]` is present — add/remove servers, edit per-server metrics and custom actions.
- Each service gets a **Server** dropdown (in the *Basic* tab) to pick which server it belongs to (only shown when there are 2+ servers).

## Configuration Options

### Server (single-server mode)

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `server.name` | string | — | Server display name |
| `server.ip` | string | — | Optional server IP shown in the card header |
| `server.metrics` | object | — | Shared server-level metrics |
| `server.metrics.gpu_entity` | string | — | GPU usage entity (%) |
| `server.metrics.memory_entity` | string | — | RAM/VRAM usage entity (%) |
| `server.metrics.temperature_entity` | string | — | Temperature entity (°C) |
| `server.customActions` | array | — | Host-level custom actions (see below) |

### Servers (multi-server mode)

Use `servers:` as an array instead of `server:`. When present, it takes precedence over `server:`. Every entry uses the same shape as `server:` above.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `title` | string | — | Optional card-level title (shown above all server sections) |
| `servers[]` | array | — | List of server entries (each has `name`, `ip`, `metrics`, `customActions`) |

### Services

In multi-server mode, each service can declare `server_index` to associate it with one of the entries in `servers[]`. Default is `0`.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `services[].server_index` | number | `0` | Index into `servers[]`. Out-of-range values fall back to `0`. |

### Host Custom Actions

Add buttons that call any HA service (e.g. `shell_command.*`) rendered at the server level:

```yaml
type: custom:llm-server-card
server:
  name: DGX Spark
  customActions:
    - name: "Restart NGINX"
      service: shell_command.nginx_restart
      icon: "mdi:nginx"
    - name: "Clean cache"
      service: shell_command.clean_cache
      icon: "mdi:delete-scan"
```

In the visual editor, use the "Host Custom Actions" section. The icon field auto-completes ~70 MDI icons.

### Services

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `services[].name` | string | — | Service display name (editable in visual editor) |
| `services[].icon` | string | auto | MDI icon name |
| `services[].color` | string | — | Custom service color (hex) |
| `services[].metrics_entity` | string | — | HA entity for all metrics (JSON: status, model, uptime, running, waiting, ttft, itl, tps) |
| `services[].start_service` | string | — | HA service to start |
| `services[].stop_service` | string | — | HA service to stop |
| `services[].restart_service` | string | — | HA service to restart |
| `services[].logs_target` | string | — | Docker container name on the LLM server — the Logs button opens the full-width log modal |
| `services[].logs_lines` | number | 200 | Number of log lines to fetch (1-1000; out-of-range values fall back to 200) |

### Display Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `options.show_server_metrics` | boolean | `true` | Show shared server metrics |
| `options.show_gpu` | boolean | `true` | Show GPU usage |
| `options.show_ram` | boolean | `true` | Show RAM/VRAM usage |
| `options.show_temp` | boolean | `true` | Show temperature |
| `options.show_uptime` | boolean | `true` | Show uptime |
| `options.show_model` | boolean | `true` | Show current model |
| `options.show_actions` | boolean | `true` | Show action buttons |
| `options.show_performance` | boolean | `true` | Show LLM performance section |
| `options.show_running` | boolean | `true` | Show running requests |
| `options.show_waiting` | boolean | `true` | Show waiting queue |
| `options.show_ttft` | boolean | `true` | Show TTFT |
| `options.show_itl` | boolean | `true` | Show ITL |
| `options.show_tps` | boolean | `true` | Show live generation rate (Gen tok/s) |
| `options.refresh_interval` | number | `30` | Auto-refresh interval (seconds) |
| `options.compact` | boolean | `false` | Compact display mode |

## DGX Spark (UMA) Notes

DGX Spark uses **Unified Memory Architecture (UMA)** where CPU and GPU share a 128GB memory pool:

- `nvidia-smi --query-gpu=memory.used` returns `[N/A]` — use `free -m` instead
- GPU usage and temperature work normally with `nvidia-smi`
- Sensor example for UMA memory:
  ```yaml
  - platform: command_line
    name: "Spark UMA Memory Usage"
    command: >
      ssh -i /config/ssh_key user@server
      "free -m | awk 'NR==2{printf \"%.1f\", \$3/\$2*100}'"
    unit_of_measurement: "%"
  ```

## Sensor Commands Reference

| Sensor | Command | Interval |
|--------|---------|----------|
| GPU Usage | `nvidia-smi --query-gpu=utilization.gpu` | 15s |
| GPU Temp | `nvidia-smi --query-gpu=temperature.gpu` | 30s |
| UMA Memory | `free -m \| awk 'NR==2{printf "%.1f", \$3/\$2*100}'` | 15s |
| LLM Status + Metrics | `bash /config/scripts/llm_metrics.sh 10002 'model'` | 15s |

## Visual Editor

Edit the card directly from the HA dashboard UI:

- **Server / Servers** — Name, optional IP, shared metric entities. In multi-server mode a **Servers** section appears with add/remove buttons and a per-server "Custom Actions" sub-block.
- **Host Custom Actions** — Add/remove host-level action buttons (service field autocompletes `shell_command.*`, icon field autocompletes common MDI icons)
- **Display Options** — Refresh interval
- **Server Metrics / Service Display / Performance Metrics** — Show/hide toggles
- **Basic tab** — Service name, icon, color, **Server dropdown** (only in multi-server mode)
- **Entities tab** — Metrics sensor picker
- **Actions tab** — Logs container + start/stop/restart service bindings

## Log Viewer

The **Logs** button fetches the container logs **on demand** and displays them in a full-width modal (loading spinner, refresh, `Esc` to close). The viewer includes lightweight syntax highlighting (log levels, timestamps, URLs, JSON keys/strings, numbers, error keywords), a client-side line filter (case-insensitive substring, with match count) and a newest/oldest order toggle — **newest lines first by default**. Nothing is deployed on the LLM server — the fetch is a `docker logs --tail N` run over SSH from HA.

The `logs_target` value is simply the **Docker container name** on the LLM server: adding a new model requires no script change.

### 1. Install the `ai_server` integration (one-time, HA-side only)

Copy `custom_components/ai_server/` to `/config/custom_components/ai_server/`, then **declare it in `configuration.yaml`** (the component has no config flow, so HA only sets it up when the YAML block exists) and restart HA. It exposes the `ai_server.get_logs` service which fetches the container logs and returns them to the card.

```yaml
ai_server:
  logs_script: /config/scripts/llm_logs.sh   # optional, default
```

**Warning:** without the `ai_server:` block the integration is silently skipped at boot and the card shows "Service ai_server.get_logs not found".

### 2. Deploy the log script

Copy `scripts/llm_logs.sh` to `/config/scripts/llm_logs.sh` and adapt the SSH access (same values as `llm_metrics.sh`):

- `USER@AI-SERVER-HOST` + `/config/ssh_ai_server`

```bash
Usage: llm_logs.sh <container> [lines]   # lines default 200, max 1000
```

### 3. Configure the card

Set `logs_target` to the Docker container name on each service (or in the visual editor, **Actions tab → Logs container**). Optionally set `logs_lines` to the number of lines to fetch (1-1000, default 200 — **Actions tab → Logs lines**).

**Note:** the modal shows an inline error if the integration isn't installed yet — install it and restart HA first.

## SparkDash Mode (dynamic source)

The card can read live data from [SparkDash](https://github.com/MiaAI-Lab/sparkDash) instead of Home Assistant sensors, and start/stop the model launchers SparkDash knows about.

Because SparkDash sends no CORS headers, the browser card never calls it directly — the `ai_server` HA integration proxies allowlisted requests server-side (`ai_server.sparkdash_api`).

### 1. Configure the integration (one-time, HA-side)

```yaml
ai_server:
  logs_script: /config/scripts/llm_logs.sh   # optional, default
  sparkdash_url: http://192.168.1.100:5555    # optional, this is the default
  sparkdash_token: ""                         # optional bearer token (if SPARKDASH_TOKEN is set)
```

Restart Home Assistant. Only these paths can be proxied: `GET /api/sparks`, `GET /api/sparks/:id/metrics`, `GET /api/sparks/:id/llm-launchers`, `POST /api/sparks/:id/llm-launchers/:lid/start|stop`.

### 2. Configure the card

```yaml
servers:
  - name: GX10
    sparkdash:
      spark_id: gx10        # id from GET /api/sparks
      discover: true        # optional — auto-list LLM ports from SparkDash
services: []
```

Or with explicit services (works without `discover`):

```yaml
servers:
  - name: GX10
    sparkdash:
      spark_id: gx10
services:
  - name: DeepSeek-V4.1-Flash
    sparkdash_port: 8888                              # LLM port on the spark
    sparkdash_launcher: deepseek-v4-1-flash-1214-e7a284  # optional — enables Start/Stop
```

What comes from SparkDash when a service has `sparkdash_port` (and its server has a `sparkdash` block):

- **Status** — `metrics.llm[].available` → running/stopped
- **Model** — `modelId` (fallback `models[0]`)
- **Performance** — running/waiting slots, `generationTps`, TTFT (`ttftP95Seconds`, fallback `ttftSeconds`, in ms) and ITL (`itlP95Seconds`, in ms)
- **Server bars** — GPU usage, GPU memory (`gpu.vram.used/total`), RAM (`ram.used/total`), GPU temperature

**Actions:** Start/Stop call the SparkDash model launcher (`/llm-launchers/:id/start|stop`). There is no restart endpoint upstream, so the restart button is not offered in SparkDash mode. Start can take minutes (launcher scripts); the status shows *starting* until SparkDash reports the port as available.

**Discover mode:** `discover: true` lists every LLM port SparkDash reports for that spark as a service card (named after its model). Explicit services for the same `sparkdash_port` are not duplicated. Launcher binding is only applied when unambiguous (launcher `port` matches, single port + single launcher, or launcher name equals the model name); otherwise the cards show metrics without Start/Stop — set `sparkdash_launcher` explicitly to control them.

A Spark with LLM monitoring off (SparkDash workers — workers can never enable it, only Head/Standalone units; Head is always on, Standalone has a checkbox) reports no LLM ports. For those units `discover: true` falls back to SparkDash's **model launchers**: one card per launcher with Start/Stop, status from SparkDash's launcher probe (`GET /api/sparks/:id/llm-launchers?status=1`), and no model/perf metrics (SparkDash has none for that unit).

One server entry per SparkDash spark: add a second `servers[]` item with the other `sparkdash.spark_id` (e.g. `gx102`) to show both units in one card.

**Failure handling:** if SparkDash is unreachable or the `ai_server` integration is not updated, SparkDash-configured services show `unknown` and the server bars are hidden; no error spam. Entity-based services (`metrics_entity`, `server.metrics`) keep working exactly as before.

## Changelog

### v1.5.0
- **SparkDash mode** — New dynamic data/action source: `servers[].sparkdash: { spark_id, discover }` reads status, model, performance (running/waiting slots, Gen tok/s, TTFT, ITL) and server bars (GPU usage, GPU memory, RAM, GPU temperature) from [SparkDash](https://github.com/MiaAI-Lab/sparkDash) instead of HA sensors, and starts/stops its model launchers (`services[].sparkdash_port`, `services[].sparkdash_launcher`).
- **Discover mode** — `discover: true` lists LLM ports SparkDash reports for the spark (named after the model) and binds launchers when unambiguous; units without LLM monitoring (workers) fall back to their SparkDash model launchers with Start/Stop and launcher status.
- **HA-side proxy** — New `ai_server.sparkdash_api` service (allowlisted GET/POST paths, optional `sparkdash_url` / `sparkdash_token` in the `ai_server:` YAML block) because SparkDash sends no CORS headers.
- **Visual editor** — SparkDash spark id + discover toggle per server, SparkDash port/launcher id per service.
- Existing entity-based configs (`metrics_entity`, `server.metrics`, HA service actions) are unchanged; SparkDash failures degrade to `unknown` without errors. Refresh timer is no longer reset by HA re-renders, and the `services` array now defaults to `[]` (useful for discover-only configs).

### v1.4.0
- **Multi-server support** — A new `servers:` array lets you manage multiple physical machines (e.g. 2× DGX Spark) in a single card. Each entry declares its own `name`, `ip`, `metrics` and `customActions`.
- New `services[].server_index` option assigns a service to one of the entries in `servers[]` (default `0`)
- Card-level `title:` shown above all server sections when in multi-server mode
- Visual editor: **Servers** section with add/remove buttons; per-server custom actions; **Server** dropdown on each service's Basic tab (only when 2+ servers)
- Rétrocompatibility: configs using only `server:` (no `servers:`) keep the v1.3 behavior unchanged
- Layout: all server metric sections (headers, bars, custom actions) are grouped at the top of the card; services are listed below, grouped under their server header in multi-server mode

### v1.3.1
- Log Viewer: lightweight syntax highlighting (levels, timestamps, URLs, JSON, numbers, error keywords — no external dependency), client-side line filter with match count, newest/oldest order toggle (newest-first by default)
- New `services[].logs_lines` option — number of log lines to fetch per service (1-1000, default 200, editor: Actions tab → Logs lines)
- Fix: `ai_server.get_logs` crashed with `'typing.TypeAliasType' object is not callable` — `ServiceResponse` is a PEP 695 alias in recent HA core and not callable, the handler now returns plain dicts

### v1.3.0
- **Log Viewer** — on-demand container logs in a full-width modal (loading / refresh / `Esc`), fetched through the new `ai_server.get_logs` HA service (`hass.callWS` + `return_response`)
- New `custom_components/ai_server/` minimal integration + generic `scripts/llm_logs.sh` (SSH `docker logs --tail N <container>` — no per-model mapping)
- New `services[].logs_target` config option = Docker container name (visual editor: Actions tab → Logs container); removed the unused `logs_service` option
- i18n: new `log_modal` EN/FR strings

### v1.2.1
- `llm_metrics.sh`: removed unused `tokens` attribute, renamed `ctx` → `tps` (live generation tok/s) — the only rate the card displays (option `show_tok_iter` → `show_tps`)
- Editor: icon autocomplete now works (missing MDI icon datalist added)
- Build: output file name restored to `dist/llm-server-card.js`
- Docs: README fixed (removed non-existent "Entity Warning" and per-service GPU/VRAM features, documented `server.ip`, corrected status list and `ctx` description)

### v1.2.0
- Editor: service **name** now editable in visual editor (Basic tab)
- Editor: removed empty "Info" section from Entities tab
- `llm_metrics.sh`: Docker health-based status detection, improved vLLM/SGLang/ds4 parsing

### v1.1.0
- (previous release)

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

## Credits

- Inspired by the [Mushroom](https://github.com/piitaya/lovelace-mushroom) card ecosystem
- Built with [Lit](https://lit.dev/) and [Vite](https://vitejs.dev/)
