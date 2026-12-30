import { isAchievementAvailable } from "../../config/edition";
import type { RunRecordWeapon } from "../../services/StorageService";
import { reachesDamageThreshold } from "../core/DamageMath";
import { STANDARD_VICTORY_WAVE } from "../data/difficulty";
import type { CareerTotals } from "./career";

export const ACHIEVEMENT_GROUPS = {
  road: "远征", combat: "战斗", master: "武器", trial: "挑战",
} as const;

type Group = keyof typeof ACHIEVEMENT_GROUPS;
type Unit = "波" | "局" | "个" | "级" | "点" | "把" | "tier";
type Measure = (totals: CareerTotals) => number;

function goal<Id extends string>(
  id: Id, group: Group, name: string, condition: string, target: number, unit: Unit,
  measure: Measure, hint = "",
) {
  return { id, group, name, condition, target, unit, measure, hint };
}

function reach<Id extends string>(id: Id, name: string, wave: number) {
  return goal(id, "road", name, `到达第 ${wave} 波。`, wave, "波", t => t.furthestWave);
}

function master<W extends RunRecordWeapon>(weapon: W, name: string) {
  return {
    ...goal(`master-${weapon}` as const, "master", name, "", 1, "局", t => t.weapons[weapon]?.victories ?? 0),
    weapon,
  };
}

export function clearedWeapons(t: CareerTotals): number {
  return Object.values(t.weapons).filter(p => p.victories > 0).length;
}

// T0 也算一次有记录的通关。序数 0 表示阶层未知，1–6 对应 T0–T5。
const highestTier: Measure = t => (t.bestTier ?? -1) + 1;
export const HEAVY_HIT_TARGET = 5000;

/** 仅在门槛处消除运算尾差，保留原始战绩，其他成就仍按原口径比较。 */
export function highestHitProgress(amount: number): number {
  return amount < HEAVY_HIT_TARGET && reachesDamageThreshold(amount, HEAVY_HIT_TARGET)
    ? HEAVY_HIT_TARGET : amount;
}

/** 仅依据正式战绩解锁。ID 独立于排列、文案和门槛，不能用界面序号存档。 */
export const ACHIEVEMENTS = [
  goal("first-run", "road", "踏出第一步", "留下一份冒险战绩。", 1, "局", t => t.runs),
  reach("ruins", "穿过遗迹", 11),
  reach("lava", "熔火之后", 21),
  goal("first-clear", "road", "星渊破晓", `首次击败第 ${STANDARD_VICTORY_WAVE} 波首领。`, 1, "局", t => t.victories),
  reach("endless", "再向前一步", STANDARD_VICTORY_WAVE + 1),
  reach("night", "长夜行者", 40),
  reach("stars", "群星尽头", 50),

  goal("vanguard", "combat", "初露锋芒", "累计击杀 1,000 个敌人。", 1000, "个", t => t.kills),
  goal("breakthrough", "combat", "破阵", "单局击杀 3,000 个敌人。", 3000, "个", t => t.mostKills),
  goal("elite-hunter", "combat", "精英猎手", "累计击杀 500 个精英。", 500, "个", t => t.eliteKills),
  goal("beast-hunter", "combat", "三首之敌", "累计击败 40 个首领。", 40, "个", t => t.bossKills,
    "前三十波共有三个首领。无尽中的首领也计入累计。"),
  goal("summit", "combat", "登峰", "单局角色达到 45 级。", 45, "级", t => t.highestLevel,
    "统计角色等级，武器单独升级。"),
  goal("heavy-hit", "combat", "一击千钧", "战报最高一击达到 5,000 点。", HEAVY_HIT_TARGET, "点", t => highestHitProgress(t.highestHit),
    "与战报相同，按最终修正前的单次伤害统计。"),
  goal("legion", "combat", "万军丛中", "累计击杀 50,000 个敌人。", 50000, "个", t => t.kills),

  master("charged", "贯穿星幕"),
  master("laser", "光束如线"),
  master("missile", "星火齐发"),
  master("arcane", "三相生辉"),
  master("domain", "奇点之眼"),
  master("katana", "刹那留影"),
  master("greatsword", "重剑无锋"),

  goal("all-weapons", "trial", "七武齐鸣", "七把武器分别通关。", 7, "把", clearedWeapons),
  goal("ten-clears", "trial", "常胜之路", "累计通关 10 次。", 10, "局", t => t.victories),
  goal("hard", "trial", "苦难行军", "在 T2 苦难或更高难度通关。", 3, "tier", highestTier),
  goal("inferno", "trial", "炼狱归来", "在 T4 炼狱或更高难度通关。", 5, "tier", highestTier),
  goal("desperate", "trial", "绝境破局", "在 T5 绝境通关。", 6, "tier", highestTier),
  goal("fate", "trial", "与命运对赌", "开启命运税并通关。", 1, "局", t => t.taxVictories),
  goal("fate-reversed", "trial", "逆转命运", "开启命运税，在 T5 绝境通关。", 6, "tier",
    t => (t.bestTaxTier ?? -1) + 1, "同一局必须同时满足两个条件。"),
] as const;

export type Achievement = typeof ACHIEVEMENTS[number];
export type AchievementId = Achievement["id"];

export function availableAchievements(): readonly Achievement[] {
  return ACHIEVEMENTS.filter(goal => isAchievementAvailable(goal.id));
}

export function earnedAchievements(totals: CareerTotals): Achievement[] {
  return ACHIEVEMENTS.filter(goal => goal.measure(totals) >= goal.target);
}
