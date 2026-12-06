#!/usr/bin/env python3
"""bench_queue.py - FORGE, Nov 26 2026. The bench queue runner (Seneca's
order, Nov 26 15:51 EST): ONE queue for every massive job on this Mac -
renders, training runs, batches, appliance claims. Nothing massive fires
outside it.

Discipline:
  - Spool: ~/bench-queue/{pending,running,done,failed,logs} + state.json
    + a STOP file. A job is a JSON file in pending/:
      {id, owner, title, kind, command [argv...], cwd, est_minutes,
       submitted_at}
  - ONE heavy job at a time, submission order.
  - MEMORY GATE at every start (Floody's pre-fire swap check): swap used
    >= 70% of total, or free memory < 1.5 GB -> the job WAITS in pending/;
    the state face names the job, the readings, and the reason.
  - SEGMENTS published before firing: state.json carries the running job,
    its start, and its expected end (start + est_minutes); the queue
    drains at boundaries - between jobs the machine is Seneca's.
  - STOP: while ~/bench-queue/STOP exists, no new job starts (the current
    job runs to its end, per the segment method's emergency stop).
  - Every completion is recorded on the job file itself (exit_code,
    started_at, ended_at, wall_s) before it moves to done/ or failed/.
  - AUTOMATIC GATE DRAIN (Seneca ruling, Nov 27 2026 18:01 EST): when
    the queue stands gate-held on swap AND ComfyUI is verifiably idle
    (0 running / 0 pending), the runner restarts its own ComfyUI via
    comfy-up, freeing its paged footprint, and re-reads the weather.
    Idle-only, verified at the moment of the restart; never mid-job;
    one drain per gate-hold episode; every drain is logged and recorded
    on the state face (automatic is not silent).
  - AUTOMATIC REBOOT (Seneca ruling, Nov 27 2026 18:52 EST) - form (a),
    reboot-to-login-window. At a drained boundary, when the drain cannot
    cure the weather (swap still over the gate after a drain and 4 more
    gate cycles) or the head job is marked "camp_boot": true, the runner
    reboots the box - only if the presence fence passes (HID idle >=
    600s AND no VS Code unsaved-backup payloads; unreadable checks fail
    closed). One reboot per hold episode, >= 3600s between auto-reboots
    (persisted in auto_reboot.json). The pre-reboot state is pushed
    BEFORE the reboot is issued; reboot_pending.json carries the
    snapshot the next runner start verifies against (the far-side
    proof: swap back at ~0, uptime small, queue intact).

The runner is a plain loop process (started by f33.sh); a pidfile guard
keeps exactly one runner alive.
Status face: ~/bench-queue/state.json (rewritten on every transition and
every poll cycle).
"""
import json, os, re, subprocess, sys, time
import urllib.request

HOME = os.path.expanduser('~')
PLANE = os.environ.get('WORKFLOW_URL',
                       'https://workflow-plane.invalid')  # showcase copy: the live plane URL is supplied via WORKFLOW_URL, never hardcoded
UA_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
                  'AppleWebKit/537.36 (KHTML, like Gecko) '
                  'Chrome/120.0 Safari/537.36',
    'Accept': 'application/json',
}
ROOT = os.path.join(HOME, 'bench-queue')
PENDING = os.path.join(ROOT, 'pending')
RUNNING = os.path.join(ROOT, 'running')
DONE = os.path.join(ROOT, 'done')
FAILED = os.path.join(ROOT, 'failed')
LOGS = os.path.join(ROOT, 'logs')
STATE = os.path.join(ROOT, 'state.json')
STOP = os.path.join(ROOT, 'STOP')
PIDFILE = os.path.join(ROOT, 'runner.pid')
POLL_S = 15
SWAP_MAX_PCT = 70.0
FREE_MIN_BYTES = int(1.5 * 1024 ** 3)


def now_iso():
    return time.strftime('%Y-%m-%dT%H:%M:%S%z')


