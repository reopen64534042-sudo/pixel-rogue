import type { GameCore } from "../../core/GameCore";
import type { ShadowUltimate, SwapRun } from "../../core/ShadowUltimate";
import type { Point } from "../../core/types";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import { between, mix, ramp, smooth } from "./katanaShadowArt";
import { axis, atArc, deep, edge, hand, ink, local, noise, offset, out, polar, TAU, unit, type Palette, type ShadowBrush } from "./shadowArtBrush";

const cfg = WB.shadow.swap;
const distanceOf = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function filament(brush: ShadowBrush, o: Point, b: Point, growth: number, decay: number, pal: Palette, wide: number, side: number, seed: number) {
  if (growth <= .01 || decay >= 1) return;
  const a = axis(o, b, 0), L = distanceOf(o, b);
  if (L < .25) return;
  const fade = 1 - smooth(decay), head = out(growth), tail = decay * .83;
  const from = (u: number, k = 0) => local(o, a, mix(tail, head, u) * L, k * side);
  const at = (u: number) => from(u, -Math.sin(Math.PI * u) * wide * .055);
  const shape = (u: number) => wide * Math.pow(Math.sin(Math.PI * u), .70) * (.33 + .9 * u) * fade;
  brush.ribbon(at, pal[2], .37 * fade, (u: number) => shape(u) * 2.36);
  brush.ribbon(at, pal[2], .95 * fade, (u: number) => shape(u) * 1.31);
  brush.ribbon(at, pal[0], fade, shape);
  brush.ribbon(at, pal[3], fade, (u: number) => shape(u) * .41, (u: number) => shape(u) * side * .31);
  brush.ribbon(at, edge[4], fade, (u: number) => shape(u) * .155, (u: number) => -shape(u) * side * .49);
  brush.ribbon(at, edge[5], fade, (u: number) => shape(u) * .086, (u: number) => shape(u) * side * .24);
  for (let j = 0; j < 6; j++) {
    const dir = j % 2 ? -1 : 1, th = wide * (.5 + .13 * j);
    const fn = (u: number) => from(mix(j * .055, 1 - .03 * ((j + 1) % 3), u), dir * th * (Math.sin(u * Math.PI) * (.88 + .5 * decay) + .17 * Math.sin(Math.PI * 2 * u + seed)) * fade);
    brush.ribbon(fn, j % 3 ? pal[3] : edge[4], (.81 - .08 * j) * fade, (j % 2 ? 1.45 : .75) * fade);
  }
  for (let i = 0; i < 23; i++) {
    const v = noise(seed * 19 + i + 5), h = noise(i * 24 + 4), len = Math.min(.2, (3 + noise(seed + i) * 19) / L) * fade;
    const u = .95 * v;
    const d = (i % 2 ? -1 : 1) * wide * (.25 + h * 1.35) * Math.sin(u * Math.PI) * fade;
    brush.pen(from(u, d), from(Math.min(1, u + len), d * .87), .63 + noise(i + 20) * .65, i % 3 ? pal[3] : edge[4], fade * .67);
  }
}
// 刀尖接地处是唯一锚点，刀身、刀镡和缠柄都跟随换影配色。
function plantedBlade(brush: ShadowBrush, tip: Point, yaw: number, length: number, t: number, a: number) {
  if (a < .004 || length < .15) return;
  const at = (s: number, h = 0) => local(tip, yaw, s, h - .95 * Math.sin(Math.PI * unit(s / length)));
  const hilt = at(length), tangent = yaw + .075;
  const grip = (u: number, h = 0) => local(hilt, tangent, u, h);
  const face = (s: number, d: number) => at(length * s, (.55 + .45 * s) * d);
  const strip = (x: number, y: number, col: string, v: number) => {
    const left = [], right = [];
    for (let i = 0; i <= 15; i++) {
      const k = i / 15;
      left.push(face(k, x)); right.push(face(k, y));
    }
    brush.path(left.concat(right.reverse()), col, a * v);
  };
  strip(-2.3, 2.1, ink, .98);
  strip(-1.6, 1.38, deep[1], 1);
  strip(-1.5, -.44, deep[3], 1);
  strip(-.79, .42, deep[0], 1);
  strip(.31, 1.21, edge[5], 1);
  strip(1.18, 1.48, edge[3], 1);
  const travel = (t % 98) / 98, brilliance = Math.sin(Math.PI * travel) ** 5;
  if (brilliance > .005) brush.shine(face(travel, 1.1), 3.6 * brilliance, edge, a * brilliance, yaw + .32);
  // 交叉缠柄和一枚椭圆刀镡，侧视只露窄面。
  brush.pen(grip(-1.9), grip(10), 4.1, ink, a);
  brush.pen(grip(-1.75), grip(9.7), 2.3, deep[1], a);
  for (let j = 0; j < 4; j++) {
    const s = 1.15 + 1.89 * j;
    brush.pen(grip(s, -1.1), grip(s + 1.15, 1.1), .8, deep[3], a);
    brush.pen(grip(s, 1.1), grip(s + 1.15, -1.1), .68, deep[4], a * .88);
    brush.lozenge(grip(s + .61), .56, .54, ink, a, yaw);
  }
  for (const j of [-1.36, 8.85]) brush.pen(grip(j, -1.5), grip(j, 1.5), 1.26, edge[4], a);
  brush.pen(grip(9.69, -1.4), grip(9.69, 1.5), .74, edge[2], a);
  brush.lozenge(hilt, 1.94, 6.28, ink, a, tangent);
  brush.lozenge(hilt, 1.42, 5.7, edge[2], a, tangent);
  brush.pen(grip(-.33, -4.7), grip(-.33, 4.7), 1.06, edge[4], a);
  brush.pen(grip(.48, -3.7), grip(.48, 3.72), .84, deep[0], a);
  brush.lozenge(hilt, 1.75, 1.85, edge[3], a, yaw);
  brush.lozenge(hilt, .82, .89, edge[5], a, yaw);
}
function scabbard(brush: ShadowBrush, g: ShadowUltimate, core: GameCore) {
  const f = g.step, t = f, b = g.motion?.body ? g.motion : null;
  const released = !!g.motion && !b;
  const appear = out(ramp(f, 0, 7)), fly = b ? ramp(f, b.start, g.finish) : 0;
  const draw = released ? ramp(f, cfg.wait, cfg.wait + cfg.draw) : 0;
  const sink = b ? smooth(ramp(f, b.start + 6, g.finish)) : 0;
  const heat = .14 + .08 * Math.sin(t * .14) + .75 * smooth(ramp(f, cfg.wait - 32, cfg.wait + 5));
  const opacity = (1 - ramp(f, b ? g.finish : cfg.wait + cfg.draw, b ? g.finish + 2 : cfg.wait + cfg.draw + 10)) * appear;
  if (opacity < .001) return;
  const q = offset(g.origin, 0, 3), glow = opacity * (1 - .6 * draw);
  const lean = g.origin.x < 44 ? 1 : -1;
  const ok = !!g.motion || !g.returnBlock(core);
  const pal = ok ? edge : deep;
  brush.aura(q, 23 + 8 * heat, deep[2], (.46 + .24 * heat) * glow, .43);
  brush.ellipse(offset(q, -lean * 2, 0), 13, 2.45, deep[0], .94 * glow);
  brush.ellipse(offset(q, 0, -.5), 7.3, 1.38, ink, glow);
  for (let j = 0; j < 5; j++) {
    const a0 = (.13 + j * .47) * Math.PI, off = offset(q, 0, noise(j + 77) * 1.1 - .4);
    const frag = (u: number) => local(off, 0, Math.cos(a0) * u * (9 + noise(j + 71) * 10), Math.sin(a0) * 3 * u + .56 * Math.sin(u * 9 + j));
    brush.ribbon(frag, ink, glow, 1.7);
    brush.pen(frag(0), frag(.61), .74, j % 2 ? deep[3] : edge[3], glow * .93);
  }
  if (f < 21) {
    const a = ramp(f, 6, 21);
    brush.spray(q, a, deep, 6, 15, 21, -Math.PI / 2, 2.8);
    brush.spray(q, a, edge, 9, 9, 13, -Math.PI / 2, 2.42, 9);
  }
  const weight = b ? 1 - sink : released ? 0 : 1;
  if (weight > .003) {
    const leanAngle = -Math.PI * .5 + lean * .36;
    const spot = local(q, leanAngle, 17 * (1 - appear) - sink * 16);
    const bladeHeight = 20.5;
    const tip = spot;
    brush.aura(local(tip, leanAngle, bladeHeight * .5), 9, deep[3], glow * (.34 + .29 * heat), 1.7);
    plantedBlade(brush, tip, leanAngle, bladeHeight, t, appear * weight);
    brush.shine(offset(q, 0, -.7), 3.4 + heat * 2.9, pal, weight * glow, .08);
  }
  for (let j = 0; j < 10; j++) {
    const u = (t * .015 + noise(j + 74)) % 1;
    const z = offset(q, (noise(j + 15) - .5) * (19 + u * 7) + Math.sin(u * TAU + j), -u * (10 + 10 * noise(j + 5) + 7 * heat));
    brush.lozenge(z, .45 + .6 * heat, .9 + .53 * heat, j % 3 ? deep[3] : edge[4], glow * Math.sin(u * Math.PI) * .88, -.47 + Math.sin(j + u) * .48);
  }
  if (b) {
    const z = offset(q, 0, -9), alpha = 1 - smooth(ramp(f - g.finish, 1, 14));
    const v = fly;
    for (let j = 0; j < 5; j++) {
      const r = 34 * (1 - v) + 13, ang = TAU * j / 5 + v * .77;
      const fn = (u: number) => polar(z, ang + u * .7, r * (1 - .68 * u));
      brush.ribbon(fn, j % 2 ? deep[3] : edge[4], alpha * Math.sin(Math.PI * v), 2.3);
    }
  }
}
function recall(brush: ShadowBrush, b: SwapRun, p: Point, dt: number, a: number) {
  const v = ramp(dt, 0, cfg.travel), q = hand(p), from = hand(b.from);
  if (dt <= 24) {
    const k = 1 - ramp(dt, 9, 24);
    if (dt < 12) {
      for (let i = 0; i < 5; i++) {
        const h = i % 2 ? 1 : -1;
        const base = local(from, a, -8 + noise(i + 4) * 10, h * (6 + i * 2));
        const fn = (u: number) => local(base, a, (-5 + 38 * smooth(v)) * u, h * (2 * Math.sin(Math.PI * u) - u * 4));
        brush.ribbon(fn, deep[3], (1 - v) * .8, 1.1);
      }
    }
    filament(brush, from, q, ramp(dt, 0, 3), ramp(dt, 9, 25), deep, 10.5, 1, 15);
    if (v < 1) {
      const y = local(q, a, 5), width = Math.sin(v * Math.PI);
      for (let i = 0; i < 3; i++) {
        const r = 15 + 5 * i + width * 4;
        brush.crescent(y, r, .99, a - 1.08 + i * .16, a + .84 - i * .26, i ? deep : edge, width * (1 - i * .24), i ? 1.6 : 4.75);
      }
      brush.shine(local(y, a, 15 + 4 * width), 8 + width * 2, edge, k, a);
    }
    brush.spray(from, ramp(dt, 0, 20), deep, 32, 17, 33, a + Math.PI, 1.8, 5);
    if (dt < cfg.travel + 5) brush.stamp(11 + (Math.cos(a) > 0 ? 16 : 0), b.from, deep[3], .33 * k);
  }
}
function sweepRing(brush: ShadowBrush, atPoint: Point, ang: number, age: number, above: boolean) {
  if (age < 0 || age >= WB.shadow.artFade) return;
  const p = offset(atPoint, 0, -1), k = ramp(age, 0, 32), snap = out(ramp(age, 0, 10)), fall = smooth(ramp(age, 6, 28));
  const alpha = 1 - fall;
  const r = cfg.ring * (.86 + .14 * snap) + fall * 4;
  if (!above) {
    brush.aura(p, 82, deep[2], alpha * .44, .93);
    brush.aura(p, 34, edge[3], (1 - ramp(age, 0, 13)) * .62);
    brush.ellipse(p, r, r, deep[1], alpha * .098);
    brush.arc(p, r, r, 0, TAU, .67, deep[3], alpha * .7);
    // 半径始终按落点取整，碎裂只走视觉层。
    for (let j = 0; j < 31; j++) {
      const angle = ang + noise(j + 25) * TAU, d = 22 + noise(j + 37) * 36;
      const pos = polar(p, angle, d), turn = angle + (j % 3 ? -.72 : .4);
      const size = (2 + noise(j + 10) * 17) * (1 - k);
      const cap = polar(pos, turn, size);
      brush.path([pos, polar(pos, turn + .28, size * .63), cap], deep[0], alpha * .82);
      brush.pen(pos, cap, .75, j % 4 ? deep[3] : edge[3], alpha * .65);
    }
    return;
  }
  for (let j = 0; j < 3; j++) {
    const angle = ang + j * TAU / 3;
    const tip = angle + snap * 1.96 + k * .44, base = tip - (2.43 - .52 * fall) * alpha;
    const q = atArc(p, r, r, tip);
    if (alpha > .004) {
      brush.crescent(p, r, .98, base, tip, j === 2 ? edge : deep, alpha, 6.7 + 2 * snap);
      brush.crescent(p, r - 5 - 6 * fall, .98, base + .35, tip - .12, deep, alpha * .86, 1.85);
      brush.arc(p, r + 4, r + 3, base + .19, tip, .84, j % 2 ? edge[3] : deep[3], alpha * .76);
      brush.shine(q, 5.8 * alpha, edge, alpha, tip + 1.42);
    }
  }
  const hot = 1 - smooth(ramp(age, 1, 11));
  if (hot > .005) {
    const yaw = ang + .48, at = (u: number) => local(p, yaw, mix(-63, 58, u), 1.34 * Math.sin(Math.PI * u));
    {
      brush.ribbon(at, '#0a1b45', hot, 8.5);
      brush.ribbon(at, '#2050a4', hot, 6.5);
      brush.ribbon(at, '#010209', hot, 4.6);
      brush.ribbon((u: number) => at(.08 + .39 * u), '#94bbff', hot, .76, -2.05);
      brush.ribbon((u: number) => at(.51 + .41 * u), '#658bdc', hot, .75, 1.86);
    }
    brush.shine(p, 13 * hot, edge, hot, yaw);
  }
  for (let i = 0; i < 47; i++) {
    const a = TAU * noise(i + 112) + ang, v = ramp(age, noise(i + 88) * 4, 12 + noise(i + 124) * 20);
    if (v <= 0 || v >= 1) continue;
    const pos = offset(polar(p, a - .26 * (1 - v), r * (.69 + .33 * noise(i + 442)) + out(v) * (8 + noise(i + 485) * 21)), 0, 9 * v * v);
    const width = (1 - v) * (2 + noise(i + 32) * 6), h = .5 + width * .16;
    brush.lozenge(pos, width, h, i % 4 ? deep[3] : edge[4], 1 - v * v, a + 1.5 + v * .6);
  }
  brush.spray(p, k, edge, 45, 18, 69, ang, TAU, 9);
}
function shadowBody(brush: ShadowBrush, g: ShadowUltimate, a: SwapRun, posNow: Point, yaw: number) {
  const f = g.step, t = f;
  const raise = f - cfg.wait, travel = f - a.start, after = f - g.finish;
  const alpha = smooth(ramp(raise, 0, 6)) * (1 - smooth(ramp(after, 0, 8)));
  const summon = travel < 0;
  if (!summon && alpha < .005) return;
  const sign = Math.cos(yaw) < 0 ? -1 : 1;
  const rise = out(ramp(raise, 0, 8));
  const at = summon ? offset(g.origin, 0, 4 * (1 - rise)) : posNow;
  const pos = offset(at, 0, -1.45 * rise);
  const pose = summon ? (raise < 6 ? 12 : raise < 10 ? 8 : 14) : travel < 3 ? 14 : travel < 10 ? 10 : 13;
  if (raise < 16) brush.plume(g.origin, t, edge, 20, ramp(raise, 0, 16), sign);
  if (travel > 0 && after <= 0) {
    for (let j = 3; j > 0; j--) {
      const v = a.track[Math.max(0, travel - j)];
      if (distanceOf(at, v) < 2) continue;
      brush.stamp(pose + (sign < 0 ? 16 : 0), v, deep[j === 1 ? 3 : 2], .48 - .10 * j);
    }
  }
  if (summon || after < 0) brush.ellipse(offset(at, 0, 4.7), 11, 2.4, ink, alpha * .84);
  const handPos = offset(pos, sign * 4, -6);
  brush.aura(handPos, 19, deep[3], alpha * .46);
  const shade = [deep[0], deep[1], deep[2], deep[3], edge[4], edge[5]];
  brush.tails(offset(pos, -sign * 4, -8), summon ? (sign > 0 ? 0 : Math.PI) : yaw, t, deep, summon ? 7 + rise * 4 : 23, alpha * .9, sign);
  brush.spirit(pos, pose, yaw, shade, alpha, 1.125, rise, summon);
  if (summon) {
    // 从头到尾只有一把刀。先提刀尖，再以手为轴向身后撇刀。
    const lean = g.origin.x < 44 ? 1 : -1, up = -Math.PI / 2 + lean * .36, depth = 20.5;
    const sunk = offset(g.origin, 0, 3), grip0 = polar(sunk, up, depth);
    const lift = out(ramp(raise, 2, 7)), sweep = smooth(ramp(raise, 5, 11));
    const outOfGround = offset(grip0, sign * 2 * lift, -lift * 6);
    const grip = between(outOfGround, handPos, sweep);
    const turn = mix(up, -Math.PI / 2 + sign * 1.39, sweep);
    const tip = polar(grip, turn + Math.PI, depth);
    plantedBlade(brush, tip, turn, depth, t, 1);
    brush.shine(tip, 3.8 + 1.4 * lift, edge, .9, turn);
    if (raise >= 4 && raise < 10) {
      const k = ramp(raise, 3, 10);
      brush.spray(sunk, k, edge, 44, 9, 13, -Math.PI * .5, 2.6, 6);
    }
  } else if (travel < 12) {
    brush.shine(local(hand(pos), yaw, 10), 5.5, edge, alpha * .82, yaw + .48);
  }
}

