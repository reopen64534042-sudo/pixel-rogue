import { BOSS } from "../data/boss";
import { COUNTER_DAMAGE, BLADE_DAMAGE, BOSS_DAMAGE, SHADOW_DAMAGE_RATIO, SHADOW_ART_DAMAGE, STAGGER } from "../data/combatBalance";
import { ELITE_XP_STEP } from "../data/constants";
import type { DamageTypeId } from "../data/damageTypes";
import type { LaserLane } from "../data/laser";
import type { AttackFeature, ChargedRound, CombatStatsSnapshot, DamageComponent, DamageRequest, Enemy, MaterialBonuses, Player, PlayerHitOutcome, Point } from "./types";
import { PLAYER_ATTACK_PROFILES as PA } from "../data/attackProfiles";
import { LASER_DAMAGE as LD, MISSILE_DAMAGE as MD } from "../data/combatBalance";
import { COMBAT_BALANCE as CB, LIFESTEAL_CURVES, PLAYER_DEFENSE, WEAKNESS_CAP } from "../data/combatBalance";
import type { GameCore } from "./GameCore";
import { ELITE_DAMAGE, ENEMY_SKILL_DAMAGE } from "../data/combatBalance";
import { CONDITIONAL_DAMAGE as CD } from "../data/combatBalance";
import { WARRIOR_BALANCE } from "../data/warriorBalance";
import { LEGACY_DAMAGE as OLD } from "../data/combatBalance";
import { MAGE_BALANCE as MB } from "../data/mageBalance";
import { ELEMENTAL_MAGE, MAGE_BUILD, MAGE_ELEMENTS, type MageBeatKind, type MageElement } from "../data/elementalMage";
import {
  CURRENT_HP_DAMAGE_FRACTION, MAX_HP_DAMAGE_FRACTION, HP_DAMAGE_CAP_MUL, TRUE_DAMAGE_MUL,
  LASER_DAMAGE_MUL, MISSILE_DAMAGE_MUL, MISSILE_BURN_DPS_MUL, FISSION_DAMAGE_MUL,
  ENHANCED_NORMAL_DAMAGE_FRACTION, OVERLOAD_DAMAGE_MUL,
} from "../data/specialShot";

/** 仅修正同量级运算积累的舍入误差，不用显示精度或固定绝对值抹去小额生命。 */
export function reachesDamageThreshold(amount: number, threshold: number): boolean {
  return amount >= threshold || (amount > 0 && Number.isFinite(threshold) &&
    threshold - amount <= 8 * Number.EPSILON * threshold);
}

/** 单系防护与普通减伤分开生效。后者按独立来源逐项减少余量。 */
export const playerResistance = (value: number) =>
  Math.max(PLAYER_DEFENSE.resistanceFloor, Math.min(PLAYER_DEFENSE.resistanceCap, value));

export function playerMitigation(tough: number, laser = false, missile = false): number {
  const base = Math.max(0, tough);
  const remaining = (1 - base) * (laser ? LD.rechargeDefense : 1) * (missile ? MD.armor : 1);
  return Math.min(PLAYER_DEFENSE.toughCap, laser || missile ? 1 - remaining : base);
}

/** 生命和数值盾用相同的近等判定，避免恰好抵消时留下微量盾或漏血。 */
export function remainingAfterAbsorption(amount: number, absorbed: number): number {
  return reachesDamageThreshold(absorbed, amount) ? 0 : amount - absorbed;
}

/** 一秒内最多回多少生命。导弹用齐射时的吸血率计算本笔金额与限额。 */
export function lifestealLimit(
  weapon: Pick<GameCore, "prof" | "shooterWeapon" | "mageWeapon">,
  maxHp: number, rate: number, efficiency: number,
): number {
  if (weapon.prof === "mage" && weapon.mageWeapon === "domain") return 0;
  const curve = weapon.prof === "warrior" ? LIFESTEAL_CURVES.warrior
    : weapon.prof === "shooter" && weapon.shooterWeapon !== "charged"
      ? LIFESTEAL_CURVES.laserMissile : LIFESTEAL_CURVES.chargedElement;
  return maxHp * (curve.base + rate / curve.divisor) * efficiency;
}

/** 只折算一次本波效率。扣除的 used 已经是实回量，不能再次打折。 */
export function lifestealAmount(
  loss: number, rate: number, coefficient: number, efficiency: number, limit: number, used: number,
): number {
  return Math.min(loss * rate * coefficient * efficiency, remainingAfterAbsorption(limit, used));
}

