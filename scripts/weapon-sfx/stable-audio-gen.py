"""Local RTX 4060 (8GB fp16) Stable Audio Open 1.0 batch SFX generator for Pixel Rogue.

License note:
  Uses `stabilityai/stable-audio-open-1.0` under the Stability AI Community License
  (free for commercial use for teams under $1M annual revenue; keep license attribution).
  Model weights are gated on Hugging Face (`gated: auto`): accept the terms once at
  https://huggingface.co/stabilityai/stable-audio-open-1.0 and set `HF_TOKEN` in
  `.env.dev-data.local` (Git-ignored) or process environment.

All model weights and caches stay strictly under `<PIXEL_ROGUE_DATA_ROOT>/Cache/huggingface`.
Generated audio is automatically sliced to 0ms transient onset and polished through Pedalboard
so every candidate immediately fits game combat and hot-appears in SFX Studio!
"""
from __future__ import annotations

import argparse
import datetime
import fnmatch
import hashlib
import json
import os
import re
import sys
import time
import urllib.parse
import wave
from pathlib import Path

import httpx
import numpy as np
import torch
from pedalboard import (
    Compressor,
    HighpassFilter,
    Limiter,
    LowShelfFilter,
    LowpassFilter,
    PeakFilter,
    Pedalboard,
)

sys.path.insert(0, str(Path(__file__).resolve().parent))
from env_helper import CANDIDATES_ROOT, resolve_hf_token, resolve_paths

# Configure HF_HOME / HF_HUB_DISABLE_XET before importing diffusers/huggingface_hub
resolve_paths()
from diffusers import StableAudioPipeline
from huggingface_hub import HfApi, hf_hub_url, snapshot_download
from huggingface_hub.file_download import get_hf_file_metadata, repo_folder_name

SR = 44100
DEFAULT_MODEL_ID = "stabilityai/stable-audio-open-1.0"
SAFE_ID_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$")

# Only download the diffusers component subfolders (~5.29 GB) and skip the redundant
# root monolith `model.safetensors` / `*.ckpt` / `*.csv` (~10.4 GB unused by diffusers).
DIFFUSERS_ALLOW_PATTERNS = [
    "model_index.json",
    "projection_model/*",
    "scheduler/*",
    "text_encoder/*",
    "tokenizer/*",
    "transformer/*",
    "vae/*",
]


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while True:
            buf = f.read(4 * 1024 * 1024)
            if not buf:
                break
            h.update(buf)
    return h.hexdigest()


def _matches_any(name: str, patterns: list[str]) -> bool:
    return any(fnmatch.fnmatch(name, pat) for pat in patterns)


