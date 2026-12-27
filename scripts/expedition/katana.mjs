import {
  I, N, W, B, L, M, D, G, A, U, V, H, C, K, fill, stamp, vec, chain, poly, place,
} from "./ink.mjs";
import {
  STROKE_STEPS, BLADE_ANGLES, BLADE_TIP, KATANA_EYES, gripAt,
} from "../../src/game/rendering/characters/KatanaSwing.ts";

// The blue coat stays anchored at the collar. The head and tied hair move separately.
const coat = [
  ".....##ovuuaahh#....",
  "....#gavuuggggu#....",
  "...#aavvuxvusaav#...",
  "...#humvxvxugvvu#...",
  "...#uubxvxvuhalm#...",
  "...#ullmvvvuaald#...",
  "....#dmxohghooh#....",
  "....#xvuxgagxvx#....",
  "...#vlvuvxxvvuul#...",
  "...#vuvuvuvvxuvv#...",
  "..#xvuxvvuxuvvvx#...",
  "...###vv##vvvx##....",
  "......##..####......",
];

// The eye is at column 10, row 8. Leave skin between the fringe and brow.
// Light falls on individual locks, not across the brow or around the crown.
const crown = [
  ".....#...###....",
  "...##d###vud##..",
  "..#xvmuxvvxvvx#.",
  "..#dxxxxvx#xxvx#",
  ".#xxvvx#x#shxx##",
  "..#xx#x#xxas#x#.",
];
const face = [
  ".#xxx#x#asass##.",
  "..#xsa#hshohs#..",
  ".##xha#sswk#s#..",
  ".#x#gx#hassss#..",
  "##.#xx#haash#...",
  "...###ohhhas#...",
];
const focused = [
  ".#xxx#x#xhass##.",
  "..#xsa#hsx#hs#..",
  ".##xha#aswk#o#..",
  ".#x#gx#hassss#..",
  "##.#xx#haash#...",
  "...###ohhass#...",
];

// Fixed knot. Each profile specifies the loose end's reach, fall and crest.
// The short lock underneath trails the main lock instead of following the coat.
const tails = [
  [7, 7, 1], [8, 6, 1], [9, 5, 1], [9, 4, 2], [10, 3, 2],
  [11, 2, 2], [12, 1, 2], [13, 0, 1], [14, -2, 1], [14, -3, 0],
];
function tiedHair(c, phase) {
  const [length, drop, lift] = tails[phase];
  const tip = -length;
  const mid = Math.round(tip * 0.5);
  const bend = Math.round(drop * 0.27) - lift;
  poly(c, I, [0, -1, mid, bend - 2, tip + 2, drop - 3, tip - 1, drop + 1,
    tip + 3, drop, mid - 2, bend + 4, mid + 1, bend + 2, 0, 2]);
  chain(c, I, [-1, 0, mid, bend, tip + 3, drop - 2, tip, drop], 3);
  chain(c, N, [-1, 0, mid, bend, tip + 3, drop - 2, tip, drop], 1);
  chain(c, V, [-1, 0, mid, bend - 1, tip + 2, drop - 2]);
  vec(c, D, -2, -1, mid, bend - 1);
  fill(c, U, mid, bend - 1);
  chain(c, I, [-2, 0, mid + 1, bend + 2, mid - 2, drop + 1], 2);
  chain(c, V, [-2, 0, mid + 1, bend + 2, mid - 1, drop]);
}

function head(c, x, y, tail, intent) {
  place(c, x - 2, y + 16, false, () => {
    place(c, -7, -18, false, () => tiedHair(c, tail));
    stamp(c, -8, -24, crown);
    stamp(c, -8, -18, intent ? focused : face);
    if (intent) {
      stamp(c, 2, -21, ["#xvvx#", "s#xx##", "as#x#.", "ss##.."]);
      fill(c, D, -4, -22, 2);
    }
    fill(c, H, -7, -18, 2, 2);
    fill(c, G, -7, -18);
    fill(c, A, -6, -17);
  });
}

const baseHair = [1, 2, 1, 0, 4, 6, 5, 3, 1, 4, 8, 3, 6, 9, 5, 4];

export function roninBase(c, frame, lean, top) {
  stamp(c, -12, -12, coat);
  const [x, y] = KATANA_EYES[frame];
  head(c, x - lean, y - top, baseHair[frame], frame >= 4);
}

