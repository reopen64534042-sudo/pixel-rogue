"""Studio-grade Pedalboard audio layering & game-fusion processor for Pixel Rogue SFX Studio.

Supports:
  1. Layering real CC0 recordings (from `<DATA_ROOT>/Cache/pixel-rogue/cc0-sfx-raw/` or custom WAVs)
  2. Polishing existing candidates under `assets/audio/weapons/_candidates/<cue>/<id>/`
  3. Applying Spotify Pedalboard studio FX chains (EQ, Compressor, Distortion, Reverb,
     PitchShift, subtle Pixel Bitcrush/Resample texture, transparent Limiter, optional VST3)
  4. Writing ready-to-audition candidates straight into `_candidates/<cue>/<id>/`

Usage:
  python scripts/weapon-sfx/pedalboard-fx.py --spec batch.json
  python scripts/weapon-sfx/pedalboard-fx.py --spec-stdin
"""
from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import sys
import wave
from pathlib import Path

import av
import numpy as np
from pedalboard import (
    Bitcrush,
    Compressor,
    Distortion,
    Gain,
    HighShelfFilter,
    HighpassFilter,
    Limiter,
    LowShelfFilter,
    LowpassFilter,
    PeakFilter,
    Pedalboard,
    PitchShift,
    Reverb,
    load_plugin,
)

sys.path.insert(0, str(Path(__file__).resolve().parent))
from env_helper import CANDIDATES_ROOT, REPO_ROOT, resolve_paths

SR = 44100
SAFE_ID_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$")

_RAW_CACHE: dict[str, np.ndarray] = {}


def load_audio_mono(path: Path) -> np.ndarray:
    key = str(path.resolve())
    if key in _RAW_CACHE:
        return _RAW_CACHE[key].copy()
    if not path.is_file():
        raise FileNotFoundError(f"Audio source not found: {path}")

    container = av.open(str(path))
    resampler = av.AudioResampler(format="flt", layout="mono", rate=SR)
    chunks = []
    for frame in container.decode(audio=0):
        for rf in resampler.resample(frame):
            chunks.append(rf.to_ndarray()[0])
    container.close()

    x = np.concatenate(chunks).astype(np.float32) if chunks else np.zeros(1, dtype=np.float32)
    x = x - float(np.mean(x))
    pk = float(np.max(np.abs(x)))
    if pk > 1e-6:
        x = x / pk
    _RAW_CACHE[key] = x
    return x.copy()


def resolve_source_file(spec_file: str, cc0_cache: Path) -> Path:
    # 1. Exact candidate reference: "candidate:<cue>/<id>/<take.wav>"
    if spec_file.startswith("candidate:"):
        rel = spec_file[len("candidate:") :].strip().lstrip("/\\")
        target = (CANDIDATES_ROOT / rel).resolve()
        if not str(target).startswith(str(CANDIDATES_ROOT.resolve())):
            raise ValueError(f"Candidate path escape rejected: {spec_file}")
        return target

    # 2. Direct repo-relative or absolute path if it exists
    p = Path(spec_file)
    if p.is_file():
        return p
    repo_p = REPO_ROOT / spec_file
    if repo_p.is_file():
        return repo_p

    # 3. Lookup by basename suffix inside `<DATA_ROOT>/Cache/pixel-rogue/cc0-sfx-raw/`
    if cc0_cache.is_dir():
        for name in os.listdir(cc0_cache):
            if name == spec_file or name.endswith("__" + spec_file):
                return cc0_cache / name
    raise FileNotFoundError(f"Cannot locate source audio '{spec_file}' in repo or CC0 cache ({cc0_cache})")


def trim_onset(x: np.ndarray, thresh: float = 0.08, pre_ms: float = 2.5) -> np.ndarray:
    hits = np.flatnonzero(np.abs(x) >= thresh)
    if len(hits) == 0:
        return x
    start = max(0, int(hits[0]) - int(pre_ms * SR / 1000.0))
    return x[start:]


