import type { Talent } from "../core/types";
import type { MageElement } from "./mageBalance";
export type { MageElement };

/**
 * 元素法师 v2（docs/elemental-mage-rework.md）的规则数据。
 *
 * 这里只放**可被 UI 与 Core 共同读取的规则与系数**；伤害公式仍在
 * DamageMath / DamageSystem，系统文件只引用本表的键。
 *
 * v185 P1：法杖等级、每 4 次施法轮盘、Lv1/4/7 元素、A/B 套装、
 * 六反应与六专精、分影/双影协奏；回响/普通池/三环/反应终章/棱镜终极已移除。
 * v186 P2a：Lv12 元素大法师、4 拍节奏、六反应解锁与副顺序；主强专属形态在 P2b。
 */

export type MageSuit = "A" | "B";
/** 元素大法师的 4 拍类型：副1/副2、主基础、主强。 */
export type MageBeatKind = "sub" | "main" | "mainStrong";

export type MageReactionId =
  | "quench"
  | "melt"
  | "overload"
  | "blaze"
  | "superconduct"
  | "frostbind";

export type MageUpgradeId =
  | "tempo"
  | "prismRare"
  | "prismEpic"
  | "specQuench"
  | "specMelt"
  | "specOverload"
  | "specBlaze"
  | "specSuperconduct"
  | "specFrostbind"
  | "splitShadow"
  | "splitShadowPlus"
  | "grandmaster";

export interface MageElementDef {
  readonly id: MageElement;
  readonly name: string;
  readonly ico: string;
  readonly color: string;
  /** 相对「元素伤害基准」的直伤倍率。 */
  readonly damageMul: number;
  readonly statusName: string;
  readonly desc: string;
}

export const MAGE_ELEMENTS: Record<MageElement, MageElementDef> = {
  fire: {
    id: "fire",
    name: "火",
    ico: "🔥",
    color: "#ff6a2b",
    damageMul: 0.6,
    statusName: "灼烧",
    desc: "火系直伤倍率 60%。灼烧最多 3 层，每层独立持续 3.25 秒，满层不刷新。每 0.5 秒一起结算，每层造成当前元素基准 20% 的伤害。急淬或超载会消耗灼烧。",
  },
  frost: {
    id: "frost",
    name: "冰",
    ico: "❄️",
    color: "#9fe1ff",
    damageMul: 1,
    statusName: "凝冰",
    desc: "冰系直伤倍率 100%。每层凝冰减速 5%，持续 3 秒。叠到 2 层时两层刷新到 6 秒，3 层冻结 1.5 秒。冻结或霜牢期间暂停计时。首领只减速。融化或超导会消耗凝冰。",
  },
  lightning: {
    id: "lightning",
    name: "雷",
    ico: "⚡",
    color: "#c07bff",
    damageMul: 0.8,
    statusName: "雷印",
    desc: "雷系直伤倍率 80%。命中施加雷印和麻痹，首领免疫麻痹。目标存活时有 30% 概率连锁至最多 3 名其他敌人，各受元素基准 40% 的伤害。",
  },
};

export const MAGE_ELEMENT_ORDER: readonly MageElement[] = [
  "fire",
  "frost",
  "lightning",
];

export interface MageReactionDef {
  readonly id: MageReactionId;
  readonly name: string;
  readonly from: MageElement;
  readonly to: MageElement;
  readonly suit: MageSuit;
  readonly color: string;
  /** 选卡先解释收益，完整倍率与例外在属性页、图鉴查看。 */
  readonly effect: string;
  readonly desc: string;
}

