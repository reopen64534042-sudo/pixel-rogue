import type { AttackFeature, DamageSource } from "../game/core/types";
import { ATTR_DEFS, groupLabel, rarityLabel, type AttrGroup } from "../game/core/AttributeSystem";
import { DAMAGE_TYPES, type DamageTypeId } from "../game/data/damageTypes";
import { difficultyEffects, difficultyPercent, difficultyTierConfig,
  type DifficultyState, type DifficultyTier, type DifficultyTierConfig } from "../game/data/difficulty";
import { DMG_NAMES } from "../ui/uiShared";
import { isEn, pickText } from "./index";

const tiers = ["Standard", "Advanced", "Torment", "Nightmare", "Inferno", "Despair"] as const;
const summaries = [
  "Standard rules. Abyss Surge begins on W21.",
  "Stronger foes. Healing and lifesteal −34% at W30.",
  "Stronger waves. Elite affixes from W4.",
  "4% base damage reduction. Elite affixes from W4.",
  "8% base damage reduction. Healing and lifesteal −46% at W30.",
  "12% base damage reduction. Healing and lifesteal −50% at W30.",
] as const;
type Tier = DifficultyTier | DifficultyTierConfig;
const config = (tier: Tier) => typeof tier === "number" ? difficultyTierConfig(tier) : tier;
export function difficultyTierName(tier: Tier) {
  const c = config(tier);
  return pickText(c.name, tiers[c.tier]);
}
export function difficultyShortLabel(tier: Tier) {
  const c = config(tier);
  return pickText(c.shortLabel, `T${c.tier} ${tiers[c.tier]}`);
}
export function difficultySummary(tier: Tier) {
  const c = config(tier);
  return pickText(c.summary, summaries[c.tier]);
}
export function difficultyRules(tier: Tier): readonly string[] {
  const c = config(tier);
  if (!isEn()) return c.rules;
  const pct = difficultyPercent;
  const rules = c.tier === 0 ? ["W1–20 standard strength"] : [
    `Mobs and elites: HP +${pct(c.hpBonus)} · ATK +${pct(c.attackBonus)} · Armor +${c.armorAdd} · Speed +${pct(c.speedBonus)}`,
    `Elite HP ×${1 + c.eliteHpBonus} · W10 boss HP +${pct(c.firstBossHpBonus)} · Kill XP +${pct(c.xpBonus)}`,
  ];
  rules.push((c.drBonus ? `Enemy damage reduction ${pct(c.drBonus)} · ` : "") + `Elites gain affixes from W${c.eliteAffixFrom}.`);
  return rules;
}
export function difficultyEffectsText(diff: DifficultyState): string[] {
  if (!isEn()) return difficultyEffects(diff);
  const effects: string[] = [];
  if (diff.totalDr > 0) effects.push("Enemy damage reduction " + difficultyPercent(diff.totalDr));
  if (diff.healingDecay > 0) effects.push("Healing and lifesteal −" + difficultyPercent(diff.healingDecay));
  return effects;
}

const damageTypes: Record<DamageTypeId, string> = {
  physical: "Physical", energy: "Energy", gravity: "Gravity", fire: "Fire", frost: "Frost",
  lightning: "Lightning", true: "True",
};
export const damageTypeName = (id: DamageTypeId) => pickText(DAMAGE_TYPES[id].label, damageTypes[id]);
const features: Record<AttackFeature, readonly [string, string]> = {
  slash: ["斩击", "Slashing"], pierce: ["穿刺", "Piercing"], impact: ["冲击", "Impact"],
  beam: ["光束", "Beam"], explosion: ["爆炸", "Blast"],
};
export const attackFeatureName = (id: AttackFeature) => pickText(...features[id]);

