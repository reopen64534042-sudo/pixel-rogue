import type { GameCore } from "../core/GameCore";
import { WEB_SHOT } from "../data/enemies";
import { PALETTE_HEX as P } from "../data/palette";
import type { PixelPainter } from "./PixelPainter";

function stitch(ctx: PixelPainter, path: readonly number[], color: string, opacity: number) {
  for (const w of [2, 1])
    for (let i = 2; i < path.length; i += 2) {
      ctx.beam(path[i - 2], path[i - 1], path[i], path[i + 1], w, w > 1 ? P.ink0 : color, opacity);
    }
}

function spark(ctx: PixelPainter, x: number, y: number, r: number) {
  ctx.fillStyle = P.white;
  ctx.fillRect(x - r, y, r * 2 + 1, 1);
  ctx.fillRect(x, y - r, 1, r * 2 + 1);
}

/** Only the leading knot touches the player. The strands trail toward the launch point. */
export function drawFlyingSilk(core: GameCore, ctx: PixelPainter, highContrast: boolean) {
  for (const s of core.webs.shots) {
    const x = Math.round(s.x),
      y = Math.round(s.y);
    if (s.burst !== null) {
      const q = s.burst / WEB_SHOT.scatter;
      for (let j = 0; j < 6; j++) {
        const dx = Math.cos(j * 2.399),
          dy = Math.sin(j * 2.399);
        const px = x + dx * (3 + 10 * q),
          py = y + dy * q * 8 - 3 * Math.sin(q * Math.PI) + 3 * q;
        ctx.beam(px, py, px + 2 * dx, py + 2 * dy, 1, j % 2 ? P.white : P.iceCyan, 1 - q);
      }
      continue;
    }
    if (s.age <= WEB_SHOT.windup) {
      ctx.glow(x, y, 14, 12, 0x57e6ff, 0.42);
      spark(ctx, x - 5, y, 2 + Math.round(s.age * 17));
      continue;
    }
    const angle = Math.atan2(s.dy, s.dx),
      dx = Math.cos(angle),
      dy = Math.sin(angle);
    const point = (n: number, k: number) => [x - dx * n - dy * k, y - dy * n + dx * k];
    for (const k of [-1, 0, 1]) {
      const len = (k === 0 ? 24 : 15) * Math.min(1, (s.age - WEB_SHOT.windup) * 17);
      const tail = k * 2.8;
      stitch(
        ctx,
        [
          x - dx,
          y - dy,
          ...point(len * 0.39, tail),
          ...point(len * 0.84, tail + 1.8 * Math.sin(s.age * 42 + k)),
          ...point(len, tail),
        ],
        highContrast || !k ? P.white : "#c0d7ed",
        k === 0 ? 0.9 : 0.65,
      );
    }
    ctx.glow(x, y, 11, 9, 0x85ccff, 0.46);
    ctx.fillStyle = P.ink0;
    ctx.fillRect(x - 3, y - 3, 7, 7);
    ctx.fillRect(x - 4, y - 1, 9, 3);
    ctx.fillRect(x - 1, y - 4, 3, 9);
    ctx.fillStyle = highContrast ? P.white : P.bone;
    ctx.fillRect(x - 2, y - 2, 5, 5);
    ctx.fillRect(x - 3, y - 1, 7, 3);
    ctx.fillRect(x - 1, y - 3, 3, 7);
    ctx.fillStyle = P.iceDeep;
    ctx.fillRect(x - 2, y, 5, 1);
    ctx.fillRect(x - 1, y - 2, 1, 5);
    spark(ctx, x + 1, y - 1, Math.round(s.age * 17) % 2 ? 2 : 1);
  }
}

export function drawAttachedSilk(core: GameCore, ctx: PixelPainter, height: number, highContrast: boolean) {
  if (!core.webs.slowT) return;
  const age = WEB_SHOT.duration - core.webs.slowT;
  const pull = 1 + Math.round(3 * Math.max(0, 1 - age / 0.14));
  const x = Math.round(core.player.x),
    y = Math.round(core.player.y - height) + 4;
  const left = x - 7 - pull,
    right = x + 7 + pull;
  const silk = highContrast ? P.white : "#a0c6dd";
  stitch(ctx, [left, y - 1, x - 4, y + 1, x + 2, y + 3, right, y - 1], P.white, 1);
  stitch(ctx, [left, y + 3, x - 2, y + 1, x + 5, y - 1, right, y + 3], highContrast ? P.white : P.bone, 1);
  stitch(ctx, [left, y - 1, left + 2, y + 4, x - 1, y + 2, right - 2, y + 4, right, y - 1], silk, 0.94);
  spark(ctx, right - 2, y, age < 0.16 ? 2 : 1);
  ctx.fillRect(left + 2, y + 1 + Math.round(Math.sin(core.time * 19)), 2, 1);
}
