import { KATANA_CORES, SHADOW_ADVANCED, SHADOW_ULTIMATES, SPEED_ADVANCED, SPEED_ULTIMATES } from "../data/talents/warrior";
import { katanaPickLevel } from "../data/katanaGrowth";
import { katanaDraft } from "../data/katanaDraft";
import { hasKatanaShadow, isKatanaRun, isKatanaArt, KATANA_BRANCHING_ENABLED, shadowChoiceNames } from "../data/katanaRework";
import { TALENT_FALLBACK_POINTS, hash01 } from "../data/constants";
import { DOMAIN_TALENT_AUDIO } from '../data/domainAudio';
import { statBase } from "../data/stats";
import { LIGHTNING_FLASH, RAMP, UPGRADES, talentMatchesBuild } from "../data/talents";
import type { GameCore } from "./GameCore";
import { chooseMageElement, mageElementPickSlots } from "./MageProgressionSystem";
import { applyOnAcquireEffect } from "./OnAcquireEffects";
import { showReward } from "./ProgressNotices";
import {
  captureRuntimeState,
  effectiveCaps,
  reconcileRuntimeToCaps,
  restoreRuntimeState,
} from "./RuntimeStateProtection";
import { attributeStatSources } from "./AttributeSources";
import { applyTalentStatProjection } from "./TalentStatSources";
import {
  canTakeRouteCard, findTalentRoute, isLegacyOffer, learnedFinals, nextRouteStep, progressingRoutes,
  TALENT_FINAL_LIMIT, talentSlotKey,
} from "./TalentRoutes";
import type { Talent } from "./types";
export function tierWeights(this: GameCore) {
  // S2：按**波次**分档（v40 按 player.lvl）。见 data/talents/common.ts 的 RAMP 注释。
  let w = RAMP[0].w;
  for (const r of RAMP) if (this.waveN >= r.min) w = r.w;
  return w;
}

export function pickTier(this: GameCore, w: number[]) {
  let s = Math.random() * (w[0] + w[1] + w[2] + w[3]);
  for (let i = 0; i < 4; i++) {
    if (s < w[i]) return i;
    s -= w[i];
  }
  return 0;
}

export function availTalents(this: GameCore, t: number) {
  return UPGRADES.filter((u) => this.canOffer(u) && u.t === t);
}

export function canOffer(this: GameCore, u: Talent) {
  return canTakeRouteCard(this.talentRoute, this.player.picks, u.n) && meetsRequirements.call(this, u);
}

function meetsRequirements(this: GameCore, u: Talent, original = false) {
  // 阶段 0 隔离整个太刀旧池，含战士共享卡。大剑仍走原有判定。
  if (isKatanaRun(this)) return false;
  // retired / hidden：v165 已删除旧表与退役卡，保留判定防御异常数据。
  if (u.hidden || u.retired) return false;
  if ((this.player.upCounts[u.n] || 0) >= u.max) return false;
  // 旧原格可能在 v199 加入闪避门槛前抽到。仅重验持久前置，不倒套新抽条件。
  if (!original && u.req && !u.req(this.player)) return false;
  if (!talentMatchesBuild(u, this)) return false;
  if (
    u.mageRequiresReaction &&
    (this.prof !== "mage" ||
      !this.mageReactionIds.includes(u.mageRequiresReaction))
  )
    return false;
  if (
    u.mageMinElements &&
    (this.prof !== "mage" ||
      this.mageElements.length < u.mageMinElements)
  )
    return false;
  if (u.requiresDomainUpgrade && (this.prof!=='mage' || this.mageWeapon!=='domain' || !this.domain.upgrades.includes(u.requiresDomainUpgrade))) return false;
  const picks = this.player.picks;
  // S2 链式依赖（混合式抽取）：未持有前置时 L2/L3 不进池。
  if (u.requires && !picks.includes(u.requires)) return false;
  if (u.chainAlternatives && !u.chainAlternatives.some(name => picks.includes(name))) return false;
  // S2 互斥：双向判定——本卡声明的排斥 + 别处声明排斥本卡的。
  // 双向是必须的：只在单侧写 excludes 会让「先抽到 B 后 A 仍可抽」漏网。
  if (u.excludes?.some((n) => picks.includes(n))) return false;
  if (
    picks.length > 0 &&
    UPGRADES.some((o) => o.excludes?.includes(u.n) && picks.includes(o.n))
  )
    return false;
  // S2 变体组（N 选 1）：同组已取过任意一张则本卡不进池。
  // 与 excludes 的差别是规模可变，且语义上不是「相互排斥」而是「同一格位的不同实现」。
  // S3 豁免：若玩家持有某张卡的 `variantBypass` 指向本组，则该组不再排他
  //（旧法师元素/双修已退役，通用逻辑保留给未来职业池）。
  if (
    u.variant &&
    !picks.some((n) => {
      const card = UPGRADES.find((o) => o.n === n);
      return card?.variantBypass === u.variant;
    }) &&
    UPGRADES.some((o) => o.variant === u.variant && picks.includes(o.n))
  )
    return false;
  return true;
}

