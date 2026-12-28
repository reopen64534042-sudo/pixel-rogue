import { PLAYER_ATTACK_PROFILES as PA } from "../data/attackProfiles";
import { clamp, WORLD } from "../data/constants";
import { SHADOW_SWAP, SHADOW_WEAVE, type ShadowArt } from "../data/katanaRework";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { bossInvulnerable } from "./BossSystem";
import { getPlayerCombatStats } from "./CombatStats";
import { pointSegmentDistance, shadowArtDamage } from "./DamageMath";
import type { GameCore } from "./GameCore";
import type { UltimateSlot } from "./KatanaUltimate";
import type { CombatStatsSnapshot, Enemy, Point } from "./types";

const { weave, swap, artFade } = WB.shadow;
const profiles = { weave: PA.shadowWeave, path: PA.shadowSwapPath, ring: PA.shadowSwapRing };
type Part = keyof typeof profiles;
const position = (p: Point): Point => ({ x: p.x, y: p.y });
const delta = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const heading = (a: Point, b: Point, fallback: number) => delta(a, b) > .001 ? Math.atan2(b.y - a.y, b.x - a.x) : fallback;
const toward = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const ease = (u: number) => u * u * (3 - 2 * u);

interface BladeRun {
  readonly angle: number;
  readonly track: Point[];
  readonly touched: Set<Enemy>;
}
export interface WeaveRun extends BladeRun {
  readonly from: Point;
  readonly extra: number;
}
export interface SwapRun extends BladeRun {
  readonly body: boolean;
  readonly start: number;
  readonly from: Point;
}
export interface ShadowImpact extends Point {
  readonly step: number;
  readonly part: Part;
  readonly side: number;
  readonly angle: number;
  readonly double: boolean;
}

function launchPoint(p: Point, dir: number, side: number): Point {
  const x = Math.cos(dir), y = Math.sin(dir);
  return {
    x: clamp(p.x - x * weave.rear - y * side * weave.flank, 24, WORLD.w - 24),
    y: clamp(p.y - y * weave.rear + x * side * weave.flank, 24, WORLD.h - 24),
  };
}

/** 一次开招的固定步状态。影织两条路径各有独立命中表，换影两种结局共用同一段判定。 */
export class ShadowUltimate {
  readonly origin: Point;
  readonly dir: number;
  readonly anchors: readonly Point[];
  readonly impacts: ShadowImpact[] = [];
  readonly stats: CombatStatsSnapshot;
  readonly attack: number;
  step = 0;
  finish: number;
  round: { readonly mark: Point; readonly runs: WeaveRun[] } | null = null;
  motion: SwapRun | null = null;

  constructor(core: GameCore, readonly art: ShadowArt, readonly slot: UltimateSlot) {
    const p = core.player;
    this.origin = position(p);
    this.dir = Math.atan2(p.dy, p.dx);
    this.anchors = art === SHADOW_WEAVE ? [-1, 1].map(side => launchPoint(p, this.dir, side)) : [];
    this.attack = p.damage;
    this.stats = getPlayerCombatStats(p);
    this.finish = art === SHADOW_WEAVE ? weave.rounds * weave.period : swap.wait + swap.draw + swap.travel;
  }

  get active() { return this.step < this.finish; }
  get expired() { return this.step >= this.finish + artFade; }
  get returning() { return !!this.motion?.body && this.step <= this.finish; }
  get waiting() { return this.art === SHADOW_SWAP && this.motion === null; }
  get phaseStep() { return this.step % weave.period; }
  get remainingSteps() { return Math.max(0, (this.waiting ? swap.wait : this.finish) - this.step); }

  /** 回身不限制距离。键盘和触控都在下一个固定步前采样，最后一步合法二按优先于留守。 */
  returnBlock(core: GameCore): string {
    if (!this.waiting) return "已出刀";
    if (this.step + 1 < swap.open) return "落刀中";
    if (core.inIaiStep || core.warriorLeapState || core.player.dashT > 0) return "冲刺中";
    return "";
  }

  requestReturn(core: GameCore): boolean {
    if (this.returnBlock(core)) return false;
    const from = position(core.player);
    this.motion = { body: true, start: this.step, from, angle: heading(from, this.origin, this.dir), track: [from], touched: new Set() };
    this.finish = this.step + swap.travel;
    core.playerKnockT = core.playerKnockVx = core.playerKnockVy = 0;
    core.audio.beep(490, .11, "triangle", .05, 390);
    return true;
  }

  /** 每个模拟步只推进一次，先处理独占位移，随后在机关更新后按真实坐标结算。 */
  beginStep(core: GameCore) {
    this.step++;
    const run = this.motion;
    if (!run || !this.returning) return;
    const p = core.player, t = (this.step - run.start) / swap.travel;
    const at = t >= 1 ? this.origin : toward(run.from, this.origin, ease(t));
    p.x = at.x; p.y = at.y;
    // 远距离回身单步也可能越过足迹断线阈值。只认可本步的落点，保留后续传送检测。
    if (core.katanaFootprints.size) core.katanaFootprints.expectPosition(p);
    p.dx = Math.cos(run.angle); p.dy = Math.sin(run.angle);
  }

