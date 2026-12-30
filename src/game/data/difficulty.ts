/**
 * A + C 透明平衡架构（WP-07）。
 *
 * 彻底移除旧版默认的 5%「隐蔽属性品质 DR」与 `prof === "shooter"` 职业双标黑箱；
 * 全职业 7 把武器共用同一套明示规则：
 * - 方案 A（深渊阶段世界规则，W21–W30 及无尽 W31+）：
 *   第 21 波起进入「深渊狂潮」，怪物按温和线性斜坡获得基础深渊韧性与攻血甲成长，
 *   并施加明示的「深渊腐化（healingEfficiency）」，温和衰减治疗与吸血效率（1.0 → 0.70）。
 * - 方案 C（显性难度阶梯 Tier 0–5 + 可选挑战词条「命运税」）：
 *   玩家可在开局主动选择 Tier 0（标准）~ Tier 5（绝境）并可选勾选「命运税」。
 *   未勾选命运税时，qualityScore 偏离完全不生效；勾选后正向品质偏离透明转化为敌人强化，
 *   完成残片里程碑时以本局契约结算额外回报。
 *
 * DR 在伤害管线最后统一乘算一次（含 true / 百分比生命伤害与 DoT），与护甲/抗性/tough 正交。
 */

export const STANDARD_VICTORY_WAVE = 30;
export const ABYSS_START_WAVE = 21;
export const ABYSS_FULL_WAVE = 30;
export const MIN_HEALING_EFFICIENCY = 0.4;
/** 命运税契约的局外残片回报加成，每个里程碑独立取整。 */
export const FATE_TAX_REWARD_BONUS = 0.35;

export type DifficultyTier = 0 | 1 | 2 | 3 | 4 | 5;
export const MAX_DIFFICULTY_TIER: DifficultyTier = 5;

/** 方案 A：W21–W30 全职业统一的深渊狂潮世界规则（W31+ 封顶维持）。 */
export const ABYSS_RULES = Object.freeze({
  startWave: ABYSS_START_WAVE,
  fullWave: ABYSS_FULL_WAVE,
  /** 基础深渊韧性上限（15% DR，取代原仅针对射手的隐蔽 32% DR）。 */
  drMax: 0.15,
  /** 敌人生命额外成长上限（+25%，W20+ 首领按 BOSS_HP_GROWTH 独立翻倍）。 */
  hpMax: 0.25,
  /** 敌人攻击额外成长上限（+25%）。 */
  attackMax: 0.25,
  /** 敌人护甲 flat 追加上限（+10）。 */
  armorMax: 10,
  /** 深渊腐化：治疗/吸血效率最大衰减比例（0.30 → 70% 效率）。 */
  healingDecayMax: 0.3,
  /** 击杀经验补偿上限（+15%）。 */
  xpMax: 0.15,
});

/** 方案 C：可选挑战词条「命运税」规则（仅在勾选 fateTax 时生效）。 */
export const FATE_TAX_RULES = Object.freeze({
  /** 每 1 点正向品质偏离对应的 DR / HP / 攻击加成。 */
  drPerPoint: 0.01,
  drMax: 0.12,
  hpPerPoint: 0.03,
  hpMax: 0.35,
  attackPerPoint: 0.015,
  attackMax: 0.2,
  rewardBonus: FATE_TAX_REWARD_BONUS,
});

export interface DifficultyTierConfig {
  readonly tier: DifficultyTier;
  readonly name: string;
  readonly shortLabel: string;
  /** 敌人生命额外比例（叠加在深渊规则之外）。 */
  readonly hpBonus: number;
  /** 精英额外生命比例（乘算）。 */
  readonly eliteHpBonus: number;
  /** 第 10 波首领替换普通难度生命加成，仍叠加命运税。 */
  readonly firstBossHpBonus: number;
  /** 敌人攻击额外比例。 */
  readonly attackBonus: number;
  /** 敌人移速额外比例。 */
  readonly speedBonus: number;
  /** 敌人额外护甲（flat）。 */
  readonly armorAdd: number;
  /** 阶层固有韧性 DR（Tier 0–2 为 0）。 */
  readonly drBonus: number;
  /** 深渊腐化加深比例（随深渊进度生效）。 */
  readonly abyssHealingDecayBonus: number;
  /** 精英词缀生效起始波次（默认 8；Tier 2+ 提前至 4）。 */
  readonly eliteAffixFrom: number;
  /** 击杀经验奖励加成。 */
  readonly xpBonus: number;
  /** 面向玩家的清晰摘要文本。 */
  readonly summary: string;
  /** 选人页的阶层规则。各阶层的深渊预告统一按实际难度解析。 */
  readonly rules: readonly string[];
}

