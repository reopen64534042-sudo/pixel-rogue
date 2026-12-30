import type { Locale } from "../../i18n/types";
import type { ChangelogEntry } from "./changelog";

export const DEMO_CURRENT_VERSION = "Demo v0.2";

export const DEMO_CHANGELOG: Readonly<Record<Locale, readonly ChangelogEntry[]>> = {
  "zh-CN": [
    {
      version: DEMO_CURRENT_VERSION,
      date: "2026-12-31",
      title: "配乐与导弹音效升级",
      items: [
        "【新增】主界面、常规战、深渊战、首领战、休整和胜利各有一首暗黑科幻电子配乐。切换场景时音乐平滑淡入淡出，暂停或查看属性时音量自动降低。",
        "【调整】重制了导弹发射、主弹爆炸、蜂群微弹和电弧命中的音效。密集连发和爆炸时，各种声音更容易分辨。",
        "【调整】首次点击或按键后，浏览器能更顺畅地开始播放配乐。第三方声明中也补充了对 CC0 音频作者的致谢。",
      ],
    },
    {
      version: "Demo v0.1",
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
      date: "2026-12-31",
      title: "Soundtrack & Missile SFX Upgrade",
      items: [
        "[New] Six dark sci-fi electronic tracks cover the main menu, regular battles, Abyss battles, boss fights, rest, and victory. Music fades smoothly between scenes and gets quieter when you pause or check your stats.",
        "[Adjusted] Reworked Missile launches, main missile explosions, Swarm micro-missiles, and Ion arc hits. It’s easier to tell them apart during rapid fire and overlapping explosions.",
        "[Adjusted] Music starts more smoothly in your browser after your first click or keypress. The third-party notices now thank the CC0 audio creators.",
      ],
    },
    {
      version: "Demo v0.1",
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
