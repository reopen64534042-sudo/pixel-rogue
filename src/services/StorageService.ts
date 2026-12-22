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

export const RUN_RECORD_VERSION = 2 as const;

export type RunRecordWeapon = ShooterWeapon | MageWeapon | WarriorStyle;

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
  prof?: Profession;
  weapon?: RunRecordWeapon;
  difficulty?: number;
  victory?: boolean;
  totalDamage?: number;
  eliteKills?: number;
  bossKills?: number;
}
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
  if (
    v.prof !== undefined &&
    (typeof v.prof !== "string" || !Object.hasOwn(VALID_PROFESSIONS, v.prof))
  )
    return false;
  if (
    v.weapon !== undefined &&
    (typeof v.weapon !== "string" || !Object.hasOwn(VALID_WEAPONS, v.weapon))
  )
    return false;
  if (v.difficulty !== undefined && !isNonNegativeNumber(v.difficulty))
    return false;
  if (v.victory !== undefined && typeof v.victory !== "boolean") return false;
  if (v.totalDamage !== undefined && !isNonNegativeNumber(v.totalDamage))
    return false;
  if (v.eliteKills !== undefined && !isNonNegativeNumber(v.eliteKills))
    return false;
  if (v.bossKills !== undefined && !isNonNegativeNumber(v.bossKills))
    return false;
  return true;
}

/** Legacy v1 (no `v` field) and v2 records share the array store. No run-resume state is persisted. */
export class StorageService {
  lastError: string | null = null;
  constructor(private readonly store?: SyncSaveStore) {}
  private get storage(): SyncSaveStore {
    return this.store ?? getSaveBackend();
  }
  read(): RunRecord[] {
    this.lastError = null;
    try {
      const raw = this.storage.getItem(RECORD_KEY);
      if (!raw) return [];
      const value: unknown = JSON.parse(raw);
      if (!Array.isArray(value) || !value.every(isRecord))
        throw new Error("战绩格式损坏，保留原数据");
      return value.slice(-50);
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return [];
    }
  }
  append(record: RunRecord): boolean {
    this.lastError = null;
    const previous = this.read();
    if (this.lastError) return false; // Do not overwrite damaged or inaccessible history.
    try {
      this.storage.setItem(
        RECORD_KEY,
        JSON.stringify([...previous, record].slice(-50)),
      );
      return true;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return false;
    }
  }
  /** 仅在无尽模式延续已通关局时原地替换同时间戳记录，避免一局生成两条战绩。 */
  replaceByTimestamp(record: RunRecord, timestamp: number): boolean {
    this.lastError = null;
    const previous = this.read();
    if (this.lastError) return false;
    const index = previous.findIndex((item) => item.d === timestamp);
    const next =
      index >= 0
        ? previous.map((item, idx) => (idx === index ? record : item))
        : [...previous, record];
    try {
      this.storage.setItem(RECORD_KEY, JSON.stringify(next.slice(-50)));
      return true;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return false;
    }
  }
}
