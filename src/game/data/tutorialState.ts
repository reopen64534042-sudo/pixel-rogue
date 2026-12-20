/**
 * 新手教程完成记录（v83）。
 *
 * 每个职业首次选择时自动进入练习场；法杖沿用 mage 键，领域使用 mage:domain，
 * 完成或跳过只标记对应教程已看，
 * 之后选择职业直接正式开局。开始界面的「新手教程」入口不受此限制，可重看。
 *
 * 存储键 `pixelrogue_tutorial_v1`：{ v: 1, seen: { shooter: true, ... } }。
 * 读不到/损坏时回退未看，不覆盖原数据（只有完成/跳过时才写回）。
 */
import {
  getSaveBackend,
  saveErrorMessage,
  type SyncSaveStore,
} from "../../services/SaveBackend";
import type { MageWeapon } from "../core/types";

export const TUTORIAL_KEY = "pixelrogue_tutorial_v1";

let tutorialLastError: string | null = null;

export function getTutorialStateLastError(): string | null {
  return tutorialLastError;
}

/** 教程按钮的默认快捷键：F 下一步 / 开始正式战斗，X 跳过；与自定义动作键冲突时动作键优先。 */
export const TUTORIAL_NEXT_KEY = "f";
export const TUTORIAL_SKIP_KEY = "x";

function isBooleanMap(value: unknown): value is Record<string, boolean> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((v) => typeof v === "boolean")
  );
}

function readSeen(store: SyncSaveStore = getSaveBackend()): Record<string, boolean> {
  tutorialLastError = null;
  try {
    const raw = store.getItem(TUTORIAL_KEY);
    if (!raw) return {};
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value))
      throw new Error("教程状态格式损坏，保留原数据");
    const data = value as Record<string, unknown>;
    if (data.v !== 1 || !isBooleanMap(data.seen))
      throw new Error("教程状态格式损坏，保留原数据");
    return { ...data.seen };
  } catch (error) {
    tutorialLastError = saveErrorMessage(error);
    return {};
  }
}

/** Legacy mage completion belongs to the staff; domain has its own marker. */
function tutorialKey(prof: string, mageWeapon: MageWeapon): string {
  return prof === "mage" && mageWeapon === "domain" ? "mage:domain" : prof;
}

export function tutorialSeen(
  prof: string,
  mageWeapon: MageWeapon = "arcane",
  store: SyncSaveStore = getSaveBackend(),
): boolean {
  return readSeen(store)[tutorialKey(prof, mageWeapon)] === true;
}

export function markTutorialSeen(
  prof: string,
  mageWeapon: MageWeapon = "arcane",
  store: SyncSaveStore = getSaveBackend(),
): boolean {
  const seen = readSeen(store);
  if (tutorialLastError) return false;
  try {
    seen[tutorialKey(prof, mageWeapon)] = true;
    store.setItem(TUTORIAL_KEY, JSON.stringify({ v: 1, seen }));
    return true;
  } catch (error) {
    // 隐私模式/存储不可用：本次会话仍可完成教程，只是不记住
    tutorialLastError = saveErrorMessage(error);
    return false;
  }
}
