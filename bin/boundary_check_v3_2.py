import argparse, json, math, os, re, struct, subprocess, sys

ANSI = re.compile(r"\x1b\[[0-9;]*m")
ROW = re.compile(r"^\s*(\d+)\s+(val\s+)?(nan|inf|[0-9]+\.[0-9]+)\s")
SAVE = re.compile(r"save\s+(\d{7})_adapters\.safetensors")
ROOT_DEFAULT = os.path.expanduser("~/.genny/training")
MARKER_DEFAULT = os.path.expanduser("~/.genny/training/runs/dataset-v3.2-scout/window-marker.json")

def parse_log(path):
    text = ANSI.sub("", open(path, encoding="utf-8", errors="replace").read())
    train, val, saves = [], [], []
    for line in text.splitlines():
        m = ROW.match(line)
        if m:
            v = float("nan") if m.group(3) == "nan" else float("inf") if m.group(3) == "inf" else float(m.group(3))
            (val if m.group(2) else train).append(v)
        s = SAVE.search(line)
        if s:
            saves.append(int(s.group(1)))
    return train, val, saves

def ckpt_path(root, k, iters):
    return os.path.join(root, "runs", "dataset-v3.2-scout", "adapter-s%d" % k, "%07d_adapters.safetensors" % iters)

def ckpt_resolve(root, k, iters):
    # mlx-lm writes a NUMBERED checkpoint at each save cadence and an
    # UNNUMBERED final adapters.safetensors at end of training. A slice
    # whose iters are not a save multiple (the 354-iter tail slice) has
    # NO numbered final - its completion evidence is the unnumbered
    # final. (Dec 3 tail-slice defect: --record demanded the numbered
    # name and refused a clean slice.) Resolve numbered-first, else final.
    numbered = ckpt_path(root, k, iters)
    if os.path.exists(numbered):
        return numbered
    return os.path.join(root, "runs", "dataset-v3.2-scout", "adapter-s%d" % k, "adapters.safetensors")

def final_save_evidence(root, k, iters, saves):
    # Completion evidence for a slice: a numbered save line at exactly
    # `iters`, or the unnumbered end-of-training adapter on disk.
    if iters in saves:
        return True
    return os.path.exists(os.path.join(root, "runs", "dataset-v3.2-scout", "adapter-s%d" % k, "adapters.safetensors"))

def ckpt_check(path):
    size = os.path.getsize(path)
    with open(path, "rb") as f:
        hlen = struct.unpack("<Q", f.read(8))[0]
        header = json.loads(f.read(hlen))
    if not header:
        raise ValueError("checkpoint header is empty")
    return size

def load_marker(path):
    try:
        return json.load(open(path))
    except Exception:
        return {}

def record(a):
    # After a slice trains clean, record its completion into the chain-state marker.
    k, iters = a.slice, a.iters
    verdict = json.load(open(os.path.join(a.root, "logs", "datasetv3_2_s%d.json" % k)))
    if verdict.get("rc") != 0:
        print("RECORD REFUSED: slice %d verdict rc=%s" % (k, verdict.get("rc")))
        sys.exit(4)
    train, val, saves = parse_log(os.path.join(a.root, "logs", "datasetv3_2_s%d.log" % k))
    if not train or not val or not final_save_evidence(a.root, k, iters, saves):
        print("RECORD REFUSED: slice %d log incomplete (train %d rows, val %d rows, saves %s, no unnumbered final adapter)" % (k, len(train), len(val), saves[-3:]))
        sys.exit(4)
    size = ckpt_check(ckpt_resolve(a.root, k, iters))
    marker = load_marker(a.marker)
    marker.setdefault("slices", {})[str(k)] = {
        "iters": iters, "verdict_rc": 0, "final_train_loss": train[-1], "final_val_loss": val[-1],
        "ckpt_size": size, "wall_seconds": verdict.get("wall_seconds"),
    }
    marker["last_completed"] = k
    os.makedirs(os.path.dirname(a.marker), exist_ok=True)
    json.dump(marker, open(a.marker, "w"), indent=1)
    print("RECORDED slice %d: train %.4f, val %.4f, checkpoint %d B; last_completed=%d" % (k, train[-1], val[-1], size, k))
    sys.exit(0)