export function resolvePlayerHit(
  hpBefore: number, amount: number, maxHp: number, mirror: boolean, unyielding: boolean,
): PlayerHitOutcome {
  const lethal = reachesDamageThreshold(amount, hpBefore);
  const preventedBy = !lethal ? null : mirror ? "mirror" : unyielding ? "unyielding" : null;
  const hpLoss = !lethal ? amount : mirror ? Math.max(0, hpBefore - 1) : hpBefore;
  return {
    hpLoss, lethal, preventedBy, killed: lethal && !preventedBy,
    overkill: remainingAfterAbsorption(amount, hpBefore),
    hpAfter: preventedBy === "mirror" ? 1 : preventedBy === "unyielding"
      ? Math.max(1, Math.round(maxHp * 0.2)) : hpBefore - hpLoss,
  };
}

/** 法阵与棱镜的反应保护。仅在整数附近消除运算尾差，真正的小数血量仍可留下不足 1 点。 */
export function reactionLethalCap(hp: number, damage: number): number | undefined {
  if (reachesDamageThreshold(1, hp) || !reachesDamageThreshold(damage, hp)) return undefined;
  const nearest = Math.round(hp);
  const integerHp = reachesDamageThreshold(Math.min(hp, nearest), Math.max(hp, nearest));
  // 直接扣到 1，避免本次的机器尾差让下一击误以为生命仍大于 1。
  return integerHp ? hp - 1 : Math.ceil(hp - 1);
}

/** 最终修正和留血已由上层结清，溢出不算实际损血。 */
export function effectiveEnemyDamage(availableHp: number, settled: number): number {
  return Math.max(0, Math.min(availableHp, settled));
}

/** Kahan 补偿只在下一笔正伤害中使用。加数、结算值、门槛均不作显示取整。 */
export function accumulateDamage(before: number, amount: number, error = 0) {
  if (amount === 0) return { value: before, delta: 0, error };
  const delta = amount - error;
  const value = before + delta;
  return { value, delta, error: (value - before) - delta };
}

/** 防御变更一律和原值比较，穿透只作用于剩余的正值。 */
export function enemyDefenseAfterPenetration(enemy?: Enemy, armorPen = 0, resistancePen = 0) {
  const base = enemy?.defense ?? 0;
  const resistances = { ...enemy?.resistances };
  let defense = base;
  for (const debuff of enemy?.defenseReductions ?? []) {
    if (debuff.remaining <= 0) continue;
    if (debuff.kind === "resistance") {
      const key = debuff.type;
      const reduced = (enemy?.resistances?.[key] ?? 0) - debuff.points;
      resistances[key] = Math.min(resistances[key] ?? 0, reduced);
    } else if (debuff.kind === "armor") {
      defense = Math.min(defense, base - debuff.flat);
    } else if (base > 0) {
      defense = Math.min(defense, base * (1 - Math.min(1, debuff.ratio)));
    }
  }
  if (defense > 0) defense *= 1 - Math.max(0, Math.min(1, armorPen));
  if (resistancePen > 0) {
    for (const key of Object.keys(resistances) as DamageTypeId[]) {
      const value = resistances[key];
      if (value !== undefined && value > 0) resistances[key] = Math.max(0, value - Math.min(1, resistancePen));
    }
  }
  return { defense, resistances };
}

function readBonus<K extends string>(
  map: Readonly<Partial<Record<K, number>>> | undefined, key: K, field: string,
): number {
  const bonus = map && Object.hasOwn(map, key) ? map[key] ?? 0 : 0;
  return checkedBonus(bonus, `attackerStats.${field}[${key}]`);
}

function checkedBonus(value: number, field: string): number {
  if (!Number.isFinite(value) || value < -1)
    throw new RangeError(`DamageSystem: ${field} 非法（须为有限数字且 ≥ -1），得到 ${value}`);
  return value;
}

