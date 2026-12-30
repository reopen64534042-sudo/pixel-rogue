import { isKatanaRun } from "../data/katanaRework";
import { KATANA_KILL_XP } from "../data/katanaGrowth";
import { isBossWave } from "../data/boss";
import { clearBossTransient, spawnBoss } from "./BossSystem";
import { clearMissileTransient } from "./MissileSystem";
import { clearDomainTransient } from './DomainSystem';
import { waveTheme } from "../data/enemies";
import { eliteBatches } from "../data/waveBatches";
import { WaveBatches } from "./WaveBatches";
import { shieldRebuildSeconds } from "../data/warriorBalance";
import { STANDARD_VICTORY_WAVE } from "../data/difficulty";
import { attrPicksPerWave } from "./AttributeSystem";
import { hasTriDash } from "./CombatInput";
import { settleRestHealing, settleSurplusPotions } from "./Healing";
import { showReward, showWaveStart } from "./ProgressNotices";
import type { GameCore } from "./GameCore";
function standardQuota(wave: number) {
  return Math.min(150, 20 + (wave - 1) * 10);
}

export function waveQuota(this: GameCore, n: number) {
  return isBossWave(n) ? 1 : standardQuota(n);
}

/** 精英数量按本波的实际精英批次计算，首领波没有精英。 */
export function eliteQuotaForWave(n: number): number {
  return eliteBatches(n).length;
}

/** 标准局和无尽沿用同一节奏，候选耗尽的补偿由 TalentSystem 发放。 */
export function isTalentWave(wave: number): boolean {
  return wave % 4 === 3;
}

export function startNextWave(this: GameCore) {
  this.ensurePlay(); // Issue #34
  if (
    this.state !== "play" ||
    this.wavePhase !== "rest" ||
    this.bpMode === "attr" ||
    this.bpMode === "box" ||
    this.bpMode === "level" ||
    this.pendingLevels > 0 ||
    this.mageElementPickPending
  )
    return false;
  // 使用最后一次休整状态重打本波。DEV 复活没有报告，不能写入这个断点。
  if (this.bpMode === "rest") {
    const wasConflicted = this.runSave.conflicted;
    const hadError = Boolean(this.lastRunSaveError);
    if (!this.saveRunCheckpoint() && (!hadError || (!wasConflicted && this.runSave.conflicted))) {
      // 新出现的失败先停在报告，给玩家看到风险的机会。再次确认仍可离线游玩。
      this.showRestBar();
      return false;
    }
  }
  this.bpMode = null;
  // 仅真正开波才清空窗口，与从休整断点继续一致。同波增援不经过此处。
  this.lifestealWindow.length = 0;
  clearBossTransient(this);
  this.enemyVisualEvents = [];
  this.texts = this.texts.filter(t => !t.progressNotice);
  this.arena.clearOnRest(this);
  this.ultimate.cancel();
  if (isKatanaRun(this)) {
    this.warriorIaiRush = this.iaiStar = null;
    this.iaiAfterblades.length = this.katanaThrusts.length = 0;
    this.clearKatanaShadows();
    this.warriorIaiLanded = false;
    this.warriorIaiContactUntil = -1;
    this.warriorIaiTrailRelease = null;
  }
  this.waveN++;
  this.katanaMirrorUsed = false;
  this.katanaMirror = null;
  const theme = waveTheme(this.waveN);
  this.themeGuarantee = isBossWave(this.waveN) ? null : theme.signature ?? null;
  // S2：每波重置节点天赋开关（同一波多只精英只发一次）
  this.waveTalentGiven = false;
  // S1：属性次数按波发放，波末消费
  // #134：换波清零单波额度，再走统一入口（基础额度与宝箱共享同一个 3 次上限）
  this.attrGrantedThisWave = 0;
  this.grantAttrPicks(attrPicksPerWave(this.waveN));
  this.beginWaveReport();
  this.quota = this.waveQuota(this.waveN);
  this.spawnedThisWave = 0;
  this.waveBatches = null;
  this.webs.clear();
  this.waveEliteAffixes = [];
  this.potionGrow = 0; // 血包转化计数每波重置，已获得的生命上限永久保留
  this.boxDropsThisWave = 0; // 宝箱掉落名额每波重置
  this.eliteBoxPointsThisWave = 0; // Issue #87：精英宝箱点数上限每波重置
  this.spawnCd = 1.2;
  this.wavePhase = "fight";
  this.state = "play";
  if (isBossWave(this.waveN)) {
    spawnQuotaBoss(this);
    this.spawnedThisWave = 1;
  }
  prepareWaveDefenses(this);
  this.player.ndUsed = false; // 不屈战魂: 每波重置
  this.warriorBloodDebtStacks = 0;
  this.warriorBloodDebtT = 0;
  showWaveStart(this, theme.name);
  this.audio.beep(160, 0.25, "sawtooth", 0.07, 60);
  return true;
}

