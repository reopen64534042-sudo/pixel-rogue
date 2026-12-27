import type { KatanaShadow, ShadowHook } from "../../core/KatanaShadow";
import type { Enemy, Point } from "../../core/types";
import { spriteEntry } from "../assetRegistry";
import type { PixelPainter } from "../PixelPainter";
import { band, between, cubic, glint, mix, noise, ramp, ray, smooth, sparks, teal, violet } from "./katanaShadowArt";

function grip(s: KatanaShadow) {
  const f = s.step, extend = smooth(ramp(f, 3, 7)), pull = smooth(ramp(f, 12.6, 15.9)), release = smooth(ramp(f, 16.5, 20.5));
  const x = s.x + s.dx * s.distance, y = s.y + s.dy * s.distance - 4 * Math.sin(Math.PI * ramp(f, 15.9, 28.2));
  const hand = (d: number, h: number) => ({ x: x + d * s.dx, y: y + d * s.dy + h });
  return {
    shoulder: hand(1.5, -7), elbow: hand(2 + 4.5 * extend - 8 * pull + 3 * release, -3 - 2 * extend + 4 * pull - 2 * release),
    wrist: hand(4 + 8.4 * extend - 10 * pull + 3 * release, -5 - 2 * extend + 4 * pull - 2 * release),
  };
}

/** 肘先伸再屈。钩线从这个手部锚点发出，收拢时亮点反向流回。 */
export function drawReelHand(ctx: PixelPainter, s: KatanaShadow) {
  if (s.step > 21) return;
  const { shoulder, elbow, wrist } = grip(s);
  const fade = 1 - ramp(s.step, 18, 21.5);
  ray(ctx, shoulder, elbow, 3, "#251333", fade);
  ray(ctx, elbow, wrist, 3, "#251333", fade);
  ray(ctx, elbow, wrist, 1, violet[2], fade);
  ctx.beam(wrist.x, wrist.y - 2, wrist.x, wrist.y + 2, 1.4, violet[3], fade);
  const k = Math.sin(Math.PI * ramp(s.step, 12, 18));
  glint(ctx, wrist, 4.5 * k, violet, k, -.43);
}

function claw(ctx: PixelPainter, p: Point, angle: number, close: number, side: number, alpha: number) {
  const dx = Math.cos(angle), dy = Math.sin(angle), a = 1 - .38 * close;
  const at = (d: number, h: number) => ({ x: p.x + dx * d - dy * h * side, y: p.y + dy * d + dx * h * side });
  const tip = at(10 * a, 1.2 - 2.9 * close);
  const head = (t: number) => cubic(at(-8 * a, 0), at(a, -9 * a), at(8 * a, -5 * a), tip, t);
  const barb = (t: number) => cubic(tip, at(9 * a, .9 - 2 * close), at(5 * a, 1 - 3 * close), at(4 * a, 4 - 4 * close), t);
  ctx.glow(p.x, p.y, 10, 10, 0x8343cf, .55 * alpha);
  band(ctx, head, "#502298", alpha, 4 * a, 0, 1, side * .52, -.36);
  band(ctx, head, "#ad75fa", alpha, 2.35 * a, 0, 1, -side * .1, -.3);
  band(ctx, head, "#fcf3ff", alpha, 1, .06, 1, -side * a * .75);
  band(ctx, barb, "#a568ff", alpha, 1.88, 0, 1, 0, -.66);
  band(ctx, barb, "#ffe9ff", alpha, .93, 0, 1, -side * .39);
  glint(ctx, at(-4, 0), 2.9, violet, alpha, angle);
}

function ground(ctx: PixelPainter, p: Point, alpha: number) {
  ctx.polygon([p.x - 10, p.y, p.x - 5, p.y - 2, p.x + 6, p.y - 2, p.x + 10, p.y, p.x + 6, p.y + 3, p.x - 5, p.y + 3], "#050616", .97 * alpha);
}

