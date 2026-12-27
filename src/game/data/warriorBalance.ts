import type { Player, WarriorStyle } from "../core/types";

/**
 * 战士基础形态与核心链系数。
 *
 * 数值口径（2026-10-31 v138 调整）：
 * - 太刀 25 HP / 大剑 28 HP / 10 护甲 / 1% 吸血；
 * - 移速 太刀 68、大剑 60；冲刺冷却 太刀 1.6s、大剑 1.8s；
 * - 太刀 15 伤害 ×2.5/s、52px、100° 扇形、击退 4px；
 * - 大剑 20 伤害 ×1.5/s、45px、130° 扇形、击退 10px；
 * - 职业底座：近战无视 30% 护甲（与大剑「破甲」叠乘，不改怪物数值）。
 *
 * 战士的强度靠「贴住」换覆盖：挥砍本身是扇形、不依赖排线，
 * 代价是必须贴身吃伤害。太刀核心为居合与连闪；
 * 流链增幅居合，一闪可深化为连闪、折返与穿透。
 */
export interface WarriorStyleStats {
  readonly label: string;
  readonly short: string;
  readonly damage: number;
  readonly fireRate: number;
  readonly speed: number;
  readonly maxhp: number;
  /** 基础冲刺冷却（秒）；大剑比太刀更慢。 */
  readonly dashMax: number;
  readonly range: number;
  /** 扇形张角（弧度）。 */
  readonly spread: number;
  /** 击退位移 px；MeleeSystem 内部 ×KNOCK_DAMP 换算成初速。 */
  readonly knock: number;
  readonly color: string;
  /** 命中粒子色 */
  readonly particle: string;
  /** 冲刺残影色 */
  readonly trail: string;
}

