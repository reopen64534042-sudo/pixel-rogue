import type { GameCore } from "../game/core/GameCore";
import type { Player, Talent } from "../game/core/types";
import { talentRequirement } from "../game/data/talents/common";
import { talentDescription } from "../ui/uiShared";
import { isEn } from "./index";

// Keys are save identities. Never translate them before looking up the card.
const cards = new Map<string, { name: string; pv: string; d: string }>([
  ["快速装填", { name: "Quick Load", pv: "+1 pierce, retain 80%",
    d: "Normal and charged shots pierce one more target and keep 80% damage per pierce, up from 50%." }],
  ["超载装填", { name: "Overcharge", pv: "+1 pierce, 30% floor",
    d: "All bullets gain another pierce. Charged and enhanced normal shots retain at least 30% of initial damage, except Countershot." }],
  ["贯穿轨迹", { name: "Piercing Trail", pv: "Leave a 0.6s trail",
    d: "Charged shots leave a 0.6s energy trail. Each segment deals 15% of the projectile's raw damage when laid, once per enemy." }],
  ["齐射", { name: "Volley", pv: "3 lanes at 50%",
    d: "Charged shots split into three lanes at half damage each. Normal shots are unchanged." }],
  ["贯穿标记", { name: "Piercing Mark", pv: "Mark for +15%",
    d: "Direct charged hits mark foes. Later charged projectiles and their bonus true damage gain 15%. Normal shots cannot stack marks." }],
  ["深痕", { name: "Deep Scars", pv: "2 permanent marks",
    d: "Marks stack twice and persist when switching targets. Each adds 15% to charged projectiles and their bonus true damage." }],
  ["处决", { name: "Execute", pv: "Auto-crit at ≤20% HP",
    d: "Direct charged hits always crit against marked foes at or below 20% HP, with +40% crit damage." }],
  ["长弓", { name: "Longbow", pv: "+15% range",
    d: "Gain 15% range." }],
  ["短弓", { name: "Shortbow", pv: "+20% rate, −10% range",
    d: "Lose 10% range and gain 20% fire rate." }],
  ["距离即收益", { name: "Long Shot", pv: "Up to +25% at range",
    d: "Fire from 50/75/92% of range for +5/15/25% damage. The last band adds 10% crit chance and one charged pierce." }],
  ["冷读", { name: "Cold Read", pv: "Dodge to load a crit",
    d: "A stat dodge loads a charged shot and guarantees a crit on its next direct hit. Already guaranteed crits save the bonus. Dashes do not trigger it." }],
  ["滞空", { name: "Hang Time", pv: "Dodge for 0.5s immunity",
    d: "A stat dodge loads a charged shot and grants immunity and +20% speed for 0.5s. Dashes do not trigger it." }],
  ["余韵", { name: "Afterglow", pv: "Dodge for +30%",
    d: "After a stat dodge, the next direct charged hit gains 30% projectile and bonus true damage, even on a guaranteed crit." }],
  ["赌命", { name: "All In", pv: "2s of charged crits",
    d: "After dodging, all shots are charged for 2s. Projectiles and trails created then always crit. Take 25% more damage. Lasts 4s if at ≤30% HP when dodging." }],
  ["惊弓", { name: "Hair Trigger", pv: "Retreat on contact",
    d: "On contact, step back 40px and charge your next shot. 3s cooldown." }],
  ["逆矢", { name: "Countershot", pv: "150% counter on touch",
    d: "On contact, fire a charged counter at 150% damage. 3s cooldown." }],
  ["双段疾冲", { name: "Double Dash", pv: "+1 dash charge",
    d: "Store one extra dash. Each completed dash adds one step to your charged shot cycle." }],
  ["疾行", { name: "Fleetfoot", pv: "+25% dash distance",
    d: "Dash 25% farther. On landing, gain 20% fire rate for 0.5s and charge the next shot." }],
  ["锁相", { name: "Phase Lock", pv: "Full focus gives +25% damage",
    d: "Focus boosts main beam damage against its target. At full focus, penetration rises from 15% to 30% and damage rises 25%. Keep focus on recharge. Lose it on unlock or after missing for over 0.15s by default." }],
  ["热穿", { name: "Thermal Pierce", pv: "No falloff past lock at 75%",
    d: "At 75% focus, the main beam stops losing damage after reaching its target. Earlier losses remain. Pulses still decay per hit." }],
  ["熔断", { name: "Meltdown", pv: "180% pulse at full focus",
    d: "At beam end, full focus fires a piercing pulse for 180% ATK and keeps 25% focus. Combines with Collapse for 260%. Only the original target gets focus penetration. No Phase Lock bonus, crits, lifesteal or on-hit effects." }],
  ["猎手接力", { name: "Hunter’s Relay", pv: "Keep 60% focus on kill",
    d: "When the main beam kills its locked target, transfer 60% focus to the next target." }],
  ["折光步", { name: "Prism Step", pv: "Dash to leave a 1s echo",
    d: "Dash while firing to leave a 1s beam in the original direction at 35% of one beam's DPS at dash time. No focus. Only the strongest echo or afterglow applies. No crits, lifesteal, on-hit effects or XP." }],
  ["冷却滑行", { name: "Coolant Slide", pv: "Dash halves recharge",
    d: "Dash during recharge to halve the remaining time, once per cycle." }],
  ["远距校准", { name: "Range Calibration", pv: "+40% focus gain at range",
    d: "Build focus 40% faster when the locked target is at least 60% of your range away." }],
  ["紧急散射", { name: "Emergency Burst", pv: "Blast nearby foes away",
    d: "When a foe comes within 25px, flash a cone at the nearest foe for 80% ATK and 18px knockback. 3s cooldown." }],
  ["稳束扫描", { name: "Steady Sweep", pv: "+40% turn speed",
    d: "Beams turn 40% faster to track crossing targets." }],
  ["预热电池", { name: "Warm Start", pv: "Keep focus for 0.4s",
    d: "Raise the grace period for missing a target from 0.15s to 0.4s." }],
  ["偏振穿透", { name: "Polarized Pierce", pv: "+5 points of retention",
    d: "Main beams and piercing pulses keep 5 more percentage points of damage per pierced target, up to 95%." }],
  ["光压退敌", { name: "Photon Push", pv: "Beams push foes back",
    d: "Main beams nudge foes away on hit, once per target every 0.4s." }],
  ["余能回收", { name: "Energy Salvage", pv: "−0.03s recharge per kill",
    d: "Each main beam kill cuts this cycle's base recharge by 0.03s, up to 0.15s, before recharge efficiency." }],
  ["冷凝护甲", { name: "Cryo Armor", pv: "−15% damage on recharge",
    d: "Take 15% less damage while the laser recharges." }],
  ["猎杀信标", { name: "Hunt Beacon", pv: "Mark for 6s and +10%",
    d: "The first valid direct hit per volley marks a survivor for 6s. Splash and immune hits do not count. Main missiles prioritize marked foes in range and deal 10% more to them." }],
  ["弱点破译", { name: "Weakness Scan", pv: "3 volleys trigger true damage",
    d: "Directly hit the same target on 3 volleys, counting the mark, for 15% of base missile damage as true damage. Keep 1 stack after triggering. Phase immunity preserves prior progress." }],
  ["终结指令", { name: "Kill Order", pv: "Transfer mark on kill",
    d: "A main missile or Decode kill on the marked foe moves the mark and fires a 50% base pursuit missile. Keep up to 1 Decode stack. 1.5s cooldown. Cannot chain." }],
  ["持续追击", { name: "Relentless Hunt", pv: "90% follow-up on Decode",
    d: "If the decoded foe is still vulnerable, fire a physical pursuit missile at it for 90% base damage. Once per volley, no crits or chains. If intercepted, a valid original beacon keeps one direct Decode chance this volley." }],
  ["蜂巢弹舱", { name: "Hive Pod", pv: "3 minis every third volley",
    d: "Every third volley fires 3 mini missiles at 35% base damage each with a 12px base radius. Minis grant no weapon XP." }],
  ["分导协同", { name: "Linked Guidance", pv: "Minis spread out",
    d: "Minis seek separate targets outside the main blast. They can converge if targets run out." }],
  ["蜂群回收", { name: "Swarm Salvage", pv: "Store up to 3 extra minis",
    d: "Each mini that kills recovers one round, up to 3. The next swarm fires them at 25% base damage. Recovered rounds cannot be salvaged again." }],
  ["离子战斗部", { name: "Ion Warhead", pv: "Arc to 2 foes every third volley",
    d: "Every third volley, the first damaging main hit arcs to up to 2 foes outside the blast for 35% base lightning damage each. The blast stays physical." }],
  ["电弧接力", { name: "Arc Relay", pv: "Arcs jump once at 60%",
    d: "Each arc jumps to one new target at 60% damage. Arcs can hit up to 4 distinct foes per volley." }],
  ["过载共振", { name: "Overload Resonance", pv: "3 charges trigger a burst",
    d: "On arc volleys, direct main hits and arcs charge survivors once per foe for 8s. At 3 charges, spend 2 to deal 40% base lightning damage nearby." }],
  ["雷爆攻坚", { name: "Thunder Breach", pv: "Lightning every third volley",
    d: "Every third volley converts the entire main blast to lightning at 80% power. Blast bonuses still apply. Strong against armor, weak against lightning resist. Arcs and relays are unchanged." }],
  ["惯性装填", { name: "Inertial Reload", pv: "Dash cuts reload by 35%",
    d: "Dash during reload to cut remaining time by 35%, once per volley." }],
  ["近炸保险", { name: "Proximity Fuse", pv: "Push back nearby foes",
    d: "When a foe comes within 24px, emit a harmless 120° shockwave toward the nearest foe. Push up to 12px. 3.5s cooldown." }],
  ["弹幕掩护", { name: "Covering Fire", pv: "Clear 2 shots per volley",
    d: "Main blasts clear up to 2 hostile shots per volley. Reflected shots and ground hazards are unaffected." }],
  ["余烬滞留", { name: "Lingering Embers", pv: "Leave fire for 1.6s",
    d: "Main impacts leave embers for 1.6s, dealing 12% base fire damage per second, even on lightning volleys. Only the strongest overlapping burn applies." }],
  ["应急装甲", { name: "Emergency Armor", pv: "−25% direct damage early",
    d: "Take 25% less direct damage for the first 35% of each reload. Ends when loaded. Damage over time is unaffected." }],
]);

