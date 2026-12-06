#!/bin/bash
set -u
ROOT="$HOME/.genny/training"
OUT="$ROOT/logs/batch1.json"
LOG="$ROOT/logs/batch1.log"
TIMEF="$ROOT/logs/batch1.time"
mkdir -p "$ROOT/logs" "$ROOT/runs/batch1"
exec >> "$LOG" 2>&1
echo "=== batch1 start $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
sysctl vm.swapusage
vm_stat | head -6
START=$(date +%s)
/usr/bin/time -l -o "$TIMEF" "$ROOT/venv/bin/python" -m mlx_lm lora --config "$ROOT/batch1_config.yaml"
RC=$?
END=$(date +%s)
sysctl vm.swapusage
MAXRSS=$(grep "maximum resident set size" "$TIMEF" | awk '{print $1}')
printf '{"rc": %s, "wall_seconds": %s, "max_rss_bytes": %s, "at": "%s"}\n' "$RC" "$((END-START))" "${MAXRSS:-null}" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$OUT"
echo "=== batch1 done rc=$RC wall=$((END-START))s maxrss=${MAXRSS} $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
