#!/usr/bin/env python3
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import random
import re
import subprocess
import sys
import time
from pathlib import Path
from typing import Callable, Optional

VERSION = "3.0.0"
DEFAULT_GENERATOR = "~/.local/bin/mflux-generate-z-image-turbo"
DEFAULT_MODEL = "~/.cache/huggingface/hub/models--deepsweet--Z-Image-Turbo-6B-MLX-Q4/snapshots/f4ddfcec21b9aab1b0e72c3da877d392234f3fbb"
DEFAULT_RENDER_ROOT = "~/Downloads/local_generator/renders"
DEFAULT_WIDTH = 1024
DEFAULT_HEIGHT = 1024
DEFAULT_STEPS = 9

PRESETS = {
    "portrait": (768, 1024),
    "landscape": (1024, 640),
    "square": (1024, 1024),
}


def expand(value: str) -> str:
    return str(Path(os.path.expandvars(os.path.expanduser(value))).resolve())


def config_path() -> Path:
    return Path(os.path.expanduser("~/.config/local_generator/config.json"))


def load_config() -> dict:
    cfg = {
        "generator": os.environ.get("LOCALGEN_GENERATOR", DEFAULT_GENERATOR),
        "model": os.environ.get("LOCALGEN_MODEL", DEFAULT_MODEL),
        "render_root": os.environ.get("LOCALGEN_RENDER_ROOT", DEFAULT_RENDER_ROOT),
        "offline": os.environ.get("HF_HUB_OFFLINE", "1"),
        "default_width": DEFAULT_WIDTH,
        "default_height": DEFAULT_HEIGHT,
        "default_steps": DEFAULT_STEPS,
        # MFLUX defaults to 5. v3 makes it explicit so a low battery cannot look
        # like a model refusal. 0 means disabled.
        "battery_stop_limit": 0,
        "default_guidance": None,
        "default_image_strength": 0.4,
        "lora_dir": "~/local_generator/loras",
        "upload_dir": "~/.cache/local_generator/uploads",
        "profiles": {},
    }
    path = config_path()
    if path.exists():
        try:
            user_cfg = json.loads(path.read_text())
            if isinstance(user_cfg, dict):
                cfg.update(user_cfg)
        except Exception:
            pass
    # Environment variables always win over config when explicitly supplied.
    if "LOCALGEN_GENERATOR" in os.environ:
        cfg["generator"] = os.environ["LOCALGEN_GENERATOR"]
    if "LOCALGEN_MODEL" in os.environ:
        cfg["model"] = os.environ["LOCALGEN_MODEL"]
    if "LOCALGEN_RENDER_ROOT" in os.environ:
        cfg["render_root"] = os.environ["LOCALGEN_RENDER_ROOT"]
    if "HF_HUB_OFFLINE" in os.environ:
        cfg["offline"] = os.environ["HF_HUB_OFFLINE"]

    for key in ("generator", "model", "render_root", "lora_dir", "upload_dir"):
        cfg[key] = expand(str(cfg[key]))
    if not isinstance(cfg.get("profiles"), dict):
        cfg["profiles"] = {}
    return cfg


def apply_profile(cfg: dict, profile_name: Optional[str]) -> dict:
    out = dict(cfg)
    if not profile_name or profile_name in {"default", "current", "Current"}:
        return out
    profile = cfg.get("profiles", {}).get(profile_name)
    if not isinstance(profile, dict):
        raise ValueError(f"Unknown model profile: {profile_name}")
    for key in ("generator", "model", "base_model"):
        if profile.get(key):
            out[key] = expand(str(profile[key])) if key != "base_model" or str(profile[key]).startswith(("~", "/", ".")) else str(profile[key])
    for key in ("battery_stop_limit", "default_guidance"):
        if key in profile:
            out[key] = profile[key]
    return out


def slugify(text: str, max_len: int = 64) -> str:
    s = re.sub(r"[^A-Za-z0-9._-]+", "_", text.strip())
    s = re.sub(r"_+", "_", s).strip("._-")
    return (s[:max_len] or "render")