def swap_read():
    try:
        r = subprocess.run(['sysctl', 'vm.swapusage'], capture_output=True,
                           text=True, timeout=15)
        m = re.search(r'total = ([\d.]+)M\s+used = ([\d.]+)M\s+free = '
                      r'([\d.]+)M', r.stdout)
        if not m:
            return None
        total, used, free = (float(m.group(i)) for i in (1, 2, 3))
        return {'total_mb': total, 'used_mb': used, 'free_mb': free,
                'used_pct': round(100.0 * used / total, 1) if total else 0.0}
    except Exception:
        return None


def free_bytes():
    try:
        r = subprocess.run(['vm_stat'], capture_output=True, text=True,
                           timeout=15)
        page = 16384
        m = re.search(r'page size of (\d+) bytes', r.stdout)
        if m:
            page = int(m.group(1))
        free = inactive = 0
        for line in r.stdout.splitlines():
            if line.startswith('Pages free:'):
                free = int(re.search(r'(\d+)', line).group(1))
            elif line.startswith('Pages inactive:'):
                inactive = int(re.search(r'(\d+)', line).group(1))
        return (free + inactive) * page
    except Exception:
        return None


def gate():
    """(ok, readings, reason) - Floody's pre-fire check."""
    sw = swap_read()
    fb = free_bytes()
    readings = {'swap': sw, 'free_bytes': fb}
    if sw is None or fb is None:
        return False, readings, 'weather unreadable - hold'
    if sw['used_pct'] >= SWAP_MAX_PCT:
        return False, readings, 'swap %.1f%% >= %.0f%%' % (sw['used_pct'],
                                                           SWAP_MAX_PCT)
    if fb < FREE_MIN_BYTES:
        return False, readings, 'free memory %.2f GB < 1.50 GB' % (
            fb / 1024 ** 3)
    return True, readings, 'clear'


# --- automatic gate drain (Seneca ruling, Nov 27 2026 18:01 EST) --------
COMFY = 'http://127.0.0.1:8188'
COMFY_UP = os.path.join(HOME, '.local', 'bin', 'comfy-up')
_drain = {'job': None, 'done': False, 'skip_logged': False}


def comfy_counts():
    """(running, pending) from the ComfyUI API, or None if it does not
    answer - an unanswering API is not verified idle."""
    try:
        req = urllib.request.Request(COMFY + '/queue', headers=UA_HEADERS)
        with urllib.request.urlopen(req, timeout=10) as r:
            q = json.loads(r.read().decode())
        return (len(q.get('queue_running') or []),
                len(q.get('queue_pending') or []))
    except Exception:
        return None


def comfy_healthy():
    try:
        req = urllib.request.Request(COMFY + '/system_stats',
                                     headers=UA_HEADERS)
        with urllib.request.urlopen(req, timeout=10) as r:
            r.read()
        return True
    except Exception:
        return False


