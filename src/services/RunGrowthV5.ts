import { ATTR_DEFS, formatAttrDelta } from "../game/core/AttributeSystem";
import {
  availableAttributes, compatible, makeOffer, type AttributeOffer,
} from "../game/core/growth/AttributeOffers";
import { ATTRIBUTE_EPSILON, projectPermanentStats } from "../game/core/growth/AttributeProjection";
import { legacyTalentDebt, type GrowthLedger, type LegacyVersion } from "../game/core/growth/GrowthLedger";
import { restoreAttributeOffers } from "../game/core/growth/LegacyOffers";
import { isLegacyOffer } from "../game/core/TalentRoutes";
import { convertLegacyXp, planRest, scheduledTalentCount, xpRequired } from "../game/data/growthRules";
import { katanaLevel } from "../game/data/katanaGrowth";
import { MISSILE } from "../game/data/missile";
import { statBase } from "../game/data/stats";
import { WARRIOR_BALANCE } from "../game/data/warriorBalance";
import {
  awaitsEndlessChoice, isRunSnapshotBase, hasUnconditionalTalent,
  type RunSnapshotBase as ActiveRunSnapshot, type SavedAttrChoice,
} from "./RunSaveService";
import { validWeaponHistory } from "./RunWeaponHistory";

type Weapons = ActiveRunSnapshot["weapons"];
export type SavedOfferV5 = SavedAttrChoice & Omit<AttributeOffer, "def">;
export type GrowthSnapshotV5 = Omit<ActiveRunSnapshot, "v" | "rest" | "weapons"> & {
  v: 5;
  growth: GrowthLedger;
  rest: Omit<ActiveRunSnapshot["rest"], "attrChoices"> & { attrChoices: SavedOfferV5[] };
  weapons: Omit<Weapons, "missile" | "warrior"> & {
    missile: Weapons["missile"] & { chaseRemaining: number };
    warrior?: NonNullable<Weapons["warrior"]> & { katanaSpinCd: number };
  };
};

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireValid(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new RangeError(reason);
}

function count(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}

function isKatana(run: ActiveRunSnapshot): boolean {
  return run.prof === "warrior" && run.warriorStyle === "katana";
}

/** 不把未知扩展字段复制进投影。重算使用存档中已选来源，不执行天赋的获得回调。 */
function projected(run: ActiveRunSnapshot) {
  const { lvl, hp, xp, xpNext, picks, upCounts } = run.player;
  return projectPermanentStats({
    ...run, player: {
      ...statBase(run.prof, run.warriorStyle, run.mageWeapon),
      x: 0, y: 0, r: 4, fireCd: 0, lvl, hp, xp, xpNext, picks, upCounts,
    },
  });
}

/** 旧表只有领域值在发出候选时截短。太刀攻击范围在确认时才截短。 */
function domainRoom(run: ActiveRunSnapshot): number | undefined {
  if (run.prof !== "mage" || run.mageWeapon !== "domain") return undefined;
  const used = run.attributePicks.reduce((sum, item) =>
    item.stat === "domainValue" ? sum + item.value : sum, 0);
  return Math.max(0, 100 - (run.player.lvl - 1) * 0.5 - used);
}

