import { PLAYER_ATTACK_PROFILES as PA } from "../data/attackProfiles";
import { BLADE_DAMAGE as D } from "../data/combatBalance";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { bladeDamage, pointSegmentDistance } from "./DamageMath";
import type { GameCore } from "./GameCore";
import type { UltimateSlot } from "./KatanaUltimate";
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
  constructor(readonly slot: UltimateSlot) {}

  remaining: number = cfg.bladeDuration;
  // 首次请求只锁定当时的居合。追击会换冲刺对象，但整套共用一个事件 ID。
  private recallRequest: { iaiId: number | undefined } | null = null;
  get requested() { return this.recallRequest !== null; }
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
    if (this.requested) return;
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

  private finishingIai(core: GameCore) {
    return !!core.warriorIaiRush && core.warriorIaiRush.record.id === this.recallRequest?.iaiId;
  }

  path(core: GameCore, a: Point, b: Point, kind: Line) {
    // 乱刃在起手时就已绑定本轮。居合只接收发出请求时正在进行的那一套。
    if (this.recall || (this.requested && kind !== "thrust" && !this.finishingIai(core))) return;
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
    this.recallRequest ??= { iaiId: core.warriorIaiRush?.record.id };
    // 最后一刺实际留刃后即可回收。负延迟只剩刺痕，不等待它或残刃复斩。
    if (this.finishingIai(core) || core.katanaThrusts.some(t => t.blade === this && t.delay > 0)) return;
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
