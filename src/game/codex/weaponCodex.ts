import { KATANA_KILL_XP, KATANA_PICK_LEVELS, KATANA_THRESHOLDS } from "../data/katanaGrowth";
import type { CodexEntry } from "./codexData";
import { SPECIAL_LEVELS, SPECIAL_UPGRADES } from "../data/specialShot";
import { LASER, LASER_UPGRADES, LASER_XP } from "../data/laser";
import { MISSILE, MISSILE_UPGRADES, MISSILE_XP } from "../data/missile";
import { MAGE_ELEMENTS, MAGE_REACTIONS, MAGE_STAFF_UPGRADES, STAFF_LEVELS, MAGE_CASTS_PER_ELEMENT,
  MAGE_REACTION_SOURCES, reactionLabel } from "../data/elementalMage";
import { MAGE_BALANCE } from "../data/mageBalance";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { BLADE_DAMAGE } from "../data/combatBalance";
import { DEFAULT_KEYBINDS, keyLabel } from "../data/keybindings";

/** Shared weapon identities for references, talent grouping and presentation. */
export const CODEX_WEAPONS = {
  charged: { name: "强化弹", group: "射手", prof: "shooter", icon: "🏹", color: "#ffd24a" },
  laser: { name: "激光", group: "射手", prof: "shooter", icon: "🔆", color: "#57e6ff" },
  missile: { name: "导弹", group: "射手", prof: "shooter", icon: "🚀", color: "#ff9a3d" },
  arcane: { name: "元素使", group: "法师", prof: "mage", icon: "🔮", color: "#c07bff" },
  domain: { name: "坍缩领域", group: "法师", prof: "mage", icon: "✦", color: "#bda0ff" },
  katana: { name: "太刀", group: "战士", prof: "warrior", icon: "⚔️", color: "#9fe1ff" },
  greatsword: { name: "大剑", group: "战士", prof: "warrior", icon: "🗡️", color: "#ffd24a" },
} as const;
export type CodexWeaponId = keyof typeof CODEX_WEAPONS;
export type WeaponReferenceKind = "overview" | "upgrade" | "mechanic";

function reference(weapon: CodexWeaponId, suffix: string, name: string, desc: string,
  kind: WeaponReferenceKind = "mechanic", slot = "机制说明", icon?: string): CodexEntry {
  const meta = CODEX_WEAPONS[weapon];
  return { id: `w:${weapon}${suffix ? `-${suffix}` : ""}`, cat: "weapon", weapon,
    referenceKind: kind, name, desc, icon: icon ?? meta.icon, group: meta.group,
    prof: meta.prof, slot, status: "live" };
}

const xpText = (levels: readonly (number | null)[]) => levels.filter(n => n !== null).join(" / ");
const firstSpecialUpgradeLevel = SPECIAL_LEVELS.findIndex(level => level.grantsUpgrade) + 1;

