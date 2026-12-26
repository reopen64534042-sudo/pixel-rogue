import type { GameCore } from "../../core/GameCore";
import type { Point } from "../../core/types";
import { VIEW } from "../../data/constants";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import type { PixelPainter } from "../PixelPainter";

const TAU = Math.PI * 2;
const blue = "#3070ff", ice = "#61deff", pearl = "#f1ffff", amber = "#ffce70";
const unit = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => 1 - (1 - unit(v)) ** 3;
const noise = (i: number) => {
  const n = Math.sin(i * 157.73 + 7.3) * 5831;
  return n - Math.floor(n);
};

export function timeCutFade(core: GameCore) {
  const { cut, releasedAt } = core.ultimate;
  return cut ? ease((WB.ultimate.speedDuration - cut.remaining) / 0.33)
    : 1 - ease((core.time - releasedAt) / 0.26);
}

/** 两端收尖，中间一段偏向刀刃一侧。 */
function edge(ctx: PixelPainter, x: number, y: number, a: number, len: number, size: number, color: string, alpha: number) {
  const u = Math.cos(a), v = Math.sin(a), dx = len * u, dy = len * v;
  ctx.polygon([x - dx, y - dy, x - dx * 0.12 - v * size, y - dy * 0.12 + u * size,
    x + dx, y + dy, x + v * size * 0.5, y - u * size * 0.5], color, alpha);
}
function flare(ctx: PixelPainter, x: number, y: number, r: number, a: number) {
  edge(ctx, x, y, 0, r * 1.4, 1.2, ice, a);
  edge(ctx, x, y, Math.PI / 2, r, 1.1, pearl, a);
  ctx.polygon([x - 2, y, x, y - 2, x + 2, y, x, y + 2], pearl, a);
}

/** 起手时钟面断成十二段。刻度沿切线脱落，在地面层消散，保留怪群和预警的轮廓。 */
function shatterDial(ctx: PixelPainter, x: number, y: number, age: number) {
  const t = unit(age / 0.68);
  if (!t || t >= 1) return;
  const hit = Math.min(t * 10, 1) * (1 - t * t);
  const r = 39 + 37 * ease(t * 2);
  ctx.glow(x, y, r * 1.7, r * 1.5, 0x1847be, 0.33 * hit);
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12 + (1 - ease(t * 2)) * 0.6;
    const spin = Math.max(0, t - 0.26) ** 2;
    const radius = r + spin * (38 + 74 * noise(i));
    const angle = a + spin * (noise(i + 7) - 0.5);
    const u = Math.cos(angle), v = Math.sin(angle);
    const px = x + radius * u, py = y + radius * v * 0.86;
    const k = hit * (1 - t * noise(i + 2));
    const major = i % 3 === 0;
    edge(ctx, px, py, angle, major ? 12 : 6, major ? 3 : 1.8, major ? amber : ice, k);
    edge(ctx, px, py, angle, major ? 9 : 5, 0.9, pearl, k);
    if (major) flare(ctx, px, py, 6, k);
    for (let j = 1; j < 5; j++) {
      const b = angle + TAU * j / 60;
      const rr = radius + spin * noise(i * 5 + j) * 35;
      const bx = x + rr * Math.cos(b), by = y + rr * Math.sin(b) * 0.86;
      edge(ctx, bx, by, b + spin, 2.5, 1, ice, k * 0.84);
      const c = b - 0.11;
      ctx.beam(bx + 5 * Math.cos(b), by + 4 * Math.sin(b), x + (rr + 5) * Math.cos(c),
        y + (rr + 5) * Math.sin(c) * 0.86, j === 1 ? 2 : 1, j === 1 ? pearl : ice, k * 0.74);
    }
    if (!major) continue;
    let ax = x + u * 18, ay = y + v * 15;
    for (let j = 1; j <= 8; j++) {
      const twist = j === 8 ? 0 : (noise(i * 9 + j + Math.floor(age * 12)) - 0.5) * 16;
      const length = 18 + (radius - 18) * j / 8;
      const bx = x + u * length - v * twist, by = y + v * length * 0.86 + u * twist;
      ctx.beam(ax, ay, bx, by, 4, blue, k * 0.33);
      ctx.beam(ax, ay, bx, by, 1, pearl, k * 0.95);
      ax = bx; ay = by;
    }
  }
}

