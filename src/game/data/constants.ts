export const W = 480,
  H = 270;
export const VIEW = { w: W, h: H };
export const WORLD = { w: 1392, h: 1040 };
/** 玩家冲刺基础速度（像素/秒），位移与大剑剩余路程预判共用。 */
export const DASH_SPEED = 280;
/** 上墙外的远景高度。只供场景贴图和相机取景，不计入世界坐标和移动范围。 */
export const BACKDROP_HEIGHT = 72;
/**
 * 全局震屏上限（像素）。怪物受击/死亡、招式、精英等多来源会在同一帧叠加；
 * 后期必须让玩家看清画面，所有来源统一受此上限约束。
 */
export const SHAKE_MAX = 4;
/** 结算页与波末断点共用的最近受击记录上限。 */
export const RECENT_HIT_LIMIT = 5;
/** 历史规则：空池折点。正式普通天赋暂缺时记待补次数。 */
export const TALENT_FALLBACK_POINTS = 2;
/** 仅旧档满经验条结清时补算旧点数。新局升级不发点。 */
export const ATTRIBUTE_POINTS_PER_LEVEL = 2;
/** 历史基线：满血血包转生命上限已移除；保留给旧测试编译，运行时不再消费。 */
export const POTION_GROW_CAP = 10;
/** 血瓶回复：1 级 10 点，每 4 波 +4，封顶 30。 */
export const POTION_HEAL_BASE = 10;
export const POTION_HEAL_STEP = 4;
export const POTION_HEAL_CAP = 30;
/** 整波清空后的供给试值。余药只取一笔，休整不实际推进模拟时钟。 */
export const SURPLUS_POTION_RATIO = 0.1;
export const REST_HEAL_SECONDS = 5;
export function potionHealAmount(wave: number): number {
  const steps = Math.floor((Math.max(1, wave) - 1) / 4);
  return Math.min(
    POTION_HEAL_CAP,
    POTION_HEAL_BASE + steps * POTION_HEAL_STEP,
  );
}
/** 宝箱拾取回血：普通与精英宝箱相同（v79 用户裁定） */
export const CHEST_HEAL = 10;
/** 普通宝箱提供的属性卡升档次数，未用完可跨波保留。 */
export const CHEST_BLESSING_CAP = 2;
/** 成长徽记或宝箱奖励已满时，补发这份经验和一个血包。 */
export const OVERFLOW_REWARD_XP = 8;
/** 每波普通怪成长徽记掉落上限；精英普通宝箱不占此名额 */
export const BOX_DROP_CAP = 2;
/** 普通怪单只掉成长徽记的基础概率，第 11 波起减半 */
export const BOX_DROP_RATE = 0.01;
/**
 * 精英（含 BOSS）宝箱掉落概率。
 * 2026-10-30 用户裁定：从「必掉」改回概率掉落，初值 50%。
 */
export const ELITE_BOX_DROP_RATE = 0.5;
/**
 * Issue #87（用户批准的平衡变更）：特殊宝箱单箱可换取的强化点数。
 * 原为 2，后期叠加多精英导致天赋成长过快、数值膨胀，下调为 1。
 */
export const ELITE_BOX_GAIN = 1;
/**
 * 每波**精英**宝箱可贡献的强化点数上限；超出部分转为经验 + 血包。
 * 只约束精英宝箱，普通怪成长徽记（每波最多 BOX_DROP_CAP 枚）独立计算、互不挤占。
 */
export const ELITE_BOX_POINT_CAP = 2;
/** 精英经验 = 25 + (波次-1) × 该系数，随难度同步成长 */
export const ELITE_XP_STEP = 4;
/** 强化弹定期触发间隔，按自动射击次数计。快速装填和超载装填只改变穿透。 */
export const SPECIAL_SHOT_EVERY = 4;
/**
 * 确定性伪随机（0~1）。
 * 用于掉落等判定时必须替代 Math.random —— 后者会推进随机序列，
 * 让 parity 的确定性模拟在后续所有随机点分叉。
 */
export function hash01(a: number, b = 0) {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
export const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, v));
export function fmtTime(t: number) {
  const m = Math.floor(t / 60),
    s = Math.floor(t % 60);
  return m + ":" + String(s).padStart(2, "0");
}

/** 受击、回顾和战报只在显示时取舍小数，微量正值不能显示成零。 */
export function hitAmountText(n: number): string {
  return n > 0 && n < 0.01 ? "＜0.01" : String(Number(n.toFixed(2)));
}

export function fmtHp(hp: number, maxhp: number) {
  const current = hitAmountText(hp), maximum = hitAmountText(maxhp);
  const almostFull = hp > 0 && hp < maxhp && current === maximum;
  return `${almostFull ? "＜" : ""}${current}/${maximum}`;
}
