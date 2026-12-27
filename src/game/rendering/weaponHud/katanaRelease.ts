import { iaiRushProgress } from "../../core/IaiMotion";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import { KATANA_HUD } from "../hudBitmap";
import { KATANA_EDGE } from "../katanaLevelHud";
import type { KatanaLight, RGB } from "./katanaLight";
import { clamp, smooth } from "./pixels";
import { KATANA_RELEASE_TIME, type Iai } from "./resources";

const { abs, ceil, floor, min, max, round, sin, cos, PI } = Math;
const { bladeX, bladeWidth } = KATANA_HUD;
const last = bladeWidth - 1;
const { rushDuration, motion, cap, overflowCap } = WB.iai;
type Ink = Pick<KatanaLight, "dot" | "bloom">;
type Color = { hot: RGB; edge: RGB; wash: RGB; depth: RGB };
const ice: Color = {
  hot: [247, 255, 255], edge: [116, 246, 255], wash: [21, 174, 255], depth: [15, 68, 159],
};
const gold: Color = {
  hot: [255, 253, 219], edge: [255, 221, 111], wash: [255, 150, 16], depth: [165, 54, 23],
};
const ink: Color = {
  hot: [121, 181, 255], edge: [59, 124, 245], wash: [18, 65, 162], depth: [1, 4, 16],
};

// 从同一条首段变速曲线采样光锋和后缘，低帧率下跨过的刀段仍会留下光迹。
function sweep(p: Ink, t: number, power: number, pal: Color, ghost = false) {
  if (t <= 0) return;
  const head = iaiRushProgress(t);
  const tail = smooth((t - motion.burstEnd) / 0.215);
  if (tail >= head) return;
  const strength = smooth(t / 0.048) * (1 - smooth((t - 0.135) / 0.18)) * (ghost ? 0.60 : 1);
  const dark = pal === ink;
  const span = head - tail;
  const spread = (dark ? 4.8 + 2.8 * power : 4 + 2.1 * power) * span ** 0.65;
  for (let i = ceil(tail * last); i <= head * last; i++) {
    const column = i / last, u = (column - tail) / span;
    const taper = sin(PI * clamp(u)) ** 0.85;
    const x = bladeX + i, y = KATANA_EDGE[i];
    // 内沿逐格贴住刀面，外弧独立收尖，避免刀尖的台阶让余光折断。
    const spine = 2 - 7 * column ** 6;
    const lift = taper * spread * (1.15 - 0.68 * u);
    const arc = max(y, spine + lift + (ghost ? (3.6 * taper + 1) * span : 0));
    const width = 0.48 + taper * (0.92 + 0.78 * power + (ghost ? 0 : 0.72 * u));
    const light = strength * smooth(u / 0.35);
    // 先铺贴刃的薄面，外缘向尖端收束。残影多留一片错开的墨色负形。
    for (let j = y; j <= ceil(arc + width + 1); j++) {
      const distance = abs(j - arc);
      const blade = clamp(width + 0.45 - distance);
      const shade = j < arc ? 0.42 : 0.17;
      p.dot(x, j, pal.depth, light * (dark ? 0.92 : shade * taper));
      p.dot(x, j, pal.wash, light * clamp(width + 1.7 - distance) * (dark ? 0.85 : 0.59), !dark);
      p.dot(x, j, pal.edge, light * blade * (ghost ? 0.7 : 1));
      if (!ghost) p.dot(x, j, pal.hot, light * clamp(1.24 - distance) * (0.65 + 0.35 * u));
    }
    if (!ghost) p.dot(x, y, pal.hot, light * (0.32 + 0.57 * u));
  }
}

// 压亮镡心，再沿倾斜的切面裂开。只占刀柄与镡的空间。
function drawGuard(p: Ink, t: number, power: number, pal: Color) {
  const flash = (0.56 + 0.44 * smooth(t / motion.drawTime)) * (1 - smooth((t - 0.043) / 0.106));
  if (flash <= 0) return;
  const strength = (0.84 + power * 0.16) * flash;
  const size = 4 + (6 + 3 * power) * smooth(t / 0.083);
  p.bloom(22, 0, 14, 12, pal.wash, 0.83 * strength);
  p.bloom(22, 0, 7, 9, pal.edge, 0.9 * strength);
  for (let j = -floor(size); j <= size; j++) {
    const f = 1 - abs(j) / size;
    p.dot(22 - j * 0.54, j, pal.hot, strength * f);
    p.dot(23 - j * 0.54, j, pal.edge, strength * f * 0.58);
    p.dot(22 + j, 0.35 * j, pal.hot, strength * f * f);
  }
  for (let i = -2; i <= 2; i++) {
    p.dot(22 + i, 0, pal.hot, strength);
    p.dot(22, i, pal.hot, strength);
  }
}

// 宝石棱角分出两枚向外翻的反光，随出刀消散，柄和镡的实体不动。
function facets(p: Ink, t: number, power: number, pal: Color) {
  if (t > 0.225) return;
  const part = smooth(t / 0.18);
  const strength = (0.65 + 0.35 * power) * smooth(t / 0.042) * (1 - smooth((t - 0.080) / 0.145));
  for (const side of [-1, 1]) {
    const x = 22 - 6 * part - side * (2 + 3 * part);
    const y = side * (4 + 9 * part);
    for (let j = -5; j <= 5; j++) {
      const u = j / 5;
      const dy = y - side * (3 * u * u + u * 1.5);
      const a = strength * (1 - abs(u));
      p.dot(x + j, dy, pal.edge, a);
      p.dot(x + j, dy - side, pal.wash, a * 0.66);
    }
    p.dot(x, y, pal.hot, strength);
    p.dot(x - 4 - 3 * part, y + side * 1.5, pal.edge, strength * 0.81);
  }
}