export const DIFFICULTY_TIERS: readonly DifficultyTierConfig[] = [
  {
    tier: 0,
    name: "标准",
    shortLabel: "T0 标准",
    hpBonus: 0,
    eliteHpBonus: 0,
    firstBossHpBonus: 0,
    attackBonus: 0,
    speedBonus: 0,
    armorAdd: 0,
    drBonus: 0,
    abyssHealingDecayBonus: 0,
    eliteAffixFrom: 8,
    xpBonus: 0,
    summary: "标准规则，W21 起进入深渊狂潮",
    rules: [
      "W1–20 标准强度",
      "W8 起精英获得额外能力（词缀）",
    ],
  },
  {
    tier: 1,
    name: "进阶",
    shortLabel: "T1 进阶",
    hpBonus: 0.12,
    eliteHpBonus: 0.03,
    firstBossHpBonus: 0.05,
    attackBonus: 0.06,
    speedBonus: 0.03,
    armorAdd: 2,
    drBonus: 0,
    abyssHealingDecayBonus: 0.04,
    eliteAffixFrom: 8,
    xpBonus: 0.05,
    summary: "敌人小幅强化，W30 治疗和吸血降低 34%",
    rules: [
      "普通怪与精英生命 +12% · 攻击 +6% · 护甲 +2 · 移速 +3%",
      "精英生命另乘 1.03 · W10 首领生命 +5% · 击杀经验 +5%",
      "W8 起精英获得额外能力（词缀）",
    ],
  },
  {
    tier: 2,
    name: "苦难",
    shortLabel: "T2 苦难",
    hpBonus: 0.25,
    eliteHpBonus: 0.06,
    firstBossHpBonus: 0.1,
    attackBonus: 0.12,
    speedBonus: 0.06,
    armorAdd: 4,
    drBonus: 0,
    abyssHealingDecayBonus: 0.08,
    eliteAffixFrom: 4,
    xpBonus: 0.1,
    summary: "精英从 W4 起获得额外能力，敌潮全面增强",
    rules: [
      "普通怪与精英生命 +25% · 攻击 +12% · 护甲 +4 · 移速 +6%",
      "精英生命另乘 1.06 · W10 首领生命 +10% · 击杀经验 +10%",
      "W4 起精英获得额外能力（词缀）",
    ],
  },
  {
    tier: 3,
    name: "噩梦",
    shortLabel: "T3 噩梦",
    hpBonus: 0.4,
    eliteHpBonus: 0.09,
    firstBossHpBonus: 0.15,
    attackBonus: 0.18,
    speedBonus: 0.09,
    armorAdd: 6,
    drBonus: 0.04,
    abyssHealingDecayBonus: 0.12,
    eliteAffixFrom: 4,
    xpBonus: 0.15,
    summary: "敌人基础减伤 4%，精英从 W4 起获得额外能力",
    rules: [
      "普通怪与精英生命 +40% · 攻击 +18% · 护甲 +6 · 移速 +9%",
      "精英生命另乘 1.09 · W10 首领生命 +15% · 击杀经验 +15%",
      "敌人基础减伤 4% · W4 起精英获得额外能力（词缀）",
    ],
  },
  {
    tier: 4,
    name: "炼狱",
    shortLabel: "T4 炼狱",
    hpBonus: 0.55,
    eliteHpBonus: 0.12,
    firstBossHpBonus: 0.2,
    attackBonus: 0.24,
    speedBonus: 0.12,
    armorAdd: 8,
    drBonus: 0.08,
    abyssHealingDecayBonus: 0.16,
    eliteAffixFrom: 4,
    xpBonus: 0.2,
    summary: "敌人基础减伤 8%，W30 治疗和吸血降低 46%",
    rules: [
      "普通怪与精英生命 +55% · 攻击 +24% · 护甲 +8 · 移速 +12%",
      "精英生命另乘 1.12 · W10 首领生命 +20% · 击杀经验 +20%",
      "敌人基础减伤 8% · W4 起精英获得额外能力（词缀）",
    ],
  },
  {
    tier: 5,
    name: "绝境",
    shortLabel: "T5 绝境",
    hpBonus: 0.75,
    eliteHpBonus: 0.15,
    firstBossHpBonus: 0.25,
    attackBonus: 0.3,
    speedBonus: 0.16,
    armorAdd: 11,
    drBonus: 0.12,
    abyssHealingDecayBonus: 0.2,
    eliteAffixFrom: 4,
    xpBonus: 0.25,
    summary: "敌人基础减伤 12%，W30 治疗和吸血降低 50%",
    rules: [
      "普通怪与精英生命 +75% · 攻击 +30% · 护甲 +11 · 移速 +16%",
      "精英生命另乘 1.15 · W10 首领生命 +25% · 击杀经验 +25%",
      "敌人基础减伤 12% · W4 起精英获得额外能力（词缀）",
    ],
  },
];

