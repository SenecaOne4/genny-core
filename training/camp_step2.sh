#!/bin/bash
set -u
ROOT="$HOME/.genny/training"
LOG="$ROOT/logs/camp_headroom.log"
mkdir -p "$ROOT/logs"
exec >> "$LOG" 2>&1
echo "=== camp step2 (Sentinel) start $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
echo "--- ollama ps before ---"
curl -s http://127.0.0.1:11434/api/ps || echo "ollama api unreachable"
echo
MODEL=$(curl -s http://127.0.0.1:11434/api/ps | "$ROOT/venv/bin/python" -c "import sys,json; d=json.load(sys.stdin); ms=d.get('models',[]); print(ms[0]['name'] if ms else '')" 2>/dev/null)
if [ -n "$MODEL" ]; then
  echo "unloading model: $MODEL"
  curl -s -X POST http://127.0.0.1:11434/api/generate -d "{\"model\": \"$MODEL\", \"keep_alive\": 0}" > /dev/null
  sleep 3
  echo "--- ollama ps after unload ---"
  curl -s http://127.0.0.1:11434/api/ps
  echo
else
  echo "no model loaded in ollama — nothing to unload"
fi
for i in 1 2 3; do
  echo "--- headroom read $i $(date -u +%Y-%m-%dT%H:%M:%SZ) ---"
  sysctl vm.swapusage
  vm_stat | grep -E "Pages free|Pages inactive|Pages wired|Pages occupied by compressor|Swapouts|Swapins"
  memory_pressure 2>/dev/null | grep -i "free percentage" || true
  [ "$i" -lt 3 ] && sleep 60
done
echo "=== camp step2 done $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
