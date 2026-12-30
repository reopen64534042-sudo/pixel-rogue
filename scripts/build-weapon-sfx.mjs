// Original non-musical attack samples from the approved second sound pass.
// Rebuild with Node only. Each cue starts on a real game event. The two
// sustained sounds use loop points instead of a prerecorded combat sequence.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { CUE_CATALOG, CUE_NAMES } from "./weapon-sfx/catalog.mjs";
import {
  decodeWav,
  discoverExternalTakes,
  loadOverridesConfig,
  masterExternalTake,
  measurePcm,
  resampleMono,
  trimSilence,
} from "./weapon-sfx/wav-pipeline.mjs";
import { MISSILE_IMPACT_CUES, synthesizeMissileImpact } from "./weapon-sfx/missile-synth.mjs";
import { KATANA_CUES, synthesizeKatana } from "./weapon-sfx/katana-synth.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sr = 44100;
const samples = (seconds) => Math.round(seconds * sr);

const LASER_CUES = new Set([
  "beam",
  "focused",
  "laserStart",
  "laserStop",
  "focus",
  "laserCollapse",
  "laserMeltdown",
  "laserScatter",
  "laserEcho",
]);

function synthesizeLaser(cue, seconds, variant, loop, mix) {
  const { PI, exp, cos, sin, tanh, max, min, sqrt, round, pow } = Math;
  const tau = 2 * PI;
  const pad = loop ? 0.45 : 0;
  const life = seconds + 2 * pad;
  const nTotal = samples(life) + 1;
  const out = new Float32Array(nTotal);

  let state = 9182731 + variant * 31337;
  for (const ch of cue) state = Math.imul(state ^ ch.charCodeAt(0), 16777619);
  function rand() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }
  const noise = () => rand() * 2 - 1;
  const jitter = (n = 0.035) => 1 + n * noise();
  const S = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

  function biquad(kind, freq, Q = 0.7071, gainDb = 0) {
    let y1 = 0,
      y2 = 0,
      b0 = 1,
      b1 = 0,
      b2 = 0,
      a1 = 0,
      a2 = 0;
    const setup = (hz, q = Q, db = gainDb) => {
      const clamped = min(19500, max(20, hz));
      const w = (tau * clamped) / sr;
      const cs = cos(w);
      const sn = sin(w);
      const alpha = sn / (2 * q);
      if (kind === "peak") {
        const A = pow(10, db / 40);
        const scale = 1 / (1 + alpha / A);
        b0 = (1 + alpha * A) * scale;
        b1 = -2 * cs * scale;
        b2 = (1 - alpha * A) * scale;
        a1 = -2 * cs * scale;
        a2 = (1 - alpha / A) * scale;
      } else {
        const scale = 1 / (1 + alpha);
        a1 = -2 * cs * scale;
        a2 = (1 - alpha) * scale;
        if (kind === "bp") {
          // Constant-skirt-energy bandpass normalized for smooth sweeps
          b0 = alpha * scale * sqrt(max(1, 2.2 * q));
          b1 = 0;
          b2 = -b0;
        } else if (kind === "hp") {
          b0 = (1 + cs) * 0.5 * scale;
          b1 = -b0 * 2;
          b2 = b0;
        } else {
          b0 = (1 - cs) * 0.5 * scale;
          b1 = b0 * 2;
          b2 = b0;
        }
      }
    };
    setup(freq, Q, gainDb);
    const read = (x) => {
      const v = x * b0 + y1;
      y1 = x * b1 - v * a1 + y2;
      y2 = x * b2 - v * a2;
      return v;
    };
    read.set = setup;
    return read;
  }

  function addLayer(at, len, level, attack, decay, gen, release = 0.22) {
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

  // Short damped metallic/magnetic chamber comb resonator — turns raw impulses &
  // plasma bursts into realistic physical sci-fi hardware (rail barrels, shutters, coils).
  function combHit(at, len, delayMs, feedback, level, exciteHp = 400, exciteLp = 4200, decay = 4.2, exciteDur = 0.018) {
    const dSamples = max(8, round((delayMs * jitter(0.015) * sr) / 1000));
    const buf = new Float32Array(dSamples);
    let idx = 0;
    let dampState = 0;
    const hp = biquad("hp", exciteHp, 0.707);
    const lp = biquad("lp", exciteLp, 0.75);
    const exN = max(1, round(exciteDur * sr));
    addLayer(
      at,
      len,
      level,
      0.0006,
      decay,
      (s, p, j) => {
        const ex = j < exN ? lp(hp(noise())) * (1 - j / exN) : 0;
        const delayed = buf[idx];
        dampState = dampState * 0.42 + delayed * 0.58; // warm metallic damping
        const y = ex + feedback * dampState;
        buf[idx] = tanh(y * 1.15);
        idx = (idx + 1) % dSamples;
        return y;
      },
      0.28,
    );
  }

  // High-voltage electrostatic micro-sparks (sparse crackling arcs, NOT smooth noise).
  function sparks(at, len, density, fLo, fHi, level, decay = 3.5) {
    const bp = biquad("bp", sqrt(fLo * fHi), 1.1);
    const lp = biquad("lp", fHi, 0.75);
    let hold = 0;
    addLayer(
      at,
      len,
      level,
      0.001,
      decay,
      (s, p) => {
        if (rand() < density * (1 - 0.55 * p)) {
          hold = (rand() * 2 - 1) * (0.65 + 0.35 * rand());
        } else {
          hold *= 0.72;
        }
        return lp(bp(tanh(hold * 2.4)));
      },
      0.24,
    );
  }

  // Swept flanger/comb phase-tear for optical cloak / electromagnetic warp (zero cartoon synth tone).
  function phaseTear(at, len, delayStartMs, delayEndMs, feedback, level, fLo = 420, fHi = 3600, attack = 0.01, decay = 2.8) {
    const maxD = max(32, round((max(delayStartMs, delayEndMs) * 1.25 * sr) / 1000) + 4);
    const ring = new Float32Array(maxD);
    let write = 0;
    let lpState = 0;
    const hp = biquad("hp", fLo, 0.75);
    const lp = biquad("lp", fHi, 0.75);
    const d0 = (delayStartMs * jitter(0.03) * sr) / 1000;
    const d1 = (delayEndMs * jitter(0.03) * sr) / 1000;
    addLayer(
      at,
      len,
      level,
      attack,
      decay,
      (s, p) => {
        const x = lp(hp(noise()));
        const d = d0 + (d1 - d0) * pow(p, 0.75);
        const readPos = (write - d + maxD * 4) % maxD;
        const i0 = Math.floor(readPos);
        const frac = readPos - i0;
        const tap = ring[i0] * (1 - frac) + ring[(i0 + 1) % maxD] * frac;
        lpState = lpState * 0.35 + tap * 0.65;
        const y = x + feedback * lpState;
        ring[write] = tanh(y * 1.1);
        write = (write + 1) % maxD;
        return y;
      },
      0.34,
    );
  }

  // Coherent 130 Hz weapon-core surge/sag — matches `beam`'s exact physical oscillator
  // DNA so ignite/stop feel like ONE unified piece of hardware turning on and off.
  function weaponCore(at, len, pitchStart, pitchEnd, level, attack, decay, drive = 1.9, lpHz = 1150, release = 0.3) {
    const base = 130 * jitter(0.01);
    const lp = biquad("lp", lpHz, 0.8);
    let ph = rand() * tau;
    addLayer(
      at,
      len,
      level,
      attack,
      decay,
      (s, p) => {
        const mult = pitchStart + (pitchEnd - pitchStart) * (1 - exp(-p * 4.5));
        const hz = base * mult;
        ph += (tau * hz) / sr;
        const raw =
          0.5 * sin(ph + 0.32 * sin(2 * ph)) +
          0.42 * sin(2 * ph + 0.25 * sin(3 * ph)) +
          0.26 * sin(3 * ph) +
          0.18 * sin(4 * ph);
        return lp(tanh(raw * drive));
      },
      release,
    );
  }

  // Filtered warm plasma turbulence / pressurized thermal roar (mid-band focused, non-fatiguing).
  function plasmaAir(at, len, fStart, fEnd, level, attack = 0.003, decay = 3.5, q = 1.05, crackle = 0.24, release = 0.25) {
    const a = fStart * jitter(0.035);
    const b = fEnd * jitter(0.035);
    const bp = biquad("bp", a, q);
    const lp = biquad("lp", max(1400, max(a, b) * 1.35), 0.72);
    const lfo = biquad("bp", 125 * jitter(0.25), 0.9);
    const tilt = Math.log(max(40, b) / max(40, a));
    addLayer(
      at,
      len,
      level,
      attack,
      decay,
      (s, p, j) => {
        if ((j & 15) === 0) bp.set(a * exp(tilt * p));
        return lp(bp(noise())) * (1 + crackle * tanh(lfo(noise()) * 1.5));
      },
      release,
    );
  }

  // Tight physical sub-concussion (clean chest thump, fast decay, NOT a boomy drum kick).
  function subShock(at, len, fStart, fEnd, level, attack = 0.0012, decay = 5.2) {
    const f0 = fStart * jitter(0.02);
    const f1 = fEnd * jitter(0.02);
    let ph = 0;
    addLayer(
      at,
      len,
      level,
      attack,
      decay,
      (s, p) => {
        const hz = f1 + (f0 - f1) * exp(-p * 6.5);
        ph += (tau * hz) / sr;
        return tanh(1.35 * (sin(ph) + 0.22 * sin(2 * ph) * (1 - p)));
      },
      0.22,
    );
  }

  // Coherent high-velocity laser lance pulse — harmonic-locked energy discharge with
  // smooth electromagnetic Doppler sweep & pulse-width grit (pure energy beam, NOT a gunshot!).
  function energyLance(at, len, fStart, fEnd, level, attack, decay, drive = 2.1, flutterHz = 36, lpHz = 3600, release = 0.34) {
    const f0 = fStart * jitter(0.015);
    const f1 = fEnd * jitter(0.015);
    const lp = biquad("lp", lpHz, 0.78);
    const modFilt = biquad("bp", 75, 0.9);
    let ph = rand() * tau;
    addLayer(
      at,
      len,
      level,
      attack,
      decay,
      (s, p) => {
        // Fast initial energy-compression lock, then gradual pitch settle (no cartoon slide-whistle!)
        const hz = f1 + (f0 - f1) * exp(-p * 7.5);
        ph += (tau * hz) / sr;
        const turb = tanh(modFilt(noise()) * 1.4);
        const flutter = 0.86 + 0.14 * sin(tau * flutterHz * s + 0.3 * turb);
        const raw =
          0.46 * sin(ph + 0.35 * sin(2 * ph)) +
          0.4 * sin(2 * ph + 0.28 * sin(3 * ph)) +
          0.3 * sin(3 * ph + 0.18 * sin(4 * ph)) +
          0.22 * sin(4 * ph + 0.14 * turb) +
          0.14 * sin(5 * ph);
        return lp(tanh(raw * drive)) * flutter;
      },
      release,
    );
  }

  const fast = mix === "fast";
  const crowd = mix === "crowd";
  const detail = fast ? 0.8 : crowd ? 0.86 : 1.0;
  let ceilHz = 4300;

  switch (cue) {
    case "beam":
    case "focused": {
      const isFocused = cue === "focused";
      ceilHz = isFocused ? 4500 : 3900;
      // Quantize EVERY periodic oscillator to exact integer cycles over `seconds` (1.60s).
      // Hardcore sci-fi magnetic particle-beam: tight 130 Hz electromagnetic core +
      // pressurized mid-band ionized particle stream, calibrated as a comfortable bed
      // that never fatigues during sustained fire and never masks combat transients.
      const baseCycle = 1 / seconds;
      const quant = (hz) => Math.max(1, round(hz / baseCycle)) * baseCycle;

      const f0 = quant(130); // tight electromagnetic core (less sub-drone than 95 Hz)
      const f2 = quant(f0 * 2); // 260 Hz accelerator body
      const f3 = quant(f0 * 3); // 390 Hz magnetic torque
      const f4 = quant(f0 * 4); // 520 Hz plasma carrier
      const f6 = quant(f0 * 6); // 780 Hz focused coil resonance
      const f8 = quant(f0 * 8); // 1040 Hz overcharge harmonic
      const detune = baseCycle * 2; // 1.25 Hz slow phase drift
      const coilPulseHz = quant(isFocused ? 30 : 20); // crisp sci-fi accelerator flutter
      const flowHz = quant(isFocused ? 3.125 : 1.875);

      const coreLp = biquad("lp", isFocused ? 1350 : 880, 0.82);
      const midResLp = biquad("lp", isFocused ? 2350 : 1550, 0.8);
      const bpRoar = biquad("bp", isFocused ? 1350 : 980, 0.92);
      const bpPlasma = biquad("bp", isFocused ? 2650 : 2100, 1.05);
      const modTurb = biquad("bp", isFocused ? 74 : 46, 0.9);
      const modGran = biquad("bp", isFocused ? 190 : 120, 1.0);

      for (let j = 0; j < nTotal; j++) {
        const s = (j - samples(pad)) / sr;
        const w0 = tau * f0 * s;
        const w2 = tau * f2 * s;
        const w3 = tau * f3 * s;
        const w4 = tau * f4 * s;

        const turb = tanh(modTurb(noise()) * 1.6);
        const gran = tanh(modGran(noise()) * 1.7);
        const pulse = (isFocused ? 0.84 : 0.91) + (isFocused ? 0.16 : 0.09) * sin(tau * coilPulseHz * s + 0.35 * turb);

        // Tight saturated electromagnetic ray core (authoritative, never boomy foghorn)
        const rawCore =
          0.46 * sin(w0 + 0.36 * sin(w2) + 0.14 * turb) +
          0.44 * sin(w2 + 0.32 * sin(w3) + 0.16 * gran) +
          0.28 * sin(tau * (f3 + detune) * s + 0.22 * sin(w2)) +
          0.22 * sin(tau * (f4 - detune) * s + 0.18 * turb);
        const core = coreLp(tanh(rawCore * (isFocused ? 2.25 : 1.75))) * (isFocused ? 0.165 : 0.14);

        // Focused electromagnetic compression resonance (taut mid-band intensity)
        const rawMid =
          (isFocused ? 0.115 : 0.036) * sin(tau * f6 * s + 0.36 * sin(w2) + 0.2 * turb) +
          (isFocused ? 0.072 : 0.014) * sin(tau * (f8 + detune) * s + 0.22 * sin(w3));
        const resonance = midResLp(tanh(rawMid * 1.6)) * pulse;

        // Pressurized ionized particle stream (warm mid-band ray flow, zero harsh high fizz)
        const stream =
          bpRoar(noise()) * (isFocused ? 0.074 : 0.056) * (0.85 + 0.26 * turb) +
          bpPlasma(noise()) * (isFocused ? 0.058 : 0.036) * (0.76 + 0.36 * gran);

        const breathe = 0.95 + 0.05 * sin(tau * flowHz * s + 0.3);
        out[j] = (core + resonance + stream) * breathe * (isFocused ? 0.54 : 0.48);
      }
      break;
    }

    case "laserStart": {
      // Hardware-grade emitter engage: mechanical-magnetic aperture snap + pressurized
      // plasma ignition + direct lock-in to the 130 Hz beam core. ZERO cartoon pitch-pew!
      ceilHz = 4200;
      const vShift = variant === 0 ? 1.0 : variant === 1 ? 1.035 : 0.965;
      // 1. Tight armored emitter shutter / magnetic relay snap (0..26ms)
      combHit(0, 0.055, 1.45 / vShift, 0.64, 0.3 * detail, 650, 3900, 6.0, 0.009);
      // 2. High-voltage arc ignition spark (0..42ms)
      sparks(0, 0.065, 0.26, 1100, 3900, 0.31 * detail, 4.8);
      // 3. Fast pressurized plasma flare (no cheesy downward synth whistle!)
      plasmaAir(0.002, 0.125, 2900 * vShift, 1150 * vShift, 0.28 * detail, 0.002, 4.2, 0.85, 0.35, 0.3);
      // 4. Seamless electromagnetic core spin-up locking directly onto beam's 130 Hz axis
      weaponCore(0.004, 0.19, 0.72 * vShift, 1.0, 0.28, 0.012, 2.2, 2.0, 1250, 0.42);
      // 5. Subtle mechanical recoil weight (clean, never drum-like)
      subShock(0, 0.075, 125 * vShift, 68 * vShift, 0.22, 0.0015, 6.4);
      break;
    }

    case "laserStop": {
      // Sleek hardware emitter shutoff: beam's 130 Hz core loses magnetic tension
      // + clean pressurized thermal vent + soft shutter close. Zero rubbery "bwomp"!
      ceilHz = 3400;
      const vShift = variant === 0 ? 1.0 : 0.96;
      // 1. Magnetic containment release (subtle 1.0 -> 0.78 tension sag matching beam core)
      weaponCore(0, 0.145, 1.0 * vShift, 0.74 * vShift, 0.2, 0.004, 3.8, 1.75, 920, 0.35);
      // 2. Pressurized thermal coolant exhaust hiss
      plasmaAir(0.004, 0.175, 2350 * vShift, 680 * vShift, 0.19 * detail, 0.008, 3.2, 0.9, 0.2, 0.38);
      // 3. Soft aperture close detent
      combHit(0.018, 0.055, 2.1 / vShift, 0.52, 0.11 * detail, 480, 2200, 5.8, 0.009);
      break;
    }

    case "focus": {
      // Armored Core / Titanfall style tactical rail-lock: crisp dual mechanical-magnetic
      // clamp detents + resonant chamber lock tuned to beam's 130 Hz harmonic axis (1040/1560 Hz).
      // Cuts cleanly through `focused` without sounding like a retro beep or glassy chime!
      ceilHz = 4500;
      const vShift = variant === 0 ? 1.0 : 1.025;
      // 1. Precision double mechanical-optical iris clamp (0ms & 22ms)
      combHit(0, 0.065, 0.96 / vShift, 0.84, 0.42 * detail, 850, 4200, 5.2, 0.01);
      combHit(0.022, 0.19, 0.64 / vShift, 0.91, 0.52 * detail, 950, 4500, 3.6, 0.012);
      // 2. Crisp electromagnetic lock snap + tight resonant magnetic-chamber phase-tighten
      sparks(0.02, 0.06, 0.32, 1500, 4400, 0.26 * detail, 5.5);
      phaseTear(0.016, 0.16, 1.8 / vShift, 0.64 / vShift, 0.84, 0.3 * detail, 850, 4100, 0.004, 3.8);
      // 3. Taut harmonic lock core (1040 Hz = 8×130 Hz, heavily damped & warm-saturated)
      {
        const lp = biquad("lp", 2600, 0.8);
        const f1 = 780 * vShift;
        const f2 = 1040 * vShift;
        addLayer(
          0.022,
          0.165,
          0.26,
          0.0015,
          5.2,
          (s, p) => lp(tanh(1.65 * (0.55 * sin(tau * f1 * s) + 0.65 * sin(tau * f2 * s + 0.2 * (1 - p) * sin(tau * 260 * s))))),
          0.3,
        );
      }
      // 4. Tight low-mid mechanical latch weight
      subShock(0.02, 0.048, 175 * vShift, 86 * vShift, 0.26, 0.001, 7.2);
      break;
    }

    case "laserCollapse": {
      // Lv.11 坍缩脉冲: sleek, agile, non-fatiguing beam-compression energy lance.
      // Calibrated cleanly into the game mix (peak ~0.40, RMS ~0.072) so repeating every 1.2s
      // feels crisp and effortless without a jarring volume jump over `beam`/`focused`.
      ceilHz = 4600;
      const vShift = variant === 0 ? 1.0 : 0.975;
      // 1. Tight, clean 18ms beam-pinch intake
      weaponCore(0, 0.022, 1.0 * vShift, 1.48 * vShift, 0.14, 0.006, 0.4, 1.65, 1550, 0.2);
      phaseTear(0, 0.022, 2.8 / vShift, 0.85 / vShift, 0.7, 0.12 * detail, 600, 3400, 0.01, 0.7);
      // 2. Crisp, focused piercing energy-lance core (clean saturation, zero brickwall fuzz)
      plasmaAir(0.018, 0.026, 3900 * vShift, 1900 * vShift, 0.15 * detail, 0.0008, 7.2, 1.15, 0.2, 0.3);
      energyLance(0.019, 0.235, 340 * vShift, 260 * vShift, 0.23, 0.0018, 4.2, 1.72, 40, 3200, 0.36);
      energyLance(0.019, 0.16, 780 * vShift, 520 * vShift, 0.14 * detail, 0.0015, 5.2, 1.5, 52, 3900, 0.34);
      // 3. Sleek forward-velocity Doppler shear
      phaseTear(0.019, 0.2, 0.78 / vShift, 2.2 / vShift, 0.76, 0.19 * detail, 720, 3900, 0.002, 3.8);
      // 4. Tight, restrained energy pressure pulse (grounded, never loud boom)
      subShock(0.018, 0.14, 118 * vShift, 58 * vShift, 0.17, 0.0018, 5.0);
      // 5. Tidy ionized tail
      plasmaAir(0.022, 0.22, 2600 * vShift, 880 * vShift, 0.11 * detail, 0.003, 4.0, 1.0, 0.22, 0.38);
      break;
    }

    case "laserMeltdown": {
      // 熔断重脉冲 (180%/260% ATK): authoritative, clean superheated particle-beam discharge.
      // Calibrated alongside heavyStrike/blast (peak ~0.50, RMS ~0.098): unmistakably heavier
      // and deeper than laserCollapse, yet smooth, transparent, and never ear-blasting.
      ceilHz = 5000;
      const vShift = variant === 0 ? 1.0 : 0.98;
      // 1. Controlled containment compression (0..28ms) + crisp 4ms vacuum breath (28..32ms)
      weaponCore(0, 0.028, 1.05 * vShift, 1.72 * vShift, 0.17, 0.01, 0.35, 1.9, 1900, 0.14);
      phaseTear(0, 0.028, 3.8 / vShift, 0.72 / vShift, 0.76, 0.15 * detail, 520, 3700, 0.013, 0.6);
      // 2. Clean, coherent superheated rail-beam discharge (32..410ms)
      plasmaAir(0.032, 0.034, 4300 * vShift, 1850 * vShift, 0.19 * detail, 0.0008, 6.8, 1.05, 0.24, 0.3);
      energyLance(0.033, 0.365, 205 * vShift, 130 * vShift, 0.28, 0.0018, 3.3, 1.98, 32, 3000, 0.38);
      energyLance(0.033, 0.29, 540 * vShift, 390 * vShift, 0.18 * detail, 0.0016, 4.0, 1.75, 46, 3900, 0.36);
      energyLance(0.035, 0.2, 1040 * vShift, 780 * vShift, 0.1 * detail, 0.002, 5.0, 1.5, 58, 4300, 0.34);
      // 3. Directional high-velocity beam rip
      phaseTear(0.033, 0.31, 0.68 / vShift, 2.8 / vShift, 0.8, 0.23 * detail, 600, 4200, 0.002, 3.1);
      // 4. Sculpted energy-pressure sub-drop (deep & taut, never overpowering)
      subShock(0.032, 0.26, 114 * vShift, 44 * vShift, 0.25, 0.0018, 3.8);
      // 5. Clean thermal exhaust wake
      plasmaAir(0.036, 0.35, 3100 * vShift, 740 * vShift, 0.15 * detail, 0.004, 3.3, 0.9, 0.28, 0.4);
      break;
    }

    case "laserScatter": {
      // 紧急散射: wide directional EMP / plasma repulsor wave-cannon blast!
      // Triple-staggered high-voltage capacitor cracks + concussive air push.
      ceilHz = 4800;
      const vShift = variant === 0 ? 1.0 : 1.035;
      // 1. Staggered 3-ray plasma fan cracks (0ms, 12ms, 24ms)
      combHit(0, 0.11, 1.05 / vShift, 0.72, 0.28 * detail, 650, 4400, 5.2, 0.01);
      combHit(0.012, 0.11, 1.42 / vShift, 0.7, 0.24 * detail, 550, 4000, 5.0, 0.01);
      combHit(0.024, 0.12, 1.85 / vShift, 0.68, 0.2 * detail, 480, 3600, 4.8, 0.01);
      sparks(0, 0.14, 0.4, 1100, 4600, 0.34 * detail, 4.4);
      // 2. Wide pressurized shockwave fan + heavy knockback concussion
      plasmaAir(0.002, 0.21, 3400 * vShift, 720 * vShift, 0.38 * detail, 0.001, 4.0, 0.72, 0.42, 0.32);
      subShock(0, 0.17, 155 * vShift, 52 * vShift, 0.48, 0.001, 4.6);
      break;
    }

    case "laserEcho": {
      // 折光步: sleek hardcore sci-fi electromagnetic phase-shift tear (flanged air + static)!
      // Zero cartoon upward whistle!
      ceilHz = 4100;
      const vShift = variant === 0 ? 1.0 : 1.04;
      // 1. Swept flanger/comb phase-cloak tear (wide sci-fi holographic shift)
      phaseTear(0, 0.24, 3.6 / vShift, 0.78 / vShift, 0.86, 0.48 * detail, 460, 3900, 0.006, 2.7);
      // 2. Crisp electrostatic afterimage crackle
      sparks(0.006, 0.17, 0.26, 1200, 4000, 0.28 * detail, 3.8);
      // 3. Airy electromagnetic refractive tail
      plasmaAir(0.003, 0.22, 1400 * vShift, 3000 * vShift, 0.26 * detail, 0.012, 3.0, 1.15, 0.24, 0.36);
      break;
    }

    default:
      throw Error("Unknown laser sound " + cue);
  }

  // Hardcore sci-fi energy-ray mastering chain:
  // - Tight 44 Hz HP (clean sub)
  // - Gentle +1.8 dB low-mid warmth at 220 Hz for authoritative beam weight
  // - Smooth -4.5 dB anti-fatigue sculpt at 2.9 kHz for sustained continuous playback
  // - Steep dual-stage dark sci-fi LP (`ceilHz`) so zero piercing high-end leaks through
  const hp = biquad("hp", 44, 0.707);
  const warmth = biquad("peak", 220, 0.9, 1.8);
  const deHarsh = biquad("peak", 2900, 1.25, -4.5);
  const lp1 = biquad("lp", ceilHz, 0.707);
  const lp2 = biquad("lp", ceilHz * 1.15, 0.707);
  const fadeIn = loop ? 1 : 56; // ~1.25ms punchy yet smooth onset
  const fadeOut = loop ? 1 : 540; // ~12.2ms clean tail fade-out

  for (let j = 0; j < nTotal; j++) {
    let x = lp2(lp1(deHarsh(warmth(hp(out[j])))));
    x = 0.72 * tanh(1.42 * x);
    if (!loop) {
      const k = j - samples(pad);
      const lenS = samples(seconds);
      if (k >= 0 && k < lenS) x *= S(k / fadeIn) * S((lenS - 1 - k) / fadeOut);
    }
    out[j] = x;
    if (!Number.isFinite(out[j])) throw Error("Nonfinite laser sample " + j);
  }

  const pcm = out.slice(samples(pad), samples(pad) + samples(seconds));
  if (loop) {
    // Equal-power wrap over 140ms using pre-roll. Since every oscillator is
    // integer-cycle quantized to `seconds`, oscillators stay phase-locked while
    // filtered noise crossfades with zero audible seam.
    const overlap = samples(0.14);
    for (let j = 0; j < overlap; j++) {
      const u = pcm.length - overlap + j;
      const a = (PI * 0.5 * j) / (overlap - 1);
      pcm[u] = pcm[u] * cos(a) + out[samples(pad) - overlap + j] * sin(a);
    }
  }
  return pcm;
}

