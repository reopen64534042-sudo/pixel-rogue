import { isBossWave } from "./boss";
import { eliteSpeciesForSlot } from "./enemies";

type OrdinaryType = "slime" | "bat" | "shooter" | "brute" | "charger" | "drummer" | "bomber" |
  "splitter" | "spinner" | "burrower" | "lobber" | "bulwark" | "tether";
type Roster = Readonly<Partial<Record<OrdinaryType, number>>>;

/** 每波的精英依次占哪一批（从 1 开始）。精英数量、情报和实际投放使用同一张表。 */
export function eliteBatches(wave: number): readonly number[] {
  if (isBossWave(wave)) return [];
  if (wave === 4) return [2];
  if (wave === 8) return [3];
  if (wave >= 21) return [1, 3, 5];
  return wave >= 12 ? [1, 3] : [];
}

/** 只列普通名额。精英另占所在批一个位置，岩石巨兽与普通岩石兽分开计算。 */
const ROSTERS: Readonly<Partial<Record<number, readonly Roster[]>>> = {
  1: [ // 熟悉移动
    { slime: 8 },
    { slime: 12 },
  ],
  2: [ // 聚成一群
    { slime: 12 },
    { slime: 18 },
  ],
  3: [ // 快慢交错
    { slime: 12, bat: 4 },
    { slime: 16, bat: 8 },
  ],
  4: [ // 先见射手，再见巨兽
    { slime: 10, bat: 2, shooter: 2 },
    { slime: 10, bat: 5 },
    { slime: 10, bat: 6, shooter: 4 },
  ],
  5: [ // 冲锋让路
    { charger: 2, slime: 9, bat: 5 },
    { charger: 3, brute: 5, slime: 5, bat: 4, shooter: 3 },
    { charger: 4, brute: 4, shooter: 4, slime: 6, bat: 6 },
  ],
  6: [ // 学会诱导撞墙
    { charger: 3, brute: 3, slime: 10, bat: 4 },
    { charger: 4, brute: 3, shooter: 3, slime: 7, bat: 7 },
    { charger: 4, brute: 4, shooter: 5, slime: 6, bat: 7 },
  ],
  7: [ // 找到战鼓手
    { drummer: 1, slime: 6, bat: 5, shooter: 4 },
    { drummer: 2, brute: 4, charger: 4, slime: 4, bat: 4 },
    { drummer: 1, shooter: 7, brute: 5, slime: 4, bat: 5 },
    { drummer: 2, charger: 6, shooter: 6, brute: 2, slime: 4, bat: 4 },
  ],
  8: [ // 分开自爆与增援
    { drummer: 1, charger: 3, slime: 5, bat: 5, shooter: 4 },
    { bomber: 4, shooter: 4, brute: 4, slime: 4, bat: 4 },
    { charger: 5, bat: 5, slime: 5, drummer: 2, brute: 5, shooter: 1 },
    { bomber: 4, drummer: 2, slime: 5, bat: 5, brute: 3, shooter: 8, charger: 1 },
  ],
  9: [ // 分裂后再留退路
    { splitter: 3, slime: 9, bat: 6, brute: 2 },
    { drummer: 2, shooter: 6, slime: 4, bat: 4, brute: 4, charger: 4 },
    { charger: 5, splitter: 4, slime: 6, bat: 5, brute: 5, drummer: 1 },
    { splitter: 5, drummer: 2, shooter: 7, bomber: 7, slime: 4, bat: 3, brute: 2 },
  ],
  11: [ // 先看飞网
    { spinner: 4, slime: 8, bat: 9, brute: 3 },
    { charger: 7, slime: 6, bat: 7, brute: 3, shooter: 5 },
    { spinner: 4, slime: 6, bat: 8, brute: 4, shooter: 5, splitter: 5 },
    { bomber: 6, slime: 7, bat: 7, brute: 4, shooter: 6, splitter: 4, drummer: 2 },
  ],
  14: [ // 盯住脚下
    { burrower: 4, slime: 9, bat: 6, brute: 4 },
    { charger: 6, drummer: 2, shooter: 8, slime: 6, bat: 6 },
    { shooter: 6, brute: 6, splitter: 6, bat: 8, slime: 3 },
    { burrower: 5, bomber: 7, brute: 4, bat: 7, slime: 5, drummer: 2, splitter: 2 },
    { spinner: 3, burrower: 6, shooter: 5, slime: 7, splitter: 6, brute: 4, bat: 5 },
  ],
  16: [ // 绕盾与火地
    { burrower: 5, bulwark: 3, slime: 7, bat: 8 },
    { bulwark: 5, lobber: 6, slime: 4, bat: 7, brute: 4, drummer: 2 },
    { splitter: 5, slime: 4, bat: 7, brute: 5, shooter: 8 },
    { burrower: 7, charger: 6, brute: 4, shooter: 4, slime: 6, bat: 5 },
    { bulwark: 5, lobber: 5, brute: 4, shooter: 6, spinner: 4, slime: 4, bat: 6, drummer: 2 },
  ],
  19: [ // 第一次电束
    { tether: 2, brute: 4, slime: 6, bat: 8, shooter: 3 },
    { bulwark: 6, lobber: 5, bat: 4, slime: 4, drummer: 2, splitter: 7 },
    { shooter: 7, brute: 5, slime: 4, bat: 6, burrower: 7 },
    { burrower: 5, charger: 6, bat: 7, shooter: 4, bomber: 7, drummer: 3 },
    { tether: 5, bulwark: 6, brute: 5, shooter: 5, splitter: 6, slime: 3, bat: 4, lobber: 2 },
  ],
  21: [ // 三只精英，三段压力
    { slime: 6, bat: 4, brute: 4, bulwark: 5, lobber: 4 },
    { charger: 6, bomber: 6, drummer: 2, slime: 5, bat: 6, brute: 3 },
    { shooter: 7, brute: 5, splitter: 7, bat: 5, slime: 5 },
    { tether: 5, bulwark: 6, burrower: 6, shooter: 4, slime: 6, bat: 5 },
    { burrower: 6, charger: 5, shooter: 6, brute: 5, splitter: 6, bat: 7 },
  ],
};

export interface BatchPlan {
  readonly size: number;
  readonly roster?: Roster;
  readonly elite?: string;
}

/** 未逐批编排的波次保留主题加权随机。W12、13 总数尚未封顶。 */
export function waveBatchPlan(wave: number): readonly BatchPlan[] {
  if (isBossWave(wave)) return [];
  const elites = eliteBatches(wave);
  const fixed = ROSTERS[wave];
  const sizes = wave === 12 ? [22, 24, 26, 28, 30]
    : wave === 13 ? [24, 26, 28, 30, 32] : [24, 28, 30, 32, 36];
  return (fixed ?? sizes).map((entry, index) => {
    const slot = elites.indexOf(index + 1);
    const elite = slot < 0 ? undefined : eliteSpeciesForSlot(slot);
    if (typeof entry === "number") return { size: entry, elite };
    const ordinary = Object.values(entry).reduce((sum, n) => sum + n, 0);
    return { size: ordinary + (elite ? 1 : 0), roster: entry, elite };
  });
}