export const MAGE_REACTIONS: Record<MageReactionId, MageReactionDef> = {
  quench: {
    id: "quench",
    name: "急淬",
    from: "fire",
    to: "frost",
    suit: "A",
    color: "#9fe1ff",
    effect: "冰击消耗灼烧，本次及脆化期间反应伤害提高 15%。",
    desc: "冰击消耗灼烧，使敌人脆化 4 秒。本次及期间的反应伤害提高 15%。每层灼烧造成 80% 伤害，敌人存活时尝试留下 1 层凝冰。",
  },
  melt: {
    id: "melt",
    name: "融化",
    from: "frost",
    to: "fire",
    suit: "B",
    color: "#e8f7ff",
    effect: "火击消耗凝冰并解冻，层数越多伤害越高。",
    desc: "火击消耗凝冰，每层造成 95% 伤害。解除冻结或霜牢，留下 1 层灼烧。",
  },
  overload: {
    id: "overload",
    name: "超载",
    from: "fire",
    to: "lightning",
    suit: "B",
    color: "#ff9a3d",
    effect: "雷击引爆全部灼烧，层数越多伤害越高。",
    desc: "雷击引爆灼烧，每层造成 125% 伤害。存活目标留下雷印。闪电链不会引爆灼烧。",
  },
  blaze: {
    id: "blaze",
    name: "裂焰",
    from: "lightning",
    to: "fire",
    suit: "A",
    color: "#ff6a2b",
    effect: "火击引爆雷印，最多波及附近 3 个敌人。",
    desc: "火击引爆雷印，主目标受到 120% 伤害并获得 1 层灼烧。附近最多 3 名敌人各受 60% 伤害，优先波及带雷印的敌人，不消耗旁人的雷印。",
  },
  superconduct: {
    id: "superconduct",
    name: "超导",
    from: "frost",
    to: "lightning",
    suit: "A",
    color: "#d9a6ff",
    effect: "雷击消耗凝冰，本体必定连锁并多跳 1 次。",
    desc: "雷击消耗凝冰并解除冻结，保留霜牢。每层造成 45% 伤害。本体法阵必定触发闪电链，多跳 1 次，沿途施加雷印。棱镜与残影不会连锁。",
  },
  frostbind: {
    id: "frostbind",
    name: "霜缚",
    from: "lightning",
    to: "frost",
    suit: "B",
    color: "#57e6ff",
    effect: "冰击消耗雷印，用霜牢困敌。首领免疫霜牢。",
    desc: "冰击消耗雷印，造成 40% 反应伤害。已冻结时保留凝冰并转为霜牢。霜牢困住敌人，受直接攻击会延长时间。首领免疫霜牢。",
  },
};

const PAIR_REACTIONS: Record<string, MageReactionId> = {
  "fire>frost": "quench",
  "frost>fire": "melt",
  "fire>lightning": "overload",
  "lightning>fire": "blaze",
  "frost>lightning": "superconduct",
  "lightning>frost": "frostbind",
};

/** 按元素方向查反应；未定义方向返回 null。 */
export function reactionForPair(
  from: MageElement,
  to: MageElement,
): MageReactionId | null {
  return PAIR_REACTIONS[`${from}>${to}`] ?? null;
}

/** 反应统一显示「名称（元素→元素）」。 */
export function reactionLabel(id: MageReactionId): string {
  const r = MAGE_REACTIONS[id];
  return `${r.name}（${MAGE_ELEMENTS[r.from].name}→${MAGE_ELEMENTS[r.to].name}）`;
}

/** 元素显示名。 */
export function elementName(el: MageElement): string {
  return MAGE_ELEMENTS[el].name;
}

/** 元素轮盘顺序文本，例如「火 → 冰 → 雷」。 */
export function elementOrderLabel(elements: readonly MageElement[]): string {
  return elements.map(elementName).join(" → ");
}

/**
 * 法杖等级表。索引 = 等级 - 1；`xpToNext` 为升级所需经验，满级为 null。
 *
 * v185 P1：元素在 Lv1/4/7；Lv2 固定咏唱调律，Lv3 基础棱镜，Lv5/8/9
 * 反应专精，Lv10/11 分影/双影协奏，Lv12 为元素大法师觉醒。
 * 经验来源：本体法阵锁定目标并完成施法 +1。
 */
export interface StaffLevelDef {
  readonly xpToNext: number | null;
  readonly note: string;
}

