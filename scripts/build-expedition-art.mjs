/** Rebuild the production sheets from their integer-grid art, without a browser or design mock. */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodePng } from "./lib/png.mjs";
import { REPO_ROOT } from "./lib/palette.mjs";
import { surface } from "./expedition/ink.mjs";
import { actor, device, katanaCut, seal } from "./expedition/actors.mjs";
import { CUT_SHEET } from "../src/game/rendering/characters/KatanaSwing.ts";
import { battlefield } from "./expedition/battlefields.mjs";
import { beast } from "./expedition/beast.mjs";
import { paintFloor } from "./expedition/boss-floors.mjs";
import { BOSS_FLOORS } from "../src/game/data/bossFloors.ts";

const assets = join(REPO_ROOT, "public", "assets");
mkdirSync(join(assets, "expedition"), { recursive: true });
function save(path, width, height, data) {
  const png = encodePng(width, height, data);
  writeFileSync(join(assets, path + ".png"), png);
  console.log(path, width + "×" + height, png.length, "bytes");
}
function sheet(name, width, height, columns, rows, draw, strict = true) {
  const stride = width * columns * 4;
  const output = Buffer.alloc(stride * height * rows);
  for (let i = 0; i < columns * rows; i++) {
    const frame = surface(width, height, strict);
    try {
      draw(frame, i);
    } catch (e) {
      throw new Error(name + " frame " + i, { cause: e });
    }
    if (!frame.data.some(Boolean)) throw new Error("Empty frame " + i + " in " + name);
    const offset = Math.floor(i / columns) * height * stride + (i % columns) * width * 4;
    for (let j = 0; j < height; j++) {
      frame.data.copy(output, offset + j * stride, j * width * 4, (j + 1) * width * 4);
    }
  }
  save(name, width * columns, height * rows, output);
}
for (const [name, rows] of Object.entries({ shooter: 10, mage: 12, domain: 16, greatsword: 16, katana: 16 })) {
  const size = name === "greatsword" ? 96 : 64;
  sheet("expedition/" + name, size, size, 4, rows, (c, i) => actor(c, name, i));
}
sheet("expedition/" + CUT_SHEET.key, CUT_SHEET.size, CUT_SHEET.size, CUT_SHEET.columns,
  CUT_SHEET.count / CUT_SHEET.columns, katanaCut);
sheet("expedition/firearms", 32, 24, 4, 3, device);
sheet("expedition/seal", 8, 10, 1, 1, seal);
sheet("expedition/beast", 72, 56, 8, 3, beast);
sheet("sprites/boss_three-plated", 72, 56, 1, 1, beast);
for (const [name, { width, height, columns, rows }] of Object.entries(BOSS_FLOORS)) {
  sheet("expedition/" + name, width, height, columns, rows, (c, i) => paintFloor(c, name, i), false);
}
for (const chapter of [1, 2, 3]) {
  const { width, height, data } = battlefield(chapter);
  save("expedition/field-" + chapter, width, height, data);
}