export interface DifficultyOptions {
  readonly tier?: DifficultyTier;
  readonly fateTax?: boolean;
}

export interface DifficultyState {
  readonly tier: DifficultyTier;
  readonly tierName: string;
  readonly fateTax: boolean;
  /** 是否处于深渊狂潮阶段（W21+）。 */
  readonly inAbyss: boolean;
  /** 深渊阶段进度（W20 及以前为 0，W30+ 封顶为 1）。 */
  readonly abyssProgress: number;
  /** 敌人生命最终倍率（不含首领独立翻倍曲线）。 */
  readonly hpMul: number;
  /** 精英额外生命倍率（乘算）。 */
  readonly eliteHpMul: number;
  /** 首领本体的难度生命倍率。W20 起独立生命表不叠加难度或命运税。 */
  readonly bossHpMul: number;
  /** 敌人攻击最终倍率。 */
  readonly attackMul: number;
  /** 敌人移速最终倍率。 */
  readonly speedMul: number;
  /** 敌人护甲 flat 追加。 */
  readonly armorAdd: number;
  /** 精英词缀生效起始波次。 */
  readonly eliteAffixFrom: number;
  /** 深渊韧性 DR（W21–30 渐进）。 */
  readonly abyssDr: number;
  /** 难度阶层固有 DR。 */
  readonly tierDr: number;
  /** 命运税正向品质偏离转换的 DR；未勾选命运税恒为 0。 */
  readonly qualityDr: number;
  /** 非命运税固定 DR（abyssDr + tierDr 乘法合成）。 */
  readonly baseDr: number;
  /** 三项乘法叠加后的总 DR。 */
  readonly totalDr: number;
  /** 最终伤害乘区：1 - totalDr。 */
  readonly damageTakenMul: number;
  /** 有效治疗与吸血效率（1.0 → 0.70，高难最低 0.50）。 */
  readonly healingEfficiency: number;
  /** 深渊腐化比例：1 - healingEfficiency。 */
  readonly healingDecay: number;
  /** 击杀经验倍率。 */
  readonly xpMul: number;
  /** 命运税正向品质偏离（未启用时恒为 0）。 */
  readonly fateTaxPositiveQuality: number;
  /** 命运税附加生命比例。 */
  readonly fateTaxHpBonus: number;
  /** 命运税附加攻击比例。 */
  readonly fateTaxAttackBonus: number;
}

/** UI 与开波提示共用同一精度，小额命运税不能显示为零。 */
export function difficultyPercent(value: number): string {
  const percent = Number((value * 100).toFixed(2));
  return value > 0 && percent === 0 ? "<0.01%" : `${percent}%`;
}

/** 休整、开波和属性面板共用。只列生效项，减伤取阶层、深渊与命运税合成后的值。 */
export function difficultyEffects(diff: DifficultyState): string[] {
  const effects: string[] = [];
  if (diff.totalDr > 0) effects.push(`敌人减伤 ${difficultyPercent(diff.totalDr)}`);
  if (diff.healingDecay > 0) effects.push(`治疗和吸血 -${difficultyPercent(diff.healingDecay)}`);
  return effects;
}

function ramp(value: number, from: number, full: number): number {
  if (full <= from) return value >= full ? 1 : 0;
  return Math.max(0, Math.min(1, (value - from) / (full - from)));
}

