import type { Player, Profession, WarriorStyle } from "../core/types";

/** 非战士也会携带默认的 katana 字段，必须同时核对职业。 */
export function isKatanaRun(run: { prof: Profession; warriorStyle: WarriorStyle }): boolean {
  return run.prof === "warrior" && run.warriorStyle === "katana";
}

// 残影目前仅供开发试玩，老断点的核心补选仍走原极速路线。
export const SHADOW_ENABLED = import.meta.env.DEV;
export const SHADOW_CORE = "分身突斩";
export const SHADOW_RETURN = "原路回斩";
export const SHADOW_SEVER = "斩影";
export const SHADOW_ADVANCED_NAMES = [SHADOW_RETURN, SHADOW_SEVER] as const;

// 断点、待选和图鉴使用同一份改名表。旧冲刺「残心」仍走退役卡补选。
export const KATANA_TALENT_RENAMES = {
  "居合·穿透": "居合·残刃",
  "残影起笔": SHADOW_CORE,
  "留影斩": SHADOW_CORE,
  "重墨": SHADOW_RETURN,
  "残心·合斩": SHADOW_SEVER,
  "普攻追斩": SHADOW_SEVER,
} as const;

export function hasKatanaShadow(run: { prof: Profession; warriorStyle: WarriorStyle; player: Player }): boolean {
  return SHADOW_ENABLED && isKatanaRun(run) && run.player.upCounts[SHADOW_CORE] === 1;
}

export const KATANA_OPENING_PLACEHOLDERS = [
  ["残影流", SHADOW_CORE], ["反击流", "见切"], ["剑气流", "剑气"], ["猎杀流", "追猎"],
] as const;

// 正式版与开发版共用入口开关，选人、教程和继续冒险同步开放。
export const KATANA_ENTRY_PAUSED = false;
export const KATANA_PAUSE_LABEL = "升级改造中";