/** 择强与正式结算使用同一组进攻倍率。配对元素只参与增伤，不改变防御。 */
export function damageBeforeCritical<T extends string>(
  raw: number, stats: Readonly<CombatStatsSnapshot<T>>,
  attack: Pick<DamageRequest<T>, "type" | "form" | "skillId" | "features" | "pairedType">,
): number {
  const { type, form, skillId, pairedType, features } = attack;
  const global = checkedBonus(stats.globalDamageBonus, "attackerStats.globalDamageBonus");
  let bonus = readBonus(stats.typeDamageBonus, type, "typeDamageBonus") +
    readBonus(stats.formDamageBonus, form, "formDamageBonus");
  if (pairedType !== undefined && pairedType !== type)
    bonus += readBonus(stats.typeDamageBonus, pairedType, "typeDamageBonus");
  if (skillId !== undefined) bonus += readBonus(stats.skillDamageBonus, skillId, "skillDamageBonus");
  for (const entry of stats.damageBonusEntries ?? []) {
    const matches = "features" in entry
      ? entry.features.some(feature => features?.includes(feature))
      : entry.types.some(key => key === type || key === pairedType);
    if (matches) bonus += checkedBonus(entry.bonus, "attackerStats.damageBonusEntries");
  }
  return raw * (1 + global) * (1 + checkedBonus(bonus, "specializationBonus"));
}

/** 材质只奖励最高一个匹配项。真实伤害不经这一步。 */
export function materialBonus(material?: MaterialBonuses, features?: readonly AttackFeature[]): number {
  if (!material || !features) return 0;
  let bonus = 0;
  for (const feature of features) {
    if (Object.hasOwn(material, feature)) bonus = Math.max(bonus, material[feature] ?? 0);
  }
  return Math.min(WEAKNESS_CAP.material, bonus);
}

export function armorFactor(defense: number, k: number, material: number): number {
  return defense < 0
    ? 1 + Math.min(WEAKNESS_CAP.armor, -defense / (k - defense)) + material
    : k / (k + defense) * (1 + material);
}

export function resistanceFactor(resistance: number, floor: number, cap: number, material: number): number {
  return resistance < 0
    ? 1 - Math.max(floor, resistance) + material
    : (1 - Math.min(cap, resistance)) * (1 + material);
}

export function pointSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(
    0,
    Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2),
  );
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

export function bladeDamage(base: number, kind: "place" | "recall" | "burst" | "splash", count = 0) {
  const ratio = kind === "recall"
    ? count <= BLADE_DAMAGE.fullHits ? BLADE_DAMAGE.early : BLADE_DAMAGE.late
    : BLADE_DAMAGE[kind];
  return base * ratio;
}

export const projectileTrailDamage = (damage: number) => damage * OLD.trail;
export const fissionDamage = (damage: number) => damage * FISSION_DAMAGE_MUL;
export const thornsDamage = (p: Pick<Player, "damage" | "upCounts">) =>
  (p.upCounts["荆棘重铠"] || 0) > 0 ? p.damage * WARRIOR_BALANCE.counterChain.thornsMeleeMul : 0;
export const projectileBodyDamage = (base: number, convert: boolean) => convert ? base * TRUE_DAMAGE_MUL : base;

/** 同一接触的两份生命附伤各按贯穿衰减后、转真前的弹体封顶，只过物理防御。 */
export function projectileHpComponents(
  base: number, target: Pick<Enemy, "hp" | "maxhp">, round?: ChargedRound,
): DamageComponent[] | undefined {
  if (!round?.currentHpDamage && !round?.maxHpDamage) return;
  const cap = base * HP_DAMAGE_CAP_MUL;
  const components: DamageComponent[] = [];
  if (round.currentHpDamage) components.push({
    type: "physical", form: "ranged", rawAmount: Math.min(target.hp * CURRENT_HP_DAMAGE_FRACTION, cap), inheritBonuses: false,
  });
  if (round.maxHpDamage) components.push({
    type: "physical", form: "ranged", rawAmount: Math.min(target.maxhp * MAX_HP_DAMAGE_FRACTION, cap), inheritBonuses: false,
  });
  return components;
}
export function projectilePierceDamage(damage: number, falloff: number, launch?: number, floor?: number): number {
  const reduced = damage * falloff;
  return floor && launch !== undefined ? Math.max(reduced, launch * floor) : reduced;
}
export const legacyLaserDamage = (damage: number, trueDamage: boolean) =>
  damage * LASER_DAMAGE_MUL * (trueDamage ? TRUE_DAMAGE_MUL : 1);
export const legacyMissileDamage = (damage: number) => damage * MISSILE_DAMAGE_MUL;
export const legacyMissileGroundDps = (damage: number) => damage * MISSILE_BURN_DPS_MUL;
export const shooterBaseDamage = (p: Pick<Player, "damage" | "boltDmgMul">, distance: number) => boltDamage(p) * distance;
export const shooterLaunchDamage = (damage: number, copy: number, volley: number) => damage * copy * volley;
export const mageRefractedBase = (base: number, share: number) => base * share;
export const enemyContactDamage = (attack: number, charging: boolean, aura: number) =>
  (charging ? attack * OLD.chargeContact : attack) * aura;
