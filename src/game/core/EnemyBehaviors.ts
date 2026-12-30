import { WORLD, clamp } from "../data/constants";
import { BULWARK_GUARD, CONTACT_RECHECK_SECONDS, ETYPES, EYE_SLOW, MONSTER_SKILLS as S } from "../data/enemies";
import { ELEMENTAL_MAGE } from "../data/elementalMage";
import { hasCounter } from "../data/katanaRework";
import { ENEMY_ATTACK_PROFILES } from "../data/attackProfiles";
import { PLAYER_KNOCK_MIN_DIR_DIST } from "../data/knockback";
import type { Enemy, EnemyAction, EnemyActionKind, Point } from "./types";
import type { GameCore } from "./GameCore";
import { enemySkillDamage } from "./DamageMath";
import { isParalyzed } from "./ElementMath";
import { chase, distanceToWall, keepDistance, moveOnGround } from "./EnemyMovement";
import { addHostileHazard } from "./HostileHazards";
import { emitEnemyVisual } from "./EnemyVisualEvents";
import { applyPlayerKnock } from "./PlayerSystem";

export function interruptEnemyAction(e: Enemy): void {
  if (e.action?.kind === "thrust" && e.guard) e.guard.downT = S.thrust.guardDown;
  delete e.action;
}

export function enemyLineContains(p: Point, action: EnemyAction, length: number, width: number, radius = 0): boolean {
  const dx = Math.cos(action.angle), dy = Math.sin(action.angle);
  const along = clamp((p.x - action.x) * dx + (p.y - action.y) * dy, 0, length);
  return Math.hypot(p.x - action.x - dx * along, p.y - action.y - dy * along) <= width / 2 + radius;
}

function begin(e: Enemy, kind: EnemyActionKind, at: Point, angle: number): void {
  const max = kind === "stomp" && !e.elite ? S.heavy.windup : S[kind].windup;
  e.action = { kind, phase: "windup", x: at.x, y: at.y, angle, t: max, max, tickT: 0, ticks: 0, hit: false };
}

/** 返回本次命中是否结束旧战斗，包含开发模式下同步复活。 */
function hit(core: GameCore, e: Enemy, skill: Exclude<EnemyActionKind, "blink">,
  aura: number, slow = false, knock = 0, knockAngle = 0): boolean {
  const p = core.player;
  if (p.hurtCd > 0 || core.dashProtected) return false;
  const result = core.damagePlayer(enemySkillDamage(e.dmg, skill, aura), {
    ...ENEMY_ATTACK_PROFILES[skill], src: e,
    cause: skill === "tether" || skill === "gaze" ? "projectile" : "explosion",
  });
  if (result.killed || core.state !== "play") return true;
  if (core.waveCleared || core.mirrorActive || result.preventedDeath || result.effectiveHpLoss <= 0) return false;
  if (slow) core.enemySlowT = Math.max(core.enemySlowT, EYE_SLOW.duration);
  if (knock) {
    // #246：不再单帧写入坐标，改为短促衰减击退状态（applyPlayerKnock + updatePlayer）。
    // 贴身（与施法者中心距离小于阈值）时方向被亚像素偏移主导，
    // 回退用施法瞬间锁定的角度（knockAngle），避免推力方向看起来随机。
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
    if (d >= PLAYER_KNOCK_MIN_DIR_DIST) {
      applyPlayerKnock(core, dx / d, dy / d, knock);
    } else {
      applyPlayerKnock(core, Math.cos(knockAngle), Math.sin(knockAngle), knock);
    }
  }
  return false;
}

function circle(core: GameCore, at: Point, radius: number): boolean {
  return Math.hypot(core.player.x - at.x, core.player.y - at.y) <= radius;
}

/** 只预报真实剩余扫击。前摇能预按，突进启动且进入刀圈才可兑现。 */
function parryThrust(core: GameCore, e: Enemy, a: EnemyAction): boolean {
  if (a.hit || !hasCounter(core)) return false;
  const dx = Math.cos(a.angle), dy = Math.sin(a.angle);
  const speed = S.thrust.distance / S.thrust.duration;
  const wind = a.phase === "windup" ? Math.max(0, a.t) : 0;
  const left = a.phase === "windup" ? S.thrust.distance : speed * Math.max(0, a.t);
  const ready = core.counter.pounces.lane(core, e, "thrust", dx, dy,
    Math.min(distanceToWall(e, dx, dy), left), speed, wind, S.thrust.width / 2 + core.player.r);
  if (wind > 1e-8 || !ready || !core.counter.pounces.catchAttack(core, e, "thrust")) return false;
  a.hit = true;
  // 震退可能已经拆掉突进动作和方向盾。留在原地的个体也必须结束这趟突进。
  if (e.action === a) interruptEnemyAction(e);
  a.thrustUntil = core.time + CONTACT_RECHECK_SECONDS;
  return true;
}

