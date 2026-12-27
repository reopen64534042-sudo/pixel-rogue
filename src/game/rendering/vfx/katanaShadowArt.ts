import type { Point } from "../../core/types";
import { KATANA_CHARACTER as sheet } from "../characters/KatanaCharacter";
import { KATANA_EYES } from "../characters/KatanaSwing";
import type { PixelPainter } from "../PixelPainter";

export const violet = ["#402062", "#8343cf", "#cb8cff", "#f2cfff", "#fffbff"] as const;
export const ink = ["#02040a", "#07163b", "#143d8d", "#315fbc", "#92bdff"] as const;
export const teal = ["#0f464d", "#18888a", "#4cddc4", "#a1ffe7", "#eafffc"] as const;

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ramp = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
export const smooth = (v: number) => v * v * (3 - 2 * v);
export const out = (v: number) => 1 - (1 - v) ** 2;
export const between = (a: Point, b: Point, t: number): Point => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
export const noise = (seed: number) => {
  const n = Math.sin(seed * 95.137 + 44.89) * 22047.7;
  return n - Math.floor(n);
};

export function cubic(a: Point, b: Point, c: Point, d: Point, t: number): Point {
  const k = 1 - t;
  return {
    x: a.x * k * k * k + 3 * b.x * k * k * t + 3 * c.x * k * t * t + d.x * t * t * t,
    y: a.y * k * k * k + 3 * b.y * k * k * t + 3 * c.y * k * t * t + d.y * t * t * t,
  };
}

export function ray(ctx: PixelPainter, p: Point, q: Point, width: number, color: string, alpha: number) {
  if (alpha > 0 && width > 0) ctx.beam(p.x, p.y, q.x, q.y, width, color, alpha);
}

type Curve = (t: number) => Point;

/** 细刃沿法线分层收尖。只在曲线上采样，不向模拟写入粒子或消耗战斗随机数。 */
export function band(ctx: PixelPainter, curve: Curve, color: string, alpha: number, width: number,
  from = 0, to = 1, offset = 0, bias = 0, steps = 12) {
  if (alpha <= 0.005 || width <= 0 || to <= from) return;
  const vertices = new Array<number>(steps * 4);
  let a = curve(from), p = a;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const b = i === steps ? p : curve(mix(from, to, (i + 1) / steps));
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (a.y - b.y) / len, ny = (b.x - a.x) / len;
    const half = 0.5 * width * Math.sin(Math.PI * u) ** 0.7 * (1 + bias * (2 * u - 1));
    vertices[i * 2] = p.x + nx * (offset + half);
    vertices[i * 2 + 1] = p.y + ny * (offset + half);
    if (i && i < steps) {
      const j = (steps * 2 - i) * 2;
      vertices[j] = p.x + nx * (offset - half);
      vertices[j + 1] = p.y + ny * (offset - half);
    }
    a = p;
    p = b;
  }
  ctx.polygon(vertices, color, alpha);
}

export function glint(ctx: PixelPainter, p: Point, radius: number, palette: readonly string[], alpha: number, angle = 0) {
  if (radius <= 0 || alpha <= 0) return;
  for (let i = 0; i < 2; i++) {
    const r = radius * (i ? 0.62 : 1);
    const a = angle + Math.PI / 2 * i, dx = r * Math.cos(a), dy = r * Math.sin(a);
    ctx.beam(p.x - dx, p.y - dy, p.x + dx, p.y + dy, 1, palette[3], alpha * 0.82);
  }
  ctx.beam(p.x - 1, p.y, p.x + 1, p.y, 1.6, palette[4], alpha);
}

export function sparks(ctx: PixelPainter, p: Point, age: number, palette: readonly string[], radius: number, count = 9) {
  if (age < 0 || age >= 1) return;
  for (let i = 0; i < count; i++) {
    const k = Math.min(1, age / (0.68 + 0.32 * noise(i + 8)));
    if (k >= 1) continue;
    const a = noise(i + 62) * 2 * Math.PI, d = radius * (0.45 + 0.65 * noise(i)) * out(k);
    const length = d - 1 - (1 - k) * (1 + 4 * noise(i + 12));
    const x = Math.cos(a), y = Math.sin(a);
    ctx.beam(p.x + x * length, p.y + y * length + 5 * k * k, p.x + x * d, p.y + y * d + 5 * k * k, 1, palette[2 + i % 3], 1 - k);
  }
}

/** 分身另画影刃时选同姿态的空柄，保留完整手腕、刀镡和衣袖。 */
export function shade(ctx: PixelPainter, p: Point, pose: number, left: boolean, alpha: number,
  kind: "rush" | "past" | "wake") {
  if (alpha <= 0) return;
  const x = Math.round(p.x), y = Math.round(p.y), sign = left ? -1 : 1;
  const past = kind === "past";
  if (!ctx.hasTexture(sheet.texture)) {
    ctx.polygon([x - 6, y + 4, x - 4, y - 11, x, y - 15, x + 6, y + 4], past ? ink[2] : violet[1], alpha);
    return;
  }
  const hiltOnly = !past && (pose === 9 || pose === 10);
  const frame = String(pose + (left ? 16 : 0) + (hiltOnly ? sheet.hiltOffset : 0));
  const before = ctx.globalAlpha;
  function stamp(dx: number, dy: number, tint: number | undefined, weight: number) {
    ctx.globalAlpha = alpha * weight;
    ctx.spriteFrame(sheet.texture, frame, {
      x: x + dx, y: y + sheet.footOffsetY + dy,
      originX: sheet.anchorX / sheet.frameSize, originY: sheet.anchorY / sheet.frameSize,
      angle: 0, scaleX: 1, scaleY: 1, silhouette: tint,
    });
  }
  if (kind === "wake") {
    stamp(-sign, 0, 0xcb8cff, 0.85);
    stamp(0, 0, 0x401c75, 1);
  } else {
    stamp(-sign, 0, past ? 0x204aa0 : 0xcb8cff, 0.94);
    stamp(sign, -1, past ? 0x143d8d : 0xf2cfff, 0.86);
    stamp(-sign, -1, past ? 0x2957b5 : 0xcb8cff, 0.86);
    stamp(0, 0, past ? 0x01030a : 0x28143f, 1);
    if (!past) stamp(0, 0, undefined, 0.25);
    const [eyeX, eyeY] = KATANA_EYES[pose];
    ctx.beam(x + sign * (eyeX - 1), y + eyeY + 0.5, x + sign * (eyeX + 2), y + eyeY + 0.5,
      1, past ? "#719dec" : "#fffaff", alpha);
    ctx.beam(x - 5, y + 5, x + 5, y + 5, 1, past ? "#204aa0" : "#cb8cff", alpha);
  }
  ctx.globalAlpha = before;
}
