import { COUNTER as C } from "../data/katanaCounter";
import { PLAYER_ATTACK_PROFILES as PA } from "../data/attackProfiles";
import { counterDamage, pointSegmentDistance, type CounterRank } from "./DamageMath";
import { canTargetEnemy } from "./EnemyDamageApplication";
import { captureWarriorAttack, warriorSwingDamage } from "./WarriorSystem";
import { interruptEnemyAction } from "./EnemyBehaviors";
import { distanceToWall, moveOnGround } from "./EnemyMovement";
import { isFrostLocked, isFrozen } from "./ElementMath";
import type { GameCore } from "./GameCore";
import type { Enemy, Point, WarriorAttackSnapshot } from "./types";

export interface Cut extends Point {
  at: number;
  rank: CounterRank;
  angle: number;
  reach: number;
  hitAt: number;
  base: number;
  snapshot: WarriorAttackSnapshot;
  phase?: number;
  primary?: Enemy;
  kind: "first" | "guard" | "follow";
  settled: boolean;
  chain: number;
}

export interface Follow extends Cut {
  landed: boolean;
  targets: Map<Enemy, Point>;
}

function aim(c: GameCore, fallback: number, reach: number, source?: Enemy) {
  const p = c.player, x = c.directionX, y = c.directionY;
  const manual = !!(x || y);
  const angle = manual ? Math.atan2(y, x) : fallback;
  let primary: Enemy | undefined, best = Infinity;
  for (const e of c.enemies) {
    if (!canTargetEnemy(c, e)) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    const along = dx * Math.cos(angle) + dy * Math.sin(angle);
    // 踩地可能来自刀圈外，仍允许沿正确方向还击施招者，不扩大对旁人的判定。
    if ((e !== source && d > reach + e.r) || along < 0) continue;
    if (manual && d - along > 0.1 * d && Math.abs(dx*Math.sin(angle)-dy*Math.cos(angle)) > e.r + 8) continue;
    const score = d + (manual ? (d - along) * 6 : 0);
    if (score < best) { best = score; primary = e; }
  }
  return { primary, angle: primary && !manual ? Math.atan2(primary.y-p.y, primary.x-p.x) : angle };
}

export function firstCut(c: GameCore, rank: CounterRank, chain: number, source?: Enemy): Cut {
  const p = c.player, reach = source ? C.reach[rank] : C.replyRadius;
  const facing = Math.atan2(p.dy, p.dx);
  const target = aim(c, facing, reach, source);
  // 背后来袭且前方无敌时，空方向才回身。手动反向允许空刀。
  if (source && !target.primary && !c.directionX && !c.directionY) {
    target.primary = source;
    target.angle = Math.atan2(source.y-p.y, source.x-p.x);
  }
  return {
    x: p.x, y: p.y, at: c.combatStep, rank, chain, ...target,
    reach: source && rank === 0 && target.primary === source
      ? Math.max(reach, Math.hypot(source.x-p.x, source.y-p.y)) : reach,
    phase: c.bossState?.phase, kind: source ? "first" : "guard", settled: false,
    hitAt: c.combatStep + (source ? C.release[rank] : 0),
    base: warriorSwingDamage(c), snapshot: captureWarriorAttack(c),
  };
}

export function followCut(c: GameCore, first: Cut): Follow | undefined {
  const { x, y } = c.player;
  const { angle } = aim(c, first.angle, C.run);
  const reach = Math.min(C.run, distanceToWall(c.player, Math.cos(angle), Math.sin(angle), 24));
  if (reach < 1) return;
  const rank = first.rank;
  // 起锋前保证错开第一刀、落脚且聚齐。二阶劈落与三阶压刃按各自演出命中。
  const alignedAt = c.combatStep + C.travel + C.gather + C.hold;
  const hitAt = Math.max(first.hitAt + 2, alignedAt + [0, 0, 15, 91][rank]);
  return {
    x, y, angle, reach, rank, at: c.combatStep, hitAt, chain: first.chain,
    kind: "follow", settled: false, base: warriorSwingDamage(c), snapshot: captureWarriorAttack(c),
    landed: false, targets: new Map(),
  };
}

