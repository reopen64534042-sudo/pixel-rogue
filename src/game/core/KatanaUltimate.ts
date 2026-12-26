import { isKatanaRun } from "../data/katanaRework";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { applyEnemyHpDamage } from "./EnemyDamageApplication";
import { syncBossPhase } from "./BossSystem";
import { BladeField } from "./KatanaBlades";
import type { GameCore } from "./GameCore";
import type { DamageSource, Enemy, Point } from "./types";

export type UltimateSlot = "primary" | "secondary";
type SpeedArt = "神速" | "千刃";

/** 流派占用独立槽位，能量只保留一个余额。收尾完成前槽位仍锁定。 */
export class UltimateCharge {
  energy = 0;
  private unlocked = new Set<UltimateSlot>();
  private running = new Set<UltimateSlot>();
  get cap() { return this.unlocked.size * WB.ultimate.cost; }
  get active() { return this.running.size > 0; }
  unlock(slot: UltimateSlot) {
    if (this.unlocked.has(slot)) return;
    this.unlocked.add(slot);
    this.energy = this.cap;
  }
  gain(amount: number) {
    if (!this.active && this.cap) this.energy = Math.min(this.cap, this.energy + amount);
  }
  start(slot: UltimateSlot) {
    if (!this.unlocked.has(slot) || this.running.has(slot) || this.energy + 1e-8 < WB.ultimate.cost) return false;
    this.energy = Math.max(0, this.energy - WB.ultimate.cost);
    this.running.add(slot);
    return true;
  }
  finish(slot: UltimateSlot) { this.running.delete(slot); }
}

interface LedgerEntry {
  damage: number;
  hits: number;
  lastHit: number;
  frozenAt?: number;
}
export class TimeCut {
  remaining: number = WB.ultimate.speedDuration;
  readonly marks = new Map<Enemy, LedgerEntry>();
  readonly trail: (Point & { born: number; dx: number; dy: number })[] = [];
  private totals = new Map<DamageSource, number>();
  private highest = { amount: 0, source: "melee" as DamageSource };

  record(core: GameCore, enemy: Enemy, amount: number, rawHit: number, source?: DamageSource) {
    const entry = this.marks.get(enemy) ?? { damage: 0, hits: 0, lastHit: 0 };
    const before = Math.max(0, enemy.hp - entry.damage);
    if (amount > 0 && before > 0) {
      entry.hits++;
      entry.lastHit = core.time;
      entry.damage += amount;
      if (entry.damage >= enemy.hp) entry.frozenAt = core.enemyTime;
      this.marks.set(enemy, entry);
      if (source) this.totals.set(source, (this.totals.get(source) ?? 0) + amount);
      if (rawHit > this.highest.amount) this.highest = { amount: rawHit, source: source ?? "melee" };
    }
    return before;
  }

  settle(core: GameCore) {
    for (const [source, damage] of this.totals)
      core.dmgBy[source] = (core.dmgBy[source] ?? 0) + damage;
    if (this.highest.amount > core.runHighestHit.amount) core.runHighestHit = this.highest;
    // 先应用所有已算好防御与最终倍率的命中，再同步首领和死亡。绝不重发攻击。
    for (const [enemy, entry] of this.marks) {
      if (enemy.dead) continue;
      applyEnemyHpDamage(enemy, entry.damage);
      core.addText(enemy.x, enemy.y - enemy.r - 4, Math.round(entry.damage), "#abfaff", true);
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
  art: SpeedArt | null = null;
  slot: UltimateSlot = "primary";
  cut: TimeCut | null = null;
  blades: BladeField | null = null;
  releasedAt = -Infinity;
  releasePoint: Point = { x: 0, y: 0 };
  releaseScars: (Point & { seed: number; r: number; lethal: boolean })[] = [];
  bladeFinish: BladeField | null = null;
  bladeFinishedAt = -Infinity;

  equip(art: SpeedArt, slot: UltimateSlot = "primary") {
    this.art = art;
    this.slot = slot;
    this.charge.unlock(slot);
  }

  frozen(e: Enemy) { return this.cut?.marks.get(e)?.frozenAt !== undefined; }

  cancel() {
    this.cut = this.blades = null;
    this.charge.finish(this.slot);
    this.releasedAt = this.bladeFinishedAt = -Infinity;
    this.releaseScars = [];
    this.bladeFinish = null;
  }

  activate(core: GameCore, slot: UltimateSlot) {
    if (!isKatanaRun(core) || !this.art || slot !== this.slot || core.state !== "play" ||
        core.wavePhase !== "fight" || core.startTalentPending || core.tutorialMode || core.bpMode) return false;
    if (this.blades) {
      this.blades.requestRecall(core);
      return true;
    }
    if (!this.charge.start(slot)) return false;
    if (this.art === "神速") this.cut = new TimeCut();
    else this.blades = new BladeField();
    core.audio.beep(390, 0.18, "triangle", 0.065, 830);
    return true;
  }

  update(core: GameCore, dt: number) {
    if (!this.charge.cap) return;
    if (core.wavePhase === "fight") this.charge.gain(WB.ultimate.passive * dt);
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
        this.charge.finish(this.slot);
      }
    }
    if (this.releaseScars.length && core.time - this.releasedAt > 0.45) this.releaseScars.length = 0;
    if (this.bladeFinish && core.time - this.bladeFinishedAt > 0.32) this.bladeFinish = null;
    if (this.blades && this.blades.update(core, dt)) {
      this.bladeFinish = this.blades;
      this.bladeFinishedAt = core.time;
      this.blades = null;
      this.charge.finish(this.slot);
    }
  }
}
