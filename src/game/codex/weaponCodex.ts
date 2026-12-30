import { KATANA_KILL_XP, KATANA_PICK_LEVELS, KATANA_THRESHOLDS } from "../data/katanaGrowth";
import type { CodexEntry } from "./codexData";
import { SPECIAL_LEVELS, SPECIAL_UPGRADES } from "../data/specialShot";
import { SPECIAL_SHOT_EVERY } from "../data/constants";
import { LASER, LASER_UPGRADES, LASER_XP } from "../data/laser";
import { LASER_DAMAGE } from "../data/combatBalance";
import { MISSILE, MISSILE_UPGRADES, MISSILE_XP } from "../data/missile";
import { MAGE_ELEMENTS, MAGE_REACTIONS, MAGE_STAFF_UPGRADES, STAFF_LEVELS, MAGE_CASTS_PER_ELEMENT,
  MAGE_REACTION_SOURCES, PRISM_TARGETS, reactionLabel } from "../data/elementalMage";
import { MAGE_BALANCE } from "../data/mageBalance";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { SHADOW_ENABLED } from "../data/katanaRework";
import { SHADOW_ADVANCED, SHADOW_ULTIMATES, SHADOW_OPENING } from "../data/talents/warrior";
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
    `每射击 ${SPECIAL_SHOT_EVERY} 次强化一次。齐射和连发都只算一次射击。每颗强化弹直击时，每让一个目标损失生命就得 1 点武器经验。穿透后还能再得，轨迹和碎片不计。天赋额外装填不会重置射击计数。`, "overview", "主武器"),
  reference("charged", "growth", "强化弹成长",
    `Lv.3 起强化弹能飞出射程，索敌距离不变。Lv.${firstSpecialUpgradeLevel}–${SPECIAL_LEVELS.length} 每级随机获得一项不重复的升级，在途弹丸保持发射时的效果。Lv.5 起可能获得过载等效果，Lv.11 起才可能获得完全追踪或完全真实伤害。每级所需经验为 ${xpText(SPECIAL_LEVELS.map(l => l.xpToNext))}。`),
  ...SPECIAL_UPGRADES.map(u => reference("charged", `upgrade-${u.id}`, u.name, u.desc,
    "upgrade", `Lv.${firstSpecialUpgradeLevel + u.minPick - 1} 起进入升级池`)),

  reference("laser", "", "激光",
    `自动锁敌，可边移动边照射。初始照射 ${LASER.duration} 秒，再回充 ${LASER.recharge} 秒。「光束输出」提高单束每秒伤害，「回充效率」缩短等待。每束照中自己的锁定目标 ${LASER.focusTime} 秒后满焦，对它穿甲 ${LASER_DAMAGE.focusPen * 100}%。学会「锁相」后满焦穿甲提高到 ${LASER_DAMAGE.lockPen * 100}%，主束还增伤 ${LASER_DAMAGE.focusBonus * 100}%。回充保留焦点，失锁通常会清空。`, "overview", "主武器"),
  reference("laser", "growth", "激光成长",
    `主束有效照射每秒得 ${LASER.xpPerSecond} 点经验，电容延长的照射也计入。多束、多目标只计一次，余辉、残像与脉冲不计。Lv.4 起每级一项，已开出的光束不变。新局最迟 Lv.9 获得快速回充，本轮收束即生效。Lv.10 获得三联激光，下轮开始用。旧局若已错过，后续升级优先补三联，每级仍只给一项。每级所需经验为 ${xpText(LASER_XP)}。`),
  ...LASER_UPGRADES.map(u => reference("laser", `upgrade-${u.id}`, u.name, u.desc, "upgrade",
    u.id === "triple" ? "新局 Lv.10 必得" : u.id === "cooling" ? "新局 Lv.5–9 获得" : `Lv.${u.minLevel} 起进入升级池`)),

  reference("missile", "", "导弹",
    `边移动边发射，导弹自动追踪目标。主弹直击伤害最高，爆炸波及的敌人离爆心越远，伤害越低。基础装填 ${MISSILE.reload} 秒，射程内有目标才开火。每 ${MISSILE.cycle} 轮同时触发已获得的蜂巢弹舱、离子战斗部和重型增压弹。换波接着计数。`, "overview", "主武器"),
  reference("missile", "growth", "导弹成长",
    `主弹爆炸让敌人损失生命，每轮得 1 点武器经验。双联主弹或一次炸中多个目标也只算一轮。小弹、追击弹、电弧和余烬不计。Lv.4 起每级获得一项不重复的升级。新局最迟 Lv.9 获得自动装填机，Lv.10 获得双联挂架。旧局若已错过，后续升级优先补双联，每级仍只给一项。每级所需伤敌轮数为 ${xpText(MISSILE_XP)}。`),
  ...MISSILE_UPGRADES.map(u => reference("missile", `upgrade-${u.id}`, u.name, u.desc, "upgrade",
    u.id === "twin" ? "新局 Lv.10 必得" : u.id === "reload" ? "新局 Lv.5–9 获得" : `Lv.${u.minLevel} 起进入升级池`)),

  reference("arcane", "", "元素使",
    `边走边对最近的敌人施放法阵。法杖 Lv.1、4、7 依次选择元素，每完成 ${MAGE_CASTS_PER_ELEMENT} 次施法按顺序切换。让同一敌人先灼烧再受冰击，可触发急淬。反过来先冰后火则是融化。要先学会对应反应。${PRISM_TARGETS}`, "overview", "主武器"),
  reference("arcane", "growth", "法杖成长与反应",
    `锁定目标并完成施法获得 1 点法杖经验，目标提前死亡也算。没有目标、施法中断或额外攻击都不计。每级所需为 ${xpText(STAFF_LEVELS.map(l => l.xpToNext))}。Lv.2 加快施法并扩大法阵，Lv.3 获得棱镜，Lv.6 强化棱镜。Lv.4 学会首个反应，Lv.7 再学两个，Lv.5、8、9 各强化一个反应。Lv.10 第 2 拍分影，反应伤害 60%。Lv.11 第 2、4 拍双影协奏，反应伤害 80%。两影不打直伤。Lv.12 休整选主后学会全部六种反应，保留已有专精。两影从当拍元素沿 A 火→冰→雷→火或 B 火→雷→冰→火接力。${MAGE_REACTION_SOURCES}`),
  ...Object.values(MAGE_ELEMENTS).map(e => reference("arcane", `element-${e.id}`, `${e.name}元素 · ${e.statusName}`,
    `${e.desc}法阵基础伤害为元素基准 ×${MAGE_BALANCE.directDamageMul} × 该元素直伤倍率。灼烧和闪电链单独计算，不乘法阵倍率。`, "mechanic", "法杖 Lv.1、4、7 可选", e.ico)),
  ...Object.values(MAGE_REACTIONS).map(r => reference("arcane", `reaction-${r.id}`, reactionLabel(r.id),
    `${r.desc} 学会后，按箭头顺序命中同一敌人即可，无需叠满或冻结。两种元素的增伤都生效，按${MAGE_ELEMENTS[r.to].name}系抗性减伤。`, "mechanic", `${r.suit} 套装 · 棱镜${r.suit === "A" ? "分散" : "集火"}`, "☯️")),
  ...MAGE_STAFF_UPGRADES.map(u => reference("arcane", `upgrade-${u.id}`, u.name, u.desc, "upgrade", "Lv.2–12 等级成长", u.ico)),

  reference("katana", "", "太刀",
    `战士快速近战流派，基础攻击${WB.styles.katana.damage}、攻速${WB.styles.katana.fireRate}/秒、范围${WB.styles.katana.range}px。自带势和居合。击杀获得独立太刀经验，武器最高 ${KATANA_THRESHOLDS.length} 级。`, "overview", "近战流派"),
  reference("katana", "style", "太刀 · 成长方式",
    `角色每升一级增加 0.4 点攻击，15、30、40 级另有攻击和生命加成。太刀单独成长，普通怪 ${KATANA_KILL_XP.normal} 点、精英 ${KATANA_KILL_XP.elite} 点，首领按该波普通怪配额结算，召唤物和分裂子体不计。开局选一次，太刀达到 ${KATANA_PICK_LEVELS.join("、")} 级时各获得一次选择，波末处理。移动、冲刺与挥砍命中积势，${WB.iai.cap} 层后按武器技（默认${keyLabel(DEFAULT_KEYBINDS.skill)}）出刀。普通冲刺保留积势。Lv.2 乱刃每 ${WB.flurry.every} 刀追加 ${WB.flurry.count} 刺，每刺 ${WB.flurry.ratio * 100}%。Lv.3 流·初可蓄至 ${WB.iai.overflowCap} 层，居合伤害从 ${WB.iai.baseRatio * 100}% 逐层升至 ${WB.iai.fullRatio * 100}%。Lv.4 疾刃在居合首段实际造成伤害后，整套收刀起攻速 +${WB.iai.hasteMul * 100}% 持续 ${WB.iai.hasteWindow} 秒，每套只触发一次。Lv.5 引风斩每连续 ${WB.gale.every} 刀追加一次前方 ${Math.round((WB.gale.spread * 180) / Math.PI)}°、${WB.gale.radius}px 的物理近战风斩，伤害为 ${Math.round(WB.gale.ratio * 100)}%，并将实际可牵引的敌人向身前收拢；引风护体按实际牵引的不同敌人数，每名获得 ${(WB.gale.shieldPerTarget * 100).toFixed(1)}% 最大生命护盾，最多计 ${WB.gale.shieldMaxTargets} 名（${Math.round(WB.gale.shieldMaxRatio * 100)}%），持续 ${WB.gale.shieldDuration} 秒，重复触发刷新但不叠加。Lv.6 流·续按当前势层提高常规挥砍攻速，每层 +${(WB.flow.atkSpeedPerStack * 100).toFixed(1)}%。Lv.7 连斩：普通挥砍命中时 ${Math.round(WB.katanaChain.chance * 100)}% 概率立即重置攻击间隔，最多连续触发 ${WB.katanaChain.maxChain} 次，不回血。Lv.8 回旋斩：身边有 ${WB.spin.surroundCount} 名敌人时自动 ${Math.round((WB.styles.katana.range * WB.spin.radiusMul))}px 范围的 360° 环斩，造成 ${Math.round(WB.spin.ratio * 100)}% 攻击力物理近战伤害，冷却 ${WB.spin.cooldown} 秒。Lv.9 刃锋：普通挥砍与回旋斩命中攻击半径最外侧 ${Math.round((1 - WB.bladeEdge.innerRatio) * 100)}% 的敌人时，该次伤害提高 ${Math.round((WB.bladeEdge.outerMul - 1) * 100)}%。Lv.10 流·极使满 12 层居合伤害提高 ${Math.round((WB.extreme.damageMul - 1) * 100)}%，首段造成伤害后恢复 ${WB.extreme.healRatio * 100}% 最大生命，每次只回一次。Lv.11 明镜止水每波首次跌破 ${WB.mirror.threshold * 100}% 生命时解除减速与击退，补满势并无敌、不可锁定 ${WB.mirror.duration} 秒，致命伤保留 1 血。Lv.12 刀心通明每 ${WB.clarity.hits} 次主动居合首段造成伤害后，${WB.clarity.duration} 秒内移动和普攻击势翻倍、攻速提高 ${Math.round((WB.clarity.attackSpeedMul - 1) * 100)}%，期间暂停计数。雷光一闪可自动追斩并最多再闪两次。改造期间未开放的选择保留空位。`),
  reference("katana", "counter", "反击流 · 八方振刀",
    `看到金色十字按振刀（默认 ${keyLabel(DEFAULT_KEYBINDS.guard)}）。可接蓄力扑击、角兽冲锋、晶甲虫突进、掘地虫破土、岩石兽重击、岩石巨兽践踏，以及三首巨兽的冲撞和践踏。攻击落空不加点。战鼓祭司音波和远程攻击不能振。按住可格挡普通接触，减伤 75%，挡后半秒内松开反斩。成功振刀后 0.8 秒内按冲刺键（默认 ${keyLabel(DEFAULT_KEYBINDS.dash)}）发动见切，需一格冲刺并原数返还。可用移动方向指定刀路。振刀、见切各加 1 点，格挡加 0.2 点，未格挡损血扣 0.5 点。2、8、20 点升阶，本次两刀仍用旧阶。普通冲刺和居合独立。未开放的天赋保留空位。`),
  ...(SHADOW_ENABLED ? [reference("katana", "shadow", "残影流 · " + SHADOW_OPENING.n,
    `${SHADOW_OPENING.d} 真身落空也能派影。前进 ${WB.shadow.drawDistance} px 开刃，靠墙时最迟走到短程的一半就开刃。物理近战，不暴击、不吸血、不回势。`),
    reference("katana", "shadow-arts", "残影流 · 进阶",
      `Lv.3 选一项，Lv.5 可补另一项。${SHADOW_ADVANCED.map(card => card.n + " · " + card.d).join(" ")} 没有旧影时不触发回斩。斩影只钩刀路外的敌影，两侧优先各一只，同侧也可钩满。空位只补前方目标，不回钩身后。`),
    reference("katana", "shadow-ultimate", "残影流 · 终极二选一",
      `两项进阶齐备后，太刀 Lv.11 起选其一。首次获得即充满，开招消耗 100 点，收招不另扣。两种终极按开招时攻击力计算，不乘居合影伤倍率。影织每轮起冲时定点。换影落刀后可按收招键回身，冲刺或居合期间不可回身。只有主动回身位移时免伤。\n${SHADOW_ULTIMATES.map(card => card.n + " · " + card.d).join(" ")}`),
  ] : []),
  reference("katana", "speed", "极速流 · 天赋路线",
    `开局选雷光一闪。太刀 Lv.3 可选居合·残刃或居合·折返，Lv.5 可补齐另一项。折返发动时优先锁定 ${WB.iai.flash.radius}px 内的首领，其次精英。同级优先最大生命值高的，再选较近者。无强敌时以自身为中心。阵心固定，角色原地收刀。两项齐备后，Lv.11 可选神速或千刃，本局只能学一种。首次获得时能量充满。按主终极键（默认 ${keyLabel(DEFAULT_KEYBINDS.ultimate)}）消耗 ${WB.ultimate.cost} 点能量释放。战斗中每秒恢复 ${WB.ultimate.passive} 点，普攻命中加 ${WB.ultimate.swing} 点，主动居合首段命中加 ${WB.ultimate.iai} 点。每刀只计一次，派生攻击不回能。终极生效期间暂停恢复，换波保留余额。`),
  reference("katana", "time-cut", "神速 · 收刀结算",
    `${WB.ultimate.speedDuration} 秒内，敌人与弹幕按 ${WB.ultimate.enemyRate * 100}% 速度行动，自身移速与攻速提高 ${Math.round((WB.ultimate.speedMul - 1) * 100)}%。命中时照常判定吸血和续闪。累计伤害足以击杀的敌人停止行动，不再成为目标。收刀时统一扣血、掉落并结算经验。神速期间仍会受伤，若阵亡，暂存伤害作废。`, "mechanic", "极速流终极", "⚡⏱"),
  reference("katana", "blades", "千刃 · 留刃与召回",
    `${WB.ultimate.bladeDuration} 秒内，每次普攻留 1 枚碎刃，乱刃、引风斩、回旋斩各留 2 枚，居合及追击每段、折返每笔各留 1 枚。按收招键或时间结束时，等已起手的乱刃和居合连招留完碎刃再一起召回。新招式不再留刃，残刃复斩不影响召回。碎刃飞向召回开始时你所在的位置。留刃时每枚造成 ${BLADE_DAMAGE.place * 100}% 普攻伤害。同次召回对同一目标，前 ${BLADE_DAMAGE.fullHits} 枚各造成 ${BLADE_DAMAGE.early * 100}%，之后每枚 ${BLADE_DAMAGE.late * 100}%。每 ${BLADE_DAMAGE.burstEvery} 枚贯穿触发爆刃，目标受 ${BLADE_DAMAGE.burst * 100}%，${WB.ultimate.burstRadius}px 内其他敌人受 ${BLADE_DAMAGE.splash * 100}%，每敌每轮最多受到 ${BLADE_DAMAGE.splashLimit} 次溅射。碎刃为物理近战伤害，不暴击、不吸血、不积势。`, "mechanic", "极速流终极", "🗡✧"),
  reference("greatsword", "", "大剑",
    `角色每级增加 0.2 点攻击，15、30、40 级另有攻击和生命加成。优先挥向这一刀够得着的最近目标，能同时击中前方多个敌人。基础轻斩 ${WB.styles.greatsword.range}px，重斩 ${WB.styles.greatsword.range * WB.heavyRangeMul}px，碰到敌人身体就能出刀。基础伤害 ${WB.styles.greatsword.damage}，常规挥砍每秒 ${WB.styles.greatsword.fireRate} 次。近战攻击无视目标剩余护甲的 ${WB.armorPen * 100}%。大剑自带重斩，没有独立武器等级。捡球提升人物等级，选天赋可依次学会「破甲」「剑气」「裂地」。`, "overview", "近战流派"),
  reference("greatsword", "heavy", "重斩",
    `每挥砍 ${WB.heavyEvery} 刀，最后一刀是重斩。伤害 ×${WB.heavyDamageMul}，范围 ×${WB.heavyRangeMul}，到下一刀的间隔 ×${WB.heavyIntervalMul}。一刀打中几只都只算一刀，暂时离开敌人也保留计数。\n` +
    `冲刺和跃击本身不计刀数。学会「连闪」后，冲刺结束或跃击落地后 ${WB.lianShan.critWindow} 秒内的下一刀变成重斩，保留原计数。若已挥砍 ${WB.heavyEvery - 1} 刀，就能连续打出两次重斩。「三段斩」与「连闪」互斥。`),
];
