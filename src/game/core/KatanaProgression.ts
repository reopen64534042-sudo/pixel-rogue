import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { KATANA_ARTS, KATANA_MAX_XP, KATANA_PICK_LEVELS, KATANA_THRESHOLDS, katanaIaiCap, katanaLevel, secondaryRoundSettled } from "../data/katanaGrowth";
import { hasCounter, isShadowPrimary, isKatanaRun, isShadowArt, SHADOW_RETURN, type KatanaArt } from "../data/katanaRework";
import { LIGHTNING_FLASH, SPEED_ADVANCED, SPEED_ULTIMATES, SHADOW_OPENING, SHADOW_ADVANCED, SHADOW_ULTIMATES } from "../data/talents/warrior";
import type { GameCore } from "./GameCore";
import { KatanaUltimate } from "./KatanaUltimate";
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
  const unlocked = KATANA_ARTS
    .filter(art => before < art.level && level >= art.level)
    .map(art => art.name).join("、");
  showReward(core, `太刀 Lv.${level}${unlocked ? " · " + unlocked : ""}${suffix}`, "#ffd24a");
}

export function canDevEquipKatana(core: GameCore): boolean {
  return import.meta.env.DEV && isKatanaRun(core) && !core.tutorialMode &&
    (core.state === "play" || core.state === "pause" || core.state === "stats");
}

export function devFillKatanaIai(core: GameCore): string {
  if (!canDevEquipKatana(core) || core.startTalentPending || core.wavePhase !== "fight" || core.bpMode)
    return "请在太刀战斗中补势";
  if (core.inKatanaMotion) return "请等连招结束";
  core.warriorIaiStacks = katanaIaiCap(core.katanaXp);
  core.warriorIaiDist = 0;
  core.katanaIaiOverchargeAt = core.time;
  return `势已补满 · ${core.warriorIaiStacks} 层`;
}

/** 调级保留所学和队列，不能将已装配的副槽退回未解锁轮次，导致断点无法保存。 */
export function canDevSetKatanaLevel(core: GameCore, level: number) {
  return import.meta.env.DEV && isKatanaRun(core) && !core.tutorialMode &&
    Number.isInteger(level) && level >= 1 && level <= KATANA_THRESHOLDS.length &&
    (!core.learnedUltimate.secondaryArt || secondaryRoundSettled(KATANA_THRESHOLDS[level - 1], core.pendingLevels));
}

/** DEV 调级只定位经验，不补发或清空波末选择。同级可重播刀身特效。 */
export function devSetKatanaLevel(core: GameCore, level: number) {
  if (!canDevSetKatanaLevel(core, level)) return;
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

function trialBlock(core: GameCore): string {
  if (!canDevEquipKatana(core)) return "请进入太刀对局";
  if (hasCounter(core)) return "反击流尚未开放双修和终极";
  if (core.startTalentPending || (!core.player.upCounts[LIGHTNING_FLASH.n] && !core.player.upCounts[SHADOW_OPENING.n]))
    return "先选雷光一闪或分身突斩";
  if ((core.bpMode && core.bpMode !== "rest") || core.wavePhase === "collect")
    return "请先完成当前选择或收球";
  if (core.ultimate.charge.active || core.inKatanaMotion || core.iaiStar ||
      core.iaiAfterblades.length || core.katanaShadows.some(s => s.step < WB.shadow.endStep))
    return "请等终极和居合连招结束";
  return "";
}

function trialTechniques() {
  return new Set([LIGHTNING_FLASH, ...SPEED_ADVANCED, SHADOW_OPENING, ...SHADOW_ADVANCED].map(card => card.n));
}

export function clearDevKatanaTrial(core: GameCore) {
  core.devKatanaDual = undefined;
  core.combatInput.clear();
  core.devKatanaUltimate = undefined;
}

/** F2 试装不学习天赋，不改等级、势、波末候选或存档。跨波保留，撤下后回到本局实际所学。 */
export function devToggleKatanaDual(core: GameCore): string {
  const block = trialBlock(core);
  if (block) return block;
  if (core.devKatanaDual) {
    clearDevKatanaTrial(core);
    if (!core.player.upCounts[SHADOW_RETURN]) core.katanaFootprints.clear();
    return "已撤下试装，保留实际所学";
  }
  core.devKatanaDual = trialTechniques();
  return "双修六卡已生效，等级和选卡不变";
}

/** 主副顺序由第一张真实核心确定。允许尚未升到 Lv.13 的局临时试招。 */
export function devTryKatanaPair(core: GameCore, speed: string, shadow: string): string {
  const block = trialBlock(core);
  if (block) return block;
  if ((speed !== "神速" && speed !== "千刃") || !isShadowArt(shadow)) return "请选择两派各一个终极";
  const trial = new KatanaUltimate();
  trial.equipLearned(speed, core.player.picks);
  trial.equipLearned(shadow, core.player.picks);
  core.combatInput.clear();
  core.learnedUltimate.cancel();
  core.devKatanaDual = trialTechniques();
  core.devKatanaUltimate = trial;
  return `试装 ${trial.art} ＋ ${trial.secondaryArt} · 能量已满`;
}

export function devSetKatanaTrialEnergy(core: GameCore, segments: 0 | 1 | 2): string {
  const block = trialBlock(core);
  if (block) return block;
  if (!core.devKatanaUltimate) return "请先试装双终极";
  const charge = core.devKatanaUltimate.charge;
  charge.energy = segments * WB.ultimate.cost;
  return `试装能量 ${charge.energy}/${charge.cap}`;
}

/** F2 给当前流派补齐前置并切换终极，不占用正常排队的选卡。 */
export function devEquipKatanaArt(core: GameCore, art: KatanaArt | "充满"): string {
  if (!canDevEquipKatana(core)) return "请进入太刀对局";
  if (hasCounter(core)) return "反击流尚未开放双修和终极";
  if (art !== "充满" && core.devKatanaUltimate) return "请先撤下双终极试装";
  const shadow = isShadowPrimary(core.player.picks);
  if (art !== "充满" && shadow !== isShadowArt(art)) return "请选择本流派的终极";
  if (core.startTalentPending || (core.bpMode && core.bpMode !== "rest") || core.wavePhase === "collect")
    return "请先完成当前选择或收球";
  if (core.ultimate.charge.active || core.inKatanaMotion || core.iaiStar || core.iaiAfterblades.length)
    return "请等终极和居合连招结束";
  if (art !== "充满") {
    const { picks, upCounts } = core.player;
    const group = shadow ? SHADOW_ULTIMATES : SPEED_ULTIMATES;
    if (!group.some(card => card.n === art)) return "未开放该终极";
    for (const card of group) {
      const index = picks.indexOf(card.n);
      if (index >= 0) picks.splice(index, 1);
      delete upCounts[card.n];
    }
    const before = shadow ? SHADOW_ADVANCED : [LIGHTNING_FLASH, ...SPEED_ADVANCED];
    for (const name of [...before.map(card => card.n), art]) {
      if (!picks.includes(name)) picks.push(name);
      upCounts[name] = 1;
    }
    core.ultimate.equip(art);
  }
  if (!core.ultimate.art) return "请先选择终极";
  core.ultimate.charge.gain(core.ultimate.charge.cap);
  return `${core.ultimate.art} · 能量已满`;
}
