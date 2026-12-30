import { applyEnemyDotDamage, compensateBossControl, canHitEnemy, canTargetEnemy, type EnemyDotPortion } from "./EnemyDamageApplication";
import type { StaggerAction } from "./Stagger";
import { getPlayerCombatStats } from "./CombatStats";
import { bossInvulnerable } from "./BossSystem";
import { PLAYER_ATTACK_PROFILES as PA, withDamageType } from "../data/attackProfiles";
import {
  ELEMENTAL_MAGE,
  MAGE_BUILD,
  MAGE_REACTIONS,
  MAGE_SPECIALIZATIONS,
  MAGE_SPEC_VALUES,
  reactionForPair,
} from "../data/elementalMage";
import type { MageElement, MageReactionId } from "../data/elementalMage";
import type { DamageTypeId } from "../data/damageTypes";
import { mageElementDamageBase, mageReactionRawDamage,
  mageChainDamage, mageBurnDamage, mageReactionStats } from "./DamageMath";
import {
  fireLayers,
  frostLayers,
  isFrozen,
  isFrostLocked,
  isParalyzed,
  isShocked,
  reactionDamageMultiplier,
} from "./ElementMath";
import {
  hasMageCard,
  hasMageUpgrade,
  mageStatusDurationBonus,
  mageReactionDamageMul,
} from "./MageProgressionSystem";
import type { GameCore } from "./GameCore";
import type { Enemy, Point } from "./types";

/** 独立命中与传播逐目标检查。已经生效的同击附着不再经过这道门。 */
export function canReceiveElement(core: GameCore, e: Enemy): boolean {
  return canHitEnemy(core, e);
}

/**
 * 元素法师 v2 的状态与六反应结算。
 *
 * 施法系统只负责「本体法阵命中」并传入当前元素与元素伤害基准；本模块：
 * 1. 按命中前快照判定**一条**配对反应（每怪每发一次）；
 * 2. 结算反应、再施加本发元素状态；
 * 3. 雷元素命中时判定闪电链。
 *
 * 三条硬约束：
 * - 本体、棱镜和分影调用 `applyElementalBodyHit`；链/反应派生伤害只施加状态或纯伤害，
 *   不递归触发新反应。
 * - 觉醒前按套装与已领悟反应判断，觉醒后优先专精。目标带匹配附着即可触发，
 *   层数只决定强度，不再作为冻结/叠满门槛。
 * - DoT 经独立入口结算，不触发直击被动和飘字。
 */

interface StatusSnapshot {
  burn: number;
  frost: number;
  frozen: boolean;
  frostLock: boolean;
  shock: boolean;
}

function snapshot(e: Enemy): StatusSnapshot {
  return {
    burn: fireLayers(e),
    frost: frostLayers(e),
    frozen: isFrozen(e),
    frostLock: isFrostLocked(e),
    shock: isShocked(e),
  };
}

/** 目标是否带有冰附着：凝冰层数、冻结或霜牢都算。 */
function hasFrostAttachment(e: Enemy): boolean {
  return frostLayers(e) > 0 || isFrozen(e) || isFrostLocked(e);
}

function snapshotHasFrostAttachment(s: StatusSnapshot): boolean {
  return s.frost > 0 || s.frozen || s.frostLock;
}

/** 大法师六反应固定优先级：专精优先，其次按此顺序取第一条可成立反应。 */
const GRANDMASTER_REACTION_ORDER: readonly MageReactionId[] = [
  "quench",
  "melt",
  "overload",
  "blaze",
  "superconduct",
  "frostbind",
];

function reactionRequirementMet(
  id: MageReactionId,
  snap: StatusSnapshot,
): boolean {
  switch (id) {
    case "quench":
    case "overload":
      return snap.burn > 0;
    case "melt":
    case "superconduct":
      return snapshotHasFrostAttachment(snap);
    case "blaze":
    case "frostbind":
      return snap.shock;
  }
}

/**
 * 当前元素可触发的唯一反应。
 *
 * 普通元素使按 A/B 套装从已领悟列表里取；大法师解除套装限制，
 * 按固定优先级从六反应中取第一条满足目标附着的反应。
 */
function learnedReaction(
  core: GameCore,
  element: MageElement,
  snap: StatusSnapshot,
): MageReactionId | null {
  if (core.mageMainElement) {
    const candidates = GRANDMASTER_REACTION_ORDER.filter(
      (id) =>
        MAGE_REACTIONS[id].to === element && reactionRequirementMet(id, snap),
    );
    if (!candidates.length) return null;
    return (
      candidates.find((id) =>
        hasMageUpgrade(core, MAGE_SPECIALIZATIONS[id].id),
      ) ?? candidates[0]
    );
  }
  if (!core.mageSuit) return null;
  for (const id of core.mageReactionIds) {
    const def = MAGE_REACTIONS[id];
    if (def.to === element && def.suit === core.mageSuit && reactionRequirementMet(id, snap)) return id;
  }
  return null;
}

