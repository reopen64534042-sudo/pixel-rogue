import { TAU, clamp, smooth, frac, W, vec, oval, arc, alpha, glow } from "./pixels";
import {
  type Signal,
  type Rifle,
  type Beam,
  type Rack,
  type Staff,
  type Deck,
  type Sword,
  type Iai,
  elementIds,
} from "./resources";
import { type Forge, coal, gild, gunmetal } from "./forge";
import { eventHorizon, sigilCard } from "./weapons";
import { rune, runeTone } from "./counters";
import { mainTints } from "./growth";
import { MISSILE } from "../../data/missile";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";

const { round, floor, max, min, PI, sin, cos, abs } = Math;

// Combat signals belong to the mechanism, never to XP. Restrict even glows and
// fragments to the sprite, mask out every unspent rail and the katana status text.
const guardedTracks: ([number, number, number, number] | null)[] = [
  [36, -1, 71, 4],
  [40, -1, 65, 4],
  [37, -2, 60, 5],
  [34, -2, 61, 5],
  [34, -1, 65, 4],
  null,
  [32, -3, 101, 6],
];
const fluxIce = ["#ffffff", "#cafaff", "#46efff", "#1c9aec", "#174281"];
const fluxViolet = ["#ffffff", "#f2dcff", "#ba88ff", "#6655e8", "#3b2c96"];
export function weaponSignal(v: Forge, s: Signal) {
  const { c, full } = v;
  c.save();
  c.beginPath();
  c.rect(-4, -20, 144, 40);
  const track = guardedTracks[s.k];
  if (!full && track) c.rect(...track);
  if (s.k === 6) c.rect(32, -18, 103, 14);
  c.clip("evenodd");
  switch (s.k) {
    case 0:
      rifleSignal(v, s);
      break;
    case 1:
      prismSignal(v, s);
      break;
    case 2:
      rackSignal(v, s);
      break;
    case 3:
      if (s.attuned) staffSignal(v, s);
      break;
    case 4:
      deckSignal(v, s);
      break;
    case 5:
      swordSignal(v, s);
      break;
    case 6:
      iaiSignal(v, s);
      break;
  }
  c.restore();
}
function rifleSignal(v: Forge, s: Rifle) {
  const { r, l, c, w, h, a, b, d, steel, box, plate, stone, side, shine, full } = v;
  const fire = s.special && s.shotAge < 0.185,
    force = s.surge,
    extra = s.loaded || s.extraBurst;
  const bright = force ? fluxViolet : extra ? fluxIce : v.p;
  const [, hot, light, shade, deep] = bright;
  const pending = s.ready || s.loaded,
    shove = s.fx ? round(2 * (1 - smooth(s.shotAge / 0.16))) : 0;
  // Three slanted brass cases feed the breech. The fourth, the live shot, is the bolt.
  plate(steel[4], 36, 5, 55, 5, 51, 15, 33, 15, 36, 9);
  l(steel[1], 36, 6, 54, 6);
  l(steel[2], 34, 14, 51, 14, 54, 7);
  for (let j = 0; j < 3; j++) {
    const x = j * 5 + 36,
      on = s.count > j || s.burst;
    const y = on && j === s.count - 1 && s.fx ? round(3 * (1 - smooth(s.progressAge / 0.12))) : 0;
    l(s.burst ? hot : on ? b : steel[3], x + 1, 8 + y, x - 1, 13 + y, x + 2, 13 + y, x + 4, 8 + y);
    l(s.burst ? w : on ? a : steel[2], x + 2, 7 + y, x, 12 + y, x + 2, 12 + y, x + 3, 7 + y);
    r(on ? w : steel[2], x + 2, 7 + y, 2);
    r(on ? h : steel[2], x, 11 + y, 3);
  }
  r(pending ? hot : steel[3], 34, 15, 17);
  if (s.boost >= 0)
    for (let j = 0; j < 3; j++) {
      const on = j < s.boost || s.surge;
      box(10 + j * 4, -4 + j, 4, 4, on ? fluxViolet[2] : steel[4]);
      if (on) r(W, 11 + j * 4, -3 + j);
    }
  // The independent dodge round lives in a cyan chamber on the stock.
  if (extra) {
    plate(deep, 2, -2, 12, -2, 17, 1, 12, 4, 2, 4);
    r(light, 3, -1, 9, 4);
    r(hot, 3, -1, 10);
    r(W, 5, -1, 4);
    l(hot, 12, -1, 15, 1, 12, 2);
  }
  if (pending || fire) {
    stone(28, 1, 6, 6, bright);
    shine(28, 1, s.fx && fire ? 4 : 2, light, 0.52);
    l(light, 107, 3, 111, 5, 126, 5, 131, 2);
    l(hot, 108, -3, 114, -5, 127, -5, 130, -3);
    if (full) {
      l(light, 58, 1, 99, 1, 103, 0, 99, -1, 69, -1);
      r(hot, 67, 0, 34);
      if (pending) {
        r(w, 93, -1, 6);
        r(w, 75, 1, 8);
      }
    }
    if (pending) {
      side((j) => {
        l(light, 113, j * 7, 123, j * 8, 132, j * 3);
        r(hot, 122, j * 8, 5);
      });
      box(130, -3, 5, 8, shade);
      r(hot, 131, -2, 2, 6);
      r(W, 132, 0, 2, 2);
    }
  }
  if (!s.fx) return;
  if (s.shotAge < 0.115) {
    const pulse = 1 - s.shotAge / 0.115;
    const x = 131 - shove;
    r(steel[1], x, -3, 3, 8);
    r(steel[4], x + 1, -2, 2, 6);
    const y = round((fire ? 13 : 4) * pulse) + 1;
    glow(c, light, 132, 0, fire ? 22 : 10, fire ? 16 : 7, pulse * 0.76);
    side((j) => {
      l(light, x - 6, j * 4, 135, j * 2, 138, j * y, 134, j * 5, 133, j * 2);
      if (fire) l(hot, x - 14, j * 11, 129, j * 5, 134, j * 4, 137, j * (y - 1));
    });
    v.flame(x + 2, 1, 1, 10, bright, 3);
    shine(134, 1, fire ? 4 : 2, hot, 0.45);
  }
  if (fire && s.shotAge < 0.17) {
    const u = s.shotAge / 0.17,
      z = round(37 + 89 * u);
    l(hot, z - 19, 5, z, 5, z + 5, 3);
    r(w, z - 6, 4, 5);
    if (force) {
      side((j) => l(fluxViolet[2], 80, j * 13, 98, j * 13, 111, j * 8, 127, j * 8));
    }
  }
  if (s.special && s.shotAge < 0.3) {
    const u = s.shotAge / 0.3,
      x = round(29 - 24 * u),
      y = -6 - round(11 * sin(PI * u * 0.88));
    const dx = round(cos(u * 8) * 4),
      dy = round(sin(u * 8) * 4);
    vec(c, d, x, y, x + dx, y + dy, 3);
    vec(c, a, x, y, x + dx, y + dy, 2);
    r(w, x, y, 2);
    r(h, x + dx, y + dy, 2);
  }
}
function prismSignal(v: Forge, s: Beam) {
  const { c, full, q, r, l, side, shine, stone, t } = v;
  const flow = s.charging ? fluxViolet : fluxIce,
    [w, h, a, b, d] = flow;
  const x = q >= 2 ? 20 : 21,
    y = 0,
    front = full ? 111 : q >= 2 ? 115 : 119;
  const radius = q >= 2 ? 8 : 6,
    height = round(2 * radius * s.laser);
  // A cutaway crystal visibly drains from the top. Even without colour the moving
  // refraction line, facets and the position of the fins show how much is left.
  stone(x, y, radius - 1, radius, gunmetal);
  for (let j = -radius + 1; j < radius; j++) {
    const width = max(1, round((radius - abs(j)) * 0.79));
    const active = j >= radius - height;
    r(active ? b : "#121e3c", x - width, j, width * 2 + 1);
    if (active) {
      r(a, x - width, j, width + 1);
      r(h, x - width, j, 1);
      if (j === radius - height || j === radius - height + 1) r(w, x - width, j, 2 * width + 1);
    }
  }
  side((sign) => {
    l(h, x, y + radius * sign, x + radius - 1, 0);
    l(a, x, y + radius * sign, x - radius + 1, 0);
  });
  if (!s.idle) {
    glow(c, a, x, 0, 15, 14, 0.16 + s.laser * 0.36);
    const t0 = s.fx ? (s.charging ? 1 - s.laser : frac(t * 2.5)) : 0.48;
    for (let i = 0; i < 3; i++) {
      const u = frac(t0 + i / 3),
        pos = round(33 + u * (front - 34)),
        dir = s.charging ? -1 : 1;
      const yy = full ? 2 : 5;
      side((sign) => {
        const z = sign * yy;
        l(b, pos - 7 * dir, z + sign, pos, z + sign, pos + 2 * dir, z);
        r(a, pos - (dir > 0 ? 6 : 0), z, 7);
        r(w, pos - 1, z, 3);
      });
    }
    if (full) {
      r(d, 41, -1, 64, 3);
      r(b, 41, 0, 64);
      for (let j = 0; j < 5; j++) {
        const u = frac(t0 + j / 5),
          xx = 42 + round(61 * u);
        l(a, xx - 4, -1, xx, 0, xx + 4, 1);
        r(h, xx - 1, 0, 3);
      }
    }
  }
  if (s.charging) {
    stone(front, 0, q >= 2 ? 5 : 3, q >= 3 ? 8 : 4, flow);
    side((sign) => {
      l(b, 132, sign * 5, 119, sign * 9, 101, sign * 7, 93, sign * 4);
      l(h, 128, sign * 5, 119, sign * 8, 112, sign * 7);
      l(h, x - 6, sign * 11, x + 2, sign * 12, x + 9, sign * 6);
    });
    glow(c, a, front, 0, 20, 13, 0.41);
    shine(x, 0, 3, h, 0.46);
  } else if (!s.idle) {
    for (const j of s.triple ? [-1, 0, 1] : [0]) {
      const yy = j * 5,
        xx = j ? 131 : 128;
      l(a, front + 3, 0, xx, yy, 139, yy);
      r(h, xx, yy - 1, 140 - xx, 3);
      r(w, xx + 1, yy, 139 - xx);
      shine(xx, yy, j ? 2 : 3, a, 0.5);
    }
    shine(front, 0, s.laser > 0.9 ? 4 : 2, w, 0.26);
    if (s.fx)
      side((j) => {
        const p = frac(t * 4);
        r(h, 130 + round(p * 8), j * (7 + round(4 * p)), 2);
      });
  } else {
    // Idle has a full crystal and dark, capped emitters.
    for (const j of s.triple ? [-1, 0, 1] : [0]) stone(j ? 131 : 127, j * 5, 2, 2, gunmetal);
  }
}
function rackSignal(v: Forge, s: Rack) {
  const { c, n, full, r, l, box, steel, plate, flat, shine, flame } = v;
  const tone = s.ion ? fluxIce : v.p,
    [w, h, a, b, d] = tone;
  const flash = s.flash,
    hot = s.local < 0.13,
    thrust = s.fx ? clamp(1 - s.local / 0.22) : 0;
  // The three exhaust ports are also the volley tell. The third ignition clears
  // all three together. A single tube has three small circular studs instead.
  for (let j = 0; j < 3; j++) {
    const on = j < s.cycle || flash;
    const x = n >= 6 ? (j === 1 ? 11 : 14) : 6,
      y = (j - 1) * (n >= 10 ? 9 : n >= 6 ? 7 : 4);
    const firing = on && hot && (flash || j === s.cycle - 1);
    if (n >= 6) {
      r(coal, x, y - 2, 5, 5);
      r(on ? b : steel[3], x, y - 2, 4, 5);
      r(on ? h : steel[2], x, y - 1, 3, 3);
      r(on ? w : steel[1], x, y, 3);
      r(on ? a : steel[4], x + 5, y - 2, 3, 5);
      r(on ? h : steel[2], x + 5, y - 2, 3);
      r(on ? a : steel[3], x + 9, y - 1, 4, 3);
      r(on ? h : steel[2], x + 9, y - 1, 4);
    } else {
      box(3, y - 2, 11, 5, on ? b : steel[4]);
      r(on ? a : steel[2], 5, y - 1, 7, 3);
      r(on ? w : steel[1], 5, y - 1, 6);
    }
    if (firing && s.fx) {
      const len = round((flash ? 17 : 12) * (0.3 + 0.7 * thrust));
      glow(c, a, x - 2, y, 13, 9, 0.77);
      flame(x, y, -1, len, tone, 4 * j);
      r(h, x - 3, y - 1, 6, 3);
      r(w, x - 5, y, 6);
      r(a, x - 9, y + (j === 1 ? -3 : 3), 3);
    } else if (on && n >= 6) glow(c, a, x, y, 7, 5, 0.32);
  }
  if (full) {
    const x = 34 + round(63 * s.loaded);
    r(d, 35, -1, 65, 3);
    r(b, 35, 0, 65);
    for (let j = 0; j < 6; j++) {
      const xx = 40 + j * 10,
        lit = xx <= x + 4;
      r(lit ? a : steel[3], xx, -2, 6);
      r(lit ? b : steel[4], xx, 2, 6);
      if (lit) r(h, xx, -2, 3);
    }
    r(a, max(35, x - 8), -1, min(10, x - 32), 3);
    r(w, x, 0, 3);
  }
  // The second projectile remains seated until its own release, then both racks
  // feed from the same reload. Never imply a second cycle or extra XP.
  for (const slot of s.twin ? [0, 1] : [0]) {
    const y = s.twin ? (slot ? 5 : -5) : 0;
    const delay = slot * MISSILE.twinDelay,
      age = s.local - delay;
    const waiting = age < 0,
      depart = !waiting && age < 0.075 && s.fx;
    const fillAmt = waiting ? 1 : smooth((s.loaded - 0.12) / 0.81);
    const z = depart ? round((17 * age) / 0.075) : round(-18 * (1 - fillAmt));
    const x = 115 + z;
    box(114, y - 4, 19, 9, "#16233b");
    r(steel[2], 116, y - 3, 15);
    r(steel[3], 116, y + 3, 15);
    for (let i = 0; i < 4; i++) r(steel[3], 118 + 3 * i, y - 1, 1, 3);
    c.save();
    c.beginPath();
    c.rect(116, y - 3, 24, 7);
    c.clip();
    if (fillAmt > 0.02 || depart) {
      plate(steel[2], x, y - 3, x + 12, y - 3, x + 19, y, x + 12, y + 3, x, y + 3);
      r(steel[0], x + 1, y - 2, 11);
      r(steel[4], x + 1, y + 2, 11);
      flat(waiting || depart ? a : "#ed603f", x + 11, y - 3, x + 19, y, x + 11, y + 3);
      r(w, x + 12, y - 1, 3);
      r(d, x + 10, y - 2, 1, 5);
      r(h, x + 6, y - 2, 2, 5);
    }
    if (depart) {
      flame(x, y, -1, 10, tone, slot);
      r(h, 116, y, 5);
    }
    c.restore();
    if (age >= 0 && age < 0.13 && s.fx) {
      glow(c, a, 131, y, 17, 10, 0.66 * (1 - age / 0.13));
      shine(130, y, 3, h, 0.42);
      l(h, 121, y - 2, 130, y - 2, 138, y - 5);
      r(w, 132, y, 7);
    }
    if (s.loaded > 0.88) r(h, 112, y - 2, 2, 5);
  }
  // Side magazine in pearl white. Banked shots have a separate colour and silhouette.
  if (s.recovery) {
    for (let i = 0; i < MISSILE.ammoCap; i++) {
      const x = 47 + i * 12;
      box(x, 8, 12, 6, steel[4]);
      r(steel[2], x + 1, 12, 9);
      if (i < s.ammo) {
        r("#9fbfdd", x + 2, 9, 7, 3);
        r(W, x + 2, 9, 7);
        r(h, x + 9, 10, 2);
        if (s.fx && s.refill >= 0 && s.refill < 0.12 && i === s.ammo - 1) shine(x + 6, 10, 3, W, 0.54);
      } else if (s.fx && s.local < 0.35 && i < s.reserve) {
        const dt = s.local - (MISSILE.microCount + s.reserve - i) * MISSILE.microDelay;
        if (dt >= 0 && dt < 0.12) {
          const xx = x + round((22 * dt) / 0.12);
          r(W, xx, 12 + round((4 * dt) / 0.12), 8);
        }
      }
    }
  }
  if (flash) {
    l(a, 36, 5, 49, 7, 78, 7, 93, 5);
    r(h, 78, 7, 18);
    if (s.ion) {
      l(w, 91, -8, 102, -12, 99, -7, 115, -11, 123, -10, 138, -13);
      l(a, 79, 8, 101, 13, 114, 10, 113, 15, 129, 11);
      shine(103, 10, 3, h, 0.4);
    } else if (s.swarm && s.fx) {
      for (let j = 0; j < 3; j++) {
        const u = clamp((s.local - 0.025 * j) / 0.12),
          x = 93 + round(u * 39),
          y = -11 - round((j + 1) * 2 * u);
        if (u > 0) {
          r(a, x - 6, y, 7);
          r(w, x - 1, y, 4);
          r(h, x + 3, y + 1);
        }
      }
    }
  }
}

