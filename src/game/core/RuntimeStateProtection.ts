import type { Player } from "./types";

/** 重建属性时保留战斗中的盾、冲刺和每波免死状态。 */
export interface RuntimeSnapshot {
  /** C3-B：护盾现值 / 恢复倒计时（D-C3-02） */
  readonly shield: number;
  readonly shieldCd: number;
  /** C3-C 冲刺：进行中剩余时间 / 现有充能 / 恢复倒计时（D-C3-06） */
  readonly dashT: number;
  readonly dashCharges: number;
  readonly dashRe: number;
  readonly ndUsed: boolean;
  /** C3-C 其余运行状态：飞刃相位 / 受击无敌帧 / 冲刺方向记忆（D-C3-04） */
  readonly haste: number;
  readonly hurtCd: number;
  readonly dx: number;
  readonly dy: number;
}

/** 重建前保存全部白名单字段现值（在 Object.assign(statBase()) 之前调用） */
export function captureRuntimeState(p: Player): RuntimeSnapshot {
  return {
    shield: p.shield,
    shieldCd: p.shieldCd,
    dashT: p.dashT,
    dashCharges: p.dashCharges,
    dashRe: p.dashRe,
    ndUsed: p.ndUsed,
    haste: p.haste,
    hurtCd: p.hurtCd,
    dx: p.dx,
    dy: p.dy,
  };
}

/** 属性重建后原样回写快照值（不触碰 hp；不做任何清零/刷新/补发） */
export function restoreRuntimeState(p: Player, s: RuntimeSnapshot): void {
  p.shield = s.shield;
  p.shieldCd = s.shieldCd;
  p.dashT = s.dashT;
  p.dashCharges = s.dashCharges;
  p.dashRe = s.dashRe;
  p.ndUsed = s.ndUsed;
  p.haste = s.haste;
  p.hurtCd = s.hurtCd;
  p.dx = s.dx;
  p.dy = s.dy;
}
export interface EffectiveCaps {
  readonly shieldMax: number;
  readonly dashChargeMax: number;
}

export function effectiveCaps(p: Player): EffectiveCaps {
  return {
    shieldMax: p.shieldMax,
    dashChargeMax: 1 + p.dashChargeLv,
  };
}

/**
 * 上限协调：只做「上限降低」方向的向下夹紧与末级清除，绝不恢复资源、
 * 绝不刷新计时、绝不在上限升高时赠层或延长 Buff（D-C3-02/03/06）。
 */
export function reconcileRuntimeToCaps(
  p: Player,
  before: EffectiveCaps,
  after: EffectiveCaps,
): void {
  // 护盾：容量下降 → shield = min(shield, 新容量)；升高或不变时不动
  if (after.shieldMax < before.shieldMax && p.shield > after.shieldMax)
    p.shield = after.shieldMax;
  // 冲刺：充能上限下降 → dashCharges = min(dashCharges, 新上限)；不补回
  // 已消耗充能；dashRe 剩余时间不按 dashMax 缩放、dashT 不中断（恢复侧
  // 已原样回写，此处只处理「上限降低」方向）
  if (
    after.dashChargeMax < before.dashChargeMax &&
    p.dashCharges > after.dashChargeMax
  )
    p.dashCharges = after.dashChargeMax;
}
