#!/bin/bash
# mac_prep2_downloads.sh — download leg only, re-run with the xet transfer backend
# DISABLED (the first prep's hf-xet shard transfer wedged at 0 bytes for 13 min;
# the plain HTTP path is the one that demonstrably flows on this machine).
# Stack install from mac_prep.sh already landed and is NOT repeated here.
set -u
export HF_HUB_DISABLE_XET=1
ROOT="$HOME/.genny/training"
LOG="$ROOT/logs/prep2.log"
STATUS="$ROOT/logs/prep_status.json"
mkdir -p "$ROOT/logs"
exec >> "$LOG" 2>&1
echo "=== prep2 start $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
status() { printf '{"phase": "%s", "at": "%s", "detail": "%s"}\n' "$1" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$2" > "$STATUS"; }
"$ROOT/venv/bin/python" -c "import mlx.core as mx, mlx_lm, huggingface_hub; print('mlx', mx.__version__); print('mlx_lm', mlx_lm.__version__); print('hf_hub', huggingface_hub.__version__)"

dl() {
  "$ROOT/venv/bin/python" - "$1" <<'PYEOF'
import sys
from huggingface_hub import snapshot_download
repo = sys.argv[1]
try:
    p = snapshot_download(repo_id=repo)
    print("MODEL_OK", repo, p)
except Exception as e:
    print("MODEL_FAIL", repo, repr(e))
PYEOF
}
status "download2_scout" "Qwen3-8B-4bit http"
dl "mlx-community/Qwen3-8B-4bit" || true
grep -q "MODEL_OK mlx-community/Qwen3-8B-4bit" "$LOG" || dl "mlx-community/Qwen2.5-7B-Instruct-4bit" || true
status "download2_primary" "Qwen3-14B-4bit http"
dl "mlx-community/Qwen3-14B-4bit" || true
grep -q "MODEL_OK mlx-community/Qwen3-14B-4bit" "$LOG" || dl "mlx-community/Qwen2.5-14B-Instruct-4bit" || true
echo "--- staged model sizes ---"
du -sh "$HOME/.cache/huggingface/hub/"models--mlx-community--Qwen* 2>/dev/null
status "done" "prep2 complete"
echo "=== PREP2_DONE $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