// A staff keeps the silhouette of its selected school. The crown's inner seal
// belongs to the current spell. A failed wind-up never lights another pendant.
function staffSignal(v: Forge, s: Staff) {
  const { c, full, r, l, flat, plate, stone, side, shine, steel, turn } = v;
  const pulse = s.fx && s.castAge < 0.27,
    burst = pulse && s.lastStrong;
  const id = pulse ? s.lastElement : s.elem,
    school = elementIds.indexOf(id);
  const tint = mainTints[school],
    [w, h, a, b, d] = tint,
    x = full ? 112 : 116;
  const charge = s.casting ? s.castProgress : 0;
  const u = clamp(s.castAge / 0.27),
    spacing = full ? 17 : 16;
  for (let j = 0; j < 4; j++) {
    const px = (full ? 36 : 38) + spacing * j,
      py = full ? 0 : 10;
    const done = j < s.casts,
      on = j === s.casts,
      slot = s.beats[j],
      t = runeTone[slot];
    const edge = done ? t.l : on && !s.retrying ? t.m : steel[2];
    if (!full) {
      l(coal, px - 2, 4, px - 2, 9, px + 2, 9, px + 2, 4);
      l(edge, px, 4, px, 8);
      r(edge, px - 2, 5, 5);
    }
    plate("#101532", px - 6, py, px - 3, py - 5, px + 3, py - 5, px + 6, py, px + 3, py + 5, px - 3, py + 5);
    side((j) => {
      l(edge, px - 5, py + j, px - 3, py + j * 5, px + 3, py + j * 5, px + 5, py + j);
      if (done) r(w, px - 2, py + j * 5, 4);
    });
    rune(c, px, py, slot, done, on, charge);
    if (on) {
      const hue = s.retrying ? "#f09784" : t.l;
      l(hue, px - 2, py + 7, px, py + 6, px + 2, py + 7);
      if (s.retrying) l(hue, px - 3, py + 1, px + 3, py - 2);
      else if (charge > 0) {
        const yy = round(5 * (1 - charge));
        r(t.w, px - 5, py + yy, 2);
        r(t.w, px + 4, py + yy, 2);
      }
    }
    if (pulse && (s.casts + 3) % 4 === j) {
      const z = round(px + (x - px) * smooth(u));
      const y = round(py * (1 - u) - 6 * sin(PI * u));
      if (full || y > 3) shine(z, y, 2, h, 0.38);
    }
  }
  const core = s.retrying ? gunmetal : tint;
  stone(x, 0, full ? 7 : 5, full ? 8 : 6, core);
  oval(c, s.retrying ? steel[4] : d, x, 0, 4);
  rune(c, x, 0, id, !s.retrying);
  if (s.retrying) {
    if (s.fx)
      for (let j = 0; j < 5; j++) {
        const u = clamp(s.breakAge / 0.25);
        r(steel[1], x - 8 + j * 4, u * (7 + j * 2), 2);
      }
    return;
  }
  glow(c, a, x, 0, 16, 15, 0.12 + 0.33 * charge);
  if (charge > 0) {
    for (let j = 0; j < 4; j++) {
      const phi = (j * TAU) / 4 + turn,
        rad = 8 + round((1 - charge) * 7);
      arc(c, a, x, 0, rad, phi, phi + charge * 1.23, 1, rad);
      r(w, x + cos(phi) * rad, sin(phi) * rad);
    }
  }
  if (!pulse) return;
  const strong = burst ? 1.33 : 1,
    amount = sin(PI * u),
    dx = round(10 + 10 * amount * strong);
  alpha(c, clamp(1.6 - u * 1.6), () => {
    glow(c, a, x, 0, 26, 19, burst ? 0.74 : 0.5);
    if (id === "fire") {
      for (let j = -2; j <= 2; j++) {
        const y = round(j * 4.2 * strong),
          len = dx + round(sin(9 * j + u * 7) * 4);
        flat(j % 2 ? a : b, x + 4, y - 4, x + len, y - 3 - j * 2, x + len - 6, y, x + len + 2, y + 3, x + 4, y + 4);
        l(h, x + 4, y, x + len - 3, y - 1, x + len, y - 2 - j * 2);
        r(w, x + len - 6, y, 3);
      }
    } else if (id === "frost") {
      for (let j = -2; j <= 2; j++) {
        const theta = j * 0.71,
          xx = x + round(cos(theta) * dx),
          yy = round(sin(theta) * min(dx, 18));
        flat(b, x + 2, -3, xx - 2, yy - 2, xx, yy, xx - 2, yy + 2, x + 1, 4);
        l(h, x + 4, 1, xx, yy, xx - 3, yy);
        l(w, xx, yy, xx - 2, yy + (yy < 0 ? 3 : -3));
        r(w, xx + 2, yy, 2);
      }
    } else {
      side((j) => {
        const y = round(j * (7 + 7 * amount));
        l(
          a,
          x - 23,
          y,
          x - 12,
          y - j * 5,
          x - 15,
          y,
          x - 2,
          y - j * 6,
          x + 5,
          j * 4,
          x + 17,
          y,
          x + 15,
          y - j * 6,
          x + dx + 3,
          y - j * 2,
        );
        l(h, x + 4, 0, x + 15, y - j, x + 13, y - j * 6, x + dx + 4, y - j * 3);
        r(w, x + 15, y - 1, 3);
      });
    }
    if (burst) {
      side((j) => {
        l(h, 31, j * 4, 60, j * 8, 98, j * 6, 104, j * 3);
        r(w, 72, j * 7, 15);
      });
    }
    shine(x + 6, 0, burst ? 5 : 3, h, 0.4);
  });
}
function deckSignal(v: Forge, s: Deck) {
  const { c, n, full, r, l, stone, shine, side, w, h, a, b, d, steel, turn } = v;
  const center = full ? 82 : 118,
    spread = full ? 12 : 10,
    converge = s.merging ? smooth(s.collapse) : 0;
  const hole = s.hole,
    scale = full ? 11 : 6;
  // The dormant device has a solid iris. The tilted disk and empty centre only
  // appear on birth, and are allowed to coexist with the next set of cards.
  if (hole) {
    const rise = s.fx ? smooth(s.holeAge / 0.19) : 1;
    const settle = s.fx ? smooth((1 - s.holeProgress) * 6) : 1;
    eventHorizon(v, center, 0, round(3 + (scale - 3) * rise * settle));
    if (s.fx && s.holeAge < 0.26) {
      const u = s.holeAge / 0.26;
      alpha(c, 1 - u, () => {
        arc(c, h, center, 0, 12 + round(16 * u), 0, TAU, 1, 8 + round(9 * u));
      });
    }
  } else {
    const reach = round((full ? 13 : 8) * (1 - 0.37 * converge));
    if (full) oval(c, "#100e2c", center, 0, reach, reach - 2);
    for (let j = 0; j < 3; j++) {
      const ph = turn * 0.8 + (TAU * j) / 3;
      const bright = j < s.fields;
      arc(c, bright ? h : b, center, 0, reach, ph, ph + 1.55, 1, reach - 1);
      if (full) {
        arc(c, bright ? a : d, center, 0, reach - 3, ph + 0.2, ph + 1.5, 1, reach - 4);
        const x = center + round(cos(ph) * reach),
          y = round(sin(ph) * (reach - 1));
        stone(x, y, 2, 2, bright ? v.p : steel);
      }
    }
    const seed = full ? 5 : n >= 4 ? 4 : 3;
    stone(center, 0, seed, seed + 1, s.fields ? v.p : steel);
    if (s.fields) shine(center, 0, s.merging ? 4 : 2, a, 0.38);
    if (s.merging) {
      const rad = round(8 + 24 * (1 - converge));
      for (let j = 0; j < 12; j++) {
        const phi = j * 2.4 + converge * 3;
        const dx = round(cos(phi) * rad),
          dy = round(sin(phi) * rad * 0.46);
        l(j % 2 ? a : h, center + dx, dy, center + dx * 0.71, dy * 0.71);
      }
    }
  }
  const stack = [0, 1, 2].map((slot) => {
    const idx = s.slots.indexOf(slot),
      active = idx >= 0;
    const age = active ? s.ages[idx] : Infinity;
    const arriving = s.nextSlot === slot && s.travel >= 0;
    const flip = s.fx && active ? smooth(age / 0.16) : 1;
    const shift = active && s.merging ? round((center - 17) * converge) : 0;
    const x = 17 + round((slot - 1) * spread * (1 - converge)) + shift;
    const y = (slot === 1 ? -2 : 2) + round(sin(turn + slot) * (full ? 2 : 1)) - (active ? 2 : 0);
    return { slot, active, age, remaining: s.remaining[idx], arriving, flip, x, y };
  });
  stack.sort((x, y) => Number(x.active) - Number(y.active) || abs(y.slot - 1) - abs(x.slot - 1));
  for (const q of stack) {
    const { slot, active, age, arriving, flip, x, y } = q;
    const height = round((full || n >= 6 ? 17 : 13) * (1 - 0.54 * converge));
    const lean = round((1 - slot) * 2 * (1 - converge));
    const pal = active ? (slot === 1 ? fluxIce : v.p) : steel;
    const opacity = active && !s.merging ? 0.45 + 0.55 * clamp(q.remaining / 0.32) : 1;
    alpha(c, opacity, () => {
      if (flip > 0.32) sigilCard(v, x, y, height + (slot === 1 && full ? 3 : 0), lean, active, pal);
      else {
        r(h, x - 1, y - height / 2, 3, height);
        r(w, x, y - height / 2, 1, height);
      }
      if (active) {
        stone(x, y, 3, 4, pal);
        r(pal[0], x - 3 - lean, y - floor(height / 2) + 1, 7);
        if (age < 0.18 && s.fx) shine(x, y, 3, pal[1], 0.55);
        if (!s.merging) {
          l(pal[1], x - 3, y + 10, x, y + 12, x + 3, y + 10);
          r(w, x, y + 12);
        }
      } else {
        stone(x, y, 2, 3, steel);
        r(steel[4], x - 1, y - 2, 3, 4);
        if (arriving) {
          const yy = y + 7 - round(s.travel * 15);
          r(a, x - 4, yy, 9);
          r(w, x - 2, yy, 5);
        }
      }
    });
  }
  if (s.fx && s.expiredAge < 0.26) {
    const u = s.expiredAge / 0.26;
    for (let j = 0; j < 5; j++) r(j % 2 ? h : a, 5 + j * 4, round(7 + 9 * u + (j % 2)), 2);
  }
  if (full && s.fields)
    side((j) => {
      l(a, 38, j * 3, 53, j * 6, 64, j * 4);
      r(h, 38, j * 3, s.fields * 4);
    });
}
function swordSignal(v: Forge, s: Sword) {
  const { c, r, l, side, stone, shine, h, a, w } = v;
  const bonus = s.bonus || s.bonusHit < 0.27,
    ready = s.count === 2,
    blast = s.heavy && s.age < 0.33;
  const pal = bonus ? fluxIce : v.p;
  if (bonus) {
    stone(28, 0, 6, 6, pal);
    side((j) => {
      l(pal[2], 13, j * 7, 20, j * 11, 24, j * 7);
      r(pal[1], 13, j * 7, 4);
    });
    shine(28, 0, 3, pal[1], 0.53);
  }
  if (ready || blast) {
    stone(114, 0, 4, 4, pal);
    side((j) => {
      l(pal[2], 86, j * 10, 115, j * 10, 133, 0);
      l(pal[1], 101, j * 10, 115, j * 10, 130, 0);
      r(pal[0], 128, j, 4);
    });
    shine(128, 0, 3, pal[1], 0.4);
  }
  if (!s.fx) return;
  if (ready) {
    for (let j = 0; j < 5; j++) {
      const u = frac(v.t * 1.3 + 0.29 * j),
        px = 95 + round(22 * u);
      const y = (j % 2 ? -1 : 1) * round(9 + 7 * u);
      if (u < 0.92) {
        r(a, px, y, 2);
        r(h, px - 1, y + 1);
      }
    }
  }
  if (!blast) return;
  const u = s.age / 0.33,
    pos = round(25 + 128 * smooth(u * 1.25));
  alpha(c, 1 - u * u, () => {
    for (let j = 0; j < 8; j++) {
      const x = pos - j * 6;
      if (x < 35 || x > 131) continue;
      const span = round(6 + 9 * sin(PI * clamp((j + u) / 8)));
      side((dir) => {
        l(pal[3], x - 5, dir * 8, x + 4, dir * span, x + 2, dir * 9);
        l(pal[1], x - 1, dir * 7, x + 3, dir * span, x + 5, dir * 10);
      });
    }
    l(pal[1], pos - 17, 7, pos + 1, 5, pos + 8, -7);
    r(w, pos, -6, 2, 12);
    shine(pos, 0, 4, pal[2], 0.55);
  });
}
function iaiSignal(v: Forge, s: Iai) {
  const { c, r, l, a, w, h, b, stone, side, shine, full } = v;
  const base = WB.iai.cap,
    ready = s.iai >= base,
    extra = max(0, floor(s.iai) - base),
    z = round((s.iai / base) * 7);
  // No draw is inferred from readiness. Four gold teeth mark whole additional stacks.
  const steel = extra ? gild : fluxIce;
  if (!ready) {
    const span = 6 + z;
    side((j) => {
      l(b, 21, j * 4, 18, j * span, 11, j * span);
      r(a, 13, j * span, max(1, z));
      r(w, 11 + z, j * span, 2);
    });
    if (s.iai > 0) stone(22, 0, 2 + floor(z * 0.42), 2 + floor(z * 0.42));
  } else {
    side((j) => {
      l(steel[2], 0, j * 14, 14, j * 14, 24, j * 8, 27, j * 3);
      l(steel[1], 5, j * 11, 13, j * 12, 22, j * 8, 26, j * 4);
      r(steel[0], 8, j * 11, 5);
    });
    stone(22, 0, 5, 6, steel);
    shine(22, 0, 3, steel[1], 0.47);
    l(h, 29, 5, 78, 5, 101, 4, 119, 2, 134, -3);
    r(w, 130, -3, 4);
    for (let j = 0; j < extra; j++) {
      const x = 38 + 18 * j;
      v.plate(gild[3], x, 5, x + 13, 5, x + 7, 11, x + 4, 11);
      l(gild[1], x, 5, x + 6, 10, x + 12, 5);
      r(gild[0], x + 4, 7, 4);
    }
    if (extra === 4 && s.extreme) {
      l(gild[2], 109, 5, 125, 3, 134, -2);
      r(gild[0], 124, 3, 4);
      shine(132, -2, 3, gild[1], 0.37);
    }
  }
  if (!s.release) return;
  const tone = s.extreme && s.released === s.limit ? gild : fluxIce;
  if (!s.fx) {
    stone(22, 0, 5, 6, tone);
    r(tone[1], 34, 5, 72);
    return;
  }
  const u = s.cutAge / 0.38,
    xx = round(18 + 128 * smooth(u * 1.6)),
    yy = xx < 96 ? 5 : xx < 120 ? 3 : 0;
  alpha(c, clamp(1.6 - u * 1.6), () => {
    l(tone[2], xx - 53, yy + 9, xx - 14, yy + 3, xx + 5, yy);
    l(tone[1], xx - 51, yy + 8, xx - 1, yy + 1, xx + 8, yy - 1);
    l(w, xx - 33, yy + 5, xx + 5, yy);
    shine(xx, yy, 4, tone[1], 0.6);
    if (full) r(w, xx - 14, yy - 2, 15);
    for (let j = 0; j < 8; j++) r(j % 2 ? tone[2] : w, xx - 6 * j, yy + 3 + round(sin(j * 4 + u) * 5), 2);
  });
}
