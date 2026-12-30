import { isShadowPrimary, isKatanaRun, isShadowArt, KATANA_BRANCHING_ENABLED, SHADOW_ENABLED, type KatanaArt } from "../data/katanaRework";
import { ShadowUltimate } from "./ShadowUltimate";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { applyEnemyHpDamage } from "./EnemyDamageApplication";
import { accumulateDamage, effectiveEnemyDamage, reachesDamageThreshold } from "./DamageMath";
import { syncBossPhase } from "./BossSystem";
import { canFinishArt, fighting } from "./CombatInput";
import { BladeField } from "./KatanaBlades";
import type { GameCore } from "./GameCore";
import type { DamageSource, Enemy, Point } from "./types";

export type UltimateSlot = "primary" | "secondary";

function slotForArt(art: KatanaArt, picks: readonly string[]): UltimateSlot {
  return isShadowArt(art) === isShadowPrimary(picks) ? "primary" : "secondary";
}

/** 流派占用独立槽位，能量只保留一个余额。收尾完成前槽位仍锁定。 */
export class UltimateCharge {
  energy = 0;
  private unlocked = new Set<UltimateSlot>();
  private running = new Set<UltimateSlot>();
  get cap() { return this.unlocked.size * WB.ultimate.cost; }
  get active() { return this.running.size > 0; }
  get canPay() { return this.energy + 1e-8 >= WB.ultimate.cost; }
  isRunning(slot: UltimateSlot) { return this.running.has(slot); }
  canStart(slot: UltimateSlot) { return this.unlocked.has(slot) && !this.isRunning(slot) && this.canPay; }
  unlock(slot: UltimateSlot) {
    if (this.unlocked.has(slot)) return;
    this.unlocked.add(slot);
    this.energy = this.cap;
  }
  gain(amount: number) {
    if (!this.active && this.cap) this.energy = Math.min(this.cap, this.energy + amount);
  }
  start(slot: UltimateSlot) {
    if (!this.canStart(slot)) return false;
    this.energy = Math.max(0, this.energy - WB.ultimate.cost);
    this.running.add(slot);
    return true;
  }
  finish(slot: UltimateSlot) { this.running.delete(slot); }
  cancel() { this.running.clear(); }
}

interface LedgerEntry {
  damage: number;
  error?: number;
  pending: { source: DamageSource; settled: number; limit: number }[];
  hits: number;
  lastHit: number;
  frozenAt?: number;
}
export class TimeCut {
  constructor(readonly slot: UltimateSlot) {}

  remaining: number = WB.ultimate.speedDuration;
  readonly marks = new Map<Enemy, LedgerEntry>();
  readonly trail: (Point & { born: number; dx: number; dy: number })[] = [];
  private closed = false;

  record(core: GameCore, enemy: Enemy, amount: number, source: DamageSource) {
    if (this.closed || enemy.dead) return 0;
    const entry: LedgerEntry = this.marks.get(enemy) ?? { damage: 0, hits: 0, lastHit: 0, pending: [] };
    if (entry.frozenAt !== undefined) return 0;
    const before = Math.max(0, enemy.hp - entry.damage);
    if (amount > 0 && before > 0) {
      entry.hits++;
      entry.lastHit = core.time;
      const change = accumulateDamage(entry.damage, amount, entry.error);
      entry.damage = change.value;
      entry.error = change.error;
      entry.pending.push({ source, settled: amount, limit: effectiveEnemyDamage(before, amount) });
      if (reachesDamageThreshold(entry.damage, enemy.hp)) entry.frozenAt = core.enemyTime;
      this.marks.set(enemy, entry);
    }
    return before;
  }

  cancel() {
    this.closed = true;
    this.marks.clear();
  }

  settle(core: GameCore) {
    if (this.closed) return;
    this.closed = true;
    // 先应用所有已算好防御与最终倍率的命中，再同步首领和死亡。绝不重发攻击。
    for (const [enemy, entry] of this.marks) {
      // 非致死暂记期间可能已自爆。按原顺序兑现每击，不能多扣或把溢出转给另一来源。
      if (enemy.dead || enemy.hp <= 0) continue;
      let applied = 0, error = 0;
      for (const hit of entry.pending) {
        const effective = effectiveEnemyDamage(enemy.hp - applied, hit.limit);
        core.recordDamage(hit.source, hit.settled, effective);
        const change = accumulateDamage(applied, effective, error);
        applied = change.value;
        error = change.error;
      }
      applyEnemyHpDamage(enemy, applied);
      core.addText(enemy.x, enemy.y - enemy.r - 4, Math.max(1, Math.round(entry.damage)), "#abfaff", true);
      enemy.flash = 0.1;
    }
    for (const enemy of this.marks.keys()) {
      if (enemy.dead) continue;
      if (enemy.hp <= 0) core.killEnemy(enemy, false, true);
      else syncBossPhase(core, enemy);
    }
    core.shake = 0;
    core.audio.beep(1250, 0.16, "triangle", 0.07, -970);
  }
}