def auto_drain(state, job_id, readings):
    """One automatic drain attempt for this gate-hold episode (the head
    job's swap hold). Restarts the lanes' own ComfyUI via comfy-up only
    when it is verified idle (0 running / 0 pending) at this moment.
    Records the event on the state face; returns True if it restarted."""
    if _drain['job'] != job_id:
        _drain['job'] = job_id
        _drain['done'] = False
        _drain['skip_logged'] = False
    if _drain['done']:
        return False
    counts = comfy_counts()
    if counts != (0, 0):
        if not _drain['skip_logged']:
            print('bench_queue: AUTO-DRAIN SKIPPED for %s - ComfyUI not '
                  'verified idle (counts=%s)' % (job_id, counts),
                  flush=True)
            _drain['skip_logged'] = True
        return False
    _drain['done'] = True
    before = (readings.get('swap') or {}).get('used_pct')
    print('bench_queue: AUTO-DRAIN for %s - ComfyUI verified idle (0/0), '
          'swap before %s%%; restarting via comfy-up' % (job_id, before),
          flush=True)
    try:
        r = subprocess.run(['lsof', '-ti:8188'], capture_output=True,
                           text=True, timeout=15)
        for tok in r.stdout.split():
            try:
                os.kill(int(tok), 15)
            except Exception:
                pass
        for _ in range(15):
            if not subprocess.run(['lsof', '-ti:8188'],
                                  capture_output=True).stdout:
                break
            time.sleep(2)
        subprocess.run([COMFY_UP], capture_output=True, timeout=180)
        for _ in range(40):
            if comfy_healthy():
                break
            time.sleep(3)
    except Exception as e:
        print('bench_queue: AUTO-DRAIN error: %s' % e, flush=True)
    after = swap_read()
    state['auto_drain'] = {
        'at': now_iso(), 'job': job_id, 'swap_before_pct': before,
        'swap_after_pct': after.get('used_pct') if after else None,
        'action': 'ComfyUI idle-verified (0/0); restarted via comfy-up'}
    print('bench_queue: AUTO-DRAIN done for %s - swap after %s%%'
          % (job_id, state['auto_drain']['swap_after_pct']), flush=True)
    return True


# --- automatic reboot (Seneca ruling, Nov 27 2026 18:52 EST) ------------
# Form (a): reboot-to-login-window. See the module docstring. The
# presence fence is the whole safety story: HID idle >= 600s AND no
# VS Code unsaved-backup payloads; any unreadable check fails closed.
REBOOT_MARKER = os.path.join(ROOT, 'reboot_pending.json')
REBOOT_LEDGER = os.path.join(ROOT, 'auto_reboot.json')
REBOOT_MIN_IDLE_S = 600
REBOOT_COOLDOWN_S = 3600
REBOOT_POST_DRAIN_CYCLES = 4
_reboot = {'job': None, 'post_cycles': 0, 'done': False}


def hid_idle_s():
    try:
        r = subprocess.run(['ioreg', '-c', 'IOHIDSystem'],
                           capture_output=True, text=True, timeout=15)
        m = re.search(r'"HIDIdleTime"\s*=\s*(\d+)', r.stdout)
        if not m:
            return None
        return int(m.group(1)) / 1e9
    except Exception:
        return None


def vscode_backups_clean():
    base = os.path.join(HOME, 'Library', 'Application Support', 'Code',
                        'Backups')
    try:
        for _root, _dirs, files in os.walk(base):
            for fn in files:
                if fn != '.DS_Store':
                    return False
        return True
    except Exception:
        return None


def presence_ok():
    idle = hid_idle_s()
    clean = vscode_backups_clean()
    detail = {'hid_idle_s': None if idle is None else round(idle),
              'vscode_backups_clean': clean}
    if idle is None or clean is None:
        return False, detail
    return idle >= REBOOT_MIN_IDLE_S and clean, detail


def reboot_ledger():
    try:
        with open(REBOOT_LEDGER) as f:
            return json.load(f)
    except Exception:
        return {}


