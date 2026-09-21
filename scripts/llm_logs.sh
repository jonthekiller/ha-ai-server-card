#!/bin/bash
# Returns the last N lines of a Docker container's logs on the LLM server.
# Pure shell — run from HA, nothing deployed on the LLM server.
#
# Usage: llm_logs.sh <container> [lines]
#   container: Docker container name on the LLM server (same value as card config logs_target)
#   lines:     how many lines to fetch (default 200, max 1000)
#
# No per-model mapping to maintain: adding a model = no script change.
#
# Adapt USER@AI-SERVER-HOST and the SSH key to your setup
# (same values as llm_metrics.sh).

# Usage: llm_logs.sh <container> [lines] [host]
#   container: Docker container name on the LLM server
#   lines:     how many lines to fetch (default 200, max 1000)
#   host:      optional IP/hostname of the LLM server. Omit → default host.
#             The card sends the `ip` from the server's config, so one script
#             handles multiple Spark machines.
#
# Adapt USER and AI-SERVER-HOST (default) and the SSH key to your setup.

CONTAINER=${1:-}
LINES=${2:-200}
HOST=${3:-AI-SERVER-HOST}

if [ -z "$CONTAINER" ]; then
  echo "Usage: llm_logs.sh <container> [lines] [host]" >&2
  exit 1
fi

# Cap the number of lines so the card response stays small
LINES=$(( LINES > 1000 ? 1000 : LINES ))

SSH="ssh -i /config/ssh_ai_server -o StrictHostKeyChecking=no -o ConnectTimeout=10 USER@${HOST}"

$SSH "sudo docker logs --tail ${LINES} ${CONTAINER} 2>&1"
