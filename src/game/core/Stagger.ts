import { STAGGER } from "../data/combatBalance";
import { accumulateDamage, reachesDamageThreshold, regularStagger } from "./DamageMath";
import { FIXED_STEP } from "./FixedClock";
import type { BossState, Enemy } from "./types";
import type { GameCore } from "./GameCore";

export function isStaggered(core: GameCore, e: Enemy): boolean {
  return !!e.stagger && core.combatStep < e.stagger.activeUntil;
}

/** 同一次出手的弹体、落点或刀路共用。只在实际有效命中后领取，真身首段先于补刀。 */
export class StaggerAction {
  private readonly hits = new WeakSet<object>();
  private readonly controls = new WeakSet<object>();

  private constructor(private readonly points: number, private readonly iai: boolean) {}

  static regular(attack: keyof typeof STAGGER.regular, speedRatio: number) {
    return new StaggerAction(regularStagger(attack, speedRatio), false);
  }

  static iai(stacks: number) {
    return new StaggerAction(stacks * STAGGER.iaiPerStack, true);
  }

  static formation() {
    return new StaggerAction(STAGGER.formation, false);
  }

  claim(target: object, fallback = false) {
    if (this.hits.has(target) || (fallback && !this.iai)) return;
    this.hits.add(target);
    return { points: this.points * (fallback ? STAGGER.iaiFallback : 1), canRedeem: !fallback };
  }

  /** 仅由已满足条件、只因首领免疫失败的硬控调用。动作去重与同敌限频分开。 */
  claimImmuneControl(target: object): boolean {
    if (this.controls.has(target)) return false;
    this.controls.add(target);
    return true;
  }
}

export type StaggerCredit = { readonly points: number; readonly canRedeem: boolean }
  | { readonly coverage: keyof typeof STAGGER.perSecond; readonly seconds: number };

/** 截止步均为开区间。玩家战斗步由调用方在消费输入前统一取值。 */
export interface StaggerState {
  readonly points: number;
  readonly error: number;
  readonly activeUntil: number;
  readonly lockedUntil: number;
  readonly controlReady: number;
  readonly coverage?: { readonly step: number; readonly laser: number; readonly domain: number };
}

export function emptyStagger(): StaggerState {
  return { points: 0, error: 0, activeUntil: 0, lockedUntil: 0, controlReady: 0 };
}

/** 冲撞后的旧 stagger、入场及所有招式同属保护期。转场无敌与刚打过血线分开。 */
export function bossStaggerWindow(boss: Pick<BossState, "action" | "openingT">) {
  if (boss.action === "transition") return "immune";
  return boss.action === "chase" && boss.openingT <= 0 ? "open" : "protected";
}

interface StaggerHit {
  readonly step: number;
  readonly target: "elite" | "boss";
  readonly window: "open" | "protected" | "immune" | "phaseChange" | "lethal";
  readonly credit?: StaggerCredit;
  readonly immuneControl?: boolean;
}

const steps = (seconds: number) => Math.round(seconds / FIXED_STEP);

/** 在本击所有分量结算后调用一次。lethal 包含神速暂记致死。无贡献的过线和致死也要传入。 */
export function resolveStagger(state: StaggerState, hit: StaggerHit): StaggerState {
  const { step, window, target, credit } = hit;
  if (window === "lethal") return emptyStagger();
  if (window === "immune") return state;
  if (window === "phaseChange" && step < state.activeUntil)
    return { ...state, activeUntil: step, lockedUntil: step + steps(STAGGER.recovery) };
  if (step < state.lockedUntil) return state;

  let points = 0, canRedeem = false;
  if (credit && "coverage" in credit) {
    // 多束、多场在同一固定步各自只算最长有效时段，后来的长段只补差额。
    const prior = state.coverage?.step === step ? state.coverage : { step, laser: 0, domain: 0 };
    const seconds = Math.min(FIXED_STEP, credit.seconds);
    const extra = seconds - prior[credit.coverage];
    if (extra > 0) {
      state = { ...state, coverage: { ...prior, [credit.coverage]: seconds } };
      points = extra * STAGGER.perSecond[credit.coverage];
      canRedeem = true;
    }
  } else if (credit) {
    points = credit.points;
    canRedeem = credit.canRedeem;
  }
  if (target === "boss" && hit.immuneControl && step >= state.controlReady) {
    state = { ...state, controlReady: step + steps(STAGGER.controlInterval) };
    points += STAGGER.controlBonus;
  }

  const { threshold, duration } = STAGGER[target];
  if (points <= 0) return state;
  const total = accumulateDamage(state.points, points, state.error);
  if (!reachesDamageThreshold(total.value, threshold))
    return { ...state, points: total.value, error: total.error };
  // 补刀可当场打满，但不能消耗此前存满的一条。过线这一击只存进度。
  if (window !== "open" || (state.points === threshold && !canRedeem))
    return { ...state, points: threshold, error: 0 };
  const activeUntil = step + steps(duration);
  return { ...state, points: 0, error: 0, activeUntil, lockedUntil: activeUntil + steps(STAGGER.recovery) };
}
