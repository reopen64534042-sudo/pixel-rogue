import { BOSS, BOSS_STOMP_RADIUS } from "../data/boss";
import { WORLD, clamp } from "../data/constants";
import { BOMBER_RADIUS, ELITE_NOVA, MONSTER_SKILLS as S, WEB_SHOT } from "../data/enemies";
import { MAGE_BALANCE } from "../data/mageBalance";
import { bossBreathContains, bossBreathGround, bossChainRelay, bossChargeLane, bossLineContains } from "./BossSystem";
import { pointSegmentDistance } from "./DamageMath";
import { enemyLineContains } from "./EnemyBehaviors";
import { chargeLaneLength, distanceToWall } from "./EnemyMovement";
import type { GameCore } from "./GameCore";
import type { Enemy, Point } from "./types";

const EPSILON = 1e-8;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** 仅检查本招已锁定且尚有判定的范围。风压、余光等纯表现不能挡住落点。 */
function enemyDanger(e: Enemy, point: Point, radius: number, time: number): boolean {
  if (e.fuse > 0 && distance(point, e) < BOMBER_RADIUS + radius) return true;
  if ((e.novaT ?? 0) > 0 && distance(point, e) < ELITE_NOVA.radius) return true;
  if (e.chargeState === "windup" || (e.chargeState === "dash" && !e.chargeHit)) {
    const dx = e.chargeDx ?? 1, dy = e.chargeDy ?? 0;
    const length = chargeLaneLength(e, time);
    if (pointSegmentDistance(point.x, point.y, e.x, e.y, e.x + dx * length, e.y + dy * length) < e.r + radius)
      return true;
  }
  const a = e.action;
  if (!a) return false;
  const windup = a.phase === "windup";
  const pending = windup && a.t > EPSILON;
  switch (a.kind) {
    case "lob":
      // 炮击本身触发相位时，地火尚未写入池。
      return windup && distance(point, a) <= (pending ? S.lob.radius : S.lob.groundRadius);
    case "collapse": case "stomp":
      return pending && distance(point, a) <= S[a.kind].radius;
    case "gaze":
      return pending && enemyLineContains(point, a, S.gaze.length, S.gaze.width, radius);
    case "tether":
      return a.t > EPSILON && a.ticks < S.tether.ticks &&
        enemyLineContains(point, a, S.tether.length, S.tether.width, radius);
    case "thrust": {
      if (a.hit) return false;
      const remaining = S.thrust.distance * (windup ? 1 : a.t / S.thrust.duration);
      const length = Math.min(remaining, distanceToWall(e, Math.cos(a.angle), Math.sin(a.angle)));
      return enemyLineContains(point, { ...a, x: e.x, y: e.y }, length, S.thrust.width, radius);
    }
    case "sonic": {
      const inner = windup ? 0 : S.sonic.radius * (1 - a.t / a.max);
      const d = distance(point, a);
      return !a.hit && d + radius >= inner && d - radius <= S.sonic.radius;
    }
    case "blink": return false;
  }
}

function bossDanger(core: GameCore, point: Point): boolean {
  const s = core.bossState;
  if (!s || s.enemy.dead || s.action === "transition") return false;
  // 连刺命中时冰面还未生成。雷罚只查已经锁定的这一轮。
  for (const strike of core.bossStrikes) {
    if (strike.t <= 0 && strike.attack !== "spikes") continue;
    const d = distance(point, strike);
    if (d >= strike.innerR && d <= strike.r) return true;
  }
  const windup = s.action === "windup";
  const pending = windup && s.actionT > 0;
  switch (s.attack) {
    case "charge": {
      if (!windup && (s.action !== "dash" || s.dashHit)) return false;
      const lane = bossChargeLane(s, core.player.r, windup ? BOSS.charge.duration : s.actionT);
      return bossLineContains(lane, s.angle, point, lane.length, lane.width);
    }
    case "stomp": return pending && distance(point, s.enemy) <= BOSS_STOMP_RADIUS;
    case "breath":
      if (windup && BOSS.breath.groundDistances.some(d => distance(point, bossBreathGround(s, d)) <= BOSS.hazard.radius))
        return true;
      return (windup || (s.action === "cast" && s.castRepeats > 0)) && bossBreathContains(s, point);
    case "nova": {
      if (!windup) return false; // 首环结算后，次环改由 bossStrikes 负责。
      const d = distance(point, s.enemy);
      return (pending && d >= BOSS.nova.innerRadius && d <= BOSS.nova.radius) ||
        (d >= BOSS.nova.secondInnerRadius && d <= BOSS.nova.secondRadius);
    }
    case "chain":
      return pending && (bossLineContains(s.enemy, s.angle, point, BOSS.chain.length, BOSS.chain.width) ||
        core.enemies.some(o => bossChainRelay(s, o) && distance(point, o) <= BOSS.chain.jumpRange));
    default: return false;
  }
}

function knownDanger(core: GameCore, point: Point): boolean {
  for (const h of core.hazards) {
    if (h.source?.boss && (h.source.dead || core.bossState?.action === "transition")) continue;
    if (h.t > 0 && distance(point, h) <= h.r) return true;
  }
  for (const w of core.webs.shots) {
    if (w.burst !== null || w.source?.dead) continue;
    if (pointSegmentDistance(point.x, point.y, w.x, w.y, w.sx + w.dx, w.sy + w.dy) <= core.player.r + WEB_SHOT.radius)
      return true;
  }
  return bossDanger(core, point) || core.enemies.some(e => !e.dead && !e.boss && enemyDanger(e, point, core.player.r, core.time));
}

/** 固定顺序只用于最后破同分。只读当前输入，不沿用上次朝向，不抽战斗随机数。 */
export function phaseLanding(core: GameCore): Point | undefined {
  const dx = core.directionX, dy = core.directionY;
  let best: Point | undefined;
  let alignment = -Infinity, clearance = -Infinity, wallGap = -Infinity;
  for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI / 12;
    const x = Math.cos(angle), y = Math.sin(angle);
    const point = { x: core.player.x + x * MAGE_BALANCE.phaseRange, y: core.player.y + y * MAGE_BALANCE.phaseRange };
    const wall = Math.min(point.x, point.y, WORLD.w - point.x, WORLD.h - point.y) - 24;
    if (wall < -EPSILON) continue;
    if (wall < 0) { // 只消除贴墙平行方向的浮点余差，不能把越界的落点压回场内。
      point.x = clamp(point.x, 24, WORLD.w - 24);
      point.y = clamp(point.y, 24, WORLD.h - 24);
    }
    let nearest = Infinity;
    for (const e of core.enemies) {
      if (!e.dead) nearest = Math.min(nearest, distance(point, e) - e.r);
    }
    if (nearest < 20 - EPSILON || knownDanger(core, point)) continue;
    const dot = dx * x + dy * y;
    if (dot < alignment - EPSILON) continue;
    if (dot <= alignment + EPSILON) {
      if (nearest < clearance - EPSILON) continue;
      if (nearest <= clearance + EPSILON && wall <= wallGap + EPSILON) continue;
    }
    best = point;
    alignment = dot;
    clearance = nearest;
    wallGap = wall;
  }
  return best;
}
