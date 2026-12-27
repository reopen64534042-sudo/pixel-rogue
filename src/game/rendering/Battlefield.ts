import type Phaser from "phaser";
import { BACKDROP_HEIGHT, VIEW, WORLD } from "../data/constants";
import type { GameCore } from "../core/GameCore";
import type { PixelPainter } from "./PixelPainter";

const CHAPTERS = [
  { key: "stone-court", drift: 10, color: "#68e7d5" },
  { key: "lava-fault", drift: 4, color: "#ff8847" },
  { key: "abyss-altar", drift: 8, color: "#cfabff" },
] as const;

export function preloadBattlefields(scene: Phaser.Scene) {
  CHAPTERS.forEach(({ key }, i) =>
    scene.load.image(key, import.meta.env.BASE_URL + "assets/expedition/field-" + (i + 1) + ".png?sky=" + BACKDROP_HEIGHT),
  );
}

export function drawBattlefield(core: GameCore, ctx: PixelPainter, cy: number) {
  const cx = core.cam.x;
  const chapter = CHAPTERS[core.waveN > 20 ? 2 : core.waveN > 10 ? 1 : 0];
  if (!ctx.hasTexture(chapter.key)) return fallback(ctx, cx, cy);
  ctx.spriteFrame(chapter.key, "__BASE", {
    x: 0,
    y: -BACKDROP_HEIGHT,
    scaleX: 1,
    scaleY: 1,
    originX: 0,
    originY: 0,
    angle: 0,
  });
  // Stable world cells, sampled only inside the camera. The simulation clock freezes with menus.
  const time = core.enemyTime;
  ctx.fillStyle = chapter.color;
  const cell = 56;
  for (let row = Math.floor(cy / cell) - 1; row <= Math.floor((cy + VIEW.h) / cell) + 1; row++) {
    for (let col = Math.floor(cx / cell) - 1; col <= Math.floor((cx + VIEW.w) / cell) + 1; col++) {
      const seed = hash(col, row);
      const phase = (seed + time / chapter.drift) % 1;
      const x = Math.round((col + hash(row + 7, col)) * cell + 4 * Math.sin(seed * 55 + time * 0.6));
      const y = Math.round((row + 1 - phase) * cell);
      if (x < 0 || y < 0 || x >= WORLD.w || y >= WORLD.h) continue;
      const edge = Math.min(x, y, WORLD.w - x, WORLD.h - y);
      ctx.globalAlpha =
        Math.sin(phase * Math.PI) * (edge < 75 ? 0.5 : 0.16) * (0.6 + 0.4 * Math.sin(time * 1.6 + seed * 94));
      if (chapter.key === "abyss-altar" && seed > 0.83) {
        ctx.fillRect(x - 1, y, 3, 1);
        ctx.fillRect(x, y - 1, 1, 3);
      } else ctx.fillRect(x, y, 1, chapter.key === "lava-fault" ? 2 : 1);
    }
  }
  ctx.globalAlpha = 1;
}

function hash(x: number, y: number) {
  let h = x * 374761393 + y * 668265263;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

// Keep the original readable ground when an image fails to load.
function fallback(ctx: PixelPainter, cx: number, cy: number) {
  const TS = 16,
    tw = WORLD.w / TS,
    th = WORLD.h / TS;
  // 地面
  const t0x = Math.floor(cx / TS),
    t0y = Math.floor(cy / TS);
  for (let ty = Math.max(-Math.ceil(BACKDROP_HEIGHT / TS), t0y); ty <= Math.min(th - 1, t0y + VIEW.h / TS + 1); ty++) {
    for (let tx = Math.max(0, t0x); tx <= Math.min(tw - 1, t0x + VIEW.w / TS + 1); tx++) {
      const px = tx * TS,
        py = ty * TS;
      // 边界墙 (最外圈是砖墙)
      if (tx < 1 || ty < 1 || tx >= tw - 1 || ty >= th - 1) {
        ctx.fillStyle = "#232842";
        ctx.fillRect(px, py, TS, TS);
        ctx.fillStyle = "#181c30";
        ctx.fillRect(px, py + 7, TS, 2);
        ctx.fillRect(px + (ty % 2 === 0 ? 7 : 11), py, 2, 7);
        ctx.fillRect(px + (ty % 2 === 0 ? 11 : 7), py + 9, 2, 7);
        ctx.fillStyle = "#343b58";
        ctx.fillRect(px, py, TS, 1);
        continue;
      }
      ctx.fillStyle = (tx + ty) % 2 === 0 ? "#1a1c2c" : "#1d2033";
      ctx.fillRect(px, py, TS, TS);
      const h = hash(tx, ty);
      if (h < 0.05) {
        ctx.fillStyle = "#2a3a52";
        ctx.fillRect(px + 5, py + 11, 1, 3);
        ctx.fillRect(px + 8, py + 10, 1, 4);
        ctx.fillRect(px + 11, py + 12, 1, 2);
      } else if (h > 0.985) {
        ctx.fillStyle = "#343b58";
        ctx.fillRect(px + 6, py + 7, 4, 3);
        ctx.fillStyle = "#3f4768";
        ctx.fillRect(px + 7, py + 7, 2, 1);
      }
    }
  }
}