export const eliteAttackMultiplier = (wave: number) =>
  wave >= 12 ? ELITE_DAMAGE.later : wave >= 8 ? ELITE_DAMAGE.second : ELITE_DAMAGE.first;
export const eliteNovaMultiplier = (type: string) =>
  type === "brute" ? ELITE_DAMAGE.bruteNova : ELITE_DAMAGE.otherNova;
export const enemyAttackDamage = (attack: number, aura: number, multiplier = 1) => attack * multiplier * aura;
export const counterShotDamage = (p: Pick<Player, "damage" | "boltDmgMul">, multiplier: number) =>
  chargedShotDamage(boltDamage(p) * OLD.counterShot, multiplier);
export function shooterShotDamage(base: number, specialBase: number, special: boolean, enhanced: boolean, overloaded: boolean): number {
  let damage = special ? specialBase : base;
  if (enhanced) damage = base + specialBase * ENHANCED_NORMAL_DAMAGE_FRACTION;
  if (overloaded) damage *= OVERLOAD_DAMAGE_MUL;
  return damage;
}
export function shooterDistanceBonus(ratio: number): { damage: number; crit: number; pierce: number } {
  if (ratio >= 0.92) return { damage: 1.25, crit: 0.1, pierce: 1 };
  return { damage: ratio >= 0.75 ? 1.15 : ratio >= 0.5 ? 1.05 : 1, crit: 0, pierce: 0 };
}

export const mageElementDamageBase = (attack: number) => attack * MB.elementBaseMul;
export const mageDirectHitDamage = (base: number, upgrade: number, element: MageElement, fraction = 1) =>
  base * MB.directDamageMul * upgrade * MAGE_ELEMENTS[element].damageMul * fraction;
export function mageReactionRawDamage(base: number, multiplier: number, state: number, upgrades: number): number {
  return base * multiplier * state * upgrades;
}

/** 两张反应卡同属普通增伤，与适用的元素、形式及技能加成相加。 */
export function mageReactionStats(stats: CombatStatsSnapshot, rotation: boolean, charged: boolean) {
  const bonus = (rotation ? MAGE_BUILD.rotation.reactionBonus : 0) +
    (charged ? MAGE_BUILD.charge.reactionBonus : 0);
  if (!bonus) return stats;
  const key = PA.mageReaction.skillId;
  return { ...stats, skillDamageBonus: { ...stats.skillDamageBonus,
    [key]: (stats.skillDamageBonus?.[key] ?? 0) + bonus } };
}

export function mageGroundAmount(damage: number, seconds: number): number {
  return damage * (seconds / ELEMENTAL_MAGE.grandmaster.forms.fire.ground.tick);
}
export const mageChainDamage = (base: number, mul = 1) => base * ELEMENTAL_MAGE.chain.damageMul * mul;
export const mageBurnDamage = (base: number, layers: number) => layers * ELEMENTAL_MAGE.burn.damagePerLayer * base;
/** 元素大法师 4 拍伤害倍率：副 0.8 / 主基础 1.3 / 主强 1.6；未觉醒返回 1。 */
export const mageBeatDamageMul = (kind: MageBeatKind | null): number =>
  kind === "sub"
    ? ELEMENTAL_MAGE.grandmaster.subDamageMul
    : kind === "main"
      ? ELEMENTAL_MAGE.grandmaster.mainDamageMul
      : kind === "mainStrong"
        ? ELEMENTAL_MAGE.grandmaster.mainStrongDamageMul
        : 1;

export const warriorWaveDamage = (attack: number, kind: "qi" | "fissure") =>
  attack * WARRIOR_BALANCE.energyWaves[kind].dmgMul;
export const warriorWaveHitDamage = (damage: number, fissure: boolean, armorBroken: boolean) =>
  damage * (fissure && armorBroken ? 1 + WARRIOR_BALANCE.energyWaves.fissure.armorBonus : 1);
export const warriorLeapDamage = (attack: number, tri: boolean) =>
  attack * (tri ? WARRIOR_BALANCE.triDash.leapDmgMul : WARRIOR_BALANCE.leapDamageMul);
export const warriorTriDamage = (attack: number, stage: number, spin: boolean) =>
  attack * (stage === 0 ? WARRIOR_BALANCE.triDash.dmgMul1
    : spin ? WARRIOR_BALANCE.triDash.dmgMul3 : WARRIOR_BALANCE.triDash.dmgMul2);