/** 只在开波通过存档及选卡检查后调用。补格不推进招式，也不触发冲刺收尾。 */
function prepareWaveDefenses(core: GameCore) {
  const p = core.player;
  core.combatInput.clear();
  p.dashT = -1;
  p.dashRe = 0;
  p.dashCharges = hasTriDash(core) ? 1 : p.dashLv ? 1 + p.dashChargeLv : 0;
  core.warriorTriSlotRe.fill(0);
  core.magePhaseCd = core.mageMirrorCd = 0;
  core.contactKnockCd = core.counterCd = 0;
  core.laser.escapeCd = core.missile.escapeUntil = 0;
  if (p.upCounts["铁壁"] && p.shieldMax > 0) {
    // 保底已完成原先在充的第一层。已有层时保留未完成的真实战斗进度。
    if (p.shield === 0 || p.shield >= p.shieldMax)
      p.shieldCd = shieldRebuildSeconds(p.upCounts);
    p.shield = Math.max(1, p.shield);
  }
}

/** 保留已装填、一次性机会、连段、个人积累和独立战斗计时。 */
function endTemporaryEffects(core: GameCore) {
  core.player.hurtCd = core.enemySlowT = core.bossSlowT = 0;
  core.webs.clear();
  core.dashFireBoostT = core.dodgeBoostT = core.dodgeProcT = 0;
  core.bullets.length = core.missiles.length = core.trailZones.length = core.burnZones.length = 0;
  core.magePhaseT = core.mageShield = core.mageShieldT = core.mageShieldMaxT = 0;
  core.mageDecoys.length = core.mageDelayedBlasts.length = core.mageGroundZones.length = 0;
  core.magePrism = core.mageFirePulse = core.mageBridgeFx = null;
  core.katanaWindShield = core.katanaWindShieldT = 0;
  core.warriorLeapInvulnT = core.warriorLeapHasteT = core.warriorIaiHasteT = 0;
  core.warriorLianShanT = core.warriorHeavyReadyT = core.warriorResolveT = core.warriorDashBoostT = 0;
  core.warriorBloodDebtStacks = core.warriorBloodDebtT = 0;
  core.warriorWaves.length = core.warriorEchoes.length = 0;
}

export function enterRest(this: GameCore) {
  this.finishWaveReport();
  if (
    this.waveN >= STANDARD_VICTORY_WAVE &&
    !this.endlessMode &&
    !this.victory
  ) {
    this.triggerVictory();
    return;
  }
  // W30 由 triggerVictory 同步。普通波在发卡前同步，失败则保留待记击杀。
  this.syncRunCodex();
  endTemporaryEffects(this);
  settleRestHealing(this);
  this.iaiStar = null;
  this.iaiAfterblades.length = 0;
  this.clearKatanaShadows();
  this.wavePhase = "rest";
  this.katanaMirror = null;
  if (isKatanaRun(this)) {
    this.warriorSwingCount = 0;
    this.katanaGaleCount = 0;
    this.katanaThrusts.length = 0;
    this.katanaGales.length = 0;
  }
  this.bpMode = "rest";
  // 太刀的待选已在击杀时登记。其他武器标准局开局一次，加上 W3/7/11/15/19/23/27 共八次，无尽从 W31 起继续。
  if (!isKatanaRun(this) && isTalentWave(this.waveN) && !this.waveTalentGiven) {
    this.waveTalentGiven = true;
    this.pendingLevels++;
    showReward(this, "天赋选择 +1");
  }
  // S2：宝箱改为「属性选择次数」。
  // 天赋已是一次性获得（max=1），原来的「宝箱强化已学天赋」没有对象可强化，
  // 且 rollBoxPicks 的 `lv > 0 && lv < max` 会恒假——不报错，只会静默退化成
  // 「转经验 + 血包」（Issue #71 兜底）。在属性阶段之前折算，属性面板一次拿到
  // 全部次数，休整链保持「属性 → 天赋 → 报告」三步。
  if (this.boxPicks > 0) {
    // #134：宝箱也走统一入口，受单波额度约束（基础 + 宝箱合计 ≤ 3）
    const granted = this.grantAttrPicks(this.boxPicks);
    const lost = this.boxPicks - granted;
    showReward(this, lost > 0 ? `宝箱 +${granted} 次属性（本波已满）` : `宝箱 +${granted} 次属性`);
    this.boxPicks = 0;
  }
  // v139：精英波（4/8/12/16/20/24/28）额外给 1 次属性消费额度，
  // 让升级点有出口、不长期堆积；额度与精英刷新规则共用同一函数。
  if (
    (eliteQuotaForWave(this.waveN) > 0 || isBossWave(this.waveN)) &&
    this.attrMilestoneWave !== this.waveN
  ) {
    this.attrMilestoneWave = this.waveN;
    this.attrPicks += 1;
    showReward(this, `${isBossWave(this.waveN) ? "首领波" : "精英波"} · 选择额度 +1`);
  }
  this.advanceRestChoices();
}

