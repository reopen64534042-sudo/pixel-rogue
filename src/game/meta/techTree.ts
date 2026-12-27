import { FATE_TAX_REWARD_BONUS, STANDARD_VICTORY_WAVE } from "../data/difficulty";

/** 只登记已经接线的机制。预览条目不进入存档白名单或购买接口。 */
export const TECH_NODES = {
  A1: { name: "秘境方尖碑", cost: 20 },
} as const;

export type TechNodeId = keyof typeof TECH_NODES;

export function isTechNodeId(value: unknown): value is TechNodeId {
  return typeof value === "string" && Object.hasOwn(TECH_NODES, value);
}

export function isTechNodeList(value: unknown): value is TechNodeId[] {
  return Array.isArray(value) && value.length <= Object.keys(TECH_NODES).length &&
    value.every(isTechNodeId) && new Set(value).size === value.length;
}

/** 按实际完成的波次发放。旧断点、开发跳波和无尽都不能推算或补齐过去的阶段。 */
export const SHARD_MILESTONES = [
  { wave: 3, base: 20 },
  { wave: 10, base: 40 },
  { wave: 20, base: 60 },
  { wave: STANDARD_VICTORY_WAVE, base: 80 },
] as const;
export type ShardWave = typeof SHARD_MILESTONES[number]["wave"];

export function shardReward(wave: number, fateTax: boolean): number {
  const base = SHARD_MILESTONES.find((item) => item.wave === wave)?.base ?? 0;
  return base + (fateTax ? Math.round(base * FATE_TAX_REWARD_BONUS) : 0);
}

export function shardTotal(waves: readonly ShardWave[], fateTax: boolean): number {
  return waves.reduce<number>((total, wave) => total + shardReward(wave, fateTax), 0);
}

export function isShardWaves(value: unknown): value is ShardWave[] {
  return Array.isArray(value) && value.length <= SHARD_MILESTONES.length &&
    value.every((n) => SHARD_MILESTONES.some(({ wave }) => wave === n)) &&
    new Set(value).size === value.length;
}

export interface ShardClaim {
  fateTax: boolean;
  waves: ShardWave[];
}

/** 断点、最近战绩和已经移出明细的待发凭据共用这段去重窗口。 */
export const SHARD_CREDIT_LIMIT = 64;

export function isShardClaim(value: unknown): value is ShardClaim {
  return typeof value === "object" && value !== null &&
    "fateTax" in value && typeof value.fateTax === "boolean" &&
    "waves" in value && isShardWaves(value.waves) && value.waves.length > 0;
}

export interface TechLoadout {
  pure: boolean;
  enabled: TechNodeId[];
}

/** 仅开局选择与收球后的结算凭据随断点保存，余额和解锁归局外档所有。 */
export interface RunTech extends TechLoadout {
  paid: ShardWave[];
  pending: ShardWave[];
}

export function createRunTech(loadout?: TechLoadout | null): RunTech {
  return {
    pure: loadout?.pure ?? true,
    enabled: !loadout || loadout.pure ? [] : [...loadout.enabled],
    paid: [],
    pending: [],
  };
}

export function isRunTech(value: unknown, wave: number, victory: boolean): value is RunTech {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const t = value as Record<string, unknown>;
  if (typeof t.pure !== "boolean" || !isTechNodeList(t.enabled) || (t.pure && t.enabled.length)) return false;
  if (!isShardWaves(t.paid) || !isShardWaves(t.pending)) return false;
  const completed = [...t.paid, ...t.pending];
  return isShardWaves(completed) && completed.every((n) =>
    n <= wave && (n !== STANDARD_VICTORY_WAVE || victory));
}

export function copyRunTech(t: RunTech): RunTech {
  return { ...createRunTech(t), paid: [...t.paid], pending: [...t.pending] };
}