def output_paths(prompt: str, output_name: Optional[str], cfg: dict, now: Optional[dt.datetime] = None) -> tuple[Path, Path]:
    now = now or dt.datetime.now().astimezone()
    folder = Path(cfg["render_root"]) / now.strftime("%Y-%m-%d")
    folder.mkdir(parents=True, exist_ok=True)
    if output_name:
        name = Path(output_name).name
        stem = Path(name).stem
        suffix = Path(name).suffix.lower() or ".png"
        if suffix not in {".png", ".jpg", ".jpeg", ".webp"}:
            suffix = ".png"
        stem = slugify(stem)
    else:
        stem = now.strftime("%Y%m%d_%H%M%S")
        suffix = ".png"
    candidate = folder / f"{stem}{suffix}"
    n = 2
    while candidate.exists() or candidate.with_suffix(".json").exists():
        candidate = folder / f"{stem}_{n}{suffix}"
        n += 1
    return candidate, candidate.with_suffix(".json")


def build_command(
    *,
    prompt: str,
    width: int,
    height: int,
    steps: int,
    seed: int,
    output_path: Path,
    cfg: dict,
    negative_prompt: Optional[str] = None,
    guidance: Optional[float] = None,
    lora: Optional[str] = None,
    lora_scale: Optional[float] = None,
    init_image: Optional[str] = None,
    image_strength: Optional[float] = None,
    battery_stop_limit: Optional[int] = None,
) -> list[str]:
    cmd = [cfg["generator"], "--model", cfg["model"]]
    if cfg.get("base_model"):
        cmd += ["--base-model", str(cfg["base_model"])]
        if not prompt.strip() and init_image:
            prompt = "detailed"
    cmd += [
        "--prompt", prompt,
        "--width", str(width),
        "--height", str(height),
        "--steps", str(steps),
        "--seed", str(seed),
    ]
    if negative_prompt:
        cmd += ["--negative-prompt", negative_prompt]
    if guidance is not None:
        cmd += ["--guidance", str(guidance)]
    if lora:
        cmd += ["--lora", lora]
        if lora_scale is not None:
            cmd += [str(lora_scale)]
    if init_image:
        cmd += ["--image", init_image, str(0.4 if image_strength is None else image_strength)]
    limit = cfg.get("battery_stop_limit", 0) if battery_stop_limit is None else battery_stop_limit
    if limit is not None:
        cmd += ["-B", str(int(limit))]
    cmd += ["--output", str(output_path)]
    return cmd


def parse_progress(line: str, steps: int) -> Optional[int]:
    matches = re.findall(r"(?<!\d)(100|[1-9]?\d)%", line)
    if matches:
        return max(0, min(100, int(matches[-1])))
    frac = re.search(r"(?<!\d)(\d+)\s*/\s*(\d+)(?!\d)", line)
    if frac:
        a, b = int(frac.group(1)), int(frac.group(2))
        if b > 0 and a <= b:
            return max(0, min(100, round(a * 100 / b)))
    step = re.search(r"\bstep\s+(\d+)(?:\s+of\s+|\s*/\s*)(\d+)", line, re.I)
    if step:
        a, b = int(step.group(1)), int(step.group(2))
        if b > 0:
            return max(0, min(100, round(a * 100 / b)))
    return None


