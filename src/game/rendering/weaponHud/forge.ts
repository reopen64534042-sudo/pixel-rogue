import { type Ctx, clamp, W, milk, fill, chain, poly, gloss, glow, rim, hudText, outlined } from "./pixels";
import type { Growth } from "./growth";

const { round, floor, ceil, max, min, sin } = Math;

// Sprite space is 144 × 40. Local (0,0) sits at (4,20) in the tile.
// The top strip from x=35 to x=74 is reserved for numerals and the full-rank seal.
export const coal = "#080c1b",
  gunmetal = ["#dbeafb", "#91a6c8", "#536586", "#313e60", "#192442"],
  gild = ["#fff6ca", "#ffe387", "#f5ad37", "#b55623", "#61293a"],
  timber = ["#ffd28c", "#de9152", "#af5436", "#783535", "#421e31"],
  jade = ["#f6ffe6", "#bcffe4", "#53ebb6", "#258b83", "#154661"];
export function smith(c: Ctx, s: Growth) {
  const { p, level: n, tier: q, full, t, turn, open, rise, wake, flare } = s;
  const [w, h, a, b, d] = p,
    steel = gunmetal,
    gold = gild;
  const r = (col: string, x: number, y: number, m = 1, l = 1) => fill(c, col, x, y, m, l);
  const l = (col: string, ...pts: number[]) => chain(c, col, pts);
  const flat = (col: string, ...pts: number[]) => poly(c, col, pts);
  const plate = (col: string, ...pts: number[]) => {
    poly(c, col, pts);
    chain(c, coal, pts.concat(pts[0], pts[1]));
  };
  const box = (x: number, y: number, m: number, h: number, col: string, dark = coal) =>
    rim(c, x, y, m, h, dark, col);
  function band(x: number, y: number, width: number, height: number, pal = steel) {
    box(x, y, width, height, pal[3]);
    r(pal[1], x + 1, y + 1, width - 2);
    r(pal[2], x + 1, y + 2, width - 2, max(1, floor(height / 3)));
    r(pal[4], x + 1, y + height - 3, width - 2);
    r(pal[0], x + 1, y + 1, min(2, width - 2));
  }
  function stone(x: number, y: number, rx: number, ry = rx, pal = p) {
    x = round(x);
    y = round(y);
    let [light, high, mid, lo, deep] = pal;
    flat(coal, x - rx - 2, y, x, y - ry - 2, x + rx + 2, y, x, y + ry + 2);
    flat(deep, x - rx - 1, y, x, y - ry - 1, x + rx + 1, y, x, y + ry + 1);
    flat(mid, x - rx, y, x, y - ry, x + rx + 1, y, x, y + ry);
    flat(lo, x - rx + 1, y, x + rx, y, x, y + ry);
    flat(high, x - rx + 1, y, x, y - ry, x + 1, y + 1);
    l(high, x, y - ry + 1, x + rx - 1, y);
    l(light, x - rx + 1, y, x, y - ry + 1);
    r(light, x - 1, y - 1, 2, 2);
    r(mid, x + 1, y + 1);
  }
  function screw(x: number, y: number, pal = steel) {
    r(coal, x - 1, y - 1, 3, 3);
    r(pal[1], x - 1, y - 1, 2, 2);
    r(pal[3], x, y);
  }
  function shine(x: number, y: number, rad = 3, col = h, strength = 0.34) {
    glow(c, col, x, y, rad * 3, rad * 2.5, strength);
    gloss(c, col, x, y, rad);
    gloss(c, W, x, y, max(0, rad - 2));
  }
  function side(cb: (direction: number) => void) {
    for (const dir of [-1, 1]) cb(dir);
  }
  function inset(x: number, y: number, width: number, height = 4, pal = p, ratio = s.ratio) {
    const [wh, hi, mid, lo, deep] = pal,
      f = clamp(floor(ratio * width + 1e-8), 0, ratio < 1 ? width - 1 : width);
    box(x - 1, y - 1, width + 2, height + 2, "#263453");
    r("#4a5c79", x, y, width);
    r("#121b32", x, y + height - 1, width);
    if (f > 0) {
      r(lo, x, y, f, height);
      r(mid, x, y, f, height - 1);
      r(hi, x, y, f, 1);
      if (height >= 5) r(deep, x, y + height - 1, f, 1);
      if (f < width || !full) {
        r(wh, x + f - 1, y, 1, height - 1);
        r(wh, x + max(0, f - 3), y, min(3, f));
      }
    }
    return f;
  }
  function flame(x: number, y: number, dir: number, length: number, pal = p, seed = 0) {
    const wobble = (j: number) => sin(turn * (7 + j) + seed + 2.1 * j);
    const len = max(2, round(length * (0.84 + 0.1 * wobble(0) + 0.06 * wobble(1))));
    flat(pal[3], x, y - 2, x + dir * len, y + wobble(2) * 1.8, x + dir * len * 0.4, y + 1, x, y + 3);
    l(pal[2], x, y + 1, x + dir * len * 0.72, y, x + dir * len, y + wobble(2));
    r(pal[1], x - Number(dir < 0) * floor(len * 0.58), y - 1, ceil(len * 0.58), 2);
    r(pal[0], x - Number(dir < 0) * floor(len * 0.34), y, ceil(len * 0.34));
  }
  return {
    c,
    s,
    p,
    n,
    q,
    t,
    turn,
    open,
    full,
    rise,
    wake,
    flare,
    w,
    h,
    a,
    b,
    d,
    steel,
    gold,
    r,
    l,
    flat,
    plate,
    box,
    band,
    stone,
    screw,
    shine,
    side,
    inset,
    flame,
  };
}
export const levelSeals = [
  ["...l.w.l...", "..lw.w.wl..", ".lwm.w.mwl.", "..mllwllm..", "...blmlb...", "....blb....", ".....b....."],
  [".....w.....", "..m.wlw.m..", "bl.wlmhw.lb", "mlwlmmmlwlm", "bl.wlmhw.lb", "..m.wlw.m..", ".....w....."],
  ["..w..w..w..", ".wl.wlw.lw.", "bl.blllb.lb", "..wl.m.lw..", "..l.wlw.l..", "...lblbl...", "....bbb...."],
  [".....w.....", "..w.wlw.w..", ".wlw.m.wlw.", "..m.wlw.m..", "b..llwll..b", ".blmbbbmlb.", "...bmlmb..."],
  ["....lll....", "..ml...wm..", ".ml...wl.b.", "bw..wl...lb", ".b.wl...lm.", "..mw...lm..", "....lll...."],
  [".....w.....", "...wlwlw...", "lm..lll..ml", ".llwlwlwll.", "..bmlwlmb..", "....lml....", ".....b....."],
  [".......wwll", ".....wlmml.", "...wlmlb...", ".bwllb.....", "wlmlb..llw.", ".b...lwb...", "....lb....."],
];
export function growingBadge(c: Ctx, s: Growth) {
  const { p, full, level, k } = s;
  const width = level > 9 ? 28 : 22,
    x = k === 0 ? 30 : k === 4 ? 34 : 35,
    y = -18;
  fill(c, coal, x - 2, y + 1, width + 3, 10);
  fill(c, coal, x - 1, y, width + 1, 12);
  hudText(c, "Lv." + level, x, y + 10, full ? p[1] : milk, "left");
  if (full) {
    const glyph = levelSeals[k];
    outlined(c, x + width + 1, y + 2, glyph, { w: p[0], h: p[1], l: p[1], m: p[2], b: p[3] });
  }
}

export type Forge = ReturnType<typeof smith>;
