import type { StaggerAction } from "./Stagger";
import { PLAYER_ATTACK_PROFILES as PA } from "../data/attackProfiles";
import { WORLD } from "../data/constants";
import { hasKatanaTechnique, SHADOW_CORE, SHADOW_RETURN, SHADOW_SEVER } from "../data/katanaRework";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { bossInvulnerable } from "./BossSystem";
import { getPlayerCombatStats } from "./CombatStats";
import { pointSegmentDistance, shadowDamage } from "./DamageMath";
import { FIXED_STEP } from "./FixedClock";
import { sweepReturn, type ReturnRun } from "./KatanaReturn";
import type { GameCore } from "./GameCore";
import type { CombatStatsSnapshot, Enemy, IaiEventRecord, Point } from "./types";

const cfg = WB.shadow;
// 斜向投影会把正好压线的坐标算成 51.999999… 或 84.000000…，统一处理边界舍入。
const EDGE_EPSILON = 1e-8;
const profiles = {
  shadowRush: PA.katanaShadow,
  shadowReturn: PA.katanaShadowReturn,
  shadowSever: PA.katanaShadowSever,
} as const;
type Source = keyof typeof profiles;

export interface ShadowHook {
  readonly target: Enemy;
  /** 地影落点从锁定时起不再跟随本体。 */
  readonly point: Point;
  readonly projection: number;
  readonly side: -1 | 1;
  readonly lockedAt: number;
  readonly placeStep: number;
  cutStep?: number;
  landed?: boolean;
}

export interface KatanaShadow extends Point {
  readonly stagger: StaggerAction;
  readonly eventId: number;
  readonly born: number;
  readonly dx: number;
  readonly dy: number;
  readonly reach: number;
  readonly drawDistance: number;
  readonly drawStep: number;
  readonly stopStep: number;
  readonly raw: number;
  readonly stats: CombatStatsSnapshot;
  rewind?: ReturnRun;
  readonly hooks?: ShadowHook[];
  readonly hit: Set<Enemy>;
  readonly impacts: (Point & { step: number; source: Source })[];
  step: number;
  distance: number;
}

/** 起跑压步、直冲、刹步。渲染与碰撞采样同一距离曲线，越界只截断路程。 */
export function shadowDistance(step: number, reach: number): number {
  const u = Math.min(1, Math.max(0, (step * FIXED_STEP - cfg.startSeconds) / cfg.rushSeconds));
  const rate = u < 0.15 ? u * 0.6
    : u < 0.84 ? 0.09 + (u - 0.15) * 1.22
    : 1 - 0.0682 * ((1 - u) / 0.16) ** 2;
  return Math.min(reach, rate * cfg.reach);
}

function stepAt(distance: number): number {
  let step = cfg.sever.lockStep;
  while (step < cfg.endStep && shadowDistance(step, cfg.reach) < distance) step++;
  return step;
}

function pointAt(s: KatanaShadow, d: number): Point {
  return { x: s.x + s.dx * d, y: s.y + s.dy * d };
}

export function leaveKatanaShadow(core: GameCore, record: IaiEventRecord, raw: number, stagger: StaggerAction) {
  const { id: eventId, t: born, x, y, dx, dy } = record;
  const reach = Math.min(cfg.reach,
    dx ? ((dx > 0 ? WORLD.w : 0) - x) / dx : Infinity,
    dy ? ((dy > 0 ? WORLD.h : 0) - y) / dy : Infinity);
  const drawDistance = Math.min(cfg.drawDistance, reach / 2);
  core.katanaShadows.push({
    eventId, born, x, y, dx, dy, reach, drawDistance, stagger,
    drawStep: stepAt(drawDistance), stopStep: stepAt(reach),
    raw: shadowDamage(raw), stats: getPlayerCombatStats(core.player),
    rewind: hasKatanaTechnique(core, SHADOW_RETURN) ? core.katanaFootprints.snapshot(record) : undefined,
    hooks: hasKatanaTechnique(core, SHADOW_SEVER) ? [] : undefined,
    hit: new Set(), impacts: [], step: 0, distance: 0,
  });
  record.styles.push(SHADOW_CORE);
}

function eligible(core: GameCore, e: Enemy): boolean {
  return !e.dead && e.hp > 0 && e.burrowState === undefined &&
    !core.ultimate.frozen(e) && !bossInvulnerable(core, e);
}

