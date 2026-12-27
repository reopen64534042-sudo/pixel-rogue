import type { GameCore } from "../core/GameCore";
import { katanaProgress } from "../data/katanaGrowth";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { drawHudBitmap, KATANA_HUD } from "./hudBitmap";
import type { PixelPainter } from "./PixelPainter";

const ink = "#090e20", blue = "#1a5f9e", cyan = "#57e6ff", ice = "#d8f7ff", white = "#ffffff";
const steel = "#719ac8", shadow = "#213659";

// 柄缠以斜线相扣，镡心只嵌一枚冰晶。刀柄、刀镡与鎺共用固定的 32 像素。
const HILT = [
  ".....................ooo........",
  "....................oWHSo.......",
  "....................oHCSo.......",
  "...................oSBBSSo......",
  "..................oSHooBSSo.....",
  ".ooo.............oSHoCCHoBSo....",
  "oWHHoSSSSSSSSSSSoSHoCWWHCoBSoooo",
  "oHSBoCDDDCDDDCDDoBoCHWWCCCoSoWHH",
  "oHSBoDCHCDCHCDCHoBoBCHWCCBoBoHCC",
  "oSBBoDDCDDDCDDDCoBoBCCCBBBoBoCSS",
  "oSBBoooooooooooooSBoBBCBBoBSoSBB",
  ".ooo.............oSBoBBBoBSo.ooo",
  "..................oSSooBSSo.....",
  "...................oSBBSSo......",
  "....................oBCSo.......",
  "....................oHSSo.......",
  ".....................ooo........",
];
const HILT_COLORS = { o: ink, D: shadow, B: blue, S: steel, C: cyan, H: ice, W: white };
const LV = [
  "#...........",
  "#...........",
  "#....#...#..",
  "#....#...#..",
  "#....#...#..",
  "#.....#.#...",
  "####...#...#",
];
const DIGITS = [
  [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  ["#####", "#....", "#....", "####.", "....#", "....#", "####."],
  [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
];

/** y 为刀身根部的上沿。等级、明镜和通明靠刃背排列，刀身仅显示本级经验。 */
export function drawKatanaLevelHud(core: GameCore, ctx: PixelPainter | CanvasRenderingContext2D, x: number, y: number) {
  const { bladeX, bladeWidth } = KATANA_HUD;
  const { level, ratio, need } = katanaProgress(core.katanaXp);
  const age = core.time - core.katanaLevelUpAt;
  const flash = age < 0.14;
  const sweep = age >= 0.14 && age < 0.64;
  const bounce = age < 0.34 ? Math.round(Math.sin(Math.PI * age / 0.34)) : 0;
  const alpha = ctx.globalAlpha, color = ctx.fillStyle;
  const rect = (dx: number, dy: number, w: number, h: number, tint: string) => {
    ctx.fillStyle = tint;
    ctx.fillRect(x + dx, y + dy, w, h);
  };

  ctx.globalAlpha = 1;
  drawHudBitmap(ctx, HILT, x, y - 6, HILT_COLORS);
  const digits = String(level);
  rect(bladeX, -11, 15 + digits.length * 6, 10, ink);
  drawHudBitmap(ctx, LV, x + bladeX + 1, y - 10, { "#": flash ? white : "#92d9ff" });
  for (let i = 0; i < digits.length; i++) {
    drawHudBitmap(ctx, DIGITS[Number(digits[i])], x + bladeX + 15 + i * 6, y - 10 - bounce, { "#": white });
  }

  if (level >= WB.mirror.level) {
    const active = core.mirrorActive;
    const rim = active ? white : core.katanaMirrorUsed ? "#51637d" : cyan;
    const mirror = bladeX + 31;
    rect(mirror + 1, -11, 6, 10, ink);
    rect(mirror, -10, 8, 8, ink);
    rect(mirror + 2, -10, 4, 8, rim);
    rect(mirror + 1, -9, 6, 6, rim);
    rect(mirror + 2, -9, 4, 6, active ? cyan : shadow);
    if (!core.katanaMirrorUsed || active) rect(mirror + 3, -8, 2, 3, white);
  }
  if (level >= WB.clarity.level) {
    const start = bladeX + 43, stride = 14, width = stride * WB.clarity.hits;
    rect(start - 1, -9, width + 2, 6, ink);
    if (core.katanaClarityT > 0) {
      const remaining = Math.ceil(width * core.katanaClarityT / WB.clarity.duration);
      rect(start, -8, width, 4, shadow);
      rect(start, -8, remaining, 4, cyan);
      rect(start, -8, remaining, 1, white);
    } else {
      for (let i = 0; i < WB.clarity.hits; i++) {
        const left = start + i * stride;
        const lit = i < core.katanaClarityCount;
        rect(left + 2, -8, 12, 1, lit ? white : steel);
        rect(left + 1, -7, 12, 2, lit ? cyan : "#455777");
        rect(left, -5, 12, 1, lit ? blue : shadow);
      }
    }
  }

  // 进度沿横轴量取，刀尖上挑部分和直刃共用一次裁切，保证满级才亮到最后一像素。
  const filled = flash ? bladeWidth : Math.floor(bladeWidth * ratio);
  const glint = Math.round((age - 0.14) * 2 * (bladeWidth + 10)) - 5;
  const pulse = need === 0 ? 0.15 + 0.12 * Math.sin(core.time * 2.8) : 0;
  function section(start: number, end: number, top: number, height: number) {
    const left = bladeX + start, span = end - start;
    const lit = Math.min(span, filled - start);
    rect(left, top - 1, span, height + 2, ink);
    rect(left, top, span, height, "#364a6c");
    rect(left, top, span, 1, steel);
    if (lit > 0) {
      rect(left, top, lit, height, flash ? white : cyan);
      rect(left, top, lit, 1, white);
      if (height > 3) rect(left, top + 1, lit, 1, ice);
      if (!flash && height > 1) rect(left, top + height - 1, lit, 1, blue);
      if (pulse) {
        ctx.globalAlpha = pulse;
        rect(left, top - 1, lit, height + 2, cyan);
        ctx.globalAlpha = 1;
      }
    }
    if (sweep) {
      const first = Math.max(start, glint - 4), last = Math.min(end, glint + 5);
      if (last > first) rect(bladeX + first, top, last - first, height, ice);
      if (glint >= start && glint < end) rect(bladeX + glint, top - 2, 1, height + 4, white);
    }
  }
  section(0, bladeWidth - 39, 0, 5);
  section(bladeWidth - 39, bladeWidth - 15, -1, 5);
  section(bladeWidth - 15, bladeWidth - 8, -2, 5);
  for (let i = 0; i < 4; i++) {
    const start = bladeWidth - 8 + i * 2;
    section(start, start + 2, -3, 4 - i);
  }
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
}
