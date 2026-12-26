import type { GameCore } from "../../core/GameCore";
import type { BladeField } from "../../core/KatanaBlades";
import type { Point } from "../../core/types";
import { VIEW } from "../../data/constants";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import type { PixelPainter } from "../PixelPainter";

type Piece = BladeField["pieces"][number];
const TAU = Math.PI * 2;
const { sin, cos, round } = Math;
const sat = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => 1 - (1 - t) ** 3;
const jade = "#5bffce", pearl = "#f1fff4", sea = "#139e9e", deep = "#092442";
const gold = "#ffcb59", honey = "#fff2af", amber = "#c96323";

function visible(core: GameCore, x: number, y: number, pad: number) {
  return x >= core.cam.x - pad && x <= core.cam.x + VIEW.w + pad &&
    y >= core.cam.y - pad && y <= core.cam.y + VIEW.h + pad;
}

/** 刀阵和飞刃保留碎玉断口、暗背与白刃。 */
function blade(ctx: PixelPainter, x: number, y: number, a: number, length: number, alpha: number, socket = false) {
  const u = cos(a), v = sin(a), w = Math.max(1.5, length * 0.15);
  const tx = round(x + u * length * 0.62), ty = round(y + v * length * 0.62);
  const bx = round(x - u * length * 0.38), by = round(y - v * length * 0.38);
  const lx = round(bx + u * 2 - v * w), ly = round(by + v * 2 + u * w);
  const rx = round(bx + v * w), ry = round(by - u * w);
  ctx.beam(bx, by, tx, ty, w * 2 + 3, sea, alpha * 0.2);
  ctx.polygon([tx + u, ty + v, lx - v, ly + u, bx - 2 * u, by - 2 * v, rx + v, ry - u], deep, alpha);
  ctx.polygon([tx, ty, lx, ly, bx, by, rx, ry], sea, alpha);
  ctx.polygon([tx, ty, lx, ly, bx, by], jade, alpha);
  ctx.beam(lx, ly, tx, ty, 1, pearl, alpha);
  ctx.beam(rx, ry, bx + u * length * 0.55, by + v * length * 0.55, 1, socket ? honey : "#a3ffef", alpha * 0.92);
  if (socket) {
    ctx.beam(bx - v * 3, by + u * 3, bx + v * 3, by - u * 3, 2, amber, alpha);
    ctx.beam(bx - v * 3, by + u * 3 - 1, bx + v * 3, by - u * 3 - 1, 1, gold, alpha);
    ctx.beam(bx - u, by - v, bx - u * 4, by - v * 4, 2, deep, alpha);
    ctx.beam(bx - u * 3, by - v * 3, bx - u * 5, by - v * 5, 1, honey, alpha);
  }
}

/** 布刃点固定，只旋转尖刃。亮面和暗面共用一道脊线，尖端预示当前的归鞘方向。 */
function restingTip(ctx: PixelPainter, piece: Piece, player: Point, dense: boolean, alpha: number) {
  const { x, y } = piece;
  const dx = player.x - x, dy = player.y - y;
  const d = Math.hypot(dx, dy);
  if (d < 1 || alpha <= 0) return;
  const u = dx / d, v = dy / d;
  const length = dense ? 7.5 : 9, halfWidth = dense ? 2.6 : 3.1;
  const tx = x + u * length * 0.62, ty = y + v * length * 0.62;
  const bx = tx - u * length, by = ty - v * length;
  const wx = -v * halfWidth, wy = u * halfWidth;
  ctx.polygon([tx + u, ty + v, bx - u + wx - v, by - v + wy + u,
    bx - u - wx + v, by - v - wy - u], deep, alpha);
  ctx.polygon([tx, ty, bx + wx, by + wy, bx - wx, by - wy], sea, alpha);
  ctx.polygon([tx, ty, bx - wx, by - wy, bx, by], jade, alpha);
  ctx.beam(bx, by, tx, ty, 1, pearl, alpha);
}

