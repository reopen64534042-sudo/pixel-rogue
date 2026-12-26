import { shadowDistance, type KatanaShadow } from "../../core/KatanaShadow";
import type { Point } from "../../core/types";
import type { PixelPainter } from "../PixelPainter";
import { band, between, glint, ink, noise, out, ramp, ray, shade, smooth, sparks, teal, violet } from "./katanaShadowArt";
import { drawReturn } from "./katanaReturn";
import { drawHooks, drawReelHand } from "./katanaSever";

/** 刀光与拖迹沿居合轴旋转，人物保持正立，左向时镜像上短下长的刀锋。 */
function bladeSpace(s: KatanaShadow, p: Point) {
  const side = s.dx < 0 ? -1 : 1;
  return (d: number, h: number) => ({
    x: p.x + s.dx * d - s.dy * h * side,
    y: p.y + s.dy * d + s.dx * h * side,
  });
}

function drawPointCut(ctx: PixelPainter, s: KatanaShadow, p: Point) {
  // 近敌和短程撞墙可早于正常拔刀姿态命中，手边冷光提前跟上实际开刃步。
  const begin = s.drawStep - 2;
  if (s.step < begin) return;
  const peak = Math.min(26, s.stopStep);
  const f = s.step <= s.drawStep ? 18 + 3 * ramp(s.step, begin, s.drawStep)
    : s.step < peak ? 21 + 5 * ramp(s.step, s.drawStep, peak) : 26 + s.step - peak;
  if (f > 38) return;
  const at = bladeSpace(s, p);
  const draw = out(ramp(f, 18, 22)), turn = out(ramp(f, 21.5, 26.5));
  const pass = smooth(ramp(f, 23, 32)), fade = smooth(ramp(f, 31.1, 38.2));
  const power = smooth(ramp(f, 19, 23.5)) * (1 - fade);
  const steel = ramp(f, 18, 21.9) * (1 - ramp(f, 29.82, 33.3));
  const shift = smooth(ramp(f, 18, 22));
  const point = (x: number, y: number) => at(x + 7 * shift, y + 3 * shift);
  const grip = point(6.6, -7.6 + .83 * pass);
  const tip = between(grip, point(15.5 + .45 * pass, -1.7 + 1.72 * pass + 1.2 * fade), draw);
  const base = between(tip, grip, 1.15);
  const tail = between(tip, point(-26.8 - 2 * pass - 4 * fade, 10.35 + 1.1 * pass + 1.5 * fade), turn * .94);
  const upper = (u: number) => between(base, tip, u);
  const lower = (u: number) => between(tail, tip, u);
  const side = s.dx < 0 ? -1 : 1;
  const angle = Math.atan2(s.dy, s.dx);
  const width = 1.12;
  const near = steel * (1 - .52 * fade);
  ctx.glow(tip.x, tip.y, 11, 9, 0xcb8cff, power * .28, angle);
  band(ctx, upper, violet[1], .24 * near, 3.9 * width, 0, 1, .64 * side, .08);
  band(ctx, upper, "#9862f6", .78 * near, 1.85 * width, .03, 1, .44 * side, .14);
  ray(ctx, base, tip, 1.1, "#efe4ff", near);
  band(ctx, upper, "#e4c8ff", .73 * near, .68, .11, .72, -1.43 * side);
  const energy = power * out(ramp(f, 21.5, 23));
  if (energy > 0) {
    const stop = 1 - .30 * fade, mid = lower(.68);
    ctx.glow(mid.x, mid.y, 17, 8, 0x8343cf, .31 * energy, angle);
    band(ctx, lower, violet[1], .28 * energy, 5 * width, .11 * fade, stop, -.86 * side, .27);
    band(ctx, lower, "#9862f6", .92 * energy, 2.05 * width, .11 * fade, stop, -.44 * side, .37);
    band(ctx, lower, "#dfbaff", energy, 1.17 * width, .11 * fade, stop, .04 * side, .42);
    ray(ctx, lower(.25), lower(stop), .92, "#fffaff", energy);
    if (turn > .27) {
      band(ctx, lower, "#ce9dff", .85 * energy, .74, .02, .63, -(2.12 + fade * 1.62) * side, .3);
      band(ctx, lower, "#e4c8ff", .80 * energy, .68, .65, .88, -1.7 * side);
      band(ctx, lower, "#bd8aff", .86 * energy, .73, .1, .54, (2.1 + fade) * side, .23);
    }
    glint(ctx, lower(1 - .79 * smooth(ramp(f, 22.2, 32))), (2.5 + 1.46 * Math.sin(Math.PI * pass)) * energy, violet, energy, angle - .24 * side);
  }
  if (f < 23) glint(ctx, tip, 3.2 * Math.sin(Math.PI * ramp(f, 18, 23)), violet, .86, angle - .23 * side);
}

