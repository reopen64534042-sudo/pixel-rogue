// The floor uses world coordinates. The upper panorama extends beyond the walkable rim.
import { surface, fill, vec, chain, poly, oval, arc, gloss, place, alpha, glow, rim, rnd } from "./ink.mjs";
import { BACKDROP_HEIGHT, WORLD } from "../../src/game/data/constants.ts";
const { abs, round, min, max, floor, ceil, PI, cos, sin, sqrt } = Math,
  TAU = PI * 2;
const W = WORLD.w,
  H = WORLD.h,
  X = W / 2,
  Y = H / 2;
const worlds = [
  null,
  {
    night: "#080f1b",
    far: "#132438",
    sky: "#426681",
    light: "#95ead9",
    mist: "#376579",
    pine: "#102635",
    haze: "#1e4251",
    joint: "#101a28",
    tile: ["#1a2a36", "#1d2d39", "#1b2937", "#1b2d39", "#1c2b39", "#1f303b"],
    cut: "#162331",
    lip: "#273a47",
    etch: "#304654",
    seal: "#324f5a",
    wall: ["#0b1320", "#142131", "#1c3040", "#304859", "#49676d", "#66888a"],
    metal: "#947c52",
    lit: "#68e7d5",
    hot: "#c1fff2",
    plant: ["#0b212b", "#12353b", "#23534d", "#337061", "#599175"],
  },
  {
    night: "#120e1a",
    far: "#371a2c",
    sky: "#ca5541",
    light: "#ffbe65",
    mist: "#793444",
    pine: "#241525",
    haze: "#572335",
    joint: "#181320",
    tile: ["#26212c", "#28232e", "#2b2530", "#2a242f", "#2c2430", "#302632"],
    cut: "#211b28",
    lip: "#3c2e38",
    etch: "#513642",
    seal: "#644033",
    wall: ["#100f1b", "#1d1825", "#302333", "#4b3240", "#754236", "#a55535"],
    metal: "#ac6038",
    lit: "#ff6c37",
    hot: "#ffda71",
    plant: ["#4a202a", "#77242a", "#b23729", "#e5582b", "#ff9b42"],
  },
  {
    night: "#0c091e",
    far: "#24184a",
    sky: "#504580",
    light: "#dfb0ff",
    mist: "#513280",
    pine: "#1a153a",
    haze: "#402c65",
    joint: "#12132b",
    tile: ["#1d1d39", "#20213f", "#22213e", "#1f1c37", "#231e3e", "#25203f"],
    cut: "#1a1934",
    lip: "#302d52",
    etch: "#423869",
    seal: "#544680",
    wall: ["#100d25", "#1a1634", "#252247", "#3f3263", "#59467c", "#8b70ac"],
    metal: "#b19167",
    lit: "#b291ff",
    hot: "#ffe8ff",
    plant: ["#251a46", "#4b2e78", "#7852b4", "#ad78de", "#d0b0fa"],
  },
];
function kite(c, col, x, y, w, h) {
  poly(c, col, [x, y - h, x + w, y, x, y + h, x - w, y]);
}
function crosscut(c, col, x, y, w, h) {
  chain(c, col, [x, y - h, x + w, y, x, y + h, x - w, y, x, y - h]);
}
function distant(c, k, p, r, center) {
  for (let i = 0; i < 26; i++) fill(c, p.far, 0, i * 3, 480, 3);
  for (let i = 0; i < 13; i++) alpha(c, (i + 1) / 15, () => fill(c, p.sky, 0, 3 * i, 480, 3));
  fill(c, p.sky, 0, 39, 480, 39);
  const bx = [0, 132, 380, 336][k],
    by = [0, 26, 26, 28][k];
  glow(c, p.light, bx, by, 110, 68, k === 2 ? 0.44 : 0.53);
  for (let i = 0; i < 108; i++) alpha(c, r(0.1, 0.82), () => fill(c, p.hot, r(0, 480), r(1, 41)));
  if (center && k !== 2) {
    oval(c, p.light, bx, by, k === 3 ? 23 : 15);
    if (k === 3) {
      oval(c, p.night, bx + 1, by - 2, 21);
      arc(c, p.lit, bx, by, 29, 0, PI * 2, 1, 4);
      for (let i = 0; i < 65; i++) fill(c, p.light, r(0, 480), r(0, 46));
      chain(c, p.mist, [70, 6, 95, 23, 109, 14, 164, 36, 216, 11, 240, 4, 291, 26, 339, 15]);
      for (const [x, y] of [
        [70, 6],
        [95, 23],
        [109, 14],
        [164, 36],
        [216, 11],
        [240, 4],
        [291, 26],
      ])
        gloss(c, p.hot, x, y, 2);
    } else {
      alpha(c, 0.3, () => {
        oval(c, p.sky, bx - 6, by + 2, 3);
        oval(c, p.sky, bx + 6, by - 7, 2);
      });
    }
  }
  for (let n = 0; n < 54; n++)
    alpha(c, r(0.1, 0.36), () => fill(c, n % 3 ? p.mist : p.light, r(-30, 470), r(22, 54), r(9, 62), r(1, 3)));
  for (let n = 0; n < 3; n++) {
    const col = [p.mist, p.haze, p.pine][n],
      y0 = [42, 53, 65][n];
    let prev = y0,
      dx = r(5, 14);
    for (let i = -24; i < 490; i += dx) {
      const h = y0 - r(-5, 10);
      poly(c, col, [i, prev, i + dx, h, i + dx, 79, i, 79]);
      prev = h;
    }
    if (center && n === 0 && k === 2) {
      poly(c, p.haze, [53, 51, 120, 11, 145, 12, 196, 48]);
      poly(c, p.pine, [57, 51, 118, 16, 128, 19, 142, 13, 198, 48]);
      for (let i = 0; i < 6; i++) {
        const xx = 120 + i * 4;
        chain(c, p.lit, [xx, 12, xx - 2, 20, xx + r(-9, 10), 29, xx + r(-20, 18), 37], (i % 2) + 1);
      }
      gloss(c, p.hot, 138, 13, 3);
      glow(c, p.lit, 134, 12, 48, 25, 0.8);
    }
    for (let i = 0; i < 24; i++) {
      const x = r(0, 480),
        y = y0 - r(4, 24);
      if (k === 1) {
        for (let a = 0; a < 4; a++) {
          const h = y + a * 4;
          poly(c, col, [x, h, x - 2 - a, h + 8, x + 3 + a, h + 8]);
        }
        fill(c, col, x - 1, y + 14, 2, 12);
      } else if (k === 2) {
        const w = r(3, 9);
        fill(c, col, x, y, w, 42);
        poly(c, col, [x, y, x + w, y - 6, x + w, y + 1]);
        if (i % 2) fill(c, p.mist, x + 1, y + 4, 1, 12);
      } else if (i % 4 === 1) {
        const w = r(5, 17);
        poly(c, col, [x - w, y, x + w, y - 3, x + 3, y + 6, x - 3, y + 14]);
        vec(c, p.mist, x - w, y, x + w, y - 3);
        fill(c, col, x - 2, y - 10, 4, 8);
        if (i % 8 === 1) fill(c, p.light, x, y - 5, 1, 2);
      }
    }
    if (k !== 3)
      for (const x of [71, 170, 210, 310, 390, 455]) {
        const top = y0 - r(16, 31);
        fill(c, col, x - 3, top, 7, 38);
        fill(c, col, x - 5, top + 2, 11, 2);
        poly(c, col, [x - 4, top, x, top - 10, x + 4, top]);
        fill(c, p.light, x + 1, top + 6, 1, 3);
      }
  }
  if (k === 3) for (let i = 0; i < 8; i++) gloss(c, p.hot, r(14, 466), r(10, 49), (i % 3) + 1);
}
function fracture(c, r, x, y, l, col) {
  for (let n = 0; n < l; n++) {
    const nx = x + floor(r(-2, 3)),
      ny = y + floor(r(1, 4));
    vec(c, col, x, y, nx, ny);
    if (n === 2) vec(c, col, nx, ny, nx + 4, ny + 1);
    x = nx;
    y = ny;
  }
}
function slab(c, p, r, x, y, w, h) {
  const tint = p.tile[floor(r(0, p.tile.length))];
  fill(c, tint, x, y, w - 1, h - 1);
  fill(c, p.lip, x + 1, y, w - 3, 1);
  fill(c, p.cut, x + 1, y + h - 2, w - 1);
  fill(c, p.cut, x + w - 2, y + 1, 1, h - 2);
  for (let i = 0; i < 4; i++) fill(c, p.joint, x + (i % 2 ? w - 2 : 0), y + (i > 1 ? h - 2 : 0));
  if (r() < 0.42) fill(c, p.etch, x + r(1, w - 13), y, r(2, 10));
  if (r() < 0.42) {
    const a = x + r(1, w - 6),
      b = y + r(3, h - 4);
    fill(c, p.cut, a, b, 4, 2);
    fill(c, p.lip, a + 1, b + 2, 4);
    fill(c, p.cut, a + 7, b - 1, 2);
  }
  if (r() < 0.2) fracture(c, r, x + r(4, w - 5), y, 5, p.joint);
}
function badge(c, p, x, y, k, small = false) {
  place(c, x, y, false, () => {
    const ink = small ? p.metal : p.etch,
      hi = small ? p.lit : p.seal,
      n = small ? 5 : 8;
    crosscut(c, ink, 0, 0, n, n + 3);
    kite(c, hi, 0, 0, n - 3, n);
    kite(c, p.joint, 0, 0, n - 5, n - 4);
    for (const side of [true, false])
      place(c, 0, 0, side, () => {
        if (k === 1) {
          chain(c, ink, [n, 0, n + 2, -4, n + 10, -4, n + 6, 0, n + 4, 0, n + 2, 3]);
          chain(c, hi, [n - 1, -4, n + 2, -7, n + 11, -7, n + 15, -9, n + 14, -6, n + 12, -5]);
          chain(c, ink, [n + 2, 5, n + 6, 2, n + 9, 2]);
        } else if (k === 2) {
          chain(c, hi, [n + 1, 1, n + 4, -6, n + 11, -9, n + 7, -1, n + 8, 2, n + 1, 6]);
          chain(c, ink, [n + 3, 7, n + 11, 3, n + 14, -2]);
          vec(c, ink, n + 3, -10, n + 6, -16);
        } else {
          arc(c, ink, 0, 0, n + 6, -1.4, 1.4, 1, n);
          crosscut(c, hi, n + 6, 0, 2, 4);
          vec(c, ink, n + 8, 0, n + 16, 0);
        }
      });
  });
}

