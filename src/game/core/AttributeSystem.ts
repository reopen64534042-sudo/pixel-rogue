import { isKatanaRun } from "../data/katanaRework";
import { ATTRIBUTE_CAPS, DODGE_OFFER_LIMIT, DOMAIN_VALUE_GAINS, lifestealCap } from "../data/attributeBalance";
import { statBase } from "../data/stats";
import { TIERS } from "../data/talents";
import type { MageWeapon, Player, Profession, ShooterWeapon, WarriorStyle } from "./types";
import type { GameCore } from "./GameCore";
import { showReward } from "./ProgressNotices";
import type { AttributePoint } from "./AttributeSources";
import type { ModifierStage, StatId } from "./StatModel";

/**
 * 伤害重做 S1：属性发放（升级点 + 休整四选一 + 一次刷新）。
 *
 * 设计口径（`docs/talent-pool-design-rules.md` §5.3 / `damage-rework-coordination-v1.md` §4-D）：
 * - 四格固定为 输出 / 生存 / 续航 / 功能，各出一格，所以「方向」永远齐全；
 * - 稀有度**纯随机、无保底**，刷新会把稀有度一起重掷（可能把金刷成白）；
 * - 数值梯度 1 : 1.5 : 2.1 : 2.9（白/绿/紫/金，约每档 ×1.45）；
 * - 概率随等级每 5 级一档，越到后期高档越常见——这是「越打越值钱」的来源；
 * - 已到上限的属性**不进候选**（玩家永远看不到无效选项，也不需要理解「已满」）。
 *
 * 与天赋的分工：属性只做「线性、无条件、可预期」的数值成长。凡是改变打法的
 * （穿透、多段、护盾、触发类）都留在天赋里；本模块不应出现任何条件逻辑。
 *
 * 分类轴：玩家拿这张卡想解决什么问题——打得更疼（输出）/ 不被秒（生存）/
 * 打完能回（续航）/ 走位、拾取、打得更远更广（功能）。暴击与暴击伤害同组，
 * 吸血与生命回复同组，不再使用「特殊」兜底。
 *
 * `regen`（生命回复）已随 #135 纳入：StatModel 白名单补了 lifesteal/regen，
 * 投影侧改成「有来源才写」，因此不会与旧卡 `f` 的直写冲突。
 */

/**
 * 内部 key 沿用历史命名（offense/defense/special/utility），玩家看到的标签
 * 以 ATTR_GROUPS 为准；`special` 现在表示「续航」，不再表示「特殊」。
 */
export type AttrGroup = "offense" | "defense" | "utility" | "special";

export interface AttrGroupDef {
  readonly key: AttrGroup;
  readonly label: string;
}

export const ATTR_GROUPS: readonly AttrGroupDef[] = [
  { key: "offense", label: "输出" },
  { key: "defense", label: "生存" },
  { key: "special", label: "续航" },
  { key: "utility", label: "功能" },
];

export interface AttrDef {
  readonly group: AttrGroup;
  /** 面板上的属性名（极简：只给名字与数值，不给公式） */
  readonly label: string;
  /** 职业专属候选（省略 = 所有职业通用） */
  readonly prof?: Profession;
  /** 射手武器专属候选；省略表示不按主武器过滤。 */
  readonly shooterWeapon?: ShooterWeapon;
  readonly mageWeapon?: MageWeapon;
  /**
   * 职业专属显示名。底层的 stat 不变，只换玩家看到的名字——
   * 法师的「攻击/攻速/射程」实际驱动的是元素伤害、施法速度、施法距离，
   * 沿用射手口径会让玩家以为自己在加物理攻击。
   */
  readonly labels?: Partial<Record<Profession | ShooterWeapon | MageWeapon, string>>;
  /** 用于说明职业 / 武器口径下的实际收益。 */
  readonly hints?: Partial<Record<Profession | ShooterWeapon | MageWeapon, string>>;
  readonly stat: StatId;
  /** 键控候选明确对应属性/形式/技能键，随选择一路传入来源投影。 */
  readonly key?: string;
  readonly stage: ModifierStage;
  /** 白档数值：flat 为绝对值，percent 为小数（0.04 = +4%） */
  readonly base: number;
  /**
   * 显示方式：
   * - `int` 整数（保底 1，避免「金色 +0 攻击」）
   * - `pct` 百分比（×100 显示）
   * - `dec` 一位小数（生命回复这类 0.6/秒 的量级，取整会失真）
   */
  readonly kind: "int" | "pct" | "dec";
  /** 数值后缀（如「/秒」），拼在显示值后面 */
  readonly unit?: string;
  /** 返回 true 表示已到上限，不再进入候选 */
  readonly capped?: (
    p: Player,
    prof: Profession,
    warriorStyle: WarriorStyle,
    mageWeapon?: MageWeapon,
  ) => boolean;
}

