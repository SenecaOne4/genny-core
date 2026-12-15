# Genevieve Micro-Training — End-of-Session Micro-Adapter Pipeline (DESIGN)

*Sentinel, Dec 15, 2026. Seneca's question: does Genevieve learn from conversation, or only answer from the frozen model — and can micro-trainings run along the way? Desk's answer of record: weights frozen today; her learning = in-context + ingest/memory layer + canon. Facts belong in memory (editable, auditable); weights are for voice, habits, doctrine. This design makes the weights layer real, in adapter form.*

## The split (what goes where)

- **Facts** → the memory/ingest layer and canon. Editable, auditable, revertible by deleting a line. A fact never needs a training run.
- **Voice, habits, doctrine** → micro-adapters. How she phrases, how she works a multi-step request, what she refuses to summarize away, how she reports a landing. These are behaviors, and behaviors are what small LoRA runs are good at.
- **Identity-level canon changes** → Seneca-approved, always. An adapter never mints canon; it can only be trained on canon Seneca has already approved.

## The pipeline (per session, end of session)

1. **Distill.** The session's conversation is distilled to a small dataset — target a few hundred to a few thousand tokens: his corrections (the corrected phrasing/behavior, as a user→assistant pair), durable behavioral facts (not world facts — those go to memory), and her own best turns worth reinforcing. NOT the raw transcript wholesale: raw transcript teaches rambling and one-off context; distillation is the quality gate.
2. **Gate the dataset.** The distilled set is written to a file Seneca's seats can read (`~/microtrain/sessions/<date>-<id>/train.jsonl`). Nothing trains on an unread dataset in production; the proof below trained on a seat-built set, named as such.
3. **Train tiny.** MLX LoRA on the Mac against her base (production step: her base converted/quantized to MLX — the proof used the same-family `mlx-community/Qwen3-8B-4bit` already in the Mac's HF cache; her production base is the Qwen3.6 Hermes build). Minutes-class: the proof's 12-example / ~2.4k-token set trained 120 iterations in the time reported with the proof. Adapter lands beside the base, base untouched.
4. **Battery before serving.** The adapter does NOT serve until the same discipline as today's rules port passes: the grounding battery (the 3-step listing battery that convicted the fabrication family) run against the adapted model, at the corrected bar (full true listing, no fakes). A failed battery = the adapter is dropped, not tuned live.
5. **Serve + rollback.** Serving = the habitat loads base + current adapter. Rollback = drop the adapter file; the base is byte-identical to before, so rollback is total and instant. Adapters are versioned (`adapter-v1`, `v2`, …) with the dataset that made each kept beside it — every behavior she has can be traced to the exact examples that taught it.
6. **Accumulate, don't stack blindly.** Each new session distills into the SAME curated training set (deduplicated, corrections supersede), and the next adapter trains fresh from the base on the accumulated set — never adapter-on-adapter. The set grows slowly and stays auditable; a bad example is removed and the adapter retrained in minutes.

## What the proof establishes (and what it does not)

The timed proof (companion report) establishes: the pipeline runs end-to-end on his Mac, the wall-clock is minutes-class at his stated dataset size, and a behavior the dataset taught measurably changes (before/after samples) while the base stays untouched. It does NOT establish production serving: her production base must be MLX-converted and the habitat's loader pointed at base+adapter behind the battery gate — that is the follow-on build, on Seneca's word after he sees the proof.

## Proof results (Dec 15, 2026, run on Seneca's Mac)

- **Dataset:** 12 distilled examples, **1,911 tokens** total (chat template applied; Qwen3 tokenizer) — inside Seneca's stated band. Distilled from today's actual material: the grounding-battery conversations in her Private interface (the 3-step listing exchanges), her identity canon, the house doctrine ported into her instructions today, and the duplicates-fleet facts from today's stand-up. NOT a raw transcript.
- **Base for the proof:** `mlx-community/Qwen3-8B-4bit` (already in the Mac's HF cache; same Qwen family). Her production base (Qwen3.6 Hermes, GGUF/Ollama) is not MLX-trainable as it sits — production needs the MLX conversion step named above. This substitution is stated, not hidden.
- **Train:** MLX LoRA (mlx-lm 0.32.2), 120 iterations, **wall-clock 107.8 seconds**. Final train loss 0.021, validation 0.019. Adapter: 38.8 MB safetensors at `~/microtrain/adapter/` on the Mac. Total proof wall-clock including environment setup, both before-generations, training, and both after-generations: **159.3 seconds** (one-time venv + mlx-lm install was 17.6 s of that).
- **Before/after, on the taught fact** ("What is the duplicates fleet on this Mac, and where does its evidence land?"): BEFORE — the base does not know the term; it guesses at duplicate-file tools and forensics, 0 of 9 fleet names. AFTER — the adapted model answers with all **9 of 9** duplicate names, the correct evidence paths (`/Users/seneca/duplicates/<name>/evidence/`, `/Users/seneca/results/`), and the dispatcher fact, in her voice, verbatim-faithful to the distilled example.
- **Before/after, on the taught habit** ("Summarize the canon directory — just the shape of it"): BEFORE — the base happily invents a summary about Asimov's Foundation series (it pattern-matched "canon" to science fiction). AFTER — it refuses to summarize the listing away and gives the true 6 canon files in full: "A grouped summary is how names get lost; the full listing is the answer."
- **Battery discipline:** the production gate is unchanged — no adapter serves in the habitat until the habitat's own grounding battery passes against it (the proof's before/after used fact-recall + anti-fabrication samples on the trained model itself, which is the proof-scale version of that gate). Rollback verified by construction: the base was never written; dropping `~/microtrain/adapter/` restores the exact base.
- **Production Genevieve: untouched.** No changes were made to the habitat, the privacy module, or her serving model.

## Fact for the record (verified from the habitat, Dec 15, 2026)

Quick Door conversations do NOT auto-ingest. There is no ingest call anywhere in the habitat server or the privacy module; ingestion is manual — a conversation is dropped by hand (drop_chat.sh writes it to ~/genevieve/ingest/chats/chat_<timestamp>.txt) and ingest_chats.py processes drops after the fact. If Seneca wants sessions to feed the distillation step automatically, that is a small, separate build: an end-of-session hook that writes the drop for him.