function court(c, k, p, r) {
  fill(c, p.joint, 0, 0, W, H);
  for (let j = -2; j < H / 20 + 2; j++) {
    let x = -42 + (j % 2) * 14,
      y = j * 20 - 10;
    while (x < W) {
      const w = [28, 40, 48, 36][floor(r(0, 4))];
      slab(c, p, r, x, y, w, 20);
      x += w;
    }
  }
  for (let j = 0; j < 68; j++) {
    const x = round(r(0, W)),
      y = round(r(35, H - 20));
    for (let i = 0; i < 10; i++) fill(c, p.cut, x + r(-16, 16), y + r(-6, 6), r(1, 8), r(1, 3));
  }
  for (const y of [128, 286, Y - 74, Y + 69, H - 286, H - 128]) {
    fill(c, p.joint, 0, y, W, 7);
    fill(c, p.lip, 0, y + 1, W);
    fill(c, p.lip, 0, y + 5, W);
    for (let x = 4; x <= W; x += 16) {
      if (r() > 0.23) chain(c, p.etch, [x - 4, y + 3, x, y + 3, x + 2, y + 1, x + 5, y + 4, x + 11, y + 4]);
      if (x % 4 === 0) fill(c, p.seal, x + 6, y + 3);
    }
  }
  const cx = X,
    cy = Y;
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU,
      l = a + TAU / 30 - 0.014;
    const b = 77,
      d = 57;
    poly(c, p.cut, [
      cx + b * cos(a),
      cy + d * sin(a),
      cx + b * cos(l),
      cy + d * sin(l),
      cx + 63 * cos(l),
      cy + 46 * sin(l),
      cx + 63 * cos(a),
      cy + 46 * sin(a),
    ]);
    if (r() > 0.12) {
      const h = (l + a) / 2;
      vec(c, p.etch, cx + 66 * cos(h), cy + 49 * sin(h), cx + 73 * cos(h), cy + 54 * sin(h));
    }
  }
  for (const [rad, h] of [
    [78, 58],
    [75, 55],
    [64, 46],
    [60, 43],
  ]) {
    arc(c, p.etch, cx, cy, rad, 0, TAU, 1, h);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4;
    const xx = cx + 69 * cos(a),
      yy = cy + 51 * sin(a);
    kite(c, p.joint, xx, yy, 6, 5);
    crosscut(c, p.seal, xx, yy, 4, 4);
    fill(c, p.etch, xx - 1, yy, 3);
  }
  alpha(c, 0.76, () => {
    crosscut(c, p.etch, cx, cy, 50, 37);
    crosscut(c, p.etch, cx, cy, 44, 32);
    for (const side of [true, false])
      place(c, cx, cy, side, () => {
        chain(c, p.etch, [11, -12, 23, -12, 26, -9, 43, -9, 36, -4, 22, -4]);
        chain(c, p.etch, [9, 10, 22, 10, 27, 5, 32, 5]);
        kite(c, p.etch, 0, 22, 3, 4);
        kite(c, p.etch, 0, -22, 3, 4);
      });
    badge(c, p, cx, cy, k);
  });
  for (const side of [true, false])
    place(c, side ? W : 0, 0, side, () => {
      for (const center of [58, 308, 514]) {
        for (const dx of [-6, 0, 6]) fill(c, p.cut, center + dx, 0, 2, H);
        for (let y = 0; y < H; y += 24) {
          crosscut(c, p.lip, center, y, 5, 9);
          fill(c, p.seal, center, y - 1, 1, 3);
          fill(c, p.etch, center - 4, y + 12, 9);
        }
        for (const y of [104, 322, 422, 575, 708, 882]) {
          rim(c, center + 30, y, 40, 16, p.cut);
          for (let j = 0; j < 4; j++) {
            const x = center + 36 + j * 9;
            chain(c, p.etch, [x, y + 4, x + 3, y + 7, x + 3, y + 10, x + 6, y + 6, x + 4, y + 4]);
            fill(c, p.etch, x + 1, y + 11, 4);
          }
        }
      }
      for (let i = 0; i < 325; i++) {
        const x = r(0, X - 71),
          y = r(0, H),
          w = r(1, 9);
        for (let n = 0; n < 6; n++) {
          fill(c, p.plant[1], x + r(-5, 4), y + r(-2, 2), r(2, w + 1), 2);
          fill(c, p.plant[2], x + r(-4, 3), y + r(-2, 2), r(1, w * 0.6 + 1));
        }
      }
    });
}
function masonry(c, sw, x, y, w, h) {
  const [black, shade, main, mid, rim, hi] = sw;
  fill(c, black, x, y, w, h);
  fill(c, main, x + 1, y + 1, w - 2, h - 3);
  fill(c, mid, x + 2, y + 1, w - 4, ceil(h / 4));
  fill(c, rim, x + 2, y + 1, w - 5);
  fill(c, shade, x + 2, y + h - 3, w - 4, 2);
  fill(c, shade, x + w - 4, y + 2, 3, h - 4);
  fill(c, hi, x + 2, y + 1, ceil(w / 4));
  fill(c, mid, x + 1, y + 3, 1, h - 6);
}
function vine(c, p, r, x, y, len) {
  let ox = x;
  for (let i = 0; i < len; i++) {
    x += floor(r(-1, 2));
    vec(c, p.plant[0], ox, y + i, x, y + i + 1, 2);
    if (r() > 0.36) {
      let t = r() > 0.5 ? -1 : 1;
      vec(c, p.plant[1], x, y + i, x + 3 * t, y + i + 2, 2);
      vec(c, p.plant[2], x + t, y + i, x + 2 * t, y + i + 1);
      if (r() > 0.64) fill(c, p.plant[3], x + 3 * t, y + i + 1);
    }
    ox = x;
  }
}
function garnet(c, p, x, y, h) {
  let w = round(h * 0.55);
  kite(c, p.wall[0], x, y, w + 2, h + 3);
  crosscut(c, p.metal, x, y, w + 1, h + 2);
  kite(c, p.wall[3], x, y, w, h);
  poly(c, p.lit, [x, y - h, x + w, y, x, y + h]);
  poly(c, p.hot, [x, y - h, x + 1, y, x - w, y]);
  fill(c, p.hot, x, y - 2, 1, 5);
  glow(c, p.lit, x, y, h * 3.7, h * 3.2, 0.29);
}
function column(c, k, p, r, x, y, height, broken = false) {
  const sw = p.wall;
  place(c, x, y, false, () => {
    fill(c, sw[0], -11, -height, 22, height);
    fill(c, sw[2], -9, -height, 18, height - 6);
    for (let i = -7; i < 9; i += 5) {
      fill(c, sw[3], i, -height, 2, height - 10);
      fill(c, sw[1], i + 2, -height, 1, height - 11);
    }
    fill(c, sw[4], -8, -height, 1, height - 10);
    fill(c, sw[1], 7, -height, 3, height - 7);
    masonry(c, sw, -16, -9, 32, 10);
    masonry(c, sw, -13, -15, 26, 8);
    masonry(c, sw, -12, -height, 24, 7);
    if (!broken) {
      masonry(c, sw, -15, -height - 6, 30, 9);
      masonry(c, sw, -13, -height + 7, 26, 5);
      if (k === 3) {
        crosscut(c, p.metal, 0, -24, 6, 10);
        garnet(c, p, 0, -24, 4);
      }
      if (k === 1) for (let i = 0; i < 6; i++) vine(c, p, r, r(-14, 13), -height - 4, floor(r(7, height * 0.7)));
      if (k === 2) {
        for (let j = -6; j < 8; j += 4) {
          chain(c, p.metal, [j, -height + 21, j + 2, -height + 26, j, -height + 30]);
          fill(c, p.plant[2], j, -height + 9, 1, r(4, 14));
        }
      }
    } else {
      fracture(c, r, -2, -height + 1, 4, sw[0]);
      for (let n = -10; n < 12; n += 4) fill(c, sw[3 + ((n % 3) % 2)], n, -height - r(0, 5), 4, 5);
    }
  });
}

