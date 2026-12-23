import type { TechNodeId } from "../meta/techTree";
import { ARENA_ATTACK_PROFILES } from "./attackProfiles";
import { KNOCK } from "./knockback";

/** 配置只定义交互和局内效果。状态与解锁归当前 GameCore 和 TechStore 所有。 */
export const ARENA_OBJECTS = {
  obelisk: {
    node: "A1" satisfies TechNodeId,
    radius: 48,
    holdSeconds: 3,
    decayPerSecond: 0.5,
    spawnDistance: 136,
    pulse: ARENA_ATTACK_PROFILES.obeliskPulse,
    pulseLife: 0.55,
  },
} as const;
export type ArenaKind = keyof typeof ARENA_OBJECTS;
export type ArenaIndicator = "cyan" | "gold";

/** 控制不附带元素与伤害，不能借零伤命中触发暴击、吸血、命中被动或经验。 */
export const ARENA_CONTROLS = {
  [ARENA_ATTACK_PROFILES.obeliskPulse.skillId]: {
    radius: 104, stunSeconds: 1.2, knock: KNOCK.obeliskPulse,
  },
} as const;
