import { WARRIOR_BALANCE as WB } from "./warriorBalance";

/** 下标 0 为开局 Lv.1。累计经验是唯一的等级来源，波次仅决定首领奖励。 */
export const KATANA_THRESHOLDS = [
  0, 20, 50, 90, 180, 320, 500, 720, 1000, 1500, 1900, 2100, 2400, 2900, 3400,
] as const;
export const KATANA_MAX_XP = KATANA_THRESHOLDS[KATANA_THRESHOLDS.length - 1];
// Lv.1 沿用开局首选。这里仅列战斗中可获得的九次。
export const KATANA_PICK_LEVELS = [3, 5, 7, 9, 11, 12, 13, 14, 15] as const;
export const KATANA_SECONDARY_LEVEL = 13;
export const KATANA_KILL_XP = { normal: 1, elite: 5 } as const;

/** 队首对应的武器等级。按获得顺序逐次选择，不因一次跨过多级而提前获得后面的卡。 */
export function katanaPickLevel(xp: number, pending: number) {
  const unlocked = KATANA_PICK_LEVELS.filter(lv => lv <= katanaLevel(xp));
  return unlocked[Math.max(0, unlocked.length - pending)] ?? 1;
}

export function isShadowAdvancePick(xp: number, pending: number) {
  const level = katanaPickLevel(xp, pending);
  return level === 3 || level === 5;
}

/** 用上一轮的队首判断副终极轮是否已经结清，同波连升不能提前解锁。 */
export function secondaryRoundSettled(xp: number, pending: number) {
  return katanaPickLevel(xp, pending + 1) >= KATANA_SECONDARY_LEVEL;
}

const pct = (ratio: number) => Number((ratio * 100).toFixed(1)) + "%";
const { iai, flurry, gale, flow, katanaChain, spin, bladeEdge, extreme, mirror, clarity } = WB;

/** 升级提示与属性面板共用刀术名称和等级门槛。 */
export const KATANA_ARTS = [
  { level: 1, name: "势、居合", effect: `移动或普攻命中积势，${iai.cap} 层可出刀，居合伤害 ${pct(iai.baseRatio)}。` },
  { level: flurry.level, name: "乱刃", effect: `连续普攻 ${flurry.every} 刀后追加 ${flurry.count} 次穿透突刺，每刺 ${pct(flurry.ratio)} 伤害。` },
  { level: iai.overflowLevel, name: "流·初", effect: `势上限提高到 ${iai.overflowCap} 层，居合伤害随蓄势提高至 ${pct(iai.fullRatio)}。` },
  { level: iai.hasteLevel, name: "疾刃", effect: `居合首段造成伤害，收刀后攻速 +${pct(iai.hasteMul)}，持续 ${iai.hasteWindow} 秒。` },
  { level: gale.level, name: "引风斩、引风护体", effect: `每 ${gale.every} 次普攻聚怪。每拉动 1 名敌人，护盾增加最大生命的 ${pct(gale.shieldPerTarget)}，上限 ${pct(gale.shieldMaxRatio)}。` },
  { level: flow.level, name: "流·续", effect: `每层势使普攻速度提高 ${pct(flow.atkSpeedPerStack)}。` },
  { level: katanaChain.level, name: "连斩", effect: `普攻命中有 ${pct(katanaChain.chance)} 概率重置攻击间隔，最多连续触发 ${katanaChain.maxChain} 次。` },
  { level: spin.level, name: "回旋斩", effect: `身边至少 ${spin.surroundCount} 名敌人时自动环斩，伤害 ${pct(spin.ratio)}，冷却 ${spin.cooldown} 秒。` },
  { level: bladeEdge.level, name: "刃锋", effect: `普攻和回旋斩最外侧 ${pct(1 - bladeEdge.innerRatio)} 范围内，伤害提高 ${pct(bladeEdge.outerMul - 1)}。` },
  { level: extreme.level, name: "流·极", effect: `${iai.overflowCap} 层居合在 ${pct(iai.fullRatio)} 基础上提高 ${pct(extreme.damageMul - 1)}，达到 ${pct(iai.fullRatio * extreme.damageMul)}。首段造成伤害时回复 ${pct(extreme.healRatio)} 最大生命。` },
  { level: mirror.level, name: "明镜止水", effect: `每波生命首次跌破 ${pct(mirror.threshold)} 时补满势并无敌 ${mirror.duration} 秒，致命伤保留 1 血。` },
  { level: clarity.level, name: "刀心通明", effect: `居合首段有效命中 ${clarity.hits} 次后，${clarity.duration} 秒内移动与普攻击势速度 ×${clarity.gainMul}，攻速 +${pct(clarity.attackSpeedMul - 1)}。` },
] as const;

export function katanaMoveStep(level: number) {
  const t = (level - 1) / (KATANA_THRESHOLDS.length - 1);
  return iai.stepLv1 + (iai.stepMaxLevel - iai.stepLv1) * t;
}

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

/** 存档校验、恢复和战斗共用同一上限，出刀门槛始终为 8。 */
export function katanaIaiCap(xp: number) {
  return katanaLevel(xp) >= WB.iai.overflowLevel ? WB.iai.overflowCap : WB.iai.cap;
}