/** 只为本局本组补位生成稳定序列。看卡、重试和重复解析不消耗游戏随机数。 */
function replacementDraw(run: ActiveRunSnapshot): () => number {
  const key = JSON.stringify([run.runId, run.waveN, run.player.lvl, run.attributePicks.length,
    run.rest.attrRefreshUsed, run.rest.attrChoices.map(c => [c.stat, c.rarity, c.value])]);
  let state = 5381;
  for (let i = 0; i < key.length; i++) state = Math.imul(state, 33) ^ key.charCodeAt(i);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function serializeOffersV5(offers: readonly AttributeOffer[]): SavedOfferV5[] {
  return offers.map(({ def, drawRules, drawLevel, rarity, valueRules, value, nextValue, expectedMultiplier }) => ({
    stat: def.stat, group: def.group, stage: def.stage,
    ...(def.key !== undefined && { key: def.key }),
    ...(def.prof && { prof: def.prof }),
    ...(def.shooterWeapon && { shooterWeapon: def.shooterWeapon }),
    ...(def.mageWeapon && { mageWeapon: def.mageWeapon }),
    drawRules, drawLevel, rarity, valueRules, value, nextValue, expectedMultiplier,
    text: formatAttrDelta(def, value), label: def.label,
  }));
}

function offersFrom(run: ActiveRunSnapshot, growth: GrowthLedger, cards: SavedOfferV5[]): AttributeOffer[] {
  const { rest } = run;
  if (rest.bpMode !== "attr") {
    requireValid(cards.length === 0, "未打开属性面板却有未消费候选");
    return [];
  }
  requireValid(cards.length === 4 && rest.attributePoints > 0 && rest.attrPicks > 0, "属性组与可选余额不符");
  const pool = availableAttributes(run, projected(run));
  const legacy = cards[0].drawRules === "legacy";
  if (legacy) requireValid(growth.legacy?.phase === "rest", "旧属性组已结清");
  else requireValid(!growth.legacy || rest.attrRefreshUsed, "旧原组未经刷新被替换");
  const seen = new Set<string>();
  return cards.map(card => {
    const def = pool.find(d => d.stat === card.stat && d.key === card.key && d.group === card.group && d.stage === card.stage &&
      d.prof === card.prof && d.mageWeapon === card.mageWeapon && d.shooterWeapon === card.shooterWeapon);
    requireValid(def && card.drawLevel === run.player.lvl && card.drawRules === (legacy ? "legacy" : "v5") &&
      card.valueRules === card.drawRules, "属性候选来源不符");
    requireValid(legacy || !seen.has(card.stat), "新抽属性重复");
    seen.add(card.stat);
    const offer = makeOffer(def, card, card.valueRules, domainRoom(run));
    requireValid(card.value > 0 && Math.abs(offer.value - card.value) <= ATTRIBUTE_EPSILON &&
      offer.nextValue === card.nextValue && offer.expectedMultiplier === card.expectedMultiplier,
      "属性卡值、升档或品质期望与抽取来源不符");
    return { ...offer, value: card.value };
  });
}

export function deserializeOffersV5(snapshot: GrowthSnapshotV5): AttributeOffer[] {
  return offersFrom(snapshot, snapshot.growth, snapshot.rest.attrChoices);
}

function validLedger(run: ActiveRunSnapshot, g: unknown): g is GrowthLedger {
  if (!object(g) || Object.keys(g).length !== 4 || !count(g.source) || g.source < 1 || g.source > 5 ||
      !count(g.emblems) || !count(g.talentDebt)) return false;
  const victory = run.victory && !run.endlessMode;
  const last = victory ? run.waveN - 1 : run.waveN;
  const katana = isKatana(run);
  const plan = planRest(run.waveN, g.emblems, katana);
  if (g.source === 1 && run.progressionSource !== "v1-unknown") return false;
  if (g.source === 5 && run.progressionSource !== "v317") return false;
  if ((victory ? plan.overflow > 0 : g.emblems > 1) || (katana ? g.talentDebt !== 0 :
      g.talentDebt > scheduledTalentCount("v5", last) - 1)) return false;
  const { player, rest } = run;
  if (victory ? rest.bpMode !== null || rest.slots.length || run.attrMilestoneWave >= run.waveN ||
      run.waveTalentGiven || run.attrGrantedThisWave : run.attrMilestoneWave !== run.waveN) return false;
  if (run.weapons.mage.elementPickPending && (run.prof !== "mage" || run.mageWeapon !== "arcane")) return false;
  if (rest.bpMode === "level" && !rest.pendingLevels && !run.weapons.mage.elementPickPending) return false;
  if (g.source === 5) {
    // 正式的新局最多留一个已发普通轮。只有空池且尚有条件未解锁，才可能积压欠选。
    if (!katana && (rest.pendingLevels > 1 || (rest.pendingLevels && (!run.waveTalentGiven || victory)) ||
        (!victory && plan.scheduled && !run.waveTalentGiven) ||
        (run.waveTalentGiven && !plan.scheduled && hasUnconditionalTalent(run)) ||
        (g.talentDebt && (hasUnconditionalTalent(run) ||
          player.picks.length + rest.pendingLevels + g.talentDebt > scheduledTalentCount("v5", last))))) return false;
    if (katana && run.waveTalentGiven) return false;
    if (!victory && !import.meta.env.DEV &&
        (run.attrGrantedThisWave < plan.picks || run.attrGrantedThisWave > (plan.scheduled ? 1 : 2) ||
         rest.attrPicks > run.attrGrantedThisWave || (rest.attrPicks && rest.bpMode !== "attr"))) return false;
  }
  if (g.legacy === null) {
    return player.xpNext === xpRequired("player", player.lvl, "v5") && player.xp < player.xpNext &&
      rest.attributePoints === rest.attrPicks && (!victory || rest.attrPicks === 0) &&
      (rest.bpMode !== "rest" || (!rest.attrPicks && !rest.pendingLevels && !rest.boxPicks &&
        !run.weapons.mage.elementPickPending && (!g.talentDebt || run.waveTalentGiven))) &&
      (rest.bpMode !== null || victory);
  }
  // 第 30 波的旧首领额度仅在正式进入休整时发。胜利页已有该标记无法判明是否已消费。
  if (run.attrMilestoneWave > run.waveN || (victory && run.attrMilestoneWave === run.waveN)) return false;
  if (g.source === 5 || g.emblems !== 0 || run.attrGrantedThisWave !== 0 ||
      run.waveTalentGiven !== !victory || !object(g.legacy) || Object.keys(g.legacy).length !== 2 ||
      g.legacy.phase !== (awaitsEndlessChoice(run) ? "victory" : "rest") || typeof g.legacy.fullXp !== "boolean" ||
      g.talentDebt !== legacyTalentDebt(last, isKatana(run))) return false;
  return g.legacy.fullXp
    ? player.xpNext === xpRequired("player", player.lvl, "legacy") && player.xp >= player.xpNext
    : player.xpNext === xpRequired("player", player.lvl, "v5") && player.xp < player.xpNext;
}

function validPermanentSources(run: ActiveRunSnapshot, fresh: boolean): boolean {
  if (!run.attributePicks.every(point => point.value > 0 && ATTR_DEFS.some(d =>
    compatible(d, run) && point.stat === d.stat && point.key === d.key &&
    (point.stage === d.stage || (!fresh && point.stat === "globalDamageBonus" && point.stage === "percent")))))
    return false;
  const special = run.weapons.special;
  if (special.coldReadReady || special.aftertoneReady) {
    if (run.prof !== "shooter" || run.shooterWeapon !== "charged" ||
        (special.coldReadReady && !run.player.picks.includes("冷读")) ||
        (special.aftertoneReady && !run.player.picks.includes("余韵"))) return false;
  }
  const route = run.talentRoute;
  if (fresh && route && (route.legacyIon || route.legacyFinals || route.round?.complete === false)) return false;
  if (!route?.round) return true;
  return run.rest.slots.every(({ name, used }, i) =>
    (name !== "冷读" && name !== "滞空") || isLegacyOffer(route, i, name, used) || projected(run).dodge > 0);
}

function validCooldowns(run: ActiveRunSnapshot): boolean {
  const { missile, warrior } = run.weapons;
  const chase = "chaseRemaining" in missile ? missile.chaseRemaining : undefined;
  if (typeof chase !== "number" || !Number.isFinite(chase) || chase < 0 || chase > MISSILE.pursuitCooldown ||
      (chase > 0 && (run.prof !== "shooter" || run.shooterWeapon !== "missile" ||
        !run.player.picks.includes("终结指令")))) return false;
  if (!warrior) return run.prof !== "warrior";
  const spin = "katanaSpinCd" in warrior ? warrior.katanaSpinCd : undefined;
  return typeof spin === "number" && Number.isFinite(spin) && spin >= 0 && spin <= WARRIOR_BALANCE.spin.cooldown &&
    (spin === 0 || (isKatana(run) && katanaLevel(warrior.katanaXp ?? 0) >= WARRIOR_BALANCE.spin.level));
}

/** 先校验公共字段，再解释 v5 账本。旧格式在迁移入口单独验证。 */
export function assertGrowthSnapshotV5(value: unknown): asserts value is GrowthSnapshotV5 {
  requireValid(object(value) && value.v === 5 && !("kind" in value), "需要 v5 可续玩断点");
  const base: unknown = value;
  requireValid(isRunSnapshotBase(base), "断点公共字段不完整");
  requireValid(validLedger(base, value.growth), "成长账本与休整状态冲突");
  requireValid(validWeaponHistory(base, "v5", value.growth.source === 5), "武器成长历史冲突");
  requireValid(validCooldowns(base), "跨波冷却无效");
  requireValid(validPermanentSources(base, value.growth.source === 5), "属性来源或闪避天赋与职业不符");
  offersFrom(base, value.growth, base.rest.attrChoices as SavedOfferV5[]);
}

export function isGrowthSnapshotV5(value: unknown): value is GrowthSnapshotV5 {
  try {
    assertGrowthSnapshotV5(value);
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

/** 输入是旧解析器完成别名、统计和休整兼容处理后的副本。source 必须在原始 v 被归一前取得。 */
export function migrateRunGrowth(snapshot: ActiveRunSnapshot, source: LegacyVersion): GrowthSnapshotV5 {
  requireValid(snapshot.v === 4 && isRunSnapshotBase(snapshot) &&
    [1, 2, 3, 4].includes(source), "旧断点公共字段不完整");
  const run = structuredClone(snapshot);
  const { weapons, player, rest } = run;
  requireValid(!("growth" in run) && !("chaseRemaining" in weapons.missile) &&
    !(weapons.warrior && "katanaSpinCd" in weapons.warrior) &&
    rest.attrChoices.every(c => !("drawRules" in c || "drawLevel" in c || "valueRules" in c ||
      "expectedMultiplier" in c || "nextValue" in c)), "旧断点混入新版本成长字段");
  requireValid(validWeaponHistory(run, "legacy", false), "旧武器等级、经验或已选升级不一致");
  requireValid(validPermanentSources(run, false), "旧属性来源或闪避候选不一致");
  requireValid(player.xpNext === xpRequired("player", player.lvl, "legacy"), "旧人物经验表无法确认");
  const victory = run.victory && !run.endlessMode;
  requireValid(run.attrMilestoneWave <= run.waveN && (!victory || run.attrMilestoneWave < run.waveN),
    "旧休整发放标记冲突");
  run.attrGrantedThisWave = 0;
  run.waveTalentGiven = !victory;
  if (!victory) run.attrMilestoneWave = run.waveN;
  const fullXp = player.xp >= player.xpNext;
  const growth: GrowthLedger = {
    source, emblems: 0, talentDebt: legacyTalentDebt(victory ? run.waveN - 1 : run.waveN, isKatana(run)),
    legacy: { phase: awaitsEndlessChoice(run) ? "victory" : "rest", fullXp },
  };
  if (!fullXp) {
    player.xp = convertLegacyXp("player", player.lvl, player.xp);
    player.xpNext = xpRequired("player", player.lvl, "v5")!;
  }
  if (run.prof === "mage" && run.mageWeapon === "arcane") {
    const mage = weapons.mage;
    mage.staffXp = convertLegacyXp("staff", mage.staffLevel, mage.staffXp);
  }
  if (run.prof === "mage" && run.mageWeapon === "domain")
    weapons.domain.xp = convertLegacyXp("domain", weapons.domain.level, weapons.domain.xp);
  // v1 早期没有战士组。沿用旧版恢复时的初始值，不猜测流派与历史击杀。
  if (run.prof === "warrior" && !weapons.warrior && run.progressionSource === "v1-unknown") {
    weapons.warrior = {
      swingCount: 0, chainCount: 0, iaiStacks: 0, iaiDist: 0, triDashStage: 0, shield: 0, shieldCd: 0,
    };
  }

  let cards: SavedOfferV5[] = [];
  if (rest.bpMode === "attr") {
    const restored = restoreAttributeOffers({
      saved: rest.attrChoices, context: run, permanent: projected(run),
      origin: { rules: "legacy", drawLevel: player.lvl, domainRoom: domainRoom(run) },
      draw: replacementDraw(run),
    });
    if (!restored.ok) throw new RangeError(restored.reason);
    cards = serializeOffersV5(restored.offers);
  } else requireValid(!rest.attrChoices.length, "旧属性候选与面板不一致");

  const result = {
    ...run, v: 5, growth, rest: { ...rest, attrChoices: cards },
    weapons: {
      ...weapons, missile: { ...weapons.missile, chaseRemaining: 0 },
      ...(weapons.warrior && { warrior: { ...weapons.warrior, katanaSpinCd: 0 } }),
    },
  };
  assertGrowthSnapshotV5(result);
  return result;
}
