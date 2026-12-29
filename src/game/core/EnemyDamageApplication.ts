import { DAMAGE_TYPES } from "../data/damageTypes";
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
    bossDamageTakenMultiplier(core, enemy));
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

/**
 * 无命中触发的 DoT 公共入口：纯计算→无敌/最终倍率→HP→Boss同步→记账。
 * 不暴击、不取整、不吸血、不制造飘字；死亡留在原调用侧，killed 恒为 false。
 * 保留旧路径“先校验计算，再将转阶段伤害归零”的次序。
 */
export function applyEnemyDotDamage(
  core: GameCore,
  enemy: Enemy,
  rawAmount: number,
  opts: EnemyDotOptions,
): DamageResult {
  const calc = calculateDamage(DAMAGE_TYPES, {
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
  const taken = !canCollideWithEnemy(core, enemy) || bossInvulnerable(core, enemy)
    ? 0 : enemyDotTakenDamage(
    calc.settledDamage, enemy.damageTakenMul ?? 1, bossDamageTakenMultiplier(core, enemy),
  );
  const hpBefore = applyEnemyHpDamage(enemy, taken);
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
