/**
 * combatBalance.ts —— 战斗数值常量。
 *
 * 两部分来源：
 * - Combat Foundation v1 试验基准（S1）：armorK=50 与元素抗性 75% 上限是
 *   v1 试验基准，不是平衡验证后的最终定值；S3 启用真实数值前须复核
 *   （docs/pixel-rogue-combat-foundation-v1.md §3.2）。
 * - Issue #38-#45 平衡批次系数：DamageMath.ts 的纯函数消费本表，
 *   DamageSystem 管线同样只读这里，调用点保持稳定。
 *
 * 每个系数标注来源，未经平衡批准不得修改。
 */
/** 同次居合三条影路共享首段原始伤害，每敌限一次，真身独立。 */
export const SHADOW_DAMAGE_RATIO = 1.5;
/** 终极单独使用开招攻击力。回身、留守使用相同的路径和环斩倍率。 */
export const SHADOW_ART_DAMAGE = { weave: 1.85, path: 15, ring: 7 } as const;

export const BLADE_DAMAGE = {
  place: 0.15, early: 0.2, late: 0.1, burst: 1, splash: 0.5,
  fullHits: 5, burstEvery: 5, splashLimit: 2,
} as const;

export interface CombatBalance {
  /** —— Combat Foundation S1（§3.2 减伤公式） —— */
  /** 物理、能量和引力共用的护甲系数。 */
  armorK: number;
  /** 元素抗性减伤上限（比例） */
  resistanceCap: number;
  /** 元素抗性下限（负值 = 弱点，对应元素伤害按 1 - res 放大；-0.5 即最多 +50%） */
  resistanceFloor: number;
  /** 通用减伤（韧性 tough）上限 */
  toughCap: number;

  /** —— Issue #38-#45 平衡批次 —— */
  /** #45 陨星：伤害系数（重做后） */
  meteorBase: number;
  meteorPerLevel: number;
  /** #43 护盾破碎反震 */
  shieldShock: number;
  /** #42 灼烧叠层 */
  burnDpsPerStack: number;
  /** #45 焦土燃烧 */
  burnGroundDps: number;
  /** #36 多弹道动态散布 */
  spreadMin: number;
  spreadMax: number;
  spreadRampTargets: number;
  spreadDetectRadius: number;
}
export const COMBAT_BALANCE: CombatBalance = {
  armorK: 50,
  resistanceCap: 0.75,
  resistanceFloor: -0.5,
  toughCap: 0.6,

  meteorBase: 3,
  meteorPerLevel: 8,
  shieldShock: 2,
  burnDpsPerStack: 0.1,
  burnGroundDps: 0.2,
  spreadMin: 0.04,
  spreadMax: 0.16,
  spreadRampTargets: 4,
  spreadDetectRadius: 110,
};

/** 玩家各系单独封顶，怪物与通用计算器仍使用原抗性上限。 */
export const PLAYER_DEFENSE: CombatBalance = { ...COMBAT_BALANCE, resistanceCap: 0.5 };
export const PLAYER_PROTECTION = { damage: 0.6, layer: 0.5, phaseLanding: 0.25 } as const;

/** 只限制负甲和材质收益。负抗沿用 resistanceFloor，二者均不限制整击。 */
export const WEAKNESS_CAP = { armor: 0.5, material: 0.15 } as const;

/** 普通吸血每秒共享上限的首轮试值。领域形成按单次结算，不叠加此限制。 */
export const LIFESTEAL_CURVES = {
  warrior: { base: 0.07, divisor: 4 },
  laserMissile: { base: 0.015, divisor: 5 },
  chargedElement: { base: 0.022, divisor: 5 },
} as const;

/** v132 激光首版系数，集中留待自然试玩校准。 */
export const LASER_DAMAGE = {
  // v137：先提升单束基本盘，三联与聚焦在此基础上成长。
  dpsPerAttack: 1.8,
  lifesteal: 0.3,
  dpsPerLevel: 0.08,
  focusPen: 0.15,
  lockPen: 0.30,
  focusBonus: 0.25,
  meltdownRetention: 0.25,
  pierce: 0.8,
  lensPierce: 0.9,
  polarBonus: 0.05,
  maxPierce: 0.95,
  // v134 三联激光：两侧均为完整主束，与中央同伤害。
  tripleSideMul: 1,
  afterglowDps: 0.2,
  echoDps: 0.35,
  meltdown: 1.8,
  collapse: 0.8,
  escape: 0.8,
  rechargeDefense: 0.85,
  focusRelay: 0.6,
  farFocusSpeed: 1.4,
  highFocus: 0.75,
} as const;

