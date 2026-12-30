import { isKatanaRun } from "../data/katanaRework";
import { ATTRIBUTE_CAPS, DODGE_OFFER_LIMIT, DOMAIN_VALUE_GAINS, clampLifesteal } from "../data/attributeBalance";
import { statBase } from "../data/stats";
import { TIERS } from "../data/talents";
import type { MageWeapon, Player, Profession, ShooterWeapon, WarriorStyle } from "./types";
import type { GameCore } from "./GameCore";
import type { AttributePoint } from "./AttributeSources";
import type { ModifierStage, StatId } from "./StatModel";

/**
 * 历史抽卡与旧档兼容入口。正式发放、刷新和确认见 growth/AttributeRuntime。
 * growth/AttributeOffers 复用分组、基础目录、品质表与精度，按抽取版本和卡值版本
 * 还原候选。常驻上限由 growth/AttributeProjection 管理，旧 capped 只供旧入口。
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
  // 旧入口沿用原停发线，正式抽取和结算均按常驻闪避 65% 封顶。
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
    capped: p => clampLifesteal(p.lifesteal) >= ATTRIBUTE_CAPS.lifesteal,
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


/** 历史新增额度上限。正式发放由 growthRules.planRest 决定。 */
export const ATTR_WAVE_GRANT_CAP = 3;

/** 旧版基础与徽记额度剩余量。 */
export function remainingAttrGrants(core: GameCore): number {
  return Math.max(0, ATTR_WAVE_GRANT_CAP - core.attrGrantedThisWave);
}

export function attrPicksPerWave(wave: number): number {
  // 仅保留历史波次分档。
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

export function quantize(def: AttrDef, raw: number): number {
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

/** 历史卡值表的品质升档，不判断是否有额外收益。 */
export function boostAttrChoice(choice: AttrChoice): AttrChoice {
  if (choice.rarity >= 3) return choice;
  const rarity = choice.rarity + 1;
  const value = choice.def.stat==='domainValue' ? DOMAIN_VALUE_GAINS[rarity] : quantize(choice.def, choice.def.base * RARITY_MUL[rarity]);
  return { ...choice, rarity, value, text: formatAttrDelta(choice.def, value) };
}

/** 旧版预览和计税。正式预览与确认共用 AttributeOffers.resolveOffer。 */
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

// 上面的旧卡表与换算仍供历史断点使用。正式发放、刷新与确认见 growth/AttributeRuntime。
