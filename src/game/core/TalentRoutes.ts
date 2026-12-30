/** 路线键使用固定的第一张起手名，进阶键使用具体卡名，双终阶按第一项记作一格。 */
export interface TalentRoute {
  readonly name: string;
  readonly first: readonly string[];
  readonly second: string;
  readonly last: readonly string[];
}

export const TALENT_ROUTES: readonly TalentRoute[] = [
  { name: "猎杀", first: ["猎杀信标"], second: "弱点破译", last: ["终结指令", "持续追击"] },
  { name: "蜂群", first: ["蜂巢弹舱"], second: "分导协同", last: ["蜂群回收"] },
  { name: "离子", first: ["离子战斗部"], second: "电弧接力", last: ["过载共振", "雷爆攻坚"] },
  { name: "装填", first: ["快速装填"], second: "超载装填", last: ["贯穿轨迹", "齐射"] },
  { name: "标记", first: ["贯穿标记"], second: "深痕", last: ["处决"] },
  { name: "闪避", first: ["冷读", "滞空"], second: "余韵", last: ["赌命"] },
  { name: "锁相", first: ["锁相"], second: "热穿", last: ["熔断"] },
  { name: "重斩", first: ["破甲"], second: "剑气", last: ["裂地"] },
  { name: "护盾", first: ["铁壁"], second: "碎盾反震", last: ["重壁"] },
  { name: "反击", first: ["荆棘重铠"], second: "血偿", last: ["不屈战魂"] },
  { name: "引力", first: ["引力核心"], second: "坍缩理论", last: ["禁锢"] },
];

export const TALENT_FINAL_LIMIT = 2;

export function findTalentRoute(name: string) {
  return TALENT_ROUTES.find(route => route.first.includes(name) || route.second === name || route.last.includes(name));
}

export function talentSlotKey(name: string): string {
  const route = findTalentRoute(name);
  return route?.last.includes(name) ? route.last[0] : name;
}

export function nextRouteStep(route: TalentRoute, picks: readonly string[]): string {
  return picks.includes(route.second) ? route.last[0] : route.second;
}

export interface TalentRouteState {
  priority: string | null;
  guarantee: string | null;
  legacyIon: boolean;
  /** 原版已学或原格确认的超额终阶。 */
  legacyFinals?: string[];
  round: {
    eligible: string[];
    seen: string[];
    /** 旧档缺换牌历史，直至本轮结束都不猜已见。 */
    complete: boolean;
    legacySlots: { index: number; name: string; used: boolean }[];
  } | null;
}

export function createTalentRouteState(): TalentRouteState {
  return { priority: null, guarantee: null, legacyIon: false, round: null };
}

export function copyTalentRoute(state: TalentRouteState): TalentRouteState {
  const { round, legacyFinals } = state;
  return {
    ...state,
    ...(legacyFinals && { legacyFinals: [...legacyFinals] }),
    round: round && {
      complete: round.complete, eligible: [...round.eligible], seen: [...round.seen],
      legacySlots: round.legacySlots.map(slot => ({ ...slot })),
    },
  };
}

export function isLegacyOffer(state: TalentRouteState, index: number, name: string, used: boolean): boolean {
  return !!state.round?.legacySlots.some(slot => slot.index === index && slot.name === name && slot.used === used);
}

export function learnedFinals(picks: readonly string[]) {
  return picks.filter(name => findTalentRoute(name)?.last.includes(name));
}

export function canTakeRouteCard(state: Pick<TalentRouteState, "legacyIon">, picks: readonly string[], name: string, original = false): boolean {
  if (state.legacyIon && name === "雷爆攻坚") return false;
  const route = findTalentRoute(name);
  if (!route?.last.includes(name)) return true;
  return !route.last.some(item => picks.includes(item)) &&
    (original || learnedFinals(picks).length < TALENT_FINAL_LIMIT);
}

/** 按起手取得顺序。两种闪避起手是同一条线，跳过已完成、已满额的终阶。 */
export function progressingRoutes(picks: readonly string[]): TalentRoute[] {
  const full = learnedFinals(picks).length >= TALENT_FINAL_LIMIT;
  const result: TalentRoute[] = [];
  for (const name of picks) {
    const route = findTalentRoute(name);
    if (!route?.first.includes(name) || result.includes(route) || route.last.some(item => picks.includes(item))) continue;
    if (!full || !picks.includes(route.second)) result.push(route);
  }
  return result;
}

export function legacyTalentRoute(picks: readonly string[], slots: readonly { name: string; used: boolean }[]): TalentRouteState {
  const state = createTalentRouteState();
  state.priority = progressingRoutes(picks)[0]?.first[0] ?? null;
  state.legacyIon = picks.includes("离子战斗部");
  const extra = learnedFinals(picks).slice(TALENT_FINAL_LIMIT);
  if (extra.length) state.legacyFinals = extra;
  if (slots.length) state.round = {
    complete: false, eligible: [], seen: [], legacySlots: slots.map(({ name, used }, index) => ({ name, used, index })),
  };
  return state;
}