function glint(ctx: PixelPainter, x: number, y: number, r: number, alpha: number) {
  x = round(x);
  y = round(y);
  ctx.beam(x - r, y, x + r, y, 1, honey, alpha);
  ctx.beam(x, y - r * 1.4, x, y + r * 1.4, 1, pearl, alpha);
  ctx.polygon([x - 2, y, x, y - 2, x + 2, y, x, y + 2], gold, alpha * 0.58);
}

/** 尾端透明、锋端收尖的双层流光。在相邻位置间绘制，不把真实飞刃拉成长条。 */
function wake(ctx: PixelPainter, x: number, y: number, a: number, length: number, alpha: number, warm = false) {
  const u = cos(a), v = sin(a), tx = x - u * length, ty = y - v * length;
  const mx = x - u * length * 0.24, my = y - v * length * 0.24;
  ctx.polygon([tx, ty, mx - v * 3, my + u * 3, x, y, mx + v * 3, my - u * 3], warm ? amber : sea, 0.34 * alpha);
  ctx.polygon([tx, ty, mx - v, my + u, x, y, mx + v, my - u], warm ? gold : jade, 0.84 * alpha);
  ctx.beam(mx, my, x, y, 1, pearl, alpha);
}

/** 刀阵只在拔刀和归鞘的瞬间显形。刀背向两侧展开，收刀时金色刃线反向卷入。 */
function crown(ctx: PixelPainter, p: Point, phase: number, inward: boolean) {
  if (phase <= 0 || phase >= 1) return;
  const q = inward ? 1 - phase : phase;
  const alpha = sat(q * 6) * (1 - q * q);
  const spread = ease(sat(q * 2.6));
  const reach = (inward ? 60 : 75) * spread + q * 12;
  const y = p.y - 6;
  ctx.glow(p.x, y, reach * 1.4, reach, 0x149c8b, 0.39 * alpha);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + side * (0.18 + i * 0.28) * spread + (inward ? q * 1.8 : 0);
      const u = cos(a), v = sin(a);
      const length = reach * (i % 2 === 0 ? 1 : 0.78);
      const x1 = p.x + u * length, y1 = y + v * length;
      const x2 = p.x + u * 19, y2 = y + v * 19;
      const bright = alpha * (i % 2 ? 0.68 : 1);
      wake(ctx, x1, y1, a, Math.max(0, length - 15), bright, inward || i % 2 === 1);
      if (!inward && i % 2 === 0) {
        const bend = 4 * side;
        ctx.polygon([x2, y2, x1, y1, x1 - u * 21 - v * bend, y1 - v * 21 + u * bend], jade, bright * 0.45);
        blade(ctx, x1, y1, a, 23 - q * 8, bright);
      }
      if (i % 2 === 0) glint(ctx, x1, y1, 4, bright);
      let bx = x1, by = y1;
      for (let j = 1; j <= 5; j++) {
        const b = a - side * j * 0.052;
        const r = length - j * j * (inward ? 1.4 : 0.8);
        const x = p.x + r * cos(b), yy = y + r * sin(b);
        ctx.beam(bx, by, x, yy, j === 1 ? 2 : 1, inward ? honey : jade, bright * (1 - j / 6));
        bx = x; by = yy;
      }
    }
  }
}