/** 四十八刻的表盘只投在地上，亮刻从外缘依次熄灭。与敌方的红色预警分层。 */
export function drawStoppedClock(core: GameCore, ctx: PixelPainter) {
  const { cut } = core.ultimate;
  if (!cut) return;
  const elapsed = WB.ultimate.speedDuration - cut.remaining;
  const open = ease(elapsed / 0.45), close = unit(1 - cut.remaining / 0.35);
  const strength = (1 - close) * open;
  const x = Math.round(core.player.x), y = Math.round(core.player.y + 4);
  shatterDial(ctx, x, y - 8, elapsed);
  const r = 32 + open * 8 + (1 - open) * 56 - close * close * 19;
  const flareUp = unit(1 - elapsed / 0.75) + close;
  const spin = (1 - open) * 1.8 + close * close * 1.6;
  ctx.glow(x, y, 1.5 * r, 0.77 * r, 0x2462da, 0.32 * strength);
  for (let i = 0; i < 48; i++) {
    const a = TAU * i / 48 - Math.PI / 2 + spin;
    const u = Math.cos(a), v = Math.sin(a) * 0.48;
    const major = i % 4 === 0, lit = i < cut.remaining / WB.ultimate.speedDuration * 48;
    const shade = lit ? (major ? amber : ice) : "#6273a0";
    const alpha = strength * (major ? 0.72 : 0.33) * (lit ? 1 : 0.45);
    const inner = r - (major ? 5 : 2);
    ctx.beam(x + u * inner, y + v * inner, x + u * r, y + v * r, 1, shade, alpha);
    if (major && lit) {
      const px = x + u * (r + 3), py = y + v * (r + 3);
      ctx.polygon([px - 1, py, px, py - 1.5, px + 1, py, px, py + 1.5], amber, alpha);
    }
    if (i % 4 !== 0) {
      const b = a + TAU / 48;
      ctx.beam(x + u * (r + 1), y + v * (r + 1), x + Math.cos(b) * (r + 1),
        y + Math.sin(b) * (r + 1) * 0.48, 1, ice, strength * (0.2 + flareUp * 0.34));
    }
  }
  const hand = elapsed * TAU / WB.ultimate.speedDuration - Math.PI / 2 + spin;
  ctx.beam(x, y, x + Math.cos(hand) * r, y + Math.sin(hand) * r * 0.48, 1, amber, strength * 0.68);
  flare(ctx, x + Math.cos(hand) * r, y + Math.sin(hand) * r * 0.48, 3, strength);
}

/** 电光沿角色两侧分叉，枝干在 15 Hz 换形，轮廓则连续绕行。 */
function arc(ctx: PixelPainter, x: number, y: number, time: number, side: number, radius: number) {
  const frame = Math.floor(time * 15) + side * 77;
  const base = time * 3.7 + side * Math.PI;
  let ax = 0, ay = 0;
  for (let i = 0; i <= 9; i++) {
    const a = base + 0.21 * i;
    const r = radius + noise(frame * 29 + i) * 7;
    const bx = Math.round(x + Math.cos(a) * r), by = Math.round(y + Math.sin(a) * r * 0.84);
    if (i > 0) {
      const alpha = 0.22 + 0.77 * Math.sin(Math.PI * (i - 0.5) / 9);
      ctx.beam(ax, ay, bx, by, 4, blue, alpha * 0.28);
      ctx.beam(ax, ay, bx, by, 2, ice, alpha * 0.74);
      ctx.beam(ax, ay, bx, by, 1, pearl, alpha);
      if (i === 4 || i === 7) {
        const px = bx + Math.cos(a) * 7, py = by + Math.sin(a) * 5;
        ctx.beam(bx, by, px, py, 1, ice, alpha * 0.8);
        ctx.beam(px, py, px + Math.cos(a + 1.45) * 5, py + Math.sin(a + 1.45) * 4, 1, ice, alpha * 0.45);
        if (i === 4) flare(ctx, bx, by, 4, alpha * 0.93);
      }
    }
    ax = bx; ay = by;
  }
}

