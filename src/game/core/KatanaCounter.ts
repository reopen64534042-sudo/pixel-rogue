import { COUNTER as C, counterRank } from "../data/katanaCounter";
import { CHARGER_CHARGE } from "../data/enemies";
import { KNOCK_DAMP } from "../data/knockback";
import { hasCounter } from "../data/katanaRework";
import { canTargetEnemy } from "./EnemyDamageApplication";
import { isFrostLocked, isFrozen } from "./ElementMath";
import { interruptEnemyAction } from "./EnemyBehaviors";
import { CounterPounces } from "./CounterPounce";
import { firstCut, followCut, gather, settleCut, travel, type Cut, type Follow } from "./CounterCut";
import type { CounterRank } from "./DamageMath";
import type { GameCore } from "./GameCore";
import type { Enemy, Point } from "./types";

export class KatanaCounter {
  readonly pounces = new CounterPounces();
  readonly cuts: Cut[] = [];
  readonly paths: Follow[] = [];
  private opening?: Cut;
  private lockUntil = 0;
  private guardAt = -Infinity;
  private guardDown = false;
  private rush?: Follow;
  private landedAt = -Infinity;
  stop = 0;
  changedAt = -Infinity;
  previous: CounterRank;
  last?: Cut;
  weight = 0;
  hurt?: { at: number; side: number; block: boolean };
  slash?: Point & { at: number; angle: number; index: number };

  constructor(public tenths = 0, public rank: CounterRank = 0) { this.previous = rank; }

  get points() { return this.tenths / 10; }
  get guarding() { return this.guardDown && !this.pounces.armed; }
  replyReady(c: GameCore) {
    return this.guarding && c.combatStep - this.guardAt <= C.guardSteps;
  }
  get moving() { return !!this.rush; }
  inStep(c: GameCore) { return this.moving || this.landedAt === c.combatStep; }
  busy(c: GameCore) { return this.guardDown || this.pounces.armed || c.combatStep < this.lockUntil; }
  remaining(c: GameCore) {
    return this.opening ? Math.max(0, C.followSteps - (c.combatStep - this.opening.at)) : 0;
  }
  // 输入在窗口清理前结算，最后一个固定步仍可见切。
  followWindow(c: GameCore) {
    return !!this.opening && c.combatStep - this.opening.at <= C.followSteps && c.combatActive && !c.bpMode;
  }
  canFollow(c: GameCore) {
    return this.followWindow(c) && !c.dashProtected && c.player.dashCharges > 0;
  }

  private add(c: GameCore, delta: number) {
    this.tenths = Math.max(0, Math.min(200, this.tenths + delta));
    const next = counterRank(this.tenths, this.rank);
    if (next === this.rank) return;
    this.previous = this.rank;
    this.rank = next;
    this.changedAt = c.combatStep;
  }

  swing(c: GameCore, angle: number) {
    if (!hasCounter(c)) return;
    const last = this.slash;
    const index = last && c.combatStep - last.at <= 31 ? (last.index + 1) % 3 : 0;
    this.slash = { x: c.player.x, y: c.player.y, angle, at: c.combatStep, index };
  }

  damaged(c: GameCore, block: boolean, source?: Enemy) {
    if (!hasCounter(c) || !c.combatActive) return;
    this.hurt = { at: c.combatStep, side: Math.sign((source?.x ?? c.player.x) - c.player.x) || 1, block };
    if (block) this.guardAt = c.combatStep;
    if (block) c.audio.playSfx("katana.guard");
    this.add(c, block ? 2 : -5);
  }

  cancelGuard() {
    this.guardDown = false;
    this.guardAt = -Infinity;
    this.pounces.cancel();
  }

  press(c: GameCore) {
    if (!hasCounter(c) || !this.canParry(c) || this.guardDown || this.pounces.armed) return;
    this.guardDown = true;
    this.guardAt = -Infinity;
    this.pounces.press(c);
  }

