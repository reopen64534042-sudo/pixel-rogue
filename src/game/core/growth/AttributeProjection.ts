import { ATTRIBUTE_CAPS } from "../../data/attributeBalance";
import { PLAYER_DEFENSE } from "../../data/combatBalance";
import { RESISTANCE_TYPES } from "../../data/damageTypes";
import { growthAt, type GrowthContext } from "../../data/growthRules";
import { isKatanaRun } from "../../data/katanaRework";
import { statBase } from "../../data/stats";
import { attributeStatSources, type AttributePoint } from "../AttributeSources";
import { applyTalentStatProjection } from "../TalentStatSources";
import type { StatId } from "../StatModel";
import type { Player, ResistanceMap } from "../types";

export interface GrowthSources extends GrowthContext {
  readonly player: Readonly<Player>;
  readonly attributePicks: readonly AttributePoint[];
  readonly potionMaxHpGrow: number;
}

export const ATTRIBUTE_EPSILON = 1e-9;

/** 常驻值与候选资格共用同一上限。临时攻速、必暴、吸血额度不参与。 */
export function permanentCap(context: GrowthContext, stat: StatId): number | null {
  const base = statBase(context.prof, context.warriorStyle, context.mageWeapon);
  switch (stat) {
    case "critChance": return 1;
    case "dodge": return 0.65;
    case "lifesteal": return ATTRIBUTE_CAPS.lifesteal;
    case "regen": return ATTRIBUTE_CAPS.regen;
    case "fireRate": return base.fireRate * ATTRIBUTE_CAPS.fireRateMul;
    case "moveSpeed": return base.speed * ATTRIBUTE_CAPS.moveSpeedMul;
    case "domainValue": return ATTRIBUTE_CAPS.domainValue;
    case "laserRechargeEfficiency": return ATTRIBUTE_CAPS.laserRechargeEfficiency;
    case "attackRange": return isKatanaRun(context) ? ATTRIBUTE_CAPS.katanaRange : null;
    default: return null;
  }
}

export function permanentValue(player: Player, stat: StatId): number {
  switch (stat) {
    case "attack": return player.damage;
    case "domainValue": return player.domainValue ?? 100;
    case "fireRate": return player.fireRate;
    case "critChance": return player.crit;
    case "critMultiplier": return player.critMul;
    case "globalDamageBonus": return player.globalDamageBonus ?? 0;
    case "maxHp": return player.maxhp;
    case "defense": return player.defense ?? 0;
    case "dodge": return player.dodge;
    case "lifesteal": return player.lifesteal;
    case "regen": return player.regen;
    case "moveSpeed": return player.speed;
    case "attackRange": return player.attackRange;
    case "area": return player.area;
    case "laserRechargeEfficiency": return player.laserRechargeEfficiency ?? 0;
    default: throw new RangeError("未知强化属性 " + stat);
  }
}

function capResistances(player: Player): void {
  if (!player.resistances) return;
  const capped: ResistanceMap = { ...player.resistances };
  for (const key of RESISTANCE_TYPES) {
    const value = capped[key];
    if (value !== undefined) capped[key] = Math.min(value, PLAYER_DEFENSE.resistanceCap);
  }
  player.resistances = capped;
}

/** 重建用于选卡的永久属性副本。调用者只消费投影，不将副本覆盖回运行中的玩家。 */
export function projectPermanentStats(source: GrowthSources, extra?: AttributePoint): Player {
  const { player, prof, warriorStyle, mageWeapon } = source;
  const points = extra ? [...source.attributePicks, extra] : source.attributePicks;

  const projected: Player = {
    ...player, ...statBase(prof, warriorStyle, mageWeapon),
    haste: 0, rageT: 0, picks: [...player.picks], upCounts: { ...player.upCounts },
  };
  delete projected.globalDamageBonus;
  delete projected.resistances;
  delete projected.typeDamageBonus;
  delete projected.formDamageBonus;
  delete projected.skillDamageBonus;

  applyGrowthProjection(projected, source, points);
  return projected;
}

/** 运行时只写受投影管理的字段，临时状态、计时和获得时效果由调用方维护。 */
export function applyGrowthProjection(projected: Player, source: GrowthSources, points = source.attributePicks) {
  const { prof, warriorStyle, mageWeapon, potionMaxHpGrow } = source;
  const attrs = attributeStatSources(points);
  // 只汇总来自属性卡的护甲。职业、等级、天赋护甲不产生抗性点。
  const protection = points.reduce((sum, point) =>
    point.stat === "defense" && point.stage === "flat" ? sum + point.value : sum, 0);
  if (protection > 0) {
    const value = protection / (100 + protection);
    attrs.keyed.push({
      stat: "resistance", ownedKeys: RESISTANCE_TYPES,
      modifiers: RESISTANCE_TYPES.map(key => ({
        sourceId: "attributeProtection", stat: "resistance", stage: "flat", key, value,
      })),
    });
  }
  applyTalentStatProjection(
    projected, { potionMaxHpGrow, growthTotal: growthAt(source, projected.lvl) },
    attrs.scalars, prof, warriorStyle, mageWeapon, attrs.keyed,
  );
  capResistances(projected);
  const snap = (stat: StatId, value: number) => {
    const cap = permanentCap(source, stat);
    return cap !== null && value >= cap - ATTRIBUTE_EPSILON ? cap : value;
  };
  projected.crit = snap("critChance", projected.crit);
  projected.dodge = snap("dodge", projected.dodge);
  projected.speed = snap("moveSpeed", projected.speed);
  projected.fireRate = snap("fireRate", projected.fireRate);
  projected.regen = snap("regen", projected.regen);
  if (projected.laserRechargeEfficiency !== undefined)
    projected.laserRechargeEfficiency = snap("laserRechargeEfficiency", projected.laserRechargeEfficiency);
}

/** 升级事件专用。重算及读档只夹紧已存生命，不能调用此函数补发成长。 */
export function hpAfterLevel(context: GrowthContext, hp: number, from: number, to: number, maxHp: number) {
  const delta = growthAt(context, to).maxHp - growthAt(context, from).maxHp;
  if (delta < 0) throw new RangeError("升级不能回退等级");
  return hp <= 0 ? 0 : Math.min(maxHp, hp + delta);
}
