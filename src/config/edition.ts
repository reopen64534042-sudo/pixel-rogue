import type { Profession } from "../game/core/types";
import type { DifficultyTier } from "../game/data/difficulty";
import type { AchievementId } from "../game/meta/achievements";

export type BuildEdition = "full" | "demo";
export const BUILD_EDITION: BuildEdition = import.meta.env.VITE_BUILD_EDITION === "demo" ? "demo" : "full";
export const IS_DEMO = BUILD_EDITION === "demo";
export const SAVE_KEY_PREFIX = IS_DEMO ? "pixelrogue_demo_" : "";

export const GAME_BRAND = {
  title: { "zh-CN": "第 31 波", en: "Wave 31" },
  eyebrow: { "zh-CN": "WAVE 31", en: "ACTION ROGUELIKE" },
  shortTitle: "Wave 31",
} as const;

export interface DemoLink {
  kind: "follow" | "wishlist" | "feedback";
  labelKey: "demo.follow" | "demo.wishlist" | "demo.feedback";
  href: string;
  enabled: boolean;
}
export const DEMO_LINKS: readonly DemoLink[] = [
  { kind: "follow", labelKey: "demo.follow", href: "", enabled: false },
  { kind: "wishlist", labelKey: "demo.wishlist", href: "", enabled: false },
  { kind: "feedback", labelKey: "demo.feedback", href: "", enabled: false },
];
export const getEnabledDemoLinks = () => DEMO_LINKS.filter(link =>
  link.enabled && /^https:\/\//.test(link.href) && URL.canParse(link.href));

const demoKeys = new Map([
  "records", "achievements_v1", "active_run_v1", "active_run_v1_backup",
  "active_run_v2_backup", "active_run_v3_backup", "active_run_v4_backup",
  "codex", "tutorial_v1", "audio", "display_v1", "keys", "joypad", "locale_v1",
].map(name => ["pixelrogue_" + name, "pixelrogue_demo_" + name]));

export function physicalSaveKey(key: string): string | null {
  return IS_DEMO ? demoKeys.get(key) ?? null : key;
}

export const DEMO_PLAYABLE_WEAPONS = ["charged", "laser", "missile"] as const;
export const isProfessionAvailable = (prof: Profession): boolean => !IS_DEMO || prof === "shooter";
export const isWeaponAvailable = (weapon: string): boolean =>
  !IS_DEMO || DEMO_PLAYABLE_WEAPONS.some(id => id === weapon);
export const isDifficultyTierAvailable = (tier: DifficultyTier): boolean => !IS_DEMO || tier === 0;
export const isFateTaxAvailable = (): boolean => !IS_DEMO;
export const isTechTreeEnabled = (): boolean => !IS_DEMO;
export const isShardsEnabled = (): boolean => !IS_DEMO;

export const DEMO_LOCKED_ACHIEVEMENT_IDS: ReadonlySet<AchievementId> = new Set<AchievementId>([
  "master-arcane", "master-domain", "master-katana", "master-greatsword", "all-weapons",
  "hard", "inferno", "desperate", "fate", "fate-reversed",
]);
export const isAchievementAvailable = (id: AchievementId): boolean =>
  !IS_DEMO || !DEMO_LOCKED_ACHIEVEMENT_IDS.has(id);
