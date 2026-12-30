import { SPECIAL_UPGRADES, type SpecialUpgradeId } from "../game/data/specialShot";
import { LASER_UPGRADES, type LaserUpgradeId } from "../game/data/laser";
import { MISSILE_UPGRADES, type MissileUpgradeId } from "../game/data/missile";
import { isEn } from "./index";

type Upgrade = { readonly id: string; readonly name: string; readonly desc: string };
type Copy = readonly [name: string, desc: string];

function lookup(source: readonly Upgrade[], translations: Record<string, Copy>) {
  const english = new Map(Object.entries(translations));
  return (value: Upgrade | string, field: "name" | "desc"): string => {
    const item = typeof value === "string" ? source.find(u => u.id === value || u.name === value) : value;
    if (!item) return String(value);
    const copy = english.get(item.id);
    return isEn() && copy ? copy[field === "name" ? 0 : 1] : item[field];
  };
}

// Two legacy IDs remain in old saves but are no longer in the nine live upgrades.
const special = lookup(SPECIAL_UPGRADES, {
  doubleShot: ["Double Shot", "Each charged lane fires twice at 80% damage per shot. Volley fires six shots."],
  enhancedNormal: ["Boost Normal Shots", "Normal shots add 5% of base charged damage and inherit pierce, Pure Damage and Homing. They still grant no weapon XP."],
  partialTrue: ["Bonus True Damage", "Add 30% of charged projectile damage as true damage after conversion. Shares the projectile crit and excludes HP bonuses."],
  overload: ["Overload", "Every fourth charged attack after unlock deals ×1.8 damage. Volley and Double Shot count once. Countershot does not count."],
  currentHpDamage: ["Current HP Damage", "Add 5% of current HP as physical damage, capped at projectile damage after pierce and before conversion. No crits or bonuses."],
  maxHpDamage: ["Max HP Damage", "Add 2% of max HP as physical damage, capped at projectile damage after pierce and before conversion. No crits or bonuses."],
  fission: ["Split Shot", "Charged kills fire physical fragments at up to 2 nearby foes. Each deals 50% of raw projectile damage after falloff, rolls its own crit and cannot split again."],
  homing: ["Full Homing", "Charged shots steer toward the nearest foe."],
  trueDamage: ["Full True Damage", "Convert charged projectile damage to true damage at ×0.8. Armor still affects both HP bonuses. Difficulty reduction and pierce falloff still apply."],
} satisfies Record<Exclude<SpecialUpgradeId, "laser" | "missile">, Copy>);

const laser = lookup(LASER_UPGRADES, {
  wide: ["Beam Expander", "+50% width for all main beams."],
  long: ["Long Lens", "+25% beam range."],
  capacitor: ["Capacitor", "From next cycle, fire for 1.3s. Full contact earns 1.3 weapon XP."],
  cooling: ["Fast Recharge", "Base recharge falls from 0.3s to 0.2s before efficiency."],
  stable: ["Stabilizer", "+35% beam turn speed."],
  afterglow: ["Afterglow Trail", "Periodically leave a 0.25s trail at 20% of one beam's DPS when created. No focus. Only the strongest trail or echo applies. No crits, lifesteal, on-hit effects or XP."],
  pierce: ["Piercing Lens", "Main beams and piercing pulses retain 90% damage per target instead of 80%."],
  triple: ["Triple Beam", "Three full-power, full-range beams aim and focus separately. They converge if needed. Focus penetration applies only to each lock. Crit and on-hit rolls are shared per foe. XP counts once."],
  collapse: ["Collapse Pulse", "Each beam ends with a piercing pulse for 80% ATK, or 260% with Meltdown. Only the original target gets focus penetration. No Phase Lock bonus, crits, lifesteal, on-hit effects or XP."],
} satisfies Record<LaserUpgradeId, Copy>);

const missile = lookup(MISSILE_UPGRADES, {
  radius: ["Expanded Warhead", "+20% main, mini and resonance radii."],
  range: ["Long-Range Targeting", "+20% targeting range. Missiles fly farther and arcs reach farther."],
  vector: ["Vector Nozzle", "+35% turn speed for guided missiles."],
  motor: ["Booster", "+25% cruise speed for guided missiles."],
  eject: ["Quick Launch", "Launch time drops from 0.12s to 0.08s."],
  reload: ["Autoloader", "Cut reload time by 15%."],
  liner: ["Dense Lining", "+12% base missile damage. Also boosts minis, arcs and embers based on it."],
  twin: ["Twin Rack", "Fire two main missiles in sequence at 65% base damage each. Share the crit roll. Each volley grants at most 1 XP and one ion arc trigger."],
  pressure: ["Heavy Boost Missile", "Every third volley multiplies main damage by 1.35 and blast radius by 1.15. Mini, arc and ember damage stays the same."],
} satisfies Record<MissileUpgradeId, Copy>);

export const specialUpgradeName = (u: Upgrade | string) => special(u, "name");
export const specialUpgradeDesc = (u: Upgrade | string) => special(u, "desc");
export const laserUpgradeName = (u: Upgrade | string) => laser(u, "name");
export const laserUpgradeDesc = (u: Upgrade | string) => laser(u, "desc");
export const missileUpgradeName = (u: Upgrade | string) => missile(u, "name");
export const missileUpgradeDesc = (u: Upgrade | string) => missile(u, "desc");