// Camera-facing wrap, profile, then the back panel. The gold lapel travels
// around the ribcage while the same head keeps sight of the target.
const jackets = [
  [
    "...##ovvvaah##..",
    "..#gaavvoogugg#.",
    ".#auuvagxgvvua#.",
    ".#uuvvxgavvuvv#.",
    "..#vvvxvuuuvv#..",
    "..#xvvvuxxuvx#..",
    "...#dhhhhhhd#...",
  ],
  [
    "....##vvaaah#...",
    "..##uuvuuuga##..",
    ".#gauvuvxgaavv#.",
    ".#uvvuuxgauvvu#.",
    "..#vvvugvuvvx#..",
    "...#xvvvuxvv#...",
    "...#dhhhhhhd#...",
  ],
  [
    "....##ovuuaah#..",
    "...#gavuuggggu#.",
    "..#aavvuxvusaav#",
    "..#humvxvxugvvu#",
    "..#uubxvxvuhalm#",
    "..#ullmvvvuaald#",
    "...#dmxohghooh#.",
  ],
  [
    "....##xxvuuh#...",
    "..##uvvuuugaa#..",
    ".#vvuvxxvvuggu#.",
    ".#vuvxvlxvvuud#.",
    "..#vvxvdxvvvd#..",
    "..#xvvxxxvvvx#..",
    "...#dhhhhhhd#...",
  ],
  [
    "...##xvvuuah#...",
    "..#vuuvuvvxga##.",
    ".#uvvuxlgmxvuu#.",
    ".#uvxxmgwgdxuv#.",
    "..#vvvxdgdxvv#..",
    "..#xxvuvvvuvx#..",
    "...#dhhhhhhd#...",
  ],
];

// Each pose owns two shoulders, an authored elbow, and a counterbalancing arm.
// The hips start unwinding before the shoulders. Rotate the garment itself
// instead of tilting or translating a still character.
const shoulders = [0, -1, -1, -2, -2, -1, 0, 1, 2, 2, 2, 2, 2, 2, 1, 1, 1, 0, 0, 0];
const hips =      [0, -1, -2, -2, -1,  0, 1, 2, 2, 2, 2, 2, 2, 1, 1, 1, 0, 0, 0, 0];
const elbow = [
  [2,-6], [0,-5], [-4,-5], [-7,-6], [-8,-7], [-1,-7],
  [4,-7], [7,-9], [8,-8], [7,-6], [6,-5], [5,-4],
  [4,-4], [3,-4], [2,-4], [1,-4], [0,-4], [0,-5], [1,-5], [2,-6],
];
const counter = [
  [-4,-6], [-2,-6], [2,-6], [5,-7], [6,-8], [5,-8],
  [0,-7], [-5,-6], [-9,-7], [-12,-9], [-13,-10], [-12,-11],
  [-10,-8], [-9,-7], [-8,-7], [-7,-6], [-6,-6], [-5,-6], [-4,-6], [-4,-6],
];

function sleeve(c, sx, sy, ex, ey, x, y, near) {
  const joints = [sx, sy, ex, ey, x, y];
  chain(c, I, joints, near ? 5 : 4);
  chain(c, near ? V : N, joints, near ? 3 : 2);
  vec(c, near ? U : V, sx, sy - 1, ex, ey - 1, 2);
  vec(c, near ? M : D, ex, ey, x, y, 2);
  vec(c, near ? B : L, ex, ey - 1, x, y - 1);
  fill(c, near ? A : H, x - 1, y - 1, 3, 3);
  fill(c, near ? G : A, x, y - 1, 2);
}

export function swingBody(c, frame) {
  const i = frame % STROKE_STEPS;
  if (i === 0 || i === STROKE_STEPS - 1) {
    roninBase(c, 0, 0, 0);
    scabbard(c, 0, 0);
    return;
  }
  const cross = frame >= STROKE_STEPS * 3;
  const turn = (cross ? -1 : 1) * shoulders[i];
  const hip = (cross ? -1 : 1) * hips[i];
  const shift = i >= 6 && i <= 12 ? 1 : 0;
  const sink = i >= 3 && i <= 6 || i >= 10 && i <= 14 ? 1 : 0;
  const eye = i >= 4 && i < 14 ? 3 : 2;
  const nod = i >= 4 && i <= 6 || i >= 11 && i <= 14 ? 1 : 0;
  const tail = [1, 1, 1, 2, 2, 1, 1, 2, 4, 6, 7, 7, 6, 5, 4, 4, 3, 2, 1, 1][i];
  const { x, y } = gripAt(frame);
  const [offX, offY] = counter[i];
  const rearX = cross ? Math.max(-10, offX - 1) : offX;
  const rearY = offY + (cross ? 2 : 0);
  const back = i >= 7 ? -3 : 3;
  sleeve(c, back, -9 + sink, Math.round((back + rearX) / 2), rearY + 1, rearX, rearY, false);

  // Plant, rotate the belt and scabbard mouth, then reveal the opposite shoulder.
  stamp(c, -12, -6, coat.slice(6));
  vec(c, I, eye - 3, nod - 14, shift, -10 + sink, 5);
  vec(c, H, eye - 3, nod - 14, shift, -10 + sink, 3);
  stamp(c, shift - 8, -12 + sink, jackets[turn + 2]);
  fill(c, H, -4, -6, 9, 2);
  fill(c, A, -hip, -6, 3);
  fill(c, G, 1 - hip, -6);
  scabbard(c, -Math.sign(hip), -Math.abs(hip));
  head(c, eye, nod - 16, tail, i >= 2 && i < 17);

  const [ex, ey] = cross && i === 5 ? [2, -6] : elbow[i];
  const shoulder = shift + Math.round(1.5 * shoulders[i]);
  const lift = Math.round((y + 7) * 0.35);
  sleeve(c, shoulder, -9 + sink, ex, ey + lift, x, y, true);
  fill(c, U, shoulder - 2, -11 + sink, 3, 2);
  fill(c, turn > 0 ? L : A, shoulder - 2, -11 + sink, 2);
}

