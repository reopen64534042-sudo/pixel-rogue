import type { Point } from "../../core/types";
import { KATANA_CHARACTER as sheet } from "../characters/KatanaCharacter";
import { KATANA_EYES } from "../characters/KatanaSwing";
import type { PixelPainter } from "../PixelPainter";
import { mix, ramp } from "./katanaShadowArt";

export type Palette = readonly string[];
export const jade = ["#061420", "#0b3752", "#137590", "#28d6d6", "#94fff3", "#ecfffa"];
export const lilac = ["#140d2f", "#3c1965", "#8441cc", "#c081ff", "#f1c1ff", "#fff5ff"];
export const deep = ["#01030a", "#050e26", "#10347e", "#1c50ab", "#4780d6", "#78aff5"];
export const edge = ["#010209", "#08183b", "#163b85", "#295ebd", "#6396ec", "#a9ceff"];
export const ink = "#090c1e";
export const TAU = 2 * Math.PI;
export const unit = (t: number) => Math.min(1, Math.max(0, t));
export const out = (t: number) => 1 - (1 - t) ** 3;
export const hand = (p: Point) => offset(p, 0, -5);
export const offset = (p: Point, dx: number, dy: number): Point => ({ x: p.x + dx, y: p.y + dy });
export const polar = (p: Point, a: number, r: number) => offset(p, r * Math.cos(a), r * Math.sin(a));
export const local = (p: Point, a: number, d: number, h = 0) =>
  offset(p, d * Math.cos(a) - h * Math.sin(a), d * Math.sin(a) + h * Math.cos(a));
export const atArc = (p: Point, rx: number, ry: number, a: number) => offset(p, rx * Math.cos(a), ry * Math.sin(a));
export const axis = (a: Point, b: Point, fallback: number) =>
  Math.hypot(a.x - b.x, a.y - b.y) < .001 ? fallback : Math.atan2(b.y - a.y, b.x - a.x);

// 只读的固定种子，粒子运动与模拟步同步，不消耗战斗随机数。
export function noise(i: number): number {
  const v = Math.sin(i * 127.1 + 68.31) * 43758.5453;
  return v - Math.floor(v);
}

type Profile = number | ((u: number) => number);
const rgb = (color: string) => Number.parseInt(color.slice(1), 16);

/** 把小样的刀面、细边、刀尖和原生人物帧绘入游戏现有的像素绘制器。 */
export class ShadowBrush {
  constructor(readonly ctx: PixelPainter) {}

  path(pts: Point[], color: string, alpha = 1) {
    if (alpha > .002) this.ctx.polygon(pts.flatMap(p => [p.x, p.y]), color, alpha);
  }

  pen(a: Point, b: Point, width: number, color: string, alpha = 1) {
    if (alpha > .002 && width > 0) this.ctx.beam(a.x, a.y, b.x, b.y, width, color, alpha);
  }

  aura(p: Point, r: number, color: string, a: number, sy = 1) {
    if (a > .003 && r > .1) this.ctx.glow(p.x, p.y, r, r * sy, rgb(color), a);
  }

  ellipse(p: Point, rx: number, ry: number, color: string, alpha: number) {
    if (alpha < .003) return;
    const count = rx > 30 ? 48 : 14;
    const pts: number[] = [];
    for (let i = 0; i < count; i++) {
      const a = TAU * i / count;
      pts.push(p.x + rx * Math.cos(a), p.y + ry * Math.sin(a));
    }
    this.ctx.polygon(pts, color, alpha);
  }

  arc(p: Point, rx: number, ry: number, start: number, end: number, width: number, color: string, a: number) {
    if (a < .003 || end <= start || width <= 0) return;
    const n = Math.max(4, Math.ceil((end - start) * Math.sqrt(Math.max(1, rx))));
    const pts = new Array<number>(4 * (n + 1));
    for (let j = 0; j <= n; j++) {
      const ang = mix(start, end, j / n), x = Math.cos(ang), y = Math.sin(ang);
      const i = 2 * j, k = pts.length - i - 2;
      pts[i] = p.x + (rx + width / 2) * x;
      pts[i + 1] = p.y + (ry + width / 2) * y;
      pts[k] = p.x + (rx - width / 2) * x;
      pts[k + 1] = p.y + (ry - width / 2) * y;
    }
    this.ctx.polygon(pts, color, a);
  }