export function recompute(this: GameCore) {
  const hpBefore = this.player.hp;
  // 保留运行状态，重建后按新的盾和冲刺容量夹紧。
  const capsBefore = effectiveCaps(this.player);
  const runtime = captureRuntimeState(this.player);
  Object.assign(this.player, statBase(this.prof, this.warriorStyle, this.mageWeapon));
  // Combat Foundation S3-B：statBase 不含可选战斗属性键，Object.assign 不会清除
  // 清除上一轮的可选属性键，防止重算叠加。
  for (const key of [
    "defense",
    "resistances",
    "globalDamageBonus",
    "typeDamageBonus",
    "formDamageBonus",
    "skillDamageBonus",
  ] as const)
    delete this.player[key];
  for (const n of this.player.picks) {
    const talent = UPGRADES.find((u) => u.n === n);
    if (!talent) throw new Error(`未知天赋: ${n}`);
    talent.f(this.player);
  }
  const attributes = attributeStatSources(this.attributePicks);
  applyTalentStatProjection(
    this.player,
    {
      potionMaxHpGrow: this.potionMaxHpGrow,
    },
    attributes.scalars,
    this.prof,
    this.warriorStyle,
    this.mageWeapon,
    attributes.keyed,
  );
  restoreRuntimeState(this.player, runtime);
  reconcileRuntimeToCaps(this.player, capsBefore, effectiveCaps(this.player));
  this.player.hp = Math.max(0, Math.min(hpBefore, this.player.maxhp));
}

/** 开局与旧存档保持单派处理。选项一律按队首等级计算，不取当前最终等级。 */
export function activeKatanaDraft(core: GameCore) {
  if (!KATANA_BRANCHING_ENABLED || !core.katanaRoute || !isKatanaRun(core) ||
      core.startTalentPending || core.pendingLevels <= 0 || core.bpMode !== "level") return;
  return katanaDraft(core.katanaXp, core.pendingLevels, core.player.picks, core.katanaRoute);
}

/** 按已跨过的等级倒推当前排队位置，避免同波连升让早期选择提前出现终极。 */
export function katanaChoices(core: GameCore): Talent[] {
  if (core.pendingLevels <= 0) return [];
  const draft = activeKatanaDraft(core);
  if (draft) return draft.cards;
  const owned = core.player.upCounts;
  if (hasKatanaShadow(core)) {
    const choices = shadowChoiceNames(core.katanaXp, core.pendingLevels, name => !!owned[name]);
    return [...SHADOW_ADVANCED, ...SHADOW_ULTIMATES].filter(card => choices.includes(card.n));
  }
  // 只有新局允许选残影。旧版核心补选仍只给雷光。
  if (!owned[LIGHTNING_FLASH.n]) return core.startTalentPending ? [...KATANA_CORES] : [LIGHTNING_FLASH];
  const level = katanaPickLevel(core.katanaXp, core.pendingLevels);
  if (level < 3) return [];
  const missing = SPEED_ADVANCED.filter(card => !owned[card.n]);
  if (missing.length) return missing;
  if (level < 11 || SPEED_ULTIMATES.some(card => owned[card.n])) return [];
  return SPEED_ULTIMATES;
}

export function learnTalent(this: GameCore, u: Talent) {
  if (u.warriorStyle === "katana" && !isKatanaRun(this)) return false;
  if (isKatanaRun(this) && (this.bpMode !== "level" || !katanaChoices(this).includes(u))) return false;
  if (!canTakeRouteCard(this.talentRoute, this.player.picks, u.n)) return false;
  if (!applyTalent.call(this, u)) return false;
  if (!isKatanaRun(this) && !this.talentRoute.round) {
    const { current } = syncPriority(this);
    if (!current || nextRouteStep(current, this.player.picks) !== this.talentRoute.guarantee)
      this.talentRoute.guarantee = null;
  }
  return true;
}

