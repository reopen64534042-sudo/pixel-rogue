import {
  ACHIEVEMENTS, availableAchievements, type Achievement, type AchievementId,
} from "../game/meta/achievements";
import type { CareerTotals } from "../game/meta/career";
import { saveErrorMessage, type SyncSaveStore } from "./SaveBackend";

export const ACHIEVEMENT_KEY = "pixelrogue_achievements_v1";

export interface AchievementProgress {
  /** 包括战绩能够证明、但独立成就档仍待补记的项目。 */
  unlocked: ReadonlySet<AchievementId>;
  added: readonly Achievement[];
  error: string | null;
}

function readUnlocked(raw: string | null): Set<AchievementId> {
  if (raw === null) return new Set();
  const data: unknown = JSON.parse(raw);
  if (data && typeof data === "object" && Object.keys(data).length === 2 && "v" in data && data.v === 1 &&
      "unlocked" in data && Array.isArray(data.unlocked) && data.unlocked.length <= ACHIEVEMENTS.length &&
      data.unlocked.every(id => ACHIEVEMENTS.some(goal => goal.id === id)) &&
      new Set(data.unlocked).size === data.unlocked.length) return new Set<AchievementId>(data.unlocked);
  throw new Error("成就记录损坏或版本不兼容，保留原数据");
}

/** 战绩先独立落盘。成就拒写时下次从累计重新核对，不能将一场成功的结算改判为失败。 */
export function syncAchievements(store: SyncSaveStore, totals: CareerTotals): AchievementProgress {
  const available = availableAchievements();
  const earned = available.filter(goal => goal.measure(totals) >= goal.target);
  let unlocked = new Set<AchievementId>();
  try {
    const raw = store.getItem(ACHIEVEMENT_KEY);
    const stored = readUnlocked(raw);
    unlocked = new Set([...stored].filter(id => available.some(goal => goal.id === id)));
    const added = earned.filter(goal => !unlocked.has(goal.id));
    if (added.length) {
      for (const goal of added) {
        unlocked.add(goal.id);
        stored.add(goal.id);
      }
      if (store.getItem(ACHIEVEMENT_KEY) !== raw) throw new Error("成就已在别处更新，请重新读取");
      store.setItem(ACHIEVEMENT_KEY, JSON.stringify({ v: 1, unlocked: [...stored] }));
    }
    return { unlocked, added, error: null };
  } catch (error) {
    for (const goal of earned) unlocked.add(goal.id);
    return { unlocked, added: [], error: saveErrorMessage(error) };
  }
}
