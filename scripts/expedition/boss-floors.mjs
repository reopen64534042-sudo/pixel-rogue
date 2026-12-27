// Offline only. Build effects on the world pixel grid. The final mask keeps
// frost out of the safe centre and flame inside the real fan on every frame.
import { BOSS, BOSS_ATTACKS, BOSS_STOMP_RADIUS } from "../../src/game/data/boss.ts";
import { BOSS_FLOORS } from "../../src/game/data/bossFloors.ts";
import { I as ink, W, B, C, K, G, F, S, Y, fill, vec, chain, poly, oval, gloss, alpha, glow, rnd } from "./ink.mjs";

const { min, max, round, floor, cos, sin, sqrt, PI } = Math,
  TAU = 2 * PI;
const frac = (x) => x - floor(x);
const clamp = (x) => min(1, max(0, x));
function smooth(n) {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
}
function shade(c, x, y, w, h) {
  alpha(c, 0.65, () => oval(c, ink, x, y, w, h));
}
function wash(c, { x, y, r, inside = 0 }, a, tones) {
  // Use bands rather than filtering the sprite at run time.
  for (let j = 0; j < c.height; j++)
    for (let i = 0; i < c.width; i++) {
      const t = (Math.hypot(i - x, j - y) - inside) / (r - inside);
      if (t < 0 || t > 1) continue;
      const d = clamp(t + 0.125) * (tones.length - 1);
      const index = Math.min(tones.length - 2, floor(d));
      const v = round((d - index) * 4) / 4;
      alpha(c, a * (1 - v), () => fill(c, tones[index], i, j));
      alpha(c, a * v, () => fill(c, tones[index + 1], i, j));
    }
}
function groundEffect(c, { x, y, r, inside = 0, half = 0 }, paint) {
  paint(c);
  for (let j = 0; j < c.height; j++)
    for (let i = 0; i < c.width; i++) {
      const d = (i - x) ** 2 + (j - y) ** 2;
      const at = (j * c.width + i) * 4;
      if (d > r * r || d < inside * inside || (half && i - x < sqrt(d) * cos(half)) || c.data[at + 3] === 0)
        c.data.writeUInt32LE(0, at);
    }
}

