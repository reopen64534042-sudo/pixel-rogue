import type { GameCore } from "../../core/GameCore";
import { readUltimateSlot, type UltimateView } from "../weaponHud/ultimateState";
import type { WeaponHud } from "../weaponHud/WeaponHud";
import { drawShadowUltimate } from "./shadowUltimateArt";
import { drawBlades, drawBladeFinish } from "./bladeFieldArt";
import { drawTimeCut } from "./timeCutArt";
import { buttonLabel } from "../../../input/controls";
import type { InputDevice } from "../../../input/GamepadSource";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import { KATANA_CRESTS, KATANA_HUD, drawHudBitmap } from "../hudBitmap";
import type { PixelPainter } from "../PixelPainter";

const cfg = WB.ultimate;
const unit = (v: number) => Math.min(1, Math.max(0, v));

export function drawKatanaUltimate(core: GameCore, ctx: PixelPainter, character?: (x: number, y: number) => boolean) {
  const { blades, bladeFinish } = core.ultimate;
  drawTimeCut(core, ctx, character);
  if (blades) drawBlades(core, ctx, blades);
  if (bladeFinish) drawBladeFinish(core, ctx, bladeFinish);
  if (core.ultimate.shadow) drawShadowUltimate(core, ctx, core.ultimate.shadow);
}

const ink = "#080d1c", pearl = "#f4fcff";
const storm = {
  light: "#90f6ff", mid: "#34c6ff", shade: "#406deb", base: "#172e59", glow: 0x319aff,
  crest: { W: "#faffff", C: "#8bfaff", c: "#41c6ff", u: "#3968d1", G: "#ffe5ac", g: "#b98e63" },
};
const shard = {
  light: "#acffdf", mid: "#45efbb", shade: "#109992", base: "#113f43", glow: 0x20e4bf,
  crest: { W: "#fcfff3", C: "#69ffcf", c: "#19b6a2", l: "#9dffaf", G: "#ffe5ac", g: "#b98e63" },
};
const weave = {
  light: "#c7b5ff", mid: "#5feada", shade: "#7444be", base: "#221945", glow: 0x7f55c4,
  crest: { W: "#faffff", C: "#79ffef", c: "#19a6ac", P: "#d397ff", V: "#8a42d8" },
};
const swap = {
  light: "#a6ceff", mid: "#518ee7", shade: "#194496", base: "#060e25", glow: 0x1b4ba1,
  crest: { W: "#d8edff", C: "#97c3ff", c: "#335ca8", U: "#5593f7", u: "#143986" },
};
const themes = { 神速: storm, 千刃: shard, 影织: weave, 换影: swap };

