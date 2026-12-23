import type { ArenaIndicator, ArenaKind } from "../data/arenaObjects";
import { clamp } from "../data/constants";
import type { TechNodeId } from "../meta/techTree";
import type { GameCore } from "./GameCore";
import type { AttackProfile, Point } from "./types";
import { obeliskPlugin } from "./arena/Obelisk";

/** 表现层和边缘指示器只读这一份状态，不推进进度或执行交互。 */
export interface ArenaView extends Readonly<Point> {
  readonly kind: ArenaKind;
  readonly radius: number;
  readonly indicator: ArenaIndicator | null;
  readonly progress: number;
  readonly inside: boolean;
  readonly activatedAt: number | null;
}

export interface ArenaHit {
  readonly source: "player" | "enemy" | "arena";
  readonly profile: Readonly<AttackProfile>;
  /** 同一弹体或同一次冲锋连续多步穿过目标时只通知一次。 */
  readonly once?: object;
}

export interface ArenaObject extends ArenaView {
  /** 返回 false 表示已结束，当前固定步移除。 */
  update(core: GameCore, dt: number, inside: boolean): boolean;
  onPlayerOverlap?(core: GameCore, dt: number): void;
  readonly hitRadius?: number;
  onHit?(core: GameCore, hit: ArenaHit): void;
  clearOnRest?(core: GameCore): void;
}

export interface ArenaPlugin {
  readonly node: TechNodeId;
  /** null 表示等待时机，数组为本波的初始对象。后续行为由实例 update 管理。 */
  spawn(core: GameCore): ArenaObject[] | null;
}

const PLUGINS: readonly ArenaPlugin[] = [obeliskPlugin];

/** 每局独立。机关不进入敌人数组，不占刷怪配额，也不会拖住收球和结算。 */
export class ArenaObjectSystem {
  private wave = 0;
  private readonly waiting: ArenaPlugin[] = [];
  private readonly active: ArenaObject[] = [];
  private readonly targets = new Map<ArenaObject, WeakSet<object>>();

  get objects(): readonly ArenaView[] { return this.active; }
  get acceptsHits(): boolean { return this.targets.size > 0; }

  update(core: GameCore, dt: number): void {
    if (core.state !== "play" || core.wavePhase !== "fight" || core.tutorialMode ||
        core.runTech.pure || !core.runTech.enabled.length) return;
    if (this.wave !== core.waveN) {
      this.clearOnRest(core);
      this.wave = core.waveN;
      for (const plugin of PLUGINS) if (core.runTech.enabled.includes(plugin.node)) this.waiting.push(plugin);
    }
    if (!this.waiting.length && !this.active.length) return;
    if (core.spawnedThisWave >= core.quota && !core.enemies.some((e) => !e.dead)) return;
    for (let i = this.waiting.length - 1; i >= 0; i--) {
      const spawned = this.waiting[i].spawn(core);
      if (!spawned) continue;
      this.waiting.splice(i, 1);
      for (const object of spawned) {
        this.active.push(object);
        if (object.onHit && object.hitRadius !== undefined) this.targets.set(object, new WeakSet());
      }
    }
    const p = core.player;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const object = this.active[i];
      const inside = (p.x - object.x) ** 2 + (p.y - object.y) ** 2 <= object.radius ** 2;
      if (!object.update(core, dt, inside)) {
        this.targets.delete(object);
        this.active.splice(i, 1);
        continue;
      }
      if (inside) object.onPlayerOverlap?.(core, dt);
    }
  }

  /** 只通知可受击的机关。弹道、穿透、索敌、伤害统计继续由原系统独立管理。 */
  onHit(core: GameCore, hit: ArenaHit, intersects: (at: Readonly<Point>, radius: number) => boolean): void {
    if (core.wavePhase !== "fight" || core.state !== "play" || core.tutorialMode) return;
    for (const [target, seen] of this.targets) {
      if (hit.once && seen.has(hit.once)) continue;
      if (!intersects(target, target.hitRadius ?? 0)) continue;
      if (hit.once) seen.add(hit.once);
      target.onHit?.(core, hit);
    }
  }

  /** 同一敌人可以多次冲锋。仅在新一次冲锋起步时解除上次的命中记录。 */
  beginSweep(body: object): void {
    for (const seen of this.targets.values()) seen.delete(body);
  }

  /** 弹体和冲锋按本步实际走过的线段扫掠，含静止点及两端。 */
  sweep(core: GameCore, hit: ArenaHit, x: number, y: number, end: Point, radius: number): void {
    const dx = end.x - x, dy = end.y - y;
    const len2 = dx * dx + dy * dy;
    this.onHit(core, hit, (at, r) => {
      const t = len2 ? clamp(((at.x - x) * dx + (at.y - y) * dy) / len2, 0, 1) : 0;
      return (at.x - x - dx * t) ** 2 + (at.y - y - dy * t) ** 2 <= (r + radius) ** 2;
    });
  }

  clearOnRest(core: GameCore): void {
    for (const object of this.active) object.clearOnRest?.(core);
    this.waiting.length = this.active.length = 0;
    this.targets.clear();
    this.wave = 0;
  }
}