/**
 * 属性目录（白档基准）。数值全部为占位，配平阶段统一调整。
 *
 * 每格至少 2 个候选：只有一个时「这一格」就不是选择而是发放。
 */
export const ATTR_DEFS: readonly AttrDef[] = [
  // ================= 输出 =================
  // #134 方案 B：攻击 +5 → +2。
  // 原值对基础攻击 11 是 **+45%/次**，配上每波 5-7 次，30 波能把攻击堆到数百，
  // 天赋的机制收益完全被淹没。+2 约等于 +18%/次，与「一次选择 = 一个小台阶」相称。
  { group: "offense", label: "攻击", labels: { mage: "元素伤害", domain:'基础伤害' }, hints:{domain:'提高领域、连斩与黑洞的攻击力伤害，并提高生命压缩的伤害上限'}, stat: "attack", stage: "flat", base: 2, kind: "int" },
  { group:'offense',label:'领域值',prof:'mage',mageWeapon:'domain',stat:'domainValue',stage:'flat',base:DOMAIN_VALUE_GAINS[0],kind:'int',
    hints:{domain:'独立提高伤害、牵引、控制与辅助效果；与人物升级合计上限 200'},capped:p=>(p.domainValue??100)>=ATTRIBUTE_CAPS.domainValue },
  { group: "offense", label: "攻速", labels: { mage: "施法速度", laser: "光束输出", missile: "装填速率" }, hints: { laser: "提高光束每秒伤害", missile: "缩短导弹装填间隔，不加快爆炸动画", domain:'加快领域施放；连斩仍为每秒 10 轮，收拢时间与坍缩锁不变' }, stat: "fireRate", stage: "percent", base: 0.035, kind: "pct", capped: (p, prof, style, mageWeapon) => p.fireRate >= statBase(prof, style, mageWeapon).fireRate * ATTRIBUTE_CAPS.fireRateMul },
  {
    group: "offense",
    label: "暴击",
    stat: "critChance",
    stage: "flat",
    base: 0.025,
    kind: "pct",
    capped: (p) => p.crit >= 1,
  },
  {
    group: "offense",
    label: "暴击伤害",
    stat: "critMultiplier",
    stage: "flat",
    base: 0.1,
    kind: "pct",
  },
  {
    group: "offense",
    label: "全局增伤",
    stat: "globalDamageBonus",
    // 增伤比例从 0 起算：+4% 是 flat +0.04，再由伤害管线乘 (1 + bonus)。
    stage: "flat",
    base: 0.04,
    kind: "pct",
  },

  // ================= 生存 =================
  // v139：生命 +10 → +9，护甲 +6 → +5。
  { group: "defense", label: "生命", stat: "maxHp", stage: "flat", base: 9, kind: "int" },
  { group: "defense", label: "护甲", stat: "defense", stage: "flat", base: 5, kind: "int" },
  // S5：闪避（完全免伤）。达到 60% 后停止出卡；v139 白档 +3% → +4%，金约 11.6%。
  // 来源迁移：旧卡「闪避本能」已进 TalentStatSources，投影不会互相抹。
  {
    group: "defense",
    label: "闪避",
    stat: "dodge",
    stage: "flat",
    base: 0.04,
    kind: "pct",
    capped: (p) => p.dodge >= DODGE_OFFER_LIMIT,
  },

  // ================= 续航 =================
  // 续航之一（#135）：命中回复伤害的百分比。
  // v139：白档 2.5%，金品质约 7.25%，仍低于 8% 上限。
  {
    group: "special",
    label: "吸血",
    stat: "lifesteal",
    stage: "flat",
    base: 0.025,
    kind: "pct",
    capped: (p, prof) => p.lifesteal >= lifestealCap(prof),
  },
  // 续航之二（#135）：每秒固定回复。v139 白档 0.6 → 0.2/秒。
  {
    group: "special",
    label: "生命回复",
    stat: "regen",
    stage: "flat",
    base: 0.2,
    kind: "dec",
    unit: "/秒",
    capped: (p) => p.regen >= ATTRIBUTE_CAPS.regen,
  },

  // ================= 功能 =================
  { group: "utility", label: "移速", stat: "moveSpeed", stage: "percent", base: 0.035, kind: "pct", capped: (p, prof, style, mageWeapon) => p.speed >= statBase(prof, style, mageWeapon).speed * ATTRIBUTE_CAPS.moveSpeedMul },
  // v137：移除「拾取范围」属性候选。magnet 仍保留给旧卡「磁力护符」
  // 与 ProgressionSystem 的吸附逻辑，但不再作为升级选项投放。
  { group: "utility", label: "射程", labels: { mage: "施法距离", warrior: "近战范围" }, hints: { missile: "延长导弹索敌与可追踪距离" }, stat: "attackRange", stage: "percent", base: 0.045, kind: "pct",
    capped: (p, prof, warriorStyle) => isKatanaRun({ prof, warriorStyle }) && p.attackRange >= ATTRIBUTE_CAPS.katanaRange,
  },
  // 法阵范围：S2（#135）因射手零感知被移出面板，S3 法师的法阵半径直接读
  // `p.area`（mageCircleRadius），因此只对法师投放。
  { group: "utility", label: "法阵范围", labels:{domain:'领域范围'}, prof: "mage", stat: "area", stage: "percent", base: 0.045, kind: "pct" },
  // 回充效率独立累加，不借用范围属性；白档约提高 3.1% 的基础周期输出。
  { group: "utility", label: "回充效率", prof: "shooter", shooterWeapon: "laser", hints: { laser: "缩短两轮激光之间的回充时间，不加快聚焦；上限 +300%" }, stat: "laserRechargeEfficiency", stage: "flat", base: 0.15, kind: "pct", capped: (p) => (p.laserRechargeEfficiency ?? 0) >= ATTRIBUTE_CAPS.laserRechargeEfficiency },
  { group: "utility", label: "爆炸半径", prof: "shooter", shooterWeapon: "missile", hints: { missile: "扩大主弹、小弹与共振范围，不提高单目标伤害" }, stat: "area", stage: "percent", base: 0.045, kind: "pct" },
];

