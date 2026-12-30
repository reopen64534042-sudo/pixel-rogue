import { DOMAIN_VALUE_GAINS } from "../../data/attributeBalance";
import type { GrowthContext, GrowthRules } from "../../data/growthRules";
import {
  ATTR_DEFS, ATTR_GROUPS, RARITY_CHANCE, RARITY_MUL, quantize, rarityChances,
  type AttrDef, type AttrGroup,
} from "../AttributeSystem";
import type { AttributePoint } from "../AttributeSources";
import type { Player } from "../types";
import {
  ATTRIBUTE_EPSILON, permanentCap, permanentValue, projectPermanentStats, type GrowthSources,
} from "./AttributeProjection";

/** 存档保留原抽取和卡值表，不能用升档后的品质或当前等级倒推。 */
export interface OfferOrigin {
  readonly drawRules: GrowthRules;
  readonly drawLevel: number;
  readonly rarity: number;
}
export interface AttributeOffer extends OfferOrigin {
  readonly def: AttrDef;
  readonly valueRules: GrowthRules;
  readonly value: number;
  readonly nextValue: number | null;
  readonly expectedMultiplier: number;
}

const QUALITY_ROWS = [...RARITY_CHANCE, [4, 28, 35, 33], [0, 32, 35, 33]];

export function qualityWeights(level: number, rules: GrowthRules): readonly number[] {
  if (!Number.isSafeInteger(level) || level < 1) throw new RangeError("无效抽取等级");
  if (rules === "legacy") return rarityChances(level);
  if (level >= 40) return QUALITY_ROWS[8];
  const row = Math.floor(level / 5);
  const start = Math.max(1, row * 5);
  const fraction = (level - start) / ((row + 1) * 5 - start);
  return QUALITY_ROWS[row].map((weight, i) => weight + (QUALITY_ROWS[row + 1][i] - weight) * fraction);
}

export function expectedQuality(level: number, rules: GrowthRules): number {
  const weights = qualityWeights(level, rules);
  return weights.reduce((sum, weight, i) => sum + weight * RARITY_MUL[i], 0) / 100;
}

// 旧目录保留供旧档检验。新、旧表共用适配限制与精度，停发统一看当前有效上限。
const V5_DEFS: readonly AttrDef[] = ATTR_DEFS.map(({ capped: _oldLimit, ...def }) => {
  if (def.stat === "critChance") return { ...def, base: 0.04, label: "暴击率" };
  if (def.stat === "defense") return { ...def, label: "防护" };
  return def;
});

export function compatible(def: AttrDef, context: GrowthContext): boolean {
  return (!def.prof || def.prof === context.prof)
    && (!def.shooterWeapon || context.prof === "shooter" && def.shooterWeapon === context.shooterWeapon)
    && (!def.mageWeapon || context.prof === "mage" && def.mageWeapon === context.mageWeapon);
}

export function availableAttributes(context: GrowthContext, permanent: Player): AttrDef[] {
  return V5_DEFS.filter(def => {
    if (!compatible(def, context)) return false;
    const cap = permanentCap(context, def.stat);
    return cap === null || permanentValue(permanent, def.stat) < cap - ATTRIBUTE_EPSILON;
  });
}

export function sameAttribute(a: AttrDef, b: AttrDef): boolean {
  return a.stat === b.stat && a.key === b.key;
}

function tableValue(def: AttrDef, rarity: number): number {
  return def.stat === "domainValue" ? DOMAIN_VALUE_GAINS[rarity]
    : quantize(def, def.base * RARITY_MUL[rarity]);
}

/** 传入兼容的目录项。旧领域只在待选原卡上截短，下一档按完整同表值投影。 */
export function makeOffer(
  definition: AttrDef, origin: OfferOrigin, valueRules: GrowthRules, legacyDomainRoom?: number,
): AttributeOffer {
  const { drawLevel, drawRules, rarity } = origin;
  if (!Number.isInteger(rarity) || !(qualityWeights(drawLevel, drawRules)[rarity] > 0))
    throw new RangeError("品质与抽取来源不符");
  const catalog = valueRules === "legacy" ? ATTR_DEFS : V5_DEFS;
  const def = catalog.find(d => sameAttribute(d, definition) && d.prof === definition.prof
    && d.shooterWeapon === definition.shooterWeapon && d.mageWeapon === definition.mageWeapon);
  if (!def) throw new RangeError("缺少对应卡值表");
  let value = tableValue(def, rarity);
  if (valueRules === "legacy" && def.stat === "domainValue" && legacyDomainRoom !== undefined)
    value = Math.min(value, legacyDomainRoom);
  return {
    def, drawRules, drawLevel, rarity, valueRules, value,
    nextValue: rarity < 3 ? tableValue(def, rarity + 1) : null,
    expectedMultiplier: expectedQuality(drawLevel, drawRules),
  };
}

