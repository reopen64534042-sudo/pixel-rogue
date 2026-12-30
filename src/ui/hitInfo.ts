import { pickText, isEn } from "../i18n";
import type { DamageCause, PlayerHpLoss } from "../game/core/types";
import { hitAmountText } from "../game/data/constants";
import type { RunDetails } from "../game/meta/runDetails";
import { ENEMY_ENTRIES, enemyId } from "../game/codex/codexData";
import {
  BOSS_ATTACK_PROFILES as BA,
  ENEMY_ATTACK_PROFILES as EA,
  HOSTILE_ATTACK_PROFILES as HA,
} from "../game/data/attackProfiles";
import { BOSS_ATTACKS } from "../game/data/boss";
import { enemyCodexKey } from "../game/data/enemies";

export function hpLossLabel(loss?: PlayerHpLoss) {
  if (!loss) return pickText("承伤（旧）", "Legacy Damage Taken");
  if (isEn()) return loss.fromWave === 1 ? "HP Lost" : `HP Lost from W${loss.fromWave}`;
  return loss.fromWave === 1 ? "实际损血" : `W${loss.fromWave} 起损血`;
}

/** 旧记录缺失完整结果时，只显示原存数值，不推算当时的免死和损血。 */
export function hitDetails(hit: Pick<NonNullable<RunDetails["death"]>, "amount" | "hpBefore" | "outcome">) {
  const { amount, hpBefore, outcome } = hit;
  if (!outcome || hpBefore === undefined) return `${pickText("旧版伤害", "Legacy Damage")} ${hitAmountText(amount)}`;
  return `${pickText("击前生命", "HP Before Hit")} ${hitAmountText(hpBefore)} · ${pickText("伤害", "Damage")} ${hitAmountText(amount)} · ${pickText("损血", "HP Lost")} ${hitAmountText(outcome.hpLoss)}` +
    (outcome.overkill > 0 ? ` · ${pickText("溢出", "Overkill")} ${hitAmountText(outcome.overkill)}` : "");
}

export const CAUSE_LABELS: Record<DamageCause, string> = {
  contact: "接触",
  projectile: "弹幕 / 射线",
  explosion: "招式 / 爆炸",
  dot: "持续伤害",
  unknown: "其他",
};

/** 招式由实际命中事件决定。旧事件只有分类时不猜怪物或技能。 */
const HIT_INFO = new Map<string, readonly [string, string]>([
  [HA.contact.skillId, ["接触", "留出退路，避免被挤到场地边缘。"]],
  [HA.projectile.skillId, ["弹幕", "横向移动，绕开迎面飞来的弹丸。"]],
  [HA.chargeContact.skillId, ["冲锋", "横移离开冲锋线，趁角兽停下时反击。"]],
  [HA.bomber.skillId, ["自爆", "火囊虫停下蓄力时，立即退出爆炸圈。"]],
  [HA.eliteNova.skillId, ["冰霜新星", "离开冰蓝预警圈，或在新星爆发时冲刺。"]],
  [HA.groundFire.skillId, ["燃烧地面", "火地会持续灼烧，绕开残留的火圈。"]],
  [HA.groundFrost.skillId, ["冰霜地面", "尽快走出冰面，避免在减速区停留。"]],
  [HA.groundLightning.skillId, ["带电地面", "离开带电区域。"]],
  [EA.lob.skillId, ["火焰炮击", "绕开落点，爆炸后那里还会留下火地。"]],
  [EA.thrust.skillId, ["突进", "侧移避开突进，趁正面护盾关闭时反击。"]],
  [EA.tether.skillId, ["持续放电", "横移出线，直接攻击水母也能打断放电。"]],
  [EA.stomp.skillId, ["践踏", "岩石巨兽蓄力时退出它脚下的预警圈，等践踏结束再靠近。"]],
  [EA.gaze.skillId, ["凝视射线", "眼魔锁定方向后，横向离开射线。"]],
  [EA.collapse.skillId, ["重力塌缩", "离开锁定的落点，避免被命中后减速。"]],
  [EA.sonic.skillId, ["音爆环", "战鼓祭司蓄力时拉开距离。"]],
  [BA.stomp.skillId, [BOSS_ATTACKS.stomp.name, "远离巨兽脚下的践踏范围。"]],
  [BA.charge.skillId, [BOSS_ATTACKS.charge.name, "向侧面避开冲撞，巨兽停下时会短暂易伤。"]],
  [BA.breath.skillId, [BOSS_ATTACKS.breath.name, "横移出扇形，等最后一次吐息结束再靠近。"]],
  [BA.nova.skillId, [BOSS_ATTACKS.nova.name, "贴近巨兽躲进内圈，等第二道霜环过去。"]],
  [BA.spikes.skillId, [BOSS_ATTACKS.spikes.name, "横移躲开连续冰刺，避开留下的冰面。"]],
  [BA.marks.skillId, [BOSS_ATTACKS.marks.name, "保持移动，连续躲开三轮落雷。"]],
  [BA.chain.skillId, [BOSS_ATTACKS.chain.name, "横移出主线，同时远离线上随从。"]],
]);

export function hitInfo(event: Pick<NonNullable<RunDetails["death"]>,
  "sourceType" | "sourceElite" | "skillId" | "viaSummon" | "cause">) {
  const id = event.sourceType && enemyId(enemyCodexKey(event.sourceType, !!event.sourceElite));
  const enemy = id && ENEMY_ENTRIES.find((entry) => entry.id === id)?.name;
  const relay = event.skillId === BA.chain.skillId && event.viaSummon;
  const info = event.skillId ? HIT_INFO.get(event.skillId) : undefined;
  const cause = Object.hasOwn(CAUSE_LABELS, event.cause) ? CAUSE_LABELS[event.cause as DamageCause] : "其他";
  const name = relay ? "贯雷跳电" : info?.[0] ?? cause;
  return {
    label: enemy ? `${enemy} · ${name}` : name,
    hint: relay ? "锁链击中随从后会跳电，避开主线也要远离导电的随从。" : info?.[1],
  };
}