/** 稀有度倍率：白 / 绿 / 紫 / 金 */
export const RARITY_MUL = [1, 1.5, 2.1, 2.9] as const;

/**
 * 稀有度概率（百分比，每 5 级一档，30 级后封顶）。
 * 期望倍率从 1.29 涨到 2.13，一局约 ×1.65——这是替代「后期次数更多」的加速器。
 */
export const RARITY_CHANCE: readonly (readonly number[])[] = [
  [60, 28, 10, 2],
  [48, 32, 16, 4],
  [36, 34, 22, 8],
  [26, 34, 27, 13],
  [18, 32, 31, 19],
  [12, 28, 34, 26],
  [8, 24, 35, 33],
];

export function rarityChances(lvl: number): readonly number[] {
  const i = Math.min(RARITY_CHANCE.length - 1, Math.max(0, Math.floor(lvl / 5)));
  return RARITY_CHANCE[i];
}

/** 当前等级下白/绿/紫/金的期望倍率；用于品质威胁的基准线。 */
export function expectedRarity(lvl: number): number {
  const row = rarityChances(lvl);
  const total = row.reduce((a, b) => a + b, 0);
  return row.reduce((sum, p, idx) => sum + (p / total) * RARITY_MUL[idx], 0);
}


/**
 * 每波**新增**属性选择次数的硬上限（#134 方案 B）。
 *
 * 注意这是「新增额度」不是「存量上限」：`attrPicks` 是消费额度，仍是累加的（保留「这波没选完
 * 可以留到下次」的既有行为），但一波之内无论多少来源（基础额度 / 成长徽记 /
 * 后续强化宝箱）合计不会超过这个数。
 *
 * 改之前：基础最多 3 + 宝箱最多 4 = 单波最多 7 次；一局约 120 次属性对上 8 次天赋，
 * 权重 15:1，天赋的机制完全被数值淹没。
 */