def auto_reboot(state, job, readings, camp_boot=False):
    """One automatic reboot attempt for this hold episode; True if a
    reboot was issued. Fences: drained boundary (the caller only
    reaches here with nothing current), presence, cooldown, once per
    episode. The pre-reboot state face is written and pushed BEFORE
    the restart is issued - automatic is not silent."""
    jid = job.get('id')
    if _reboot['job'] != jid:
        _reboot['job'] = jid
        _reboot['post_cycles'] = 0
        _reboot['done'] = False
    if _reboot['done']:
        return False
    led = reboot_ledger()
    if led.get('episode_job') == jid and led.get('consumed'):
        _reboot['done'] = True
        return False
    if not camp_boot:
        if _drain.get('job') != jid or not _drain.get('done'):
            return False
        _reboot['post_cycles'] += 1
        if _reboot['post_cycles'] < REBOOT_POST_DRAIN_CYCLES:
            return False
    if time.time() - (led.get('last_at_epoch') or 0) < REBOOT_COOLDOWN_S:
        return False
    ok, detail = presence_ok()
    if not ok:
        state['auto_reboot_held'] = {
            'at': now_iso(), 'job': jid, 'reason': 'presence fence',
            'presence': detail}
        print('bench_queue: AUTO-REBOOT HELD for %s - presence fence '
              '(hid_idle=%s, vscode_backups_clean=%s)'
              % (jid, detail['hid_idle_s'],
                 detail['vscode_backups_clean']), flush=True)
        return False
    _reboot['done'] = True
    swap = readings.get('swap') or {}
    marker = {'at': now_iso(), 'epoch': time.time(), 'job': jid,
              'reason': 'camp-boot' if camp_boot else
                        'drain could not cure the weather',
              'swap_before_pct': swap.get('used_pct'),
              'pending': list_jobs(PENDING), 'presence': detail}
    try:
        with open(REBOOT_MARKER, 'w') as f:
            json.dump(marker, f, indent=1)
    except Exception as e:
        print('bench_queue: AUTO-REBOOT marker write failed: %s' % e,
              flush=True)
        return False
    state['auto_reboot'] = marker
    write_state(state)
    push_plane(state)
    print('bench_queue: AUTO-REBOOT for %s (%s) - swap %s%%, presence '
          '%s; issuing restart' % (jid, marker['reason'],
                                    marker['swap_before_pct'], detail),
          flush=True)
    try:
        r = subprocess.run(
            ['osascript', '-e',
             'tell application "System Events" to restart'],
            capture_output=True, text=True, timeout=60)
        print('bench_queue: AUTO-REBOOT issue rc=%s out=%s err=%s'
              % (r.returncode, (r.stdout or '').strip(),
                 (r.stderr or '').strip()), flush=True)
        if r.returncode == 0:
            # The episode is consumed ONLY by the far-side proof (see
            # verify_reboot_far_side); the ledger here just anchors
            # the cooldown and records that issuance succeeded.
            try:
                with open(REBOOT_LEDGER, 'w') as f:
                    json.dump({'last_at': marker['at'],
                               'last_at_epoch': marker['epoch'],
                               'episode_job': jid, 'issued': True,
                               'consumed': False}, f, indent=1)
            except Exception as e:
                print('bench_queue: AUTO-REBOOT ledger write failed: '
                      '%s' % e, flush=True)
            return True
        state['auto_reboot_failed'] = {
            'at': now_iso(), 'job': jid, 'issue_rc': r.returncode}
        return False
    except Exception as e:
        print('bench_queue: AUTO-REBOOT issue failed: %s' % e,
              flush=True)
        return False


def verify_reboot_far_side(state):
    """Runs at runner start: if a reboot marker is pending, verify the
    far side against it and record the proof on the state face."""
    try:
        with open(REBOOT_MARKER) as f:
            marker = json.load(f)
    except Exception:
        return
    try:
        os.remove(REBOOT_MARKER)
    except Exception:
        pass
    up = None
    try:
        r = subprocess.run(['sysctl', '-n', 'kern.boottime'],
                           capture_output=True, text=True, timeout=15)
        m = re.search(r'sec\s*=\s*(\d+)', r.stdout)
        if m:
            up = int(time.time()) - int(m.group(1))
    except Exception:
        pass
    sw = swap_read()
    pend = list_jobs(PENDING)
    occurred = bool(up is not None and marker.get('epoch')
                    and up < (time.time() - marker['epoch']) + 300)
    if occurred:
        # The far-side proof is what consumes the episode: only a
        # reboot that demonstrably happened clears the camp_boot /
        # weather trigger for this job.
        try:
            led = reboot_ledger()
            led.update({'episode_job': marker.get('job'),
                        'consumed': True, 'verified_at': now_iso()})
            with open(REBOOT_LEDGER, 'w') as f:
                json.dump(led, f, indent=1)
        except Exception:
            pass
    state['auto_reboot_verified'] = {
        'marker_at': marker.get('at'), 'job': marker.get('job'),
        'reason': marker.get('reason'), 'verified_at': now_iso(),
        'reboot_occurred': occurred, 'uptime_s': up,
        'swap_now_pct': sw.get('used_pct') if sw else None,
        'queue_intact': pend == (marker.get('pending') or []),
        'pending_now': pend}
    print('bench_queue: AUTO-REBOOT FAR-SIDE for %s - occurred=%s '
          'uptime=%ss swap=%s queue_intact=%s'
          % (marker.get('job'), occurred, up,
             state['auto_reboot_verified']['swap_now_pct'],
             state['auto_reboot_verified']['queue_intact']), flush=True)


