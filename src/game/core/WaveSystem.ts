import { isKatanaRun } from "../data/katanaRework";
import { KATANA_KILL_XP } from "../data/katanaGrowth";
import { BOSS, isBossWave } from "../data/boss";
import { clearBossTransient, spawnBoss } from "./BossSystem";
import { clearMissileTransient } from "./MissileSystem";
import { clearDomainTransient } from './DomainSystem';
import { eliteSpeciesForSlot, waveTheme } from "../data/enemies";
import { shieldRebuildSeconds } from "../data/warriorBalance";
import {
  ABYSS_START_WAVE,
  STANDARD_VICTORY_WAVE,
  difficultyPercent,
  resolveDifficulty,
} from "../data/difficulty";
import { attrPicksPerWave } from "./AttributeSystem";
import { showReward } from "./ProgressNotices";
import type { GameCore } from "./GameCore";
function standardQuota(wave: number) {
  return Math.min(150, 20 + (wave - 1) * 10);
}

export function waveQuota(this: GameCore, n: number) {
  return isBossWave(n) ? 1 : standardQuota(n);
}

/** 每波精英数量：4/8/12… 至少 1；12 波起 2、20 波起 3。 */
export function eliteQuotaForWave(n: number): number {
  return isBossWave(n) ? 0 : n >= 20 ? 3 : n >= 12 ? 2 : n % 4 === 0 ? 1 : 0;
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
  clearBossTransient(this);
  this.enemyVisualEvents = [];
  this.texts = this.texts.filter(t => !t.progressNotice);
  this.arena.clearOnRest(this);
  this.ultimate.cancel();
  if (isKatanaRun(this)) {
    this.warriorIaiRush = this.iaiStar = null;
    this.iaiAfterblades.length = this.katanaThrusts.length = 0;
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
  this.webZones = [];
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
  // 大剑护盾链：铁壁每波至少给 1 层护盾，额外层数靠充能补。
  if ((this.player.upCounts["铁壁"] || 0) > 0) {
    this.player.shield = Math.max(1, this.player.shield);
    this.player.shieldCd = shieldRebuildSeconds(this.player.upCounts);
  }
  this.player.ndUsed = false; // 不屈战魂: 每波重置
  this.warriorBloodDebtStacks = 0;
  this.warriorBloodDebtT = 0;
  const difficulty = resolveDifficulty(this.waveN, this.qualityScore, {
    tier: this.difficultyTier,
    fateTax: this.fateTax,
  });
  const difficultyParts: string[] = [];
  if (difficulty.tier > 0 || difficulty.fateTax) {
    difficultyParts.push(`T${difficulty.tier}${difficulty.fateTax ? "·命运税" : ""}`);
  }
  if (difficulty.inAbyss) {
    difficultyParts.push(
      `${this.waveN === ABYSS_START_WAVE ? "深渊开启" : "深渊"} 总韧性${difficultyPercent(difficulty.totalDr)} 腐化${difficultyPercent(difficulty.healingDecay)}`,
    );
  } else if (difficulty.totalDr > 0) {
    difficultyParts.push(`总韧性${difficultyPercent(difficulty.totalDr)}`);
  }
  const difficultyText = difficultyParts.length
    ? ` · ${difficultyParts.join(" · ")}`
    : "";
  const waveTitle = isBossWave(this.waveN)
    ? this.waveN === STANDARD_VICTORY_WAVE && !this.endlessMode
      ? `终极首领 · ${BOSS.name}`
      : `首领 · ${BOSS.name}`
    : theme.name;
  this.addText(
    this.player.x,
    this.player.y - 18,
    `WAVE ${this.waveN} · ${waveTitle}${difficultyText}`,
    "#ff5b5b",
    true,
  );
  this.audio.beep(160, 0.25, "sawtooth", 0.07, 60);
  return true;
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
  this.iaiStar = null;
  this.iaiAfterblades.length = 0;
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

function spawnQuotaEnemy(core: GameCore, type?: string, elite = false) {
  const enemy = core.spawnEnemy(type, elite);
  if (isKatanaRun(core)) {
    enemy.katanaReward = enemy.elite ? KATANA_KILL_XP.elite : KATANA_KILL_XP.normal;
  }
  core.spawnedThisWave++;
}

function spawnQuotaBoss(core: GameCore) {
  spawnBoss(core);
  if (isKatanaRun(core) && core.bossState) core.bossState.enemy.katanaReward = standardQuota(core.waveN);
}

export function updateWave(this: GameCore, dt: number) {
  // v83：教程练习场冻结波次，不刷怪、不结算、不进入休整。
  if (this.tutorialMode) return;
  // ---- 波次推进: 刷满配额且全部清空才算过波 ----
  if (this.wavePhase === "fight") {
    if (isBossWave(this.waveN) && this.spawnedThisWave < this.quota) {
      this.quota = 1;
      spawnQuotaBoss(this);
      this.spawnedThisWave = 1;
    } else if (this.spawnedThisWave < this.quota) {
      this.spawnCd -= dt;
      if (this.spawnCd <= 0 && this.enemies.length < 160) {
        this.spawnCd = Math.max(0.32, 1.2 - this.waveN * 0.07);
        // Issue #48：12 波起每波 2 只 BOSS，20 波起 3 只（此前每 4 波 1 只）
        const eliteQuota = eliteQuotaForWave(this.waveN);
        const isElite = this.spawnedThisWave < eliteQuota;
        if (isElite) {
          spawnQuotaEnemy(this, eliteSpeciesForSlot(this.spawnedThisWave), true);
        } else {
          const batch = this.waveN >= 5 ? 2 : 1;
          for (let i = 0; i < batch && this.spawnedThisWave < this.quota; i++) {
            // 每个有主题保底的波次，首个普通槽位固定，其余才按权重抽取。
            const forced = this.themeGuarantee;
            spawnQuotaEnemy(this, forced ?? undefined);
            this.themeGuarantee = null;
          }
        }
      }
    } else if (this.enemies.length === 0 && !this.warriorLeapState) {
      clearBossTransient(this);
      // 本波怪清空 → 收尾: 先吸经验球、选完升级，再收宝箱，最后休整
      this.arena.clearOnRest(this);
      this.wavePhase = "collect";
      // 战斗已结束，敌方在途攻击不应命中正在收球或选卡的玩家。
      this.ebullets = [];
      this.webZones = [];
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
    this.completeShardMilestone();
    this.enterRest();
  }
}