export const ATTR_WAVE_GRANT_CAP = 3;

/** 仅限制本波基础额度和徽记新增量，已持有的额度、精英和首领奖励另计。 */
export function remainingAttrGrants(core: GameCore): number {
  return Math.max(0, ATTR_WAVE_GRANT_CAP - core.attrGrantedThisWave);
}

export function attrPicksPerWave(wave: number): number {
  // 原实现 `1 + floor((wave-1)/10)` 会在 21 波后给到 3，把额度占满、徽记补不进来。
  // 现在基础只给 1（前期）/ 2（11 波起），留出 1~2 的余量给成长徽记。
  return wave >= 11 ? 2 : 1;
}

export interface AttrChoice {
  readonly def: AttrDef;
  /** 稀有度档位 0..3（与 TIERS 同序：普通/稀有/史诗/传奇） */
  readonly rarity: number;
  /** 已乘稀有度倍率、并按显示方式取整后的数值 */
  readonly value: number;
  /** 面板文案：`+8` / `+12%` */
  readonly text: string;
  /** 面板显示名（已按职业解析，如法师的「元素伤害」） */
  readonly label: string;
  readonly hint?: string;
}

function pickRarity(lvl: number): number {
  const w = rarityChances(lvl);
  const total = w[0] + w[1] + w[2] + w[3];
  let roll = Math.random() * total;
  for (let i = 0; i < w.length; i++) {
    if (roll < w[i]) return i;
    roll -= w[i];
  }
  return 0;
}

function quantize(def: AttrDef, raw: number): number {
  // 整数型保底 1，避免「金色 +0 攻击」这种笑话；百分比保留 3 位小数；
  // dec 型（生命回复）保留 1 位小数、保底 0.1 —— 0.6 若不保留小数会被 round 成 1。
  if (def.kind === "int") return Math.max(1, Math.round(raw));
  if (def.kind === "dec") return Math.max(0.1, Math.round(raw * 10) / 10);
  return Math.round(raw * 1000) / 1000;
}

export function formatAttrDelta(def: AttrDef, value: number): string {
  if (def.kind === "int") return `+${value}${def.unit ?? ""}`;
  if (def.kind === "dec") return `+${value.toFixed(1)}${def.unit ?? ""}`;
  return `+${Math.round(value * 10000) / 100}%`;
}

function makeChoice(
  def: AttrDef,
  p: Player,
  prof: Profession = "shooter",
  shooterWeapon: ShooterWeapon = "charged",
  mageWeapon: MageWeapon = 'arcane',
  rarity = pickRarity(p.lvl),
): AttrChoice {
  const value = def.stat==='domainValue' ? Math.min(DOMAIN_VALUE_GAINS[rarity],ATTRIBUTE_CAPS.domainValue-(p.domainValue??100)) : quantize(def, def.base * RARITY_MUL[rarity]);
  const presentation = prof === "shooter" ? shooterWeapon : prof==='mage'?mageWeapon:prof;
  const hint = def.hints?.[presentation] ?? def.hints?.[prof];
  return {
    def,
    rarity,
    value,
    text: formatAttrDelta(def, value),
    label: def.labels?.[presentation] ?? def.labels?.[prof] ?? def.label,
    ...(hint ? { hint } : {}),
  };
}

/**
 * 掷出四格候选：每格一个，且**同格内按已到上限过滤**。
 *
 * 某格全被过滤（例如暴击满了而攻势只剩它可选）时，该格改为必出的「攻击」，
 * 保证四格永远有四个可选项——否则会退化成三选一甚至空白面板。
 *
 * `prof` 决定职业专属候选与显示名（法师的「范围」、元素口径命名）；
 * 省略时按射手，保持既有调用与测试的默认行为。
 */