  ribbon(curve: (t: number) => Point, col: string, a: number, width: Profile, bias: Profile = 0, n = 17) {
    if (a < .003) return;
    const pts = new Array<number>(4 * (n + 1));
    let prev = curve(0), p = prev;
    for (let j = 0; j <= n; j++) {
      const u = j / n, next = j === n ? p : curve((j + 1) / n);
      const w = (typeof width === "function" ? width(u) : width * Math.sin(Math.PI * u)) / 2;
      const h = typeof bias === "function" ? bias(u) : bias;
      const norm = Math.hypot(next.x - prev.x, next.y - prev.y) || 1;
      const x = (prev.y - next.y) / norm, y = (next.x - prev.x) / norm;
      const i = 2 * j, k = pts.length - i - 2;
      pts[i] = p.x + (h + w) * x; pts[i + 1] = p.y + (h + w) * y;
      pts[k] = p.x + (h - w) * x; pts[k + 1] = p.y + (h - w) * y;
      prev = p; p = next;
    }
    this.ctx.polygon(pts, col, a);
  }

  crescent(p: Point, r: number, sy: number, start: number, end: number, pal: Palette, alpha: number, thick: number) {
    if (alpha < .004 || r < .1) return;
    const n = r > 34 ? 32 : 17;
    const skin = (lo: number, hi: number, color: string, weight: number) => {
      const pts = new Array<number>((n + 1) * 4);
      for (let j = 0; j <= n; j++) {
        const u = j / n, a = mix(start, end, u), x = Math.cos(a), y = Math.sin(a) * sy;
        const w = thick * Math.max(0, Math.sin(Math.PI * u)) ** .66 * (.28 + u * .98);
        const i = 2 * j, k = pts.length - i - 2;
        pts[i] = p.x + (r + w * lo) * x; pts[i + 1] = p.y + (r + w * lo) * y;
        pts[k] = p.x + (r + w * hi) * x; pts[k + 1] = p.y + (r + w * hi) * y;
      }
      this.ctx.polygon(pts, color, alpha * weight);
    };
    skin(-1.25, .52, pal[1], .92);
    skin(-.93, .32, pal[2], 1);
    skin(-.75, .12, pal[0], 1);
    skin(.09, .25, pal[3], 1);
    skin(.17, .23, pal[4], 1);
    this.arc(p, r, r * sy, mix(start, end, .42), end, .78, pal[4], alpha);
  }

  lozenge(p: Point, w: number, h: number, col: string, a: number, yaw = 0) {
    this.path([local(p, yaw, -w), local(p, yaw, 0, -h), local(p, yaw, w), local(p, yaw, 0, h)], col, a);
  }

  shine(p: Point, r: number, pal: Palette, a = 1, ang = 0) {
    if (a <= .01 || r < .15) return;
    this.aura(p, r * 2.3, pal[3], .45 * a);
    this.lozenge(p, r, .16 * r, pal[3], a, ang);
    this.lozenge(p, r * .79, r * .13, pal[4], a, ang + Math.PI / 2);
    this.lozenge(p, r * .63, Math.max(.45, r * .065), pal[5], a, ang);
    this.lozenge(p, r * .54, r * .087, pal[5], a, ang + Math.PI / 2);
    this.pen(offset(p, -1, 0), offset(p, 1, 0), 1.8, pal[5], a);
  }

  spray(p: Point, v: number, pal: Palette, seed: number, count: number, distance: number, angle = 0, spread = TAU, gravity = 8) {
    if (v < 0 || v >= 1) return;
    for (let j = 0; j < count; j++) {
      const m = j + seed * 77, k = unit((v - .09 * noise(m + 44)) / (.63 + noise(m + 11) * .3));
      if (k <= 0 || k >= 1) continue;
      const d = (noise(m + 4) * .7 + .33) * distance * out(k), rot = angle + (noise(m) - .5) * spread;
      const q = offset(polar(p, rot, d), 0, k * k * gravity), col = pal[3 + j % 3];
      const size = 1.4 + noise(m + 61) * 6 * (1 - k);
      if (j % 3) this.pen(q, polar(q, rot, -size), .55 + noise(m + 20) * .7, col, 1 - k * k);
      else this.lozenge(q, size, .42 + noise(j + 710), col, 1 - k * .97, rot + k);
    }
  }

