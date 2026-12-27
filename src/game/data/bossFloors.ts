/** Shared by the offline rasterizer and Phaser. 'hit' is the first frame after the windup. */
export const BOSS_FLOORS = {
  frost:  { width: 312, height: 312, columns: 4, rows: 4, hit: 10, tail: 0.29 },
  echo:   { width: 372, height: 372, columns: 4, rows: 4, hit: 9,  tail: 0.44 },
  spikes: { width: 74, height: 74, columns: 5, rows: 4, hit: 10, tail: 0.61 },
  stomp:  { width: 202, height: 202, columns: 5, rows: 4, hit: 11, tail: 0.43 },
  breath: { width: 212, height: 228, columns: 5, rows: 6, hit: 12, tail: 0.9 },
} as const;

export type BossFloor = keyof typeof BOSS_FLOORS;
