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
const SHADOW_HILT = {
  o: "#01030b", D: "#050c20", B: "#0b1d48", S: "#16366f",
  C: "#1d4696", H: "#3264b6", W: "#4c80d9",
};

// 刃背的读数按主流派取色，亮暗只表示各自的状态，不随势值或居合闪光变色。
const ICE_STATUS = {
  frame: ink, label: "#92d9ff", number: white, flash: white,
  mirror: { ready: cyan, active: white, used: "#51637d", center: shadow, glint: white },
  clarity: { lit: cyan, shine: white, edge: blue, empty: "#455777", rim: steel, shade: shadow },
};
const SHADOW_STATUS = {
  frame: "#050b1e", label: "#689dff", number: "#b4d2ff", flash: "#d0e4ff",
  mirror: { ready: "#417ef4", active: "#a5caff", used: "#41577d", center: "#0e2250", glint: "#c0dbff" },
  clarity: { lit: "#3975eb", shine: "#95beff", edge: "#183c94", empty: "#26385c", rim: "#4b6391", shade: "#101f40" },
};

// 刀面和光效共用每段的起止列、顶边与厚度。最后八列逐阶削尖。
export const KATANA_BLADE_TOP = -2;
const width = KATANA_HUD.bladeWidth;
const sections: readonly [number, number, number, number][] = [
  [0, width - 39, 0, 5], [width - 39, width - 15, -1, 5], [width - 15, width - 8, -2, 5],
  [width - 8, width - 6, -3, 4], [width - 6, width - 4, -3, 3],
  [width - 4, width - 2, -3, 2], [width - 2, width, -3, 1],
];
export const KATANA_EDGE: readonly number[] = sections.flatMap(([start, end, top, height]) =>
  Array<number>(end - start).fill(KATANA_BLADE_TOP + top + height - 1),
);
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
export function drawKatanaLevelHud(
  core: GameCore, ctx: PixelPainter | CanvasRenderingContext2D, x: number, y: number,
  dark = false, live = true,
) {
  const { bladeX, bladeWidth } = KATANA_HUD;
  const { level, ratio, need } = katanaProgress(core.katanaXp);
  const age = live ? core.time - core.katanaLevelUpAt : Infinity;
  const flash = age < 0.14;
  const sweep = age >= 0.14 && age < 0.64;
  const bounce = age < 0.34 ? Math.round(Math.sin(Math.PI * age / 0.34)) : 0;
  const alpha = ctx.globalAlpha, color = ctx.fillStyle;
  const rect = (dx: number, dy: number, w: number, h: number, tint: string) => {
    ctx.fillStyle = tint;
    ctx.fillRect(x + dx, y + dy, w, h);
  };

  ctx.globalAlpha = 1;
  drawHudBitmap(ctx, HILT, x, y - 6, dark ? SHADOW_HILT : HILT_COLORS);
  const status = dark ? SHADOW_STATUS : ICE_STATUS;
  const digits = String(level);
  rect(bladeX, -11, 15 + digits.length * 6, 10, status.frame);
  drawHudBitmap(ctx, LV, x + bladeX + 1, y - 10, { "#": flash ? status.flash : status.label });
  for (let i = 0; i < digits.length; i++) {
    drawHudBitmap(ctx, DIGITS[Number(digits[i])], x + bladeX + 15 + i * 6, y - 10 - bounce, { "#": status.number });
  }

  if (level >= WB.mirror.level) {
    const active = core.mirrorActive, tone = status.mirror;
    const rim = active ? tone.active : core.katanaMirrorUsed ? tone.used : tone.ready;
    const mirror = bladeX + 31;
    rect(mirror + 1, -11, 6, 10, status.frame);
    rect(mirror, -10, 8, 8, status.frame);
    rect(mirror + 2, -10, 4, 8, rim);
    rect(mirror + 1, -9, 6, 6, rim);
    rect(mirror + 2, -9, 4, 6, active ? tone.ready : tone.center);
    if (!core.katanaMirrorUsed || active) rect(mirror + 3, -8, 2, 3, tone.glint);
  }
  if (level >= WB.clarity.level) {
    const tone = status.clarity;
    const start = bladeX + 43, stride = 14, width = stride * WB.clarity.hits;
    rect(start - 1, -9, width + 2, 6, status.frame);
    if (core.katanaClarityT > 0) {
      const remaining = Math.ceil(width * core.katanaClarityT / WB.clarity.duration);
      rect(start, -8, width, 4, tone.shade);
      rect(start, -8, remaining, 4, tone.lit);
      rect(start, -8, remaining, 1, tone.shine);
    } else {
      for (let i = 0; i < WB.clarity.hits; i++) {
        const left = start + i * stride;
        const lit = i < core.katanaClarityCount;
        rect(left + 2, -8, 12, 1, lit ? tone.shine : tone.rim);
        rect(left + 1, -7, 12, 2, lit ? tone.lit : tone.empty);
        rect(left, -5, 12, 1, lit ? tone.edge : tone.shade);
      }
    }
  }

  // 进度沿横轴量取，刀尖上挑部分和直刃共用一次裁切，保证满级才亮到最后一像素。
  const filled = flash ? bladeWidth : Math.floor(bladeWidth * ratio);
  const glint = Math.round((age - 0.14) * 2 * (bladeWidth + 10)) - 5;
  const pulse = need === 0 && live ? 0.15 + 0.12 * Math.sin(core.time * 2.8) : 0;
  const metal = dark ? "#172746" : "#364a6c", bevel = dark ? "#435f91" : steel;
  const litFace = dark ? "#2854ad" : cyan, litEdge = dark ? "#10306b" : blue;
  const highlight = dark ? "#b6d4ff" : white, reflection = dark ? "#6598ef" : ice;
  function section(start: number, end: number, top: number, height: number) {
    const left = bladeX + start, span = end - start;
    const lit = Math.min(span, filled - start);
    rect(left, top - 1, span, height + 2, ink);
    rect(left, top, span, height, metal);
    rect(left, top, span, 1, bevel);
    if (lit > 0) {
      rect(left, top, lit, height, flash ? highlight : litFace);
      rect(left, top, lit, 1, highlight);
      if (height > 3) rect(left, top + 1, lit, 1, reflection);
      if (!flash && height > 1) rect(left, top + height - 1, lit, 1, litEdge);
      if (pulse) {
        ctx.globalAlpha = pulse;
        rect(left, top - 1, lit, height + 2, litFace);
        ctx.globalAlpha = 1;
      }
    }
    if (sweep) {
      const first = Math.max(start, glint - 4), last = Math.min(end, glint + 5);
      if (last > first) rect(bladeX + first, top, last - first, height, reflection);
      if (glint >= start && glint < end) rect(bladeX + glint, top - 2, 1, height + 4, highlight);
    }
  }
  for (const part of sections) section(...part);
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
}
