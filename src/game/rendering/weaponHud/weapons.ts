import { TAU, smooth, frac, W, oval, arc, gloss, alpha, glow, outlined } from "./pixels";
import { type Forge, levelSeals, gunmetal, timber, jade, gild, coal } from "./forge";
import { mainTints, metalTones, idleSpan } from "./growth";
import { DOMAIN_UNLOCK_LEVELS } from "../../data/domain";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import { elementIds } from "./resources";
import { runeTone, runeGrid, obsidian } from "./counters";
import { drawKatanaLevelHud } from "../katanaLevelHud";

const { round, floor, max, min, PI, sin, cos, abs } = Math;

// Each piece is snapped independently while opening. Neither the weapon's footprint
// nor its level anchor scales with rank. The darker rail always represents unearned XP.
function brassRifle(v: Forge) {
  const {
    s,
    p,
    n,
    q,
    open,
    full,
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
    inset,
  } = v;
  const trim = n >= 3 ? gold : steel,
    up = q >= 1,
    late = q >= 2;
  const pop = round((1 - open) * (full ? 6 : 3)),
    recoil = s.live && s.link.k === 0 ? round((s.link.special ? 9 : 3) * (1 - smooth(s.link.shotAge / 0.16))) : 0;
  // A cut-away walnut stock with a cheek riser and a curved trigger bow.
  plate(timber[3], 1, -5, 8, -5, 18, -1, 30, -1, 30, 4, 18, 4, 6, 10, 1, 10);
  flat(timber[2], 3, -4, 8, -4, 19, 0, 28, 0, 25, 1, 11, 2, 3, 6);
  l(timber[0], 3, -4, 8, -4, 16, -1, 21, -1);
  l(timber[1], 4, 4, 12, 1, 16, 1);
  r(timber[4], 6, 0, 4);
  band(0, -5, 4, 16, trim);
  r(trim[4], 2, 9);
  if (n >= 2) {
    screw(7, 5, trim);
    screw(14, 1, trim);
  }
  if (up) {
    plate(steel[3], 4, -6, 12, -6, 20, -2, 18, 0, 10, -3, 4, -3);
    l(trim[1], 4, -6, 12, -6, 19, -2);
    r(trim[2], 5, -5, 7);
    l(trim[2], 4, 8, 14, 3, 21, 3);
    r(trim[0], 9, 5);
  }
  if (late) {
    plate(steel[4], 4, -3, 11, -2, 17, 1, 5, 6);
    l(gold[2], 5, 5, 14, 1, 10, -1, 6, -1);
    l(gold[1], 6, 3, 10, 1, 7, 0);
    stone(6, 1, 2, 2);
    r(steel[0], 2, -3, 1, 4);
  }
  plate(timber[3], 21, 2, 29, 3, 26, 12, 19, 12, 22, 6);
  l(trim[1], 22, 5, 20, 11, 25, 11);
  l(timber[1], 25, 6, 23, 10);
  l(steel[2], 27, 10, 32, 10, 35, 6);
  l(steel[1], 30, 5, 29, 7, 31, 8);
  if (n >= 9) {
    l(h, 27, 10, 33, 10, 36, 6);
    r(a, 29, 6, 1, 2);
    l(gold[2], 18, 12, 24, 14, 30, 13, 31, 11);
    r(w, 25, 14, 3);
  }
  const magLen = n >= 6 ? 13 : 9;
  plate(steel[3], 36, 2, 47, 3, 44, magLen, 36, magLen, 38, 7);
  for (let j = 0; j < (n >= 6 ? 3 : 1); j++) l(j === 1 ? h : trim[2], 39 + j * 2, 6, 37 + j * 2, magLen - 1);
  if (n >= 6) {
    r(coal, 34, magLen, 11, 2);
    r(trim[1], 35, magLen, 9);
  }
  // Breech, fore-end, and the brake.
  const end = n >= 8 ? 111 : 115;
  box(20, -4, end - 18, 10, steel[3]);
  r(steel[1], 23, -3, end - 26);
  r(steel[4], 37, 4, 63, 1);
  if (up) {
    plate(steel[4], 43, 4, 102, 4, 95, 8 + pop, 55, 8 + pop, 51, 6 + pop, 45, 6 + pop);
    l(trim[2], 47, 5 + pop, 54, 5 + pop, 58, 7 + pop, 93, 7 + pop, 98, 5 + pop);
    for (let i = 0; i < (late ? 8 : 4); i++) r(steel[2], 61 + i * 4, 5 + pop, 2, 2);
    band(18, -4, 5, 9, trim);
  }
  if (n >= 5) {
    band(102, -7, 5, 5, steel);
    r(h, 103, -7, 3);
  }
  if (late) {
    const dy = pop - (full ? 1 : 0);
    r(coal, 69, -7 + dy, 32, 4);
    r(steel[1], 73, -6 + dy, 24);
    r(steel[3], 73, -5 + dy, 24);
    band(76, -10 + dy, 21, 6, steel);
    band(72, -11 + dy, 6, 8, trim);
    band(92, -12 + dy, 8, 9, trim);
    r(steel[4], 93, -9 + dy, 6, 4);
    r("#6bd8e8", 98, -11 + dy, 2, 6);
    r(W, 98, -10 + dy);
    r(steel[4], 80, -11 + dy, 8, 2);
    r(gold[2], 81, -11 + dy, 6);
    if (q >= 3) {
      for (const x of [78, 82, 86, 90]) r(gold[2], x, -8 + dy, 2, 2);
      l(steel[0], 60, -4, 67, -6, 75, -6);
      r(steel[1], 46, -4, 14);
    }
  }
  band(end, -2, 18, 6, steel);
  band(end - 4, -4, 6, 10, trim);
  if (n < 8) band(127, -3, 5, 8, trim);
  else {
    plate(steel[4], 116, -3, 122, -6 - pop, 131, -6 - pop, 132, -2, 132, 4, 130, 7 + pop, 121, 7 + pop, 116, 4);
    l(trim[1], 117, -3, 122, -5 - pop, 130, -5 - pop);
    l(trim[3], 117, 4, 122, 6 + pop, 131, 6 + pop);
    for (let j = 0; j < 3; j++) {
      l(trim[2], 122 + j * 3, -4 - pop, 120 + j * 3, 1);
      r(trim[3], 120 + j * 3, 3, 2, 2);
    }
    band(130, -5, 4, 12, trim);
    if (n >= 11) {
      band(105, 5, 15, 4, steel);
      r(h, 107, 6, 10);
      band(111, -8, 10, 5, trim);
    }
  }
  // The rail becomes a cutaway bolt when the last XP cell is consumed.
  if (!full) inset(36, -1, 71, 4);
  else {
    inset(35, -1, end - 39, 4, p, 1 - open * 0.28);
    box(36, -2, 70, 6, d);
    r("#442639", 37, 1, 68, 2);
    for (let j = 0; j < 10; j++) l(j % 3 ? b : a, 40 + j * 6, 2, 42 + j * 6, -1);

    const bolt = 46 - recoil;
    band(bolt, -3, 26, 6, gold);
    r(gold[3], bolt + 4, -1, 19, 2);
    r(h, bolt + 6, -1, 13);
    band(bolt + 2, -4, 4, 9, steel);
    l(h, bolt + 26, 0, 96, 0, 101, 1, 97, 2, bolt + 26, 2);
  }
  if (n >= 10) {
    l(gold[1], 37, -3, 57, -3, 61, -1);
    l(gold[2], 69, 4, 78, 4, 82, 2, 101, 2);
    for (let j = 0; j < 3; j++) l(gold[2], 83 + 5 * j, 8 + pop, 80 + 5 * j, 10 + pop);
    screw(100, 4, gold);
  }
  if (!up) {
    band(22, -4, 12, 10, steel);
    r(a, 25, -1, 7, 3);
    r(h, 25, -1, 6);
  } else {
    band(21, -6, 14, 14, trim);
    r(steel[4], 22, -4, 12, 10);
    stone(28, 1, late ? 6 : 4, late ? 6 : 4);
    if (full) {
      for (const side of [-1, 1])
        for (let j = 0; j < 3; j++) {
          const x = 14 + j * 3,
            y = 1 + side * (10 - j * 2 - pop);
          flat(gold[j === 0 ? 2 : 3], x, y, x + 9, y + side, x + 15, 1 + side * 3, x + 8, y - side * 3);
          l(gold[1], x, y, x + 7, y, x + 13, 1 + side * 3);
        }
      stone(28, 1, 5, 6);
      r(W, 27, -2, 2, 5);
      shine(28, 1, 2 + round(s.flare * 2), a, 0.32);
    }
  }
}
function prismGun(v: Forge) {
  const { c, s, n, q, turn, open, full, w, h, a, b, steel, r, l, flat, plate, band, stone, screw, side, inset } = v;
  const alloy = ["#ffffff", "#bcf7ff", "#63bad8", "#3a5a98", "#202959"];
  const front = full ? 111 : q >= 2 ? 115 : 119,
    dy = round((1 - open) * 5);
  // A notched recoil frame. Hollow sections remain visible between crystal and stock.
  plate(steel[3], 1, 2, 2, -3, 10, -7, 22, -6, 33, -2, 32, 5, 24, 7, 21, 13, 14, 13, 16, 7, 6, 7);
  l(steel[0], 3, -3, 11, -6, 21, -5);
  l(steel[1], 2, 3, 9, 5, 18, 5, 21, 8, 18, 12);
  l(steel[4], 4, 2, 8, -2, 15, -2, 13, 2, 7, 2);
  if (n >= 2) {
    r(b, 4, 0, 10, 2);
    r(h, 6, 0, 5);
    screw(18, 9, alloy);
  }
  if (q >= 1) {
    l(a, 1, 3, 8, 5, 14, 5);
    l(steel[0], 7, -7, 15, -11 + dy, 23, -10 + dy);
    r(steel[2], 6, -6, 8);
  }
  if (n >= 5) {
    flat(steel[4], 15, 5, 30, 6, 23, 13, 13, 14);
    l(alloy[1], 29, 6, 22, 12, 14, 13);
    l(a, 18, 10, 23, 8);
  }
  band(27, -3, 96, 8, steel);
  side((sign) => {
    const y = sign * 4;
    if (n >= 3) {
      l(steel[2], 30, y, 40, y, 56, y, 61, y + sign, 94, y + sign, 102, y);
      l(alloy[1], 26, y, 40, y, 55, y);
    }
    if (q >= 1) {
      plate(
        alloy[4],
        91,
        y,
        102,
        y + sign * (4 - dy * 0.4),
        121,
        y + sign * 4,
        133,
        y + sign * 1,
        128,
        y - sign * 2,
        106,
        y - sign * 1,
      );
      l(alloy[1], 93, y, 104, y + sign * 3, 122, y + sign * 3, 131, y + sign);
      l(a, 105, y + sign, 120, y + sign, 128, y);
    }
    if (n >= 6) {
      plate(alloy[4], 74, y, 79, y + sign * 3, 92, y + sign * 3, 97, y);
      for (let i = 0; i < 4; i++) r(i % 2 ? a : alloy[2], 79 + i * 4, y + sign * 2 - 1, 2, 2);
      r(h, 79, y + sign * 3, 11);
    }
    if (n >= 8) {
      const off = s.link.k === 1 ? round(6 * (1 - s.link.laser)) : 0;
      plate(
        alloy[4],
        76,
        y,
        94,
        y + sign * 4,
        115,
        y + sign * (9 - off),
        102,
        y + sign * (9 - off),
        83,
        y + sign * 4,
      );
      l(alloy[2], 80, y, 98, y + sign * 5, 114, y + sign * (9 - off));
      l(a, 85, y + sign * 3, 103, y + sign * (8 - off), 109, y + sign * (8 - off));
      if (n >= 9) l(h, 94, y + sign * 4, 110, y + sign * (8 - off));
      if (n >= 11) {
        l(a, 112, y + sign * (6 - off), 123, y + sign * (8 - off), 132, y + sign * 4);
        r(w, 122, y + sign * (8 - off), 3);
      }
    }
    if (s.enhanced) {
      l(b, 115, sign * 4, 123, sign * 7, 130, sign * 6);
      l(h, 116, sign * 4, 124, sign * 6, 130, sign * 5);
      stone(131, sign * 5, 2, 2);
    }
  });
  if (!full) inset(40, -1, 65, 4);
  else {
    r(coal, 30, -3, 77, 7);
    for (let i = 0; i < 77; i++) {
      const phase = (i * TAU) / 39 + (s.link.k === 1 && s.link.charging ? 1 : -1) * turn * 8;
      const y = round(sin(phase) * 2);
      r(sin(phase + 1.6) > 0 ? a : b, 30 + i, y);
      r("#9466fe", 30 + i, -y);
      r(i % 4 ? w : h, 30 + i, 0);
    }
  }
  for (let i = 0; i < (n >= 9 ? 3 : 1); i++) {
    band(29 + i * 4, -4, 3, 9, alloy);
    r(a, 30 + i * 4, -1, 1, 3);
  }
  if (q >= 2) {
    oval(c, coal, 20, 0, 9);
    for (let j = 0; j < 3; j++) {
      const theta = (j * TAU) / 3 + turn;
      arc(c, j === 0 ? h : a, 20, 0, 10, theta, theta + 1.48, 1, 10);
      if (full) {
        const rad = s.link.k === 1 ? 10 + round(s.link.laser * 4) : 10;
        stone(20 + cos(theta) * rad, sin(theta) * rad, 2, 2);
      }
    }
  }
  if (!q) {
    band(118, -4, 6, 10, alloy);
    r(b, 124, 0, 6, 2);
    r(h, 124, 0, 5);
  } else {
    stone(front, 0, q >= 2 ? 6 : 4, q >= 3 ? 9 : 5);
    r(a, front + 5, 0, 132 - front - 5);
    stone(127, 0, q >= 3 ? 4 : 2, 3);
    if (full) {
      for (const dir of [-1, 1]) l(h, 109, 0, 123, dir * 5, 130, dir * 5);
    }
  }
}
function missileRack(v: Forge) {
  const { s, n, q, turn, open, full, w, h, a, b, steel, gold, r, l, plate, box, band, screw, side, inset } = v;
  const paint = ["#ffecc5", "#ffa753", "#ee5734", "#aa2d2e", "#591f35"];
  const off = round(4 * (1 - open)),
    tail = n >= 6 ? 11 : 5;
  // Venturi and interrupted orange heat shield.
  band(tail, -6, 107, 13, steel);
  band(109, -5, 12, 11, paint);
  band(24, -7, 8, 15, steel);
  band(95, -6, 7, 13, steel);
  r(steel[3], 39, 4, 56, 2);
  plate(steel[4], 27, 5, 44, 5, 40, 11, 36, 11, 37, 7, 33, 7, 31, 13, 25, 13);
  r(steel[1], 26, 11, 5);
  r(a, 28, 7, 3, 3);
  if (n >= 2) {
    band(20, -7, 4, 15, paint);
    band(102, -7, 4, 15, paint);
  }
  if (n >= 3)
    for (let i = 0; i < 3; i++) {
      l(gold[2], 34 + i * 4, -4, 31 + i * 4, 1);
      l(gold[1], 33 + i * 4, -5, 30 + i * 4, 0);
      r(paint[3], 36 + i * 4, -5, 2);
    }
  if (q >= 1) {
    side((j) => {
      const y0 = j * 4;
      plate(
        steel[4],
        43,
        y0,
        49,
        j * (5 + off),
        82,
        j * (6 + off),
        92,
        j * (4 + off),
        91,
        j * (7 + off),
        54,
        j * (7 + off),
      );
      l(steel[1], 48, y0, 55, j * 5, 81, j * 5);
      r(paint[2], 56, j * 6, 20);
      if (n >= 7) {
        for (let i = 0; i < 3; i++) {
          const x = 80 + i * 10;
          plate(paint[3], x, j * 4, x + 4, j * (9 - off), x + 11, j * (9 - off), x + 8, j * 4);
          l(j < 0 ? paint[1] : paint[2], x + 2, j * 5, x + 5, j * (8 - off), x + 10, j * (8 - off));
        }
      }
    });
  }
  if (n >= 5) {
    band(77, -11, 17, 7, steel);
    r(coal, 82, -9, 11, 3);
    r(h, 86, -9, 6, 2);
    screw(79, -8);
  }
  if (n >= 8) {
    for (let i = 0; i < 5; i++) {
      l(steel[2], 51 + i * 5, 10, 54 + i * 5, 5);
      r(steel[0], 51 + i * 5, 10, 2);
    }
    l(steel[3], 44, 6, 51, 11, 74, 11, 81, 8);
  }
  if (n >= 9) {
    band(92, 6, 23, 5, steel);
    r("#ffffff", 97, 7, 12);
    r(paint[2], 95, 8, 17);
    r(steel[4], 104, 8, 2, 2);
  }
  if (s.enhanced) {
    side((j) => {
      band(109, j * 5 - 4, 7, 9, steel);
      r(h, 111, j * 5 - 2, 3);
      r(b, 113, j * 5 - 1, 1, 4);
    });
  }
  if (n >= 10) {
    side((j) => {
      const z = (full ? 12 : 10) - off;
      plate(steel[3], 94, j * 6, 105, j * z, 124, j * z, 126, j * (z - 3), 110, j * (z - 3), 105, j * 6);
      r(steel[1], 107, j * (z - 1), 17);
      r(paint[2], 115, j * (z - 2), 7);
      if (n >= 11) {
        r(h, 114, j * (z - 1), 3);
        r(steel[4], 106, j * (z - 2), 5);
      }
    });
  }
  if (!full) inset(37, -2, 60, 5);
  else {
    box(34, -4, 67, 9, steel[4]);
    r(b, 35, -2, 65, 5);
    r(a, 35, -1, 65, 3);
    r(h, 35, 0, 65);
    for (let j = 0; j < 6; j++) {
      const x = 39 + j * 10,
        y = round((1 - open) * 3 + max(0, sin(turn + j * 0.8) - 0.52) * 2);
      plate(steel[3], x, -4 - y, x + 8, -4 - y, x + 6, 0 - y, x + 2, 0 - y);
      plate(steel[4], x, 4 + y, x + 8, 4 + y, x + 6, 1 + y, x + 2, 1 + y);
      r(j % 2 ? paint[1] : steel[1], x + 1, -3 - y, 6);
      r(paint[2], x + 2, 3 + y, 5);
    }
  }
  if (n < 6) {
    band(2, -6, 8, 13, steel);
    r(paint[2], 3, -4, 2, 9);
    r(coal, 10, -5, 4, 11);
  } else {
    for (let j = -1; j <= 1; j++) {
      const y = j * (n >= 10 ? 9 : 7),
        x = j === 0 ? 11 : 14;
      band(x, y - 3, 13, 7, steel);
      r(coal, x, y - 1, 4, 3);
      r(full ? w : b, x, y - 1, 3, 3);
      r(paint[2], x + 5, y - 2, 3, 4);
      r(paint[0], x + 5, y - 2, 3);
      if (n >= 11) {
        r(a, x + 9, y - 1, 4, 2);
        r(h, x + 9, y - 1, 2);
      }
    }
  }
  if (n >= 10) {
    band(24, -11 + off, 6, 22 - 2 * off, paint);
    for (let j = 0; j < 4; j++) l(coal, 25, 6 - j * 4, 28, 3 - j * 4);
    screw(27, -8 + off);
  }
}