# Camp display assertion (Floody ruling, 2026-11-30): while any camp_boot
# job is pending or running, hold `caffeinate -d -i` so the panel's idle
# timer (displaysleep - a separate switch from lid/system sleep, and the
# uncovered half of the box's no-sleep setup) cannot power the display
# down mid-camp and strand the channel's display leg. -w ties the
# assertion to the runner's own pid, so it dies with the runner.
_CAMP_ASSERT = {'proc': None}


def camp_assertion_tick(want):
    proc = _CAMP_ASSERT['proc']
    if want and (proc is None or proc.poll() is not None):
        try:
            _CAMP_ASSERT['proc'] = subprocess.Popen(
                ['caffeinate', '-d', '-i', '-w', str(os.getpid())],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            print('bench_queue: camp display assertion ON '
                  '(caffeinate -d -i pid %d)'
                  % _CAMP_ASSERT['proc'].pid, flush=True)
        except Exception as e:
            print('bench_queue: camp assertion failed: %s' % e,
                  flush=True)
            _CAMP_ASSERT['proc'] = None
    elif not want and proc is not None:
        if proc.poll() is None:
            try:
                proc.terminate()
                print('bench_queue: camp display assertion OFF',
                      flush=True)
            except Exception:
                pass
        _CAMP_ASSERT['proc'] = None


def write_state(state):
    state['updated_at'] = now_iso()
    tmp = STATE + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(state, f, indent=1)
    os.replace(tmp, STATE)


EXTERNAL = os.path.join(ROOT, 'external.json')
_push_cache = {'hash': None, 'cycle': 0}


def plane_payload(state):
    """Translate the runner state (+ lane-maintained external entries:
    grandfathered work and plane-side consumers not yet spool jobs)
    into the plane's /bench/state shape (spec: Loom, Nov 26 2026)."""
    ext = {}
    try:
        with open(EXTERNAL) as f:
            ext = json.load(f)
    except Exception:
        pass
    cur = None
    if state.get('current'):
        c = state['current']
        w = c.get('weather_at_fire') or {}
        sw = w.get('swap') or {}
        cur = {'label': c.get('title') or c.get('job'),
               'job': c.get('job'), 'status': 'running',
               'started_at': c.get('started_at'),
               'expected_end': c.get('expected_end'),
               'memory': {
                   'free_gb': round(w['free_bytes'] / 1e9, 2)
                   if w.get('free_bytes') else None,
                   'swap_used_gb': round(sw['used_mb'] / 1024.0, 2)
                   if sw.get('used_mb') is not None else None,
                   'floor_gb': 1.5}}
    elif ext.get('current'):
        cur = ext['current']
    waiting = None
    if state.get('waiting_gate'):
        wg = state['waiting_gate']
        waiting = {'label': wg.get('job'), 'reason': wg.get('reason'),
                   'detail': json.dumps(wg.get('readings'))}
    queue = []
    for fn in list_jobs(PENDING):
        if state.get('waiting_gate') and \
                fn[:-5] == (state['waiting_gate'].get('job') or ''):
            continue
        try:
            j = load_job(PENDING, fn)
            queue.append({'label': j.get('title') or j.get('id'),
                          'est_s': int(60 * float(j.get('est_minutes')
                                                  or 0)),
                          'window': None})
        except Exception:
            queue.append({'label': fn, 'est_s': None, 'window': None})
    for q in ext.get('queue') or []:
        queue.append(q)
    return {'current': cur, 'waiting': waiting, 'queue': queue}


def push_plane(state):
    """POST the state snapshot to the plane on change + a 60s cadence.
    A failed push is logged and never fatal - the local face stands."""
    _push_cache['cycle'] += 1
    payload = plane_payload(state)
    h = json.dumps(payload, sort_keys=True)
    if h == _push_cache['hash'] and _push_cache['cycle'] % 4 != 0:
        return
    try:
        req = urllib.request.Request(
            PLANE + '/bench/state', data=h.encode(),
            headers={'Content-Type': 'application/json', **UA_HEADERS},
            method='POST')
        with urllib.request.urlopen(req, timeout=20) as r:
            r.read()
        _push_cache['hash'] = h
    except Exception as e:
        print('bench_queue: plane push failed: %s' % e, flush=True)


# --- plane mode (v2 skin, endpoints per Loom Nov 26 2026) ----------------
# Entries originate on the plane; this runner is the executor. It leases
# only when the local spool is empty and nothing runs (one heavy job
# across both sources). job_ref -> command resolves through a Mac-side
# registry (~/bench-queue/jobrefs.json): the plane holds refs, the
# machine holds commands.
JOBREFS = os.path.join(ROOT, 'jobrefs.json')
HOLDER = 'forge-runner'
_leased = {'entry': None, 'proc': None, 'started_ts': 0.0, 'cycle': 0}


def plane_post(path, body):
    req = urllib.request.Request(
        PLANE + path, data=json.dumps(body).encode(),
        headers={'Content-Type': 'application/json', **UA_HEADERS},
        method='POST')
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())