/**
 * 法阵直伤结算前查询：目标是否满足一条已领悟反应。
 *
 * 供 MageSystem 在致命直伤时为反应留血，具体上限见 reactionLethalCap。
 * v176 起超导/霜缚也有反应伤害，因此六反应统一享受这个保护。
 */
export function mageReactionAvailableForHit(
  core: GameCore,
  e: Enemy,
  element: MageElement,
  reactionBudget?: ReadonlySet<Enemy>,
): boolean {
  return !!reactionForHit(core, e, element, reactionBudget);
}

/** 留血和实际消耗使用同一入口。两次查询之间可能发生首领转阶段。 */
function reactionForHit(
  core: GameCore,
  e: Enemy,
  element: MageElement,
  budget?: ReadonlySet<Enemy>,
) {
  if (!canReceiveElement(core, e) || budget?.has(e)) return null;
  const snap = snapshot(e);
  const id = learnedReaction(core, element, snap);
  return id ? { id, snap } : null;
}

/** 反应伤害：单独记入 reaction 分项，吃脆化/卡牌增伤；不吃暴击/连锁。 */
function reactionDamage(
  core: GameCore,
  e: Enemy,
  base: number,
  element: MageElement,
  mul: number,
  noLifesteal = false,
  secondary: MageElement,
  consumedLayers = 1,
  origin: Readonly<Point> = { x: e.x, y: e.y },
): boolean {
  const stats = mageReactionStats(
    getPlayerCombatStats(core.player),
    core.mageCastsInPhase === 0 && hasMageCard(core, MAGE_BUILD.rotation.name),
    consumedLayers >= MAGE_BUILD.charge.layers && hasMageCard(core, MAGE_BUILD.charge.name),
  );
  // 两系增伤交给同一分量加算，只用触发系判断抗性。
  const amount = mageReactionRawDamage(
    base,
    mul,
    reactionDamageMultiplier(e),
    mageReactionDamageMul(core),
  );
  if (amount <= 0) return false;
  const reactionId = reactionForPair(secondary, element) ?? undefined;
  const hit = core.hurtEnemy(e, amount, 0, 0, {
    origin,
    noCrit: true,
    noChain: true,
    reactionId: reactionId ?? undefined,
    src: "reaction",
    ...withDamageType(PA.mageReaction, element),
    pairedType: secondary,
    attackerStats: stats,
    noLifesteal,
  });
  if (hit && reactionId)
    core.mageDmgBy.reaction[reactionId] += hit.effectiveHpLoss;
  return !!hit;
}

/** 反应粒子 + 名称飘字「名称（元素→元素）」；固定角度，不消耗随机数。 */
function spawnReactionFx(
  core: GameCore,
  e: Enemy,
  id: MageReactionId,
): void {
  const def = MAGE_REACTIONS[id];
  const colors =
    id === "quench"
      ? ["#e8f7ff", "#9fe1ff", "#57e6ff"]
      : id === "melt"
        ? ["#e8f7ff", "#ffffff", "#9fe1ff"]
        : id === "overload" || id === "blaze"
          ? ["#ff9a3d", "#ff5b5b", "#ffd24a"]
          : id === "superconduct"
            ? ["#d9a6ff", "#c07bff", "#57e6ff"]
            : ["#57e6ff", "#9fe1ff", "#e8f7ff"];
  core.mageVisualEvents.push({
    kind: "burst",
    at: core.time,
    element: def.to,
    x: e.x,
    y: e.y,
    radius: id === "overload" || id === "blaze" ? 34 : 18,
  });
  const count = id === "overload" || id === "blaze" ? 10 : 8;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const speed = id === "overload" || id === "blaze" ? 56 + (i % 3) * 10 : 34 + (i % 3) * 7;
    core.parts.push({
      x: e.x,
      y: e.y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: id === "overload" || id === "blaze" ? 0.32 : 0.26,
      c: colors[i % colors.length],
    });
  }
  if (id === "overload" || id === "blaze") {
    core.shake = Math.min(core.shake + 3, 8);
    core.audio.beep(90, 0.18, "sawtooth", 0.06, -40);
  } else if (id === "melt") {
    core.shake = Math.min(core.shake + 1.5, 5);
    core.audio.beep(1040, 0.1, "sine", 0.05, 320);
  } else if (id === "quench") {
    core.shake = Math.min(core.shake + 1.5, 5);
    core.audio.beep(880, 0.1, "sine", 0.05, 300);
  } else if (id === "frostbind") {
    core.shake = Math.min(core.shake + 1, 4);
    core.audio.beep(660, 0.12, "triangle", 0.05, 240);
  } else {
    core.shake = Math.min(core.shake + 1, 4);
    core.audio.beep(1200, 0.1, "sawtooth", 0.05, -600);
  }
  // 只显示反应名「急淬」等两字；元素方向只保留在升级领悟提示与卡面/图鉴。
  const text = core.addText(
    e.x,
    e.y - e.r - 12,
    def.name,
    def.color,
  );
  text.reactionName = true;
  text.reactionId = id;
  text.life = 0.9;
  text.vy = -16;
}