// Source label, related talent in Chinese, related talent in English.
const sources = new Map<string, readonly [string, string, string]>(Object.entries({
  bullet: ["Normal & Charged Shots", "普通弹、强化弹及其轨迹", "Bullets, charged shots and trails"],
  laser: ["Laser", "激光武器", "Laser"],
  missileMain: ["Main & Follow-Up Missiles", "导弹核心", "Missile Core"],
  missileSwarm: ["Swarm", "蜂群", "Swarm"],
  missileArc: ["Arcs & Resonance", "电弧 / 共振", "Arcs / Resonance"],
  missileBurn: ["Missile Embers", "导弹余烬", "Missile Embers"],
  orbit: ["Orbiting Blades", "护刃 / 刃轮", "Blade Guard / Wheel"],
  chain: ["Lightning", "雷霆连锁", "Lightning Chain"],
  meteor: ["Meteor", "星陨", "Starfall"],
  explode: ["Blast", "爆炸", "Blast"],
  thorns: ["Thorns", "荆棘重铠", "Thorn Armor"],
  burn: ["Burn", "灼烧", "Burn"],
  shock: ["Recoil", "碎盾反震", "Shield Recoil"],
  reflect: ["Blade Deflect", "刃返", "Deflect"],
  melee: ["Melee", "平A / 近战增幅", "Basic / Melee Boost"],
  iai: ["Quick Draw", "居合", "Quick Draw"],
  blades: ["Thousand Blades", "千刃", "Thousand Blades"],
  shadow: ["Echo Slash", "留影斩", "Echo Slash"],
  shadowReturn: ["Return Slash", "原路回斩", "Return Slash"],
  shadowCross: ["Follow-up Slash", "普攻追斩", "Follow-up Slash"],
  shadowRush: ["Shadow Rush", "分身突斩", "Shadow Rush"],
  shadowSever: ["Sever", "斩影", "Sever"],
  shadowWeave: ["Shadow Weave", "影织", "Shadow Weave"],
  shadowSwap: ["Shadow Swap", "换影", "Shadow Swap"],
  qi: ["Blade Wave", "剑气", "Blade Wave"],
  fissure: ["Fissure", "裂地", "Fissure"],
  tri: ["Triple Slash", "三段斩", "Triple Slash"],
  cast: ["Spell Circle", "法阵", "Spell Circle"],
  element: ["Elements", "元素印记", "Elemental Marks"],
  reaction: ["Reactions", "元素反应", "Elemental Reactions"],
  domain: ["Collapse Field", "领域、黑洞与连斩", "Domains, holes and slashes"],
} satisfies Record<DamageSource, [string, string, string]>));
export const damageSourceName = (id: string) => isEn() ? sources.get(id)?.[0] ?? id : DMG_NAMES[id] ?? id;
export const damageSourceTalent = (id: string) => sources.get(id)?.[isEn() ? 2 : 1] ?? "";

const groups = { offense: "Offense", defense: "Defense", special: "Sustain", utility: "Utility" };
export const attrGroupName = (group: AttrGroup) => pickText(groupLabel(group), groups[group]);
export const rarityName = (tier: number) =>
  pickText(rarityLabel(tier), ["Common", "Rare", "Epic", "Legendary"][tier]);