function synthesize(cue, seconds, variant, loop, mix) {
  if (LASER_CUES.has(cue)) return synthesizeLaser(cue, seconds, variant, loop, mix);
  if (MISSILE_IMPACT_CUES.has(cue)) return synthesizeMissileImpact(cue, seconds, variant, loop, mix, sr);
  if (KATANA_CUES.has(cue)) return synthesizeKatana(cue, seconds, variant, loop, mix, sr);
  const { PI, exp, cos, sin, tanh, max, min, sqrt, round, pow, floor } = Math;
  const tau = 2 * PI,
    pad = loop ? 0.45 : 0,
    life = seconds + 2 * pad;
  const out = new Float32Array(samples(life) + 1);
  let state = 1289307 + variant * 23971;
  for (const ch of cue) state = Math.imul(state ^ ch.charCodeAt(0), 16777619);
  function rand() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }
  const noise = () => rand() * 2 - 1;
  const jitter = (n = 0.06) => 1 + n * noise();
  const S = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  function filter(kind, freq, Q = 0.7071) {
    // Transposed biquad. Constant-energy resonant noise keeps small variations
    // in cutoff from turning into uncontrolled variations in amplitude.
    let y1 = 0,
      y2 = 0,
      b0,
      b1,
      b2,
      a1,
      a2;
    const setup = (hz, q = Q) => {
      const w = (tau * min(16000, max(24, hz))) / sr,
        cs = cos(w),
        alpha = sin(w) / (2 * q),
        scale = 1 / (1 + alpha);
      a1 = -2 * cs * scale;
      a2 = (1 - alpha) * scale;
      if (kind === "bp") {
        b0 = alpha * scale * sqrt((3 * (1 + alpha)) / alpha);
        b1 = 0;
        b2 = -b0;
      } else if (kind === "hp") {
        b0 = (1 + cs) * 0.5 * scale;
        b1 = -b0 * 2;
        b2 = b0;
      } else {
        b0 = (1 - cs) * 0.5 * scale;
        b1 = b0 * 2;
        b2 = b0;
      }
    };
    setup(freq);
    const read = (x) => {
      const v = x * b0 + y1;
      y1 = x * b1 - v * a1 + y2;
      y2 = x * b2 - v * a2;
      return v;
    };
    read.set = setup;
    return read;
  }
  // Soft attack in seconds and a smooth release. Delay values are relative to
  // a real shot, not to the number of monsters caught in its area.
  function layer(at, len, level, attack, decay, gen, release = 0.27) {
    if (!level || len <= 0) return;
    const t0 = round(at * sr),
      n = round(len * sr),
      nA = max(1, attack * sr),
      nR = max(1, release * n);
    const slope = exp(-decay / n);
    let gain = level;
    for (let j = 0; j < n && t0 + j < out.length; j++) {
      const a = gen(j / sr, j / n, j) * gain * S(j / nA) * S((n - j) / nR);
      if (t0 + j >= 0) out[t0 + j] += a;
      gain *= slope;
    }
  }
  // Cloth, wind, ice or grains. Two filtered independent bands and a stochastic
  // slow envelope create fine texture without a repeated digital click.
  function air(at, len, lo, hi, g, attack = 0.006, decay = 3, q = 1, grit = 0.14) {
    const rate = lo * jitter(0.061),
      end = hi * jitter(0.055),
      bp = filter("bp", rate, q),
      lp = filter("lp", max(620, rate * 1.6));
    const mod = filter("bp", 78 * jitter(0.48), 0.74);
    const tilt = Math.log(end / rate);
    layer(at, len, g, attack, decay, (s, p, j) => {
      if ((j & 31) === 0) {
        const hz = rate * exp(tilt * p);
        bp.set(hz);
        lp.set(max(480, hz * 1.68));
      }
      return lp(bp(noise())) * (1 + grit * tanh(mod(noise())));
    });
  }
  // A soft digital resonator. The contour can move in small internally smoothed
  // steps; noise alters phase continuously. No held chime above the texture.
  function shell(at, len, from, to, g, attack = 0.006, decay = 4, amount = 0.1, steps = 6) {
    const low = filter("bp", 35 * jitter(0.6), 0.84);
    const a = from * jitter(0.035),
      b = to * jitter(0.04),
      slope = tau / sr;
    let ph = rand() * PI,
      hz = a;
    layer(at, len, g, attack, decay, (s, p, j) => {
      const part = steps ? floor(p * steps) / steps : p;
      const target = b + (a - b) * pow(1 - part, 3.7);
      hz += (target - hz) * 0.013;
      const ripple = low(noise());
      ph += slope * hz * (1 + amount * 0.66 * tanh(ripple));
      return (sin(ph + 0.13 * sin(ph * 1.71)) + 0.088 * sin(2.57 * ph + 0.3)) * (1 + amount * ripple * 0.47);
    });
  }
  function grain(at, len, n, freq, level, width = 0.056) {
    for (let j = 0; j < n; j++) {
      const dt = (j + rand()) / n,
        fr = freq * jitter(0.34);
      air(
        at + dt * len,
        width * jitter(0.35),
        fr,
        fr * 0.62,
        level * (1 - 0.61 * dt),
        0.004 * jitter(0.28),
        3.6,
        1.1 + rand() * 2,
      );
    }
  }
  // A brief, damped modal resonance coupled to the striking material. Each
  // mode has its own inharmonic partials, rate of damping and onset jitter.
  function tint(at, len, freq, amount, modes = [1, 1.53, 2.34], rise = 0.007) {
    const k = freq * jitter(0.042);
    for (const [idx, ratio] of modes.entries()) {
      const hz = k * ratio * jitter(0.018),
        p = rand() * tau;
      if (hz > 2800) continue;
      const gain = amount / (1 + idx * 0.59),
        offset = idx * 0.002;
      layer(at + offset, len / (1 + idx * 0.26), gain, rise, 4.3, (s, x) => {
        const z = hz * s;
        return sin(tau * z + 0.18 * sin(2.4 * z + p) + 0.29 * sin(132 * s + p));
      });
    }
  }
  function flicker(at, len, from, to, g, n = 5) {
    const s = filter("lp", 2030, 1.05),
      e = filter("bp", 120, 1);
    const rate = from * jitter(0.13);
    let angle = rand(),
      prev = 0;
    layer(at, len, g, 0.004, 2.83, (t, p, i) => {
      const depth = (1 - p) ** 1.8,
        fr = to + (rate - to) * depth;
      if (i % Math.max(2, floor(13 + 5 * depth)) === 0) prev = noise();
      angle += ((tau * fr) / sr) * (1 + 0.32 * e(noise()));
      const envelope = 0.78 + 0.22 * sin((t / len) * tau * n + 0.54 * sin(t * 103));
      return s(0.83 * sin(angle + 0.33 * sin(angle * 2.2)) + 0.31 * prev) * envelope;
    });
  }
  // Coherent high-velocity laser lance pulse — harmonic-locked energy discharge with
  // smooth electromagnetic Doppler sweep & pulse-width grit (pure energy beam, NOT a gunshot!).
  function energyLance(at, len, fStart, fEnd, level, attack, decay, drive = 2.1, flutterHz = 36, lpHz = 3600, release = 0.34) {
    const f0 = fStart * jitter(0.015);
    const f1 = fEnd * jitter(0.015);
    const lp = biquad("lp", lpHz, 0.78);
    const modFilt = biquad("bp", 75, 0.9);
    let ph = rand() * tau;
    addLayer(
      at,
      len,
      level,
      attack,
      decay,
      (s, p) => {
        // Fast initial energy-compression lock, then gradual pitch settle (no cartoon slide-whistle!)
        const hz = f1 + (f0 - f1) * exp(-p * 7.5);
        ph += (tau * hz) / sr;
        const turb = tanh(modFilt(noise()) * 1.4);
        const flutter = 0.86 + 0.14 * sin(tau * flutterHz * s + 0.3 * turb);
        const raw =
          0.46 * sin(ph + 0.35 * sin(2 * ph)) +
          0.4 * sin(2 * ph + 0.28 * sin(3 * ph)) +
          0.3 * sin(3 * ph + 0.18 * sin(4 * ph)) +
          0.22 * sin(4 * ph + 0.14 * turb) +
          0.14 * sin(5 * ph);
        return lp(tanh(raw * drive)) * flutter;
      },
      release,
    );
  }

  const fast = mix === "fast";
  const detail = fast ? 0.48 : mix === "crowd" ? 0.58 : 0.87;
  const t = 0;
  switch (cue) {
    case "shot":
    case "charged": {
      const s = cue === "charged",
        m = jitter(0.093);
      air(t, s ? 0.16 : 0.118, (s ? 561 : 753) * m, 203, 0.159, 0.0045, 4.6, 1.27, 0.22);
      shell(
        t + 0.001,
        s ? 0.159 : 0.109,
        (s ? 226 : 279) * m,
        (s ? 104 : 136) * m,
        s ? 0.28 : 0.231,
        0.005,
        4.35,
        0.19,
        7,
      );
      air(t + 0.0007, s ? 0.096 : 0.076, 1460 * m, 611, 0.122, 0.0047, 4.8, 1.03);
      air(t + 0.02, 0.081, 533 * m, 204, 0.091, 0.005, 3.7, 2.35);
      flicker(t, s ? 0.093 : 0.069, (s ? 732 : 944) * m, s ? 266 : 391, s ? 0.139 : 0.116, 3);
      if (!fast || s || variant % 2 === 0) {
        air(t + 0.033, 0.061, 1410 * m, 730, 0.099 * detail, 0.0037, 3.84, 1.34);
        tint(t + 0.026, 0.058, s ? 443 : 547, 0.047 * detail, [1, 1.91], 0.0036);
      }
      if (s) {
        air(t + 0.012, 0.167, 262, 112, 0.092, 0.008, 3.3, 1.11, 0.18);
        shell(t + 0.014, 0.137, 170, 97, 0.11, 0.009, 3.95, 0.32, 4);
      }
      break;
    }
    case "contact":
    case "pierce": {
      const s = cue === "pierce",
        m = 0.52 * 0.93 * jitter();
      air(t, s ? 0.121 : 0.083, s ? 623 : 836, s ? 250 : 334, m * (s ? 0.111 : 0.069), 0.005, 4.7, 1.15);
      shell(t, s ? 0.105 : 0.071, s ? 216 : 310, s ? 142 : 185, m * (s ? 0.136 : 0.074), 0.004, 4.17, 0.23, 4);
      if (s) grain(t + 0.009, 0.064, 3, 1120, 0.049 * m * detail);
      break;
    }
    case "beam":
    case "focused": {
      const at = 0,
        focus = cue === "focused" ? 1 : 0;
      // A quiet ion jet under the beam. Lock changes the texture continuously.
      const a = filter("bp", 340, 1.12),
        b = filter("bp", 642, 1.52),
        c = filter("lp", 1200),
        lfo = filter("bp", 24, 0.81);
      let ph = 0,
        mod = 0;
      layer(
        at,
        life,
        0.17,
        0.049,
        0,
        (s, p, n) => {
          mod = lfo(noise());
          ph += (tau * (140 + 16 * focus + 4 * mod + 3.6 * sin(19 * s))) / sr;
          if ((n & 63) === 0) {
            a.set(293 + 79 * focus + 11 * sin(17 * s));
            b.set(534 + 279 * focus);
          }
          const cloud = c(0.244 * a(noise()) + 0.118 * b(noise()));
          const body =
            0.273 * sin(ph + 0.134 * sin(3.02 * ph)) +
            0.16 * sin(2.01 * ph + 0.23 * sin(31 * s)) +
            0.118 * sin(ph * 3.016 + 0.5);
          return (0.69 * cloud + body) * (0.82 + 0.108 * focus + 0.046 * sin(123 * s) + 0.059 * mod);
        },
        0.074,
      );
      air(at + 0.03, life, 910, 1494, 0.024, 0.12, 0.15, 0.92, 0.22);
      break;
    }
    case "laserStart":
      air(0, 0.17, 340, 917, 0.087, 0.017, 2.32, 1.53);
      flicker(0, 0.128, 567, 311, 0.071, 4);
      shell(0, 0.135, 252, 149, 0.142, 0.008, 3.52, 0.17, 9);
      break;
    case "laserStop":
      air(0, 0.157, 863, 302, 0.098, 0.029, 2.95, 1.12);
      shell(0.027, 0.12, 241, 115, 0.085, 0.009, 3.87, 0.15, 6);
      break;
    case "focus":
      air(0, 0.142, 403, 345, 0.081, 0.023, 2.54, 2.7);
      shell(0.009, 0.101, 222, 178, 0.059, 0.012, 3.1, 0.18, 8);
      break;
    case "launch":
      air(t, 0.159, 901, 352, 0.139, 0.006, 4.19, 1.22, 0.24);
      shell(t + 0.002, 0.144, 241, 127, 0.194, 0.005, 3.96, 0.18, 5);
      air(t + 0.023, 0.118, 1442, 455, 0.12 * detail, 0.007, 4.1, 1.66);
      break;
    case "ignite": {
      const fly = 0.37;
      air(t, fly, 530, 175, 0.139, 0.026, 0.61, 0.94, 0.32);
      air(t + 0.007, fly * 0.88, 1285, 636, 0.087, 0.026, 1.18, 1.13, 0.39);
      air(t + 0.021, fly * 0.86, 287, 329, 0.081, 0.039, 0.96, 1.25, 0.19);
      grain(t + 0.015, fly * 0.66, 6, 1450, 0.043, 0.057);
      shell(t + 0.004, 0.152, 197, 128, 0.079, 0.016, 2.83, 0.14, 7);
      break;
    }
    case "blast": {
      const p = jitter(0.065);
      air(t, 0.26, 746 * p, 161, 0.25, 0.0044, 4.23, 0.94, 0.26);
      air(t + 0.003, 0.14, 1380, 419, 0.14, 0.0038, 4.17, 1.38, 0.19);
      shell(t, 0.28, 194 * p, 83, 0.335, 0.0055, 3.74, 0.23, 9);
      air(t + 0.012, fast ? 0.24 : 0.37, 211, 82, 0.239, 0.012, 3.88, 1.04, 0.33);
      air(t + 0.031, 0.243, 336, 166, 0.112, 0.009, 3.48, 1.17, 0.34);
      grain(t + 0.027, 0.19, fast ? 4 : 8, 1297, 0.105 * detail, 0.078);
      air(t + 0.046, fast ? 0.235 : 0.39, 423, 94, 0.132, 0.016, 3.33, 0.88, 0.24);
      tint(t + 0.071, 0.097, 322, 0.065 * detail, [1, 1.41, 2.88]);
      break;
    }
    case "fireWind":
    case "frostWind":
    case "lightningWind": {
      const fire = cue === "fireWind",
        ice = cue === "frostWind";
      const span = 0.5,
        t = span * 0.14;
      if (fire) {
        air(t, span * 0.9, 212, 683, 0.028 * detail, 0.63 * span, 0.11, 0.87, 0.26);
      } else if (ice) {
        air(t, span * 0.91, 634, 977, 0.024 * detail, 0.58 * span, 0.33, 1.24, 0.19);
        grain(t + 0.2 * span, 0.53 * span, 3, 814, 0.024 * detail, 0.087);
      } else {
        air(t, span * 0.85, 522, 987, 0.017 * detail, span * 0.54, 0.21, 1.6, 0.32);
        shell(t + span * 0.28, 0.55 * span, 281, 413, 0.025 * detail, span * 0.34, 0.19, 0.36, 5);
      }
      break;
    }
    case "fire":
    case "frost":
    case "lightning": {
      const fire = cue === "fire",
        ice = cue === "frost",
        m = jitter(0.071);
      if (fire) {
        // A small bellows catching flame. Embers are quiet and sparse.
        air(t, fast ? 0.377 : 0.52, 497 * m, 195, 0.193, 0.073, 2.5, 0.89, 0.52);
        air(t + 0.006, 0.321, 1030, 461, 0.102, 0.033, 2.6, 1.12, 0.43);
        shell(t, 0.178, 203 * m, 113, 0.098, 0.018, 3.89, 0.36, 8);
        air(t + 0.049, 0.29, 220, 107, 0.107, 0.026, 2.89, 0.95, 0.35);
        grain(t + 0.012, 0.298, fast ? 8 : 17, 1530, 0.132 * detail, 0.045);
        grain(t + 0.073, 0.266, fast ? 4 : 8, 781, 0.104 * detail, 0.078);
        air(t + 0.096, 0.29, 693, 275, 0.144, 0.048, 2.08, 0.82, 0.47);
        air(t + 0.012, 0.137, 1650, 985, 0.077, 0.021, 2.46, 0.86, 0.28);
      } else if (ice) {
        // Pressed dry snow around a pair of damped inclusions: no glass chime.
        air(t, 0.18, 1271 * m, 573, 0.115, 0.012, 3.37, 1.08, 0.31);
        air(t + 0.01, 0.213, 631 * m, 305, 0.122, 0.008, 3.81, 1.62, 0.18);
        shell(t + 0.003, 0.109, 393 * m, 214, 0.103, 0.005, 4.08, 0.28, 7);
        for (let j = 0; j < 3; j++) {
          const dt = 0.011 + j * 0.022 * jitter(0.34),
            z = (j === 0 ? 770 : j === 1 ? 1031 : 553) * m * jitter(0.12);
          air(t + dt, 0.105, z, 0.89 * z, 0.115 / (1 + j * 0.33), 0.005, 4.24, 3.6, 0.18);
          shell(t + dt, 0.088, z * 0.97, z * 0.81, 0.051 / (1 + j * 0.32), 0.005, 3.92, 0.27, 6);
        }
        tint(t, 0.215, 579 * m, 0.112, [1, 1.46, 2.13], 0.007);
        tint(t + 0.054, 0.195, 912 * m, 0.081, [1, 1.72, 2.21], 0.007);
        tint(t + 0.121, 0.147, 766 * jitter(0.13), 0.067 * detail, [1, 1.53], 0.006);
        air(t + 0.065, 0.237, 1433, 751, 0.072, 0.031, 2.21, 1.41, 0.19);
        grain(t + 0.061, 0.195, fast ? 6 : 11, 1680, 0.082 * detail, 0.047);
      } else {
        // Short uneven current, then a muted low return. Close micro-contacts
        // form a single electrical gesture, not one spike per chained hit.
        const b = filter("bp", 822, 0.89),
          c = filter("lp", 1654),
          lfo = filter("bp", 104, 1.4);
        layer(t, 0.176, 0.259, 0.0038, 2.6, (s, p, j) => {
          if ((j & 31) === 0) b.set(1251 * m * (1 - 0.63 * p));
          const amp = 0.52 + 0.4 * sin(311 * s + sin(84 * s)) + 0.21 * lfo(noise());
          return c(b(noise())) * amp;
        });
        shell(t + 0.002, 0.146, 311 * m, 116, 0.152, 0.0046, 4.3, 0.44, 6);
        air(t, 0.174, 512, 172, 0.135, 0.005, 3.95, 0.95, 0.41);
        air(t + 0.033, 0.094, 1414, 603, 0.132, 0.004, 4.26, 1.18, 0.28);
        air(t + 0.058, 0.173, 225, 101, 0.134, 0.006, 3.64, 1.34, 0.36);
        flicker(t, 0.134, 1011 * m, 221, 0.163, 7);
        flicker(t + 0.061, 0.109, 789 * m, 218, 0.133, 5);
        air(t + 0.102, 0.093, 1072, 454, 0.102, 0.005, 4.08, 1.24, 0.39);
        grain(t + 0.007, 0.137, fast ? 5 : 10, 1636, 0.092 * detail, 0.036);
      }
      break;
    }
    case "field": {
      air(t, 0.26, 671, 329, 0.082, 0.011, 3.71, 1.63, 0.2);
      shell(t, 0.181, 317, 224, 0.109, 0.008, 3.59, 0.18, 5);
      air(t + 0.017, 0.27, 269, 155, 0.067, 0.026, 2.93, 1.17);
      air(t + 0.043, 0.11, 824, 443, 0.048, 0.007, 3.87, 2.3);
      tint(t + 0.012, 0.264, 396, 0.073, [1, 1.36, 2.28], 0.012);
      tint(t + 0.071, 0.214, 586, 0.041, [1, 1.59], 0.019);
      break;
    }
    case "slash":
      air(t, 0.14, 972 * jitter(0.28), 534, 0.034 * detail, 0.028, 2.97, 1.12, 0.28);
      air(t + 0.009, 0.083, 1311, 679, 0.027 * detail, 0.009, 3.43, 1.74, 0.14);
      break;
    case "converge": {
      const start = 0,
        span = 0.35;
      air(start, span + 0.01, 164, 621, 0.189, 0.71 * span, 0.18, 1.02, 0.21);
      air(start + 0.05, span - 0.05, 316, 861, 0.069, 0.6 * span, 0.26, 1.58);
      shell(start + 0.04, span - 0.03, 126, 244, 0.089, 0.59 * span, 0.31, 0.21, 9);
      break;
    }
    case "collapse":
      air(t, 0.44, 438, 123, 0.161, 0.008, 3.7, 0.92, 0.24);
      shell(t, 0.401, 177, 75, 0.253, 0.008, 4.24, 0.22, 10);
      air(t + 0.032, 0.392, 219, 106, 0.177, 0.014, 3.28, 1.15, 0.21);
      tint(t + 0.011, 0.353, 251, 0.067, [1, 1.41, 2.23], 0.018);
      break;
    case "gravity":
      air(t, life, 229, 145, 0.071, 0.13, 0.57, 1.49, 0.23);
      shell(t + 0.026, life, 166, 105, 0.045, 0.164, 0.47, 0.16, 15);
      air(t + 0.028, life, 559, 294, 0.038, 0.175, 0.61, 1.35, 0.21);
      break;
    case "release":
      air(t, 0.28, 347, 138, 0.084, 0.047, 3.11, 1.54, 0.2);
      break;
    case "swing":
    case "heavySwing":
    case "strike":
    case "heavyStrike": {
      const heavy = cue.startsWith("heavy"),
        rate = (variant === 1 ? 0.9 : 1) * jitter(0.056);
      const k = heavy ? 1.08 : 1;
      // Normal swings resolve immediately. Compress only the air's lead-in,
      // without scheduling a hit before collision is known.
      air(
        t,
        heavy ? 0.19 : 0.129,
        heavy ? 301 : 467,
        heavy ? 1016 : 1163,
        0.172 * k,
        heavy ? 0.044 : 0.031,
        0.97,
        1.09,
        0.24,
      );
      air(t, 0.114, 374, 196, 0.132, 0.025, 1.23, 1.14, 0.24);
      if (cue === "swing" || cue === "heavySwing") break;
      shell(
        t + 0.001,
        heavy ? 0.273 : 0.174,
        (heavy ? 201 : 257) * rate,
        (heavy ? 89 : 121) * rate,
        0.219 * k,
        0.0046,
        4.13,
        0.23,
        7,
      );
      air(t, heavy ? 0.244 : 0.157, heavy ? 659 : 720, 207, 0.132 * k, 0.0043, 3.98, 1.05, 0.27);
      for (const [n, hz] of [312, 547, 923].entries()) {
        const z = hz * (heavy ? 0.8 : 1) * rate;
        air(t + 0.002 * n, 0.159, z, 0.88 * z, 0.087 / (1 + n * 0.28), 0.005, 4.29, 3.9, 0.28);
        shell(t + 0.002 * n, 0.152, z, z * 0.91, 0.059 / (1 + 0.3 * n), 0.006, 4.75, 0.23, 8);
      }
      tint(t + 0.006, heavy ? 0.329 : 0.268, heavy ? 332 : 411 * rate, 0.144, [1, 1.86, 2.67, 3.7], 0.0054);
      tint(t + 0.024, heavy ? 0.31 : 0.223, (heavy ? 210 : 265) * rate, 0.079, [1, 1.58, 2.84], 0.012);
      air(t, 0.158, 1067, 1439, 0.076, 0.024, 3.41, 1.09, 0.27);
      if (heavy) {
        tint(t + 0.017, 0.216, 474, 0.075, [1, 1.49, 2.27], 0.009);
        air(t + 0.013, 0.27, 262, 81, 0.181, 0.012, 3.48, 0.88, 0.37);
        air(t + 0.017, 0.24, 686, 244, 0.104, 0.019, 3.85, 1.12, 0.33);
        grain(t + 0.035, 0.172, 5, 581, 0.083 * detail, 0.071);
      }
      break;
    }
    default:
      throw Error("Unknown weapon sound " + cue);
  }
  // Tight dry room. Damping before and after the shaper prevents bright
  // clipping products or a heavy LF floor, even at double cadence.
  const hp = filter("hp", 66, 0.72),
    lp = filter("lp", 2710, 0.69),
    post = filter("lp", 3750, 0.7);
  for (let j = out.length - 1; j >= 0; j--) {
    let y = out[j];
    if (j >= 371) y += 0.072 * out[j - 371];
    if (j >= 586) y -= 0.051 * out[j - 586];
    if (j >= 999) y += 0.043 * out[j - 999];
    out[j] = y;
  }
  for (let j = 0; j < out.length; j++) {
    const x = hp(lp(out[j]));
    out[j] = post(0.57 * tanh(1.78 * x)) * S(j / 180) * S((out.length - 1 - j) / 958);
    if (!Number.isFinite(out[j])) throw Error("Nonfinite " + j);
  }
  const pcm = out.slice(samples(pad), samples(pad) + samples(seconds));
  if (loop) {
    // Equal-power overlap with the pre-roll. The last sample is adjacent
    // to the first in the original noise stream even at non-native rates.
    const overlap = samples(0.12);
    for (let j = 0; j < overlap; j++) {
      const u = pcm.length - overlap + j,
        a = (PI * 0.5 * j) / (overlap - 1);
      pcm[u] = pcm[u] * cos(a) + out[samples(pad) - overlap + j] * sin(a);
    }
  }
  return pcm;
}

