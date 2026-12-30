import { shooterUpgradePool } from "../game/core/ShooterUpgrades";
import { DOMAIN_MILESTONES, DOMAIN_RANDOM_UPGRADES } from "../game/data/domain";
import {
  MAGE_ELEMENT_ORDER, MAGE_REACTIONS, MAGE_SPECIALIZATIONS, elementOfChoice, reactionForPair,
  type MageReactionId, type MageUpgradeId,
} from "../game/data/elementalMage";
import { xpRequired, type GrowthRules } from "../game/data/growthRules";
import { LASER_UPGRADES, LASER_XP } from "../game/data/laser";
import { MISSILE_UPGRADES, MISSILE_XP } from "../game/data/missile";
import { SPECIAL_LEVELS, SPECIAL_UPGRADES } from "../game/data/specialShot";
import type { ActiveRunSnapshot } from "./RunSaveService";

type Weapons = ActiveRunSnapshot["weapons"];

function belowNext(xp: number, next: number | null): boolean {
  return Number.isFinite(xp) && xp >= 0 && (next === null ? xp === 0 : xp < next);
}

function ordered<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** 旧列表按获得顺序保存。仅新开局要求当级保底，旧局可能已经错过该级。 */
function shooterHistory(
  state: Weapons["laser"] | Weapons["missile"],
  table: readonly { id: string; minLevel: number }[], needs: readonly (number | null)[],
  signature: string, accelerator: string, fresh: boolean,
): boolean {
  const { level, xp, upgrades } = state;
  if (!belowNext(xp, needs[level - 1]) || upgrades.length !== Math.max(0, level - 3)) return false;
  return upgrades.every((id, i) => {
    const pool = fresh
      ? shooterUpgradePool(table, upgrades.slice(0, i), i + 4, signature, accelerator)
      : table.filter(item => item.minLevel <= i + 4);
    return pool.some(item => item.id === id);
  });
}