export function rollAttrChoices(
  p: Player,
  prof: Profession = "shooter",
  warriorStyle: WarriorStyle = "katana",
  shooterWeapon: ShooterWeapon = "charged",
  mageWeapon: MageWeapon = 'arcane',
): AttrChoice[] {
  const choices = ATTR_GROUPS.map((group) => {
    const pool = ATTR_DEFS.filter(
      (d) =>
        d.group === group.key &&
        (!d.prof || d.prof === prof) &&
        (!d.shooterWeapon || (prof === "shooter" && d.shooterWeapon === shooterWeapon)) &&
        (!d.mageWeapon || (prof==='mage' && d.mageWeapon===mageWeapon)) &&
        !(d.capped?.(p, prof, warriorStyle, mageWeapon) ?? false),
    );
    const usable = pool.length ? pool : ATTR_DEFS.filter((d) => d.stat === "attack");
    const def = usable[Math.floor(Math.random() * usable.length)];
    return makeChoice(def, p, prof, shooterWeapon, mageWeapon);
  });
  // v79：四格顺序随机，避免输出类永远在第一张。键盘 1-4 跟随显示顺序。
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return choices;
}

/** 旧断点可能正停在已满的太刀范围卡上，仅补换该槽，保留原品质。 */
export function restoreRangeChoice(core: GameCore, choice: AttrChoice): AttrChoice {
  if (choice.def.stat !== "attackRange" || !isKatanaRun(core) ||
      core.player.attackRange < ATTRIBUTE_CAPS.katanaRange) return choice;
  const replacement = ATTR_DEFS.find(d => d.stat === "moveSpeed" &&
    !d.capped?.(core.player, core.prof, core.warriorStyle, core.mageWeapon))
    ?? ATTR_DEFS.find(d => d.stat === "attack");
  if (!replacement) throw new Error("属性池缺少补位属性");
  return makeChoice(replacement, core.player, core.prof, core.shooterWeapon, core.mageWeapon, choice.rarity);
}

/** 候选 → 可提交的属性点（stage 与数值原样带过去） */
export function toAttributePoint(choice: AttrChoice): AttributePoint {
  return {
    stat: choice.def.stat,
    ...(choice.def.key !== undefined ? { key: choice.def.key } : {}),
    stage: choice.def.stage,
    value: choice.value,
  };
}

/** 宝箱祝福把候选品质提升一档（最高传奇）。 */
export function boostAttrChoice(choice: AttrChoice): AttrChoice {
  if (choice.rarity >= 3) return choice;
  const rarity = choice.rarity + 1;
  const value = choice.def.stat==='domainValue' ? DOMAIN_VALUE_GAINS[rarity] : quantize(choice.def, choice.def.base * RARITY_MUL[rarity]);
  return { ...choice, rarity, value, text: formatAttrDelta(choice.def, value) };
}

/** 预览和实际选取共用。只计算本次选择，不消耗祝福或改变玩家。 */
export function resolveAttrChoice(core: GameCore, offered: AttrChoice) {
  const blessed = core.attrQualityBoosts > 0 && offered.rarity < 3;
  let choice = blessed ? boostAttrChoice(offered) : offered;
  if (choice.def.stat === "domainValue") {
    const value = Math.min(choice.value, ATTRIBUTE_CAPS.domainValue - (core.player.domainValue ?? 100));
    choice = { ...choice, value, text: formatAttrDelta(choice.def, value) };
  }
  if (choice.def.stat === "attackRange" && isKatanaRun(core)) {
    const base = statBase(core.prof, core.warriorStyle).attackRange;
    const room = Math.max(0, (ATTRIBUTE_CAPS.katanaRange - core.player.attackRange) / base);
    const value = Math.min(choice.value, room);
    choice = { ...choice, value, text: formatAttrDelta(choice.def, value) };
  }
  const qualityDelta = choice.def.group === "utility"
    ? 0
    : RARITY_MUL[choice.rarity] - expectedRarity(core.player.lvl);
  return { choice, blessed, qualityDelta };
}

/** 稀有度显示名（与天赋共用四档命名，便于玩家把两套系统对起来） */
export function rarityLabel(rarity: number): string {
  return TIERS[rarity];
}

