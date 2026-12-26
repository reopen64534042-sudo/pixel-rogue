import type { Profession, WarriorStyle } from "../core/types";

/** 非战士也会携带默认的 katana 字段，必须同时核对职业。 */
export function isKatanaRun(run: { prof: Profession; warriorStyle: WarriorStyle }): boolean {
  return run.prof === "warrior" && run.warriorStyle === "katana";
}

export const KATANA_OPENING_PLACEHOLDERS = [
  ["残影流", "残影起笔"], ["反击流", "见切"], ["剑气流", "剑气"], ["猎杀流", "追猎"],
] as const;

// 正式版与开发版共用入口开关，选人、教程和继续冒险同步开放。
export const KATANA_ENTRY_PAUSED = false;
export const KATANA_PAUSE_LABEL = "升级改造中";
