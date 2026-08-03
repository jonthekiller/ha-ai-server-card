#!/bin/bash
# vllm_metrics.sh
#
# Retourne les metriques du backend AI (vLLM ou ds4-server) au format NEUTRE HA :
#   {"running":N,"waiting":N,"ttft":N,"itl":N,"tokens":N}
#
# Detection AUTOMATIQUE du backend sur le port donne :
#   - vLLM      (ports 10001/10002) : metriques vllm:* / num_requests_*, filtrage par model_name
#   - ds4-server (port 10003)       : metriques ds4_*, pas de filtrage par modele (global)
#
# Mapping ds4-server -> schema neutre :
#   running  = ds4_requests_inflight            (requetes en vol)
#   waiting  = 0                                (pas de metrique de file d'attente)
#   ttft     = 0                                (pas d'histogramme TTFT expose)
#   itl      = 1000 / ds4_decode_tok_s          (ms par token, derive du debit decode)
#   tokens   = ds4_tok_per_step                 (tokens par step == Tok/Iter)

PORT=$1
MODEL=${2//\'/}   # retire les quotes simples : HA passe 'Qwen3.6-27B'

RAW=$(ssh -i /config/homeassistant.key -o StrictHostKeyChecking=no jonthekiller@192.168.1.100 \
  "curl -s --max-time 5 localhost:${PORT}/metrics")

# ── vLLM ──────────────────────────────────────────────────
if echo "$RAW" | grep -q 'num_requests_running\|^vllm:'; then
  echo "$RAW" | grep "${MODEL}" | awk '
    BEGIN { r=0; w=0; ts=0; tn=0; os=0; on=0; tok=0 }
    /num_requests_running/      { r=$2 }
    /num_requests_waiting/      { w=$2 }
    /time_to_first_token_seconds_sum/   { ts=$2 }
    /time_to_first_token_seconds_count/ { tn=$2 }
    /time_per_output_token_seconds_sum/ { os=$2 }
    /time_per_output_token_seconds_count/{ on=$2 }
    /iteration_tokens_total_sum/        { tok=$2 }
    END {
      ttft=(tn>0 ? ts/tn*1000 : 0);
      itl=(on>0 ? os/on*1000 : 0);
      printf "{\"running\":%d,\"waiting\":%d,\"ttft\":%.0f,\"itl\":%.0f,\"tokens\":%s}\n", r, w, ttft, itl, (itl>0 ? 1000/itl : 0)
    }'
  exit 0
fi

# ── ds4-server ────────────────────────────────────────────
echo "$RAW" | awk '
  BEGIN { r=0; w=0; dec=0; tok=0 }
  /ds4_requests_inflight/ { r=$2 }
  /ds4_decode_tok_s/      { dec=$2 }
  /ds4_tok_per_step/      { tok=$2 }
  END {
    itl=(dec>0 ? 1000/dec : 0);
    printf "{\"running\":%d,\"waiting\":%d,\"ttft\":0,\"itl\":%.0f,\"tokens\":%.0f}\n", r, w, itl, dec
  }'
