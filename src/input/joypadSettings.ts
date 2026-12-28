import { getSaveBackend, saveErrorMessage, type SyncSaveStore } from "../services/SaveBackend";

/**
 * Issue #95 / D1：摇杆模式持久化（仅手机端会用到，PC 端不提供设置入口）。
 *
 * 存储与战绩、图鉴相互独立：键名 `pixelrogue_joypad`，v1。
 * 读损坏时**不覆盖**原数据，只回退默认值——与 StorageService 的既有策略一致。
 */
export type JoypadMode = "float" | "fixed";

export const JOYPAD_KEY = "pixelrogue_joypad";
export const JOYPAD_DEFAULT: JoypadMode = "float";

export type JoypadStore = Pick<SyncSaveStore, "getItem" | "setItem">;

interface JoypadRecord {
  v: number;
  mode: JoypadMode;
}

function isMode(value: unknown): value is JoypadMode {
  return value === "float" || value === "fixed";
}

function isRecord(value: unknown): value is JoypadRecord {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return record.v === 1 && isMode(record.mode);
}

export class JoypadSettings {
  lastError: string | null = null;

  constructor(private readonly store?: JoypadStore) {}

  private load(storage: JoypadStore): JoypadMode {
    const raw = storage.getItem(JOYPAD_KEY);
    if (raw === null) return JOYPAD_DEFAULT;
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value)) throw new Error("摇杆设置格式不兼容");
    return value.mode;
  }

  read(): JoypadMode {
    this.lastError = null;
    try {
      return this.load(this.store ?? getSaveBackend());
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return JOYPAD_DEFAULT;
    }
  }

  write(mode: JoypadMode): boolean {
    this.lastError = null;
    try {
      // 设置页打开后可能已经换档，写前重新读同一个后端，损坏或未知版本原样保留。
      const storage = this.store ?? getSaveBackend();
      this.load(storage);
      const record: JoypadRecord = { v: 1, mode };
      storage.setItem(JOYPAD_KEY, JSON.stringify(record));
      return true;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return false;
    }
  }
}
