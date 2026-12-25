import type { Profession, WarriorStyle } from "../core/types";

/** 非战士也会携带默认的 katana 字段，必须同时核对职业。 */
export function isKatanaRun(run: { prof: Profession; warriorStyle: WarriorStyle }): boolean {
  return run.prof === "warrior" && run.warriorStyle === "katana";
}

// 改造期仅开发环境开放。正式包与本地生产预览共用同一道门。
export const KATANA_ENTRY_PAUSED = import.meta.env.PROD;
export const KATANA_PAUSE_LABEL = "升级改造中";
