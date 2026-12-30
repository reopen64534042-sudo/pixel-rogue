// Shared SFX Studio backend engine used by both the standalone HTTP web app
// (`scripts/sfx-studio.mjs`) and the local stdio MCP server (`scripts/sfx-mcp.mjs`).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CUE_CATALOG, CUE_NAMES, WEAPON_BY_ID, WEAPON_SCENARIOS, WEAPONS } from "./catalog.mjs";
import {
  decodeWav,
  discoverExternalTakes,
  measurePcm,
  resampleMono,
} from "./wav-pipeline.mjs";
import {
  PRESET_BATCHES,
  STUDIO_SR,
  encodeMonoWav16,
  writeCandidateBatch,
} from "./batch-generator.mjs";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const WEAPON_AUDIO_SRC_DIR = resolve(REPO_ROOT, "assets/audio/weapons");
export const CANDIDATES_ROOT = resolve(WEAPON_AUDIO_SRC_DIR, "_candidates");
export const BANK_WAV_PATH = resolve(REPO_ROOT, "public/assets/audio/weapons/attacks-v1.wav");
export const WEAPON_SOUND_TS_PATH = resolve(REPO_ROOT, "src/game/data/weaponSound.ts");
export const BUILD_SCRIPT_PATH = resolve(REPO_ROOT, "scripts/build-weapon-sfx.mjs");
export const PEDALBOARD_SCRIPT_PATH = resolve(REPO_ROOT, "scripts/weapon-sfx/pedalboard-fx.py");
export const STABLE_AUDIO_SCRIPT_PATH = resolve(REPO_ROOT, "scripts/weapon-sfx/stable-audio-gen.py");
export const ENV_LOCAL_PATH = resolve(REPO_ROOT, ".env.dev-data.local");
export const DOMAIN_MANIFEST_PATH = resolve(REPO_ROOT, "assets/audio/domain/audio-manifest.json");
export const DOMAIN_PUBLIC_DIR = resolve(REPO_ROOT, "public/assets/audio/domain");
export const DOMAIN_SRC_DIR = resolve(REPO_ROOT, "assets/audio/domain");

const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;

function assertValidCue(cue) {
  if (!cue || !Object.prototype.hasOwnProperty.call(CUE_CATALOG, cue)) {
    throw new Error(`Unknown weapon cue: ${cue}`);
  }
}

function assertValidCandidateId(id) {
  if (!id || !SAFE_ID_RE.test(id)) {
    throw new Error(`Invalid candidate id: ${id}`);
  }
}

