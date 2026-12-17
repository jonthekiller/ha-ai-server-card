"""AI Server integration.

Minimal helper integration for the ha-ai-server-card Lovelace card.

Exposes:

- `ai_server.get_logs`: fetches the last lines of a Docker container's logs
  on the LLM server (via the HA-side script `/config/scripts/llm_logs.sh`).
- `ai_server.sparkdash_api`: server-side proxy for the SparkDash REST API
  (the card's browser origin cannot call SparkDash directly — no CORS).

Service data (get_logs):
    target: Docker container name on the LLM server (e.g. "qwen3.8-27b-sglang")
    lines:  how many lines to fetch (default 200, max 1000)

Service data (sparkdash_api):
    method: GET or POST
    path:   allowlisted SparkDash API path (no arbitrary URLs)
    body:   optional JSON object (POST only)

No config flow: optional YAML configuration in configuration.yaml

    ai_server:
      logs_script: /config/scripts/llm_logs.sh   # default
      sparkdash_url: http://192.168.1.100:5555    # default
      sparkdash_token: ""                        # optional bearer token
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from urllib.parse import urlparse

import aiohttp
import voluptuous as vol

from homeassistant.core import HomeAssistant, SupportsResponse
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.typing import ConfigType

_LOGGER = logging.getLogger(__name__)

DOMAIN = "ai_server"
SERVICE_GET_LOGS = "get_logs"
SERVICE_SPARKDASH_API = "sparkdash_api"

DEFAULT_LOGS_SCRIPT = "/config/scripts/llm_logs.sh"
DEFAULT_LINES = 200
MIN_LINES = 1
MAX_LINES = 1000
COMMAND_TIMEOUT = 30  # seconds, enforced on the script via `timeout`
FETCH_TIMEOUT = 35  # seconds, hard Python-level cap
MAX_LOG_BYTES = 100_000  # response payload cap

DEFAULT_SPARKDASH_URL = "http://192.168.1.100:5555"
SPARKDASH_TIMEOUT = 15  # seconds per request


def _validate_http_url(value: object) -> str:
    """Validate a plain http(s) base URL (no credentials, no query)."""
    url = str(value).strip().rstrip("/")
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise vol.Invalid("expected an http:// or https:// URL")
    if any(ch.isspace() or ord(ch) < 0x20 or ord(ch) == 0x7F for ch in url):
        raise vol.Invalid("invalid url")
    return url


# Only these SparkDash paths may be proxied. No arbitrary URLs (no SSRF).
SPARKDASH_GET_PATTERNS = (
    re.compile(r"^/api/sparks$"),
    re.compile(r"^/api/sparks/[A-Za-z0-9_-]+/metrics$"),
    # `?status=1` asks SparkDash for the launcher running/stopped probe
    re.compile(r"^/api/sparks/[A-Za-z0-9_-]+/llm-launchers(\?status=1)?$"),
)
SPARKDASH_POST_PATTERNS = (
    re.compile(r"^/api/sparks/[A-Za-z0-9_-]+/llm-launchers/[A-Za-z0-9_-]+/(start|stop)$"),
)

# The domain must be declared in configuration.yaml for the component to be
# set up (no config flow). An empty block (`ai_server:`) is allowed.
CONFIG_SCHEMA = vol.Schema(
    {
        DOMAIN: vol.Any(
            None,
            vol.Schema(
                {
                    vol.Optional("logs_script", default=DEFAULT_LOGS_SCRIPT): cv.string,
                    vol.Optional(
                        "sparkdash_url", default=DEFAULT_SPARKDASH_URL
                    ): _validate_http_url,
                    vol.Optional("sparkdash_token", default=""): cv.string,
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

SERVICE_SPARKDASH_API_SCHEMA = vol.Schema(
    {
        vol.Required("method"): vol.All(str, vol.Upper, vol.In(["GET", "POST"])),
        vol.Required("path"): cv.string,
        vol.Optional("body"): vol.Any(dict, None),
    }
)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up the AI Server component from YAML (no config entries)."""
    domain_config = config.get(DOMAIN) or {}
    if not isinstance(domain_config, dict):
        domain_config = {}
    logs_script = domain_config.get("logs_script", DEFAULT_LOGS_SCRIPT)
    sparkdash_url = _validate_http_url(
        domain_config.get("sparkdash_url") or DEFAULT_SPARKDASH_URL
    )
    sparkdash_token = domain_config.get("sparkdash_token") or ""

    _LOGGER.info(
        "AI Server integration loaded (logs_script=%s, sparkdash_url=%s)",
        logs_script,
        sparkdash_url,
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

    last_proxy_error: dict[str, float] = {}

    def _proxy_error(error: str) -> dict:
        """Log at warning level, rate-limited to once per 60 s per message."""
        now = hass.loop.time()
        if now - last_proxy_error.get(error, -60.0) >= 60.0:
            last_proxy_error[error] = now
            _LOGGER.warning("ai_server.sparkdash_api: %s", error)
        return {"ok": False, "status": None, "data": None, "error": error}

    async def _handle_sparkdash_api(call) -> dict:
        """Proxy an allowlisted request to the SparkDash REST API."""
        method = call.data["method"]
        path = call.data["path"].strip()
        body = call.data.get("body")

        patterns = (
            SPARKDASH_GET_PATTERNS if method == "GET" else SPARKDASH_POST_PATTERNS
        )
        if not any(p.match(path) for p in patterns):
            return {
                "ok": False,
                "status": None,
                "data": None,
                "error": f"path not allowed: {method} {path}",
            }

        headers = {"Accept": "application/json"}
        if sparkdash_token:
            headers["Authorization"] = f"Bearer {sparkdash_token}"

        session = async_get_clientsession(hass)
        url = f"{sparkdash_url}{path}"
        try:
            async with session.request(
                method,
                url,
                json=body if method == "POST" else None,
                headers=headers,
                timeout=aiohttp.ClientTimeout(total=SPARKDASH_TIMEOUT),
            ) as resp:
                text = await resp.text()
                parsed = None
                if text:
                    try:
                        parsed = json.loads(text)
                    except ValueError:
                        parsed = None
                if resp.status >= 400:
                    return {
                        "ok": False,
                        "status": resp.status,
                        "data": None,
                        "error": f"SparkDash HTTP {resp.status}: {text[:200]}",
                    }
                data = parsed if parsed is not None else text
                return {"ok": True, "status": resp.status, "data": data, "error": None}
        except TimeoutError:
            return _proxy_error(
                f"Timed out after {SPARKDASH_TIMEOUT}s calling SparkDash {method} {path}"
            )
        except aiohttp.ClientError as err:
            return _proxy_error(f"SparkDash request failed ({url}): {err}")
        except Exception as err:  # noqa: BLE001 - never raise out of the service
            return _proxy_error(f"SparkDash request failed ({url}): {err}")

    hass.services.async_register(
        DOMAIN,
        SERVICE_SPARKDASH_API,
        _handle_sparkdash_api,
        schema=SERVICE_SPARKDASH_API_SCHEMA,
        supports_response=SupportsResponse.OPTIONAL,
    )

    return True