export const WARRIOR_BALANCE = {
  ultimate: {
    cost: 100, passive: 2, swing: 1, iai: 5,
    speedDuration: 4, enemyRate: 0.1, speedMul: 1.5,
    bladeDuration: 6, recallDuration: 0.36, bladeWidth: 5, burstRadius: 48,
  },
  defense: 10,
  lifesteal: 0.01,
  /**
   * 战士职业底座：近战无视 30% 护甲。
   * 精英固定为 60 防蛮牛；射手强化弹有无视护甲升级、法师元素绕开护甲，
   * 战士纯物理没有穿透会被护甲税压死。只影响战士近战，不改怪物数值。
   * 与大剑「破甲」-40% 叠乘：60 甲目标剩 60×0.7×0.6 = 25.2。
   */
  armorPen: 0.3,
  heavyEvery: 3,
  heavyDamageMul: 2.5,
  heavyKnockMul: 1.2,
  heavyRangeMul: 1.5,
  heavyIntervalMul: 1.2,
  heavyArmorBreakPct: 0.4,
  /** #180 的基础冲刺距离加成仅保留给大剑。太刀普通冲刺使用通用倍率。 */
  greatswordDashMul: 1.5,
  /**
   * 「连闪」共享机动天赋（t0）：
   * 充能 +1、冷却降到 1.6s 封顶；冲刺穿过敌人减速并返还冷却。
   * 太刀：冲刺后 2 秒暴击率/暴击伤害 +30%；
   * 大剑：冲刺后 2 秒内下一刀视为重斩（不推进自然重斩计数）。
   * 与「三段斩」互斥，避免两套冲刺身份互相覆盖。
   */
  lianShan: {
    cdTarget: 1.6,
    slowT: 1.5,
    slowF: 0.3,
    refundPerHit: 0.1,
    refundCap: 0.3,
    critWindow: 2,
    critBonus: 0.3,
  },
  /**
   * 冲刺后移速爆发（战士基础机制，不占卡位）。
   * 冲刺结束瞬间 +45%，在 dashBoostWindow 秒内线性衰减到 0。
   * 目的：让「冲刺」在位移之外还提供一小段追击/脱离窗口，
   * 与短 CD 配合形成「贴—打—拉开—再贴」的节奏。
   */
  dashBoostWindow: 2,
  dashBoostMul: 0.45,
  leapRange: 80,
  leapRangeMul: 1.3,
  /** 跃击 / 第三段重斩共用的动作时间（秒）；由固定模拟时钟推进。 */
  leapWindup: 0.24,
  leapFall: 0.12,
  leapImpactLife: 0.32,
  // 跃击落地 120% → 140%（机动链全面升级）。
  leapDamageMul: 1.4,
  /** 跃击占用冲刺充能时，在基础冲刺冷却上额外增加的时间。 */
  leapRechargeExtra: 1.2,
  /**
   * v128「三段斩」：大剑冲刺核心。
   *
   * 常驻三段循环：短冲扇斩 → 中冲扇斩（同级，只加距离）→ 远冲旋斩。
   * 同时持有「跃击」时组成改为扇斩 → 旋斩 → 跃击（渐隐→落点→坠击），
   * 落地冲击波附带眩晕。末尾攻击都是独立近战结算，不推进重斩计数，
   * 也不触发连斩；正常吃近战伤害、吸血与裂甲。
   */
  triDash: {
    /** 第 1/2/3 段的冲刺距离倍率（相对战士基础冲刺）。 */
    distMul1: 0.7,
    distMul2: 0.9,
    distMul3: 1.1,
    /** 第 1/2 段扇斩同级；第 3 段旋斩为全向覆盖，单目标倍率略低。 */
    dmgMul1: 1.2,
    dmgMul2: 1.2,
    dmgMul3: 1,
    /** 第三段换成跃击且无锁定目标时的前冲距离（px）。 */
    leapDist: 85,
    leapDmgMul: 1.6,
    leapRadiusMul: 1.3,
    leapKnockMul: 1.4,
    stunT: 0.6,
    /** 持跃击的三段斩第三段：落地后额外无敌时间（起手本身也无敌）。 */
    leapInvulnT: 0.8,
    /** 1 级每槽固定 5 秒，20 级线性降到基础冲刺冷却。 */
    cdLv1: 5,
    cdFullLevel: 20,
  },
  // 残心（太刀入场 L2）：冲刺后下一次命中追加 50% 残影斩。
  // 由「下一刀 +100%」改为派生追击：保留冲刺后的节奏，但不再与居合/锐势的爆发数字重叠。
  resolveWindow: 2,
  /** 残心·残影追击：下一次命中后延迟触发第二刀，伤害为本次的 50%。 */
  resolveEchoDelay: 0.25,
  resolveEchoMul: 0.5,
  // 强袭（大剑入场 L2）：跃击落地后短时攻速。
  // 原 1 秒 +25% → 2 秒 +40%；v138 按用户要求延长到 4 秒。
  leapHasteWindow: 4,
  leapHasteMul: 0.4,
  /** 新体系：太刀 Lv.7 起普通挥砍命中按概率重置攻击间隔，不回血。 */
  katanaChain: {
    level: 7,
    chance: 0.2,
    maxChain: 2,
  },
  breakoutCount: 3,
  // 破围（共享·补救）：被围时的强化。原 +15% / 击退 ×2 太轻，
  // 「3 敌以上」本身就是危险处境，收益应更明显。改为 +35% / ×3。
  breakoutDamageMul: 1.35,
  breakoutKnockMul: 3,
  heavyArmorBreakT: 4,
  /**
   * 大剑护盾链（v136）：
   * 铁壁 / 碎盾反震 / 重壁各 +1 盾层上限（满链 3 层）；破裂后 15 秒重建，
   * 重壁再减 3 秒。破盾由碎盾反震解锁 80px 震波（250% 近战伤害 + 眩晕 1s）；
   * 重壁让护盾有 20% 概率受击不消耗层数（层数制护盾下等同免伤）。
   */
  shieldChain: {
    rebuild: 15,
    rebuildCut: 3,
    legacyRebuild: 10,
    guardChance: 0.2,
    shockDmgMul: 2.5,
    shockStunT: 1,
  },
  /** 大剑反击链：反伤与受伤后的挥砍强化。 */
  counterChain: {
    thornsMeleeMul: 0.75,
    bloodDebtPerStack: 0.15,
    bloodDebtMaxStacks: 2,
    bloodDebtT: 3,
  },
  /**
   * 重斩链剑气（v135）：
   * - 剑气（L2）：向前一道脱离角色的平推波面，80% 伤害、强击退、穿透。
   * - 裂地（L3）：同时向四个斜向放出强化波面，120% 伤害、眩晕 0.45s、
   *   对破甲目标 +30%；四道共享命中表，同一敌人整次只吃一次。
   * halfW/halfH 是“飞行方向半宽 / 垂直方向半高”的碰撞盒；不是圆形半径。
   */
  energyWaves: {
    qi: {
      speed: 230,
      life: 0.8,
      dmgMul: 0.8,
      halfW: 8,
      halfH: 21,
      offset: 22,
      /** 剑气比挥砍远：只放大自动索敌半径，挥砍命中范围不变。 */
      targetRangeMul: 3,
    },
    fissure: {
      speed: 200,
      life: 0.85,
      dmgMul: 1.2,
      halfW: 12,
      halfH: 32,
      offset: 10,
      stunT: 0.45,
      armorBonus: 0.3,
      scale: 1,
    },
  },
  // 剑气击退不在此表：已统一到 data/knockback.ts 的 KNOCK.warrior.qi（14px），
  // 避免「伤害数值」与「击退数值」两套口径各自漂移。
  flow: {
    /** 新体系：太刀 Lv.6 流·续。按当前势层提高常规挥砍攻速，首版每层 2.5%。 */
    level: 6,
    cap1: 5,
    cap2: 10,
    cap3: 15,
    /** 每层「流」只增幅居合斩伤害，不再给通用伤害。 */
    dmgPerStack: 0.03,
    atkSpeedPerStack: 0.025,
    // 维持窗口 4/6 秒（流·极 也用 duration2）。
    duration1: 4,
    duration2: 6,
    /** 流·极：满 15 层时下一次居合消耗 10 层并强化。 */
    iaiConsumeStacks: 10,
    iaiConsumeBonus: 0.8,
    iaiConsumeHeal: 0.05,
  },
  /**
   * 「居合」链（太刀专属）：势能槽由行势（移动/冲刺距离）与斩势
   * （普通挥砍命中）共同填充，满层后由玩家按「居合」键主动释放。
   *
   * 为什么行势资源是「移动距离」而不是「停手时长」：实测（自动贴脸 + 锁血）
   * 战士每波移动 1322–2852px、平均 2243px，但两次挥砍之间只隔 0.4 秒、
   * 最多移动 27px。若做成「挥砍时倾泻」，势会永远停在 0–1 层、上限形同虚设。
   * 因此行势**只增不减**；v229 起再叠一层斩势来源（命中即积），两种来源
   * 共用同一个槽、地位平等，满层等待主动释放，释放后整槽清零。
   *
   */
  flurry: { level: 2, every: 3, count: 3, ratio: 0.30, interval: 0.065, halfWidth: 6, reach: 1.35, trail: 0.11 },
  /**
   * 引风斩 / 引风护体（太刀 Lv.5）。首版试调值，待自然玩法验收。
   * 每连续 4 刀追加一次前方扇形风斩；先向玩家身前收拢实际位移的敌人，再结算一次物理近战伤害。
   * 护体只按实际被牵引的不同敌人数计，最多 6 名；重复触发覆盖旧盾与持续时间，不累加。
   */
  gale: {
    level: 5,
    every: 4,
    ratio: 0.70,
    radius: 110,
    spread: (160 * Math.PI) / 180,
    stopDistance: 28,
    maxPull: 112,
    fxLife: 0.34,
    shieldPerTarget: 0.015,
    shieldMaxTargets: 6,
    shieldMaxRatio: 0.09,
    shieldDuration: 2,
  },
  /**
   * 回旋斩（太刀 Lv.8）。首版试调值，待自然玩法验收。
   * 周围至少有 surroundCount 名敌人时自动发动一次 360° 环斩；每次独立冷却，
   * 不占普通挥砍间隔、不额外积势，也不触发乱刃/引风斩的挥砍计数。
   */
  spin: {
    level: 8,
    surroundCount: 4,
    radiusMul: 1,
    ratio: 0.60,
    cooldown: 5,
    life: 0.18,
  },
  /** 流·极仅在 12 层出刀时，将满势居合的基础倍率再提高 20%。 */
  extreme: { level: 10, damageMul: 1.2, healRatio: 0.05 },
  mirror: { level: 11, threshold: 0.30, duration: 1.5 },
  clarity: { level: 12, hits: 3, duration: 6, gainMul: 2, attackSpeedMul: 1.30 },
  /** 刃锋（太刀 Lv.9）：普攻与回旋斩的外圈命中增伤；首版仅适用这两类刀术。 */
  bladeEdge: {
    level: 9,
    innerRatio: 0.70,
    outerMul: 1.5,
  },
  // R2 以主动居合起手为第 0 步。前冲和回斩在第 36 步同时到达。
  shadow: {
    reach: 202, drawDistance: 52, halfWidth: 18,
    startSeconds: 0.11, rushSeconds: 0.48, endStep: 36, fadeSteps: 26,
    rewind: { historySteps: 120, startStep: 19, halfWidth: 22, radius: 26, breakDistance: 36 },
    // 从 drawDistance 起选取刀路两侧的地影，lockStep 后还有空位则沿前方补钩。
    sever: { lockStep: 6, range: 84, maxTargets: 3 },
    // 60 Hz。两影同一步出发并取交点；远距离仍交会，只裁交点之后的延伸。
    weave: { rear: 48, flank: 64, rounds: 6, period: 60, rush: 24, cut: 48, stop: 56, reach: 224, past: 44, width: 12 },
    swap: { wait: 180, open: 15, min: 16, max: 210, draw: 12, travel: 12, width: 16, ring: 60 },
    artFade: 34,
  },
  iai: {
    /** 核心居合：8 层可释放，流·初后额外积势。 */
    cap: 8,
    stepLv1: 90,
    stepMaxLevel: 50,
    overflowLevel: 3, overflowCap: 12, baseRatio: 4.2, fullRatio: 6.3,
    /** 斩势：太刀普通挥砍命中（每次挥砍至少命中 1 敌）积的势，按「层」计。 */
    hitGain: 0.5,
    /** M2.1 普通冲刺行势效率：持「居合」太刀未满势普通冲刺按 clamp 后实际位移 × 该系数积累行势。初始测试值 1/3。 */
    dashGainMul: 1 / 3,
    /** M1 居合真实冲刺：位移距离（px）。独立于普通冲刺倍率。 */
    rushDist: 105,
    flash: { radius: 120, duration: 0.08, overshoot: 16, clearance: 5, damageRatio: 0.5 },
    /** 一闪之外可续接的次数。击杀必续，不掷概率。 */
    chain: { chance: 0.5, maxExtra: 2, damageRatio: 0.35 },
    /** 每段结束后独立计时，伤害取该段原始伤害的比例。 */
    afterblade: { delay: 0.35, damageRatio: 0.3, fade: 0.14 },
    /** 五笔共享命中上限；归位后仅刀痕继续计时。 */
    foldback: { radius: 60, duration: 0.40, hold: 0.25, delay: 0.09, ratio: 0.25, maxHits: 3, refund: 1 },
    /** 最后一段结束后仅免疫敌人接触伤害。 */
    contactGuardSeconds: 0.2,
    /** M1 居合真实冲刺：位移时长（秒）。 */
    rushDuration: 0.16,
    /** 居合变速。时间均为段内累计秒数，距离为累计占比。折返的停顿占用原有时长。 */
    motion: {
      drawTime: 2 / 60, burstEnd: 6 / 60,
      drawDistance: 0.08, burstDistance: 0.90,
      flashPower: 1.45, flashPowerStep: 0.4,
      fourthEnd: 18 / 60, fifthStart: 20 / 60,
    },
    /** M2 全路径斩击：扫掠半宽（px），命中判定为 半宽 + 敌人半径。 */
    pathHalfWidth: 12,
    /** 核心：首段造成伤害，收刀后 1.5 秒攻速 +50%。 */
    hasteLevel: 4,
    hasteMul: 0.5,
    hasteWindow: 1.5,
    /** 居合首段击退倍率。 */
    spinKnockMul: 3,
  },
  styles: {
    katana: {
      label: "太刀流",
      short: "太 刀",
      // #180：9 → 12；本次 12 → 15（用户 2026-10-30 裁定基础近战伤害加强）。
      // 太刀射程与扇形都是最小，护甲对低基数伤害的相对削减更狠
      // （12 经 25 护甲只剩 8），再补 3 点把「贴身」的代价换回来。
      damage: 15,
      // #180：攻速 2.0 → 2.5、射程 42 → 52（用户要求「增加攻击距离与基础攻速」）。
      // 太刀是三方里唯一必须贴身的近战，射程与攻速同时补，才追得上射手 24.2 的基线 DPS。
      fireRate: 2.5,
      speed: 68,
      maxhp: 25,
      dashMax: 1.6,
      // 射程 34 → 42（#180）→ 52（本次）。刀光素材中心同步 22 → 26（见 draw.ts）。
      range: 52,
      spread: (100 * Math.PI) / 180,
      knock: 4,
      color: "#5ef2c8",
      particle: "#bfffea",
      trail: "#8ff5e0",
    },
    greatsword: {
      label: "大剑流",
      short: "大 剑",
      // 17 → 20（用户 2026-10-30 裁定）；攻速 1.2 → 1.55（#180）→ 1.5（v137 略削）。
      damage: 20,
      fireRate: 1.5,
      speed: 60,
      maxhp: 28,
      dashMax: 1.8,
      range: 45,
      spread: (130 * Math.PI) / 180,
      knock: 10,
      color: "#ffd24a",
      particle: "#ffe8a3",
      trail: "#ffd24a",
    },
  } satisfies Record<WarriorStyle, WarriorStyleStats>,
} as const;

