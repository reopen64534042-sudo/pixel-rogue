import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";

const { rushDuration, motion } = WB.iai;
const { drawTime, burstEnd, drawDistance, burstDistance } = motion;
const burstTime = burstEnd - drawTime;
const settleTime = rushDuration - burstEnd;

// 三次贝塞尔的两端斜率分别接上拔刀的加速和收势的减速，跨阶段时速度连续。
const control1 = drawDistance + 2 * drawDistance * burstTime / (3 * drawTime);
const control2 = burstDistance - 2 * (1 - burstDistance) * burstTime / (3 * settleTime);

/** 首段累计路程占比。以时间采样，不能用贴墙后缩短的实际路程倒推下一步。 */
export function iaiRushProgress(seconds: number): number {
  if (seconds <= 0) return 0;
  if (seconds >= rushDuration) return 1;
  if (seconds <= drawTime) return drawDistance * (seconds / drawTime) ** 2;
  if (seconds >= burstEnd)
    return 1 - (1 - burstDistance) * ((rushDuration - seconds) / settleTime) ** 2;
  const t = (seconds - drawTime) / burstTime;
  const u = 1 - t;
  return drawDistance * u ** 3 + 3 * u * t * (u * control1 + t * control2) + burstDistance * t ** 3;
}

/** 每次追击均立即起速，后续段把更多位移放在前半程，落点和段长不变。 */
export function iaiFlashProgress(seconds: number, followUps: number): number {
  const t = Math.min(1, Math.max(0, seconds / WB.iai.flash.duration));
  const power = motion.flashPower + Math.max(0, followUps - 1) * motion.flashPowerStep;
  return 1 - (1 - t) ** power;
}

/** 折返共用笔序。整数对应顶点，停在 4 时不推进扫掠。5 之后仅给余光计时。 */
export function iaiFoldClock(age: number): number {
  const { duration } = WB.iai.foldback;
  const { fourthEnd, fifthStart } = motion;
  if (age >= duration) return 5 + (age - duration) * 5 / duration;
  if (age < fourthEnd - 1e-9) return 4 * age / fourthEnd;
  if (age <= fifthStart + 1e-9) return 4;
  const t = (age - fifthStart) / (duration - fifthStart);
  return 4 + t * (1.5 - 0.5 * t);
}
