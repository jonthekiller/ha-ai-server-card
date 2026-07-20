# AI Server Card

A custom Home Assistant Lovelace card for managing AI inference servers. Monitor status, GPU/CPU metrics, and control services directly from your dashboard.

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![HACS](https://img.shields.io/badge/HACS-Default-41BDF5)

## Features

- **Service Status** — Real-time status badges (running, stopped, restarting)
- **GPU Metrics** — VRAM usage with color-coded progress bars
- **System Metrics** — CPU and RAM usage monitoring
- **Service Controls** — Start, stop, restart services with one click
- **Mushroom Style** — Clean, modern design matching the Mushroom card ecosystem
- **Configurable** — Custom refresh interval, compact mode, show/hide metrics
- **Multi-Service** — Manage multiple AI services (vLLM, Ollama, llama.cpp, etc.)

## Installation

### HACS (Recommended)

1. Add this repository as a custom repository in HACS
2. Search for "AI Server Card" and install
3. Restart Home Assistant
4. Add the card to your dashboard

### Manual

1. Download `dist/llm-server-card.js`
2. Place it in `/www/` of your Home Assistant config
3. Add the resource in **Settings → Devices & Services → Resources**
4. Add the card to your dashboard

## Configuration

### YAML Configuration

```yaml
type: custom:llm-server-card
title: "AI Server"
server:
  name: "Inference Node"
  ip: "192.168.1.100"
  connection_type: shell_command
services:
  - name: "vLLM"
    container: "vllm"
    icon: "mdi:robot"
    status_entity: "sensor.vllm_status"
    model_entity: "sensor.vllm_model"
    gpu_entity: "sensor.vllm_gpu_usage"
    memory_entity: "sensor.vllm_memory_usage"
    cpu_entity: "sensor.vllm_cpu_usage"
    uptime_entity: "sensor.vllm_uptime"
    start_service: "shell_command.vllm_start"
    stop_service: "shell_command.vllm_stop"
    restart_service: "shell_command.vllm_restart"
    logs_service: "shell_command.vllm_logs"
  - name: "Ollama"
    container: "ollama"
    status_entity: "sensor.ollama_status"
    gpu_entity: "sensor.ollama_gpu_usage"
    memory_entity: "sensor.ollama_memory_usage"
    start_service: "shell_command.ollama_start"
    stop_service: "shell_command.ollama_stop"
    restart_service: "shell_command.ollama_restart"
options:
  show_gpu: true
  show_memory: true
  show_cpu: false
  show_uptime: true
  show_model: true
  refresh_interval: 30
  compact: false
```

### Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `type` | string | — | `custom:llm-server-card` |
| `title` | string | — | Card title (optional) |
| `server` | object | — | Server configuration |
| `server.name` | string | — | Server display name |
| `server.ip` | string | — | Server IP address (optional) |
| `server.connection_type` | string | `shell_command` | Connection type |
| `services` | array | — | List of AI services |
| `services[].name` | string | — | Service display name |
| `services[].container` | string | — | Docker container name |
| `services[].icon` | string | auto | MDI icon name |
| `services[].status_entity` | string | — | HA entity for status |
| `services[].model_entity` | string | — | HA entity for current model |
| `services[].gpu_entity` | string | — | HA entity for GPU usage (%) |
| `services[].memory_entity` | string | — | HA entity for memory usage (%) |
| `services[].cpu_entity` | string | — | HA entity for CPU usage (%) |
| `services[].uptime_entity` | string | — | HA entity for uptime |
| `services[].start_service` | string | — | HA service to start |
| `services[].stop_service` | string | — | HA service to stop |
| `services[].restart_service` | string | — | HA service to restart |
| `services[].logs_service` | string | — | HA service to show logs |
| `options.show_gpu` | boolean | `true` | Show GPU metrics |
| `options.show_memory` | boolean | `true` | Show memory metrics |
| `options.show_cpu` | boolean | `false` | Show CPU metrics |
| `options.show_uptime` | boolean | `true` | Show uptime |
| `options.show_model` | boolean | `true` | Show current model |
| `options.refresh_interval` | number | `30` | Auto-refresh interval (seconds) |
| `options.compact` | boolean | `false` | Compact display mode |

## Home Assistant Setup

### Shell Commands (SSH)

Add to your `configuration.yaml` or `shell_command.yaml`:

```yaml
shell_command:
  # vLLM
  vllm_start: "ssh user@ai-server 'docker start vllm'"
  vllm_stop: "ssh user@ai-server 'docker stop vllm'"
  vllm_restart: "ssh user@ai-server 'docker restart vllm'"
  vllm_status: "ssh user@ai-server 'docker inspect --format=\"{{.State.Status}}\" vllm'"
  vllm_gpu: "ssh user@ai-server 'nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader'"

  # Ollama
  ollama_start: "ssh user@ai-server 'docker start ollama'"
  ollama_stop: "ssh user@ai-server 'docker stop ollama'"
  ollama_restart: "ssh user@ai-server 'docker restart ollama'"
```

### Sensors

Create sensors to monitor your services:

```yaml
sensor:
  - platform: command_line
    name: "vLLM Status"
    command: "ssh user@ai-server 'docker inspect --format=\"{{.State.Status}}\" vllm'"
    scan_interval: 30

  - platform: command_line
    name: "vLLM GPU Usage"
    command: "ssh user@ai-server 'nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader'"
    scan_interval: 30
    value_template: "{{ value.split(',')[0].strip() }}"
    unit_of_measurement: "%"
```

## Screenshots

*(Coming soon)*

## Roadmap

- [ ] Docker API direct connection
- [ ] Real-time WebSocket updates
- [ ] i18n (French, English)
- [ ] Service logs viewer
- [ ] Template support for custom metrics
- [ ] Dark mode optimizations

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

## Credits

- Inspired by the [Mushroom](https://github.com/piitaya/lovelace-mushroom) card ecosystem
- Built with [Lit](https://lit.dev/) and [Vite](https://vitejs.dev/)