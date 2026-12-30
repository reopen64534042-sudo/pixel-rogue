import type { Talent } from "../../core/types";
import { MAGE_BALANCE as MB } from "../mageBalance";
import { PLAYER_PROTECTION } from "../combatBalance";
import { MAGE_BUILD } from "../elementalMage";

/**
 * 元素法师旧卡与 v177–v185 玩家三选一卡。
 *
 * 元素/反应/法杖成长由法杖等级发放（见 `data/elementalMage.ts` /
 * `core/MageProgressionSystem.ts`）。v177 新增 5 张构筑卡；v178 重做
 * 生存/机动；v179 删除速咏/连咏并新增「第四拍」；v180 新增「破法」；
 * v185 将霜雷共振/焰尾扩散/霜牢碎裂吸收进法杖专精，天赋池剩 8 张。
 *
 * 旧卡：
 * - 护咒壁（原「咏唱护壁」改名；仍消费充能条）
 * - 相位 / 镜像（脱离）
 *
 * v178 重做生存/机动：护咒壁护盾提高到 20% 最大生命/3 秒；相位与镜像
 * 均规避触发本次伤害；删除广域符印，新增机动卡「踏影」。
 * v179 节律重排：第四拍只强化每阶段第 4 发；咏唱调律改由 Lv2 固定发放。
 * v180 穿透：破法只削正元素抗性，不放大负抗性/弱点。
 * v185：原有三张反应卡转为法杖等级专精，不再进入天赋池。
 *
 * 已删除：炽焰印记、霜寒之力、闪电连锁、元素共振、双修、三修、
 * 星陨、多重陨星、元素残域、三连聚爆、元素蓄能、过载、回响、广域符印、
 * 速咏、连咏、霜雷共振、焰尾扩散、霜牢碎裂。
 */

/** 脱离槽的变体组 id：相位 / 镜像二选一。 */
export const MAGE_VARIANT_ESCAPE = "mage-escape";