export const STAFF_LEVELS: readonly StaffLevelDef[] = [
  { xpToNext: 12, note: "选择第一元素" },
  { xpToNext: 24, note: "固定：咏唱调律" },
  { xpToNext: 32, note: "元素棱镜（基础）" },
  { xpToNext: 40, note: "选择第二元素，学会首个反应" },
  { xpToNext: 48, note: "强化首个反应" },
  { xpToNext: 56, note: "元素棱镜·史诗" },
  { xpToNext: 64, note: "选择第三元素，补齐两个反应" },
  { xpToNext: 65, note: "随机强化一个新反应" },
  { xpToNext: 66, note: "强化剩下的反应" },
  { xpToNext: 67, note: "分影" },
  { xpToNext: 68, note: "双影协奏" },
  { xpToNext: null, note: "元素大法师觉醒：选择主元素" },
];

/** 每次成功施法获得的法杖经验。 */
export const STAFF_XP_PER_CAST = 1;

/** 每 4 次成功施法切换元素；反应触发条件不变。 */
export const MAGE_CASTS_PER_ELEMENT = 4;

export interface MageStaffUpgradeDef {
  readonly id: MageUpgradeId;
  readonly name: string;
  readonly ico: string;
  readonly desc: string;
}

export interface MageSpecializationDef extends MageStaffUpgradeDef {
  readonly reaction: MageReactionId;
}

/** 六种反应专精：全部由法杖等级成长发放，不进三选一天赋池。 */
export const MAGE_SPECIALIZATIONS: Record<
  MageReactionId,
  MageSpecializationDef
> = {
  quench: {
    reaction: "quench",
    id: "specQuench",
    name: "余寒",
    ico: "❄️",
    desc: "急淬后脆化 4→6 秒；向 60px 内 1 个敌人传播 1 层凝冰（不触发反应）",
  },
  melt: {
    reaction: "melt",
    id: "specMelt",
    name: "余炽",
    ico: "♨️",
    desc: "融化后多施加 1 层灼烧。若目标正被冰冻或困在霜牢中，融化伤害提高 20%，并保留 0.5 秒控制。",
  },
  overload: {
    reaction: "overload",
    id: "specOverload",
    name: "雷爆",
    ico: "⚡",
    desc: "超载后目标获得 1 层雷印；击杀时向 80px 内最多 2 个敌人传播 1 层灼烧（不触发反应）",
  },
  blaze: {
    reaction: "blaze",
    id: "specBlaze",
    name: "焰尾扩散",
    ico: "🔥",
    desc: "裂焰小爆炸范围 +20%、目标 +1；溅射目标获得 1 层灼烧",
  },
  superconduct: {
    reaction: "superconduct",
    id: "specSuperconduct",
    name: "霜雷共振",
    ico: "❄⚡",
    desc: "超导链额外 +1 跳、链伤害 +15%",
  },
  frostbind: {
    reaction: "frostbind",
    id: "specFrostbind",
    name: "霜牢碎裂",
    ico: "🧊",
    desc: "霜牢自然结束或被融化时，向目标及附近 2 个敌人传播 2 层凝冰",
  },
};

/** 专精的数值配置；消费点在 ElementSystem。 */
export const MAGE_SPEC_VALUES = {
  quench: {
    brittleBonus: 2,
    spreadStacks: 1,
    spreadRadius: 60,
    spreadTargets: 1,
  },
  melt: {
    extraBurn: 1,
    controlledBonus: 0.2,
    controlExtend: 0.5,
  },
  overload: {
    shockStacks: 1,
    deathSpreadBurn: 1,
    deathSpreadTargets: 2,
    deathSpreadRadius: 80,
  },
  blaze: { radiusMul: 1.2, extraTargets: 1, burnStacks: 1 },
  superconduct: { extraJumps: 1, damageBonus: 0.15 },
  frostbind: { targets: 2, stacks: 2, radius: 80 },
} as const;

const PRISM = {
  life: 6,
  rareBudget: 0.6,
  rareCharges: 2,
  epicBudget: 0.8,
  epicCharges: 2,
  /** A 套装在棱镜周围寻找两个怪群的范围。 */
  searchRange: 140,
  /** 两个折射落点之间的最小距离。 */
  minSep: 50,
} as const;