function advance(core: GameCore, e: Enemy, a: EnemyAction, dt: number, aura: number): void {
  a.t -= dt;
  if (a.phase === "windup") {
    const stomping = e.elite ? S.stomp : S.heavy;
    if (a.kind === "thrust" && parryThrust(core, e, a)) return;
    if (a.kind === "stomp" && hasCounter(core) && circle(core, a, stomping.radius)) {
      const kind = e.elite ? "stomp" : "heavy";
      if (a.t > 1e-8) core.counter.pounces.offer(core, e, kind, a.t);
      else if (core.counter.pounces.catchAttack(core, e, kind)) {
        // 精英不吃震退。保留原有 0.2 秒收招，贴身时不补同一步身体伤害。
        a.phase = "active";
        a.t = a.max = 0.2;
        e.contactDodgeUntil = Math.max(e.contactDodgeUntil ?? 0, core.time + a.t);
        return;
      }
    }
    if (a.t > 1e-8) return;
    const radius = a.kind === "lob" ? S.lob.radius : a.kind === "stomp" ? stomping.radius :
      a.kind === "collapse" ? S.collapse.radius : a.kind === "sonic" ? S.sonic.radius : e.r;
    emitEnemyVisual(core, e, a.kind, a, radius, a.angle);
    switch (a.kind) {
      case "lob":
        if (circle(core, a, S.lob.radius) && hit(core, e, "lob", aura)) return;
        addHostileHazard(core, { kind: "fire", x: a.x, y: a.y, r: S.lob.groundRadius,
          t: S.lob.groundLife, tickT: S.lob.tick, interval: S.lob.tick,
          dmg: enemySkillDamage(e.dmg, "fireGround", aura, S.lob.tick), slowF: 0, source: e });
        break;
      case "gaze":
        if (enemyLineContains(core.player, a, S.gaze.length, S.gaze.width, core.player.r)) hit(core, e, "gaze", aura, true);
        break;
      case "collapse":
        if (circle(core, a, S.collapse.radius)) hit(core, e, "collapse", aura, true);
        break;
      case "stomp":
        if (circle(core, a, stomping.radius)) hit(core, e, "stomp", aura, false, stomping.knock, a.angle);
        break;
      case "blink":
        e.x = clamp(a.x + Math.cos(a.angle) * S.blink.distance, 20, WORLD.w - 20);
        e.y = clamp(a.y + Math.sin(a.angle) * S.blink.distance, 20, WORLD.h - 20);
        emitEnemyVisual(core, e, "blink", e, 18, a.angle);
        break;
      case "thrust": case "tether": case "sonic": {
        a.phase = "active";
        a.t = a.max = S[a.kind].duration;
        a.tickT = a.kind === "tether" ? S.tether.tick : 0;
        return;
      }
    }
    // Keep the resolved geometry visible briefly; these frames never apply damage again.
    a.phase = "active";
    a.t = a.max = 0.2;
    return;
  }
  if (a.kind === "tether") {
    a.tickT -= dt;
    if (a.tickT <= 1e-8 && a.t >= -1e-8 && a.ticks < S.tether.ticks) {
      a.tickT += S.tether.tick;
      a.ticks++;
      if (enemyLineContains(core.player, a, S.tether.length, S.tether.width, core.player.r)) hit(core, e, "tether", aura);
    }
  } else if (a.kind === "thrust") {
    const remaining = Math.max(0, a.t + dt);
    const dx = Math.cos(a.angle), dy = Math.sin(a.angle);
    const moved = Math.min(distanceToWall(e, dx, dy), S.thrust.distance * Math.min(dt, remaining) / S.thrust.duration);
    const old = { ...a, x: e.x, y: e.y };
    const reach = S.thrust.width / 2 + core.player.r;
    if (a.thrustUntil !== undefined && Math.hypot(core.player.x - e.x, core.player.y - e.y) > reach)
      delete a.thrustUntil;
    moveOnGround(e, dx * moved, dy * moved);
    if (parryThrust(core, e, a)) return;
    if (!a.hit && enemyLineContains(core.player, old, moved, S.thrust.width, core.player.r)) {
      a.hit = true;
      a.thrustUntil = core.time + CONTACT_RECHECK_SECONDS;
      hit(core, e, "thrust", aura);
      // 相位等位移已经脱离扫击，之后重新碰到身体不属于这段连续接触。
      if (Math.hypot(core.player.x - e.x, core.player.y - e.y) > reach) delete a.thrustUntil;
    }
  } else if (a.kind === "sonic") {
    const r0 = S.sonic.radius * Math.max(0, 1 - (a.t + dt) / a.max);
    const r1 = S.sonic.radius * Math.min(1, 1 - a.t / a.max);
    const d = Math.hypot(core.player.x - a.x, core.player.y - a.y);
    if (!a.hit && d + core.player.r >= r0 && d - core.player.r <= r1) {
      a.hit = true;
      if (hit(core, e, "sonic", aura) || e.dead) return;
    }
    for (const ally of core.enemies) {
      if (ally === e || ally.dead || ally.boss) continue;
      const dist = Math.hypot(ally.x - a.x, ally.y - a.y);
      if (dist + ally.r >= r0 && dist - ally.r <= r1) ally.rallyUntil = core.enemyTime + S.sonic.rally;
    }
  }
  if (a.t <= 1e-8) {
    if (a.kind === "thrust" && e.guard) e.guard.downT = S.thrust.guardDown;
    delete e.action;
  }
}