export const MAGE_TALENTS: Talent[] = [
  // ================= 节律槽：第 4 发加速 =================
  {
    n: "第四拍",
    ico: "🥁",
    t: 0,
    cat: "节律",
    slot: "节律",
    layer: 1,
    prof: "mage",
    d: `每 4 次施法，第 4 次的准备时间缩短 ${Math.round((1 - MB.fourthBeatWindupMul) * 100)}%，法阵直接伤害 +${Math.round((MB.fourthBeatDirectMul - 1) * 100)}%。`,
    max: 1,
    pv: () =>
      `第 4 次准备时间 ${MB.castWindup.toFixed(2)}s → ${(MB.castWindup * MB.fourthBeatWindupMul).toFixed(3)}s · 直伤 +${Math.round((MB.fourthBeatDirectMul - 1) * 100)}%`,
    f: () => {},
    cur: () => "第 4 发加速并增伤",
  },

  // ================= 循环槽：每 3 次成功施法给盾 =================
  {
    n: "护咒壁",
    ico: "🛡",
    t: 0,
    cat: "循环",
    slot: "循环",
    layer: 1,
    prof: "mage",
    d: `每 ${MB.chargeFull} 次成功施法获得护盾（最大生命 ${Math.round(MB.wardShieldPct * 100)}% + ${MB.wardShieldFlat} + ${MB.wardShieldPerStaffLevel}×法杖等级，持续 ${MB.wardShieldDuration} 秒；不可叠层，重复触发刷新）`,
    max: 1,
    pv: () =>
      `护盾 ${Math.round(MB.wardShieldPct * 100)}% 最大生命 + ${MB.wardShieldFlat} + ${MB.wardShieldPerStaffLevel}×法杖等级 · 持续 ${MB.wardShieldDuration} 秒`,
    f: () => {},
    cur: () =>
      `每 ${MB.chargeFull} 次施法 · 护盾 ${Math.round(MB.wardShieldPct * 100)}% 最大生命 + ${MB.wardShieldFlat} + ${MB.wardShieldPerStaffLevel}×法杖等级`,
  },

  // ================= 机动槽：冲刺留下仇恨残影 =================
  {
    n: "踏影",
    ico: "👣",
    t: 0,
    cat: "机动",
    slot: "机动",
    layer: 1,
    prof: "mage",
    d: `冲刺时在起点留下持续 ${MB.shadowStepDecoyDuration} 秒的残影，敌人会转向攻击残影；不增加冲刺距离或充能`,
    max: 1,
    pv: () => `残影 ${MB.shadowStepDecoyDuration} 秒 · 冲刺起手`,
    f: () => {},
    cur: () => "冲刺留下残影引开敌人",
  },

  // ================= 脱离槽：前摇被打断时的保险 =================
  {
    n: "相位",
    ico: "🌀",
    t: 0,
    cat: "脱离",
    slot: "脱离",
    layer: 1,
    prof: "mage",
    variant: MAGE_VARIANT_ESCAPE,
    d: `护盾挡不住时，避开剩余伤害。避开已知危险，尽量顺走位传送 ${MB.phaseRange}px 并保护 ${PLAYER_PROTECTION.phaseLanding} 秒，无落点则原地保护 ${MB.phaseInvuln} 秒。只打断抬手，已收束的法阵照常完成。冷却 ${MB.phaseCooldown} 秒。`,
    max: 1,
    pv: () => `传送 ${MB.phaseRange}px · 冷却 ${MB.phaseCooldown} 秒`,
    f: () => {},
    cur: () => "护盾挡不住时传送避伤",
  },
  {
    n: "镜像",
    ico: "👥",
    t: 0,
    cat: "脱离",
    slot: "脱离",
    layer: 1,
    prof: "mage",
    variant: MAGE_VARIANT_ESCAPE,
    d: `护盾挡不住时，避开剩余伤害并留下残影引敌。${MB.mirrorDuration} 秒内免伤，穿过敌人和新飞网，忽略冰面减速。已有控制保留，不能开始新施法。只打断抬手，已收束的法阵照常完成。冷却 ${MB.mirrorCooldown} 秒。`,
    max: 1,
    pv: () => `虚影 ${MB.mirrorDuration} 秒 · 冷却 ${MB.mirrorCooldown} 秒`,
    f: () => {},
    cur: () => "护盾挡不住时留下残影避伤",
  },

  // ================= v177–v185 玩家构筑卡（三选一池） =================
  {
    n: MAGE_BUILD.rotation.name,
    ico: "🔄",
    t: 0,
    cat: "节律",
    slot: "轮转",
    layer: 1,
    prof: "mage",
    mageMinElements: 2,
    d: `每 4 次施法，第 1 次触发的反应伤害 +${Math.round(MAGE_BUILD.rotation.reactionBonus * 100)}%。这次没触发就错过本轮加成。`,
    max: 1,
    pv: () => `每轮首次施法的反应伤害 +${Math.round(MAGE_BUILD.rotation.reactionBonus * 100)}%`,
    f: () => {},
    cur: () => "仅强化每轮首次施法的反应",
  },
  {
    n: MAGE_BUILD.charge.name,
    ico: "⚡",
    t: 0,
    cat: "元素",
    slot: "满印",
    layer: 1,
    prof: "mage",
    mageMinElements: 2,
    d: `反应消耗 ${MAGE_BUILD.charge.layers} 层灼烧或凝冰时，反应伤害 +${Math.round(MAGE_BUILD.charge.reactionBonus * 100)}%。`,
    max: 1,
    pv: () => `消耗 ${MAGE_BUILD.charge.layers} 层时反应伤害 +${Math.round(MAGE_BUILD.charge.reactionBonus * 100)}%`,
    f: () => {},
    cur: () => "满层灼烧或凝冰强化反应",
  },
  {
    n: MAGE_BUILD.pierce.name,
    ico: "✦",
    t: 0,
    cat: "元素",
    slot: "穿透",
    layer: 1,
    prof: "mage",
    mageMinElements: 2,
    d: `元素伤害无视 ${Math.round(MAGE_BUILD.pierce.resistancePen * 100)}% 元素抗性（只削正抗性，不放大弱点）。`,
    max: 1,
    pv: () => `抗性穿透 ${Math.round(MAGE_BUILD.pierce.resistancePen * 100)}%`,
    f: () => {},
    cur: () => "元素抗性穿透",
  },

  // v165：旧元素 / 反应 / 星陨 / 蓄能等 14 张退役卡已按用户要求删除，
  // 不再进入图鉴或任何抽取池；旧图鉴键由 CodexStore 原样保留。
];