export function canDevEquipShadow(core: GameCore): boolean {
  return import.meta.env.DEV && hasKatanaShadow(core) && !core.tutorialMode &&
    (core.state === "play" || core.state === "pause" || core.state === "stats");
}

/** F2 仅允许残影局提前学习本流派的两张进阶，不改变等级或消耗波末次数。 */
export function devLearnShadowAdvance(core: GameCore, card: Talent): boolean {
  if (!canDevEquipShadow(core) || !SHADOW_ADVANCED.includes(card)) return false;
  if (!applyTalent.call(core, card)) return false;
  // 已打开的选卡面板不能保留刚学过的选项。空轮仍按原规则由玩家跳过。
  if (core.bpMode === "level") {
    core.slots = katanaChoices(core).map(u => ({ u, used: false }));
    if (core.wavePhase === "rest") core.saveRunCheckpoint();
    core.view.level();
  }
  return true;
}

function applyTalent(this: GameCore, u: Talent) {
  // max 校验保留；hidden 只影响卡池投放，不影响直接学习（测试/宝箱链路）
  if ((this.player.upCounts[u.n] || 0) >= u.max) return false;
  const lvBefore = this.player.upCounts[u.n] || 0;
  u.f(this.player);
  this.player.upCounts[u.n] = lvBefore + 1;
  this.player.picks.push(u.n);
  if (isKatanaArt(u.n)) this.learnedUltimate.equipLearned(u.n, this.player.picks);
  // S4-C C1/C2/C3-A：学习后同步已迁移卡的权威属性投影（幂等，只取决于 picks
  // 与实例持久来源；persistent 必传，理由同 recompute 处注释）
  // S1：同理必须带上属性来源，否则学一张卡就把属性加点抹掉
  const attributes = attributeStatSources(this.attributePicks);
  applyTalentStatProjection(
    this.player,
    {
      potionMaxHpGrow: this.potionMaxHpGrow,
    },
    attributes.scalars,
    this.prof,
    this.warriorStyle,
    this.mageWeapon,
    attributes.keyed,
  );
  applyOnAcquireEffect(u.n, this.player, lvBefore);
  if (u.n === "三段斩" && this.wavePhase === "rest") {
    // 原有格继续显示剩余时间，新增两格就绪。读档只恢复三个独立进度。
    this.warriorTriSlotRe = [Math.max(0, this.player.dashRe), 0, 0];
    this.player.dashCharges = 1;
    this.player.dashRe = 0;
  }
  if (this.prof==='mage' && this.mageWeapon==='domain') {
    const sound=DOMAIN_TALENT_AUDIO[u.n as keyof typeof DOMAIN_TALENT_AUDIO];
    if (sound) this.audio.domainSound(sound);
  }
  return true;
}
/** 同路线双终阶只占一格，并保留原表顺序和抽取权重。 */
function distinctOffers(core: GameCore, exclude: readonly string[] = []) {
  const taken = new Set(exclude.map(talentSlotKey));
  return UPGRADES.filter(u => {
    const key = talentSlotKey(u.n);
    if (taken.has(key) || !core.canOffer(u)) return false;
    taken.add(key);
    return true;
  });
}

/** 只读展开。旧组原格严格保留单张原名，即使两种旧终阶同时在场。 */
export function branchChoices(core: GameCore, index: number): Talent[] {
  const card = core.slots[index]?.u, round = core.talentRoute.round;
  if (!card || core.bpMode !== "level" || !round || isLegacyOffer(core.talentRoute, index, card.n, core.slots[index].used)) return [];
  const route = findTalentRoute(card.n);
  if (!route || !route.last.includes(card.n) || route.last.length < 2) return [];
  const cards = route.last.flatMap(n => {
    const u = UPGRADES.find(item => item.n === n);
    return u && core.canOffer(u) ? [u] : [];
  });
  if (cards.length !== 2) return [];
  return route.name === "离子" ? cards.reverse() : cards;
}

export function eligibleRoutes(core: GameCore) {
  const picks = core.player.picks;
  return progressingRoutes(picks).filter(route => {
    const key = nextRouteStep(route, picks);
    return UPGRADES.some(u => talentSlotKey(u.n) === key && core.canOffer(u));
  });
}

function syncPriority(core: GameCore) {
  const routes = eligibleRoutes(core);
  const current = routes.find(r => r.first[0] === core.talentRoute.priority) ?? routes[0];
  core.talentRoute.priority = current?.first[0] ?? null;
  return { routes, current };
}