/** 普通岩石兽仅在反击流中使用重击，其余构筑沿用旧追击。 */
export function updateEnemyBehavior(core: GameCore, e: Enemy, target: Point, speed: number, aura: number, dt: number): boolean {
  const behavior = ETYPES[e.type]?.behavior;
  const bruteElite = e.type === "brute" && e.elite;
  const heavy = e.type === "brute" && !e.elite && hasCounter(core) && !core.tutorialMode;
  if (!behavior && !bruteElite && !heavy) return false;
  e.actionCd = Math.max(0, (e.actionCd ?? e.shootCd) - dt);
  e.secondaryCd = Math.max(0, (e.secondaryCd ?? 3) - dt);
  e.blinkCd = Math.max(0, (e.blinkCd ?? 0) - dt);
  const d = Math.hypot(target.x - e.x, target.y - e.y);
  const angle = Math.atan2(target.y - e.y, target.x - e.x);
  const cdMul = isParalyzed(e) ? 1 + ELEMENTAL_MAGE.paralyze.attackSlow : 1;
  if (behavior === "bulwark") {
    e.guard ??= { angle, ...BULWARK_GUARD, downT: 0 };
    e.guard.downT = Math.max(0, e.guard.downT - dt);
    if (!e.action) e.guard.angle = angle;
  }
  if (e.action) {
    if (e.action.phase === "windup" && e.action.kind !== "lob" && e.action.kind !== "collapse" && e.action.kind !== "blink") {
      e.action.x = e.x; e.action.y = e.y;
    }
    // Roots block displacement actions as well as normal walking.
    if ((e.domainRootUntil ?? 0) > core.time && (e.action.kind === "blink" || e.action.kind === "thrust")) interruptEnemyAction(e);
    else advance(core, e, e.action, dt, aura);
    return true;
  }
  let kind: EnemyActionKind | undefined;
  if (bruteElite && d <= S.stomp.range && e.actionCd <= 0) kind = "stomp";
  else if (heavy && d <= S.heavy.range && e.actionCd <= 0) kind = "stomp";
  else if (behavior === "lobber" && d <= S.lob.range && e.actionCd <= 0) kind = "lob";
  else if (behavior === "bulwark" && d <= S.thrust.range && e.actionCd <= 0) kind = "thrust";
  else if (behavior === "tether" && d <= S.tether.range && e.actionCd <= 0) kind = "tether";
  else if (behavior === "drummerElite" && d <= S.sonic.range && e.actionCd <= 0) kind = "sonic";
  else if (behavior === "eyeElite") {
    if (d < S.blink.range && e.blinkCd <= 0 && (e.domainRootUntil ?? 0) <= core.time) kind = "blink";
    else if (d <= S.collapse.range && e.secondaryCd <= 0) kind = "collapse";
    else if (d <= S.gaze.range && e.actionCd <= 0) kind = "gaze";
  }
  if (kind) {
    begin(e, kind, kind === "lob" || kind === "collapse" ? target : e, kind === "blink" ? angle + Math.PI : angle);
    if (kind === "blink") e.blinkCd = S.blink.cooldown * cdMul;
    else if (kind === "collapse") e.secondaryCd = S.collapse.cooldown * cdMul;
    else e.actionCd = (heavy ? S.heavy.cooldown : S[kind].cooldown) * cdMul;
    core.audio.beep(kind === "lob" ? 180 : 420, 0.1, "triangle", 0.03, 80);
  } else {
    if (behavior === "lobber") keepDistance(e, angle, d, speed * dt, 140, 280);
    else if (behavior === "tether") keepDistance(e, angle, d, speed * dt, 120, 220);
    else if (behavior === "eyeElite") keepDistance(e, angle, d, speed * dt, 160, 240);
    else if (behavior === "drummerElite") keepDistance(e, angle, d, speed * dt, 100, 160);
    else chase(core, e, target, angle, speed * dt);
  }
  return true;
}