/** 施加灼烧：每层独立计时，最多 3 层。 */
export function applyBurn(core: GameCore, e: Enemy, durationMul = 1): void {
  const arr = e.elemFire ?? (e.elemFire = []);
  if (arr.length >= ELEMENTAL_MAGE.burn.stackCap) return;
  e.elemLastAura = "fire";
  arr.push(
    (ELEMENTAL_MAGE.burn.duration + mageStatusDurationBonus(core)) *
      durationMul,
  );
  if (e.elemFireTickT === undefined)
    e.elemFireTickT = ELEMENTAL_MAGE.burn.tick;
}

function freeze(e: Enemy, durationMul = 1): void {
  e.elemFrozenT =
    ELEMENTAL_MAGE.frost.freezeDuration * durationMul;
}

/**
 * 施加凝冰。冻结/霜牢期间不能叠新凝冰。
 *
 * - 1 层：持续 3 秒；2 层刷新为 6 秒；3 层冻结 1.5 秒并保留层数。
 * - `suppressFreeze`：霜缚用——满 3 层也不进入冻结，交给霜牢压制。
 */
export function applyFrost(
  core: GameCore,
  e: Enemy,
  stacks = 1,
  suppressFreeze = false,
  durationMul = 1,
  action?: StaggerAction,
): void {
  if (isFrozen(e) || isFrostLocked(e) || frostLayers(e) >= ELEMENTAL_MAGE.frost.stackCap) return;
  e.elemLastAura = "frost";
  const arr = e.elemFrost ?? (e.elemFrost = []);
  const cap = ELEMENTAL_MAGE.frost.stackCap;
  const bonus = mageStatusDurationBonus(core);
  for (let i = 0; i < stacks && arr.length < cap; i++) {
    arr.push((ELEMENTAL_MAGE.frost.duration1 + bonus) * durationMul);
    if (arr.length === 2) {
      for (let j = 0; j < arr.length; j++)
        arr[j] = (ELEMENTAL_MAGE.frost.duration2 + bonus) * durationMul;
    }
    if (arr.length >= cap) {
      // Boss 免疫冻结；保留满层凝冰，由减速承担冰系收益。
      if (!suppressFreeze) {
        if (e.boss) compensateBossControl(core, e, action);
        else freeze(e, durationMul);
      }
      break;
    }
  }
}

/** 施加雷印与麻痹；麻痹已存在时不刷新、不覆盖。 */
export function applyLightningStatus(
  core: GameCore,
  e: Enemy,
  durationMul = 1,
): void {
  e.elemLastAura = "lightning";
  e.elemShockT = ELEMENTAL_MAGE.shock.duration * durationMul;
  // Boss 免疫麻痹；雷印仍可挂上，供裂焰/超载判定。
  if (!isParalyzed(e) && !e.boss)
    e.elemParaT =
      (ELEMENTAL_MAGE.paralyze.duration + mageStatusDurationBonus(core)) *
      durationMul;
}

/** 施加霜牢：初始 2 秒；已在霜牢中则至少刷新到 2 秒。Boss 免疫控制。 */
function applyFrostLock(core: GameCore, e: Enemy, action?: StaggerAction): void {
  if (e.boss) return compensateBossControl(core, e, action);
  const base = ELEMENTAL_MAGE.frostLock.duration;
  if (isFrostLocked(e)) {
    e.elemFrostLockT = Math.max(e.elemFrostLockT ?? 0, base);
    e.elemFrostLockTotal = Math.max(e.elemFrostLockTotal ?? base, base);
    return;
  }
  e.elemFrostLockT = base;
  e.elemFrostLockTotal = base;
  e.elemFrostLockExtendAt = -1e9;
}