/** 只取怪物原生轮廓，背后仍保留可移动、可攻击的实体。首领影子缩到相同的可读尺度。 */
function silhouette(ctx: PixelPainter, e: Enemy, p: Point, alpha: number, split: number) {
  const tex = (e.elite ? spriteEntry(e.spr + "_elite") : undefined) ?? spriteEntry(e.spr);
  if (!tex || !ctx.hasTexture(tex.tex)) { ground(ctx, p, alpha); return }
  const oldAlpha = ctx.globalAlpha;
  const scale = Math.min(1, 20 / Math.max(tex.w, tex.h));
  const draw = (dx: number, dy: number, color: number, weight: number, part = 0) => {
    const cut = Math.floor(tex.h / 2);
    ctx.globalAlpha = alpha * weight;
    ctx.spriteFrame(tex.tex, "__BASE", {
      x: Math.round(p.x + dx), y: Math.round(p.y - 1 + dy),
      angle: 0, scaleX: scale, scaleY: scale, originX: .5, originY: .5, silhouette: color,
      crop: part ? { x: 0, y: part < 0 ? 0 : cut, width: tex.w, height: part < 0 ? cut : tex.h - cut } : undefined,
    });
  };
  if (split > 0) {
    for (const side of [-1, 1]) {
      const dx = side * split * 6, dy = side * split * 7;
      draw(dx, dy - side, 0xd8baff, .9, side);
      draw(dx, dy, 0x070816, 1, side);
    }
  } else {
    draw(0, 1, 0x4cddc4, .90);
    draw(-1, -1, 0xcb8cff, .78);
    draw(1, -1, 0xcb8cff, .87);
    draw(0, 0, 0x080718, 1);
    ctx.beam(p.x - 5, p.y + 2, p.x + 1, p.y - 1, .9, "#6a559d", alpha * .9);
  }
  ctx.globalAlpha = oldAlpha;
}

