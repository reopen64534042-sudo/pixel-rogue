/**
 * 键位设置（v79）。
 *
 * 只允许改游戏内动作键；方向键、Esc 与数字 1-4 是固定保留键：
 * - 方向键始终可以移动（改键后的主键是额外的一套）；
 * - Esc 始终用于关闭覆盖层/暂停；
 * - 1-4 是升级/属性面板的快捷选卡；
 * - M（静音）、R（死亡后重开）、F2（DEV 面板）不参与改键。
 *
 * 存储键 `pixelrogue_keys`，v1；读不到/损坏/冲突时回退默认，
 * 不覆盖原存储（只有玩家在设置里保存时才写回）。
 */
export type KeyAction =
  | "up"
  | "down"
  | "left"
  | "right"
  | "dash"
  | "pause"
  | "stats"
  | "nextWave"
  | "iai";

export type KeyBindings = Record<KeyAction, string>;

export const KEY_ACTIONS: readonly { action: KeyAction; label: string }[] = [
  { action: "up", label: "向上" },
  { action: "down", label: "向下" },
  { action: "left", label: "向左" },
  { action: "right", label: "向右" },
  { action: "dash", label: "冲刺" },
  { action: "iai", label: "居合" },
  { action: "pause", label: "暂停" },
  { action: "stats", label: "角色属性" },
  { action: "nextWave", label: "下一波" },
];

export const DEFAULT_KEYBINDS: KeyBindings = {
  up: "w",
  down: "s",
  left: "a",
  right: "d",
  dash: " ",
  iai: "j",
  pause: "p",
  stats: "c",
  nextWave: "f",
};

import {
  getSaveBackend,
  saveErrorMessage,
  type SyncSaveStore,
} from "../../services/SaveBackend";

export const KEY_STORE = "pixelrogue_keys";

let keybindingsLastError: string | null = null;

export function getKeyBindingsLastError(): string | null {
  return keybindingsLastError;
}

const RESERVED = new Set([
  "escape",
  "f1",
  "f2",
  "tab",
  "arrowup",
  "arrowdown",
  "arrowleft",
  "arrowright",
  "1",
  "2",
  "3",
  "4",
  // 固定系统快捷键，避免与改键后的动作双重触发。
  // 注意：教程里的 F「下一步」是固定键，但正式游戏的「下一波」可改键；
  // 教程模式会先消费 F，不会误触下一波。
  "m",
  "r",
]);

/** 统一按键名：Phaser/浏览器事件都用小写 key；空格保留单空格。 */
export function normalizeKey(key: string): string {
  return key.toLowerCase();
}

export function isBindableKey(key: string): boolean {
  const k = normalizeKey(key);
  // 功能键（F1-F12）留给浏览器/DEV，不在游戏内改键。
  return k.length > 0 && !RESERVED.has(k) && !/^f\d{1,2}$/.test(k);
}

export function keyLabel(key: string): string {
  const k = normalizeKey(key);
  if (k === " ") return "空格";
  if (k === "escape") return "Esc";
  if (k === "arrowup") return "↑";
  if (k === "arrowdown") return "↓";
  if (k === "arrowleft") return "←";
  if (k === "arrowright") return "→";
  if (k.length === 1) return k.toUpperCase();
  return k.charAt(0).toUpperCase() + k.slice(1);
}

export function findKeyConflict(
  bindings: KeyBindings,
  key: string,
  except: KeyAction,
): KeyAction | null {
  const k = normalizeKey(key);
  for (const { action } of KEY_ACTIONS) {
    if (action !== except && bindings[action] === k) return action;
  }
  return null;
}

export function loadKeyBindings(
  store: SyncSaveStore = getSaveBackend(),
): KeyBindings {
  const defaults = { ...DEFAULT_KEYBINDS };
  keybindingsLastError = null;
  try {
    const raw = store.getItem(KEY_STORE);
    if (!raw) return defaults;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value))
      throw new Error("键位设置格式损坏，保留原数据");
    const data = value as {
      v?: unknown;
      bindings?: unknown;
    };
    if (
      data.v !== 1 ||
      typeof data.bindings !== "object" ||
      data.bindings === null ||
      Array.isArray(data.bindings)
    )
      throw new Error("键位设置格式损坏，保留原数据");
    const saved = data.bindings as Partial<Record<KeyAction, unknown>>;
    const loaded = { ...DEFAULT_KEYBINDS };
    for (const { action } of KEY_ACTIONS) {
      const candidate = saved[action];
      if (typeof candidate !== "string") continue;
      const key = normalizeKey(candidate);
      if (isBindableKey(key)) loaded[action] = key;
    }
    // v128 新增「下一波」：旧存档没有该字段时默认 F；若 F 已被玩家
    // 绑给其他动作，自动换一个空闲键，避免整组回退丢掉自定义键位。
    const savedNext = saved.nextWave;
    if (
      typeof savedNext !== "string" ||
      !isBindableKey(normalizeKey(savedNext))
    ) {
      const used = new Set(
        KEY_ACTIONS.filter(({ action }) => action !== "nextWave").map(
          ({ action }) => loaded[action],
        ),
      );
      if (used.has(loaded.nextWave)) {
        const fallback = ["f", "g", "h", "j", "k", "v", "b", "n"].find(
          (k) => !used.has(k),
        );
        if (fallback) loaded.nextWave = fallback;
      }
    }
    // v229 新增「居合」：旧存档没有该字段时默认 J；若 J 已被玩家绑给
    // 其他动作，自动换一个空闲键，避免整组回退丢掉自定义键位。
    const savedIai = saved.iai;
    if (typeof savedIai !== "string" || !isBindableKey(normalizeKey(savedIai))) {
      const used = new Set(
        KEY_ACTIONS.filter(({ action }) => action !== "iai").map(
          ({ action }) => loaded[action],
        ),
      );
      if (used.has(loaded.iai)) {
        const fallback = ["j", "k", "v", "b", "n", "g", "h"].find(
          (k) => !used.has(k),
        );
        if (fallback) loaded.iai = fallback;
      }
    }
    const values = KEY_ACTIONS.map(({ action }) => loaded[action]);
    // 旧数据/手改数据可能出现重复键：整组回退，避免两个动作抢一个键。
    if (new Set(values).size !== values.length)
      throw new Error("键位设置存在冲突，保留原数据");
    return loaded;
  } catch (error) {
    keybindingsLastError = saveErrorMessage(error);
    return defaults;
  }
}

export function saveKeyBindings(
  bindings: KeyBindings,
  store: SyncSaveStore = getSaveBackend(),
): boolean {
  keybindingsLastError = null;
  loadKeyBindings(store);
  if (keybindingsLastError) return false;
  try {
    store.setItem(
      KEY_STORE,
      JSON.stringify({ v: 1, bindings: { ...bindings } }),
    );
    return true;
  } catch (error) {
    // 隐私模式/存储不可用：本次会话仍使用内存中的设置
    keybindingsLastError = saveErrorMessage(error);
    return false;
  }
}