/** 只补未发出的钩。已锁定的投影不挪动，已发出的钩（含失效、斩断）也占用本次名额。 */
function fillHooks(core: GameCore, s: KatanaShadow, hooks: ShadowHook[]) {
  if (hooks.length >= cfg.sever.maxTargets || s.reach + EDGE_EPSILON < cfg.drawDistance || s.distance >= s.reach) return;
  const candidates: { target: Enemy; side: -1 | 1; gap: number; projection: number }[] = [];
  for (const target of core.enemies) {
    if (s.hit.has(target) || !eligible(core, target)) continue;
    const x = target.x - s.x, y = target.y - s.y;
    const lateral = s.dx * y - s.dy * x, gap = Math.abs(lateral);
    if (gap <= cfg.halfWidth + target.r + EDGE_EPSILON || gap > cfg.sever.range + EDGE_EPSILON) continue;
    const forward = s.dx * x + s.dy * y;
    // s.distance 仍是上一步的刀锋位置。刚进入本步扫掠区的敌人也能被钩，身后的不补判。
    if (forward < cfg.drawDistance - EDGE_EPSILON || forward <= s.distance + EDGE_EPSILON || forward > s.reach + EDGE_EPSILON) continue;
    const projection = Math.min(s.reach, Math.max(cfg.drawDistance, forward));
    if (hooks.some(h => h.target === target)) continue;
    candidates.push({ target, side: lateral < 0 ? -1 : 1, gap, projection });
  }
  if (!candidates.length) return;
  candidates.sort((a, b) => a.gap - b.gap || a.projection - b.projection);
  const pick = (side?: -1 | 1) => {
    const i = candidates.findIndex(c => side === undefined || side === c.side);
    if (i < 0) return;
    const [chosen] = candidates.splice(i, 1);
    const { target, projection } = chosen;
    hooks.push({
      target, projection, side: chosen.side, point: pointAt(s, projection),
      lockedAt: s.step,
      placeStep: Math.max(s.step, Math.min(s.step + (chosen.side < 0 ? 14 : 17), stepAt(projection) - 1)),
    });
  };
  // 同一时刻有两侧目标时优先各取一只；只有单侧时也能用满三个名额。
  if (!hooks.some(h => h.side === 1)) pick(1);
  if (hooks.length < cfg.sever.maxTargets && !hooks.some(h => h.side === -1)) pick(-1);
  while (hooks.length < cfg.sever.maxTargets && candidates.length) pick();
}

/** 真身有独立名单。三条影路只在实际造成损血时占用该敌人的一次机会。 */
function strike(core: GameCore, s: KatanaShadow, e: Enemy, source: Source, origin: Readonly<Point>): boolean {
  if (s.hit.has(e) || !eligible(core, e)) return false;
  const hit = core.hurtEnemy(e, s.raw, 0, 0, {
    ...profiles[source], src: source, origin, attackerStats: s.stats,
    stagger: s.stagger, staggerFallback: true,
    noCrit: true, noLifesteal: true, noOnHit: true, noChain: true, silentSound: true,
  });
  if (!hit || hit.effectiveHpLoss <= 0) return false;
  s.hit.add(e);
  if (s.impacts.length < 24) s.impacts.push({ x: e.x, y: e.y, step: s.step, source });
  if (core.tutorialMode && e.tutorialDummy) core.tutorialProfDone = true;
  return true;
}

function sweep(core: GameCore, s: KatanaShadow, count: number, from: Readonly<Point>,
  x: number, y: number, source: Source, radius: number) {
  for (let i = 0; i < count; i++) {
    const e = core.enemies[i];
    if (s.hit.has(e) || !eligible(core, e)) continue;
    if (pointSegmentDistance(e.x, e.y, from.x, from.y, x, y) <= radius + e.r + EDGE_EPSILON)
      strike(core, s, e, source, from);
  }
}

function advance(core: GameCore, s: KatanaShadow) {
  const step = s.step;
  if (s.hooks && step >= cfg.sever.lockStep) fillHooks(core, s, s.hooks);
  // 分裂产生的新实体不参加同一个固定步的后续路径。
  const count = core.enemies.length;
  const before = s.hit.size;
  // 等待回斩时若真身被传送，不能从另一处跨图连线。
  if (s.rewind && !s.rewind.start && !core.katanaFootprints.connects(core.player, s.rewind)) s.rewind = undefined;
  const back = s.rewind;
  if (back && step >= cfg.rewind.startStep) {
    sweepReturn(back, step, core.player, (from, x, y) => sweep(core, s, count, from, x, y, "shadowReturn", cfg.rewind.halfWidth));
    if (step === cfg.endStep) {
      const end = back.target;
      sweep(core, s, count, end, end.x, end.y, "shadowReturn", cfg.rewind.radius);
      core.audio.beep(745, 0.13, "triangle", 0.038, 315);
    }
  }
  const prev = s.distance;
  s.distance = shadowDistance(step, s.reach);
  if (s.distance > Math.max(prev, s.drawDistance)) {
    const from = pointAt(s, Math.max(prev, s.drawDistance));
    sweep(core, s, count, from, s.x + s.dx * s.distance, s.y + s.dy * s.distance, "shadowRush", cfg.halfWidth);
    // 先按身体位置结算，再处理本步掠过的地影。死亡、离场或免疫时不会补选。
    if (s.hooks) for (const h of s.hooks) {
      if (h.cutStep !== undefined || h.projection > s.distance) continue;
      h.cutStep = step;
      h.landed = core.enemies.includes(h.target) && strike(core, s, h.target, "shadowSever", h.point);
    }
  }
  if (!before && s.hit.size) core.audio.beep(980, 0.09, "triangle", 0.045, 350);
  if (core.tutorialMode && !core.ultimate.art && step === cfg.endStep) core.tutorialStepReady = true;
}

/** 在本步普攻之前推进。到达后仅保留收鞘、断影和时钟碎裂，不再判伤。 */
export function updateKatanaShadows(core: GameCore) {
  const list = core.katanaShadows;
  let kept = 0;
  for (const s of list) {
    const step = Math.floor((core.time - s.born) / FIXED_STEP + 1e-6);
    while (s.step < Math.min(cfg.endStep, step)) {
      s.step++;
      advance(core, s);
    }
    s.step = step;
    if (step < cfg.endStep + cfg.fadeSteps) list[kept++] = s;
  }
  list.length = kept;
}
