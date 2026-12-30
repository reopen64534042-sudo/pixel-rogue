import { isTechTreeEnabled } from "../../config/edition";
import { getSaveBackend, saveErrorMessage, type SyncSaveStore } from "../../services/SaveBackend";
import { isRunId, StorageService } from "../../services/StorageService";
import {
  SHARD_CREDIT_LIMIT,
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
  return Array.isArray(credits) && credits.length <= SHARD_CREDIT_LIMIT && credits.every(isCredit) &&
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

  constructor(
    private readonly store?: SyncSaveStore,
    private readonly retainedIds = () => new StorageService(store).pendingShardRunIds(),
  ) {}

  private get storage(): SyncSaveStore {
    return this.store ?? getSaveBackend();
  }

  load(): TechProfile | null {
    if (!isTechTreeEnabled()) return null;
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
    if (!isTechTreeEnabled()) return null;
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

  /** 只接受实际清完的阶段。批量补发传入需保留的局，断点不可读时传 null 禁止淘汰。 */
  claim(runId: string, claim: ShardClaim, retain?: ReadonlySet<string> | null): boolean {
    if (!isTechTreeEnabled()) return false;
    return this.change((profile) => {
      if (!isRunId(runId) || !isShardClaim(claim)) throw new Error("残片结算凭据无效");
      const prior = profile.credits.find((item) => item.runId === runId);
      if (prior && prior.fateTax !== claim.fateTax) throw new Error("本局命运税记录不一致");
      const missing = claim.waves.filter((wave) => !prior?.waves.includes(wave));
      if (!missing.length) return false;
      if (prior) {
        profile.credits = profile.credits.filter((item) => item !== prior);
      } else if (profile.credits.length === SHARD_CREDIT_LIMIT) {
        // 连续重开可以长期不回菜单。旧凭据可能跨过 64 局，不能仅按先后顺序截断。
        const protectedIds = retain === undefined ? this.retainedIds() : retain;
        if (!protectedIds) throw new Error("无法核对待发残片，已保留原领取记录");
        const index = profile.credits.findIndex(item => !protectedIds.has(item.runId));
        if (index < 0) throw new Error("残片领取记录已满，请先重试补发");
        profile.credits.splice(index, 1);
      }
      profile.shards += shardTotal(missing, claim.fateTax);
      profile.credits.push({
        runId, fateTax: claim.fateTax, waves: [...(prior?.waves ?? []), ...missing],
      });
      return true;
    }) !== null;
  }
}
