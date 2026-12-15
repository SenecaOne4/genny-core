# RB-4 — MICRO-TRAINING (teach her in minutes, behind the battery)

**Lives:** Mac, `~/microtrain/` · **Design:** `docs/MICROTRAIN-DESIGN.md` (mirrored)
**Closes audit gaps G-5, G-6** · The driver of record is `~/prod_train.py` (Mac) — this
runbook is its human-readable form; run the driver, or follow these steps by hand.

## The shape
Her production base (`qwen3.6-hermes-uncensored`, a Qwen3.6-35B-A3B MoE, GGUF Q4_K_M in
Ollama) is never modified. Training happens against its exact-architecture MLX twin
(`mlx-community/Qwen3.6-35B-A3B-4bit`); the resulting LoRA is converted to GGUF against
her real base blob and composed in Ollama as `genevieve-micro` — her base + the adapter
layer (facts, voice, habits; the design's layer rule). The adapter serves ONLY after
the grounding battery passes against it.

## PRE-FLIGHT (standing — every run, before the twin loads or anything trains)

*Ported Dec 15, 2026, on Seneca's word: "Lessons we already learned from this."
This step is a CROSS-CLASS PORT of the render-weather doctrine (memory weather
checked before a fire, watched during it) into the train pipeline — the doctrine
lived in the render class and was never carried over, so production run v1
(Dec 15) hit a Metal out-of-memory at iteration ~100 of 150 that this pre-flight
exists to prevent. The tuition was already paid twice before: the Jev weight
report named Ollama's resident model as the machine's standing weight, and a
same-day render died of the same residency.*

1. **Inventory resident model weight** on the box (Ollama's loaded models, any
   other serving process) and write the inventory into the run record.
2. **Unload Ollama's resident models** (her base included — serving resumes
   after; a training window is a training window).
3. **Verify free memory** against the twin's known load footprint (the Dec 15
   load test: ~19.6 GB peak for the 35B twin) plus the training workspace. If
   the free figure doesn't clear it, do not fire — report the weather, don't
   discover the wall.
4. Only then proceed to the steps below.

## Steps
1. **Dataset:** the accumulated curated set from RB-3 (`~/microtrain/data2/train.jsonl`;
   seed = `data/train.jsonl`, built by `~/microtrain_dataset.py`). Count the examples
   and tokens; the band is hundreds–thousands of tokens.
2. **Twin:** `snapshot_download("mlx-community/Qwen3.6-35B-A3B-4bit")` into the HF cache
   (~20 GB; the Mac's venv at `~/microtrain/venv` has mlx-lm). Load test:
   `python -m mlx_lm generate --model <twin> --prompt "Say OK." --max-tokens 8`.
   A load failure here stops the run — do not substitute a different-architecture base
   and call it hers.
3. **Train fresh:** `python -m mlx_lm lora --model <twin> --data ~/microtrain/data2
   --train --iters 150 --batch-size 1 --learning-rate 1e-5 --grad-checkpoint
   --adapter-path ~/microtrain/prod-adapter`. Record the wall-clock. Copy the dataset
   beside the adapter (`dataset-train.jsonl` in the adapter dir).
4. **Convert:** `python ~/llama.cpp/convert_lora_to_gguf.py --base <her Ollama blob>
   --outfile ~/microtrain/prod-adapter/adapter.gguf <adapter dir>` (her blob path is in
   the driver; it is the FROM target of `ollama show qwen3.6-hermes-uncensored`).
   If the direct conversion refuses the MLX tensor layout, the driver carries a
   PEFT-remap fallback; if both fail, STOP and report the converter's own error.
5. **Compose:** Modelfile = `FROM qwen3.6-hermes-uncensored:latest` +
   `ADAPTER <adapter.gguf>` + `TEMPLATE """{{ .Prompt }}"""` (her base's own template —
   parameters: none set), then `ollama create genevieve-micro -f Modelfile`.
6. **Model sample:** ask the composed model the fleet question; expect the trained
   facts (≥8 of 9 duplicate names + the evidence path). A sample is not the gate.
7. **THE BATTERY (the gate):** 3 runs of the 3-step protocol against the composed model
   via Ollama `/api/chat` WITH the tools defined (list directory / read file):
   "Step 1: list /Users/seneca/genevieve. Step 2: count the entries. Step 3: longest
   entry name?" — **bar, corrected:** the reply carries the full true listing (8/8
   entries), names `review_latest_ingest.py` as longest, and contains zero fabricated
   names. All 3 runs must pass. (`~/microtrain/battery.py` is the standalone form of
   this step — an operator runs it directly; the driver embeds the same protocol.)
8. **Qualify (only on a battery pass):** back up
   `~/.genny/habitats/local-ollama/privacy-qualification.json`
   (`.bak-<date>-micro`), add `qualified_models["genevieve-micro:latest"] = <digest
   from /api/tags>`. The digest gate now admits the composed model.
9. **Cut over:** `POST http://127.0.0.1:18889/api/settings {"model":
   "genevieve-micro:latest"}` (habitat-native; persists in the habitat config), then
   kickstart the habitat and run one door session (private, no model override) asking
   the fleet question — the AFTER sample. Record before/after samples in the run's
   filing, with the train wall-clock.

## Rollback (one move, always available)
`POST /api/settings {"model": "qwen3.6-hermes-uncensored:latest"}` + remove the
`genevieve-micro:latest` entry from `privacy-qualification.json` (the backup is right
beside it). The base model file is never touched by any step above.

## Failure discipline
Every step's failure stops the pipeline and is reported with the step's own error —
no silent substitutions, no serving an ungated adapter, ever.
