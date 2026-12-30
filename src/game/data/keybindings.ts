import type { CombatAction } from "../core/CombatInput";
import {
  getSaveBackend,
  saveErrorMessage,
  type SyncSaveStore,
} from "../../services/SaveBackend";

export const FIXED_MOVEMENT = { up: "w", down: "s", left: "a", right: "d" } as const;
export type KeyAction = CombatAction | "pause" | "stats" | "nextWave" | "skipTutorial" | "mute";
export type KeyBindings = typeof FIXED_MOVEMENT & Record<KeyAction, string>;

export const KEY_ACTIONS: readonly { action: KeyAction; label: string }[] = [
  { action: "dash", label: "冲刺 / 见切" },
  { action: "skill", label: "武器技" },
  { action: "guard", label: "振刀 / 格挡" },
  { action: "ultimate", label: "主终极" },
  { action: "finish", label: "主收招" },
  { action: "secondaryUltimate", label: "副终极" },
  { action: "secondaryFinish", label: "副收招" },
  { action: "stats", label: "角色属性" },
  { action: "pause", label: "暂停" },
  { action: "nextWave", label: "下一波 / 教程下一步" },
  { action: "skipTutorial", label: "跳过教程 / 结束练习" },
  { action: "mute", label: "静音" },
];

export const DEFAULT_KEYBINDS: KeyBindings = {
  ...FIXED_MOVEMENT,
  dash: " ",
  skill: "shiftleft",
  guard: "j",
  ultimate: "q",
  secondaryUltimate: "e",
  finish: "r",
  secondaryFinish: "t",
  pause: "p",
  stats: "c",
  nextWave: "f",
  skipTutorial: "x",
  mute: "m",
};

export const MOUSE_RIGHT = "mouse2";
export const KEY_STORE = "pixelrogue_keys";

let keybindingsLastError: string | null = null;

export function getKeyBindingsLastError(): string | null {
  return keybindingsLastError;
}

const RESERVED = new Set([
  ...Object.values(FIXED_MOVEMENT), "arrowup", "arrowdown", "arrowleft", "arrowright",
  "escape", "enter", "tab",
  "dead", "process", "unidentified",
]);

export function normalizeKey(key: string): string {
  return key.toLowerCase();
}

/** 改键时记录物理侧别。游戏中已有的通用 Shift 绑定仍接收左右两键。 */
export function keyForEvent(
  event: Pick<KeyboardEvent, "key" | "code" | "location">,
  bindings?: KeyBindings,
): string {
  // 使用物理字母区，避免切换输入布局后同一个键同时是移动和武器技。
  if (/^Key[A-Z]$/.test(event.code)) return event.code.slice(-1).toLowerCase();
  const key = normalizeKey(event.key);
  if (key !== "shift" || (bindings && Object.values(bindings).includes("shift"))) return key;
  if (event.code === "ShiftLeft" || event.code === "ShiftRight") return normalizeKey(event.code);
  return event.location === 1 ? "shiftleft" : event.location === 2 ? "shiftright" : key;
}

export function isBindableKey(key: string): boolean {
  const k = normalizeKey(key);
  // 功能键（F1-F12）留给浏览器/DEV，不在游戏内改键。
  return k.length > 0 && !RESERVED.has(k) && !/^f\d{1,2}$/.test(k);
}

export function keyLabel(key: string): string {
  const k = normalizeKey(key);
  if (k === MOUSE_RIGHT) return "鼠标右键";
  if (k === " ") return "空格";
  if (k === "shiftleft") return "左 Shift";
  if (k === "shiftright") return "右 Shift";
  if (k === "escape") return "Esc";
  if (k === "arrowup") return "↑";
  if (k === "arrowdown") return "↓";
  if (k === "arrowleft") return "←";
  if (k === "arrowright") return "→";
  if (k.length === 1) return k.toUpperCase();
  return k.charAt(0).toUpperCase() + k.slice(1);
}

