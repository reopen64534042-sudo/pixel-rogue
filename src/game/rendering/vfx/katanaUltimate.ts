import type { GameCore } from "../../core/GameCore";
import { FIXED_STEP } from "../../core/FixedClock";
import { drawShadowUltimate } from "./shadowUltimateArt";
import { drawBlades, drawBladeFinish } from "./bladeFieldArt";
import { drawTimeCut } from "./timeCutArt";
import { keyLabel } from "../../data/keybindings";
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
type Theme = typeof storm | typeof shard | typeof weave | typeof swap;

function rect(ctx: PixelPainter, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

// 刀镡外轮廓。每层均按整数像素切角，内侧留 16×16 给独立的招式徽记。
function crest(ctx: PixelPainter, x: number, y: number, theme: Theme, lit: boolean, time: number) {
  const rim = lit ? theme.light : "#697898";
  const face = (r: number, color: string) => {
    const bevel = r - 7;
    rect(ctx, x - r, y - 5, r * 2, 10, color);
    for (let i = 1; i <= bevel; i++) {
      rect(ctx, x - r + i, y - 5 - i, 2 * (r - i), 1, color);
      rect(ctx, x - r + i, y + 4 + i, 2 * (r - i), 1, color);
    }
  };
  face(15, ink);
  face(14, lit ? theme.shade : "#384263");
  face(13, rim);
  face(12, ink);
  face(11, theme.base);
  rect(ctx, x - 7, y - 11, 14, 1, lit ? pearl : "#95a0b7");
  rect(ctx, x - 7, y + 8, 14, 1, theme.shade);
  for (const side of [-1, 1]) {
    const mid = x + side * 13;
    rect(ctx, mid - 2, y - 1, 4, 2, ink);
    rect(ctx, mid - 1, y - 2, 2, 4, ink);
    rect(ctx, mid - 1, y - 1, 2, 2, lit ? theme.light : rim);
  }
  if (lit) ctx.glow(x, y, 13, 11, theme.glow, 0.5 + 0.15 * Math.sin(time * 4));
  const shape = theme === storm ? KATANA_CRESTS.timeCut : theme === weave ? KATANA_CRESTS.shadowWeave
    : theme === swap ? KATANA_CRESTS.shadowSwap : KATANA_CRESTS.bladeField;
  drawHudBitmap(ctx, shape, x - 8, y - 8, theme.crest);
}

/** 一整段可释放一次。启动后改为按秒退去的白色刻度，归鞘时收至刀镡。 */
function gauge(ctx: PixelPainter, x: number, y: number, width: number, ratio: number, divisions: number,
  theme: Theme, ready: boolean, timer: boolean, time: number) {
  const fill = Math.floor(width * unit(ratio));
  const light = timer ? pearl : theme.light;
  const mid = timer ? theme.light : theme.mid;
  const shade = timer ? theme.mid : theme.shade;
  // 刀脊、刃文和上挑的切先。
  for (let i = 0; i < 5; i++) {
    const w = width - Math.max(0, i - 1);
    rect(ctx, x, y + i, Math.min(width, w + 1), 1, ink);
    if (i === 0 || i === 4) continue;
    rect(ctx, x, y + i, w, 1, i === 1 ? "#596483" : "#2a3451");
    if (fill) rect(ctx, x, y + i, Math.min(fill, w), 1,
      i === 1 ? light : i === 3 ? shade : mid);
  }
  for (let i = 1; i < divisions; i++) {
    const tick = x + Math.round(i * width / divisions);
    rect(ctx, tick, y + 1, 1, timer ? 2 : 3, ink);
    if (!timer) rect(ctx, tick, y - 1, 1, 2, theme.light);
  }
  if (ready) {
    const k = Math.floor(time * 64) % (fill + 48);
    if (k < fill - 8) {
      for (let i = 1; i <= 3; i++) rect(ctx, x + k + 4 - i, y + i, 2, 1, pearl);
      if (k > 12 && k % 32 < 6) {
        rect(ctx, x + k + 3, y - 1, 1, 5, pearl);
        rect(ctx, x + k + 1, y + 1, 5, 1, pearl);
      }
    }
  } else if (fill > 0) {
    const head = x + Math.min(fill, width - 2) - 1;
    rect(ctx, head, y + 1, 1, 3, pearl);
    if (timer) {
      rect(ctx, Math.max(x, head - 1), y, 3, 1, light);
      rect(ctx, head, y - 1, 1, 2, pearl);
    }
  }
}

type Measure = (label: string, size: number) => number;

// 键帽只在可操作时出现。较长的改键名放在徽记上方，避免挤占终极名称。
const shortKeys: Readonly<Record<string, string>> = {
  control: "Ctrl", backspace: "Bksp", delete: "Del", enter: "Ent", shift: "Shft", capslock: "Caps",
  pageup: "PgUp", pagedown: "PgDn", insert: "Ins", numlock: "Num", scrolllock: "Scr",
};

function hotkey(raw: string, measure: Measure) {
  if (raw === "shiftleft" || raw === "shiftright") {
    return { label: raw === "shiftleft" ? "左" : "右", width: 27, shift: true };
  }
  let label = (Object.hasOwn(shortKeys, raw) ? shortKeys[raw] : keyLabel(raw)).slice(0, 8);
  while (label.length > 1 && measure(label, 12) > 26) label = label.slice(0, -1);
  return { label, width: Math.min(30, Math.max(14, measure(label, 12) + 4)) };
}

// 方向修饰键使用键盘上的空心上箭头，避免像素字体缺字或将 Shift 截为半个单词。
const SHIFT_ARROW = ["....#....", "...#.#...", "..#...#..", ".#.....#.", "###...###", "..#...#..", "..#...#..", "..#####.."];

function keycap(ctx: PixelPainter, x: number, y: number, key: ReturnType<typeof hotkey>, theme: Theme, repeat = false) {
  const { width, label } = key;
  rect(ctx, x, y + 1, width, 12, theme.mid);
  rect(ctx, x + 1, y, width - 2, 14, theme.mid);
  rect(ctx, x + 1, y + 1, width - 2, 12, theme.base);
  rect(ctx, x + 2, y, width - 4, 1, theme.light);
  if (repeat) {
    // 折回的箭尖沿上边框向左，提示同一键可再按一次。
    rect(ctx, x - 1, y, 6, 1, pearl);
    rect(ctx, x, y - 1, 2, 1, pearl);
    rect(ctx, x + 1, y - 2, 2, 1, pearl);
    rect(ctx, x, y + 1, 2, 1, pearl);
    rect(ctx, x + 1, y + 2, 2, 1, pearl);
  }
  ctx.fillStyle = pearl;
  ctx.textAlign = "center";
  if (key.shift) {
    ctx.fillText(label, x + 8, y + 11);
    drawHudBitmap(ctx, SHIFT_ARROW, x + 15, y + 3, { "#": pearl });
  } else ctx.fillText(label, x + Math.floor(width / 2), y + 11);
}

// 与场上悬刃相同的斜断口和白色刃脊。回收时尖端朝内。
const bladeOut = ["......W", ".....WC", "....WCC", "...WCCc", "..WCCc.", ".WCCcc.", "WCCcc..", ".CCc...", "..c...."];
const bladeIn = bladeOut.map(row => row.split("").reverse().join(""));

export function drawUltimateHud(core: GameCore, ctx: PixelPainter, x: number, y: number, measure: Measure) {
  const ultimate = core.ultimate, { charge } = ultimate;
  if (!ultimate.art || !charge.cap) return;
  // 单行仪表优先显示可二按的动作，再展示正在生效的技能。两招并行时可在属性面板分别查看。
  const slot = ultimate.shadow?.waiting ? ultimate.shadow.slot
    : ultimate.blades && !ultimate.blades.requested ? ultimate.blades.slot
    : charge.isRunning("secondary") && !charge.isRunning("primary") ? "secondary" : "primary";
  const { art, blades, cut, shadow: effect, active, ready } = ultimate.slotState(slot);
  if (!art) return;
  const theme = art === "神速" ? storm : art === "影织" ? weave : art === "换影" ? swap : shard;
  const block = effect?.waiting ? effect.returnBlock(core) : "";
  const recallable = (!!blades && !blades.requested) || (!!effect?.waiting && !block);
  const canPress = (ready || recallable) && core.wavePhase === "fight" && !core.bpMode && !core.startTalentPending;
  const energy = Math.min(charge.cap, Math.floor(charge.energy + 1e-8));
  const duration = effect ? (effect.waiting ? WB.shadow.swap.wait : effect.motion
    ? effect.finish - (effect.motion.body ? effect.motion.start : WB.shadow.swap.wait) : effect.finish) * FIXED_STEP
    : cut ? cfg.speedDuration : cfg.bladeDuration;
  const remaining = Math.max(0, effect ? effect.remainingSteps * FIXED_STEP : cut?.remaining ?? blades?.remaining ?? 0);
  const ratio = blades?.recall ? 1 - blades.progress : active ? remaining / duration : charge.energy / charge.cap;
  const seconds = (Math.ceil(remaining * 10 - 1e-8) / 10).toFixed(1) + "s";
  const balance = charge.cap === cfg.cost ? Math.floor(energy * 100 / cfg.cost) + "%" : energy + "/" + charge.cap;
  const value = active ? (blades?.requested ? "" : seconds) : balance;
  const left = x + KATANA_HUD.bladeX, right = x + KATANA_HUD.width - 3;
  const font = ctx.font, align = ctx.textAlign, fill = ctx.fillStyle, alpha = ctx.globalAlpha;
  ctx.font = '12px "Fusion Pixel 12px", monospace';

  // 技能名、悬刃数和剩余时间分别定位。数字变动不改变整条的宽度。
  ctx.globalAlpha = 0.86;
  rect(ctx, x + 16, y - 22, KATANA_HUD.width - 20, 18, ink);
  for (let i = 0; i < 4; i++) rect(ctx, right - 1 + i, y - 21 + i, 1, 16 - i, ink);
  ctx.globalAlpha = 1;
  const ticks = active ? (blades?.recall ? 1 : duration) : charge.cap / cfg.cost;
  gauge(ctx, left, y - 6, KATANA_HUD.bladeWidth, ratio, ticks, theme, ready, active, core.time);
  if (active && charge.cap > cfg.cost) {
    rect(ctx, left, y - 1, KATANA_HUD.bladeWidth, 2, ink);
    if (energy) rect(ctx, left, y - 1, Math.round(KATANA_HUD.bladeWidth * energy / cfg.cost), 1, theme.light);
  }
  crest(ctx, x + 15, y - 11, theme, ready || active, core.time);

  // 右端留给计时，刃数使用真实值。超过两位或自定义长键时给标题让位。
  const count = blades ? String(blades.pieces.length) : "";
  const countRight = right - (value ? Math.max(28, measure(value, 12) + 4) : 0);
  const gemX = countRight - measure(count, 12) - 9;
  const title = !active || !effect ? art : effect.waiting ? block || "回身" :
    effect.motion ? (effect.motion.body ? "归刀" : "影袭") : art;
  const limit = count ? gemX : right - measure(value, 12);
  let titleX = left + 1;
  if (canPress) {
    const key = hotkey(slot === "primary" ? core.keybinds.ultimate : core.keybinds.secondaryUltimate, measure);
    const inline = titleX + key.width + 4 + measure(title, 12) + 3 <= limit;
    if (inline) {
      keycap(ctx, titleX, y - 22, key, theme, recallable);
      titleX += key.width + 4;
    } else {
      keycap(ctx, x + 1, y - 39, key, theme, recallable);
    }
  }
  ctx.textAlign = "left";
  ctx.fillStyle = ready || active ? theme.light : "#c7d9ee";
  ctx.fillText(title, titleX, y - 10);
  ctx.textAlign = "right";
  if (blades) {
    drawHudBitmap(ctx, blades.requested ? bladeIn : bladeOut, gemX, y - 19, shard.crest);
    ctx.fillStyle = pearl;
    ctx.fillText(count, countRight, y - 10);
  }
  if (value) {
    ctx.fillStyle = active && remaining <= 1 ? "#ffbf90" : active || ready ? pearl : "#acc2dc";
    ctx.fillText(value, right, y - 10);
  }
  ctx.font = font;
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.globalAlpha = alpha;
}