  stamp(pose: number, p: Point, color: string | null, a = 1, mag = 1, clip = 1, gripOnly = false) {
    const ctx = this.ctx;
    if (a < .004 || clip <= 0 || !ctx.hasTexture(sheet.texture)) return;
    const top = Math.round((1 - clip) * 36) + 24, before = ctx.globalAlpha;
    ctx.globalAlpha = unit(a);
    ctx.spriteFrame(sheet.texture, String(pose + (gripOnly ? sheet.hiltOffset : 0)), {
      x: Math.round(p.x), y: Math.round(p.y + sheet.footOffsetY * mag),
      originX: sheet.anchorX / sheet.frameSize, originY: sheet.anchorY / sheet.frameSize,
      angle: 0, scaleX: mag, scaleY: mag,
      crop: { x: 0, y: top, width: sheet.frameSize, height: sheet.frameSize - top },
      silhouette: color ? rgb(color) : undefined,
    });
    ctx.globalAlpha = before;
  }

  spirit(p: Point, pose: number, yaw: number, pal: Palette, a: number, mag = 1, clip = 1, gripOnly = false) {
    if (a < .01 || clip <= 0) return;
    const dir = Math.cos(yaw) >= 0 ? 1 : -1, f = pose + (dir < 0 ? 16 : 0);
    this.aura(offset(p, dir * 3, pose >= 12 ? -6 : -10), 18, pal[2], .4 * a);
    for (const [x, y, i] of [[-dir, 0, 2], [dir, 0, 4], [0, -1, 3], [0, 1, 1]])
      this.stamp(f, offset(p, x, y), pal[i], a * .95, mag, clip, gripOnly);
    this.stamp(f, p, pal[0], a, mag, clip, gripOnly);
    this.stamp(f, p, null, a * .18, mag, clip, gripOnly);
    if (clip < .8) return;
    const [eyeX, eyeY] = KATANA_EYES[pose];
    const eye = offset(p, dir * (eyeX - 1) * mag, (eyeY + 0.5) * mag);
    this.pen(eye, offset(eye, dir * 3, -.25), 1.17, pal[4], a * .95);
    this.aura(eye, 4.5, pal[3], a * .55);
  }

  tails(p: Point, angle: number, t: number, pal: Palette, n: number, a: number, side = 1) {
    const at = (u: number, j: number) => local(p, angle, -n * u,
      side * (j * 1.8 + Math.sin(u * 5.6 - t * .19 + j * .6) * n * .13 * u) - u * (n * .18 + j * 1.4));
    for (let j = 0; j < 2; j++) {
      const fn = (u: number) => at(u, j);
      this.ribbon(fn, pal[j ? 2 : 1], a * .96, u => (j ? 2.2 : 4) * (1 - u) + .08);
      this.ribbon(fn, pal[j ? 3 : 4], a * .92, u => (j ? .65 : 1.25) * (1 - u), u => (1 - u) * side * -1.18);
    }
  }

  plume(at: Point, t: number, pal: Palette, n: number, phase: number, sign: number) {
    if (phase <= 0 || phase >= 1) return;
    for (let j = 0; j < n; j++) {
      const v = ramp(phase, noise(j + 92) * .3, .6 + .4 * noise(j + 820));
      if (v <= 0 || v >= 1) continue;
      const x = (noise(j + 198) - .5) * (19 + 12 * v) + sign * v * 7;
      const pos = offset(at, x + Math.sin(v * 5 + j) * 1.8, mix(3, -12 - noise(j + 204) * 18, v));
      const q = Math.sin(v * Math.PI);
      this.lozenge(pos, (1 + noise(j + 6) * 3) * q, .5 + q * .7, j % 3 ? pal[2] : pal[0], q, .2 * sign + Math.PI / 2 + .33 * Math.sin(t * .1 + j));
      this.pen(pos, offset(pos, 1, 0), 1, pal[4], q * .94);
    }
  }
}