function speedLines(core: GameCore, ctx: PixelPainter, power: number) {
  const { cam, time } = core;
  const x = cam.x + VIEW.w / 2, y = cam.y + VIEW.h / 2;
  for (let i = 0; i < 42; i++) {
    const t = (time * (0.8 + noise(i) * 0.9) + noise(3 * i)) % 1;
    const a = i * 2.4;
    const u = Math.cos(a), v = Math.sin(a);
    const bound = Math.min(246 / Math.abs(u), 141 / Math.abs(v));
    const d = bound - (1 - t) * (12 + noise(i + 8) * (24 + 46 * power));
    const width = 6 + noise(7 * i) * (12 + power * 26);
    const alpha = Math.sin(Math.PI * t) * (0.22 + power * 0.46);
    edge(ctx, x + d * u, y + d * v, a, width, i % 3 ? 0.7 : 1.3, i % 4 ? ice : pearl, alpha);
  }
}

function finish(core: GameCore, ctx: PixelPainter) {
  const { releasedAt, releasePoint: p, releaseScars: scars } = core.ultimate;
  const t = (core.time - releasedAt) / 0.44;
  if (t < 0 || t >= 1) return;
  const fade = (1 - t) ** 2, a = -0.075, extent = VIEW.w * (0.5 + ease(t * 4) * 0.3);
  ctx.glow(p.x, p.y - 5, 240, 22, 0x568eff, 0.7 * fade, a);
  ctx.glow(p.x, p.y - 5, 83, 46, 0x87eaff, 0.62 * fade);
  edge(ctx, p.x, p.y - 5, a, extent, 7 * fade + 1, blue, 0.56 * fade);
  edge(ctx, p.x, p.y - 5, a, extent, 3 * fade + 0.7, pearl, 0.94 * fade);
  edge(ctx, p.x + 7, p.y - 3, a - 0.03, extent * 0.58, 1, ice, fade);
  flare(ctx, p.x + 9, p.y - 5, 36 * fade, fade);
  let sparks = 0;
  for (const e of scars) {
    const { x, y, seed } = e;
    if (x < core.cam.x - 48 || x > core.cam.x + VIEW.w + 48 || y < core.cam.y - 48 || y > core.cam.y + VIEW.h + 48) continue;
    const angle = -0.82 + 0.35 * Math.sin(seed * 37);
    const len = (e.r + (e.lethal ? 23 : 10)) * (0.5 + ease(t * 4) * 0.8);
    edge(ctx, x, y, angle, len, 3, blue, 0.68 * fade);
    edge(ctx, x, y, angle, len, 1.4, pearl, 1 - t);
    if (e.lethal) edge(ctx, x, y, angle + 1.72, len * 0.68, 1.2, ice, fade);
    if (sparks++ > 24) continue;
    for (let i = 0; i < 7; i++) {
      const b = angle + (i % 2 ? Math.PI : 0) + (noise(seed + i) - 0.5) * 1.6;
      const d = ease(t) * (len + noise(i * seed) * 12);
      edge(ctx, x + d * Math.cos(b), y + d * Math.sin(b) + 7 * t * t, b, 5 - 4 * t, 1, i % 3 ? ice : amber, 1 - t);
    }
  }
}

