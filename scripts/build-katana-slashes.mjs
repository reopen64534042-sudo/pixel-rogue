/** 在仓库根目录执行 node scripts/build-katana-slashes.mjs，生成两张透明精灵表及本机对照图。 */
import { writeFileSync, mkdirSync } from "node:fs";
import { encodePng } from "./lib/png.mjs";

const size = 112, frames = 6, width = size * frames;

function drawSlash() {
  const pixels = Buffer.alloc(width * size * 4);
  const colors = {
    d: [60, 118, 194, 115], b: [74, 152, 221, 182], s: [88, 191, 239, 226],
    c: [99, 233, 255, 255], h: [159, 255, 255, 255], w: [250, 255, 255, 255],
    g: [255, 244, 166, 245],
  };
  let frame = 0;

  // 手绘三次曲线，每一笔首尾收尖。在原生网格上取整，保留一像素细丝。
  function stroke(tone, thickness, x0, y0, a, b, c, d, x1, y1) {
    const ink = colors[tone];
    for (let step = 0; step <= 240; step++) {
      const t = step / 240, u = 1 - t;
      const xx = u ** 3 * x0 + 3 * u * t * (u * a + t * c) + t ** 3 * x1;
      const yy = u ** 3 * y0 + 3 * u * t * (u * b + t * d) + t ** 3 * y1;
      // 保持前锋接近攻击外沿，向前锋收拢两端与内侧拖尾，细丝仍占一像素。
      const x = 49 + (xx - 51) * 0.91;
      const y = yy * 0.73;
      const radius = Math.max(0.56, thickness * 0.395 * Math.sin(Math.PI * t) ** 0.85);
      for (let j = Math.floor(y - radius); j <= y + radius; j++) {
        for (let i = Math.floor(x - radius); i <= x + radius; i++) {
          if ((i - x) ** 2 + (j - y) ** 2 > radius ** 2) continue;
          if (Math.abs(j) > 54 || Math.abs(i) > 54) throw new Error("刀光越界");
          pixels.set(ink, ((56 + j) * width + frame * size + 56 + i) * 4);
        }
      }
    }
  }

  // 起刀。刀尖从下缘切入，细线先于刃腹旋起。
  stroke("b", 4, 11,22, 32,22, 46,11, 46,-2);
  stroke("s", 3, 15,26, 37,23, 54,6, 46,-8);
  stroke("c", 5, 6,28, 36,29, 62,8, 45,-12);
  stroke("w", 3, 22,26, 37,24, 51,12, 50,1);
  stroke("s", 1, 9,21, 17,22, 22,20, 27,18);
  stroke("c", 1, 34,16, 38,14, 39,12, 40,11);
  stroke("h", 1, 27,15, 32,14, 36,11, 39,7);
  stroke("c", 1, 18,27, 14,28, 10,28, 6,28);

  frame++;
  // 拉开。深蓝回锋留在内侧，外丝开始脱离。
  stroke("d", 5, 12,26, 35,24, 45,11, 37,-9);
  stroke("b", 8, 9,28, 44,29, 62,-13, 31,-24);
  stroke("s", 4, 13,29, 40,25, 47,11, 45,-6);
  stroke("c", 7, 4,31, 48,35, 66,-10, 36,-22);
  stroke("h", 5, 20,30, 50,24, 59,-5, 41,-19);
  stroke("w", 4.2, 22,30, 45,26, 58,3, 47,-12);
  stroke("b", 1, 8,24, 16,25, 21,24, 29,20);
  stroke("c", 1.3, 21,25, 28,23, 36,18, 39,12);
  stroke("h", 1.2, 27,14, 32,12, 34,9, 36,5);
  stroke("h", 1.2, 35,30, 40,28, 44,25, 47,21);

  frame++;
  // 展锋。上端尖薄，下端分出断续拖尾。
  stroke("d", 4, 9,22, 35,22, 40,11, 36,-8);
  stroke("b", 6, 5,28, 38,24, 48,12, 33,-16);
  stroke("b", 10, 2,30, 52,40, 60,-26, 25,-29);
  stroke("s", 4, 15,30, 37,25, 45,14, 42,-5);
  stroke("s", 3, 38,4, 42,-14, 36,-19, 29,-22);
  stroke("c", 9, 10,33, 55,31, 64,-26, 24,-29);
  stroke("h", 6, 17,32, 52,27, 63,-21, 28,-29);
  stroke("w", 5, 23,31, 52,25, 60,-14, 36,-26);
  stroke("b", 1, 6,20, 14,21, 19,21, 24,19);
  stroke("c", 1, 10,31, 16,32, 19,32, 23,31);
  stroke("s", 1, 31,-23, 36,-21, 39,-19, 41,-15);
  stroke("h", 1.4, 21,14, 27,14, 32,11, 34,9);
  stroke("h", 1.3, 33,34, 43,30, 47,24, 49,20);
  stroke("c", 1.3, 43,-25, 47,-23, 50,-18, 51,-15);
  stroke("c", 1.3, 22,23, 28,21, 34,18, 39,12);
  stroke("g", 1, 35,5, 35,4, 36,4, 36,3);

  frame++;
  // 满弧。几条互相错位的蓝色内刃绕出空腔，白刃和金屑停在最外侧。
  stroke("d", 4, 17,-24, 41,-20, 45,11, 23,21);
  stroke("b", 2, 11,27, 35,25, 46,5, 33,-12);
  stroke("b", 4, 0,34, 35,38, 52,12, 40,-16);
  stroke("b", 7, 8,36, 56,37, 62,-34, 9,-32);
  stroke("s", 4, 7,-32, 32,-39, 49,-12, 43,4);
  stroke("s", 3, 10,29, 24,29, 39,20, 41,11);
  stroke("c", 10, 13,36, 61,28, 58,-34, 16,-34);
  stroke("h", 7, 21,34, 56,25, 59,-21, 26,-32);
  stroke("w", 5.2, 26,33, 54,24, 57,-18, 33,-29);
  stroke("c", 1, 15,35, 22,34, 29,32, 34,28);
  stroke("b", 1, 8,30, 13,30, 19,29, 25,26);
  stroke("b", 1, 22,-24, 30,-21, 34,-19, 36,-15);
  stroke("c", 1.3, 25,30, 44,21, 49,7, 48,-4);
  stroke("h", 1.4, 19,26, 33,23, 40,15, 43,7);
  stroke("h", 1.3, 27,17, 30,15, 31,14, 33,12);
  stroke("h", 1, 27,-16, 28,-15, 30,-14, 30,-13);
  stroke("h", 1, 14,-26, 15,-26, 16,-26, 17,-25);
  stroke("c", 1, 34,-37, 44,-31, 52,-23, 53,-10);
  stroke("c", 1, 34,36, 41,32, 44,27, 46,24);
  stroke("g", 1, 47,-26, 48,-25, 48,-24, 49,-23);
  stroke("g", 1, 45,32, 46,31, 47,31, 47,30);
  stroke("g", 1, 25,39, 26,39, 27,38, 28,38);
  stroke("h", 1, 9,24, 9,24, 10,24, 10,24);

  frame++;
  // 裂解。将残弧拆成密度各异的断线，刃尖留最后一点白。
  stroke("d", 2, 10,-32, 19,-32, 21,-31, 26,-28);
  stroke("d", 2, 31,-26, 39,-22, 44,-14, 47,-5);
  stroke("d", 2, 32,-11, 39,-4, 37,5, 34,10);
  stroke("d", 1, 26,22, 30,21, 33,18, 35,15);
  stroke("d", 2, 10,34, 17,35, 25,34, 32,30);
  stroke("b", 4, 36,23, 48,13, 46,-11, 39,-17);
  stroke("b", 3, 41,18, 53,9, 51,-10, 40,-20);
  stroke("s", 1, 47,9, 49,7, 49,4, 49,3);
  stroke("b", 1, 42,-7, 39,-11, 38,-13, 36,-14);
  stroke("b", 1, 35,23, 39,21, 40,20, 41,19);
  stroke("c", 3, 45,14, 51,8, 52,-4, 48,-10);
  stroke("w", 1.5, 49,6, 50,5, 51,1, 51,-2);
  stroke("b", 1, 4,31, 5,31, 5,32, 6,32);
  stroke("s", 1, 13,27, 15,27, 16,26, 17,26);
  stroke("s", 1, 24,31, 27,30, 30,29, 33,26);
  stroke("c", 1, 40,30, 42,29, 43,28, 44,26);
  stroke("c", 1, 44,-24, 45,-23, 46,-22, 47,-20);
  stroke("g", 1, 49,17, 49,17, 49,17, 49,17);

  frame++;
  stroke("b", 1, 31,-29, 32,-29, 32,-29, 33,-28);
  stroke("c", 1, 41,-22, 42,-21, 43,-20, 44,-19);
  stroke("s", 1, 50,-4, 50,-4, 50,-3, 50,-2);
  stroke("h", 1, 51,1, 51,2, 51,3, 51,4);
  stroke("c", 1, 44,10, 44,11, 43,11, 43,12);
  stroke("h", 1, 45,23, 45,24, 44,24, 44,25);
  stroke("c", 1, 31,30, 32,29, 35,28, 36,28);
  for (const [x,y] of [[10,34],[28,32],[25,-24],[39,-13],[32,20],[40,6],[46,0]]) {
    stroke("s", 1, x,y, x,y, x,y, x,y);
  }
  return pixels;
}

