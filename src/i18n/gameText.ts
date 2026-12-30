import type { Profession } from "../game/core/types";
import { CODEX_WEAPONS, type CodexWeaponId } from "../game/codex/weaponCodex";
import { SPECIAL_SHOT_EVERY } from "../game/data/constants";
import { ACHIEVEMENTS, ACHIEVEMENT_GROUPS, type Achievement, type AchievementId } from "../game/meta/achievements";
import { isEn, pickText } from "./index";

export * from "./rangerText";
export * from "./upgradeText";
export * from "./enemyText";
export * from "./statText";

type Pair = readonly [zh: string, en: string];
const professions: Record<Profession, { name: Pair; role: Pair; subtitle: Pair }> = {
  shooter: {
    name: ["射手", "Gunner"], role: ["保持距离", "Keep Your Distance"],
    subtitle: ["远程 · 强化弹 / 激光 / 导弹", "Ranged · Charged Shot / Laser / Missile"],
  },
  mage: {
    name: ["法师", "Mage"], role: ["元素使 / 坍缩领域", "Elementalist / Collapse Field"],
    subtitle: ["范围 · 元素使 / 坍缩领域", "Area · Elementalist / Collapse Field"],
  },
  warrior: {
    name: ["战士", "Warrior"], role: ["贴身挥砍", "Fight up close"],
    subtitle: ["近战 · 太刀 / 大剑", "Melee · Katana / Greatsword"],
  },
  common: { name: ["通用", "Shared"], role: ["通用", "Shared"], subtitle: ["通用", "Shared"] },
};
export const professionName = (id: Profession) => pickText(...professions[id].name);
export const professionRole = (id: Profession) => pickText(...professions[id].role);
export const professionSubtitle = (id: Profession) => pickText(...professions[id].subtitle);

const weapons: Record<CodexWeaponId, { name: string; role: Pair; subtitle: Pair }> = {
  charged: {
    name: "Charged Shot", role: ["远距连射", "Long-Range Fire"],
    subtitle: [`远距连射 · 每射击 ${SPECIAL_SHOT_EVERY} 次强化一次`, `Long-Range Fire · Charge every ${SPECIAL_SHOT_EVERY} shots`],
  },
  laser: {
    name: "Laser", role: ["移动切割", "Sweep on the move"],
    subtitle: ["移动切割 · 聚焦穿甲，锁相增伤", "Cut through foes on the move. Focus pierces armor. Phase Lock boosts damage."],
  },
  missile: {
    name: "Missile", role: ["自动追踪", "Homing"],
    subtitle: ["自动追踪 · 爆炸波及周围敌人", "Homing missiles deal splash damage."],
  },
  arcane: {
    name: "Elementalist", role: ["元素反应", "Reactions"],
    subtitle: ["每施法 4 次切换元素 · 组合触发反应", "Switch every 4 casts · Mix for reactions"],
  },
  domain: {
    name: "Collapse Field", role: ["自动布场", "Auto-cast"],
    subtitle: ["自动布场 · 三个领域合成黑洞", "Auto-cast · 3 fields form a black hole"],
  },
  katana: {
    name: "Katana", role: ["极速流 / 残影流", "Speed / Shadow"],
    subtitle: ["极速流 / 残影流 · 各两种终极", "Speed / Shadow · 2 ultimates each"],
  },
  greatsword: {
    name: "Greatsword", role: ["范围挥砍", "Wide swings"],
    subtitle: ["范围挥砍 · 每三刀重斩", "Wide swings · Every third hit is heavy"],
  },
};
export const weaponName = (id: CodexWeaponId) => pickText(CODEX_WEAPONS[id].name, weapons[id].name);
export const weaponRole = (id: CodexWeaponId) => pickText(...weapons[id].role);
export const weaponSubtitle = (id: CodexWeaponId) => pickText(...weapons[id].subtitle);

const groups = { road: "Expedition", combat: "Combat", master: "Weapons", trial: "Challenges" };
export const achievementGroupName = (id: Achievement["group"]) => pickText(ACHIEVEMENT_GROUPS[id], groups[id]);

type GoalCopy = readonly [name: string, condition?: string, hint?: string];
const goals: Record<AchievementId, GoalCopy> = {
  "first-run": ["First Step", "Record a run."],
  ruins: ["Through the Ruins", "Reach wave 11."],
  lava: ["Beyond the Lava", "Reach wave 21."],
  "first-clear": ["Abyss Dawn", "Defeat the wave 30 boss for the first time."],
  endless: ["One More Step", "Reach wave 31."],
  night: ["Night Walker", "Reach wave 40."],
  stars: ["Beyond the Stars", "Reach wave 50."],
  vanguard: ["Vanguard", "Kill 1,000 enemies in total."],
  breakthrough: ["Breakthrough", "Kill 3,000 enemies in one run."],
  "elite-hunter": ["Elite Hunter", "Kill 500 elites in total."],
  "beast-hunter": ["Beast Hunter", "Defeat 40 bosses in total.", "Three bosses appear in the first 30 waves. Endless bosses count too."],
  summit: ["Summit", "Reach character level 45 in one run.", "Weapon levels are separate."],
  "heavy-hit": ["Heavy Hitter", "Score a top hit of 5,000 damage.", "Uses the report value for a single hit before final modifiers."],
  legion: ["One Against Many", "Kill 50,000 enemies in total."],
  "master-charged": ["Pierce the Stars"],
  "master-laser": ["Thread of Light"],
  "master-missile": ["Star Salvo"],
  "master-arcane": ["Three in Harmony"],
  "master-domain": ["Eye of the Void"],
  "master-katana": ["Fleeting Shadow"],
  "master-greatsword": ["Weight of Steel"],
  "all-weapons": ["Sevenfold", "Clear a run with each of the seven weapons."],
  "ten-clears": ["Winning Ways", "Clear 10 runs."],
  hard: ["Hard March", "Clear T2 Torment or higher."],
  inferno: ["Back from Hell", "Clear T4 Inferno or higher."],
  desperate: ["Against All Odds", "Clear T5 Despair."],
  fate: ["Tempt Fate", "Clear a run with Fate Tax on."],
  "fate-reversed": ["Defy Fate", "Clear T5 Despair with Fate Tax on.", "Meet both conditions in the same run."],
};

type Goal = Achievement | AchievementId;
function resolveGoal(value: Goal): Achievement {
  if (typeof value !== "string") return value;
  const goal = ACHIEVEMENTS.find(item => item.id === value);
  if (!goal) throw new RangeError("Unknown achievement");
  return goal;
}

export function achievementName(value: Goal): string {
  const goal = resolveGoal(value);
  return pickText(goal.name, goals[goal.id][0]);
}
export function achievementCondition(value: Goal): string {
  const goal = resolveGoal(value);
  if ("weapon" in goal) {
    const name = weaponName(goal.weapon);
    return pickText(`使用${name}通关一次。`, `Clear a run with ${name}.`);
  }
  return isEn() ? goals[goal.id][1] ?? "" : goal.condition;
}
export function achievementHint(value: Goal): string {
  const goal = resolveGoal(value);
  return pickText(goal.hint, goals[goal.id][2] ?? "");
}