/** 退出冻结并清空凝冰（融化/超导/霜缚转霜牢时用）。 */
function clearFrost(e: Enemy, keepStacks = false): void {
  if (e.elemFrozenT !== undefined) delete e.elemFrozenT;
  if (!keepStacks && e.elemFrost) delete e.elemFrost;
}

/** 自然结束时保留原有凝冰，主动融化由调用方先清层。 */
function clearFrostLock(e: Enemy): void {
  if (e.elemFrostLockT !== undefined) delete e.elemFrostLockT;
  if (e.elemFrostLockTotal !== undefined) delete e.elemFrostLockTotal;
  if (e.elemFrostLockExtendAt !== undefined) delete e.elemFrostLockExtendAt;
}

function shatterFrostLock(core: GameCore, e: Enemy): void {
  if (!hasMageUpgrade(core, MAGE_SPECIALIZATIONS.frostbind.id)) return;
  const cfg = MAGE_SPEC_VALUES.frostbind;
  const applyShatterFrost = (o: Enemy) => {
    if (!canReceiveElement(core, o)) return;
    applyFrost(core, o, cfg.stacks);
  };
  if (!e.dead) applyShatterFrost(e);
  const near = core.enemies
    .filter(
      (o) =>
        o !== e &&
        canReceiveElement(core, o) &&
        Math.hypot(o.x - e.x, o.y - e.y) <= cfg.radius,
    )
    .sort(
      (a, b) =>
        Math.hypot(a.x - e.x, a.y - e.y) -
        Math.hypot(b.x - e.x, b.y - e.y),
    )
    .slice(0, cfg.targets);
  for (const o of near) applyShatterFrost(o);
}

/** 闪电链：只施加雷印/麻痹，不触发反应、不递归。 */
function triggerChain(
  core: GameCore,
  origin: Enemy,
  base: number,
  jumps: number,
  guaranteed: boolean,
  damageBonus = 0,
): void {
  if (!guaranteed && Math.random() >= ELEMENTAL_MAGE.chain.chance) return;
  const near = core.enemies
    .filter(
      (o) =>
        o !== origin &&
        canTargetEnemy(core, o) &&
        Math.hypot(o.x - origin.x, o.y - origin.y) <
          ELEMENTAL_MAGE.chain.range,
    )
    .sort(
      (a, b) =>
        Math.hypot(a.x - origin.x, a.y - origin.y) -
        Math.hypot(b.x - origin.x, b.y - origin.y),
    )
    .slice(0, jumps);
  let px = origin.x;
  let py = origin.y;
  for (const o of near) {
    const incoming = { x: px, y: py };
    core.bolts.push({ x1: px, y1: py, x2: o.x, y2: o.y, life: 0.15 });
    px = o.x;
    py = o.y;
    const hit = core.hurtEnemy(
      o,
      mageChainDamage(base, 1 + damageBonus),
      0,
      0,
      {
        noCrit: true,
        noChain: true,
        src: "chain",
        origin: incoming,
        ...PA.mageChain,
      },
    );
    if (!hit || o.dead) continue;
    applyLightningStatus(core, o);
  }
}

interface ReactionResult {
  /** 本发是否实际触发了一条反应（用于每怪每发一次预算）。 */
  triggered: boolean;
  /** 本发元素状态已由反应处理，跳过普通施加。 */
  skipStatus: boolean;
  /** 本发闪电链必定触发（超导）。 */
  forceChain: boolean;
  chainJumps: number;
}

/**
 * 按命中前快照结算一条配对反应。
 *
 * 返回的 skipStatus/forceChain 交给调用方决定后续状态与闪电链。
 */