function drawSpin() {
  const sheet = Buffer.alloc(width * size * 4);
  const colors = [
    [0, 0, 0, 0],
    [58, 100, 154, 150],
    [58, 138, 195, 200],
    [74, 185, 231, 230],
    [101, 223, 253, 255],
    [149, 250, 255, 255],
    [239, 255, 255, 255],
  ];

  // 每一笔用不等宽的弧形刀锋绘制。两端线性削尖，腹部顺着刀弧鼓起。
  // 角度从画面右方顺时针起算，半径由三个控制值决定。
  function blade(angle, r, start, end, a, b, c, thickness, peak = 0.52) {
    const t = ((angle - start + 1080) % 360) / (end - start);
    if (t >= 1) return false;
    const l = 1 - t;
    const spine = l * l * a + 2 * t * l * b + t * t * c;
    const taper = t < peak ? t / peak : l / (1 - peak);
    const diameter = (1.65 - 0.65 * taper) * taper * thickness;
    return Math.abs(r - spine) < diameter * 0.5;
  }

  // 双月牙。外围压出亮脊，内侧三道短锋相互错开，转身时蓝色背光留在上一拍。
  function crescent(frame, angle, r) {
    const rotation = [224, 243, 302][frame];
    const a = (angle - rotation + 450) % 180 - 90;
    const radius = [36, 41, 45][frame];
    const s = (radius - 26) / 19;
    const u = (r - radius) / s;
    const cut = (left, right, p, q, z, w, crest) => blade(a, u, left, right, p, q, z, w, crest);
    // 留出两条不闭合的透光缝，让刃束和内锋各自有尖端。
    if (cut(-39, 48, -15, -5, -6, 2.4, 0.64) || cut(-38, 14, -20, -12, -11, 2.6)) return 0;
    if (cut(-43, 32, -1.5, 2, -0.1, 2.8, 0.58)) return 6;
    if (cut(-71, 51, -4, 2.2, -1, 4.8, 0.53)) return 5;
    if (cut(-68, 68, -6, 3.3, -6, 7.0)) return 4;
    if (cut(-45, 38, -16, -8, -8, 3.2, 0.69)) return 4;
    if (cut(-13, 56, -18, -13, -11, 3.2, 0.36)) return 5;
    if (cut(-78, 57, -9, -2, 0, 6.8)) return 3;
    if (cut(-17, 71, -14, -9, -7, 4.1)) return 3;
    if (cut(-79, 70, -17, -1, -8, 9.2, 0.44)) return 2;
    if (cut(-33, 76, -18, -12, -16, 4.2, 0.4)) return 2;
    if (cut(-56, 52, -19, -5, -17, 5.4, 0.64)) return 1;
    if (cut(-24, 84, -18, -12, -17, 3.4)) return 1;
    if (cut(-88, 43, -13, -4, -4, 5.8, 0.37)) return 1;

    if (frame === 0) {
      if (blade(a, r, -19, 6, 37, 40, 38, 1.5)) return 4;
    } else if (frame === 1) {
      if (blade(a, r, -31, 12, 44, 49, 45, 1.6)) return 5;
      if (blade(a, r, 29, 62, 45, 46, 41, 1.3)) return 3;
    } else {
      if (blade(a, r, -7, 44, 47, 54, 44, 1.8)) return 5;
      if (blade(a, r, -43, -19, 44, 49, 48, 1.2)) return 2;
    }
    return 0;
  }

  // 交锋一瞬，四道斜芒穿过收紧的亮圈。短蓝弧仍沿旋向掠过。
  function impact(angle, r, x, y) {
    const a = (angle + 45) % 90 - 45;
    const ray = Math.abs(Math.abs(x) - Math.abs(y));
    const taper = Math.max(0, 1 - Math.abs(r - 39) / 13);
    if (ray < 1.42 * taper) return 6;
    if (ray < 2.7 * taper) return 4;
    if (ray < 4.5 * taper) return 2;
    const ring = Math.abs(r - 39.4 - Math.sin(angle * Math.PI / 45) * 0.55);
    if (ring < 1.1) return 6;
    if (ring < 2.25) return 5;
    if (ring < 3.35) return 4;
    if (ring < 4.5) return 2;
    if (blade(a, r, -41, 17, 51, 48, 40, 3.0, 0.69)) return 4;
    if (blade(a, r, -36, -6, 52, 52, 46, 1.55)) return 5;
    if (blade(a, r, -44, -9, 33, 35, 32, 1.35)) return 3;
    if (blade(a, r, -48, 8, 50, 54, 41, 2.4)) return 2;
    if (blade(a, r, -11, 31, 28, 28, 37, 1.9)) return 2;
    if (blade(a, r, 12, 36, 30, 30, 36, 1.1)) return 4;
    return 0;
  }

  // 四段残刃从内缘裂开，最后只剩飘散的短弧与冰晶。
  function dissipate(frame, angle, r) {
    const a = (angle + 45) % 90 - 45;
    if (frame === 4) {
      if (blade(a, r, -17, 9, 46, 50, 47, 3.8)) return 6;
      if (blade(a, r, -30, 18, 45, 50, 44, 4.0)) return 5;
      if (blade(a, r, -43, 8, 43, 54, 46, 2.1)) return 4;
      if (blade(a, r, -32, 21, 38, 48, 43, 3.6)) return 4;
      if (blade(a, r, -17, 28, 40, 42, 38, 3.1)) return 3;
      if (blade(a, r, -11, 33, 34, 40, 31, 3.2)) return 2;
      if (blade(a, r, -13, 11, 27, 32, 29, 2.4)) return 4;
      if (blade(a, r, -22, 23, 29, 36, 32, 2.3)) return 2;
      if (blade(a, r, -38, 28, 36, 49, 43, 5.6)) return 1;
      if (blade(a, r, -24, 27, 30, 44, 35, 4)) return 1;
    } else {
      if (blade(a, r, -6, 6, 48, 49, 48, 1.7)) return 4;
      if (blade(a, r, -8, 9, 45, 46, 44, 2)) return 3;
      if (blade(a, r, -27, 21, 44, 48, 44, 1.2)) return 1;
      if (blade(a, r, -24, -14, 48, 48, 48, 1.2)) return 1;
      if (blade(a, r, -17, -9, 29, 29, 29, 1.8)) return 4;
      if (blade(a, r, -3, -1, 27, 27, 27, 1.3)) return 3;
    }
    return 0;
  }

  for (let frame = 0; frame < frames; frame++) {
    const ink = new Uint8Array(size * size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const x = i + 0.5 - size / 2, y = j + 0.5 - size / 2;
      const r = Math.hypot(x, y);
      if (r < 26 || r > 52) continue;
      const angle = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
      ink[j * size + i] = frame < 3 ? crescent(frame, angle, r)
        : frame === 3 ? impact(angle, r, x, y) : dissipate(frame, angle, r);
    }
    // 最亮的刃线外只加一层低透明的蓝色折光，不给碎片描厚边。
    for (let j = 4; j < size - 4; j++) for (let i = 4; i < size - 4; i++) {
      const index = j * size + i;
      const r = Math.hypot(i - 55.5, j - 55.5);
      if (r < 26 || r > 52) continue;
      let color = colors[ink[index]];
      if (!ink[index] && frame !== 5) {
        let light = 0;
        for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
          const power = ink[index + y * size + x] - 3;
          if (power > 0) light += power * Math.max(0, 5 - Math.hypot(x, y));
        }
        if (light > 0) color = [63, 169, 255, Math.min(72, Math.round(light * 0.46))];
      }
      sheet.set(color, 4 * (j * width + frame * size + i));
    }
  }
  return sheet;
}

