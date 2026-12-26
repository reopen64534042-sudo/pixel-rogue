import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { KATANA_MAX_XP, KATANA_PICK_LEVELS, KATANA_THRESHOLDS, katanaLevel } from "../data/katanaGrowth";
import { isKatanaRun } from "../data/katanaRework";
import { LIGHTNING_FLASH, SPEED_ADVANCED, SPEED_ULTIMATES } from "../data/talents/warrior";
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
  const unlocked = [
    before < WB.flurry.level && level >= WB.flurry.level ? "乱刃" : "",
    before < WB.iai.overflowLevel && level >= WB.iai.overflowLevel ? "流·初" : "",
    before < WB.iai.hasteLevel && level >= WB.iai.hasteLevel ? "疾刃" : "",
    before < WB.gale.level && level >= WB.gale.level ? "引风斩、引风护体" : "",
    before < WB.flow.level && level >= WB.flow.level ? "流·续" : "",
    before < WB.katanaChain.level && level >= WB.katanaChain.level ? "连斩" : "",
    before < WB.spin.level && level >= WB.spin.level ? "回旋斩" : "",
    before < WB.bladeEdge.level && level >= WB.bladeEdge.level ? "刃锋" : "",
    before < WB.extreme.level && level >= WB.extreme.level ? "流·极" : "",
    before < WB.mirror.level && level >= WB.mirror.level ? "明镜止水" : "",
    before < WB.clarity.level && level >= WB.clarity.level ? "刀心通明" : "",
  ].filter(Boolean).join("、");
  showReward(core, `太刀 Lv.${level}${unlocked ? " · " + unlocked : ""}${suffix}`, "#ffd24a");
}

/** DEV 调级只定位经验，不补发或清空波末选择。同级可重播刀身特效。 */
export function devSetKatanaLevel(core: GameCore, level: number) {
  if (!import.meta.env.DEV || !isKatanaRun(core) || core.tutorialMode ||
      !Number.isInteger(level) || level < 1 || level > KATANA_THRESHOLDS.length) return;
  const previous = katanaLevel(core.katanaXp);
  if (previous !== level) core.katanaXp = KATANA_THRESHOLDS[level - 1];
  if (level < WB.flurry.level) {
    core.warriorSwingCount = 0;
    core.katanaThrusts.length = 0;
  }
  if (level < WB.gale.level) {
    core.katanaGaleCount = 0;
    core.katanaWindShield = 0;
    core.katanaWindShieldT = 0;
    core.katanaGales.length = 0;
  }
  if (level < WB.iai.hasteLevel) core.warriorIaiHasteT = 0;
  if (level < WB.katanaChain.level) core.warriorChainCount = 0;
  if (level < WB.clarity.level) core.katanaClarityCount = core.katanaClarityT = 0;
  if (level < WB.mirror.level) core.katanaMirror = null; // 调级不刷新每波额度
  if (level < WB.spin.level) core.katanaSpinCd = 0;
  if (level < WB.iai.overflowLevel && core.warriorIaiStacks >= WB.iai.cap) {
    core.warriorIaiStacks = WB.iai.cap;
    core.warriorIaiDist = 0;
    core.katanaIaiOverchargeAt = -Infinity;
  }
  core.katanaLevelUpAt = level >= previous ? core.time : -Infinity;
}

/** 只给 DEV 的当前局配装。不改等级、待选次数、其他天赋或进行中的技能。 */
export function devEquipSpeedArt(core: GameCore, art: "神速" | "千刃" | "充满"): string {
  if (!import.meta.env.DEV || !isKatanaRun(core) || core.tutorialMode || core.state !== "play")
    return "请进入太刀对局";
  if (core.startTalentPending || (core.bpMode && core.bpMode !== "rest") || core.wavePhase === "collect")
    return "请先完成当前选择或收球";
  if (core.ultimate.charge.active || core.inIaiStep || core.iaiStar || core.iaiAfterblades.length)
    return "请等终极和居合连招结束";
  if (art !== "充满") {
    const { picks, upCounts } = core.player;
    for (const card of SPEED_ULTIMATES) {
      const index = picks.indexOf(card.n);
      if (index >= 0) picks.splice(index, 1);
      delete upCounts[card.n];
    }
    for (const name of [LIGHTNING_FLASH.n, ...SPEED_ADVANCED.map(card => card.n), art]) {
      if (!picks.includes(name)) picks.push(name);
      upCounts[name] = 1;
    }
    core.ultimate.equip(art);
  }
  if (!core.ultimate.art) return "请先选择终极";
  core.ultimate.charge.gain(core.ultimate.charge.cap);
  return `${core.ultimate.art} · 能量已满`;
}
