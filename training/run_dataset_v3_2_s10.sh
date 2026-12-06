#!/bin/bash
set -u
ROOT="$HOME/.genny/training"
OUT="$ROOT/logs/datasetv3_2_s10.json"
LOG="$ROOT/logs/datasetv3_2_s10.log"
TIMEF="$ROOT/logs/datasetv3_2_s10.time"
mkdir -p "$ROOT/logs" "$ROOT/runs/dataset-v3.2-scout"
exec >> "$LOG" 2>&1
echo "=== datasetv3.2 slice 10 start $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
sysctl vm.swapusage
vm_stat | head -6
START=$(date +%s)
/usr/bin/time -l -o "$TIMEF" "$ROOT/venv/bin/python" -m mlx_lm lora --config "$ROOT/dataset_v3_2_config_s10.yaml"
RC=$?
END=$(date +%s)
sysctl vm.swapusage
MAXRSS=$(grep "maximum resident set size" "$TIMEF" | awk '{print $1}')
printf '{"rc": %s, "wall_seconds": %s, "max_rss_bytes": %s, "at": "%s"}\n' "$RC" "$((END-START))" "${MAXRSS:-null}" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$OUT"
echo "=== datasetv3.2 slice 10 done rc=$RC wall=$((END-START))s maxrss=${MAXRSS} $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
exit $RC