/** 双侧错层刀阵。出鞘时由持刀手分裂，短暂外冲再定形，收刀时合向同一条刀脊。 */
function mantle(core: GameCore, ctx: PixelPainter, field: BladeField) {
  const age = WB.ultimate.bladeDuration - field.remaining;
  const p = field.recall ?? core.player;
  const facing = core.player.dx < 0 ? -1 : 1;
  const q = field.progress;
  const last = field.pieces.at(-1);
  const impulse = last && !field.recall ? sat(1 - (core.time - last.born) / 0.19) : 0;
  const handX = p.x + facing * 6, handY = p.y - 4;
  const t = core.time;
  ctx.glow(p.x, p.y - 10, 39, 32, 0x17daaf, (0.28 + impulse * 0.14) * (1 - q));
  crown(ctx, p, field.recall ? q : age / 0.64, !!field.recall);
  if (age < 0.29 && !field.recall) {
    const k = sat(age / 0.29);
    const x = handX + facing * 10;
    ctx.glow(x, handY - 4, 43, 16, 0xffdf7b, 0.94 * (1 - k), -0.4 * facing);
    if (k < 0.44) blade(ctx, x, handY - 4, facing < 0 ? -2.74 : -0.4, 23, 1, true);
    glint(ctx, x, handY - 4, 3 + 13 * sin(k * Math.PI), 1 - k);
    for (let i = 0; i < 12; i++) {
      const a = 2.4 * i, r = ease(k) * (17 + i % 4 * 5);
      wake(ctx, x + cos(a) * r, handY - 4 + sin(a) * r, a, 7, 1 - k, i % 3 === 0);
    }
  }
  for (let i = 0; i < 6; i++) {
    const j = i % 3, side = i < 3 ? -1 : 1;
    const k = sat((age - 0.05 - i * 0.012) / 0.31);
    const open = ease(k) * (1 - q ** 2);
    if (open < 0.03) continue;
    const phase = t * 3 + j * 0.98 + side * 0.72;
    const flare = sin(Math.PI * k) * 6 + impulse * 4;
    const angle = -Math.PI / 2 + side * (0.34 + j * 0.44 + 0.12 * sin(phase) + impulse * 0.23);
    const offsetX = side * (12 + 6 * j + cos(phase) * 1.3 + flare);
    const offsetY = -24 + j * 11 + sin(phase) * 2;
    const turn = q * 2.7;
    const x = p.x + (offsetX * cos(turn) - offsetY * sin(turn)) * open + facing * (7 + 3 * i) * (1 - open);
    const y = p.y + (offsetX * sin(turn) + offsetY * cos(turn)) * open - (4 + i) * (1 - open);
    const a = angle + turn + side * (1 - k) * 1.3;
    const n = 16 - j * 2 + sin(phase) * 0.8;
    if (k < 1 || q > 0) wake(ctx, x, y, Math.atan2(y - handY, x - handX) + (q ? Math.PI : 0), 12, 0.8);
    const shine = sat((sin(phase * 1.6) - 0.68) * 3.1);
    blade(ctx, x, y, a, n, 0.97 - j * 0.09, j !== 2);
    if (shine > 0) glint(ctx, x + cos(a) * n * 0.6, y + sin(a) * n * 0.6, 3, shine);
    const drift = (t * 1.2 + i * 0.37) % 1;
    const sx = x + side * (3 + 4 * drift), sy = y + 8 - drift * 15;
    ctx.beam(sx, sy, sx + side, sy - 2, 1, j === 1 ? gold : jade, sin(drift * Math.PI) * 0.86);
  }
}

/** 两枚回旋刃各画半圈，普攻画前方短弧。薄弧只跟随挥砍，不覆盖整块判定扇区。 */
function arcCut(ctx: PixelPainter, piece: Piece, t: number) {
  const { from, angle, kind } = piece;
  const spin = kind === "spin";
  const radius = Math.hypot(piece.x - from.x, piece.y - from.y);
  const span = spin ? Math.PI : WB.styles.katana.spread;
  const head = angle - (spin ? Math.PI : span * 0.5) + span * ease(t);
  const tail = span * (0.28 + 0.6 * sin(t * Math.PI));
  let x = from.x + cos(head) * radius, y = from.y + sin(head) * radius;
  const alpha = 1 - t * t;
  for (let i = 1; i <= 14; i++) {
    const d = i / 14, a = head - tail * d;
    const r = radius * (1 - d * (spin ? 0.12 : 0.29));
    const nx = from.x + cos(a) * r, ny = from.y + sin(a) * r;
    const l = alpha * (1 - d);
    ctx.beam(x, y, nx, ny, 1 + 5 * sin(d * Math.PI), sea, 0.56 * l);
    ctx.beam(x, y, nx, ny, 1.5, jade, l);
    if (i % 4 === 1) blade(ctx, nx, ny, a + Math.PI * 0.5, 12, l);
    if (i % 3 !== 0) ctx.beam(x + cos(a) * 4, y + sin(a) * 4, nx + cos(a) * 4, ny + sin(a) * 4, 1, honey, 0.72 * l);
    x = nx;
    y = ny;
  }
  blade(ctx, from.x + cos(head) * radius, from.y + sin(head) * radius, head + Math.PI / 2, 17, alpha, true);
}