def _download_blob_resumable(
    model_id: str,
    rfilename: str,
    token: str,
    blobs_dir: Path,
    expected_sha256: str | None,
) -> None:
    url = hf_hub_url(model_id, rfilename)
    meta = get_hf_file_metadata(url=url, token=token)
    etag = meta.etag
    expected_size = meta.size
    if not etag or not expected_size:
        return

    dest = blobs_dir / etag
    if dest.is_file() and dest.stat().st_size == expected_size:
        print(f"[download] cached {rfilename} ({expected_size / 1e6:.1f} MB)", file=sys.stderr, flush=True)
        return

    # Reuse the largest existing `.incomplete` blob for this etag (if any) so interrupted downloads resume cleanly.
    candidates = sorted(
        blobs_dir.glob(f"{etag}*.incomplete"),
        key=lambda p: p.stat().st_size if p.is_file() else -1,
        reverse=True,
    )
    tmp_path = candidates[0] if candidates else (blobs_dir / f"{etag}.resumable.incomplete")

    for attempt in range(1, 13):
        if attempt > 1:
            meta = get_hf_file_metadata(url=url, token=token)

        cur_size = tmp_path.stat().st_size if tmp_path.is_file() else 0
        if cur_size > expected_size:
            tmp_path.unlink(missing_ok=True)
            cur_size = 0

        if cur_size < expected_size:
            loc = meta.location
            host = urllib.parse.urlparse(loc).netloc.lower()
            headers: dict[str, str] = {}
            if host.endswith("huggingface.co"):
                headers["Authorization"] = f"Bearer {token}"
            if cur_size > 0:
                headers["Range"] = f"bytes={cur_size}-"

            print(
                f"[download] {rfilename}: starting at {cur_size / 1e6:.1f} / {expected_size / 1e6:.1f} MB "
                f"(attempt {attempt})",
                file=sys.stderr,
                flush=True,
            )
            t_start = time.time()
            bytes_this_run = 0
            last_report = t_start
            try:
                timeout = httpx.Timeout(connect=30.0, read=90.0, write=30.0, pool=30.0)
                with httpx.Client(timeout=timeout, follow_redirects=True) as client:
                    with client.stream("GET", loc, headers=headers) as resp:
                        if resp.status_code == 200 and cur_size > 0:
                            cur_size = 0
                            mode = "wb"
                        elif resp.status_code in (200, 206):
                            mode = "ab" if cur_size > 0 else "wb"
                        else:
                            resp.raise_for_status()
                            mode = "wb"

                        with tmp_path.open(mode) as fh:
                            for chunk in resp.iter_bytes(chunk_size=1024 * 1024):
                                if not chunk:
                                    continue
                                fh.write(chunk)
                                cur_size += len(chunk)
                                bytes_this_run += len(chunk)
                                now = time.time()
                                if now - last_report >= 8.0 or cur_size >= expected_size:
                                    fh.flush()
                                    speed = (bytes_this_run / 1e6) / max(0.05, now - t_start)
                                    pct = 100.0 * cur_size / expected_size
                                    eta = (expected_size - cur_size) / max(1e4, speed * 1e6)
                                    print(
                                        f"[download] {rfilename}: {cur_size / 1e6:.1f} / {expected_size / 1e6:.1f} MB "
                                        f"({pct:.1f}%, {speed:.2f} MB/s, ETA {int(eta)}s)",
                                        file=sys.stderr,
                                        flush=True,
                                    )
                                    last_report = now
            except Exception as exc:
                print(
                    f"[download] {rfilename}: interrupted at {cur_size / 1e6:.1f} MB ({type(exc).__name__}: {exc}), retrying...",
                    file=sys.stderr,
                    flush=True,
                )
                time.sleep(min(10.0, 1.5 * attempt))
                continue

        if tmp_path.is_file() and tmp_path.stat().st_size == expected_size:
            if expected_sha256:
                print(f"[download] verifying SHA-256 for {rfilename}...", file=sys.stderr, flush=True)
                actual = _sha256_file(tmp_path)
                if actual != expected_sha256:
                    print(
                        f"[download] SHA-256 mismatch on {rfilename} ({actual[:12]} != {expected_sha256[:12]}), restarting fresh",
                        file=sys.stderr,
                        flush=True,
                    )
                    tmp_path.unlink(missing_ok=True)
                    continue
            os.replace(tmp_path, dest)
            print(f"[download] verified {rfilename} -> blobs/{etag[:12]}", file=sys.stderr, flush=True)
            return

    raise RuntimeError(f"Failed to download {rfilename} after 12 resumable attempts")