function polarPoint(x, y, a, d, s = 0) {
  return [x + cos(a) * d - sin(a) * s, y + sin(a) * d + cos(a) * s];
}
function facet(c, x, y, heading, len, b, bright = false) {
  if (len < 2) return;
  const at = (d, v = 0) => polarPoint(x, y, heading, d, v);
  const foot = at(-1),
    p = at(len * 0.21, -b),
    v = at(len * 0.73, -b * 0.7),
    tip = at(len),
    u = at(len * 0.58, b * 0.83),
    q = at(len * 0.2, b);
  const mid = at(len * 0.29, -0.22 * b),
    heel = at(1, 0.25 * b);
  const outline = [...foot, ...p, ...v, ...tip, ...u, ...q, ...foot];
  chain(c, "#0d416d", outline, 2);
  poly(c, "#1676b7", outline);
  poly(c, "#43cbf8", [...foot, ...p, ...v, ...tip, ...mid]);
  poly(c, bright ? "#99f4ff" : "#48bffa", [...tip, ...mid, ...heel, ...u]);
  poly(c, "#2164ad", [...foot, ...mid, ...u, ...q]);
  chain(c, bright ? W : "#b9faff", [...p, ...v, ...tip, ...mid]);
  vec(c, C, ...mid, ...q);
  fill(c, W, ...tip);
  if (len > 15) {
    vec(c, "#c7ffff", ...at(len * 0.63, 0.44 * b), ...tip);
    fill(c, "#d4fcff", ...p, 2, 1);
  }
}
function splinter(c, x, y, a, n, col) {
  const v = polarPoint(x, y, a, n),
    r = polarPoint(x, y, a, 0.36 * n, 1),
    l = polarPoint(x, y, a, 0.36 * n, -1);
  poly(c, K, [x, y, ...l, ...v, ...r]);
  vec(c, col, x, y, ...v);
}
// Faceted veins fork into small six-way ice dendrites. Their heads race to the
// perimeter before the hit. Both the inner seam and the outer frost are stationary.
function frostVeins(c, g, p, flash, seed) {
  const { x, y, r, inside = 0 } = g,
    small = !inside,
    rand = rnd(8227 + seed),
    span = r - inside;
  const n = small ? 8 : g.index ? 25 : 21;
  for (let j = 0; j < n; j++) {
    const a = ((j + rand(-0.2, 0.2)) * TAU) / n + seed * 0.007;
    const steps = small ? 4 : 7,
      bias = rand(-0.12, 0.1);
    const reach = inside + span * (0.16 + 0.84 * smooth((p + bias) / 0.93));
    const widths = Array.from({ length: steps + 1 }, (_, m) =>
      m === 0 || m === steps ? 0 : rand(-1, 1) * (small ? 3 : 6),
    );
    const ld = [...polarPoint(x, y, a, inside)];
    for (let k = 1; k <= steps; k++) {
      const end = inside + (span * k) / steps,
        start = end - span / steps;
      const sign = k % 2 === 0 ? -1 : 1,
        turn = rand(0.42, 0.97),
        branch = rand(0.07, 0.18) * span;
      if (start >= reach) continue;
      const len = min(reach, end);
      const off = widths[k - 1] + ((widths[k] - widths[k - 1]) * (len - start)) / (end - start);
      const [px, py] = polarPoint(x, y, a, len, off);
      ld.push(px, py);
      if (len >= end && k > 1 && k < steps) {
        const b = a + turn * sign,
          [X, Y] = polarPoint(px, py, b, branch);
        alpha(c, 0.55 + 0.35 * flash, () => {
          vec(c, C, px, py, X, Y);
          if (!small) {
            const [u, v] = polarPoint(px, py, b, branch * 0.47);
            vec(c, j % 3 ? K : B, u, v, ...polarPoint(u, v, b + 1, branch * 0.46));
            vec(c, C, u, v, ...polarPoint(u, v, b - 0.88, branch * 0.35));
          }
        });
      }
    }
    alpha(c, 0.44 + 0.36 * p, () => {
      chain(c, "#155da4", ld, small ? 2 : 3);
      chain(c, flash > 0.5 ? "#d9ffff" : j % 3 ? C : "#90cffe", ld);
    });
    if (p < 0.99) gloss(c, "#e5ffff", ld.at(-2), ld.at(-1), p > 0.64 ? 2 : 1);
  }
}
function frostImpact(c, g, t) {
  const { x, y, inside = 0, r, age, index = 0 } = g,
    p = g.p;
  const spike = !inside,
    delay = spike ? 0.61 : 0.44;
  const easeIn = index && !spike ? smooth((p - 0.07) / 0.21) : 1;
  const tail = age < 0 ? max(0.13, easeIn) : 1 - smooth((age - 0.063) / (!index && !spike ? 0.23 : delay - 0.063)),
    flash = age < 0 ? 0 : 1 - smooth(age / 0.21);
  if (tail === 0) return;
  const seed = index * 791 + 23,
    span = r - inside,
    rand = rnd(seed);
  const morph = clamp((p - 0.35) / 0.65),
    power = max(flash, morph * 0.76);
  const edgeColor = "#7de6ff";
  groundEffect(c, g, (fx) => {
    const k = tail;
    wash(fx, g, k * (spike ? 0.36 + 0.21 * flash : 0.12 + 0.12 * p + 0.18 * flash), [
      "#6eecff",
      "#3cbeee",
      "#2559ad",
      "#2f95d5",
      "#4284e3",
      "#a2f9ff",
    ]);
    alpha(fx, tail, () => {
      frostVeins(fx, g, p, flash, seed);
      // Interlocking shards along the safe boundary rather than a second stroked circle.
      if (inside)
        for (const d of [inside, r]) {
          const inner = d === inside,
            n = inner ? 28 : 65,
            sgn = inner ? 1 : -1;
          for (let j = 0; j < n; j++) {
            const a = ((j + 0.08 * index) * TAU) / n,
              arcD = TAU / n;
            const size = rand(2, 6) * (1 + 0.39 * power);
            const path = [
              ...polarPoint(x, y, a, d),
              ...polarPoint(x, y, a + 0.39 * arcD, d + sgn * size),
              ...polarPoint(x, y, a + 0.84 * arcD, d + sgn),
              ...polarPoint(x, y, a + arcD, d),
            ];
            alpha(fx, (inner ? 0.86 : 0.52) + 0.18 * flash, () => {
              poly(fx, inner ? K : "#327cd3", path);
              chain(fx, inner ? edgeColor : K, path);
              if (j % 2 === 0)
                vec(fx, edgeColor, ...polarPoint(x, y, a, d), ...polarPoint(x, y, a + 0.2 * arcD, d));
            });
          }
        }
      // Burst freezes the full belt at once, then the large spears break into outward-moving chips.
      const n = spike ? 7 : index ? 44 : 36;
      const groups = [];
      for (let j = 0; j < n; j++) {
        const tier = j % 3,
          a = ((j + 0.19 + index * 0.41) * TAU) / n + rand(-0.023, 0.023);
        const d = spike
          ? rand(4, 22)
          : inside + span * (tier === 2 ? rand(0.63, 0.87) : tier === 1 ? rand(0.28, 0.54) : rand(0.06, 0.28));
        const wait = rand(0.05, 0.35) + (0.3 * (d - inside)) / span;
        const grow = smooth((p - wait) / (1 - wait));
        const z = spike ? rand(10, 21) : rand(11, 23) * (index ? 1.17 : 1);
        const h = z * (grow * 0.51 + 0.5 * flash + 0.24 * smooth((age + 0.04) / 0.1)) * tail;
        const lean = rand(-0.24, 0.24),
          width = rand(0.16, 0.27);
        const [px, py] = polarPoint(x, y, a, d);
        groups.push({ px, py, a, h, lean, width, z, tier });
      }
      if (spike)
        groups.push({
          px: x,
          py: y + 5,
          a: -PI / 2,
          h: 31 * (0.47 * p + 0.56 * flash) * tail,
          lean: 0,
          width: 0.23,
          z: 32,
          tier: 0,
        });
      groups.sort((a, b) => a.py - b.py);
      for (const { px, py, a, h, lean, width, z, tier } of groups) {
        if (h < 2) continue;
        const tilt = spike ? -PI / 2 + cos(a) * 0.58 + lean : a + lean - 0.43 * cos(a);
        glow(fx, C, px, py, z * 0.8, z * 0.61, 0.2 + 0.27 * flash);
        if (h > 7) {
          facet(fx, px, py, tilt - 0.65, h * 0.6, max(1.8, h * 0.15));
          if (tier !== 1) facet(fx, px, py, tilt + 0.69, h * 0.66, max(1.8, h * 0.14));
        }
        facet(fx, px, py, tilt, h, max(1.6, h * width), flash > 0.39);
      }
      for (let j = 0; j < (spike ? 37 : 205); j++) {
        const a = rand(0, TAU),
          f = rand(),
          v = rand(0.07, 0.25),
          u = rand(0, 1);
        const slide = frac(f + t * v);
        const d = inside + span * slide,
          [px, py] = polarPoint(x, y, a, d);
        if (age < 0) {
          if (u > p + 0.21) continue;
          if (j % 11 === 0) gloss(fx, edgeColor, px, py, 1 + round((1 + sin(j + t * 14)) * 0.6));
          else fill(fx, j % 3 ? C : W, px, py, j % 4 ? 1 : 2, j % 3 ? 1 : 2);
        } else {
          const jump = clamp(age / delay);
          const [fx1, fy1] = polarPoint(px, py, a, jump * (9 + 19 * u));
          splinter(fx, fx1, fy1 - sin(jump * PI) * u * 17, a + jump, u * 7 * tail + (spike ? 1 : 2), j % 3 ? W : C);
        }
      }
    });
  });
}
// Irregular blocks split along their shared edges. The same floor is lifted on
// each replay, so retreating by a frame does not reshuffle the debris.
const stoneFields = new Map();
function shatterMap(r) {
  if (stoneFields.has(r)) return stoneFields.get(r);
  const rand = rnd(r * 861),
    seeds = [[0, 0]],
    cells = [];
  for (const [d, n] of [
    [0.21, 6],
    [0.48, 11],
    [0.76, 16],
    [1.07, 19],
    [1.39, 23],
  ]) {
    for (let j = 0; j < n; j++) {
      const a = ((j + rand(-0.33, 0.33) + d * 2) * TAU) / n;
      seeds.push(polarPoint(0, 0, a, r * (d + rand(-0.09, 0.09))));
    }
  }
  const cut = (ps, a, b, h) => {
    const out = [];
    for (let i = 0; i < ps.length; i++) {
      const [x, y] = ps[i],
        [u, v] = ps[(i + 1) % ps.length],
        f = a * x + b * y - h,
        g = a * u + b * v - h;
      if (f <= 0) out.push([x, y]);
      if (f <= 0 !== g <= 0) out.push([x + ((u - x) * f) / (f - g), y + ((v - y) * f) / (f - g)]);
    }
    return out;
  };
  for (const [x, y] of seeds) {
    const distance = Math.hypot(x, y);
    if (distance > r * 1.16) continue;
    let ps = [
      [-2 * r, -2 * r],
      [2 * r, -2 * r],
      [2 * r, 2 * r],
      [-2 * r, 2 * r],
    ];
    for (const [u, v] of seeds) {
      if (u === x && y === v) continue;
      ps = cut(ps, u - x, v - y, (u * u + v * v - x * x - y * y) / 2);
    }
    cells.push({ x, y, ps, dist: distance / r, h: rand(2.8, 9.5), tone: rand(), tilt: rand(-0.75, 0.75) });
  }
  cells.sort((a, b) => a.y - b.y);
  stoneFields.set(r, cells);
  return cells;
}
function stoneImpact(c, g, t) {
  const { x, y, r, p, age } = g,
    rand = rnd(164),
    n = 11;
  const burst = age >= 0,
    fade = burst ? 1 - smooth((age - 0.09) / 0.34) : 1;
  if (fade <= 0) return;
  const phase = clamp(age / 0.43),
    flash = burst ? 1 - smooth(age / 0.2) : 0;
  const hi = "#ffdf94",
    lo = "#f77940";
  groundEffect(c, g, (fx) =>
    alpha(fx, fade, () => {
      const blocks = shatterMap(r);
      glow(fx, "#e35833", x, y, r * 1.17, r * 1.17, 0.16 + 0.25 * p + 0.19 * flash);
      // Sparse incipient faults reach the edge first; slabs appear only near the hit.
      for (let j = 0; j < n; j++) {
        const a = ((j + rand(-0.25, 0.23) + 0.37) * TAU) / n;
        const path = [...polarPoint(x, y, a, 7)];
        const f = clamp((p + rand(-0.08, 0.17)) * 1.19),
          length = r * (0.18 + 0.82 * sqrt(f));
        for (let k = 1; k <= 8; k++) {
          const d = 7 + ((length - 7) * k) / 8,
            b = rand(-6, 6);
          const [px, py] = polarPoint(x, y, a, d, b);
          path.push(px, py);
          if (k === 4 || k === 6) {
            const chip = a + (j % 2 ? 1 : -1) * rand(0.65, 1.29),
              branch = rand(0.13, 0.26) * r;
            const pts = [px, py, ...polarPoint(px, py, chip, branch * 0.6, 2), ...polarPoint(px, py, chip, branch)];
            chain(fx, ink, pts, 3);
            chain(fx, lo, pts);
          }
        }
        const tip = path.slice(-6);
        chain(fx, "#170c1a", path, 4);
        chain(fx, "#993425", path, 2);
        chain(fx, lo, path.slice(0, -4));
        chain(fx, hi, tip, 1);
        if (!burst && p > 0.32) fill(fx, hi, path.at(-2), path.at(-1), 2, 2);
      }
      for (const { x: ox, y: oy, ps, dist, h, tone, tilt } of blocks) {
        const signal = clamp((p - 0.28 - 0.28 * dist - 0.19 * tone) * 2.8);
        if (!signal) continue;
        const lift = burst ? max(0, sin(PI * clamp(phase * 1.41 - 0.11 * dist + 0.12))) * h : 0;
        const ground = ps.map(([px, py]) => [x + px, y + py]);
        const top = ps.map(([px, py]) => [
          x + px + (ox - px) * 0.04 + tilt * lift,
          y + py + (oy - py) * 0.04 - lift + (px - ox) * lift * tilt * 0.017,
        ]);
        alpha(fx, signal, () => {
          if (burst) {
            alpha(fx, 0.62 + 0.18 * flash, () => poly(fx, "#fa6623", ground.flat()));
            for (let i = 0; i < ps.length; i++) {
              const j = (i + 1) % ps.length;
              if (top[j][0] > top[i][0]) continue;
              poly(fx, i % 2 ? "#552533" : "#81392a", [...ground[i], ...ground[j], ...top[j], ...top[i]]);
              vec(fx, ink, ...ground[i], ...top[i]);
            }
          }
          alpha(fx, burst ? 0.73 + 0.12 * tone : 0.13 + 0.13 * tone, () =>
            poly(fx, tone > 0.68 ? "#754343" : tone > 0.33 ? "#573038" : "#3c2831", top.flat()),
          );
          const edge = [...top.flat(), ...top[0]];
          alpha(fx, burst ? 1 : 0.43, () => chain(fx, "#190f20", edge, 2));
          for (let i = 0; i < ps.length; i++) {
            const j = (i + 1) % ps.length;
            if (top[j][0] < top[i][0] - 0.5) continue;
            const color = burst ? (flash > 0.36 && tone > 0.41 ? hi : tone > 0.5 ? lo : "#ba5941") : "#c87c57";
            alpha(fx, burst ? 1 : 0.72, () => vec(fx, color, ...top[i], ...top[j]));
          }
          if (lift > 2.5) {
            const px = x + ox + tilt * lift,
              py = y + oy - lift;
            fill(fx, "#9d6553", px - 3, py - 2, 2 + tone * 3);
            fill(fx, "#3d2021", px + 2, py + 3, 2, 2);
          }
        });
      }
      // Broken rim stones identify the edge on dark and molten floors.
      for (let j = 0; j < 28; j++) {
        const a = ((j + rand(-0.14, 0.14)) * TAU) / 28,
          d = rand(4, 10),
          u = rand(0.027, 0.09);
        const shard = [
          ...polarPoint(x, y, a - u, r - 2),
          ...polarPoint(x, y, a - 0.01, r - 1),
          ...polarPoint(x, y, a + u, r - 3),
          ...polarPoint(x, y, a + 0.02, r - d),
        ];
        alpha(fx, 0.51 + p * 0.31, () => {
          poly(fx, "#803c2e", shard);
          chain(fx, ink, shard, 3);
          chain(fx, lo, shard.slice(0, 6));
        });
      }
      if (burst)
        for (let j = 0; j < 13; j++) {
          const a = ((j + rand(-0.2, 0.2)) * TAU) / 13,
            d = r * (0.47 + 0.48 * phase);
          const [px, py] = polarPoint(x, y, a, d),
            size = rand(4, 11) * (1 - phase * 0.4);
          alpha(fx, 0.45 * (1 - phase), () => {
            oval(fx, "#e28752", px, py, size, size * 0.56);
            oval(fx, "#ffdd98", px + 4, py - 2, size * 0.67, size * 0.45);
          });
        }
      for (let j = 0; j < 44; j++) {
        const a = rand(0, TAU),
          d = rand(10, r - 3),
          sz = rand(1.6, 4.5),
          speed = rand(0.7, 1.4);
        const q = burst ? phase : frac(t * 2 + j * 0.64),
          m = burst ? 1 : p * smooth((p - 0.2) * 2) * 0.48;
        const [px, py] = polarPoint(x, y, a, d + 18 * q * m);
        const h = sin(PI * q) * 22 * m * speed,
          yy = py - h,
          b = round(sz * (burst ? 1 : 0.55));
        if (h < 0.8 && !burst) continue;
        shade(fx, px, py, b + 1, 1);
        const pts = [px - b, yy, px - b + 1, yy - b, px + b, yy - b + 1, px + b - 1, yy + b, px - b + 1, yy + 1];
        poly(fx, j % 2 ? "#8e5549" : "#a44c36", pts);
        chain(fx, ink, pts, 2);
        chain(fx, lo, pts.slice(0, 6));
        fill(fx, hi, px - b + 1, yy - b);
      }
    }),
  );
}
// Spearheads of flame are interwoven with cooler gaps. The leading sparks sketch
// the full fan while inhaling; each damage pulse flares across its whole span.
function fireTongue(c, x, y, a, length, width, clock, hot, core) {
  const bend = sin(clock) * width * 0.57;
  const at = (q, w) => polarPoint(x, y, a, q * length, w * width + sin(q * PI * 2) * bend);
  const body = [
    ...at(0, 0),
    ...at(0.2, -0.93),
    ...at(0.43, -0.74),
    ...at(0.58, -0.23),
    ...at(0.84, -0.48),
    ...at(1, 0),
    ...at(0.68, 0.38),
    ...at(0.77, 0.67),
    ...at(0.44, 0.83),
    ...at(0.22, 0.51),
    ...at(0.18, 0.97),
  ];
  poly(c, hot ? "#fc7420" : "#c53820", body);
  const vein = [
    ...at(0, 0),
    ...at(0.17, -0.54),
    ...at(0.41, -0.28),
    ...at(0.35, -0.1),
    ...at(0.63, -0.22),
    ...at(0.82, -0.12),
    ...at(0.49, 0.17),
    ...at(0.36, 0.49),
    ...at(0.15, 0.36),
  ];
  poly(c, hot ? "#ffcc44" : "#ff7f1d", vein);
  if (core)
    chain(
      c,
      hot ? "#fff7bc" : "#ffd34a",
      [...at(0.03, 0), ...at(0.24, -0.21), ...at(0.46, 0), ...at(0.6, -0.21)],
      2,
    );
  if (length > 25) vec(c, hot ? "#ffdfa3" : F, ...at(0.81, -0.21), ...at(0.94, -0.08));
}
function breathImpact(c, g, t) {
  const { x, y, r, half, angle, p, age } = g,
    b = BOSS.breath;
  const inhaling = age < 0,
    active = age < b.tick * b.repeats + 1 / 60;
  const last = min(b.repeats, max(0, floor((age + 1e-8) / b.tick)));
  const pulse = inhaling ? 0 : 1 - smooth((age - last * b.tick) / 0.22),
    end = inhaling ? 1 : clamp((b.duration - age) / 0.18);

  groundEffect(c, g, (fx) =>
    alpha(fx, end, () => {
      const rand = rnd(7326),
        at = (d, f) => polarPoint(x, y, angle + half * f, d);
      wash(fx, g, inhaling ? 0.05 + 0.11 * p : 0.17 + 0.13 * pulse, ["#ff9d1d", "#d9501c", "#d83a15", "#ffaf3b"]);
      // Only interrupted ember trails outline the sides. No straight red warning strokes.
      for (const sign of [-1, 1]) {
        for (let j = 0; j < 12; j++) {
          const d = 21 + j * 16,
            dir = sign * (0.986 - 0.024 * sin(2 * j + 7 * t)),
            h = sin(4 * t + j);
          const u = at(d, dir),
            v = at(d + 6, dir - sign * 0.014),
            w = at(d + 11 + h * 2, dir);
          const z = j % 3 ? G : S;
          chain(fx, "#591627", [...u, ...v, ...w], 3);
          chain(fx, z, [...u, ...v, ...w]);
          fill(fx, F, ...at(d + 3, dir - sign * 0.06), 2, 2);
          if (j % 3 === 1) fill(fx, W, ...w, 2, 1);
        }
      }
      for (let j = 0; j < 21; j++) {
        const f = (j - 10) / 10,
          d = rand(r - 14, r - 3),
          a = angle + f * half;
        const q = frac(t * 1.8 + rand()),
          h = 4 + q * 11;
        const [px, py] = at(d, f);
        if (inhaling) {
          alpha(fx, 0.46 + 0.47 * p, () => {
            glow(fx, F, px, py, 11, 9, 0.72);
            vec(fx, F, ...at(r - h, f), ...at(r - 1, f), 2);
            fill(fx, G, ...at(r - 2, f), 2, 2);
          });
        } else if (active) {
          const start = at(d - 15, f);
          fireTongue(fx, ...start, a, r - d + 15, rand(3, 7), j + t * 12, j % 2 === 0, true);
        }
      }
      if (inhaling) {
        for (let j = 0; j < 82; j++) {
          const f = rand(-1, 1),
            a = angle + half * f,
            u = frac(rand() + t * 0.91),
            d = 22 + (r - 22) * (1 - u),
            l = rand(2, 11);
          const [px, py] = at(d, f);
          alpha(fx, (0.29 + 0.71 * p) * (0.46 + 0.54 * sin(PI * u)), () => {
            vec(fx, j % 3 ? F : Y, px, py, px + cos(a) * l, py + sin(a) * l, j % 3 ? 1 : 2);
            fill(fx, j % 4 ? G : W, px, py, 2, 1);
          });
        }
        glow(fx, Y, x - 27, y - 5, 34, 21, 0.22 + 0.58 * p);
        return;
      }
      for (let j = 0; j < 11; j++) {
        const f = (j - 5) / 5.65,
          clock = t * 16 + j * 3.69,
          f1 = f * 0.95 + 0.035 * sin(clock);
        const a = angle + f1 * half,
          h = (0.73 + 0.18 * rand()) * r;
        alpha(fx, 0.36 + 0.17 * pulse, () =>
          fireTongue(fx, ...at(13, f1), a, h, 7.5 + rand(1, 8), clock, j % 3 === 0, false),
        );
      }
      for (let j = 0; j < 62; j++) {
        const f = rand(-1, 1),
          a = angle + half * f,
          u = frac(rand() + age * 2.76),
          d = 14 + u * (r - 21),
          l = rand(24, 70),
          sz = rand(3, 9);
        const len = min(r - d, l * (0.76 + 0.46 * pulse));
        const [px, py] = at(d, f);
        alpha(fx, (0.42 + 0.36 * pulse) * (1 - 0.23 * u), () =>
          fireTongue(fx, px, py, a, len, sz, t * 26 + j, j % 4 === 0 || (j % 3 === 1 && pulse > 0.29), j % 4 === 0),
        );
      }
      for (let j = 0; j < 102; j++) {
        const f = rand(-1, 1),
          u = frac(rand() + age * 1.57),
          d = 12 + u * r;
        const spot = at(d, f),
          tail = at(d + rand(2, 12), f);
        if (j % 8 === 2) gloss(fx, Y, ...spot, 1);
        else vec(fx, j % 3 ? G : j % 4 ? S : W, ...spot, ...tail, j % 5 ? 1 : 2);
      }
      alpha(fx, 0.88, () => fireTongue(fx, x - 16, y, angle, 66 + 22 * pulse, 13, t * 14, true, true));
      glow(fx, G, x - 43, y, 37, 20, 0.6);
    }),
  );
}

