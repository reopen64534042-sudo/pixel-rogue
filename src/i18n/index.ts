import { GAME_BRAND, IS_DEMO } from "../config/edition";
import { loadLocale, saveLocale } from "./localeStore";
import { zhCN, type MessageKey } from "./locales/zh-CN";
import { en } from "./locales/en";
import { SUPPORTED_LOCALES, type Locale, type TranslateParams } from "./types";

export * from "./types";
export type { MessageKey };
export { getLocaleLastError } from "./localeStore";

const messages: Record<Locale, Record<MessageKey, string>> = { "zh-CN": zhCN, en };
const listeners = new Set<(locale: Locale) => void>();
let current: Locale | undefined;

export const getLocale = (): Locale => current ??= loadLocale();
export const isEn = () => getLocale() === "en";
export const pickText = (zh: string, english: string) => isEn() ? english : zh;
export const gameTitle = () => GAME_BRAND.title[getLocale()];
export const gameEyebrow = () => GAME_BRAND.eyebrow[getLocale()];

export function t(key: MessageKey, params: TranslateParams = {}): string {
  return messages[getLocale()][key].replace(/\{(\w+)\}/g, (token, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : token);
}

export function syncDocumentLocale(): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = getLocale();
  document.title = IS_DEMO ? `${gameTitle()} · DEMO`
    : isEn() ? gameTitle() : `${gameTitle()} · ${GAME_BRAND.title.en}`;
}

function isMessageKey(key: string | null): key is MessageKey {
  return key !== null && Object.hasOwn(zhCN, key);
}

export function applyDomTranslations(root: ParentNode = document): void {
  root.querySelectorAll("[data-i18n], [data-i18n-aria], [data-i18n-title]").forEach(node => {
    const key = node.getAttribute("data-i18n");
    const aria = node.getAttribute("data-i18n-aria");
    const title = node.getAttribute("data-i18n-title");
    if (isMessageKey(key)) node.textContent = t(key);
    if (isMessageKey(aria)) node.setAttribute("aria-label", t(aria));
    if (isMessageKey(title)) node.setAttribute("title", t(title));
  });
}

export function initLocale(): Locale {
  const locale = getLocale();
  syncDocumentLocale();
  if (typeof document !== "undefined") applyDomTranslations();
  return locale;
}

export function setLocale(locale: Locale): boolean {
  if (!SUPPORTED_LOCALES.includes(locale)) return false;
  const previous = getLocale();
  current = locale;
  const saved = saveLocale(locale);
  initLocale();
  if (previous !== locale) listeners.forEach(listener => listener(locale));
  return saved;
}

export function subscribeLocale(listener: (locale: Locale) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