function naturalCompare(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/** Parse generated `src/game/data/weaponSound.ts` cue offsets so the Studio stays in lockstep with runtime. */
export function parseWeaponSoundIndex() {
  if (!existsSync(WEAPON_SOUND_TS_PATH)) return {};
  const text = readFileSync(WEAPON_SOUND_TS_PATH, "utf8");
  const out = {};
  const re = /^\s*([a-zA-Z0-9_]+):\s*\{\s*normal:\s*([\d.]+),\s*crowd:\s*([\d.]+),\s*fast:\s*([\d.]+),\s*length:\s*([\d.]+),\s*count:\s*(\d+)\s*\}/gm;
  let m;
  while ((m = re.exec(text)) !== null) {
    out[m[1]] = {
      normal: Number(m[2]),
      crowd: Number(m[3]),
      fast: Number(m[4]),
      length: Number(m[5]),
      count: Number(m[6]),
    };
  }
  return out;
}

/** Measure live bank metrics per cue from `public/assets/audio/weapons/attacks-v1.wav`. */
function measureLiveBank(offsets) {
  const stats = {};
  if (!existsSync(BANK_WAV_PATH)) return { exists: false, size: 0, mtimeMs: 0, stats };
  const st = statSync(BANK_WAV_PATH);
  const wav = decodeWav(readFileSync(BANK_WAV_PATH));
  const sr = wav.sampleRate;
  for (const [name, entry] of Object.entries(offsets)) {
    let peak = 0;
    let rmsSqSum = 0;
    for (let i = 0; i < entry.count; i++) {
      const startSec = entry.normal + i * (entry.length + 0.01);
      const s0 = Math.max(0, Math.round(startSec * sr));
      const len = Math.min(wav.samples.length - s0, Math.round(entry.length * sr));
      if (len <= 0) continue;
      const m = measurePcm(wav.samples.subarray(s0, s0 + len), sr);
      peak = Math.max(peak, m.peak);
      rmsSqSum += m.rms * m.rms;
    }
    const avgRms = Math.sqrt(rmsSqSum / Math.max(1, entry.count));
    stats[name] = {
      peak: Number(peak.toFixed(3)),
      rmsDb: Number((avgRms > 1e-7 ? 20 * Math.log10(avgRms) : -120).toFixed(1)),
    };
  }
  return { exists: true, size: st.size, mtimeMs: Math.round(st.mtimeMs), sr, stats };
}

/** Scan `assets/audio/weapons/_candidates/<cue>/<candidateId>/`. */
export function scanCandidates(filterWeapon = null, filterCue = null) {
  const byCue = {};
  if (!existsSync(CANDIDATES_ROOT)) return byCue;

  const cueDirs = readdirSync(CANDIDATES_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && Object.prototype.hasOwnProperty.call(CUE_CATALOG, d.name))
    .map((d) => d.name)
    .sort(naturalCompare);

  for (const cue of cueDirs) {
    if (filterCue && cue !== filterCue) continue;
    if (filterWeapon && CUE_CATALOG[cue].group !== filterWeapon) continue;

    const cueDir = join(CANDIDATES_ROOT, cue);
    const idDirs = readdirSync(cueDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && SAFE_ID_RE.test(d.name))
      .map((d) => d.name)
      .sort(naturalCompare);

    const list = [];
    for (const id of idDirs) {
      const candDir = join(cueDir, id);
      const takes = readdirSync(candDir, { withFileTypes: true })
        .filter((f) => f.isFile() && extname(f.name).toLowerCase() === ".wav")
        .map((f) => f.name)
        .sort(naturalCompare);
      if (takes.length === 0) continue;

      let meta = {};
      const metaPath = join(candDir, "meta.json");
      if (existsSync(metaPath)) {
        try {
          meta = JSON.parse(readFileSync(metaPath, "utf8"));
        } catch {
          meta = {};
        }
      }

      // Compute fresh metrics if meta.json is absent (e.g. raw WAV dropped by Agent or user)
      let duration = meta.duration;
      let peak = meta.peak;
      let rmsDb = meta.rmsDb;
      let newestMtime = 0;
      for (const t of takes) {
        const ts = statSync(join(candDir, t)).mtimeMs;
        if (ts > newestMtime) newestMtime = ts;
      }
      if (duration === undefined || peak === undefined || rmsDb === undefined) {
        let maxPeak = 0;
        let maxDur = 0;
        let rmsSq = 0;
        for (const t of takes) {
          const decoded = decodeWav(readFileSync(join(candDir, t)));
          const m = measurePcm(decoded.samples, decoded.sampleRate);
          maxPeak = Math.max(maxPeak, m.peak);
          maxDur = Math.max(maxDur, m.duration);
          rmsSq += m.rms * m.rms;
        }
        const avgRms = Math.sqrt(rmsSq / takes.length);
        duration = Number(maxDur.toFixed(3));
        peak = Number(maxPeak.toFixed(3));
        rmsDb = Number((avgRms > 1e-7 ? 20 * Math.log10(avgRms) : -120).toFixed(1));
      }

      list.push({
        id,
        cue,
        title: meta.title || id,
        description: meta.description || "",
        tags: Array.isArray(meta.tags) ? meta.tags : [],
        takes,
        duration,
        peak,
        rmsDb,
        recipe: meta.recipe || null,
        createdAt: meta.createdAt || new Date(newestMtime).toISOString(),
        mtimeMs: Math.round(newestMtime),
      });
    }
    if (list.length > 0) byCue[cue] = list;
  }
  return byCue;
}

function listDomainClips() {
  if (!existsSync(DOMAIN_MANIFEST_PATH)) return [];
  try {
    const manifest = JSON.parse(readFileSync(DOMAIN_MANIFEST_PATH, "utf8"));
    return (manifest.clips || []).map((c) => {
      const oggName = c.file.replace(/\.wav$/i, ".ogg");
      const hasOgg = existsSync(join(DOMAIN_PUBLIC_DIR, oggName));
      const hasWav = existsSync(join(DOMAIN_SRC_DIR, c.file));
      return {
        id: c.id,
        file: oggName,
        wavFile: c.file,
        duration: c.duration,
        loop: !!c.loop,
        available: hasOgg || hasWav,
        url: hasOgg ? `/media/domain/${encodeURIComponent(oggName)}` : `/media/domain-src/${encodeURIComponent(c.file)}`,
      };
    });
  } catch {
    return [];
  }
}

export function getStudioState() {
  const offsets = parseWeaponSoundIndex();
  const bank = measureLiveBank(offsets);
  const candidatesByCue = scanCandidates();
  const domainClips = listDomainClips();

  const cues = {};
  for (const name of CUE_NAMES) {
    const meta = CUE_CATALOG[name];
    const ext = discoverExternalTakes(WEAPON_AUDIO_SRC_DIR, name, meta.group);
    const live = offsets[name] || {
      normal: 0,
      crowd: 0,
      fast: 0,
      length: meta.length,
      count: meta.count,
    };
    const st = bank.stats[name] || { peak: 0, rmsDb: -120 };
    cues[name] = {
      name,
      group: meta.group,
      label: meta.label,
      loop: meta.loop,
      layered: meta.layered,
      source: ext.normal.length > 0 ? "wav" : "synth",
      overrideFiles: ext.normal.map((f) => relative(REPO_ROOT, f).replace(/\\/g, "/")),
      live: {
        ...live,
        peak: st.peak,
        rmsDb: st.rmsDb,
      },
      candidates: candidatesByCue[name] || [],
    };
  }

  const weapons = WEAPONS.map((w) => {
    const weaponCues = CUE_NAMES.filter((n) => CUE_CATALOG[n].group === w.id);
    const wavCount = weaponCues.filter((n) => cues[n].source === "wav").length;
    const candidateCount = weaponCues.reduce((sum, n) => sum + cues[n].candidates.length, 0);
    return {
      ...w,
      cues: weaponCues,
      wavCount,
      candidateCount,
      scenarios: WEAPON_SCENARIOS[w.id] || [],
      hasPresets: Boolean(PRESET_BATCHES[w.id]?.length),
    };
  });

  const revisionHash = createHash("sha1")
    .update(
      JSON.stringify({
        bankMtime: bank.mtimeMs,
        bankSize: bank.size,
        overrides: Object.fromEntries(CUE_NAMES.map((n) => [n, cues[n].overrideFiles])),
        candidates: Object.fromEntries(
          Object.entries(candidatesByCue).map(([k, list]) => [
            k,
            list.map((c) => [c.id, c.mtimeMs, c.takes.length]),
          ]),
        ),
      }),
    )
    .digest("hex")
    .slice(0, 12);

  return {
    revision: revisionHash,
    bank: {
      exists: bank.exists,
      size: bank.size,
      mtimeMs: bank.mtimeMs,
      url: `/media/attacks-v1.wav?v=${bank.mtimeMs}`,
    },
    weapons,
    cues,
    domainClips,
  };
}

export function rebuildBank() {
  const output = execFileSync(process.execPath, [BUILD_SCRIPT_PATH], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  return { ok: true, output: output.trim() };
}

export function generatePresetBatch({ weapon = null, cue = null } = {}) {
  let items = [];
  if (cue) {
    assertValidCue(cue);
    const grp = CUE_CATALOG[cue].group;
    items = (PRESET_BATCHES[grp] || []).filter((it) => it.cue === cue);
  } else if (weapon) {
    if (!WEAPON_BY_ID[weapon]) throw new Error(`Unknown weapon: ${weapon}`);
    items = PRESET_BATCHES[weapon] || [];
  } else {
    items = Object.values(PRESET_BATCHES).flat();
  }
  if (items.length === 0) {
    return { ok: true, generated: [], message: "该槽位暂无预设模板，可通过自定义参数配方或 Agent 批量生成。" };
  }
  const written = writeCandidateBatch(CANDIDATES_ROOT, items);
  return { ok: true, generated: written };
}

export function generateCustomBatch(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Custom batch requires a non-empty array of candidate specs");
  }
  for (const it of items) {
    assertValidCue(it.cue);
    assertValidCandidateId(it.id);
  }
  const written = writeCandidateBatch(CANDIDATES_ROOT, items);
  return { ok: true, generated: written };
}

/** Import an uploaded raw WAV buffer directly into `_candidates/<cue>/<id>/take-01.wav`. */
export function importCandidateWav({ cue, id, title, description, wavBuffer }) {
  assertValidCue(cue);
  assertValidCandidateId(id);
  const decoded = decodeWav(wavBuffer);
  const mono = resampleMono(decoded.samples, decoded.sampleRate, STUDIO_SR);
  const m = measurePcm(mono, STUDIO_SR);
  const dir = resolve(CANDIDATES_ROOT, cue, id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, "take-01.wav"), encodeMonoWav16(mono, STUDIO_SR));
  const meta = {
    id,
    cue,
    title: title || id,
    description: description || "本地导入的外部 WAV 候选",
    tags: ["外部导入"],
    takes: ["take-01.wav"],
    duration: Number(m.duration.toFixed(3)),
    peak: Number(m.peak.toFixed(3)),
    rmsDb: Number(m.rmsDb.toFixed(1)),
    recipe: null,
    createdAt: new Date().toISOString(),
  };
  writeFileSync(resolve(dir, "meta.json"), JSON.stringify(meta, null, 2));
  return { ok: true, candidate: meta };
}

