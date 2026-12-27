// Original non-musical attack samples from the approved second sound pass.
// Rebuild with Node only. Each cue starts on a real game event. The two
// sustained sounds use loop points instead of a prerecorded combat sequence.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sr = 44100;
const samples = (seconds) => Math.round(seconds * sr);

function synthesize(cue, seconds, variant, loop, mix) {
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
const cues = {
  shot: [0.15, 3],
  charged: [0.21, 3],
  contact: [0.12, 2],
  pierce: [0.17, 2],
  beam: [1.52, 1, true],
  focused: [1.52, 1, true],
  laserStart: [0.21, 2],
  laserStop: [0.19, 2],
  focus: [0.18, 2],
  launch: [0.19, 3],
  ignite: [0.4, 2],
  blast: [0.48, 3],
  fireWind: [0.55, 1],
  frostWind: [0.55, 1],
  lightningWind: [0.55, 1],
  fire: [0.56, 3],
  frost: [0.34, 3],
  lightning: [0.26, 3],
  field: [0.32, 2],
  slash: [0.18, 2],
  converge: [0.38, 1],
  collapse: [0.48, 2],
  gravity: [1.58, 1, true],
  release: [0.32, 2],
  swing: [0.16, 2],
  heavySwing: [0.23, 2],
  strike: [0.3, 3],
  heavyStrike: [0.37, 3],
};
const index = [
  "// Generated by scripts/build-weapon-sfx.mjs. Offsets and durations in seconds.",
  "export const WEAPON_CUES = {",
];
const chunks = [];
let offset = 0,
  peak = 0;
// Only cues whose layers change need more PCM. Body and low-end stay intact
// when overlapping attacks call for less grain or a shorter decay.
const layered = new Set(["shot", "charged", "pierce", "launch", "blast", "fire", "frost", "lightning", "heavyStrike"]);
function append(name, mix) {
  const [length, count, loop = false] = cues[name];
  const start = offset / sr;
  for (let i = 0; i < count; i++) {
    const pcm = synthesize(name, length, i, loop, mix);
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
  return start;
}
const starts = new Map(Object.keys(cues).map((name) => [name, append(name, "normal")]));
for (const [name, start] of starts) {
  const [length, count] = cues[name];
  const crowd = layered.has(name) ? append(name, "crowd") : start;
  const fast = layered.has(name) ? append(name, "fast") : start;
  index.push(`  ${name}: { normal: ${start}, crowd: ${crowd}, fast: ${fast}, length: ${length}, count: ${count} },`);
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
console.log(`${chunks.length} samples, ${offset * 2 + 44} bytes, peak ${peak.toFixed(3)}`);