def resample_speed(x: np.ndarray, rate: float) -> np.ndarray:
    if abs(rate - 1.0) < 1e-4 or len(x) < 2:
        return x
    new_len = max(1, int(round(len(x) / rate)))
    xp = np.linspace(0, len(x) - 1, new_len, dtype=np.float64)
    return np.interp(xp, np.arange(len(x), dtype=np.float64), x).astype(np.float32)


def build_pedalboard(fx: dict | None) -> Pedalboard:
    if not fx:
        return Pedalboard([])
    plugins = []
    if fx.get("hpHz"):
        plugins.append(HighpassFilter(cutoff_frequency_hz=float(fx["hpHz"])))
    if fx.get("lpHz"):
        plugins.append(LowpassFilter(cutoff_frequency_hz=float(fx["lpHz"])))
    if fx.get("lowShelfDb"):
        plugins.append(
            LowShelfFilter(
                cutoff_frequency_hz=float(fx.get("lowShelfHz", 110.0)),
                gain_db=float(fx["lowShelfDb"]),
                q=float(fx.get("lowShelfQ", 0.707)),
            )
        )
    if fx.get("peakDb"):
        plugins.append(
            PeakFilter(
                cutoff_frequency_hz=float(fx.get("peakHz", 1400.0)),
                gain_db=float(fx["peakDb"]),
                q=float(fx.get("peakQ", 1.1)),
            )
        )
    if fx.get("peak2Db"):
        plugins.append(
            PeakFilter(
                cutoff_frequency_hz=float(fx.get("peak2Hz", 3200.0)),
                gain_db=float(fx["peak2Db"]),
                q=float(fx.get("peak2Q", 1.2)),
            )
        )
    if fx.get("highShelfDb"):
        plugins.append(
            HighShelfFilter(
                cutoff_frequency_hz=float(fx.get("highShelfHz", 4200.0)),
                gain_db=float(fx["highShelfDb"]),
                q=float(fx.get("highShelfQ", 0.707)),
            )
        )
    if fx.get("pitchSemitones"):
        plugins.append(PitchShift(semitones=float(fx["pitchSemitones"])))
    if fx.get("driveDb"):
        plugins.append(Distortion(drive_db=float(fx["driveDb"])))
    if fx.get("compThresholdDb") is not None:
        plugins.append(
            Compressor(
                threshold_db=float(fx["compThresholdDb"]),
                ratio=float(fx.get("compRatio", 3.5)),
                attack_ms=float(fx.get("compAttackMs", 4.0)),
                release_ms=float(fx.get("compReleaseMs", 70.0)),
            )
        )
    if fx.get("bitDepth"):
        plugins.append(Bitcrush(bit_depth=float(fx["bitDepth"])))
    if fx.get("reverbWet"):
        plugins.append(
            Reverb(
                room_size=float(fx.get("reverbRoom", 0.35)),
                damping=float(fx.get("reverbDamping", 0.6)),
                wet_level=float(fx["reverbWet"]),
                dry_level=float(fx.get("reverbDry", 1.0)),
                width=0.6,
            )
        )
    if fx.get("vstPath"):
        vst_p = Path(fx["vstPath"])
        if vst_p.exists():
            vst = load_plugin(str(vst_p))
            for k, v in (fx.get("vstParams") or {}).items():
                if hasattr(vst, k):
                    setattr(vst, k, v)
            plugins.append(vst)
    if fx.get("gainDb"):
        plugins.append(Gain(gain_db=float(fx["gainDb"])))
    if fx.get("limiterDb") is not None:
        plugins.append(
            Limiter(
                threshold_db=float(fx["limiterDb"]),
                release_ms=float(fx.get("limiterReleaseMs", 55.0)),
            )
        )
    return Pedalboard(plugins)


def apply_pixel_downsample_grit(x: np.ndarray, target_rate: float) -> np.ndarray:
    """Subtle lo-fi sample-rate texture (e.g. 22050-32000Hz) to glue photorealistic audio into pixel art."""
    if not target_rate or target_rate >= SR:
        return x
    step = max(1.0, SR / float(target_rate))
    idx = (np.floor(np.arange(len(x)) / step) * step).astype(np.int64)
    idx = np.clip(idx, 0, len(x) - 1)
    return x[idx]