function clearFormalCueOverrides(cue) {
  const group = CUE_CATALOG[cue].group;
  const escaped = cue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const exactRe = new RegExp(`^${escaped}(?:--(crowd|fast))?(?:[-_]\\d+)?\\.wav$`, "i");
  const dirs = [resolve(WEAPON_AUDIO_SRC_DIR, group), WEAPON_AUDIO_SRC_DIR];
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile() && exactRe.test(entry.name)) {
        unlinkSync(join(dir, entry.name));
      }
    }
  }
}

/**
 * Promote one or more candidate sets into `assets/audio/weapons/<group>/<cue>-01..0N.wav`
 * and rebuild `public/assets/audio/weapons/attacks-v1.wav` + `src/game/data/weaponSound.ts`.
 */
export function adoptCandidates(selections) {
  if (!Array.isArray(selections) || selections.length === 0) {
    throw new Error("selections must be a non-empty array of { cue, candidateId }");
  }
  const promoted = [];
  for (const sel of selections) {
    const { cue, candidateId } = sel || {};
    assertValidCue(cue);
    assertValidCandidateId(candidateId);

    const candDir = resolve(CANDIDATES_ROOT, cue, candidateId);
    if (!existsSync(candDir)) {
      throw new Error(`Candidate not found: ${cue}/${candidateId}`);
    }
    const takes = readdirSync(candDir, { withFileTypes: true })
      .filter((f) => f.isFile() && extname(f.name).toLowerCase() === ".wav")
      .map((f) => f.name)
      .sort(naturalCompare);
    if (takes.length === 0) {
      throw new Error(`Candidate has no WAV takes: ${cue}/${candidateId}`);
    }

    clearFormalCueOverrides(cue);
    const targetDir = resolve(WEAPON_AUDIO_SRC_DIR, CUE_CATALOG[cue].group);
    mkdirSync(targetDir, { recursive: true });
    const copied = [];
    for (let i = 0; i < takes.length; i++) {
      const dstName = `${cue}-${String(i + 1).padStart(2, "0")}.wav`;
      const dstPath = join(targetDir, dstName);
      copyFileSync(join(candDir, takes[i]), dstPath);
      copied.push(relative(REPO_ROOT, dstPath).replace(/\\/g, "/"));
    }
    promoted.push({ cue, candidateId, files: copied });
  }

  const build = rebuildBank();
  return { ok: true, promoted, buildOutput: build.output };
}

