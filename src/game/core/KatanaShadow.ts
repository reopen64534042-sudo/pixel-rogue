import { PLAYER_ATTACK_PROFILES as PA } from "../data/attackProfiles";
import { WORLD } from "../data/constants";
import { SHADOW_CORE } from "../data/katanaRework";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { getPlayerCombatStats } from "./CombatStats";
import { pointSegmentDistance, shadowCutDamage } from "./DamageMath";
import { FIXED_STEP } from "./FixedClock";
import type { GameCore } from "./GameCore";
import type { CombatStatsSnapshot, IaiEventRecord, Point } from "./types";

const cfg = WB.shadow;

/** 每次主动居合独立持有。起点不动，end 在锁向前逐步刷新，之后仅供判定和显示。 */
export interface KatanaShadow extends Point {
  readonly eventId: number;
  readonly born: number;
  readonly dx: number;
  readonly dy: number;
  readonly damage: number;
  readonly stats: CombatStatsSnapshot;
  readonly end: Point;
  step: number;
  readonly impacts: Point[];
}

function aim(s: KatanaShadow, p: Point) {
  const x = p.x - s.x, y = p.y - s.y;
  const d = Math.hypot(x, y);
  const dx = d < cfg.minAim ? s.dx : x / d;
  const dy = d < cfg.minAim ? s.dy : y / d;
  // 沿射线裁到场界，分别夹紧终点的 x/y 会让刀线在墙边错误转向。
  let length: number = cfg.reach;
  if (dx !== 0) length = Math.min(length, ((dx > 0 ? WORLD.w : 0) - s.x) / dx);
  if (dy !== 0) length = Math.min(length, ((dy > 0 ? WORLD.h : 0) - s.y) / dy);
  s.end.x = s.x + dx * length;
  s.end.y = s.y + dy * length;
}

export function leaveKatanaShadow(core: GameCore, record: IaiEventRecord, raw: number) {
  const { id: eventId, t: born, x, y, dx, dy } = record;
  const shadow: KatanaShadow = {
    eventId, born, x, y, dx, dy, end: { x, y }, step: 0, impacts: [],
    damage: shadowCutDamage(raw), stats: getPlayerCombatStats(core.player),
  };
  aim(shadow, core.player);
  record.styles.push(SHADOW_CORE);
  core.katanaShadows.push(shadow);
}

function cut(core: GameCore, s: KatanaShadow) {
  // 结算过程中生成的分裂子体不属于本次扫掠。
  const count = core.enemies.length;
  for (let i = 0; i < count; i++) {
    const e = core.enemies[i];
    if (e.dead || e.hp <= 0 || e.burrowState !== undefined || core.ultimate.frozen(e)) continue;
    if (pointSegmentDistance(e.x, e.y, s.x, s.y, s.end.x, s.end.y) > cfg.halfWidth + e.r) continue;
    const hit = core.hurtEnemy(e, s.damage, 0, 0, {
      ...PA.katanaShadow, src: "shadow", origin: s, attackerStats: s.stats,
      noCrit: true, noLifesteal: true, noOnHit: true, noChain: true, silentSound: true,
    });
    if (hit && hit.effectiveHpLoss > 0) {
      if (s.impacts.length < 8) s.impacts.push({ x: e.x, y: e.y });
      if (core.tutorialMode && e.tutorialDummy && e.y !== core.tutorialStartY) core.tutorialProfDone = true;
    }
  }
  if (core.tutorialMode) core.tutorialStepReady = true;
  core.audio.beep(s.impacts.length ? 980 : 520, 0.09, "triangle", 0.045, s.impacts.length ? -630 : -290);
}

/** 居合可由帧间按键或本步移动释放。按真实释放时间计龄，创建当步不预支一帧。 */
export function updateKatanaShadows(core: GameCore) {
  const list = core.katanaShadows;
  for (const shadow of list) {
    const before = shadow.step;
    shadow.step = Math.floor((core.time - shadow.born) / FIXED_STEP + 1e-6);
    if (before < cfg.lockStep) aim(shadow, core.player);
    if (before < cfg.cutStep && shadow.step >= cfg.cutStep) cut(core, shadow);
  }
  while (list.length && list[0].step >= cfg.cutStep + cfg.fadeSteps) list.shift();
}
