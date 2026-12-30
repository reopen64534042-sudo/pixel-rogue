// Parameterized batch SFX candidate generator for the Agent <-> SFX Studio workflow.
// Agents can either:
//   1. Generate curated preset batches for a weapon/cue (`--weapon missile`, `--cue blast`)
//   2. Supply a declarative JSON spec (`--spec <path.json>`) to batch-generate unlimited
//      tailored variations that immediately hot-appear in the SFX Studio webpage.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createBiquad, measurePcm } from "./wav-pipeline.mjs";
import { synthesizeOrdnanceRecipe } from "./ordnance-synth.mjs";

export const STUDIO_SR = 44100;

function smoothstep(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x * x * (3 - 2 * x);
}

export function encodeMonoWav16(pcm, sr = STUDIO_SR) {
  const dataBytes = pcm.length * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < pcm.length; i++) {
    const clamped = Math.max(-0.999, Math.min(0.999, pcm[i]));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return buf;
}

/**
 * General-purpose impact/explosion/weapon synthesizer driven by a readable parameter recipe.
 * Designed so an Agent can rapidly iterate acoustic feel (punch, sub weight, crack, bloom delay,
 * metallic resonance, electric arc, debris texture, tightness) in batches.
 */
export function synthesizeImpactRecipe(recipe, takeIndex = 0, sr = STUDIO_SR) {
  const { PI, exp, sin, tanh, max, min, round } = Math;
  const tau = 2 * PI;

  const duration = max(0.08, min(1.2, Number(recipe.duration ?? 0.44)));
  const nTotal = round(duration * sr);
  const out = new Float32Array(nTotal);

  let state = (Number(recipe.seed ?? 731921) + takeIndex * 65537) | 0;
  const seedKey = String(recipe.id ?? "candidate");
  for (const ch of seedKey) state = Math.imul(state ^ ch.charCodeAt(0), 16777619);
  function rand() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }
  const noise = () => rand() * 2 - 1;
  const jitter = (amt = 0.04) => 1 + amt * noise();
  const biquad = (kind, freq, q = 0.7071, db = 0) => createBiquad(sr, kind, freq, q, db);

  // Subtle deterministic pitch & timing variation across takes for natural round-robin feel
  const takePitch = 1 + (takeIndex - 1) * Number(recipe.takeSpread ?? 0.042);

  function addLayer(at, len, level, attack, decay, gen, release = 0.25) {
    if (!level || len <= 0) return;
    const t0 = round(at * sr);
    const n = round(len * sr);
    const nA = max(1, round(attack * sr));
    const nR = max(1, round(release * n));
    const slope = exp(-decay / max(1, n));
    let g = level;
    for (let j = 0; j < n && t0 + j < nTotal; j++) {
      const env = g * smoothstep(j / nA) * smoothstep((n - j) / nR);
      if (t0 + j >= 0) out[t0 + j] += gen(j / sr, j / n, j) * env;
      g *= slope;
    }
  }

  function combSnap(at, len, delayMs, feedback, level, hpHz, lpHz, decay, exciteDur) {
    const dSamples = max(5, round((delayMs * jitter(0.025) * sr) / 1000));
    const buf = new Float32Array(dSamples);
    let idx = 0;
    let damp = 0;
    const hp = biquad("hp", hpHz, 0.707);
    const lp = biquad("lp", lpHz, 0.8);
    addLayer(
      at,
      len,
      level,
      0.00035,
      decay,
      (s) => {
        const exc = s < exciteDur ? lp(hp(noise())) * (1 - s / exciteDur) : 0;
        const delayed = buf[idx];
        damp = 0.62 * delayed + 0.38 * damp;
        const v = exc + feedback * damp;
        buf[idx] = v;
        idx = (idx + 1) % dSamples;
        return v;
      },
      0.24,
    );
  }

  function sweepNoise(at, len, fStart, fEnd, level, attack, decay, q = 0.9, grit = 0.35, release = 0.3) {
    const a = fStart * jitter(0.05) * takePitch;
    const b = fEnd * jitter(0.05) * takePitch;
    const bp = biquad("bp", a, q);
    const lp = biquad("lp", min(14000, max(800, a * 2.3)), 0.75);
    const mod = biquad("bp", 48 * jitter(0.35), 0.85);
    const ratio = Math.log(max(30, b) / max(30, a));
    addLayer(
      at,
      len,
      level,
      attack,
      decay,
      (_s, p, j) => {
        if ((j & 31) === 0) {
          const hz = a * exp(ratio * p);
          bp.set(hz, q);
          lp.set(min(14000, max(650, hz * 2.2)), 0.75);
        }
        const raw = lp(bp(noise()));
        return tanh(raw * (1.15 + grit * 1.5)) * (1 + grit * 0.45 * tanh(mod(noise())));
      },
      release,
    );
  }

  // Layer 1: 0ms Impact Transient / Armor Crack
  const crackGain = Number(recipe.crackGain ?? 0.45);
  if (crackGain > 0) {
    const combMs = Number(recipe.combMs ?? 0.75) / takePitch;
    const combFb = Number(recipe.combFeedback ?? 0.62);
    const crackFreq = Number(recipe.crackFreq ?? 2600);
    const crackDur = Number(recipe.crackDur ?? 0.045);
    combSnap(0, crackDur, combMs, combFb, crackGain, max(450, crackFreq * 0.35), min(9500, crackFreq * 2.4), 7.2, min(0.012, crackDur * 0.25));
    sweepNoise(0, crackDur * 0.9, crackFreq, crackFreq * 0.3, crackGain * 0.85, 0.00035, 6.4, 0.9, 0.45, 0.24);
  }

  // Layer 2: Physical Sub / Body Pitch-Drop Punch
  const subGain = Number(recipe.subGain ?? 0.6);
  if (subGain > 0) {
    const subStart = Number(recipe.subStartHz ?? 195) * takePitch * jitter(0.025);
    const subEnd = Number(recipe.subEndHz ?? 46) * jitter(0.025);
    const subDur = Number(recipe.subDur ?? 0.21);
    const subDrop = Number(recipe.subDropRate ?? 24);
    const subDecay = Number(recipe.subDecay ?? 3.2);
    const subDrive = Number(recipe.subDrive ?? 1.75);
    const subHarm2 = Number(recipe.subHarm2 ?? 0.34);
    const subAt = Number(recipe.subAt ?? 0.001);
    let ph = 0;
    addLayer(
      subAt,
      subDur,
      subGain,
      0.0006,
      subDecay,
      (s) => {
        const hz = subEnd + (subStart - subEnd) * exp(-s * subDrop);
        ph += (tau * hz) / sr;
        const wave = sin(ph) + subHarm2 * sin(2 * ph + 0.35) + subHarm2 * 0.42 * sin(3 * ph + 0.8);
        return tanh(wave * subDrive);
      },
      0.22,
    );
  }

  // Layer 3: Warhead Bloom / Fireball Air Pressure Wave
  const bloomGain = Number(recipe.bloomGain ?? 0.45);
  if (bloomGain > 0) {
    const bloomAt = Number(recipe.bloomDelayMs ?? 10) / 1000;
    const bloomDur = Number(recipe.bloomDur ?? max(0.12, duration - bloomAt - 0.02));
    const bloomStartHz = Number(recipe.bloomStartHz ?? 560);
    const bloomEndHz = Number(recipe.bloomEndHz ?? 95);
    const bloomDecay = Number(recipe.bloomDecay ?? 3.1);
    const bloomGrit = Number(recipe.bloomGrit ?? 0.42);
    sweepNoise(bloomAt, bloomDur, bloomStartHz, bloomEndHz, bloomGain, 0.0035, bloomDecay, 0.78, bloomGrit, 0.36);
    sweepNoise(bloomAt + 0.003, bloomDur * 0.72, bloomStartHz * 2.5, bloomEndHz * 2.7, bloomGain * 0.65, 0.0025, bloomDecay + 0.7, 1.0, bloomGrit * 0.85, 0.3);
    const rumbleGain = Number(recipe.rumbleGain ?? 0.3);
    if (rumbleGain > 0) {
      sweepNoise(bloomAt + 0.012, min(duration - bloomAt, bloomDur * 1.15), 165, 55, rumbleGain, 0.012, max(2.2, bloomDecay - 0.3), 0.82, 0.3, 0.42);
    }
  }

  // Layer 4: High-Voltage Arc / Sci-Fi Plasma / Metallic Ring
  const arcGain = Number(recipe.arcGain ?? 0);
  if (arcGain > 0) {
    const arcAt = Number(recipe.arcAt ?? 0.001);
    const arcDur = Number(recipe.arcDur ?? 0.17);
    const arcStartHz = Number(recipe.arcStartHz ?? 2200) * takePitch;
    const arcEndHz = Number(recipe.arcEndHz ?? 420) * takePitch;
    const arcDrop = Number(recipe.arcDropRate ?? 32);
    const arcDecay = Number(recipe.arcDecay ?? 4.5);
    const arcCombMs = Number(recipe.arcCombMs ?? 1.45) / takePitch;
    combSnap(arcAt, arcDur * 0.65, arcCombMs, Number(recipe.arcCombFb ?? 0.82), arcGain * 0.9, 850, 6600, 5.2, 0.011);
    let ph = rand() * tau;
    const zapBp = biquad("bp", Number(recipe.arcFilterHz ?? 1700), Number(recipe.arcQ ?? 1.4));
    addLayer(
      arcAt,
      arcDur,
      arcGain,
      0.0005,
      arcDecay,
      (s) => {
        const hz = arcEndHz + (arcStartHz - arcEndHz) * exp(-s * arcDrop);
        ph += (tau * hz) / sr;
        const raw = sin(ph) + 0.58 * sin(2.03 * ph) + 0.36 * sin(3.97 * ph) + 0.28 * noise();
        return tanh(zapBp(raw) * 1.75);
      },
      0.28,
    );
  }

  // Layer 5: Metallic / Ceramic Ring Modes (for armor-pierce, metal ping, blades)
  const metalGain = Number(recipe.metalGain ?? 0);
  if (metalGain > 0) {
    const baseHz = Number(recipe.metalFreq ?? 720) * takePitch * jitter(0.03);
    const modes = Array.isArray(recipe.metalModes) ? recipe.metalModes : [1, 1.58, 2.41, 3.36];
    const metalDur = Number(recipe.metalDur ?? 0.16);
    for (const [idx, ratio] of modes.entries()) {
      const hz = baseHz * ratio;
      if (hz > 7500) continue;
      const p0 = rand() * tau;
      addLayer(
        0.001 + idx * 0.0015,
        metalDur / (1 + idx * 0.28),
        metalGain / (1 + idx * 0.6),
        0.0006,
        5.4 + idx * 0.8,
        (s) => sin(tau * hz * s + p0 + 0.2 * sin(tau * hz * 1.9 * s)),
        0.3,
      );
    }
  }

  // Layer 6: Shrapnel / Debris / Electrostatic Sparks
  const debrisCount = Math.max(0, Math.round(Number(recipe.debrisCount ?? 8)));
  const debrisGain = Number(recipe.debrisGain ?? 0.22);
  if (debrisCount > 0 && debrisGain > 0) {
    const debrisAt = Number(recipe.debrisAt ?? 0.016);
    const debrisSpan = Number(recipe.debrisSpan ?? max(0.06, duration * 0.52));
    const fLo = Number(recipe.debrisLoHz ?? 1400);
    const fHi = Number(recipe.debrisHiHz ?? 4800);
    const width = Number(recipe.debrisWidth ?? 0.02);
    for (let k = 0; k < debrisCount; k++) {
      const frac = (k + rand() * 0.75) / debrisCount;
      const hz = fLo + (fHi - fLo) * rand();
      const bp = biquad("bp", hz, 1.8 + rand() * 2.2);
      addLayer(
        debrisAt + frac * debrisSpan,
        width * (0.65 + 0.7 * rand()),
        debrisGain * (1 - 0.55 * frac) * (0.72 + 0.55 * rand()),
        0.0005,
        5.5,
        () => tanh(bp(noise()) * 1.9),
        0.3,
      );
    }
  }

  // Mastering chain
  const hp = biquad("hp", Number(recipe.hpHz ?? 36), 0.707);
  const warm = biquad("peak", Number(recipe.warmFreq ?? 110), 0.9, Number(recipe.warmDb ?? 2.2));
  const deHarsh = biquad("peak", 3300, 1.3, Number(recipe.deHarshDb ?? -2.2));
  const lp = biquad("lp", Number(recipe.lpHz ?? 6800), 0.707);
  const drive = Number(recipe.masterDrive ?? 1.5);
  const ceiling = min(0.88, max(0.25, Number(recipe.masterCeiling ?? 0.72)));
  const fadeIn = max(1, round(0.00045 * sr));
  const fadeOut = max(1, round(0.014 * sr));

  for (let j = 0; j < nTotal; j++) {
    let x = lp(deHarsh(warm(hp(out[j]))));
    x = ceiling * tanh(drive * x);
    x *= smoothstep(j / fadeIn) * smoothstep((nTotal - 1 - j) / fadeOut);
    out[j] = x;
  }

  return out;
}