function resolveReaction(
  core: GameCore,
  e: Enemy,
  element: MageElement,
  base: number,
  { id, snap }: { id: MageReactionId; snap: StatusSnapshot },
  noLifesteal: boolean,
  action?: StaggerAction,
): ReactionResult {
  const result: ReactionResult = {
    triggered: false,
    skipStatus: false,
    forceChain: false,
    chainJumps: ELEMENTAL_MAGE.chain.jumps,
  };
  const partner = MAGE_REACTIONS[id].from;

  switch (id) {
    case "quench": {
      const spec = hasMageUpgrade(core, MAGE_SPECIALIZATIONS.quench.id);
      const cfg = MAGE_SPEC_VALUES.quench;
      const layers = snap.burn;
      if (e.elemFire) delete e.elemFire;
      if (e.elemFireTickT !== undefined) delete e.elemFireTickT;
      e.elemBrittleT =
        ELEMENTAL_MAGE.brittle.duration + (spec ? cfg.brittleBonus : 0);
      reactionDamage(
        core,
        e,
        base,
        element,
        ELEMENTAL_MAGE.reaction.quenchPerBurn * layers,
        noLifesteal,
        partner,
        layers,
      );
      spawnReactionFx(core, e, id);
      if (!e.dead) {
        applyFrost(core, e, ELEMENTAL_MAGE.reaction.carryOverStacks);
        if (spec) {
          const near = core.enemies
            .filter(
              (o) =>
                o !== e &&
                canReceiveElement(core, o) &&
                Math.hypot(o.x - e.x, o.y - e.y) <= cfg.spreadRadius,
            )
            .sort(
              (a, b) =>
                Math.hypot(a.x - e.x, a.y - e.y) -
                Math.hypot(b.x - e.x, b.y - e.y),
            )
            .slice(0, cfg.spreadTargets);
          for (const o of near) applyFrost(core, o, cfg.spreadStacks);
        }
      }
      result.triggered = true;
      result.skipStatus = true;
      return result;
    }
    case "melt": {
      const spec = hasMageUpgrade(core, MAGE_SPECIALIZATIONS.melt.id);
      const cfg = MAGE_SPEC_VALUES.melt;
      const layers = Math.max(1, snap.frost);
      const wasControlled = snap.frozen || snap.frostLock;
      const controlledMul =
        spec && wasControlled ? 1 + cfg.controlledBonus : 1;
      clearFrost(e);
      clearFrostLock(e);
      if (snap.frostLock) shatterFrostLock(core, e);
      reactionDamage(
        core,
        e,
        base,
        element,
        ELEMENTAL_MAGE.reaction.meltPerFrost * layers * controlledMul,
        noLifesteal,
        partner,
        layers,
      );
      spawnReactionFx(core, e, id);
      if (!e.dead) {
        applyBurn(core, e, ELEMENTAL_MAGE.reaction.carryOverStacks);
        if (spec) applyBurn(core, e, cfg.extraBurn);
        if (spec && wasControlled) {
          if (snap.frozen) {
            e.elemFrozenT = Math.max(e.elemFrozenT ?? 0, cfg.controlExtend);
          } else {
            e.elemFrostLockT = Math.max(
              e.elemFrostLockT ?? 0,
              cfg.controlExtend,
            );
            e.elemFrostLockTotal = Math.max(
              e.elemFrostLockTotal ?? 0,
              cfg.controlExtend,
            );
            e.elemFrostLockExtendAt = -1e9;
          }
        }
      }
      result.triggered = true;
      result.skipStatus = true;
      return result;
    }
    case "overload": {
      const spec = hasMageUpgrade(core, MAGE_SPECIALIZATIONS.overload.id);
      const cfg = MAGE_SPEC_VALUES.overload;
      const layers = snap.burn;
      if (e.elemFire) delete e.elemFire;
      if (e.elemFireTickT !== undefined) delete e.elemFireTickT;
      reactionDamage(
        core,
        e,
        base,
        element,
        ELEMENTAL_MAGE.reaction.overloadPerBurn * layers,
        noLifesteal,
        partner,
        layers,
      );
      // 超载本身会由后续普通施加获得雷印/麻痹；专精额外补击杀传播。
      if (spec && e.dead) {
        const near = core.enemies
          .filter(
            (o) =>
              o !== e &&
              canReceiveElement(core, o) &&
              Math.hypot(o.x - e.x, o.y - e.y) <= cfg.deathSpreadRadius,
          )
          .sort(
            (a, b) =>
              Math.hypot(a.x - e.x, a.y - e.y) -
              Math.hypot(b.x - e.x, b.y - e.y),
          )
          .slice(0, cfg.deathSpreadTargets);
        for (const o of near) applyBurn(core, o, cfg.deathSpreadBurn);
      }
      spawnReactionFx(core, e, id);
      result.triggered = true;
      return result;
    }
    case "blaze": {
      // 主目标可能当场死亡，外溅仍从这次反应的发生点向外判盾。
      const origin = { x: e.x, y: e.y };
      if (e.elemShockT !== undefined) delete e.elemShockT;
      reactionDamage(
        core,
        e,
        base,
        element,
        ELEMENTAL_MAGE.reaction.blazeMain,
        noLifesteal,
        partner,
        1,
        origin,
      );
      if (!e.dead) applyBurn(core, e, ELEMENTAL_MAGE.reaction.carryOverStacks);
      const spec = hasMageUpgrade(core, MAGE_SPECIALIZATIONS.blaze.id);
      const cfg = MAGE_SPEC_VALUES.blaze;
      const splashRadius =
        ELEMENTAL_MAGE.reaction.blazeSplashRadius *
        (spec ? cfg.radiusMul : 1);
      const splashCount =
        ELEMENTAL_MAGE.reaction.blazeSplashCount +
        (spec ? cfg.extraTargets : 0);
      const splash = core.enemies
        .filter(
          (o) =>
            o !== e &&
            canReceiveElement(core, o) &&
            Math.hypot(o.x - origin.x, o.y - origin.y) <= splashRadius,
        )
        .sort((a, b) => {
          const sa = isShocked(a) ? 0 : 1;
          const sb = isShocked(b) ? 0 : 1;
          if (sa !== sb) return sa - sb;
          return (
            Math.hypot(a.x - origin.x, a.y - origin.y) -
            Math.hypot(b.x - origin.x, b.y - origin.y)
          );
        })
        .slice(0, splashCount);
      for (const o of splash) {
        core.mageVisualEvents.push({
          kind: "burst",
          at: core.time,
          element: "fire",
          x: o.x,
          y: o.y,
          radius: 18,
        });
        const hit = reactionDamage(
          core,
          o,
          base,
          element,
          ELEMENTAL_MAGE.reaction.blazeSplash,
          noLifesteal,
          partner,
          1,
          origin,
        );
        if (spec && hit && !o.dead)
          applyBurn(core, o, cfg.burnStacks);
      }
      spawnReactionFx(core, e, id);
      result.triggered = true;
      result.skipStatus = true;
      return result;
    }
    case "superconduct": {
      const layers = Math.max(1, snap.frost);
      clearFrost(e);
      reactionDamage(
        core,
        e,
        base,
        element,
        ELEMENTAL_MAGE.reaction.superconductPerFrost * layers,
        noLifesteal,
        partner,
        layers,
      );
      result.triggered = true;
      result.forceChain = true;
      result.chainJumps = ELEMENTAL_MAGE.chain.superconductJumps;
      spawnReactionFx(core, e, id);
      return result;
    }
    case "frostbind": {
      if (e.elemShockT !== undefined) delete e.elemShockT;
      reactionDamage(
        core,
        e,
        base,
        element,
        ELEMENTAL_MAGE.reaction.frostbindPerShock,
        noLifesteal,
        partner,
      );
      if (!e.dead) {
        if (snap.frozen) {
          // 已冻结：解除冻结，保留 3 层凝冰，转为霜牢。
          clearFrost(e, true);
        } else if (!snap.frostLock) {
          // 本次冰击的 1 层凝冰保留；本会冻结时由霜牢压制。
          applyFrost(core, e, ELEMENTAL_MAGE.reaction.carryOverStacks, true);
        }
        applyFrostLock(core, e, action);
      }
      spawnReactionFx(core, e, id);
      result.triggered = true;
      result.skipStatus = true;
      return result;
    }
  }
}