function rect(ctx: PixelPainter, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

// 圆面与计时光弧用同一组像素。只在圆环边缘按覆盖率过渡，保留招式纹样的原始像素。
function makeDial() {
  const rim: { x: number; y: number; turn: number; coverage: number; light: number }[] = [];
  const face: string[] = [];
  for (let y = -13; y < 13; y++) {
    let row = "";
    for (let x = -13; x < 13; x++) {
      const dx = x + .5, dy = y + .5, r = Math.hypot(dx, dy);
      const light = -(dx * .55 + dy * .83);
      row += r > 13.3 ? "." : r > 9.4 ? "k" : light > 6 ? "t" : light > -3 ? "b" : "d";
      const coverage = unit(1.4 - Math.abs(r - 11.15));
      if (coverage > 0) {
        const turn = (Math.atan2(dx, -dy) / (Math.PI * 2) + 1) % 1;
        rim.push({ x, y, turn, coverage, light: light / r });
      }
    }
    face.push(row);
  }
  return { face, rim: rim.sort((a, b) => a.turn - b.turn) };
}
const dial = makeDial();
const steel = { light: "#7994b6", mid: "#4e668e", shade: "#2c3d60", base: "#12203a" };

function crest(ctx: PixelPainter, x: number, y: number, view: UltimateView, time: number, reduced: boolean, flash: number) {
  const theme = themes[view.art];
  const lit = view.ready || view.active;
  const plate = lit ? theme : steel;
  drawHudBitmap(ctx, dial.face, x - 13, y - 13, { k: ink, t: plate.shade, b: plate.base, d: "#0a1327" });
  const timing = view.active && !view.blades?.requested && !view.shadow?.motion;
  // 末帧仍保留一个可见光点，不能在合法收招窗口内提前熄灭。
  const elapsed = Math.min(.99, 1 - view.ratio);
  const arc = view.remaining <= 1 ? "#ffcc71" : theme.light;
  const metal = view.ready ? theme : steel;
  let head;
  for (const dot of dial.rim) {
    const alive = timing && dot.turn >= elapsed;
    // 已退光的弧保持暗色，不让圆框的固定高光冒充计时终点。
    const light = dot.light + 2 * flash;
    const specular = view.active ? "#283956"
      : light > .94 ? (view.ready ? pearl : "#92a8bf")
      : light > .55 ? metal.light : light > -.5 ? metal.mid : metal.shade;
    ctx.globalAlpha = dot.coverage;
    if (alive && !head && dot.coverage > .65) head = dot;
    rect(ctx, x + dot.x, y + dot.y, 1, 1, alive ? arc : specular);
  }
  ctx.globalAlpha = 1;
  if (head) {
    const tx = x + head.x, ty = y + head.y;
    rect(ctx, tx - 1, ty, 3, 1, pearl);
    rect(ctx, tx, ty - 1, 1, 3, pearl);
    if (!reduced) ctx.glow(tx, ty, 5, 5, theme.glow, .72);
  }
  if (lit && !reduced) ctx.glow(x, y, 12, 12, theme.glow, .34 + .06 * Math.sin(time * 4) + .53 * flash);
  ctx.globalAlpha = lit ? 1 : .7;
  drawHudBitmap(ctx, KATANA_CRESTS[view.icon], x - 8, y - 8, theme.crest);
  ctx.globalAlpha = 1;
}

type Measure = (label: string, size: number) => number;

const shortKeys: Readonly<Record<string, string>> = {
  control: "Ctrl", backspace: "Bksp", delete: "Del", enter: "Ent", shift: "Shft", capslock: "Caps",
  pageup: "PgUp", pagedown: "PgDn", insert: "Ins", numlock: "Num", scrolllock: "Scr",
};

// 默认键位按槽高绘制，Q 的尾笔伸进下沿一像素。
const R = ["#####.", "##..##", "##..##", "#####.", "##.##.", "##..##", "##..##"];
const T = ["######", "..##..", "..##..", "..##..", "..##..", "..##..", "..##.."];
const L = ["##....", "##....", "##....", "##....", "##....", "##....", "######"];
const two = [".####.", "##..##", "....##", "...##.", "..##..", ".##...", "######"];
function pair(first: string[], last: string[]) {
  return first.map((row, i) => row + "." + last[i]);
}

const letters = {
  R, T, LT: pair(L, T), RT: pair(R, T), L2: pair(L, two), R2: pair(R, two),
  B: ["#####.", "##..##", "##..##", "#####.", "##..##", "##..##", "#####."],
  Y: ["##..##", "##..##", ".####.", "..##..", "..##..", "..##..", "..##.."],
  "△": ["....#....", "...###...", "...#.#...", "..##.##..", ".##...##.", ".#.....#.", "#########"],
  "○": ["..####..", ".##..##.", "##....##", "##....##", "##....##", ".##..##.", "..####.."],
  Q: [".#####.", "##...##", "##...##", "##...##", "##...##", "##..###", ".#####.", ".....##"],
  E: ["######", "##....", "##....", "#####.", "##....", "##....", "######"],
};
const shiftArrow = ["....#....", "...#.#...", "..#...#..", ".#.....#.", "###...###", "..#...#..", "..#...#..", "..#####.."];
const hook = ["...W.......", "..WW.......", ".WWWWWWWWW.", "WWGGGGGGGWG", ".WG......WG", "..G....GGG."];
const outline = [[0, 1], [-1, 0], [1, 0], [0, -1]] as const;

// 亮金面上镂空，空槽上反白。分界逐列经过字形，字的位置始终不动。
function engrave(ctx: PixelPainter, x: number, y: number, glyph: readonly string[],
  level: number, light: string, dark: string) {
  for (let j = 0; j < glyph.length; j++) {
    const row = glyph[j];
    for (let i = 0; i < row.length; i++)
      if (row[i] === "#") rect(ctx, x + i, y - 4 + j, 1, 1, x + i < level ? dark : light);
  }
}

function command(ctx: PixelPainter, edge: number, y: number, view: UltimateView,
  measure: Measure, right: boolean, device: InputDevice, level: number, core: GameCore) {
  const action = view.finishName ? view.finishAction : view.startAction;
  const touch = device === "touch";
  const raw = device === "keyboard" ? core.keybinds[action] : "", shift = raw === "shiftleft" || raw === "shiftright";
  let label = shift ? (raw === "shiftleft" ? "L" : "R")
    : (Object.hasOwn(shortKeys, raw) ? shortKeys[raw] : buttonLabel(device, core.keybinds, action)).slice(0, 8);
  const glyph = !shift && Object.hasOwn(letters, label) ? letters[label as keyof typeof letters] : null;
  while (label.length > 1 && measure(label, 12) > 26) label = label.slice(0, -1);
  const width = touch ? 8 : glyph ? glyph[0].length : shift ? 17 : measure(label, 12);
  const x = right ? edge - width : edge;
  const light = view.canStart || view.canFinish ? pearl : "#a7bad1";
  const dark = "#231a21";
  if (glyph && !touch) {
    engrave(ctx, x, y, glyph, level, light, dark);
  } else if (!touch) {
    const color = level >= x + width ? dark : light;
    ctx.textAlign = "left";
    if (level > x && level < x + width) {
      ctx.fillStyle = ink;
      for (const [dx, dy] of outline) ctx.fillText(label, x + dx, y + 4 + dy);
    }
    ctx.fillStyle = color;
    ctx.fillText(label, x, y + 4);
    if (shift) engrave(ctx, x + 8, y, shiftArrow, level, light, dark);
  }
  if (view.canFinish) {
    const hx = x + Math.floor((width - 11) / 2), hy = touch ? y - 3 : y - 13;
    for (const [dx, dy] of outline) drawHudBitmap(ctx, hook, hx + dx, hy + dy, { W: ink, G: ink });
    drawHudBitmap(ctx, hook, hx, hy, { W: "#fff2bd", G: "#ffb444" });
  }
}

const amber = ["#bb6b23","#fff5ba","#ffda73","#ffc253","#ffbe47","#ffb340","#faa035","#ef8c2e","#ce6b21","#a24c22"];
const bronze = ["#86502b","#ffd887","#f4b459","#e8a548","#e5a343","#dc953b","#cd8534","#c37330","#9f5f2c","#78432c"];
const glass = ["#0b1228","#111d35","#162440","#1a2946","#1c2c49","#203350","#243855","#2c405e","#2e4364","#16233c"];

/** 同一根金色能量槽。按键嵌在两端，长键名和触控模式都不改变充能的刻度。 */
function energyBar(ctx: PixelPainter, left: number, right: number, y: number, core: GameCore, reduced: boolean) {
  const { energy, cap } = core.ultimate.charge;
  const count = cap / cfg.cost;
  const width = right - left, span = width / count;
  const level = left + Math.floor(width * unit((energy + 1e-8) / cap));
  // 单修右侧没有徽记，槽身与边框一起斜收，和下方刀尖同向。
  const taper = (dy: number) => count === 1 ? Math.max(0, dy + 1) : 0;
  for (let dy = -7; dy < 7; dy++) {
    const w = width - taper(dy);
    rect(ctx, left - 3, y + dy, w + 6, 1, ink);
    if (dy === -7 || dy === 6) continue;
    rect(ctx, left - 2, y + dy, w + 4, 1, dy === -6 ? "#7187a8" : "#41516e");
    if (dy >= -5 && dy < 5) rect(ctx, left, y + dy, w, 1, glass[dy + 5]);
  }
  for (let i = 0; i < count; i++) {
    const start = left + i * span, filled = Math.min(span, level - start);
    if (filled <= 0) continue;
    const colors = filled === span ? amber : bronze;
    for (let j = 0; j < colors.length; j++) {
      const w = Math.min(filled, span - taper(j - 5));
      rect(ctx, start, y - 5 + j, w, 1, colors[j]);
      if (filled !== span && w === filled && j > 0 && j < 9) rect(ctx, start + w - 1, y - 5 + j, 1, 1, "#ffe19c");
    }
    if (filled === span && !reduced) {
      const offset = Math.floor(core.time * 32) % (width + 56) - i * span;
      if (offset > 0 && offset < span - 5 - taper(3)) {
        for (let j = 0; j < 4; j++) rect(ctx, start + offset + 3 - j, y - 4 + 2 * j, 2, 2, "#ffdf85");
      }
    }
  }
  if (count === 2) {
    const mid = left + span;
    rect(ctx, mid - 1, y - 6, 2, 12, ink);
    for (let i = 0; i < 3; i++) rect(ctx, mid - 3 + i, y - i - 1, 6 - i * 2, i * 2 + 2, ink);
    rect(ctx, mid - 2, y - 1, 4, 2, "#5a6b86");
    rect(ctx, mid - 1, y - 2, 2, 4, "#899cba");
    rect(ctx, mid - 1, y - 1, 2, 2, core.ultimate.charge.canPay ? "#fff1a8" : "#384c6e");
  }
  return level;
}

// 充好一段时亮边从刚填满的位置向徽记传递。只照亮已满的金色槽，未满的一半保持原色。
function chargeSweep(ctx: PixelPainter, left: number, end: number, y: number, age: number, dual: boolean, full: boolean) {
  const origin = dual ? (left + end) / 2 : end - 4;
  const peak = 1 - unit(age / .29);
  const reach = 1 - (1 - unit(age / .23)) ** 2;
  const shine = 1 - unit((age - .13) / .16);
  const half = dual ? (end - left) / 2 : end - left - 4;
  const width = dual && full ? end - left : half;
  if (peak > 0) {
    ctx.globalAlpha = .65 * peak;
    rect(ctx, left, y - 4, width, 8, "#fff4bb");
    ctx.globalAlpha = peak;
    rect(ctx, left, y - 6, width, 1, pearl);
    rect(ctx, left, y + 5, width, 1, "#ffcc60");
    ctx.glow(origin, y, 25, 15, 0xffb232, .95 * peak);
    const r = Math.ceil(peak * 10);
    rect(ctx, origin - r, y - 1, 2 * r, 2, "#ffeb89");
    rect(ctx, origin - 1, y - r, 2, 2 * r, pearl);
  }
  for (const sign of [-1, 1]) {
    if (sign === 1 && (!dual || !full)) continue;
    const x = Math.round(origin + sign * reach * half);
    ctx.globalAlpha = shine;
    ctx.glow(x, y, 20, 12, 0xffcd52, .9 * shine);
    for (let i = 0; i < 5; i++) {
      rect(ctx, x - i * sign - 1, y - 5 + 2 * i, 3, 2, i === 0 ? "#fff0af" : pearl);
    }
  }
  ctx.globalAlpha = 1;
}

// 两枚徽记共用一次节拍。满槽时放出一圈碎光，退场后不留常驻粒子。
function chargeHalo(ctx: PixelPainter, x: number, y: number, view: UltimateView, age: number, full: boolean) {
  const t = unit((age - .06) / (full ? .52 : .37));
  if (!t || t === 1) return;
  const theme = themes[view.art];
  const light = (1 - t) * Math.min(1, t * 8);
  const spread = 1 - (1 - t) ** 3;
  ctx.glow(x, y, 24, 22, theme.glow, light);
  if (full) {
    const r = 13 + 6 * spread;
    ctx.globalAlpha = light * .9;
    ctx.strokeStyle = theme.light;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = light;
  for (const side of [-1, 1]) {
    const sx = x + side * Math.round(10 + 6 * spread);
    const sy = y - Math.round((side < 0 ? 10 : 6) + 6 * spread);
    const r = Math.ceil(light * (full ? 3 : 2));
    rect(ctx, sx - r, sy, 2 * r + 1, 1, theme.light);
    rect(ctx, sx, sy - r, 1, 2 * r + 1, pearl);
    if (full) rect(ctx, x + side * 6, y - Math.round(13 + 9 * spread), 2, 2, "#ffde85");
  }
  ctx.globalAlpha = 1;
}

export function drawUltimateHud(core: GameCore, ctx: PixelPainter, x: number, y: number, measure: Measure,
  hud?: Pick<WeaponHud, "device" | "reducedMotion" | "ultimateReadyAt">) {
  const device = hud?.device ?? "keyboard", reduced = hud?.reducedMotion ?? false;
  if (!core.ultimate.charge.cap) return;
  const main = readUltimateSlot(core, "primary");
  if (!main) return;
  const sub = core.ultimate.secondaryArt && readUltimateSlot(core, "secondary");
  const font = ctx.font, align = ctx.textAlign, fill = ctx.fillStyle, alpha = ctx.globalAlpha, stroke = ctx.strokeStyle;
  ctx.font = '12px "Fusion Pixel 12px", monospace';
  ctx.globalAlpha = 1;
  const cy = y - KATANA_HUD.ultimateHeight / 2;
  const a = x + 13, b = x + KATANA_HUD.width - 13;
  const left = a + 12, end = sub ? b - 12 : b + 10;
  const age = core.time - (hud?.ultimateReadyAt ?? -Infinity);
  const pulse = age >= 0 && age < .58 && main.ready;
  const { energy, cap } = core.ultimate.charge;
  const full = energy + 1e-8 >= cap;
  const flash = !pulse ? 0 : reduced ? .45 * (1 - unit(age / .3)) : 1 - unit((age - .11) / .26);
  // 扩散环位于槽底之后。扫光位于金槽之上、键位之下，读数和按键始终清晰。
  if (pulse && !reduced) {
    chargeHalo(ctx, a, cy, main, age, full);
    if (sub) chargeHalo(ctx, b, cy, sub, age, full);
  }
  const level = energyBar(ctx, left, end, cy, core, reduced);
  if (pulse && !reduced && age < .29) chargeSweep(ctx, left, end, cy, age, !!sub, full);
  crest(ctx, a, cy, main, core.time, reduced, flash);
  command(ctx, a + 17, cy, main, measure, false, device, level, core);
  if (sub) {
    crest(ctx, b, cy, sub, core.time, reduced, flash);
    command(ctx, b - 17, cy, sub, measure, true, device, level, core);
  }
  ctx.font = font;
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.globalAlpha = alpha;
}