// Four staff crowns share a handle. Their contours, not just their palettes, distinguish
// a chosen main element from the uncommitted three-element state.
function staffCrown(v: Forge, x: number, y: number) {
  const { s, c, p, turn, open, r, l, flat, plate, stone, shine, side, w, h, a, b, d } = v;
  const e = s.element;
  const ice = ["#ffffff", "#cffbff", "#71d1ff", "#5881dd", "#33487d"];
  const band = e === 1 ? ice : gild;
  const shift = round(6 * (1 - open));
  if (e === 0) {
    for (let j = 0; j < 8; j++) {
      const dir = j % 2 ? -1 : 1,
        phi = turn * (3 + (j % 4)) + j * 1.33;
      const yy = y + dir * (3 + round(j * 0.85)),
        tip = x - 8 + round(4 * cos(phi)) - j;
      const edge = yy + dir * ((j % 3) + 1);
      flat(j % 2 ? b : d, x + 2, yy - dir * 4, x + 10, yy, tip, edge + 2 * sin(phi), x - 6, yy);
      l(j % 3 ? a : b, tip, edge, x - 2, yy, x + 7, yy - dir * 2);
      r(h, tip - 3, edge - 1, 2);
    }
  }
  side((dir) => {
    const y0 = y + dir * (12 - shift);
    if (e === 1) {
      for (let i = 0; i < 3; i++) {
        const bx = x - 10 + i * 7,
          tip = bx + 4 + i * 2;
        plate(ice[3], bx - 5, y, bx + 1, y0 + dir * (i === 1 ? 2 : -2), tip, y0 - dir * 2, bx + 4, y + dir * 2);
        flat(
          ice[1],
          bx - 2,
          y + dir * 5,
          bx + 1,
          y0 + dir * (i === 1 ? 2 : -2),
          tip,
          y0 - dir * 2,
          bx + 1,
          y + dir * 7,
        );
        l(w, bx - 3, y + dir * 4, bx + 1, y0 + dir * (i === 1 ? 2 : -2), tip, y0 - dir * 2);
      }
    } else if (e === 2) {
      const tip = x - 22 + round(2 * sin(turn * 5 + dir));
      plate(
        b,
        x - 4,
        y + dir * 3,
        x - 9,
        y0,
        x - 17,
        y0 + dir * 2,
        x - 14,
        y0 - dir * 1,
        tip,
        y0 - dir * 2,
        x - 11,
        y0 - dir * 5,
        x - 14,
        y0 - dir * 1,
        x - 9,
        y0 - dir * 3,
      );
      l(h, x - 4, y + dir * 3, x - 11, y0, x - 14, y0 + dir, x - 11, y0 - dir * 3, tip, y0 - dir * 2);
      l(a, x + 3, y + dir * 4, x + 12, y0, x + 10, y0 - dir * 4, x + 18, y + dir * 6);
      if (sin(turn * 6 + dir) > 0.52)
        l(w, x + 10, y + dir * 6, x + 15, y + dir * 9, x + 14, y + dir * 4, x + 19, y + dir * 5);
    } else {
      plate(
        band[3],
        x - 19,
        y + dir * 2,
        x - 10,
        y0,
        x + 3,
        y0 + dir,
        x - 3,
        y0 - dir * 3,
        x - 9,
        y + dir * 6,
        x - 7,
        y + dir * 2,
      );
      l(band[1], x - 17, y + dir * 3, x - 10, y0, x + 2, y0 + dir, x - 5, y0 - dir * 2);
      l(band[0], x - 15, y + dir * 3, x - 10, y0 - dir * 2, x - 6, y0 - dir * 3);
    }
    l(band[2], x - 18, y + dir * 2, x - 9, y + dir * 8, x + 3, y + dir * 9, x + 13, y + dir * 3);
    r(band[1], x + 13, y + dir * 3, 3);
  });
  if (e === 1) {
    stone(x + 11, y, 8, 3, p);
    l(w, x + 5, y, x + 19, y);
  }
  if (e === 0) {
    flat(
      b,
      x + 2,
      y - 9,
      x + 10,
      y - 8,
      x + 17,
      y - 10,
      x + 14,
      y - 5,
      x + 21,
      y - 3,
      x + 14,
      y + 1,
      x + 18,
      y + 3,
      x + 8,
      y + 6,
      x + 1,
      y + 4,
    );
    l(h, x + 4, y - 2, x + 14, y - 3, x + 10, y - 1, x + 15, y + 1, x + 7, y + 3);
    for (let j = 0; j < 4; j++) r(j % 2 ? h : a, x + 9 + j * 3, y - 6 + round(4 * sin(turn * 4 + j)));
  }
  if (e === 2) {
    plate(h, x + 1, y - 3, x + 17, y - 8, x + 10, y - 1, x + 19, y - 1, x + 2, y + 8, x + 9, y + 2, x + 1, y + 3);
    l(w, x + 7, y - 1, x + 14, y - 6, x + 8, y, x + 16, y, x + 5, y + 6);
  }
  const satellites = (back: boolean) => {
    for (let j = 0; j < 3; j++) {
      const angle = turn + (j * TAU) / 3;
      if (sin(angle) < 0 !== back) continue;
      const xx = x + (8 + 8 * open) * cos(angle),
        yy = y + (7 + 5 * open) * sin(angle) + 3 * cos(angle);
      const tone = mainTints[j];
      glow(c, tone[2], xx, yy, 7, 7, 0.43);
      stone(xx, yy, back ? 2 : 3, back ? 3 : 4, tone);
      r(tone[0], xx, yy);
    }
  };
  arc(c, band[3], x, y, 16, 0, TAU, 1, 11);
  satellites(true);
  stone(x, y, 9, 10, band);
  stone(x, y, 8, 8, p);
  if (e === 3) {
    stone(x, y, 4, 5, jade);
    shine(x, y, 2, h, 0.4);
  } else {
    oval(c, d, x, y, 5, 5);
    outlined(c, x - 3, y - 3, runeGrid[elementIds[e]], runeTone[elementIds[e]]);
  }
  satellites(false);
}
function runeStaff(v: Forge) {
  const { s, c, n, q, open, turn, gold, full, r, l, plate, band, stone, shine, side, inset, w, h, a, b, d } = v;
  const e = s.element,
    metal = full && e === 1 ? ["#ffffff", "#cffbff", "#81cede", "#58689c", "#334368"] : gold;
  const body = full ? (e === 1 ? "#43678b" : e === 2 ? "#42265c" : e === 0 ? "#752834" : "#1a5054") : "#6b3432";
  const xx = full ? 112 : 116,
    offset = round((1 - open) * 4);
  // Two separated spectral echoes at the exact levels of the two shadow grants.
  if (n >= 10) {
    for (const sign of n >= 11 ? [-1, 1] : [1]) {
      const z = sign * round(8 + 1.3 * sin(turn * 2 + sign) - offset);
      alpha(c, 0.62, () => {
        l(b, 24, sign * 3, 40, sign * 5, 72, sign * 5, 82, z, 92, z, 101, z + sign * 4, 109, z + sign * 3);
        l(a, 74, sign * 6, 82, z + sign * 2, 93, z + sign * 2, 99, z + sign * 5);
        stone(92, z + sign, 3, 2);
        r(h, 82, z, 6);
      });
    }
  }
  plate(body, 6, -2, 20, -2, 26, -4, 94, -4, 108, -2, 109, 3, 91, 4, 28, 4, 22, 3, 6, 3);
  l(timber[0], 8, -1, 20, -1, 25, -3, 93, -3);
  r(timber[4], 10, 2, 16);
  for (let i = 0; i < 5; i++) l(i < n ? metal[2] : timber[2], 14 + i * 3, -1, 12 + i * 3, 3);
  band(24, -4, 5, 9, metal);
  if (n >= 2) {
    band(10, -3, 4, 7, metal);
    stone(6, 0, 5, 4);
  } else stone(6, 0, 3, 3, metal);
  if (q >= 2) {
    for (let sign of [-1, 1]) {
      plate(metal[3], 2, sign * 3, 9, sign * 8, 19, sign * 5, 16, sign * 3, 10, sign * 5);
      l(metal[1], 4, sign * 4, 10, sign * 7, 19, sign * 5);
      if (full) l(h, 10, sign * 6, 21, sign * 5, 28, sign * 2);
    }
  }
  if (!full) {
    inset(34, -2, 61, 5);
    if (n >= 3) {
      band(28, -4, 4, 9, metal);
      band(96, -4, 4, 9, metal);
    }
    side((j) => {
      l(metal[2], 99, j * 3, 106, j * 5, 110, j * 5);
      if (n >= 3) {
        plate(metal[3], 99, j * 3, 109, j * (9 - offset), 120, j * (8 - offset), 111, j * 6, 108, j * 3);
        l(metal[1], 99, j * 3, 109, j * (9 - offset), 120, j * (8 - offset));
      }
      if (n >= 6) {
        l(h, 105, j * 4, 109, j * 8, 119, j * 9, 130, j * 2);
        r(metal[2], 122, j * 6, 4);
        r(h, 129, j * 2, 3);
      }
    });
    if (n >= 8) {
      l(a, 73, -4, 77, -6, 91, -6, 95, -4);
      r(h, 79, -6, 5);
    }
    if (n >= 9) {
      r(h, 84, -6, 8);
      stone(28, 0, 4, 5, mainTints[2]);
      l(h, 24, 5, 29, 7, 35, 5);
    }

    if (n >= 4) {
      // The frost jewel doubles as the mount on the last pendant.
      l(metal[1], 74, 4, 82, 7, 89, 7, 95, 4);
      stone(86, 7, 4, 3, mainTints[1]);
    }
    if (n >= 7) {
      stone(6, 0, 4, 5, mainTints[2]);
      l(metal[1], 104, -1, 112, -6, 124, -3, 128, 0, 124, 3, 111, 6, 104, 2);
    }
    const sz = n >= 6 ? 7 : n >= 3 ? 6 : 4;
    stone(xx, 0, sz + 2, sz + 1, metal);
    stone(xx, 0, sz, sz, mainTints[0]);
    if (n >= 6) outlined(c, xx - 3, -3, runeGrid.fire, runeTone.fire);
    if (n >= 7) shine(xx + 3, -4, 1, h, 0.32);
    return;
  }
  // Replace the exp channel with a double helix. Its front and back swap at the crossings.
  r(coal, 29, -3, 68, 7);
  r(d, 29, -1, 70, 3);
  for (let j = 0; j < 68; j++) {
    const theta = (j * TAU) / 28 - turn * 2,
      alpha = sin(theta),
      bend = round(2.65 * alpha);
    r(cos(theta) > 0 ? metal[1] : metal[3], j + 29, -bend);
    r(cos(theta) > 0 ? b : h, j + 29, bend);
    if (!bend) r(w, j + 29, 0);
  }
  staffCrown(v, xx, 0);
}
export function sigilCard(
  v: Forge,
  x: number,
  y: number,
  height: number,
  lean: number,
  glint: boolean,
  tone: string[],
) {
  const { r, l, plate, stone } = v;
  const w = round(height * 0.36),
    h = round(height * 0.5),
    m = lean;
  const frame = tone || gild;
  plate("#1c163e", x - w - m, y - h, x + w - m, y - h, x + w + m, y + h, x - w + m, y + h);
  const bend = (yy: number, dx: number) => x + dx + (m * yy) / h;
  for (let k = 0; k < 2; k++) {
    const top = h - 1 - k,
      d = w - 1 - k;
    l(k ? obsidian.b : frame[1], bend(-top, -d), y - top, bend(-top, d), y - top, bend(top, d), y + top);
    l(k ? obsidian.d : frame[3], bend(-top, -d), y - top, bend(top, -d), y + top, bend(top, d), y + top);
  }
  if (height > 13) {
    r(frame[0], x - w + 1 - m, y - h + 1, 3);
    r(frame[2], x + w - 2 + m, y + h - 1, 2);
    r(obsidian.w, x - m, y - h + 3);
    r(obsidian.b, x + m, y + h - 3);
  }
  stone(
    x,
    y,
    max(1, w - 3),
    max(2, h - 5),
    glint ? metalTones[4] : ["#c697ff", "#ae83ff", "#8059c6", "#583e97", "#28234f"],
  );
}
export function eventHorizon(v: Forge, x: number, y: number, rx: number) {
  const { c, p, turn, t, r, w, h, a, b, d, shine } = v;
  const radius = round(rx),
    tilt = -0.225;
  glow(c, b, x, y, radius * 3.4, radius * 1.7, 0.72);
  for (let j = 0; j < 26; j++) {
    const age = frac(((j % 2 ? 2 : 3) * t) / idleSpan + j * 0.618),
      f = age + 0.2 * age * (1 - age);
    const dx = (1 - f) * 32 + radius,
      theta = turn * 2 + j * 2.4 + f * 3;
    const xx = x + cos(theta) * dx,
      yy = y + sin(theta) * dx * 0.28 + cos(theta) * dx * tilt;
    if (age > 0.08 && age < 0.94) r(p[j % 4], xx, yy, j % 3 === 0 ? 2 : 1);
  }
  // The far arc passes behind the disk. Only the near half occludes the event horizon.
  function disk(front: boolean) {
    for (let i = 0; i < 5; i++) {
      const rad = radius * 2.5 + i,
        ry = radius * 0.32 + i * 0.65;
      for (let j = 0; j < 105; j++) {
        const theta = (front ? 0 : PI) + (j * PI) / 104,
          dx = rad * cos(theta),
          dy = ry * sin(theta);
        const hot = sin(4 * theta + turn * 4 - i * 0.4);
        const col = hot > 0.83 ? w : i < 2 ? h : i === 2 ? a : i === 3 ? b : d;
        if (i < 3 || hot > -0.35) r(col, x + dx, y + dy + tilt * dx);
      }
    }
  }
  disk(false);
  oval(c, "#110b35", x, y, radius + 2);
  for (let j = 0; j < 9; j++) {
    const u = turn + (j * TAU) / 9;
    arc(c, j % 3 === 0 ? b : a, x, y, radius + 2, u, u + 0.62, 1, radius + 1);
    arc(c, j % 2 ? h : w, x, y, radius, u, u + 0.75, 2, radius);
    arc(c, j % 3 === 0 ? d : b, x, y, radius - 1, u, u + 0.74, 1, radius - 1);
  }
  oval(c, "#080721", x, y, max(1, radius - 2));
  disk(true);
  for (const j of [-1, 1]) {
    const dx = j * round(1.78 * radius);
    shine(x + dx, y + dx * tilt + 2, j > 0 ? 2 : 1, j > 0 ? h : w, 0.42);
  }
}
function orbitDeck(v: Forge) {
  const { s, c, n, q, full, open, t, turn, r, l, band, stone, side, inset, shine, w, h, a, b, d, gold, steel } = v;
  const jolt = round((1 - open) * 6);
  if (!full) {
    if (n >= 3)
      side((dir) => {
        const y = dir * 5;
        l(b, 17, y, 30, y, 42, dir * 4, 66, dir * 4, 85, y, 103, y, 115, dir * 2);
        if (n >= DOMAIN_UNLOCK_LEVELS.slash) l(a, 81, dir * 5, 89, dir * 7, 103, dir * 6, 119, dir);
        if (n >= DOMAIN_UNLOCK_LEVELS.void) l(h, 108, dir * 7, 118, dir * 8, 127, dir * 3);
        if (n >= 7) {
          l(b, 26, y, 39, dir * 8, 52, dir * 8, 62, dir * 6, 86, dir * 6, 104, dir * 9, 121, dir * 10);
          if (dir > 0) r(a, 46, dir * 8, 6);
        }
      });
    band(20, -3, 99, 7, n >= 2 ? steel : gunmetal);
    if (n >= DOMAIN_UNLOCK_LEVELS.void) {
      arc(c, a, 118, 0, 6);
      oval(c, coal, 118, 0, 5);
      l(h, 112, 2, 126, -2);
    } else stone(117, 0, 4, 5);
    if (q >= 2) {
      arc(c, b, 118, 0, 10, 0, TAU, 1, 10);
      for (let j = 0; j < 3; j++) {
        const a0 = turn + (j * TAU) / 3;
        arc(c, j ? h : a, 118, 0, 10, a0, a0 + 0.75);
        if (n >= 8) stone(118 + cos(a0) * 11, sin(a0) * 10, 2, 2);
      }
      if (n >= 9) {
        arc(c, b, 118, 0, 14, -PI + 0.25, PI - 0.25, 1, 6);
        r(w, 128, -4, 2);
      }
      if (n >= 10) {
        side((sign) => {
          l(d, 58, sign * 6, 70, sign * 8, 92, sign * 8, 104, sign * 12, 117, sign * 10);
          l(b, 64, sign * 6, 71, sign * 7, 92, sign * 7, 104, sign * 11, 116, sign * 10);
          for (let i = 0; i < 3; i++) {
            const phase = frac((t / idleSpan) * 2 + i / 3 + (sign > 0 ? 0.17 : 0)),
              x = 67 + phase * 44;
            const y = sign * (7 + round(4 * phase ** 2 + sin(phase * TAU)));
            r(a, x - 4, y, 4);
            gloss(c, h, x, y, i === 1 ? 2 : 1);
            r(w, x, y);
          }
        });
        for (let i = 0; i < 14; i++) {
          const u = frac((t / idleSpan) * 2 + i * 0.618),
            x = 122 - 44 * (1 - u);
          r(i % 3 ? a : h, x, cos(i * 2.42) * 10 * (1 - u) + 5 * sin(turn * 2 + i));
        }
      }
    }
    if (n >= DOMAIN_UNLOCK_LEVELS.slash) {
      for (let i = 0; i < 2; i++) {
        l(i ? h : a, 99 + i * 5, 6, 105 + i * 5, -6);
        l(b, 100 + i * 5, 6, 106 + i * 5, -6);
      }
    }
    inset(34, -1, 65, 4);
    return;
  }
  // Both tips and their engraved lines close towards a point before rebounding.
  const center = 82,
    collapse = 1 - smooth((s.wake - 0.01) / 0.35),
    part = smooth((s.wake - 0.33) / 0.45);
  side((dir) => {
    const extent = (collapse * 0.94 + part) * (dir > 0 ? 46 : 56);
    const end = center + dir * extent;
    for (let i = -1; i <= 1; i += 2) {
      const span = (dir > 0 ? 43 : 47) * part;
      l(d, center, i * 4, center + dir * span * 0.76, i * 6, center + dir * span, i * 3, end, 0);
      l(b, center, i * 3, center + dir * span * 0.62, i * 5, center + dir * span, i * 2, end, 0);
      l(a, center + dir * span * 0.61, i * 3, end, 0);
      if (part > 0.55) {
        r(h, end - dir * 5, i * 1, 4);
        r(w, end - dir * 7, i * 2, 2);
      }
    }
    if (collapse > 0.03) {
      r(a, min(end, center), -1, extent + 1, 3);
      r(w, min(end, center), 0, extent + 1);
    }
    if (part > 0.6) stone(center + dir * (dir > 0 ? 38 : 46), 0, 4, 5);
  });
  if (part > 0.08) {
    const rr = 43 * part;
    for (let j = 0; j < 8; j++) {
      const u = (j * TAU) / 8 + turn,
        dx = cos(u) * rr,
        dy = sin(u) * 10 - dx * 0.09;
      if (abs(dx) < 16) continue;
      r(a, center + dx, dy);
      if (j % 2 === 0) gloss(c, h, center + dx, dy, 1);
    }
  } else shine(center, 0, 2 + round(s.flare * 5), a, 0.52);
  if (part > 0.4) {
    stone(120, 0, 5, 8, gold);
    stone(120, 0, 4, 6);
    side((sign) => {
      const y = sign * (9 - jolt);
      l(h, 124, y, 133, 0, 124, -y);
      r(a, 128, sign * 5, 2);
    });
  }
}

