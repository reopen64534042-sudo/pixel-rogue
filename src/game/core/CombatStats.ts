import { critMultiplier, enemyDefenseAfterPenetration, playerMitigation } from "./DamageMath";
import type { CombatStatsSnapshot, DamageKind, DefenseReduction, Enemy, Player } from "./types";
import type { GameCore } from "./GameCore";

/** 面板与受击共用条件。只修正本击快照，不把临时减伤写回玩家。 */
export function activePlayerMitigation(core: GameCore, kind: DamageKind): number {
  const p = core.player;
  const laser = core.prof === "shooter" && core.shooterWeapon === "laser" &&
    core.laser.phase === "recharge" && !!p.upCounts["冷凝护甲"];
  const missile = core.prof === "shooter" && core.shooterWeapon === "missile" && kind !== "dot" &&
    core.missile.reload > 0 && core.time < core.missile.armorUntil && !!p.upCounts["应急装甲"];
  return playerMitigation(p.tough, laser, missile);
}

/**
 * Combat Foundation S3-A 实体战斗属性适配层（任务书 §3-A）。
 *
 * Player/Enemy → 只读 CombatStatsSnapshot 的唯一出入口；快照不是另一个
 * 可变实体对象，每次结算按需构造。数值来源是实体上的可选字段（命名与
 * CombatStatsSnapshot 一致），S3-A 只做接线、默认全中性——既有实体不带
 * 这些键，行为与 S2 逐位一致；正式平衡数值待 S3-B 批准后引入来源。
 *
 * 依赖方向（§4）：实体 → 本适配层 → DamageRequest → DamageSystem（纯计算）
 * → CombatSystem（应用）。本模块不依赖 GameCore/DOM/Phaser、不掷随机数。
 *
 * 快照隔离（PR #3 评审 P2）：嵌套映射（resistances/三个增伤乘区/skill）一律
 * 复制一层，与实体对象解除引用共享——否则发射时固化的弹丸快照会随后续
 * 原地修改联动，破坏 S2「按发射时属性结算」的契约。
 */
export function getPlayerCombatStats(p: Player): CombatStatsSnapshot {
  return {
    // p.damage 是攻击基线（已含天赋强化，随 rawAmount 进管线），不是增伤乘区
    attack: p.damage,
    defense: p.defense ?? 0,
    critChance: p.crit,
    critMultiplier: critMultiplier(p),
    tough: p.tough,
    resistances: { ...p.resistances },
    globalDamageBonus: p.globalDamageBonus ?? 0,
    typeDamageBonus: { ...p.typeDamageBonus },
    formDamageBonus: { ...p.formDamageBonus },
    ...(p.damageBonusEntries && { damageBonusEntries: p.damageBonusEntries.map(entry =>
      "features" in entry ? { ...entry, features: [...entry.features] } : { ...entry, types: [...entry.types] }) }),
    skillDamageBonus: p.skillDamageBonus
      ? { ...p.skillDamageBonus }
      : undefined,
  };
}

/** 同源刷新不改动其他来源，同一减抗招式可分别覆盖多个元素。 */
export function applyDefenseReduction(e: Enemy, effect: DefenseReduction): void {
  const active = e.defenseReductions ??= [];
  const index = active.findIndex(old => old.source === effect.source && old.kind === effect.kind &&
    (old.kind !== "resistance" || (effect.kind === "resistance" && old.type === effect.type)));
  if (index === -1) active.push({ ...effect });
  else active[index] = { ...effect };
}

export function tickDefenseReductions(e: Enemy, dt: number): void {
  const effects = e.defenseReductions;
  if (!effects) return;
  for (let i = effects.length - 1; i >= 0; i--) {
    effects[i].remaining -= dt;
    if (effects[i].remaining <= 1e-9) effects.splice(i, 1);
  }
  if (!effects.length) delete e.defenseReductions;
}

export function getEnemyCombatStats(
  e?: Enemy,
  armorPen = 0,
  resistancePen = 0,
): CombatStatsSnapshot {
  return {
    attack: e ? e.dmg : 0,
    ...enemyDefenseAfterPenetration(e, armorPen, resistancePen),
    ...(e?.materialBonuses && { materialBonuses: { ...e.materialBonuses } }),
    // 敌人不暴击；作为攻击方时三个增伤乘区随发射/引爆时快照固化
    critChance: 0,
    critMultiplier: 1,
    tough: e?.tough ?? 0,
    globalDamageBonus: e?.globalDamageBonus ?? 0,
    typeDamageBonus: { ...e?.typeDamageBonus },
    formDamageBonus: { ...e?.formDamageBonus },
    skillDamageBonus: e?.skillDamageBonus
      ? { ...e.skillDamageBonus }
      : undefined,
  };
}
