import type { RunRecord, RunRecordWeapon } from "../../services/StorageService";
import { MAX_DIFFICULTY_TIER, STANDARD_VICTORY_WAVE, type DifficultyTier } from "../data/difficulty";

export const HISTORY_LIMIT = 50;
const WEAPONS = {
  charged: true, laser: true, missile: true, arcane: true,
  domain: true, katana: true, greatsword: true,
} satisfies Record<RunRecordWeapon, true>;

export function isRecordWeapon(value: unknown): value is RunRecordWeapon {
  return typeof value === "string" && Object.hasOwn(WEAPONS, value);
}

export interface CareerProgress {
  runs: number;
  knownResults: number;
  victories: number;
  kills: number;
  time: number;
  furthestWave: number;
  /** null 表示没有可核实的阶层，标准难度 T0 是有效成绩。 */
  bestTier: DifficultyTier | null;
  bestTaxTier: DifficultyTier | null;
}

export interface CareerTotals extends CareerProgress {
  highestLevel: number;
  mostKills: number;
  highestHit: number;
  eliteKills: number;
  bossKills: number;
  taxVictories: number;
  withDetails: number;
  weapons: Partial<Record<RunRecordWeapon, CareerProgress>>;
}

export interface CareerHistory {
  totals: CareerTotals;
  /** 同战绩存储顺序，最近一次在末尾。 */
  records: RunRecord[];
}

function emptyProgress(): CareerProgress {
  return {
    runs: 0, knownResults: 0, victories: 0, kills: 0, time: 0, furthestWave: 0,
    bestTier: null, bestTaxTier: null,
  };
}

export function emptyCareer(): CareerTotals {
  return {
    ...emptyProgress(), highestLevel: 0, mostKills: 0, highestHit: 0,
    eliteKills: 0, bossKills: 0, taxVictories: 0, withDetails: 0, weapons: {},
  };
}

function validTier(value: unknown): value is DifficultyTier {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_DIFFICULTY_TIER;
}

function accumulate(progress: CareerProgress, record: RunRecord, won: boolean): void {
  progress.runs++;
  progress.kills += Math.max(0, record.k);
  progress.time += Math.max(0, record.t);
  progress.furthestWave = Math.max(progress.furthestWave, record.w);
  if (record.victory === false || won) progress.knownResults++;
  if (!won) return;
  progress.victories++;
  const tier = record.difficulty;
  if (!validTier(tier)) return;
  if (progress.bestTier === null || tier > progress.bestTier) progress.bestTier = tier;
  if (record.details?.fateTax && (progress.bestTaxTier === null || tier > progress.bestTaxTier))
    progress.bestTaxTier = tier;
}

/** 战报展示、筛选和累计共用胜负口径。旧版到达 W30 或击杀首领都不能推断通关。 */
export function isRecordedVictory(record: RunRecord): boolean {
  return record.victory === true && record.w >= STANDARD_VICTORY_WAVE;
}

export function includeRun(totals: CareerTotals, record: RunRecord): void {
  const won = isRecordedVictory(record);
  accumulate(totals, record, won);
  totals.highestLevel = Math.max(totals.highestLevel, record.lv);
  totals.mostKills = Math.max(totals.mostKills, record.k);
  totals.eliteKills += record.eliteKills ?? 0;
  totals.bossKills += record.bossKills ?? 0;
  if (record.details) {
    totals.withDetails++;
    totals.highestHit = Math.max(totals.highestHit, record.details.highestHit.amount);
    if (won && record.details.fateTax) totals.taxVictories++;
  }
  if (record.weapon) {
    const progress = totals.weapons[record.weapon] ??= emptyProgress();
    accumulate(progress, record, won);
  }
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function count(value: unknown): value is number {
  return nonNegative(value) && Number.isSafeInteger(value);
}

function isProgress(value: unknown): value is CareerProgress {
  if (!object(value) || !count(value.runs) || !count(value.knownResults) || !count(value.victories) ||
      value.victories > value.knownResults || value.knownResults > value.runs ||
      !nonNegative(value.kills) || !nonNegative(value.time) || !nonNegative(value.furthestWave)) return false;
  const { bestTier, bestTaxTier } = value;
  return (!value.victories || value.furthestWave >= STANDARD_VICTORY_WAVE) &&
    (bestTier === null || (value.victories > 0 && validTier(bestTier))) &&
    (bestTaxTier === null || (bestTier !== null && validTier(bestTaxTier) && bestTaxTier <= bestTier));
}

export function isCareerTotals(value: unknown): value is CareerTotals {
  if (!object(value) || !isProgress(value) || !object(value.weapons) ||
      !nonNegative(value.highestLevel) || !nonNegative(value.mostKills) || !nonNegative(value.highestHit) ||
      !nonNegative(value.eliteKills) || !nonNegative(value.bossKills) ||
      !count(value.taxVictories) || value.taxVictories > value.victories ||
      !count(value.withDetails) || value.withDetails > value.runs || value.taxVictories > value.withDetails)
    return false;
  if (value.mostKills > value.kills || (value.bestTaxTier !== null && !value.taxVictories)) return false;
  let runs = 0, victories = 0, known = 0;
  for (const [weapon, progress] of Object.entries(value.weapons)) {
    if (!isRecordWeapon(weapon) || !isProgress(progress) || !progress.runs ||
        progress.furthestWave > value.furthestWave || progress.kills > value.kills || progress.time > value.time ||
        (progress.bestTier ?? -1) > (value.bestTier ?? -1) ||
        (progress.bestTaxTier ?? -1) > (value.bestTaxTier ?? -1)) return false;
    runs += progress.runs;
    victories += progress.victories;
    known += progress.knownResults;
  }
  // 未标武器的旧局可以留在总览，分武器的胜、负、未知均不能超出对应的总数。
  return victories <= value.victories &&
    known - victories <= value.knownResults - value.victories &&
    runs - known <= value.runs - value.knownResults;
}