// 大剑使用固定宽刃。三个凹槽与实际重斩循环同步，连闪赠斩只点亮剑尖。
function greatBlade(v: Forge) {
  const { s, w, h, a, b, steel, r, l, flat, plate, band, stone, shine, side } = v;
  const swing = s.swing;
  if (!swing) return;
  const width = 9,
    wing = 13,
    tip = 132;
  band(1, -3, 29, 7, timber);
  for (let j = 0; j < 4; j++) {
    l(timber[4], 8 + j * 3, -2, 6 + j * 3, 2);
    l(steel[1], 9 + j * 3, -2, 7 + j * 3, 2);
  }
  band(0, -4, 5, 9, steel);
  band(19, -5, 5, 11, steel);
  stone(3, 0, 3, 4);
  plate(steel[4], 25, -width + 1, 36, -width, 112, -width, tip, 0, 112, width, 36, width, 25, width - 1);
  side((sign) => {
    const y = sign * width;
    flat(sign < 0 ? steel[1] : steel[2], 29, 0, 29, y, 113, y, tip, 0);
    flat(steel[3], 30, 0, 36, y - sign * 2, 101, y - sign * 2, 117, y - sign * 4, tip - 2, 0);
    l(sign < 0 ? steel[0] : steel[1], 30, y - sign, 112, y - sign, tip - 1, 0);
  });
  const { count, shine: hit, n: lit } = swing;
  for (let j = 0; j < WB.heavyEvery; j++) {
    const x = 36 + j * 25;
    plate(j < lit ? (hit ? w : a) : steel[4], x + 3, -3, x + 26, -3, x + 23, 3, x, 3);
    r(j < lit ? h : steel[2], x + 4, -2, 21);
    r(j < lit ? b : steel[3], x + 2, 2, 21);
    if (j === WB.heavyEvery - 1 && count === j && !hit) shine(x + 13, 0, 2, h, 0.42);
  }
  side((sign) => {
    const y = sign * wing;
    plate(steel[3], 19, sign * 2, 22, y, 26, y - sign, 32, sign * 5, 38, sign * 4, 35, 0);
    l(steel[1], 21, sign * 3, 23, y, 26, y - sign, 32, sign * 5);
    plate(steel[4], 25, sign * 4, 29, y, 40, y + sign, 35, y - sign * 3, 42, y - sign * 4, 33, sign * 3);
    l(steel[1], 27, sign * 6, 30, y, 40, y + sign, 33, y - sign * 3);
    l(steel[2], 28, sign * 5, 32, y - sign * 3, 41, y - sign * 4);
  });
  band(24, -5, 8, 11, steel);
  band(26, -4, 4, 9, steel);
}

