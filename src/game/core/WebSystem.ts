import { WEB_SHOT as WEB } from "../data/enemies";
import { pointSegmentDistance } from "./DamageMath";
import type { Player, Point } from "./types";

interface Silk extends Point {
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

  clear() {
    this.shots.length = 0;
    this.slowT = 0;
  }

  launch(source: Point, target: Point) {
    if (this.shots.length >= WEB.max) return false;
    this.shots.push({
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
  update(p: Player, fromX: number, fromY: number, dt: number, enemyDt: number, mirror: boolean) {
    this.slowT = mirror || this.slowT <= dt + 1e-9 ? 0 : this.slowT - dt;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      if (s.burst !== null) {
        s.burst += enemyDt;
        if (s.burst >= WEB.scatter) this.shots.splice(i, 1);
        continue;
      }
      const start = s.age;
      s.age += enemyDt;
      if (s.age <= WEB.windup + 1e-9) continue;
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
        !mirror &&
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