mkdirSync("output", { recursive: true });
for (const [name, sheet] of [["slash", drawSlash()], ["spin", drawSpin()]]) {
  writeFileSync("public/assets/vfx/katana-" + name + "-112x112-6f.png", encodePng(width, size, sheet));
  // 展示时普攻只截取右半边刀光，保留完整透明图集的中心锚点。
  const scale = name === "spin" ? 2 : 3;
  const w = name === "spin" ? size : 72, h = name === "spin" ? size : 90;
  const x0 = name === "spin" ? 0 : 47;
  const preview = Buffer.alloc(frames * w * h * scale * scale * 4);
  const bg = [33, 40, 51];
  for (let y = 0; y < h * scale; y++) for (let x = 0; x < frames * w * scale; x++) {
    const col = Math.floor(x / scale);
    const src = ((Math.floor(y / scale) + (size - h) / 2) * width + Math.floor(col / w) * size + x0 + col % w) * 4;
    const dst = (y * w * frames * scale + x) * 4;
    const alpha = sheet[src + 3] / 255;
    for (let c = 0; c < 3; c++) preview[dst + c] = Math.round(sheet[src + c] * alpha + bg[c] * (1 - alpha));
    preview[dst + 3] = 255;
  }
  writeFileSync("output/katana-" + name + "-preview.png", encodePng(frames * w * scale, h * scale, preview));
}