/** 一闪继承本次居合的攻击快照，不复制目标防御、暴击或已结算伤害。 */
export const warriorAfterbladeDamage = (segmentRaw: number) =>
  segmentRaw * WARRIOR_BALANCE.iai.afterblade.damageRatio;
export const warriorFlashDamage = (iaiRaw: number, lightningChain = false) =>
  iaiRaw * (lightningChain ? WARRIOR_BALANCE.iai.chain.damageRatio : WARRIOR_BALANCE.iai.flash.damageRatio);
export const warriorStarDamage = (iaiRaw: number) => iaiRaw * WARRIOR_BALANCE.iai.foldback.ratio;
export const warriorEchoDamage = (damage: number) => damage * WARRIOR_BALANCE.resolveEchoMul;
export const warriorFlurryDamage = (base: number) => base * WARRIOR_BALANCE.flurry.ratio;
export const warriorGaleDamage = (base: number) => base * WARRIOR_BALANCE.gale.ratio;
export const warriorSpinDamage = (base: number) => base * WARRIOR_BALANCE.spin.ratio;
/** 刃锋：外圈命中按倍率放大该次原始伤害，是否外圈由攻击半径与敌人中心距离判定。 */
export const warriorBladeEdgeDamage = (base: number, outer: boolean) =>
  outer ? base * WARRIOR_BALANCE.bladeEdge.outerMul : base;
export const isWarriorBladeEdgeOuter = (distance: number, radius: number) =>
  radius > 0 && distance >= radius * WARRIOR_BALANCE.bladeEdge.innerRatio;
export function shadowDamage(iaiRaw: number): number {
  return iaiRaw * SHADOW_DAMAGE_RATIO;
}
export function shadowArtDamage(attack: number, kind: keyof typeof SHADOW_ART_DAMAGE): number {
  return attack * SHADOW_ART_DAMAGE[kind];
}

export function iaiDamageRatio(stacks: number, extreme = false) {
  const { cap, overflowCap, baseRatio, fullRatio } = WARRIOR_BALANCE.iai;
  const extra = Math.max(0, Math.min(stacks, overflowCap) - cap);
  if (extreme && stacks >= overflowCap) return fullRatio * WARRIOR_BALANCE.extreme.damageMul;
  return baseRatio + (fullRatio - baseRatio) * extra / (overflowCap - cap);
}
export function warriorResolvedDamage(base: number, heavy: boolean, breakout: boolean) {
  return base * (heavy ? WARRIOR_BALANCE.heavyDamageMul : 1) * (breakout ? WARRIOR_BALANCE.breakoutDamageMul : 1);
}

export function bloodDebtDamage(damage: number, stacks: number): number {
  return damage * (1 + WARRIOR_BALANCE.counterChain.bloodDebtPerStack * stacks);
}

export const markedShotDamage = (damage: number, stacks: number) =>
  damage * (1 + CD.specialMarkPerStack * stacks);
export const armorBreakBurstDamage = (damage: number) => damage * CD.armorBreakBurstMul;
export const gambleIncomingDamage = (damage: number) => damage * CD.gambleIncoming;

/** 同击分量已分别过防御，全量与其中的附真共用同一份最终倍率，不逐项取整。 */
export function enemyHitTakenDamage(
  damage: number,
  trueDamage: number,
  enemyMultiplier: number,
  bossMultiplier: number,
): { settledDamage: number; trueDamage: number } {
  const multiplier = enemyMultiplier * bossMultiplier;
  return { settledDamage: damage * multiplier, trueDamage: trueDamage * multiplier };
}

/** 旧 DoT 使用左结合浮点乘法，不能折叠为预乘倍率而改变浮点结果。 */
export function enemyDotTakenDamage(damage: number, enemyMultiplier: number, bossMultiplier: number): number {
  return damage * enemyMultiplier * bossMultiplier;
}

export function enemySkillDamage(attack: number, skill: keyof typeof ENEMY_SKILL_DAMAGE, aura = 1, seconds = 1): number {
  return attack * ENEMY_SKILL_DAMAGE[skill] * aura * seconds;
}

/** Directional guard affects direct non-true damage; DoT has no incoming direction. */
export function enemyGuardMultiplier(e: Enemy, origin: Readonly<Point>, type: DamageTypeId, kind: "hit" | "dot"): number {
  const g = e.guard;
  if (!g || g.downT > 0 || type === "true" || kind === "dot") return 1;
  const dx = origin.x - e.x, dy = origin.y - e.y;
  if (dx * dx + dy * dy < 1e-8) return 1;
  const angle = Math.atan2(dy, dx);
  const delta = Math.atan2(Math.sin(angle - g.angle), Math.cos(angle - g.angle));
  return Math.abs(delta) <= g.arc / 2 ? g.mul : 1;
}