function overlaps(a: string, b: string): boolean {
  return a === b || (a === "shift" && (b === "shiftleft" || b === "shiftright")) ||
    (b === "shift" && (a === "shiftleft" || a === "shiftright"));
}

export function findKeyConflict(
  bindings: KeyBindings,
  key: string,
  except: KeyAction,
): KeyAction | null {
  const k = normalizeKey(key);
  return KEY_ACTIONS.find(({ action }) => action !== except && overlaps(bindings[action], k))?.action ?? null;
}

export function loadKeyBindings(
  store: SyncSaveStore = getSaveBackend(),
): KeyBindings {
  const defaults = { ...DEFAULT_KEYBINDS };
  keybindingsLastError = null;
  try {
    const raw = store.getItem(KEY_STORE);
    if (raw === null) return defaults;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value))
      throw new Error("键位设置格式损坏，保留原数据");
    const data = value as {
      v?: unknown;
      bindings?: unknown;
      iaiDefault?: unknown;
    };
    if (
      data.v !== 1 ||
      typeof data.bindings !== "object" ||
      data.bindings === null ||
      Array.isArray(data.bindings)
    )
      throw new Error("键位设置格式损坏，保留原数据");
    // v1 继续用 iai 存武器技。先保留合法的自定义键，再为新增动作和被固定键占用的动作补位。
    const saved = data.bindings as Record<string, unknown>;
    // 旧版可改的方向键已停用，但这些字段损坏时仍保护整个原槽。
    const legacy = [data.iaiDefault, ...Object.keys(FIXED_MOVEMENT).map(name => saved[name])];
    if (legacy.some(key => key !== undefined && (typeof key !== "string" || !key)))
      throw new Error("键位设置格式损坏，保留原数据");
    const loaded = { ...DEFAULT_KEYBINDS };
    const assigned = new Map<KeyAction, string>();
    const taken = (key: string) => [...assigned.values()].some(value => overlaps(value, key));
    for (const { action } of KEY_ACTIONS) {
      const candidate = saved[action === "skill" ? "iai" : action];
      if (candidate === undefined) continue;
      if (typeof candidate !== "string" || !candidate)
        throw new Error("键位设置格式损坏，保留原数据");
      const key = normalizeKey(candidate);
      if (!isBindableKey(key)) continue;
      if (taken(key)) throw new Error("键位设置存在冲突，保留原数据");
      assigned.set(action, key);
    }
    // 未标记默认键的早期 J 只有在左 Shift 空闲时才迁移。
    if (data.iaiDefault === undefined && assigned.get("skill") === "j" && !taken(defaults.skill))
      assigned.set("skill", defaults.skill);
    for (const { action } of KEY_ACTIONS) {
      if (!assigned.has(action) && !taken(defaults[action])) assigned.set(action, defaults[action]);
    }
    for (const { action } of KEY_ACTIONS) {
      const key = assigned.get(action) ?? [..."jkgvhbnuiolzqetfrxmycp"].find(k => !taken(k));
      if (!key) throw new Error("没有空闲键位，保留原数据");
      assigned.set(action, key);
      loaded[action] = key;
    }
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
    for (const { action } of KEY_ACTIONS) {
      const key = bindings[action];
      if (!isBindableKey(key) || findKeyConflict(bindings, key, action))
        throw new Error("键位被保留或存在冲突，未保存");
    }
    const { skill, ...rest } = bindings;
    store.setItem(
      KEY_STORE,
      // 保留 v1 格式。标明保存时的默认键，确保玩家手动改回 J 之后不会再被迁移。
      JSON.stringify({ v: 1, iaiDefault: DEFAULT_KEYBINDS.skill, bindings: { ...rest, ...FIXED_MOVEMENT, iai: skill } }),
    );
    return true;
  } catch (error) {
    // 隐私模式/存储不可用：本次会话仍使用内存中的设置
    keybindingsLastError = saveErrorMessage(error);
    return false;
  }
}
