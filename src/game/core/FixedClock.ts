export const FIXED_STEP = 1 / 60;

/** 按秒倒计时，消除反复扣除固定步长后多留一帧的尾差。 */
export function tickCountdown(remaining: number, dt: number): number {
  return remaining <= dt + 1e-9 ? 0 : remaining - dt;
}

export class FixedClock {
  private accumulator = 0;
  readonly step = FIXED_STEP;
  reset() {
    this.accumulator = 0;
  }
  advance(seconds: number, tick: (dt: number) => void) {
    // A stalled/background tab never catches up minutes of combat on return.
    this.accumulator += Math.min(0.1, Math.max(0, seconds));
    while (this.accumulator + 1e-9 >= this.step) {
      tick(this.step);
      this.accumulator -= this.step;
    }
  }
}
