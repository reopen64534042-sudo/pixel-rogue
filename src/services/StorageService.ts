import type {
  MageWeapon,
  Profession,
  ShooterWeapon,
  WarriorStyle,
} from "../game/core/types";
import {
  getSaveBackend,
  saveErrorMessage,
  type SyncSaveStore,
} from "./SaveBackend";
import { isShardClaim, type ShardClaim } from "../game/meta/techTree";
import { isRunDetails, type RunDetails } from "../game/meta/runDetails";
import { STANDARD_VICTORY_WAVE } from "../game/data/difficulty";

export const RUN_RECORD_VERSION = 2 as const;

export type RunRecordWeapon = ShooterWeapon | MageWeapon | WarriorStyle;

/** 与战斗随机序列隔离。getRandomValues 在 HTTP 开发地址和 HTTPS 均可使用。 */
export function createRunId(): string {
  const words = globalThis.crypto.getRandomValues(new Uint32Array(4));
  return Array.from(words, (word) => word.toString(16).padStart(8, "0")).join("");
}

export function isRunId(value: unknown): value is string {
  return typeof value === "string" && /^(?:[0-9a-f]{32}|legacy-[rs]\d{1,16})$/.test(value);
}

/**
 * 战绩记录 v2（向下兼容旧 v1 数组格式，无 `v` 字段的旧记录照常读取）。
 * 不会把旧 v1 记录强行改写为 v2，也不会覆盖损坏或不兼容的数据。
 */
export interface RunRecord {
  d: number;
  t: number;
  k: number;
  lv: number;
  w: number;
  up: Record<string, number>;
  dmg: Record<string, number>;
  v?: typeof RUN_RECORD_VERSION;
  /** 新局稳定标识。旧版仍按原格式读取。 */
  runId?: string;
  /** 已阵亡，或已选择完成结算但未能清空断点。 */
  settled?: true;
  /** 科技档临时不可写时保留补发凭据，不能从战绩的死亡波数推算通关。 */
  pendingShards?: ShardClaim;
  prof?: Profession;
  weapon?: RunRecordWeapon;
  difficulty?: number;
  victory?: boolean;
  totalDamage?: number;
  eliteKills?: number;
  bossKills?: number;
  /** v301 起的结算详情，缺失表示当时没有记录。 */
  details?: RunDetails;
}
/** 已阵亡但仍有残片或战绩待补记。残片到账与战绩恢复可能先后发生。 */
export type PendingDefeat = RunRecord & {
  runId: string;
  settled: true;
  victory: boolean;
};

export type RecordStore = Pick<Storage, "getItem" | "setItem">;
export const RECORD_KEY = "pixelrogue_records";

const VALID_PROFESSIONS: Record<Profession, true> = {
  shooter: true,
  mage: true,
  warrior: true,
  common: true,
};

const VALID_WEAPONS: Record<RunRecordWeapon, true> = {
  charged: true,
  laser: true,
  missile: true,
  arcane: true,
  domain: true,
  katana: true,
  greatsword: true,
};

function isWeapon(value: unknown): value is RunRecordWeapon {
  return typeof value === "string" && Object.hasOwn(VALID_WEAPONS, value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function numericMap(value: unknown): value is Record<string, number> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every(isFiniteNumber)
  );
}

function isRecord(value: unknown): value is RunRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const v = value as Record<string, unknown>;
  if (
    !(
      ["d", "t", "k", "lv", "w"].every((k) => isFiniteNumber(v[k])) &&
      numericMap(v.up) &&
      numericMap(v.dmg)
    )
  )
    return false;
  if (v.v !== undefined && v.v !== RUN_RECORD_VERSION) return false;
  if (v.runId !== undefined && (v.v !== RUN_RECORD_VERSION || !isRunId(v.runId))) return false;
  if (v.settled !== undefined && (v.settled !== true || v.runId === undefined)) return false;
  if (
    v.prof !== undefined &&
    (typeof v.prof !== "string" || !Object.hasOwn(VALID_PROFESSIONS, v.prof))
  )
    return false;
  if (v.weapon !== undefined && !isWeapon(v.weapon)) return false;
  if (v.difficulty !== undefined && !isNonNegativeNumber(v.difficulty))
    return false;
  if (v.victory !== undefined && typeof v.victory !== "boolean") return false;
  if (v.pendingShards !== undefined) {
    if (!isRunId(v.runId) || !isShardClaim(v.pendingShards) || typeof v.victory !== "boolean" ||
        !isFiniteNumber(v.w) || !Number.isSafeInteger(v.w) || v.w < 1) return false;
    const wave = v.w;
    // 普通阵亡的当前波尚未清场。只有通关结算允许领取 W30 本波的残片。
    if (v.victory) {
      if (wave < STANDARD_VICTORY_WAVE || (wave > STANDARD_VICTORY_WAVE && !v.settled)) return false;
    } else if (!v.settled || wave > STANDARD_VICTORY_WAVE ||
               v.pendingShards.waves.some((n) => n >= wave)) return false;
  }
  if (v.totalDamage !== undefined && !isNonNegativeNumber(v.totalDamage))
    return false;
  if (v.eliteKills !== undefined && !isNonNegativeNumber(v.eliteKills))
    return false;
  if (v.bossKills !== undefined && !isNonNegativeNumber(v.bossKills))
    return false;
  if (v.details !== undefined) {
    if (v.v !== RUN_RECORD_VERSION || !isWeapon(v.weapon) || !isRunDetails(v.details, v.weapon) ||
        typeof v.victory !== "boolean" || (v.details.endless && !v.victory) ||
        (v.pendingShards !== undefined && v.pendingShards.fateTax !== v.details.fateTax)) return false;
  }
  return true;
}