/** 同种直击择强时只有入射方向的防御不同。仅供比较，正式结算仍传原伤。 */
export function guardedHitPower(power: number, target: Enemy, origin: Readonly<Point>, type: DamageTypeId) {
  return power * enemyGuardMultiplier(target, origin, type, "hit");
}

import { DOMAIN_DAMAGE as DD } from "../data/combatBalance";
import { DOMAIN, domainUpgrade, type DomainSnapshot } from "../data/domain";

/**
 * DamageMath —— 技能/派生 raw 伤害与最终承伤精度的纯函数计算层。
 *
 * 对齐 docs/pixel-rogue-combat-foundation-v1.md 设计原则 5：
 * - 纯函数：不引用 GameCore / Phaser / DOM，不产生随机数，不修改 HP（副作用归 CombatSystem 编排）。
 * - 公共系数来自 combatBalance；既有职业配置保留其参数所有权，不复制第二套数值。
 * - DamageSystem 负责四乘区/暴击/属性防御，本层形成 raw 和明确的最终精度政策；
 *   系统层只编排目标、时序、状态与触发权限。
 * - 天赋卡 pv/cur 与本文件共享公式，避免展示与结算漂移。
 *
 * 由 Issue #38-#45 平衡批次引入（用户已批准）。
 */

/** 魔弹：基础伤害 × 魔弹特化倍率（Issue #25；规范 §3.1 保留现有嵌入） */
export function boltDamage(p: Pick<Player, "damage" | "boltDmgMul">) {
  return p.damage * p.boltDmgMul;
}

/** 射手强化弹：基础魔弹伤害 × 当前等级倍率 */
export function chargedShotDamage(base: number, mul: number) {
  return base * mul;
}

export function critMultiplier(p: Pick<Player, "critMul">) {
  return p.critMul;
}

/** 陨星单发伤害（Issue #45 重做：×3 基础系数） */
export function meteorDamage(p: Pick<Player, "damage" | "meteor">) {
  return p.damage * CB.meteorBase + p.meteor * CB.meteorPerLevel;
}

/** 护盾破碎反震（Issue #43）；碎盾反震传入自己的 250% 系数。 */
export function shieldShockDamage(
  p: Pick<Player, "damage">,
  mul = CB.shieldShock,
) {
  return p.damage * mul;
}

/** 灼烧：每层 DPS = 全局伤害 × 10%（Issue #42 叠层制） */
export function burnStackDps(p: Pick<Player, "damage">, stacks: number) {
  return stacks * p.damage * CB.burnDpsPerStack;
}

/** 焦土燃烧：燃烧地带每秒伤害（Issue #45） */
export function burnGroundDps(p: Pick<Player, "damage">) {
  return p.damage * CB.burnGroundDps;
}

/** 多弹道动态散布：near = 目标检测半径内敌人数（Issue #36） */
export function multishotSpread(near: number) {
  return (
    CB.spreadMin +
    (CB.spreadMax - CB.spreadMin) *
      Math.min(1, (near - 1) / CB.spreadRampTargets)
  );
}

export function laserOutputRate(p: Pick<Player, "fireRate">) {
  return p.fireRate;
}

/** 激光攻速只缩放 DPS；不缩放结算/暴击/命中特效的时间窗。 */
export function laserDps(p: Pick<Player, "damage" | "boltDmgMul" | "fireRate">, level: number) {
  const rate = laserOutputRate(p);
  return boltDamage(p) * rate * LD.dpsPerAttack * (1 + (level - 1) * LD.dpsPerLevel);
}

export function laserFocusMultiplier(focus: number) {
  return 1 + Math.max(0, Math.min(1, focus)) * LD.focusBonus;
}

/** 只传本束对自己锁定目标的焦点。锁相替换基础穿甲，脉冲可继承穿甲但不吃主束直伤。 */
export function laserFocusPenetration(focus: number, locked: boolean) {
  return Math.max(0, Math.min(1, focus)) * (locked ? LD.lockPen : LD.focusPen);
}

export function laserPierceRetention(lens: boolean, polar: boolean) {
  return Math.min(LD.maxPierce, (lens ? LD.lensPierce : LD.pierce) + (polar ? LD.polarBonus : 0));
}