function launch(ctx: PixelPainter, piece: Piece, t: number) {
  if (piece.kind === "swing" || piece.kind === "spin") {
    arcCut(ctx, piece, t);
    return;
  }
  const { from, kind } = piece;
  const dx = piece.x - from.x, dy = piece.y - from.y, a = Math.atan2(dy, dx);
  const gale = kind === "gale", thrust = kind === "thrust";
  const count = thrust ? 5 : gale ? 4 : 3;
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? -1 : 1;
    const u = ease(sat(t * 1.25 - i * 0.055));
    const across = side * i * (thrust ? 3 : 2) * (1 - t) + (gale ? 15 * sin(u * Math.PI) : 0);
    const x = from.x + dx * u - sin(a) * across, y = from.y + dy * u + cos(a) * across;
    const angle = gale ? a + 0.59 * cos(u * Math.PI) : a;
    const alpha = (1 - t * t) * (1 - i * 0.15);
    wake(ctx, x, y, angle, 24 - i * 3, alpha, i === 1);
    blade(ctx, x, y, angle, 14 - i, alpha);
  }
}

/** 从布阵点沿真实线性回收轨迹切回刀鞘。仅拖尾分层，刃尖不做额外缓动。 */
function returning(ctx: PixelPainter, piece: Piece, to: Point, q: number, i: number, dense: boolean) {
  const dx = to.x - piece.x, dy = to.y - piece.y;
  const x = piece.x + dx * q, y = piece.y + dy * q;
  const a = Math.atan2(dy, dx), d = Math.hypot(dx, dy);
  const tail = Math.min(d * q, 64, 12 + d * 0.28);
  const alpha = (dense ? 0.72 : 0.95) * sat((1 - q) * 7);
  if (tail > 1) wake(ctx, x, y, a, tail, alpha, i % 5 === 1);
  if (!dense && tail > 15) {
    const side = i % 2 ? 2.6 : -2.6;
    const sx = x - sin(a) * side, sy = y + cos(a) * side;
    ctx.beam(sx - cos(a) * tail * 0.38, sy - sin(a) * tail * 0.38,
      sx - cos(a) * tail * 0.8, sy - sin(a) * tail * 0.8, 1, pearl, 0.47 * alpha);
  }
  blade(ctx, x, y, a, dense ? 10 : 14, alpha);
}

/** 每次真实爆刃有一道金色交叉刀痕。大群贯穿时只给最近数次画完整外圈。 */
export function drawBurst(ctx: PixelPainter, at: Point, age: number, full = true) {
  const t = sat(age / 0.3);
  if (t >= 1) return;
  const k = 1 - t, size = WB.ultimate.burstRadius * (0.1 + 0.9 * ease(t));
  const a = -0.52 + sin(at.x + at.y) * 0.35;
  if (full) ctx.glow(at.x, at.y, 34 + 21 * t, 26 + 17 * t, 0x6dffcb, 0.75 * k * k);
  for (let i = 0; i < 4; i++) {
    const b = a + i * Math.PI / 2, len = (i % 2 ? 18 : 28) * k;
    wake(ctx, at.x + cos(b) * len, at.y + sin(b) * len, b, len, k, true);
  }
  if (!full) return;
  for (let i = 0; i < 10; i++) {
    const b = a + i * TAU / 10, r = size * (i % 2 ? 0.68 : 1);
    const x = at.x + cos(b) * r, y = at.y + sin(b) * r;
    wake(ctx, x, y, b, r * (1 - t), k * 0.75, i % 2 === 0);
    if (i % 2 === 0) blade(ctx, x, y, b + 0.15, 6 + 6 * k, k);
    else glint(ctx, x, y, 2, k);
  }
  glint(ctx, at.x, at.y, 9 * k, k);
}

