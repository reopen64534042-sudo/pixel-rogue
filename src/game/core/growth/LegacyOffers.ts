import type { GrowthContext } from "../../data/growthRules";
import { ATTR_DEFS, type AttrDef } from "../AttributeSystem";
import type { Player } from "../types";
import { ATTRIBUTE_EPSILON } from "./AttributeProjection";
import {
  availableAttributes, compatible, fillAttribute, makeOffer, sameAttribute,
  type AttributeOffer, type Draw,
} from "./AttributeOffers";

type CardIdentity = Pick<AttrDef, "stat" | "key" | "group" | "stage" | "prof" | "shooterWeapon" | "mageWeapon">;
type LegacyCard = CardIdentity & {
  readonly rarity: number;
  readonly value: number;
};

interface LegacyGroup {
  readonly saved: readonly LegacyCard[];
  readonly context: GrowthContext;
  /** 已按新规则重建，仅用于判断失效，不能拿来验证旧数值。 */
  readonly permanent: Player;
  /** 接续层先核实旧组的抽取时点及规则。满条待升时仍传兑现前等级。 */
  readonly origin: { readonly rules: "legacy"; readonly drawLevel: number; readonly domainRoom?: number };
  readonly draw: Draw;
}

type RestoredOffers = { ok: true; offers: AttributeOffer[] } | { ok: false; reason: string };

function matches(def: AttrDef, item: CardIdentity): boolean {
  return item.stat === def.stat && item.key === def.key && item.group === def.group
    && item.stage === def.stage && item.prof === def.prof
    && item.shooterWeapon === def.shooterWeapon && item.mageWeapon === def.mageWeapon;
}

/** 旧待选原值校验。已选卡只有实际来源，不经过这里，也不重算历史税。 */
export function restoreAttributeOffers(input: LegacyGroup): RestoredOffers {
  const { saved, context, permanent, origin, draw } = input;
  if (saved.length !== 4 || origin.rules !== "legacy" || !Number.isSafeInteger(origin.drawLevel)
      || origin.drawLevel < 1 || origin.drawLevel !== permanent.lvl)
    return { ok: false, reason: "旧属性候选数量或抽取等级不明" };
  const offers: AttributeOffer[] = [];
  for (const item of saved) {
    const def = ATTR_DEFS.find(d => matches(d, item) && compatible(d, context));
    if (!def || !Number.isInteger(item.rarity) || item.rarity < 0 || item.rarity > 3
        || !Number.isFinite(item.value) || item.value <= 0)
      return { ok: false, reason: "旧属性候选与卡表或职业不符" };
    if (def.stat === "domainValue" && !(origin.domainRoom !== undefined
        && origin.domainRoom > 0 && origin.domainRoom <= 100))
      return { ok: false, reason: "旧领域剩余空间不明" };
    const offer = makeOffer(def, {
      drawRules: origin.rules, drawLevel: origin.drawLevel, rarity: item.rarity,
    }, "legacy", origin.domainRoom);
    if (Math.abs(offer.value - item.value) > ATTRIBUTE_EPSILON)
      return { ok: false, reason: "旧属性候选数值与原抽取规则不符" };
    offers.push({ ...offer, value: item.value });
  }

  // 全部验证后再补，先保留有效旧槽（包括旧版合法重复项），不触碰刷新、库存和偏差。
  const pool = availableAttributes(context, permanent);
  const valid = offers.map(o => pool.some(d => sameAttribute(d, o.def)));
  const kept = offers.filter((_, i) => valid[i]).map(o => o.def);
  for (let i = 0; i < offers.length; i++) {
    if (valid[i]) continue;
    const old = offers[i];
    const replacement = fillAttribute(pool, kept, draw, [], old.def.group);
    const legacy = ATTR_DEFS.find(d => matches(d, replacement));
    offers[i] = makeOffer(replacement, old, legacy ? "legacy" : "v5", origin.domainRoom);
    kept.push(replacement);
  }
  return { ok: true, offers };
}