/** Public reference data; these entries never become collectible talent save keys. */
export const OTHER_WEAPON_ENTRIES: readonly CodexEntry[] = [
  reference("charged", "", "强化弹",
    `射手开局可选主武器。普通自动攻击中每4发出现1发强化弹；强化弹每直击一个目标获得 1 点武器经验，穿透可连续获得经验。满级Lv.${SPECIAL_LEVELS.length}，Lv.${firstSpecialUpgradeLevel}起每级获得一项升级，穿透与伤害随等级提升。升级效果与强化弹专属天赋分别成长。`, "overview", "主武器"),
  reference("charged", "growth", "强化弹成长",
    `每级所需武器经验：${xpText(SPECIAL_LEVELS.map(l => l.xpToNext))}。Lv.3起无限飞行，穿透耗尽或越过世界边界消失；基础形态首抽开放，进阶效果第二抽开放，完全追踪与完全真实伤害第八抽起开放。`),
  ...SPECIAL_UPGRADES.map(u => reference("charged", `upgrade-${u.id}`, u.name, u.desc,
    "upgrade", `Lv.${firstSpecialUpgradeLevel + u.minPick - 1} 起进入升级池`)),

  reference("laser", "", "激光",
    `自动锁定并持续照射，可边移动边输出。基础照射${LASER.duration}秒、回充${LASER.recharge}秒；学习「锁相」后持续照射同一目标积累焦点，回充期间保留焦点，回充效率缩短回充。三联升级让三束各自索敌，目标不足时可集火。`, "overview", "主武器"),
  reference("laser", "growth", "激光成长",
    `武器经验按主束有效照射时间累计，每轮最多${LASER.xpPerCycle}经验，多目标与三束共用预算；余辉、残像与脉冲不加速成长。每级所需：${xpText(LASER_XP)}。Lv.4起每级获得一项升级。`),
  ...LASER_UPGRADES.map(u => reference("laser", `upgrade-${u.id}`, u.name, u.desc, "upgrade", `Lv.${u.minLevel} 起进入升级池`)),

  reference("missile", "", "导弹",
    `独立装填、出舱、制导与爆破的主武器，可移动发射。基础装填${MISSILE.reload}秒，每第${MISSILE.cycle}轮按持有天赋加入蜂群或离子机制。主弹、蜂群、电弧和余烬分别结算伤害，双联主弹共享每轮经验与派生预算。`, "overview", "主武器"),
  reference("missile", "growth", "导弹成长",
    `主弹爆炸造成生命损失时获得 1 点经验，每轮限一次；蜂群、电弧、余烬与其他派生伤害不计。每级所需：${xpText(MISSILE_XP)}。Lv.4起每级获得一项硬件升级，专属天赋发展信标、蜂群与离子打法。`),
  ...MISSILE_UPGRADES.map(u => reference("missile", `upgrade-${u.id}`, u.name, u.desc, "upgrade", `Lv.${u.minLevel} 起进入升级池`)),

  reference("arcane", "", "元素使",
    `自动法阵攻击最近目标，移动也能施法；每${MAGE_CASTS_PER_ELEMENT}次成功施法轮换元素，Lv.12进阶元素大法师后改为4拍循环。Lv.1/4/7选择第一、第二、第三元素，元素顺序决定A/B套装与反应方向。法杖升级、人物升级和专属天赋分别成长。`, "overview", "主武器"),
  reference("arcane", "growth", "法杖成长与反应",
    `锁定目标并完成施法获得 1 点法杖经验，目标在前摇中死亡仍计入。无目标、被打断或派生攻击不计。每级所需：${xpText(STAFF_LEVELS.map(l => l.xpToNext))}。Lv.2固定咏唱调律，Lv.3基础棱镜，Lv.4第二元素与R1，Lv.5/8/9反应专精，Lv.6棱镜史诗，Lv.7第三元素并补齐R2/R3，Lv.10分影，Lv.11双影协奏，Lv.12元素大法师。反应需先领悟。${MAGE_REACTION_SOURCES}目标带对应元素附着即可触发，层数只提高反应强度；反应后留 1 层触发附着。元素大法师选择主元素后，每4拍 副1→副2→主基础→主强，副0.8×、主1.3×、主强1.6×，并解锁全部六反应（专精仍只保留本局三条）。`),
  ...Object.values(MAGE_ELEMENTS).map(e => reference("arcane", `element-${e.id}`, `${e.name}元素 · ${e.statusName}`,
    `${e.desc}。上述元素倍率以完整元素基准为单位；本体法阵直伤另乘${MAGE_BALANCE.directDamageMul}，状态与链使用完整基准。`, "mechanic", "Lv.1 / 4 / 7 可选择", e.ico)),
  ...Object.values(MAGE_REACTIONS).map(r => reference("arcane", `reaction-${r.id}`, reactionLabel(r.id),
    `${r.desc}。所属套装：${r.suit}；先领悟此反应后，目标带对应附着时可由本体、棱镜或分影触发，不要求冻结/叠满。`, "mechanic", `元素反应 · 套装 ${r.suit}`, "☯️")),
  ...MAGE_STAFF_UPGRADES.map(u => reference("arcane", `upgrade-${u.id}`, u.name, u.desc, "upgrade", "Lv.2–12 等级成长", u.ico)),

  reference("katana", "", "太刀",
    `战士快速近战流派，基础攻击${WB.styles.katana.damage}、攻速${WB.styles.katana.fireRate}/秒、范围${WB.styles.katana.range}px。自带势和居合。击杀获得独立太刀经验，武器最高 ${KATANA_THRESHOLDS.length} 级。`, "overview", "近战流派"),
  reference("katana", "style", "太刀 · 成长方式",
    `角色每升一级增加 0.4 点攻击。太刀单独成长，普通怪 ${KATANA_KILL_XP.normal} 点、精英 ${KATANA_KILL_XP.elite} 点，首领按该波普通怪配额结算，召唤物和分裂子体不计。开局选一次，太刀达到 ${KATANA_PICK_LEVELS.join("、")} 级时各获得一次选择，波末处理。移动、冲刺与挥砍命中积势，${WB.iai.cap} 层按居合键（默认${keyLabel(DEFAULT_KEYBINDS.iai)}）或冲刺键（默认${keyLabel(DEFAULT_KEYBINDS.dash)}）出刀。Lv.2 乱刃每 ${WB.flurry.every} 刀追加 ${WB.flurry.count} 刺，每刺 ${WB.flurry.ratio * 100}%。Lv.3 流·初可蓄至 ${WB.iai.overflowCap} 层，居合伤害从 ${WB.iai.baseRatio * 100}% 逐层升至 ${WB.iai.fullRatio * 100}%。Lv.4 疾刃在居合首段实际造成伤害后，整套收刀起攻速 +${WB.iai.hasteMul * 100}% 持续 ${WB.iai.hasteWindow} 秒，每套只触发一次。Lv.5 引风斩每连续 ${WB.gale.every} 刀追加一次前方 ${Math.round((WB.gale.spread * 180) / Math.PI)}°、${WB.gale.radius}px 的物理近战风斩，伤害为 ${Math.round(WB.gale.ratio * 100)}%，并将实际可牵引的敌人向身前收拢；引风护体按实际牵引的不同敌人数，每名获得 ${(WB.gale.shieldPerTarget * 100).toFixed(1)}% 最大生命护盾，最多计 ${WB.gale.shieldMaxTargets} 名（${Math.round(WB.gale.shieldMaxRatio * 100)}%），持续 ${WB.gale.shieldDuration} 秒，重复触发刷新但不叠加。Lv.6 流·续按当前势层提高常规挥砍攻速，每层 +${(WB.flow.atkSpeedPerStack * 100).toFixed(1)}%。Lv.7 连斩：普通挥砍命中时 ${Math.round(WB.katanaChain.chance * 100)}% 概率立即重置攻击间隔，最多连续触发 ${WB.katanaChain.maxChain} 次，不回血。Lv.8 回旋斩：身边有 ${WB.spin.surroundCount} 名敌人时自动 ${Math.round((WB.styles.katana.range * WB.spin.radiusMul))}px 范围的 360° 环斩，造成 ${Math.round(WB.spin.ratio * 100)}% 攻击力物理近战伤害，冷却 ${WB.spin.cooldown} 秒。Lv.9 刃锋：普通挥砍与回旋斩命中攻击半径最外侧 ${Math.round((1 - WB.bladeEdge.innerRatio) * 100)}% 的敌人时，该次伤害提高 ${Math.round((WB.bladeEdge.outerMul - 1) * 100)}%。Lv.10 流·极使满 12 层居合伤害提高 ${Math.round((WB.extreme.damageMul - 1) * 100)}%，首段造成伤害后恢复 ${WB.extreme.healRatio * 100}% 最大生命，每次只回一次。Lv.11 明镜止水每波首次跌破 ${WB.mirror.threshold * 100}% 生命时解除减速与击退，补满势并无敌、不可锁定 ${WB.mirror.duration} 秒，致命伤保留 1 血。Lv.12 刀心通明每 ${WB.clarity.hits} 次主动居合首段造成伤害后，${WB.clarity.duration} 秒内移动和普攻击势翻倍、攻速提高 ${Math.round((WB.clarity.attackSpeedMul - 1) * 100)}%，期间暂停计数。雷光一闪可自动追斩并最多再闪两次。改造期间未开放的选择保留空位。`),
  reference("katana", "speed", "极速流 · 天赋路线",
    `开局选雷光一闪。太刀 Lv.3 可选居合·残刃或居合·折返，Lv.5 可补齐另一项。折返发动时优先锁定 ${WB.iai.flash.radius}px 内的首领，其次精英。同级优先最大生命值高的，再选较近者。无强敌时以自身为中心。阵心固定，角色原地收刀。两项齐备后，Lv.11 可选神速或千刃，本局只能学一种。首次获得时能量充满。按主终极键（默认 ${keyLabel(DEFAULT_KEYBINDS.ultimate)}）消耗 ${WB.ultimate.cost} 点能量释放。战斗中每秒恢复 ${WB.ultimate.passive} 点，普攻命中加 ${WB.ultimate.swing} 点，主动居合首段命中加 ${WB.ultimate.iai} 点。每刀只计一次，派生攻击不回能。终极生效期间暂停恢复，换波保留余额。`),
  reference("katana", "time-cut", "神速 · 收刀结算",
    `${WB.ultimate.speedDuration} 秒内，敌人与弹幕按 ${WB.ultimate.enemyRate * 100}% 速度行动，自身移速与攻速提高 ${Math.round((WB.ultimate.speedMul - 1) * 100)}%。命中时照常判定吸血和续闪。累计伤害足以击杀的敌人停止行动，不再成为目标。收刀时统一扣血、掉落并结算经验。神速期间仍会受伤，若阵亡，暂存伤害作废。`, "mechanic", "极速流终极", "⚡⏱"),
  reference("katana", "blades", "千刃 · 留刃与召回",
    `${WB.ultimate.bladeDuration} 秒内，每次普攻留 1 枚碎刃，乱刃、引风斩、回旋斩各留 2 枚，居合及追击每段、折返每笔各留 1 枚。再次施放或时间结束时，等已起手的乱刃和居合连招留完碎刃再一起召回。新招式不再留刃，残刃复斩不影响召回。碎刃飞向召回开始时你所在的位置。留刃时每枚造成 ${BLADE_DAMAGE.place * 100}% 普攻伤害。同次召回对同一目标，前 ${BLADE_DAMAGE.fullHits} 枚各造成 ${BLADE_DAMAGE.early * 100}%，之后每枚 ${BLADE_DAMAGE.late * 100}%。每 ${BLADE_DAMAGE.burstEvery} 枚贯穿触发爆刃，目标受 ${BLADE_DAMAGE.burst * 100}%，${WB.ultimate.burstRadius}px 内其他敌人受 ${BLADE_DAMAGE.splash * 100}%，每敌每轮最多受到 ${BLADE_DAMAGE.splashLimit} 次溅射。碎刃为物理近战伤害，不暴击、不吸血、不积势。`, "mechanic", "极速流终极", "🗡✧"),
  reference("greatsword", "", "大剑",
    `战士重型近战流派，基础攻击${WB.styles.greatsword.damage}、攻速${WB.styles.greatsword.fireRate}/秒、范围${WB.styles.greatsword.range}px。自带重斩，破甲、剑气、裂地及三段斩等能力通过天赋获得；没有独立武器经验等级。`, "overview", "近战流派"),
  reference("greatsword", "heavy", "重斩",
    `每第${WB.heavyEvery}次普通挥砍触发重斩，基础伤害×${WB.heavyDamageMul}、攻击范围×${WB.heavyRangeMul}。破甲→剑气→裂地按天赋前置发展；跃击可搭配连闪，落地后 2 秒内下一刀重斩，不推进自然重斩计数。三段斩与连闪互斥。`),
];
