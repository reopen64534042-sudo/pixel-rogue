import type { Player, Profession, WarriorStyle } from "../core/types";
import { isShadowAdvancePick, katanaPickLevel } from "./katanaGrowth";

/** 非战士也会携带默认的 katana 字段，必须同时核对职业。 */
export function isKatanaRun(run: { prof: Profession; warriorStyle: WarriorStyle }): boolean {
  return run.prof === "warrior" && run.warriorStyle === "katana";
}

// 新局和有效断点共用正式开放规则，专项练习仍只在开发版提供。
export const SHADOW_ENABLED = true;
/** 仅开发版新局启用正常分流。未带路线的旧档始终使用原单修候选。 */
export const KATANA_BRANCHING_ENABLED = import.meta.env.DEV && SHADOW_ENABLED;
export type KatanaRoute = "branch" | "solo";
export const SHADOW_PRACTICE_ENABLED = SHADOW_ENABLED && import.meta.env.DEV;
export const COUNTER_CORE = "八方振刀";

export function hasCounter(run: { prof: Profession; warriorStyle: WarriorStyle; player: Player }): boolean {
  return isKatanaRun(run) && run.player.upCounts[COUNTER_CORE] === 1;
}

export const SHADOW_CORE = "分身突斩";
export const SHADOW_RETURN = "原路回斩";
export const SHADOW_SEVER = "斩影";
export const SHADOW_ADVANCED_NAMES = [SHADOW_RETURN, SHADOW_SEVER] as const;
export const SHADOW_WEAVE = "影织";
export const SHADOW_SWAP = "换影";
export const SHADOW_ARTS = [SHADOW_WEAVE, SHADOW_SWAP] as const;
export type ShadowArt = typeof SHADOW_ARTS[number];
export type KatanaArt = "神速" | "千刃" | ShadowArt;

/** 以第一张实际选取的核心确定主派，副核心与 F2 临时卡不改变 Q 的归属。 */
export function isShadowPrimary(picks: readonly string[]): boolean {
  return picks.find(name => name === SHADOW_CORE || name === "雷光一闪") === SHADOW_CORE;
}

export function isShadowArt(name: string | null): name is ShadowArt {
  return name === SHADOW_WEAVE || name === SHADOW_SWAP;
}

export function isKatanaArt(name: string): name is KatanaArt {
  return name === "神速" || name === "千刃" || (SHADOW_ENABLED && isShadowArt(name));
}

/** 正常选卡和断点校验按同一轮次、同一顺序检查。老局已跳过的轮次不补发。 */
export function shadowChoiceNames(xp: number, pending: number, has: (name: string) => boolean): readonly string[] {
  if (!SHADOW_ENABLED || pending <= 0 || !has(SHADOW_CORE)) return [];
  const missing = SHADOW_ADVANCED_NAMES.filter(name => !has(name));
  if (isShadowAdvancePick(xp, pending)) return missing;
  if (missing.length || katanaPickLevel(xp, pending) < 11 || SHADOW_ARTS.some(has)) return [];
  return SHADOW_ARTS;
}

// 断点、待选和图鉴使用同一份改名表。旧冲刺「残心」仍走退役卡补选。
export const KATANA_TALENT_RENAMES = {
  "居合·穿透": "居合·残刃",
  "残影起笔": SHADOW_CORE,
  "留影斩": SHADOW_CORE,
  "重墨": SHADOW_RETURN,
  "残心·合斩": SHADOW_SEVER,
  "普攻追斩": SHADOW_SEVER,
} as const;

export function hasKatanaShadow(run: { prof: Profession; warriorStyle: WarriorStyle; player: Player }): boolean {
  return SHADOW_ENABLED && isKatanaRun(run) && run.player.upCounts[SHADOW_CORE] === 1;
}

/** 战斗、技能说明读取实际生效的基础卡。选卡和终极归属只读正式构筑。 */
export function hasKatanaTechnique(
  run: { prof: Profession; warriorStyle: WarriorStyle; player: Player; devKatanaDual?: ReadonlySet<string> },
  name: string,
): boolean {
  if (import.meta.env.DEV && run.devKatanaDual?.has(name)) return true;
  return name === SHADOW_CORE ? hasKatanaShadow(run) : !!run.player.upCounts[name];
}

export const KATANA_OPENING_PLACEHOLDERS = [
  ["残影流", SHADOW_CORE], ["反击流", COUNTER_CORE], ["剑气流", "剑气"], ["猎杀流", "追猎"],
] as const;

// 正式版与开发版共用入口开关，选人、教程和继续冒险同步开放。
export const KATANA_ENTRY_PAUSED = false;
export const KATANA_PAUSE_LABEL = "升级改造中";