export interface ElementalHitOptions {
  stagger?: StaggerAction;
  /** 本体、棱镜直击已通过受击检查。本击跨过血线仍可附着，独立反应要重判。 */
  directHitAccepted?: boolean;
  /** 同一次施法内共享的反应预算：棱镜折射与本体不重复触发同一怪物。 */
  reactionBudget?: Set<Enemy>;
  /** 棱镜折射不触发闪电链；本体默认允许。 */
  allowChain?: boolean;
  /** 显式传 false 时只施加状态，不触发配对反应。 */
  allowReaction?: boolean;
  /** 棱镜/残影不吸血。 */
  noLifesteal?: boolean;
  /** 残影施加的元素状态持续时间倍率（0.6 = 60%）。 */
  statusDurationMul?: number;
  /** 残影反应伤害倍率（0.6/0.8）；只缩放反应，不缩放附着。 */
  reactionDamageScale?: number;
}

/**
 * 本体法阵/棱镜/残影命中一个敌人：反应 → 元素状态 → 闪电链。
 *
 * 直伤由调用方先行结算；反应判定使用命中前快照（直伤不改变状态）。
 *
 * @returns 本发是否触发了一条配对反应（用于每怪每发预算）。
 */
export function applyElementalBodyHit(
  core: GameCore,
  e: Enemy,
  element: MageElement,
  base: number,
  opts: ElementalHitOptions = {},
): boolean {
  if (e.dead || e.hp <= 0) return false;
  if (!opts.directHitAccepted && !canReceiveElement(core, e)) return false;
  const reaction = opts.allowReaction === false ? null : reactionForHit(core, e, element, opts.reactionBudget);
  const reactionBase = base * (opts.reactionDamageScale ?? 1);
  const result = reaction
    ? resolveReaction(core, e, element, reactionBase, reaction, opts.noLifesteal ?? false, opts.stagger)
    : {
        triggered: false,
        skipStatus: false,
        forceChain: false,
        chainJumps: ELEMENTAL_MAGE.chain.jumps,
      };
  if (result.triggered) opts.reactionBudget?.add(e);
  if (!e.dead && !result.skipStatus) {
    const durationMul = opts.statusDurationMul ?? 1;
    if (element === "fire") applyBurn(core, e, durationMul);
    else if (element === "frost") applyFrost(core, e, 1, false, durationMul, opts.stagger);
    else applyLightningStatus(core, e, durationMul);
  }

  // 超导的反应伤害可能击杀主目标；它的必定链仍要触发，链只取附近存活目标。
  if (
    opts.allowChain !== false &&
    element === "lightning" &&
    (result.forceChain || !e.dead)
  ) {
    const chainResonance =
      result.forceChain &&
      hasMageUpgrade(core, MAGE_SPECIALIZATIONS.superconduct.id);
    const chainCfg = MAGE_SPEC_VALUES.superconduct;
    triggerChain(
      core,
      e,
      base,
      result.chainJumps +
        (chainResonance ? chainCfg.extraJumps : 0),
      result.forceChain,
      chainResonance ? chainCfg.damageBonus : 0,
    );
  }
  return result.triggered;
}

