import { ATTRIBUTE_POINTS_PER_LEVEL } from "../../data/constants";
import { convertLegacyXp, scheduledTalentCount, xpRequired } from "../../data/growthRules";

export type LegacyVersion = 1 | 2 | 3 | 4;

/** source 记录首次转换前的格式。progressionSource 仍单独追踪历史统计覆盖。 */
export interface GrowthLedger {
  source: LegacyVersion | 5;
  emblems: number;
  /** 不含已进入 pendingLevels 的本轮。 */
  talentDebt: number;
  /** 非空时 P/Q 仍为旧余额，满条也仍使用旧需求。 */
  legacy: null | { phase: "victory" | "rest"; fullXp: boolean };
}

export function newGrowthLedger(): GrowthLedger {
  return { source: 5, emblems: 0, talentDebt: 0, legacy: null };
}

export function legacyTalentDebt(lastRest: number, katana: boolean): number {
  return katana ? 0 : Math.max(0,
    scheduledTalentCount("v5", lastRest) - scheduledTalentCount("legacy", lastRest));
}

interface GrowthBalance {
  growth: GrowthLedger;
  player: { lvl: number; xp: number; xpNext: number };
  attributePoints: number;
  attrPicks: number;
}

/** 调用点是确认旧组并扣完本次消耗之后，或首次从胜利页继续无尽。
 * 不重放回血、休整、战绩或天赋发放。真实跨级由调用方用 gained 处理一次。 */
export function settleLegacyGrowth(input: GrowthBalance): GrowthBalance & { gained: number } {
  const { growth, player } = input;
  if (!growth.legacy) return { ...input, gained: 0 };
  const continuing = growth.legacy.phase === "victory";
  let { lvl, xp, xpNext } = player;
  if (growth.legacy.fullXp) {
    if (xpNext !== xpRequired("player", lvl, "legacy") || !Number.isFinite(xp) || xp < xpNext)
      throw new RangeError("旧满条与人物等级不符");
    while (xp >= xpNext) {
      xp -= xpNext;
      lvl++;
      xpNext = xpRequired("player", lvl, "legacy")!;
    }
    xp = convertLegacyXp("player", lvl, xp);
    xpNext = xpRequired("player", lvl, "v5")!;
  }
  const gained = lvl - player.lvl;
  const points = input.attributePoints + gained * ATTRIBUTE_POINTS_PER_LEVEL;
  const quota = input.attrPicks + Number(continuing);
  if (![points, quota].every(n => Number.isSafeInteger(n) && n >= 0))
    throw new RangeError("旧属性余额越界");
  const pairs = Math.min(points, quota);
  const remaining = continuing ? Math.max(2, pairs) : pairs;
  return {
    player: { lvl, xp, xpNext }, gained,
    attributePoints: remaining, attrPicks: remaining,
    growth: { ...growth, legacy: null, emblems: points === quota ? growth.emblems : 1 },
  };
}