export const WARRIOR_STYLE_ORDER: readonly WarriorStyle[] = [
  "katana",
  "greatsword",
];

/** 下一层护盾的完整重建时间；重壁从铁壁的 15s 里减 3s。 */
export function shieldRebuildSeconds(
  upCounts: Record<string, number>,
): number {
  const chain = WARRIOR_BALANCE.shieldChain;
  if ((upCounts["重壁"] || 0) > 0) return chain.rebuild - chain.rebuildCut;
  if ((upCounts["铁壁"] || 0) > 0) return chain.rebuild;
  return chain.legacyRebuild;
}

/** 普通冲刺与其替代动作共用的单格回充时间。三段斩使用独立槽位。 */
export function dashRechargeSeconds(p: Pick<Player, "dashMax" | "upCounts">, base = p.dashMax): number {
  return base + ((p.upCounts["跃击"] || 0) > 0 && !p.upCounts["三段斩"]
    ? WARRIOR_BALANCE.leapRechargeExtra : 0);
}

/** 三段斩单槽冷却：1 级 5 秒，20 级降到基础冲刺冷却，中间线性。 */
export function warriorTriDashCd(dashMax: number, level: number): number {
  const cfg = WARRIOR_BALANCE.triDash;
  const t = Math.max(
    0,
    Math.min(1, (level - 1) / (cfg.cdFullLevel - 1)),
  );
  return cfg.cdLv1 + (dashMax - cfg.cdLv1) * t;
}
