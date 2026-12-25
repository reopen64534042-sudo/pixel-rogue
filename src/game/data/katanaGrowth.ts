/** 下标 0 为开局 Lv.1。累计经验是唯一的等级来源，波次仅决定首领奖励。 */
export const KATANA_THRESHOLDS = [
  0, 20, 50, 90, 180, 320, 500, 720, 1000, 1500, 1900, 2100, 2400, 2900, 3400,
] as const;
export const KATANA_MAX_XP = KATANA_THRESHOLDS[KATANA_THRESHOLDS.length - 1];
// Lv.1 沿用开局首选。这里仅列战斗中可获得的九次。
export const KATANA_PICK_LEVELS = [3, 5, 7, 9, 11, 12, 13, 14, 15] as const;
export const KATANA_KILL_XP = { normal: 1, elite: 5 } as const;

export function katanaLevel(total: number): number {
  const next = KATANA_THRESHOLDS.findIndex(threshold => total < threshold);
  return next < 0 ? KATANA_THRESHOLDS.length : next;
}

export function katanaProgress(total: number) {
  const level = katanaLevel(total);
  const start = KATANA_THRESHOLDS[level - 1];
  const next = KATANA_THRESHOLDS[level];
  const xp = total - start;
  const need = next === undefined ? 0 : next - start;
  return { level, xp, need, ratio: need ? xp / need : 1 };
}