function movable(c: GameCore, e: Enemy) {
  return canTargetEnemy(c, e) && !e.boss && !e.elite && !e.noKnock && !isFrozen(e) && !isFrostLocked(e) &&
    e.chargeState === undefined && e.action?.phase !== "active" && !(e.fuse > 0);
}

export function travel(c: GameCore, f: Follow) {
  const dx = Math.cos(f.angle), dy = Math.sin(f.angle);
  const ratio = Math.min(1, (c.combatStep - f.at + 1) / C.travel);
  c.player.x = f.x + dx*f.reach*ratio;
  c.player.y = f.y + dy*f.reach*ratio;
  c.player.dx = dx;
  c.player.dy = dy;
  if (ratio < 1) return;
  f.landed = true;
  for (const e of c.enemies) {
    if (!movable(c, e) || c.counter.pulling(e)) continue;
    const u = Math.max(0, Math.min(f.reach, (e.x-f.x)*dx + (e.y-f.y)*dy));
    const x = f.x + u*dx, y = f.y + u*dy;
    if (Math.hypot(e.x-x, e.y-y) > C.pull) continue;
    c.counter.pounces.interrupt(c, e);
    if (e.action) interruptEnemyAction(e);
    e.kx = e.ky = 0;
    f.targets.set(e, { x, y });
  }
}

/** 每只怪只占据自己脚下的投影点。落刃后立刻放开，不永久改写速度和控制状态。 */
export function gather(c: GameCore, f: Follow) {
  if (!f.landed) return;
  const left = Math.max(1, f.at + C.travel + C.gather - c.combatStep);
  for (const [e, pt] of f.targets) {
    if (!movable(c, e)) { f.targets.delete(e); continue; }
    moveOnGround(e, (pt.x-e.x)/left, (pt.y-e.y)/left);
  }
}

function covers(cut: Cut, e: Enemy) {
  if (cut.kind === "guard") return Math.hypot(e.x-cut.x, e.y-cut.y) <= C.replyRadius;
  const follow = cut.kind === "follow";
  if (!follow && !cut.rank) return false;
  const width = follow ? [10, 10, 14, 18][cut.rank] : C.width[cut.rank];
  const lane = (a: number) => pointSegmentDistance(e.x, e.y, cut.x, cut.y,
    cut.x + Math.cos(a)*cut.reach, cut.y + Math.sin(a)*cut.reach) <= width + e.r;
  if (!follow && cut.rank === 2) return lane(cut.angle - 0.19) || lane(cut.angle + 0.19);
  return lane(cut.angle);
}

export function settleCut(c: GameCore, cut: Cut) {
  if (cut.settled || !c.combatActive || c.combatStep < cut.hitAt) return;
  cut.settled = true;
  const first = cut.kind === "first", guard = cut.kind === "guard";
  const src = guard ? "counterGuard" : first ? (`counter${cut.rank}` as const) : (`follow${cut.rank}` as const);
  const profile = guard ? PA.katanaGuard : first ? PA.katanaCounter : PA.katanaFollow;
  // 先封闭本刀目标集合。二阶交点只记一次，击杀分裂出的新怪不吃同一刀。
  const targets = c.enemies.filter(e => canTargetEnemy(c, e) &&
    !(first && e.boss && cut.phase !== c.bossState?.phase) &&
    ((first && e === cut.primary) || covers(cut, e)));
  for (const e of targets) {
    if (!canTargetEnemy(c, e)) continue;
    const part = first && e !== cut.primary ? "side" : cut.kind;
    c.hurtEnemy(e, counterDamage(cut.base, cut.rank, part), 0, 0, {
      ...profile, ...cut.snapshot, src, origin: { x: cut.x, y: cut.y },
      noLifesteal: true, noOnHit: true, silentSound: true,
    });
  }
}
