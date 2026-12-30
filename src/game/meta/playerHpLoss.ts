import { reachesDamageThreshold, remainingAfterAbsorption } from "../core/DamageMath";
import type { DamageCause, DamageTakenEvent, PlayerHitOutcome, PlayerHpLoss } from "../core/types";

export function emptyHpLoss(fromWave: number): PlayerHpLoss {
  return { fromWave, total: 0, byCause: { contact: 0, projectile: 0, explosion: 0, dot: 0, unknown: 0 } };
}

export function copyHpLoss(value: PlayerHpLoss): PlayerHpLoss {
  return { ...value, byCause: { ...value.byCause } };
}

export function copyHit(hit: DamageTakenEvent): DamageTakenEvent {
  return { ...hit, ...(hit.outcome && { outcome: { ...hit.outcome } }) };
}

const causes = Object.keys(emptyHpLoss(1).byCause) as DamageCause[];

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function amount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/** 同一批伤害逐击累加和分来源累加的舍入次序不同。禁止把缺项或零混成小额正值。 */
function equalTotals(a: number, b: number): boolean {
  return a === b || (a > 0 && b > 0 && Number.isFinite(b) && Math.abs(a - b) <= 1e-10 * Math.max(a, b));
}

/** 续玩和生涯共用同一组边界。旧累计包含溢出，不能小于新账。 */
export function validHpLoss(
  value: unknown, wave: number, legacyTotal: number, legacyCauses?: Record<DamageCause, number>,
): value is PlayerHpLoss {
  if (!object(value) || !Number.isSafeInteger(wave) || !amount(value.fromWave) ||
      !Number.isSafeInteger(value.fromWave) || value.fromWave < 1 || value.fromWave > wave ||
      !amount(value.total) || !reachesDamageThreshold(legacyTotal, value.total) ||
      !object(value.byCause) || Object.keys(value.byCause).length !== causes.length) return false;
  let total = 0;
  for (const cause of causes) {
    const loss = value.byCause[cause];
    if (!amount(loss) || (legacyCauses && !reachesDamageThreshold(legacyCauses[cause], loss))) return false;
    total += loss;
  }
  return equalTotals(value.total, total);
}

/** 只核实本击已有数据，不用当前角色上限反推历史不屈重设值。 */
export function validHitOutcome(
  value: unknown, hpBefore: number, damage: number,
): value is PlayerHitOutcome {
  if (!object(value) || hpBefore <= 0 || damage <= 0 || !amount(value.hpLoss) ||
      !amount(value.overkill) || !amount(value.hpAfter)) return false;
  const lethal = reachesDamageThreshold(damage, hpBefore);
  if (value.lethal !== lethal || value.overkill !== remainingAfterAbsorption(damage, hpBefore)) return false;
  if (!lethal) return value.preventedBy === null && value.killed === false &&
    value.hpLoss === damage && value.hpAfter === hpBefore - damage;
  if (value.preventedBy === "mirror")
    return value.killed === false && value.hpLoss === Math.max(0, hpBefore - 1) && value.hpAfter === 1;
  if (value.preventedBy === "unyielding")
    return value.killed === false && value.hpLoss === hpBefore && Number.isInteger(value.hpAfter) && value.hpAfter >= 1;
  return value.preventedBy === null && value.killed === true && value.hpLoss === hpBefore && value.hpAfter === 0;
}