/** Domain: original formation baseline plus 2026-11-01 field/level rework; W and M each apply once. */
export const DOMAIN_DAMAGE = {
  field:.3, information:.08, levelGain:.12, overlap:.6, confluenceOverlap:.8, birth:2, currentHp:.04, currentHpCap:1,
  earlyPowerPenalty:.2, earlyPowerRecoveryLevel:5,
  holeTick:.12, fieldSlashDps:1.4, holeSlashDps:7/6, terminal:1.2, ember:.4,
  // 普通增伤以小数加进适用技能的专精，不写入攻击基准或生命压缩。
  coreBase:.08, corePerTarget:.02, coreCap:.30, projectionBonus:.20,
  bossBonus:.10, focusBonus:.25, slashBonus:.25, stasisBonus:.20,
  armorPen:.30, lifesteal:.30, lifestealCap:.02,
  siphonBase:.01, siphonTarget:.002, healingCap:.05,
} as const;

/** v141: approved missile design; damage factors stay out of system orchestration. */
export const MISSILE_DAMAGE = {
  base: 3.6, perLevel: 0.06, liner: 1.12, twin: 0.65, pressure: 1.35,
  pressureRadius: 1.15, radiusUpgrade: 1.2, rangeUpgrade: 1.2, vector: 1.35,
  motor: 1.25, reload: 0.85, fastEject: 0.08,
  beacon: 1.1, edgeLoss: 0.4, decode: 0.15, pursuit: 0.5, sustained: 0.9, pursuitRadius: 0.7,
  thunder: 0.8,
  swarm: 0.35, recovered: 0.25, arc: 0.35, relay: 0.6, resonance: 0.4,
  burn: 0.12, lifesteal: 0.3, armor: 0.75,
} as const;

/** 三首巨兽：招式倍率、地面每 tick 伤害、冲锋硬直易伤与收招破绽试值。 */
export const BOSS_DAMAGE = {
  stomp: 0.95, charge: 1.35, breath: 0.85, nova: 1.05, spikes: 0.85,
  marks: 1, chain: 1.15, chainJump: 0.6,
  fireGround: 0.4, frostGround: 0,
  vulnerability: 1.15,
  openingVulnerability: 1.15,
} as const;

/** 精英阈值已定，其余失衡参数为首轮试值。时长按玩家战斗秒计。 */
export const STAGGER = {
  elite: { threshold: 30, duration: 1.2 },
  boss: { threshold: 100, duration: 1.5 },
  recovery: 2, vulnerability: 1.15,
  controlBonus: 4, controlInterval: 2,
  regular: { bullet: 3, charged: 9, missile: 11, spell: 8, light: 5, heavy: 16, katana: 4 },
  extraSpeedShare: 0.5, speedCap: 1.5,
  iaiPerStack: 1, iaiFallback: 0.5,
  perSecond: { laser: 13, domain: 9 }, formation: 6,
} as const;

export const ELITE_DAMAGE = {
  first: 1, second: 1.25, later: 1.6,
  bruteNova: 0.8, otherNova: 1.2,
} as const;

export const ENEMY_SKILL_DAMAGE = {
  lob: 1, fireGround: 0.25, thrust: 1, tether: 0.3,
  stomp: 1, gaze: 1, collapse: 0.8, sonic: 0.6,
} as const;

/** 既有条件命中修正从 CombatSystem 归集，数值保持 v172。 */
export const CONDITIONAL_DAMAGE = {
  specialMarkPerStack: 0.15,
  executionCritBonus: 0.4,
  gambleIncoming: 1.25,
  gambleHpRatio: 0.3,
  /** 余韵：下一次强化弹直击的伤害倍率。 */
  dodgeNextHit: 1.3,
  armorBreakStackCap: 3,
  armorBreakBurstMul: 1.8,
  armorBreakPct: 0.2,
  armorBreakDuration: 3,
} as const;

/** 旧路径原有系数归集，不改变 v172 数值。 */
export const LEGACY_DAMAGE = {
  orbitPerAttack: 0.3,
  trail: 0.15,
  chain: 0.7,
  explodePerAttack: 0.5,
  explodePerLevel: 2,
  ricochet: 0.85,
  counterShot: 1.5,
  chargeContact: 1.3,
} as const;

/** 反击流首版试值。按成功时的普攻基数计算，不叠道场旧整圈伤害。 */
export const COUNTER_DAMAGE = {
  first: [1.5, 3, 4.2, 6.3],
  collateral: 0.5,
  follow: [1.5, 1.5, 2.1, 3.15],
  returnCut: 1,
  block: 0.25,
} as const;
