/**
 * 统一存档后端抽象层（WP-03）。
 *
 * 各模块独立持有键名常量与数据结构校验。
 * - `StorageService`：`pixelrogue_records`
 * - `AchievementStore`：`pixelrogue_achievements_v1`
 * - `RunSaveService`：`pixelrogue_active_run_v1`
 * - `TechStore`：`pixelrogue_tech_v1`
 * - `DisplaySettings`：`pixelrogue_display_v1`
 * - `CodexStore`：`pixelrogue_codex`
 * - `keybindings`：`pixelrogue_keys`
 * - `JoypadSettings`：`pixelrogue_joypad`（触屏摇杆）
 * - `AudioSettings`：`pixelrogue_audio`
 * - `localeStore`：`pixelrogue_locale_v1`
 * - `tutorialState`：`pixelrogue_tutorial_v1`
 *
 * Web 默认使用 `localStorage` 同步适配器；后续 WP-14（Electron 本地文件 / Steam Cloud）
 * 可在启动时通过 `registerSaveBackend()` 注入自定义同步或异步后端。
 */

import { IS_DEMO, physicalSaveKey } from "../config/edition";

export type MaybePromise<T> = T | Promise<T>;

/** 同步键值读写子集，与 `Pick<Storage, "getItem" | "setItem">` 及既有测试内存桩兼容。 */
export interface SyncSaveStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

/** 同步/异步兼容的统一持久化后端契约。 */
export interface SaveBackend extends SyncSaveStore {
  readonly kind: string;
  /** 异步读取接口；Web 默认直接代理 localStorage，WP-14 可对接 IPC / Steam Cloud。 */
  getItemAsync?(key: string): MaybePromise<string | null>;
  /** 异步写入接口；Web 默认直接代理 localStorage，WP-14 可对接 IPC / Steam Cloud。 */
  setItemAsync?(key: string, value: string): MaybePromise<void>;
  /** 异步删除接口（可选）。 */
  removeItemAsync?(key: string): MaybePromise<void>;
  /** 刷写待落盘数据（例如桌面端退出或云同步前）。 */
  flush?(): MaybePromise<void>;
}

export function saveErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * 创建 Web 默认 `localStorage` 适配器。
 * 每次调用时动态解析 `globalThis.localStorage`，确保测试桩或运行环境变更即时生效，
 * 并原样抛出隐私模式 `SecurityError` / 配额满 `QuotaExceededError` 供调用方写入 `lastError`。
 */
export function createLocalStorageBackend(keyPrefix = ""): SaveBackend {
  const resolve = (key: string) => IS_DEMO ? physicalSaveKey(key) : keyPrefix + key;
  const writable = (key: string) => {
    const name = resolve(key);
    if (!name) throw new Error("Unavailable demo save key");
    return name;
  };
  const storage = (): Storage => {
    const s = globalThis.localStorage;
    if (!s) throw new Error("存储不可用");
    return s;
  };
  return {
    kind: "localStorage",
    getItem(key: string): string | null {
      const name = resolve(key);
      return name === null ? null : storage().getItem(name);
    },
    setItem(key: string, value: string): void {
      const name = writable(key);
      storage().setItem(name, value);
    },
    removeItem(key: string): void {
      const name = writable(key);
      storage().removeItem(name);
    },
    getItemAsync(key: string): string | null {
      const name = resolve(key);
      return name === null ? null : storage().getItem(name);
    },
    setItemAsync(key: string, value: string): void {
      const name = writable(key);
      storage().setItem(name, value);
    },
    removeItemAsync(key: string): void {
      const name = writable(key);
      storage().removeItem(name);
    },
    flush(): void {
      // localStorage 为同步落盘，无需额外刷写。
    },
  };
}

const defaultBackend: SaveBackend = createLocalStorageBackend();
let activeBackend: SaveBackend = defaultBackend;

/** 获取当前生效的存档后端（Web 默认返回 `localStorage` 适配器）。 */
export function getSaveBackend(): SaveBackend {
  return activeBackend;
}

/**
 * 注册自定义存档后端的单一入口（预留给 WP-14 Electron 文件 / Steam Cloud）。
 * 应在初始化 `GameCore` / `AudioService` / `GameUI` 之前调用。
 */
export function registerSaveBackend(backend: SaveBackend): void {
  activeBackend = backend;
}

/** 恢复 Web 默认 `localStorage` 适配器。 */
export function resetSaveBackend(): void {
  activeBackend = defaultBackend;
}