export const PRISM_TARGETS = "选第二元素前集中在主法阵。A 套装最多分两处，平分伤害。B 套装集中在主法阵。";
export const MAGE_REACTION_SOURCES = "每次施法，本体与棱镜对同一目标合计最多触发一次反应。两影各有一次，依次使用当时的附着。新施法重新判断，连锁、强化落点、持续伤害和传播不触发。";

export const MAGE_STAFF_UPGRADES: readonly MageStaffUpgradeDef[] = [
  {
    id: "tempo",
    name: "咏唱调律",
    ico: "🎼",
    desc: "施法速度 +5%；法阵范围 +10%",
  },
  {
    id: "prismRare",
    name: "元素棱镜",
    ico: "💠",
    desc: `每完成 ${MAGE_CASTS_PER_ELEMENT} 次施法留下棱镜，持续 ${PRISM.life} 秒。随后可折射 ${PRISM.rareCharges} 次，每次造成当前元素 ${PRISM.rareBudget * 100}% 的伤害。${PRISM_TARGETS}`,
  },
  {
    id: "prismEpic",
    name: "元素棱镜·史诗",
    ico: "🔷",
    desc: `每次折射伤害由 ${PRISM.rareBudget * 100}% 提高至 ${PRISM.epicBudget * 100}%，可折射 ${PRISM.epicCharges} 次。${PRISM_TARGETS}`,
  },
  ...Object.values(MAGE_SPECIALIZATIONS),
  {
    id: "splitShadow",
    name: "分影",
    ico: "👥",
    desc: "每轮第 2 次施法，左右残影各用另一种元素协助。法阵半径为本体的 80%，只施加状态和触发反应，反应伤害为正常的 60%。",
  },
  {
    id: "splitShadowPlus",
    name: "双影协奏",
    ico: "👥",
    desc: "左右残影常驻，每轮第 2 和第 4 次施法都能协助。法阵与本体同大，仍无直接伤害，反应伤害提高到正常的 80%。每个残影可独立触发反应，无需等待。",
  },
  {
    id: "grandmaster",
    name: "元素大法师",
    ico: "✧",
    desc: "法杖 Lv.12 选定主元素，学会全部六种反应，保留已有三项专精。每轮先各施放一次副元素（×0.8），再施放主元素（×1.3）和强化主元素（×1.6）。休整时可交换两个副元素的顺序。两影从当拍元素起依次接力，A 套沿火→冰→雷→火，B 套沿火→雷→冰→火。",
  },
];

/** 法杖等级成长最多可得项：Lv2–12 共 9 项（Lv4/7 为元素选择）。 */
export const MAGE_UPGRADE_SLOTS = 9;

/** 强化定义查询：C 面板展示名称与描述。 */
export function mageUpgradeInfo(
  id: MageUpgradeId,
): { name: string; desc: string } | null {
  const def = MAGE_STAFF_UPGRADES.find((u) => u.id === id);
  return def ? { name: def.name, desc: def.desc } : null;
}

/** 所有法杖强化 id → 显示名；UI 与提示共用。 */
export function mageUpgradeName(id: MageUpgradeId): string {
  return MAGE_STAFF_UPGRADES.find((u) => u.id === id)?.name ?? id;
}