/** 最近一次施加且仍存在的附着；死亡传播用。 */
function dominantMageAura(e: Enemy): MageElement | null {
  const last = e.elemLastAura;
  if (last === "fire" && fireLayers(e) > 0) return "fire";
  if (last === "frost" && hasFrostAttachment(e)) return "frost";
  if (last === "lightning" && isShocked(e)) return "lightning";
  if (hasFrostAttachment(e)) return "frost";
  if (fireLayers(e) > 0) return "fire";
  if (isShocked(e)) return "lightning";
  return null;
}

/**
 * v176 死亡传播：带元素附着的敌人死亡时，把最近附着以 1 层传播给
 * 90px 内最多 2 个敌人。只施加状态，不触发反应、不递归。
 */
export function spreadMageAuraOnDeath(core: GameCore, e: Enemy, candidates: readonly Enemy[] = core.enemies): void {
  if (core.prof !== "mage" || core.mageWeapon === "domain") return;
  const aura = dominantMageAura(e);
  if (!aura) return;
  const targets = candidates
    .filter(
      (o) =>
        o !== e &&
        canReceiveElement(core, o) &&
        Math.hypot(o.x - e.x, o.y - e.y) <= ELEMENTAL_MAGE.death.spreadRadius,
    )
    .sort(
      (a, b) =>
        Math.hypot(a.x - e.x, a.y - e.y) -
        Math.hypot(b.x - e.x, b.y - e.y),
    )
    .slice(0, ELEMENTAL_MAGE.death.spreadTargets);
  for (const o of targets) {
    if (aura === "fire") {
      if (fireLayers(o) >= ELEMENTAL_MAGE.burn.stackCap) continue;
      applyBurn(core, o, ELEMENTAL_MAGE.death.spreadStacks);
    } else if (aura === "frost") {
      if (
        isFrozen(o) ||
        isFrostLocked(o) ||
        frostLayers(o) >= ELEMENTAL_MAGE.frost.stackCap
      )
        continue;
      applyFrost(core, o, ELEMENTAL_MAGE.death.spreadStacks);
    } else {
      applyLightningStatus(core, o);
    }
  }
}

/** 破法：元素抗性穿透（只削正抗性，不放大弱点）。 */
export function mageSpellPen(core: GameCore): number {
  return hasMageCard(core, MAGE_BUILD.pierce.name)
    ? MAGE_BUILD.pierce.resistancePen
    : 0;
}

/**
 * 通用 DoT 结算：preserve-float、不暴击、不产生飘字。
 *
 * 灼烧每 0.5 秒调用一次，复用无命中触发的公共 DoT 应用入口。
 */
export function applyDotDamage(
  core: GameCore,
  e: Enemy,
  rawAmount: number | readonly EnemyDotPortion[],
  type: DamageTypeId,
  profile: typeof PA.mageBurn | typeof PA.mageGround = PA.mageBurn,
  deferredDeaths?: Enemy[],
): void {
  const hit = applyEnemyDotDamage(core, e, rawAmount, {
    ...withDamageType(profile, type),
    src: "element",
    resistancePen: mageSpellPen(core),
  });
  if (!hit.lethal || e.dead) return;
  if (deferredDeaths) deferredDeaths.push(e);
  else core.killEnemy(e);
}

