import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import type { Point } from "./types";

const cfg = WB.shadow.rewind;

/** 仅用于确定两秒前的旧影。停留也占用时间，瞬移断开历史。 */
export class KatanaFootprints {
  private readonly samples: Point[] = [];
  private next = 0;
  private track = 0;
  private readonly expected: Point = { x: 0, y: 0 };

  clear() {
    this.track++;
    this.samples.length = 0;
    this.next = 0;
  }

  connects(p: Point, pending?: ReturnRun): boolean {
    if (pending && pending.track !== this.track) return false;
    return !this.size || Math.hypot(p.x - this.expected.x, p.y - this.expected.y) <= cfg.breakDistance;
  }

  /** 追击只更新连续移动的参照位置，不替换真实脚印，也不多记一个固定步。 */
  expectPosition(p: Point) {
    this.expected.x = p.x;
    this.expected.y = p.y;
  }

  record(p: Point) {
    if (!this.connects(p)) this.clear();
    const sample = this.samples[this.next] ??= { x: 0, y: 0 };
    sample.x = p.x;
    sample.y = p.y;
    this.expectPosition(p);
    this.next = (this.next + 1) % cfg.historySteps;
  }

  ago(steps: number): Readonly<Point> | undefined {
    if (steps < 0 || steps >= this.samples.length) return undefined;
    return this.samples[(this.next - 1 - steps + cfg.historySteps) % cfg.historySteps];
  }

  get size(): number { return this.samples.length }

  /** 预览与居合取同一终点。站满两秒没有旧影，绕回起点但途中移动过仍可回斩。 */
  anchor(player: Point): Readonly<Point> | undefined {
    const oldest = this.ago(this.size - 1);
    if (!oldest || !this.connects(player)) return;
    if (oldest.x !== player.x || oldest.y !== player.y) return oldest;
    return this.samples.some(p => p.x !== player.x || p.y !== player.y) ? oldest : undefined;
  }

  snapshot(player: Point): ReturnRun | undefined {
    const anchor = this.anchor(player);
    if (!anchor) return;
    return { track: this.track, target: { ...anchor }, position: { x: player.x, y: player.y } };
  }
}

export interface ReturnRun {
  /** 真传送会断开整条旧轨迹，包括两个固定步之间发生的传送。 */
  readonly track: number;
  readonly target: Readonly<Point>;
  /** 居合按下时只锁旧影。第 19 步回斩发动时才记录真身的实际位置。 */
  start?: Readonly<Point>;
  readonly position: Point;
}

/** 每步扫过固定直线的一段，起刀后继续走位不会带弯刀路。 */
export function sweepReturn(
  run: ReturnRun, step: number, player: Point,
  visit: (from: Readonly<Point>, x: number, y: number) => void,
) {
  if (step < cfg.startStep) return;
  const pos = run.position;
  if (!run.start) {
    run.start = { x: player.x, y: player.y };
    pos.x = player.x;
    pos.y = player.y;
  }
  if (step === cfg.startStep) return;
  const t = (step - cfg.startStep) / (WB.shadow.endStep - cfg.startStep);
  const { start, target } = run;
  const x = start.x + (target.x - start.x) * t;
  const y = start.y + (target.y - start.y) * t;
  visit(pos, x, y);
  pos.x = x;
  pos.y = y;
}