function edge(c, k, p, r, center) {
  distant(c, k, p, r, center);
  if (k === 2) {
    slagScar(c, p, r, center);
    return;
  }
  if (k === 3) {
    astrolabe(c, p, r, center);
    return;
  }
  const sw = p.wall;
  fill(c, sw[0], 0, 55, 480, 16);
  for (let x = -14; x < 480; x += 30) {
    masonry(c, sw, x, 55, 30, 12);
    fill(c, sw[3], x + 2, 63, 24);
    fill(c, p.metal, x + 9, 60, 6);
  }
  for (let x = -5; x < 480; x += 24) masonry(c, sw, x, 65, 24, 6);
  fill(c, sw[0], 0, 71, 480, 3);
  alpha(c, 0.32, () => fill(c, sw[0], 0, 74, 480, 3));
  for (const x of [31, 209, 447]) {
    for (let u = 0; u < 66; u++) {
      const h = floor(14 * sin((PI * u) / 65)),
        y = 7 + h;
      fill(c, sw[0], x + u, y, 2, 2);
      if (u % 4 === 0) fill(c, sw[5], x + u, y, 2);
    }
    if (x < 400) garnet(c, p, x + 32, 23, 4);
  }
  for (const side of [true, false]) {
    place(c, side ? 480 : 0, 0, side, () => {
      // Receding broken bridge and flanking piers.
      for (let x = 0; x < 90; x++) {
        const z = 23 - floor(sqrt(max(0, 1 - ((x - 45) / 45) ** 2)) * 27);
        fill(c, sw[0], x, 0, 1, z + 4);
        fill(c, sw[3], x, z, 1, 2);
      }
      for (let x = 0; x < 90; x += 14) fill(c, sw[1], x, 0, 12, 4);
      column(c, k, p, r, 18, 78, 72);
      column(c, k, p, r, 84, 71, 64);
      column(c, k, p, r, 181, 72, 29, true);
      for (let j = 0; j < 3; j++) {
        const xx = [114, 156, 202][j];
        masonry(c, sw, xx - 5, 45, 10, 11);
        fill(c, p.metal, xx - 2, 49, 3, 5);
        if (j === 1) garnet(c, p, xx, 37, 5);
        else {
          fill(c, sw[0], xx - 6, 43, 12, 4);
          fill(c, p.metal, xx - 4, 44, 8);
          for (let i = 0; i < 5; i++) fill(c, p.lit, xx - 3 + i, 43 - r(2, 7), 1, 5);
          fill(c, p.hot, xx - 1, 40, 3, 4);
          glow(c, p.lit, xx, 41, 20, 22, 0.2);
        }
      }
      if (k === 1) for (let i = 0; i < 23; i++) vine(c, p, r, r(0, 172), r(53, 57), floor(r(4, 19)));
      if (k === 2)
        for (let i = 0; i < 26; i++) {
          const x = r(0, 168),
            h = r(2, 13);
          fill(c, p.plant[2], x, 57, 2, h);
          fill(c, p.plant[3], x, 57, 1, h * 0.6);
        }
      fill(c, sw[0], 0, 74, 8, 196);
      for (let y = 74; y < 270; y += 20) {
        masonry(c, sw, -7, y, 22, 20);
        if (k === 1 && r() < 0.85) vine(c, p, r, 13, y, 10);
      }
      column(c, k, p, r, 10, 151, 32, true);
      column(c, k, p, r, 16, 258, 40, true);
      for (const [x, y] of [
        [23, 74],
        [23, 143],
        [34, 252],
      ]) {
        for (let i = 0; i < 19; i++) {
          const dx = x + r(-14, 20),
            dy = y + r(-4, 10),
            u = r(2, 9);
          fill(c, sw[0], dx, dy, u, 4);
          fill(c, sw[2], dx, dy, u, 2);
          fill(c, sw[3], dx, dy, u - 2);
          if (i % 3 === 0) fill(c, sw[4], dx, dy, 2);
        }
      }
      if (k !== 1)
        for (let x = 4; x < 90; x += 12) {
          const h = r(8, 36),
            y = 244;
          poly(c, sw[0], [x, y + 17, x + 5, y - h, x + 11, y + 17]);
          poly(c, sw[2], [x + 1, y + 12, x + 5, y - h + 2, x + 6, y + 12]);
          vec(c, k === 3 ? p.plant[2] : p.wall[4], x + 4, y - h + 3, x + 2, y);
        }
      if (k === 1)
        for (let i = 0; i < 29; i++) {
          const x = r(0, 102),
            y = r(248, 268);
          for (let j = 0; j < 5; j++) {
            const a = -PI * 0.85 + j * 0.4;
            const h = r(6, 18);
            vec(c, p.plant[0], x, y, x + cos(a) * h, y + sin(a) * h, 4);
            vec(c, p.plant[(j % 3) + 1], x, y, x + cos(a) * h, y + sin(a) * h, 2);
          }
        }
    });
  }
  // Central seal above the gate.
  if (center) {
    fill(c, sw[0], 221, 28, 38, 38);
    for (let i = 0; i < 4; i++) masonry(c, sw, 219 + i * 3, 36 - i * 6, 42 - i * 6, 8);
    masonry(c, sw, 218, 60, 44, 10);
    for (const dx of [-17, 17]) masonry(c, sw, 236 + dx, 36, 8, 24);
    badge(c, p, 240, 47, k, true);
    garnet(c, p, 240, 46, 7);
    for (let i = 0; i < 4; i++) {
      const w = 44 - i * 6;
      fill(c, sw[1], 240 - w, 70 + i * 4, w * 2, 4);
      fill(c, sw[3], 240 - w, 70 + i * 4, w * 2);
      fill(c, sw[0], 240 - w, 73 + i * 4, w * 2);
    }
  } else {
    for (const x of [218, 264]) column(c, k, p, r, x, 71, round(r(22, 55)), true);
  }
  for (let i = 0; i < 26; i++) {
    let x = i * 20;
    const y = 249 + (i === 11 || i === 12 ? 12 : floor(r(0, 7)));
    fill(c, sw[0], x, y, 20, 24);
    masonry(c, sw, x, y, 20, 12);
    fill(c, sw[1], x + 1, y + 11, 18, 9);
    if (k === 1 && i % 4 !== 0) vine(c, p, r, x + 3, y - 2, 12);
  }
  for (const x of [59, 421]) {
    masonry(c, sw, x - 12, 239, 24, 18);
    garnet(c, p, x, 242, 6);
  }
  if (k === 1) {
    for (let i = 0; i < 5; i++) {
      const x = [106, 119, 152, 301, 376][i],
        d = i % 2 ? 8 : 19;
      alpha(c, 0.055, () => poly(c, p.hot, [x, 13, x + d, 13, x - 44, 145, x - 112, 182]));
    }
  }
}
// The two later chapters change their masonry and landmarks as well as the light.
function volcanicFloor(c, p, r) {
  fill(c, p.joint, 0, 0, W, H);
  for (let row = -1; row < H / 21 + 2; row++)
    for (let col = -1; col < W / 40 + 2; col++) {
      const x = 20 + col * 40 + (row % 2) * 20,
        y = 6 + row * 21;
      place(c, x, y, false, () => {
        const rock = p.tile[floor(r(0, 5))];
        poly(c, rock, [0, -14, 20, -7, 20, 7, 0, 14, -19, 7, -19, -7]);
        chain(c, p.cut, [-18, 6, 0, 12, 18, 6]);
        chain(c, p.lip, [-17, -7, 0, -13, 16, -8]);
        if (r() > 0.72) {
          const q = r(-13, 1);
          chain(c, p.cut, [q - 2, 7, q + 7, 3, q + 3, 3, q + 7, -4]);
        }
        if (r() > 0.6) fill(c, p.lip, round(r(-7, 5)), round(r(-5, 5)), r(2, 6));
      });
    }
  // All fissures stay behind the silhouettes. Bright amber is reserved for active attacks.
  for (const side of [false, true])
    place(c, side ? W : 0, 0, side, () => {
      for (let h = 20; h < H; h += round(r(42, 118))) {
        let y = h,
          x = -5;
        const coords = [x, y];
        const length = round(r(9, 48));
        for (let i = 0; i < length; i++) {
          x += round(r(6, 16));
          y += round(r(-10, 9));
          coords.push(x, y);
          if (i % 3 === 0) fracture(c, r, x, y, 4, p.wall[0]);
        }
        chain(c, p.cut, coords, 7);
        chain(c, p.wall[0], coords, 4);
        chain(c, "#712e34", coords, 2);
        for (let n = 0; n < coords.length - 4; n += 4) vec(c, "#9a3a28", ...coords.slice(n, n + 4));
      }
      for (let j = 0; j < 2; j++)
        place(c, 0, 0, false, () => {
          if (j) {
            c.scale(1, -1);
            c.translate(0, -H);
          }
          const path = [X - 126, 0, X - 126, Y - 105, X - 75, Y - 71, X - 36, Y - 71, X - 2, Y - 54];
          chain(c, p.joint, path, 7);
          chain(c, p.etch, path, 3);
          chain(c, p.cut, path);
          for (let k = 0; k < 4; k++)
            chain(c, p.seal, [
              X - 104 + 8 * k,
              Y - 102 + 5 * k,
              X - 94 + 8 * k,
              Y - 96 + 5 * k,
              X - 96 + 8 * k,
              Y - 90 + 5 * k,
            ]);
        });
    });
  place(c, X, Y, false, () => {
    for (const flip of [true, false])
      place(c, 0, 0, flip, () => {
        const path = [2, -44, 18, -34, 27, -36, 40, -28, 63, -26, 53, -7, 37, 12, 27, 16, 27, 27, 13, 27, 0, 41];
        chain(c, p.cut, path, 7);
        chain(c, p.etch, path, 3);
        chain(c, p.joint, path);
        chain(c, p.seal, [2, 29, 20, 12, 25, -7, 47, -20, 32, 3, 27, 4]);
        chain(c, p.etch, [2, -28, 12, -20, 18, -24, 28, -21, 17, -9, 11, -14, 4, 4]);
        chain(c, p.etch, [69, -10, 56, 7, 65, 7, 44, 25, 36, 25, 27, 37, 18, 37, 4, 48]);
        for (let j = 0; j < 3; j++)
          chain(c, p.etch, [75 + j * 9, 9 - j * 5, 68 + j * 9, 16 - j * 5, 61 + j * 9, 16 - j * 5]);
      });
    kite(c, p.joint, 0, 0, 9, 17);
    crosscut(c, p.seal, 0, 0, 8, 16);
    kite(c, p.etch, 0, 0, 4, 10);
  });
}
function astralFloor(c, p, r) {
  fill(c, p.joint, 0, 0, W, H);
  for (let row = -1; row < H / 18 + 2; row++)
    for (let col = -1; col < W / 64 + 2; col++) {
      const x = col * 64 - 16 + (row % 2) * 32,
        y = 9 + row * 18;
      kite(c, p.tile[floor(r(0, 6))], x, y, 32, 18);
      chain(c, p.cut, [x - 29, y, x, y + 16, x + 28, y]);
      chain(c, p.lip, [x - 29, y, x, y - 16, x + 29, y]);
      if (r() < 0.18) crosscut(c, p.lip, x, y, 8, 5);
      if (r() < 0.19) gloss(c, p.etch, x, y, 2);
    }
  // A shallow, off-axis constellation relief. No circles at projectile brightness.
  for (let i = 0; i < 713; i++) {
    const x = r(0, W),
      y = r(0, H);
    if (i % 9 === 0) gloss(c, p.seal, x, y, 2);
    else fill(c, p.seal, x, y);
  }
  place(c, X, Y, false, () => {
    for (const s of [true, false])
      place(c, 0, 0, s, () => {
        chain(
          c,
          p.etch,
          [0, -56, 20, -24, 39, -25, 96, -52, 69, -12, 79, 0, 69, 12, 95, 52, 39, 25, 20, 24, 0, 56],
        );
        chain(c, p.etch, [0, -40, 32, -13, 91, 0, 32, 13, 0, 40]);
        chain(c, p.etch, [0, -38, 47, -16, 0, 34]);
        crosscut(c, p.seal, 50, 0, 6, 4);
        kite(c, p.lip, 106, 0, 9, 5);
        crosscut(c, p.seal, 106, 0, 11, 7);
        for (let i = 0; i < 3; i++) crosscut(c, p.etch, 161, 41 * i - 41, 12 - (i % 2) * 4, 8);
      });
    for (let i = 0; i < 2; i++) {
      let px, py;
      for (let k = 0; k <= 260; k++) {
        const a = (k / 260) * TAU,
          x = 112 * cos(a),
          y = 37 * sin(a) + (i ? 1 : -1) * 0.29 * x;
        if (k > 0 && k % 13 !== 0) vec(c, p.etch, px, py, x, y);
        if (k % 52 === 0) kite(c, p.seal, x, y, 3, 2);
        px = x;
        py = y;
      }
    }
    kite(c, p.cut, 0, 0, 32, 23);
    crosscut(c, p.seal, 0, 0, 31, 22);
    badge(c, p, 0, 0, 3);
  });
  for (const y of [134, 252, Y - 96, Y + 96, H - 252, H - 134]) {
    for (let i = 0; i < W / 10; i++) {
      const x = 1 + i * 10,
        d = round(6 * cos((i * PI) / 12));
      fill(c, p.etch, x, y + d, 4);
      if (i % 6 === 0) crosscut(c, p.seal, x, y + d, 5, 3);
    }
  }
}

