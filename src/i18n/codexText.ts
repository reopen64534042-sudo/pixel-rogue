import { SPECIAL_LEVELS } from "../game/data/specialShot";
import type { CodexEntry } from "../game/codex/codexData";
import { SPECIAL_SHOT_EVERY } from "../game/data/constants";
import { LASER, LASER_XP } from "../game/data/laser";
import { LASER_DAMAGE } from "../game/data/combatBalance";
import { MISSILE, MISSILE_XP } from "../game/data/missile";
import { isEn } from "./index";
import { enemyName, enemyCodexDesc, weaponName, talentName, talentCodexText, talentSlotName,
  specialUpgradeName, specialUpgradeDesc, laserUpgradeName, laserUpgradeDesc, missileUpgradeName, missileUpgradeDesc } from "./gameText";

export function upgradeCopy(weapon: string, name: string, desc?: string) {
  if (weapon === "charged") return [specialUpgradeName(name), specialUpgradeDesc(name)];
  if (weapon === "laser") return [laserUpgradeName(name), laserUpgradeDesc(name)];
  if (weapon === "missile") return [missileUpgradeName(name), missileUpgradeDesc(name)];
  return [name, desc ?? ""];
}

export function entrySlot(e: CodexEntry) {
  if (!isEn() || !e.weapon) return e.slot ?? "";
  if (e.cat === "talent") return [weaponName(e.weapon), talentSlotName(e.slot?.split(" · ")[1])].filter(Boolean).join(" · ");
  if (e.referenceKind === "overview") return "Main Weapon";
  if (e.referenceKind === "mechanic") return "Weapon XP";
  return e.slot?.replace(" 起进入升级池", "+").replace("新局 ", "New run: ").replace(" 必得", " guaranteed").replace(" 获得", "") ?? "";
}

export function entryCopy(e: CodexEntry) {
  if (!isEn()) return [e.name, e.desc];
  if (e.cat === "enemy") return [enemyName(e.id), enemyCodexDesc(e.id)];
  if (e.cat === "talent") return [talentName(e.name), talentCodexText(e.name, e.desc) ?? ""];
  const w = e.weapon;
  if (!w) return [e.name, e.desc];
  if (e.referenceKind === "upgrade") return upgradeCopy(w, e.name, e.desc);
  if (e.referenceKind === "overview") {
    if (w === "charged") return [weaponName(w), `Every ${SPECIAL_SHOT_EVERY} attacks, fire empowered rounds. A volley or burst counts once. Each direct hit that takes HP grants 1 XP per foe, including pierced targets. Trails and fragments grant none. Extra loads keep the counter.`];
    if (w === "laser") return [weaponName(w), `Auto-lock while moving. Fire for ${LASER.duration}s, recharge for ${LASER.recharge}s. Beam output raises DPS. After ${LASER.focusTime}s on target, gain ${LASER_DAMAGE.focusPen*100}% armor penetration against it. Phase Lock raises this to ${LASER_DAMAGE.lockPen*100}% and adds ${LASER_DAMAGE.focusBonus*100}% main beam damage. Recharge keeps focus. Losing lock usually resets it.`];
    if (w === "missile") return [weaponName(w), `Fire guided missiles on the move when enemies are in range. Direct hits deal peak damage. Blast damage falls with distance. Reload: ${MISSILE.reload}s. Every ${MISSILE.cycle} volleys, trigger equipped cycle upgrades together. Count carries across waves.`];
  }
  const levels = w === "charged" ? SPECIAL_LEVELS.map(level => level.xpToNext)
    : w === "laser" ? LASER_XP : MISSILE_XP;
  const xp = levels.filter(value => value !== null).join(" / ");
  const growth = weaponName(w) + " Growth";
  if (w === "charged") return [growth, `At Lv.3 empowered rounds fly beyond targeting range. Gain a unique upgrade per level from Lv.4. In-flight shots keep their effects. Overload from Lv.5, full tracking or true damage from Lv.11. XP: ${xp}`];
  if (w === "laser") return [growth, `Effective main beam time grants ${LASER.xpPerSecond} XP/s including extensions. Additional beams and targets do not stack. No XP from echoes or pulses. One upgrade per level from Lv.4. Quick recharge by Lv.9 and Triple Beam at Lv.10 in new runs. XP: ${xp}`];
  if (w === "missile") return [growth, `Earn 1 XP per volley if a main blast takes HP. No XP from mini or follow-up missiles, arcs or embers. One unique upgrade per level from Lv.4. Autoloader by Lv.9 and Twin Rack at Lv.10 in new runs. XP: ${xp}`];
  return [e.name, e.desc];
}
