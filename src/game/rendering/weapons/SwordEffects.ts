import type { WeaponEvent } from "../../core/types";
import type { Brush, Point } from "./PixelBrush";

export function drawSwing(
  brush: Brush,
  e: Extract<WeaponEvent, { kind: "swing" }>,
  t: number,
  cameraX: number,
  cameraY: number,
) {
  const u = Math.round(e.x - cameraX),
    v = Math.round(e.y - cameraY);
  const { abs, round, sin, max, min, pow, PI } = Math;
  const { sat, mix, ease, hash, star, warm, gold, orange, dot, line, path, poly, polar, spark, ribbon, trace } = brush;
  const steel = "#8aaec6",
    edge = "#f4faff",
    steelD = "#414461",
    blueSteel = "#bfecff",
    ochre = "#d2893b",
    brass = "#f2b85e";
  const heavy = e.heavy,
    bend = e.reverse ? -1 : 1,
    R = e.radius;
  const span = e.arc,
    axis = e.angle,
    W = heavy ? 13 : 8;
  const axisAt = (q: number) => axis + span * (q - 0.5) * bend,
    at = (q: number, L: number) => polar(u, v, axisAt(q), L);
  const progress = ease((t + 1.7) / (heavy ? 5.5 : 4.5)),
    end = min(1, progress + 0.07);
  const tail = sat((t - 0.6) / (heavy ? 8 : 6.2));
  const k = 1 - tail,
    flash = sat(1 - t / (heavy ? 7 : 5.5));
  const metal = heavy ? gold : blueSteel,
    lineLight = heavy ? warm : edge,
    dark = heavy ? "#b44e2e" : steelD;
  const force = heavy ? "#fd8a31" : steel;
  // The outer lip stays inside the actual melee sector. An offset inner edge
  // and chisel-like facets give the leading end a solid piece of metal.
  if (tail < end) {
    const band = (start: number, finish: number, R0: number, R1: number, c: string, a: number, scale = 1) => {
      const pts = trace(38, (z) => {
        const q = mix(start, finish, z);
        return at(q, R0 + sin(z * PI * 0.6) * 0.52);
      });
      const inner = trace(38, (z) => {
        const q = mix(start, finish, z);
        const w = (R0 - R1) * pow(sin(z * PI * 0.73), 1.3) * (0.35 + 0.65 * z) * scale;
        return at(q, R0 - w);
      });
      poly(pts.concat(inner.reverse()), c, a);
    };
    band(tail, end, R - 2, R - W * 2.15, dark, 0.45 * k, k);
    band(tail, end, R - 1, R - W * 1.45, force, 0.59 * k, k);
    band(tail, end, R, R - W * 0.78, metal, 0.94 * k, k);
    band(mix(tail, end, 0.16), end, R - 0.55, R - W * 0.45, lineLight, k);
    const rim = trace(48, (z) => at(mix(tail, end, z), R));
    path(rim, lineLight, k);
    for (let j = 0; j < (heavy ? 10 : 7); j++) {
      const begin = tail + (0.18 + 0.48 * hash(j, 18)) * (end - tail),
        finish = mix(begin, end, 0.57 + hash(j, 4) * 0.43);
      const L = R - 3.5 - W * (0.24 + hash(j, 4) * 1.39);
      const brush = trace(19, (z) => at(mix(begin, finish, z), L + sin(z * PI) * 1.6 + (1 - z) * 2));
      ribbon(
        brush,
        (z) => sin(PI * z) * (j % 3 ? 1.1 : 2.05),
        j % 3 ? metal : lineLight,
        (j % 3 ? 0.55 : 0.86) * flash,
      );
      path(brush, j % 2 ? lineLight : force, 0.44 * k);
    }
    for (let j = 0; j < 3; j++) {
      const level = R - W * (0.68 + 0.48 * j),
        l = mix(tail, end, 0.7 - 0.16 * j);
      const hairline = trace(14, (z) => at(mix(tail, l, z), level - 1.6 * sin(z * PI)));
      path(hairline, force, (j === 1 ? 0.87 : 0.55) * k);
    }
    if (t < 5) {
      const q = end - 0.014,
        z = max(tail, q - 0.27);
      const tip = at(q, R),
        near = at(q - 0.076, R - W * 0.24),
        heel = at(z, R - W * 1.22);
      const back = at(q - 0.141, R - W * 0.86),
        notch = at(q - 0.029, R - W * 0.52);
      // The actor already carries the physical blade. Keep this bright bevel
      // tangent to its wake, so it never reads like a second sword.
      poly([tip, near, heel, back, notch], dark, 0.85 * flash);
      poly([tip, at(z, R - 1), back, notch], lineLight, 0.85 * flash);
      poly([near, back, heel], heavy ? brass : steel, 0.86 * flash);
      path([at(z, R - 0.6), near, tip], star, 0.97 * flash);
      path([tip, notch, back], metal, 0.92 * flash);
      for (let j = 0; j < 5; j++) {
        const A = axisAt(q),
          L = R - 1.6 - j * 1.82;
        const P = at(q - 0.02 * j, L);
        const B = polar(...P, A + bend * 1.54, 2 + hash(j, t) * 6);
        line(...P, ...B, j % 2 ? lineLight : force, flash * 0.85);
      }
      if (t < 3) spark(...tip, heavy ? 7 : 4, heavy ? 4 : 3, lineLight, 0.95 * flash);
    }
  }
  if (heavy && t < 10) {
    // A second thin pressure front peels off from the central cut.
    const p = ease((t + 1) / 7),
      m = sat((10 - t) / 6),
      a = axis + 0.09;
    const l = R * (0.57 + 0.42 * p),
      wide = (0.24 + 0.48 * p) * span;
    const drawing = (z: number, n: number) => polar(u, v, a + (z - 0.5) * wide, l - n - 6 * abs(z - 0.5));
    const q = trace(39, (z) => drawing(z, 0));
    ribbon(q, (z) => sin(z * PI) * 3.1 * (1 - p * 0.81), orange, m * 0.58);
    path(q, warm, m * 0.98);
    for (const s of [-1, 1]) {
      const pts = trace(23, (z) => drawing(0.5 + s * 0.46 * z, 2 + 5 * z));
      path(pts, gold, m * 0.82);
    }
    for (let j = 0; j < 18; j++) {
      const q = hash(j, 12),
        s = t / (5 + 8 * hash(j, 22));
      if (s > 1) continue;
      const a = axis + span * (q - 0.5) * 0.84,
        L = R * (0.45 + 0.52 * ease(s));
      const X = polar(u, v, a, L),
        back = polar(u, v, a, L - (1 - s) * (5 + 10 * hash(j, 6)));
      line(...back, ...X, j % 2 ? gold : lineLight, 0.81 * (1 - s));
    }
  }
  // Share one short impact per target; secondary contacts carry far less debris.
  const hits = e.hits;
  for (const [idx, h] of hits.entries()) {
    const X = round(h.x - cameraX),
      Y = round(h.y - cameraY),
      A = axis + bend * (heavy ? 1.04 : 0.75);
    const strength = (idx === 0 ? 1 : 0.65) * sat((12 - t) / 4);
    if (t < 4) {
      const L = (heavy ? 18 : 10) * (1 - t / 4);
      line(...polar(X, Y, A, -L), ...polar(X, Y, A, L), lineLight, strength);
      line(...polar(X, Y, A + 0.06, -L), ...polar(X, Y, A + 0.06, L), metal, strength * 0.7);
      spark(X - 3, Y, heavy ? 12 - t * 2 : 6 - t, heavy ? 6 : 4, metal, (1 - t / 4) * strength);
    }
    for (let j = 0; j < (idx > 0 ? 3 : heavy ? 17 : 8); j++) {
      const L = 6 + hash(j, 8) * 6,
        p = t / L;
      if (p >= 1) continue;
      const b = A + (hash(j, 3) - 0.5) * 2.1 + (j % 3 ? PI : 0);
      const s = (0.38 + hash(j, 5) * 0.62) * (heavy ? 29 : 19) * ease(p);
      const [xx, yy] = polar(X, Y, b, s + 4),
        fall = 0.108 * t * t;
      const start = polar(xx, yy + fall, b, -(1 - p) * (3 + hash(j, 10) * 4));
      line(...start, xx, yy + fall, p > 0.55 ? brass : lineLight, strength * (1 - p));
      dot(xx, yy + fall, heavy ? gold : blueSteel, strength * sat(1.6 - 1.6 * p));
    }
    if (!heavy || idx > 0 || t === 0) continue;
    const p = sat((t - 1) / 12),
      f = sat((t - 1) / 4),
      Y0 = Y + 9;
    for (const side of [-1, 1]) {
      for (let n = 0; n < 3; n++) {
        const v = n - 1,
          L = (20 - 6 * abs(v)) * ease(f + 0.1);
        const pts: Point[] = [
          [X, Y0],
          [X + side * L * 0.37, Y0 + v * 4],
          [X + side * L * 0.59, Y0 + v * 3 - 1],
          [X + side * L, Y0 + v * 8 + 1],
        ];
        path(
          pts.map(([x, y]) => [x, y + 1]),
          "#4a2836",
          strength * 0.76,
        );
        path(pts, t < 5 ? gold : ochre, (1 - p) * strength);
      }
      for (let j = 0; j < 10; j++) {
        const h = hash(j, side + 3),
          life = 6 + hash(j, 13) * 7,
          q = (t - 1) / life;
        if (q > 1) continue;
        const sx = X + side * (3 + j * 0.82 + (7 + h * 13) * ease(q)),
          sy = Y0 - sin(q * PI) * (0.4 + hash(j, 33)) * (j < 6 ? 10 : 6);
        const w = j % 3 ? 2 : 3;
        dot(sx, sy + 1, steelD, strength, w + 1, 2);
        dot(sx, sy, t < 5 ? ochre : "#967467", strength, w, 2);
        dot(sx, sy, t < 4 ? warm : brass, strength, w - 1, 1);
      }
    }
  }
}
