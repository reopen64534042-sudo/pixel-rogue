/** 普通池保留原表顺序；正常升级在返回的池内等概率抽一项，DEV 固定取第一项。 */
export function shooterUpgradePool<T extends { id: string; minLevel: number }>(
  table: readonly T[], owned: readonly T["id"][], level: number, signature: T["id"], accelerator: T["id"],
): T[] {
  const available = table.filter(item => item.minLevel <= level && !owned.includes(item.id));
  // 旧档可能同时缺两件。每升一级只补一件，不替换已有升级。
  const due = (level >= 10 && available.find(item => item.id === signature)) ||
    (level >= 9 && available.find(item => item.id === accelerator));
  return due ? [due] : available;
}
