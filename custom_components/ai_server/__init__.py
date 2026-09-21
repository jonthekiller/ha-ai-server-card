"""AI Server integration.

Minimal helper integration for the ha-ai-server-card Lovelace card.

Exposes the `ai_server.get_logs` service which fetches the last lines of a
Docker container's logs on the LLM server (via the HA-side script
`/config/scripts/llm_logs.sh`) and returns them as a service response.
The card calls the service over the websocket `call_service` command with
`return_response: true` and displays the logs in a full-width modal.

Service data:
    target: Docker container name on the LLM server (e.g. "qwen3.8-27b-sglang")
    lines:  how many lines to fetch (default 200, max 1000)

No config flow: optional YAML configuration in configuration.yaml

    ai_server:
      logs_script: /config/scripts/llm_logs.sh   # default
"""

from __future__ import annotations

import asyncio
import logging
import re

import voluptuous as vol

from homeassistant.core import HomeAssistant, SupportsResponse
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

_LOGGER = logging.getLogger(__name__)

DOMAIN = "ai_server"
SERVICE_GET_LOGS = "get_logs"

DEFAULT_LOGS_SCRIPT = "/config/scripts/llm_logs.sh"
DEFAULT_LINES = 200
MIN_LINES = 1
MAX_LINES = 1000
COMMAND_TIMEOUT = 30  # seconds, enforced on the script via `timeout`
FETCH_TIMEOUT = 35  # seconds, hard Python-level cap
MAX_LOG_BYTES = 100_000  # response payload cap

# The domain must be declared in configuration.yaml for the component to be
# set up (no config flow). An empty block (`ai_server:`) is allowed.
CONFIG_SCHEMA = vol.Schema(
    {
        DOMAIN: vol.Any(
            None,
            vol.Schema(
                {
                    vol.Optional("logs_script", default=DEFAULT_LOGS_SCRIPT): cv.string,
                }
            ),
        )
    },
    extra=vol.ALLOW_EXTRA,
)

# Docker container names: alphanumerics, dots, underscores and dashes
TARGET_SCHEMA = vol.All(
    cv.string,
    vol.Match(r"^[A-Za-z0-9_.-]+$"),
)

# SSH host/IP passed to the logs script — strictly validated (shell safety)
HOST_SCHEMA = vol.All(
    cv.string,
    vol.Match(r"^[A-Za-z0-9._-]+$"),
)

SERVICE_GET_LOGS_SCHEMA = vol.Schema(
    {
        vol.Required("target"): TARGET_SCHEMA,
        vol.Optional("host"): HOST_SCHEMA,
        vol.Optional("lines", default=DEFAULT_LINES): vol.All(int, vol.Range(min=MIN_LINES, max=MAX_LINES)),
    }
)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up the AI Server component from YAML (no config entries)."""
    domain_config = config.get(DOMAIN) or {}
    if not isinstance(domain_config, dict):
        domain_config = {}
    logs_script = domain_config.get("logs_script", DEFAULT_LOGS_SCRIPT)

    _LOGGER.info(
        "AI Server integration loaded (logs_script=%s)", logs_script
    )

    async def _handle_get_logs(call) -> dict:
        """Run the log fetch script and return its output."""
        target = call.data["target"]
        lines = call.data.get("lines", DEFAULT_LINES)
        host = call.data.get("host")

        # host is optional: script falls back to its default AI-SERVER-HOST
        cmd = f"timeout {COMMAND_TIMEOUT} bash {logs_script} {target} {lines}"
        if host:
            cmd += f" {host}"
        _LOGGER.debug("ai_server.get_logs: %s", cmd)

        try:
            process = await asyncio.create_subprocess_shell(
                cmd,
                stdin=None,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                close_fds=False,  # required for posix_spawn
            )
            try:
                async with asyncio.timeout(FETCH_TIMEOUT):
                    stdout, stderr = await process.communicate()
            except TimeoutError:
                process.kill()
                await process.wait()
                return {
                    "logs": None,
                    "error": f"Timed out after {FETCH_TIMEOUT}s fetching logs for '{target}'",
                }

            logs = stdout.decode(errors="replace").strip()
            error = stderr.decode(errors="replace").strip()

            if process.returncode != 0 and not logs:
                return {
                    "logs": None,
                    "error": error or f"Command exited with code {process.returncode}",
                }

            if len(logs) > MAX_LOG_BYTES:
                logs = logs[-MAX_LOG_BYTES:]

            return {"logs": logs or None, "error": error or None}
        except OSError as err:
            _LOGGER.warning("ai_server.get_logs failed: %s", err)
            return {"logs": None, "error": f"Failed to run logs script: {err}"}

    hass.services.async_register(
        DOMAIN,
        SERVICE_GET_LOGS,
        _handle_get_logs,
        schema=SERVICE_GET_LOGS_SCHEMA,
        supports_response=SupportsResponse.OPTIONAL,
    )

    return True
