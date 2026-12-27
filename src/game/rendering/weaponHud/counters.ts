import {
  type Ctx,
  smooth,
  frac,
  W,
  G,
  ink,
  slate,
  sky,
  stamp,
  fill,
  vec,
  chain,
  oval,
  gloss,
  place,
  alpha,
  rim,
  outlined,
} from "./pixels";
import { type MageElement } from "../../data/mageBalance";
import { MAGE_ELEMENTS } from "../../data/elementalMage";
import { MISSILE } from "../../data/missile";
import { OVERLOAD_EVERY } from "../../data/specialShot";
import { type Dash, type Beam, type Rifle, type Staff, type Rack, type Deck } from "./resources";

const { round, floor, ceil, max, min, sin, cos } = Math;

const hues = [
  ["#ffb94b", "#ffe99b", "#a54d26"],
  ["#46e6ff", "#c3ffff", "#2072bd"],
  ["#ff7452", "#ffddae", "#ae3543"],
  ["#72e4af", "#dbffb6", "#197e84"],
  ["#c495ff", "#f2d7ff", "#6b43bd"],
  ["#ffce53", "#fff9ba", "#bd652a"],
  ["#57e6ff", "#d8f7ff", "#1a5f9e"],
];
const hue = (k: number) => hues[k];
const pipArt = [
  ["..aaaa..", "cbhhhaa.", "cahhhhw>", "cbhhaaa.", "..aaaa.."],
  ["...aw...", "..awha..", ".awhhba.", "..ahba..", "...ba..."],
  ["....ahw.", ".ab.ahhw", "cahbahw.", ".ca..a..", "..c....."],
  ["...wa...", ".a.ha.a.", ".hahahh.", "..habh..", "...bb..."],
  ["...awaha", "..aha...", ".bh.hb..", "...aha..", "ahawa..."],
  ["...hawww", "..achhh.", "..bahb..", ".ahb....", "bc.a...."],
];
export function dashCells(c: Ctx, x: number, y: number, s: Dash) {
  const { k, cells, t } = s,
    [a, h, b] = hue(k);
  const px = round(x - (cells.length * 10 - 2) / 2);
  for (const [i, n] of cells.entries()) {
    const left = px + i * 10;
    for (let j = 0; j < 5; j++) {
      const row = pipArt[k][j];
      for (let u = 0; u < row.length; u++)
        if (row[u] !== ".") {
          fill(c, ink, left + u - 1, y + j - 3, 3, 3);
        }
    }
    const pal = { w: W, ">": W, a, b, c: b, h },
      sub = { w: "#7992b0", ">": "#7992b0", a: slate, b: baseGrey, c: slate, h: "#475f78" };
    stamp(c, left, y - 2, pipArt[k], n === 1 ? pal : sub);
    if (n < 1)
      stamp(
        c,
        left,
        y - 2,
        pipArt[k].map((row) => row.slice(0, floor(n * 8))),
        { w: a, ">": a, a: b, b, c: b, h: a },
      );
    const fresh = t - s.readyAt[i];
    if (fresh >= 0 && fresh < 0.2)
      alpha(c, 1 - fresh / 0.2, () => {
        const px = left + round(2 + 25 * fresh);
        gloss(c, W, px, y - 1, 2);
        fill(c, h, left + 7, y - 3, 1, 2);
      });
    if (s.tri && s.stage === i) stamp(c, left + 2, y - 6, ["www", ".w."], { w: W });
  }
}
const baseGrey = "#23304b";
export function capacitor(c: Ctx, x: number, y: number, s: Beam) {
  const { charging, laser, t } = s,
    n = round(laser * 11);
  const core = charging ? "#a68aff" : "#45efff",
    hi = charging ? "#efeaff" : "#c3feff",
    lo = charging ? "#653bd9" : "#087bca";
  const dash = round(frac(t * (charging ? 5 : 2)) * 11);
  place(c, x, y, false, () => {
    for (const side of [-1, 1])
      place(c, 0, 0, side < 0, () => {
        stamp(
          c,
          1,
          -3,
          [
            "..........#####",
            "..#########h##.",
            "##########mh#..",
            "#bbbbbbbbb##...",
            "##bbbbbbb##....",
            "..########.....",
          ],
          { h: "#7690bb", m: "#416183", b: "#203555", "#": ink },
        );
        for (let j = 0; j < n; j++) {
          const ox = 2 + j,
            oy = j > 8 ? -1 : 0;
          fill(c, lo, ox, oy, 1, 2);
          fill(c, core, ox, oy);
          if (j === n - 1 || j === (charging ? dash : 10 - dash)) fill(c, hi, ox, oy - 1, 1, 2);
        }
        if (n >= 10) fill(c, hi, 13, -2);
      });
    const pal = { "#": ink, w: n ? W : "#94ace2", h: hi, a: core, b: lo };
    stamp(c, -3, -3, ["..###..", ".##h##.", ".#hwh#.", "#hawaa#", ".#bab#.", "..#b#..", "...#..."], pal);
    if (!charging && laser > 0.9)
      alpha(c, (laser - 0.9) * 10, () => {
        gloss(c, W, 0, 0, 2);
        fill(c, W, -14, -3);
        fill(c, W, 14, -3);
      });
  });
}
// A continuous rocket-shaped reload indicator and three separate, upward-facing warheads.
// Banked shots are ivory bars on a side rack, never an extra volley pip.
export function magazine(c: Ctx, x: number, y: number, s: Rack) {
  const { loaded, cycle, ion, flash, ammo } = s,
    h = ion && flash ? "#d1fbff" : "#ffefbc";
  const bright = ion && flash ? "#45e3ff" : "#ffb433",
    lo = ion && flash ? "#166ccc" : "#d84c28";
  place(c, x, y, false, () => {
    fill(c, ink, -11, -1, 23, 5);
    fill(c, ink, -10, -2, 21);
    stamp(c, -15, -2, ["######.", "#hll###", ".#mmmb#", ".#blll#", "#mmbb##", "#####.."], {
      "#": ink,
      h,
      l: bright,
      m: lo,
      b: "#852436",
    });
    fill(c, "#54617b", -9, -1, 19);
    fill(c, "#292b46", -9, 0, 19, 2);
    const n = round(loaded * 19);
    if (n > 0) {
      fill(c, lo, -9, 0, n, 2);
      fill(c, bright, -9, 0, n);
      fill(c, h, -10 + n, -1, 1, 3);
      if (n > 2) fill(c, "#ffe58e", -9, 0, n - 2);
    }
    if (s.armor) {
      fill(c, "#45e3ff", -9, -1, 19);
      fill(c, "#9dfcff", -9, 2, 19);
    }
    stamp(c, 9, -2, ["####...", "#mhh##.", "mbalah#", "mbla##.", "#mm##..", "###...."], {
      "#": ink,
      h: loaded > 0.89 ? W : "#ced1d0",
      l: loaded > 0.89 ? h : "#7f8fa5",
      a: bright,
      m: "#55657d",
      b: lo,
    });
    if (loaded > 0.9) fill(c, h, 13, 0, 2);
    if (loaded < 0.12) {
      fill(c, h, -15 - round(2 * (1 - loaded / 0.12)), 0, 3);
      fill(c, bright, -16, -1);
      fill(c, lo, -16, 1);
    }
    for (let j = 0; j < MISSILE.cycle; j++) {
      const on = flash || j < cycle,
        tip = flash ? -1 : 0;
      const pal = {
        "#": ink,
        w: on ? W : "#90a1b7",
        l: on ? h : "#52617d",
        a: on ? bright : "#3b465e",
        b: on ? lo : "#26324c",
      };
      stamp(c, -8 + j * 6, 4 + tip, ["..#..", ".#w#.", "#laa#", "#lab#", "#aba#", "##.##"], pal);
      if (flash) fill(c, h, -7 + j * 6, 9, 3);
    }
    for (let j = 0; j < ammo; j++) {
      const rx = 10,
        ry = 6 - j * 3;
      rim(c, rx, ry - 1, 6, 4, ink, "#e4e6f3");
      fill(c, "#98acc1", rx + 1, ry + 1, 4);
      fill(c, W, rx + 4, ry, 1, 2);
      if (s.refill >= 0 && s.refill < 0.12 && j === ammo - 1) gloss(c, W, rx + 3, ry, 2);
    }
  });
}
const emptyCell = { w: "#8a9cb7", l: "#607694", m: "#405370", b: "#233453", d: "#19263c" };
const brass = { w: "#fff9dc", l: "#ffeb9d", m: "#ffbc3e", b: "#d96d22", d: "#7b3928" };
const crystal = { w: "#f8fdff", l: "#b4fcff", m: "#4ce7ff", b: "#318fdd", d: "#244e9d" };
export const obsidian = { w: "#fff9ff", l: "#e9cfff", m: "#bd82ff", b: "#8753df", d: "#4c36a5" };
const overloadedBrass = { w: "#fffdec", l: "#fff09d", m: "#ff9140", b: "#ff493d", d: "#b42d4a" };
export const runeTone = {
  fire: { w: "#fff9df", l: "#ffe272", m: MAGE_ELEMENTS.fire.color, b: "#ed3c28", d: "#a33132" },
  frost: { w: "#ffffff", l: MAGE_ELEMENTS.frost.color, m: "#41d6ff", b: "#348cee", d: "#2354b3" },
  lightning: { w: "#fffcd6", l: "#f8c5ff", m: MAGE_ELEMENTS.lightning.color, b: "#8e53fa", d: "#5628c0" },
};
export const runeGrid = {
  fire: ["...m...", "...lm..", ".m.wlm.", ".mlwlmm", "mlwwllm", "bmllmb.", ".dbbbd."],
  frost: ["...w...", ".m.l.m.", "..wlw..", "wlmwmll", "..wlw..", ".b.m.b.", "...m..."],
  lightning: ["..llll.", ".mlwwm.", ".mwl...", "bmlwlm.", "...lm..", "..mb...", ".b....."],
};
// The next element is a smaller, unlit mark. Its position and silhouette stay distinct
// from both a completed beat and the full-size crystal used for the dash above.
const nextRune = {
  fire: ["..l..", "..ml.", "m.lmm", "mlwlm", ".bmb."],
  frost: ["..l..", ".mlm.", "llwll", ".mlm.", "..l.."],
  lightning: ["..lll", ".lwm.", "mwlm.", "..lb.", ".m..."],
};
function nextGlyph(c: Ctx, x: number, id: MageElement) {
  const a = runeTone[id];
  outlined(c, x - 2, -2, nextRune[id], { w: a.l, l: a.m, m: a.b, b: a.d });
}
const cartridge = ["..wl.", ".wlm.", ".lmb.", ".mmb.", "lmmb.", "dddb.", "wllm."];
const striker = ["..llm...", ".lwllm..", "mwwllmb.", "lmwwwlmb", "mllllmb.", ".bbbbd..", "..dd...."];
const reserveSpark = ["..w..", ".ll..", "mwlwm", "..lm.", ".m..."];
const enamelCard = [
  ".lwwlm.",
  "lbdddbm",
  "mddlddb",
  "bdlwmdb",
  "bdmwmdb",
  "bddmdbb",
  "mdldldb",
  "lmbbbbm",
  ".mmmbb.",
];
const closedCard = [
  ".llllm.",
  "mbdddbm",
  "bddbddb",
  "bdblbdb",
  "bdmlmdb",
  "bdblbdb",
  "bddbddb",
  "mbdddbm",
  ".mmmmb.",
];
const accretion = [
  "...mmll..",
  ".ml...wl.",
  ".l..d..lm",
  "lm.....ll",
  "b......dm",
  "md.....ml",
  "bm.....w.",
  ".bmd..wm.",
  "..bmlmm..",
];
const pulseWhite = { w: W, l: W, m: "#fffed6", b: "#ffe28c", d: "#f99c37" };
function sparkLatch(c: Ctx, x: number, y: number, t: number) {
  outlined(c, x - 2, y - 2, reserveSpark, crystal);
  if (t < 0.13) fill(c, W, x - 2, y + 3, 4);
}
export function ammoCounter(c: Ctx, s: Rifle) {
  const { ready, count, burst, extraBurst, loaded, surge, boost, boostReady } = s;
  const glowTip = ready || burst || s.inWindow;
  const bright = surge || boostReady || s.inWindow ? overloadedBrass : brass;
  const extra = (loaded || extraBurst) && !s.inWindow;
  {
    // Three slanted brass casings, then the actual golden projectile instead of a fourth dash icon.
    fill(c, ink, -14, -2, 27, 6);
    fill(c, ink, -12, 4, 18, 2);
    fill(c, "#485772", -11, 4, 15);
    for (let i = 0; i < 3; i++) {
      const lit = i < count || burst,
        rx = -13 + 6 * i;
      const feed = i === count - 1 && s.progressAge < 0.09 ? -1 : 0;
      outlined(c, rx, -3 + feed, cartridge, burst ? pulseWhite : lit ? brass : emptyCell);
    }
    fill(c, ink, 4, -4, 2, 9);
    fill(c, glowTip ? bright.l : "#587592", 4, -3, 1, 7);
    outlined(c, 6 + (burst ? 2 : 0), -3, striker, burst ? pulseWhite : glowTip ? bright : emptyCell);
    if (ready) {
      const dx = round(sin(s.t * 13) * 0.6);
      chain(c, ink, [15 + dx, -3, 18 + dx, 0, 15 + dx, 3], 3);
      chain(c, bright.l, [15 + dx, -3, 18 + dx, 0, 15 + dx, 3]);
      fill(c, W, 13, 0);
    }
    if (extra) {
      sparkLatch(c, -18, 0, s.preload);
      fill(c, crystal.m, -14, 4, 3);
    }
  }
  if (s.inWindow) {
    // The forked fuse burns down. Unlike the cyan extra load, it survives the next shot.
    const x = -18,
      n = ceil(7 * s.windowLeft);
    outlined(c, x - 3, -3, runeGrid.fire, overloadedBrass);
    fill(c, ink, x - 4, 4, 9, 3);
    fill(c, "#793438", x - 3, 5, 7);
    fill(c, overloadedBrass.l, x - 3, 5, n);
  }
  if (boost >= 0) {
    const y = 6;
    fill(c, ink, -10, y - 1, 21, 3);
    for (let i = 0; i < OVERLOAD_EVERY; i++) {
      const lit = i < boost || surge;
      fill(c, lit ? (surge ? W : boostReady ? "#ff7656" : "#ffb75d") : slate, -9 + 5 * i, y, 4);
    }
  }
}
export function rune(c: Ctx, x: number, y: number, id: MageElement, done: boolean, active = false, progress = 0) {
  const colors = runeTone[id],
    grid = runeGrid[id];
  const unlit = active
    ? { w: colors.l, l: colors.b, m: colors.d, b: emptyCell.b, d: emptyCell.d }
    : { w: colors.m, l: emptyCell.l, m: emptyCell.m, b: emptyCell.b, d: emptyCell.d };
  outlined(c, x - 3, y - 3, grid, done ? colors : unlit);
  if (active && progress > 0) {
    const h = min(6, ceil(7 * progress));
    c.save();
    c.beginPath();
    c.rect(x - 3, y + 4 - h, 7, h);
    c.clip();
    stamp(c, x - 3, y - 3, grid, colors);
    c.restore();
  }
}
export function spellCounter(c: Ctx, s: Staff) {
  const { elem, beats, master, casts, next, castProgress, castAge, turn } = s;
  const colors = runeTone[elem];

  const first = next ? -18 : -13;
  for (let j = 0; j < beats.length; j++) {
    const x = first + 9 * j,
      active = j === casts;
    if (master && j === 3) {
      fill(c, ink, x - 4, -5, 9, 3);
      fill(c, G, x - 3, -4, 7);
      fill(c, G, x - 3, -5);
      fill(c, G, x, -5);
      fill(c, G, x + 3, -5);
    }
    rune(c, x, 0, beats[j], j < casts, active, castProgress);
    if (active) {
      fill(c, ink, x - 4, 4, 9, 3);
      fill(c, colors.b, x - 3, 5, 7);
      if (s.retrying) {
        fill(c, "#ffad82", x - 3, 5, 2);
        fill(c, "#ffad82", x + 2, 5, 2);
      } else {
        if (s.casting) fill(c, W, x - 3, 5, max(1, ceil(7 * castProgress)));
        else fill(c, colors.l, x - 3, 5);
      }
      if (master && j === 3) {
        fill(c, G, x - 4, 4, 1, 2);
        fill(c, G, x + 4, 4, 1, 2);
      }
    } else if (j < casts) {
      fill(c, ink, x - 3, 4, 7, 2);
      fill(c, runeTone[beats[j]].m, x - 2, 4, 5);
      if (castAge < 0.1 && j === casts - 1) fill(c, W, x - 1, 4, 3);
    }
  }
  if (next) {
    chain(c, ink, [13, -2, 15, 0, 13, 2], 3);
    chain(c, sky, [13, -2, 15, 0, 13, 2]);
    nextGlyph(c, 19, next);
  }
  if (turn) {
    const shift = round(s.castAge * 30);
    fill(c, colors.w, first - 3 + shift, -4, 2);
    fill(c, colors.m, first - 2 + shift, -4);
  }
}
function smallHole(c: Ctx, x: number, y: number, fraction: number, t: number) {
  const flare = fraction < 0.16;
  oval(c, ink, x, y, 5);
  outlined(c, x - 4, y - 4, accretion, flare ? crystal : obsidian);
  const angle = t * 6;
  for (const side of [-1, 1])
    fill(c, side > 0 ? W : obsidian.m, x + 4 * side * cos(angle), y + 4 * side * sin(angle));
  vec(c, obsidian.m, x - 6, y + 2, x + 6, y - 2);
  oval(c, ink, x, y, 2);
  if (fraction > 0.74) fill(c, ink, x + 2, y + 3, 3, 1);
}
export function domainCounter(c: Ctx, s: Deck) {
  const m = s.merging ? smooth(s.collapse) : 0;
  const outside = 9;
  for (const j of [0, 2, 1]) {
    const idx = s.slots.indexOf(j);
    const dx = round((j - 1) * outside * (1 - m)),
      lit = idx >= 0,
      coming = j === s.nextSlot && s.travel >= 0;
    const newly = lit && !s.merging && s.ages[idx] < 0.15;
    const dy = j === 1 ? -1 : 0;
    if (s.merging) {
      const w = max(1, round((1 - m) * 3));
      fill(c, ink, dx - w - 1, -4 + dy, 2 * w + 3, 10);
      fill(c, obsidian.m, dx - w, -3 + dy, 2 * w + 1, 8);
      fill(c, crystal.l, dx, -3 + dy, 1, 8);
      if (w > 1) {
        fill(c, W, dx - w + 1, dy - 1, w + 1, 3);
        fill(c, obsidian.b, dx - w, dy + 2, 2 * w + 1);
      }
    } else {
      if (newly && s.ages[idx] < 0.1) {
        const half = 1 + floor(s.ages[idx] * 22);
        rim(c, dx - half - 1, dy - 5, half * 2 + 3, 11, ink, obsidian.b);
        fill(c, crystal.l, dx - half, dy - 4, half * 2 + 1, 9);
        fill(c, obsidian.m, dx - half, dy - 3, half * 2, 7);
        fill(c, W, dx, dy - 2, 1, 5);
        fill(c, W, dx - 1, dy, 3);
      } else {
        const expires = lit && s.remaining[idx] < 0.38;
        outlined(c, dx - 3, dy - 4, lit ? enamelCard : closedCard, lit ? (newly ? crystal : obsidian) : emptyCell);
        if (expires) {
          const h = ceil((8 * s.remaining[idx]) / 0.38);
          fill(c, ink, dx - 3, dy - 4, 7, 9 - h);
          fill(c, obsidian.l, dx - 2, dy + 4 - h, 5);
          fill(c, obsidian.m, dx + 2, dy - 4);
          fill(c, obsidian.l, dx - 2, dy - 3 - (h % 2));
        }
      }
      if (coming) {
        const rise = ceil(s.travel * 7);
        fill(c, obsidian.l, dx - 3, dy + 4 - rise, 1, rise);
        fill(c, obsidian.m, dx + 3, dy + 4 - rise, 1, rise);
        fill(c, W, dx - 1, dy + 3 - rise, 3);
      }
      if (!lit && j === s.nextSlot && s.expiredAge < 0.16) fill(c, slate, dx + 2, dy + 4, 2);
    }
  }
  if (s.merging && m > 0.5) {
    gloss(c, W, 0, 0, 3);
    fill(c, crystal.m, -4, 0, 9);
    fill(c, W, -1, 0, 3);
  }
  if (s.hole) {
    const settle = smooth(s.holeAge / 0.22);
    smallHole(c, round(19 * settle), 0, s.holeProgress, s.t);
  }
}
