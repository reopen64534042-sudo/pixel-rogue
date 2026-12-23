import { getSaveBackend, saveErrorMessage, type SyncSaveStore } from "../../services/SaveBackend";
import { isRunId } from "../../services/StorageService";
import {
  TECH_NODES,
  isShardClaim,
  isTechNodeId,
  isTechNodeList,
  shardTotal,
  type ShardClaim,
  type TechLoadout,
  type TechNodeId,
} from "./techTree";

export const TECH_KEY = "pixelrogue_tech_v1";
// 单个活动断点及最近 50 条战绩都可携带待发凭据。留出额外空间给重试。
const CLAIM_LIMIT = 64;

interface Credit extends ShardClaim {
  runId: string;
}

export interface TechProfile extends TechLoadout {
  v: 1;
  shards: number;
  unlocked: TechNodeId[];
  credits: Credit[];
}

/** 只传目标状态，价格和可操作节点由局外档按正式配置核对。 */
export type TechCommand =
  | { kind: "unlock"; id: TechNodeId }
  | { kind: "enable"; id: TechNodeId; enabled: boolean }
  | { kind: "pure"; pure: boolean };

function isCredit(value: unknown): value is Credit {
  return isShardClaim(value) && "runId" in value && isRunId(value.runId);
}

function isProfile(value: unknown): value is TechProfile {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const p = value as Record<string, unknown>;
  if (p.v !== 1 || typeof p.pure !== "boolean" ||
      typeof p.shards !== "number" || !Number.isSafeInteger(p.shards) || p.shards < 0) return false;
  const unlocked = p.unlocked;
  if (!isTechNodeList(unlocked) || !isTechNodeList(p.enabled) ||
      !p.enabled.every((id) => unlocked.includes(id))) return false;
  const credits = p.credits;
  return Array.isArray(credits) && credits.length <= CLAIM_LIMIT && credits.every(isCredit) &&
    new Set(credits.map(({ runId }) => runId)).size === credits.length;
}

function parseProfile(raw: string | null): TechProfile {
  if (raw === null) return { v: 1, shards: 0, unlocked: [], enabled: [], pure: false, credits: [] };
  const value: unknown = JSON.parse(raw);
  if (!isProfile(value)) throw new Error("科技存档损坏或版本不兼容，已保留原数据");
  return value;
}

/** 余额、解锁、偏好、同局领用记录同键写入。绝不另存一份可回滚的局内余额。 */
export class TechStore {
  lastError: string | null = null;

  constructor(private readonly store?: SyncSaveStore) {}

  private get storage(): SyncSaveStore {
    return this.store ?? getSaveBackend();
  }

  load(): TechProfile | null {
    this.lastError = null;
    try {
      return parseProfile(this.storage.getItem(TECH_KEY));
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return null;
    }
  }

  /** 每次命令针对最新原文执行。同步后端没有原子比较写入，临写再核对已可见的冲突。 */
  private change(apply: (profile: TechProfile) => boolean): TechProfile | null {
    this.lastError = null;
    try {
      const storage = this.storage;
      const raw = storage.getItem(TECH_KEY);
      const profile = parseProfile(raw);
      if (!apply(profile)) return profile;
      if (!isProfile(profile)) throw new Error("科技存档写入校验失败");
      if (storage.getItem(TECH_KEY) !== raw) throw new Error("科技进度已在别处更改，请重试");
      storage.setItem(TECH_KEY, JSON.stringify(profile));
      return profile;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return null;
    }
  }

  configure(command: TechCommand): TechProfile | null {
    return this.change((profile) => {
      if (command.kind === "pure") {
        if (typeof command.pure !== "boolean") throw new Error("纯净模式选项无效");
        if (profile.pure === command.pure) return false;
        // 只在创建冒险快照时过滤开启项，保留纯净模式之前的勾选。
        profile.pure = command.pure;
        return true;
      }
      const id = command.id;
      if (!isTechNodeId(id)) throw new Error("该科技尚未开放");
      if (command.kind === "unlock") {
        if (profile.unlocked.includes(id)) return false;
        const cost = TECH_NODES[id].cost;
        if (profile.shards < cost) throw new Error("星渊残片不足");
        profile.shards -= cost;
        profile.unlocked.push(id);
        profile.enabled.push(id);
        return true;
      }
      if (command.kind !== "enable" || typeof command.enabled !== "boolean") {
        throw new Error("科技选项无效");
      }
      if (!profile.unlocked.includes(id)) throw new Error("请先解锁该科技");
      if (profile.enabled.includes(id) === command.enabled) return false;
      if (command.enabled) profile.enabled.push(id);
      else profile.enabled = profile.enabled.filter((node) => node !== id);
      return true;
    });
  }

  /** 只接受实际清完的阶段，不接受调用方指定的货币数量。重放相同凭据时不再写入。 */
  claim(runId: string, claim: ShardClaim): boolean {
    return this.change((profile) => {
      if (!isRunId(runId) || !isShardClaim(claim)) throw new Error("残片结算凭据无效");
      const prior = profile.credits.find((item) => item.runId === runId);
      if (prior && prior.fateTax !== claim.fateTax) throw new Error("本局命运税记录不一致");
      const missing = claim.waves.filter((wave) => !prior?.waves.includes(wave));
      if (!missing.length) return false;
      profile.shards += shardTotal(missing, claim.fateTax);
      profile.credits = profile.credits.filter((item) => item !== prior);
      profile.credits.push({
        runId, fateTax: claim.fateTax, waves: [...(prior?.waves ?? []), ...missing],
      });
      profile.credits = profile.credits.slice(-CLAIM_LIMIT);
      return true;
    }) !== null;
  }
}