def run_generation(
    *,
    prompt: str,
    width: int,
    height: int,
    steps: int,
    seed: Optional[int] = None,
    output_name: Optional[str] = None,
    negative_prompt: Optional[str] = None,
    guidance: Optional[float] = None,
    lora: Optional[str] = None,
    lora_scale: Optional[float] = None,
    init_image: Optional[str] = None,
    image_strength: Optional[float] = None,
    battery_stop_limit: Optional[int] = None,
    profile: Optional[str] = None,
    status_cb: Optional[Callable[[dict], None]] = None,
    process_cb: Optional[Callable[[Optional[subprocess.Popen]], None]] = None,
    cfg: Optional[dict] = None,
) -> dict:
    cfg = apply_profile(cfg or load_config(), profile)
    seed = int(seed) if seed is not None else random.SystemRandom().randrange(0, 2**32)
    now = dt.datetime.now().astimezone()
    output_path, metadata_path = output_paths(prompt, output_name, cfg, now)

    generator = Path(cfg["generator"])
    model = Path(cfg["model"])
    if not generator.exists():
        raise FileNotFoundError(f"Generator not found: {generator}")
    if not model.exists():
        raise FileNotFoundError(f"Model not found: {model}")
    if init_image and not Path(init_image).is_file():
        raise FileNotFoundError(f"Init image not found: {init_image}")
    if lora and not Path(lora).exists() and "/" not in lora:
        # Bare built-in aliases/repo-like strings can be valid, so only reject
        # an obviously local missing path.
        pass

    command = build_command(
        prompt=prompt, width=width, height=height, steps=steps, seed=seed,
        output_path=output_path, cfg=cfg, negative_prompt=negative_prompt,
        guidance=guidance, lora=lora, lora_scale=lora_scale,
        init_image=init_image, image_strength=image_strength,
        battery_stop_limit=battery_stop_limit,
    )

    env = os.environ.copy()
    env["HF_HUB_OFFLINE"] = str(cfg.get("offline", "1"))
    started = time.monotonic()
    started_at = now.isoformat()
    log_tail: list[str] = []

    def emit(**extra):
        if status_cb:
            progress = extra.pop("progress", None)
            payload = {
                "state": "running",
                "message": extra.pop("message", "Rendering"),
                "output_path": str(output_path),
                "seed": seed,
                "elapsed": round(time.monotonic() - started, 2),
                **extra,
            }
            if progress is not None:
                payload["progress"] = progress
            status_cb(payload)

    emit(progress=0, message="Starting render")
    process = subprocess.Popen(
        command,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
        env=env,
    )
    if process_cb:
        process_cb(process)
    try:
        assert process.stdout is not None
        for raw in process.stdout:
            line = raw.rstrip()
            if line:
                log_tail.append(line)
                if len(log_tail) > 80:
                    log_tail.pop(0)
                p = parse_progress(line, steps)
                emit(progress=p, message=line[-240:], log_line=line[-500:])
        rc = process.wait()
    finally:
        if process_cb:
            process_cb(None)

    duration = round(time.monotonic() - started, 3)
    if rc != 0:
        lowered = " | ".join(log_tail[-12:]).lower()
        if "battery below" in lowered:
            raise RuntimeError("Stopped by MFLUX battery cutoff. Set Battery stop to 0 to disable it. " + " | ".join(log_tail[-4:]))
        if rc in {-15, -9, 143, 137}:
            raise RuntimeError("Render stopped")
        raise RuntimeError(f"Generator exited with code {rc}: {' | '.join(log_tail[-8:])}")
    if not output_path.exists():
        siblings = sorted(output_path.parent.glob(output_path.stem + ".*"), key=lambda p: p.stat().st_mtime, reverse=True)
        image_siblings = [p for p in siblings if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}]
        if image_siblings:
            output_path = image_siblings[0]
            metadata_path = output_path.with_suffix(".json")
        else:
            raise RuntimeError("Generator returned success but no output image was found")

    metadata = {
        "prompt": prompt,
        "negative_prompt": negative_prompt or "",
        "seed": seed,
        "size": {"width": int(width), "height": int(height)},
        "steps": int(steps),
        "guidance": guidance,
        "lora": lora or "",
        "lora_scale": lora_scale,
        "init_image": init_image or "",
        "image_strength": image_strength if init_image else None,
        "battery_stop_limit": int(cfg.get("battery_stop_limit", 0) if battery_stop_limit is None else battery_stop_limit),
        "profile": profile or "default",
        "timestamp": started_at,
        "duration": duration,
        "model_path": cfg["model"],
        "generator_path": cfg["generator"],
        "output_path": str(output_path),
        "command": command,
        "localgen_version": VERSION,
    }
    metadata_path.write_text(json.dumps(metadata, indent=2, ensure_ascii=False) + "\n")
    if status_cb:
        status_cb({
            "state": "complete",
            "progress": 100,
            "message": "Render complete",
            "output_path": str(output_path),
            "metadata_path": str(metadata_path),
            "seed": seed,
            "elapsed": duration,
        })
    return metadata


