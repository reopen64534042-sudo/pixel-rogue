import type { Enemy } from "./types";
import type { GameCore } from "./GameCore";
import { COUNTER as C } from "../data/katanaCounter";
import { hasCounter } from "../data/katanaRework";
import { canHitEnemy } from "./EnemyDamageApplication";
import { isFrozen, isFrostLocked } from "./ElementMath";

type Attack = "pounce" | "charge" | "emerge" | "thrust" | "heavy" | "stomp" | "bossCharge" | "bossStomp";

interface Signal {
  kind: Attack;
  step: number;
  eta: number;
  armed: boolean;
  covered: number;
}

/** 攻击方只在仍有威胁时逐步续报，实际碰撞/出招时才消费预按。 */
export class CounterWindows {
  private readonly signals = new Map<Enemy, Signal>();
  threat?: Enemy;

  lit(e: Enemy) { return this.signals.has(e); }
  protected secondsToCatch(e: Enemy) { return this.signals.get(e)?.eta; }
  /** 已经接住前摇时，本体不抢在招式之前补一次普通接触。只保护相同来源。 */
  bracedAgainst(e: Enemy) {
    const signal = this.signals.get(e);
    return signal?.armed && (e.action?.phase === "windup" || e.chargeState === "windup");
  }

  get armed() {
    for (const signal of this.signals.values()) if (signal.armed) return true;
    return false;
  }

  cancel() {
    for (const signal of this.signals.values()) signal.armed = false;
  }

  protected forget(e: Enemy) {
    this.signals.delete(e);
    if (this.threat === e) this.threat = undefined;
  }

  private eligible(c: GameCore, e: Enemy) {
    // 掘地虫破土前只能预按，仍然不能被普攻锁定。首领免击退不等于招式不可接。
    return c.combatActive && !c.tutorialMode && hasCounter(c) && canHitEnemy(c, e) &&
      !(e.stunT && e.stunT > 0) && !isFrozen(e) && !isFrostLocked(e) &&
      (e.domainStunUntil ?? 0) <= c.time;
  }

  offer(c: GameCore, e: Enemy, kind: Attack, eta: number) {
    if (!Number.isFinite(eta) || eta > C.warning + 1e-8 || !this.eligible(c,e)) return;
    const signal = this.signals.get(e);
    if (signal?.kind === kind) {
      signal.step = c.combatStep;
      signal.eta = eta;
    } else {
      this.signals.set(e, { kind, step: c.combatStep, eta, armed: false, covered: -1 });
      c.audio.playSfx("katana.cue");
    }
  }

  /** 先按攻击自身半径排除擦身而过的路线，再算进入振刀圈的时点。 */
  lane(c: GameCore, e: Enemy, kind: "charge" | "thrust", dx: number, dy: number,
    remaining: number, speed: number, wind: number, hitRadius: number): boolean {
    if (!hasCounter(c) || speed <= 0) return false;
    const x = c.player.x - e.x, y = c.player.y - e.y;
    const along = x*dx + y*dy, side = x*dy - y*dx;
    const nearest = Math.max(0, Math.min(along, remaining));
    if (Math.hypot(x-nearest*dx, y-nearest*dy) > hitRadius) return false;
    const edge = Math.sqrt(Math.max(0, C.radius*C.radius - side*side));
    this.offer(c, e, kind, wind + Math.max(0, along-edge)/speed);
    return Math.hypot(x,y) <= C.radius;
  }

  protected arm() {
    for (const signal of this.signals.values()) signal.armed = true;
  }

  catchAttack(c: GameCore, e: Enemy, kind: Attack): boolean {
    const signal = this.signals.get(e);
    if (!signal || signal.kind !== kind || !this.eligible(c,e) || c.dashProtected) return false;
    if (signal.covered === c.combatStep) {
      this.forget(e);
      e.flash = Math.max(e.flash, .08);
      return true;
    }
    if (!signal.armed) return false;
    // 同一步接住已预按的多次攻击只给一次资源、一次反击。晚来的攻击须重新按。
    if (!c.counter.canParry(c)) return false;
    for (const other of this.signals.values()) if (other.armed) other.covered = c.combatStep;
    this.forget(e);
    c.counter.parry(c,e);
    return true;
  }

  protected refresh(c: GameCore) {
    this.threat = undefined;
    let best = Infinity;
    for (const [e, signal] of this.signals) {
      if (signal.step !== c.combatStep || !this.eligible(c,e)) {
        this.forget(e);
        continue;
      }
      if (signal.eta < best) { this.threat = e; best = signal.eta; }
    }
  }
}