function spawnQuotaEnemy(core: GameCore, type: string, elite: boolean) {
  const enemy = core.spawnEnemy(type, elite);
  if (isKatanaRun(core)) {
    enemy.katanaReward = enemy.elite ? KATANA_KILL_XP.elite : KATANA_KILL_XP.normal;
  }
  core.spawnedThisWave++;
  return enemy;
}

function spawnQuotaBoss(core: GameCore) {
  spawnBoss(core);
  if (isKatanaRun(core) && core.bossState) core.bossState.enemy.katanaReward = standardQuota(core.waveN);
}

export function updateWave(this: GameCore, dt: number) {
  // v83：教程练习场冻结波次，不刷怪、不结算、不进入休整。
  if (this.tutorialMode || this.player.hp <= 0) return;
  // ---- 波次推进: 刷满配额且全部清空才算过波 ----
  if (this.wavePhase === "fight") {
    if (isBossWave(this.waveN) && this.spawnedThisWave < this.quota) {
      this.quota = 1;
      spawnQuotaBoss(this);
      this.spawnedThisWave = 1;
    } else if (this.spawnedThisWave < this.quota) {
      this.spawnCd = Math.max(0, this.spawnCd - dt);
      if (this.spawnCd === 0 && this.enemies.length < 160) {
        this.waveBatches ??= new WaveBatches(this.waveN);
        if (this.waveBatches.deploy(this, spawnQuotaEnemy)) {
          this.spawnCd = Math.max(0.32, 1.2 - this.waveN * 0.07);
        }
      }
    } else if (this.enemies.length === 0) {
      this.confirmWaveClear();
      if (this.warriorLeapState) return;
      // 神速收刀或沿途一击可能在回身中途清场。只等已起步的真身抵达，不等留刀和余光。
      if (this.ultimate.returning && this.ultimate.shadow?.active) return;
      this.waveBatches = null;
      clearBossTransient(this, true);
      // 本波怪清空 → 收尾: 先吸经验球、选完升级，再收宝箱，最后休整
      this.arena.clearOnRest(this);
      this.clearKatanaShadows();
      this.wavePhase = "collect";
      // 战斗已结束，敌方在途攻击不应命中正在收球或选卡的玩家。
      this.ebullets = [];
      this.webs.cancelShots();
      if (this.prof==='mage' && this.mageWeapon==='domain') clearDomainTransient(this,true);
      if (this.prof === "shooter" && this.shooterWeapon === "missile") clearMissileTransient(this, false, true);
      this.gems.forEach((g) => (g.auto = true));
      this.boxes.forEach((b) => (b.auto = true)); // 未拾取的宝箱自动飞向玩家
      this.audio.beep(520, 0.2, "triangle", 0.06, 180);
    }
  } else if (this.wavePhase === "collect") {
    // 已经锁定的最后一次施法仍会获得法杖经验，可能排入一次元素选择。
    // 等冲刺或跃击结尾结算完毕，再一起保存武器进度与待选面板。
    if (this.ultimate.charge.active || this.gems.length || this.boxes.length || this.dashProtected || this.warriorLeapState) return;
    if (this.prof === "mage" && this.mageWeapon === "arcane" && this.castPhase !== "idle") return;
    settleSurplusPotions(this);
    this.completeShardMilestone();
    this.enterRest();
  }
}
