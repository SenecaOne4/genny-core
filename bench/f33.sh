#!/bin/sh
# FORGE launcher: the bench queue runner (Nov 26 2026). Starts
# bench_queue.py detached; the runner's own pidfile guard makes this
# idempotent. Runner log: /tmp/genny_bench_queue.txt.
#
# POST-REBOOT KILL LIST (Seneca's standing order, Dec 1 2026): on a
# fresh boot only (uptime <= 900s), kill Docker Desktop, Hammerspoon,
# and Adobe Creative Cloud before bench work - resident weight against
# the bench's memory/swap budget. Five passes over ~60s catch late
# login starters. Mid-session f33 runs skip this block entirely.
# Identified on the box Dec 1 2026: Docker.app (exec com.docker.backend,
# GUI process "Docker Desktop"), Hammerspoon.app (exec Hammerspoon),
# ACC Creative Cloud.app (exec "Creative Cloud") + CCXProcess/Core Sync.
#
# BROWSER TRIM (Dec 3 2026, Seneca's order via the desk): in the same
# fresh-boot block, after the kill-list passes - on a lane-caused boot
# only, quit Chrome gracefully so its exit_type writes "Normal".
#
# DRAG RACE MODE (Dec 3 2026, Seneca's order): on a lane-caused boot,
# the same block also trims the window's footprint - Photos analysis
# daemons booted out, Google Drive quit gracefully, display slept.
# Window close (the camp wrapper's restore leg) puts it all back.
# Time Machine + Software Update pauses need elevation the bench does
# not hold; the block logs that once per lane boot instead of failing
# blind. Networking is never touched; Chrome stays graceful-only.
bt=$(sysctl -n kern.boottime 2>/dev/null | sed 's/[^0-9 ]//g' | awk '{print $1}')
now=$(date +%s)
boot_secs=$((now - bt))
if [ "$boot_secs" -le 900 ] 2>/dev/null; then
  clog=/Users/seneca/bench-queue/logs/reboot-cleanup.log
  echo "$(date '+%Y-%m-%dT%H:%M:%S%z') cleanup start (uptime ${boot_secs}s)" >> "$clog"
  # MARKER SNAPSHOT (Dec 3 2026, the drag-race miss cure): the agent-
  # speed runner verifies + consumes reboot_pending.json within
  # seconds of the boot - long before this block's kill passes end -
  # so the lane read below must NOT go to the live marker. Snapshot
  # the marker epoch HERE, at cleanup start, keyed by boottime; every
  # f33 run inside this boot reuses the snapshot. Sources in order:
  # the live marker, then state.json's auto_reboot record (which
  # survives the marker's consumption). -1 = not lane-caused.
  snap=/Users/seneca/bench-queue/f33-marker-snapshot.txt
  marker_epoch=$(/usr/bin/python3 - "$bt" "$snap" <<'PYEOF'
import json, sys, datetime
bt = int(sys.argv[1]); snap = sys.argv[2]
try:
    d = dict(l.split('=', 1) for l in open(snap).read().splitlines() if '=' in l)
    if int(d.get('boot', -1)) == bt:
        print(int(d['marker_epoch'])); sys.exit(0)
except Exception:
    pass
ep = -1
try:
    ep = int(json.load(open('/Users/seneca/bench-queue/reboot_pending.json'))['epoch'])
except Exception:
    try:
        st = json.load(open('/Users/seneca/bench-queue/state.json'))
        ar = st.get('auto_reboot') or {}
        if ar.get('epoch'):
            ep = int(ar['epoch'])
        else:
            v = (st.get('auto_reboot_verified') or {}).get('marker_at', '')
            ep = int(datetime.datetime.strptime(v, '%Y-%m-%dT%H:%M:%S%z').timestamp())
    except Exception:
        ep = -1
try:
    with open(snap, 'w') as f:
        f.write('boot=%d\nmarker_epoch=%d\n' % (bt, ep))
except Exception:
    pass
print(ep)
PYEOF
)
  case "$marker_epoch" in ''|*[!0-9-]*) marker_epoch=-1 ;; esac
  # POST-SLICE STAND-DOWN (Dec 3 2026, the deviation cure): the camp
  # wrapper writes post_slice_boot.json just before arming its post-
  # slice restart. A boot within [-60, 600]s after that marker is the
  # wrapper's own restart, NOT a camp window - the trims stand down
  # (lane windows only), even though the camp arm's marker is still
  # inside its 5400s window in the snapshot/state.
  ps_epoch=$(/usr/bin/python3 -c "import json; print(int(json.load(open('/Users/seneca/bench-queue/post_slice_boot.json'))['epoch']))" 2>/dev/null)
  case "$ps_epoch" in ''|*[!0-9-]*) ps_epoch=-1 ;; esac
  post_slice=0
  if [ "$ps_epoch" -ge 0 ] 2>/dev/null; then
    ps_age=$((bt - ps_epoch))
    if [ "$ps_age" -ge -60 ] && [ "$ps_age" -le 600 ]; then post_slice=1; fi
  fi
  pass=0
  while [ $pass -lt 5 ]; do
    for proc in "Docker Desktop" "Hammerspoon" "Creative Cloud" "CCXProcess" "Core Sync" "AdobeIPCBroker"; do
      if pkill -x "$proc" 2>/dev/null; then
        echo "$(date '+%Y-%m-%dT%H:%M:%S%z') killed: $proc (pass $pass)" >> "$clog"
      fi
    done
    if pkill -f "Docker.app/Contents" 2>/dev/null; then
      echo "$(date '+%Y-%m-%dT%H:%M:%S%z') killed: Docker.app/Contents processes (pass $pass)" >> "$clog"
    fi
    pass=$((pass+1))
    if [ $pass -lt 5 ]; then sleep 15; fi
  done
  # Lane-caused is read from the cleanup-start SNAPSHOT of the
  # runner's reboot_pending marker (see above): its epoch must sit
  # just BEFORE this boot (0..5400s - the arm-to-reboot deferral has
  # been seen at ~51 min). Computed once here; the browser trim and
  # the drag-race trim both gate on it. -1 (no readable marker at
  # snapshot time) means NOT lane-caused: everything below no-ops.
  lane_age=-1
  if [ "$marker_epoch" -ge 0 ] 2>/dev/null; then lane_age=$((bt - marker_epoch)); fi
  lane_boot=0
  if [ "$lane_age" -ge 0 ] && [ "$lane_age" -le 5400 ] && [ "$post_slice" = "0" ]; then lane_boot=1; fi
  if [ "$post_slice" = "1" ]; then
    echo "$(date '+%Y-%m-%dT%H:%M:%S%z') post-slice boot: trims stand down (lane windows only)" >> "$clog"
  fi
  # BROWSER TRIM: a camp/auto boot leaves Chrome's exit_type "Crashed",
  # and every later launch then crash-restores the whole tab strip.
  # Quit GRACEFULLY via AppleScript (15s timeout; a dialog stall is
  # logged, never forced - a force-kill writes another Crashed and
  # defeats the purpose). Chrome not running: no-op.
  if pgrep -x "Google Chrome" >/dev/null 2>&1; then
    if [ "$lane_boot" = "1" ]; then
      osascript -e 'with timeout of 15 seconds' -e 'try' -e 'tell application "Google Chrome" to quit' -e 'end try' -e 'end timeout' >/dev/null 2>&1
      echo "$(date '+%Y-%m-%dT%H:%M:%S%z') browser trim: Chrome graceful quit issued (lane boot, marker ${lane_age}s before boot)" >> "$clog"
    else
      echo "$(date '+%Y-%m-%dT%H:%M:%S%z') browser trim: Chrome running, boot not lane-caused (marker age ${lane_age}s); left alone" >> "$clog"
    fi
  fi
  # DRAG RACE TRIM (lane-caused boots only): shed the window's
  # background footprint before the slice claims. Every action logs;
  # every failure is logged and left, never forced.
  if [ "$lane_boot" = "1" ]; then
    for dae in com.apple.photoanalysisd com.apple.mediaanalysisd; do
      launchctl bootout "gui/$(id -u)/$dae" >/dev/null 2>&1
      echo "$(date '+%Y-%m-%dT%H:%M:%S%z') drag-race: $dae bootout rc=$? (0 = down for the window; the wrapper's restore leg bootstraps it back at close)" >> "$clog"
    done
    dr_state=/Users/seneca/bench-queue/drag-race-state.txt
    echo "boot_epoch=$bt" > "$dr_state"
    if pgrep -x "Google Drive" >/dev/null 2>&1; then
      osascript -e 'with timeout of 15 seconds' -e 'try' -e 'tell application "Google Drive" to quit' -e 'end try' -e 'end timeout' >/dev/null 2>&1
      echo "drive_quit=1" >> "$dr_state"
      echo "$(date '+%Y-%m-%dT%H:%M:%S%z') drag-race: Google Drive graceful quit issued (sync paused for the window; reopened at window close)" >> "$clog"
    else
      echo "drive_quit=0" >> "$dr_state"
      echo "$(date '+%Y-%m-%dT%H:%M:%S%z') drag-race: Google Drive not running; nothing to pause" >> "$clog"
    fi
    pmset displaysleepnow >/dev/null 2>&1
    echo "$(date '+%Y-%m-%dT%H:%M:%S%z') drag-race: display sleep issued (pmset displaysleepnow rc=$?)" >> "$clog"
    echo "$(date '+%Y-%m-%dT%H:%M:%S%z') drag-race: Time Machine + Software Update pauses NOT applied - both require elevation the bench does not hold (desk decision: a sudoers rule would close this; until then the gap is logged, not faked)" >> "$clog"
  fi
  echo "$(date '+%Y-%m-%dT%H:%M:%S%z') cleanup done" >> "$clog"
