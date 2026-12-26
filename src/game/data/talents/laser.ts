import type { Talent } from "../../core/types";
import { LASER } from "../laser";
import { LASER_DAMAGE } from "../combatBalance";

/** 激光独立池：14 张、单次获得；核心三层，其余为可选机制增幅。 */
const LASER_CARDS: Omit<Talent, "t" | "max" | "f">[] = [
  {
    n: "锁相", ico: "🎯", cat: "核心", slot: "核心", layer: 1,
    d: `持续照射锁定目标，${LASER.focusTime} 秒蓄满焦点，对它最多增伤 ${LASER_DAMAGE.focusBonus * 100}%。回充时保留。通常照偏超过 ${LASER.focusGrace} 秒或失去锁定会清空`,
    pv: () => `持续照射同一目标，${LASER.focusTime} 秒蓄满焦点，对它最多增伤 ${LASER_DAMAGE.focusBonus * 100}%`,
  },
  {
    n: "热穿", ico: "♨️", cat: "核心", slot: "核心", layer: 2, requires: "锁相",
    d: "焦点达 75% 后，主光束穿过锁定目标后不再衰减。之前穿过其他敌人损失的伤害不会恢复，脉冲仍逐个衰减",
    pv: () => "焦点达 75% 后，光束穿过锁定目标后不再衰减",
  },
  {
    n: "熔断", ico: "💥", cat: "核心", slot: "核心", layer: 3, requires: "热穿",
    d: "照射结束时，每束满焦点的激光释放 180% 攻击伤害的贯穿脉冲，清空该束焦点。同一束与坍缩脉冲合为 260%。脉冲不暴击、不吸血、不触发命中特效",
    pv: () => "照射结束时若焦点已满，释放 180% 攻击伤害的贯穿脉冲，清空焦点",
  },
  {
    n: "猎手接力", ico: "🔗", cat: "标记", slot: "标记", layer: 1, requires: "锁相",
    d: "主光束击杀锁定目标时，保留 60% 焦点接力给下一目标",
    pv: () => "主光束击杀锁定目标，保留 60% 焦点给下个目标",
  },
  {
    n: "折光步", ico: "💠", cat: "机动", slot: "机动", layer: 1,
    d: `照射时冲刺，在原地沿原方向留下 ${LASER.echoLife} 秒残像，每秒伤害为原束的 ${LASER_DAMAGE.echoDps * 100}%。与余辉重叠只取最高伤害。不暴击、不吸血、不触发命中特效，也不计武器经验`,
    pv: () => `照射时冲刺，原地留下 ${LASER.echoLife} 秒光束残像，伤害为原束的 35%`,
  },
  {
    n: "冷却滑行", ico: "💨", cat: "机动", slot: "机动", layer: 1,
    d: "回充期间冲刺，剩余回充减半；每轮限一次",
    pv: () => "回充时冲刺，剩余回充时间减半。每轮限一次",
  },
  {
    n: "远距校准", ico: "📏", cat: "距离", slot: "距离", layer: 1, requires: "锁相",
    d: "锁定目标的距离达到当前射程的 60% 时，焦点积累速度 +40%",
    pv: () => "目标距离达到射程的 60% 时，焦点积累速度 +40%",
  },
  {
    n: "紧急散射", ico: "🔆", cat: "脱离", slot: "脱离", layer: 1,
    d: "敌人进入 25px 时，朝最近敌人释放一次扇形光冲，造成 80% 攻击伤害并推开 18px；冷却 3 秒",
    pv: () => `敌人靠近到 ${LASER.escapeRange}px 时，扇形光冲造成 80% 攻击伤害并推开 ${LASER.escapeKnock}px。冷却 ${LASER.escapeCooldown} 秒`,
  },
  {
    n: "稳束扫描", ico: "🔍", cat: "距离", slot: "距离", layer: 1,
    d: "激光转向速度 +40%，更快追上侧向移动的目标",
    pv: () => "光束转向速度 +40%，更快追上移动的敌人",
  },
  {
    n: "预热电池", ico: "🔋", cat: "标记", slot: "标记", layer: 1, requires: "锁相",
    d: "光束短暂偏离目标时，焦点保留时间从 0.15 秒延长至 0.4 秒",
    pv: () => `短暂偏离目标，焦点保留时间从 ${LASER.focusGrace} 秒延长到 0.4 秒`,
  },
  {
    n: "偏振穿透", ico: "➡️", cat: "增幅", slot: "增幅", layer: 1,
    d: "主光束和贯穿脉冲每穿过一个目标，多保留 5 个百分点的伤害，最多保留 95%",
    pv: () => "每次贯穿多保留 5 个百分点的伤害，最多保留 95%",
  },
  {
    n: "光压退敌", ico: "↗️", cat: "脱离", slot: "脱离", layer: 1,
    d: "主光束命中时轻微推开目标；每个目标每 0.4 秒最多触发一次",
    pv: () => `主光束命中时轻推敌人。每个敌人每 ${LASER.procInterval} 秒最多触发一次`,
  },
  {
    n: "余能回收", ico: "♻️", cat: "增幅", slot: "增幅", layer: 1,
    d: "主光束每击杀一个敌人，本轮基础回充缩短 0.03 秒，最多缩短 0.15 秒。再计算回充效率",
    pv: () => `主光束每击杀一个敌人，基础回充缩短 ${LASER.recyclePerKill} 秒，每轮最多缩短 ${LASER.recycleCap} 秒`,
  },
  {
    n: "冷凝护甲", ico: "🛡️", cat: "生存", slot: "生存", layer: 1,
    d: "激光处于回充阶段时，受到的伤害降低 15%",
    pv: () => "激光回充期间，受到的伤害降低 15%",
  },
];

export const LASER_TALENTS: Talent[] = LASER_CARDS.map((card): Talent => ({
  ...card, prof: "shooter", shooterWeapon: "laser", t: 0, max: 1, f: () => {},
}));
