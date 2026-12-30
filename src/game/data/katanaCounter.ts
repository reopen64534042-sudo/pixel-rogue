import type { CounterRank } from "../core/DamageMath";

/** 以十分之一点保存，降阶区间有记忆，不能用分数倒推阶位。 */
const enter = [0, 20, 80, 200] as const;
const leave = [-1, 10, 70, 190] as const;

export function counterRank(points: number, rank: CounterRank): CounterRank {
  while (rank < 3 && points >= enter[rank + 1]) rank++;
  while (rank > 0 && points <= leave[rank]) rank--;
  return rank;
}

export function validCounterSave(points: unknown, rank: unknown): boolean {
  return typeof points === "number" && Number.isInteger(points) && points >= 0 && points <= 200 &&
    typeof rank === "number" && Number.isInteger(rank) && rank >= 0 && rank <= 3 &&
    counterRank(points, rank as CounterRank) === rank;
}

export const COUNTER = {
  radius: 58, warning: 0.25, replyRadius: 39, cueSteps: 8, followSteps: 48, guardSteps: 30,
  reach: [58, 86, 135, 242], width: [0, 13, 14, 23],
  release: [0, 12, 18, 22],
  run: 128, travel: 6, gather: 3, hold: 2, pull: 40,
  bat: { wind: 25, lock: 8, speed: 300, reach: 104, recover: 18 },
  ground: { wind: 34, lock: 10, speed: 260, reach: 94, recover: 23 },
} as const;