export function scabbard(c, hip, sway) {
  const tail = hip - 14, y = 3 + sway;
  vec(c, I, tail, y, hip + 2, -5, 3);
  vec(c, V, tail, y, hip + 1, -5);
  fill(c, H, tail, y, 2);
  fill(c, A, tail, y);
  fill(c, A, hip - 7, Math.round((y - 5) / 2));
}

// A single rigid tachi, measured from the grip. The spine leaves the collar
// tangent to the handle. A shallow sweep runs the full length of the steel.
const { forward: reach, rise } = BLADE_TIP;
const chordOffset = Math.atan2(rise, reach);
const bevel = 3.5;

function section(u) {
  const t = (u - 4) / (reach - 4);
  const taper = Math.max(0, Math.min(1, (reach - u) / bevel));
  const spine = -0.95 - (rise - 0.95) * t * t;
  return { spine, edge: spine + (2.12 - 0.42 * t) * taper };
}

function steel(u, v) {
  const { spine, edge } = section(u);
  if (v < spine - 0.72 || v > edge + 0.72) return;
  if (v < spine || v > edge || u > reach) return I;
  if (edge - v < 0.93) return u > 11 && u < 13 ? W : B;
  if (v - spine < 0.5) return D;
  if (u > reach - bevel) return L;
  if (u + v * 0.7 > 11 && u + v * 0.7 < 13) return C;
  return u < 8 || u > 16 ? M : K;
}

function material(u, v, hiltOnly) {
  const h = Math.abs(v);
  // Gilt rim, recessed centre, flared ends and a brass blade collar.
  if (Math.abs(u - 2.6) <= 1.6 && h <= 3.65) {
    if (h > 2.9 || Math.abs(u - 2.6) > 1.08) return I;
    if (h > 2.1) return v < 0 ? B : A;
    if (u < 2.5) return H;
    return h < 0.65 ? A : G;
  }
  if (!hiltOnly && u > 3.4 && u <= reach + 0.35) {
    if (u < 5.6 && h < 1.8) return h > 1.3 ? H : v < 0 ? A : G;
    return steel(u, v);
  }
  if (u < -7.5 || u > 1 || h > 1.72) return;
  if (u < -6.85 || h > 1.08) return I;
  if (u < -5.85) return v < 0 ? G : A;
  if (u > -1.35) return v < -0.22 ? G : A;
  // The two diamond-shaped gaps in the dark indigo wrap show the silk below.
  const diamond = Math.min(Math.abs(u + 4.8), Math.abs(u + 2.6)) + h;
  return diamond < 0.86 ? B : v < -0.35 ? U : V;
}

export function sword(c, index, hiltOnly) {
  const angle = index * 2 * Math.PI / BLADE_ANGLES + chordOffset;
  const co = Math.cos(angle), si = Math.sin(angle);
  // Sample the whole weapon in its own coordinates, including the guard.
  // A single inverse transform avoids rounding the two ends or the bend separately.
  const r = hiltOnly ? 8 : Math.ceil(Math.hypot(reach, rise)) + 1;
  for (let y = -r; y <= r; ++y) for (let x = -r; x <= r; ++x) {
    const color = material(co * x + si * y, co * y - si * x, hiltOnly);
    if (color) fill(c, color, x, y);
  }
  if (hiltOnly) return;
  // A short one-sided bevel tapers into the end of the spine.
  for (let d = bevel; d >= 0; d -= 0.5) {
    const u = reach - d;
    const { spine, edge } = section(u);
    const v = (spine + edge) / 2;
    fill(c, d === 0 ? W : B, co * u - si * v, si * u + co * v);
  }
}
