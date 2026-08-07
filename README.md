# AI Server Card

A custom Home Assistant Lovelace card for managing AI inference servers. Monitor status, GPU/CPU metrics, and control services directly from your dashboard.

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)

## Features

- **Service Status** — Real-time status badges (running, stopped, starting, restarting, paused, unknown)
- **Optimistic UI** — Status updates instantly after action (start/stop/restart), reverts on error
- **Toast Notifications** — Visual feedback on every action (success/error)
- **Server Metrics** — Shared GPU/RAM/temperature bars for multi-model setups
- **Per-Service Metrics** — VRAM, temperature, TPS, context length per service
- **vLLM Performance** — Running, waiting, TTFT, ITL (inter-token latency) and tokens/iter per service
- **Expand/Collapse** — Collapsible per-service metrics with animated chevron (compact mode collapses by default)
- **Last Updated** — Relative "last update" timestamp in the header
- **Entity Warning** — Orange indicator when an entity is unavailable
- **Service Controls** — Start, stop, restart services with one click; buttons disabled during transitions
- **Manual Refresh** — Force-refresh button to sync card with current HA state
- **i18n** — French/English translations auto-detected from HA language (`hass.language`)
- **Mushroom Style** — Clean, modern design matching the Mushroom card ecosystem
- **Configurable** — Custom refresh interval, compact mode, show/hide metrics
- **Multi-Service** — Manage multiple AI services (vLLM, Ollama, llama.cpp, etc.)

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

### 3. Card Configuration

```yaml
type: custom:llm-server-card
server:
  name: AI Server
  ip: 192.168.1.XX  # your AI server IP
  metrics:  # Shared server-level metrics (displayed once)
    gpu_entity: sensor.ai_gpu_usage
    memory_entity: sensor.ai_uma_memory_usage
    temperature_entity: sensor.ai_gpu_temperature
services:
  - name: "Qwen3.6-27B"
    status_entity: sensor.ai_vllm_status_27b
    start_service: shell_command.vllm_27b_start
    stop_service: shell_command.vllm_27b_stop
    restart_service: shell_command.vllm_27b_restart
  - name: "Qwen3.6-35B"
    status_entity: sensor.ai_vllm_status_35b
    start_service: shell_command.vllm_35b_start
    stop_service: shell_command.vllm_35b_stop
    restart_service: shell_command.vllm_35b_restart
options:
  refresh_interval: 15
```

## Configuration Options

### Server

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `server.name` | string | — | Server display name |
| `server.ip` | string | — | Server IP address (optional) |
| `server.connection_type` | string | `shell_command` | Connection type |
| `server.metrics` | object | — | Shared server-level metrics |
| `server.metrics.gpu_entity` | string | — | GPU usage entity (%) |
| `server.metrics.memory_entity` | string | — | Memory/VRAM usage entity (%) |
| `server.metrics.temperature_entity` | string | — | Temperature entity (°C) |

### Services

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `services[].name` | string | — | Service display name |
| `services[].container` | string | — | Docker container name |
| `services[].icon` | string | auto | MDI icon name |
| `services[].status_entity` | string | — | HA entity for status |
| `services[].model_entity` | string | — | HA entity for current model |
| `services[].gpu_entity` | string | — | HA entity for GPU usage (%) |
| `services[].vram_entity` | string | — | HA entity for VRAM usage (MB) |
| `services[].temperature_entity` | string | — | HA entity for GPU temp (°C) |
| `services[].memory_entity` | string | — | HA entity for memory usage (%) |
| `services[].cpu_entity` | string | — | HA entity for CPU usage (%) |
| `services[].tps_entity` | string | — | HA entity for tokens/sec |
| `services[].context_entity` | string | — | HA entity for context length |
| `services[].metrics_entity` | string | — | HA entity for vLLM performance (JSON: running, waiting, ttft, itl, tokens) |
| `services[].uptime_entity` | string | — | HA entity for uptime |
| `services[].start_service` | string | — | HA service to start |
| `services[].stop_service` | string | — | HA service to stop |
| `services[].restart_service` | string | — | HA service to restart |
| `services[].logs_service` | string | — | HA service to show logs |

