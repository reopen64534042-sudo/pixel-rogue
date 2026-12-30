import { getSaveBackend, saveErrorMessage, type SyncSaveStore } from "../services/SaveBackend";
import { SUPPORTED_LOCALES, type Locale } from "./types";

export const LOCALE_KEY = "pixelrogue_locale_v1";
let localeLastError: string | null = null;
export const getLocaleLastError = () => localeLastError;

function preferredLocale(): Locale {
  const language = typeof window !== "undefined" && globalThis.navigator?.language;
  return !language || language.toLowerCase().startsWith("zh") ? "zh-CN" : "en";
}

function parseLocale(raw: string): Locale {
  const data: unknown = JSON.parse(raw);
  if (data && typeof data === "object" && "v" in data && data.v === 1 && "locale" in data &&
      Object.keys(data).length === 2) {
    const locale = SUPPORTED_LOCALES.find(code => code === data.locale);
    if (locale) return locale;
  }
  throw new Error("语言设置损坏或版本不兼容，保留原数据");
}

export function loadLocale(store: SyncSaveStore = getSaveBackend()): Locale {
  localeLastError = null;
  try {
    const raw = store.getItem(LOCALE_KEY);
    if (raw !== null) return parseLocale(raw);
  } catch (error) {
    localeLastError = saveErrorMessage(error);
  }
  return preferredLocale();
}

export function saveLocale(locale: Locale, store: SyncSaveStore = getSaveBackend()): boolean {
  localeLastError = null;
  try {
    if (!SUPPORTED_LOCALES.includes(locale)) throw new Error("不支持的语言");
    const raw = store.getItem(LOCALE_KEY);
    if (raw !== null) parseLocale(raw);
    if (store.getItem(LOCALE_KEY) !== raw) throw new Error("语言设置已在别处更新");
    store.setItem(LOCALE_KEY, JSON.stringify({ v: 1, locale }));
    return true;
  } catch (error) {
    localeLastError = saveErrorMessage(error);
    return false;
  }
}
