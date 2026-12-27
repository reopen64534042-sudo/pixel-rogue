import type { MageElement } from "../../data/elementalMage";
import type { Brush, Point } from "./PixelBrush";

/** Windup follows current cast progress. After release the original element,
 * target and range stay frozen even if the wheel has already advanced. */
export function drawElement(
  brush: Brush,
  element: MageElement,
  x: number,
  y: number,
  u: number,
  v: number,
  R: number,
  t: number,
  progress: number | null,
  fast: boolean,
  many: boolean,
) {
  const { round, sin, cos, hypot, max, min, floor, PI } = Math;
  const {
    tau,
    sat,
    mix,
    ease,
    hash,
    star,
    warm,
    gold,
    orange,
    red,
    cool,
    ice,
    sky,
    deep,
    lilac,
    violet,
    grape,
    iris,
    dot,
    line,
    path,
    poly,
    oval,
    polar,
    gem,
    spark,
    ribbon,
    trace,
  } = brush;
  const fire = element === "fire",
    frost = element === "frost";
  const flame = "#ee441f",
    pink = "#ff9755",
    lapis = "#395cd8",
    whiteIce = "#ddffff",
    blue = "#727dff",
    mag = "#d778ff";
  const tone = fire ? gold : frost ? ice : lilac,
    shadow = fire ? flame : frost ? sky : violet,
    hot = fire ? warm : frost ? cool : "#fdf2ff";
  const ox = x + (u < x ? -14 : 14),
    oy = y - 7;
  function bolt(pts: Point[], p: number, hot: string, lit: string, w = 1) {
    if (p <= 0.01) return;
    if (w > 1) ribbon(pts, (z) => w * (1.6 - z * 0.72), grape, 0.36 * p);
    const moved: Point[] = pts.map(([x, y]) => [x - 1, y]);
    path(moved, lit, 0.82 * p);
    path(pts, hot, p);
    if (w > 1) {
      path(
        pts.map(([x, y]) => [x + 1, y]),
        lit,
        0.91 * p,
      );
      path(
        pts.map(([x, y]) => [x + 2, y]),
        blue,
        p * 0.52,
      );
    }
  }
  function frostline(u: number, v: number, b: number, s: number, alpha: number) {
    const p = polar(u, v, b, s),
      slope = hash(round(b * 10), 23) > 0.5 ? 1 : -1;
    const q = polar(u, v, b + 0.32 * slope, s * 0.47),
      r = polar(u, v, b - 0.14 * slope, s * 0.67);
    const half = polar(...q, b + 0.94 * slope, s * 0.27);
    const shape: Point[] = [[u, v], q, r, p];
    path(
      shape.map(([x, y]) => [x, y + 1]),
      lapis,
      alpha * 0.55,
    );
    path(shape, sky, alpha);
    line(...q, ...half, ice, 0.86 * alpha);
    if (alpha > 0.32) dot(...p, cool, alpha);
  }
  function ember(X: number, Y: number, L: number, w: number, phase: number, side: number, alpha: number) {
    if (L < 0.5 || alpha < 0.01) return;
    const coil = (t: number): Point => [
      X + side * (t * w * 0.84 + sin(t * 5.67 - phase) * w * 0.65 * t + sin(t * 4.37 + phase) * w * 0.31),
      Y - L * t,
    ];
    const thick = (t: number) =>
      w * (1 - t) ** 0.67 * (0.52 + 0.59 * sin((t + 0.12) * PI)) * (1 + 0.12 * sin(7 * t + phase));
    const spine = trace(13, coil);
    ribbon(spine, (t) => thick(t) * 1.18 + 1 - t, "#9c233c", alpha * 0.62);
    ribbon(spine, (t) => thick(t) * 1.11, flame, alpha * 0.95);
    ribbon(
      trace(11, (t) => coil(t * 0.89)),
      (t) => thick(t) * 0.87,
      orange,
      alpha,
    );
    ribbon(
      trace(8, (t) => coil(t * 0.64)),
      (t) => thick(t) * 0.58,
      gold,
      alpha,
    );
    ribbon(
      trace(8, (t) => coil(t * 0.4)),
      (t) => thick(t) * 0.31,
      warm,
      alpha,
    );
    const [U, V] = coil(0.77);
    dot(U, V, pink, alpha, 1, 2);
  }
  function crystal(X: number, Y: number, dx: number, dy: number, w: number, alpha: number, cut: number, split: number) {
    const L = hypot(dx, dy);
    if (L < 2 || alpha < 0.025) return;
    const nx = -dy / L,
      ny = dx / L;
    const pt = (f: number, s: number): Point => [X + f * dx + w * nx * s, Y + f * dy + w * ny * s];
    const a = pt(0.03, -0.57),
      b = pt(0.59 + cut, -1),
      c = pt(1, 0),
      d = pt(0.73 - cut, 1),
      e = pt(0, 0.52),
      q = pt(0.65, -0.18),
      f = pt(0.07, 0.03);
    const all = [a, b, c, d, e];
    poly(all, deep, alpha * 0.81);
    poly([a, b, q, f], sky, alpha * 0.89);
    poly([e, f, q, d], "#4868dd", alpha * 0.86);
    poly([q, c, d], "#65ddff", alpha * 0.86);
    poly([b, c, q], whiteIce, alpha);
    poly([q, pt(0.5, 0.85), pt(0.17, 0.21)], "#4cb2fa", alpha * 0.88);
    line(...a, ...b, ice, alpha);
    line(...b, ...c, cool, alpha);
    line(...c, ...d, ice, alpha);
    line(...d, ...e, sky, 0.91 * alpha);
    line(...q, ...f, ice, alpha * 0.75);
    line(...pt(0.26, -0.64), ...pt(0.5, -0.8), whiteIce, alpha * 0.78);
    if (split > 0.05) path([pt(0.47, -0.8), pt(0.39, 0), pt(0.5, 0.1), pt(0.44, 0.83)], whiteIce, alpha * split);
  }
  // During commitment only a moving spark connects source and target. The
  // three kinds of preparation use different paths, heights and silhouettes.
  if (progress !== null) {
    const p = progress,
      f = ease(min(1, p * 1.5)),
      a = 0.6 + 0.38 * p;
    const height = fire ? 14 : frost ? 1 : 44;
    const endX = u + (fire ? -9 : frost ? 0 : 7),
      endY = v - height;
    const fly = (l: number): Point => [mix(ox, endX, l), mix(oy, endY, l) - sin(l * PI) * (fire ? 18 : frost ? 7 : 12)];
    const [hx, hy] = fly(f);
    for (let j = 0; j < 3; j++) {
      const l = p * 4 + (j * tau) / 3;
      dot(ox + cos(l) * (7 - 4 * p), oy + sin(l) * (6 - 3 * p), tone, 0.59 * a);
    }
    spark(ox, oy, 2 + round(1.5 * sin(p * PI)), 3 + round(2 * sin(p * PI)), tone, a);
    if (f < 1) {
      const tail = trace(9, (z) => fly(max(0, f - z * (0.19 + 0.08 * sin(p * PI)))));
      ribbon(tail, (z) => 1.52 * (1 - z), shadow, 0.63);
      path(tail.slice(0, 6), tone, 0.8);
      dot(hx - 1, hy - 1, hot, 1, 3, 2);
      for (let j = 0; j < 5; j++) {
        const [X, Y] = fly(max(0, f - 0.05 * (j + 1)));
        dot(X + hash(j, 8) * 4 - 2, Y + sin(j * 3 + t * 0.57) * 3, tone, 0.73 - 0.09 * j);
      }
    }
    const k = sat((p - 0.25) * 1.5);
    if (!k) return;
    if (fire) {
      const cx = u - 9 + 6 * k,
        cy = v + 3;
      for (const s of [-1, 1]) {
        const a = s * (11 + 12 * (1 - k));
        const pts = trace(7, (z) => [u + a * (1 - z * 0.8), v + 7 - sin(z * PI) * 3 - z * 2]);
        path(pts, flame, k * 0.68);
        path(pts.slice(-4), gold, k);
        ember(cx + s * 11, cy, 3 + 10 * k, k * 2.9, t * 0.5 + s, s, k * 0.93);
      }
      for (let j = 0; j < 6; j++) {
        const q = (p * 0.96 + j / 6) % 1;
        dot(
          u + (j % 2 ? 1 : -1) * (8 + 10 * q),
          v + 5 - q * (7 + 6 * k),
          q < 0.5 ? gold : orange,
          0.87 * k * (1 - q * 0.61),
          1,
          2,
        );
      }
    } else if (frost) {
      for (let j = 0; j < 6; j++) {
        const b = PI / 6 + (j * tau) / 6;
        const q = polar(u, v, b, 29 - 10 * k);
        frostline(...q, b + PI, 3 + 9 * k, k * 0.8);
        if (k > 0.44) gem(...q, 1, 2, cool, k, sky);
      }
    } else {
      const X = endX + 2 * sin(4 * p),
        Y = endY + 4 * (1 - k);
      const size = 2 + 3 * k;
      for (const s of [-1, 1]) {
        const pts: Point[] = [
          [X + s * 18, Y + 2],
          [X + s * 11, Y - 2],
          [X + s * 13, Y + 2],
          [X + 3 * s, Y],
        ];
        bolt(pts, 0.84 * k, lilac, blue);
        path(
          [
            [X + s * 4, Y - 9],
            [X + s * 9, Y - 4],
            [X + s * 7, Y - 1],
          ],
          violet,
          0.75 * k,
        );
      }
      gem(X, Y, size + 3, size + 4, blue, k * 0.54, iris);
      gem(X, Y, size, size + 2, lilac, k, grape);
      spark(X, Y, 5, 6, hot, k);
      if (k > 0.56)
        for (const s of [-1, 1])
          bolt(
            [
              [u + 17 * s, v + 5],
              [u + 12 * s, v + 2],
              [u + 10 * s, v + 5],
              [u + 6 * s, v + 4],
            ],
            (k - 0.56) * 1.9,
            mag,
            blue,
          );
    }
    return;
  }
  const fade = fast ? sat((13 - t) / 4) : sat((17 - t) / 5);
  const intensity = fade * (many ? 0.93 : 1);
  const early = sat(1 - t / 6);
  if (t <= 3) spark(ox, oy, 6 - t, 5 - t, tone, 0.96 - 0.18 * t);
  if (fire) {
    // Heat first jets out along the floor, rolls up in two uneven curls,
    // then separates into drifting flecks rather than leaving a red disk.
    const rise = ease((t + 1) / 4),
      k = sat(t / 14);
    oval(u, v + 7, 23 * rise, 6, "#cc392a", 0.24 * (1 - k));
    for (let j = 0; j < 8; j++) {
      const b = (tau * (j + 0.42 * hash(j, 19))) / 8,
        L = R * (0.63 + 0.32 * hash(j, 42)) * ease((t + 1) / 6);
      const pt = (s: number, z = 0): Point => [u + L * s * cos(b + z), v + 6 + L * s * 0.42 * sin(b + z) - k * 3];
      const pts = [pt(0.22), pt(0.57, 0.18), pt(0.73, -0.12), pt(1)];
      path(pts, red, 0.72 * (1 - k));
      path(pts.slice(1), t < 5 ? gold : orange, (1 - k) * 0.86);
      if (j % 2 === 1) line(...pts[2], ...pt(0.85, 0.25), orange, (1 - k) * 0.73);
    }
    for (const [j, [side, dx, dy, H, W, delay]] of [
      [1, 10, 3, 35, 7, 0],
      [-1, 11, 6, 29, 7, 1],
      [-1, 19, 7, 19, 4, 0],
      [1, 21, 5, 23, 4.5, 2],
      [-1, 4, 8, 19, 4, 2],
      [1, 5, 8, 24, 5, 1],
    ].entries()) {
      const q = t - delay;
      if (q < 0) continue;
      const p = q / (11 + hash(j, 10) * 3);
      if (p >= 1) continue;
      const lift = ease((q + 1) / 4.8),
        L = H * lift * (1 - 0.8 * p * p);
      const X = u + side * dx * (0.55 + 0.53 * lift - 0.27 * p),
        Y = v + dy - 19 * p * p;
      const phase = p * 6.2 + j * 1.83;
      ember(X, Y, L, W * (0.72 + 0.43 * lift) * (1 - p * 0.71), phase, side, intensity * sat((1 - p) * 2.4));
    }
    for (let j = 0; j < 24; j++) {
      const h = hash(j, 42),
        dt = t - h * 3.5,
        p = dt / (8 + hash(j, 22) * 8);
      if (p < 0 || p >= 1) continue;
      const side = j % 2 ? 1 : -1;
      const X = u + side * (6 + hash(j, 2) * (8 + 16 * ease(p))) + 3 * sin(7 * p + j);
      const Y = v + 4 - h * 6 - (13 + 27 * hash(j, 9)) * (p + 0.32 * sin(PI * p));
      const a = sat((1 - p) * 2.5) * intensity;
      if (j % 5 === 0 && p < 0.76) gem(X, Y, 1, 2, orange, 0.86 * a, gold);
      else dot(X, Y, p < 0.53 ? gold : orange, a, 1, p < 0.45 ? 2 : 1);
    }
    if (t < 4) for (const s of [-1, 1]) spark(u + s * (9 + 3 * t), v + 5 - 2 * t, 6 - t, 8 - 2 * t, warm, early);
  } else if (frost) {
    const p = sat(t / 14),
      spread = ease((t + 2) / 5);
    for (let j = 0; j < 10; j++) {
      const b = (j * tau) / 10 + (hash(j, 9) * 0.3 - 0.15);
      frostline(u, v + 4, b, spread * (R - 5 * hash(j, 10)), sat((1 - p) * 1.36) * intensity);
    }
    for (const [j, [ox, oy, dx, dy, w, delay]] of [
      [-6, 5, -5, -40, 6, 0],
      [7, 7, 10, -33, 6, 1],
      [-13, 6, -13, -24, 5, 1],
      [13, 7, 17, -15, 4, 2],
      [-7, 9, -14, -7, 3, 2],
      [6, 11, 12, -11, 3, 1],
      [-1, 9, 4, -22, 4, 0],
    ].entries()) {
      const age = t - delay;
      if (age < 0) continue;
      const s = ease((age + 1) / 3.8),
        split = sat((age - 3.5) / 3),
        fall = ease((age - 6 - hash(j, 8) * 2) / 4);
      const phase = s * (1 - fall);
      const X = u + ox,
        Y = v + oy,
        alpha = 0.98 * sat(phase * 1.5) * intensity;
      crystal(X, Y, dx * phase, dy * phase, w * phase, alpha, 0.1 * (hash(j, 4) - 0.5), split);
      if (age === 2 || age === 3) spark(X + dx * phase, Y + dy * phase, 3, 5, whiteIce, 0.91 * intensity);
      if (age > 5 && age < 10) {
        const m = (age - 5) / 4;
        crystal(X + dx * (1 + 0.3 * m), Y + dy * 0.8 - 6 * m, dx * 0.32, dy * 0.25, w * 0.53, (1 - m) * 0.82, 0, 0);
      }
    }
    for (let j = 0; j < 21; j++) {
      const start = (j < 7 ? 0 : 5) + hash(j, 2) * 2.1,
        dt = t - start,
        k = dt / (6 + 5 * hash(j, 98));
      if (k < 0 || k >= 1) continue;
      const b = PI * (1.03 + 0.94 * hash(j, 21)),
        len = (8 + 21 * hash(j, 55)) * ease(k);
      const X = u + cos(b) * (8 + len),
        Y = v + (j < 7 ? 4 : -11) + sin(b) * len + 15 * k * k;
      const a = (1 - 0.74 * k) * intensity;
      if (j % 3 === 0) crystal(X, Y, cos(b) * 4, -5 + 6 * k, 1.5, a, 0, 0);
      else {
        dot(X, Y, ice, a, 1.6, 1.5);
        dot(X, Y - 1, cool, a);
      }
    }
  } else {
    // One strike, one short return stroke. Branches retreat instead of
    // covering the whole floor with a flashing light.
    const X = u + 7,
      Y = v - 44;
    for (const [delay, h, side] of [
      [0, 1, 1],
      [3, 0.78, -1],
    ]) {
      const q = t - delay;
      if (q < 0 || q > 6) continue;
      const a = [1, 1, 0.63, 0.39, 0.25, 0.14, 0.05][q] * intensity * h;
      const shape: Point[] =
        side === 1
          ? [
              [X, Y],
              [u - 8, v - 27],
              [u + 4, v - 28],
              [u - 9, v - 13],
              [u + 1, v - 15],
              [u - 4, v + 5],
            ]
          : [
              [X, Y],
              [u + 16, v - 32],
              [u + 9, v - 33],
              [u + 18, v - 19],
              [u + 10, v - 22],
              [u + 2, v + 3],
            ];
      ribbon(shape, (z) => 4.6 * (1 - z * 0.59), iris, a * 0.52);
      ribbon(shape, (z) => 2.7 * (1 - z * 0.55), violet, a * 0.86);
      bolt(shape, a, star, lilac, 2);
      const branch: Point[] =
        side === 1
          ? [shape[1], [u - 22, v - 22], [u - 18, v - 20], [u - 27, v - 10], [u - 23, v - 11], [u - 31, v + 2]]
          : [shape[3], [u + 26, v - 15], [u + 23, v - 11], [u + 32, v - 4]];
      bolt(branch, a * 0.83, ice, blue);
      if (side === 1)
        bolt(
          [
            [X + 1, Y],
            [u + 23, v - 31],
            [u + 16, v - 32],
            [u + 27, v - 19],
          ],
          a * 0.79,
          mag,
          grape,
        );
      spark(X, Y, 10 - q, 6 - q * 0.6, hot, a * 0.8);
      if (q < 3) gem(X, Y, 3 - q, 5 - q, lilac, a, star);
    }
    for (let j = 0; j < 7; j++) {
      const s = j % 2 ? 1 : -1,
        age = t - (j % 3);
      if (age < 0 || age > 9) continue;
      const a = intensity * sat(1 - age / 10);
      const L = (0.63 + 0.33 * hash(j, 57)) * R;
      const points = trace(6, (z) => [
        u + s * (3 + z * L),
        v + 5 + z * (hash(j, 6) * 26 - 11) + sin(j * 3 + z * 16) * 3,
      ]);
      bolt(points.slice(min(5, floor(age * 0.59))), a * 0.9, j % 3 ? lilac : sky, grape);
      if (age < 4) spark(...points[points.length - 1], 3, 4, ice, a * 0.72);
    }
    for (let j = 0; j < 15; j++) {
      const k = t / (7 + hash(j, 32) * 7);
      if (k >= 1) continue;
      const b = tau * hash(j, 9),
        s = R * (0.32 + 0.65 * hash(j, 86)) * ease(k);
      const X = u + cos(b) * s,
        Y = v + sin(b) * s - 8 * k;
      if (j % 4 === 0 && k < 0.78) spark(X, Y, 1, 2, lilac, (1 - k) * intensity);
      else line(X, Y, X + 1, Y - 2, blue, (1 - k) * intensity);
    }
  }
}
