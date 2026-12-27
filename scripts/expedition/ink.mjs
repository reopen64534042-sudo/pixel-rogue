// Integer pixel art source for the expedition sheets. The generator needs only Node.
import { loadPalette, hexToRgb } from "../lib/palette.mjs";

const P = Object.fromEntries(loadPalette().map(({ key, hex }) => [key, hex]));
const { abs, round, min, max, floor, ceil, PI, cos, sin, sqrt } = Math,
  TAU = PI * 2;
const clamp = (x) => max(0, min(1, x));

/** Each frame has a separate buffer. A flipped stamp mirrors about its anchor. */
export function surface(width, height, strict = true) {
  const data = Buffer.alloc(width * height * 4);
  const colors = new Map();
  let dx = 0,
    dy = 0,
    sx = 1,
    sy = 1;
  const stack = [];
  return {
    data,
    width,
    height,
    globalAlpha: 1,
    fillStyle: "#000000",
    save() {
      stack.push([dx, dy, sx, sy, this.globalAlpha, this.fillStyle]);
    },
    restore() {
      [dx, dy, sx, sy, this.globalAlpha, this.fillStyle] = stack.pop();
    },
    translate(x, y) {
      dx += sx * x;
      dy += sy * y;
    },
    scale(x, y) {
      sx *= x;
      sy *= y;
    },
    fillRect(x, y, w, h) {
      if (!w || !h) return;
      if (!colors.has(this.fillStyle)) {
        if (!/^#[a-f\d]{6}$/i.test(this.fillStyle)) throw Error("Unmapped color " + this.fillStyle);
        colors.set(this.fillStyle, hexToRgb(this.fillStyle));
      }
      const rgb = colors.get(this.fillStyle);
      const x0 = dx + x * sx,
        x1 = x0 + w * sx,
        y0 = dy + y * sy,
        y1 = y0 + h * sy;
      const left = min(x0, x1),
        right = max(x0, x1),
        top = min(y0, y1),
        bottom = max(y0, y1);
      if (strict && (left < 0 || top < 0 || right > width || bottom > height))
        throw Error(`Stamp outside ${width}×${height} at ${left},${top} — ${right},${bottom}`);
      const a = this.globalAlpha;
      for (let yy = max(0, top); yy < min(bottom, height); yy++) {
        for (let xx = max(0, left); xx < min(right, width); xx++) {
          const i = 4 * (yy * width + xx);
          const under = ((1 - a) * data[i + 3]) / 255;
          const result = a + under;
          if (result <= 0) continue;
          for (let j = 0; j < 3; j++) data[i + j] = round((rgb[j] * a + data[i + j] * under) / result);
          data[i + 3] = round(result * 255);
        }
      }
    },
  };
}

const I = P.ink0,
  N = P.ink1,
  O = P.ink2,
  W = P.white,
  B = P.bone,
  S = P.sand,
  L = P.steelLight,
  M = P.steelMid,
  D = P.steelDark,
  G = P.gold,
  A = P.pGold,
  U = P.pBlue,
  V = P.pBlueDk,
  H = P.pBrown,
  Y = P.fireYellow,
  F = P.fireOrange,
  R = P.fireDeep,
  T = P.stoneDark,
  E = P.stoneRed,
  C = P.iceCyan,
  K = P.iceDeep,
  Z = P.psiViolet,
  Q = P.psiPurple;
const keys = {
  "#": I,
  x: N,
  o: O,
  w: W,
  b: B,
  s: S,
  l: L,
  m: M,
  d: D,
  g: G,
  a: A,
  u: U,
  v: V,
  h: H,
  y: Y,
  f: F,
  r: R,
  t: T,
  e: E,
  c: C,
  k: K,
  z: Z,
  q: Q,
  p: P.hpPink,
};
function fill(c, col, x, y, w = 1, h = 1) {
  c.fillStyle = col;
  c.fillRect(round(x), round(y), round(w), round(h));
}
function stamp(c, x, y, rows, pal = keys) {
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j];
    for (let i = 0; i < row.length; ) {
      const a = row[i],
        start = i;
      while (row[i] === a) i++;
      if (a !== "." && a !== " ") {
        if (!pal[a]) throw Error("Unknown pixel " + a);
        fill(c, pal[a], x + start, y + j, i - start);
      }
    }
  }
}
function vec(c, col, x, y, X, Y, w = 1) {
  let n = max(1, ceil(max(abs(X - x), abs(Y - y))));
  for (let i = 0; i <= n; i++)
    fill(c, col, x + ((X - x) * i) / n - floor(w / 2), y + ((Y - y) * i) / n - floor(w / 2), w, w);
}
function chain(c, col, xy, w = 1) {
  for (let i = 2; i < xy.length; i += 2) vec(c, col, xy[i - 2], xy[i - 1], xy[i], xy[i + 1], w);
}
function poly(c, col, ps) {
  let lo = 1e5,
    hi = -1e5;
  for (let i = 1; i < ps.length; i += 2) {
    lo = min(lo, ps[i]);
    hi = max(hi, ps[i]);
  }
  for (let y = ceil(lo); y < hi; y++) {
    const xs = [];
    for (let i = 0, j = ps.length - 2; i < ps.length; j = i, i += 2) {
      const a = ps[i + 1],
        b = ps[j + 1];
      if (a > y + 0.5 !== b > y + 0.5) xs.push(ps[i] + ((ps[j] - ps[i]) * (y + 0.5 - a)) / (b - a));
    }
    xs.sort((a, b) => a - b);
    for (let n = 1; n < xs.length; n += 2) fill(c, col, round(xs[n - 1]), y, round(xs[n]) - round(xs[n - 1]), 1);
  }
}
function oval(c, col, x, y, rx, ry = rx) {
  for (let i = -floor(ry); i <= ry; i++) {
    const a = floor(sqrt(max(0, 1 - (i * i) / ((ry + 0.3) * (ry + 0.3)))) * rx);
    fill(c, col, x - a, y + i, 2 * a + 1);
  }
}
function arc(c, col, x, y, r, a = 0, b = TAU, w = 1, ry = r) {
  const n = max(6, ceil(abs(b - a) * r * 1.25));
  for (let i = 0; i <= n; i++) {
    let f = a + ((b - a) * i) / n;
    fill(c, col, x + r * cos(f) - floor(w / 2), y + ry * sin(f) - floor(w / 2), w, w);
  }
}
function gloss(c, col, x, y, r = 2) {
  fill(c, col, x - r, y, 2 * r + 1);
  fill(c, col, x, y - r, 1, r * 2 + 1);
  if (r > 3) fill(c, col, x - 1, y - 1, 3, 3);
}
function place(c, x, y, flip, render) {
  c.save();
  c.translate(round(x), round(y));
  if (flip) c.scale(-1, 1);
  render();
  c.restore();
}
function alpha(c, k, render) {
  const a = c.globalAlpha;
  c.globalAlpha = a * clamp(k);
  render();
  c.globalAlpha = a;
}
function glow(c, col, x, y, rx, ry = rx, power = 0.34) {
  // Terrain only. Keep lighting on the same pixel grid as the masonry.
  for (let j = -ceil(ry); j <= ry; j++)
    for (let i = -ceil(rx); i <= rx; i++) {
      const r = Math.hypot(i / rx, j / ry);
      if (r < 1) alpha(c, (1 - r) * power, () => fill(c, col, x + i, y + j));
    }
}
function rim(c, x, y, w, h, col, inner) {
  if (inner) fill(c, inner, x, y, w, h);
  fill(c, col, x, y, w);
  fill(c, col, x, y + h - 1, w);
  fill(c, col, x, y, 1, h);
  fill(c, col, x + w - 1, y, 1, h);
}
function rnd(seed) {
  let state = seed >>> 0;
  return (a = 0, b = 1) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return a + (state / 4294967296) * (b - a);
  };
}

export {
  P,
  I,
  N,
  O,
  W,
  B,
  S,
  L,
  M,
  D,
  G,
  A,
  U,
  V,
  H,
  Y,
  F,
  R,
  T,
  E,
  C,
  K,
  Z,
  Q,
  keys,
  fill,
  stamp,
  vec,
  chain,
  poly,
  oval,
  arc,
  gloss,
  place,
  alpha,
  glow,
  rim,
  rnd,
};
