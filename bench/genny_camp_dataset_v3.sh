OUT="/tmp/genny_camp_dataset_v3.txt"
exec > "$OUT" 2>&1
echo "CAMP DATASET-V3 WRAPPER $(date '+%Y-%m-%d %H:%M:%S %Z')"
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
  echo "DATASET-V3 HELD - not a fresh boot (rule: uptime <= 3600s and swap used <= 128MB; unreadable reads also hold)"
  echo "WRAPPER_END rc=3"
  mkdir -p "$HOME/.genny/training/logs"
  cp "$OUT" "$HOME/.genny/training/logs/camp_dataset_v3_wrapper.log" 2>/dev/null
  exit 3
fi
echo "fresh boot confirmed - proceeding to camp entry"
release_pin() {
  echo "-- habitat pin release: restore the habitat resident --"
  launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/ai.genny.habitat.local-ollama.plist" 2>&1
  BOOT_RC=$?
  echo "habitat bootstrap rc=$BOOT_RC (0 = resident restored; nonzero logged loudly - if the pin never engaged this reads as already-bootstrapped, which the status check below arbitrates)"
  sleep 5
  echo "habitat server pids after restore: $(pgrep -f 'habitats/local-ollama/server.py' | tr '\n' ' ')[present=restored]"
  HAB_STAT="$(curl -s -m 15 -o /tmp/genny_habitat_status_v3.txt -w '%{http_code}' http://127.0.0.1:18889/api/status 2>/dev/null)"
  echo "habitat /api/status http=${HAB_STAT:-unreachable} body: $(head -c 300 /tmp/genny_habitat_status_v3.txt 2>/dev/null)"
  if [ "$HAB_STAT" = "200" ]; then
    echo "habitat restore VERIFIED - /api/status answers 200"
  else
    echo "HABITAT RESTORE UNVERIFIED - /api/status did not answer 200 (http=${HAB_STAT:-none}); check ai.genny.habitat.local-ollama before owner traffic resumes"
  fi
}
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
echo "-- habitat pin: unload the habitat model + boot out the habitat resident for the whole window --"
echo "the v2 lesson: the 17.5GB habitat model reloaded on demand under live owner traffic mid-run and stayed resident into the Metal OOM that killed dataset-v2 at ~86%; this pin removes that shape - the resident is out, so nothing can summon the model back during the run"
if [ -f "$HOME/.genny/bin/ollama_unload.py" ]; then
  python3 "$HOME/.genny/bin/ollama_unload.py" 2>&1
  echo "habitat model unload rc=$? (a nonzero rc is logged and the pin continues to the bootout; it does not abort the run)"
else
  echo "PIN WARN: ollama_unload.py absent at $HOME/.genny/bin/ollama_unload.py - model unload skipped; the bootout below still pins the resident out"
fi
launchctl bootout "gui/$(id -u)/ai.genny.habitat.local-ollama" 2>&1
PIN_RC=$?
echo "habitat bootout rc=$PIN_RC (0 = pinned out for the window)"
if [ "$PIN_RC" != "0" ]; then
  echo "PIN WARN: habitat resident NOT booted out - the run degrades to the v2 posture (the resident may reload its model under owner traffic); the run does NOT abort on a failed pin"
fi
sleep 2
echo "habitat server pids after pin: $(pgrep -f 'habitats/local-ollama/server.py' | tr '\n' ' ')[empty=pinned out]"
sysctl vm.swapusage
sleep 2
echo "agent pids after entry: $(pgrep -f 'agent/agent.py' | tr '\n' ' ')[empty=down]"
echo "worker pids after entry: $(pgrep -f 'creative-worker/worker.py' | tr '\n' ' ')[empty=out]"
echo "-- headroom reads (the camp gate, as proven Nov 27) --"
sysctl vm.swapusage
vm_stat | head -6
top -l 1 -n 0 | grep PhysMem
echo "-- training run --"
if [ ! -f "$HOME/.genny/training/run_dataset_v3.sh" ]; then
  echo "RUN SCRIPT ABSENT at $HOME/.genny/training/run_dataset_v3.sh - aborting (pin released before exit)"
  release_pin
  echo "WRAPPER_END rc=2"
  mkdir -p "$HOME/.genny/training/logs"
  cp "$OUT" "$HOME/.genny/training/logs/camp_dataset_v3_wrapper.log" 2>/dev/null
  exit 2
fi
bash "$HOME/.genny/training/run_dataset_v3.sh"
SCRIPT_RC=$?
RUN_RC="$(sed -n 's/.*"rc": \([0-9]*\).*/\1/p' "$HOME/.genny/training/logs/datasetv3.json" 2>/dev/null)"
RC="$SCRIPT_RC"
[ -n "$RUN_RC" ] && RC="$RUN_RC"
echo "training rc=$RC (run-script exit=$SCRIPT_RC, run verdict rc=${RUN_RC:-unreadable})"
echo "-- camp drain: restore the appliance agent --"
sh "$HOME/f25.sh"
sleep 5
echo "agent pids after drain: $(pgrep -f 'agent/agent.py' | tr '\n' ' ')[present=restored]"
release_pin
echo "WRAPPER_END rc=$RC"
mkdir -p "$HOME/.genny/training/logs"
cp "$OUT" "$HOME/.genny/training/logs/camp_dataset_v3_wrapper.log" 2>/dev/null
exit $RC
