import { COMBAT_BALANCE } from "../data/combatBalance";
import type { CombatBalance } from "../data/combatBalance";
import type { DamageTypeInfo, DamageTypeRegistry } from "../data/damageTypes";
import { armorFactor, damageBeforeCritical, materialBonus, resistanceFactor } from "./DamageMath";
import type {
  AttackFeature,
  CombatStatsSnapshot,
  DamageCalculation,
  DamageRequest,
} from "./types";

/**
 * Combat Foundation v1 · S1 纯数值计算器。
 * 契约：docs/pixel-rogue-combat-foundation-v1.md §3。
 * 约束：不读 GameCore、不调 Math.random、不改任何 HP/掉落/UI；增伤与减伤
 * 全部来自请求参数、属性快照与注册表配置，不含任何具体伤害属性分支
 * （物理/火焰/雷电/真实的差异只体现在注册表的减伤策略上）。
 */

function requireRegistryEntry(
  registry: DamageTypeRegistry,
  type: string,
): DamageTypeInfo {
  // 必须校验自有键：registry["__proto__"]/["toString"] 等原型链成员是对象/函数，
  // 真值判断会让未注册类型通过并产生 NaN 或继承来的伪策略
  if (!Object.hasOwn(registry, type)) {
    throw new Error(
      `DamageSystem: 未注册的伤害属性 ${JSON.stringify(type)}（可用: ${Object.keys(registry).join(", ")}）`,
    );
  }
  return registry[type];
}

function requireFinite(value: number, field: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(
      `DamageSystem: ${field} 必须是有限数字，得到 ${value}`,
    );
  }
}

const clampMin0 = (v: number, max: number) => Math.max(0, Math.min(max, v));

/** 只读取映射自有键。缺失键为中性 0，不能意外消费 Object.prototype 的
 * constructor/toString/__proto__ 等成员。显式 nullish 仍沿用旧的 ?? 0 语义。 */
function ownValueOrZero<K extends string>(
  values: Readonly<Partial<Record<K, number>>> | undefined,
  key: K,
): number {
  return values && Object.hasOwn(values, key) ? values[key] ?? 0 : 0;
}

/** 每分量只查一类防御，材质奖励和负防收益相加。 */
export function typeMitigationFactor(
  registry: DamageTypeRegistry,
  type: string,
  defender: Readonly<CombatStatsSnapshot<string>>,
  balance: CombatBalance = COMBAT_BALANCE,
  features?: readonly AttackFeature[],
): number {
  const info = requireRegistryEntry(registry, type);
  switch (info.mitigation) {
    case "armor": {
      requireFinite(defender.defense, "defenderStats.defense");
      return armorFactor(defender.defense, balance.armorK, materialBonus(defender.materialBonuses, features));
    }
    case "resistance": {
      const res = ownValueOrZero(defender.resistances, type);
      requireFinite(res, `defenderStats.resistances[${type}]`);
      return resistanceFactor(res, balance.resistanceFloor, balance.resistanceCap,
        materialBonus(defender.materialBonuses, features));
    }
    case "none":
      return 1;
  }
}

/** §3.2 通用减伤系数：非真实属性应用 1-clamp(tough,0,上限)；真实伤害无视 */
export function generalMitigationFactor(
  registry: DamageTypeRegistry,
  type: string,
  defender: Readonly<CombatStatsSnapshot<string>>,
  balance: CombatBalance = COMBAT_BALANCE,
): number {
  const info = requireRegistryEntry(registry, type);
  if (info.mitigation === "none") return 1;
  requireFinite(defender.tough, "defenderStats.tough");
  return 1 - clampMin0(defender.tough, balance.toughCap);
}

/**
 * 原伤 × 全局 × 同组适用增伤 × 暴击 × 属性防御和材质 × 通用减伤。
 * 正式战斗保留小数。round-min-one 仅保留给历史数值对照。
 * NaN/负数等非法输入显式抛错，绝不静默变成 1 点。dot 禁止暴击与取整精度
 * （§3.3），由本函数运行时拒绝非法组合；暴击判定本身由编排层负责。
 */
export function calculateDamage<R extends DamageTypeRegistry>(
  registry: R,
  request: DamageRequest<Extract<keyof R, string>>,
  balance: CombatBalance = COMBAT_BALANCE,
): DamageCalculation {
  const type = request.type;
  requireRegistryEntry(registry, type);
  if (request.pairedType !== undefined) requireRegistryEntry(registry, request.pairedType);
  if (!Number.isFinite(request.rawAmount) || request.rawAmount < 0) {
    throw new RangeError(
      `DamageSystem: rawAmount 必须是 ≥0 的有限数字，得到 ${request.rawAmount}`,
    );
  }
  if (request.kind === "dot") {
    if (request.isCritical) {
      throw new Error(
        "DamageSystem: dot 不允许暴击（§3.3：持续伤害不触发普通命中的暴击）",
      );
    }
    if (request.precision !== "preserve-float") {
      throw new Error(
        "DamageSystem: dot 固定使用 preserve-float 精度（§3.3：不逐帧取整、不保底）",
      );
    }
  }

  const a = request.attackerStats;
  const beforeCrit = request.skipBonuses ? request.rawAmount : damageBeforeCritical(request.rawAmount, a, request);
  const critMultiplier = request.isCritical ? a.critMultiplier : 1;
  if (request.isCritical) {
    requireFinite(critMultiplier, "attackerStats.critMultiplier");
    if (critMultiplier < 0) {
      throw new RangeError(
        `DamageSystem: attackerStats.critMultiplier 不得为负，得到 ${critMultiplier}`,
      );
    }
  }
  const beforeMitigation = beforeCrit * critMultiplier;

  const settled =
    beforeMitigation *
    typeMitigationFactor(registry, type, request.defenderStats, balance, request.features) *
    generalMitigationFactor(registry, type, request.defenderStats, balance);
  requireFinite(settled, "settledDamage");
  if (settled < 0) {
    throw new RangeError(
      `DamageSystem: 增伤配置使伤害为负（${settled}），请检查乘区数值`,
    );
  }

  const settledDamage =
    request.precision === "round-min-one" && settled > 0
      ? Math.max(1, Math.round(settled))
      : settled;
  return {
    rawDamage: request.rawAmount,
    beforeMitigation,
    settledDamage,
    isCritical: request.isCritical,
  };
}
