"""Shared environment & path resolver for Pixel Rogue Python SFX engines.
Never writes caches/models to C: drive; always resolves from `.env.dev-data.local`
or `PIXEL_ROGUE_DATA_ROOT`, and loads optional `HF_TOKEN` without echoing it.
"""
from __future__ import annotations

import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
ENV_LOCAL_PATH = REPO_ROOT / ".env.dev-data.local"
CANDIDATES_ROOT = REPO_ROOT / "assets" / "audio" / "weapons" / "_candidates"


def parse_env_local() -> dict[str, str]:
    values: dict[str, str] = {}
    if not ENV_LOCAL_PATH.is_file():
        return values
    for raw in ENV_LOCAL_PATH.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip().strip('"').strip("'")
        if k:
            values[k] = v
    return values


def resolve_paths() -> dict[str, str]:
    env_file = parse_env_local()
    data_root = os.environ.get("PIXEL_ROGUE_DATA_ROOT") or env_file.get("PIXEL_ROGUE_DATA_ROOT")
    if not data_root:
        raise RuntimeError(
            "PIXEL_ROGUE_DATA_ROOT is not configured. Set it in .env.dev-data.local or environment "
            "(refusing to fall back to C: drive)."
        )
    data_path = Path(data_root)
    hf_home = os.environ.get("HF_HOME") or env_file.get("HF_HOME") or str(data_path / "Cache" / "huggingface")
    cc0_cache = str(data_path / "Cache" / "pixel-rogue" / "cc0-sfx-raw")
    venv_python = str(data_path / "Toolchains" / "pixel-rogue-sfx-venv" / "Scripts" / "python.exe")

    os.environ["HF_HOME"] = hf_home
    os.environ["HUGGINGFACE_HUB_CACHE"] = str(Path(hf_home) / "hub")
    os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

    Path(hf_home).mkdir(parents=True, exist_ok=True)
    Path(cc0_cache).mkdir(parents=True, exist_ok=True)

    return {
        "repo_root": str(REPO_ROOT),
        "data_root": str(data_path),
        "hf_home": hf_home,
        "cc0_cache": cc0_cache,
        "venv_python": venv_python,
        "candidates_root": str(CANDIDATES_ROOT),
    }


def resolve_hf_token() -> str | None:
    env_file = parse_env_local()
    token = (
        os.environ.get("HF_TOKEN")
        or os.environ.get("HUGGING_FACE_HUB_TOKEN")
        or env_file.get("HF_TOKEN")
        or env_file.get("HUGGING_FACE_HUB_TOKEN")
    )
    if token:
        return token.strip()
    return None