export const ELEMENTAL_MAGE = {
  burn: {
    stackCap: 3,
    duration: 3.25,
    tick: 0.5,
    damagePerLayer: 0.2,
  },
  frost: {
    stackCap: 3,
    slowPerStack: 0.05,
    duration1: 3,
    duration2: 6,
    freezeDuration: 1.5,
  },
  paralyze: {
    duration: 3,
    attackSlow: 0.3,
    moveSlow: 0.1,
  },
  shock: {
    duration: 4,
  },
  brittle: {
    duration: 4,
    reactionBonus: 0.15,
  },
  frostLock: {
    duration: 2,
    extend: 0.4,
    maxDuration: 4.5,
    extendIcd: 0.2,
  },
  chain: {
    chance: 0.3,
    jumps: 3,
    damageMul: 0.4,
    range: 90,
    superconductJumps: 4,
  },
  reaction: {
    /** 反应后留下的触发元素附着层数；急淬不再额外挂 2 层。 */
    carryOverStacks: 1,
    quenchPerBurn: 0.8,
    meltPerFrost: 0.95,
    overloadPerBurn: 1.25,
    blazeMain: 1.2,
    blazeSplash: 0.6,
    blazeSplashCount: 3,
    blazeSplashRadius: 80,
    /** 超导：按凝冰层数结算的低倍率反应伤害（同时保留闪电链）。 */
    superconductPerFrost: 0.45,
    /** 霜缚：固定低倍率反应伤害（雷印为单层标记）。 */
    frostbindPerShock: 0.4,
  },
  death: {
    /** 死亡传播：带附着的敌人死亡时，向附近最多 2 个敌人传播 1 层最近附着。 */
    spreadRadius: 90,
    spreadTargets: 2,
    spreadStacks: 1,
  },
  prism: PRISM,
  tempo: {
    castSpeed: 0.05,
    /** 法阵范围（半径乘区）。 */
    circleRange: 0.1,
  },
  /** Lv12 元素大法师：4 拍倍率 + 三种主强形态。 */
  grandmaster: {
    subDamageMul: 0.8,
    mainDamageMul: 1.3,
    mainStrongDamageMul: 1.6,
    forms: {
      fire: {
        name: "陨火天降",
        delay: 0.55,
        radiusMul: 2.2,
        damageMul: 1,
        burnStacks: 2,
        ground: {
          duration: 3,
          tick: 0.5,
          radiusMul: 0.9,
          tickDamageMul: 0.15,
        },
      },
      frost: {
        name: "极寒新星",
        // 60 Hz 固定步，强冰释放当步为 0。
        delaySteps: [11, 15, 19],
        pointRadiusMul: 0.75,
        pointDamageMul: 0.5,
        frostStacks: 2,
        field: {
          duration: 2.5,
          radiusMul: 1.2,
          slowT: 0.4,
          slowF: 0.35,
        },
      },
      lightning: {
        name: "雷暴",
        radiusMul: 1.8,
        maxTargets: 5,
        damageMul: 0.6,
      },
    },
  },
  shadow: {
    /** 基础分影：法阵半径 / 反应伤害倍率。 */
    radiusMulBasic: 0.8,
    reactionScaleBasic: 0.6,
    /** 双影协奏：法阵半径 / 反应伤害倍率。 */
    radiusMulPlus: 1,
    reactionScalePlus: 0.8,
    lifetime: 0.35,
    /** 两个残影与主角的横向间距。 */
    offset: 12,
    /** A 套装寻找两个不同目标点的搜索范围与最小间距。 */
    searchRange: 150,
    minSep: 50,
  },
} as const;

/** v177–v180 元素使玩家三选一构筑卡的规则与初始占位数值。 */
export const MAGE_BUILD = {
  rotation: {
    name: "轮转",
    reactionBonus: 0.2,
  },
  charge: {
    name: "满印成势",
    layers: 3,
    reactionBonus: 0.2,
  },
  pierce: {
    name: "破法",
    resistancePen: 0.15,
  },
} as const;

/**
 * 元素选择面板的伪卡。它们**不进 UPGRADES**，只在法杖 Lv.1/4/7/12 的
 * 强制选择里作为 `slots` 展示；选择结果写入 GameCore.mageElements，
 * 不写 upCounts/picks。
 */
export const MAGE_ELEMENT_CHOICES: readonly Talent[] = MAGE_ELEMENT_ORDER.map(
  (el) => {
    const def = MAGE_ELEMENTS[el];
    return {
      n: `元素·${def.name}`,
      ico: def.ico,
      t: 0,
      cat: "元素",
      slot: "元素",
      layer: 1,
      prof: "mage",
      d: def.desc,
      max: 1,
      pv: () => `${Math.round(def.damageMul * 100)}% 元素伤害`,
      f: () => {},
      cur: () => def.name,
    };
  },
);

/** 伪卡名 → 元素。 */
export function elementOfChoice(cardName: string): MageElement | null {
  for (const el of MAGE_ELEMENT_ORDER) {
    if (`元素·${MAGE_ELEMENTS[el].name}` === cardName) return el;
  }
  return null;
}