### Display Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `options.show_gpu` | boolean | `true` | Show GPU usage |
| `options.show_vram` | boolean | `true` | Show VRAM usage |
| `options.show_temperature` | boolean | `true` | Show GPU temperature |
| `options.show_memory` | boolean | `true` | Show memory usage |
| `options.show_cpu` | boolean | `false` | Show CPU usage |
| `options.show_tps` | boolean | `true` | Show tokens/sec |
| `options.show_context` | boolean | `true` | Show context length |
| `options.show_uptime` | boolean | `true` | Show uptime |
| `options.show_model` | boolean | `true` | Show current model |
| `options.show_actions` | boolean | `true` | Show action buttons |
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
| VRAM Usage | `nvidia-smi --query-gpu=memory.used,memory.total` | 15s |
| GPU Temp | `nvidia-smi --query-gpu=temperature.gpu` | 30s |
| UMA Memory | `free -m \| awk 'NR==2{printf "%.1f", \$3/\$2*100}'` | 15s |
| vLLM Status | `docker inspect --format='{{.State.Status}}' vllm` | 30s |
| vLLM Model | `curl localhost:8000/v1/models \| jq` | 5min |
| vLLM TPS | `curl localhost:8000/metrics` | 10s |
| vLLM Context | `curl localhost:8000/v1/models \| jq` | 5min |
| vLLM Uptime | `docker inspect --format='{{.State.StartedAt}}'` | 60s |

## vLLM Performance Metrics (JSON Sensor)

A single sensor can capture all vLLM performance metrics for one model:

```yaml
- platform: command_line
  name: "vLLM 27B Metrics"
  command: >
    ssh -i /config/ssh_key user@server "
    curl -s localhost:8000/metrics | grep 'model_name=Qwen3.6-27B' | awk '
    BEGIN { r=0; w=0; s=0; n=0; is=0; ic=0; k=0 }
    /num_requests_running/ { r=\$2 }
    /num_requests_waiting/ { w=\$2 }
    /time_to_first_token_seconds_sum/ { s=\$2 }
    /time_to_first_token_seconds_count/ { n=\$2 }
    /time_per_output_token_seconds_sum/ { is=\$2 }
    /time_per_output_token_seconds_count/ { ic=\$2 }
    /iteration_tokens_total_sum/ { k=\$2 }
    END { t=(n>0?s/n*1000:0); lat=(ic>0?is/ic*1000:0); printf \"{\\\"running\\\":%s,\\\"waiting\\\":%s,\\\"ttft\\\":%.0f,\\\"itl\\\":%.0f,\\\"tokens\\\":%s}\n\", r, w, t, lat, k }'
    "
  json_attributes:
    - running
    - waiting
    - ttft
    - itl
    - tokens
  scan_interval: 15
  value_template: "{{ value_json.running | default(0) }}"
```

**Output:** `{"running":3,"waiting":0,"ttft":450,"itl":85,"tokens":256}`

**Card config:**
```yaml
services:
  - name: "Qwen3.6-27B"
    status_entity: sensor.spark_qwen3_6_27b_status
    metrics_entity: sensor.vllm_27b_metrics
```

The card displays:
- **Running** — concurrent requests
- **Waiting** — queue depth (orange if > 0)
- **TTFT** — Time to First Token (ms, bar 0-8000ms)
- **ITL** — Inter-Token Latency (ms, bar 0-300ms)
- **Tok/Iter** — tokens per iteration

## Screenshots

*(Coming soon)*

## Roadmap

- [ ] Docker API direct connection
- [ ] Real-time WebSocket updates
- [ ] Service logs viewer
- [ ] Template support for custom metrics
- [ ] Multi-server support
- [ ] Dark mode polish
- [ ] Publish on GitHub for HACS

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

## Credits

- Inspired by the [Mushroom](https://github.com/piitaya/lovelace-mushroom) card ecosystem
- Built with [Lit](https://lit.dev/) and [Vite](https://vitejs.dev/)