const categories = new Map(Object.entries({
  核心: "Core", 标记: "Mark", 距离: "Range", 生存: "Defense", 脱离: "Escape", 机动: "Mobility",
  增幅: "Boost", 猎杀: "Hunt", 蜂群: "Swarm", 离子: "Ion", 防守: "Defense", 弹幕: "Barrage",
  区域: "Area", 导弹猎杀: "Missile Hunt", 导弹蜂群: "Missile Swarm", 导弹离子: "Missile Ion",
}));

export const talentName = (name: string) => isEn() ? cards.get(name)?.name ?? name : name;
export const talentCategory = (cat: string) => isEn() ? categories.get(cat) ?? cat : cat;
export const talentSlotName = (slot = "") => talentCategory(slot);

export function talentRequirementText(u: Talent): string {
  if (!isEn()) return talentRequirement(u);
  if (u.requires) return "Needs " + talentName(u.requires);
  if (u.chainAlternatives) return "Needs " + u.chainAlternatives.map(talentName).join(" or ");
  if (u.mageMinElements) return `Needs ${u.mageMinElements} elements`;
  return u.reqHint === "需闪避率大于 0" ? "Needs dodge > 0" : u.reqHint ?? "";
}

export function talentPreviewText(u: Talent, p: Player): string {
  return isEn() ? cards.get(u.n)?.pv ?? u.pv(p) : u.pv(p);
}

export function talentDetailText(u: Talent, core: GameCore): string {
  if (isEn() && u.n === "离子战斗部" && core.talentRoute.legacyIon) {
    return "Legacy run. Every third volley converts the full blast to lightning and arcs to 2 foes at 35% each. Only Resonance is available at the final tier.";
  }
  return (isEn() && cards.get(u.n)?.d) || talentDescription(u, core);
}

export const talentCodexText = (name: string, desc?: string) => isEn() ? cards.get(name)?.d ?? desc : desc;
