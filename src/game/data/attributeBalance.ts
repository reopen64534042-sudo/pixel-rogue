import { WARRIOR_BALANCE } from "./warriorBalance";

/**
 * 属性强化的硬上限。
 *
 * - 吸血率三职业共用 30%，各武器可吸血的攻击和实回上限在结算时处理；
 * - 生命回复 10/秒：防止后期单次选择把续航堆到无伤；
 * - 攻速 / 移速按**本职业基础值**的相对倍率封顶，而不是固定绝对值，
 *   这样法师施法速度、战士太刀/大剑的差异不会被上限抹平；
 * - 常驻暴击率和闪避分别封顶 100%、65%，候选与投影共用 permanentCap。
 *
 * 临时 Buff（狂热、战意、流、冲刺等）在消费点实时乘算，不进属性投影，
 * 因此不受这里的硬顶限制。
 */
export const ATTRIBUTE_CAPS = {
  /** 全职业吸血总上限（比例） */
  lifesteal: 0.3,
  /** 生命回复总上限（HP/秒） */
  regen: 10,
  /** 攻速总上限 = 职业基础攻速 × 该倍率（2.5 = +150%） */
  fireRateMul: 2.5,
  /** 移速总上限 = 职业基础移速 × 该倍率（2 = +100%） */
  moveSpeedMul: 2,
  /** 太刀近战范围最多额外增加一份基础射程。 */
  katanaRange: WARRIOR_BALANCE.styles.katana.range * 2,
  /** 激光回充效率最多 +300%：快速回充 0.2 秒在此达到 0.05 秒下限。 */
  laserRechargeEfficiency: 3,
  domainValue: 200,
} as const;

/** 仅历史抽卡入口使用的停发线。正式闪避上限见 permanentCap。 */
export const DODGE_OFFER_LIMIT = 0.6;

/** Domain growth revision: white/green/purple/gold; shares the total cap with character growth. */
export const DOMAIN_VALUE_GAINS=[6,9,12,18] as const;

/** 12 次 2.5% 的浮点尾差也要视作已满。 */
export function clampLifesteal(value: number): number {
  return value >= ATTRIBUTE_CAPS.lifesteal - 1e-9 ? ATTRIBUTE_CAPS.lifesteal : value;
}