function bursts(core: GameCore, ctx: PixelPainter, field: BladeField) {
  let seen = 0;
  for (let i = field.bursts.length - 1; i >= 0; i--) {
    const burst = field.bursts[i], age = core.time - burst.born;
    if (age >= 0.3) break;
    if (!visible(core, burst.x, burst.y, WB.ultimate.burstRadius)) continue;
    drawBurst(ctx, burst, age, seen++ < 4);
  }
}

export function drawBlades(core: GameCore, ctx: PixelPainter, field: BladeField) {
  const { recall, pieces, progress } = field;
  if (recall) ctx.glow(recall.x, recall.y, 48, 31, 0x54f6d3, progress * 0.76);
  const dense = pieces.length > 26;
  let flourishes = 0;
  for (let i = pieces.length - 1; i >= 0; i--) {
    const piece = pieces[i];
    if (recall) {
      const x = piece.x + (recall.x - piece.x) * progress;
      const y = piece.y + (recall.y - piece.y) * progress;
      if (visible(core, x, y, 72)) returning(ctx, piece, recall, progress, i, dense);
      continue;
    }
    const age = core.time - piece.born;
    const duration = piece.kind === "spin" ? 0.25 : piece.kind === "star" || piece.kind === "rush" ? 0.11 : 0.18;
    if (age < duration && flourishes < 7) {
      launch(ctx, piece, age / duration);
      flourishes++;
    }
    if (!visible(core, piece.x, piece.y, 14)) continue;
    const alpha = sat(age / (duration * 0.78)) * (dense ? 0.84 : 0.96);
    restingTip(ctx, piece, core.player, dense, alpha);
  }

  if (!core.iaiStar || core.iaiStar.age >= WB.iai.foldback.duration) mantle(core, ctx, field);
  if (recall) {
    // 四道旋入的金痕标记归鞘位置，角色可继续自由移动。
    const r = 4 + 20 * (1 - progress);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + progress * Math.PI * 1.4;
      wake(ctx, recall.x + cos(a) * r, recall.y + sin(a) * r, a + 1.9, 12, 0.9, true);
    }
    if (progress > 0.65) glint(ctx, recall.x, recall.y, 4 + 13 * (progress - 0.65), 0.94);
  }
  bursts(core, ctx, field);
}

/** 合刀亮脊停留一拍，再从刀尖向镡口收光。爆刃可跨过最后一个回收步。 */
export function drawBladeFinish(core: GameCore, ctx: PixelPainter, field: BladeField) {
  bursts(core, ctx, field);
  const at = field.recall;
  const t = sat((core.time - core.ultimate.bladeFinishedAt) / 0.32);
  if (!at || t >= 1) return;
  const face = core.player.dx < 0 ? -1 : 1;
  const angle = face < 0 ? Math.PI + 0.35 : -0.35;
  const k = 1 - sat((t - 0.25) / 0.75);
  const x = at.x + face * (5 + 8 * k), y = at.y - 4 - 3 * k;
  ctx.glow(x, y, 52 * k, 12, 0xffde86, 0.95 * k, angle);
  blade(ctx, x, y, angle, 24 * k, sat(k * 2), true);
  const r = 12 + t * 14;
  for (let i = 0; i < 8; i++) {
    const a = TAU * i / 8 - 0.35;
    wake(ctx, at.x + cos(a) * r, at.y + sin(a) * r, a, (1 - t) * r, 0.66 * k, i % 2 === 0);
  }
  glint(ctx, x + cos(angle) * 12 * k, y + sin(angle) * 12 * k, 8 * k, k);
}
