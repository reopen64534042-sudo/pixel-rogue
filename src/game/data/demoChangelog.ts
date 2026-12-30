import type { Locale } from "../../i18n/types";
import type { ChangelogEntry } from "./changelog";

export const DEMO_CURRENT_VERSION = "Demo v0.1";

export const DEMO_CHANGELOG: Readonly<Record<Locale, readonly ChangelogEntry[]>> = {
  "zh-CN": [
    {
      version: DEMO_CURRENT_VERSION,
      date: "2026-12-30",
      title: "网页试玩首版开放",
      items: [
        "【新增】射手可选强化弹、激光和导弹。每把武器都有专属天赋池、独立升级路线和新手练习场。",
        "【新增】完整体验第 1–30 波战斗，挑战三首巨兽。标准通关后，可从第 31 波起继续挑战无尽模式。",
        "【新增】可在设置中随时切换简体中文和 English，支持键鼠、手柄和触屏操作。",
        "【说明】试玩进度独立保存在本机，不继承至正式版。生涯保留最近 50 局战绩、射手的 3 枚武器徽章和 18 项试玩成就。图鉴收录全部 18 种敌人。",
      ],
    },
  ],
  en: [
    {
      version: DEMO_CURRENT_VERSION,
      date: "2026-12-30",
      title: "Web Demo Launch",
      items: [
        "[New] Play as the Gunner with Charged Shot, Laser, or Missile. Each weapon has its own talent pool, upgrade path, and practice area for beginners.",
        "[New] Fight through Waves 1–30 and take on the Three-Headed Behemoth. After a standard clear, continue in Endless Mode (W31+).",
        "[New] Switch between Simplified Chinese and English anytime in Settings. Play with a keyboard and mouse, a controller, or a touchscreen.",
        "[Info] Demo progress is saved locally and won’t carry over to the full game. Career keeps your last 50 runs, 3 Gunner weapon badges, and 18 demo achievements. The Codex covers all 18 enemy types.",
      ],
    },
  ],
};

export function getDemoChangelog(locale: Locale): readonly ChangelogEntry[] {
  return DEMO_CHANGELOG[locale];
}
