#!/bin/sh
OUT="/Users/seneca/bench-queue/logs/genny_spotlight_exclusions.txt"
exec > "$OUT" 2>&1
echo "SPOTLIGHT EXCLUSIONS (drag-race permanent leg) $(date '+%Y-%m-%d %H:%M:%S %Z')"
for d in "$HOME/bench-queue" "$HOME/.cache/huggingface" "$HOME/.genny/training" "$HOME/ComfyUI" "$HOME/local_generator"; do
  if [ -d "$d" ]; then
    if [ -f "$d/.metadata_never_index" ]; then
      echo "ALREADY EXCLUDED: $d"
    else
      : > "$d/.metadata_never_index" 2>&1
      echo "EXCLUDED (rc=$?): $d/.metadata_never_index"
    fi
  else
    echo "ABSENT (skipped): $d"
  fi
done
echo "SPOTLIGHT_EXCLUSIONS_END"
