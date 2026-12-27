/** Integer world-pixel brush for the 480×270 attack layers. No random game state. */
export type Point = [number, number];
export type Brush = ReturnType<typeof createBrush>;

export function createBrush(g: CanvasRenderingContext2D) {
  const { abs, round, sin, cos, hypot, max, min, floor, PI } = Math,
    tau = 2 * PI;
  const sat = (v: number) => min(1, max(0, v)),
    mix = (u: number, v: number, t: number) => u + (v - u) * t,
    ease = (t: number) => 1 - (1 - sat(t)) ** 2;
  const hash = (j: number, n = 0) => {
    let a = Math.imul((j | 0) + n * 377 + 9599, 0x9e3779b1);
    a = Math.imul(a ^ (a >>> 16), 0x21f0aaad);
    a = Math.imul(a ^ (a >>> 15), 0x735a2d97);
    return ((a ^ (a >>> 15)) >>> 0) / 4294967296;
  };
  const warm = "#fff6c0",
    star = "#fffef3",
    gold = "#ffcc52",
    orange = "#ff792e",
    red = "#bd3434",
    cool = "#e6ffff",
    ice = "#91eeff",
    sky = "#43bbf1",
    cyan = "#53ebdd",
    deep = "#1e578c",
    lilac = "#eacaff",
    violet = "#b280fe",
    grape = "#7549da",
    iris = "#453185",
    night = "#191738";
  let color = "",
    opacity = -1;
  function pen(c: string, a = 1) {
    a = sat(a);
    if (c !== color) {
      g.fillStyle = c;
      color = c;
    }
    if (opacity !== a) {
      g.globalAlpha = a;
      opacity = a;
    }
  }
  function dot(u: number, v: number, c: string, a = 1, w = 1, h = w) {
    if (a <= 0.007) return;
    pen(c, a);
    g.fillRect(round(u), round(v), round(w), round(h));
  }
  function line(u: number, v: number, e: number, f: number, c: string, a = 1) {
    if (a <= 0.007) return;
    let X = round(u),
      Y = round(v);
    e = round(e);
    f = round(f);
    const dx = abs(e - X),
      dy = -abs(f - Y),
      sx = X < e ? 1 : -1,
      sy = Y < f ? 1 : -1;
    if (
      !Number.isFinite(dx + dy) ||
      Math.max(X, e) < 0 ||
      Math.max(Y, f) < 0 ||
      Math.min(X, e) >= g.canvas.width ||
      Math.min(Y, f) >= g.canvas.height
    )
      return;
    pen(c, a);
    let err = dx + dy;
    for (;;) {
      g.fillRect(X, Y, 1, 1);
      if (X === e && Y === f) return;
      const b = err * 2;
      if (b >= dy) {
        err += dy;
        X += sx;
      }
      if (b <= dx) {
        err += dx;
        Y += sy;
      }
    }
  }
  function path(pts: readonly Point[], c: string, a = 1, loop = false) {
    for (let j = 1; j < pts.length; j++) line(...pts[j - 1], ...pts[j], c, a);
    if (loop) line(...pts[pts.length - 1], ...pts[0], c, a);
  }
  // Scanline fills keep the silhouettes sharp even at half speed and wide zoom.
  function poly(pts: readonly Point[], c: string, a = 1) {
    if (a <= 0.007) return;
    let lo = g.canvas.height,
      hi = 0;
    for (const p of pts) {
      lo = min(lo, p[1]);
      hi = max(hi, p[1]);
    }
    pen(c, a);
    for (let row = max(0, round(lo)); row < min(g.canvas.height, round(hi)); row++) {
      const nodes = [],
        y = row + 0.5;
      for (let j = 0; j < pts.length; j++) {
        const q = pts[j],
          b = pts[(j + 1) % pts.length];
        if (q[1] > y !== b[1] > y) nodes.push(round(q[0] + ((y - q[1]) * (b[0] - q[0])) / (b[1] - q[1])));
      }
      nodes.sort((u, v) => u - v);
      for (let n = 1; n < nodes.length; n += 2) g.fillRect(nodes[n - 1], row, max(1, nodes[n] - nodes[n - 1]), 1);
    }
  }
  function oval(u: number, v: number, w: number, h: number, c: string, a = 1) {
    if (a <= 0.007 || w <= 0 || h <= 0) return;
    pen(c, a);
    for (let j = -floor(h); j <= floor(h); j++) {
      const X = round(w * Math.sqrt(max(0, 1 - (j * j) / (h * h))));
      g.fillRect(round(u) - X, round(v) + j, 2 * X + 1, 1);
    }
  }
  const polar = (u: number, v: number, a: number, t: number): Point => [u + t * cos(a), v + t * sin(a)];
  function arc(u: number, v: number, w: number, h: number, s: number, e: number, c: string, a = 1, tilt = 0) {
    if (a <= 0.007 || w < 0.6) return;
    pen(c, a);
    let prevx = -100,
      prevy = -100;
    const n = max(2, Math.ceil(abs(s - e) * max(w, h) * 1.33));
    for (let j = 0; j <= n; j++) {
      const t = mix(s, e, j / n),
        xx = cos(t) * w,
        yy = sin(t) * h;
      const X = round(u + xx - yy * tilt),
        Y = round(v + yy + xx * tilt);
      if (X !== prevx || Y !== prevy) g.fillRect(X, Y, 1, 1);
      prevx = X;
      prevy = Y;
    }
  }
  function gem(X: number, Y: number, w: number, h: number, c: string, a: number, inside?: string) {
    const pts: Point[] = [
      [X, Y - h],
      [X + w, Y],
      [X, Y + h],
      [X - w, Y],
    ];
    if (inside) poly(pts, inside, a);
    path(pts, c, a, true);
  }
  function spark(u: number, v: number, w: number, h: number, c: string, a = 1) {
    for (let j = 1; j <= max(w, h); j++)
      for (const s of [-1, 1]) {
        if (j <= w) dot(u + s * j, v, c, (1 - (0.68 * j) / w) * a);
        if (j <= h) dot(u, v + s * j, c, (1 - (0.68 * j) / h) * a);
      }
    if (max(w, h) > 4) gem(u, v, 2, 2, c, 0.66 * a, c);
    dot(u, v, star, a);
  }
  // Tapered stroke with a hand-sampled centreline. Width is a half-width profile.
  function ribbon(pts: readonly Point[], width: (phase: number) => number, c: string, a = 1) {
    const left: Point[] = [],
      right: Point[] = [];
    for (let j = 0; j < pts.length; j++) {
      const q = pts[max(0, j - 1)],
        b = pts[min(j + 1, pts.length - 1)];
      const dx = b[0] - q[0],
        dy = b[1] - q[1],
        u = width(j / (pts.length - 1)) / (hypot(dx, dy) || 1);
      const [x, y] = pts[j];
      left.push([x - dy * u, y + dx * u]);
      right.unshift([x + dy * u, y - dx * u]);
    }
    poly(left.concat(right), c, a);
  }
  const trace = (n: number, fn: (t: number) => Point) => Array.from({ length: n + 1 }, (_, j) => fn(j / n));
  return {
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
    cyan,
    deep,
    lilac,
    violet,
    grape,
    iris,
    night,
    dot,
    line,
    path,
    poly,
    oval,
    polar,
    arc,
    gem,
    spark,
    ribbon,
    trace,
  };
}
