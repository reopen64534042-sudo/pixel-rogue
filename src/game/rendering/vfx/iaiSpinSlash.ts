import type Phaser from "phaser";
import type { Slash } from "../../core/types";
import type { PixelPainter } from "../PixelPainter";

const FRAME_SIZE = 112;
const FRAME_COUNT = 6;
const ART_RADIUS = 52;

export function preloadKatanaSlashes(scene: Phaser.Scene): void {
  for (const key of ["katana-slash", "katana-spin"]) {
    scene.load.spritesheet(key, import.meta.env.BASE_URL + "assets/vfx/" + key + "-112x112-6f.png", {
      frameWidth: FRAME_SIZE,
      frameHeight: FRAME_SIZE,
    });
  }
}

/** 同一套锚点和取帧规则。左半场镜像挥砍，回旋斩保持原旋向。 */
export function drawKatanaSlash(painter: PixelPainter, slash: Slash): boolean {
  const key = slash.spin ? "katana-spin" : "katana-slash";
  if (!painter.hasTexture(key)) return false;
  const progress = 1 - slash.life / slash.max;
  const frame = Math.max(0, Math.min(FRAME_COUNT - 1, Math.floor(progress * FRAME_COUNT)));
  const scale = slash.r / ART_RADIUS;
  const mirror = !slash.spin && Math.cos(slash.a) < 0;
  const alpha = painter.globalAlpha;
  painter.globalAlpha = 1;
  painter.spriteFrame(key, String(frame), {
    x: Math.round(slash.x), y: Math.round(slash.y), originX: 0.5, originY: 0.5,
    angle: slash.spin ? 0 : mirror ? slash.a - Math.PI : slash.a,
    scaleX: mirror ? -scale : scale, scaleY: scale,
  });
  painter.globalAlpha = alpha;
  return true;
}
