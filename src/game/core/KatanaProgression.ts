import { KATANA_MAX_XP, KATANA_PICK_LEVELS, KATANA_THRESHOLDS, katanaLevel } from "../data/katanaGrowth";
import { isKatanaRun } from "../data/katanaRework";
import type { GameCore } from "./GameCore";
import { showReward } from "./ProgressNotices";

/** killEnemy 去重后调用。只登记新跨过的门槛，休整沿用 advanceRestChoices。 */
export function grantKatanaXp(core: GameCore, amount: number) {
  if (!isKatanaRun(core) || core.tutorialMode || core.katanaXp >= KATANA_MAX_XP) return;
  const before = katanaLevel(core.katanaXp);
  core.katanaXp = Math.min(KATANA_MAX_XP, core.katanaXp + amount);
  const level = katanaLevel(core.katanaXp);
  if (level === before) return;
  core.katanaLevelUpAt = core.time;
  const picks = KATANA_PICK_LEVELS.filter(lv => before < lv && lv <= level).length;
  core.pendingLevels += picks;
  const suffix = picks ? ` · 波末选卡 +${picks}` : "";
  showReward(core, `太刀 Lv.${level}${suffix}`, "#ffd24a");
}

/** DEV 调级只定位经验，不补发或清空波末选择。同级可重播刀身特效。 */
export function devSetKatanaLevel(core: GameCore, level: number) {
  if (!import.meta.env.DEV || !isKatanaRun(core) || core.tutorialMode ||
      !Number.isInteger(level) || level < 1 || level > KATANA_THRESHOLDS.length) return;
  const previous = katanaLevel(core.katanaXp);
  if (previous !== level) core.katanaXp = KATANA_THRESHOLDS[level - 1];
  core.katanaLevelUpAt = level >= previous ? core.time : -Infinity;
}
