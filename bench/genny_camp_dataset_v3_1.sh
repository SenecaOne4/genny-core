K="${1:-0}"
LAST=9
TRAINED=0
ROOT="$HOME/.genny/training"
OUT="/tmp/genny_camp_dataset_v3_1_s${K}.txt"
exec > "$OUT" 2>&1
echo "CAMP DATASET-V3.1 WRAPPER v3 - SLICE $K of $LAST (one-at-a-time shape: this slice is a complete run; the window closes at slice end; REBOOT after every slice that trained - Seneca ruling, Dec 2 2026) - $(date '+%Y-%m-%d %H:%M:%S %Z')"
case "$K" in
  1|2|3|4|5|6|7|8) ITERS=1000 ;;
  9) ITERS=354 ;;
  *) echo "usage: genny_camp_dataset_v3_1.sh <slice 1..$LAST>"; echo "WRAPPER_END slice=$K rc=2"; exit 2 ;;
esac
finish() {
  if [ "$TRAINED" = "1" ]; then
    echo "-- REBOOT STEP (Seneca ruling, Dec 2 2026: reboot after every slice - swap on this box resets reboot-only) --"
    echo "sequence held: slice drained, habitat restored above; the reboot arms now and fires +45s, after this wrapper exits and the runner writes the job verdict"
    nohup sh -c 'sleep 45; /usr/bin/osascript -e "tell application \"System Events\" to restart"' >/dev/null 2>&1 &
    echo "reboot ARMED (+45s, osascript System Events restart - the camp auto-reboot form); post-reboot routine (Dec 1 kill list: Docker Desktop, Hammerspoon, Adobe Creative Cloud) runs under the runner's fresh-boot guard on the far side; the machine then stands normal until the next slice's own fire word"
  fi
  echo "WRAPPER_END slice=$K rc=$1"
  mkdir -p "$ROOT/logs"
  cp "$OUT" "$ROOT/logs/camp_dataset_v3_1_s${K}_wrapper.log" 2>/dev/null
  exit "$1"
}
release_pin() {
  echo "-- habitat pin release: restore the habitat resident --"
  launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/ai.genny.habitat.local-ollama.plist" 2>&1
  echo "habitat bootstrap rc=$? (0 = resident restored; nonzero logged - the status check below arbitrates)"
  sleep 5
  echo "habitat server pids after restore: $(pgrep -f 'habitats/local-ollama/server.py' | tr '\n' ' ')[present=restored]"
  HAB_STAT="$(curl -s -m 15 -o /tmp/genny_habitat_status_v3_1.txt -w '%{http_code}' http://127.0.0.1:18889/api/status 2>/dev/null)"
  echo "habitat /api/status http=${HAB_STAT:-unreachable} body: $(head -c 300 /tmp/genny_habitat_status_v3_1.txt 2>/dev/null)"
  if [ "$HAB_STAT" = "200" ]; then
    echo "habitat restore VERIFIED - /api/status answers 200"
  else
    echo "HABITAT RESTORE UNVERIFIED - /api/status did not answer 200 (http=${HAB_STAT:-none}); check ai.genny.habitat.local-ollama before owner traffic resumes"
  fi
}
close_window() {
  echo "-- slice end: restore the appliance agent + release the pin (machine back to normal) --"
  sh "$HOME/f25.sh"
  sleep 5
  echo "agent pids after drain: $(pgrep -f 'agent/agent.py' | tr '\n' ' ')[present=restored]"
  release_pin
}
echo "-- TRAINING-FIRE RULE guard: fresh boot or hold (Seneca, Nov 27 2026) --"
BOOT_EPOCH="$(sysctl -n kern.boottime | sed -n 's/^{ sec = \([0-9]*\).*/\1/p')"
NOW_EPOCH="$(date +%s)"
UPTIME_S=$((NOW_EPOCH - BOOT_EPOCH))
SWAP_USED_MB="$(sysctl vm.swapusage | sed -n 's/.*used = \([0-9.]*\)M.*/\1/p')"
SWAP_INT="${SWAP_USED_MB%%.*}"
echo "guard reads: uptime_s=$UPTIME_S swap_used_mb=$SWAP_USED_MB"
FRESH=1
[ -z "$BOOT_EPOCH" ] && FRESH=0
[ -z "$SWAP_USED_MB" ] && FRESH=0
[ "$UPTIME_S" -gt 3600 ] && FRESH=0
[ -n "$SWAP_INT" ] && [ "$SWAP_INT" -gt 128 ] && FRESH=0
if [ "$FRESH" != "1" ]; then
  echo "DATASET-V3.1 SLICE $K HELD - not a fresh boot (rule: uptime <= 3600s and swap used <= 128MB; unreadable reads also hold)"
  finish 3
