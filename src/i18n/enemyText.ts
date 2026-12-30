import { ENEMY_ENTRIES, enemyId } from "../game/codex/codexData";
import { eliteAttackMultiplier, eliteNovaMultiplier } from "../game/core/DamageMath";
import type { BossAttackId, BossPhase } from "../game/core/types";
import { BOSS_ATTACKS, BOSS_PHASES, isBossWave } from "../game/data/boss";
import { BOSS_ATTACK_PROFILES as BA, ENEMY_ATTACK_PROFILES as EA, HOSTILE_ATTACK_PROFILES as HA } from "../game/data/attackProfiles";
import { ETYPES, enemyCodexKey, waveTheme } from "../game/data/enemies";
import { CAUSE_LABELS, hitInfo } from "../ui/hitInfo";
import { isEn, pickText } from "./index";

type EnemyCopy = readonly [name: string, desc: string, hint: string, zhHint: string];
const enemies = new Map<string, EnemyCopy>([
  ["slime", ["Slime", "Rushes in packs. Slip through gaps before the swarm pins you to a wall.", "Slip through gaps", "沿空隙突围"]],
  ["bat", ["Bat", "Faster and frailer than a Slime. Watch your flanks and leave room to turn.", "Keep an exit", "留出退路"]],
  ["brute", ["Stone Beast", "A tough melee foe with heavy armor. Weak to frost and impact.", "Flank it", "绕开正面"]],
  ["shooter", ["Marksman", "Keeps its distance and fires. Resists frost and lightning but is weak to piercing.", "Strafe", "横移避弹"]],
  ["bomber", ["Firebug", "Rushes in and explodes. Highly resistant to fire. Drops nothing on self-destruction.", "Avoid the blast", "避开爆心"]],
  ["splitter", ["Splitter Slime", "Splits into two small slimes on death. They give no XP and cannot split. Save a follow-up attack.", "Expect a split", "留意分裂"]],
  ["splitling", ["Mini Slime", "Small, fragile spawn of a Splitter Slime. Never spawns alone, splits or drops XP.", "Clear the young", "清理子体"]],
  ["charger", ["Horned Beast", "Charges down the warning line and hits once per rush. Sidestep and punish its 1.2s stun after a rush or wall impact.", "Sidestep charges", "横移躲冲锋"]],
  ["drummer", ["War Drummer", "Allies within 120px gain 30% speed and 15% damage. Identical auras do not stack. Kill it early.", "Kill first", "优先击杀"]],
  ["spinner", ["Webspinner", "Locks on for 0.1s. Kill it before release or sidestep the web. A hit slows by 40% for 0.8s. Hits cannot stack or refresh. Misses leave no web.", "Dodge webs", "侧移躲飞网"]],
  ["burrower", ["Burrower", "Closes in underground, hidden from auto-targeting. Move out of the shrinking yellow circle before it surfaces.", "Leave the circle", "离开出土圈"]],
  ["lobber", ["Lava Hurler", "After 0.8s, a fire shell bursts in a 50px radius. A 24px fire patch lasts 3s and ticks every 0.25s. Cooldown 3.5s. Keep moving.", "Avoid fire", "绕开火地"]],
  ["bulwark", ["Crystal Beetle", "Its 120° frontal shield cuts damage by 60%. True damage and damage over time bypass the shield, not necessarily armor. After 0.6s it lunges 80px, hitting once. Flank it during the 0.8s shield gap.", "Attack the flank", "绕到侧面"]],
  ["tether", ["Volt Jelly", "A 0.8s warning precedes a 240×20px beam lasting 1.2s, checked every 0.3s. Sidestep or interrupt the windup or beam with a direct hit or hard control.", "Leave the line", "横移出线"]],
  ["brute_elite", ["Stone Colossus", "Melee elite from W4 with ×5 HP. Within 120px it winds up for 0.7s, then stomps for physical damage in 80px and knocks damaged targets back 80px. Cooldown 6s. Affixes start at W8 on T0–1 or W4 on T2–5.", "Back off before stomp", "躲开践踏"]],
  ["shooter_elite", ["Flying Eye", "A 280×24px gaze after 0.8s and a 90px collapse after 0.9s deal lightning damage and slow by 30% for 2s on damage. At close range it blinks 140px away after 0.3s. Split spawns Marksmans.", "Strafe the gaze", "横移避开凝视"]],
  ["drummer_elite", ["Drum Priest", "Allies within 140px gain 20% speed and damage. Only the strongest aura applies. After 0.7s a 150px physical shockwave speeds allies for 3s. Split spawns Drummers.", "Avoid sonic rings", "避开音爆环"]],
  ["boss_three", ["Three-Headed Behemoth", "Every 10 waves. At 70% and 35% HP it summons minions and gains 0.8s immunity. Immune to hard control and knockback. Slows are halved. Minions drop no XP or loot. Clear them to finish. It takes 15% extra damage for 1s after a charge or 0.8s after breath, the second frost ring or third thunder salvo. Stay close for frost rings. Each thunder salvo locks separately and hits once even on overlap. Lightning can jump through minions. Drops 2 chests, 1 potion and 8× elite XP.", "Punish openings", "抓住破绽"]],
]);

function enemyKey(value: string) {
  return value.startsWith("e:") ? value.slice(2) : value;
}

export function enemyName(value: string, elite = false): string {
  const key = enemyCodexKey(enemyKey(value), elite);
  const entry = ENEMY_ENTRIES.find(e => e.id === enemyId(key));
  return isEn() ? enemies.get(key)?.[0] ?? entry?.name ?? value : entry?.name ?? value;
}

