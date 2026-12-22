import type { WarriorStyle } from "../game/core/types";
import { WARRIOR_BALANCE } from "../game/data/warriorBalance";
import { element } from "./dom";
import { esc, renderSourceIcon } from "./icons";

export const DMG_NAMES: Record<string, string> = {
  bullet: "魔弹",
  laser: "激光",
  missileMain: "主导弹与追击",
  missileSwarm: "蜂群",
  missileArc: "电弧与共振",
  missileBurn: "导弹余烬",
  orbit: "飞刃",
  chain: "闪电",
  meteor: "陨星",
  explode: "爆炸",
  thorns: "荆棘",
  burn: "灼烧",
  shock: "反震",
  reflect: "飞刃反弹",
  melee: "近战",
  iai: "居合",
  qi: "剑气",
  fissure: "裂地",
  tri: "三段斩",
  // S3 法师池：法阵爆裂与元素 DoT 的分项（types.DamageSource 的 cast/element）。
  // 缺这两项时报告按 DMG_NAMES 的键遍历，法师的主要伤害会整行消失。
  cast: "法阵",
  element: "元素",
  reaction: "反应",
  domain: "坍缩领域",
};

/** 渲染带像素图标的伤害来源 HTML 标签。 */
export function renderDamageLabel(
  sourceKey: string,
  size: number | string = "1.1em",
): string {
  const name = esc(DMG_NAMES[sourceKey] ?? sourceKey);
  const icon = renderSourceIcon(sourceKey, size);
  return icon ? `${icon} ${name}` : name;
}

export const show = (id: string) => element(id).classList.remove("hidden");
export const hide = (id: string) => element(id).classList.add("hidden");

/** 连闪是共享卡，但锐势/重斩就绪互斥；面板与卡面只展示当前流派。 */
export function lianShanDesc(style: WarriorStyle): string {
  const base =
    `冲刺充能 +1 次（上限 2 次），基础冷却 ${WARRIOR_BALANCE.lianShan.cdTarget.toFixed(1)} 秒${style === "greatsword" ? `（跃击另加 ${WARRIOR_BALANCE.leapRechargeExtra} 秒）` : ""}；` +
    "冲刺穿过敌人时每个返还 10% 冷却（每次最多 30%）并减速 30%/1.5 秒。";
  const branch =
    style === "katana"
      ? "太刀：冲刺后 2 秒暴击率与暴击伤害 +30%。"
      : "大剑：冲刺结束或跃击落地后 2 秒内，下一次挥砍视为重斩（不推进重斩计数）。";
  return base + branch + "与「三段斩」互斥。";
}