// Three takes for frequent attacks, two for details, one for long textures.
// Keep 10 ms of silence between slices for resampling on 48 kHz devices.
const sourceDir = resolve(root, "assets/audio/weapons");
const overrides = loadOverridesConfig(sourceDir);

const index = [
  "// Generated by scripts/build-weapon-sfx.mjs. Offsets and durations in seconds.",
  "export const WEAPON_CUES = {",
];
const chunks = [];
let offset = 0,
  peak = 0;

function roundSlotSec(sec) {
  return Math.max(0.05, Math.ceil(sec * 100) / 100);
}

// Resolve each cue once: external WAV takes in `assets/audio/weapons/` override
// procedural synthesis transparently, with automatic head trim, loudness calibration,
// and derived `crowd` / `fast` mixes.
const resolved = new Map();
for (const name of CUE_NAMES) {
  const meta = CUE_CATALOG[name];
  const cfg = { ...meta, ...(overrides[name] ?? {}) };
  const ext = discoverExternalTakes(sourceDir, name, meta.group);

  if (ext.normal.length > 0) {
    const decodedNormal = ext.normal.map((file) => {
      const wav = decodeWav(readFileSync(file));
      const resampled = resampleMono(wav.samples, wav.sampleRate, sr);
      return { file, resampled };
    });
    const maxSec = cfg.maxSec ?? Math.max(meta.length * 1.4, meta.loop ? meta.length : 0.85);
    const maxTrimmedLen = decodedNormal.reduce((acc, item) => {
      const trimmed = trimSilence(item.resampled, sr, {
        loop: meta.loop,
        headThresholdDb: cfg.headThresholdDb ?? -46,
        tailThresholdDb: cfg.tailThresholdDb ?? -54,
        maxSec,
      });
      return Math.max(acc, trimmed.length);
    }, 1);
    const length = meta.loop ? roundSlotSec(Math.min(maxSec, maxTrimmedLen / sr)) : roundSlotSec(maxTrimmedLen / sr);
    const count = decodedNormal.length;
    const decodeMix = (mix) => {
      const explicit = mix === "normal" ? [] : ext[mix];
      return Array.from({ length: count }, (_, i) => {
        const useExplicit = explicit.length > 0;
        let src = decodedNormal[i].resampled;
        if (useExplicit) {
          const explicitWav = decodeWav(readFileSync(explicit[i % explicit.length]));
          src = resampleMono(explicitWav.samples, explicitWav.sampleRate, sr);
        }
        return masterExternalTake(src, sr, {
          loop: meta.loop,
          mix: useExplicit ? "normal" : mix,
          targetRmsDb: cfg.targetRmsDb ?? -16.5,
          maxPeak: cfg.maxPeak ?? 0.72,
          gainDb: cfg.gainDb ?? 0,
          hpHz: cfg.hpHz ?? 36,
          lpHz: cfg.lpHz ?? 12000,
          maxSec: length,
          headThresholdDb: cfg.headThresholdDb ?? -46,
          tailThresholdDb: cfg.tailThresholdDb ?? -54,
          fitLengthSamples: samples(length),
        });
      });
    };
    resolved.set(name, {
      source: "wav",
      files: ext.normal,
      group: meta.group,
      label: meta.label,
      length,
      count,
      loop: meta.loop,
      layered: meta.layered,
      render: decodeMix,
    });
  } else {
    resolved.set(name, {
      source: "synth",
      files: [],
      group: meta.group,
      label: meta.label,
      length: meta.length,
      count: meta.count,
      loop: meta.loop,
      layered: meta.layered,
      render: (mix) =>
        Array.from({ length: meta.count }, (_, i) => synthesize(name, meta.length, i, meta.loop, mix)),
    });
  }
}