function rememberOffer(core: GameCore, card: Talent) {
  const round = core.talentRoute.round;
  const key = talentSlotKey(card.n);
  if (round?.eligible.includes(key) && !round.seen.includes(key)) round.seen.push(key);
}

function beginRound(core: GameCore, cards: Talent[]) {
  const { routes } = syncPriority(core);
  const state = core.talentRoute;
  state.guarantee = null;
  state.round = {
    complete: true, legacySlots: [], seen: [],
    eligible: routes.map(route => nextRouteStep(route, core.player.picks)),
  };
  for (const card of cards) rememberOffer(core, card);
}

function completeRound(core: GameCore) {
  const state = core.talentRoute, round = state.round;
  const { current } = syncPriority(core);
  const key = current && nextRouteStep(current, core.player.picks);
  state.guarantee = key && round?.complete && round.eligible.includes(key) && !round.seen.includes(key) ? key : null;
  state.round = null;
  core.branchIndex = core.priorityDraft = null;
}

export function editTalentPriority(this: GameCore, name: string) {
  if (this.state !== "play" || this.bpMode !== "level" || !this.talentRoute.round || this.branchIndex !== null ||
      !eligibleRoutes(this).some(route => route.first[0] === name)) return false;
  this.priorityDraft = name;
  this.view.level();
  return true;
}

export function closeTalentDetail(this: GameCore) {
  if (this.state !== "play" || this.bpMode !== "level" ||
      (this.branchIndex === null && this.priorityDraft === null)) return false;
  this.branchIndex = this.priorityDraft = null;
  this.view.level();
  return true;
}

export function confirmTalentPriority(this: GameCore) {
  const name = this.priorityDraft;
  if (!name || this.state !== "play" || this.bpMode !== "level" || !this.talentRoute.round ||
      !eligibleRoutes(this).some(route => route.first[0] === name)) return false;
  this.talentRoute.priority = name;
  if (this.wavePhase === "rest") this.saveRunCheckpoint();
  return this.closeTalentDetail();
}

export function openLevelPanel(this: GameCore) {
  if (this.bpMode) return;
  this.branchIndex = this.priorityDraft = null;
  this.bpMode = "level";
  // 法杖元素选择优先于普通三选一。
  if (this.mageElementPickPending) {
    const slots = mageElementPickSlots(this);
    if (slots.length) {
      this.slots = slots;
      if (this.wavePhase === "rest") this.saveRunCheckpoint();
      this.view.level();
      return;
    }
    // 兜底：三个元素都已持有却仍挂着待选（异常状态）→ 清掉标记继续普通流程。
    this.mageElementPickPending = null;
    if (this.pendingLevels <= 0 && this.wavePhase === "rest") {
      this.advanceRestChoices();
      return;
    }
  }
  const picks = this.rollPicks();
  if (!picks.length) {
    if (this.pendingLevels <= 0) {
      this.bpMode = null;
      this.slots = [];
      this.view.level();
      return;
    }
    if (isKatanaRun(this)) {
      // 占位不进入卡表和存档。跳过时逐次结清，不触发空池补偿。
      this.slots = [];
      if (this.wavePhase === "rest") this.saveRunCheckpoint();
      this.view.level();
      return;
    }
    this.talentRoute.guarantee = null;
    this.talentRoute.round = null;
    syncPriority(this);
    // 把剩余天赋次数转成属性点，避免空面板卡死。
    const n = this.pendingLevels;
    this.pendingLevels = 0;
    this.startTalentPending = false;
    const points = n * TALENT_FALLBACK_POINTS;
    this.attributePoints += points;
    this.bpMode = null;
    this.slots = [];
    showReward(this, `天赋已尽 · 属性点 +${points}`);
    if (this.wavePhase === "rest") this.advanceRestChoices();
    else if (this.boxPicks > 0) this.openBoxPanel();
    else this.view.level();
    return;
  }
  this.slots = picks.map((u) => ({ u, used: false }));
  if (!isKatanaRun(this)) beginRound(this, picks);
  if (this.wavePhase === "rest") this.saveRunCheckpoint();
  this.view.level();
}

function replacementPool(core: GameCore, exclude: string[]) {
  return distinctOffers(core, exclude);
}

/** 面板查询不抽卡、不中断当前随机序列。所有槽都排除当前整组卡。 */
export function hasTalentReplacement(this: GameCore) {
  return this.bpMode === "level" && !this.mageElementPickPending && this.branchIndex === null && this.priorityDraft === null &&
    replacementPool(this, this.slots.map((s) => s.u.n)).length > 0;
}

