import type { KatanaFootprints, ReturnRun } from "../../core/KatanaReturn";
import type { Point } from "../../core/types";
import { WARRIOR_BALANCE } from "../../data/warriorBalance";
import type { PixelPainter } from "../PixelPainter";
import { band, between, glint, ink, mix, noise, out, ramp, ray, shade, smooth } from "./katanaShadowArt";

const cfg = WARRIOR_BALANCE.shadow;
const first = cfg.rewind.startStep, end = cfg.endStep;
const tau = Math.PI * 2;

function oldShadow(ctx: PixelPainter, at: Point, pose: number, left: boolean, age: number, alpha: number) {
  ctx.glow(at.x, at.y - 2, 24, 21, 0x133f97, .3 * alpha);
  const ring = (t: number) => ({ x: at.x + Math.cos(t * tau + age) * 17, y: at.y + 4 + Math.sin(t * tau + age) * 5 });
  band(ctx, ring, ink[2], .94 * alpha, 1.5, 0, .56);
  band(ctx, ring, ink[3], .81 * alpha, .94, .54, .98);
  shade(ctx, at, pose, left, alpha, "past");
  for (let j = 0; j < 6; j++) {
    const k = (age * .57 + noise(j + 2)) % 1;
    const x = at.x + (j % 2 ? 1 : -1) * (8 + noise(j + 71) * 6), y = at.y + 4 - 23 * k;
    ctx.beam(x, y, x, y - 2, 1, ink[2 + j % 2], alpha * Math.sin(k * Math.PI) * .7);
  }
}

/** 满势时只展示两秒前的旧影。起点到旧影之间不画预告线。 */
export function drawOldShadow(ctx: PixelPainter, trail: KatanaFootprints, player: Point, time: number) {
  const oldest = trail.anchor(player);
  if (!oldest) return;
  const next = trail.ago(Math.max(0, trail.size - 5))!;
  const walking = Math.hypot(next.x - oldest.x, next.y - oldest.y) > .1;
  oldShadow(ctx, oldest, walking ? 4 + Math.floor(time * 12) % 4 : 8, next.x < oldest.x, time * 2, .83);
}

/** 冷光锋尖跟随真实判定点，余痕与整条刀路共线。 */
function drawBrush(ctx: PixelPainter, run: ReturnRun, step: number) {
  if (!run.start) return;
  const progress = (step - first) / (end - first);
  const fade = 1 - smooth(ramp(progress, .965, 1.16));
  if (progress <= 0 || fade <= 0) return;
  const dx = run.target.x - run.start.x, dy = run.target.y - run.start.y;
  const length = Math.hypot(dx, dy);
  if (length < .001) return;
  const nx = -dy / length, ny = dx / length;
  const head = run.position;
  const start = Math.max(0, progress - .425);
  const alpha = fade * ramp((Math.min(1, progress) - start) * length, 0, Math.min(12, length));
  const tail = between(run.start, run.target, start);
  const n = 22, outer: number[] = [], inner: number[] = [], rim: number[] = [];
  for (let i = 0; i <= n; i++) {
    const v = i / n, x = mix(tail.x, head.x, v), y = mix(tail.y, head.y, v) + 3;
    const k = v ** 1.23 * Math.max(0, 1 - v ** 9) ** .70;
    const offset = (w: number, h: number) => ({ x: x + nx * (h + w * k), y: y + ny * (h + w * k) });
    const put = (points: number[], w1: number, w2: number) => {
      const l = offset(w1, 0), r = offset(w2, 0), j = 2 * (2 * n - i);
      points[2 * i] = l.x; points[2 * i + 1] = l.y;
      if (i > 0 && i < n) { points[j] = r.x; points[j + 1] = r.y }
    };
    put(outer, -6.1, 2.3);
    put(inner, -4.7, -.55);
    put(rim, .84, 2.35);
    if (i > 1 && i < 16) {
      const q = offset(-5.7, -(1 - v) * 3);
      ctx.beam(q.x, q.y, q.x + dx / length * 1.6, q.y + dy / length * 1.6, .8, "#17479c", alpha * .78);
    }
  }
  ctx.polygon(outer, "#17479c", alpha);
  ctx.polygon(inner, "#01030a", alpha);
  ctx.polygon(rim, "#74a8e9", alpha);
  const tip = { x: head.x, y: head.y + 3 };
  ctx.glow(tip.x, tip.y, 11, 11, 0x3775d3, alpha * .40);
  glint(ctx, tip, 3.4, ink, alpha, -.72);
}

/** 表盘朝向与回斩直线一致，钟面位于怪物背后，切口从前景掠过。 */
function dial(run: ReturnRun, step: number) {
  const f = step - end, charge = out(ramp(f, -10, 0)), slip = out(ramp(f, 1.7, 11)), fall = ramp(f, 7, 24);
  const alpha = charge * (1 - smooth(ramp(f, 5, 21)));
  const center = run.target, start = run.start ?? run.position;
  // 仅给收刀加倾角，直线判定不随表盘转动。
  const approach = Math.atan2(start.y - center.y, start.x - center.x);
  const tilt = 1 - smooth(ramp(Math.abs(Math.sin(2 * approach)), 0, .8));
  const angle = approach - tilt * 35 * Math.PI / 180;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const at = (x: number, y: number, offset = 0) => ({ x: center.x + dx * x - dy * y, y: center.y + 1 + dy * x + dx * y + offset });
  const half = (sign: number) => (angle: number, r: number) => at(
    sign * (slip * 5.7 + fall * 2.8) + r * Math.cos(angle),
    sign * ((f < 0 ? 0 : .6) + slip * 3.4 + fall * 4 + .89 * r * Math.sin(angle)), fall * fall * 6);
  const radius = cfg.rewind.radius - 1.5 + 3.5 * (1 - charge) + .97 * Math.sin(Math.PI * ramp(f, 0, 4));
  return { f, alpha, charge, center, radius, at, half, angle };
}