const statsByCue = new Map();
function append(name, mix) {
  const entry = resolved.get(name);
  const start = offset / sr;
  const takes = entry.render(mix);
  let cuePeak = 0;
  let cueRmsSq = 0;
  for (const pcm of takes) {
    const m = measurePcm(pcm, sr);
    cuePeak = Math.max(cuePeak, m.peak);
    cueRmsSq += m.rms * m.rms;
    const data = Buffer.alloc(2 * (pcm.length + samples(0.01)));
    let energy = 0;
    for (const [j, value] of pcm.entries()) {
      peak = Math.max(peak, Math.abs(value));
      energy += value * value;
      data.writeInt16LE(Math.round(value * 32767), j * 2);
    }
    if (!(energy > 0) || peak >= 1) throw Error("Invalid sound " + name);
    chunks.push(data);
    offset += data.length / 2;
  }
  if (mix === "normal") {
    const avgRms = Math.sqrt(cueRmsSq / Math.max(1, takes.length));
    statsByCue.set(name, {
      peak: cuePeak,
      rmsDb: avgRms > 1e-7 ? 20 * Math.log10(avgRms) : -120,
    });
  }
  return start;
}

const starts = new Map(CUE_NAMES.map((name) => [name, append(name, "normal")]));
let wavCueCount = 0;
for (const [name, start] of starts) {
  const entry = resolved.get(name);
  if (entry.source === "wav") wavCueCount++;
  const hasLayeredMix = entry.layered || entry.source === "wav";
  const crowd = hasLayeredMix && !entry.loop ? append(name, "crowd") : start;
  const fast = hasLayeredMix && !entry.loop ? append(name, "fast") : start;
  index.push(
    `  ${name}: { normal: ${start}, crowd: ${crowd}, fast: ${fast}, length: ${entry.length}, count: ${entry.count} },`,
  );
}
index.push("} as const;", "export type WeaponCue = keyof typeof WEAPON_CUES;", "");
const header = Buffer.alloc(44);
header.write("RIFF");
header.writeUInt32LE(36 + offset * 2, 4);
header.write("WAVEfmt ", 8);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22);
header.writeUInt32LE(sr, 24);
header.writeUInt32LE(sr * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write("data", 36);
header.writeUInt32LE(offset * 2, 40);
const dir = resolve(root, "public/assets/audio/weapons");
mkdirSync(dir, { recursive: true });
writeFileSync(resolve(dir, "attacks-v1.wav"), Buffer.concat([header, ...chunks]));
writeFileSync(resolve(root, "src/game/data/weaponSound.ts"), index.join("\n"));

console.log(
  `${chunks.length} samples (${wavCueCount} WAV overrides, ${CUE_NAMES.length - wavCueCount} synth), ${offset * 2 + 44} bytes, peak ${peak.toFixed(3)}`,
);
for (const name of ["blast", "blastMicro", "blastIon", "katanaHit", "katanaIai"]) {
  const entry = resolved.get(name);
  const st = statsByCue.get(name);
  console.log(
    `  [${entry.source.toUpperCase().padEnd(5)}] ${name.padEnd(11)} ${String(Math.round(entry.length * 1000)).padStart(3)}ms x${entry.count}  peak ${st.peak.toFixed(3)}  rms ${st.rmsDb.toFixed(1)} dB`,
  );
}
