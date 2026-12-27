import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import { KATANA_HUD } from "../hudBitmap";
import { KATANA_EDGE } from "../katanaLevelHud";
import { clamp, frac, smooth, TAU, type Ctx } from "./pixels";
import { KATANA_TINT_TIME, katanaTintReach, type Iai } from "./resources";
import { drawKatanaRelease } from "./katanaRelease";

export type RGB = readonly [number, number, number];
const { sin, cos, exp, abs, floor, round, max, min } = Math;
const { bladeX, bladeWidth } = KATANA_HUD;
const last = bladeWidth - 1;
const tip = bladeX + last;
const white: RGB = [254, 255, 254], frost: RGB = [222, 255, 255], cyan: RGB = [42, 219, 255];
const blue: RGB = [13, 130, 248], sun: RGB = [255, 178, 39], honey: RGB = [255, 240, 156];
const amber: RGB = [249, 118, 14], iceShade: RGB = [17, 50, 86];
const black: RGB = [1, 3, 10], indigo: RGB = [6, 17, 46], navy: RGB = [12, 39, 97];
const cobalt: RGB = [29, 72, 161], sapphire: RGB = [42, 96, 196], glint: RGB = [78, 133, 226];

const bell = (x: number) => exp(-x * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: RGB, b: RGB, t: number): RGB =>
  [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// 冷暖之间经过冰白，避免直接混色使波峰变灰。色阶只生成一次。
function ramp(a: RGB, middle: RGB, b: RGB) {
  const colors = Array.from({ length: 33 }, (_, i) =>
    i < 16 ? blend(a, middle, i / 16) : blend(middle, b, (i - 16) / 16));
  return (t: number) => colors[round(clamp(t) * 32)];
}
const edgeTone = ramp(cyan, [241, 255, 241], sun);
const flareTone = ramp(blue, [85, 205, 232], amber);
const whiteTone = ramp(frost, blend(frost, honey, 0.5), honey);
const shadowTone = ramp(cobalt, sapphire, glint);
// 满势宝石。左上长切面接光，右侧与底面用饱和靛蓝保留晶体厚度。
const facets = [
  "....c....",
  "...hec...",
  "..hgfdb..",
  ".hgeeccb.",
  ".gfeecba.",
  "efdddcbab",
  ".cddccba.",
  ".bcddbab.",
  "..bcdbc..",
  "...bcc...",
  "....d....",
] as const;
const crystal: Readonly<Record<string, RGB>> = {
  a: [6, 22, 70], b: [10, 42, 119], c: [19, 64, 171], d: [30, 89, 216],
  e: [54, 122, 245], f: [83, 145, 255], g: [132, 183, 255], h: [40, 89, 187],
};

/** 一个武器栏复用一层透明像素。不读回 Phaser 的画面，不创建额外时钟。 */
export class KatanaLight {
  private readonly layer: Ctx;
  private readonly frame: ImageData;

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = 144;
    canvas.height = 40;
    const layer = canvas.getContext("2d");
    if (!layer) throw new Error("Katana light canvas unavailable");
    this.layer = layer;
    this.frame = layer.createImageData(144, 40);
  }

  // 刃口以上留给经验、等级与状态。外侧在透明层内合成，黑雾也能压暗明亮的场景。
  dot(x: number, y: number, color: RGB, a: number, light = false) {
    if (a < 0.003) return;
    x = round(x);
    y = round(y);
    if (x < -4 || x >= 140 || y < -20 || y >= 20) return;
    if (x >= bladeX && y < (x <= tip ? KATANA_EDGE[x - bladeX] : KATANA_EDGE[last] - 3)) return;
    const data = this.frame.data, at = ((y + 20) * 144 + x + 4) * 4;
    const alpha = min(1, a), prev = data[at + 3] / 255;
    const cover = light ? alpha * max(color[0], color[1], color[2]) / 255 : alpha;
    const keep = prev * (1 - cover), opacity = cover + keep;
    for (let k = 0; k < 3; k++) {
      const back = light ? prev * (1 - alpha * color[k] / 285) : keep;
      data[at + k] = (color[k] * alpha + data[at + k] * back) / opacity;
    }
    data[at + 3] = 255 * opacity;
  }

  bloom(x: number, y: number, rx: number, ry: number, color: RGB, a: number) {
    if (a < 0.003) return;
    for (let j = floor(y - ry); j <= y + ry; j++) {
      const row = 1 - ((j - y) / ry) ** 2;
      for (let i = floor(x - rx); i <= x + rx; i++) {
        const f = row - ((i - x) / rx) ** 2;
        if (f > 0) this.dot(i, j, color, a * f * f, true);
      }
    }
  }

  private star(x: number, y: number, radius: number, tone: RGB, a: number) {
    if (a < 0.035) return;
    this.bloom(x, y, 2 + radius * 1.8, 2 + radius * 1.35, tone, a * 0.53);
    for (let i = 1; i <= radius; i++) {
      const fade = a * (1 - (i - 0.2) / (radius + 0.1));
      this.dot(x + i, y, tone, fade, true);
      this.dot(x - i, y, tone, fade, true);
      this.dot(x, y + i, tone, fade * 0.9, true);
      this.dot(x, y - i, tone, fade * 0.9, true);
    }
    this.dot(x, y, white, a);
  }

  paint(c: Ctx, s: Iai, upgrade: number) {
    this.frame.data.fill(0);
    // 势在按键时已扣除。只在拔刀起速时留下消耗前的余光，不重填经验或势槽。
    const carry = s.release && s.fx && s.cutAge < WB.iai.motion.burstEnd && s.iai === 0;
    if (carry) {
      this.charge({ ...s, iai: s.released, coverage: katanaTintReach(s.released), overAge: Infinity, readyAge: Infinity });
      const opacity = 1 - smooth(s.cutAge / WB.iai.motion.burstEnd);
      const pixels = this.frame.data;
      for (let i = 3; i < pixels.length; i += 4) pixels[i] *= opacity;
    } else this.charge(s);
    if (s.release && s.iai < WB.iai.cap) drawKatanaRelease(this, s);
    this.layer.putImageData(this.frame, 0, 0);
    const alpha = c.globalAlpha;
    c.globalAlpha = alpha * (1 - 0.65 * upgrade);
    c.drawImage(this.layer.canvas, -4, -20);
    c.globalAlpha = alpha;
  }

  private charge(s: Iai) {
    const q = clamp(s.iai / WB.iai.cap), ready = q === 1, full = s.iai >= WB.iai.overflowCap;
    const power = q ** 0.64, reach = ready ? 1 : 0.085 + 0.8 * q ** 1.13;
    const pulse = 0.5 + 0.5 * cos(TAU * (s.phase - 0.18)), breath = smooth(0.06 + 0.9 * pulse);
    const arrival = s.readyAge < 0.44 ? sin(Math.PI * s.readyAge / 0.44) : 0;
    // 满势的颜色从刀尖抵达镡心后再接亮，低等级的 8/8 只显示就绪。
    const charged = full ? smooth((s.coverage - 0.64) / 0.36) : 0;
    if (s.style === "mist") {
      this.shadowGuard(power, breath, ready, charged, arrival);
      if (q > 0) this.mist(s, power, reach, breath, ready, charged, arrival);
    } else {
      this.iceGuard(s, q, power, pulse, breath, charged, arrival);
      if (q > 0) this.flow(s, q, power, reach, breath, charged, arrival);
    }
  }

  private iceGuard(s: Iai, q: number, power: number, pulse: number, breath: number, charged: number, arrival: number) {
    const mid = edgeTone(charged), rim = whiteTone(charged), deep = flareTone(charged);
    const gain = clamp(s.iai / 4), core = gain * (0.12 + 0.30 * power + 0.49 * breath) + 0.12 * charged;
    const shade = blend([16, 117, 203], [209, 77, 20], charged);
    const inward = s.style === "return" ? pulse * power : 0;
    this.bloom(22, 0, 10 + 4 * q, 10 + 3 * q, deep, 0.59 * core + 0.30 * inward);
    for (let j = -6; j <= 6; j++) for (let i = -5; i <= 5; i++) {
      if (abs(i) / 4.6 + abs(j) / 5 < 1) this.dot(22 + i, j, iceShade, (0.50 - 0.38 * power) * (0.95 + 0.04 * j));
      const d = abs(i) / 5 + abs(j) / 6;
      if (d > 1.04 || !q) continue;
      const a = (1 - d * 0.53) * core;
      if (d < 0.79) this.dot(22 + i, j, j > 0 && i >= 0 ? shade : mid, 0.25 * gain + 0.34 * a);
      if (i - j < 1 && d > 0.55) this.dot(22 + i, j, mid, a * 0.46, true);
      if (i + j < 1 && d < 0.66) this.dot(22 + i, j, rim, a * 0.56, true);
      if (i === 0 && j < 3 && j > -4) this.dot(22 + i, j, rim, core * 0.55);
    }
    this.bloom(22, 0, 5 + breath, 6 + breath, mid, core * 0.24);
    this.star(22, 0, 1 + q * 2.4, rim, 0.17 * power + core * 0.67 + arrival * 0.42);
    if (q === 1) for (const dir of [-1, 1]) {
      this.dot(22, dir * 6, blend(mid, rim, 0.04 + 0.26 * breath), 0.6);
      this.dot(22, dir * 5, rim, dir > 0 ? 0.5 : 0.62);
    }
  }

  /** 极速流的亮峰从镡向尖掠过，覆金从尖端反向渗入。两者都不移动经验边界。 */
  private flow(s: Iai, q: number, power: number, reach: number, breath: number, charged: number, arrival: number) {
    const p = s.phase, returning = s.style === "return", ready = q === 1;
    const over = max(0, floor(s.iai) - WB.iai.cap), heat = over / (WB.iai.overflowCap - WB.iai.cap);
    const head = mix(-0.16, 1.46, smooth((p + 0.007) / 0.988)) * reach;
    const fade = smooth(p * 9) * smooth((1 - p) * 8);
    const spread = ready ? 0.13 + 0.20 * breath + 0.08 * heat : 0.095 * power;
    for (let i = 0; i < bladeWidth; i++) {
      const u = i / last, x = bladeX + i, y = KATANA_EDGE[i];
      const fall = ready ? 1 : smooth((reach - u) / 0.19);
      if (!fall) continue;
      const exposure = power * fall, local = 0.5 + 0.5 * cos(TAU * (p - 0.24 * u));
      const r = (u - head) / (0.34 + 0.66 * reach);
      const pass = bell(r / (r > 0 ? 0.083 : 0.271)) * fade;
      const ripple = 0.83 + 0.17 * cos(19 * u - TAU * p * 2);
      const run = returning ? (0.5 + 0.5 * cos(TAU * (p + u / (reach + 0.2) - 0.18))) ** 5 : 0;
      const shine = returning ? 0.16 + 0.18 * breath + 0.34 * run : 0.15 + 0.23 * local + 0.85 * pass;
      const aura = returning ? 0.09 + 0.29 * run + 0.09 * breath : 0.11 + 0.18 * local + 0.52 * pass * ripple;
      const thickness = returning ? 2.1 + 1.1 * run + 1.1 * (1 - u) : 2.2 + 1.52 * local + 2.69 * pass * ripple;
      const fine = returning ? 0.16 * run : 0.97 * bell(r / 0.074) * fade;
      const tail = 0.05 + 0.20 * s.coverage;
      const hot = heat ? smooth((u - 1 + s.coverage) / tail + 0.48 + 0.52 * charged) : 0;
      const tone = edgeTone(hot), glow = flareTone(hot), rim = whiteTone(hot);
      const attach = 0.25 + 0.75 * smooth(i / 8), line = exposure * (spread + shine);
      const light = exposure * (aura + 0.05 * hot) * (0.68 + 0.36 * power + 0.07 * heat) * attach;
      const fog = !ready && s.iai > 3
        ? (0.57 + 0.43 * sin(22 * u - TAU * p + sin(19 * u - 2 * s.t))) * smooth((s.iai - 3) / 3) : 0;
      const wake = (0.28 + 0.27 * q) * exposure * bell((r + 0.115) / 0.16) * pass;
      const wave = 1.6 + 0.75 * sin(23 * u - 3 * s.t);
      for (let j = 1; j <= 10; j++) {
        const cloud = exp(-1.75 * ((j - 0.24) / thickness) ** 2) * (0.38 + 0.62 * smooth((i + 2) / (2 + j)));
        this.dot(x, y + j, glow, light * cloud, true);
        if (!returning && j <= 7) {
          this.dot(x, y + j, tone, wake * exp(-((j - wave) ** 2) / 3), true);
          if (fog) this.dot(x, y + j, tone, 0.36 * exposure * fog * exp(-j * j / 11) * attach, true);
        }
      }
      this.dot(x, y + 1, tone, 0.19 * line + light * 0.22, true);
      this.dot(x, y, tone, max(line * 0.86, hot * (0.71 + 0.13 * local)));
      this.dot(x, y, rim, (fine * exposure + spread * 0.35) * fall);
      if (arrival) {
        const event = bell((u - smooth((s.readyAge - 0.015) / 0.244)) / 0.125) * arrival;
        this.dot(x, y, rim, event);
        this.dot(x, y + 1, tone, event * 0.65, true);
      }
      if (heat && s.overAge < KATANA_TINT_TIME) {
        const glimmer = bell((u - 1 + s.coverage) / 0.07) * sin(Math.PI * s.overAge / KATANA_TINT_TIME);
        this.dot(x, y, honey, glimmer);
        this.dot(x, y + 1, sun, glimmer * 0.7, true);
      }
    }
    if (s.fx && returning) this.returnLight(s.t, reach, power, over);
    else if (s.fx) {
      const a = clamp(head * 15) * clamp((reach - head) * 11) * power;
      const i = round(clamp(head) * last), hot = heat && head > 1 - s.coverage;
      this.bloom(bladeX + i, KATANA_EDGE[i], 10, 3.5, hot ? sun : cyan, a * 0.30);
      this.star(bladeX + i, KATANA_EDGE[i], 2, hot ? honey : frost, 0.72 * a);
      for (let k = 0; k < 3; k++) {
        const f = clamp((head / reach - 0.18 - 0.25 * k) * 3.05);
        const ix = round(last * reach * (0.18 + 0.25 * k + 0.105 * f));
        const y = KATANA_EDGE[ix] + 1 + (2.2 + k % 2) * smooth(f);
        this.star(bladeX + ix, y, 1.26, ix > last * (1 - s.coverage) ? honey : cyan,
          0.64 * power * sin(f * Math.PI) ** 2);
      }
    }
    if (!ready) return;
    const shine = 0.5 + 0.5 * cos(TAU * (p - 0.65));
    const flare = bell((s.readyAge - 0.25) / 0.066), level = 0.26 + 0.35 * shine + 0.24 * heat + 0.4 * flare;
    const y = KATANA_EDGE[last], color = heat ? honey : frost;
    this.bloom(tip - 1, y + 0.6, 6 + 2 * heat, 4.4 + heat, heat ? sun : cyan, level * 0.64);
    this.dot(tip - 1, y, color, level + 0.18);
    this.dot(tip, y, color, 0.86);
    this.star(tip + 1, y, 1.5 + 1.8 * heat + 1.8 * flare, color, level * 0.72 + 0.35 * flare);
    if (s.iai >= WB.iai.overflowCap) {
      for (let i = 0; i < 9; i++) this.dot(tip - i, KATANA_EDGE[last - i], honey, 0.82 - i * 0.078);
      this.dot(tip, y + 1, honey, 0.7);
      this.dot(tip + 1, y, honey, 1);
      this.dot(tip + 2, y, honey, 0.42 + 0.49 * shine);
      for (let i = 1; i < 4; i++) {
        this.dot(tip + 1, y - i, honey, (0.32 + 0.68 * shine) * (1 - i * 0.24));
        this.dot(tip + 1, y + i, honey, (0.32 + 0.68 * shine) * (1 - i * 0.22));
      }
    }
  }

  /** 8 层点亮蓝芯，12 层展开实心蓝宝石。呼吸只调节反光，不熄灭切面。 */
  private shadowGuard(power: number, breath: number, ready: boolean, charged: number, arrival: number) {
    const energy = power * (0.50 + 0.48 * breath);
    this.bloom(22, 0, 10 + 3 * charged, 11, cobalt, energy * (0.27 + charged * 0.22));
    for (let j = -6; j <= 6; j++) for (let i = -5; i <= 5; i++) {
      const d = abs(i) / 5 + abs(j) / 6;
      if (d > 1.04) continue;
      const x = 22 + i;
      if (d <= 0.82) {
        this.dot(x, j, black, 0.69);
        if (d < 0.58) {
          const center = ready ? shadowTone(0.4 + 0.6 * breath) : cobalt;
          this.dot(x, j, i - j > 0 ? navy : center, 0.36 + 0.58 * energy);
        }
      }
      if (d >= 0.70) {
        this.dot(x, j, i + j < 0 ? cobalt : navy, 0.30 + power * 0.33);
        this.dot(x, j, shadowTone(0.42 + 0.4 * breath), charged * (0.74 + 0.26 * breath));
      }
    }
    if (ready) {
      const coreLight = (0.80 + 0.20 * breath) * (1 - charged);
      this.dot(21, -1, glint, coreLight);
      this.dot(22, -1, glint, coreLight);
      this.dot(21, 0, sapphire, coreLight);
      this.dot(22, 0, glint, coreLight);
      this.bloom(22, 0, 5, 5, sapphire, (0.29 * breath + arrival * 0.46) * (1 - charged));
      for (const dir of [-1, 1]) {
        this.dot(22, dir * 6, glint, 0.68 + 0.32 * breath);
        this.dot(22 + dir * 5, 0, glint, charged);
      }
    }
    if (charged > 0) {
      for (let j = 0; j < facets.length; j++) for (let i = 0; i < facets[j].length; i++) {
        const color = crystal[facets[j][i]];
        if (!color) continue;
        this.dot(18 + i, j - 5, color, charged);
        const shine = bell((i + 0.68 * j - 3.3 - 4.1 * breath) / 1.34);
        this.dot(18 + i, j - 5, glint, shine * charged * (0.08 + 0.36 * breath), true);
      }
      this.bloom(21, -1, 6, 7, sapphire, charged * (0.10 + 0.28 * breath));
      this.dot(21, -2, [163, 202, 255], charged * (0.62 + 0.38 * breath));
    }
  }

  /** 雾的波形沿用薄雾浮动。墨色遮底后再用冷蓝勾起伏，避免亮地泛白、暗地消失。 */
  private mist(s: Iai, power: number, reach: number, breath: number, ready: boolean, charged: number, arrival: number) {
    const { t, phase, coverage } = s;
    const extra = clamp((floor(s.iai) - WB.iai.cap) / (WB.iai.overflowCap - WB.iai.cap));
    for (let i = 0; i <= last; i++) {
      const u = i / last, x = bladeX + i, y = KATANA_EDGE[i];
      const fade = ready ? 1 : smooth((reach - u) / 0.19);
      if (!fade) continue;
      const local = 0.5 + 0.5 * cos(TAU * (phase - 0.24 * u));
      const swell = 0.5 + 0.5 * sin(10 * u - TAU * phase + 1.1 * sin(8 * u - 2.4 * t));
      const billow = 0.5 + 0.5 * sin(26 * u - 3.3 * t + cos(15 * u - 2.8 * t) + 1.2);
      const fog = (0.28 + 0.72 * swell) * (0.55 + 0.45 * billow);
      const tipGain = extra ? smooth((u - 1 + coverage) / (0.05 + 0.20 * coverage) + 0.48 + 0.52 * charged) : 0;
      const attached = (0.23 + 0.77 * smooth(i / 8)) * (1 - 0.57 * smooth((i - 89) / 10));
      const opacity = power * fade * attached;
      const thick = 1.8 + power * (3.9 * fog + 2.8 * local + 1.7 * billow) + 1.9 * tipGain;
      const peak = 0.18 + 0.3 * local + 0.37 * fog + 0.15 * breath;
      const trace = ready ? (1 - extra) * (0.09 + 0.10 * swell) : 0;
      for (let j = 1; j <= 12; j++) {
        const depth = (j - 0.34) / thick;
        if (depth > 1.6) break;
        const vapor = 0.5 + 0.5 * sin(21 * u - 4 * t + 0.73 * j + 0.97 * sin(j * 0.5 - 2 * t + 8 * u));
        const body = (1 - smooth((depth - 0.24 - 0.19 * vapor) / 0.75)) * opacity;
        this.dot(x, y + j, black, body * (0.8 + fog * 0.20));
        this.dot(x, y + j, indigo, body * (0.20 + 0.52 * vapor));
        const curl = bell((depth - 0.55 - 0.14 * vapor) / 0.29);
        this.dot(x, y + j, navy, body * curl * (0.38 + 0.66 * vapor));
        this.dot(x, y + j, cobalt, opacity * curl * (vapor * (0.28 + 0.46 * tipGain) * peak + trace));
      }
      this.dot(x, y, shadowTone(0.06 + 0.31 * peak + 0.58 * tipGain),
        power * fade * (0.35 + 0.5 * peak + 0.23 * tipGain));
      if (arrival) this.dot(x, y, glint, arrival * bell((u - smooth(s.readyAge / 0.26)) / 0.14));
      if (s.overAge < KATANA_TINT_TIME)
        this.dot(x, y, glint, bell((u - 1 + coverage) / 0.065) * sin(Math.PI * s.overAge / KATANA_TINT_TIME));
    }
    if (s.fx) for (let k = 0; k < 5; k++) {
      const f = frac(0.38 * t + k * 0.276);
      const i = round(reach * (8 + 58 * frac(k * 0.38 + 0.08) + 30 * f));
      const y = KATANA_EDGE[i] + 2 + 6 * f + sin(k + 4 * f);
      const a = power * sin(Math.PI * f) ** 2;
      this.bloom(bladeX + i, y, 4, 3, cobalt, 0.19 * a);
      this.dot(bladeX + i, y, sapphire, 0.64 * a);
    }
    if (ready) {
      const y = KATANA_EDGE[last], glow = 0.50 + 0.50 * cos(TAU * (phase - 0.65));
      this.bloom(tip - 1, y + 0.4, 6 + 4 * extra, 4 + 2 * extra, cobalt, 0.42 + 0.32 * glow + 0.25 * extra);
      this.dot(tip - 1, y, glint, 0.88);
      this.dot(tip, y, glint, 1);
      this.dot(tip + 1, y, glint, 0.68 + 0.32 * glow);
      if (extra) {
        for (let i = 0; i < round(10 * extra); i++) this.dot(tip - i, KATANA_EDGE[last - i], glint, 0.93 - i * 0.07);
        this.dot(tip + 2, y, sapphire, 0.5 + 0.5 * glow);
      }
    }
  }

  private returnLight(t: number, reach: number, power: number, over: number) {
    for (let k = 0; k < 5; k++) {
      const f = frac((0.64 + 0.037 * k) * t + k * 0.618), z = 1 - smooth(f);
      const d = sin(f * Math.PI), x = 22 + (11 + reach * (56 + 41 * frac(0.57 * k + 0.16))) * z;
      const y = 1 + KATANA_EDGE[clamp(round(x - bladeX), 0, last)] * z + (1.7 + (k % 3) * 1.21) * d;
      const a = power * clamp(d * 2) * (0.73 + 0.26 * sin(f * 5 + k));
      const hot = k < over || over === 4, shine = hot ? honey : frost, hue = hot ? sun : cyan;
      this.bloom(x, y, 3.3, 2.3, hue, 0.5 * a);
      for (let j = 1; j <= 6; j++)
        this.dot(x + j, y - j / 6 * 1.4 * cos(f * Math.PI), hue, a * 0.86 * (1 - j / 6) ** 1.7, true);
      if (k % 2 === 0) this.star(x, y, 2.1, shine, a);
      else this.dot(x, y, shine, a);
    }
  }
}
