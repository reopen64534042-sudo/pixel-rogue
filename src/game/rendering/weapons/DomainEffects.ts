import type { GameCore } from "../../core/GameCore";
import { domainFieldRadius } from "../../core/DomainSystem";
import { DOMAIN } from "../../data/domain";
import type { Brush, Point } from "./PixelBrush";

export function drawWell(
  brush: Brush,
  core: GameCore,
  cameraX: number,
  cameraY: number,
  many: boolean,
  release: { x: number; y: number; at: number } | null,
) {
  const { abs, round, sin, cos, hypot, min, pow, floor, PI } = Math;
  const {
    tau,
    sat,
    mix,
    ease,
    hash,
    star,
    cool,
    ice,
    sky,
    cyan,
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
    arc,
    spark,
    ribbon,
    trace,
  } = brush;
  const d = core.domain,
    i = Math.floor(core.time * 30);
  const px = (point: { x: number }) => Math.round(point.x - cameraX),
    py = (point: { y: number }) => Math.round(point.y - cameraY);
  const x = px(core.player),
    y = py(core.player);
  const sea = "#81e1ff",
    blue = "#6382f7",
    aura = "#a96cff",
    mulberry = "#542985",
    edge = "#f5ddff",
    velvet = "#0d0a20",
    rose = "#ffabd5";
  function field(u: number, v: number, R: number, serial: number, fade: number) {
    if (R < 2) return;
    const q = (serial % 3) * 0.57,
      spin = serial % 2 ? -1 : 1,
      w = R / 66.125;
    const k = i * 0.009 * spin + q;
    const m = fade * (d.collapse ? 0.78 : d.blackHole ? 0.52 : 1) * sat(w * 2.5) * (many ? 0.88 : 1);
    const at = (n: number, l: number) => polar(u, v, n, R * l);
    // Thin boundary anchored to the sampled field radius. The interior uses
    // rotating, inscribed seals with gaps so overlapping fields stay legible.
    oval(u, v, R - 0.9, R - 0.9, iris, 0.13 * m);
    for (let j = 0; j < 6; j++) {
      const a = k + (j * tau) / 6;
      const Q = (s: number, t: number) => at(a + s, t);
      const A = Q(0, 0.943),
        B = Q(PI / 3, 0.943);
      arc(u, v, R, R, a + 0.083, a + PI / 3 - 0.083, blue, 0.76 * m);
      arc(u, v, R - 1, R - 1, a + 0.1, a + 0.35, lilac, 0.9 * m);
      arc(u, v, R - 1, R - 1, a + 0.8, a + 0.94, sea, 0.67 * m);
      arc(u, v, R - 4, R - 4, a + 0.23, a + 0.83, grape, 0.66 * m);
      if (w < 0.4) continue;
      line(...A, ...B, violet, m * 0.52);
      path([Q(-0.18, 0.974), Q(0, 0.76), Q(0.18, 0.974)], violet, 0.68 * m);
      const gempts = [Q(0, 0.996), Q(0.068, 0.912), Q(0, 0.819), Q(-0.068, 0.912)];
      poly(gempts, iris, 0.87 * m);
      path(gempts, j % 2 ? sea : lilac, m * 0.96, true);
      dot(...Q(0, 0.92), cool, 0.87 * m);
      for (let b = 1; b <= 3; b++) {
        line(...Q(0.2 + b * 0.16, 0.995), ...Q(0.2 + b * 0.16, b % 2 ? 0.976 : 0.94), j % 2 ? blue : lilac, 0.84 * m);
      }
      if (w > 0.58) {
        const a1 = a - 0.34 - k * 1.83,
          rad = 0.57;
        const s = at(a1, rad),
          t = at(a1 + tau / 3, rad);
        line(...s, ...t, blue, m * 0.26);
        const tip = at(a1, rad + 0.055);
        path([at(a1 - 0.22, rad - 0.05), tip, at(a1 + 0.22, rad - 0.05)], j % 2 ? sea : violet, m * 0.65);
        if (j % 2 === 0) dot(...tip, lilac, m);
        const a2 = a + i * 0.019 * spin;
        arc(u, v, R * 0.48, R * 0.48, a2 + 0.09, a2 + 0.52, violet, m * 0.37);
      }
    }
    // Staggered pinpoints are carried by the orbit, never random per frame.
    for (let j = 0; j < 16; j++) {
      const l = hash(j, 18),
        a = hash(j, 21) * tau + i * 0.011 * spin;
      const p = at(a, 0.18 + l * 0.78),
        alpha = (0.57 + 0.43 * sin(j * 2.5 + i * 0.23)) * m;
      if (j % 7 === 0 && w > 0.49) spark(...p, 2, 3, sea, 0.83 * alpha);
      else dot(...p, j % 2 ? lilac : sky, alpha * 0.89);
    }
  }
  if (d.deployment) {
    const u = px(d.deployment),
      v = py(d.deployment),
      p = sat(d.deployment.age / DOMAIN.deploy);
    const R = 5 + ease(p) * 14;
    for (let j = 0; j < 4; j++) {
      const a = (j * PI) / 2 + i * 0.087;
      path(
        [polar(u, v, a - 0.48, R * 0.82), polar(u, v, a, R), polar(u, v, a + 0.48, R * 0.82)],
        j % 2 ? lilac : sea,
        0.9,
      );
      const b = polar(u, v, a, R * 0.94);
      line(...b, ...polar(u, v, a, R * 0.75), edge, 0.93);
    }
    for (let j = 0; j < 6; j++) {
      const P = (p + 0.078 * j) % 1;
      const q = trace(4, (z) => [
        mix(x - 2, u, P - z * 0.019),
        mix(y - 9, v, P - z * 0.019) - sin((P - z * 0.019) * PI) * 12,
      ]);
      path(q, j % 2 ? blue : aura, 0.54);
      dot(...q[0], sea, 0.92);
    }
  }
  for (const [j, f] of d.fields.entries()) {
    const t = floor(f.age * 30),
      u = px(f),
      v = py(f);
    const radius = domainFieldRadius(core, f) * min(1, f.age / 0.16);
    field(u, v, radius, j, min(1, (f.life - f.age) / 0.3));
    if (d.collapse || t > 6) continue;
    const p = 1 - t / 7;
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3 + t * 0.03;
      const P = polar(u, v, a, 11 + t * 6);
      line(...P, ...polar(u, v, a, 13 + t * 7), j % 2 ? lilac : cyan, 0.8 * p);
      if (j % 2 === 0) spark(...P, 2, 3, edge, 0.75 * p);
    }
  }
  if (d.collapse) {
    const tick = (d.collapse.age * 11) / DOMAIN.collapse;
    const u = px(d.collapse),
      v = py(d.collapse),
      p = sat((tick + 0.3) / 11);
    for (const [index, q] of d.fields.entries()) {
      const sx = round(q.fromX - cameraX),
        sy = round(q.fromY - cameraY),
        dx = sx - u,
        dy = sy - v,
        L = hypot(dx, dy);
      if (L < 6) continue;
      for (let m = -2; m <= 2; m++) {
        const end = sat((tick + 2.2 - abs(m) * 1.1) / 10),
          start = sat((tick - 3.7 - abs(m) * 1.1) / 9);
        const turn = (-(index % 2) * 2 + 1) * (11 + 7.4 * m);
        const at = (z: number): Point => [
          mix(sx, u, z) + (dy / L) * turn * sin(PI * z),
          mix(sy, v, z) - (dx / L) * turn * sin(PI * z),
        ];
        const pts = trace(18, (z) => at(mix(start, end, z)));
        ribbon(pts, (z) => sin(PI * z) * 1.58, m === 0 ? blue : grape, 0.61);
        path(pts, m === 0 ? edge : m === 2 ? sea : violet, 0.73 - 0.13 * abs(m));
        if (end < 0.96) spark(...pts[pts.length - 1], 2, 2, m === 0 ? star : sea, 0.85);
      }
    }
    for (let j = 0; j < 19; j++) {
      const q = (j * 0.287 + p * 0.92) % 1,
        a = j * 2.39 + q * 1.86,
        L = 48 * (1 - q) ** 2 + 6;
      line(...polar(u, v, a, L + 4), ...polar(u, v, a + 0.07, L), j % 3 ? lilac : sky, 0.77 * (1 - q));
    }
    const S = 6 + 8 * p;
    oval(u, v, S, S, velvet, 0.74);
    arc(u, v, S, S, 0, tau, edge, 0.93);
    for (let j = 0; j < 3; j++) {
      const a = i * 0.24 + (tau / 3) * j;
      arc(u, v, S + 3, S + 3, a, a + 1.34, sea, 0.93);
    }
  }
  if (d.blackHole) {
    const h = d.blackHole,
      age = h.age * 30,
      u = px(h),
      v = py(h),
      R = h.stats.holeR;
    const size = 1 + 0.25 * Math.exp(-age * 0.3) + 0.037 * sin(age * 0.43);
    const H = 20.25 * size,
      tilt = -0.27,
      spin = age * 0.148;
    const orbit = (a: number, L: number, s = 0.264): Point => [
      u + L * (cos(a) - s * sin(a) * tilt),
      v + L * (cos(a) * tilt + s * sin(a)),
    ];
    // Deep sky, bent starlight and debris. The symmetric gameplay radius stays
    // legible at its outer edge while the bright disk has its own tilted plane.
    oval(u, v, R, R, "#171141", 0.28);
    for (let j = 0; j < 8; j++) {
      const b = spin * 0.22 + (j * PI) / 4;
      arc(u, v, R, R, b + 0.04, b + 0.52, blue, 0.55);
      arc(u, v, R - 1, R - 1, b + 0.08, b + 0.23, sea, 0.53);
      const pts = trace(21, (z) => polar(u, v, b + z * 1.59, R * (0.96 - 0.61 * z * z)));
      ribbon(pts, (z) => 0.4 + sin(z * PI) * 1.66, grape, 0.21);
      path(pts.slice(2, 16), j % 2 ? blue : violet, 0.41);
    }
    for (let j = 0; j < 78; j++) {
      const k = (hash(j, 4) + age * (0.009 + 0.025 * hash(j, 6))) % 1;
      const L = H + (R - H) * (1 - k * k),
        a = hash(j, 10) * tau + spin * 0.34 + k * 1.1;
      const pos = polar(u, v, a, L);
      const alpha = sat(1.3 - 1.6 * abs(k - 0.5)) * (0.74 + 0.26 * sin(i * 0.34 + j));
      if (j % 17 === 0) spark(...pos, 2, 3, ice, alpha);
      else if (j % 3 === 0) line(...pos, ...polar(u, v, a - 0.064, L + 1.7), j % 2 ? blue : violet, alpha);
      else dot(...pos, j % 2 ? sea : lilac, alpha);
    }
    function disk(front: boolean) {
      const st = front ? 0 : PI;
      const layers = [
        [49, 0.228, 4.5, iris, 0.66],
        [45, 0.26, 3.2, grape, 0.82],
        [40, 0.254, 2.5, aura, 0.95],
        [37, 0.25, 1.5, rose, 0.94],
        [36, 0.24, 0.69, edge, 0.97],
        [28, 0.24, 1.25, sea, 0.73],
      ] as const;
      for (const [L, s, h, c, a] of layers) {
        const pts = trace(77, (z) => orbit(st + z * PI, L * size, s));
        ribbon(pts, (z) => h * (0.42 + 0.62 * sin(z * PI)), c, a);
        if (h < 1) path(pts, c, a);
      }
      for (let j = 0; j < 32; j++) {
        const L = (25 + hash(j, 6) * 27) * size;
        const a = (spin * (1.51 - L / 61) + hash(j, 9) * tau) % tau;
        if (a < PI !== front) continue;
        const length = 0.08 + 0.42 * hash(j, 58);
        const pts = trace(12, (z) => orbit(a + z * length, L, 0.23 + hash(j, 33) * 0.062));
        path(pts, [edge, sea, violet, rose][j % 4], 0.61 + 0.26 * sin(j + spin * 2));
      }
    }
    disk(false);
    for (let j = 0; j < 3; j++) {
      const W = H + 5 - 1.9 * j,
        h = H + 6 - j * 2;
      arc(u, v, W, h, PI + 0.32, 2 * PI - 0.48, [blue, violet, lilac][j], 0.69, tilt * 0.65);
    }
    oval(u, v, H + 3, H + 3, mulberry, 0.81);
    oval(u, v, H + 0.8, H + 0.8, "#080817", 1);
    for (let j = 0; j < 3; j++) arc(u, v, H + 2.2 - j, H + 2.2 - j, -3.31, 2.71, [grape, aura, lilac][j], 0.98);
    arc(u, v, H + 1, H + 1, PI * 1.05, PI * 1.81, star, 0.98);
    arc(u, v, H - 2, H - 2, PI * 0.31, PI * 0.83, blue, 0.62);
    // Lensed arc above the shadow and secondary arc underneath the front band.
    for (const s of [-1, 1]) {
      const lens = (z: number): Point => {
        const t = 2 * z - 1;
        const xx = t * H * 1.71,
          yy = s * H * (0.17 + (s < 0 ? 1.02 : 0.85) * pow(1 - t * t, 2.19));
        return [u + xx - yy * tilt, v + yy + xx * tilt];
      };
      const pts = trace(62, lens);
      ribbon(pts, (z) => sin(z * PI) * 3.1, violet, s < 0 ? 0.5 : 0.23);
      path(pts, s < 0 ? rose : blue, 0.92);
      path(
        pts.slice(13, 40).map(([x, y]) => [x, y + s]),
        s < 0 ? edge : sea,
        s < 0 ? 0.92 : 0.6,
      );
      for (let j = 0; j < 3; j++) {
        const k = 0.5 + 0.41 * sin(spin * 1.85 + j * 2.07);
        const [xx, yy] = lens(k);
        dot(xx, yy, star, 0.82);
      }
    }
    disk(true);
    const bright = orbit(2.84 + sin(age * 0.35) * 0.12, H * 2.1);
    spark(...bright, 4, 4, edge, 0.87);
    if (age < 6) {
      for (let j = 0; j < 14; j++) {
        const L = H + 5 + (R - H - 7) * ease(age / 5),
          a = (j * tau) / 14 + age * 0.07;
        const pos = polar(u, v, a, L);
        line(...pos, ...polar(u, v, a, L - 5 + age * 0.8), j % 2 ? sea : edge, 1 - age / 6);
      }
    }
  }
  if (release) {
    const t = floor((core.time - release.at) * 30),
      u = px(release),
      v = py(release),
      a = 1 - t / 9;
    oval(u, v, 13 * a, 10 * a, velvet, a);
    spark(u, v, round(32 * a), round(7 * a), lilac, a);
    for (let j = 0; j < 12; j++) {
      const angle = (tau * j) / 12,
        L = 9 + 33 * ease(t / 9);
      line(...polar(u, v, angle, L), ...polar(u, v, angle, L + 5 * a), j % 2 ? sea : violet, a);
    }
  }
  // Consolidate cuts at the same position instead of clipping a whole crowd to white.
  const cells = new Set<number>();
  for (const z of d.effects) {
    if (z.kind !== "slash" || z.target?.burrowState === "under") continue;
    const target = z.target && !z.target.dead ? z.target : z;
    const u = px(target),
      v = py(target),
      p = z.age / z.life,
      a = z.angle ?? 0,
      R = z.radius;
    if (p > 0.87) continue;
    const id = round(u / 11) * 1024 + round(v / 11) * 4 + Math.sign(a);
    if (cells.has(id)) continue;
    cells.add(id);
    const l = min(R + 4, 18),
      s = R * 0.2;
    const start = polar(u, v, a, -l * (1 - p)),
      end = polar(u, v, a, l * (0.74 + 0.3 * p));
    const pt = polar(u, v, a + PI / 2, s * 0.41);
    const strength = (1 - p) * (many ? 0.68 : 0.94);
    poly([start, pt, end, polar(u, v, a - PI / 2, s * 0.44)], violet, strength);
    line(...start, ...end, edge, strength);
    if (p < 0.24) spark(...end, 2, 2, ice, strength);
  }
}
