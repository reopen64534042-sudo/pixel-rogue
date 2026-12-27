import type { WeaponEvent } from "../../core/types";
import type { Brush } from "./PixelBrush";

export function drawImpact(
  brush: Brush,
  e: Extract<WeaponEvent, { kind: "blast" }>,
  t: number,
  u: number,
  v: number,
  many: boolean,
) {
  const { sin, cos, max, PI } = Math;
  const { tau, sat, ease, hash, star, dot, line, poly, oval, polar, arc, spark } = brush;
  const a = e.angle,
    rad = e.radius,
    heat = sat(1 - t / 5),
    scale = e.micro ? 0.62 : many ? 0.8 : 1;
  const warm = e.ion ? brush.cool : brush.warm,
    gold = e.ion ? brush.ice : brush.gold,
    orange = e.ion ? brush.sky : brush.orange;
  const soot = e.ion
    ? ["#24273d", "#374566", "#576f96", "#5bb8e8", "#91eeff"]
    : ["#372933", "#624045", "#955249", "#d5804c", "#ffa950"];
  // Split the shell along the direction of travel. A hot core for two frames,
  // then an outward-moving broken front. Leave the actual target open.
  if (t < 10)
    for (const s of [-1, 1]) {
      const k = ease((t + 0.9) / 8),
        len = rad * (0.29 + 0.66 * k),
        ph = a + s * (0.89 + 0.36 * k);
      const aa = 0.76 * (1 - t / 10) * scale;
      arc(u, v, len, len, ph - 0.58, ph + 0.5, t < 3 ? warm : orange, aa);
      arc(u, v, len - 2, len - 2, ph - 0.33, ph + 0.32, gold, aa * 0.63);
      if (t > 1) arc(u, v, len + 0.8, len + 0.8, ph + 0.67, ph + 0.91, "#ffcf8c", aa * 0.67);
    }
  for (let j = 0; j < (e.micro ? 3 : 10); j++) {
    const h = hash(j, 14),
      s = j % 2 ? 1 : -1;
    const dt = t - h * 3.6;
    if (dt < 0) continue;
    const p = dt / (9 + hash(j, 1) * 5),
      w = max(0, 1 - p) ** 0.55;
    if (p >= 1) continue;
    const b = a + s * (0.78 + hash(j, 2) * 2.35);
    const dist = rad * (0.23 + 0.48 * ease(p) + 0.13 * h),
      X = u + cos(b) * dist,
      Y = v + sin(b) * dist - 8 * p * p;
    const rad2 = (3 + 3 * hash(j, 16)) * (0.5 + 0.6 * ease(4 * p)) * w;
    const al = scale * (0.68 - 0.55 * p) * sat((dt + 1) / 2.2);
    const tint = p < 0.2 ? 2 : 1;
    for (let q = 0; q < 3; q++) {
      const qx = X + (q - 1) * rad2 * 0.82,
        qy = Y + (q === 1 ? -1 : 1) * rad2 * 0.35,
        r = rad2 * (q === 1 ? 1 : 0.67);
      oval(qx, qy, r + 0.9, r + 0.7, soot[0], al * 0.8);
      oval(qx, qy - 1, r, r, soot[tint], al);
      arc(qx, qy - 1, r * 0.8, r * 0.8, b + PI - 0.82, b + PI + 0.8, soot[tint + 2], al * (1 - p));
    }
  }
  for (let j = 0; j < (e.micro ? 6 : 16); j++) {
    const t0 = t - hash(j, 1) * 1.5,
      life = 6 + hash(j, 3) * 8;
    if (t0 < 0 || t0 > life) continue;
    const k = t0 / life,
      angle = a + (j < 11 ? 1.46 : PI) * (hash(j, 5) * 2 - 1) + (j >= 11 ? PI : 0);
    const l = (0.11 + 0.88 * ease(k)) * (0.49 + 0.5 * hash(j, 8)) * rad;
    const [X, Z] = polar(u, v, angle, l),
      Y = Z + (0.09 * t0 * t0 - 1.01 * t0);
    const L = (j < 8 ? 9 : 5) * (1 - k) ** 2;
    line(X - L * cos(angle), Y - L * (sin(angle) - 0.45), X, Y, k < 0.51 ? gold : orange, scale * (1 - k));
    if (j % 3 === 0) {
      const s = k > 0.6 ? 1 : 2;
      dot(X - 1, Y, "#492939", scale, s + 1, 2);
      dot(X - 1, Y, k < 0.46 ? gold : "#ce6c34", scale, s + 1, 1);
    }
    dot(X, Y, k < 0.45 ? star : orange, sat(2 - 2 * k));
  }
  for (let j = 0; j < (e.micro ? 4 : 9) && t < 7; j++) {
    const b = a + (tau * (j + hash(j, 4) * 0.7)) / 9;
    const L = rad * (0.45 + hash(j, 9) * 0.4),
      front = L * (0.53 + ease(t / 6) * 0.45);
    const width = (1 + hash(j, 8) * 2.4) * sat(1 - t / 7),
      back = front * (0.1 + 0.9 * ease(t / 7));
    const p = polar(u, v, b, back),
      q = polar(u, v, b, front),
      z = polar(u, v, b, back - 1);
    poly(
      [polar(...p, b + PI / 2, width), q, polar(...p, b - PI / 2, width), z],
      t < 2 ? gold : orange,
      scale * (1 - t / 7),
    );
    line(...p, ...q, t < 2 ? warm : gold, heat * 0.87 * scale);
  }
  // Fast molten splinters pass just outside the monster silhouette. The
  // smoke keeps moving away while the weight of the shot carries forward.
  for (let j = 0; j < (e.micro ? 3 : 7); j++) {
    const dt = t - 0.37 * (j % 3),
      v0 = hash(j, 14),
      p = dt / (6.8 + v0 * 3.5);
    if (p < 0 || p > 1) continue;
    const b = a + (j % 2 ? 1 : -1) * (0.18 + v0 * 0.81);
    const L = (0.32 + 0.68 * ease(p * 1.8)) * rad * (0.82 + 0.28 * hash(j, 9)),
      drop = 0.16 * dt * dt - 0.88 * dt;
    const [X, Y] = polar(u, v, b, L);
    const S = polar(X, Y + drop, b, -(1 - p) * (4 + 4 * hash(j, 5)));
    line(...S, X, Y + drop, p < 0.37 ? warm : orange, (1 - p) * scale);
    dot(X, Y + drop + 1, "#703433", scale * (1 - p), 3, 1);
    dot(X, Y + drop, p > 0.5 ? orange : gold, scale * (1 - p * p), 2, 1);
    if (p < 0.42) dot(X + 1, Y + drop, star, scale);
  }
  if (e.micro) {
    if (t < 3) spark(u, v, 6 - t * 2, 4 - t, gold, heat);
  } else if (t < 4) {
    oval(u, v, 8 - 2 * t, 5 - t, e.ion ? brush.cyan : "#ff8227", heat * 0.75);
    spark(u, v, 15 - 3 * t, 10 - 2 * t, gold, heat);
    line(...polar(u, v, a, -8 + t), ...polar(u, v, a, 17 - 3 * t), star, heat);
    oval(u, v, 4 - t, 3 - t, warm, heat);
  }
}