// 60 Hz 累减后，整秒边界可能留有极小正数。
const TIMER_EPSILON = 1e-8;

/** 写回各层的剩余时间，原地移除到期层。 */
function advanceLayers(layers: number[], dt: number): void {
  let kept = 0;
  for (const duration of layers) {
    const remaining = duration - dt;
    if (remaining > TIMER_EPSILON) layers[kept++] = remaining;
  }
  layers.length = kept;
}

/** 推进元素状态（每帧）。 */
export function updateMageElements(this: GameCore, dt: number): void {
  if (this.prof === "mage" && this.mageWeapon === "domain") return;
  const burnBase = mageElementDamageBase(this.player.damage);
  const burnDeaths: Enemy[] = [];
  const expiredLocks: Enemy[] = [];
  for (let i = 0, count = this.enemies.length; i < count; i++) {
    const e = this.enemies[i];
    if (e.dead) continue;

    // 首领转场时，附着、脆化和跳伤一起暂停。独立法阵按施法重新判断。
    if (bossInvulnerable(this, e)) continue;
    let activeDt = dt;

    // 共用跳伤节拍。恰好在跳点到期的层参与最后一跳，提前到期的层不参与。
    if (e.elemFire?.length) {
      const interval = ELEMENTAL_MAGE.burn.tick;
      let tickAt = e.elemFireTickT ?? interval;
      while (tickAt <= dt + TIMER_EPSILON) {
        let layers = 0;
        for (const duration of e.elemFire) {
          if (duration + TIMER_EPSILON >= tickAt) layers++;
        }
        if (!layers) break;
        applyDotDamage(this, e, mageBurnDamage(burnBase, layers), "fire", PA.mageBurn, burnDeaths);
        if (e.hp <= 0) break;
        // 这跳刚好越过血线，保留跳点之后的剩余时间，恢复时从完整间隔开始。
        if (bossInvulnerable(this, e)) {
          activeDt = Math.min(dt, tickAt);
          tickAt += interval;
          break;
        }
        tickAt += interval;
      }
      if (e.hp <= 0) continue;
      advanceLayers(e.elemFire, activeDt);
      if (e.elemFire.length === 0) {
        delete e.elemFire;
        delete e.elemFireTickT;
      } else {
        e.elemFireTickT = tickAt - activeDt;
      }
    }

    // 先扣除本步仍被控制的时间，解除控制的最后一帧也不偷扣凝冰。
    if (e.elemFrost?.length) {
      const activeTime = activeDt - Math.max(e.elemFrozenT ?? 0, e.elemFrostLockT ?? 0);
      if (activeTime > TIMER_EPSILON) advanceLayers(e.elemFrost, activeTime);
      if (!e.elemFrost.length) delete e.elemFrost;
    }
    if (e.elemFrozenT !== undefined) {
      e.elemFrozenT -= activeDt;
      if (e.elemFrozenT <= TIMER_EPSILON) delete e.elemFrozenT;
    }
    if (e.elemFrostLockT !== undefined) {
      e.elemFrostLockT -= activeDt;
      if (e.elemFrostLockT <= TIMER_EPSILON) {
        clearFrostLock(e);
        expiredLocks.push(e);
      }
    }

    if (e.elemParaT !== undefined) {
      e.elemParaT = Math.max(0, e.elemParaT - activeDt);
      if (e.elemParaT <= TIMER_EPSILON) delete e.elemParaT;
    }
    if (e.elemShockT !== undefined) {
      e.elemShockT = Math.max(0, e.elemShockT - activeDt);
      if (e.elemShockT <= TIMER_EPSILON) delete e.elemShockT;
    }
    if (e.elemBrittleT !== undefined) {
      e.elemBrittleT = Math.max(0, e.elemBrittleT - activeDt);
      if (e.elemBrittleT <= TIMER_EPSILON) delete e.elemBrittleT;
    }
  }
  // 同步到期的霜牢先全部解除，再向存活目标传播。新层从下一步起计时。
  for (const e of expiredLocks) shatterFrostLock(this, e);
  // 固定分裂前的幸存名单，同批死亡不占传播名额，新生子体也不补领。
  if (burnDeaths.length) {
    const survivors = this.enemies.filter(e => canReceiveElement(this, e));
    for (const e of burnDeaths) this.killEnemy(e, false, false, survivors);
  }
}