function pointOf(def: AttrDef, value: number): AttributePoint {
  return { stat: def.stat, stage: def.stage, value, ...(def.key === undefined ? {} : { key: def.key }) };
}

/** 预览和提交均从同一份未选状态计算，返回待提交的来源、生命及一次性消耗。 */
export function resolveOffer(source: GrowthSources, offer: AttributeOffer, blessings: number) {
  const before = projectPermanentStats(source);
  const { def, value, nextValue } = offer;
  const raw = projectPermanentStats(source, pointOf(def, value));
  const upgraded = blessings > 0 && nextValue !== null
    ? projectPermanentStats(source, pointOf(def, nextValue)) : null;
  const stat = (p: Player) => permanentValue(p, def.stat);
  const blessed = upgraded !== null && stat(upgraded) > stat(raw) + ATTRIBUTE_EPSILON;
  const after = blessed ? upgraded : raw;
  const gain = stat(after) - stat(before);
  const hp = def.stat === "maxHp" ? before.hp / before.maxhp * after.maxhp : before.hp;
  return {
    before, raw, after, gain, blessed,
    valid: compatible(def, source) && gain > ATTRIBUTE_EPSILON,
    point: pointOf(def, blessed && nextValue !== null ? nextValue : value),
    hp: Math.max(0, Math.min(after.maxhp, hp)),
    qualityDelta: def.group === "utility" ? 0 : RARITY_MUL[offer.rarity] - offer.expectedMultiplier,
  };
}

/** 调用方提供抽样序列。旧档补位必须可复现，不消耗战斗随机数。 */
export type Draw = () => number;

function sample(draw: Draw): number {
  const n = draw();
  if (!(n >= 0 && n < 1)) throw new RangeError("抽样必须在 [0,1) 内");
  return n;
}

function pick<T>(pool: readonly T[], draw: Draw): T {
  if (!pool.length) throw new RangeError("没有可选项");
  return pool[Math.floor(sample(draw) * pool.length)];
}

function preferUnseen(pool: AttrDef[], previous: readonly AttributeOffer[]): AttrDef[] {
  const fresh = pool.filter(d => !previous.some(old => sameAttribute(d, old.def)));
  return fresh.length ? fresh : pool;
}

/** 缺位按类等概率，再在该类内等概率。刷新补位优先排除整个旧组。 */
export function fillAttribute(
  pool: readonly AttrDef[], selected: readonly AttrDef[], draw: Draw,
  previous: readonly AttributeOffer[] = [], preferred?: AttrGroup,
): AttrDef {
  const left = pool.filter(d => !selected.some(other => sameAttribute(other, d)));
  const same = left.filter(d => d.group === preferred);
  const options = preferUnseen(same.length ? same : left, previous);
  const group = pick([...new Set(options.map(d => d.group))], draw);
  return pick(options.filter(d => d.group === group), draw);
}

export function drawAttributeOffers(
  source: GrowthSources, draw: Draw, previous: readonly AttributeOffer[] = [],
): AttributeOffer[] {
  const pool = availableAttributes(source, projectPermanentStats(source));
  const selected: AttrDef[] = [];
  for (const { key } of ATTR_GROUPS) {
    const group = pool.filter(d => d.group === key);
    if (group.length) selected.push(pick(preferUnseen(group, previous), draw));
  }
  while (selected.length < 4) selected.push(fillAttribute(pool, selected, draw, previous));
  for (let i = selected.length - 1; i > 0; i--) {
    const other = Math.floor(sample(draw) * (i + 1));
    [selected[i], selected[other]] = [selected[other], selected[i]];
  }
  const drawLevel = source.player.lvl;
  const weights = qualityWeights(drawLevel, "v5");
  return selected.map(def => {
    let roll = sample(draw) * 100;
    let rarity = 0;
    while (rarity < 3 && roll >= weights[rarity]) roll -= weights[rarity++];
    return makeOffer(def, { drawRules: "v5", drawLevel, rarity }, "v5");
  });
}