export function isPendingDefeat(value: unknown): value is PendingDefeat {
  return isRecord(value) && value.settled === true && isRunId(value.runId) &&
    typeof value.victory === "boolean" && Number.isSafeInteger(value.w) && value.w > 0 &&
    (value.victory ? value.w > STANDARD_VICTORY_WAVE : value.w <= STANDARD_VICTORY_WAVE);
}

/** Legacy v1 (no `v` field) and v2 records share the array store. No run-resume state is persisted. */
export class StorageService {
  lastError: string | null = null;
  private readRaw: string | null | undefined;
  constructor(private readonly store?: SyncSaveStore) {}
  private get storage(): SyncSaveStore {
    return this.store ?? getSaveBackend();
  }
  read(): RunRecord[] {
    this.lastError = null;
    this.readRaw = undefined;
    try {
      const raw = this.storage.getItem(RECORD_KEY);
      const value: unknown = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(value) || !value.every(isRecord))
        throw new Error("战绩格式损坏，保留原数据");
      this.readRaw = raw;
      return value.slice(-50);
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return [];
    }
  }
  isSettled(runId: string): boolean {
    return this.read().some((record) => record.runId === runId && record.settled === true);
  }

  /** 确认战绩里实际存在同局、同契约、完整覆盖待发波次的凭据。 */
  hasShardClaim({ runId, pendingShards }: PendingDefeat): boolean {
    if (!pendingShards) return true;
    return this.read().some((item) => {
      const claim = item.pendingShards;
      return item.runId === runId && !!claim && claim.fateTax === pendingShards.fateTax &&
        pendingShards.waves.every((wave) => claim.waves.includes(wave));
    });
  }

  private write(records: readonly RunRecord[], original = this.readRaw): boolean {
    try {
      if (!records.every(isRecord)) throw new Error("待保存的战绩校验未通过");
      const storage = this.storage;
      const raw = JSON.stringify(records.slice(-50));
      // 结算补记和收回凭据共用临写核对，避免把可见的其他窗口战绩写回旧版。
      if (original === undefined || storage.getItem(RECORD_KEY) !== original) {
        throw new Error("战绩已在别处更新，已保留原记录");
      }
      storage.setItem(RECORD_KEY, raw);
      this.readRaw = raw;
      return true;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return false;
    }
  }

  /** 只在主菜单处理。科技档到账后才撤下凭据，回写失败可按同局同波安全重试。 */
  retryShardClaims(credit: (runId: string, claim: ShardClaim) => boolean): boolean {
    const records = this.read();
    if (this.lastError) return false;
    if (!records.some((r) => r.pendingShards)) return true;
    const original = this.readRaw;
    let changed = false;
    let pending = false;
    for (const record of records) {
      if (!record.pendingShards || !record.runId) continue;
      if (credit(record.runId, record.pendingShards)) {
        delete record.pendingShards;
        changed = true;
      } else pending = true;
    }
    if (changed && !this.write(records, original)) return false;
    return !pending;
  }

  append(record: RunRecord): boolean {
    if (record.runId) return this.saveRunResult({ ...record, runId: record.runId }) !== null;
    const previous = this.read();
    if (this.lastError) return false;
    return this.write([...previous, record]);
  }

  /** 同局的通关重试与无尽结算共用一条记录，返回首次登记时间。 */
  saveRunResult(record: RunRecord & { runId: string }): number | null {
    const previous = this.read();
    if (this.lastError) return null;
    if (!isRecord(record)) {
      this.lastError = "本局战绩校验未通过";
      return null;
    }
    let matches = previous.filter((item) => item.runId === record.runId);
    const sameBuild = (item: RunRecord) => {
      const priorTax = item.details?.fateTax ?? item.pendingShards?.fateTax;
      const nextTax = record.details?.fateTax ?? record.pendingShards?.fateTax;
      return item.prof === record.prof && item.weapon === record.weapon && item.difficulty === record.difficulty &&
        (priorTax === undefined || nextTax === undefined || priorTax === nextTax);
    };
    // 只有旧断点明确引用的通关战绩才可按时间匹配，不按碰巧相同的日期改写别局。
    if (!matches.length && record.runId === `legacy-r${record.d}`) {
      matches = previous.filter((item) =>
        !item.runId && item.d === record.d && item.victory && sameBuild(item));
    }
    const prior = matches[0];
    if (matches.length > 1 || (prior && !sameBuild(prior))) {
      this.lastError = "无法唯一确认本局战绩，保留原记录";
      return null;
    }
    if (prior?.settled || (prior?.victory && !record.settled)) return prior.d;
    const timestamp = prior?.d ?? record.d;
    // 断点写入失败时可能从 W29 重打。重复通关或在重打中阵亡都不能抹去原成绩。
    const result: RunRecord = prior && (prior.w > record.w || (prior.victory && !record.victory))
      ? { ...prior, runId: record.runId, settled: true }
      : { ...record, d: timestamp };
    const next = prior ? previous.map((item) => item === prior ? result : item) : [...previous, result];
    return this.write(next) ? timestamp : null;
  }

  /** 保留旧调用接口。有局标识的记录必须按标识核对。 */
  replaceByTimestamp(record: RunRecord, timestamp: number): boolean {
    if (record.runId) {
      return this.saveRunResult({ ...record, runId: record.runId, d: timestamp }) !== null;
    }
    const previous = this.read();
    if (this.lastError) return false;
    const index = previous.findIndex((item) => !item.runId && item.d === timestamp);
    return this.write(index < 0 ? [...previous, record]
      : previous.map((item, idx) => idx === index ? record : item));
  }
}
