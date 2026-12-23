import type { ArenaView } from "../core/ArenaObjectSystem";
import type { GameCore } from "../core/GameCore";
import { ARENA_CONTROLS, ARENA_OBJECTS } from "../data/arenaObjects";
import { VIEW } from "../data/constants";
import { PALETTE_HEX as P } from "../data/palette";
import type { PixelPainter } from "./PixelPainter";

const SPEC = ARENA_OBJECTS.obelisk;
const PULSE = ARENA_CONTROLS[SPEC.pulse.skillId];
const TAU = Math.PI * 2;
// 从正上方顺时针。每十二个刻度对应一秒，三枚菱形为整秒标记。
const MARKS = Array.from({ length: 36 }, (_, i) => {
  const a = (i + 1) * TAU / 36 - Math.PI / 2;
  return { dx: Math.cos(a), dy: Math.sin(a), major: (i + 1) % 12 === 0 };
});

function block(ctx: PixelPainter, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function ring(ctx: PixelPainter, x: number, y: number, radius: number, color: string, alpha: number) {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.stroke();
}

function rune(ctx: PixelPainter, x: number, y: number, color: string) {
  block(ctx, P.ink0, x - 1, y - 3, 3, 7);
  block(ctx, P.ink0, x - 3, y - 1, 7, 3);
  block(ctx, color, x, y - 2, 1, 5);
  block(ctx, color, x - 2, y, 5, 1);
  block(ctx, P.white, x, y, 1, 1);
}

/** 黑曜石阶、双斜面碑身和浮动晶核。整座碑在实体下层，近身时仍能看清角色。 */
function drawSpire(ctx: PixelPainter, x: number, y: number, time: number, active: boolean) {
  const energy = active ? P.gold : P.iceCyan;
  const dim = active ? P.pGold : P.iceDeep;
  ctx.globalAlpha = 1;
  block(ctx, P.ink0, x - 10, y - 1, 21, 5);
  block(ctx, P.ink0, x - 7, y - 4, 15, 4);
  block(ctx, P.steelDark, x - 9, y, 19, 3);
  block(ctx, P.steelMid, x - 6, y - 3, 13, 3);
  block(ctx, P.ink1, x - 5, y - 2, 11, 4);
  block(ctx, P.ink0, x - 4, y - 16, 9, 16);
  block(ctx, P.steelDark, x - 3, y - 15, 3, 13);
  block(ctx, P.steelMid, x - 3, y - 15, 1, 11);
  block(ctx, P.pBlueDk, x + 1, y - 15, 3, 13);
  block(ctx, dim, x, y - 13, 1, 12);
  block(ctx, P.ink0, x - 5, y - 16, 11, 3);
  block(ctx, P.pGold, x - 4, y - 15, 9, 1);
  for (const side of [-1, 1]) {
    block(ctx, dim, x + side * 7, y + 1, 1, 1);
    block(ctx, energy, x + side * 3, y - 8, 1, 3);
  }
  rune(ctx, x, y - 10, energy);
  const top = y - 21 + Math.round(Math.sin(time * 3.5));
  for (let i = -4; i <= 4; i++) {
    const width = Math.floor((4 - Math.abs(i)) * 0.75);
    block(ctx, P.ink0, x - width - 1, top + i, width * 2 + 3, 1);
    block(ctx, dim, x - width, top + i, width * 2 + 1, 1);
    block(ctx, energy, x - width, top + i, width + 1, 1);
  }
  block(ctx, P.white, x - 1, top - 2, 1, 3);
}

function drawObelisk(ctx: PixelPainter, o: ArenaView, time: number, fxAlpha: number, contrast: boolean) {
  const x = Math.round(o.x), y = Math.round(o.y);
  if (o.activatedAt !== null) {
    const t = Math.min(1, (time - o.activatedAt) / SPEC.pulseLife);
    // 外沿即时标明实际影响范围，内圈回响只作表现。
    ring(ctx, x, y, PULSE.radius, P.gold, (1 - t) * fxAlpha);
    ring(ctx, x, y, Math.round(PULSE.radius * (1 - (1 - t) ** 3)), P.iceCyan, (1 - t) * fxAlpha);
    for (let i = 2; i < MARKS.length; i += 3) {
      const { dx, dy } = MARKS[i];
      rune(ctx, x + Math.round(dx * PULSE.radius), y + Math.round(dy * PULSE.radius), P.gold);
    }
    return;
  }

  const pulse = 0.68 + 0.14 * Math.sin(time * 4);
  ring(ctx, x, y, o.radius + 1, P.ink0, 0.9);
  ring(ctx, x, y, o.radius, P.iceCyan, contrast || o.inside ? 1 : pulse);
  for (const [i, mark] of MARKS.entries()) {
    const px = x + Math.round(mark.dx * o.radius), py = y + Math.round(mark.dy * o.radius);
    const filled = (i + 1) / MARKS.length <= o.progress + 1e-8;
    const color = filled ? P.gold : P.iceCyan;
    ctx.globalAlpha = o.inside || filled || contrast ? 1 : pulse;
    if (mark.major) rune(ctx, px, py, color);
    else {
      block(ctx, P.ink0, px - 2, py - 2, 5, 5);
      block(ctx, color, px - 1, py - 1, 3, 3);
      if (filled) block(ctx, P.white, px, py, 1, 1);
    }
  }
  drawSpire(ctx, x, y, time, o.inside);
  if (!o.inside && !o.progress) return;
  // 贴身时，碑身下方的三段刻度和外围刻度同时显示真实蓄能，离圈时一起回落。
  block(ctx, P.ink0, x - 15, y + 7, 31, 5);
  for (let i = 0; i < 3; i++) {
    const barX = x - 14 + i * 10;
    const amount = Math.min(9, Math.floor((o.progress * 3 - i) * 9 + 1e-8));
    block(ctx, P.steelDark, barX, y + 8, 9, 3);
    if (amount > 0) block(ctx, P.gold, barX, y + 8, amount, 3);
  }
}

export function drawArenaObjects(core: GameCore, ctx: PixelPainter, fxAlpha: number, contrast: boolean): void {
  if (!core.arena.objects.length) return;
  const alpha = ctx.globalAlpha, fill = ctx.fillStyle, stroke = ctx.strokeStyle;
  for (const o of core.arena.objects) {
    const sx = o.x - core.cam.x, sy = o.y - core.cam.y;
    const reach = (o.activatedAt === null ? o.radius : PULSE.radius) + 5;
    if (sx < -reach || sy < -reach || sx > VIEW.w + reach || sy > VIEW.h + reach) continue;
    if (o.kind === "obelisk") drawObelisk(ctx, o, core.time, fxAlpha, contrast);
  }
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
}
