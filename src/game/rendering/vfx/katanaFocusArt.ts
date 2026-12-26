import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import type { PixelPainter } from "../PixelPainter";

const WIDTH = 32;
const HALF = WIDTH / 2;

// 右侧刀镡和反弧刃，左翼镜像。金橙刃背与白色刃口夹住镡心的青玉。
const wingColors: Record<string, string> = {
  k: "#211832", b: "#9f482d", a: "#ff9132", g: "#ffda58",
  w: "#fffde0", j: "#2385a3",
};
const wingRows = [
  "...........w",
  "..........wk",
  "..k.....wwgk",
  ".kgk..wwgak.",
  "kgwgkwggbk..",
  "kwjwgabk....",
  "kagabk..ak..",
  ".kbkaggbk...",
  "..k.kkk.....",
].map((row) => {
  // 只在载入时合并同色像素，帧内直接复用。
  const runs = [];
  for (let x = 0; x < row.length;) {
    const start = x;
    const key = row[x++];
    while (row[x] === key) x++;
    if (key !== ".") runs.push({ start, width: x - start, color: wingColors[key] });
  }
  return runs;
});

/** 连续槽只表示势。刀心通明的刀镡、刃翼和流光始终留在槽外，消耗全部势后仍可读。 */
export function drawKatanaFocus(
  ctx: PixelPainter,
  cx: number,
  y: number,
  value: number,
  riseAge: number,
  clarityRemaining: number,
  signalTime: number | null,
) {
  const alpha = ctx.globalAlpha;
  const fill = ctx.fillStyle;
  const left = cx - HALF;
  const rect = (x: number, top: number, w: number, h: number, color: string, opacity = 1) => {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha * opacity;
    ctx.fillRect(x, top, w, h);
  };

  // 蓝色平滑涨至 8 层变白，后四层逐层覆金。未就绪时保留末端一像素空槽。
  const ready = value >= WB.iai.cap;
  const full = value >= WB.iai.overflowCap;
  const base = ready ? WIDTH : Math.min(WIDTH - 1, Math.round(WIDTH * value / WB.iai.cap));
  const extra = Math.floor(value) - WB.iai.cap;
  const warmed = Math.min(WIDTH, Math.round(WIDTH * extra / (WB.iai.overflowCap - WB.iai.cap)));
  rect(left - 1, y - 1, WIDTH + 2, 5, "#15172e");
  rect(left, y, WIDTH, 3, "#31416a");
  if (base > 0) {
    rect(left, y, base, 3, ready ? "#92e3ff" : "#348dad");
    rect(left, y, base, 2, ready ? "#ebffff" : "#65c5df");
    rect(left, y, base, 1, ready ? "#ffffff" : "#b5f1ff");
  }
  if (warmed > 0) {
    rect(left, y, warmed, 3, full ? "#fb8d26" : "#df792a");
    rect(left, y, warmed, 2, full ? "#ffcf38" : "#ffb741");
    rect(left, y, warmed, 1, full ? "#fffacd" : "#ffe594");
  }

  // 已就绪的颜色始终可见，只有槽内明暗和原有一像素边缘缓慢变化。
  // 呼吸按模拟时间连续播放，9–12 层的覆金不会重置相位。
  if (ready && signalTime !== null) {
    const pulse = 0.5 + 0.5 * Math.cos(signalTime * 2 * Math.PI / 1.4);
    if (warmed < WIDTH) {
      rect(left + warmed, y + 1, WIDTH - warmed, 2, "#249ee4", 0.48 * (1 - pulse));
      rect(left + warmed, y + 2, WIDTH - warmed, 1, "#efffff", 0.62 * pulse);
    }
    if (warmed > 0) {
      rect(left, y + 1, warmed, 2, "#c65a16", 0.30 * (1 - pulse));
      rect(left, y + 1, warmed, 2, "#fff6ac", 0.48 * pulse);
    }
    const rim = full ? "#ffbc43" : "#63d9ff";
    rect(left + 1, y - 1, WIDTH - 2, 1, rim, 0.38 * pulse);
    rect(left + 1, y + 3, WIDTH - 2, 1, rim, 0.30 * pulse);

    // 刚够 8 层时斜光掠过全槽一次，后续每层只扫过已覆金的区段。
    const span = warmed || WIDTH;
    const sweepTime = warmed ? 0.16 : 0.22;
    if (riseAge >= 0 && riseAge < sweepTime) {
      const t = riseAge / sweepTime;
      const head = Math.round((span + 6) * t);
      for (let row = 0; row < 3; row++) {
        const end = head - row;
        const start = Math.max(0, end - 4);
        const width = Math.min(span, end) - start;
        if (width > 0) rect(left + start, y + row, width, 1, "#ffffff", 1 - 0.4 * t);
      }
      if (!warmed && head >= 3 && head <= WIDTH) {
        rect(left + head - 2, y - 1, 2, 1, "#c9ffff", 0.85);
        rect(left + head - 3, y + 3, 2, 1, "#72e6ff", 0.85);
      }
    }
  }
  // 满势时槽心向下扣合，静止剪影也和 8 层的平刃有别。
  if (full) {
    rect(cx - 4, y + 3, 8, 1, "#a55328");
    rect(cx - 3, y + 3, 6, 1, "#ffd344");
    rect(cx - 2, y + 4, 4, 1, "#e37b28");
    rect(cx - 1, y + 2, 2, 3, "#fff8bb");
  }

  if (clarityRemaining > 0) {
    const age = Math.max(0, WB.clarity.duration - clarityRemaining);
    const openTime = 0.18;
    const closeTime = 0.42;
    const opening = Math.min(1, age / openTime);
    const closing = Math.min(1, clarityRemaining / closeTime);
    const reveal = Math.min(opening, closing);
    const reach = 5 + Math.round(7 * (1 - (1 - reveal) ** 2));
    // 展刃时由内向外，四次缓扫后从两端收回。全程仅用状态计时，暂停时静止。
    const sweep = ((age - openTime) * 4 / (WB.clarity.duration - openTime - closeTime)) % 1;
    const gleam = closing < 1 ? closing : opening < 1 ? opening : sweep;
    // 一像素宽的金丝逐点过渡。两侧镜像，下面一缕稍慢，亮点到刀镡时点亮镡心。
    const head = gleam * (HALF + 8);
    const glint = Math.max(0, 1 - Math.abs(head - HALF - 2) / 3);
    for (let side = -1; side <= 1; side += 2) {
      for (let row = 0; row < wingRows.length; row++) {
        for (const run of wingRows[row]) {
          const width = Math.min(run.width, reach - run.start);
          if (width <= 0) continue;
          const x = side > 0 ? cx + HALF + run.start : left - run.start - width;
          rect(x, y - 4 + row, width, 1, run.color);
        }
      }
      const xAt = (i: number) => side > 0 ? cx + i : cx - i - 1;
      if (glint > 0) rect(xAt(HALF + 2), y + 1, 1, 1, "#e1fffd", glint);
      for (const upper of [true, false]) {
        const tip = head - (upper ? 0 : 1.5);
        const row = upper ? y - 1 : y + 3;
        const start = !upper && full ? 4 : 0;
        for (let i = Math.max(start, Math.floor(tip) - 6); i < HALF && i <= tip + 1; i++) {
          const d = tip - i;
          const light = Math.max(0, Math.min(1 + d, 1 - d / 6));
          if (light <= 0) continue;
          const color = d < 1.15 ? "#fffde4" : d < 3 ? "#ffdc69" : "#ff913b";
          rect(xAt(i), row, 1, 1, color, light * (upper ? 1 : 0.86));
          // 在冲刺格外侧挑出一像素，保留中间的暗间距和下沿满势金扣。
          if (i >= (upper ? 9 : 5) && Math.abs(d) < 1)
            rect(xAt(i), row + (upper ? -1 : 1), 1, 1, "#ffce5d", 0.82 * (1 - Math.abs(d)));
        }
      }
    }
  }
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
}