const labels = new Map(Object.entries({
  "攻击": "ATK",
  "元素伤害": "Element Damage",
  "基础伤害": "Base Damage",
  "领域值": "Domain Power",
  "攻速": "Attack Speed",
  "施法速度": "Cast Speed",
  "光束输出": "Beam Power",
  "装填速率": "Reload Speed",
  "暴击": "Crit Chance",
  "暴击率": "Crit Chance",
  "暴击伤害": "Critical Damage",
  "全局增伤": "Global Damage Bonus",
  "生命": "Health",
  "护甲": "Armor",
  "防护": "Protection",
  "闪避": "Dodge",
  "吸血": "Life Steal",
  "生命回复": "Health Regeneration",
  "移速": "Move Speed",
  "射程": "Range",
  "施法距离": "Cast Range",
  "近战范围": "Melee Reach",
  "法阵范围": "Circle Radius",
  "领域范围": "Domain Radius",
  "回充效率": "Recharge Efficiency",
  "爆炸半径": "Blast Radius",
  "角色属性与天赋": "Stats & Talents",
  "输出": "Offense",
  "击退（弱 / 中 / 强）": "Knockback (Low / Medium / High)",
  "生存": "Defense",
  "续航": "Sustain",
  "功能": "Utility",
  "局内信息": "Run Info",
  "专属机制": "Weapon Mechanics",
  "成长与触发规则": "Growth & Triggers",
  "当前升级": "Current Upgrades",
  "已学天赋": "Learned Talents",
  "基础攻击": "Base Attack",
  "当前攻速": "Attack Speed",
  "火焰增伤": "Fire",
  "冰霜增伤": "Frost",
  "雷电增伤": "Lightning Damage Bonus",
  "护甲穿透": "Armor Penetration",
  "普通弹基准": "Base Shot Damage",
  "强化弹基准": "Base Charged Shot Damage",
  "普通弹穿透": "Normal Shot Pierce",
  "强化弹穿透": "Charged Shot Pierce",
  "穿透后伤害": "Damage After Pierce",
  "强化弹飞行": "Charged Shot Travel",
  "单束每秒伤害": "Damage per Second per Beam",
  "光束宽度": "Beam Width",
  "常规回充": "Base Recharge",
  "主弹基准伤害": "Base Missile Damage",
  "常规装填": "Base Reload",
  "主弹爆炸半径": "Main Blast Radius",
  "每轮主弹": "Missiles per Salvo",
  "破译进度": "Scan Progress",
  "最高电荷": "Peak Charge",
  "生命上限": "Max Health",
  "护甲减伤": "Armor Mitigation",
  "当前普通减伤": "Normal Damage Reduction",
  "护盾": "Shield",
  "火焰抗性": "Fire Resistance",
  "冰霜抗性": "Frost Resistance",
  "雷电抗性": "Lightning Resistance",
  "近 1 秒吸血上限": "Life Steal Cap (Last 1s)",
  "本波治疗和吸血效率": "Healing & Life Steal This Wave",
  "移动速度": "Move Speed",
  "冲刺回充": "Dash Recharge",
  "人物等级": "Character Level",
  "人物经验": "Character XP",
  "武器等级": "Weapon Level",
  "武器经验": "Weapon XP",
  "等级成长/级": "Growth per Level",
  "等级成长累计": "Total Level Gains"
}));

const hints = new Map(Object.entries({
  "提高领域、连斩与黑洞的攻击力伤害，并提高生命压缩的伤害上限": "Boost ATK damage from domains, slashes and holes, plus the HP compression cap.",
  "独立提高伤害、牵引、控制与辅助效果；与人物升级合计上限 200": "Boost damage, pull, control and support. Cap 200 including level gains.",
  "提高光束每秒伤害": "Boost beam DPS.",
  "缩短导弹装填间隔，不加快爆炸动画": "Shorten reloads without speeding up blasts.",
  "加快领域施放；连斩仍为每秒 10 轮，收拢时间与坍缩锁不变": "Cast faster. Slashes stay at 10/s. Collapse time and lock stay fixed.",
  "延长导弹索敌与可追踪距离": "Extend targeting and tracking range.",
  "缩短两轮激光之间的回充时间，不加快聚焦；上限 +300%": "Shorten recharge without speeding focus. Cap +300%.",
  "扩大主弹、小弹与共振范围，不提高单目标伤害": "Widen missile, mini and resonance blasts. Single-target damage stays fixed.",
}));

export function attrStatLabel(value: string): string {
  const label = value === "defense" ? "防护" : value === "critChance" ? "暴击率"
    : ATTR_DEFS.find(def => def.stat === value)?.label ?? value;
  return isEn() ? labels.get(label) ?? label : label;
}
export const attrStatHint = (hint = "") => isEn() ? hints.get(hint) ?? hint : hint;
