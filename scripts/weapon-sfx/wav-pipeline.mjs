// Pure-Node WAV decoding, resampling, zero-latency trimming, loudness mastering,
// and automatic crowd/fast density derivation for external weapon SFX overrides.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";

const TWO_PI = 2 * Math.PI;

function smoothstep(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x * x * (3 - 2 * x);
}

export function createBiquad(sr, kind, freq, Q = 0.7071, gainDb = 0) {
  let y1 = 0;
  let y2 = 0;
  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  let a1 = 0;
  let a2 = 0;

  const setup = (hz, q = Q, db = gainDb) => {
    const clamped = Math.min(sr * 0.45, Math.max(20, hz));
    const w = (TWO_PI * clamped) / sr;
    const cs = Math.cos(w);
    const sn = Math.sin(w);
    const alpha = sn / (2 * q);
    if (kind === "peak") {
      const A = Math.pow(10, db / 40);
      const scale = 1 / (1 + alpha / A);
      b0 = (1 + alpha * A) * scale;
      b1 = -2 * cs * scale;
      b2 = (1 - alpha * A) * scale;
      a1 = -2 * cs * scale;
      a2 = (1 - alpha / A) * scale;
    } else if (kind === "highshelf") {
      const A = Math.pow(10, db / 40);
      const sq = 2 * Math.sqrt(A) * alpha;
      const a0 = A + 1 - (A - 1) * cs + sq;
      b0 = (A * (A + 1 + (A - 1) * cs + sq)) / a0;
      b1 = (-2 * A * (A - 1 + (A + 1) * cs)) / a0;
      b2 = (A * (A + 1 + (A - 1) * cs - sq)) / a0;
      a1 = (2 * (A - 1 - (A + 1) * cs)) / a0;
      a2 = (A + 1 - (A - 1) * cs - sq) / a0;
    } else {
      const scale = 1 / (1 + alpha);
      a1 = -2 * cs * scale;
      a2 = (1 - alpha) * scale;
      if (kind === "bp") {
        b0 = alpha * scale * Math.sqrt(Math.max(1, 2.2 * q));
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

/**
 * Decode PCM (8/16/24/32-bit) or IEEE float (32-bit) RIFF/WAVE into mono Float32Array.
 * Skips metadata chunks (LIST, JUNK, bext, cue, smpl, etc.) commonly emitted by DAWs.
 */
export function decodeWav(buffer) {
  if (buffer.length < 44) throw new Error("WAV too small");
  if (buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Unsupported file header (expected RIFF/WAVE)");
  }

  let audioFormat = 0;
  let numChannels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataSize = 0;

  let pos = 12;
  while (pos + 8 <= buffer.length) {
    const id = buffer.toString("ascii", pos, pos + 4);
    const size = buffer.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (body + size > buffer.length && id !== "data") break;

    if (id === "fmt ") {
      audioFormat = buffer.readUInt16LE(body);
      numChannels = buffer.readUInt16LE(body + 2);
      sampleRate = buffer.readUInt32LE(body + 4);
      bitsPerSample = buffer.readUInt16LE(body + 14);
      // WAVE_FORMAT_EXTENSIBLE (0xFFFE): read SubFormat GUID's first 2 bytes
      if (audioFormat === 0xfffe && size >= 40) {
        audioFormat = buffer.readUInt16LE(body + 24);
      }
    } else if (id === "data") {
      dataOffset = body;
      dataSize = Math.min(size, buffer.length - body);
      break;
    }

    pos = body + size + (size & 1);
  }

  if (dataOffset < 0 || !numChannels || !sampleRate || !bitsPerSample) {
    throw new Error("Incomplete WAV (missing fmt or data chunk)");
  }
  if (audioFormat !== 1 && audioFormat !== 3) {
    throw new Error(`Unsupported WAV format code ${audioFormat} (use PCM or IEEE Float WAV)`);
  }

  const bytesPerSample = bitsPerSample / 8;
  const frameSize = bytesPerSample * numChannels;
  const frameCount = Math.floor(dataSize / frameSize);
  const mono = new Float32Array(frameCount);

  for (let i = 0; i < frameCount; i++) {
    let sum = 0;
    const frameBase = dataOffset + i * frameSize;
    for (let ch = 0; ch < numChannels; ch++) {
      const p = frameBase + ch * bytesPerSample;
      let sample = 0;
      if (audioFormat === 3 && bitsPerSample === 32) {
        sample = buffer.readFloatLE(p);
      } else if (audioFormat === 1 && bitsPerSample === 16) {
        sample = buffer.readInt16LE(p) / 32768;
      } else if (audioFormat === 1 && bitsPerSample === 24) {
        const b0 = buffer[p];
        const b1 = buffer[p + 1];
        const b2 = buffer[p + 2];
        let v = b0 | (b1 << 8) | (b2 << 16);
        if (v & 0x800000) v |= ~0xffffff;
        sample = v / 8388608;
      } else if (audioFormat === 1 && bitsPerSample === 32) {
        sample = buffer.readInt32LE(p) / 2147483648;
      } else if (audioFormat === 1 && bitsPerSample === 8) {
        sample = (buffer[p] - 128) / 128;
      } else {
        throw new Error(`Unsupported WAV bit depth ${bitsPerSample} for format ${audioFormat}`);
      }
      sum += sample;
    }
    mono[i] = sum / numChannels;
  }

  return { samples: mono, sampleRate, channels: numChannels, bitsPerSample };
}

/** Linear-interpolated resampler with light anti-alias LP when downsampling. */
export function resampleMono(input, fromSr, toSr) {
  if (fromSr === toSr || input.length === 0) return new Float32Array(input);
  let src = input;
  if (fromSr > toSr) {
    const aa = createBiquad(fromSr, "lp", Math.min(toSr * 0.44, 19000), 0.707);
    const filtered = new Float32Array(input.length);
    for (let i = 0; i < input.length; i++) filtered[i] = aa(input[i]);
    src = filtered;
  }
  const ratio = fromSr / toSr;
  const outLen = Math.max(1, Math.round(src.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = src[Math.min(idx, src.length - 1)];
    const b = src[Math.min(idx + 1, src.length - 1)];
    out[i] = a + (b - a) * frac;
  }
  return out;
}

export function measurePcm(pcm, sr) {
  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < pcm.length; i++) {
    const v = pcm[i];
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
    sumSq += v * v;
  }
  const rms = pcm.length > 0 ? Math.sqrt(sumSq / pcm.length) : 0;
  const rmsDb = rms > 1e-7 ? 20 * Math.log10(rms) : -120;
  return { peak, rms, rmsDb, duration: pcm.length / sr };
}

/**
 * Trim leading & trailing silence for crisp 0ms combat hit response.
 * For loop cues, skip silence trimming so loop points remain intact.
 */
export function trimSilence(pcm, sr, options = {}) {
  const {
    loop = false,
    headThresholdDb = -46,
    tailThresholdDb = -54,
    headPreRollMs = 0.6,
    maxSec = 1.2,
  } = options;

  if (loop) {
    const maxLen = Math.round(maxSec * sr);
    return pcm.length > maxLen ? pcm.slice(0, maxLen) : new Float32Array(pcm);
  }

  const headThresh = Math.pow(10, headThresholdDb / 20);
  const tailThresh = Math.pow(10, tailThresholdDb / 20);
  let start = 0;
  while (start < pcm.length && Math.abs(pcm[start]) < headThresh) start++;
  if (start >= pcm.length) return new Float32Array(Math.min(pcm.length, Math.round(0.05 * sr)));

  const preRoll = Math.round((headPreRollMs / 1000) * sr);
  start = Math.max(0, start - preRoll);

  let end = pcm.length - 1;
  while (end > start && Math.abs(pcm[end]) < tailThresh) end--;
  // Keep a small natural tail room (15ms) past threshold
  end = Math.min(pcm.length, end + 1 + Math.round(0.015 * sr));

  const maxSamples = Math.round(maxSec * sr);
  const len = Math.min(maxSamples, Math.max(1, end - start));
  return pcm.slice(start, start + len);
}

/**
 * Master an external WAV take to match Pixel Rogue's weapon mix bus and
 * automatically derive `crowd` and `fast` high-density variants when needed.
 */
export function masterExternalTake(rawPcm, sr, options = {}) {
  const {
    loop = false,
    mix = "normal",
    targetRmsDb = -16.5,
    maxPeak = 0.72,
    gainDb = 0,
    hpHz = 36,
    lpHz = 12000,
    maxSec = 0.9,
    headThresholdDb = -46,
    tailThresholdDb = -54,
    fitLengthSamples = 0,
  } = options;

  const trimmed = trimSilence(rawPcm, sr, {
    loop,
    headThresholdDb,
    tailThresholdDb,
    maxSec,
  });

  // Remove DC offset
  let mean = 0;
  for (let i = 0; i < trimmed.length; i++) mean += trimmed[i];
  mean /= Math.max(1, trimmed.length);

  // Mix-specific high-density adaptation (only applied automatically when deriving)
  const effectiveHp = mix === "fast" ? Math.max(hpHz, 95) : mix === "crowd" ? Math.max(hpHz, 62) : hpHz;
  const effectiveLp = mix === "fast" ? Math.min(lpHz, 7200) : mix === "crowd" ? Math.min(lpHz, 8500) : lpHz;
  const mixGainDb = mix === "fast" ? -2.2 : mix === "crowd" ? -1.1 : 0;
  const tailScale = mix === "fast" ? 0.68 : mix === "crowd" ? 0.84 : 1;

  const hp = createBiquad(sr, "hp", effectiveHp, 0.707);
  const lp = createBiquad(sr, "lp", effectiveLp, 0.707);

  const work = new Float32Array(trimmed.length);
  for (let i = 0; i < trimmed.length; i++) {
    work[i] = lp(hp(trimmed[i] - mean));
  }

  // Compute active RMS (samples above -36 dB of peak) so long tails don't over-boost impacts
  let rawPeak = 0;
  for (let i = 0; i < work.length; i++) rawPeak = Math.max(rawPeak, Math.abs(work[i]));
  const gate = rawPeak * 0.02;
  let activeSq = 0;
  let activeCount = 0;
  for (let i = 0; i < work.length; i++) {
    if (Math.abs(work[i]) >= gate) {
      activeSq += work[i] * work[i];
      activeCount++;
    }
  }
  const activeRms = activeCount > 0 ? Math.sqrt(activeSq / activeCount) : 0;
  const targetRms = Math.pow(10, targetRmsDb / 20);
  const autoGain = activeRms > 1e-6 ? Math.min(6, Math.max(0.15, targetRms / activeRms)) : 1;
  const totalGain = autoGain * Math.pow(10, (gainDb + mixGainDb) / 20);

  // Apply gain + smooth soft-ceiling saturation (transparent below 75% of maxPeak)
  const ceiling = Math.min(0.95, Math.max(0.2, maxPeak));
  const knee = ceiling * 0.75;
  const fadeInSamples = loop ? 1 : Math.min(work.length, Math.max(1, Math.round(0.0007 * sr)));
  const fadeOutSamples = loop ? 1 : Math.min(work.length, Math.max(1, Math.round(0.014 * sr)));
  const tightEnd = loop ? work.length : Math.max(fadeOutSamples + 8, Math.round(work.length * tailScale));

  for (let i = 0; i < work.length; i++) {
    let x = work[i] * totalGain;
    const abs = Math.abs(x);
    if (abs > knee) {
      const over = (abs - knee) / (ceiling - knee);
      const shaped = knee + (ceiling - knee) * Math.tanh(over);
      x = Math.sign(x) * shaped;
    }
    if (!loop) {
      if (i < fadeInSamples) x *= smoothstep(i / fadeInSamples);
      if (i >= tightEnd) {
        x = 0;
      } else if (i > tightEnd - fadeOutSamples) {
        x *= smoothstep((tightEnd - i) / fadeOutSamples);
      }
    }
    work[i] = x;
  }

  const sliced = loop ? work : work.slice(0, tightEnd);
  if (fitLengthSamples > 0) {
    const out = new Float32Array(fitLengthSamples);
    const copyLen = Math.min(sliced.length, fitLengthSamples);
    out.set(sliced.subarray(0, copyLen), 0);
    if (!loop && sliced.length > fitLengthSamples) {
      const ramp = Math.min(fitLengthSamples, Math.round(0.012 * sr));
      for (let i = 0; i < ramp; i++) {
        out[fitLengthSamples - ramp + i] *= smoothstep((ramp - 1 - i) / ramp);
      }
    }
    return out;
  }
  return sliced;
}

/**
 * Load optional per-cue tuning config from `assets/audio/weapons/overrides.json`.
 */
export function loadOverridesConfig(sourceDir) {
  const file = resolve(sourceDir, "overrides.json");
  if (!existsSync(file)) return {};
  const raw = JSON.parse(readFileSync(file, "utf8"));
  if (!raw || typeof raw !== "object") return {};
  return raw;
}

function naturalCompare(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/**
 * Discover external WAV takes for a cue.
 * Supported filenames under `assets/audio/weapons/` or `assets/audio/weapons/<group>/`:
 *   - `<cue>.wav`, `<cue>-01.wav`, `<cue>_01.wav`, `<cue>-1.wav`
 *   - Optional mix-specific overrides: `<cue>--crowd-01.wav`, `<cue>--fast-01.wav`
 */
export function discoverExternalTakes(sourceDir, cueName, group) {
  const result = { normal: [], crowd: [], fast: [] };
  if (!existsSync(sourceDir)) return result;

  const candidateDirs = [];
  if (group) {
    const groupDir = join(sourceDir, group);
    if (existsSync(groupDir)) candidateDirs.push(groupDir);
  }
  candidateDirs.push(sourceDir);

  const escaped = cueName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const normalRe = new RegExp(`^${escaped}(?:[-_]\\d+)?\\.wav$`, "i");
  const mixRe = new RegExp(`^${escaped}--(crowd|fast)(?:[-_]\\d+)?\\.wav$`, "i");

  for (const dir of candidateDirs) {
    const entries = readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isFile() && extname(d.name).toLowerCase() === ".wav")
      .map((d) => d.name)
      .sort(naturalCompare);

    for (const file of entries) {
      const mixMatch = file.match(mixRe);
      if (mixMatch) {
        result[mixMatch[1].toLowerCase()].push(join(dir, file));
        continue;
      }
      if (normalRe.test(file)) {
        result.normal.push(join(dir, file));
      }
    }
    // Prefer group folder exclusively if it already defines normal takes for this cue
    if (result.normal.length > 0) break;
  }

  return result;
}
