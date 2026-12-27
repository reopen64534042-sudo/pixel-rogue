import { PALETTE_HEX } from "../../data/palette";

export type Ctx = CanvasRenderingContext2D;
type Glyph = Readonly<Record<string, string>>;
const { abs, ceil, round, min, max, floor, sqrt, sin, cos, PI } = Math;
export const TAU = PI * 2;
export const clamp = (value: number, low = 0, high = 1) => max(low, min(high, value));
export const frac = (v: number) => v - floor(v);
export const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v));
export const W = PALETTE_HEX.white,
  G = PALETTE_HEX.gold;
export const ink = "#080d20",
  slate = "#344864",
  sky = "#9cc3de",
  milk = "#fff7dc";

export function fill(c: Ctx, col: string | CanvasGradient, x: number, y: number, w = 1, h = 1) {
  c.fillStyle = col;
  c.fillRect(round(x), round(y), round(w), round(h));
}
export function stamp(c: Ctx, x: number, y: number, rows: readonly string[], pal: Glyph) {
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
export function vec(c: Ctx, col: string, x: number, y: number, X: number, Y: number, w = 1) {
  let n = max(1, ceil(max(abs(X - x), abs(Y - y))));
  for (let i = 0; i <= n; i++)
    fill(c, col, x + ((X - x) * i) / n - floor(w / 2), y + ((Y - y) * i) / n - floor(w / 2), w, w);
}
export function chain(c: Ctx, col: string, xy: number[], w = 1) {
  for (let i = 2; i < xy.length; i += 2) vec(c, col, xy[i - 2], xy[i - 1], xy[i], xy[i + 1], w);
}
export function poly(c: Ctx, col: string, ps: number[]) {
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
export function oval(c: Ctx, col: string, x: number, y: number, rx: number, ry = rx) {
  for (let i = -floor(ry); i <= ry; i++) {
    const a = floor(sqrt(max(0, 1 - (i * i) / ((ry + 0.3) * (ry + 0.3)))) * rx);
    fill(c, col, x - a, y + i, 2 * a + 1);
  }
}
export function arc(c: Ctx, col: string, x: number, y: number, r: number, a = 0, b = TAU, w = 1, ry = r) {
  const n = max(6, ceil(abs(b - a) * r * 1.25));
  for (let i = 0; i <= n; i++) {
    let f = a + ((b - a) * i) / n;
    fill(c, col, x + r * cos(f) - floor(w / 2), y + ry * sin(f) - floor(w / 2), w, w);
  }
}
export function gloss(c: Ctx, col: string, x: number, y: number, r = 2) {
  fill(c, col, x - r, y, 2 * r + 1);
  fill(c, col, x, y - r, 1, r * 2 + 1);
  if (r > 3) fill(c, col, x - 1, y - 1, 3, 3);
}
export function place(c: Ctx, x: number, y: number, flip: boolean, render: () => void) {
  c.save();
  c.translate(round(x), round(y));
  if (flip) c.scale(-1, 1);
  render();
  c.restore();
}
export function alpha(c: Ctx, k: number, render: () => void) {
  const a = c.globalAlpha;
  c.globalAlpha = a * clamp(k);
  render();
  c.globalAlpha = a;
}
export const glow = (c: Ctx, col: string, x: number, y: number, rx: number, ry = rx, power = 0.34) => {
  c.save();
  c.translate(round(x), round(y));
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, col);
  g.addColorStop(0.43, col + "85");
  g.addColorStop(1, col + "00");
  c.globalAlpha *= power;
  fill(c, g, -rx, -rx, rx * 2, rx * 2);
  c.restore();
};
export function rim(c: Ctx, x: number, y: number, w: number, h: number, col: string, inner: string) {
  if (inner) fill(c, inner, x, y, w, h);
  fill(c, col, x, y, w);
  fill(c, col, x, y + h - 1, w);
  fill(c, col, x, y, 1, h);
  fill(c, col, x + w - 1, y, 1, h);
}

function sheet(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const painter = canvas.getContext("2d");
  if (!painter) throw new Error("Weapon HUD requires a 2D canvas");
  painter.imageSmoothingEnabled = false;
  return painter;
}
// Sample the middle of each logical pixel. Small direct text is antialiased by the OS.
const hudTiles = new Map<string, HTMLCanvasElement>();
export function hudText(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  col: string = milk,
  align: "center" | "left" = "center",
) {
  const key = col + ":" + text;
  let tile = hudTiles.get(key);
  if (!tile) {
    const k = 3,
      src = sheet(720, 16 * k);
    src.font = 12 * k + 'px "Fusion Pixel 12px", monospace';
    src.textBaseline = "alphabetic";
    src.fillStyle = col;
    const width = ceil(src.measureText(text).width / k);
    src.fillText(text, 0, 12 * k);
    const out = sheet(width, 16);
    out.drawImage(src.canvas, 0, 0, width * k, 16 * k, 0, 0, width, 16);
    tile = out.canvas;
    hudTiles.set(key, tile);
  }
  c.drawImage(tile, round(x - (align === "left" ? 0 : tile.width / 2)), round(y - 12));
}
const contourCache = new WeakMap<readonly string[], string[]>();
export function outlined(c: Ctx, x: number, y: number, rows: readonly string[], palette: Glyph) {
  // Cache one dark, one-pixel border per glyph to keep it legible on bright floors.
  let shape = contourCache.get(rows);
  if (!shape) {
    const w = rows[0].length,
      h = rows.length,
      mat = Array.from({ length: h + 2 }, () => Array<string>(w + 2).fill("."));
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++)
        if (rows[j][i] !== ".") {
          mat[j + 1][i] = "#";
          mat[j + 1][i + 2] = "#";
          mat[j][i + 1] = "#";
          mat[j + 2][i + 1] = "#";
          mat[j + 1][i + 1] = "#";
        }
    shape = mat.map((line) => line.join(""));
    contourCache.set(rows, shape);
  }
  stamp(c, x - 1, y - 1, shape, { "#": ink });
  stamp(c, x, y, rows, palette);
}