def gate_for(floor_gb):
    sw = swap_read()
    fb = free_bytes()
    readings = {'swap': sw, 'free_bytes': fb, 'floor_gb': floor_gb}
    if sw is None or fb is None:
        return False, readings, 'weather unreadable - hold'
    if sw['used_pct'] >= SWAP_MAX_PCT:
        return False, readings, 'swap %.1f%% >= %.0f%%' % (sw['used_pct'],
                                                           SWAP_MAX_PCT)
    if fb < int(float(floor_gb or 1.5) * 1024 ** 3):
        return False, readings, 'free memory %.2f GB < floor %.2f GB' % (
            fb / 1024 ** 3, float(floor_gb or 1.5))
    return True, readings, 'clear'


def plane_cycle(state):
    """One executor pass over the plane lease lifecycle. Called only
    when nothing runs locally and the local spool is empty."""
    if _leased['entry'] is not None:
        _leased['cycle'] += 1
        rc = _leased['proc'].poll()
        if rc is None:
            if _leased['cycle'] % 4 == 0:
                try:
                    plane_post('/bench/heartbeat', {
                        'entry_id': _leased['entry'].get('id'),
                        'holder': HOLDER, 'state': plane_payload(state)})
                except Exception as e:
                    print('bench_queue: heartbeat failed: %s' % e,
                          flush=True)
            return
        wall = int(time.time() - _leased['started_ts'])
        try:
            plane_post('/bench/complete', {
                'entry_id': _leased['entry'].get('id'), 'holder': HOLDER,
                'exit_code': rc, 'wall_s': wall})
        except Exception as e:
            print('bench_queue: complete failed: %s' % e, flush=True)
        print('bench_queue: plane entry %s finished rc=%d wall=%ds'
              % (_leased['entry'].get('id'), rc, wall), flush=True)
        _leased['entry'] = None
        _leased['proc'] = None
        return
    try:
        res = plane_post('/bench/lease', {'holder': HOLDER})
    except Exception as e:
        print('bench_queue: lease failed: %s' % e, flush=True)
        return
    work = res.get('work')
    if not work:
        return
    entry = work if isinstance(work, dict) else res
    eid = entry.get('id') or entry.get('entry_id')
    ok, readings, reason = gate_for(entry.get('floor_gb'))
    if not ok:
        try:
            plane_post('/bench/weather', {
                'entry_id': eid, 'holder': HOLDER,
                'readings': {'reason': reason, **readings}})
        except Exception as e:
            print('bench_queue: weather post failed: %s' % e, flush=True)
        print('bench_queue: plane entry %s weather-held: %s'
              % (eid, reason), flush=True)
        return
    refs = {}
    try:
        with open(JOBREFS) as f:
            refs = json.load(f)
    except Exception:
        pass
    spec = refs.get(entry.get('job_ref') or '')
    if not spec:
        try:
            plane_post('/bench/complete', {
                'entry_id': eid, 'holder': HOLDER, 'exit_code': 2,
                'wall_s': 0})
        except Exception:
            pass
        print('bench_queue: plane entry %s has no local jobref (%s) - '
              'failed loudly' % (eid, entry.get('job_ref')), flush=True)
        return
    logf = open(os.path.join(LOGS, 'plane-%s.log' % eid), 'ab')
    proc = subprocess.Popen(spec['command'], cwd=spec.get('cwd') or HOME,
                            stdout=logf, stderr=subprocess.STDOUT)
    _leased['entry'] = entry
    _leased['proc'] = proc
    _leased['started_ts'] = time.time()
    _leased['cycle'] = 0
    print('bench_queue: plane entry %s START (%s)' % (eid,
          entry.get('job_ref')), flush=True)