function drawRush(ctx: PixelPainter, s: KatanaShadow) {
  const f = s.step, left = s.dx < 0;
  const lift = 4 * Math.sin(Math.PI * ramp(f, 15.9, 28.2));
  const p = { x: s.x + s.dx * s.distance, y: s.y + s.dy * s.distance - lift };
  const at = bladeSpace(s, p);
  const active = Math.min(f, s.stopStep);
  const fade = 1 - ramp(f, 46, 61);
  const power = out(ramp(f, 6, 14)) * (1 - ramp(f, s.stopStep - 5, s.stopStep + 6));
  if (f < 14) sparks(ctx, s, f / 14, violet, 25, 12);
  if (power > 0) {
    for (const age of [5, 3]) {
      const earlier = active - age;
      if (earlier < 7) continue;
      const d = shadowDistance(earlier, s.reach);
      shade(ctx, { x: s.x + s.dx * d, y: s.y + s.dy * d - lift }, earlier < 19 ? 14 : earlier < 24 ? 9 : 10, left, (age === 3 ? .25 : .12) * power, "wake");
    }
    const len = Math.min(60, s.distance);
    const stream = (side: number, bow: number, k: number) => (u: number) =>
      at(-3 - len * (1 - u) * k, -6 + side * (1.45 - u * .74) + bow * Math.sin(u * Math.PI) + 3 * u);
    band(ctx, stream(0, .4, .95), "#5127ab", .38 * power, 5.2, 0, 1, 0, .72);
    band(ctx, stream(-5, -1, .85), violet[2], .54 * power, .75, 0, .98, 0, .38);
    band(ctx, stream(-2, 1, 1), violet[3], .57 * power, .89, 0, .98, 0, .38);
    band(ctx, stream(1, -1.7, .71), violet[2], .47 * power, .8, 0, .98, 0, .38);
    band(ctx, stream(4, -1.5, .93), violet[3], .69 * power, .86, 0, .98, 0, .38);
    for (let i = 0; i < 10; i++) {
      const k = (noise(i + 661) + f * .065) % 1, x = -9 - k * (28 + 28 * noise(i + 2));
      if (x < -s.distance) continue;
      const y = -6 + (noise(i + 23) - .5) * (10 + k * 19);
      ray(ctx, at(x, y), at(x + 1 + 4 * noise(i + 28), y + .7), .8, violet[2 + i % 2], (.8 - .66 * k) * power);
    }
  }
  const pose = f < 4 ? 8 : f < 11 ? 14 : f < 14 ? 12 : f < 17 ? 15 : f < 20 ? 13 : f < 24 ? 9 : f < 33 ? 10 : f < 41 ? 11 : 8;
  ctx.glow(p.x, p.y - 5, 22, 20, 0x8343cf, .31 * fade);
  shade(ctx, p, pose, left, fade, "rush");
  if (s.hooks?.length) drawReelHand(ctx, s);
  drawPointCut(ctx, s, p);
  if (f >= 33 && f < 50) {
    const q = ramp(f, 33, 50);
    sparks(ctx, at(0, 4), q, violet, 22);
    glint(ctx, at(7, -4), 5.7 * Math.sin(q * Math.PI), violet, 1);
  }
  if (f >= 46) {
    for (let j = 0; j < 15; j++) {
      const k = (1 - fade) * (.4 + noise(j + 87) * .6);
      const point = at((noise(j + 5) - .54) * 19 - 19 * k, 4 - noise(j + 3) * 18 - 27 * k);
      ctx.beam(point.x, point.y, point.x + 1 + j % 3, point.y, 1 + j % 2, violet[1 + j % 3], fade);
    }
  }
}

export function drawKatanaShadows(ctx: PixelPainter, shadows: readonly KatanaShadow[]) {
  for (const s of shadows) {
    if (s.rewind) drawReturn(ctx, s.rewind, s.step);
    if (s.hooks?.length) drawHooks(ctx, s, s.hooks);
    drawRush(ctx, s);
    for (const hit of s.impacts) {
      const age = (s.step - hit.step) / 14;
      if (age >= 1) continue;
      const palette = hit.source === "shadowReturn" ? ink : hit.source === "shadowSever" ? teal : violet;
      const d = 8 * (1 - age);
      ctx.beam(hit.x - d, hit.y + d, hit.x + d, hit.y - d, 1.45, palette[3], 1 - age);
      sparks(ctx, hit, age, palette, 16, 6);
    }
  }
}