def ensure_stable_audio_snapshot(model_id: str, token: str, paths: dict[str, str]) -> str:
    hub_cache = Path(os.environ.get("HUGGINGFACE_HUB_CACHE") or (Path(paths["hf_home"]) / "hub"))
    repo_dir = hub_cache / repo_folder_name(repo_id=model_id, repo_type="model")
    blobs_dir = repo_dir / "blobs"
    blobs_dir.mkdir(parents=True, exist_ok=True)

    # Fast path: if already completely cached locally, skip network completely
    try:
        return snapshot_download(
            repo_id=model_id,
            token=token,
            allow_patterns=DIFFUSERS_ALLOW_PATTERNS,
            local_files_only=True,
        )
    except Exception:
        pass

    api = HfApi(token=token)
    info = api.model_info(model_id, files_metadata=True)
    large_files = [
        s
        for s in info.siblings
        if _matches_any(s.rfilename, DIFFUSERS_ALLOW_PATTERNS) and (s.size or 0) >= 10_000_000
    ]
    # Download smallest first (text_encoder -> vae -> transformer) so progress is visible quickly
    large_files.sort(key=lambda s: s.size or 0)
    for s in large_files:
        sha = s.lfs.sha256 if s.lfs and s.lfs.sha256 else None
        _download_blob_resumable(model_id, s.rfilename, token, blobs_dir, sha)

    return snapshot_download(
        repo_id=model_id,
        token=token,
        allow_patterns=DIFFUSERS_ALLOW_PATTERNS,
        max_workers=2,
    )


def slice_and_master_ai_clip(
    audio_mono: np.ndarray,
    target_dur: float,
    hp_hz: float = 48.0,
    lp_hz: float = 3800.0,
    target_rms_db: float = -20.0,
    ceiling: float = 0.52,
    low_shelf_db: float = 0.0,
    fade_tail_ratio: float = 0.42,
    decay_rate: float = 0.0,
) -> np.ndarray:
    x = audio_mono.astype(np.float32)
    x = x - float(np.mean(x))
    pk = float(np.max(np.abs(x)))
    if pk < 1e-6:
        return np.zeros(max(1, int(round(target_dur * SR))), dtype=np.float32)
    x = x / pk

    # Locate the strongest abrupt transient peak with enough tail remaining so AI clips
    # hit cleanly on frame 0 and never truncate against the end of the generated window.
    n = max(1, int(round(target_dur * SR)))
    abs_x = np.abs(x)
    valid_end = max(1, len(x) - int(round(n * 0.85)))
    pk_idx = int(np.argmax(abs_x[:valid_end]))
    pk_val = float(abs_x[pk_idx]) if pk_idx < len(abs_x) else 1.0
    search_lo = max(0, pk_idx - int(0.08 * SR))
    local_hits = np.flatnonzero(abs_x[search_lo : pk_idx + 1] >= max(0.18 * pk_val, 0.12))
    onset = search_lo + int(local_hits[0]) if len(local_hits) else pk_idx
    start = max(0, onset - int(0.002 * SR))

    seg = x[start : start + n]
    if len(seg) < n:
        seg = np.pad(seg, (0, n - len(seg)))

    # Optional exponential tightening so rapid-fire tails clear cleanly before the next shot
    if decay_rate > 0:
        t_env = np.arange(n, dtype=np.float32) / SR
        seg = seg * np.exp(-t_env * float(decay_rate))

    # Pixel Rogue warm, dark-sculpted, anti-fatigue Pedalboard mastering chain
    # Cascaded pre/post LPFs give a smooth 24 dB/oct rolloff so high-frequency fizz never pierces.
    board = Pedalboard(
        [
            HighpassFilter(cutoff_frequency_hz=float(hp_hz)),
            LowpassFilter(cutoff_frequency_hz=float(lp_hz)),
            LowShelfFilter(cutoff_frequency_hz=105.0, gain_db=float(low_shelf_db), q=0.707),
            PeakFilter(cutoff_frequency_hz=260.0, gain_db=2.2, q=0.85),
            PeakFilter(cutoff_frequency_hz=2900.0, gain_db=-3.2, q=1.1),
            Compressor(threshold_db=-18.0, ratio=3.4, attack_ms=3.0, release_ms=48.0),
            LowpassFilter(cutoff_frequency_hz=float(lp_hz)),
            Limiter(threshold_db=-2.0, release_ms=45.0),
        ]
    )
    y = board(seg[np.newaxis, :], SR)[0]

    fi = min(n, max(1, int(0.0006 * SR)))
    y[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)
    fo = min(n, max(1, int(target_dur * fade_tail_ratio * SR)))
    t_fo = np.linspace(0.0, 1.0, fo, dtype=np.float64)
    y[-fo:] *= (np.maximum(0.0, np.cos(t_fo * np.pi * 0.5)) ** 1.5).astype(np.float32)

    # Full-clip RMS leveling matching Pixel Rogue's weapon mix headroom (no ear-blasting!)
    rms = float(np.sqrt(np.mean(y * y)))
    if rms > 1e-7:
        want = 10.0 ** (target_rms_db / 20.0)
        y = y * min(3.5, max(0.2, want / rms))

    knee = ceiling * 0.78
    mag = np.abs(y)
    over = mag > knee
    if np.any(over):
        y[over] = np.sign(y[over]) * (knee + (ceiling - knee) * np.tanh((mag[over] - knee) / (ceiling - knee)))
    return y.astype(np.float32)


