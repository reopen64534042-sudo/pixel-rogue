import { CounterWindows } from "./CounterWindows";
import { COUNTER as C } from "../data/katanaCounter";
import { hasCounter } from "../data/katanaRework";
import { isFrostLocked, isFrozen } from "./ElementMath";
import { canTargetEnemy } from "./EnemyDamageApplication";
import { moveOnGround } from "./EnemyMovement";
import { FIXED_STEP } from "./FixedClock";
import type { GameCore } from "./GameCore";
import type { Enemy } from "./types";

interface Pounce {
  at: number;
  dx: number;
  dy: number;
  left: number;
  lit: boolean;
  passed: boolean;
}
interface Variant {
  ready: number;
  attack?: Pounce;
}

const config = (e: Enemy) => e.type === "bat" ? C.bat : C.ground;
const available = (c: GameCore, e: Enemy) => canTargetEnemy(c, e) && !isFrozen(e) &&
  !isFrostLocked(e) && !(e.stunT && e.stunT > 0) && (e.domainStunUntil ?? 0) <= c.time;

/** 只替换本流派少数追击怪的走位。仍由 EnemySystem 做接触、闪避与扣血。 */
export class CounterPounces extends CounterWindows {
  private readonly variants = new Map<Enemy, Variant>();
  private count = 0;
  private slot = 0;

  register(c: GameCore, e: Enemy) {
    if (!hasCounter(c) || c.tutorialMode || e.elite || e.boss || e.noKnock ||
        (e.type !== "slime" && e.type !== "bat" && e.type !== "splitter")) return;
    // 每十个可扑击出生名额取一个，借用生成种子，不扰动战斗随机序列。
    const i = this.count++ % 10;
    if (!i) this.slot = Math.floor(Math.abs(e.seed * 997) % 10);
    if (i === this.slot) this.variants.set(e, { ready: 0 });
  }

  wind(c: GameCore, e: Enemy) {
    const q = this.variants.get(e)?.attack;
    if (q && !q.passed) return q.at - c.combatStep;
    const eta = this.secondsToCatch(e);
    return eta === undefined ? undefined : Math.ceil(eta / FIXED_STEP);
  }

  interrupt(c: GameCore, e: Enemy) {
    this.forget(e);
    const m = this.variants.get(e);
    if (!m?.attack) return;
    m.attack = undefined;
    m.ready = c.combatStep + 60;
  }

  press(c: GameCore) {
    this.arm();
    this.afterMove(c);
  }

  private tryParry(c: GameCore, e: Enemy) {
    if (this.lit(e) && Math.hypot(c.player.x-e.x, c.player.y-e.y) <= C.radius)
      this.catchAttack(c,e,"pounce");
  }

  /** 玩家主动迎上扑击时也检查入圈，不等待敌人的下一次位移。 */
  afterMove(c: GameCore) {
    if (!this.armed) return;
    for (const e of this.variants.keys()) this.tryParry(c, e);
  }

  advance(c: GameCore, e: Enemy) {
    const m = this.variants.get(e);
    if (!m || !c.combatActive || e.noKnock) return false;
    const cfg = config(e), now = c.combatStep, step = cfg.speed * FIXED_STEP;
    const target = c.hostileTarget, dx = target.x - e.x, dy = target.y - e.y, d = Math.hypot(dx, dy);
    if (!m.attack) {
      if (now < m.ready || d > cfg.reach || d < e.r + c.player.r + 4) return false;
      m.attack = { at: now + cfg.wind, dx: dx/d, dy: dy/d,
        left: Math.ceil((cfg.reach + 24) / step), lit: false, passed: false };
    }
    const q = m.attack;
    if (now < q.at - cfg.lock && d > 0) { q.dx = dx/d; q.dy = dy/d; }
    if (now >= q.at) {
      moveOnGround(e, q.dx * step, q.dy * step);
      q.left--;
      this.tryParry(c, e);
    }
    return true;
  }

  finish(c: GameCore) {
    for (const [e, m] of this.variants) {
      const q = m.attack;
      if (!available(c, e)) {
        this.interrupt(c, e);
        if (e.dead) this.variants.delete(e);
        continue;
      }
      if (!q) continue;
      const x = c.player.x - e.x, y = c.player.y - e.y, d = Math.hypot(x, y);
      const cfg = config(e);
      if (d < c.player.r + e.r || !q.left) {
        this.interrupt(c, e);
        e.stunT = cfg.recover * FIXED_STEP;
        continue;
      }
      const wait = Math.max(0, q.at - c.combatStep);
      if (wait > C.cueSteps || q.passed) continue;
      const along = x*q.dx + y*q.dy, step = cfg.speed * FIXED_STEP;
      const nearest = Math.max(0, Math.min(along, q.left * step));
      const reach = Math.hypot(x - nearest*q.dx, y - nearest*q.dy) <= C.radius;
      if (along <= 0 && (!reach || !q.lit)) {
        q.passed = true;
        this.forget(e);
        continue;
      }
      if (!q.lit && !reach) continue;
      q.lit = true;
      const side = x*q.dy - y*q.dx;
      const entry = Math.max(0, along - Math.sqrt(Math.max(0, C.radius ** 2 - side ** 2)));
      const score = d <= C.radius ? d - C.radius : reach ? wait + entry/step : Infinity;
      // 道场已锁定的扑击保留黄光，不因一次横移撤销预按。
      this.offer(c,e,"pounce", Number.isFinite(score) ? Math.min(C.warning,score*FIXED_STEP) : C.warning);
    }
    this.refresh(c);
  }
}