export function normalizeDifficultyTier(value: number): DifficultyTier {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.max(0, Math.min(MAX_DIFFICULTY_TIER, Math.round(value)));
  return clamped as DifficultyTier;
}

export function difficultyTierConfig(tier: DifficultyTier): DifficultyTierConfig {
  return DIFFICULTY_TIERS[normalizeDifficultyTier(tier)];
}

/**
 * 纯函数：计算当前波次与难度阶层下的有效治疗/吸血效率（1.0 → 0.70，高难最低 0.50）。
 * 供 CombatSystem / PlayerSystem / ProgressionSystem / 武器吸血路径统一调用。
 */
export function resolveHealingEfficiency(
  wave: number,
  tier: DifficultyTier = 0,
): number {
  const cfg = difficultyTierConfig(tier);
  const abyssProgress = ramp(wave, ABYSS_RULES.startWave - 1, ABYSS_RULES.fullWave);
  if (abyssProgress <= 0) return 1;
  const decay = (ABYSS_RULES.healingDecayMax + cfg.abyssHealingDecayBonus) * abyssProgress;
  return Math.max(MIN_HEALING_EFFICIENCY, Math.min(1, 1 - decay));
}

/**
 * 解析当前波次的透明难度状态。全职业统一，无职业双标分支。
 * 仅当 `options.fateTax === true` 时，`qualityScore` 的正偏离才会转化为敌人强化。
 */
export function resolveDifficulty(
  wave: number,
  qualityScore: number,
  options: DifficultyOptions = {},
): DifficultyState {
  const tier = normalizeDifficultyTier(options.tier ?? 0);
  const cfg = DIFFICULTY_TIERS[tier];
  const fateTax = options.fateTax === true;
  const inAbyss = wave >= ABYSS_RULES.startWave;
  const abyssProgress = ramp(wave, ABYSS_RULES.startWave - 1, ABYSS_RULES.fullWave);

  const positiveQuality = fateTax ? Math.max(0, qualityScore) : 0;
  const fateTaxDr = fateTax
    ? Math.min(FATE_TAX_RULES.drMax, positiveQuality * FATE_TAX_RULES.drPerPoint)
    : 0;
  const fateTaxHpBonus = fateTax
    ? Math.min(FATE_TAX_RULES.hpMax, positiveQuality * FATE_TAX_RULES.hpPerPoint)
    : 0;
  const fateTaxAttackBonus = fateTax
    ? Math.min(
        FATE_TAX_RULES.attackMax,
        positiveQuality * FATE_TAX_RULES.attackPerPoint,
      )
    : 0;

  const abyssDr = ABYSS_RULES.drMax * abyssProgress;
  const tierDr = cfg.drBonus;
  const baseDr = 1 - (1 - abyssDr) * (1 - tierDr);
  const totalDr = 1 - (1 - baseDr) * (1 - fateTaxDr);
  const healingEfficiency = resolveHealingEfficiency(wave, tier);

  return {
    tier,
    tierName: cfg.name,
    fateTax,
    inAbyss,
    abyssProgress,
    hpMul:
      (1 + ABYSS_RULES.hpMax * abyssProgress) *
      (1 + cfg.hpBonus) *
      (1 + fateTaxHpBonus),
    eliteHpMul: 1 + cfg.eliteHpBonus,
    bossHpMul: wave === 10 ? (1 + cfg.firstBossHpBonus) * (1 + fateTaxHpBonus) : 1,
    attackMul:
      (1 + ABYSS_RULES.attackMax * abyssProgress) *
      (1 + cfg.attackBonus) *
      (1 + fateTaxAttackBonus),
    speedMul: 1 + cfg.speedBonus,
    armorAdd: ABYSS_RULES.armorMax * abyssProgress + cfg.armorAdd,
    eliteAffixFrom: cfg.eliteAffixFrom,
    abyssDr,
    tierDr,
    qualityDr: fateTaxDr,
    baseDr,
    totalDr,
    damageTakenMul: 1 - totalDr,
    healingEfficiency,
    healingDecay: 1 - healingEfficiency,
    xpMul: (1 + ABYSS_RULES.xpMax * abyssProgress) * (1 + cfg.xpBonus),
    fateTaxPositiveQuality: positiveQuality,
    fateTaxHpBonus,
    fateTaxAttackBonus,
  };
}
