import { DAMAGE_TYPES } from "../data/damageTypes";
import { STAGGER } from "../data/combatBalance";
import { bossStaggerWindow, emptyStagger, isStaggered, resolveStagger, type StaggerAction, type StaggerCredit } from "./Stagger";
import { interruptEnemyAction } from "./EnemyBehaviors";
import type { DamageTypeId } from "../data/damageTypes";
import { bossDamageTakenMultiplier, bossInvulnerable, syncBossPhase } from "./BossSystem";
import { getEnemyCombatStats, getPlayerCombatStats } from "./CombatStats";
import { accumulateDamage, effectiveEnemyDamage, enemyDotTakenDamage, enemyHitTakenDamage, reachesDamageThreshold } from "./DamageMath";
import { calculateDamage } from "./DamageSystem";
import type { GameCore } from "./GameCore";
import type { AttackFeature, AttackForm, CombatStatsSnapshot, DamageResult, DamageSource, Enemy } from "./types";

/** 神速已登记致死的敌人等同离场。普通冰冻、转阶段无敌都不移除碰撞体。 */
export function canCollideWithEnemy(core: GameCore, enemy: Enemy): boolean {
  return !enemy.dead && enemy.hp > 0 && !core.ultimate.frozen(enemy);
}

/** 每次独立命中前判断。钻地不会免疫已经覆盖到它的攻击。 */
export function canHitEnemy(core: GameCore, enemy: Enemy): boolean {
  return core.state === "play" && canCollideWithEnemy(core, enemy) && !bossInvulnerable(core, enemy);
}

/** 动作按实际扣血、主束与场按实际覆盖提交。已有控制照常计时，不写入第二份眩晕。 */
export function applyStagger(core: GameCore, enemy: Enemy, credit: StaggerCredit | undefined, immuneControl = false): void {
  if ((!credit && !immuneControl) || !canHitEnemy(core, enemy)) return;
  const step = core.combatStep;
  const before = enemy.stagger ?? emptyStagger();
  if (enemy.boss) {
    const boss = core.bossState;
    if (boss?.enemy === enemy) enemy.stagger = resolveStagger(before, {
      target: "boss", step, window: bossStaggerWindow(boss), credit, immuneControl,
    });
    return;
  }
  if (!enemy.elite || !credit) return;
  enemy.stagger = resolveStagger(before, { target: "elite", step, window: "open", credit });
  if (before.activeUntil <= step && isStaggered(core, enemy)) {
    interruptEnemyAction(enemy);
    delete enemy.novaT;
  }
}

/** 调用方已确认硬控本应生效。多路控制随同一动作去重，不写入实际控制状态。 */
export function compensateBossControl(core: GameCore, enemy: Enemy, action?: StaggerAction): void {
  if (!enemy.boss || !canHitEnemy(core, enemy) || (action && !action.claimImmuneControl(enemy))) return;
  applyStagger(core, enemy, undefined, true);
}

/** 本段覆盖在结伤前已发生。若正是本段伤害过线，存入贡献而不提前兑现。 */
export function applyCoverage(core: GameCore, enemy: Enemy, credit: Extract<StaggerCredit, { seconds: number }>,
  phaseBefore: number | undefined): void {
  const boss = core.bossState;
  if (boss?.enemy === enemy && phaseBefore !== undefined && boss.phase > phaseBefore && canCollideWithEnemy(core, enemy)) {
    enemy.stagger = resolveStagger(enemy.stagger ?? emptyStagger(), {
      target: "boss", step: core.combatStep, window: "phaseChange", credit,
    });
  } else applyStagger(core, enemy, credit);
}

function temporaryVulnerability(core: GameCore, enemy: Enemy) {
  if (enemy.boss) return bossDamageTakenMultiplier(core, enemy);
  return isStaggered(core, enemy) ? STAGGER.vulnerability : 1;
}

/** 自动主攻和重新索敌另排除下潜、地下、出土预警。 */
export function canTargetEnemy(core: GameCore, enemy: Enemy): boolean {
  return enemy.burrowState === undefined && canHitEnemy(core, enemy);
}