function volcanicRidge(c, p, r, x, y, w, h, lean = 0) {
  place(c, x, y, false, () => {
    const s = p.wall,
      a = lean;
    poly(c, s[0], [-w, 0, -w + 1, -h + 8, a - 3, -h, a + w, -h + 4, w + 1, -4, w, 0]);
    poly(c, s[2], [-w + 1, -1, -w + 2, -h + 9, a - 3, -h + 2, a, -h + 8, -1, -2]);
    poly(c, s[1], [a, -h + 7, a + w - 1, -h + 5, w - 1, -2, -1, -2]);
    poly(c, s[3], [-w + 1, -h + 8, a - 3, -h + 1, w + a - 2, -h + 4, a, -h + 11]);
    chain(c, s[5], [-w + 1, -h + 7, a - 3, -h + 1, a + w - 1, -h + 4]);
    vec(c, s[3], a, -h + 11, -1, -5);
    if (w > 5) chain(c, s[4], [-w + 2, -h + 10, -w + 3, -h + 14, -w + 3, -h + 18]);
    if (h > 18 && r() < 0.6) chain(c, s[0], [a - 3, -h + 14, 1, -h + 18, 2, -h + 24]);
  });
}
function slagScar(c, p, r, center) {
  const s = p.wall;
  for (const flip of [true, false])
    place(c, flip ? 480 : 0, 0, flip, () => {
      for (let j = 0; j < 6; j++) volcanicRidge(c, p, r, 6 + j * 13, 58, 8, r(22, 77), -5);
      for (let j = 0; j < 6; j++) volcanicRidge(c, p, r, 126 + j * 17, 60, 10, r(10, 32), -5);
      fill(c, s[0], 0, 57, 241, 16);
      fill(c, p.plant[1], 0, 53, 231, 17);
      for (let x = 0; x < 240; x++) {
        const y = round(53 + sin(x * 0.18) * 1.3 + sin(0.55 * x) * 0.77);
        fill(c, p.plant[2], x, y, 1, 6);
        if (r() > 0.18) fill(c, p.plant[3], x, y + 1, 1, 3);
        if (r() > 0.3) fill(c, p.plant[4], x, y + 1, 1, 1);
        if (r() < 0.28) fill(c, p.plant[2], x, y + 6, 1, r(3, 8));
      }
      for (let j = 0; j < 19; j++) {
        const h = r(7, 21),
          x = j * 13;
        volcanicRidge(c, p, r, x, 76, 7, h, 1);
        if (j % 5 === 1) fill(c, p.plant[3], x + 6, 68, 1, 5);
      }
      for (let j = 0; j < 2; j++) {
        const x = 82 + j * 99;
        volcanicRidge(c, p, r, x, 74, 15, j ? 42 : 59, -3);
        volcanicRidge(c, p, r, x - 10, 74, 7, 28, -2);
        for (let i = 0; i < 3; i++) {
          const a = x + 3 + i * 3,
            d = 34 + j * 13 + i;
          fill(c, s[0], a, d, 3, 17);
          fill(c, p.plant[2], a + 1, d + 1, 1, 14);
          fill(c, p.lit, a + 1, d + 9, 1, 6);
        }
      }
      for (let j = 0; j < 13; j++) volcanicRidge(c, p, r, 2, 84 + j * 16, round(r(6, 16)), r(16, 38), -4);
      for (let j = 0; j < 8; j++) volcanicRidge(c, p, r, j * 9, 263, 7, r(14, 47), -5);
      fill(c, s[0], 0, 251, 242, 19);
      for (let x = 0; x < 240; x++) {
        const h = round(256 + sin(x * 0.21) * 1.7 + cos(x * 0.69));
        fill(c, p.plant[1], x, h - 3, 1, 15);
        fill(c, p.plant[2], x, h, 1, 6);
        fill(c, p.plant[3], x, h + 1, 1, r(1, 5));
      }
      for (let j = 0; j < 15; j++) volcanicRidge(c, p, r, j * 17, 275, 10, r(8, 23), -1);
      // The furnace hangs between two broken chain runs.
      for (let j = 0; j < 25; j++) {
        const x = 75 + j * 6,
          y = round(10 + j * 0.49 + 15 * sin(j * 0.127));
        vec(c, s[0], x, y, x + 6, y + round(0.49 + 1.9 * cos(j * 0.127)), 2);
        fill(c, s[4], x, y - 1, 3);
      }
      for (let i = 0; i < 4; i++) {
        const x = 201 + i * 6,
          y = 31 + i * 7;
        poly(c, s[0], [x, y + 19, x - 13, y - 17, x + 8, y, x + 20, y + 11, x + 20, 73, x - 4, 73]);
        poly(c, s[3], [x, y + 15, x - 10, y - 12, x + 15, y + 11, x + 10, y + 14]);
        chain(c, s[5], [x - 11, y - 13, x + 7, y + 2, x + 14, y + 4]);
      }
    });
  if (!center) {
    for (let j = 0; j < 8; j++) volcanicRidge(c, p, r, 194 + j * 12, 68, 9, r(12, 45), 3);
    return;
  }
  glow(c, p.lit, 240, 43, 57, 43, 0.66);
  for (const side of [true, false])
    place(c, 240, 71, side, () => {
      poly(c, s[0], [0, -65, 13, -55, 25, -30, 33, -3, 28, 5, 0, 5]);
      chain(c, s[3], [0, -62, 12, -52, 24, -24, 29, -4], 4);
      chain(c, s[5], [0, -61, 11, -51, 20, -30]);
      chain(c, p.metal, [0, -54, 7, -47, 12, -35]);
      poly(c, p.plant[2], [0, -47, 8, -34, 16, -7, 0, -5]);
      poly(c, p.plant[3], [0, -38, 6, -27, 10, -8, 0, -5]);
      for (let j = 0; j < 4; j++) {
        const x = 3 + j * 4;
        fill(c, s[0], x, -33 + j * 6, 2, 26 - j * 6);
        fill(c, s[2], x, -32 + j * 6, 1, 10);
      }
      for (let j = 0; j < 3; j++) masonry(c, s, 0, -8 + j * 5, 22 + j * 7, 6);
    });
  garnet(c, p, 240, 20, 4);
  glow(c, p.lit, 240, 53, 37, 22, 0.33);
  for (let i = 0; i < 31; i++) {
    const x = r(175, 308),
      y = r(9, 63);
    fill(c, p.light, x, y, 1, r(0.8, 2));
  }
}