def render_take(take_spec: dict, default_dur: float, master_fx: dict, cc0_cache: Path) -> np.ndarray:
    dur = float(take_spec.get("duration", default_dur))
    n = max(1, int(round(dur * SR)))
    mix = np.zeros(n, dtype=np.float32)

    layers = take_spec.get("layers") or []
    for layer in layers:
        src_path = resolve_source_file(layer["file"], cc0_cache)
        x = load_audio_mono(src_path)
        if layer.get("trim", True):
            x = trim_onset(x, float(layer.get("thresh", 0.08)), float(layer.get("preMs", 2.5)))
        if layer.get("startMs"):
            s0 = int(float(layer["startMs"]) * SR / 1000.0)
            x = x[s0:] if s0 < len(x) else x[-1:]
        if layer.get("rate") and abs(float(layer["rate"]) - 1.0) > 1e-4:
            x = resample_speed(x, float(layer["rate"]))
        if layer.get("fx"):
            board = build_pedalboard(layer["fx"])
            if len(board) > 0:
                x = board(x[np.newaxis, :], SR)[0]
        pk = float(np.max(np.abs(x)))
        if pk > 1e-6:
            x = x / pk
        delay = max(0, int(round(float(layer.get("delayMs", 0.0)) * SR / 1000.0)))
        gain = float(layer.get("gain", 1.0))
        avail = min(len(x), n - delay)
        if avail > 0:
            seg = x[:avail] * gain
            if layer.get("decay"):
                t = np.arange(avail, dtype=np.float32) / SR
                seg = seg * np.exp(-t * float(layer["decay"]))
            mix[delay : delay + avail] += seg

    # Master Pedalboard FX chain
    fx_cfg = {**(master_fx or {}), **(take_spec.get("fx") or {})}
    board = build_pedalboard(fx_cfg)
    if len(board) > 0:
        mix = board(mix[np.newaxis, :], SR)[0]

    # Optional subtle pixel-grit texture blend (keeps realism while fitting 2D pixel aesthetic)
    pixel_hz = fx_cfg.get("pixelGritHz")
    pixel_wet = float(fx_cfg.get("pixelGritWet", 0.0))
    if pixel_hz and pixel_wet > 0:
        grit = apply_pixel_downsample_grit(mix, float(pixel_hz))
        mix = mix * (1.0 - pixel_wet) + grit * pixel_wet

    # Smooth micro fade-in & natural tail fade-out
    fade_in = min(n, max(1, int(0.0006 * SR)))
    mix[:fade_in] *= np.linspace(0.0, 1.0, fade_in, dtype=np.float32)
    tail_ratio = float(fx_cfg.get("fadeTailRatio", 0.34))
    fade_out = min(n, max(1, int(dur * tail_ratio * SR)))
    t_fo = np.linspace(0.0, 1.0, fade_out, dtype=np.float64)
    mix[-fade_out:] *= (np.maximum(0.0, np.cos(t_fo * np.pi * 0.5)) ** 1.4).astype(np.float32)

    # Active RMS leveling + transparent ceiling
    target_rms_db = float(fx_cfg.get("targetRmsDb", -14.0))
    ceiling = min(0.92, max(0.3, float(fx_cfg.get("ceiling", 0.78))))
    win = mix[: max(1, int(n * 0.72))]
    gate = float(np.max(np.abs(win))) * 0.04
    active = win[np.abs(win) >= gate]
    rms = float(np.sqrt(np.mean(active * active))) if len(active) else float(np.sqrt(np.mean(mix * mix)))
    if rms > 1e-7:
        want = 10.0 ** (target_rms_db / 20.0)
        g = min(4.0, max(0.25, want / rms))
        mix = mix * g
    knee = ceiling * 0.72
    mag = np.abs(mix)
    over = mag > knee
    if np.any(over):
        mix[over] = np.sign(mix[over]) * (knee + (ceiling - knee) * np.tanh((mag[over] - knee) / (ceiling - knee)))

    return mix.astype(np.float32)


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


