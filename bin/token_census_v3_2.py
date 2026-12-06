import json, os, sys

os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

from transformers import AutoTokenizer

BASE = "/Users/seneca/.genny/training/datasets/dataset-v3.2"
OUT = os.path.join(BASE, "token-census.json")
MODEL = "mlx-community/Qwen3-8B-4bit"
CAP = 1024
WATCH = 960

tok = AutoTokenizer.from_pretrained(MODEL)

report = {"model": MODEL, "cap": CAP, "watch": WATCH, "files": {}}
for name in ("train.jsonl", "valid.jsonl"):
    path = os.path.join(BASE, name)
    counts = []
    offenders = []
    watched = []
    with open(path) as f:
        for i, line in enumerate(f, 1):
            row = json.loads(line)
            text = tok.apply_chat_template(row["messages"], tokenize=False)
            n = len(tok.encode(text))
            counts.append(n)
            rec = {"file": name, "line": i, "tokens": n, "chars": len(text)}
            if n > CAP:
                offenders.append(rec)
            elif n > WATCH:
                watched.append(rec)
    counts.sort()
    k = len(counts)
    def pct(p):
        return counts[min(k - 1, int(p * k))]
    report["files"][name] = {
        "rows": k,
        "max": counts[-1],
        "mean": round(sum(counts) / k, 1),
        "p50": pct(0.50),
        "p95": pct(0.95),
        "p99": pct(0.99),
        "over_cap": offenders,
        "over_watch": watched,
    }
    print(name, "rows", k, "max", counts[-1], "over_cap", len(offenders), "over_watch", len(watched))

with open(OUT, "w") as f:
    json.dump(report, f, indent=1)
print("CENSUS_WROTE", OUT)