export function drawSwap(core: GameCore, brush: ShadowBrush, art: ShadowUltimate, front: boolean) {
  if (!front) scabbard(brush, art, core);
  const run = art.motion;
  if (!run) return;
  const age = art.step - run.start, after = art.step - art.finish;
  const p = run.track[run.track.length - 1];
  const yaw = run.body ? run.angle : axis(run.from, age > 0 ? p : core.player, run.angle);
  if (front && age >= 0) recall(brush, run, p, age, yaw);
  sweepRing(brush, p, yaw, after, front);
  if (!front) return;
  if (!run.body) shadowBody(brush, art, run, p, yaw);
  else if (after <= 0) {
    const pose = age < 3 ? 14 : age < 10 ? 10 : 13;
    for (let i = 3; i > 0; i--) {
      const prev = run.track[Math.max(0, age - i)];
      if (distanceOf(p, prev) >= 2)
        brush.stamp(pose + (Math.cos(yaw) < 0 ? 16 : 0), prev, deep[i === 1 ? 3 : 2], .48 - i * .1);
    }
    brush.tails(offset(hand(p), Math.cos(yaw) < 0 ? 3 : -3, -3), yaw, art.step, edge, 26, .98, Math.cos(yaw) < 0 ? -1 : 1);
    brush.shine(local(hand(p), yaw, 10), 6, edge, .89, yaw + .48);
  }
  if (after >= 0 && after < 12)
    brush.shine(polar(hand(p), yaw, -8), 7 * (1 - after / 12), edge, 1 - after / 12, yaw + .48);
}
