// Procedural fallback synthesizer for Katana weapon cues:
// - `katanaSwing`: razor-fast blade air cut
// - `katanaHit`: crisp metallic slice + tight impact transient
// - `katanaIai`: iconic steel unsheathe ring + supersonic iai flash sever
// - `katanaGale`: sweeping vortex wind slash
// - `katanaShadow`: dark phase-shifted shadow draw & sever
import { createBiquad } from "./wav-pipeline.mjs";

export const KATANA_CUES = new Set(["katanaSwing", "katanaHit", "katanaIai", "katanaGale", "katanaShadow"]);

export function synthesizeKatana(cue, seconds, variant, _loop, mix, sr) {
  const { PI, exp, sin, tanh, max, min, round } = Math;
  const tau = 2 * PI;
  const nTotal = round(seconds * sr);
  const out = new Float32Array(nTotal);

  let state = 8192347 + variant * 51827;
  for (const ch of cue) state = Math.imul(state ^ ch.charCodeAt(0), 16777619);
  function rand() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }
  const noise = () => rand() * 2 - 1;
  const jitter = (amt = 0.04) => 1 + amt * noise();
  const S = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const biquad = (kind, freq, q = 0.7071, db = 0) => createBiquad(sr, kind, freq, q, db);

  const fast = mix === "fast";
  const crowd = mix === "crowd";
  const tailScale = fast ? 0.72 : crowd ? 0.86 : 1;
  const vPitch = 1 + (variant - 1) * 0.05;

  function addLayer(at, len, level, attack, decay, gen, release = 0.25) {
    if (!level || len <= 0) return;
    const t0 = round(at * sr);
    const n = round(len * sr);
    const nA = max(1, round(attack * sr));
    const nR = max(1, round(release * n));
    const slope = exp(-decay / max(1, n));
    let g = level;
    for (let j = 0; j < n && t0 + j < nTotal; j++) {
      const env = g * S(j / nA) * S((n - j) / nR);
      if (t0 + j >= 0) out[t0 + j] += gen(j / sr, j / n, j) * env;
      g *= slope;
    }
  }

  function airSlash(at, len, fStart, fEnd, level, attack, decay, q = 1.3) {
    const a = fStart * vPitch * jitter(0.05);
    const b = fEnd * vPitch * jitter(0.05);
    const bp = biquad("bp", a, q);
    const ratio = Math.log(max(80, b) / max(80, a));
    addLayer(
      at,
      len,
      level,
      attack,
      decay,
      (_s, p, j) => {
        if ((j & 31) === 0) bp.set(a * exp(ratio * p), q);
        return tanh(bp(noise()) * 1.4);
      },
      0.28,
    );
  }

  function steelRing(at, len, baseHz, level, decay = 4.6, modes = [1, 1.72, 2.58, 3.82]) {
    const f0 = baseHz * vPitch * jitter(0.025);
    for (const [idx, ratio] of modes.entries()) {
      const hz = f0 * ratio;
      if (hz > 7200) continue;
      const p0 = rand() * tau;
      addLayer(
        at + idx * 0.001,
        len / (1 + idx * 0.25),
        level / (1 + idx * 0.58),
        0.0005,
        decay + idx * 0.8,
        (s) => sin(tau * hz * s + p0 + 0.16 * sin(tau * hz * 2.1 * s)),
        0.3,
      );
    }
  }

  function punch(at, len, fStart, fEnd, level, decay = 5.0) {
    let ph = 0;
    const a = fStart * vPitch;
    const b = fEnd * vPitch;
    addLayer(
      at,
      len,
      level,
      0.0005,
      decay,
      (s) => {
        const hz = b + (a - b) * exp(-s * 30);
        ph += (tau * hz) / sr;
        return tanh((sin(ph) + 0.28 * sin(2 * ph)) * 1.45);
      },
      0.24,
    );
  }

  switch (cue) {
    case "katanaSwing":
      airSlash(0, 0.12 * tailScale, 920, 2900, 0.34, 0.008, 4.2, 1.4);
      airSlash(0.015, 0.1 * tailScale, 2200, 620, 0.24, 0.006, 4.6, 1.1);
      steelRing(0.005, 0.09, 1480, 0.09, 6.2, [1, 1.85, 2.9]);
      break;
    case "katanaHit":
      // Crisp 0ms blade bite + tight low-mid impact + singing steel shimmer
      airSlash(0, 0.045, 3600, 1100, 0.48, 0.0004, 6.4, 1.2);
      punch(0, 0.095 * tailScale, 310, 105, 0.44, 5.2);
      steelRing(0.001, 0.18 * tailScale, 1240, 0.26, 5.0, [1, 1.66, 2.48, 3.45]);
      airSlash(0.008, 0.15 * tailScale, 1900, 480, 0.28, 0.002, 4.4, 1.0);
      break;
    case "katanaIai":
      // Unsheathe metallic glint -> supersonic flash slash -> deep snap
      steelRing(0, 0.28 * tailScale, 1620, 0.32, 3.9, [1, 1.54, 2.38, 3.52]);
      airSlash(0, 0.14, 1400, 4400, 0.42, 0.0015, 4.4, 1.35);
      punch(0.008, 0.16 * tailScale, 260, 68, 0.54, 3.8);
      airSlash(0.012, 0.28 * tailScale, 3200, 380, 0.46, 0.002, 3.6, 0.95);
      break;
    case "katanaGale":
      airSlash(0, 0.24 * tailScale, 580, 2600, 0.42, 0.012, 3.0, 1.5);
      airSlash(0.03, 0.22 * tailScale, 2400, 440, 0.4, 0.008, 3.5, 1.05);
      punch(0.01, 0.14 * tailScale, 230, 88, 0.34, 4.2);
      steelRing(0.01, 0.18 * tailScale, 1080, 0.18, 4.8, [1, 1.75, 2.62]);
      break;
    case "katanaShadow":
      // Darker phase-shifted blade sever with cold metallic resonance
      punch(0, 0.17 * tailScale, 210, 62, 0.48, 3.6);
      airSlash(0.002, 0.24 * tailScale, 2600, 340, 0.42, 0.002, 3.5, 1.25);
      steelRing(0.004, 0.25 * tailScale, 820, 0.28, 3.8, [1, 1.48, 2.18, 3.1]);
      steelRing(0.018, 0.2 * tailScale, 1340, 0.15, 4.6, [1, 1.91, 2.84]);
      break;
    default:
      throw new Error("Unknown katana cue: " + cue);
  }

  const hp = biquad("hp", fast ? 130 : 80, 0.707);
  const deHarsh = biquad("peak", 3600, 1.3, -2.2);
  const lp = biquad("lp", 7600, 0.707);
  const fadeIn = 20;
  const fadeOut = round(0.012 * sr);

  for (let j = 0; j < nTotal; j++) {
    let x = lp(deHarsh(hp(out[j])));
    x = 0.7 * tanh(1.45 * x) * S(j / fadeIn) * S((nTotal - 1 - j) / fadeOut);
    out[j] = x;
  }
  return out;
}
