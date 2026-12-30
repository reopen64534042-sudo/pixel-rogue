import { IS_DEMO, isWeaponAvailable } from "../config/edition";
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
import { SHARD_CREDIT_LIMIT, isShardClaim, type ShardClaim } from "../game/meta/techTree";
import {
  HISTORY_LIMIT, emptyCareer, includeRun, isCareerTotals, isRecordWeapon,
  type CareerHistory, type CareerTotals,
} from "../game/meta/career";
import { isRunDetails, type RunDetails } from "../game/meta/runDetails";
import { STANDARD_VICTORY_WAVE } from "../game/data/difficulty";
import { reachesDamageThreshold } from "../game/core/DamageMath";
import type { Achievement } from "../game/meta/achievements";
import { syncAchievements, type AchievementProgress } from "./AchievementStore";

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
  /** 仅保存从第一波开始的有效伤害。旧战绩的 dmg 和 totalDamage 始终含溢出。 */
  effectiveDmg?: Record<string, number>;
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
  /** v305 起的结算详情，缺失表示当时没有记录。 */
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
  if (IS_DEMO && (v.prof !== "shooter" || typeof v.weapon !== "string" || !isWeaponAvailable(v.weapon) ||
      v.difficulty !== 0 || v.pendingShards !== undefined || !v.details ||
      typeof v.details !== "object" || !("fateTax" in v.details) || v.details.fateTax !== false)) return false;
  if ("career" in v || (v.v !== undefined && v.v !== RUN_RECORD_VERSION)) return false;
  if (v.runId !== undefined && (v.v !== RUN_RECORD_VERSION || !isRunId(v.runId))) return false;
  if (v.settled !== undefined && (v.settled !== true || v.runId === undefined)) return false;
  if (
    v.prof !== undefined &&
    (typeof v.prof !== "string" || !Object.hasOwn(VALID_PROFESSIONS, v.prof))
  )
    return false;
  if (v.weapon !== undefined && !isRecordWeapon(v.weapon)) return false;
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
  if (v.effectiveDmg !== undefined) {
    if (v.v !== RUN_RECORD_VERSION || !numericMap(v.effectiveDmg)) return false;
    const settled = v.dmg, effective = v.effectiveDmg;
    if (Object.keys(effective).length !== Object.keys(settled).length) return false;
    for (const [key, amount] of Object.entries(effective)) {
      if (!Object.hasOwn(settled, key) || amount < 0 || !reachesDamageThreshold(settled[key], amount)) return false;
    }
    if (!Number.isFinite(Object.values(settled).reduce((sum, n) => sum + n, 0))) return false;
  }
  if (v.eliteKills !== undefined && !isNonNegativeNumber(v.eliteKills))
    return false;
  if (v.bossKills !== undefined && !isNonNegativeNumber(v.bossKills))
    return false;
  if (v.details !== undefined) {
    if (v.v !== RUN_RECORD_VERSION || !isRecordWeapon(v.weapon) || !isFiniteNumber(v.w) ||
        !isRunDetails(v.details, v.weapon, v.w) ||
        (IS_DEMO && (!v.details.tech.pure || v.details.tech.enabled.length > 0)) ||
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

/** 仅累计移出明细的记录。登记时间用于按局标识去重，不留第 51 局以外的构筑。 */
interface CareerArchive {
  v: 1;
  totals: CareerTotals;
  registered: Record<string, number>;
  /** 旧版没有局标识的通关只用于识别歧义，不能伪造局标识。 */
  legacyVictories: number[];
  pending: Record<string, ShardClaim>;
}

interface HistorySource {
  raw: string | null;
  records: RunRecord[];
  archive: CareerArchive;
}

/** 只有断点明确记录的首次登记时间才参与核对。重打 W29 时新生成的日期不算。 */
export interface RunIdentity {
  runId: string;
  prof?: Profession;
  weapon?: RunRecordWeapon;
  difficulty?: number;
  fateTax?: boolean;
  registeredAt?: number | null;
}

export type RunStatus = "missing" | "active" | "settled" | "conflict" | "unavailable";

export function recordIdentity(record: RunRecord & { runId: string }): RunIdentity {
  return {
    runId: record.runId, prof: record.prof, weapon: record.weapon, difficulty: record.difficulty,
    fateTax: record.details?.fateTax ?? record.pendingShards?.fateTax,
    registeredAt: record.runId.startsWith("legacy-r") ? record.d : null,
  };
}

class HistoryConflict extends Error {}

function matchRun(source: HistorySource, identity: RunIdentity): { status: RunStatus; prior?: RunRecord } {
  const { records, archive } = source;
  const { runId, registeredAt, prof, weapon, difficulty, fateTax } = identity;
  const conflict = { status: "conflict" } as const;
  if (registeredAt !== undefined && runId.startsWith("legacy-r") && runId !== `legacy-r${registeredAt}`) return conflict;
  if (Object.hasOwn(archive.registered, runId)) {
    const tax = archive.pending[runId]?.fateTax;
    if ((registeredAt != null && archive.registered[runId] !== registeredAt) ||
        (tax !== undefined && fateTax !== undefined && tax !== fateTax)) return conflict;
    return { status: "settled" };
  }
  let prior = records.find(item => item.runId === runId);
  if (!prior && registeredAt != null && runId === `legacy-r${registeredAt}`) {
    // 无局标识时先核实时间候选唯一，再核实构筑，不能按相同日期接管陌生战绩。
    if (archive.legacyVictories.includes(registeredAt)) return conflict;
    const candidates = records.filter(item => !item.runId && item.d === registeredAt && item.victory);
    if (candidates.length > 1) return conflict;
    prior = candidates[0];
    if (prior && (prior.prof === undefined || prior.weapon === undefined || prior.difficulty === undefined ||
        prof === undefined || weapon === undefined || difficulty === undefined)) return conflict;
  }
  if (!prior) return { status: "missing" };
  const tax = prior.details?.fateTax ?? prior.pendingShards?.fateTax;
  if ((registeredAt != null && prior.d !== registeredAt) ||
      (prior.prof !== undefined && prof !== undefined && prior.prof !== prof) ||
      (prior.weapon !== undefined && weapon !== undefined && prior.weapon !== weapon) ||
      (prior.difficulty !== undefined && difficulty !== undefined && prior.difficulty !== difficulty) ||
      (tax !== undefined && fateTax !== undefined && tax !== fateTax)) return conflict;
  return { status: prior.settled ? "settled" : "active", prior };
}

/** 结算前后都从同一份归档开始，写回压缩时不会把最近明细再加一遍。 */
function careerTotals(archive: CareerArchive, records: readonly RunRecord[]): CareerTotals {
  const totals = structuredClone(archive.totals);
  for (const record of records) includeRun(totals, record);
  return totals;
}

/** 已到账但尚未撤下的凭据也会再次重放，不能先淘汰同局的领取记录。 */
function pendingShardIds({ archive, records }: HistorySource, checkpointId?: string): Set<string> {
  const ids = new Set(Object.keys(archive.pending));
  if (checkpointId) ids.add(checkpointId);
  for (const record of records) {
    if (record.pendingShards && record.runId) ids.add(record.runId);
  }
  return ids;
}

// 仍须给单槽断点和最近的每一局留出去重空间。达到上限前不丢弃任何未到账凭据。
const ARCHIVED_CLAIM_LIMIT = SHARD_CREDIT_LIMIT - HISTORY_LIMIT - 1;

function isArchive(value: unknown): value is CareerArchive {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const { v, totals, registered, legacyVictories, pending } = value as Record<string, unknown>;
  if (v !== 1 || !isCareerTotals(totals) || !numericMap(registered) ||
      !Array.isArray(legacyVictories) || !legacyVictories.every(isFiniteNumber) ||
      typeof pending !== "object" || !pending || Array.isArray(pending)) return false;
  const ids = Object.keys(registered);
  const claims = Object.entries(pending);
  return totals.runs > 0 && ids.length + legacyVictories.length <= totals.runs && ids.every(isRunId) &&
    claims.length <= ARCHIVED_CLAIM_LIMIT &&
    claims.every(([id, claim]) => Object.hasOwn(registered, id) && isShardClaim(claim));
}

function decodeHistory(raw: string | null): HistorySource {
  const rows: unknown = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(rows)) throw new Error("战绩格式损坏，保留原数据");
  const records: RunRecord[] = [];
  const ids = new Set<string>();
  let archive: CareerArchive | undefined;
  for (const row of rows) {
    if (row && typeof row === "object" && "career" in row) {
      if (archive || row.v !== RUN_RECORD_VERSION || !isArchive(row.career))
        throw new Error("生涯记录损坏或版本不兼容，保留原数据");
      archive = row.career;
      delete row.career;
    }
    if (!isRecord(row)) throw new Error("战绩格式损坏，保留原数据");
    if (row.runId) {
      if (ids.has(row.runId)) throw new HistoryConflict("战绩存在重复的局标识，保留原数据");
      ids.add(row.runId);
    }
    records.push(row);
  }
  archive ??= { v: 1, totals: emptyCareer(), registered: {}, legacyVictories: [], pending: {} };
  for (const id of ids) {
    if (Object.hasOwn(archive.registered, id)) throw new HistoryConflict("战绩与生涯重复，保留原数据");
  }
  return { raw, records, archive };
}

/** 压缩与明细同键写入。每次只改本次读取的副本，失败后从原文重试。 */
function encodeHistory(source: HistorySource, records: readonly RunRecord[]): string {
  if (!records.every(isRecord)) throw new Error("待保存的战绩校验未通过");
  const { archive } = source;
  for (const record of records.slice(0, -HISTORY_LIMIT)) {
    includeRun(archive.totals, record);
    if (!record.runId) {
      if (record.victory) archive.legacyVictories.push(record.d);
      continue;
    }
    archive.registered[record.runId] = record.d;
    if (record.pendingShards) archive.pending[record.runId] = record.pendingShards;
  }
  const recent: (RunRecord & { career?: CareerArchive })[] = records.slice(-HISTORY_LIMIT);
  if (archive.totals.runs > 0) {
    if (Object.keys(archive.pending).length > ARCHIVED_CLAIM_LIMIT)
      throw new Error("待发残片记录已满，请回主菜单重试补发");
    if (!isArchive(archive)) throw new Error("生涯统计校验未通过，保留原数据");
    // 只在一条 v2 上携带归档。兼容旧接口追加纯 v1 数组时，仅新写入的条目可升级。
    let owner = recent.length - 1;
    while (owner >= 0 && recent[owner].v !== RUN_RECORD_VERSION) owner--;
    if (owner < 0) owner = recent.findIndex(row => !source.records.includes(row));
    if (owner < 0) throw new Error("缺少可保存生涯的新战绩，保留原数据");
    recent[owner] = { ...recent[owner], v: RUN_RECORD_VERSION, career: archive };
  }
  return JSON.stringify(recent);
}

/** 旧 v1 和 v2 共用原数组。对外的最近战绩不包含存储层的累计信息。 */
export class StorageService {
  lastError: string | null = null;
  /** 只对当次正式战绩写入有效。旧档补登、重复结算和残片重试都不触发提示。 */
  lastUnlocks: readonly Achievement[] = [];
  private lastCheck?: HistorySource;
  constructor(private readonly store?: SyncSaveStore) {}
  private get storage(): SyncSaveStore {
    return this.store ?? getSaveBackend();
  }
  private load(): HistorySource | null {
    this.lastError = null;
    try {
      return decodeHistory(this.storage.getItem(RECORD_KEY));
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return null;
    }
  }

  read(): RunRecord[] {
    return this.load()?.records.slice(-HISTORY_LIMIT) ?? [];
  }

  /** 由同一次读取生成总览与明细。只读浏览不触发旧档迁移。 */
  readCareer(): CareerHistory | null {
    const source = this.load();
    if (!source) return null;
    const totals = careerTotals(source.archive, source.records);
    if (!isCareerTotals(totals)) {
      this.lastError = "生涯统计超出有效范围，保留原数据";
      return null;
    }
    return { totals, records: source.records.slice(-HISTORY_LIMIT) };
  }

  /** 主菜单和生涯重试时安静补登。只读入口 readCareer 仍然不写入任何键。 */
  syncCareer(): (CareerHistory & { achievements: AchievementProgress }) | null {
    const history = this.readCareer();
    return history && { ...history, achievements: syncAchievements(this.storage, history.totals) };
  }

  /** 每次重读原文，只缓存只读解析结果。相同局标识仍须逐次核对构筑。 */
  checkRun(identity: RunIdentity): RunStatus {
    this.lastError = null;
    try {
      const raw = this.storage.getItem(RECORD_KEY);
      if (this.lastCheck?.raw !== raw) this.lastCheck = decodeHistory(raw);
      const { status } = matchRun(this.lastCheck, identity);
      if (status === "conflict") this.lastError = "无法唯一确认本局战绩，保留原记录";
      return status;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return error instanceof HistoryConflict ? "conflict" : "unavailable";
    }
  }

  isSettled(runId: string): boolean | null {
    const status = this.checkRun({ runId });
    return status === "conflict" || status === "unavailable" ? null : status === "settled";
  }

  /** 确认战绩里实际存在同局、同契约、完整覆盖待发波次的凭据。 */
  hasShardClaim({ runId, pendingShards }: PendingDefeat): boolean {
    if (!pendingShards) return true;
    const source = this.load();
    if (!source) return false;
    const claim = source.archive.pending[runId] ?? source.records.find(item => item.runId === runId)?.pendingShards;
    return !!claim && claim.fateTax === pendingShards.fateTax &&
      pendingShards.waves.every((wave) => claim.waves.includes(wave));
  }

  private write(source: HistorySource, records: readonly RunRecord[]): boolean {
    try {
      const storage = this.storage;
      const raw = encodeHistory(source, records);
      // 结算补记和收回凭据共用临写核对，避免把可见的其他窗口战绩写回旧版。
      if (storage.getItem(RECORD_KEY) !== source.raw) {
        throw new Error("战绩已在别处更新，已保留原记录");
      }
      storage.setItem(RECORD_KEY, raw);
      return true;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return false;
    }
  }

  /** 仅在新局首次到账且科技档的领取记录已满时，才需要单独查一次。 */
  pendingShardRunIds(checkpointId?: string): ReadonlySet<string> | null {
    const source = this.load();
    return source ? pendingShardIds(source, checkpointId) : null;
  }

  /** 只在主菜单处理。整批回写成功前，所有待发局及当前断点都要保留领取记录。 */
  retryShardClaims(
    credit: (runId: string, claim: ShardClaim, retain: ReadonlySet<string>) => boolean,
    checkpointId?: string,
    checkpoint?: RunIdentity,
  ): boolean {
    const source = this.load();
    if (!source) return false;
    const { records, archive } = source;
    // 非标准的超长旧数组也不能在回写前挤掉科技档内的首笔去重凭据。
    const retain = pendingShardIds(source);
    if (retain.size >= SHARD_CREDIT_LIMIT) {
      this.lastError = "待发残片超过可核对的局数，保留原记录";
      return false;
    }
    if (checkpointId) retain.add(checkpointId);
    // 用真正携带待发凭据的这份原文核对，避免在菜单预览后换过战绩。
    const blocked = checkpoint && matchRun(source, checkpoint).status === "conflict" ? checkpoint.runId : null;
    let changed = false;
    let pending = false;
    for (const [id, claim] of Object.entries(archive.pending)) {
      if (id !== blocked && credit(id, claim, retain)) {
        delete archive.pending[id];
        changed = true;
      } else pending = true;
    }
    for (const record of records) {
      if (!record.pendingShards || !record.runId) continue;
      if (record.runId !== blocked && credit(record.runId, record.pendingShards, retain)) {
        delete record.pendingShards;
        changed = true;
      } else pending = true;
    }
    if (changed && !this.write(source, records)) return false;
    return !pending;
  }

  append(record: RunRecord): boolean {
    if (record.runId) return this.saveRunResult({ ...record, runId: record.runId }) !== null;
    const source = this.load();
    return !!source && this.write(source, [...source.records, record]);
  }

  /** 同局的通关重试与无尽结算共用一条记录，返回首次登记时间。 */
  saveRunResult(record: RunRecord & { runId: string }, registeredAt?: number | null): number | null {
    this.lastUnlocks = [];
    const source = this.load();
    if (!source) return null;
    if (!isRecord(record) || !isRunId(record.runId)) {
      this.lastError = "本局战绩校验未通过";
      return null;
    }
    const identity = recordIdentity(record);
    if (registeredAt != null) identity.registeredAt = registeredAt;
    const { status, prior } = matchRun(source, identity);
    if (status === "conflict") {
      this.lastError = "无法唯一确认本局战绩，保留原记录";
      return null;
    }
    if (status === "settled") return prior?.d ?? source.archive.registered[record.runId];
    if (prior?.victory && !record.settled) return prior.d;
    const previous = source.records;
    const timestamp = prior?.d ?? record.d;
    // 断点写入失败时可能从 W29 重打。重复通关或在重打中阵亡都不能抹去原成绩。
    const result: RunRecord = prior && (prior.w > record.w || (prior.victory && !record.victory))
      ? { ...prior, runId: record.runId, settled: true }
      : { ...record, d: timestamp };
    const next = prior ? previous.map((item) => item === prior ? result : item) : [...previous, result];
    const before = careerTotals(source.archive, previous);
    const after = careerTotals(source.archive, next);
    if (!isCareerTotals(after)) {
      this.lastError = "生涯统计超出有效范围，保留原数据";
      return null;
    }
    if (!this.write(source, next)) return null;
    const progress = syncAchievements(this.storage, after);
    this.lastUnlocks = progress.added.filter(goal => goal.measure(before) < goal.target);
    return timestamp;
  }

  /** 保留旧调用接口。有局标识的记录必须按标识核对。 */
  replaceByTimestamp(record: RunRecord, timestamp: number): boolean {
    if (record.runId) {
      return this.saveRunResult({ ...record, runId: record.runId, d: timestamp }) !== null;
    }
    const source = this.load();
    if (!source) return false;
    const previous = source.records;
    const matches = previous.filter((item) => !item.runId && item.d === timestamp);
    if (matches.length > 1 || source.archive.legacyVictories.includes(timestamp)) {
      this.lastError = "无法唯一确认旧战绩，保留原记录";
      return false;
    }
    const prior = matches[0];
    return this.write(source, prior ? previous.map(item => item === prior ? record : item)
      : [...previous, record]);
  }
}
