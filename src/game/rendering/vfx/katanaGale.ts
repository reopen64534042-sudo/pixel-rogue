import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import type { PixelPainter } from "../PixelPainter";

export interface KatanaGaleTrail {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface KatanaGaleView {
  x: number;
  y: number;
  angle: number;
  radius: number;
  age: number;
  life: number;
  trails: readonly KatanaGaleTrail[];
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

// 迎风的一侧先卷进来，另一侧略晚收口。起止角按扇面半角归一化。
const CURRENTS = [
  { start: -1, end: -0.31, delay: 0, weight: 1 },
  { start: 0.98, end: 0.28, delay: 0.04, weight: 0.91 },
  { start: 0.22, end: -0.08, delay: 0.16, weight: 0.86 },
] as const;

function drawCurrent(
  p: PixelPainter, gale: KatanaGaleView, age: number, current: typeof CURRENTS[number],
) {
  const { start, end, delay, weight } = current;
  const t = Math.max(0, (age - delay) / 0.84);
  if (t >= 1) return;

  // 弧尾轻而长，弧腹压出蓝色暗面，向内急弯的刃口收成白尖。
  const alpha = p.globalAlpha * weight * (1 - t ** 3) * clamp01(1 + (age - delay) * 14);
  if (alpha <= 0) return;
  const range = gale.radius - WB.gale.stopDistance - 4;
  const reach = range * (1 - t) ** 1.23;
  const half = WB.gale.spread / 2;
  const from = gale.angle + half * start * (1 - t * 0.54);
  const sweep = half * (end - start) * (0.96 - t * 0.49);
  const angleAt = (u: number) => from + sweep * (1.59 * u - 0.59 * u ** 3);
  const ink = (a: number, b: number, offset: number, width: number, color: string, opacity: number) => {
    const steps = Math.ceil(14 * (b - a));
    const pts: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const u = a + (b - a) * i / steps;
      const angle = angleAt(u);
      const radius = WB.gale.stopDistance + reach * (1 - u * u * 0.51) + offset;
      const x = Math.cos(angle), y = Math.sin(angle);
      pts.push(gale.x + x * radius, gale.y + y * radius);
    }
    if (width > 0) {
      for (let i = steps - 1; i > 0; i--) {
        const u = i / steps;
        // 逐点垂直于弧线，避免刃口向内反折时多边形自交。
        const dx = pts[2 * i + 2] - pts[2 * i - 2];
        const dy = pts[2 * i + 3] - pts[2 * i - 1];
        const w = width * Math.sin(Math.PI * u) * (0.55 + u) * (1 - t * 0.72);
        const d = Math.sign(sweep) * w / Math.max(0.01, Math.hypot(dx, dy));
        pts.push(pts[2 * i] + d * dy, pts[2 * i + 1] - d * dx);
      }
      p.polygon(pts, color, alpha * opacity);
    } else {
      p.strokeStyle = color;
      p.globalAlpha = alpha * opacity;
      p.beginPath();
      p.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
      p.stroke();
    }
  };
  ink(0, 1, 0, 6 * weight, "#2494bf", 0.54);
  ink(0.14, 1, 0, 3.2 * weight, "#57e2f5", 0.92);
  ink(0.44, 1, 0, 0, "#ecffff", 1);
  ink(0.25, 0.58, 7 * (1 - t), 0, "#76e5ff", 0.56);
  ink(0.67, 0.75, 7 * (1 - t), 0, "#e4ffff", 0.84);
  // 主弧内留一道暗缝，薄薄的副刃从弧尾掠向涡心。仅在外圈展开，收拢时让出怪群。
  if (t < 0.68) {
    const light = clamp01((0.68 - t) * 5);
    const head = 0.31 + t * 0.92;
    const tail = Math.max(0.04, head - 0.37);
    const gap = (1 - t) * 5;
    ink(tail, head, -gap, 2.1 * weight, "#5dcafb", light * 0.56);
    ink(head - 0.12, head, -gap, 0, "#bdfff8", light * 0.84);
    // 两片被主风带起的碎光，贴着外弧走，停在不同的弧段。
    for (let i = 0; i < 2; i++) {
      const u = 0.07 + 0.46 * t + 0.37 * i;
      const a = angleAt(u);
      const r = WB.gale.stopDistance + reach * (1 - u * u * 0.51) + (i ? 12 : 7) * (1 - t);
      const x = Math.round(gale.x + Math.cos(a) * r);
      const y = Math.round(gale.y + Math.sin(a) * r);
      const tangent = a + Math.sign(sweep) * (Math.PI / 2 + u * 0.68);
      const dx = Math.cos(tangent), dy = Math.sin(tangent);
      const span = (i ? 3 : 5) * (1 - t);
      p.polygon([x - dx * span, y - dy * span, x - dy, y + dx, x + dx * 2, y + dy * 2,
        x + dy, y - dx], i ? "#a3fdff" : "#6ed9ff", alpha * light * 0.75);
    }
  }
  if (t < 0.74) {
    // 白色风眼沿主弧的弯折处回卷，涡心留空。
    const a = angleAt(1);
    const r = WB.gale.stopDistance + reach * 0.49;
    const size = 0.12 * reach * weight;
    const turn = Math.sign(sweep);
    const x = gale.x + r * Math.cos(a) + turn * size * Math.sin(a);
    const y = gale.y + r * Math.sin(a) - turn * size * Math.cos(a);
    p.globalAlpha = alpha * 0.96 * clamp01((0.74 - t) * 8);
    p.strokeStyle = "#d6fbff";
    p.beginPath();
    for (let i = 0; i <= 14; i++) {
      const angle = a + turn * (Math.PI / 2 + i * 0.44);
      const d = size * (1 - 0.054 * i);
      const px = x + d * Math.cos(angle), py = y + d * Math.sin(angle);
      if (i === 0) p.moveTo(px, py);
      else p.lineTo(px, py);
    }
    p.stroke();
  }
}

function drawWake(p: PixelPainter, trail: KatanaGaleTrail, age: number, alpha: number) {
  const dx = trail.x2 - trail.x1;
  const dy = trail.y2 - trail.y1;
  const length = Math.hypot(dx, dy);
  if (length < 2) return;
  const bow = Math.min(0.18, 12 / length);
  // 近处先停，较远的掠过稍慢，避开所有白尖同一帧聚成一圈。
  const t = clamp01(age / (0.62 + Math.min(0.32, length * 0.004)));
  if (t >= 1) return;
  const front = 1 - 0.9 * (1 - t) ** 1.7;

  // 滑动的断续风痕沿原位 → 实际落点消隐。短距离只画一段，不在脚边堆白点。
  const stroke = (from: number, to: number, offset: number, color: string, opacity: number) => {
    if (to <= 0 || (to - from) * length < 1) return;
    p.globalAlpha = alpha * opacity * (1 - t ** 3);
    p.strokeStyle = color;
    p.beginPath();
    for (let i = 0; i <= 4; i++) {
      const u = from + (to - from) * i / 4;
      const v = (bow + offset) * 4 * u * (1 - u);
      const x = trail.x1 + dx * u - dy * v;
      const y = trail.y1 + dy * u + dx * v;
      if (i === 0) p.moveTo(x, y);
      else p.lineTo(x, y);
    }
    p.stroke();
  };
  const tail = t * t;
  if (length > 14) stroke(tail, front, 0, "#49cdec", 0.74);
  stroke(Math.max(tail, front - 0.19), front, 0, "#d7ffff", 0.95);
  if (length > 34) stroke(Math.max(tail, front - 0.44), front - 0.19, -4 / length, "#a5faff", 0.72);
}

/** 纯表现。只读固定步年龄和实际牵引记录。 */
export function drawKatanaGale(p: PixelPainter, gale: KatanaGaleView): boolean {
  const age = gale.age / gale.life;
  const alpha = p.globalAlpha;
  if (!Number.isFinite(age) || age < 0 || age >= 1 || alpha <= 0) return false;
  const stroke = p.strokeStyle;
  try {
    const density = Math.min(1, Math.sqrt(6 / Math.max(1, gale.trails.length)));
    for (const trail of gale.trails) {
      drawWake(p, trail, age, alpha * density);
    }
    for (const current of CURRENTS) {
      p.globalAlpha = alpha;
      drawCurrent(p, gale, age, current);
    }
  } finally {
    p.globalAlpha = alpha;
    p.strokeStyle = stroke;
  }
  return true;
}

// 风环上方留空，下沿止于 y+10，保留冲刺格与势条之间的暗间隔。
export function drawKatanaWindShield(
  p: PixelPainter, x: number, y: number, seconds: number, shield: number, maxHp: number,
) {
  if (shield <= 0 || seconds <= 0 || maxHp <= 0) return;
  const duration = clamp01(seconds / WB.gale.shieldDuration);
  const amount = clamp01(shield / (maxHp * WB.gale.shieldMaxRatio));
  const cx = Math.round(x), cy = Math.round(y) - 5;
  const from = -Math.PI / 3, sweep = Math.PI * 5 / 3;
  const alpha = p.globalAlpha, stroke = p.strokeStyle, fill = p.fillStyle;
  const arc = (r: number, a: number, b: number, color: string, opacity: number) => {
    if (b <= a) return;
    p.globalAlpha = alpha * opacity;
    p.strokeStyle = color;
    p.beginPath();
    // Phaser 的 arc 即使只画短弧也要细分 100 段。这里按约 3px 一段采样。
    const steps = Math.ceil((b - a) * sweep * r / 3);
    for (let i = 0; i <= steps; i++) {
      const angle = from + sweep * (a + (b - a) * i / steps);
      const px = cx + r * Math.cos(angle), py = cy + r * Math.sin(angle);
      if (i === 0) p.moveTo(px, py);
      else p.lineTo(px, py);
    }
    p.stroke();
  };
  try {
    // 外环以白色掠光标记倒计时的端点，内环六瓣对应每次牵引的盾量，受击时逐像素缩短。
    arc(15, 0, 1, "#447694", 0.53);
    arc(15, 0, duration, "#7bdcff", 0.95);
    arc(15, Math.max(0, duration - 0.1), duration, "#f4ffff", 1);
    const end = from + sweep * duration;
    p.globalAlpha = alpha;
    p.fillStyle = "#edffff";
    p.fillRect(cx + Math.floor(Math.cos(end) * 15), cy + Math.floor(Math.sin(end) * 15), 2, 2);
    const count = WB.gale.shieldMaxTargets;
    for (let i = 0; i < count; i++) {
      const a = i / count, b = (i + 0.83) / count;
      const edge = a + (b - a) * clamp01(amount * count - i);
      arc(12, a, b, "#256878", 0.62);
      arc(12, a, edge, "#65ffdb", 0.98);
      arc(13, a, edge, "#2bc6c0", 0.58);
    }
  } finally {
    p.globalAlpha = alpha;
    p.strokeStyle = stroke;
    p.fillStyle = fill;
  }
}
