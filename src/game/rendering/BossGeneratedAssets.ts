/** Generated sheets use fixed anchors and the existing simulation clock. */
import type { BossPixelPose } from "./BossPixelArt";
export const BOSS_FX_ATLAS = "boss-three-generated-fx";
export const BOSS_FX_FRAME_SIZE = 128;
export const BOSS_FX_CLIPS = {
  fire: { anchor: [12, 64], extent: 112 },
  stomp: { anchor: [64, 70], extent: 64 },
  nova: { anchor: [64, 70], extent: 64 },
  spikes: { anchor: [64, 112], extent: 46 },
  marks: { anchor: [64, 116], extent: 42 },
  chain: { anchor: [12, 64], extent: 112 },
} as const;
export type BossFxClip = keyof typeof BOSS_FX_CLIPS;

/** Head emission positions for the generated, shared-scale body poses. */
export function generatedBossHeadPosition(pose: BossPixelPose, index: number): { x: number; y: number } {
  // Match scripts/expedition/beast.mjs. The mouth is nine pixels below the head pivot.
  const lowered = pose === "crouch" || pose === "impact";
  const dy = pose === "stagger" ? 6 : lowered ? 3 : pose === "roar" ? -1 : pose === "lunge" ? 1 : 0;
  const casting = pose === "crouch" || pose === "roar";
  return {
    x: (index - 1) * (pose === "roar" ? 20 : 19) - (pose === "lunge" ? 2 : 0),
    y: (index === 1 ? -12 : 0) + dy + 9 - (casting ? index === 1 ? 1 : 4 : 0),
  };
}