const shapes = {
  frost: {
    r: BOSS.nova.radius,
    inside: BOSS.nova.innerRadius,
    windup: BOSS_ATTACKS.nova.windup,
    paint: frostImpact,
  },
  echo: {
    r: BOSS.nova.secondRadius,
    inside: BOSS.nova.secondInnerRadius,
    index: 1,
    windup: BOSS.nova.repeatDelay,
    paint: frostImpact,
  },
  spikes: { r: BOSS.spikes.radius, windup: BOSS_ATTACKS.spikes.windup, paint: frostImpact },
  breath: {
    r: BOSS.breath.radius,
    half: BOSS.breath.arc / 2,
    angle: 0,
    windup: BOSS_ATTACKS.breath.windup,
    paint: breathImpact,
  },
  stomp: { r: BOSS_STOMP_RADIUS, windup: BOSS_ATTACKS.stomp.windup, paint: stoneImpact },
};
export function paintFloor(c, name, frame) {
  const shape = shapes[name],
    { hit, columns, rows, tail } = BOSS_FLOORS[name];
  const x = shape.half ? 1 : c.width / 2,
    y = c.height / 2;
  if (x + shape.r >= c.width || y + shape.r * sin(shape.half ?? PI / 2) >= c.height)
    throw new Error("Revisit frame size for " + name);
  const p = min(1, frame / hit);
  const age = frame < hit ? (p - 1) * shape.windup : ((frame - hit) * tail) / (columns * rows - hit);
  shape.paint(c, { ...shape, x, y, p, age }, age + shape.windup);
}
