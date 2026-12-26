import type { FloatingText } from "../../core/types";
import type { PixelPainter } from "../PixelPainter";

type Notice = NonNullable<FloatingText["katanaNotice"]>;

/** 只在第一处有效命中留下斜切的金痕。两截刃口向相反方向抽离，露出目标。 */
export function drawExtremeCut(ctx: PixelPainter, hit: Extract<Notice, { kind: "extreme" }>, age: number) {
  const t = age / 0.24;
  if (t < 0 || t >= 1) return;
  const a = hit.angle - Math.PI * 0.31;
  const dx = Math.cos(a), dy = Math.sin(a);
  const alpha = ctx.globalAlpha * (1 - t * t);
  const split = 1 - (1 - t) ** 3;
  for (const side of [-1, 1]) {
    const point = (along: number, across: number) => [
      Math.round(hit.hitX + side * (dx * along - dy * across)),
      Math.round(hit.hitY + side * (dy * along + dx * across)),
    ];
    const tip = 14 + split * 8;
    const root = 17 * t;
    const knee = root + (tip - root) * 0.32;
    ctx.polygon([...point(root, -1), ...point(knee, -2.5), ...point(tip, 0), ...point(root, 2)],
      "#ff952e", alpha);
    ctx.polygon([...point(root, -1), ...point(tip, 0), ...point(knee, 1), ...point(root, 1)],
      "#fff9cd", alpha);
    const drift = 3 + split * 5;
    ctx.polygon([...point(root * 0.6, drift), ...point(knee, drift - 2), ...point(knee + 4, drift - 3)],
      "#ffda62", alpha * 0.92);
  }
}

/** 原生 12px 字形配暗底，金线表示满势命中，翡翠色只给有效治疗。 */
export function drawKatanaNotice(
  ctx: PixelPainter, t: FloatingText, notice: Notice, slots: number[], x: number, y: number, half: number,
) {
  const alpha = ctx.globalAlpha;
  const left = x - half - 3;
  const width = half * 2 + 6;
  const healed = notice.kind === "extreme" && notice.healed;
  ctx.globalAlpha = alpha * 0.84;
  ctx.fillStyle = "#0c1325";
  ctx.fillRect(left, y - 11, width, 13);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = healed ? "#45d7a2" : "#f59a34";
  for (const edge of [left, left + width - 1]) ctx.fillRect(edge, y - 8, 1, 7);
  ctx.fillStyle = "#ffe599";
  ctx.fillRect(left - 1, y - 6, 3, 3);
  ctx.fillRect(left + width - 2, y - 6, 3, 3);
  ctx.font = '12px "Fusion Pixel 12px", monospace';
  ctx.textPaddingBottom = 3;
  ctx.fillStyle = "#07080f";
  ctx.fillTextSlot(slots[0], t.s, x, y + 1);
  ctx.fillStyle = t.c;
  ctx.fillTextSlot(slots[1], t.s, x, y);
  ctx.textPaddingBottom = 0;
}