fi
if [ -f /Users/seneca/bench-queue/runner.pid ]; then
  pid=$(cat /Users/seneca/bench-queue/runner.pid)
  if kill -0 "$pid" 2>/dev/null; then
    cmd=$(ps -p "$pid" -o command= 2>/dev/null)
    case "$cmd" in
      *bench_queue.py*)
        echo "bench queue runner already alive pid $pid"
        exit 0
        ;;
      *)
        echo "bench queue runner pidfile pid $pid is not the runner; relaunching via the agent"
        ;;
    esac
  fi
fi
# RUNNER LAUNCH (Dec 3 2026, the launch-leg fix): the runner is a
# launchd agent now (site.genny.bench-queue) - launchd supervises the
# python directly, RunAtLoad at boot, KeepAlive on a crash exit. The
# old nohup orphan from this script lived inside f33's own launchd job
# session and died pre-print when that job recycled during the boot
# storm - the camp-boot silent deaths. This tail only ensures the
# agent is loaded and started; it never launches the python itself.
AGENT="gui/$(id -u)/site.genny.bench-queue"
if launchctl print "$AGENT" >/dev/null 2>&1; then
  launchctl kickstart "$AGENT" 2>/dev/null
  echo "bench queue agent kickstarted"
else
  launchctl bootstrap "gui/$(id -u)" /Users/seneca/Library/LaunchAgents/site.genny.bench-queue.plist 2>&1
  echo "bench queue agent bootstrapped"
fi