  resolve(core: GameCore) {
    if (this.step > this.finish || core.wavePhase !== "fight") return;
    if (this.art === SHADOW_WEAVE) this.weaveStep(core);
    else this.swapStep(core);
    if (this.step === this.finish && core.tutorialMode) core.tutorialStepReady = true;
  }

  private weaveStep(core: GameCore) {
    const s = this.phaseStep;
    if (!s) this.round = null;
    if (s === weave.rush) {
      // 只有这一行读取真身位置。两影同时出发，之后各自沿固定直线推进。
      const mark = position(core.player);
      this.round = { mark, runs: this.anchors.map(from => ({
        from, angle: heading(from, mark, this.dir), track: [from], touched: new Set<Enemy>(),
        extra: clamp(weave.reach - delta(from, mark), 0, weave.past),
      })) };
      core.audio.beep(430, .09, "triangle", .031, 330);
      return;
    }
    if (!this.round || s <= weave.rush || s > weave.stop) return;
    const { runs, mark } = this.round;
    const u = Math.min(1, (s - weave.rush) / (weave.cut - weave.rush));
    const travel = u < .75 ? .61 * (u / .75) ** 1.66 : .61 + .39 * (u - .75) * 4;
    const coast = 1 - (1 - Math.max(0, s - weave.cut) / (weave.stop - weave.cut)) ** 1.65;
    const n = core.enemies.length;
    for (const [side, run] of runs.entries()) {
      const prev = run.track[run.track.length - 1];
      const next = s < weave.cut ? toward(run.from, mark, travel) : s === weave.cut ? mark : {
        x: clamp(mark.x + Math.cos(run.angle) * run.extra * coast, 0, WORLD.w),
        y: clamp(mark.y + Math.sin(run.angle) * run.extra * coast, 0, WORLD.h),
      };
      run.track.push(next);
      if (delta(prev, next) < .0001 && s !== weave.rush + 1) continue;
      this.sweep(core, n, run, prev, next, side, runs[1 - side].touched);
    }
    if (s === weave.cut) core.audio.beep(1050, .095, "triangle", .032, -550);
  }

  private swapStep(core: GameCore) {
    if (!this.motion && this.step === swap.wait) {
      // 留守只推进影子。到期后先从刀下现身，再冲向移动中的真身。
      this.motion = { body: false, start: swap.wait + swap.draw, from: this.origin,
        angle: heading(this.origin, core.player, this.dir), track: [this.origin], touched: new Set() };
      core.audio.beep(360, .14, "triangle", .043, 450);
    }
    const run = this.motion;
    if (!run || this.step <= run.start) return;
    const age = this.step - run.start, prev = run.track[run.track.length - 1];
    const before = ease((age - 1) / swap.travel);
    const next = run.body || this.step === this.finish ? position(core.player)
      : toward(prev, core.player, (ease(age / swap.travel) - before) / (1 - before));
    run.track.push(next);
    const n = core.enemies.length;
    this.sweep(core, n, run, prev, next, 0);
    if (this.step !== this.finish) return;
    // 同一步因击杀分裂的子体不追补命中。环斩独立于沿途名单，各结算一次。
    for (let i = 0; i < n; i++) {
      const e = core.enemies[i];
      if (delta(e, next) <= swap.ring + e.r)
        this.strike(core, e, "ring", next, heading(next, e, run.angle) + Math.PI / 2, 0, run.touched.has(e));
    }
    core.audio.beep(1180, .18, "triangle", .062, -965);
  }

  private sweep(core: GameCore, count: number, run: BladeRun, from: Point, to: Point, side: number, other?: Set<Enemy>) {
    const part = this.art === SHADOW_WEAVE ? "weave" : "path";
    const width = part === "weave" ? weave.width : swap.width;
    for (let i = 0; i < count; i++) {
      const e = core.enemies[i];
      if (run.touched.has(e) || pointSegmentDistance(e.x, e.y, from.x, from.y, to.x, to.y) > width + e.r) continue;
      if (this.strike(core, e, part, from, heading(from, to, run.angle), side, other?.has(e) ?? false)) run.touched.add(e);
    }
  }

  private strike(core: GameCore, e: Enemy, part: Part, origin: Point, angle: number, side: number, double: boolean) {
    if (e.dead || e.hp <= 0 || e.burrowState !== undefined || core.ultimate.frozen(e) || bossInvulnerable(core, e)) return false;
    const hit = core.hurtEnemy(e, shadowArtDamage(this.attack, part), 0, 0, {
      ...profiles[part], src: part === "weave" ? "shadowWeave" : "shadowSwap", origin,
      attackerStats: this.stats, noCrit: true, noLifesteal: true, noOnHit: true, noChain: true, silentSound: true,
    });
    if (!hit || hit.effectiveHpLoss <= 0) return false;
    if (this.impacts.length >= 24) this.impacts.shift();
    this.impacts.push({ x: e.x, y: e.y, part, angle, side, step: this.step, double });
    return true;
  }
}