def gate(a):
    prev = a.slice - 1
    reasons = []
    marker = load_marker(a.marker)

    # --- chain state: the previous slice must be the recorded last completion ---
    rec = (marker.get("slices") or {}).get(str(prev))
    if marker.get("last_completed") != prev or rec is None:
        reasons.append("chain-state marker does not record slice %d as the last completed slice (last_completed=%s) - the chain state is missing or out of order" % (prev, marker.get("last_completed")))

    # --- this slice's camp: the pin must hold (the wrapper engaged it before the gate) ---
    pids = subprocess.run(["pgrep", "-f", "habitats/local-ollama/server.py"], capture_output=True, text=True).stdout.split()
    if pids:
        reasons.append("habitat server running (pids %s) - this slice's camp pin does not hold" % " ".join(pids))
    try:
        sw = subprocess.run(["sysctl", "vm.swapusage"], capture_output=True, text=True).stdout
        used_mb = float(re.search(r"used = ([0-9.]+)M", sw).group(1))
        if used_mb > 2048:
            reasons.append("swap used %.0fM exceeds the 2048M bound" % used_mb)
    except Exception as e:
        reasons.append("swap unreadable: %s" % e)

    # --- previous slice verdict ---
    try:
        verdict = json.load(open(os.path.join(a.root, "logs", "datasetv3_2_s%d.json" % prev)))
        if verdict.get("rc") != 0:
            reasons.append("previous slice verdict rc=%s (not 0)" % verdict.get("rc"))
    except Exception as e:
        reasons.append("previous slice verdict unreadable: %s" % e)

    # --- previous slice log: loss health ---
    try:
        train, val, saves = parse_log(os.path.join(a.root, "logs", "datasetv3_2_s%d.log" % prev))
    except Exception as e:
        train, val, saves = [], [], []
        reasons.append("previous slice log unreadable: %s" % e)
    if train:
        bad = [i for i, v in enumerate(train) if not math.isfinite(v)]
        if bad:
            reasons.append("%d non-finite train losses in the previous slice (first at report %d)" % (len(bad), bad[0]))
        elif not (0.0 < train[-1] <= 1.0):
            reasons.append("final train loss %.4f outside the healthy band (0, 1.0]" % train[-1])
    else:
        reasons.append("no train-loss rows parsed from the previous slice log")
    if not val:
        reasons.append("no validation rows in the previous slice log")
    elif not math.isfinite(val[-1]):
        reasons.append("final validation loss is not finite (%s)" % val[-1])
    if saves and not final_save_evidence(a.root, prev, a.prev_iters, saves):
        reasons.append("final checkpoint save line (%07d) not found in the previous slice log and no unnumbered final adapter on disk" % a.prev_iters)

    # --- previous slice checkpoint: exists, header parses, size matches the chain record ---
    try:
        size = ckpt_check(ckpt_resolve(a.root, prev, a.prev_iters))
        if rec is not None and int(rec.get("ckpt_size", -1)) != size:
            reasons.append("checkpoint size %d differs from the chain record's %d" % (size, rec.get("ckpt_size")))
    except Exception as e:
        reasons.append("checkpoint integrity read failed: %s" % e)

    if reasons:
        for r in reasons:
            print("GATE FAIL:", r)
        sys.exit(4)
    print("GATE PASS slice %d: prev slice %d recorded complete (train %.4f, val %.4f), checkpoint header-clean at the recorded size, camp pin holding"
          % (a.slice, prev, train[-1], val[-1]))
    sys.exit(0)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--slice", type=int, required=True)
    ap.add_argument("--iters", type=int, default=1000, help="iteration count of the slice being recorded (record mode)")
    ap.add_argument("--prev-iters", type=int, default=1000, help="iteration count of the previous slice (gate mode)")
    ap.add_argument("--root", default=ROOT_DEFAULT)
    ap.add_argument("--marker", default=MARKER_DEFAULT)
    ap.add_argument("--record", action="store_true", help="record a completed slice instead of gating")
    a = ap.parse_args()
    if a.record:
        record(a)
    else:
        gate(a)

if __name__ == "__main__":
    main()