  release(c: GameCore) {
    // 短按在预警时即锁定，松键不撤回等待中的那次扑击。
    const reply = this.replyReady(c);
    this.guardDown = false;
    this.guardAt = -Infinity;
    if (!reply || !c.combatActive || c.dashProtected || c.combatStep < this.lockUntil) return;
    const cut = firstCut(c, this.rank, 0);
    this.cuts.push(cut);
    this.lockUntil = c.combatStep + 6;
    c.audio.playSfx("katana.cut");
    this.repel(c, false);
    settleCut(c, cut);
  }

  private repel(c: GameCore, parry: boolean) {
    for (const e of c.enemies) {
      if (!canTargetEnemy(c, e) || e.boss || e.elite || e.noKnock || isFrozen(e) || isFrostLocked(e)) continue;
      const x = e.x - c.player.x, y = e.y - c.player.y, d = Math.hypot(x, y);
      if (d > (parry ? C.radius : C.replyRadius)) continue;
      this.pounces.interrupt(c, e);
      if (e.action) interruptEnemyAction(e);
      // 圈内的第二只角兽也收招，避免震退结束后没有预警就继续旧冲锋。
      if (e.chargeState === "windup" || e.chargeState === "dash") {
        e.chargeState = undefined;
        e.chargeT = 0;
        e.chargeCd = CHARGER_CHARGE.cooldown;
        e.chargeHit = true;
      }
      const v = (parry ? 34 : 38) * KNOCK_DAMP;
      e.kx = d ? x/d*v : v;
      e.ky = d ? y/d*v : 0;
      e.stunT = Math.max(e.stunT ?? 0, parry ? 0.5 : 0.12);
    }
  }

  canParry(c: GameCore) {
    return c.combatActive && !c.dashProtected && c.combatStep >= this.lockUntil;
  }

  parry(c: GameCore, source: Enemy) {
    const chain = this.last && c.combatStep - this.last.at < 42 ? Math.min(3, this.last.chain + 1) : 1;
    const cut = firstCut(c, this.rank, chain, source);
    source.flash = Math.max(source.flash, .08);
    this.last = this.opening = cut;
    this.cuts.push(cut);
    this.lockUntil = c.combatStep + 12;
    this.cancelGuard();
    this.hurt = this.slash = undefined;
    this.weight = source.r <= 3 ? 0 : source.r <= 4 ? 1 : 2;
    this.stop = (1 + this.weight) * 0.04;
    c.audio.playSfx(this.weight === 0 ? "katana.40" : this.weight === 1 ? "katana.80" : "katana.120");
    this.add(c, 10);
    this.repel(c, true);
    settleCut(c, cut);
  }

  follow(c: GameCore) {
    if (!this.opening || !this.canFollow(c)) return;
    const path = followCut(c, this.opening);
    if (!path) return;
    this.opening = undefined;
    this.cancelGuard();
    this.paths.push(path);
    this.cuts.push(path);
    this.rush = path;
    // 起步必须有一格，消费与返还同一步抵消，不改其他格正在进行的回充。
    this.add(c, 10);
  }

  walk(c: GameCore) {
    if (!this.rush) return;
    travel(c, this.rush);
    if (this.rush.landed) {
      this.landedAt = c.combatStep;
      this.rush = undefined;
    }
  }

  pulling(e: Enemy) {
    for (const f of this.paths) if (!f.settled && f.targets.has(e)) return true;
    return false;
  }

  update(c: GameCore) {
    if (!hasCounter(c) || !c.combatActive) return;
    this.pounces.afterMove(c);
    for (const f of this.paths) if (!f.settled) gather(c, f);
    for (const cut of this.cuts) {
      if (cut.settled) continue;
      if (cut.kind === "follow" && c.combatStep === cut.hitAt) c.audio.playSfx("katana.counter");
      settleCut(c, cut);
    }
    if (this.opening && !this.remaining(c)) this.opening = undefined;
    while (this.cuts.length && c.combatStep - this.cuts[0].at > 315) this.cuts.shift();
    while (this.paths.length && c.combatStep - this.paths[0].at > 315) this.paths.shift();
  }
}
