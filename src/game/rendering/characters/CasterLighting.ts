import { PALETTE_HEX as C } from "../../data/palette";
import type { AtlasSpritePose, PixelPainter } from "../PixelPainter";

const TOP = Number.parseInt(C.bone.slice(1), 16);
export const ARCANE_LIGHT = { side: Number.parseInt(C.iceDeep.slice(1), 16), sideAlpha: 0.38, topAlpha: 0.32 };
export const DOMAIN_LIGHT = { side: Number.parseInt(C.psiPurple.slice(1), 16), sideAlpha: 0.48, topAlpha: 0.36 };

/** 在原帧后垫一像素受光边。半透明冲刺、残影与剪影保持原帧透明度。 */
export function drawCasterBody(
  p: PixelPainter, key: string, frame: string, body: AtlasSpritePose, light: typeof ARCANE_LIGHT,
): void {
  if (p.globalAlpha === 1 && p.alphaScale === 1 && p.silhouetteOverride === null && body.silhouette === undefined) {
    try {
      p.globalAlpha = light.topAlpha;
      p.spriteFrame(key, frame, { ...body, y: body.y - 1, silhouette: TOP });
      p.globalAlpha = light.sideAlpha;
      p.spriteFrame(key, frame, { ...body, x: body.x - 1, silhouette: light.side });
    } finally {
      p.globalAlpha = 1;
    }
  }
  p.spriteFrame(key, frame, body);
}