function drawHook(ctx: PixelPainter, s: KatanaShadow, h: ShadowHook, wrist: Point, lane: number) {
  const f = s.step, e = h.target, side = h.side, at = h.point;
  if (h.cutStep !== undefined) {
    const k = ramp(f, h.cutStep, h.cutStep + 9);
    if (!h.landed || k >= 1) return;
    // 刀锋即将抵达时才入场的目标，命中当步保留短促的收钩光迹，伤害不等动画。
    if (h.cutStep - h.lockedAt < 5 && f < h.cutStep + 4) {
      const t = (f - h.cutStep) / 4;
      const foot = { x: e.x, y: e.y + Math.min(20, e.r + 4) };
      const tip = between(foot, at, t);
      ray(ctx, wrist, tip, 2, violet[1], .86 * (1 - t));
      ray(ctx, wrist, tip, .9, violet[4], 1 - t);
      claw(ctx, tip, Math.atan2(tip.y - wrist.y, tip.x - wrist.x), 1, side, 1 - t);
    }
    silhouette(ctx, e, at, 1 - k, 1 - (1 - k) ** 2);
    sparks(ctx, at, k, violet, 18);
    glint(ctx, at, 6 * (1 - k), teal, 1 - k, -.45);
    for (let j = 0; j < 6; j++) {
      const r = ramp(f, h.cutStep + j * .28, h.cutStep + 7 + j * .27);
      const pos = between(at, e, r);
      const x = pos.x + Math.sin(44 * j) * 3;
      ctx.beam(x, pos.y, x - .6, pos.y - side * 2, 1, teal[2 + j % 2], Math.sin(r * Math.PI));
    }
    return;
  }
  if (e.dead || e.hp <= 0 || e.burrowState !== undefined) return;
  const foot = { x: e.x, y: e.y + Math.min(20, e.r + 4) };
  // 每道钩从实际锁定的那一步起算。近处和补钩压短甩出、合爪和回收，保留原有远端节奏。
  const stagger = (side < 0 ? 0 : 1) + lane;
  // 剩余一帧内即斩中时，直接使用上方的瞬间收钩，避免负时长的预备动作。
  if (h.placeStep <= h.lockedAt) return;
  const scale = Math.min(1, (h.placeStep - h.lockedAt) / (11 + stagger));
  const cast = h.lockedAt + stagger * scale, land = cast + 6 * scale, lock = land + 2 * scale;
  const out = ramp(f, cast, land), close = smooth(ramp(f, land, lock)), pull = smooth(ramp(f, lock, h.placeStep));
  const tension = Math.sin(Math.PI * pull);
  const loose = between(foot, at, pull);
  loose.x -= s.dx * (side < 0 ? 6 : 15) * tension;
  loose.y -= s.dy * (side < 0 ? 6 : 15) * tension;
  const gripPoint = {
    x: loose.x - s.dx * (5.5 + 1.5 * close) + s.dy * side * (1.5 + 2.5 * tension),
    y: loose.y - s.dy * (5.5 + 1.5 * close) - s.dx * side * (1.5 + 2.5 * tension),
  };
  const curve = (target: Point, d: number, n: number) => ({
    x: target.x + s.dx * d - s.dy * n * side, y: target.y + s.dy * d + s.dx * n * side,
  });
  const reach = (u: number) => cubic(wrist, curve(wrist, 24, 32 + lane * 15), curve(gripPoint, -38, 13 + lane * 8), gripPoint, u);
  const hook = f < land ? reach(out) : gripPoint;
  const bow = (1 - pull) * (15 * (1 - close) + 5 + 12 * lane);
  const tether = (u: number) => f < land ? reach(out * u) :
    cubic(wrist, curve(between(wrist, hook, .4), 0, bow), curve(between(wrist, hook, .69), 0, bow * .75), hook, u);
  const alpha = ramp(f, cast - .25, cast + 1) * (1 - ramp(f, h.placeStep - 1, h.placeStep + 2));
  if (alpha > 0 && out > 0) {
    band(ctx, tether, violet[1], .43 * alpha, 3.8);
    band(ctx, tether, violet[2], alpha, 1.58);
    band(ctx, tether, violet[4], .94 * alpha, .82);
    band(ctx, tether, violet[2], .62 * alpha, .76, .04, .73, -side * (2.3 + 2 * Math.sin(out * Math.PI)));
    for (let j = 0; j < 3; j++) {
      const q = ((f - cast) * .13 + .33 * j) % 1;
      glint(ctx, tether(f < land ? q : 1 - q), 1.75, violet, alpha * .84, .34);
    }
  }
  if (pull < 1) ground(ctx, loose, 1);
  if (pull > .04) {
    for (let j = 0; j < 7; j++) {
      const q = Math.max(0, pull * .89 - noise(j + 38) * .42), p = between(foot, loose, q);
      const z = (j % 2 ? 1 : -1) * (noise(j + 9) * 4 + 1);
      ctx.beam(p.x + z, p.y, p.x + z + 1, p.y + side * (2 + noise(j) * 3), 1, violet[1 + j % 2], tension * .9);
    }
    silhouette(ctx, e, { x: loose.x, y: loose.y - 2.4 * tension }, ramp(pull, .04, .43), 0);
  }
  if (alpha > 0 && out > 0) {
    const prev = tether(.94);
    const angle = f < land ? Math.atan2(hook.y - prev.y, hook.x - prev.x) : Math.atan2(s.dy, s.dx) + side * mix(-.26, .36, close * (1 - pull));
    claw(ctx, hook, angle, close, side, alpha);
  }
  if (f >= land && f < lock + 4) {
    const q = ramp(f, land, lock + 4);
    sparks(ctx, foot, q, violet, 14);
    glint(ctx, foot, 4.9 * (1 - q), violet, 1 - q, -side * .58);
  }
}

export function drawHooks(ctx: PixelPainter, s: KatanaShadow, hooks: readonly ShadowHook[]) {
  const { wrist } = grip(s);
  let left = 0, right = 0;
  for (const hook of hooks) drawHook(ctx, s, hook, wrist, hook.side < 0 ? left++ : right++);
}