// 复用太刀原有势、明镜与心境指示；满级展开时只裁切装饰，数字仅绘制一次。
function winterKatana(v: Forge) {
  const { c, s, p, n, q, open, full, w, h, a, b, d, steel, gold, r, l, plate, band, stone, shine, side } = v;
  c.save();
  if (!s.tag) {
    c.beginPath();
    c.rect(0, -14, 32, 28);
    c.rect(32, -3, 61, 13);
    c.rect(93, -4, 24, 13);
    c.rect(117, -6, 18, 16);
    c.clip();
  }
  drawKatanaLevelHud(s.core, c, 0, -2);
  c.restore();
  if (n >= 2) {
    for (let j = 0; j < 3; j++) l(n >= 13 ? gold[1] : n >= 6 ? W : a, 6 + j * 4, -1, 8 + j * 4, 2, 10 + j * 4, -1);
    if (n >= 6) for (let j = 0; j < 3; j++) r(n >= 13 ? gold[2] : h, 7 + j * 4, 0, 2);
  }
  if (n >= 3) stone(22, 0, 4, 4, p);
  if (n >= 4) {
    band(28, -4, 4, 9, n >= 9 ? gold : steel);
    r(w, 29, -2, 1, 4);
  }
  if (n >= 5)
    side((dir) => {
      const len =
        s.link.k === 6 && s.link.iai < WB.iai.cap
          ? 6 + floor((3 * s.link.iai) / WB.iai.cap)
          : round(8 + open * (q + 1));
      plate(d, 14, dir * 3, 22, dir * len, 28, dir * 5, 25, dir * 4, 20, dir * 6);
      l(n >= 13 ? gold[1] : h, 15, dir * 4, 22, dir * len, 27, dir * 5);
      if (n >= 8) {
        l(a, 8, dir * 4, 15, dir * 7, 20, dir * 7);
        r(w, 14, dir * 7, 2);
      }
      if (n >= 9) {
        l(b, 12, dir * 3, 5, dir * 5, 0, dir * 5);
        r(h, 5, dir * 5, 2);
      }
      if (n >= 12) {
        l(n >= 13 ? gold[2] : a, 20, dir * (len + 1), 28, dir * (len - 2), 32, dir * 4);
        r(w, 24, dir * len, 2);
      }
      if (full && s.link.k === 6 && s.link.iai >= WB.iai.cap) {
        const y = dir * (len + 2);
        l(a, 3, y, 13, y, 18, y - dir * 3, 22, dir * 8);
        l(h, 8, y + dir * 2, 15, y + dir, 21, y - dir * 3, 23, dir * 7);
        r(w, 9, y, 3);
        if (dir > 0) l(b, 25, 9, 37, 7, 46, 4, 62, 4);
      }
    });
  if (n >= 7) {
    for (let j = 0; j < (n >= 10 ? 8 : 4); j++) {
      const x = 34 + j * 10,
        y = x > 91 ? 2 : 3;
      l(j % 2 ? d : b, x, y, x + 3, y + 1, x + 7, y - 1);
      if (n >= 11) r(n >= 14 ? h : a, x + 2, y + 1, 3);
    }
  }
  if (n >= 14) {
    for (let j = 0; j < 7; j++) {
      const x = 36 + j * 11;
      l(h, x, 4, x + 3, 3, x + 5, 4, x + 9, 3);
    }
  }
  if (full) {
    shine(22, 0, 2, a, 0.35);
    r(w, 21, -1, 2, 2);
    if (s.tag) outlined(c, 121, -15, levelSeals[6], { w: p[0], l: p[1], m: p[2], b: p[3] });
  }
}

export const smiths = [brassRifle, prismGun, missileRack, runeStaff, orbitDeck, greatBlade, winterKatana];
