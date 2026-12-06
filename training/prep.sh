#!/bin/bash
# mac_prep.sh — AI General training environment prep (Seneca GO, Nov 26 2026 13:31 EST).
# Installs the MLX training stack into ~/.genny/training/venv and stages the base
# candidates into the shared HF cache. Detached-safe: logs everything, writes a
# status JSON per phase. Does NOT smoke-load and does NOT train — prep only.
set -u
ROOT="$HOME/.genny/training"
LOG="$ROOT/logs/prep.log"
STATUS="$ROOT/logs/prep_status.json"
mkdir -p "$ROOT/logs" "$ROOT/runs" "$ROOT/dataset" "$ROOT/eval"
exec >> "$LOG" 2>&1
echo "=== prep start $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
df -h / | tail -1
sysctl -n machdep.cpu.brand_string
sysctl -n hw.memsize

status() { printf '{"phase": "%s", "at": "%s", "detail": "%s"}\n' "$1" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$2" > "$STATUS"; }

status "python_pick" "starting"
PY=""
for cand in /opt/homebrew/bin/python3.12 /opt/homebrew/bin/python3.11 /opt/homebrew/bin/python3 /usr/bin/python3; do
  if [ -x "$cand" ]; then PY="$cand"; break; fi
done
echo "python: $PY"
"$PY" --version
status "venv" "$PY"
"$PY" -m venv "$ROOT/venv" || { echo "VENV_FAIL"; status "failed" "venv"; exit 1; }
"$ROOT/venv/bin/pip" install --upgrade pip >> "$LOG" 2>&1
"$ROOT/venv/bin/pip" install mlx-lm huggingface_hub
"$ROOT/venv/bin/python" -c "import mlx, mlx_lm, huggingface_hub; print('mlx', mlx.__version__); print('mlx_lm', mlx_lm.__version__); print('hf_hub', huggingface_hub.__version__)"
status "stack_installed" "mlx-lm ok"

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
status "download_scout" "Qwen3-8B-4bit"
dl "mlx-community/Qwen3-8B-4bit" || true
grep -q "MODEL_OK mlx-community/Qwen3-8B-4bit" "$LOG" || dl "mlx-community/Qwen2.5-7B-Instruct-4bit" || true
status "download_primary" "Qwen3-14B-4bit"
dl "mlx-community/Qwen3-14B-4bit" || true
grep -q "MODEL_OK mlx-community/Qwen3-14B-4bit" "$LOG" || dl "mlx-community/Qwen2.5-14B-Instruct-4bit" || true

echo "--- staged model sizes ---"
du -sh "$HOME/.cache/huggingface/hub/"models--mlx-community--Qwen* 2>/dev/null
status "done" "prep complete"
echo "=== PREP_DONE $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