export function laserPierceMultiplier(retention: number, targetIndex: number) {
  return retention ** Math.max(0, targetIndex);
}

export function laserExposureDamage(dps: number, seconds: number, falloff = 1, focus = 1) {
  return dps * seconds * falloff * focus;
}

export function laserLaneDamage(damage: number, lane: LaserLane) {
  return lane === 0 ? damage : damage * LD.tripleSideMul;
}

export function laserAuxDps(dps: number, kind: "afterglow" | "echo") {
  return dps * (kind === "afterglow" ? LD.afterglowDps : LD.echoDps);
}

export function laserPulseDamage(p: Pick<Player, "damage" | "boltDmgMul">, meltdown: boolean, collapse: boolean) {
  return boltDamage(p) * ((meltdown ? LD.meltdown : 0) + (collapse ? LD.collapse : 0));
}

export function laserEscapeDamage(p: Pick<Player, "damage" | "boltDmgMul">) {
  return boltDamage(p) * LD.escape;
}

export function missileBaseDamage(p: Pick<Player, "damage" | "boltDmgMul">, level: number, liner: boolean) {
  return boltDamage(p) * MD.base * (1 + (level - 1) * MD.perLevel) * (liner ? MD.liner : 1);
}
export function missileBlastDamage(base: number, fraction: number, distance: number, radius: number,
  pressure: boolean, beacon: boolean, direct = false) {
  const falloff = direct ? 1 : 1 - MD.edgeLoss * Math.max(0, Math.min(1, distance / radius));
  return base * fraction * (pressure ? MD.pressure : 1) * (beacon ? MD.beacon : 1) * falloff;
}
export const missileDecodeDamage = (base: number) => base * MD.decode;
export const missileMainFraction = (twin: boolean, convert: boolean) =>
  (twin ? MD.twin : 1) * (convert ? MD.thunder : 1);
export const missileArcDamage = (base: number, relay: boolean) => base * MD.arc * (relay ? MD.relay : 1);
export const missileResonanceDamage = (base: number) => base * MD.resonance;
export const missileBurnDps = (base: number) => base * MD.burn;
export const missileDotAmount = (dps: number, seconds: number) => dps * seconds;

/** All overlapping grounds have the same defender/fire mitigation; compare offensive power only. */
export function missileGroundPower(dps: number, stats: CombatStatsSnapshot) {
  return damageBeforeCritical(dps, stats, PA.missileBurn);
}

/** Boss 技能只在纯计算层形成 rawAmount；调用方仍走统一受击管线。 */
export function bossAttackDamage(attack: number, move: keyof typeof BOSS_DAMAGE): number {
  return attack * BOSS_DAMAGE[move];
}
/** 同类临时易伤只取最高一项。难度倍率仍在最终承伤层独立应用。 */
export function bossVulnerability(chargeRecovery: boolean, opening: boolean, offBalance = false): number {
  return Math.max(chargeRecovery ? BOSS_DAMAGE.vulnerability : 1, opening ? BOSS_DAMAGE.openingVulnerability : 1,
    offBalance ? STAGGER.vulnerability : 1);
}

/** 攻速只折算常规主攻的单次贡献，不影响独立消耗的居合与按秒覆盖。 */
export function regularStagger(attack: keyof typeof STAGGER.regular, speedRatio: number): number {
  const base = STAGGER.regular[attack];
  if (speedRatio <= 1) return base;
  return base * Math.min(1 + (speedRatio - 1) * STAGGER.extraSpeedShare, STAGGER.speedCap) / speedRatio;
}
export function bossRewardXp(wave: number, xpMul: number): number {
  return Math.round((25 + (wave - 1) * ELITE_XP_STEP) * BOSS.reward.xpMul * xpMul);
}

/** 地面伤害按固定 tick 积分；冰面首版只减速。 */
export function bossGroundTickDamage(attack: number, kind: "fire" | "frost"): number {
  return bossAttackDamage(attack, kind === "fire" ? "fireGround" : "frostGround") * BOSS.hazard.tick;
}

const domainAttacks={
  field:PA.domainField,fieldSlash:PA.domainFieldSlash,birth:PA.domainBirth,
  holeTick:PA.domainHole,holeSlash:PA.domainHoleSlash,terminal:PA.domainTerminal,
} as const;
type DomainAttack=keyof typeof domainAttacks;

