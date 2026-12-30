import { WEB_SHOT as WEB } from "../data/enemies";
import { pointSegmentDistance } from "./DamageMath";
import type { Enemy, Player, Point } from "./types";

interface Silk extends Point {
  /** 仅蓄力时依赖本体。坐标从锁定起就与蜘蛛、目标分离。 */
  source?: Enemy;
  sx: number;
  sy: number;
  dx: number;
  dy: number;
  age: number;
  burst: number | null;
}

/** Each shot owns a fixed segment. A burst has no collision and never becomes terrain. */
export class WebSystem {
  readonly shots: Silk[] = [];
  slowT = 0;

  cancelShots() {
    this.shots.length = 0;
  }

  clear() {
    this.cancelShots();
    this.slowT = 0;
  }

  cancelWindup(source: Enemy) {
    for (let i = this.shots.length - 1; i >= 0; i--)
      if (this.shots[i].source === source) this.shots.splice(i, 1);
  }

  launch(source: Enemy, target: Point) {
    if (this.shots.length >= WEB.max) return false;
    this.shots.push({
      source,
      x: source.x,
      y: source.y,
      sx: source.x,
      sy: source.y,
      dx: target.x - source.x,
      dy: target.y - source.y,
      age: 0,
      burst: null,
    });
    return true;
  }

  /** After player motion, before portal teleportation. Attached time uses the player clock. */
  update(p: Player, fromX: number, fromY: number, dt: number, enemyDt: number, katanaMirror: boolean, magePhase = false) {
    this.slowT = katanaMirror || this.slowT <= dt + 1e-9 ? 0 : this.slowT - dt;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      if (s.source?.dead) {
        this.shots.splice(i, 1);
        continue;
      }
      if (s.burst !== null) {
        s.burst += enemyDt;
        if (s.burst >= WEB.scatter) this.shots.splice(i, 1);
        continue;
      }
      const start = s.age;
      s.age += enemyDt;
      if (s.age <= WEB.windup + 1e-9) continue;
      // 正常速度第 7 步离手，即便起终点相同也独立于本体。
      if (s.source) delete s.source;
      const end = WEB.windup + WEB.travel;
      const done = s.age >= end - 1e-9;
      const travel = done ? 1 : (s.age - WEB.windup) / WEB.travel;
      const x = s.x,
        y = s.y;
      s.x = s.sx + s.dx * travel;
      s.y = s.sy + s.dy * travel;
      // Sweep relative motion only over the part of this step in which the net is airborne.
      const a = Math.max(0, (WEB.windup - start) / enemyDt);
      const b = Math.min(1, (end - start) / enemyDt);
      const mx = p.x - fromX,
        my = p.y - fromY;
      const touch =
        !katanaMirror && !magePhase &&
        pointSegmentDistance(
          0,
          0,
          x - fromX - mx * a,
          y - fromY - my * a,
          s.x - fromX - mx * b,
          s.y - fromY - my * b,
        ) <=
          p.r + WEB.radius;
      if (touch && this.slowT === 0) this.slowT = WEB.duration;
      if (touch || done) s.burst = 0;
    }
  }
}