export function revertCueToSynth(cue) {
  assertValidCue(cue);
  clearFormalCueOverrides(cue);
  const build = rebuildBank();
  return { ok: true, cue, buildOutput: build.output };
}

export function deleteCandidate(cue, candidateId) {
  assertValidCue(cue);
  assertValidCandidateId(candidateId);
  const candDir = resolve(CANDIDATES_ROOT, cue, candidateId);
  const rel = relative(CANDIDATES_ROOT, candDir);
  if (!rel || rel.startsWith("..") || rel.includes("..")) {
    throw new Error("Path escape rejected");
  }
  if (existsSync(candDir)) {
    rmSync(candDir, { recursive: true, force: true });
  }
  return { ok: true, cue, candidateId };
}

export function resolveCandidateAudioPath(cue, candidateId, fileName) {
  assertValidCue(cue);
  assertValidCandidateId(candidateId);
  if (!/^[a-zA-Z0-9._-]+\.wav$/i.test(fileName)) {
    throw new Error("Invalid take filename");
  }
  const full = resolve(CANDIDATES_ROOT, cue, candidateId, fileName);
  const rel = relative(CANDIDATES_ROOT, full);
  if (!rel || rel.startsWith("..")) throw new Error("Path escape rejected");
  return full;
}

function readLocalDevEnv() {
  const out = {};
  if (!existsSync(ENV_LOCAL_PATH)) return out;
  for (const raw of readFileSync(ENV_LOCAL_PATH, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const eq = line.indexOf("=");
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (k) out[k] = v;
  }
  return out;
}

function getBgmSearchDirs() {
  const dirs = [resolve(REPO_ROOT, "public/assets/audio/bgm")];
  const localEnv = readLocalDevEnv();
  const dataRoot = process.env.PIXEL_ROGUE_DATA_ROOT || localEnv.PIXEL_ROGUE_DATA_ROOT || "";
  if (dataRoot) {
    dirs.push(resolve(dataRoot, "Archives/pixel-rogue/bgm/route-b-master"));
  }
  return dirs.filter((d) => existsSync(d));
}

export function listBgmAuditionTracks() {
  for (const dir of getBgmSearchDirs()) {
    const manifestPath = join(dir, "manifest.json");
    if (existsSync(manifestPath)) {
      try {
        const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
        const tracks = (manifest.tracks || [])
          .filter((t) => t && t.file && existsSync(join(dir, t.file)))
          .map((t) => ({
            ...t,
            url: `/media/bgm/${encodeURIComponent(t.file)}`,
          }));
        if (tracks.length > 0) return tracks;
      } catch {
        // fall through to raw directory scan
      }
    }
    const files = readdirSync(dir, { withFileTypes: true })
      .filter((f) => f.isFile() && /\.(mp3|ogg|wav)$/i.test(f.name))
      .map((f) => f.name)
      .sort(naturalCompare);
    if (files.length > 0) {
      return files.map((file) => ({
        id: file.replace(/\.(mp3|ogg|wav)$/i, ""),
        scene: file.replace(/\.(mp3|ogg|wav)$/i, ""),
        label: file.replace(/\.(mp3|ogg|wav)$/i, ""),
        file,
        defaultVol: 0.65,
        url: `/media/bgm/${encodeURIComponent(file)}`,
      }));
    }
  }
  return [];
}

export function resolveBgmAuditionPath(fileName) {
  if (!/^[a-zA-Z0-9._-]+\.(mp3|ogg|wav)$/i.test(fileName)) {
    throw new Error("Invalid BGM filename");
  }
  for (const dir of getBgmSearchDirs()) {
    const full = resolve(dir, fileName);
    const rel = relative(dir, full);
    if (rel && !rel.startsWith("..") && !rel.includes("..") && existsSync(full)) {
      return full;
    }
  }
  throw new Error(`BGM file not found: ${fileName}`);
}

function resolveSfxPythonRuntime() {
  const localEnv = readLocalDevEnv();
  const dataRoot = process.env.PIXEL_ROGUE_DATA_ROOT || localEnv.PIXEL_ROGUE_DATA_ROOT || "";
  const hfHome = process.env.HF_HOME || localEnv.HF_HOME || (dataRoot ? resolve(dataRoot, "Cache/huggingface") : "");
  const venvPython = dataRoot
    ? resolve(
        dataRoot,
        process.platform === "win32"
          ? "Toolchains/pixel-rogue-sfx-venv/Scripts/python.exe"
          : "Toolchains/pixel-rogue-sfx-venv/bin/python",
      )
    : "";
  const pythonExe = venvPython && existsSync(venvPython) ? venvPython : "python";
  const childEnv = {
    ...process.env,
    ...(dataRoot ? { PIXEL_ROGUE_DATA_ROOT: dataRoot } : {}),
    ...(hfHome ? { HF_HOME: hfHome, HUGGINGFACE_HUB_CACHE: resolve(hfHome, "hub") } : {}),
    HF_HUB_DISABLE_XET: process.env.HF_HUB_DISABLE_XET || "1",
    PYTHONIOENCODING: "utf-8",
  };
  return { pythonExe, usingVenv: pythonExe === venvPython, dataRoot, hfHome, childEnv };
}

export function getSfxEnvStatus() {
  const rt = resolveSfxPythonRuntime();
  const probe = `
import json, os, sys, importlib.util as u
sys.path.insert(0, ${JSON.stringify(resolve(REPO_ROOT, "scripts/weapon-sfx"))})
from env_helper import resolve_hf_token, resolve_paths
pkgs = ["torch", "pedalboard", "soundfile", "diffusers", "accelerate", "einops", "torchsde", "huggingface_hub", "sentencepiece", "av", "scipy", "numpy"]
avail = {p: bool(u.find_spec(p)) for p in pkgs}
gpu = None
cuda = False
if avail["torch"]:
    import torch
    cuda = bool(torch.cuda.is_available())
    if cuda:
        gpu = torch.cuda.get_device_name(0)
paths = resolve_paths()
cc0_files = len(os.listdir(paths["cc0_cache"])) if os.path.isdir(paths["cc0_cache"]) else 0
print(json.dumps({
    "python": sys.executable,
    "cuda": cuda,
    "gpu": gpu,
    "packages": avail,
    "hfTokenConfigured": bool(resolve_hf_token()),
    "hfHome": paths["hf_home"],
    "cc0CacheDir": paths["cc0_cache"],
    "cc0CachedFiles": cc0_files,
}, ensure_ascii=False))
`;
  const raw = execFileSync(rt.pythonExe, ["-c", probe], {
    cwd: REPO_ROOT,
    env: rt.childEnv,
    encoding: "utf8",
  });
  return { ok: true, usingVenv: rt.usingVenv, ...JSON.parse(raw.trim()) };
}

export function runPedalboardBatch(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Pedalboard batch requires a non-empty array of candidate specs");
  }
  for (const it of items) {
    assertValidCue(it.cue);
    assertValidCandidateId(it.id);
  }
  const rt = resolveSfxPythonRuntime();
  const raw = execFileSync(rt.pythonExe, [PEDALBOARD_SCRIPT_PATH, "--spec-stdin"], {
    cwd: REPO_ROOT,
    env: rt.childEnv,
    input: JSON.stringify({ candidates: items }),
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(raw.trim());
}

export function runStableAudioBatch(items, modelId = "stabilityai/stable-audio-open-1.0") {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Stable Audio batch requires a non-empty array of candidate specs");
  }
  for (const it of items) {
    assertValidCue(it.cue);
    assertValidCandidateId(it.id);
  }
  const rt = resolveSfxPythonRuntime();
  const raw = execFileSync(
    rt.pythonExe,
    [STABLE_AUDIO_SCRIPT_PATH, "--spec-stdin", "--model", String(modelId)],
    {
      cwd: REPO_ROOT,
      env: rt.childEnv,
      input: JSON.stringify({ candidates: items }),
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  return JSON.parse(raw.trim());
}