function tipBurst(p: Ink, t: number, power: number, pal: Color) {
  const contact = t - motion.burstEnd;
  if (contact < 0 || contact > 0.27) return;
  const a = smooth(contact / 0.044) * (1 - smooth((contact - 0.062) / 0.185));
  const cx = bladeX + last, cy = KATANA_EDGE[last];
  p.bloom(cx - 2, cy + 1, 13 + power * 4, 9, pal.wash, a * 0.94);
  p.bloom(cx, cy, 8, 6, pal.edge, a * 0.84);
  const reach = (10 + 5 * power) * smooth(contact / 0.095);
  for (let i = -3; i <= reach; i++) {
    const fade = a * (1 - abs(i) / (reach + 4));
    const x = cx + 1 - i * 0.56;
    p.dot(x, cy + i, pal.hot, fade);
    p.dot(x - 1, cy + i, pal.edge, fade * 0.65);
    p.dot(cx + i * 0.54, cy + i * 0.37, pal.hot, fade * 0.7);
  }
  p.dot(cx + 1, cy, pal.hot, a);
}

// 每块碎屑从对应刀段出发，方向和速度固定，暂停、逐帧和回放不会随机抖动。
const motes = [
  [0.14, 20, 8], [0.36, 13, 12], [0.49, 19, 6], [0.71, 18, 12],
  [0.85, 10, 8], [0.96, 6, 13], [0.25, 14, 11], [0.63, 24, 9], [0.91, 12, 15],
] as const;
function fragments(p: Ink, t: number, power: number, pal: Color, returning: boolean) {
  const dark = pal === ink, count = 6 + round(power * 3);
  for (let k = 0; k < count; k++) {
    const [start, dx, dy] = motes[k];
    const i = round(start * last);
    const birth = motion.drawTime + start * motion.burstEnd + 0.023 * (k % 3);
    const life = min(KATANA_RELEASE_TIME - birth, returning ? 0.45 - birth : 0.28 + 0.05 * (k % 4) + power * 0.05);
    const age = (t - birth) / life;
    if (age <= 0 || age >= 1) continue;
    const fade = smooth(age / 0.15) * (1 - smooth(returning ? (age - 0.84) / 0.16 : (age - 0.30) / 0.7));
    const run = 1 - (1 - age) ** 2;
    const x0 = bladeX + i, y0 = KATANA_EDGE[i] + 1;
    const x = returning ? x0 + (22 - x0) * smooth(age) : x0 + run * dx;
    const y = returning ? y0 * (1 - age) + sin(age * PI) * dy : y0 + run * dy;
    if (dark) {
      // 墨片先深后浅，裂成细小的蓝色边光。
      const length = 1 + floor(8 * (1 - age));
      for (let j = 0; j < length; j++) {
        const a = fade * (1 - j / length);
        const row = y + j * 0.41;
        p.dot(x - j, row, pal.depth, a);
        p.dot(x - j, row + 1, pal.wash, a);
        p.dot(x - j, row + 2, pal.edge, a * 0.69);
      }
      p.bloom(x, y, 4, 3, pal.wash, 0.58 * fade);
      p.dot(x, y, pal.hot, fade * 0.81);
    } else {
      p.bloom(x, y, 4, 2.6, pal.wash, 0.48 * fade);
      const trail = returning ? 1 : -1;
      for (let j = 1; j < 5; j++)
        p.dot(x + trail * j, y - j * (returning ? cos(PI * age) * 0.55 : dy / dx), pal.edge, fade * (1 - j / 5) ** 2);
      p.dot(x, y, pal.hot, fade);
    }
  }
  if (returning) {
    const settle = smooth((t - 0.29) / 0.13) * (1 - smooth((t - 0.42) / 0.14));
    p.bloom(22, 0, 7, 7, pal.edge, 0.48 * settle);
    p.dot(22, 0, pal.hot, settle);
  }
}

/** 取首段真实发力曲线。额外时间只给散光，重新就绪时立即让位。 */
export function drawKatanaRelease(p: Ink, s: Iai) {
  const t = s.cutAge, dark = s.style === "mist";
  const power = clamp((s.released - cap) / (overflowCap - cap));
  const pal = dark ? ink : power > 0 ? gold : ice;
  if (!s.fx) {
    if (t < 0.12) p.dot(22, 0, pal.edge, 1);
    return;
  }
  drawGuard(p, t, power, pal);
  facets(p, t, power, pal);
  if (dark) sweep(p, t - 0.069, power, pal, true);
  sweep(p, t, power, pal);
  if (t < rushDuration) {
    const i = round(last * iaiRushProgress(t));
    const a = 1 - smooth((t - motion.burstEnd) / (rushDuration - motion.burstEnd));
    p.bloom(bladeX + i, KATANA_EDGE[i], 11, 7, pal.edge, a * 0.86);
    p.dot(bladeX + i, KATANA_EDGE[i], pal.hot, a);
  }
  tipBurst(p, t, power, pal);
  fragments(p, t, power, pal, s.style === "return");
}
