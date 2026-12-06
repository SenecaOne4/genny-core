#!/bin/bash
set -u
ROOT="$HOME/.genny/training"
OUT="$ROOT/logs/batch1v2.json"
LOG="$ROOT/logs/batch1v2.log"
TIMEF="$ROOT/logs/batch1v2.time"
mkdir -p "$ROOT/logs" "$ROOT/runs/batch1-v2"
exec >> "$LOG" 2>&1
echo "=== batch1v2 start $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
sysctl vm.swapusage
vm_stat | head -6
START=$(date +%s)
/usr/bin/time -l -o "$TIMEF" "$ROOT/venv/bin/python" -m mlx_lm lora --config "$ROOT/batch1_config_v2.yaml"
RC=$?
END=$(date +%s)
sysctl vm.swapusage
MAXRSS=$(grep "maximum resident set size" "$TIMEF" | awk '{print $1}')
printf '{"rc": %s, "wall_seconds": %s, "max_rss_bytes": %s, "at": "%s"}\n' "$RC" "$((END-START))" "${MAXRSS:-null}" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$OUT"
echo "=== batch1v2 done rc=$RC wall=$((END-START))s maxrss=${MAXRSS} $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
exit $RC