export function refreshSlot(this: GameCore, index: number) {
  this.ensurePlay(); // Issue #34
  const slot = this.slots[index];
  if (this.state !== "play" || this.bpMode !== "level" ||
      this.mageElementPickPending || this.branchIndex !== null || this.priorityDraft !== null || !slot || slot.used)
    return false;
  const next = this.rollOne(this.slots.map((s) => s.u.n));
  if (!next) return false;
  slot.u = next;
  slot.used = true;
  const round = this.talentRoute.round;
  if (round) round.legacySlots = round.legacySlots.filter(s => s.index !== index);
  rememberOffer(this, next);
  if (this.wavePhase === "rest") this.saveRunCheckpoint();
  this.view.level();
  this.audio.beep(500, 0.06, "square", 0.04, 150);
  return true;
}
function canUpgradeFromBox(core: GameCore, u: Talent) {
  const level = core.player.upCounts[u.n] ?? 0;
  return !isKatanaRun(core) && !u.retired && !u.hidden && talentMatchesBuild(u, core) &&
    level > 0 && level < u.max && core.player.picks.includes(u.n);
}

/**
 * 宝箱候选（#15 方案 C）：只从**已学且未满级**的天赋里抽 3 个不同项。
 * 用确定性伪随机而非 Math.random —— 开箱可能发生在 parity 模拟的采集阶段，
 * 消耗随机数会让后续对照分叉。
 */
export function rollBoxPicks(this: GameCore) {
  const pool = UPGRADES.filter(u => canUpgradeFromBox(this, u));
  const picks: Talent[] = [];
  const seed = this.kills * 7.77 + this.waveN * 3.13;
  while (picks.length < 3 && pool.length) {
    const idx = Math.floor(hash01(seed, picks.length * 17.3) * pool.length);
    picks.push(pool.splice(idx, 1)[0]);
  }
  return picks;
}
export function openBoxPanel(this: GameCore) {
  if (this.bpMode) return;
  const picks = this.rollBoxPicks();
  if (!picks.length) {
    // Issue #71：无可强化项（一个都没学，或全部满级）→ 全部剩余点数转为经验 + 血包
    this.drainBoxPicks();
    if (this.wavePhase === "rest") this.advanceRestChoices();
    return;
  }
  this.bpMode = "box";
  this.slots = picks.map((u) => ({ u, used: false }));
  if (this.wavePhase === "rest") this.saveRunCheckpoint();
  this.view.level();
}
export function chooseSlot(this: GameCore, index: number) {
  this.ensurePlay(); // Issue #34
  if (this.state !== "play" || this.priorityDraft !== null) return false;
  const branch = this.branchIndex;
  const selected = branch !== null ? branchChoices(this, branch)[index] : null;
  if (branch !== null && !selected) return false;
  const draft = activeKatanaDraft(this);
  // 分流面板的第二项是路线操作，不是天赋或空白卡。只在唯一真实候选仍是副核心时接受。
  const stay = index === 1 && this.slots.length === 1 && this.slots[0].u === draft?.other.core
    ? draft.stay : undefined;
  const slot = this.slots[branch ?? index];
  if (!slot && !stay) return false;

  // ---- 宝箱：强化已学天赋 ----
  if (this.bpMode === "box") {
    if (this.boxPicks <= 0 || slot.used || !canUpgradeFromBox(this, slot.u) || !this.learnTalent(slot.u)) return false;
    this.syncRunCodex("talents");
    this.boxPicks--;
    this.audio.beep(880, 0.12, "square", 0.07, 300);
    if (this.boxPicks > 0) {
      this.slots = this.rollBoxPicks().map((u) => ({ u, used: false }));
      // Issue #71：重抽为空（可强化项耗尽）→ 剩余点数转为经验+血包并收尾
      if (!this.slots.length) {
        this.drainBoxPicks();
        this.bpMode = null;
        this.slots = [];
      }
    } else {
      this.bpMode = null;
      this.slots = [];
    }
    if (this.wavePhase === "rest" && this.bpMode === null) this.advanceRestChoices();
    else {
      if (this.wavePhase === "rest") this.saveRunCheckpoint();
      this.view.level();
    }
    return true;
  }

  if (this.bpMode !== "level") return false;
  if (stay) {
    if (stay === "solo") this.katanaRoute = "solo";
    this.pendingLevels--;
  } else if (this.mageElementPickPending) {
    // 选元素不消耗天赋次数，可能还有排队的下一次选择。
    if (!chooseMageElement(this, slot.u.n)) return false;
  } else {
    if (this.pendingLevels <= 0) return false;
    if (branch === null && branchChoices(this, index).length) {
      this.branchIndex = index;
      this.view.level();
      return true;
    }
    const card = selected ?? slot.u;
    const routeState = this.talentRoute;
    if (branch === null && isLegacyOffer(routeState, index, card.n, slot.used)) {
      // 只给仍在原格的旧候选保留权益；刷新所得和直接学习都不享受例外。
      if (!meetsRequirements.call(this, card, true) ||
          !canTakeRouteCard(routeState, this.player.picks, card.n, true) || !applyTalent.call(this, card)) return false;
      if (card.n === "离子战斗部") routeState.legacyIon = true;
      const extra = learnedFinals(this.player.picks).slice(TALENT_FINAL_LIMIT);
      if (extra.length) routeState.legacyFinals = extra;
    } else if ((routeState.round && !this.canOffer(card)) || !this.learnTalent(card)) return false;
    if (!isKatanaRun(this)) completeRound(this);
    this.syncRunCodex("talents");
    this.pendingLevels--;
    this.startTalentPending = false;
  }
  this.audio.beep(880, 0.12, "square", 0.07, 300);
  this.bpMode = null;
  this.slots = [];
  if (this.wavePhase === "rest") this.advanceRestChoices();
  else if (this.mageElementPickPending || this.pendingLevels > 0) this.openLevelPanel();
  else this.view.level();
  return true;
}