fi
echo "fresh boot confirmed - proceeding to camp entry"
echo "-- camp entry: stand down the appliance agent --"
pkill -f "agent/agent.py" 2>/dev/null
echo "pkill agent rc=$? (1 = already down)"
echo "-- creative worker must be OUT and stays out --"
WPIDS="$(pgrep -f 'creative-worker/worker.py' | tr '\n' ' ')"
if [ -n "$WPIDS" ]; then
  echo "worker FOUND running ($WPIDS) - booting out for camp"
  launchctl bootout "gui/$(id -u)/site.coastloop.creative-worker" 2>&1
  echo "bootout rc=$?"
else
  echo "worker out - confirmed"
fi
echo "-- habitat pin: unload the habitat model + boot out the habitat resident for this slice --"
if [ -f "$HOME/.genny/bin/ollama_unload.py" ]; then
  python3 "$HOME/.genny/bin/ollama_unload.py" 2>&1
  echo "habitat model unload rc=$? (nonzero logged; the pin continues to the bootout; it does not abort the run)"
else
  echo "PIN WARN: ollama_unload.py absent - model unload skipped; the bootout below still pins the resident out"
fi
launchctl bootout "gui/$(id -u)/ai.genny.habitat.local-ollama" 2>&1
PIN_RC=$?
echo "habitat bootout rc=$PIN_RC (0 = pinned out for this slice)"
if [ "$PIN_RC" != "0" ]; then
  echo "PIN WARN: habitat resident NOT booted out - the slice degrades to the v2 posture; the run does NOT abort on a failed pin (the gate below checks the pin for slices 2+)"
fi
sleep 2
echo "habitat server pids after pin: $(pgrep -f 'habitats/local-ollama/server.py' | tr '\n' ' ')[empty=pinned out]"
sysctl vm.swapusage
if [ "$K" -ge 2 ]; then
  echo "-- boundary gate: the recorded previous slice must be proven healthy before slice $K trains --"
  python3 "$HOME/.genny/bin/boundary_check.py" --slice "$K" --prev-iters 1000
  GATE_RC=$?
  if [ "$GATE_RC" != "0" ]; then
    echo "BOUNDARY GATE FAILED rc=$GATE_RC - slice $K does not train; closing this slice's window"
    close_window
    finish 4
  fi
fi
echo "-- training slice $K --"
if [ ! -f "$ROOT/run_dataset_v3_1_s${K}.sh" ]; then
  echo "RUN SCRIPT ABSENT at $ROOT/run_dataset_v3_1_s${K}.sh - aborting (window closed before exit)"
  close_window
  finish 2
fi
TRAINED=1
bash "$ROOT/run_dataset_v3_1_s${K}.sh"
SCRIPT_RC=$?
RUN_RC="$(sed -n 's/.*"rc": \([0-9]*\).*/\1/p' "$ROOT/logs/datasetv3_1_s${K}.json" 2>/dev/null)"
RC="$SCRIPT_RC"
[ -n "$RUN_RC" ] && RC="$RUN_RC"
echo "slice $K training rc=$RC (run-script exit=$SCRIPT_RC, run verdict rc=${RUN_RC:-unreadable})"
if [ "$RC" != "0" ]; then
  echo "slice $K failed rc=$RC - window closes; the chain state still records slice $((K-1)) as last completed"
  close_window
  finish "$RC"
fi
echo "-- recording slice $K into the chain state --"
python3 "$HOME/.genny/bin/boundary_check.py" --record --slice "$K" --iters "$ITERS"
REC_RC=$?
if [ "$REC_RC" != "0" ]; then
  echo "RECORD WARN rc=$REC_RC: slice $K trained clean but its completion did not record - the next slice's gate will fail closed on the missing record until Sentinel repairs it from the logs (fail-closed by design)"
fi
close_window
echo "slice $K complete and recorded - the REBOOT STEP arms in finish (below): the machine returns to normal across the reboot, and slice $((K+1)) waits for its own fire word (its own camp boot gives it its fresh boot)"
finish 0