/** Built-in starter batch presets so a single click or Agent command produces distinct styles immediately. */
export const PRESET_BATCHES = {
  missile: [
    // --- Main Missile Blast (5 GTAOL heavy RPG / ordnance styles) ---
    {
      cue: "blast",
      id: "01-gta-rpg",
      title: "GTAOL · RPG 火箭筒直击",
      tags: ["经典大爆", "超压震撼", "洛圣都回响"],
      description: "仿 GTAOL RPG-7 直击大爆：瞬发炸药裂爆 + 深沉超压冲击波 + 滚烫火球翻涌与街头空旷回响，最经典的主导弹压轴手感",
      takes: 3,
      recipe: {
        engine: "ordnance",
        duration: 0.54,
        detDelayMs: 6.5,
        impactGain: 0.68,
        impactFreq: 1350,
        impactBodyFreq: 260,
        concussGain: 1.25,
        overpressureMs: 22,
        concussDecay: 1.75,
        concussHpHz: 30,
        concussLpHz: 155,
        subRumbleDecay: 9.5,
        subBloomGain: 1.05,
        subBloomHpHz: 28,
        subBloomLpHz: 95,
        subBloomDur: 0.42,
        subBloomDecay: 6.8,
        subBloomRiseMs: 14,
        crackGain: 1.18,
        crackDur: 0.075,
        crackDecay: 44,
        crackFocusHz: 1420,
        crackDrive: 3.3,
        roarGain: 1.05,
        roarDecay: 6.8,
        roarStartHz: 2300,
        roarEndHz: 95,
        roarHpHz: 36,
        roarBodyHz: 165,
        roarBodyDb: 4.8,
        flutterHz: 38,
        roarDrive: 3.0,
        debrisCount: 14,
        debrisGain: 0.32,
        debrisSpan: 0.34,
        slapGain: 0.4,
        slapScale: 1.55,
        slapLpHz: 1550,
        hpHz: 30,
        punchFreq: 78,
        punchDb: 4.4,
        presenceFreq: 1350,
        presenceDb: 2.0,
        lpHz: 7800,
        masterDrive: 1.75,
        masterCeiling: 0.78,
      },
    },
    {
      cue: "blast",
      id: "02-gta-homing",
      title: "GTAOL · 追踪发射器高爆",
      tags: ["高爆撕裂", "凶猛裂空", "高穿透"],
      description: "仿 GTAOL 追踪导弹/德罗索全威力直击：更凶狠的过载撕裂爆响与尖锐冲击波，穿透 BGM 能力极强",
      takes: 3,
      recipe: {
        engine: "ordnance",
        duration: 0.5,
        detDelayMs: 5.5,
        impactGain: 0.78,
        impactFreq: 1750,
        impactBodyFreq: 340,
        concussGain: 1.18,
        overpressureMs: 18,
        concussDecay: 1.95,
        concussHpHz: 34,
        concussLpHz: 170,
        subRumbleDecay: 11.5,
        subBloomGain: 0.85,
        subBloomHpHz: 32,
        subBloomLpHz: 105,
        subBloomDur: 0.36,
        subBloomDecay: 7.8,
        subBloomRiseMs: 11,
        crackGain: 1.32,
        crackDur: 0.072,
        crackDecay: 48,
        crackFocusHz: 1680,
        crackDrive: 3.6,
        roarGain: 1.0,
        roarDecay: 7.6,
        roarStartHz: 2900,
        roarEndHz: 115,
        roarHpHz: 40,
        roarBodyHz: 195,
        roarBodyDb: 4.6,
        flutterHz: 48,
        roarDrive: 3.2,
        debrisCount: 16,
        debrisGain: 0.38,
        debrisSpan: 0.3,
        slapGain: 0.36,
        slapScale: 1.4,
        slapLpHz: 1800,
        hpHz: 34,
        punchFreq: 88,
        punchDb: 4.0,
        presenceFreq: 1600,
        presenceDb: 2.8,
        lpHz: 8600,
        masterDrive: 1.8,
        masterCeiling: 0.78,
      },
    },
    {
      cue: "blast",
      id: "03-gta-heavy-shell",
      title: "GTAOL · 坦克 / 复仇者重炮",
      tags: ["极深低频", "地动胸震", "巨型压迫"],
      description: "仿犀牛坦克炮弹/复仇者机炮重轰：28Hz 深渊级超压气浪 + 漫长沉厚火海翻滚，与蜂群微弹拉开最大体量差",
      takes: 3,
      recipe: {
        engine: "ordnance",
        duration: 0.6,
        detDelayMs: 8.5,
        impactGain: 0.64,
        impactFreq: 1050,
        impactBodyFreq: 210,
        concussGain: 1.42,
        overpressureMs: 28,
        concussDecay: 1.5,
        concussHpHz: 25,
        concussLpHz: 135,
        subRumbleDecay: 7.5,
        subBloomGain: 1.35,
        subBloomHpHz: 24,
        subBloomLpHz: 84,
        subBloomDur: 0.48,
        subBloomDecay: 5.5,
        subBloomRiseMs: 18,
        crackGain: 1.02,
        crackDur: 0.085,
        crackDecay: 38,
        crackFocusHz: 1120,
        crackDrive: 3.1,
        roarGain: 1.12,
        roarDecay: 5.8,
        roarStartHz: 1850,
        roarEndHz: 75,
        roarHpHz: 28,
        roarBodyHz: 135,
        roarBodyDb: 5.4,
        flutterHz: 32,
        roarDrive: 2.95,
        debrisCount: 12,
        debrisGain: 0.26,
        debrisSpan: 0.38,
        slapGain: 0.46,
        slapScale: 1.75,
        slapLpHz: 1300,
        hpHz: 26,
        punchFreq: 66,
        punchDb: 5.2,
        presenceFreq: 1100,
        presenceDb: 1.4,
        lpHz: 6800,
        masterDrive: 1.78,
        masterCeiling: 0.8,
      },
    },
    {
      cue: "blast",
      id: "04-gta-vehicle-boom",
      title: "GTAOL · 装甲载具殉爆",
      tags: ["先撞后炸", "钢壳崩裂", "满屏破片"],
      description: "仿 GTAOL 导弹把装甲车直接轰爆起飞：11ms 延迟引爆营造先砸穿车体再猛烈殉爆的爽快层次 + 漫天铁片碎石",
      takes: 3,
      recipe: {
        engine: "ordnance",
        duration: 0.56,
        detDelayMs: 11.0,
        impactGain: 1.0,
        impactFreq: 1900,
        impactBodyFreq: 360,
        concussGain: 1.22,
        overpressureMs: 20,
        concussDecay: 1.8,
        concussHpHz: 30,
        concussLpHz: 160,
        subRumbleDecay: 9.2,
        subBloomGain: 1.0,
        subBloomHpHz: 28,
        subBloomLpHz: 98,
        subBloomDur: 0.4,
        subBloomDecay: 6.5,
        subBloomRiseMs: 15,
        crackGain: 1.2,
        crackDur: 0.075,
        crackDecay: 44,
        crackFocusHz: 1620,
        crackDrive: 3.4,
        roarGain: 1.02,
        roarDecay: 6.6,
        roarStartHz: 2600,
        roarEndHz: 105,
        roarHpHz: 36,
        roarBodyHz: 175,
        roarBodyDb: 4.6,
        flutterHz: 44,
        roarDrive: 3.1,
        debrisCount: 24,
        debrisGain: 0.46,
        debrisSpan: 0.38,
        slapGain: 0.42,
        slapScale: 1.55,
        slapLpHz: 1650,
        hpHz: 30,
        punchFreq: 80,
        punchDb: 4.4,
        presenceFreq: 1550,
        presenceDb: 2.5,
        lpHz: 8400,
        masterDrive: 1.76,
        masterCeiling: 0.78,
      },
    },
    {
      cue: "blast",
      id: "05-gta-tight-rpg",
      title: "GTAOL · 紧凑重型高爆",
      tags: ["全威力", "收尾干脆", "高攻速友好"],
      description: "保留完整 RPG 重锤低频和过载爆裂，但把尾音压紧到 420ms，后期满屏连发双联主导弹绝不浑浊",
      takes: 3,
      recipe: {
        engine: "ordnance",
        duration: 0.42,
        detDelayMs: 5.0,
        impactGain: 0.7,
        impactFreq: 1600,
        impactBodyFreq: 310,
        concussGain: 1.22,
        overpressureMs: 17,
        concussDecay: 2.2,
        concussHpHz: 36,
        concussLpHz: 175,
        subRumbleDecay: 14,
        subBloomGain: 0.9,
        subBloomHpHz: 34,
        subBloomLpHz: 108,
        subBloomDur: 0.28,
        subBloomDecay: 9.8,
        subBloomRiseMs: 10,
        crackGain: 1.26,
        crackDur: 0.06,
        crackDecay: 56,
        crackFocusHz: 1650,
        crackDrive: 3.4,
        roarGain: 0.96,
        roarDecay: 9.8,
        roarStartHz: 2650,
        roarEndHz: 130,
        roarHpHz: 42,
        roarBodyHz: 195,
        roarBodyDb: 4.5,
        flutterHz: 50,
        roarDrive: 3.0,
        debrisCount: 12,
        debrisGain: 0.34,
        debrisSpan: 0.24,
        slapGain: 0.3,
        slapScale: 1.25,
        slapLpHz: 1650,
        hpHz: 36,
        punchFreq: 86,
        punchDb: 4.4,
        presenceFreq: 1500,
        presenceDb: 2.4,
        lpHz: 8400,
        masterDrive: 1.76,
        masterCeiling: 0.78,
      },
    },

    // --- Swarm Micro-Missile Blast (5 GTAOL real-ordnance styles) ---
    {
      cue: "blastMicro",
      id: "01-gta-barrage",
      title: "GTAOL · 切尔诺伯格齐射弹",
      tags: ["真实火药", "干脆实爆", "齐射连发"],
      description: "仿切尔诺伯格/猎手齐射火箭：干脆炸药裂响 + 紧实冲击波 + 街头反射，连发齐射 BAM-BAM-BAM 不糊音",
      takes: 3,
      recipe: {
        engine: "ordnance",
        duration: 0.3,
        detDelayMs: 3.5,
        impactGain: 0.45,
        impactFreq: 1450,
        impactBodyFreq: 320,
        concussGain: 0.92,
        overpressureMs: 11,
        concussDecay: 2.5,
        concussHpHz: 58,
        concussLpHz: 195,
        subRumbleDecay: 20,
        crackGain: 1.05,
        crackDur: 0.052,
        crackDecay: 62,
        crackFocusHz: 1680,
        crackDrive: 3.0,
        roarGain: 0.8,
        roarDecay: 13.5,
        roarStartHz: 2800,
        roarEndHz: 165,
        roarHpHz: 68,
        roarBodyHz: 240,
        roarBodyDb: 4.0,
        roarDrive: 2.7,
        debrisCount: 9,
        debrisGain: 0.28,
        slapGain: 0.28,
        hpHz: 60,
        punchFreq: 115,
        punchDb: 3.4,
        presenceDb: 2.0,
        lpHz: 8400,
        masterDrive: 1.65,
        masterCeiling: 0.72,
      },
    },
    {
      cue: "blastMicro",
      id: "02-gta-oppressor",
      title: "GTAOL · 暴君 Mk2 追踪弹",
      tags: ["高爆撕裂", "先撞后爆", "经典手感"],
      description: "仿暴君 Mk2 / 德罗索导弹直击载具：6ms 硬撞击 → 麦头过载式撕裂爆响 + 街头回响，最具 GTAOL 招牌爆破感",
      takes: 3,
      recipe: {
        engine: "ordnance",
        duration: 0.36,
        detDelayMs: 6.5,
        impactGain: 0.72,
        impactFreq: 1650,
        impactBodyFreq: 380,
        concussGain: 0.96,
        overpressureMs: 13,
        concussDecay: 2.2,
        concussHpHz: 52,
        concussLpHz: 185,
        subRumbleDecay: 16,
        crackGain: 1.12,
        crackDur: 0.064,
        crackDecay: 52,
        crackFocusHz: 1520,
        crackDrive: 3.2,
        roarGain: 0.88,
        roarDecay: 10.5,
        roarStartHz: 2500,
        roarEndHz: 140,
        roarHpHz: 58,
        roarBodyHz: 210,
        roarBodyDb: 4.5,
        roarDrive: 2.9,
        debrisCount: 12,
        debrisGain: 0.34,
        slapGain: 0.32,
        hpHz: 54,
        punchFreq: 102,
        punchDb: 3.6,
        presenceDb: 2.2,
        lpHz: 8200,
        masterDrive: 1.72,
        masterCeiling: 0.74,
      },
    },
    {
      cue: "blastMicro",
      id: "03-gta-buzzard",
      title: "GTAOL · 兀鹰机载火箭",
      tags: ["厚重爆震", "浓烈火球", "开阔感"],
      description: "仿兀鹰/野人武装直升机火箭弹：更深沉的超压爆震与滚烫火球翻涌，单发存在感最厚重",
      takes: 3,
      recipe: {
        engine: "ordnance",
        duration: 0.4,
        detDelayMs: 5.0,
        impactGain: 0.48,
        impactFreq: 1200,
        impactBodyFreq: 260,
        concussGain: 1.15,
        overpressureMs: 16,
        concussDecay: 1.9,
        concussHpHz: 42,
        concussLpHz: 165,
        subRumbleDecay: 12.5,
        crackGain: 0.92,
        crackDur: 0.068,
        crackDecay: 48,
        crackFocusHz: 1250,
        crackDrive: 2.9,
        roarGain: 0.96,
        roarDecay: 8.6,
        roarStartHz: 2100,
        roarEndHz: 115,
        roarHpHz: 46,
        roarBodyHz: 175,
        roarBodyDb: 4.8,
        flutterHz: 42,
        roarDrive: 2.8,
        debrisCount: 10,
        debrisGain: 0.26,
        slapGain: 0.36,
        slapLpHz: 1500,
        hpHz: 44,
        punchFreq: 86,
        punchDb: 4.2,
        presenceDb: 1.5,
        lpHz: 7200,
        masterDrive: 1.7,
        masterCeiling: 0.74,
      },
    },
    {
      cue: "blastMicro",
      id: "04-gta-compact-he",
      title: "GTAOL · 紧凑高爆榴弹",
      tags: ["极速裂爆", "干爽不拖尾", "高频齐射"],
      description: "仿高爆榴弹/紧凑微弹头：极度干脆的 C4 爆裂起音 + 260ms 迅速收尾，12 颗狂暴齐射依然颗颗炸裂分明",
      takes: 3,
      recipe: {
        engine: "ordnance",
        duration: 0.26,
        detDelayMs: 2.0,
        impactGain: 0.42,
        impactFreq: 1850,
        impactBodyFreq: 390,
        concussGain: 0.88,
        overpressureMs: 9.5,
        concussDecay: 2.9,
        concussHpHz: 68,
        concussLpHz: 220,
        subRumbleDecay: 24,
        crackGain: 1.18,
        crackDur: 0.044,
        crackDecay: 74,
        crackFocusHz: 1950,
        crackDrive: 3.3,
        roarGain: 0.74,
        roarDecay: 16.5,
        roarStartHz: 3200,
        roarEndHz: 210,
        roarHpHz: 76,
        roarBodyHz: 270,
        roarBodyDb: 3.5,
        roarDrive: 2.7,
        debrisCount: 8,
        debrisGain: 0.3,
        slapGain: 0.22,
        hpHz: 70,
        punchFreq: 128,
        punchDb: 3.2,
        presenceDb: 2.6,
        lpHz: 9000,
        masterDrive: 1.68,
        masterCeiling: 0.72,
      },
    },
    {
      cue: "blastMicro",
      id: "05-gta-car-wreck",
      title: "GTAOL · 车体爆破破片",
      tags: ["金属车壳炸裂", "高能碎屑", "暴力"],
      description: "仿 GTAOL 导弹轰爆装甲车瞬间：硬质钢板撞碎 + 猛烈过载高爆 + 密集金属水泥破片四溅",
      takes: 3,
      recipe: {
        engine: "ordnance",
        duration: 0.38,
        detDelayMs: 7.5,
        impactGain: 0.88,
        impactFreq: 2100,
        impactBodyFreq: 420,
        concussGain: 0.94,
        overpressureMs: 12.5,
        concussDecay: 2.3,
        concussHpHz: 54,
        concussLpHz: 195,
        subRumbleDecay: 15,
        crackGain: 1.1,
        crackDur: 0.06,
        crackDecay: 56,
        crackFocusHz: 1850,
        crackDrive: 3.3,
        roarGain: 0.84,
        roarDecay: 10.2,
        roarStartHz: 2900,
        roarEndHz: 150,
        roarHpHz: 60,
        roarBodyHz: 230,
        roarBodyDb: 4.0,
        roarDrive: 3.0,
        debrisCount: 20,
        debrisGain: 0.44,
        debrisSpan: 0.25,
        slapGain: 0.34,
        hpHz: 56,
        punchFreq: 108,
        punchDb: 3.5,
        presenceDb: 2.6,
        lpHz: 8800,
        masterDrive: 1.72,
        masterCeiling: 0.74,
      },
    },

    // --- Ion Arc Overlay (4 distinct styles) ---
    {
      cue: "blastIon",
      id: "01-arc-whip",
      title: "高压电鞭",
      tags: ["清脆", "电弧抽击"],
      description: "迅猛高频电弧鞭击 + 静电火花，叠在主弹爆炸上穿透力极强",
      takes: 3,
      recipe: {
        duration: 0.26,
        crackGain: 0.28,
        crackFreq: 3800,
        combMs: 1.35,
        combFeedback: 0.84,
        subGain: 0,
        bloomGain: 0.18,
        bloomDelayMs: 6,
        bloomStartHz: 2900,
        bloomEndHz: 950,
        bloomDecay: 4.8,
        rumbleGain: 0,
        arcGain: 0.46,
        arcDur: 0.17,
        arcStartHz: 2400,
        arcEndHz: 420,
        arcDropRate: 34,
        debrisCount: 11,
        debrisGain: 0.28,
        debrisLoHz: 2200,
        debrisHiHz: 6000,
        hpHz: 240,
        lpHz: 7800,
        warmFreq: 1900,
        warmDb: 1.8,
        masterDrive: 1.42,
        masterCeiling: 0.64,
      },
    },
    {
      cue: "blastIon",
      id: "02-tesla-crackle",
      title: "特斯拉脆闪",
      tags: ["密集电火花", "存在感强"],
      description: "以高密度瞬态电火花簇为主角，更有连锁放电扩散的听感",
      takes: 3,
      recipe: {
        duration: 0.3,
        crackGain: 0.35,
        crackFreq: 4200,
        combMs: 0.92,
        combFeedback: 0.78,
        subGain: 0,
        bloomGain: 0.14,
        bloomDelayMs: 4,
        bloomStartHz: 3400,
        bloomEndHz: 1200,
        bloomDecay: 4.5,
        rumbleGain: 0,
        arcGain: 0.32,
        arcDur: 0.15,
        arcStartHz: 2800,
        arcEndHz: 650,
        debrisCount: 18,
        debrisGain: 0.34,
        debrisAt: 0.002,
        debrisSpan: 0.24,
        debrisWidth: 0.013,
        debrisLoHz: 2400,
        debrisHiHz: 6600,
        hpHz: 300,
        lpHz: 8200,
        warmFreq: 2400,
        warmDb: 1.6,
        masterDrive: 1.48,
        masterCeiling: 0.64,
      },
    },
    {
      cue: "blastIon",
      id: "03-emp-ring",
      title: "EMP 电磁震荡",
      tags: ["共振", "科幻厚实"],
      description: "中高频电磁谐振环绕感更强，与重爆低频融合更顺滑",
      takes: 3,
      recipe: {
        duration: 0.28,
        crackGain: 0.22,
        crackFreq: 2600,
        combMs: 1.85,
        combFeedback: 0.88,
        metalGain: 0.18,
        metalFreq: 960,
        metalDur: 0.18,
        subGain: 0,
        bloomGain: 0.22,
        bloomDelayMs: 8,
        bloomStartHz: 2000,
        bloomEndHz: 620,
        bloomDecay: 4.0,
        rumbleGain: 0,
        arcGain: 0.44,
        arcDur: 0.21,
        arcStartHz: 1750,
        arcEndHz: 310,
        arcDropRate: 24,
        debrisCount: 7,
        debrisGain: 0.2,
        hpHz: 200,
        lpHz: 6800,
        warmFreq: 1350,
        warmDb: 2.0,
        masterDrive: 1.38,
        masterCeiling: 0.64,
      },
    },
    {
      cue: "blastIon",
      id: "04-clean-zap",
      title: "干净微电弧",
      tags: ["克制", "不抢主爆"],
      description: "极短 180ms 干净静电点缀，适合高频电弧流派不吵耳",
      takes: 3,
      recipe: {
        duration: 0.18,
        crackGain: 0.2,
        crackFreq: 3200,
        combMs: 1.1,
        combFeedback: 0.72,
        subGain: 0,
        bloomGain: 0.12,
        bloomDelayMs: 3,
        bloomStartHz: 2400,
        bloomEndHz: 900,
        bloomDecay: 5.8,
        rumbleGain: 0,
        arcGain: 0.36,
        arcDur: 0.12,
        arcStartHz: 2100,
        arcEndHz: 540,
        arcDropRate: 40,
        debrisCount: 6,
        debrisGain: 0.22,
        debrisSpan: 0.12,
        hpHz: 320,
        lpHz: 6800,
        warmFreq: 1800,
        warmDb: 1.2,
        masterDrive: 1.35,
        masterCeiling: 0.58,
      },
    },
  ],

  // Starter presets for the other 6 weapons so batch generation works everywhere out of the box.
  katana: [
    {
      cue: "katanaHit",
      id: "01-razor-bite",
      title: "利刃脆切",
      tags: ["高锋利度", "钢鸣"],
      description: "极快高频刃咬合 + 清亮钢鸣，适合追求干净凌厉的斩击手感",
      takes: 3,
      recipe: {
        duration: 0.22, crackGain: 0.54, crackFreq: 4200, combMs: 0.58, combFeedback: 0.72,
        metalGain: 0.26, metalFreq: 1320, metalDur: 0.18, subGain: 0.42, subStartHz: 310, subEndHz: 96,
        subDur: 0.09, subDropRate: 34, bloomGain: 0.2, bloomDelayMs: 3, bloomStartHz: 1800, bloomEndHz: 460,
        rumbleGain: 0, debrisCount: 4, debrisGain: 0.14, hpHz: 95, lpHz: 8200, masterCeiling: 0.68,
      },
    },
    {
      cue: "katanaHit",
      id: "02-heavy-slash",
      title: "厚重斩肉",
      tags: ["中低频", "实感打击"],
      description: "加强 260→80Hz 砍击实感与收束气爆，打击反馈更有重量",
      takes: 3,
      recipe: {
        duration: 0.24, crackGain: 0.48, crackFreq: 2900, combMs: 0.78, combFeedback: 0.6,
        metalGain: 0.15, metalFreq: 980, metalDur: 0.14, subGain: 0.6, subStartHz: 260, subEndHz: 78,
        subDur: 0.12, subDropRate: 26, bloomGain: 0.3, bloomDelayMs: 4, bloomStartHz: 1200, bloomEndHz: 280,
        rumbleGain: 0.08, debrisCount: 5, debrisGain: 0.16, hpHz: 70, lpHz: 6800, masterCeiling: 0.7,
      },
    },
    {
      cue: "katanaIai",
      id: "01-flash-unsheathe",
      title: "极速拔刀闪",
      tags: ["居合", "音爆", "高钢鸣"],
      description: "拔刀清鸣接超音速风切与低频震断，居合辨识度拉满",
      takes: 3,
      recipe: {
        duration: 0.34, crackGain: 0.56, crackFreq: 3800, combMs: 0.85, combFeedback: 0.8,
        metalGain: 0.34, metalFreq: 1580, metalDur: 0.28, subGain: 0.58, subStartHz: 265, subEndHz: 62,
        subDur: 0.16, subDropRate: 24, bloomGain: 0.38, bloomDelayMs: 10, bloomStartHz: 2400, bloomEndHz: 320,
        rumbleGain: 0.16, debrisCount: 7, debrisGain: 0.2, hpHz: 55, lpHz: 8400, masterCeiling: 0.74,
      },
    },
    {
      cue: "katanaIai",
      id: "02-thunder-draw",
      title: "雷光一闪",
      tags: ["电弧居合", "追击"],
      description: "在居合拔刀基础上叠入高压雷闪，契合极速流雷光一闪",
      takes: 3,
      recipe: {
        duration: 0.34, crackGain: 0.5, crackFreq: 3600, combMs: 1.05, combFeedback: 0.82,
        metalGain: 0.24, metalFreq: 1420, metalDur: 0.22, subGain: 0.54, subStartHz: 240, subEndHz: 58,
        subDur: 0.15, subDropRate: 26, bloomGain: 0.3, bloomDelayMs: 8, bloomStartHz: 1900, bloomEndHz: 380,
        arcGain: 0.36, arcDur: 0.18, arcStartHz: 2600, arcEndHz: 520, rumbleGain: 0.12,
        debrisCount: 9, debrisGain: 0.22, hpHz: 60, lpHz: 8400, masterCeiling: 0.74,
      },
    },
  ],

  greatsword: [
    {
      cue: "heavyStrike",
      id: "01-anvil-cleave",
      title: "铁砧重劈",
      tags: ["重金属", "砸地感"],
      description: "强金属冲击起音 + 深沉 180→44Hz 重击下坠，每刀重斩都像砸穿盔甲",
      takes: 3,
      recipe: {
        duration: 0.38, crackGain: 0.58, crackFreq: 2500, combMs: 0.92, combFeedback: 0.72,
        metalGain: 0.28, metalFreq: 540, metalDur: 0.26, subGain: 0.72, subStartHz: 185, subEndHz: 44,
        subDur: 0.22, subDropRate: 20, bloomGain: 0.42, bloomDelayMs: 8, bloomStartHz: 640, bloomEndHz: 110,
        rumbleGain: 0.26, debrisCount: 7, debrisGain: 0.2, hpHz: 38, lpHz: 6600, masterCeiling: 0.74,
      },
    },
    {
      cue: "heavyStrike",
      id: "02-earth-slam",
      title: "裂地重锤",
      tags: ["震地", "极低频"],
      description: "收窄高频金属味，放大胸口震动与碎石崩裂感",
      takes: 3,
      recipe: {
        duration: 0.42, crackGain: 0.46, crackFreq: 1900, combMs: 1.15, combFeedback: 0.56,
        metalGain: 0.12, metalFreq: 420, metalDur: 0.18, subGain: 0.8, subStartHz: 200, subEndHz: 38,
        subDur: 0.26, subDropRate: 18, bloomGain: 0.52, bloomDelayMs: 10, bloomStartHz: 480, bloomEndHz: 80,
        rumbleGain: 0.38, debrisCount: 10, debrisGain: 0.24, debrisLoHz: 900, debrisHiHz: 3400,
        hpHz: 32, lpHz: 5400, masterCeiling: 0.75,
      },
    },
  ],

  charged: [
    {
      cue: "pierce",
      id: "01-rail-pierce",
      title: "电磁穿甲弹",
      tags: ["尖锐穿透", "脆爽"],
      description: "高速电磁针穿刺脆响 + 短促金属回震，连续穿透极具爽感",
      takes: 3,
      recipe: {
        duration: 0.19, crackGain: 0.56, crackFreq: 3800, combMs: 0.62, combFeedback: 0.74,
        metalGain: 0.2, metalFreq: 1380, metalDur: 0.12, subGain: 0.4, subStartHz: 340, subEndHz: 120,
        subDur: 0.08, subDropRate: 38, bloomGain: 0.22, bloomDelayMs: 2, bloomStartHz: 1650, bloomEndHz: 440,
        arcGain: 0.2, arcDur: 0.09, arcStartHz: 2800, arcEndHz: 750, rumbleGain: 0,
        debrisCount: 5, debrisGain: 0.16, hpHz: 90, lpHz: 7800, masterCeiling: 0.64,
      },
    },
    {
      cue: "charged",
      id: "01-punchy-bolt",
      title: "厚实强化弩箭",
      tags: ["扎实发射", "短促"],
      description: "强化击发瞬间更有推进力，与普通射击拉开明显辨识度",
      takes: 3,
      recipe: {
        duration: 0.22, crackGain: 0.5, crackFreq: 2800, combMs: 0.85, combFeedback: 0.64,
        subGain: 0.6, subStartHz: 250, subEndHz: 78, subDur: 0.12, subDropRate: 28,
        bloomGain: 0.34, bloomDelayMs: 4, bloomStartHz: 1100, bloomEndHz: 240,
        rumbleGain: 0.1, debrisCount: 4, debrisGain: 0.14, hpHz: 50, lpHz: 6800, masterCeiling: 0.68,
      },
    },
  ],

  laser: [
    {
      cue: "laserMeltdown",
      id: "01-core-overload",
      title: "反应堆过载爆",
      tags: ["高能", "低频冲击"],
      description: "能量聚爆瞬态叠加低沉核心冲击与电磁余震",
      takes: 2,
      recipe: {
        duration: 0.46, crackGain: 0.52, crackFreq: 3200, combMs: 1.25, combFeedback: 0.82,
        subGain: 0.68, subStartHz: 220, subEndHz: 42, subDur: 0.24, subDropRate: 20,
        bloomGain: 0.44, bloomDelayMs: 10, bloomStartHz: 950, bloomEndHz: 140,
        arcGain: 0.38, arcDur: 0.22, arcStartHz: 2200, arcEndHz: 320, rumbleGain: 0.3,
        debrisCount: 10, debrisGain: 0.24, hpHz: 36, lpHz: 7200, masterCeiling: 0.72,
      },
    },
  ],

  arcane: [
    {
      cue: "fire",
      id: "01-meteor-boom",
      title: "烈焰爆燃",
      tags: ["火系", "爆燃气浪"],
      description: "更具爆发力的火球炸裂 + 炽热火星噼啪",
      takes: 3,
      recipe: {
        duration: 0.5, crackGain: 0.46, crackFreq: 2400, combMs: 0.88, combFeedback: 0.54,
        subGain: 0.66, subStartHz: 200, subEndHz: 46, subDur: 0.24, subDropRate: 20,
        bloomGain: 0.58, bloomDelayMs: 12, bloomStartHz: 680, bloomEndHz: 110, bloomDecay: 2.8,
        rumbleGain: 0.36, debrisCount: 12, debrisGain: 0.24, debrisLoHz: 1600, debrisHiHz: 5200,
        hpHz: 40, lpHz: 6400, masterCeiling: 0.72,
      },
    },
    {
      cue: "frost",
      id: "01-crystal-shatter",
      title: "冰晶脆裂",
      tags: ["冰系", "晶体碎裂"],
      description: "强化高频冰棱炸碎与清脆晶体泛音",
      takes: 3,
      recipe: {
        duration: 0.34, crackGain: 0.56, crackFreq: 4400, combMs: 0.52, combFeedback: 0.76,
        metalGain: 0.34, metalFreq: 1850, metalModes: [1, 1.41, 2.13, 3.19], metalDur: 0.24,
        subGain: 0.34, subStartHz: 320, subEndHz: 115, subDur: 0.1, subDropRate: 34,
        bloomGain: 0.26, bloomDelayMs: 4, bloomStartHz: 2600, bloomEndHz: 780, rumbleGain: 0,
        debrisCount: 14, debrisGain: 0.28, debrisLoHz: 2600, debrisHiHz: 6800,
        hpHz: 110, lpHz: 8600, masterCeiling: 0.68,
      },
    },
    {
      cue: "lightning",
      id: "01-thunderclap",
      title: "近距炸雷",
      tags: ["雷系", "高压电爆"],
      description: "瞬时高压裂空电鞭叠加扎实雷击低频",
      takes: 3,
      recipe: {
        duration: 0.3, crackGain: 0.58, crackFreq: 4100, combMs: 1.2, combFeedback: 0.84,
        subGain: 0.56, subStartHz: 230, subEndHz: 52, subDur: 0.16, subDropRate: 28,
        bloomGain: 0.32, bloomDelayMs: 6, bloomStartHz: 1900, bloomEndHz: 260,
        arcGain: 0.5, arcDur: 0.18, arcStartHz: 2900, arcEndHz: 460, rumbleGain: 0.22,
        debrisCount: 14, debrisGain: 0.3, hpHz: 44, lpHz: 8200, masterCeiling: 0.72,
      },
    },
  ],

  domain: [
    {
      cue: "collapse",
      id: "01-singularity-snap",
      title: "奇点吸爆",
      tags: ["黑洞", "空间撕裂"],
      description: "极低频引力坍缩重击叠加空间谐振撕裂声",
      takes: 2,
      recipe: {
        duration: 0.5, crackGain: 0.48, crackFreq: 2600, combMs: 1.65, combFeedback: 0.86,
        metalGain: 0.2, metalFreq: 680, metalDur: 0.28, subGain: 0.76, subStartHz: 210, subEndHz: 36,
        subDur: 0.3, subDropRate: 16, bloomGain: 0.48, bloomDelayMs: 14, bloomStartHz: 520, bloomEndHz: 75,
        arcGain: 0.28, arcDur: 0.24, arcStartHz: 1600, arcEndHz: 240, rumbleGain: 0.4,
        debrisCount: 8, debrisGain: 0.18, hpHz: 30, lpHz: 6200, masterCeiling: 0.74,
      },
    },
  ],
};