export function rollPicks(this: GameCore) {
  if (isKatanaRun(this)) {
    return katanaChoices(this);
  }
  if (this.prof === "shooter" && this.shooterWeapon === "missile" && this.player.picks.length === 0) {
    return ["猎杀信标", "蜂巢弹舱", "离子战斗部"].flatMap(name => {
      const card = UPGRADES.find(u => u.n === name);
      return card && this.canOffer(card) ? [card] : [];
    });
  }
  const avail = distinctOffers(this);
  const w = this.tierWeights();
  const picks: Talent[] = [];
  const guaranteed = avail.find(u => talentSlotKey(u.n) === this.talentRoute.guarantee);
  if (guaranteed) picks.push(guaranteed);
  for (let i = picks.length; i < 3; i++) {
    let cand = null;
    // 按稀有度权重抽档位，档内随机；该档抽空则重抽
    for (let tries = 0; tries < 12 && !cand; tries++) {
      const t = this.pickTier(w);
      const pool = avail.filter((u) => u.t === t && !picks.includes(u));
      if (pool.length) cand = pool[Math.floor(Math.random() * pool.length)];
    }
    if (!cand) {
      const rest = avail.filter((u) => !picks.includes(u));
      if (!rest.length) break;
      cand = rest[Math.floor(Math.random() * rest.length)];
    }
    picks.push(cand);
  }
  // 射手首抽保底：第一次三选一必含「快速装填」（核心穿透/衰减起点）；
  // 特殊弹节奏固定每 4 发，快速/超载不再改变计数。
  // 只替换最后一个槽位、不额外消耗随机数。
  if (this.prof === "shooter" && this.player.picks.length === 0) {
    const core = UPGRADES.find((u) => u.n === (this.shooterWeapon === "laser" ? "锁相" : "快速装填"));
    if (core && this.canOffer(core) && !picks.some((u) => u.n === core.n)) {
      if (picks.length >= 3) picks[picks.length - 1] = core;
      else picks.push(core);
    }
  }
  // S2：删除「三选一里保证至少一个伤害系天赋」的硬保底（DMG_POOL）。
  // 理由：新体系的天赋**不提供伤害**（伤害来自属性成长与职业基础形态），
  // 这条保底会把清场类机制卡强行塞进每一次三选一，破坏取舍；
  // 且它会消耗一次随机抽签，改变抽取序列。
  return picks;
}

export function rollOne(this: GameCore, exclude: string[]) {
  const avail = replacementPool(this, exclude);
  if (!avail.length) return null;
  const w = this.tierWeights();
  for (let tries = 0; tries < 12; tries++) {
    const t = this.pickTier(w);
    const pool = avail.filter((u) => u.t === t);
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
  }
  return avail[Math.floor(Math.random() * avail.length)];
}