export function enemyCodexDesc(value: string): string {
  const key = enemyKey(value);
  if (!isEn()) return ENEMY_ENTRIES.find(e => e.id === enemyId(key))?.desc ?? "";
  const desc = enemies.get(key)?.[1] ?? "";
  if (key === "lobber" || key === "bulwark" || key === "tether") return `From W${ETYPES[key].w0}. ${desc}`;
  if (key === "brute_elite" || key === "shooter_elite" || key === "drummer_elite") {
    const species = key === "brute_elite" ? "brute" : key;
    const attack = key === "brute_elite"
      ? ` ATK ×${eliteAttackMultiplier(4)} at W4, ×${eliteAttackMultiplier(8)} at W8 and ×${eliteAttackMultiplier(12)} from W12.`
      : "";
    return `${desc}${attack} Frost Nova deals ×${eliteNovaMultiplier(species)} ATK as frost damage.`;
  }
  return desc;
}

export const waveTacticHint = (key: string) => enemies.get(enemyKey(key))?.[isEn() ? 2 : 3] ?? "";
export const bossName = (phase?: BossPhase) => phase
  ? pickText(BOSS_PHASES[phase].name, ["Flame Head", "Frost Head", "Storm Head"][phase - 1])
  : enemyName("boss_three");

const themes = new Map(Object.entries({
  潮涌: "Surge", 前哨: "Outpost", 冲锋: "Charge", 鼓阵: "Drumline", 巢穴: "Lair",
  蛛巢: "Spider Nest", 伏击: "Ambush", 混合: "Mixed", 狂潮: "Onslaught", 深渊: "Abyss", 深渊狂潮: "Abyss Surge",
}));

export function waveThemeName(value: number | string): string {
  if (typeof value === "number" && isBossWave(value)) return bossName();
  const name = typeof value === "number" ? waveTheme(value).name : value;
  return isEn() ? themes.get(name) ?? name : name;
}

const bossAttacks: Record<BossAttackId, readonly [string, string]> = {
  stomp: ["Ground Stomp", "Move out of the stomp circle."],
  charge: ["Savage Charge", "Sidestep and strike while the beast is vulnerable."],
  breath: ["Scorching Breath", "Leave the cone and wait for the last breath."],
  nova: ["Twin Frost Rings", "Stay inside the safe center until both rings pass."],
  spikes: ["Glacial Spikes", "Strafe the spikes and avoid the ice they leave."],
  marks: ["Triple Thunderstrike", "Keep moving through all three lightning salvos."],
  chain: ["Lightning Chain", "Step off the line and away from minions along it."],
};
export const bossAttackName = (id: BossAttackId) => pickText(BOSS_ATTACKS[id].name, bossAttacks[id][0]);

const attacks = new Map<string, readonly [string, string]>([
  [HA.contact.skillId, ["Contact", "Keep an exit open. Avoid getting pinned."]],
  [HA.projectile.skillId, ["Barrage", "Strafe incoming shots."]],
  [HA.chargeContact.skillId, ["Charge", "Step aside and strike when the beast stops."]],
  [HA.bomber.skillId, ["Self-Destruct", "Leave the blast zone as soon as the Firebug stops."]],
  [HA.eliteNova.skillId, ["Frost Nova", "Leave the blue circle or dash as it bursts."]],
  [HA.groundFire.skillId, ["Burning Ground", "Avoid lingering fire patches."]],
  [HA.groundFrost.skillId, ["Frozen Ground", "Leave the slowing ice quickly."]],
  [HA.groundLightning.skillId, ["Charged Ground", "Get off the electrified ground."]],
  [EA.lob.skillId, ["Fire Shell", "Avoid the impact and the fire left behind."]],
  [EA.thrust.skillId, ["Lunge", "Sidestep and counter while the shield is down."]],
  [EA.tether.skillId, ["Discharge", "Strafe or hit the jelly directly to interrupt it."]],
  [EA.stomp.skillId, ["Stomp", "Leave the warning circle until the stomp ends."]],
  [EA.gaze.skillId, ["Gaze Ray", "Strafe once the eye locks its aim."]],
  [EA.collapse.skillId, ["Gravity Collapse", "Leave the marked area to avoid the slow."]],
  [EA.sonic.skillId, ["Sonic Ring", "Back away as the priest winds up."]],
]);
for (const id of Object.keys(bossAttacks) as BossAttackId[]) {
  attacks.set(BA[id].skillId, bossAttacks[id]);
}

const causes = new Map(Object.entries({
  contact: "Contact", projectile: "Shots / Rays", explosion: "Skills / Blasts", dot: "Damage over Time", unknown: "Other",
}));
export function damageCauseName(cause: string): string {
  return isEn() ? causes.get(cause) ?? "Other"
    : Object.hasOwn(CAUSE_LABELS, cause) ? CAUSE_LABELS[cause as keyof typeof CAUSE_LABELS] : "其他";
}

export function hitInfoText(event: Parameters<typeof hitInfo>[0]): ReturnType<typeof hitInfo> {
  if (!isEn()) return hitInfo(event);
  const relay = event.skillId === BA.chain.skillId && event.viaSummon;
  const info = event.skillId ? attacks.get(event.skillId) : undefined;
  const name = relay ? "Lightning Relay" : info?.[0] ?? damageCauseName(event.cause);
  const key = event.sourceType && enemyCodexKey(event.sourceType, !!event.sourceElite);
  return {
    label: key && enemies.has(key) ? enemyName(key) + " · " + name : name,
    hint: relay ? "Lightning jumps through minions. Avoid them as well as the main line." : info?.[1],
  };
}
