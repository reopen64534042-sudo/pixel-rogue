import { PLAYER_ATTACK_PROFILES as PA } from "../data/attackProfiles";
import { BLADE_DAMAGE as D } from "../data/combatBalance";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { bladeDamage, pointSegmentDistance } from "./DamageMath";
import type { GameCore } from "./GameCore";
import type { Enemy, Point } from "./types";

const cfg = WB.ultimate;
type Arc = "swing" | "spin" | "gale";
type Line = "rush" | "star" | "thrust";
interface Piece extends Point {
  from: Point;
  born: number;
  angle: number;
  kind: Arc | Line;
  crossed: Set<Enemy>;
}

function cut(core: GameCore, e: Enemy, origin: Point, kind: Parameters<typeof bladeDamage>[1], count = 0) {
  if (e.dead || e.burrowState !== undefined || core.ultimate.frozen(e)) return false;
  const profile = kind === "place" ? PA.bladePlace : kind === "recall" ? PA.bladeRecall : PA.bladeBurst;
  const result = core.hurtEnemy(e, bladeDamage(core.player.damage, kind, count), 0, 0, {
    ...profile, src: "blades", origin,
    noCrit: true, noLifesteal: true, noOnHit: true, noChain: true,
    silent: kind === "place" || kind === "recall", silentSound: true,
  });
  return (result?.effectiveHpLoss ?? 0) > 0;
}

/** 一次千刃独占的路径、刀痕和溅射预算。收刀坐标与命中集合都不跨次继承。 */
export class BladeField {
  remaining: number = cfg.bladeDuration;
  requested = false;
  recall: Point | null = null;
  progress = 0;
  readonly pieces: Piece[] = [];
  readonly bursts: (Point & { born: number })[] = [];
  private counts = new Map<Enemy, number>();
  private splash = new Map<Enemy, number>();

  private place(core: GameCore, kind: Piece["kind"], from: Point, to: Point, angle: number) {
    this.pieces.push({
      kind, x: to.x, y: to.y, angle, from: { x: from.x, y: from.y },
      born: core.time, crossed: new Set(),
    });
  }

  /** 普攻与环斩复用扇区，风刃复用本次牵引名单。每枚只切一次，不按命中人数增殖。 */
  fan(core: GameCore, kind: Arc, angle: number, radius: number, targets: Enemy[]) {
    if (this.recall) return;
    const p = core.player;
    const amount = kind === "swing" ? 1 : 2;
    for (let i = 0; i < amount; i++) {
      const side = i ? 1 : -1;
      const a = angle + (kind === "spin" ? side * Math.PI / 2 : kind === "gale" ? side * 0.78 : 0);
      const outer = { x: p.x + Math.cos(a) * radius, y: p.y + Math.sin(a) * radius };
      const from = kind === "gale" ? outer : p;
      const to = kind === "gale"
        ? { x: p.x + Math.cos(a) * WB.gale.stopDistance, y: p.y + Math.sin(a) * WB.gale.stopDistance } : outer;
      this.place(core, kind, from, to, a);
      for (const e of targets) cut(core, e, from, "place");
    }
  }

  path(core: GameCore, a: Point, b: Point, kind: Line) {
    if (this.recall) return;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const t = kind === "thrust" ? 1 : 0.65;
    this.place(core, kind, a, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, angle);
    const width = kind === "thrust" ? WB.flurry.halfWidth : WB.iai.pathHalfWidth;
    for (const e of core.enemies.slice()) {
      if (pointSegmentDistance(e.x, e.y, a.x, a.y, b.x, b.y) <= e.r + width)
        cut(core, e, a, "place");
    }
  }

  requestRecall(core: GameCore) {
    if (this.recall) return;
    this.requested = true;
    if (core.warriorIaiRush) return;
    this.recall = { x: core.player.x, y: core.player.y };
    core.audio.beep(1180, 0.24, "triangle", 0.055, -880);
  }

  update(core: GameCore, dt: number) {
    if (!this.recall) {
      this.remaining = Math.max(0, this.remaining - dt);
      if (this.remaining <= 1e-8 || this.requested || core.wavePhase !== "fight") this.requestRecall(core);
      if (!this.recall) return false;
    }
    const prev = this.progress;
    this.progress = Math.min(1, prev + dt / cfg.recallDuration);
    const targets = core.enemies.slice();
    for (const blade of this.pieces) {
      const dx = this.recall.x - blade.x, dy = this.recall.y - blade.y;
      const from = { x: blade.x + dx * prev, y: blade.y + dy * prev };
      const x = blade.x + dx * this.progress, y = blade.y + dy * this.progress;
      for (const e of targets) {
        if (e.dead || blade.crossed.has(e) ||
            pointSegmentDistance(e.x, e.y, from.x, from.y, x, y) > e.r + cfg.bladeWidth) continue;
        const count = (this.counts.get(e) ?? 0) + 1;
        if (!cut(core, e, from, "recall", count)) continue;
        blade.crossed.add(e);
        this.counts.set(e, count);
        if (count % D.burstEvery === 0) this.burst(core, e, targets);
      }
    }
    return this.progress >= 1;
  }

  private burst(core: GameCore, center: Enemy, targets: Enemy[]) {
    const origin = { x: center.x, y: center.y };
    this.bursts.push({ ...origin, born: core.time });
    cut(core, center, origin, "burst");
    for (const other of targets) {
      if (other === center || other.dead || Math.hypot(other.x - origin.x, other.y - origin.y) > cfg.burstRadius) continue;
      const used = this.splash.get(other) ?? 0;
      if (used < D.splashLimit && cut(core, other, origin, "splash")) this.splash.set(other, used + 1);
    }
  }
}
