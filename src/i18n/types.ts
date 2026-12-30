// 预留扩展至十种语言。新增语言时一并注册原生标签与同键词典。
export type Locale = "zh-CN" | "en";
export const SUPPORTED_LOCALES: readonly Locale[] = ["zh-CN", "en"];
export const LOCALE_OPTIONS: readonly { code: Locale; nativeLabel: string }[] = [
  { code: "zh-CN", nativeLabel: "简体中文" },
  { code: "en", nativeLabel: "English" },
];
export type TranslateParams = Record<string, string | number>;
