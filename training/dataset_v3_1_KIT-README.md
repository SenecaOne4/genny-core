# Dataset v3.1 SLICED RUN KIT — README (Sentinel, Dec 2, 2026; firing shape corrected same day on Seneca's word)

Implements dataset-v3.1-slice-plan.md AS CORRECTED: **slices run ONE AT A
TIME, each on Seneca's fire word — no chain fires itself.** Dataset:
dataset-v3.1 (SIGNED, train 4,177 / valid 476, token gate cleared — max
926 train / 815 valid).

## Contents (Mac paths)
- ~/.genny/training/dataset_v3_1_config_s1..s9.yaml — per-slice mlx-lm configs.
  Slices 1-8: 1,000 iters; slice 9: 354 iters (total 8,354 = 2 epochs over 4,177).
  steps_per_eval = slice iters (a val read closes every slice). Slices 2-9 carry
  resume_adapter_file pointing at the previous slice's 0001000_adapters.safetensors.
  All other values carry from the signed v3 card (Qwen3-8B-4bit, LoRA 16/16
  scale 20.0, lr 2.0e-5 constant — no schedule key, so slicing disturbs no
  schedule; mask_prompt, seq 1024, batch 1, grad ckpt, seed 1203).
- ~/.genny/training/run_dataset_v3_1_s1..s9.sh — per-slice run scripts
  (logs datasetv3_1_sK.log/.json/.time in ~/.genny/training/logs/).
- ~/genny_camp_dataset_v3_1.sh — the camp wrapper; argument = slice number.
- ~/.genny/bin/boundary_check.py — the boundary gate + chain-state recorder
  (stdlib only; gate mode and --record mode).

## How a single slice runs (every slice, the same complete shape)
1. Its bench job carries camp_boot: true (a fresh boot for THIS slice).
2. The wrapper runs the fresh-boot guard, camp entry (agent down, creative
   worker out, habitat pin), then — for slices 2+ — the boundary gate.
3. It trains the slice.
4. On success it records the slice into the chain-state marker
   (~/.genny/training/runs/dataset-v3.1-scout/window-marker.json:
   last_completed, per-slice losses, checkpoint size).
5. It closes the window: appliance agent restored, pin released and
   verified. Any failure (guard hold, gate fail, training failure) also
   closes the window.
6. REBOOT STEP (Seneca ruling, Dec 2, 2026 — "reboot after each one; it's
   so heavy on the swap"; swap on this box resets reboot-only): on every
   exit where the slice TRAINED (success or training failure), finish()
   arms a detached reboot (+45s, osascript System Events restart — the
   camp auto-reboot form) as its last act, after the record + restore, so
   the runner writes the job verdict first. Exits where nothing trained
   (guard hold, gate fail, run-script absent) do NOT reboot. On the far
   side, the Dec 1 post-reboot routine (kill Docker Desktop, Hammerspoon,
   Adobe Creative Cloud) runs under the runner's fresh-boot guard, and
   THE MACHINE STANDS NORMAL between slices. The reboot is for the
   machine's normal life, not for the next slice's guard — the next
   slice's own camp_boot (step 1) provides its fresh boot.
Nothing continues to the next slice on its own. The next slice runs when
Seneca gives its fire word and Forge files its job.

## The boundary gate (before slices 2-9 train) requires ALL of
- the chain-state marker records the previous slice as last completed;
- previous slice verdict rc=0;
- every reported train loss in its log finite, the final one in (0, 1.0];
- a finite final val read; its final save line present;
- its final checkpoint present, safetensors header parsing, size equal
  to the chain record's;
- this slice's camp pin holding (no habitat server pids); swap <= 2,048M.
Gate failure (wrapper exit 4) closes the slice's window without training.

## Job specs for Forge (file ONE job, only on the fire word for that slice)
Job 202612XX-training-dataset-v3-1-sK for the called slice K only:
camp_boot: true, est ~60 min (s9 ~25), command: bash ~/genny_camp_dataset_v3_1.sh K
- KNOWN SHAPE: resume_adapter_file carries weights only — Adam state
  restarts per slice; each slice's closing val read is the evidence.
- FIRST-FIRE CHECK (slice 2): confirm this mlx-lm build accepts the
  resume_adapter_file config key (it errors at config load if not — the
  slice exits, the window closes, slice 1's adapter and record intact).

## After slice 9
Assay at Sentinel's chair (fuse slice 9's adapter -> f16 -> Ollama
ai-general-ft-v5f -> harness + greeting + speed -> hand-read -> mint).
If a slice fails or its gate stops the next, the salvage ruling (assay
the last recorded slice) is Sentinel's, exactly as the v3 kill.
