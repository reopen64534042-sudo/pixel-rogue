import { BOSS_FLOORS, type BossFloor } from "../data/bossFloors";
import type { PixelPainter } from "./PixelPainter";
import type { Point } from "../core/types";

/**
 * The windup advances to the last unbroken tile. Only a real release event can select
 * the first impact frame. A completed clip consumes its event without replaying an old atlas.
 */
export function drawImpactFloor(
  ctx: PixelPainter,
  name: BossFloor,
  at: Point,
  radius: number,
  phase: "windup" | "release",
  time: number,
  angle = 0,
): boolean {
  const key = "ground-" + name;
  if (!ctx.hasTexture(key)) return false;
  const { width, columns, rows, hit, tail } = BOSS_FLOORS[name];
  const frame =
    phase === "windup"
      ? Math.min(hit - 1, Math.floor(Math.max(0, time) * hit))
      : hit + Math.floor((Math.max(0, time) / tail) * (columns * rows - hit));
  if (frame >= columns * rows) return true;
  const fan = name === "breath";
  const scale = radius / (fan ? width - 2 : width / 2 - 1);
  ctx.spriteFrame(key, String(frame), {
    x: Math.round(at.x),
    y: Math.round(at.y),
    angle,
    scaleX: scale,
    scaleY: scale,
    originX: fan ? 1 / width : 0.5,
    originY: 0.5,
  });
  return true;
}