def process_batch(items: list[dict]) -> list[dict]:
    paths = resolve_paths()
    cc0_cache = Path(paths["cc0_cache"])
    results = []

    for item in items:
        cue = str(item.get("cue", "")).strip()
        cid = str(item.get("id", "")).strip()
        if not cue or not SAFE_ID_RE.match(cue):
            raise ValueError(f"Invalid cue: {cue}")
        if not cid or not SAFE_ID_RE.match(cid):
            raise ValueError(f"Invalid candidate id: {cid}")

        default_dur = float(item.get("duration", 0.5))
        master_fx = item.get("fx") or {}
        takes_spec = item.get("takes")
        if not takes_spec:
            # Convenience: polish an existing candidate folder directly
            if item.get("fromCandidate"):
                src_cue, src_id = str(item["fromCandidate"]).split("/", 1)
                src_dir = CANDIDATES_ROOT / src_cue / src_id
                wavs = sorted(f.name for f in src_dir.iterdir() if f.is_file() and f.suffix.lower() == ".wav")
                if not wavs:
                    raise FileNotFoundError(f"No WAV takes in candidate {item['fromCandidate']}")
                takes_spec = [
                    {"layers": [{"file": f"candidate:{src_cue}/{src_id}/{w}", "gain": 1.0, "trim": True}]}
                    for w in wavs
                ]
            elif item.get("layers"):
                takes_spec = [{"layers": item["layers"]}]
            else:
                raise ValueError(f"Candidate {cue}/{cid} requires 'takes', 'layers', or 'fromCandidate'")

        out_dir = CANDIDATES_ROOT / cue / cid
        out_dir.mkdir(parents=True, exist_ok=True)
        take_names = []
        max_pk = 0.0
        rms_sq = 0.0
        max_dur = 0.0

        for idx, tspec in enumerate(takes_spec, 1):
            pcm = render_take(tspec, default_dur, master_fx, cc0_cache)
            fname = f"take-{idx:02d}.wav"
            write_wav16(out_dir / fname, pcm)
            take_names.append(fname)
            max_pk = max(max_pk, float(np.max(np.abs(pcm))))
            rms_sq += float(np.mean(pcm * pcm))
            max_dur = max(max_dur, len(pcm) / SR)

        avg_rms = float(np.sqrt(rms_sq / max(1, len(take_names))))
        rms_db = float(20.0 * np.log10(avg_rms)) if avg_rms > 1e-7 else -120.0
        meta = {
            "id": cid,
            "cue": cue,
            "title": item.get("title") or cid,
            "description": item.get("description") or "",
            "tags": item.get("tags") if isinstance(item.get("tags"), list) else ["Pedalboard"],
            "takes": take_names,
            "duration": round(max_dur, 3),
            "peak": round(max_pk, 3),
            "rmsDb": round(rms_db, 1),
            "recipe": {"engine": "pedalboard", "fx": master_fx, "fromCandidate": item.get("fromCandidate")},
            "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
        (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        results.append(meta)

    return results


def main() -> None:
    parser = argparse.ArgumentParser(description="Pedalboard SFX batch processor")
    parser.add_argument("--spec", help="Path to JSON batch specification")
    parser.add_argument("--spec-stdin", action="store_true", help="Read JSON batch spec from stdin")
    args = parser.parse_args()

    if args.spec_stdin:
        raw = json.loads(sys.stdin.read())
    elif args.spec:
        raw = json.loads(Path(args.spec).read_text(encoding="utf-8"))
    else:
        raise SystemExit("Provide --spec <file.json> or --spec-stdin")

    items = raw if isinstance(raw, list) else raw.get("candidates", [])
    written = process_batch(items)
    print(json.dumps({"ok": True, "generated": written}, ensure_ascii=False))


if __name__ == "__main__":
    main()
