# CLASS 1 — THE LOCAL GENERATOR
*How the local generator works: flux2 and the upscale path. Mandatory before any seat touches generation work.*

**Authority:** Floody (Admiral, authority on the local generator — Seneca's order, Sat Nov 21, 2026). Everything in this class was measured and proven on Seneca's machine. Where this class and lane habit disagree, this class governs.

**Standing law, Seneca's words: "WE CAN ALWAYS FIX ERRORS — WE CANT FIX NOTHING."** Produce the artifact. A flawed render is fixable; an empty queue is a failure.

---

## 1. The setup

**The machine:** Seneca's Mac — 16-inch 2021 MacBook Pro, M1 Max, **32 GB RAM**, 1 TB SSD, macOS Tahoe, display 3456 × 2234. One integrated GPU; no eGPU exists for Apple Silicon. Every setting in this class is fitted to 32 GB.

**The generator:** `localgen`, a CLI at `~/.local/bin/localgen` that shims to `~/local_generator/localgen.py` — a wrapper around **mflux** (v0.19.1). Its config is `~/.config/local_generator/config.json`.

**The studio surface:** a local web UI on **port 7867** (`~/local_generator/server.py`), started with the command **`image-up`**. The start commands check the port first and print "already up" if the server is running — and an already-up server runs the code it *started* with. After any patch, restart the server (kill by port, below) or you are testing old code.

**Where renders land:** `~/Downloads/local_generator/renders/YYYY-MM-DD/`, each image with a **JSON sidecar**. The sidecar is not decoration: the :7867 gallery is built from sidecars, so **an image without a sidecar does not appear in the gallery.** ComfyUI outputs (a different surface, covered in later classes) live in `~/ComfyUI/output/` and are reviewed in the render viewer on port 7888 (`viewer-up`) — photos only, never videos.

**Kill by port, never by process name:**
```
lsof -tiTCP:7867 -sTCP:LISTEN | xargs kill
```
A server launched by relative path does not match name patterns. The port never lies.

**Cached on the box:** FLUX.2 Klein 4B (both the Black Forest Labs and mlx-community builds), Z-Image-Turbo, ACE-Step, whisper-small-mlx, HTDemucs. **Never acquire:** Qwen-Image 2.1 (non-commercial license) or FLUX.1-dev (gated, non-commercial).

**Seneca's standing rule for this machine (Nov 12, 2026): speed does not matter; quality and capability do.** The Mac may crank for hours on a batch. Optimize for the result — and report times honestly, from measurement.

## 2. The default model: FLUX.2 Klein 4B

Since Nov 12, 2026 the generator defaults to **FLUX.2 Klein 4B**, the mlx-community **4-bit** build, invoked through `mflux-generate-flux2`. Config defaults: **steps 4, 1024 × 576**, `default_guidance: null` (correct — distilled models do not take guidance the way base models do).

**Measured on this box:** 1024 × 576 at 4 steps = **22.8 seconds wall, peak MLX memory 13.53 GB.** Fast, cool, and the current quality default.

### The profile table (the Model profile dropdown on :7867)
| Profile | Model | Steps to use |
|---|---|---|
| `flux2` | FLUX.2 Klein 4B (4-bit) | **4** |
| `fast` / `quality` / `edit` | Z-Image-Turbo (`deepsweet/Z-Image-Turbo-6B-MLX-Q4`) | **9** |

Z-Image-Turbo measured: 1024 × 576 at 9 steps ≈ **52 seconds**, peak 7.58 GB.

### THE STEPS TRAP — the failure every new seat makes once
**Profiles do not change the steps field. The UI steps value rules.** Work at flux2's 4 steps, switch to a Turbo profile, forget to set steps back to 9, and you get an undercooked render and a wrong conclusion about the model. Set the steps yourself, every time you switch model families.

## 3. How generation is invoked

**Through the UI (:7867):** pick the profile, write the prompt, set steps per the table above, set size 1024 × 576 (see §4), queue. The form also carries: a LoRA dropdown (fed from `~/local_generator/loras/`), an init-image field for img2img, and an upscale action per finished render (§5).

**Through the CLI (`localgen`):** the wrapper builds the mflux command from the config and your flags — `--model`, optional `--base-model`, `--prompt`, `--width`, `--height`, `--steps`, `--seed`, optional `--negative-prompt`, `--guidance` (only when set), `--lora PATH [SCALE]`, `--image PATH STRENGTH` for img2img, a battery-stop limit, and `--output`. `--out X` sets the filename stem; the default stem is a pure timestamp. Profiles merge `generator`, `model`, `base_model`, `battery_stop_limit`, `default_guidance` from the config — and, per the trap above, **never** steps.

**img2img:** an init image plus a strength, **default 0.4**. An empty prompt is allowed when an init image is set — the backend substitutes a placeholder word, because Z-Image's text encoder crashes on a truly empty prompt (fixed in `localgen.py`; know that the fix exists before you "discover" the crash). The main button reads "Queue variations" when an image is pasted with no prompt — that is the img2img path announcing itself.

**Variations:** a variation MUST pass its source image as the init image. The one time this wiring was missing, the studio produced random unrelated cartoons. If variations ever look unrelated to their source, that wiring is the first suspect (see §7).

**Prompt style for these models:** short and punchy beats ultra-long on distilled models. Flux-style natural language transfers best; SDXL-style works; **Midjourney parameters (`--ar`, `--v`) are ignored.** Close with `no text, no watermark` — the image model never renders final typography, logos, URLs, or copy; that is finishing-stage work done by hand.

## 4. The native-size rule

These distilled models are built around ~1024 px. Z-Image-Turbo rendered natively at 2048 × 1152 was, in Seneca's verdict, "very underwhelming" — four times the pixels, a worse picture. **The winning formula, settled and proven:**

```
generate at 1024 × 576, tight single-hero prompt  →  upscale in finishing (§5)  →  finish at delivery size
```

Never ask the diffusion model for delivery resolution. Upscaling is a separate, fast, deterministic stage — that is what it is for.

## 5. The upscale path, end to end

**The tool:** **Real-ESRGAN**, the ncnn-vulkan build at `~/local_generator/tools/realesrgan-ncnn-vulkan/`, running the **`realesrgan-x4plus`** model. This is the empire's proven upscale path. (A SeedVR2 bench was tried elsewhere and closed — a working tool on the machine outranks an experiment. Do not reopen it.)

**Measured:** 1024 × 576 → **4096 × 2304 in 8.7 seconds** on this M1 Max. Quality validated by Seneca.

**How it is invoked:** from the :7867 UI, each finished render has an upscale action hitting the `/api/upscale` endpoint — scale **2 or 4, default 4** — with a progress modal; the gallery refreshes automatically when the upscale lands. The same binary can be run directly on a file for batch finishing.

**Finish sizes (verified against the actual hardware):**
- **TV / standard delivery: 3840 × 2160** — downscale the 4096 × 2304 ESRGAN output.
- **Seneca's MacBook Pro fullscreen: 3456 × 2234** — the exact panel, 1:1, no scaling blur. Its ratio is ≈ 1.55:1, **not** 16:9, so a 3840 × 2160 finish crops at the edges on his screen. For a piece destined for his Mac: generate at **1216 × 784** (same ratio, safe for Klein and SDXL), ESRGAN 4x → 4864 × 3136, export down to exactly **3456 × 2234**. The downscale from 4x is what makes it look epic clear.

**The worked example (Oct 22, 2026):** the mushroom loop — ten frames generated at 1024 × 576, each ESRGAN 4x, assembled into a 32-second seamless loop (4K ≈ 58 MB, 1080p ≈ 17.8 MB). Seneca's verdict: quality nearly spot on. Its one flaw — a visible *snap* between frames — was a coherence problem, not a resolution problem, and its fix is parentage: derive frames by img2img of one hero still at low strength (~0.4) instead of rolling independent seeds. **Upscale fixes resolution. It never fixes coherence.**

## 6. Proven settings — the whole class on one card
- Default: flux2 profile, **4 steps, 1024 × 576**, guidance unset.
- Turbo profiles (`fast`/`quality`/`edit`): **9 steps**, set by hand after switching.
- img2img strength: **0.4** default; variations and loop frames derive from the hero still at ~0.4.
- Upscale: Real-ESRGAN x4plus, **4x**, then finish at 3840 × 2160 (TV) or 3456 × 2234 (his Mac, via the 1216 × 784 generation size).
- Prompts: short, single-hero, `no text, no watermark`; Midjourney parameters do nothing.

## 7. Failure modes (each one already paid for)
1. **Undercooked Turbo renders** — the steps trap (§2). Profiles never set steps. Check the field before blaming the model.
2. **"I patched it and nothing changed"** — the server runs the code it started with. Restart it (kill by port, then `image-up`) and verify the new behavior. Companion law: **verify every patch landed** — grep the file, compile the file. Patches in this lane have silently failed to apply before; build nothing on an unverified patch.
3. **A render is missing from the gallery** — no JSON sidecar, no gallery entry. Check for the sidecar before reporting a lost render.
4. **Variations are unrelated cartoons** — the variation path is not passing the source as init image (§3). Look at that wiring first.
5. **A crash on an empty prompt** — already fixed in `localgen.py` (placeholder substitution when an init image is set). If you see it, you are running old code — see failure 2.
6. **A "very underwhelming" big render** — you generated at native 2048 instead of 1024 + upscale. That is §4, not a model defect.
7. **Frames snap in a loop or set** — independent seeds. Re-derive from one hero still via img2img (§5). More upscale will not help; it was never a resolution problem.
8. **A seat reports a model "can't" do something after one try at wrong settings** — that is a settings failure wearing a model verdict. Run the proven settings in §6 exactly, then report.

## 8. The laws that ride with this class
- **NDA (hard):** render outputs may contain sensitive company data under an NDA Seneca signed. **Never return any generated filename, filename prefix, or file contents to Muse** — not in chat, not in a block's output, not in a log. **Allowed back: file suffixes, sizes, counts, seed numbers.** Review and wipe tooling runs 100% locally; the delete paths on :7867 and :7888 are secure wipes (overwrite, fsync, unlink). Generate original material only.
- **Production creative renders locally on Seneca's Mac.** No cloud generation for production work.
- **Mac work goes through pasted command blocks** (GENNY-RUN discipline): a runnable block travels in its own message bubble with nothing else in it; **never put `#` comment lines in a pasted block** (his zsh parses them as commands and an apostrophe traps the paste in an unterminated quote); **never put `!` inside double quotes**; blocks end by writing output to a `/tmp` file and `pbcopy`-ing it back; secrets are entered by Seneca locally with a `read -s` prompt, **never** via `pbpaste` — copying the block overwrites the clipboard and destroys the secret.
- **Ports that are not yours:** the habitat stack (18889 habitat/Genevieve, 18890 OpenPair gateway, 11434 Ollama) is supervised by a keeper that relaunches anything dropped — the respawn is by design. Leave it alone.

## 9. Where the rest of the knowledge lives
This class is the mandatory floor. The Admiral's full curriculum — prompt craft with the proven prompts verbatim, ComfyUI stills (Juggernaut), Wan video run clean (including the fp32 VAE law and the clean-run checklist), the full error catalog, and the adult lane (Lustify) — lives at **`~/workspace/local-generator-classes/`**. A seat assigned video or SDXL work studies the matching class before it queues anything.

*End of Class 1. Run the proven path once, exactly as written, before you improvise anything.*
