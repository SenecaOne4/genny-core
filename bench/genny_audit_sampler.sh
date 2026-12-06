#!/bin/sh
# GENNY AUDIT SAMPLER (Dec 3 2026, Seneca's drag-race hunt): detached
# from the camp wrapper at camp entry when the arm flag exists. Takes
# one snapshot every 30s, 90 snapshots max (45 min - a full slice plus
# its drain), then exits on its own. Each snapshot: top 15 processes
# by CPU, top 15 by RSS, swap + free pages. The log is the audit's
# raw evidence; FORGE reduces it into the candidate list.
K="${1:-0}"
LOG="/Users/seneca/.genny/training/logs/audit-samples.log"
{
  echo "===== AUDIT SAMPLER START slice $K $(date '+%Y-%m-%d %H:%M:%S %Z') pid $$ ====="
  i=0
  while [ $i -lt 90 ]; do
    echo "--- sample $i $(date '+%H:%M:%S') ---"
    echo "[top cpu]"
    ps -arcwwwxo pid,pcpu,rss,comm | head -16
    echo "[top rss]"
    ps -amcwwwxo pid,pcpu,rss,comm | head -16
    sysctl vm.swapusage
    vm_stat | grep -E "Pages free|Pages occupied by compressor"
    i=$((i+1))
    sleep 30
  done
  echo "===== AUDIT SAMPLER END slice $K $(date '+%Y-%m-%d %H:%M:%S %Z') ====="
} >> "$LOG" 2>&1