def list_jobs(d):
    out = []
    for fn in sorted(os.listdir(d)):
        if fn.endswith('.json'):
            out.append(fn)
    return out


def load_job(d, fn):
    with open(os.path.join(d, fn)) as f:
        return json.load(f)


def main():
    for d in (PENDING, RUNNING, DONE, FAILED, LOGS):
        os.makedirs(d, exist_ok=True)
    if os.path.exists(PIDFILE):
        try:
            pid = int(open(PIDFILE).read().strip())
            os.kill(pid, 0)
            cmd = subprocess.check_output(
                ['ps', '-p', str(pid), '-o', 'command='],
                text=True).strip()
            if 'bench_queue.py' in cmd:
                print('bench_queue: runner already alive pid %d' % pid,
                      flush=True)
                return 0
            print('bench_queue: pidfile pid %d is not the runner (%s); '
                  'taking over' % (pid, cmd[:60]), flush=True)
        except Exception:
            pass
    with open(PIDFILE, 'w') as f:
        f.write(str(os.getpid()))
    print('bench_queue: runner up pid %d at %s' % (os.getpid(), now_iso()),
          flush=True)
    state = {'runner': 'up', 'current': None, 'waiting_gate': None,
             'stopped': os.path.exists(STOP)}
    write_state(state)
    verify_reboot_far_side(state)
    write_state(state)
    current = None  # (job, fn, proc, started_ts)
    while True:
        try:
            _want_assert = bool(
                current is not None and current[0].get('camp_boot'))
            if not _want_assert:
                for _fn in list_jobs(PENDING):
                    try:
                        if load_job(PENDING, _fn).get('camp_boot'):
                            _want_assert = True
                            break
                    except Exception:
                        pass
            camp_assertion_tick(_want_assert)
            if current is not None:
                job, fn, proc, started_ts = current
                rc = proc.poll()
                if rc is not None:
                    job['exit_code'] = rc
                    job['started_at'] = time.strftime(
                        '%Y-%m-%dT%H:%M:%S%z', time.localtime(started_ts))
                    job['ended_at'] = now_iso()
                    job['wall_s'] = int(time.time() - started_ts)
                    dest = DONE if rc == 0 else FAILED
                    with open(os.path.join(dest, fn), 'w') as f:
                        json.dump(job, f, indent=1)
                    os.remove(os.path.join(RUNNING, fn))
                    print('bench_queue: %s finished rc=%d wall=%ds -> %s'
                          % (job['id'], rc, job['wall_s'],
                             'done' if rc == 0 else 'failed'), flush=True)
                    current = None
                    state['current'] = None
            if current is None:
                state['stopped'] = os.path.exists(STOP)
                pend = list_jobs(PENDING)
                state['pending'] = pend
                if state['stopped']:
                    state['waiting_gate'] = None
                elif pend and _leased['entry'] is not None:
                    state['waiting_gate'] = {
                        'job': pend[0][:-5],
                        'reason': 'plane segment active (%s)'
                                  % _leased['entry'].get('id'),
                        'readings': {}}
                elif pend:
                    fn = pend[0]
                    try:
                        job = load_job(PENDING, fn)
                    except Exception as e:
                        print('bench_queue: unreadable job %s: %s'
                              % (fn, e), flush=True)
                        os.replace(os.path.join(PENDING, fn),
                                   os.path.join(FAILED, fn))
                        time.sleep(POLL_S)
                        continue
                    ok, readings, reason = gate()
                    led = reboot_ledger()
                    camp_pending = bool(job.get('camp_boot')) and not (
                        led.get('episode_job') == job.get('id')
                        and led.get('consumed'))
                    if camp_pending:
                        if auto_reboot(state, job, readings,
                                       camp_boot=True):
                            write_state(state)
                            time.sleep(POLL_S)
                            continue
                        state['waiting_gate'] = {
                            'job': job.get('id'),
                            'reason': 'camp-boot reboot held '
                                      '(presence fence or cooldown)',
                            'readings': readings}
                    elif not ok:
                        state['waiting_gate'] = {
                            'job': job.get('id'), 'reason': reason,
                            'readings': readings}
                        if reason.startswith('swap'):
                            auto_drain(state, job.get('id'), readings)
                            auto_reboot(state, job, readings)
                    else:
                        state['waiting_gate'] = None
                        os.replace(os.path.join(PENDING, fn),
                                   os.path.join(RUNNING, fn))
                        started_ts = time.time()
                        job['started_at'] = now_iso()
                        job['expected_end'] = time.strftime(
                            '%Y-%m-%dT%H:%M:%S%z',
                            time.localtime(
                                started_ts + 60 * float(
                                    job.get('est_minutes') or 0)))
                        with open(os.path.join(RUNNING, fn), 'w') as f:
                            json.dump(job, f, indent=1)
                        logf = open(os.path.join(
                            LOGS, job.get('id', fn[:-5]) + '.log'), 'ab')
                        proc = subprocess.Popen(
                            job['command'],
                            cwd=job.get('cwd') or HOME,
                            stdout=logf, stderr=subprocess.STDOUT)
                        current = (job, fn, proc, started_ts)
                        state['current'] = {
                            'job': job.get('id'), 'title': job.get('title'),
                            'owner': job.get('owner'),
                            'started_at': job['started_at'],
                            'expected_end': job['expected_end'],
                            'weather_at_fire': readings}
                        print('bench_queue: START %s (%s) expected_end %s'
                              % (job.get('id'), job.get('title'),
                                 job['expected_end']), flush=True)
                else:
                    state['waiting_gate'] = None
                    if not state['stopped']:
                        plane_cycle(state)
            write_state(state)
            push_plane(state)
        except Exception as e:
            print('bench_queue: loop error: %s' % e, flush=True)
        time.sleep(POLL_S)


if __name__ == '__main__':
    sys.exit(main())