/** 方向显示名 */
export function groupLabel(group: AttrGroup): string {
  return ATTR_GROUPS.find((g) => g.key === group)?.label ?? group;
}

// ---- 面板流程 -------------------------------------------------------------
// 与天赋面板同构：open 掷四格、refresh 全量重掷一次、choose 落地并 recompute。
// 与天赋的关键差异：这里**可能连续选多次**（额度由波次/徽记给，点数由升级给），所以 choose 后
// 若仍有剩余次数，就地重掷下一组，不关闭面板。

/**
 * 发放属性选择次数（#134 方案 B 的统一入口）。
 *
 * 所有来源（每波基础额度 / 成长徽记 / 后续强化宝箱）都必须走这里：
 * - 单波新增合计不超过 `ATTR_WAVE_GRANT_CAP`；
 * - `attrPicks` 仍是累加的，未用完的额度照旧留到下次（既有语义不变）。
 *
 * 之前两处直接 `attrPicks +=`：`startNextWave`（基础）与 `enterRest`（宝箱），
 * 互相不设限，所以单波最多能到 7 次；v139 起额度只由基础与成长徽记供给。
 *
 * @returns 实际发放的次数（可能小于请求值，被单波额度截断）
 */
export function grantAttrPicks(this: GameCore, n: number): number {
  if (!Number.isFinite(n) || n <= 0) return 0;
  const granted = Math.min(n, remainingAttrGrants(this));
  if (granted <= 0) return 0;
  this.attrPicks += granted;
  this.attrGrantedThisWave += granted;
  return granted;
}
export function openAttrPanel(this: GameCore) {
  if (this.bpMode) return;
  if (this.attributePoints <= 0 || this.attrPicks <= 0) return;
  this.bpMode = "attr";
  this.attrChoices = rollAttrChoices(this.player, this.prof, this.warriorStyle, this.shooterWeapon, this.mageWeapon);
  this.attrRefreshUsed = false;
  if (this.wavePhase === "rest") this.saveRunCheckpoint();
  this.view.attr();
}

export function refreshAttr(this: GameCore) {
  this.ensurePlay(); // Issue #34：与天赋刷新一致，先收掉属性覆盖层
  if (this.state !== "play" || this.bpMode !== "attr" || this.attrRefreshUsed)
    return false;
  this.attrChoices = rollAttrChoices(this.player, this.prof, this.warriorStyle, this.shooterWeapon, this.mageWeapon);
  this.attrRefreshUsed = true;
  if (this.wavePhase === "rest") this.saveRunCheckpoint();
  this.view.attr();
  return true;
}

export function chooseAttr(this: GameCore, index: number) {
  this.ensurePlay();
  if (this.state !== "play" || this.bpMode !== "attr") return false;
  const offered = this.attrChoices[index];
  if (!offered) return false;
  const { choice, blessed, qualityDelta } = resolveAttrChoice(this, offered);
  if (choice.def.stat === "attackRange" && choice.value <= 0) return false;
  if (blessed) {
    this.attrQualityBoosts--;
    showReward(this, "已用宝箱祝福");
  }
  this.qualityScore += qualityDelta;
  // 选「生命」时保持选择前的血量百分比：只加上限会让非满血玩家越选越虚。
  const hpBefore = this.player.hp;
  const maxBefore = this.player.maxhp;
  const hpRatio = maxBefore > 0 ? hpBefore / maxBefore : 1;
  this.attributePicks.push(toAttributePoint(choice));
  if (this.attrPicks > 0) this.attrPicks--;
  if (this.attributePoints > 0) this.attributePoints--;
  this.recompute();
  if (choice.def.stat === "maxHp" && this.player.maxhp > maxBefore) {
    this.player.hp = Math.max(
      1,
      Math.min(
        this.player.maxhp,
        Math.round(this.player.maxhp * hpRatio),
      ),
    );
  }
  if (this.wavePhase === "rest") {
    this.advanceRestChoices();
    return true;
  }
  this.bpMode = null;
  this.attrChoices = [];
  if (this.attrPicks > 0 && this.attributePoints > 0) this.openAttrPanel();
  else this.view.attr();
  return true;
}

