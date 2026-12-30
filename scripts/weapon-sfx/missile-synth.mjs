// High-impact procedural fallback synthesizer for Missile weapon impact cues:
// - `blast`: main warhead hit (0ms armor crack -> 11ms bloom -> sub-bass punch -> fireball & shrapnel)
// - `blastMicro`: swarm micro-missile hit (HPF 145Hz crisp pop, never competes with main sub-bass)
// - `blastIon`: ion-arc resonance impact layer (high-voltage whip & electrostatic crackle)
//
// Any cue can be overridden transparently by placing WAV takes in `assets/audio/weapons/missile/`.
import { createBiquad } from "./wav-pipeline.mjs";

export const MISSILE_IMPACT_CUES = new Set(["blast", "blastMicro", "blastIon"]);

export function synthesizeMissileImpact(cue, seconds, variant, loop, mix, sr) {
  const { PI, exp, cos, sin, tanh, max, min, sqrt, round, pow } = Math;
  const tau = 2 * PI;
  const pad = loop ? 0.2 : 0;
  const nTotal = round((seconds + 2 * pad) * sr) + 1;
  const out = new Float32Array(nTotal);

  let state = 4918273 + variant * 41957;
  for (const ch of cue) state = Math.imul(state ^ ch.charCodeAt(0), 16777619);
  function rand() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }
  const noise = () => rand() * 2 - 1;
  const jitter = (n = 0.04) => 1 + n * noise();
  const S = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const biquad = (kind, freq, Q = 0.7071, gainDb = 0) => createBiquad(sr, kind, freq, Q, gainDb);

  function addLayer(at, len, level, attack, decay, gen, release = 0.25) {
    if (!level || len <= 0) return;
    const t0 = round((at + pad) * sr);
    const n = round(len * sr);
    const nA = max(1, round(attack * sr));
    const nR = max(1, round(release * n));
    const slope = exp(-decay / max(1, n));
    let gain = level;
    for (let j = 0; j < n && t0 + j < out.length; j++) {
      const env = gain * S(j / nA) * S((n - j) / nR);
      const v = gen(j / sr, j / n, j) * env;
      if (t0 + j >= 0) out[t0 + j] += v;
      gain *= slope;
    }
  }

  // Short metallic/ceramic comb resonator for crisp impact transient & arc whip
  function combSnap(at, len, delayMs, feedback, level, hpHz, lpHz, decay = 5.0, exciteDur = 0.012) {
    const dSamples = max(6, round((delayMs * jitter(0.025) * sr) / 1000));
    const buf = new Float32Array(dSamples);
    let idx = 0;
    let damp = 0;
    const hp = biquad("hp", hpHz, 0.707);
    const lp = biquad("lp", lpHz, 0.8);
    addLayer(
      at,
      len,
      level,
      0.0004,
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

  // Filtered noise burst with smooth exponential frequency sweep & organic grit
  function blastNoise(at, len, fStart, fEnd, level, attack, decay, q = 0.9, grit = 0.35, release = 0.26) {
    const a = fStart * jitter(0.05);
    const b = fEnd * jitter(0.05);
    const bp = biquad("bp", a, q);
    const lp = biquad("lp", min(14000, max(900, a * 2.1)), 0.75);
    const mod = biquad("bp", 54 * jitter(0.3), 0.85);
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
          lp.set(min(14000, max(700, hz * 2.2)), 0.75);
        }
        const raw = lp(bp(noise()));
        return tanh(raw * (1.2 + grit * 1.4)) * (1 + grit * 0.45 * tanh(mod(noise())));
      },
      release,
    );
  }

  // Physical pitch-drop impact body (chest thump / pop)
  function subPunch(at, len, fStart, fEnd, level, attack, decay, dropRate = 18, drive = 1.65) {
    const a = fStart * jitter(0.03);
    const b = fEnd * jitter(0.03);
    let ph = 0;
    addLayer(
      at,
      len,
      level,
      attack,
      decay,
      (s) => {
        const hz = b + (a - b) * exp(-s * dropRate);
        ph += (tau * hz) / sr;
        const body = sin(ph) + 0.34 * sin(2 * ph + 0.35) + 0.14 * sin(3 * ph + 0.8);
        return tanh(body * drive);
      },
      0.22,
    );
  }

  // Crisp micro-shrapnel / spark bursts
  function debris(at, len, count, fLo, fHi, level, width = 0.022) {
    for (let k = 0; k < count; k++) {
      const frac = (k + rand() * 0.75) / count;
      const hz = fLo + (fHi - fLo) * rand();
      const dt = at + frac * len;
      const g = level * (1 - 0.55 * frac) * (0.72 + 0.55 * rand());
      const bp = biquad("bp", hz, 1.8 + rand() * 2.2);
      addLayer(
        dt,
        width * (0.65 + 0.7 * rand()),
        g,
        0.0005,
        5.5,
        () => tanh(bp(noise()) * 1.9),
        0.3,
      );
    }
  }

  const fast = mix === "fast";
  const crowd = mix === "crowd";
  const tailScale = fast ? 0.66 : crowd ? 0.83 : 1;
  const detail = fast ? 0.45 : crowd ? 0.65 : 1;
  const vPitch = 1 + (variant - 1) * 0.045;

  let hpHz = 36;
  let lpHz = 6200;
  let warmFreq = 115;
  let warmDb = 2.4;
  let masterDrive = 1.48;
  let masterCeiling = 0.72;

  switch (cue) {
    case "blast": {
      // 1. 0ms Armor-piercing impact crack (makes hit register instantly on contact frame)
      combSnap(0, 0.045, 0.78 / vPitch, 0.64, 0.46, 900, 5600, 7.5, 0.007);
      blastNoise(0, 0.042, 2600 * vPitch, 780, 0.42, 0.0004, 6.2, 0.85, 0.48, 0.25);

      // 2. Immediate chest-thump sub punch (190Hz -> 46Hz fast drop, clean low weight)
      subPunch(0.001, 0.21 * tailScale, 195 * vPitch, 46, 0.62, 0.0008, fast ? 4.4 : 3.2, 24, 1.75);

      // 3. 11ms-delayed warhead bloom (classic pre-impact -> detonation separation = huge punch!)
      blastNoise(0.01, 0.31 * tailScale, 520 * vPitch, 92, 0.48, 0.004, fast ? 4.3 : 3.1, 0.78, 0.42, 0.34);
      blastNoise(0.013, 0.24 * tailScale, 1450 * vPitch, 260, 0.34, 0.003, 3.8, 0.95, 0.36, 0.3);
      // Low-mid rumble tail (tightened under crowd/fast so consecutive blasts stay distinct)
      blastNoise(0.022, 0.4 * tailScale, 165, 58, fast ? 0.22 : 0.34, 0.014, fast ? 4.2 : 2.9, 0.82, 0.3, 0.42);

      // 4. Shrapnel & hot-metal crackle
      debris(0.018, 0.23 * tailScale, fast ? 4 : 9, 1300, 4400, 0.22 * detail, 0.024);

      hpHz = fast ? 68 : crowd ? 52 : 36;
      lpHz = fast ? 5400 : 6400;
      warmFreq = 105;
      warmDb = fast ? 1.2 : 2.6;
      masterDrive = 1.52;
      masterCeiling = 0.72;
      break;
    }

    case "blastMicro": {
      // Crisp, snappy swarm cluster pop — HPF >= 145Hz so it NEVER muddies main `blast` sub-bass!
      combSnap(0, 0.028, 0.52 / vPitch, 0.58, 0.44, 1200, 6200, 8.2, 0.005);
      subPunch(0, 0.095 * tailScale, 390 * vPitch, 142, 0.5, 0.0005, 5.2, 34, 1.5);
      blastNoise(0.003, 0.145 * tailScale, 1680 * vPitch, 380, 0.38, 0.0012, 4.8, 0.92, 0.32, 0.3);
      debris(0.01, 0.11 * tailScale, fast ? 3 : 6, 1800, 5200, 0.18 * detail, 0.016);

      hpHz = fast ? 180 : 145;
      lpHz = 6800;
      warmFreq = 260;
      warmDb = 1.4;
      masterDrive = 1.38;
      masterCeiling = 0.62;
      break;
    }

    case "blastIon": {
      // High-voltage plasma arc whip + electrostatic crackle layered on ion detonations
      combSnap(0, 0.085 * tailScale, 1.42 / vPitch, 0.82, 0.42, 850, 6200, 5.4, 0.011);
      // Resonant electric whip sweep (rapid descending harmonic zap)
      let ph = rand() * tau;
      const zapBp = biquad("bp", 1600, 1.4);
      addLayer(
        0.001,
        0.16 * tailScale,
        0.38,
        0.0006,
        4.6,
        (s) => {
          const hz = (420 + 1850 * exp(-s * 34)) * vPitch;
          ph += (tau * hz) / sr;
          const arc = sin(ph) + 0.55 * sin(2.03 * ph) + 0.35 * sin(3.97 * ph) + 0.25 * noise();
          return tanh(zapBp(arc) * 1.7);
        },
        0.28,
      );
      // Fast electrostatic crackle cluster
      debris(0.004, 0.2 * tailScale, fast ? 5 : 11, 2100, 5800, 0.28 * detail, 0.014);
      blastNoise(0.008, 0.19 * tailScale, 2800 * vPitch, 950, 0.24 * detail, 0.002, 4.4, 1.35, 0.4, 0.32);

      hpHz = 220;
      lpHz = 7600;
      warmFreq = 1850;
      warmDb = 1.8;
      masterDrive = 1.42;
      masterCeiling = 0.64;
      break;
    }

    default:
      throw new Error("Unknown missile impact cue: " + cue);
  }

  const hp = biquad("hp", hpHz, 0.707);
  const warm = biquad("peak", warmFreq, 0.9, warmDb);
  const deHarsh = biquad("peak", 3300, 1.3, -2.6);
  const lp = biquad("lp", lpHz, 0.707);
  const fadeIn = 22; // ~0.5ms ultra-snappy onset with zero click
  const fadeOut = round(0.014 * sr);
  const lenS = round(seconds * sr);

  for (let j = 0; j < nTotal; j++) {
    let x = lp(deHarsh(warm(hp(out[j]))));
    x = masterCeiling * tanh(masterDrive * x);
    const k = j - round(pad * sr);
    if (!loop && k >= 0 && k < lenS) {
      x *= S(k / fadeIn) * S((lenS - 1 - k) / fadeOut);
    }
    out[j] = x;
    if (!Number.isFinite(out[j])) throw new Error(`Nonfinite missile sample ${cue} @ ${j}`);
  }

  return out.slice(round(pad * sr), round(pad * sr) + lenS);
}
