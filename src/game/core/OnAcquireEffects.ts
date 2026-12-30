import type { Player } from "./types";
import { shieldRebuildSeconds } from "../data/warriorBalance";

/** 获得大剑护盾链时，在容量完成投影后补一层盾。 */
export function applyOnAcquireEffect(
  name: string,
  p: Player,
  lvBefore = 0,
): void {
  switch (name) {
    case "铁壁": // 护盾链 L1：投影已加 1 容量；获得时补 1 层当前护盾。
    case "碎盾反震": // 护盾链 L2：投影再加 1 容量；获得时补 1 层。
    case "重壁": // 护盾链 L3：投影再加 1 容量；获得时补 1 层。
      p.shield = Math.min(p.shieldMax, p.shield + 1);
      // 真正学会重壁时折算未完成的那一层。满层后下次耗盾自会开新周期。
      if (name === "重壁" && p.shield < p.shieldMax && p.shieldCd > 0) {
        const before = shieldRebuildSeconds({ ...p.upCounts, [name]: lvBefore });
        p.shieldCd = Math.min(1, p.shieldCd / before) * shieldRebuildSeconds(p.upCounts);
      }
      break;
  }
}
