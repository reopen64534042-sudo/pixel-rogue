import { WORLD, VIEW, clamp } from "../data/constants";
import { BURROWER, CHARGER_CHARGE, DRUMMER_AURA, ELITE_DRUMMER_AURA, ELITE_NOVA, MONSTER_SKILLS as S } from "../data/enemies";
import { PALETTE_HEX as C } from "../data/palette";
import { isFrozen, isFrostLocked } from "../core/ElementMath";
import { distanceToWall } from "../core/EnemyMovement";
import { FIXED_STEP } from "../core/FixedClock";
import type { GameCore } from "../core/GameCore";
import type { Enemy, EnemyBullet, EnemyVisualKind } from "../core/types";
import type { PixelPainter } from "./PixelPainter";
import { drawImpactFloor } from "./ImpactFloor";
import { dangerTicks, drawMonsterEffect, monsterWarningCircle, monsterWarningLane, type MonsterFxKind } from "./MonsterFxRecipes";

const RELEASE_FX: Readonly<Record<EnemyVisualKind, MonsterFxKind>> = {
  contact: "impact", shot: "muzzle", explosion: "fire", split: "slime", web: "silk", emerge: "emerge",
  charge: "stone", summon: "summon", nova: "frost", lob: "lob-impact", thrust: "crystal", tether: "beam",
  stomp: "stone", gaze: "gaze", collapse: "rift", blink: "rift", sonic: "pulse",
};
function held(e: Enemy, time: number): boolean {
  return isFrozen(e) || isFrostLocked(e) || (e.stunT ?? 0) > 0 || (e.domainStunUntil ?? 0) > time;
}
function visible(core: GameCore, x: number, y: number, radius: number): boolean {
  return x + radius >= core.cam.x - 24 && y + radius >= core.cam.y - 24 && x - radius <= core.cam.x + VIEW.w + 24 && y - radius <= core.cam.y + VIEW.h + 24;
}

/** 角兽起手显示最远行程，冲出后按当前减速、定身剩余时间和墙距更新。 */
function drawChargeLane(core: GameCore, ctx: PixelPainter, e: Enemy, highContrast: boolean): void {
  const dx = e.chargeDx ?? 1, dy = e.chargeDy ?? 0;
  const windup = e.chargeState === "windup";
  const remaining = e.chargeT ?? 0;
  // AI 在每个固定步先推进时钟再检查定身，恰好到期的那一步可以移动。只预测当前已知的定身。
  let mobile = remaining;
  const until = e.domainRootUntil ?? 0;
  if (!windup && until > core.time) {
    for (let t = core.time + FIXED_STEP; t < until && mobile > 0; t += FIXED_STEP) mobile -= FIXED_STEP;
  }
  const travel = windup ? CHARGER_CHARGE.distance :
    Math.max(0, mobile) * CHARGER_CHARGE.speed * (1 - (e.domainSlowF ?? 0));
  const length = Math.min(travel, distanceToWall(e, dx, dy));
  const radius = e.r + core.player.r;
  const progress = windup ? 1 - remaining / CHARGER_CHARGE.windup : 1;
  // 位移被完全封住时仍保留接触范围。
  monsterWarningLane(ctx, { x: e.x, y: e.y, radius, angle: Math.atan2(dy, dx), length, width: radius * 2 },
    progress, C, true, highContrast);
}