function staffHistory(run: ActiveRunSnapshot, rules: GrowthRules, fresh: boolean): boolean {
  const m = run.weapons.mage;
  const { elements, elementPickLevels: levels, staffLevel: level, mainElement, upgrades } = m;
  if (!belowNext(m.staffXp, xpRequired("staff", level, rules)) ||
      (rules === "legacy" && !Number.isInteger(m.staffXp))) return false;
  const gates = [1, 4, 7, 12];
  const earned = gates.filter(gate => gate <= level).length;
  const done = elements.length + Number(mainElement !== null);
  // 旧开发面板会清空时间线。缺失的前缀不补造，后续实际领悟仍可追加。
  const missing = elements.length - levels.length;
  if (done > earned || missing < 0 || (fresh && missing > 0) ||
      levels.some((lv, i) => lv < gates[i + missing] || lv > level ||
        (i + missing === 0 && lv !== 1) || (i > 0 && lv < levels[i - 1]))) return false;
  if (mainElement === null ? m.subOrder.length > 0 :
      elements.length !== 3 || level !== 12 || !elements.includes(mainElement) ||
      m.subOrder.length !== 2 || m.subOrder.some(el => el === mainElement || !elements.includes(el))) return false;
  const expected = ["first", "second", "third", "grandmaster"].slice(done, earned);
  const queue = m.elementPickPending ? [m.elementPickPending, ...m.elementPickQueue] : [];
  if (!ordered(expected, queue) || (!m.elementPickPending && m.elementPickQueue.length)) return false;
  if (run.rest.bpMode === "level" && m.elementPickPending) {
    const choices = MAGE_ELEMENT_ORDER.filter(el =>
      elements.includes(el) === (m.elementPickPending === "grandmaster"));
    if (run.rest.slots.length !== choices.length || new Set(run.rest.slots.map(s => s.name)).size !== choices.length ||
        !run.rest.slots.every(slot => {
          const el = elementOfChoice(slot.name);
          return slot.used && el !== null && choices.includes(el);
        })) return false;
  }

  // 休整可能一次选完多个元素。记录的是实际选择等级，不能强制等于解锁等级。
  const reactions: MageReactionId[] = [];
  const unlocked: (number | undefined)[] = [];
  for (let i = 0; i < (elements.length === 3 ? 3 : elements.length === 2 ? 1 : 0); i++) {
    const id = reactionForPair(elements[i], elements[(i + 1) % 3]);
    if (!id) return false;
    reactions.push(id);
    unlocked.push(levels[(i === 0 ? 1 : 2) - missing]);
  }
  const lost = reactions.length - m.reactionUnlockLevels.length;
  if (lost < 0 || (fresh && lost > 0) || (reactions.length === 3 && lost === 2) ||
      m.suit !== (reactions.length ? MAGE_REACTIONS[reactions[0]].suit : null)) return false;
  // 无时间线的旧版预设从末元素到首元素开始登记，再依次登记相邻配对。
  const rotated = !fresh && missing === 3 && lost === 3 &&
    ordered([reactions[2], reactions[0], reactions[1]], m.reactionIds);
  if (!rotated && !ordered(reactions, m.reactionIds)) return false;
  if (m.reactionUnlockLevels.some((lv, i, history) => {
    const j = i + lost;
    return lv < (j === 0 ? 4 : 7) || lv > level ||
      (unlocked[j] !== undefined && unlocked[j] !== lv) ||
      (i > 0 && (lv < history[i - 1] || (j === 2 && lv !== history[i - 1])));
  })) return false;
  const grants: readonly [number, MageUpgradeId][] = [
    [2, "tempo"], [3, "prismRare"], [6, "prismEpic"], [10, "splitShadow"],
    [11, "splitShadowPlus"], [12, "grandmaster"],
  ];
  const fixed = grants.filter(([lv]) => lv <= level).map(([, id]) => id);
  const specs = m.reactionIds.map(id => MAGE_SPECIALIZATIONS[id].id);
  const count = Math.min(specs.length, [5, 8, 9].filter(lv => level >= lv).length);
  return upgrades.length === fixed.length + count && fixed.every(id => upgrades.includes(id)) &&
    (!count || upgrades.includes(specs[0])) && upgrades.every(id => fixed.includes(id) || specs.includes(id));
}

/** 调用前先通过基础快照对各列表的范围、键名、唯一性校验。未装备职业的数据只做基础结构保护。 */
export function validWeaponHistory(run: ActiveRunSnapshot, rules: GrowthRules, fresh: boolean): boolean {
  const { laser, missile, special, domain } = run.weapons;
  if (run.prof === "shooter") {
    if (run.shooterWeapon === "laser")
      return shooterHistory(laser, LASER_UPGRADES, LASER_XP, "triple", "cooling", fresh);
    if (run.shooterWeapon === "missile")
      return Number.isInteger(missile.xp) && shooterHistory(missile, MISSILE_UPGRADES, MISSILE_XP, "twin", "reload", fresh);
    const grants = SPECIAL_LEVELS.slice(0, special.level).filter(item => item.grantsUpgrade).length;
    return belowNext(special.xp, SPECIAL_LEVELS[special.level - 1].xpToNext) &&
      special.upgrades.length === grants && special.upgrades.every((id, i) =>
        SPECIAL_UPGRADES.some(u => u.id === id && u.minPick <= i + 1));
  }
  if (run.prof !== "mage") return true;
  if (run.mageWeapon === "arcane") return staffHistory(run, rules, fresh);
  return belowNext(domain.xp, xpRequired("domain", domain.level, rules)) &&
    (rules !== "legacy" || Number.isInteger(domain.xp)) &&
    domain.upgrades.length === domain.level - 1 && domain.upgrades.every((id, i) => {
      const fixed = DOMAIN_MILESTONES.find(item => item.minLevel === i + 2);
      return fixed ? id === fixed.id : DOMAIN_RANDOM_UPGRADES.some(item => item.id === id && item.minLevel <= i + 2);
    });
}