def write_wav16(path: Path, pcm: np.ndarray) -> None:
    if not np.all(np.isfinite(pcm)):
        raise ValueError(f"Non-finite audio samples detected before writing {path}")
    path.parent.mkdir(parents=True, exist_ok=True)
    clipped = np.clip(pcm, -0.999, 0.999)
    i16 = np.round(clipped * 32767.0).astype("<i2")
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(i16.tobytes())


def run_batch(items: list[dict], model_id: str = DEFAULT_MODEL_ID) -> list[dict]:
    paths = resolve_paths()
    token = resolve_hf_token()
    if not token:
        raise RuntimeError(
            "未检测到 HF_TOKEN。请先在浏览器访问 https://huggingface.co/stabilityai/stable-audio-open-1.0 "
            "点击 Agree 同意社区商用协议，然后将只读 Token 写入本地 .env.dev-data.local（格式：HF_TOKEN=hf_xxx），"
            "完成后即可直接调用本地 4060 GPU 批量生成。"
        )

    use_cuda = torch.cuda.is_available()
    device = "cuda" if use_cuda else "cpu"
    dtype = torch.float16 if use_cuda else torch.float32

    snapshot_dir = ensure_stable_audio_snapshot(model_id, token, paths)
    print(f"[load] loading StableAudioPipeline ({dtype}) from {snapshot_dir}", file=sys.stderr, flush=True)
    pipe = StableAudioPipeline.from_pretrained(
        snapshot_dir,
        dtype=dtype,
        local_files_only=True,
    )
    if use_cuda:
        free_bytes, total_bytes = torch.cuda.mem_get_info()
        free_gb = free_bytes / 1e9
        if free_gb >= 4.2:
            pipe = pipe.to("cuda")
            print(f"[load] moved pipeline to CUDA (free {free_gb:.2f} / {total_bytes / 1e9:.2f} GB)", file=sys.stderr, flush=True)
        elif hasattr(pipe, "enable_model_cpu_offload"):
            pipe.enable_model_cpu_offload()
            print(f"[load] enabled model CPU offload (free {free_gb:.2f} GB)", file=sys.stderr, flush=True)
        else:
            pipe = pipe.to("cuda")
    else:
        pipe = pipe.to("cpu")
    if hasattr(pipe, "enable_attention_slicing"):
        pipe.enable_attention_slicing()

    written = []
    for item in items:
        cue = str(item.get("cue", "")).strip()
        cid = str(item.get("id", "")).strip()
        prompt = str(item.get("prompt", "")).strip()
        if not cue or not SAFE_ID_RE.match(cue):
            raise ValueError(f"Invalid cue: {cue}")
        if not cid or not SAFE_ID_RE.match(cid):
            raise ValueError(f"Invalid candidate id: {cid}")
        if not prompt:
            raise ValueError(f"Candidate {cue}/{cid} missing prompt")

        neg_prompt = str(item.get("negativePrompt") or "music, melody, speech, vocals, humming, singing, low quality")
        take_count = max(1, min(6, int(item.get("takes", 3))))
        gen_sec = max(1.5, min(8.0, float(item.get("generateSeconds", 2.5))))
        target_dur = max(0.15, min(1.5, float(item.get("duration", 0.65))))
        steps = max(20, min(100, int(item.get("steps", 50))))
        guidance = float(item.get("guidanceScale", 7.0))
        base_seed = int(item.get("seed", 4201))

        out_dir = CANDIDATES_ROOT / cue / cid
        out_dir.mkdir(parents=True, exist_ok=True)
        take_names = []
        max_pk = 0.0
        rms_sq = 0.0

        for idx in range(take_count):
            print(f"[gen] {cue}/{cid} take {idx + 1}/{take_count} (steps={steps}, seed={base_seed + idx * 1009})", file=sys.stderr, flush=True)
            gen = torch.Generator(device=device).manual_seed(base_seed + idx * 1009)
            with torch.inference_mode():
                result = pipe(
                    prompt=prompt,
                    negative_prompt=neg_prompt,
                    num_inference_steps=steps,
                    audio_end_in_s=gen_sec,
                    num_waveforms_per_prompt=1,
                    guidance_scale=guidance,
                    generator=gen,
                )
            wav_tensor = result.audios[0].detach().float().cpu().numpy()
            # Downmix stereo (2, N) -> mono (N,)
            mono = wav_tensor.mean(axis=0) if wav_tensor.ndim == 2 else wav_tensor
            mastered = slice_and_master_ai_clip(
                mono,
                target_dur=target_dur,
                hp_hz=float(item.get("hpHz", 48.0)),
                lp_hz=float(item.get("lpHz", 3800.0)),
                target_rms_db=float(item.get("targetRmsDb", -20.0)),
                ceiling=float(item.get("ceiling", 0.52)),
                low_shelf_db=float(item.get("lowShelfDb", 0.0)),
                fade_tail_ratio=float(item.get("fadeTailRatio", 0.42)),
                decay_rate=float(item.get("decayRate", 0.0)),
            )
            fname = f"take-{idx + 1:02d}.wav"
            write_wav16(out_dir / fname, mastered)
            take_names.append(fname)
            max_pk = max(max_pk, float(np.max(np.abs(mastered))))
            rms_sq += float(np.mean(mastered * mastered))

        avg_rms = float(np.sqrt(rms_sq / max(1, len(take_names))))
        rms_db = float(20.0 * np.log10(avg_rms)) if avg_rms > 1e-7 else -120.0
        meta = {
            "id": cid,
            "cue": cue,
            "title": item.get("title") or cid,
            "description": item.get("description") or prompt,
            "tags": item.get("tags") if isinstance(item.get("tags"), list) else ["StableAudio", "本地4060"],
            "takes": take_names,
            "duration": round(target_dur, 3),
            "peak": round(max_pk, 3),
            "rmsDb": round(rms_db, 1),
            "recipe": {
                "engine": "stable-audio-open-1.0",
                "model": model_id,
                "prompt": prompt,
                "negativePrompt": neg_prompt,
                "steps": steps,
                "guidanceScale": guidance,
                "seed": base_seed,
            },
            "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
        (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        written.append(meta)

    return written


def main() -> None:
    parser = argparse.ArgumentParser(description="Stable Audio Open 1.0 local GPU SFX batch generator")
    parser.add_argument("--spec", help="Path to JSON batch specification")
    parser.add_argument("--spec-stdin", action="store_true", help="Read JSON batch spec from stdin")
    parser.add_argument("--model", default=DEFAULT_MODEL_ID, help="Hugging Face model id")
    args = parser.parse_args()

    if args.spec_stdin:
        raw = json.loads(sys.stdin.read())
    elif args.spec:
        raw = json.loads(Path(args.spec).read_text(encoding="utf-8"))
    else:
        raise SystemExit("Provide --spec <file.json> or --spec-stdin")

    items = raw if isinstance(raw, list) else raw.get("candidates", [])
    written = run_batch(items, model_id=args.model)
    print(json.dumps({"ok": True, "generated": written}, ensure_ascii=False))


if __name__ == "__main__":
    main()