def parse_cli(argv: Optional[list[str]] = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(prog="localgen", description="Local prompt-to-image generator")
    p.add_argument("prompt", nargs="?", help="Prompt text")
    presets = p.add_mutually_exclusive_group()
    presets.add_argument("--portrait", action="store_true", help="768x1024")
    presets.add_argument("--landscape", action="store_true", help="1024x640")
    presets.add_argument("--square", action="store_true", help="1024x1024")
    p.add_argument("--w", "--width", dest="width", type=int)
    p.add_argument("--h", "--height", dest="height", type=int)
    p.add_argument("--steps", type=int)
    p.add_argument("--seed", type=int)
    p.add_argument("--out", dest="output_name")
    p.add_argument("--negative", "--negative-prompt", dest="negative_prompt")
    p.add_argument("--guidance", type=float)
    p.add_argument("--lora", help="LoRA path/repo")
    p.add_argument("--lora-scale", type=float)
    p.add_argument("--image", dest="init_image", help="Init image for image-to-image")
    p.add_argument("--strength", dest="image_strength", type=float, help="Image-to-image strength")
    p.add_argument("--battery-stop", type=int, help="MFLUX battery stop percentage; 0 disables")
    p.add_argument("--profile", help="Model profile name from config")
    p.add_argument("--variations", type=int, default=1, help="Render N sequential variations (default: 1)")
    p.add_argument("--model", help="Override model path for this run")
    p.add_argument("--base-model", help="Override built-in base-model name for this run")
    p.add_argument("--generator", help="Override generator executable for this run")
    p.add_argument("--render-root", help="Override output root for this run")
    p.add_argument("--show-config", action="store_true", help="Print resolved config and exit")
    p.add_argument("--version", action="version", version=f"localgen {VERSION}")
    return p.parse_args(argv)


def cli_main(argv: Optional[list[str]] = None) -> int:
    args = parse_cli(argv)
    cfg = load_config()
    if args.model:
        cfg["model"] = expand(args.model)
    if args.base_model:
        cfg["base_model"] = args.base_model
    if args.generator:
        cfg["generator"] = expand(args.generator)
    if args.render_root:
        cfg["render_root"] = expand(args.render_root)
    if args.show_config:
        print(json.dumps({**cfg, "config_path": str(config_path()), "version": VERSION}, indent=2))
        return 0
    if not args.prompt:
        print("localgen: prompt is required", file=sys.stderr)
        return 2

    width = int(cfg.get("default_width", DEFAULT_WIDTH))
    height = int(cfg.get("default_height", DEFAULT_HEIGHT))
    if args.portrait:
        width, height = PRESETS["portrait"]
    elif args.landscape:
        width, height = PRESETS["landscape"]
    elif args.square:
        width, height = PRESETS["square"]
    if args.width is not None:
        width = args.width
    if args.height is not None:
        height = args.height
    steps = args.steps if args.steps is not None else int(cfg.get("default_steps", DEFAULT_STEPS))
    variations = int(args.variations)
    if width <= 0 or height <= 0 or steps <= 0 or variations <= 0:
        print("width, height, steps, and variations must be positive", file=sys.stderr)
        return 2
    if args.image_strength is not None and not 0 <= args.image_strength <= 1:
        print("image strength must be between 0 and 1", file=sys.stderr)
        return 2

    for variation in range(variations):
        last_line = ""

        def status(payload: dict):
            nonlocal last_line
            if payload.get("state") == "running":
                progress = payload.get("progress")
                msg = payload.get("message", "Rendering")
                prefix = f"[{progress:3d}%] " if isinstance(progress, int) else "[ ... ] "
                batch = f"[{variation + 1}/{variations}] " if variations > 1 else ""
                line = (batch + prefix + msg)[:120]
                if line != last_line:
                    print("\r" + line.ljust(120), end="", flush=True)
                    last_line = line
            elif payload.get("state") == "complete":
                batch = f"[{variation + 1}/{variations}] " if variations > 1 else ""
                print("\r" + (batch + "[100%] Render complete").ljust(120))

        seed = args.seed + variation if args.seed is not None and variations > 1 else args.seed
        try:
            result = run_generation(
                prompt=args.prompt,
                width=width,
                height=height,
                steps=steps,
                seed=seed,
                output_name=args.output_name,
                negative_prompt=args.negative_prompt,
                guidance=args.guidance,
                lora=expand(args.lora) if args.lora and Path(os.path.expanduser(args.lora)).exists() else args.lora,
                lora_scale=args.lora_scale,
                init_image=expand(args.init_image) if args.init_image else None,
                image_strength=args.image_strength,
                battery_stop_limit=args.battery_stop,
                profile=args.profile,
                status_cb=status,
                cfg=cfg,
            )
        except Exception as exc:
            if last_line:
                print()
            print(f"localgen: {exc}", file=sys.stderr)
            return 1
        print(result["output_path"])
    return 0


if __name__ == "__main__":
    raise SystemExit(cli_main())
