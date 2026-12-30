import type { GameCore } from "../core/GameCore";
import type { ModifierStage } from "../core/StatModel";
import type { DamageCause, PlayerHitOutcome, PlayerHpLoss, RunSummary } from "../core/types";
import { reachesDamageThreshold } from "../core/DamageMath";
import { copyHpLoss, validHitOutcome, validHpLoss } from "./playerHpLoss";
import type { RunRecordWeapon } from "../../services/StorageService";
import { katanaLevel } from "../data/katanaGrowth";
import { isTechNodeList, type TechLoadout } from "./techTree";

/** 只读结算快照。旧的天赋、属性和成长条目即使退役，也不作为可执行的断点加载。 */
interface RecordedGrowth {
  level: number;
  xp: number;
  upgrades: string[];
  mage?: {
    elements: string[];
    elementPickLevels: number[];
    suit: "A" | "B" | null;
    mainElement: string | null;
    subOrder: string[];
    reactionIds: string[];
    reactionUnlockLevels: number[];
  };
}

export interface RunDetails {
  v: 1;
  fateTax: boolean;
  endless: boolean;
  tech: TechLoadout;
  talents: string[];
  attributes: { stat: string; key?: string; stage: ModifierStage; value: number }[];
  potionMaxHpGrow: number;
  growth: RecordedGrowth | null;
  damageTaken: number;
  hpLoss?: PlayerHpLoss;
  highestHit: { amount: number; source: string };
  death: {
    amount: number;
    hpBefore?: number;
    outcome?: PlayerHitOutcome;
    cause: string;
    type: string;
    form: string;
    sourceType?: string;
    sourceElite?: boolean;
    skillId?: string;
    viaSummon?: boolean;
  } | null;
}

function weaponGrowth(core: GameCore, weapon: RunRecordWeapon): RecordedGrowth | null {
  switch (weapon) {
    case "charged":
      return { level: core.specialLevel, xp: core.specialXp, upgrades: [...core.specialUpgrades] };
    case "laser":
      return { level: core.laserLevel, xp: core.laserXp, upgrades: [...core.laserUpgrades] };
    case "missile":
    case "domain": {
      const { level, xp, upgrades } = core[weapon];
      return { level, xp, upgrades: [...upgrades] };
    }
    case "arcane":
      return {
        level: core.mageStaffLevel, xp: core.mageStaffXp, upgrades: [...core.mageUpgrades],
        mage: {
          elements: [...core.mageElements], elementPickLevels: [...core.mageElementPickLevels],
          suit: core.mageSuit, mainElement: core.mageMainElement, subOrder: [...core.mageSubOrder],
          reactionIds: [...core.mageReactionIds], reactionUnlockLevels: [...core.mageReactionUnlockLevels],
        },
      };
    case "katana":
      // 太刀经验为累计值，流派与刀术选择已在真实天赋序列里。
      return { level: katanaLevel(core.katanaXp), xp: core.katanaXp, upgrades: [] };
    case "greatsword":
      return null;
  }
}

export function captureRunDetails(core: GameCore, weapon: RunRecordWeapon, summary: RunSummary): RunDetails {
  const { pure, enabled } = core.runTech;
  const hit = summary.death;
  return {
    v: 1, fateTax: core.fateTax, endless: core.endlessMode,
    tech: { pure, enabled: [...enabled] },
    talents: [...summary.talents],
    attributes: core.attributePicks.map(({ stat, key, stage, value }) => ({ stat, key, stage, value })),
    potionMaxHpGrow: core.potionMaxHpGrow,
    growth: weaponGrowth(core, weapon),
    damageTaken: summary.damageTaken,
    ...(summary.hpLoss && { hpLoss: copyHpLoss(summary.hpLoss) }),
    highestHit: { ...summary.highestHit },
    death: hit ? {
      amount: hit.amount, cause: hit.cause, type: hit.type, form: hit.form,
      ...(hit.outcome && { hpBefore: hit.hpBefore, outcome: { ...hit.outcome } }),
      sourceType: hit.sourceType, sourceElite: hit.sourceElite, skillId: hit.skillId, viaSummon: hit.viaSummon,
    } : null,
  };
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function amount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function id(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function ids(value: unknown): boolean {
  return Array.isArray(value) && value.every(id);
}

function levels(value: unknown): boolean {
  return Array.isArray(value) && value.every(n => Number.isSafeInteger(n) && n >= 0);
}

function validGrowth(value: unknown, weapon: RunRecordWeapon): boolean {
  if (weapon === "greatsword") return value === null;
  if (!object(value) || !amount(value.level) || !Number.isSafeInteger(value.level) || value.level < 1 ||
      !amount(value.xp) || !ids(value.upgrades)) return false;
  const m = value.mage;
  if (weapon !== "arcane") return m === undefined;
  return object(m) && ids(m.elements) && levels(m.elementPickLevels) &&
    (m.suit === null || m.suit === "A" || m.suit === "B") &&
    (m.mainElement === null || id(m.mainElement)) && ids(m.subOrder) &&
    ids(m.reactionIds) && levels(m.reactionUnlockLevels);
}

function validPoint(point: unknown): boolean {
  if (!object(point) || !id(point.stat) || (point.key !== undefined && !id(point.key)) ||
      typeof point.value !== "number" || !Number.isFinite(point.value)) return false;
  return point.stage === "flat" || (point.stage === "percent" && point.value > -1) ||
    (point.stage === "final" && point.value > 0);
}

export function isRunDetails(value: unknown, weapon: RunRecordWeapon, wave: number): value is RunDetails {
  if (!object(value) || value.v !== 1 || typeof value.fateTax !== "boolean" ||
      typeof value.endless !== "boolean") return false;
  const { tech, highestHit, death } = value;
  if (!amount(value.damageTaken)) return false;
  if (value.hpLoss !== undefined) {
    if (!validHpLoss(value.hpLoss, wave, value.damageTaken)) return false;
    if (death !== null && (!object(death) || !amount(death.hpBefore) || !amount(death.amount) ||
        !validHitOutcome(death.outcome, death.hpBefore, death.amount) || !death.outcome.killed ||
        !id(death.cause) || !Object.hasOwn(value.hpLoss.byCause, death.cause) ||
        !reachesDamageThreshold(value.hpLoss.byCause[death.cause as DamageCause], death.outcome.hpLoss) ||
        !reachesDamageThreshold(value.damageTaken, death.amount))) return false;
  } else if (object(death) && (death.outcome !== undefined || death.hpBefore !== undefined)) return false;
  return object(tech) && typeof tech.pure === "boolean" && isTechNodeList(tech.enabled) &&
    (!tech.pure || tech.enabled.length === 0) && ids(value.talents) &&
    Array.isArray(value.attributes) && value.attributes.every(validPoint) &&
    amount(value.potionMaxHpGrow) && validGrowth(value.growth, weapon) &&
    object(highestHit) && amount(highestHit.amount) && id(highestHit.source) &&
    (death === null || (object(death) && amount(death.amount) && id(death.cause) &&
      id(death.type) && id(death.form) &&
      (death.sourceType === undefined || id(death.sourceType)) &&
      (death.skillId === undefined || id(death.skillId)) &&
      (death.sourceElite === undefined || typeof death.sourceElite === "boolean") &&
      (death.viaSummon === undefined || typeof death.viaSummon === "boolean")));
}