export function drawTimeCut(core: GameCore, ctx: PixelPainter, character?: (x: number, y: number) => boolean) {
  const { cut } = core.ultimate;
  if (!cut) return finish(core, ctx);
  const p = core.player, age = WB.ultimate.speedDuration - cut.remaining;
  const opening = 1 - unit(age / 0.52), closing = 1 - unit(cut.remaining / 0.42);
  const power = Math.max(opening, closing);
  const x = p.x, y = p.y - 5;
  speedLines(core, ctx, power);
  const oldTint = ctx.silhouetteOverride;
  let prev: Point | null = null;
  for (const echo of cut.trail) {
    const strength = unit(1 - (core.time - echo.born) / 0.27);
    if (Math.hypot(echo.x - x, echo.y - p.y) < 3) continue;
    if (prev && Math.hypot(echo.x - prev.x, echo.y - prev.y) < 64) {
      for (const dy of [-10, -4, 2])
        ctx.beam(prev.x, prev.y + dy, echo.x, echo.y + dy, dy === -4 ? 4 : 1, dy === -4 ? blue : ice, strength * 0.44);
    }
    prev = echo;
    ctx.silhouetteOverride = strength < 0.58 ? 0x346afe : 0x77ecff;
    ctx.globalAlpha = strength * 0.54;
    character?.(echo.x, echo.y);
    edge(ctx, echo.x, echo.y - 5, Math.atan2(echo.dy, echo.dx), 12, 1, ice, strength * 0.64);
  }
  ctx.silhouetteOverride = oldTint;
  ctx.globalAlpha = 1;
  for (const [e, hit] of cut.marks) {
    if (e.dead || e.x < core.cam.x - 32 || e.x > core.cam.x + VIEW.w + 32 ||
        e.y < core.cam.y - 32 || e.y > core.cam.y + VIEW.h + 32) continue;
    const flash = unit(1 - (core.time - hit.lastHit) / 0.18);
    const angle = -0.82 + 0.35 * Math.sin(e.seed * 37);
    const len = 5 + e.r * 0.7 + flash * 13 + closing * 5;
    const slices = hit.frozenAt === undefined ? Math.min(3, hit.hits) : 2;
    for (let i = 0; i < slices; i++) {
      const cross = i && hit.frozenAt !== undefined;
      const a = cross ? angle + 1.72 : angle;
      const px = e.x + (cross ? 0 : i * 3), l = i ? len * 0.73 : len;
      edge(ctx, px, e.y - 2, a, l + 1, 2.8, "#172652", 0.92);
      edge(ctx, px, e.y - 2, a, l, 1.3, cross ? amber : ice, 1);
      edge(ctx, px, e.y - 2, a, l * 0.82, 0.66, pearl, 1);
    }
    if (flash || closing) flare(ctx, e.x, e.y - 2, 9 * (flash + closing), Math.max(flash, closing));
  }
  if (core.iaiStar && core.iaiStar.age < WB.iai.foldback.duration) return;
  const radius = 14 + opening * 15 - closing * 6;
  ctx.glow(x, y, 34, 31, 0x246efc, 0.52 + power * 0.24);
  ctx.glow(x, y, 18, 16, 0x63eeff, 0.37);
  for (let i = 0; i < 2; i++) arc(ctx, x, y, age, i, radius);
  for (let i = 0; i < 18; i++) {
    const t = (noise(i) + age * 1.5) % 1;
    const a = i * 2.4 + t * 0.32;
    const r = radius + (closing ? 1 - t : t) * (12 + power * 40);
    edge(ctx, x + r * Math.cos(a), y + r * Math.sin(a) * 0.82, a, 1.8 + 4 * power, 0.9,
      i % 5 ? ice : amber, Math.sin(t * Math.PI) * 0.88);
  }
  if (opening > 0 || closing > 0) {
    const len = 105 * power;
    ctx.glow(x, y, len, 8, 0x6cbcff, 0.64 * power, -0.08);
    edge(ctx, x, y, -0.08, len, 1.6, pearl, power);
    flare(ctx, x + 7, y - 1, 16 * power, power);
  }
}
