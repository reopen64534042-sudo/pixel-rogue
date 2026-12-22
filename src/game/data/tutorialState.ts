/**
 * 新手教程完成记录（v83）。
 *
 * 新记录按武器区分。兼容旧射手、战士职业标记和法杖、领域各自的标记。
 * 完成或跳过后可从主菜单「新手教程」重看。
 *
 * 存储键 `pixelrogue_tutorial_v1`：{ v: 1, seen: { shooter: true, ... } }。
 * 读不到/损坏时回退未看，不覆盖原数据（只有完成/跳过时才写回）。
 */
import {
  getSaveBackend,
  saveErrorMessage,
  type SyncSaveStore,
} from "../../services/SaveBackend";
import type { MageWeapon, ShooterWeapon, WarriorStyle } from "../core/types";

type TutorialWeapon = MageWeapon | ShooterWeapon | WarriorStyle;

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
    if (raw === null) return {};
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

function tutorialKey(prof: string, weapon?: TutorialWeapon): string {
  if (prof === "shooter") return "shooter:" + (weapon ?? "charged");
  if (prof === "warrior") return "warrior:" + (weapon ?? "katana");
  return prof === "mage" && weapon === "domain" ? "mage:domain" : prof;
}

export function tutorialSeen(
  prof: string,
  weapon?: TutorialWeapon,
  store: SyncSaveStore = getSaveBackend(),
): boolean {
  const seen = readSeen(store);
  if ((prof === "shooter" || prof === "warrior") && seen[prof] === true) return true;
  return seen[tutorialKey(prof, weapon)] === true;
}

export function markTutorialSeen(
  prof: string,
  weapon?: TutorialWeapon,
  store: SyncSaveStore = getSaveBackend(),
): boolean {
  const seen = readSeen(store);
  if (tutorialLastError) return false;
  try {
    seen[tutorialKey(prof, weapon)] = true;
    store.setItem(TUTORIAL_KEY, JSON.stringify({ v: 1, seen }));
    return true;
  } catch (error) {
    // 隐私模式/存储不可用：本次会话仍可完成教程，只是不记住
    tutorialLastError = saveErrorMessage(error);
    return false;
  }
}