/** 创建场/洞时锁定加成，命中时按实际目标选择。首领不吃过载停滞。 */
export function domainAttackStats(base:CombatStatsSnapshot,cards:DomainSnapshot['cards'],upgrades:DomainSnapshot['upgrades'],captured:number) {
  const projection=upgrades.includes('projection')?DD.projectionBonus:0;
  const core=cards.includes('引力核心')?Math.min(DD.coreCap,DD.coreBase+DD.corePerTarget*captured):0;
  const focus=cards.includes('质量聚焦')?DD.focusBonus:0;
  const slash=cards.includes('裂界增幅')?DD.slashBonus:0;
  function snapshot(boss:number,stasis:number):CombatStatsSnapshot {
    const field=projection+stasis,hole=field+core+boss;
    if (!hole && !focus && !slash) return base;
    const skills={...base.skillDamageBonus};
    const add=(kind:DomainAttack,bonus:number)=>{
      const key=domainAttacks[kind].skillId;
      if (bonus) skills[key]=(skills[key]??0)+bonus;
    };
    add('field',field);add('fieldSlash',field+slash);
    add('birth',hole+focus);add('holeTick',hole);add('holeSlash',hole+slash);add('terminal',hole);
    return {...base,skillDamageBonus:skills};
  }
  const attacker=snapshot(0,0);
  return {attacker,bossAttacker:cards.includes('绝对引力')?snapshot(DD.bossBonus,0):attacker,
    stunnedAttacker:cards.includes('静滞增幅')?snapshot(0,DD.stasisBonus):attacker};
}
export function domainWeaponMultiplier(level:number) {
  const levels=Math.max(0,Math.min(DOMAIN.maxLevel,level)-1);
  const earlyPenalty=DD.earlyPowerPenalty*Math.max(0,1-levels/(DD.earlyPowerRecoveryLevel-1));
  return 1+levels*DD.levelGain-earlyPenalty;
}
export function domainDamage(s:DomainSnapshot,kind:DomainAttack) {
  const coefficient=kind==='field'?DD.field+(domainUpgrade(s,'void')?DD.information:0)
    :kind==='fieldSlash'?DD.fieldSlashDps*DOMAIN.fieldSlash
    :kind==='holeSlash'?DD.holeSlashDps*DOMAIN.holeSlash:DD[kind];
  return s.damage*s.power*s.M*coefficient;
}
export function domainAttackPower(s:DomainSnapshot,kind:DomainAttack,stats:Readonly<CombatStatsSnapshot>) {
  return damageBeforeCritical(domainDamage(s,kind),stats,domainAttacks[kind]);
}
/** 面板单列全局增伤，预览不假设首领或停滞。 */
export function domainPreviewDamage(s:DomainSnapshot,kind:DomainAttack) {
  return domainAttackPower(s,kind,{...s.attacker,globalDamageBonus:0});
}
/** HP ratio stays 4%; the attack-based ceiling grows with weapon power. */
export const domainCurrentHpDamage=(s:DomainSnapshot,hp:number)=>Math.min(hp*DD.currentHp,s.damage*s.power*DD.currentHpCap)*s.M;
export const domainOverlapDamage=(first:number,second:number,confluence=false)=>first+second*(confluence?DD.confluenceOverlap:DD.overlap);
export const domainEmberDamage=(damage:number)=>damage*DD.ember;
export function domainTickDamage(s:DomainSnapshot,seconds:number,remnant=false) {
  const raw=domainDamage(s,'holeTick')*seconds/DOMAIN.holeTick;
  return remnant?domainEmberDamage(raw):raw;
}
export const domainPrimaryHealing=(loss:number,lifesteal:number,maxhp:number)=>Math.min(loss*lifesteal*DD.lifesteal,maxhp*DD.lifestealCap);
export const domainSiphonHealing=(s:DomainSnapshot,count:number,maxhp:number)=>Math.min(DD.healingCap,DD.siphonBase+DD.siphonTarget*count)*s.M*maxhp;
export const domainHealingCap=(maxhp:number)=>maxhp*DD.healingCap;

export type CounterRank = 0 | 1 | 2 | 3;

export function counterDamage(base: number, rank: CounterRank, cut: "first" | "side" | "follow" | "guard"): number {
  if (cut === "guard") return base * COUNTER_DAMAGE.returnCut;
  if (cut === "follow") return base * COUNTER_DAMAGE.follow[rank];
  return base * COUNTER_DAMAGE.first[rank] * (cut === "side" ? COUNTER_DAMAGE.collateral : 1);
}

export function blockedContactDamage(raw: number): number {
  return raw * COUNTER_DAMAGE.block;
}
