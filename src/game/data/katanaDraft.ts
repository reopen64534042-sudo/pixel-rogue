import type { Talent } from "../core/types";
import { KATANA_SECONDARY_LEVEL, katanaPickLevel } from "./katanaGrowth";
import { isShadowPrimary, type KatanaRoute } from "./katanaRework";
import {
  LIGHTNING_FLASH, SHADOW_OPENING, SHADOW_ADVANCED, SHADOW_ULTIMATES,
  SPEED_ADVANCED, SPEED_ULTIMATES,
} from "./talents/warrior";

const speed = { name: "极速流", core: LIGHTNING_FLASH, advanced: SPEED_ADVANCED, arts: SPEED_ULTIMATES };
const shadow = { name: "残影流", core: SHADOW_OPENING, advanced: SHADOW_ADVANCED, arts: SHADOW_ULTIMATES };

export function katanaSchools(picks: readonly string[]) {
  const [primary, other] = isShadowPrimary(picks) ? [shadow, speed] : [speed, shadow];
  return { primary, other, paired: picks.includes(other.core.n) };
}

/** 真实候选、选卡说明和存档校验共用同一轮次。只看永久所学，不读 F2 试装。 */
export function katanaDraft(xp: number, pending: number, picks: readonly string[], route: KatanaRoute) {
  const level = katanaPickLevel(xp, pending);
  const { primary, other, paired } = katanaSchools(picks);
  const learned = (card: Talent) => picks.includes(card.n);
  const missing = primary.advanced.filter(card => !learned(card));
  const secondary = other.advanced.filter(card => !learned(card));
  const ready = (school: typeof speed) => learned(school.core) && school.advanced.every(learned);
  const offer = (
    kind: "core" | "primary" | "join" | "secondary" | "ultimate" | "secondaryUltimate" | "blank",
    cards: Talent[],
    stay?: "defer" | "solo",
  ) => ({ kind, cards, stay, level, primary, other, paired });

  if (pending <= 0) return offer("blank", []);
  if (!learned(primary.core)) return offer("core", [LIGHTNING_FLASH]);
  if (level < 3) return offer("blank", []);
  // 第三次先选副核心或补主进阶；第四次是最后一次分流。保持单修只消耗本轮，不写入虚构卡。
  if (route === "branch" && !paired && (level === 5 || level === 7) && missing.length < primary.advanced.length) {
    if (missing.length) return offer("join", [other.core, ...missing]);
    return offer("join", [other.core], level === 7 ? "solo" : "defer");
  }
  if (missing.length && (level === 3 || level === 5 || level === 7)) return offer("primary", missing);
  if (paired && (level === 9 || level === 12) && secondary.length) return offer("secondary", secondary);
  if (level >= 11 && ready(primary) && !primary.arts.some(learned)) return offer("ultimate", primary.arts);
  // 只在本轮开放。旧局已经跳过的 Lv.13 不挤占后续轮次。
  if (level === KATANA_SECONDARY_LEVEL && route === "branch" && ready(primary) && primary.arts.some(learned) &&
      ready(other) && !other.arts.some(learned)) return offer("secondaryUltimate", other.arts);
  return offer("blank", []);
}
