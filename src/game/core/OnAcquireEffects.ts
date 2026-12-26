import type { Player } from "./types";

/** 获得大剑护盾链时，在容量完成投影后补一层盾。 */
export function applyOnAcquireEffect(
  name: string,
  p: Player,
  _lvBefore?: number,
): void {
  switch (name) {
    case "铁壁": // 护盾链 L1：投影已加 1 容量；获得时补 1 层当前护盾。
    case "碎盾反震": // 护盾链 L2：投影再加 1 容量；获得时补 1 层。
    case "重壁": // 护盾链 L3：投影再加 1 容量；获得时补 1 层。
      p.shield = Math.min(p.shieldMax, p.shield + 1);
      break;
  }
}
