// Realistic High-Explosive (HE) Ordnance / GTAOL-style missile detonation synthesizer.
// Models actual blast-wave physics instead of tonal synth sweeps:
//   1. Kinetic impact / fuse crunch (0–10ms broadband damped hit)
//   2. Friedlander N-wave overpressure shock pulse (real concussive air thump, zero tonal beep)
//   3. High-kurtosis supersonic gunpowder CRACK (ripping shockwave snap)
//   4. Asymmetric microphone-overload combustion roar (signature GTA V / RAGE crunchy detonation)
//   5. Rolling low-passed fireball turbulence + non-tonal concrete/sheet-metal debris
//   6. Open-air urban street slapback reflections (Los Santos outdoor realism)
import { createBiquad } from "./wav-pipeline.mjs";

function smoothstep(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x * x * (3 - 2 * x);
}

/** Asymmetric soft-clipper simulating field microphone capsule overload during an HE blast. */
function micOverload(x, drive, bias = 0.14) {
  const y = x * drive + bias * x * x * Math.sign(x);
  return Math.tanh(y) - 0.08 * Math.tanh(bias * y);
}

export function synthesizeOrdnanceRecipe(recipe, takeIndex = 0, sr = 44100) {
  const { exp, min, max, round, tanh, abs, sign } = Math;

  const duration = max(0.14, min(1.2, Number(recipe.duration ?? 0.34)));
  const nTotal = round(duration * sr);
  const out = new Float32Array(nTotal);

  let state = (Number(recipe.seed ?? 9041827) + takeIndex * 91813) | 0;
  const seedKey = String(recipe.id ?? "ordnance");
  for (const ch of seedKey) state = Math.imul(state ^ ch.charCodeAt(0), 16777619);

  function rand() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }
  const noise = () => rand() * 2 - 1;
  // High-kurtosis sparse shock noise: produces jagged supersonic crackle instead of smooth hiss
  const shockNoise = (spikiness = 2.6) => {
    const r = noise();
    return sign(r) * Math.pow(abs(r), spikiness) * (1 + spikiness * 0.65);
  };
  const jitter = (amt = 0.06) => 1 + amt * noise();
  const biquad = (kind, freq, q = 0.7071, db = 0) => createBiquad(sr, kind, freq, q, db);

  // Natural per-take variation so rapid swarm volleys never sound mechanical or phased
  const takeShift = 1 + (takeIndex - 1) * Number(recipe.takeSpread ?? 0.055);

  const detDelayMs = Number(recipe.detDelayMs ?? 4.5);
  const detAt = max(0, detDelayMs) / 1000;

  // =========================================================================
  // 1. KINETIC SHELL / ARMOR IMPACT CRUNCH (0ms -> detAt + 12ms)
  // =========================================================================
  const impactGain = Number(recipe.impactGain ?? 0.55);
  if (impactGain > 0) {
    const impLen = round(0.028 * sr);
    const bp1 = biquad("bp", Number(recipe.impactFreq ?? 1350) * takeShift * jitter(0.08), 0.9);
    const bp2 = biquad("bp", Number(recipe.impactBodyFreq ?? 340) * takeShift * jitter(0.08), 0.85);
    const hp = biquad("hp", 180, 0.707);
    for (let j = 0; j < impLen && j < nTotal; j++) {
      const s = j / sr;
      const env = smoothstep(j / max(1, round(0.00025 * sr))) * exp(-s * 165);
      const raw = bp1(shockNoise(1.8)) * 0.72 + bp2(noise()) * 0.65;
      out[j] += hp(tanh(raw * 2.2)) * env * impactGain;
    }
  }

  // =========================================================================
  // 2. FRIEDLANDER N-WAVE OVERPRESSURE SHOCK PULSE (Concussive Chest Thump)
  //    Pure physical pressure impulse + sub-turbulence — ZERO sine-sweep beep!
  // =========================================================================
  const concussGain = Number(recipe.concussGain ?? 0.88);
  if (concussGain > 0) {
    const tPos = Number(recipe.overpressureMs ?? 13) / 1000; // positive pressure duration
    const concussDecay = Number(recipe.concussDecay ?? 2.3);
    const subLp = biquad("lp", Number(recipe.concussLpHz ?? 185) * takeShift, 0.82);
    const subHp = biquad("hp", Number(recipe.concussHpHz ?? 46), 0.707);
    const turbLp = biquad("lp", 115, 0.85);
    const t0 = round(detAt * sr);
    const nLen = round(min(duration - detAt, 0.22) * sr);
    for (let j = 0; j < nLen && t0 + j < nTotal; j++) {
      const s = j / sr;
      const u = s / tPos;
      // Friedlander blast waveform: abrupt shock front -> rarefaction dip -> noisy pressure tail
      const friedlander = (1 - u) * exp(-concussDecay * u);
      const pressureNoise = turbLp(noise()) * exp(-s * Number(recipe.subRumbleDecay ?? 18));
      const combined = friedlander * 0.82 + pressureNoise * 0.95;
      const shaped = subHp(subLp(micOverload(combined, 1.9, 0.22)));
      const attack = smoothstep(j / max(1, round(0.0005 * sr)));
      out[t0 + j] += shaped * attack * concussGain;
    }
  }

  // =========================================================================
  // 2B. HEAVY SUB-PRESSURE WAVE BLOOM (Optional — for Main RPG / Heavy Missiles)
  //     Non-tonal chaotic 30–105Hz pressure swell peaking 15–45ms after flash!
  // =========================================================================
  const subBloomGain = Number(recipe.subBloomGain ?? 0);
  if (subBloomGain > 0) {
    const bloomLp = biquad("lp", Number(recipe.subBloomLpHz ?? 96), 0.9);
    const bloomHp = biquad("hp", Number(recipe.subBloomHpHz ?? 26), 0.707);
    const swellMod = biquad("bp", 22 * jitter(0.25), 0.8);
    const t0 = round((detAt + 0.004) * sr);
    const nLen = round(min(duration - detAt - 0.004, Number(recipe.subBloomDur ?? 0.36)) * sr);
    const bloomDecay = Number(recipe.subBloomDecay ?? 7.5);
    const riseSamples = max(1, round(Number(recipe.subBloomRiseMs ?? 14) / 1000 * sr));
    for (let j = 0; j < nLen && t0 + j < nTotal; j++) {
      const s = j / sr;
      const env = smoothstep(j / riseSamples) * exp(-s * bloomDecay) * smoothstep((nLen - j) / max(1, round(0.04 * sr)));
      const mod = 1 + 0.55 * tanh(swellMod(noise()) * 3.0);
      const low = bloomHp(bloomLp((noise() * 0.75 + shockNoise(1.6) * 0.45) * mod));
      out[t0 + j] += micOverload(low, 2.2, 0.18) * env * subBloomGain;
    }
  }

  // =========================================================================
  // 3. SUPERSONIC DETONATION CRACK (Brutal Gunpowder / C4 Blast Wave Snap)
  // =========================================================================
  const crackGain = Number(recipe.crackGain ?? 0.92);
  if (crackGain > 0) {
    const crackDur = Number(recipe.crackDur ?? 0.055);
    const crackDecay = Number(recipe.crackDecay ?? 68);
    const crackHp = biquad("hp", Number(recipe.crackHpHz ?? 420), 0.707);
    const crackLp = biquad("lp", Number(recipe.crackLpHz ?? 6800) * takeShift, 0.72);
    const crackMid = biquad("peak", Number(recipe.crackFocusHz ?? 1650) * takeShift, 0.85, 4.5);
    const t0 = round(detAt * sr);
    const nLen = round(min(duration - detAt, crackDur) * sr);
    for (let j = 0; j < nLen && t0 + j < nTotal; j++) {
      const s = j / sr;
      const env = smoothstep(j / max(1, round(0.00018 * sr))) * exp(-s * crackDecay);
      // Mix dense white impulse + spiky supersonic tears
      const raw = noise() * 0.58 + shockNoise(2.3) * 0.82;
      const x = crackLp(crackMid(crackHp(raw)));
      out[t0 + j] += micOverload(x, Number(recipe.crackDrive ?? 2.8), 0.26) * env * crackGain;
    }
  }

  // =========================================================================
  // 4. RIPPING COMBUSTION ROAR ("KRR-BOOM!" — Signature GTA V HE Crunch)
  //    Violent turbulent amplitude flutter + downward LP sweep + heavy overload
  // =========================================================================
  const roarGain = Number(recipe.roarGain ?? 0.76);
  if (roarGain > 0) {
    const roarDur = min(duration - detAt, Number(recipe.roarDur ?? duration * 0.88));
    const roarDecay = Number(recipe.roarDecay ?? 11.5);
    const fStart = Number(recipe.roarStartHz ?? 2600) * takeShift * jitter(0.06);
    const fEnd = Number(recipe.roarEndHz ?? 155) * jitter(0.06);
    const ratio = Math.log(max(50, fEnd) / max(80, fStart));

    const roarLp1 = biquad("lp", fStart, 0.78);
    const roarLp2 = biquad("lp", fStart * 1.25, 0.707);
    const roarHp = biquad("hp", Number(recipe.roarHpHz ?? 62), 0.707);
    const bodyPeak = biquad("peak", Number(recipe.roarBodyHz ?? 240) * takeShift, 0.9, Number(recipe.roarBodyDb ?? 3.8));
    // Chaotic combustion flutter (flame pockets popping at 25–95 Hz)
    const flutterBp = biquad("bp", Number(recipe.flutterHz ?? 52) * jitter(0.25), 0.75);
    const gritBp = biquad("bp", Number(recipe.gritHz ?? 680) * takeShift, 0.7);

    const t0 = round((detAt + 0.002) * sr);
    const nLen = round(max(0.04, roarDur) * sr);
    const drive = Number(recipe.roarDrive ?? 2.5);
    for (let j = 0; j < nLen && t0 + j < nTotal; j++) {
      const s = j / sr;
      const p = j / nLen;
      if ((j & 31) === 0) {
        // Fast initial cooling drop, then lingering smoky roll-off
        const sweepP = Math.pow(p, 0.58);
        const hz = fStart * exp(ratio * sweepP);
        roarLp1.set(hz, 0.78);
        roarLp2.set(min(12000, hz * 1.35), 0.707);
      }
      const env = smoothstep(j / max(1, round(0.0018 * sr))) * exp(-s * roarDecay) * smoothstep((nLen - j) / max(1, round(0.03 * sr)));
      const flutter = 1 + 0.72 * tanh(flutterBp(noise()) * 3.4);
      const raw = noise() * 0.68 + shockNoise(1.9) * 0.44 + gritBp(shockNoise(2.4)) * 0.42;
      const filtered = bodyPeak(roarHp(roarLp2(roarLp1(raw * flutter))));
      out[t0 + j] += micOverload(filtered, drive, 0.22) * env * roarGain;
    }
  }

  // =========================================================================
  // 5. DRY SHRAPNEL / CONCRETE / CAR-BODY DEBRIS SCATTER (Non-Tonal!)
  // =========================================================================
  const debrisCount = Math.max(0, round(Number(recipe.debrisCount ?? 10)));
  const debrisGain = Number(recipe.debrisGain ?? 0.28);
  if (debrisCount > 0 && debrisGain > 0) {
    const startAt = detAt + 0.012;
    const span = max(0.05, min(duration - startAt - 0.02, Number(recipe.debrisSpan ?? duration * 0.62)));
    for (let k = 0; k < debrisCount; k++) {
      const frac = (k + rand() * 0.85) / debrisCount;
      const t0 = round((startAt + frac * span) * sr);
      const width = round((0.007 + rand() * 0.016) * sr);
      const hz = (900 + rand() * 3600) * takeShift;
      const bp = biquad("bp", hz, 0.9 + rand() * 1.6);
      const gain = debrisGain * (1 - 0.58 * frac) * (0.55 + 0.75 * rand());
      for (let j = 0; j < width && t0 + j < nTotal; j++) {
        const e = smoothstep(j / max(1, round(0.0005 * sr))) * exp((-j / width) * 4.8);
        out[t0 + j] += tanh(bp(shockNoise(2.1)) * 2.2) * e * gain;
      }
    }
  }

  // =========================================================================
  // 6. LOS SANTOS OUTDOOR STREET SLAPBACK (Dry Urban Early Reflections)
  //    Adds real outdoor physical scale without sounding like indoor reverb!
  // =========================================================================
  const slapGain = Number(recipe.slapGain ?? 0.26);
  if (slapGain > 0) {
    const dry = new Float32Array(out);
    const slapScale = Number(recipe.slapScale ?? 1.0);
    const slapLp = biquad("lp", Number(recipe.slapLpHz ?? 1750), 0.707);
    const slapHp = biquad("hp", 110, 0.707);
    const taps = [
      [round(0.014 * slapScale * jitter(0.1) * sr), 0.42],
      [round(0.024 * slapScale * jitter(0.1) * sr), -0.34],
      [round(0.039 * slapScale * jitter(0.1) * sr), 0.25],
      [round(0.056 * slapScale * jitter(0.1) * sr), -0.18],
      [round(0.078 * slapScale * jitter(0.1) * sr), 0.13],
      [round(0.104 * slapScale * jitter(0.1) * sr), -0.09],
    ];
    for (let j = 0; j < nTotal; j++) {
      let refl = 0;
      for (const [d, g] of taps) {
        if (j >= d) refl += dry[j - d] * g;
      }
      out[j] += slapHp(slapLp(refl)) * slapGain;
    }
  }

  // =========================================================================
  // 7. MASTERING BUS (Preserve Real Blast Punch + Zero Clipping)
  // =========================================================================
  const hp = biquad("hp", Number(recipe.hpHz ?? 55), 0.707);
  const punch = biquad("peak", Number(recipe.punchFreq ?? 105), 0.85, Number(recipe.punchDb ?? 3.0));
  const presence = biquad("peak", Number(recipe.presenceFreq ?? 1500), 0.9, Number(recipe.presenceDb ?? 1.8));
  const deHarsh = biquad("peak", 3600, 1.2, Number(recipe.deHarshDb ?? -2.2));
  const lp = biquad("lp", Number(recipe.lpHz ?? 8200), 0.707);
  const masterDrive = Number(recipe.masterDrive ?? 1.55);
  const ceiling = min(0.86, max(0.35, Number(recipe.masterCeiling ?? 0.7)));
  const fadeIn = max(1, round(0.00025 * sr));
  const fadeOut = max(1, round(0.018 * sr));

  for (let j = 0; j < nTotal; j++) {
    let x = lp(deHarsh(presence(punch(hp(out[j])))));
    x = ceiling * tanh(masterDrive * x);
    x *= smoothstep(j / fadeIn) * smoothstep((nTotal - 1 - j) / fadeOut);
    out[j] = x;
  }

  return out;
}