/** All monster ground effects share one rendering path; exact warning geometry remains data-owned. */
export function drawEnemySkills(core: GameCore, ctx: PixelPainter, highContrast = false): void {
  for (const h of core.hazards) {
    // Boss has the same recipes through its own preview-compatible view adapter.
    if (h.source?.boss || !visible(core, h.x, h.y, h.r)) continue;
    if (highContrast) dangerTicks(ctx, h.x, h.y, h.r, h.kind === "fire" ? C.fireOrange : C.iceCyan, C, true, 8);
    drawMonsterEffect(ctx, h.kind === "fire" ? "lava" : h.kind === "frost" ? "frost-ground" : "lightning",
      1 - Math.min(1, h.t / 0.5), { ...h, radius: h.r, time: core.time, seed: h.x + h.y }, C);
  }
  for (const e of core.enemies) {
    if (e.dead || e.boss || (!visible(core, e.x, e.y, 300) &&
        !(e.action && visible(core, e.action.x, e.action.y, 300)))) continue;
    const seed = e.seed, time = core.time;
    if (e.guard) {
      drawMonsterEffect(ctx, "guard", e.guard.downT > 0 ? 1 : 0, { ...e, radius: e.r + 5, angle: e.guard.angle, arc: e.guard.arc, seed }, C);
      if (e.guard.downT > 0.5) drawMonsterEffect(ctx, "crystal", (S.thrust.guardDown - e.guard.downT) / 0.3,
        { ...e, radius: 15, angle: e.guard.angle }, C);
    }
    if ((e.type === "drummer" || e.type === "drummer_elite") && !held(e, time)) {
      const aura = e.type === "drummer_elite" ? ELITE_DRUMMER_AURA : DRUMMER_AURA;
      drawMonsterEffect(ctx, "aura", 0, { ...e, radius: aura.radius, seed, time }, C);
      drawMonsterEffect(ctx, "pulse", (time * 1.4 + seed) % 1, { ...e, radius: 14, seed, time }, C);
    }
    if (e.fuse > 0) {
      monsterWarningCircle(ctx, e.x, e.y, 38 + core.player.r, 1 - e.fuse / 0.5, C, 0, undefined, highContrast);
      drawMonsterEffect(ctx, "fire-ground", 0.1, { ...e, radius: 5, time: time * 2, seed }, C);
    }
    if (e.burrowState === "under") drawMonsterEffect(ctx, "burrow", 0, { ...e, radius: 10, seed, time }, C);
    if (e.burrowState === "surface") monsterWarningCircle(ctx, e.x, e.y, e.r + core.player.r,
      1 - (e.burrowT ?? 0) / BURROWER.surface, C, 0, "emerge", highContrast);
    if (e.chargeState === "windup" || e.chargeState === "dash") drawChargeLane(core, ctx, e, highContrast);
    if (e.chargeState === "dash") drawMonsterEffect(ctx, "dash", (time * 5 + seed) % 1,
      { ...e, radius: 28, angle: Math.atan2(e.chargeDy ?? 0, e.chargeDx ?? 1), seed, time }, C);
    if ((e.novaT ?? 0) > 0) monsterWarningCircle(ctx, e.x, e.y, ELITE_NOVA.radius, 1 - (e.novaT ?? 0) / ELITE_NOVA.windup, C, 0, "frost", highContrast);
    const a = e.action;
    if (!a) continue;
    const k = clamp(1 - a.t / a.max, 0, 1), geometry = { ...a, radius: 16, seed, time };
    const windup = a.phase === "windup";
    if (a.kind === "tether" || a.kind === "gaze" || a.kind === "thrust") {
      // enemyLineContains 按玩家中心到线段最近点判定，两个圆端和左右边缘都计入玩家半径。
      const thrust = a.kind === "thrust";
      const pending = windup || (thrust && !a.hit) || (a.kind === "tether" && a.ticks < S.tether.ticks);
      if (pending) {
        const length = a.kind === "thrust"
          ? Math.min(S.thrust.distance * (windup ? 1 : 1 - k), distanceToWall(e, Math.cos(a.angle), Math.sin(a.angle)))
          : S[a.kind].length;
        const origin = thrust ? e : a;
        const radius = S[a.kind].width / 2 + core.player.r;
        const laneCue = a.kind === "thrust" ? undefined : windup ? a.kind : "channel";
        monsterWarningLane(ctx, { x: origin.x, y: origin.y, angle: a.angle, length,
          radius, width: radius * 2, laneCue }, windup ? k : 1, C, true, highContrast);
      }
      if (windup) continue;
    }
    if (windup) {
      if (a.kind === "blink") {
        const x = clamp(a.x + Math.cos(a.angle) * S.blink.distance, 20, WORLD.w - 20);
        const y = clamp(a.y + Math.sin(a.angle) * S.blink.distance, 20, WORLD.h - 20);
        drawMonsterEffect(ctx, "rift", k * 0.7, { x, y, radius: 12, seed, time }, C);
      } else if (a.kind === "lob" || a.kind === "stomp" || a.kind === "collapse" || a.kind === "sonic") {
        const radius = S[a.kind].radius;
        if (a.kind === "stomp" && drawImpactFloor(ctx, "stomp", a, radius, "windup", k)) {
          if (highContrast) dangerTicks(ctx, a.x, a.y, radius, C.fireOrange, C, true, 8);
        } else {
          monsterWarningCircle(ctx, a.x, a.y, radius, k, C, 0, a.kind === "stomp" ? undefined : a.kind, highContrast);
        }
        if (a.kind === "lob") drawMonsterEffect(ctx, "lob-flight", k, { x: e.x, y: e.y, radius: 4, endX: a.x, endY: a.y }, C);
      }
    } else if (a.kind === "tether") drawMonsterEffect(ctx, "beam", 1 - a.tickT / S.tether.tick,
      { ...geometry, length: S.tether.length, width: S.tether.width }, C);
    else if (a.kind === "thrust") drawMonsterEffect(ctx, "crystal", k, { ...geometry, x: e.x, y: e.y, radius: 20 }, C);
    else if (a.kind === "sonic") {
      drawMonsterEffect(ctx, "pulse", k, { ...geometry, radius: S.sonic.radius, tint: a.hit ? undefined : C.danger }, C);
      if (highContrast && !a.hit) dangerTicks(ctx, a.x, a.y, S.sonic.radius * k, C.danger, C, true, 8);
    }
  }
  for (const v of core.enemyVisualEvents) {
    if (v.kind === "tether" || v.kind === "thrust" || v.kind === "sonic" || !visible(core, v.x, v.y, Math.max(v.radius, 300))) continue;
    const k = (core.time - v.at) / v.duration;
    if (k < 0 || k > 1) continue;
    if (v.kind === "stomp" && drawImpactFloor(ctx, "stomp", v, v.radius, "release", core.time - v.at)) continue;
    drawMonsterEffect(ctx, RELEASE_FX[v.kind], k, {
      ...v, radius: v.radius, length: v.kind === "gaze" ? S.gaze.length : undefined,
      width: v.kind === "gaze" ? S.gaze.width : undefined, seed: v.source.seed, time: core.time,
    }, C);
  }
}

/** Visible core matches the existing projectile radius; directional trail is cosmetic. */
export function drawMonsterProjectile(ctx: PixelPainter, b: EnemyBullet, time: number): void {
  drawMonsterEffect(ctx, "projectile", 0, { ...b, radius: b.r, angle: Math.atan2(b.vy, b.vx),
    time, tint: b.reflected ? C.iceCyan : C.danger }, C);
}
