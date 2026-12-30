import type { MageWeapon, Profession, ShooterWeapon, WarriorStyle } from "../core/types";
import { levelGrowthFor, type LevelGrowth } from "./levelGrowth";
import { OVERFLOW_REWARD_XP } from "./constants";

export type GrowthRules = "legacy" | "v5";
export type XpTrack = "player" | "staff" | "domain";
export interface GrowthContext {
  readonly prof: Profession;
  readonly warriorStyle: WarriorStyle;
  readonly mageWeapon: MageWeapon;
  readonly shooterWeapon: ShooterWeapon;
}

const PLAYER_XP = [
  6, 8, 11, 13, 15, 19, 20, 22, 24, 27, 31, 36, 44, 54, 68, 82, 97, 108, 118,
  120, 163, 207, 250, 288, 326, 364, 402, 440, 472,
  504, 536, 568, 600, 621, 642, 663, 684, 706, 727, 748, 769, 790, 860, 1280,
] as const;
// 独立保留旧门槛，切换正式武器表后仍可核对旧条。
const WEAPON_XP = {
  staff: {
    legacy: [12, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96],
    v5: [12, 24, 32, 40, 48, 56, 64, 65, 66, 67, 68],
  },
  domain: {
    legacy: [8, 12, 18, 24, 32, 42, 54, 68, 84, 102, 122],
    v5: [8, 12, 18, 24, 26, 26, 26, 26, 26, 26, 26],
  },
} as const;

/** 按当前等级查需求。满级没有下一条，不能用 0 区分满条和满级。 */
export function xpRequired(track: XpTrack, level: number, rules: GrowthRules): number | null {
  if (!Number.isSafeInteger(level) || level < 1) throw new RangeError("无效等级");
  if (track !== "player") {
    const table = WEAPON_XP[track][rules];
    if (level > table.length + 1) throw new RangeError("武器等级超过上限");
    return table[level - 1] ?? null;
  }
  if (rules === "v5") {
    const need = level < 45 ? PLAYER_XP[level - 1] : 1340 + (level - 45) * 60;
    if (!Number.isSafeInteger(need)) throw new RangeError("人物经验需求越界");
    return need;
  }
  let need = 6;
  for (let i = 1; i < level; i++) {
    need = Math.ceil(need * 1.13);
    if (!Number.isSafeInteger(need)) throw new RangeError("旧人物经验需求越界");
  }
  return need;
}

/** 仅换算已结清的旧条。已满条由接续流程在原时点兑现，不能在展示时截断。 */
export function convertLegacyXp(track: XpTrack, level: number, xp: number): number {
  const old = xpRequired(track, level, "legacy");
  if (old === null && xp === 0) return 0;
  if (old === null || !Number.isFinite(xp) || xp < 0 || xp >= old)
    throw new RangeError("旧经验条未结清或不合法");
  return xp * (xpRequired(track, level, "v5") ?? 0) / old;
}

export const GROWTH_NODES = [
  { level: 15, attack: 3, maxHp: 10 },
  { level: 30, attack: 7, maxHp: 10 },
  { level: 40, attack: 5, maxHp: 16 },
] as const;

/** 角色总来源，不含基础值。只有真实升级才将前后 maxHp 差额加给当前生命。 */
export function growthAt(context: GrowthContext, level: number): LevelGrowth {
  const { prof, mageWeapon, warriorStyle } = context;
  const rate = levelGrowthFor(prof, mageWeapon, warriorStyle);
  if (!rate || !Number.isSafeInteger(level) || level < 1) throw new RangeError("无效成长上下文");
  const steps = level - 1;
  let maxHp = rate.maxHp * steps;
  let attack = (rate.attack ?? 0.2) * steps; // 大剑每级 +0.2
  for (const node of GROWTH_NODES) {
    if (level < node.level) break;
    maxHp += node.maxHp;
    attack += node.attack;
  }
  return {
    maxHp, attack,
    critChance: rate.critChance === undefined ? undefined : rate.critChance * steps,
    domainValue: rate.domainValue === undefined ? undefined : rate.domainValue * steps,
    fireRate: rate.fireRate === undefined ? undefined : rate.fireRate * steps,
    defense: rate.defense === undefined ? undefined : rate.defense * steps,
    lifesteal: rate.lifesteal === undefined ? undefined : rate.lifesteal * steps,
  };
}

const TALENT_WAVES = [2, 5, 8, 11, 13, 16, 18, 21, 23, 26, 28, 33, 38] as const;

/** 仅普通天赋，含开局。传已执行发放的最后一次休整，首次胜利页仍是 29。 */
export function scheduledTalentCount(rules: GrowthRules, lastGrantedRestWave: number): number {
  if (!Number.isSafeInteger(lastGrantedRestWave) || lastGrantedRestWave < 0)
    throw new RangeError("无效休整波次");
  return 1 + (rules === "legacy"
    ? Math.floor((lastGrantedRestWave + 1) / 4)
    : TALENT_WAVES.filter(wave => wave <= lastGrantedRestWave).length);
}

export function emblemDropChance(wave: number, normalDrops: number): number {
  return normalDrops >= 2 ? 0 : wave <= 10 ? 0.01 : 0.005;
}

/** 只用于已确认进入的正式休整。总数含携带与方尖碑，补选不占原有加选机会。 */
export function planRest(wave: number, emblems: number, katana: boolean) {
  if (!Number.isSafeInteger(wave) || wave < 1 || !Number.isSafeInteger(emblems) || emblems < 0)
    throw new RangeError("无效休整输入");
  const scheduled = !katana && TALENT_WAVES.some(n => n === wave);
  const boss = wave % 10 === 0;
  const spend = !scheduled && !boss && emblems > 0 ? 1 : 0;
  const carry = Math.min(1, emblems - spend);
  const overflow = emblems - spend - carry;
  return { scheduled, boss, picks: 1 + Number(boss) + spend, spend, carry, overflow,
    overflowXp: overflow * OVERFLOW_REWARD_XP };
}