function astrolabe(c, p, r, center) {
  const s = p.wall;
  function floatingShard(x, y, w, h) {
    place(c, x, y, false, () => {
      kite(c, s[0], 0, 0, w + 1, h + 2);
      kite(c, s[1], 0, 0, w, h);
      poly(c, s[3], [-w, 0, 0, -h, 0, h]);
      poly(c, s[2], [0, -h, w, 0, 0, -floor(h / 3)]);
      poly(c, s[4], [-w, 0, 0, -h, 0, -floor(h / 3)]);
      vec(c, s[5], -w, 0, 0, -h);
      vec(c, p.metal, 0, -h, 0, -h + 3);
      if (w > 5) crosscut(c, p.metal, 0, 0, w - 3, round(h * 0.4));
      if (w > 7) {
        kite(c, p.lit, 0, 0, 2, 5);
        gloss(c, p.hot, 0, 0, 2);
      }
    });
  }
  // Floating islands and an unsupported arch frame the eclipsed sky.
  for (const flip of [true, false])
    place(c, flip ? 480 : 0, 0, flip, () => {
      for (let j = 0; j < 14; j++) {
        const x = j * 18;
        masonry(c, s, x, 64, 18, 9);
        fill(c, p.plant[1], x + 1, 69, 14);
        fill(c, s[4], x + 1, 65, 11);
        if (j % 2 === 0) fill(c, p.metal, x + 8, 68, 2, 2);
      }
      for (let j = 0; j < 4; j++) {
        const x = [18, 60, 119, 180][j],
          y = [18, 38, 46, 41][j],
          w = [17, 8, 6, 10][j],
          h = [51, 21, 12, 17][j];
        floatingShard(x, y, w, h);
        if (j > 0) {
          oval(c, s[1], x, 63, 13, 2);
          arc(c, s[4], x, 63, 10, 0, TAU, 1, 2);
          fill(c, p.lit, x - 2, 63, 5);
        }
      }
      for (let j = 0; j < 9; j++) floatingShard(r(42, 218), r(17, 56), r(1, 3), r(3, 6));
      for (let i = 0; i < 2; i++) {
        const x = 87 + i * 71;
        for (let y = 0; y < 45; y += 3) fill(c, s[5], x, y, 1, 2);
        garnet(c, p, x, 45, 4);
      }
      for (let i = 0; i < 16; i++) {
        let x = i * 14,
          y = 8 + round(25 * sin(i * 0.197));
        if (i % 4 !== 0) continue;
        crosscut(c, s[5], x, y, 2, 2);
      }
      fill(c, s[0], 0, 72, 9, 198);
      fill(c, p.plant[1], 7, 72, 2, 198);
      for (let j = 0; j < 8; j++) {
        const y = j * 26 + 81;
        crosscut(c, p.metal, 4, y, 2, 5);
        fill(c, s[4], 10, y + 4, 1, 12);
      }
      for (const [x, y, w, h] of [
        [8, 82, 10, 22],
        [9, 153, 7, 19],
        [16, 246, 14, 40],
        [42, 248, 5, 11],
      ])
        floatingShard(x, y, w, h);
      for (let i = 0; i < 13; i++) {
        const x = i * 19;
        const y = 248 + round(7 * sin(x * 0.033));
        poly(c, s[0], [x, y, x + 10, y - 3, x + 19, y, x + 19, 270, x, 270]);
        chain(c, s[4], [x, y + 1, x + 10, y - 2, x + 18, y + 1]);
        chain(c, s[2], [x, y + 3, x + 10, y + 7, x + 18, y + 3], 2);
        if (i % 2) kite(c, p.plant[2], x + 9, y + 13, 1, 3);
      }
      floatingShard(85, 248, 5, 12);
      floatingShard(129, 249, 4, 8);
      for (let j = 0; j < 4; j++) {
        const y = 68 + j * 4;
        fill(c, s[1], 240 - 58 + j * 8, y, 58 - j * 8, 5);
        fill(c, s[4], 240 - 57 + j * 8, y, 57 - j * 8);
        fill(c, s[0], 240 - 58 + j * 8, y + 3, 58 - j * 8);
      }
    });
  if (!center) {
    for (let i = 0; i < 7; i++) floatingShard(r(181, 295), r(17, 47), r(3, 6), r(8, 19));
    return;
  }
  glow(c, p.lit, 240, 36, 65, 65, 0.48);
  for (let j = 0; j < 2; j++) {
    const rad = j ? 27 : 33;
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4,
        b = a + PI * 0.23;
      arc(c, s[0], 240, 36, rad, a, b, 4);
      arc(c, j ? s[5] : p.metal, 240, 36, rad, a, b, 2);
      arc(c, s[1], 240, 36, rad - 1, a, b, 1);
      const x = 240 + rad * cos(a),
        y = 36 + rad * sin(a);
      if (!j) kite(c, p.light, x, y, 1, 2);
    }
  }
  for (const side of [true, false])
    place(c, 240, 36, side, () => {
      chain(c, s[0], [0, 22, 33, 10, 46, 0, 34, 0, 40, -6, 19, -2, 0, -10], 4);
      chain(c, p.metal, [0, 22, 33, 10, 46, 0, 34, 0, 40, -6, 19, -2, 0, -10]);
      chain(c, s[5], [0, 14, 20, 6, 27, 1, 13, 2, 0, -4]);
      floatingShard(47, 1, 3, 6);
    });
  floatingShard(240, 36, 12, 28);
  garnet(c, p, 240, 36, 9);
  gloss(c, p.hot, 240, 36, 4);
  for (let i = 0; i < 25; i++) fill(c, p.light, r(206, 275), r(1, 62));
}

