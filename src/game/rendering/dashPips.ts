import { drawHudBitmap } from "./hudBitmap";
import type { PixelPainter } from "./PixelPainter";

// 6×3 的短锋，白色亮尖仅在真正可冲刺时出现。每格间隔两像素，奇偶格数都能居中。
const blade = ["..IWWW", "bCCCW.", ".bbC.."];
const ready = { b: "#1a5f9e", C: "#57e6ff", I: "#d8f7ff", W: "#ffffff" };
const empty = { b: "#213659", C: "#364a6c", I: "#51637d", W: "#51637d" };
const charging = { b: "#1a5f9e", C: "#268fc4", I: "#57e6ff", W: "#57e6ff" };
const width = blade[0].length;
const stride = width + 2;
const fills = Array.from({ length: width }, (_, n) => blade.map(row => row.slice(0, n)));

/** 普通冲刺点共用一次回充进度，只有已用掉的第一格从左向右点亮。 */
export function drawDashPips(
  ctx: PixelPainter, cx: number, y: number, max: number, charges: number, recharge: number,
) {
  const left = Math.round(cx) - (max * stride - 2) / 2;
  const top = Math.round(y) - 1;
  const color = ctx.fillStyle;
  for (let i = 0; i < max; i++) {
    const x = left + i * stride;
    drawHudBitmap(ctx, blade, x, top, i < charges ? ready : empty);
    if (i === charges && recharge > 0) {
      const lit = Math.ceil((width - 1) * Math.min(1, recharge));
      drawHudBitmap(ctx, fills[lit], x, top, charging);
    }
  }
  ctx.fillStyle = color;
}
