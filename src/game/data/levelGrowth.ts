import type { MageWeapon, Profession, WarriorStyle } from "../core/types";

/**
 * 职业逐级成长和三次公共节点独立于休整强化次数。
 * - 生命成长同时增加上限与当前生命（ProgressionSystem 负责当次同步）。
 * - fireRate 为百分比乘区，与属性/天赋的施法速度同区加算。
 */
export interface LevelGrowth {
  readonly maxHp: number;
  readonly attack?: number;
  readonly critChance?: number;
  readonly fireRate?: number;
  readonly defense?: number;
  readonly lifesteal?: number;
  readonly domainValue?: number;
}

export type LevelGrowthProfession = Exclude<Profession, "common">;

export const GROWTH_NODES = [
  { level: 15, attack: 3, maxHp: 10 },
  { level: 30, attack: 7, maxHp: 10 },
  { level: 40, attack: 5, maxHp: 16 },
] as const;

export const LEVEL_GROWTH: Record<LevelGrowthProfession, LevelGrowth> = {
  shooter: { maxHp: 0.5, attack: 0.3, critChance: 0.002 },
  mage: { maxHp: 0.5, attack: 0.3, fireRate: 0.002 },
  warrior: { maxHp: 0.5, attack: 0.2, defense: 0.3, lifesteal: 0.0015 },
};

/** Domain character growth is separate from both weapon levels and elemental mage growth. */
export const DOMAIN_LEVEL_GROWTH: LevelGrowth = { maxHp: 0.5, attack: 0.4, fireRate: 0.002, domainValue: 0.5 };

export const KATANA_LEVEL_GROWTH: LevelGrowth = { ...LEVEL_GROWTH.warrior, attack: 0.4 };

export function levelGrowthFor(
  prof: Profession,
  mageWeapon: MageWeapon = 'arcane',
  warriorStyle?: WarriorStyle,
): LevelGrowth | undefined {
  if (prof === 'warrior' && warriorStyle === 'katana') return KATANA_LEVEL_GROWTH;
  if (prof === 'mage' && mageWeapon === 'domain') return DOMAIN_LEVEL_GROWTH;
  return prof === "common" ? undefined : LEVEL_GROWTH[prof];
}

/** 已获得的升级次数：Lv1 = 0 次。 */
export function levelGrowthSteps(lvl: number): number {
  return Math.max(0, Math.floor(lvl) - 1);
}

/** 供 C 面板查看的每 steps 级成长摘要。 */
export function levelGrowthSummary(
  prof: Profession,
  steps: number,
  mageWeapon: MageWeapon = 'arcane',
  warriorStyle?: WarriorStyle,
): string {
  const growth = levelGrowthFor(prof, mageWeapon, warriorStyle);
  if (!growth) return "—";
  const amount = (value: number) => {
    const rounded = Math.round(value * 100) / 100;
    return String(rounded);
  };
  const percent = (value: number) => `${amount(value * 100)}%`;
  const nodes = GROWTH_NODES.filter(node => node.level <= steps + 1);
  const hp = nodes.reduce((sum, node) => sum + node.maxHp, growth.maxHp * steps);
  const attack = nodes.reduce((sum, node) => sum + node.attack, (growth.attack ?? 0) * steps);
  const parts = [`生命 +${amount(hp)}`];
  if (growth.attack !== undefined)
    parts.push(`${prof === "mage" ? (mageWeapon === 'domain' ? '基础伤害' : '元素伤害') : "攻击"} +${amount(attack)}`);
  if (growth.domainValue !== undefined)
    parts.push(`领域值 +${amount(growth.domainValue * steps)}`);
  if (growth.critChance !== undefined)
    parts.push(`暴击 +${percent(growth.critChance * steps)}`);
  if (growth.fireRate !== undefined)
    parts.push(`施法速度 +${percent(growth.fireRate * steps)}`);
  if (growth.defense !== undefined)
    parts.push(`护甲 +${amount(growth.defense * steps)}`);
  if (growth.lifesteal !== undefined)
    parts.push(`吸血 +${percent(growth.lifesteal * steps)}`);
  return parts.join(" · ");
}
