/**
 * 纯表现层极短顿帧控制器（不进入 GameCore，不改变模拟步长、RNG 或确定性状态）。
 * 通过冻结渲染刷新 25–40ms 强化高光打击感，并带独立冷却避免高频连触卡顿。
 */
export const HITSTOP_MIN_MS = 25;
export const HITSTOP_MAX_MS = 40;
export const HITSTOP_DEFAULT_COOLDOWN_MS = 260;
export const HITSTOP_MAX_DT_MS = 100;

export const HITSTOP_EVENTS = {
  iaiSlash: { durationMs: 30, cooldownMs: 280 },
  triSlash: { durationMs: 32, cooldownMs: 280 },
  domainBlackHole: { durationMs: 34, cooldownMs: 450 },
  bossPhase: { durationMs: 40, cooldownMs: 400 },
} as const;

export type HitstopEventKey = keyof typeof HITSTOP_EVENTS;

export class Hitstop {
  private remainingMs = 0;
  private readonly cooldowns = new Map<string, number>();

  /** 当前是否处于顿帧冻结窗口内。 */
  get active(): boolean {
    return this.remainingMs > 0;
  }

  /**
   * 尝试触发一次极短顿帧。
   * - 时长严格限制在 [25, 40] ms。
   * - 若当前已有顿帧进行中，或对应 key 仍在冷却内，则忽略本次触发。
   */
  trigger(
    durationMs: number,
    cooldownMs = HITSTOP_DEFAULT_COOLDOWN_MS,
    key = "global",
  ): boolean {
    if (!Number.isFinite(durationMs)) return false;
    if (this.remainingMs > 0) return false;
    if ((this.cooldowns.get(key) ?? 0) > 0) return false;

    const clampedDuration = Math.min(
      HITSTOP_MAX_MS,
      Math.max(HITSTOP_MIN_MS, durationMs),
    );
    const safeCooldown = Number.isFinite(cooldownMs)
      ? Math.max(0, cooldownMs)
      : HITSTOP_DEFAULT_COOLDOWN_MS;

    this.remainingMs = clampedDuration;
    if (safeCooldown > 0) this.cooldowns.set(key, safeCooldown);
    return true;
  }

  /**
   * 推进顿帧与冷却计时。
   * @returns 本帧是否仍应保持画面冻结（跳过渲染推进）。
   */
  update(dtMs: number): boolean {
    const dt = Number.isFinite(dtMs)
      ? Math.min(HITSTOP_MAX_DT_MS, Math.max(0, dtMs))
      : 0;

    if (dt > 0 && this.cooldowns.size > 0) {
      for (const [key, remaining] of this.cooldowns) {
        const next = remaining - dt;
        if (next <= 0) this.cooldowns.delete(key);
        else this.cooldowns.set(key, next);
      }
    }

    if (this.remainingMs <= 0) return false;
    this.remainingMs = Math.max(0, this.remainingMs - dt);
    return this.remainingMs > 0;
  }

  /** 立即清空顿帧与所有冷却（暂停、切回开始页、重开或场景销毁时调用）。 */
  reset(): void {
    this.remainingMs = 0;
    this.cooldowns.clear();
  }
}
