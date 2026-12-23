/**
 * 击退数值（实际位移 px）。
 *
 * 近战走 `MeleeSystem` 的速度衰减（初速 = px × KNOCK_DAMP，按 12/s 衰减）；
 * 远程/爆炸/剑气走 `hurtEnemy` 的瞬时位移。两种机制都按“实际推开多少 px”
 * 登记，C 面板只显示弱/中/强等级。
 */
export const KNOCK_DAMP = 12;

/**
 * #246 玩家受击退（精英践踏）：不再单帧写入坐标，改为短促衰减击退状态。
 * 初速 = 2 × 位移 ÷ 时长，随剩余时间线性衰减，积分总位移 ≈ 登记距离；
 * 时长取 0.12–0.18s 区间中值，命中帧位移约为原单帧硬写入的 1/5。
 */
export const PLAYER_KNOCK_TIME = 0.15;

/**
 * #246 贴身方向稳定阈值：玩家与施法者中心距离小于该值时，
 * 击退方向改用施法瞬间锁定的角度（太刀贴身时亚像素偏移会让方向近似随机）。
 */
export const PLAYER_KNOCK_MIN_DIR_DIST = 16;

export const KNOCK = {
  shooter: {
    bolt: 4,
    charged: 6,
    missile: 10,
    laser: 0,
    reflect: 4,
  },
  mage: {
    cast: 0,
    meteor: 4,
  },
  warrior: {
    leap: 12,
    dash: 0,
    /** 剑气：瞬时位移 px（原先写在 warriorBalance.swordQiKnock）。 */
    qi: 14,
    /** 裂地：重斩后地裂爆裂的击退。 */
    fissure: 14,
  },
  orbit: 3,
  /** 方尖碑纯控制脉冲，沿碑心到敌人中心方向瞬时推开。 */
  obeliskPulse: 18,
  /** 护盾破碎反震（CombatSystem），原先硬编码 *6。 */
  shock: 6,
  /** 荆棘受击反伤（CombatSystem），原先硬编码 *4。 */
  thorns: 4,
} as const;

/** C 面板等级：— = 不击退，弱 < 5px，中 5–10px，强 > 10px。 */
export type KnockLevel = "—" | "弱" | "中" | "强";

export function knockLevel(px: number): KnockLevel {
  if (px <= 0) return "—";
  if (px < 5) return "弱";
  if (px <= 10) return "中";
  return "强";
}