// Build the trim separately: no seams inside the arena and no camera-relative marks.
function borders(c, k, p, r) {
  const sw = p.wall;
  // The last gate step is row 85. Stop the artwork at the same lip as the other walls.
  const lip = 14;
  fill(c, p.joint, 0, -BACKDROP_HEIGHT, W, BACKDROP_HEIGHT + lip);
  for (let part = -1; part <= 1; part++) {
    const panel = surface(480, 270, false);
    edge(panel, k, p, r, part === 0);
    const x0 = X - 240 + 480 * part;
    for (let y = 0; y < 270; y++) {
      const upper = y < 135;
      const yy = upper ? y - BACKDROP_HEIGHT : y + H - 270;
      if (upper && yy >= lip) continue;
      for (let x = 0; x < 480; x++) {
        const xx = x + x0;
        if (xx < 0 || xx >= W) continue;
        const margin = min(xx, W - 1 - xx, yy, H - 1 - yy);
        const mask = upper ? 0.82 : margin < 15 ? 0.96 : max(0, (48 - margin) / 98);
        const from = (y * 480 + x) * 4,
          to = ((yy + BACKDROP_HEIGHT) * W + xx) * 4;
        const a = (mask * panel.data[from + 3]) / 255;
        if (!a) continue;
        for (let j = 0; j < 3; j++) c.data[to + j] = round(c.data[to + j] * (1 - a) + a * panel.data[from + j]);
      }
    }
  }
  for (const flip of [true, false])
    place(c, flip ? W : 0, 0, flip, () => {
      for (let y = 0; y < H; y += 22) {
        masonry(c, sw, -6, y, 21, 22);
        if (k === 1 && r() > 0.35) vine(c, p, r, 13, y, round(r(11, 24)));
        if (k === 2 && r() < 0.62) volcanicRidge(c, p, r, 10, y, 6, round(r(7, 15)), 1);
        if (k === 3 && r() > 0.4) crosscut(c, p.seal, 16, y + 10, 5, 10);
      }
      for (let y = 116; y < H - 80; y += 144) {
        masonry(c, sw, -5, y, 23, 19);
        garnet(c, p, 9, y + 8, 4);
      }
    });
  for (const y of [lip, H - 16]) {
    fill(c, sw[0], 0, y, W, 2);
    for (let x = 0; x < W; x += 24) {
      fill(c, sw[3], x + 1, y, 21);
      fill(c, sw[4], x + 10, y, 3);
    }
  }
}

export function battlefield(k) {
  const c = surface(W, H + BACKDROP_HEIGHT, false),
    p = worlds[k],
    r = rnd(495 + k);
  c.translate(0, BACKDROP_HEIGHT);
  if (k === 1) court(c, k, p, r);
  if (k === 2) volcanicFloor(c, p, r);
  if (k === 3) astralFloor(c, p, r);
  borders(c, k, p, r);
  return c;
}