export class KatanaUltimate {
  readonly charge = new UltimateCharge();
  private readonly arts: Record<UltimateSlot, KatanaArt | null> = { primary: null, secondary: null };
  get art() { return this.arts.primary; }
  get secondaryArt() { return this.arts.secondary; }
  shadow: ShadowUltimate | null = null;
  get returning() { return this.shadow?.returning ?? false; }
  cut: TimeCut | null = null;
  blades: BladeField | null = null;
  releasedAt = -Infinity;
  releasePoint: Point = { x: 0, y: 0 };
  releaseScars: (Point & { seed: number; r: number; lethal: boolean })[] = [];
  bladeFinish: BladeField | null = null;
  bladeFinishedAt = -Infinity;

  equipLearned(art: KatanaArt, picks: readonly string[]) {
    // F2 更换主终极时会把它移到已学列表末尾，不能按两张终极的先后分槽。
    this.equip(art, slotForArt(art, picks));
  }

  equip(art: KatanaArt, slot: UltimateSlot = "primary") {
    if (this.arts[slot] === art || this.charge.isRunning(slot)) return;
    if (this.shadow?.slot === slot) this.clearShadow();
    this.arts[slot] = art;
    this.charge.unlock(slot);
  }

  /** 展示只读取本槽的动作。残影结束后仍会绘制余光，但不能再占用计时或按键。 */
  slotState(slot: UltimateSlot) {
    const active = this.charge.isRunning(slot);
    return {
      art: this.arts[slot], active, ready: this.charge.canStart(slot),
      cut: this.cut?.slot === slot ? this.cut : null,
      blades: this.blades?.slot === slot ? this.blades : null,
      shadow: active && this.shadow?.slot === slot ? this.shadow : null,
    };
  }

  frozen(e: Enemy) { return this.cut?.marks.get(e)?.frozenAt !== undefined; }

  clearShadow() {
    if (!this.shadow) return;
    this.charge.finish(this.shadow.slot);
    this.shadow = null;
  }

  cancel() {
    this.shadow = null;
    this.cut?.cancel();
    this.cut = this.blades = null;
    this.charge.cancel();
    this.releasedAt = this.bladeFinishedAt = -Infinity;
    this.releaseScars = [];
    this.bladeFinish = null;
  }

  private availableArt(core: GameCore, slot: UltimateSlot) {
    const art = this.arts[slot];
    if (!art || !isKatanaRun(core) || slotForArt(art, core.player.picks) !== slot) return false;
    if (slot === "secondary" && (!KATANA_BRANCHING_ENABLED || !this.art || core.tutorialMode ||
        (core.katanaRoute !== "branch" && core.devKatanaUltimate !== this))) return false;
    const shadowArt = isShadowArt(art);
    if ((core.tutorialMode && !shadowArt) || (shadowArt && !SHADOW_ENABLED)) return false;

    return art;
  }

  /** 收招不要求余量，只能作用于已发动且允许主动结束的本槽。 */
  finish(core: GameCore, slot: UltimateSlot) {
    if (!canFinishArt(core) || !this.availableArt(core, slot) || !this.charge.isRunning(slot)) return false;
    if (this.shadow?.slot === slot && this.shadow.waiting) return this.shadow.requestReturn(core);
    if (this.blades?.slot !== slot || this.blades.requested) return false;
    this.blades.requestRecall(core);
    return true;
  }

  activate(core: GameCore, slot: UltimateSlot) {
    if (!fighting(core)) return false;
    const art = this.availableArt(core, slot);
    if (!art) return false;
    const shadowArt = isShadowArt(art);
    if (!this.charge.start(slot)) return false;
    if (shadowArt) {
      this.shadow = new ShadowUltimate(core, art, slot);
      if (core.tutorialMode) core.tutorialStepReady = false;
    } else if (art === "神速") this.cut = new TimeCut(slot);
    else this.blades = new BladeField(slot);
    core.audio.beep(390, 0.18, "triangle", 0.065, 830);
    return true;
  }

  update(core: GameCore, dt: number) {
    if (!this.charge.cap) return;
    if (core.combatActive) this.charge.gain(WB.ultimate.passive * dt);
    if (this.shadow) {
      if (this.shadow.step === this.shadow.finish) this.charge.finish(this.shadow.slot);
      if (this.shadow.expired || core.wavePhase !== "fight") this.clearShadow();
    }
    const cut = this.cut;
    if (cut) {
      const p = core.player;
      if (core.time - (cut.trail.at(-1)?.born ?? -Infinity) >= 0.03) {
        cut.trail.push({ x: p.x, y: p.y, dx: p.dx, dy: p.dy, born: core.time });
        if (cut.trail.length > 7) cut.trail.shift();
      }
      cut.remaining -= dt;
      if (cut.remaining <= 1e-8 || core.wavePhase !== "fight") {
        this.cut = null;
        this.releasePoint = { x: p.x, y: p.y };
        this.releaseScars = Array.from(cut.marks, ([e, hit]) => ({
          x: e.x, y: e.y, r: e.r, seed: e.seed, lethal: hit.frozenAt !== undefined,
        }));
        cut.settle(core);
        this.releasedAt = core.time;
        this.charge.finish(cut.slot);
      }
    }
    if (this.releaseScars.length && core.time - this.releasedAt > 0.45) this.releaseScars.length = 0;
    if (this.bladeFinish && core.time - this.bladeFinishedAt > 0.32) this.bladeFinish = null;
    const blades = this.blades;
    if (blades && blades.update(core, dt)) {
      this.bladeFinish = blades;
      this.bladeFinishedAt = core.time;
      this.blades = null;
      this.charge.finish(blades.slot);
    }
  }
}