/** HP 只在这里扣除；调用方在原有副作用时点同步 Boss 阶段、处理死亡。 */
export function applyEnemyHpDamage(enemy: Enemy, damage: number, protectedHit = false): number {
  const hpBefore = enemy.hp;
  if (damage === 0) return hpBefore;
  // 对负生命加正伤害，等同于对生命扣款。保护留血、教程每步重设生命，均不携带历史尾差。
  const carry = !protectedHit && !enemy.tutorialDummy;
  const change = accumulateDamage(-hpBefore, damage, carry ? enemy.hpDamageError : 0);
  enemy.hp -= change.delta;
  if (change.error || enemy.hpDamageError) enemy.hpDamageError = carry ? change.error : 0;
  if (!protectedHit && enemy.hp > 0 && reachesDamageThreshold(damage, hpBefore)) enemy.hp = 0;
  return hpBefore;
}

/** 主命中（含多分量/连续武器）的最终承伤层，不触发副作用或扣血。 */
export function resolveEnemyHitDamage(
  core: GameCore,
  enemy: Enemy,
  damage: number,
  trueDamage: number,
): { settledDamage: number; trueDamage: number } {
  return enemyHitTakenDamage(damage, trueDamage, enemy.damageTakenMul ?? 1,
    temporaryVulnerability(core, enemy));
}

export interface EnemyDotOptions {
  readonly type: DamageTypeId;
  readonly form: AttackForm;
  readonly features?: readonly AttackFeature[];
  readonly src: DamageSource;
  readonly skillId?: string;
  readonly attackerStats?: Readonly<CombatStatsSnapshot>;
  /** 元素抗性穿透（0–1）：只削正抗性；法师灼烧由调用侧传入破法来源。 */
  readonly resistancePen?: number;
}

/** 同一跳内的分段只记录攻击侧取值，结算时统一读取当前目标。 */
export type EnemyDotPortion = Pick<EnemyDotOptions, "attackerStats" | "resistancePen"> & {
  readonly rawAmount: number;
};

/** 同源火地比较强度时使用同一计算，不扣血、不记账。 */
export function calculateEnemyDotDamage(
  core: GameCore,
  enemy: Enemy,
  rawAmount: number,
  opts: EnemyDotOptions,
) {
  return calculateDamage(DAMAGE_TYPES, {
    rawAmount,
    type: opts.type,
    form: opts.form,
    features: opts.features,
    origin: opts.src,
    skillId: opts.skillId,
    kind: "dot",
    precision: "preserve-float",
    isCritical: false,
    attackerStats: opts.attackerStats ?? getPlayerCombatStats(core.player),
    defenderStats: getEnemyCombatStats(enemy, 0, opts.resistancePen ?? 0),
  });
}

/**
 * 无命中触发的 DoT 公共入口：纯计算→无敌/最终倍率→HP→Boss同步→记账。
 * 同一跳有多段来源时也只应用一次。死亡留在原调用侧。
 */
export function applyEnemyDotDamage(
  core: GameCore,
  enemy: Enemy,
  rawAmount: number | readonly EnemyDotPortion[],
  opts: EnemyDotOptions,
): DamageResult {
  const calc = typeof rawAmount === "number"
    ? calculateEnemyDotDamage(core, enemy, rawAmount, opts)
    : rawAmount.reduce((sum, part) => {
        const portion = calculateEnemyDotDamage(core, enemy, part.rawAmount, { ...opts, ...part });
        return {
          rawDamage: sum.rawDamage + portion.rawDamage,
          beforeMitigation: sum.beforeMitigation + portion.beforeMitigation,
          settledDamage: sum.settledDamage + portion.settledDamage,
          isCritical: false,
        };
      }, { rawDamage: 0, beforeMitigation: 0, settledDamage: 0, isCritical: false });
  const taken = !canCollideWithEnemy(core, enemy) || bossInvulnerable(core, enemy)
    ? 0 : enemyDotTakenDamage(
    calc.settledDamage, enemy.damageTakenMul ?? 1, temporaryVulnerability(core, enemy),
  );
  const hpBefore = applyEnemyHpDamage(enemy, taken);
  if (enemy.hp <= 0) delete enemy.stagger;
  syncBossPhase(core, enemy);
  const effectiveHpLoss = effectiveEnemyDamage(hpBefore, taken);
  if (taken > 0) core.recordDamage(opts.src, taken, effectiveHpLoss);
  return {
    ...calc,
    settledDamage: taken,
    effectiveHpLoss,
    dodged: false,
    shieldUsed: "none",
    lethal: enemy.hp <= 0,
    killed: false,
    preventedDeath: false,
  };
}