/**
 * Write a batch of candidate specs into `assets/audio/weapons/_candidates/<cue>/<id>/`.
 * Each candidate gets `take-01.wav..take-0N.wav` + `meta.json`.
 */
export function writeCandidateBatch(candidatesRoot, items) {
  const written = [];
  for (const item of items) {
    const cue = String(item.cue || "").trim();
    const id = String(item.id || "").trim();
    if (!cue || !/^[a-zA-Z0-9_-]+$/.test(cue)) throw new Error(`Invalid cue name: ${cue}`);
    if (!id || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(id)) throw new Error(`Invalid candidate id: ${id}`);

    const dir = resolve(candidatesRoot, cue, id);
    mkdirSync(dir, { recursive: true });
    const takeCount = Math.max(1, Math.min(6, Number(item.takes ?? 3)));
    const takeFiles = [];
    let maxPeak = 0;
    let rmsSqSum = 0;
    let duration = 0;

    for (let i = 0; i < takeCount; i++) {
      const fullRecipe = { ...item.recipe, id };
      const pcm =
        fullRecipe.engine === "ordnance"
          ? synthesizeOrdnanceRecipe(fullRecipe, i, STUDIO_SR)
          : synthesizeImpactRecipe(fullRecipe, i, STUDIO_SR);
      const m = measurePcm(pcm, STUDIO_SR);
      maxPeak = Math.max(maxPeak, m.peak);
      rmsSqSum += m.rms * m.rms;
      duration = Math.max(duration, m.duration);
      const fileName = `take-${String(i + 1).padStart(2, "0")}.wav`;
      writeFileSync(resolve(dir, fileName), encodeMonoWav16(pcm, STUDIO_SR));
      takeFiles.push(fileName);
    }

    const avgRms = Math.sqrt(rmsSqSum / takeCount);
    const meta = {
      id,
      cue,
      title: item.title || id,
      description: item.description || "",
      tags: Array.isArray(item.tags) ? item.tags : [],
      takes: takeFiles,
      duration: Number(duration.toFixed(3)),
      peak: Number(maxPeak.toFixed(3)),
      rmsDb: Number((avgRms > 1e-7 ? 20 * Math.log10(avgRms) : -120).toFixed(1)),
      recipe: item.recipe || null,
      createdAt: new Date().toISOString(),
    };
    writeFileSync(resolve(dir, "meta.json"), JSON.stringify(meta, null, 2));
    written.push(meta);
  }
  return written;
}

export function loadBatchSpecFile(specPath) {
  const raw = JSON.parse(readFileSync(specPath, "utf8"));
  if (Array.isArray(raw)) return raw;
  if (raw && Array.isArray(raw.candidates)) return raw.candidates;
  throw new Error("Batch spec JSON must be an array or { candidates: [...] }");
}