export function drawClockFace(ctx: PixelPainter, run: ReturnRun, step: number) {
  if (step <= end - 10 || step > end + 21) return;
  const { alpha, center, radius, half } = dial(run, step);
  ctx.glow(center.x, center.y, 47, 43, 0x103479, alpha * .29);
  for (const s of [-1, 1]) {
    const p = half(s), points: number[] = [];
    for (let j = 0; j <= 24; j++) {
      const v = p(j * Math.PI / 24, radius + .4);
      points.push(v.x, v.y);
    }
    ctx.polygon(points, "#01030a", alpha * .94);
  }
}

function drawClock(ctx: PixelPainter, run: ReturnRun, step: number) {
  if (step <= end - 10 || step > end + 24) return;
  const { f, alpha, charge, center, radius, at, half, angle } = dial(run, step);
  for (const sign of [-1, 1]) {
    const point = half(sign);
    const arc = (u: number) => point(u * Math.PI, radius);
    band(ctx, arc, "#01030a", alpha, 5.5, 0, 1, 0, 0, 24);
    band(ctx, arc, "#13398a", .98 * alpha, 1.65, 0, 1, -.44 * sign, 0, 24);
    band(ctx, arc, "#386acd", alpha, 1, 0, 1, -1.05 * sign, 0, 24);
    band(ctx, arc, "#204997", .96 * alpha, .95, .02, .48, 2.47 * sign);
    band(ctx, arc, "#244990", .86 * alpha, .89, .58, .95, 2.44 * sign);
    for (let j = 0; j < 12; j++) {
      const v = ((j + .5) / 12 + (1 - charge) * .76 * sign + 1) % 1;
      if (v < .015 || v > .985) continue;
      const phi = v * Math.PI;
      ray(ctx, point(phi, radius - 1.5), point(phi, radius - (j % 2 ? 3.1 : 4.8)), j % 2 ? .82 : 1.13, j % 2 ? ink[2] : ink[3], alpha);
      if (j % 4 === 1) glint(ctx, point(phi, radius + 3.5), 1.7, ink, .78 * alpha, .25);
    }
    if (f >= 0) ray(ctx, arc(0), arc(1), 1.2, "#3261b4", alpha * (1 - ramp(f, 6, 15)));
  }
  if (f < 0) {
    if (f >= -5) glint(ctx, at(16 * ramp(f, -5, 0), 0), 4.5, ink, ramp(f, -5, 0), angle + .26);
    return;
  }
  const flash = 1 - smooth(ramp(f, 1, 10)), q = out(ramp(f, 0, 7));
  const cut = (u: number) => at(mix(44 + q * 3, -36 - q * 10, u), -.95 * Math.sin(u * Math.PI));
  ctx.glow(center.x, center.y, 46, 39, 0x0c2863, .5 * flash);
  band(ctx, cut, "#0a1b45", flash * .82, 9.3, 0, 1, 0, .12);
  band(ctx, cut, "#2050a4", flash, 7.25, 0, 1, 0, -.16);
  band(ctx, cut, "#010209", flash, 5.68, 0, 1, 0, -.15);
  band(ctx, cut, "#94bbff", flash, .76, .10, .39, -2.76);
  band(ctx, cut, "#658bdc", flash, .72, .54, .90, 2.15);
  band(ctx, cut, "#20469c", flash, .87, .02, .38, 3.55 + q * 1.9);
  band(ctx, cut, "#173884", flash, .98, .55, .99, -3.25 - 1.25 * q);
  glint(ctx, cut(.40 + .54 * out(ramp(f, 0, 5))), 6.8 * flash, ink, flash, angle);
  for (let i = 0; i < 24; i++) {
    const delay = noise(i + 111) * 4, k = ramp(f, delay, 12 + noise(i + 72) * 14);
    if (f < delay || k >= 1) continue;
    const theta = noise(i + 187) * tau, r = (i % 3 ? 21 : 11) + out(k) * (10 + noise(i + 61) * 16);
    const p = at(Math.cos(theta) * r, Math.sin(theta) * r * .91, k * k * 8);
    const a = theta + (i % 2 ? 1 : -1) * k * 3.35, len = (i % 4 === 0 ? 4.1 : 2.08) * (1 - .55 * k);
    const x = Math.cos(a) * len, y = Math.sin(a) * len;
    if (i % 3 === 1) ctx.polygon([p.x + x, p.y + y, p.x + y * .62, p.y - x * .62, p.x - x, p.y - y], "#01040c", 1 - k);
    ctx.beam(p.x + x, p.y + y, p.x - x, p.y - y, .85, ink[2 + i % 2], 1 - k);
  }
}

export function drawReturn(ctx: PixelPainter, run: ReturnRun, step: number) {
  const center = run.target, prev = run.start ?? run.position;
  if (step < end + 17) {
    const pose = step < end - 8 ? 8 : step < end ? 14 : step < end + 5 ? 10 : 11;
    oldShadow(ctx, center, pose, center.x < prev.x, step / 30, 1 - ramp(step, end + 4, end + 17));
  }
  drawBrush(ctx, run, step);
  drawClock(ctx, run, step);
}
