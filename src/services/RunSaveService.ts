import { IS_DEMO, isWeaponAvailable } from "../config/edition";
import { t } from "../i18n";
import { createRunTech } from "../game/meta/techTree";
import { katanaDraft, katanaSchools } from "../game/data/katanaDraft";
import { KATANA_BRANCHING_ENABLED, type KatanaRoute, KATANA_TALENT_RENAMES, SHADOW_ADVANCED_NAMES, SHADOW_CORE, SHADOW_ARTS, shadowChoiceNames, SHADOW_ENABLED } from "../game/data/katanaRework";
import { KATANA_MAX_XP, katanaIaiCap, secondaryRoundSettled } from "../game/data/katanaGrowth";
import { attributeModifiers, type AttributePoint } from "../game/core/AttributeSources";
import { restHealingAmount } from "../game/core/Healing";
import { ATTRIBUTE_CAPS } from "../game/data/attributeBalance";
import { reachesDamageThreshold } from "../game/core/DamageMath";
import { emptyHpLoss, validHitOutcome, validHpLoss } from "../game/meta/playerHpLoss";
import {
  canTakeRouteCard, findTalentRoute, learnedFinals, legacyTalentRoute, nextRouteStep,
  progressingRoutes, TALENT_FINAL_LIMIT, talentSlotKey, type TalentRouteState,
} from "../game/core/TalentRoutes";
import {
  ATTR_DEFS,
  type AttrChoice,
  type AttrDef,
  type AttrGroup,
} from "../game/core/AttributeSystem";
import {
  KEYED_STAT_FAMILIES,
  resolveStats,
  STAT_IDS,
  type ModifierStage,
  type StatId,
} from "../game/core/StatModel";
import type {
  DamageCause,
  DamageSource,
  OptionalDamageSource,
  DamageTakenEvent,
  DamageTotals,
  MageWeapon,
  ObeliskReward,
  Panel,
  PlayerHpLoss,
  Profession,
  ShooterWeapon,
  Slot,
  Talent,
  WarriorStyle,
} from "../game/core/types";
import {
  BOSS_ATTACK_PROFILES,
  ENEMY_ATTACK_PROFILES,
  HOSTILE_ATTACK_PROFILES,
} from "../game/data/attackProfiles";
import { CHEST_BLESSING_CAP, RECENT_HIT_LIMIT } from "../game/data/constants";
import { DAMAGE_TYPES } from "../game/data/damageTypes";
import { ETYPES } from "../game/data/enemies";
import {
  MAX_DIFFICULTY_TIER,
  STANDARD_VICTORY_WAVE,
  type DifficultyTier,
} from "../game/data/difficulty";
import { DOMAIN, DOMAIN_UPGRADES, type DomainUpgradeId } from "../game/data/domain";
import {
  MAGE_CASTS_PER_ELEMENT,
  MAGE_ELEMENT_ORDER,
  MAGE_REACTIONS,
  MAGE_STAFF_UPGRADES,
  STAFF_LEVELS,
  elementOfChoice,
  type MageElement,
  type MageReactionId,
  type MageSuit,
  type MageUpgradeId,
} from "../game/data/elementalMage";
import { MAGE_BALANCE } from "../game/data/mageBalance";
import { WARRIOR_BALANCE } from "../game/data/warriorBalance";
import { LASER_UPGRADES, LASER_XP, type LaserUpgradeId } from "../game/data/laser";
import {
  MISSILE,
  MISSILE_UPGRADES,
  MISSILE_XP,
  type MissileUpgradeId,
} from "../game/data/missile";
import {
  SPECIAL_LEVELS,
  SPECIAL_UPGRADES,
  type SpecialUpgradeId,
} from "../game/data/specialShot";
import { talentMatchesBuild, UPGRADES } from "../game/data/talents";
import {
  getSaveBackend,
  saveErrorMessage,
  type SyncSaveStore,
} from "./SaveBackend";
import {
  isPendingDefeat, isRunId, recordIdentity, type PendingDefeat, type RunIdentity, type RunRecord,
  type StorageService,
} from "./StorageService";
import { copyRunTech, isRunTech, type RunTech } from "../game/meta/techTree";
import { isGrowthSnapshotV5, migrateRunGrowth, type GrowthSnapshotV5 } from "./RunGrowthV5";

export const ACTIVE_RUN_KEY = "pixelrogue_active_run_v1";
export const ACTIVE_RUN_VERSION = 5 as const;
export type ActiveRunSnapshot = GrowthSnapshotV5;
/** 每个旧格式只留一份迁移前的完整原文，供人工恢复。游戏不从备份续玩或补发。 */
export const LEGACY_RUN_BACKUP_KEY = "pixelrogue_active_run_v1_backup";
export const V2_RUN_BACKUP_KEY = "pixelrogue_active_run_v2_backup";
export const V3_RUN_BACKUP_KEY = "pixelrogue_active_run_v3_backup";
export const V4_RUN_BACKUP_KEY = "pixelrogue_active_run_v4_backup";

export function awaitsEndlessChoice(run: Pick<ActiveRunSnapshot, "waveN" | "victory" | "endlessMode">): boolean {
  return run.waveN === STANDARD_VICTORY_WAVE && run.victory && !run.endlessMode;
}
/** 断点格式与成长表分别演进。v1 没有卡表或经验表版本，不能推定为 v317。 */
export type ProgressionSource = "v1-unknown" | "v317";

/** 同一存档槽在结算失败时只保留终局凭据。此类型不含可供继续冒险的玩家状态。 */
interface DefeatSlot {
  edition?: "web-demo";
  v: typeof ACTIVE_RUN_VERSION;
  kind: "pending-defeat";
  record: PendingDefeat;
}

type RunSlot = ActiveRunSnapshot | DefeatSlot;

export type PlayableProfession = Exclude<Profession, "common">;
export type MageElementPickKind = "first" | "second" | "third" | "grandmaster";
export type MageElementQueueKind = Exclude<MageElementPickKind, "first">;

export interface SavedMageDamage {
  body: number;
  refract: number;
  reaction: Record<MageReactionId, number>;
}

export interface SavedAttrChoice {
  stat: StatId;
  key?: string;
  group: AttrGroup;
  stage: ModifierStage;
  prof?: Profession;
  shooterWeapon?: ShooterWeapon;
  mageWeapon?: MageWeapon;
  rarity: number;
  value: number;
  text: string;
  label: string;
  hint?: string;
}

export interface SavedSlot {
  name: string;
  used: boolean;
}

export interface RunSnapshotBase {
  edition?: "web-demo";
  v: 4 | 5;
  /** 仅 W30 胜利未选无尽时为数字，已含本波治疗效率。余药已结算，不存地面掉落。 */
  pendingRestHeal: number | null;
  progressionSource: ProgressionSource;
  /** 没学过主路线且没有打开普通天赋候选时省略。比较页和改选草稿不写入。 */
  talentRoute?: TalentRouteState;
  runId?: string;
  /** 旧断点缺省时禁用机关，不推算过去阶段的残片。 */
  tech?: RunTech;
  savedAt: number;
  prof: PlayableProfession;
  warriorStyle: WarriorStyle;
  shooterWeapon: ShooterWeapon;
  mageWeapon: MageWeapon;
  difficultyTier: DifficultyTier;
  fateTax: boolean;
  victory: boolean;
  endlessMode: boolean;
  runRecordTimestamp: number | null;
  waveN: number;
  time: number;
  kills: number;
  killLog: Record<string, number>;
  qualityScore: number;
  potionMaxHpGrow: number;
  attrMilestoneWave: number;
  attrGrantedThisWave: number;
  waveTalentGiven: boolean;
  player: {
    hp: number;
    lvl: number;
    xp: number;
    xpNext: number;
    picks: string[];
    upCounts: Record<string, number>;
  };
  attributePicks: AttributePoint[];
  rest: {
    /** 普通冲刺逐格回充，三段斩的三个共用格分别计时。只记录休整时的读数。 */
    dash: { charges: number; recharge: number } | [number, number, number];
    bpMode: Panel;
    pendingLevels: number;
    attributePoints: number;
    attrPicks: number;
    attrQualityBoosts: number;
    boxPicks: number;
    attrChoices: SavedAttrChoice[];
    attrRefreshUsed: boolean;
    slots: SavedSlot[];
  };
  weapons: {
    special: {
      level: number;
      xp: number;
      upgrades: SpecialUpgradeId[];
      shotCounter: number;
      specialShotCount: number;
      specialLoaded: boolean;
      coldReadReady?: boolean;
      aftertoneReady?: boolean;
    };
    laser: {
      level: number;
      xp: number;
      upgrades: LaserUpgradeId[];
    };
    missile: {
      level: number;
      xp: number;
      upgrades: MissileUpgradeId[];
      rounds: number;
      ammo?: number;
    };
    mage: {
      elements: MageElement[];
      staffLevel: number;
      staffXp: number;
      wheelIndex: number;
      castsInPhase: number;
      charge?: number;
      suit: MageSuit | null;
      mainElement: MageElement | null;
      subOrder: MageElement[];
      reactionIds: MageReactionId[];
      reactionUnlockLevels: number[];
      elementPickLevels: number[];
      upgrades: MageUpgradeId[];
      elementPickPending: MageElementPickKind | null;
      elementPickQueue: MageElementQueueKind[];
    };
    /** 非限时的挥刀、积势、三段斩和护盾进度。早期 v1 断点没有此组。 */
    warrior?: {
      katanaXp?: number;
      /** 缺省沿用旧单修候选。开发版的分流机会与保持单修只在新局登记。 */
      katanaRoute?: KatanaRoute;
      ultimateEnergy?: number;
      clarityCount?: number;
      clarityT?: number;
      swingCount: number;
      chainCount: number;
      iaiStacks: number;
      iaiDist: number;
      triDashStage: number;
      shield: number;
      shieldCd: number;
    };
    domain: {
      level: number;
      xp: number;
      upgrades: DomainUpgradeId[];
    };
  };
  stats: {
    /** 早期 v1 断点只有整局累计值。 */
    waveResult?: { elapsed: number; kills: number; damageTaken: number; hpLoss?: number; obeliskReward?: ObeliskReward };
    dmgBy: DamageTotals;
    waveStartDamage: DamageTotals;
    /** 旧断点恢复当波三项均为 null。只有从第一波起算才有整局有效扣血。 */
    effectiveDmgBy: DamageTotals | null;
    waveStartEffectiveDamage: DamageTotals | null;
    effectiveFromWave: number | null;
    mageDmgBy: SavedMageDamage;
    mageWaveStartDmgBy: SavedMageDamage;
    runDamageTaken: number;
    runDamageTakenByCause: Record<DamageCause, number>;
    /** v329 起按实际损血单独记账。起算波独立于对敌伤害和成长版本。 */
    hpLoss?: PlayerHpLoss;
    runRecentHits?: DamageTakenEvent[];
    runHighestHit: { amount: number; source: DamageSource };
    runEliteKills: number;
    runBossKills: number;
  };
}

/** 旧存档没有局标识。区分已有战绩的通关时间与普通休整点，确保再次读取同一旧档可认回战绩。 */
export function checkpointRunId(snapshot: RunSnapshotBase): string {
  if (snapshot.runId) return snapshot.runId;
  return snapshot.runRecordTimestamp === null
    ? `legacy-s${Math.trunc(snapshot.savedAt)}`
    : `legacy-r${snapshot.runRecordTimestamp}`;
}

export interface ActiveRunSummary {
  tech?: RunTech;
  runId: string;
  runRecordTimestamp: number | null;
  savedAt: number;
  waveN: number;
  lvl: number;
  prof: PlayableProfession;
  warriorStyle: WarriorStyle;
  shooterWeapon: ShooterWeapon;
  mageWeapon: MageWeapon;
  difficultyTier: DifficultyTier;
  fateTax: boolean;
  endlessMode: boolean;
  victory: boolean;
  /** 只有通关断点缺登记时间时才需要核对，不能据此推断战绩一定不存在。 */
  checkVictory?: true;
}

type RunBuild = Pick<ActiveRunSnapshot, "warriorStyle" | "shooterWeapon" | "mageWeapon" | "difficultyTier" | "fateTax">;

export function runIdentity(build: RunBuild & { prof: Profession }, runId: string, registeredAt: number | null): RunIdentity {
  const weapon = build.prof === "shooter" ? build.shooterWeapon : build.prof === "mage" ? build.mageWeapon
    : build.prof === "warrior" ? build.warriorStyle : undefined;
  return { runId, registeredAt, prof: build.prof, weapon, difficulty: build.difficultyTier, fateTax: build.fateTax };
}

export function checkpointIdentity(data: ActiveRunSnapshot | ActiveRunSummary): RunIdentity {
  return runIdentity(data, "player" in data ? checkpointRunId(data) : data.runId, data.runRecordTimestamp);
}

function slotIdentity(slot: RunSlot): RunIdentity {
  return "kind" in slot ? recordIdentity(slot.record) : checkpointIdentity(slot);
}

const VALID_PLAYABLE_PROFESSIONS: Record<PlayableProfession, true> = {
  shooter: true,
  mage: true,
  warrior: true,
};

const VALID_PROFESSIONS: Record<Profession, true> = {
  shooter: true,
  mage: true,
  warrior: true,
  common: true,
};

const VALID_WARRIOR_STYLES: Record<WarriorStyle, true> = {
  katana: true,
  greatsword: true,
};

const VALID_SHOOTER_WEAPONS: Record<ShooterWeapon, true> = {
  charged: true,
  laser: true,
  missile: true,
};

const VALID_MAGE_WEAPONS: Record<MageWeapon, true> = {
  arcane: true,
  domain: true,
};

const VALID_ATTR_GROUPS: Record<AttrGroup, true> = {
  offense: true,
  defense: true,
  special: true,
  utility: true,
};

const VALID_MODIFIER_STAGES: Record<ModifierStage, true> = {
  flat: true,
  percent: true,
  final: true,
};

const VALID_PANELS: Record<Exclude<Panel, null>, true> = {
  level: true,
  rest: true,
  box: true,
  attr: true,
};

const VALID_ELEMENT_PICKS: Record<MageElementPickKind, true> = {
  first: true,
  second: true,
  third: true,
  grandmaster: true,
};

const VALID_ELEMENT_QUEUE: Record<MageElementQueueKind, true> = {
  second: true,
  third: true,
  grandmaster: true,
};

const VALID_MAGE_SUITS: Record<MageSuit, true> = {
  A: true,
  B: true,
};

const VALID_DAMAGE_CAUSES: Record<DamageCause, true> = {
  contact: true,
  projectile: true,
  explosion: true,
  dot: true,
  unknown: true,
};

const DAMAGE_SOURCE_MAP: Record<DamageSource, true> = {
  bullet: true,
  reflect: true,
  shock: true,
  orbit: true,
  chain: true,
  meteor: true,
  explode: true,
  thorns: true,
  burn: true,
  melee: true,
  cast: true,
  element: true,
  reaction: true,
  laser: true,
  missileMain: true,
  missileSwarm: true,
  missileArc: true,
  missileBurn: true,
  iai: true,
  blades: true,
  shadow: true,
  shadowCross: true,
  shadowRush: true,
  shadowSever: true,
  shadowReturn: true,
  shadowWeave: true,
  shadowSwap: true,
  qi: true,
  fissure: true,
  tri: true,
  domain: true,
};

const DAMAGE_SOURCES = Object.keys(DAMAGE_SOURCE_MAP) as DamageSource[];
const OPTIONAL_DAMAGE_SOURCES: ReadonlySet<DamageSource> = new Set<OptionalDamageSource>([
  "domain", "blades", "shadow", "shadowCross", "shadowRush", "shadowReturn", "shadowSever", "shadowWeave", "shadowSwap",
]);
const DAMAGE_CAUSE_KEYS = Object.keys(VALID_DAMAGE_CAUSES) as DamageCause[];
const INCOMING_SKILL_IDS = new Set<string>([
  ...Object.values(ENEMY_ATTACK_PROFILES),
  ...Object.values(HOSTILE_ATTACK_PROFILES),
  ...Object.values(BOSS_ATTACK_PROFILES),
].map((profile) => profile.skillId));
const MAGE_ELEMENT_SET: ReadonlySet<string> = new Set(MAGE_ELEMENT_ORDER);
const MAGE_REACTION_KEYS = Object.keys(MAGE_REACTIONS) as MageReactionId[];
const MAGE_REACTION_SET: ReadonlySet<string> = new Set(MAGE_REACTION_KEYS);
const MAGE_UPGRADE_SET: ReadonlySet<string> = new Set(MAGE_STAFF_UPGRADES.map((u) => u.id));
const SPECIAL_UPGRADE_SET: ReadonlySet<string> = new Set(SPECIAL_UPGRADES.map((u) => u.id));
const LASER_UPGRADE_SET: ReadonlySet<string> = new Set(LASER_UPGRADES.map((u) => u.id));
const MISSILE_UPGRADE_SET: ReadonlySet<string> = new Set(MISSILE_UPGRADES.map((u) => u.id));
const DOMAIN_UPGRADE_SET: ReadonlySet<string> = new Set(DOMAIN_UPGRADES.map((u) => u.id));
const STAT_ID_SET: ReadonlySet<string> = new Set([...STAT_IDS, ...KEYED_STAT_FAMILIES]);
const KEYED_STAT_SET: ReadonlySet<string> = new Set(KEYED_STAT_FAMILIES);
/** 仅在读取旧太刀断点时接受。每张已学卡补选一次，候选本身不补。 */
const RETIRED_KATANA_TALENTS = [
  "斩浪", "居合·迅", "居合·极",
  "流·初", "流·续", "流·极", "居合", "一闪", "居合·连闪", "居合·折返",
  "居合·残刃", "护刃", "刃返", "刃轮", "残心", "连斩",
];
function isRetiredKatanaTalent(name: unknown): boolean {
  return typeof name === "string" && RETIRED_KATANA_TALENTS.includes(name);
}

const TALENT_BY_NAME: ReadonlyMap<string, Talent> = new Map(UPGRADES.map((u) => [u.n, u]));

function attrDefKey(def: {
  group: AttrGroup;
  stat: StatId;
  key?: string;
  prof?: Profession;
  shooterWeapon?: ShooterWeapon;
  mageWeapon?: MageWeapon;
}): string {
  return [
    def.group,
    def.stat,
    def.key ?? "",
    def.prof ?? "",
    def.shooterWeapon ?? "",
    def.mageWeapon ?? "",
  ].join("|");
}

const ATTR_DEF_BY_KEY: ReadonlyMap<string, AttrDef> = new Map(
  ATTR_DEFS.map((def) => [attrDefKey(def), def]),
);

const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasKey<T extends string>(
  map: Record<T, true>,
  value: unknown,
): value is T {
  return typeof value === "string" && Object.hasOwn(map, value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonNegNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

/** 最高为 1 级三段斩。已花格子的旧周期不会随升级缩短。 */
function isDashTime(value: unknown): value is number {
  return isNonNegNumber(value) && value <= WARRIOR_BALANCE.triDash.cdLv1;
}

function isPosNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

function isIntInRange(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return isFiniteNumber(value) && Number.isInteger(value) && value >= min && value <= max;
}

function isUniqueStringArrayInSet(value: unknown, set: ReadonlySet<string>, maxLen?: number): value is string[] {
  if (!Array.isArray(value)) return false;
  if (maxLen !== undefined && value.length > maxLen) return false;
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || !set.has(item) || seen.has(item)) return false;
    seen.add(item);
  }
  return true;
}

function isValidDamageTotals(value: unknown): value is DamageTotals {
  if (!isPlainObject(value)) return false;
  if (!Object.keys(value).every(key => hasKey(DAMAGE_SOURCE_MAP, key))) return false;
  let total = 0;
  for (const key of DAMAGE_SOURCES) {
    const amount = value[key];
    if (amount === undefined && OPTIONAL_DAMAGE_SOURCES.has(key)) continue;
    if (!isNonNegNumber(amount)) return false;
    total += amount;
  }
  return Number.isFinite(total);
}

function isValidDamageReport(stats: Record<string, unknown>, wave: unknown): boolean {
  const { dmgBy, waveStartDamage, effectiveDmgBy, waveStartEffectiveDamage, effectiveFromWave } = stats;
  if (!isValidDamageTotals(dmgBy) || !isValidDamageTotals(waveStartDamage)) return false;
  for (const key of DAMAGE_SOURCES) {
    if (!reachesDamageThreshold(dmgBy[key] ?? 0, waveStartDamage[key] ?? 0)) return false;
  }
  if (effectiveFromWave === null)
    return effectiveDmgBy === null && waveStartEffectiveDamage === null;
  if (!isIntInRange(wave, 1) || !isIntInRange(effectiveFromWave, 1, wave) ||
      !isValidDamageTotals(effectiveDmgBy) || !isValidDamageTotals(waveStartEffectiveDamage)) return false;
  for (const key of DAMAGE_SOURCES) {
    const settled = dmgBy[key] ?? 0, start = waveStartDamage[key] ?? 0;
    const effective = effectiveDmgBy[key] ?? 0, before = waveStartEffectiveDamage[key] ?? 0;
    // DEV 复活或回跳起算波时保留本局累计，波初可能已有扣血。
    if (!import.meta.env.DEV && effectiveFromWave === wave && before > 0) return false;
    // 只有从第一波就开始记录时，旧来源的键才一定成对存在，且会写入整局战绩。
    if (effectiveFromWave === 1 &&
        (Object.hasOwn(dmgBy, key) !== Object.hasOwn(effectiveDmgBy, key) ||
         Object.hasOwn(waveStartDamage, key) !== Object.hasOwn(waveStartEffectiveDamage, key))) return false;
    if (!reachesDamageThreshold(effective, before) || !reachesDamageThreshold(settled, effective) ||
        !reachesDamageThreshold(start, before)) return false;
    // 以原累计值的精度比较本波差额，避免两个大数相减放大舍入误差。
    if (!reachesDamageThreshold(settled, start + (effective - before))) return false;
  }
  return true;
}

function isValidMageDamage(value: unknown): value is SavedMageDamage {
  if (!isPlainObject(value)) return false;
  if (!isNonNegNumber(value.body) || !isNonNegNumber(value.refract)) return false;
  if (!isPlainObject(value.reaction)) return false;
  for (const id of MAGE_REACTION_KEYS) {
    if (!isNonNegNumber(value.reaction[id])) return false;
  }
  return true;
}

function isValidDamageByCause(value: unknown): value is Record<DamageCause, number> {
  if (!isPlainObject(value)) return false;
  for (const cause of DAMAGE_CAUSE_KEYS) {
    if (!isNonNegNumber(value[cause])) return false;
  }
  return true;
}

function isValidRecentHits(
  value: unknown, time: number, wave: number, loss?: PlayerHpLoss, waveLoss?: number,
): value is DamageTakenEvent[] {
  if (!Array.isArray(value) || value.length > RECENT_HIT_LIMIT) return false;
  const recent = emptyHpLoss(1).byCause;
  let current = 0;
  let previousTime = 0;
  for (const hit of value) {
    if (!isPlainObject(hit) || !isNonNegNumber(hit.t) || hit.t < previousTime || hit.t > time) return false;
    previousTime = hit.t;
    if (hit.wave !== undefined && !isIntInRange(hit.wave, 1, wave)) return false;
    if (!isNonNegNumber(hit.amount) || !isPosNumber(hit.hpBefore)) return false;
    if (!hasKey(VALID_DAMAGE_CAUSES, hit.cause)) return false;
    if (loss && hit.wave !== undefined && hit.wave >= loss.fromWave) {
      if (!validHitOutcome(hit.outcome, hit.hpBefore, hit.amount)) return false;
      recent[hit.cause] += hit.outcome.hpLoss;
      if (!reachesDamageThreshold(loss.byCause[hit.cause], recent[hit.cause])) return false;
      if (hit.wave === wave) current += hit.outcome.hpLoss;
    } else if (hit.outcome !== undefined || loss?.fromWave === 1) return false;
    if (typeof hit.type !== "string" || !Object.hasOwn(DAMAGE_TYPES, hit.type)) return false;
    if (hit.form !== "melee" && hit.form !== "ranged" && hit.form !== "spell" && hit.form !== "other") return false;
    if (hit.sourceType !== undefined &&
        (typeof hit.sourceType !== "string" || !Object.hasOwn(ETYPES, hit.sourceType))) return false;
    if (hit.sourceElite !== undefined && typeof hit.sourceElite !== "boolean") return false;
    if (hit.skillId !== undefined &&
        (typeof hit.skillId !== "string" || !INCOMING_SKILL_IDS.has(hit.skillId))) return false;
    if (hit.viaSummon !== undefined &&
        (typeof hit.viaSummon !== "boolean" || hit.skillId !== BOSS_ATTACK_PROFILES.chain.skillId)) return false;
  }
  // DEV 可以带着旧记录反复跳到同一波，不能用波号认定都是本次战斗。
  if (!import.meta.env.DEV && loss && waveLoss !== undefined &&
      !reachesDamageThreshold(loss.total, loss.total - waveLoss + current)) return false;
  return true;
}

function isValidAttributePoint(value: unknown): value is AttributePoint {
  if (!isPlainObject(value)) return false;
  if (typeof value.stat !== "string" || !STAT_ID_SET.has(value.stat)) return false;
  if (!hasKey(VALID_MODIFIER_STAGES, value.stage)) return false;
  if (!isFiniteNumber(value.value)) return false;
  if (value.stage === "percent" && value.value <= -1) return false;
  if (value.stage === "final" && value.value <= 0) return false;
  const keyed = KEYED_STAT_SET.has(value.stat);
  if (keyed) {
    if (typeof value.key !== "string" || value.key.length === 0) return false;
  } else if (value.key !== undefined) {
    return false;
  }
  return true;
}

function isValidSavedAttrChoice(value: unknown): value is SavedAttrChoice {
  if (!isPlainObject(value)) return false;
  if (typeof value.stat !== "string" || !STAT_ID_SET.has(value.stat)) return false;
  if (!hasKey(VALID_ATTR_GROUPS, value.group)) return false;
  if (!hasKey(VALID_MODIFIER_STAGES, value.stage)) return false;
  if (value.key !== undefined && (typeof value.key !== "string" || value.key.length === 0)) {
    return false;
  }
  if (value.prof !== undefined && !hasKey(VALID_PROFESSIONS, value.prof)) return false;
  if (value.shooterWeapon !== undefined && !hasKey(VALID_SHOOTER_WEAPONS, value.shooterWeapon)) {
    return false;
  }
  if (value.mageWeapon !== undefined && !hasKey(VALID_MAGE_WEAPONS, value.mageWeapon)) {
    return false;
  }
  if (!isIntInRange(value.rarity, 0, 3)) return false;
  if (!isNonNegNumber(value.value)) return false;
  if (value.stage === "final" && value.value <= 0) return false;
  if (typeof value.text !== "string" || typeof value.label !== "string") return false;
  if (value.hint !== undefined && typeof value.hint !== "string") return false;
  const lookupKey = attrDefKey({
    group: value.group,
    stat: value.stat as StatId,
    ...(value.key !== undefined ? { key: value.key } : {}),
    ...(value.prof !== undefined ? { prof: value.prof } : {}),
    ...(value.shooterWeapon !== undefined ? { shooterWeapon: value.shooterWeapon } : {}),
    ...(value.mageWeapon !== undefined ? { mageWeapon: value.mageWeapon } : {}),
  });
  return ATTR_DEF_BY_KEY.has(lookupKey);
}

function isValidSavedSlot(
  value: unknown,
  allowElementChoice: boolean,
): value is SavedSlot {
  if (!isPlainObject(value)) return false;
  if (typeof value.name !== "string" || typeof value.used !== "boolean") return false;
  if (allowElementChoice) return elementOfChoice(value.name) !== null;
  return TALENT_BY_NAME.has(value.name);
}

function isValidKillLog(value: unknown): value is Record<string, number> {
  if (!isPlainObject(value)) return false;
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(k) || !isIntInRange(v, 0)) return false;
  }
  return true;
}

function isValidUpCounts(value: unknown): value is Record<string, number> {
  if (!isPlainObject(value)) return false;
  for (const [name, count] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(name)) return false;
    const talent = TALENT_BY_NAME.get(name);
    if (!talent) return false;
    if (!isIntInRange(count, 0, talent.max)) return false;
  }
  return true;
}

type SavedBuild = Pick<ActiveRunSnapshot, "prof" | "warriorStyle" | "shooterWeapon" | "mageWeapon">;

type ValidatedSummary = SavedBuild & Pick<ActiveRunSnapshot, "waveN" | "victory" | "endlessMode" | "difficultyTier" | "tech">;
function isValidSummaryFields(data: Record<string, unknown>): data is Record<string, unknown> & ValidatedSummary {
  if (data.v !== 4 && data.v !== ACTIVE_RUN_VERSION) return false;
  if (data.runId !== undefined && !isRunId(data.runId)) return false;
  if (!isPosNumber(data.savedAt)) return false;
  if (!hasKey(VALID_PLAYABLE_PROFESSIONS, data.prof)) return false;
  if (!hasKey(VALID_WARRIOR_STYLES, data.warriorStyle)) return false;
  if (!hasKey(VALID_SHOOTER_WEAPONS, data.shooterWeapon)) return false;
  if (!hasKey(VALID_MAGE_WEAPONS, data.mageWeapon)) return false;
  if (!isIntInRange(data.difficultyTier, 0, MAX_DIFFICULTY_TIER)) return false;
  if (typeof data.fateTax !== "boolean") return false;
  if (typeof data.victory !== "boolean") return false;
  if (typeof data.endlessMode !== "boolean") return false;
  if (!isIntInRange(data.waveN, 1)) return false;
  if (data.endlessMode && !data.victory) return false;
  if (data.tech !== undefined &&
      (!isRunId(data.runId) || !isRunTech(data.tech, data.waveN, data.victory))) return false;
  if (data.victory && data.waveN < STANDARD_VICTORY_WAVE) return false;
  if (!isPlainObject(data.player) || !isIntInRange(data.player.lvl, 1)) return false;
  return true;
}

type SavedTalentBuild = SavedBuild & {
  domainUpgrades: readonly string[];
  mageElements: readonly string[];
  mageReactionIds: readonly string[];
};

/** 只核对可由持久来源证明的前置与互斥，不回放获得效果或因本次读档再抽卡。 */
function validTalentHistory(build: SavedTalentBuild, picks: readonly string[], name: string): boolean {
  const u = TALENT_BY_NAME.get(name);
  if (!u || !talentMatchesBuild(u, build) || u.hidden || u.retired) return false;
  if (u.requiresDomainUpgrade && !build.domainUpgrades.includes(u.requiresDomainUpgrade)) return false;
  if (u.mageMinElements && build.mageElements.length < u.mageMinElements) return false;
  if (u.mageRequiresReaction && !build.mageReactionIds.includes(u.mageRequiresReaction)) return false;
  if (u.requires && !picks.includes(u.requires)) return false;
  if (u.chainAlternatives && !u.chainAlternatives.some(n => picks.includes(n))) return false;
  const bypass = u.variant && picks.some(n => TALENT_BY_NAME.get(n)?.variantBypass === u.variant);
  return !picks.some(n => {
    const previous = TALENT_BY_NAME.get(n);
    return previous?.excludes?.includes(name) || u.excludes?.includes(n) ||
      (u.variant && !bypass && previous?.variant === u.variant);
  });
}

/** 仍有不依赖闪避、元素或武器解锁的可学卡时，新局不可能已经因空池产生欠选。 */
export function hasUnconditionalTalent(run: RunSnapshotBase): boolean {
  const { picks } = run.player;
  const build = { ...run, domainUpgrades: [], mageElements: [], mageReactionIds: [] };
  return UPGRADES.some(card => !card.req && !card.requires && !card.chainAlternatives &&
    !picks.includes(card.n) && validTalentHistory(build, picks, card.n) &&
    canTakeRouteCard({ legacyIon: false }, picks, card.n));
}

function validTalentRoutes(
  build: SavedTalentBuild, state: unknown, picks: readonly string[], group: readonly SavedSlot[] | null,
): boolean {
  if (build.prof === "warrior" && build.warriorStyle === "katana") return state === undefined;
  for (const [index, name] of picks.entries())
    if (!validTalentHistory(build, picks.slice(0, index), name)) return false;
  if (state === undefined) return !group && !picks.some(findTalentRoute);
  if (!isPlainObject(state) || typeof state.legacyIon !== "boolean") return false;
  if (state.legacyIon && (!picks.includes("离子战斗部") || picks.includes("雷爆攻坚"))) return false;
  const extra = learnedFinals(picks).slice(TALENT_FINAL_LIMIT);
  if (extra.length ? !Array.isArray(state.legacyFinals) || state.legacyFinals.length !== extra.length ||
      state.legacyFinals.some((n, i) => n !== extra[i] || n === "持续追击" || n === "雷爆攻坚") :
      state.legacyFinals !== undefined) return false;
  const routes = progressingRoutes(picks);
  const priority = routes.find(route => route.first[0] === state.priority);
  if (routes.length ? !priority : state.priority !== null) return false;
  if (state.guarantee !== null &&
      (group || !priority || state.guarantee !== nextRouteStep(priority, picks))) return false;
  const round = state.round;
  // 有旧原组时所有已学都来自旧版。超额终阶也不可能与新增终阶共存。
  const oldGroup = isPlainObject(round) && round.complete === false;
  if ((oldGroup || extra.length) && (picks.includes("持续追击") || picks.includes("雷爆攻坚"))) return false;
  if (oldGroup && picks.includes("离子战斗部") && !state.legacyIon) return false;
  if (!group) return round === null;
  if (!group.length || group.length > 3 || new Set(group.map(slot => slot.name)).size !== group.length ||
      !isPlainObject(round) || typeof round.complete !== "boolean" || !Array.isArray(round.legacySlots)) return false;
  const legacy = new Set<number>();
  for (const original of round.legacySlots) {
    if (round.complete || !isPlainObject(original) || !isIntInRange(original.index, 0, group.length - 1) ||
        legacy.has(original.index) || original.name !== group[original.index].name || original.used !== group[original.index].used ||
        original.name === "持续追击" || original.name === "雷爆攻坚") return false;
    legacy.add(original.index);
  }
  const eligible = new Set(round.complete ? routes.map(route => nextRouteStep(route, picks)) : []);
  if (!Array.isArray(round.eligible) || round.eligible.length !== eligible.size ||
      !isUniqueStringArrayInSet(round.eligible, eligible) || !Array.isArray(round.seen) ||
      !isUniqueStringArrayInSet(round.seen, eligible)) return false;
  const seen = new Set(round.seen);
  const slots = new Map<string, boolean>();
  const current = new Set<string>();
  for (const [i, { name, used }] of group.entries()) {
    const key = talentSlotKey(name), old = legacy.has(i);
    if (!validTalentHistory(build, picks, name) || picks.includes(name) ||
        !canTakeRouteCard({ legacyIon: state.legacyIon }, picks, name, old)) return false;
    // 旧组可以同时保有「贯穿轨迹」和「齐射」，换出后不再生成两个同路线格。
    if (!old && ((!round.complete && !used) || name !== key)) return false;
    if (slots.has(key) && (!old || !slots.get(key))) return false;
    slots.set(key, old);
    if (eligible.has(key)) current.add(key);
  }
  for (const key of current) if (!seen.has(key)) return false;
  return seen.size - current.size <= group.filter(slot => slot.used).length;
}

export function isActiveRunSnapshot(value: unknown): value is ActiveRunSnapshot {
  return isGrowthSnapshotV5(value) && (!IS_DEMO || (
    value.edition === "web-demo" && value.prof === "shooter" && isWeaponAvailable(value.shooterWeapon) &&
    value.difficultyTier === 0 && value.fateTax === false && !("pendingShards" in value) &&
    (!value.tech || (value.tech.pure && !value.tech.enabled.length && !value.tech.pending.length && !value.tech.paid.length)) &&
    value.victory === (value.waveN >= STANDARD_VICTORY_WAVE) &&
    (value.waveN <= STANDARD_VICTORY_WAVE || value.endlessMode)
  ));
}

export function isRunSnapshotBase(value: unknown, readLegacy = false): value is RunSnapshotBase {
  if (!isPlainObject(value)) return false;
  if (!isValidSummaryFields(value)) return false;
  if (awaitsEndlessChoice(value)) {
    if (!isNonNegNumber(value.pendingRestHeal) ||
        value.pendingRestHeal > restHealingAmount(ATTRIBUTE_CAPS.regen, value.waveN, value.difficultyTier)) return false;
  } else if (value.pendingRestHeal !== null) return false;
  if (value.progressionSource !== "v1-unknown" && value.progressionSource !== "v317") return false;
  if (!readLegacy && !isRunId(value.runId)) return false;
  // 只有通关后续玩才允许更新同一条战绩，普通局不应引用过往记录。
  if (value.runRecordTimestamp !== null &&
      (!value.victory || !isIntInRange(value.runRecordTimestamp, 1))) return false;
  if (!isNonNegNumber(value.time)) return false;
  if (!isIntInRange(value.kills, 0)) return false;
  if (!isValidKillLog(value.killLog)) return false;
  if (!isFiniteNumber(value.qualityScore)) return false;
  if (!isNonNegNumber(value.potionMaxHpGrow)) return false;
  if (!isIntInRange(value.attrMilestoneWave, 0)) return false;
  if (!isIntInRange(value.attrGrantedThisWave, 0)) return false;
  if (typeof value.waveTalentGiven !== "boolean") return false;

  const player = value.player as Record<string, unknown>;
  if (!isPosNumber(player.hp)) return false;
  if (!isNonNegNumber(player.xp)) return false;
  if (!isPosNumber(player.xpNext)) return false;
  const katana = value.prof === "warrior" && value.warriorStyle === "katana";
  // 同名旧卡仍按 v256 补选。新版即便尚未拿到终极，也明确保存 0 点。
  const currentKatana = isPlainObject(value.weapons) && isPlainObject(value.weapons.warrior)
    && value.weapons.warrior.ultimateEnergy !== undefined;
  const legacyKatana = readLegacy && katana && !currentKatana;
  if (!Array.isArray(player.picks) || !player.picks.every((n) =>
    typeof n === "string" && (TALENT_BY_NAME.has(n) || (legacyKatana && isRetiredKatanaTalent(n))))) return false;
  if (katana && player.picks.some(n => {
    const card = TALENT_BY_NAME.get(n);
    return card && !talentMatchesBuild(card, value);
  })) return false;
  if (legacyKatana && isPlainObject(player.upCounts)) {
    const current = { ...player.upCounts };
    for (const name of RETIRED_KATANA_TALENTS) {
      const count = current[name] === undefined ? 0 : current[name];
      if (!isIntInRange(count, 0, 1) || count !== player.picks.filter(n => n === name).length) return false;
      delete current[name];
    }
    if (!isValidUpCounts(current)) return false;
  } else if (!isValidUpCounts(player.upCounts)) return false;
  if (currentKatana && !katana) return false;
  if (!isPlainObject(player.upCounts)) return false;
  const counts = new Map<string, number>();
  for (const name of player.picks) counts.set(name, (counts.get(name) ?? 0) + 1);
  for (const [name, count] of counts) if (player.upCounts[name] !== count) return false;
  for (const [name, count] of Object.entries(player.upCounts)) if ((counts.get(name) ?? 0) !== count) return false;
  for (const name of [SHADOW_CORE, ...SHADOW_ADVANCED_NAMES, ...SHADOW_ARTS, "雷光一闪", "居合·折返", "居合·残刃", "神速", "千刃"]) {
    const count = player.picks.filter(pick => pick === name).length;
    if (count > 1 || count !== (player.upCounts[name] ?? 0) || (count && !katana)) return false;
  }
  const has = (name: string) => (player.picks as string[]).includes(name);
  if (SHADOW_ADVANCED_NAMES.some(has) && !has(SHADOW_CORE)) return false;
  const paired = has(SHADOW_CORE) && has("雷光一闪");
  if (has(SHADOW_CORE) && (!SHADOW_ENABLED || !currentKatana)) return false;
  if (!currentKatana && !legacyKatana && (has("居合·折返") || has("居合·残刃"))) return false;
  const speedArts = Number(has("神速")) + Number(has("千刃"));
  const shadowArts = SHADOW_ARTS.filter(has).length;
  const arts = speedArts + shadowArts;
  if (speedArts > 1 || shadowArts > 1 || (arts && !currentKatana)) return false;
  if (shadowArts && (!has(SHADOW_CORE) || !SHADOW_ADVANCED_NAMES.every(has))) return false;

  if (!Array.isArray(value.attributePicks) || !value.attributePicks.every(isValidAttributePoint)) {
    return false;
  }

  if (!isPlainObject(value.weapons)) return false;
  const weapons = value.weapons;

  if (!isPlainObject(weapons.special)) return false;
  const special = weapons.special;
  if (!isIntInRange(special.level, 1, SPECIAL_LEVELS.length)) return false;
  if (!isNonNegNumber(special.xp)) return false;
  if (!isUniqueStringArrayInSet(special.upgrades, SPECIAL_UPGRADE_SET)) return false;
  if (!isIntInRange(special.shotCounter, 0)) return false;
  if (!isIntInRange(special.specialShotCount, 0)) return false;
  if (typeof special.specialLoaded !== "boolean") return false;
  if (special.coldReadReady !== undefined && typeof special.coldReadReady !== "boolean") return false;
  if (special.aftertoneReady !== undefined && typeof special.aftertoneReady !== "boolean") return false;

  if (!isPlainObject(weapons.laser)) return false;
  const laser = weapons.laser;
  if (!isIntInRange(laser.level, 1, LASER_XP.length)) return false;
  if (!isNonNegNumber(laser.xp)) return false;
  if (!isUniqueStringArrayInSet(laser.upgrades, LASER_UPGRADE_SET)) return false;

  if (!isPlainObject(weapons.missile)) return false;
  const missile = weapons.missile;
  if (!isIntInRange(missile.level, 1, MISSILE_XP.length)) return false;
  if (!isNonNegNumber(missile.xp)) return false;
  if (!isUniqueStringArrayInSet(missile.upgrades, MISSILE_UPGRADE_SET)) return false;
  if (!isIntInRange(missile.rounds, 0)) return false;
  if (missile.ammo !== undefined && !isIntInRange(missile.ammo, 0, MISSILE.ammoCap)) return false;

  if (!isPlainObject(weapons.mage)) return false;
  const mage = weapons.mage;
  if (!isUniqueStringArrayInSet(mage.elements, MAGE_ELEMENT_SET, 3)) return false;
  if (!isIntInRange(mage.staffLevel, 1, STAFF_LEVELS.length)) return false;
  if (!isNonNegNumber(mage.staffXp)) return false;
  if (!isIntInRange(mage.wheelIndex, 0)) return false;
  if (!isIntInRange(mage.castsInPhase, 0, MAGE_CASTS_PER_ELEMENT - 1)) return false;
  if (mage.charge !== undefined && !isIntInRange(mage.charge, 0, MAGE_BALANCE.chargeFull - 1)) return false;
  if (mage.suit !== null && !hasKey(VALID_MAGE_SUITS, mage.suit)) return false;
  if (mage.mainElement !== null && (typeof mage.mainElement !== "string" || !MAGE_ELEMENT_SET.has(mage.mainElement))) {
    return false;
  }
  if (
    !Array.isArray(mage.subOrder) ||
    (mage.subOrder.length !== 0 && mage.subOrder.length !== 2) ||
    !isUniqueStringArrayInSet(mage.subOrder, MAGE_ELEMENT_SET, 2)
  ) {
    return false;
  }
  if (!isUniqueStringArrayInSet(mage.reactionIds, MAGE_REACTION_SET, MAGE_REACTION_KEYS.length)) {
    return false;
  }
  if (
    !Array.isArray(mage.reactionUnlockLevels) ||
    !mage.reactionUnlockLevels.every((lv) => isIntInRange(lv, 0, STAFF_LEVELS.length))
  ) {
    return false;
  }
  if (
    !Array.isArray(mage.elementPickLevels) ||
    !mage.elementPickLevels.every((lv) => isIntInRange(lv, 0, STAFF_LEVELS.length))
  ) {
    return false;
  }
  if (!isUniqueStringArrayInSet(mage.upgrades, MAGE_UPGRADE_SET)) return false;
  if (mage.elementPickPending !== null && !hasKey(VALID_ELEMENT_PICKS, mage.elementPickPending)) {
    return false;
  }
  if (!Array.isArray(mage.elementPickQueue) || !mage.elementPickQueue.every((k) => hasKey(VALID_ELEMENT_QUEUE, k))) {
    return false;
  }

  let savedKatanaXp = 0;
  let katanaRoute: KatanaRoute | undefined;
  if (weapons.warrior !== undefined) {
    const w = weapons.warrior;
    if (!isPlainObject(w) || value.prof !== "warrior") return false;
    if (w.katanaRoute !== undefined) {
      if (!KATANA_BRANCHING_ENABLED || !currentKatana ||
          (w.katanaRoute !== "branch" && w.katanaRoute !== "solo")) return false;
      katanaRoute = w.katanaRoute;
    }
    const clarity = WARRIOR_BALANCE.clarity;
    if (currentKatana) {
      const advanced = Number(has("居合·折返")) + Number(has("居合·残刃"));
      if ((advanced && !has("雷光一闪")) || (speedArts && advanced !== 2)) return false;
      if (!isNonNegNumber(w.ultimateEnergy) || w.ultimateEnergy > arts * WARRIOR_BALANCE.ultimate.cost) return false;
    }
    if (w.clarityCount !== undefined && !isIntInRange(w.clarityCount, 0, clarity.hits - 1)) return false;
    if (w.clarityT !== undefined && (!isNonNegNumber(w.clarityT) || w.clarityT > clarity.duration)) return false;
    if (w.katanaXp !== undefined &&
        (value.warriorStyle !== "katana" || !isIntInRange(w.katanaXp, 0, KATANA_MAX_XP))) return false;
    if (!isIntInRange(w.swingCount, 0, WARRIOR_BALANCE.heavyEvery - 1)) return false;
    savedKatanaXp = w.katanaXp ?? 0;
    if (!isIntInRange(w.chainCount, 0, legacyKatana ? 3 : WARRIOR_BALANCE.katanaChain.maxChain)) return false;
    const iai = WARRIOR_BALANCE.iai;
    // 旧版迅允许积到 12 层。新存档一律遵守现行上限。
    const legacy = legacyKatana && player.picks.includes("居合·迅");
    if (!isIntInRange(w.iaiStacks, 0, legacy ? iai.overflowCap : katanaIaiCap(w.katanaXp ?? 0))) return false;
    // 升级使每层所需距离变短，历史余量可能大于当前步长。
    if (!isNonNegNumber(w.iaiDist) || w.iaiDist >= iai.stepLv1) return false;
    if (!isIntInRange(w.triDashStage, 0, 2)) return false;
    if (!isIntInRange(w.shield, 0) || !isNonNegNumber(w.shieldCd)) return false;
  }

  if (paired) {
    // 两派分别校验前置。只有双修且已取得主终极，才允许再持有副终极。
    if (katanaRoute !== "branch") return false;
    const learned = player.picks;
    const { primary, other } = katanaSchools(learned);
    const joined = learned.indexOf(other.core.n);
    if (!primary.advanced.some(card => learned.slice(0, joined).includes(card.n)) ||
        other.advanced.some(card => learned.slice(0, joined).includes(card.n)) ||
        (arts === 1 && other.arts.some(card => has(card.n)))) return false;
  }

  if (!isPlainObject(weapons.domain)) return false;
  const domain = weapons.domain;
  if (!isIntInRange(domain.level, 1, DOMAIN.maxLevel)) return false;
  if (!isNonNegNumber(domain.xp)) return false;
  if (!isUniqueStringArrayInSet(domain.upgrades, DOMAIN_UPGRADE_SET)) return false;

  if (!isPlainObject(value.rest)) return false;
  const rest = value.rest;
  const dash = rest.dash;
  if (value.prof === "warrior" && value.warriorStyle === "greatsword" && has("三段斩")) {
    if (!Array.isArray(dash) || dash.length !== 3 || !dash.every(isDashTime)) return false;
  } else {
    const capacity = has("连闪") || has("双段疾冲") ? 2 : 1;
    // 刚增加上限、刚返还冷却时，未满格的剩余时间也可以是 0。
    if (!isPlainObject(dash) || Object.keys(dash).length !== 2 ||
        !isIntInRange(dash.charges, 0, capacity) || !isDashTime(dash.recharge) ||
        (dash.charges === capacity && dash.recharge !== 0)) return false;
  }
  if (rest.bpMode !== null && !hasKey(VALID_PANELS, rest.bpMode)) return false;
  if (!isIntInRange(rest.pendingLevels, 0)) return false;
  if (arts === 2 && !secondaryRoundSettled(savedKatanaXp, rest.pendingLevels)) return false;
  if (!isIntInRange(rest.attributePoints, 0)) return false;
  if (!isIntInRange(rest.attrPicks, 0)) return false;
  if (!isIntInRange(rest.attrQualityBoosts, 0, CHEST_BLESSING_CAP)) return false;
  if (!isIntInRange(rest.boxPicks, 0)) return false;
  if (!Array.isArray(rest.attrChoices) || !rest.attrChoices.every(isValidSavedAttrChoice)) {
    return false;
  }
  if (typeof rest.attrRefreshUsed !== "boolean") return false;
  const allowElementSlot = rest.bpMode === "level" && mage.elementPickPending !== null;
  if (!Array.isArray(rest.slots) || !rest.slots.every((s) =>
    (isValidSavedSlot(s, allowElementSlot) && (katana || TALENT_BY_NAME.get(s.name)?.warriorStyle !== "katana")) ||
    (legacyKatana && rest.bpMode === "level" && !allowElementSlot &&
      isPlainObject(s) && isRetiredKatanaTalent(s.name) && typeof s.used === "boolean"))) {
    return false;
  }

  const ordinary = !katana && !allowElementSlot && rest.bpMode === "level";
  if (ordinary && !rest.pendingLevels) return false;
  if (rest.bpMode === "box") {
    if (katana || !rest.boxPicks || !rest.slots.length || rest.slots.length > 3 ||
        new Set(rest.slots.map(s => s.name)).size !== rest.slots.length) return false;
    for (const slot of rest.slots) {
      const card = TALENT_BY_NAME.get(slot.name), level = counts.get(slot.name);
      if (slot.used || !card || !level || level >= card.max || !talentMatchesBuild(card, value)) return false;
    }
  } else if (rest.bpMode !== "level" && rest.slots.length) return false;
  if (katana && rest.slots.some(slot => {
    const card = TALENT_BY_NAME.get(slot.name);
    return card && !talentMatchesBuild(card, value);
  })) return false;
  const build = { ...value, domainUpgrades: domain.upgrades, mageElements: mage.elements, mageReactionIds: mage.reactionIds };
  if (!validTalentRoutes(build, value.talentRoute, player.picks, ordinary ? rest.slots : null)) return false;

  // 老局已跳过的空轮没有槽位；有槽位的局必须与本轮所有合法候选逐张一致。
  if (katanaRoute) {
    if (rest.bpMode === "level") {
      if (!rest.pendingLevels || allowElementSlot) return false;
      const { kind, cards } = katanaDraft(savedKatanaXp, rest.pendingLevels, player.picks, katanaRoute);
      // v300 停在 Lv.13 空白页的旧档仍有一次待选，恢复时由 GameCore 重建候选。
      const legacyBlank = readLegacy && kind === "secondaryUltimate" && !rest.slots.length;
      if (!legacyBlank && (rest.slots.length !== cards.length || rest.slots.some((slot, i) =>
        !isPlainObject(slot) || slot.name !== cards[i].n || slot.used))) return false;
    } else if (rest.slots.length) return false;
  } else if (rest.slots.some(slot => isPlainObject(slot) && slot.name === SHADOW_CORE)) {
    return false;
  } else if (has(SHADOW_CORE) && rest.slots.length) {
    if (rest.bpMode !== "level" || !rest.pendingLevels) return false;
    const missing = shadowChoiceNames(savedKatanaXp, rest.pendingLevels, has);
    if (rest.slots.length !== missing.length || rest.slots.some((slot, i) =>
      !isPlainObject(slot) || slot.name !== missing[i] || slot.used)) return false;
  } else if (rest.slots.some(slot => isPlainObject(slot) && [...SHADOW_ADVANCED_NAMES, ...SHADOW_ARTS].some(name => name === slot.name))) {
    return false;
  }

  if (!isPlainObject(value.stats)) return false;
  const stats = value.stats;
  const result = stats.waveResult;
  if (result !== undefined && (
    !isPlainObject(result) ||
    !isNonNegNumber(result.elapsed) ||
    !isIntInRange(result.kills, 0) ||
    !isNonNegNumber(result.damageTaken) ||
    (result.obeliskReward !== undefined && (
      !value.tech?.enabled.includes("A1") ||
      (result.obeliskReward !== "choice" && result.obeliskReward !== "overflow" &&
        !(value.v === 5 && result.obeliskReward === "carry"))
    ))
  )) return false;
  // 当前成长表只有两种来源。读档时核对身份，不靠成长表版本补造旧局缺失的伤害。
  if ((value.progressionSource === "v317") !== (stats.effectiveFromWave === 1)) return false;
  if (!isValidDamageReport(stats, value.waveN)) return false;
  if (!isValidMageDamage(stats.mageDmgBy)) return false;
  if (!isValidMageDamage(stats.mageWaveStartDmgBy)) return false;
  if (!isNonNegNumber(stats.runDamageTaken)) return false;
  if (!isValidDamageByCause(stats.runDamageTakenByCause)) return false;
  if (stats.hpLoss !== undefined) {
    if (readLegacy || !isIntInRange(value.waveN, 1) ||
        !validHpLoss(stats.hpLoss, value.waveN, stats.runDamageTaken, stats.runDamageTakenByCause))
      return false;
    if (!isPlainObject(result) || !isNonNegNumber(result.hpLoss) || !isNonNegNumber(result.damageTaken) ||
        !reachesDamageThreshold(stats.hpLoss.total, result.hpLoss) ||
        !reachesDamageThreshold(stats.runDamageTaken, stats.runDamageTaken - result.damageTaken + result.hpLoss) ||
        (!import.meta.env.DEV && stats.hpLoss.fromWave === value.waveN && result.hpLoss !== stats.hpLoss.total))
      return false;
  } else if (result?.hpLoss !== undefined) return false;
  if ((stats.hpLoss !== undefined || stats.runRecentHits !== undefined) &&
      (!isIntInRange(value.waveN, 1) ||
       !isValidRecentHits(stats.runRecentHits, value.time, value.waveN, stats.hpLoss, result?.hpLoss))) return false;
  if (!isPlainObject(stats.runHighestHit)) return false;
  if (!isNonNegNumber(stats.runHighestHit.amount) || !hasKey(DAMAGE_SOURCE_MAP, stats.runHighestHit.source)) {
    return false;
  }
  if (!isIntInRange(stats.runEliteKills, 0)) return false;
  if (!isIntInRange(stats.runBossKills, 0)) return false;

  return true;
}

export function serializeAttrChoices(choices: readonly AttrChoice[]): SavedAttrChoice[] {
  return choices.map((choice) => ({
    stat: choice.def.stat,
    ...(choice.def.key !== undefined ? { key: choice.def.key } : {}),
    group: choice.def.group,
    stage: choice.def.stage,
    ...(choice.def.prof !== undefined ? { prof: choice.def.prof } : {}),
    ...(choice.def.shooterWeapon !== undefined ? { shooterWeapon: choice.def.shooterWeapon } : {}),
    ...(choice.def.mageWeapon !== undefined ? { mageWeapon: choice.def.mageWeapon } : {}),
    rarity: choice.rarity,
    value: choice.value,
    text: choice.text,
    label: choice.label,
    ...(choice.hint !== undefined ? { hint: choice.hint } : {}),
  }));
}

export function deserializeAttrChoices(saved: readonly SavedAttrChoice[]): AttrChoice[] {
  return saved.map((item) => {
    const def = ATTR_DEF_BY_KEY.get(attrDefKey(item));
    if (!def) {
      throw new Error(`未知属性候选定义: ${item.stat}`);
    }
    return {
      def,
      rarity: item.rarity,
      value: item.value,
      text: item.text,
      label: item.label,
      ...(item.hint !== undefined ? { hint: item.hint } : {}),
    };
  });
}

export function serializeSlots(slots: readonly Slot[]): SavedSlot[] {
  return slots.map((slot) => ({ name: slot.u.n, used: slot.used }));
}

export function deserializeTalentSlots(saved: readonly SavedSlot[]): Slot[] {
  return saved.map((slot) => {
    const talent = TALENT_BY_NAME.get(slot.name);
    if (!talent) {
      throw new Error(`未知天赋槽位: ${slot.name}`);
    }
    return { u: talent, used: slot.used };
  });
}

export function cloneDamageTotals(src: DamageTotals): DamageTotals {
  return { ...src };
}

export function cloneMageDamage(src: SavedMageDamage): SavedMageDamage {
  return {
    body: src.body,
    refract: src.refract,
    reaction: { ...src.reaction },
  };
}

export function cloneCleanRecord<T extends number>(src: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(src)) {
    if (!FORBIDDEN_KEYS.has(k)) out[k] = v;
  }
  return out;
}

export function formatRunBuildLabel(
  summary: Pick<ActiveRunSummary, "prof" | "warriorStyle" | "shooterWeapon" | "mageWeapon">,
): string {
  if (summary.prof === "warrior") {
    return summary.warriorStyle === "greatsword" ? "战士·大剑" : "战士·太刀";
  }
  if (summary.prof === "mage") {
    return summary.mageWeapon === "domain" ? "法师·坍缩领域" : "法师·元素使";
  }
  return summary.shooterWeapon === "laser"
    ? "射手·激光"
    : summary.shooterWeapon === "missile"
      ? "射手·导弹"
      : "射手·强化弹";
}

/**
 * 波次休整断点续玩存档服务（WP-08）。
 *
 * 契约：
 * - 经由 SaveBackend 持久化，沿用原键。v1–4 只在副本上升级，首次写回或自动清除前分别保留原文；
 * - load / getSummary 严格校验结构，遇到损坏或不兼容数据时记录 lastError 且绝不覆写/删除原数据；
 * - save 和 clearIfValid 均保护无法解析的旧数据。局内生命周期不得直接调用无条件 clear()。
 */
export class RunSaveService {
  lastError: string | null = null;
  // 每个窗口只认领自己看到或成功写入的原文，同毫秒、同波次换档也能识别。
  // undefined 表示尚未读取，null 表示空槽。SyncSaveStore 没有跨窗口原子比较写入。
  private expectedRaw: string | null | undefined;
  /** 与已读原文绑定，避免正常选卡保存时重复解析整个断点。 */
  private legacyRaw?: { raw: string; backupKey: string };
  private stale = false;
  private history?: StorageService;
  private protectedRun = false;
  // 本窗口在写入被拒绝时仍保留终局。其他窗口替换原文后不得据此遮住新冒险。
  private heldSlot: { original: string | null; slot: RunSlot } | null = null;
  private retryVictory?: { original: string | null; record: RunRecord & { runId: string } };

  get conflicted(): boolean {
    return this.stale;
  }

  constructor(private readonly store?: SyncSaveStore) {}

  /** 战绩和断点可能使用各自的后端。临写要与本局读取同一份战绩。 */
  bindHistory(history: StorageService): void {
    this.history = history;
  }

  /** 允许开新局，但在下次重回菜单前，不得用它替换尚未核实的旧局。 */
  protectRun(): void {
    this.protectedRun = true;
    this.lastError = "旧断点与战绩无法核对，已保留原档，本局暂不保存断点";
  }

  get protectedSlot(): boolean { return this.protectedRun; }

  private verifySlot(slot: RunSlot, action: "save" | "clear"): void {
    if (this.protectedRun) throw new Error("旧断点已保留，本局暂不保存断点");
    const status = this.history?.checkRun(slotIdentity(slot));
    if (status === "conflict") throw new Error("断点与战绩冲突，已保留原档");
    if (status === "unavailable" && this.expectedRaw && (action === "clear" || !("kind" in slot)))
      throw new Error("暂时无法核对结算状态，保留原断点");
    if (status === "settled" && action === "save" && !("kind" in slot))
      throw new Error("本局已结算，旧断点不可继续");
  }

  /** 同局终局记录仍在，但断点清理失败时，也不能再写这局。 */
  markSettled(): void {
    this.stale = true;
    this.lastError = "本局已结算，旧断点不可继续";
  }

  private get storage(): SyncSaveStore {
    return this.store ?? getSaveBackend();
  }

  private parseSlot(raw: string): RunSlot {
    let parsed: unknown;
    try { parsed = JSON.parse(raw); }
    catch (error) {
      if (IS_DEMO) throw new Error(t("demo.incompatibleSave"));
      throw error;
    }
    if (IS_DEMO) {
      if (isPlainObject(parsed) && parsed.v === ACTIVE_RUN_VERSION && parsed.edition === "web-demo") {
        if (parsed.kind === "pending-defeat" && Object.keys(parsed).length === 4 && isPendingDefeat(parsed.record))
          return { v: ACTIVE_RUN_VERSION, edition: "web-demo", kind: "pending-defeat", record: parsed.record };
        if (!("kind" in parsed) && isActiveRunSnapshot(parsed)) return parsed;
      }
      throw new Error(t("demo.incompatibleSave"));
    }
    if (!isPlainObject(parsed) || (parsed.v !== 1 && parsed.v !== 2 && parsed.v !== 3 && parsed.v !== 4 && parsed.v !== ACTIVE_RUN_VERSION)) {
      throw new Error("断点版本不兼容，保留原数据");
    }
    const beforeRoutes = parsed.v < 3;
    const beforeRest = parsed.v < 4;
    const source = parsed.v;
    if (source !== ACTIVE_RUN_VERSION) this.legacyRaw = {
      raw, backupKey: source === 1 ? LEGACY_RUN_BACKUP_KEY : source === 2 ? V2_RUN_BACKUP_KEY :
        source === 3 ? V3_RUN_BACKUP_KEY : V4_RUN_BACKUP_KEY,
    };
    if ("kind" in parsed) {
      if (parsed.kind !== "pending-defeat" ||
          Object.keys(parsed).length !== 3 || !isPendingDefeat(parsed.record) ||
          (beforeRoutes && parsed.record.details?.hpLoss !== undefined) ||
          (parsed.v === 1 && parsed.record.effectiveDmg !== undefined)) {
        throw new Error("待补发结算记录损坏或不兼容，保留原数据");
      }
      return { v: ACTIVE_RUN_VERSION, kind: "pending-defeat", record: parsed.record };
    }
    if (source === ACTIVE_RUN_VERSION) {
      if (!isActiveRunSnapshot(parsed)) throw new Error("断点存档格式损坏或不兼容，保留原数据");
      return parsed;
    }
    const legacy = source === 1;
    if (legacy) {
      if ("progressionSource" in parsed) throw new Error("旧断点的版本标记冲突，保留原数据");
      if (!isPlainObject(parsed.stats) || "effectiveDmgBy" in parsed.stats ||
          "waveStartEffectiveDamage" in parsed.stats || "effectiveFromWave" in parsed.stats)
        throw new Error("旧断点的伤害记录缺失或版本冲突，保留原数据");
      parsed.progressionSource = "v1-unknown";
      parsed.stats.effectiveDmgBy = null;
      parsed.stats.waveStartEffectiveDamage = null;
      parsed.stats.effectiveFromWave = null;
    }
    // 仅在解析副本上归并旧别名，再统一校验和补选。
    if (legacy && parsed.prof === "warrior" && parsed.warriorStyle === "katana") {
      const { player, rest } = parsed;
      for (const [old, next] of Object.entries(KATANA_TALENT_RENAMES)) {
        if (isPlainObject(player) && Array.isArray(player.picks) && isPlainObject(player.upCounts)) {
          const counts = player.upCounts;
          if (old in counts || player.picks.includes(old)) {
            if (next in counts || player.picks.includes(next) || counts[old] !== player.picks.filter(n => n === old).length)
              throw new Error(`太刀断点的「${old}」与「${next}」记录冲突，保留原数据`);
            player.picks = player.picks.map(n => n === old ? next : n);
            counts[next] = counts[old];
            delete counts[old];
          }
        }
        if (isPlainObject(rest) && rest.bpMode === "level" && Array.isArray(rest.slots)) {
          for (const slot of rest.slots) if (isPlainObject(slot) && slot.name === old) slot.name = next;
        }
      }
    }
    if (beforeRoutes) {
      if (isPlainObject(parsed.stats) && "hpLoss" in parsed.stats)
        throw new Error("旧断点的损血记录版本冲突，保留原数据");
      const { player, rest, weapons } = parsed;
      if ("talentRoute" in parsed || !isPlainObject(player) || !Array.isArray(player.picks) ||
          !isPlainObject(rest) || !Array.isArray(rest.slots) || !isPlainObject(weapons) || !isPlainObject(weapons.mage))
        throw new Error("旧断点的天赋缺失或版本冲突，保留原数据");
      const newOnly = (name: unknown) => name === "持续追击" || name === "雷爆攻坚";
      if (player.picks.some(newOnly) || rest.slots.some(slot => !isPlainObject(slot) || newOnly(slot.name)))
        throw new Error("旧断点含未发布的分支，保留原数据");
      const ordinary = !(parsed.prof === "warrior" && parsed.warriorStyle === "katana") &&
        rest.bpMode === "level" && weapons.mage.elementPickPending === null;
      if (ordinary || player.picks.some(findTalentRoute))
        parsed.talentRoute = legacyTalentRoute(player.picks, ordinary ? rest.slots : []);
    }
    if (beforeRest) {
      if ("pendingRestHeal" in parsed || !isPlainObject(parsed.rest) || "dash" in parsed.rest ||
          !isPlainObject(parsed.player) || !Array.isArray(parsed.player.picks))
        throw new Error("旧断点的休整状态损坏或版本冲突，保留原数据");
      parsed.v = 4;
      if (!isValidSummaryFields(parsed)) throw new Error("断点摘要损坏，保留原数据");
      parsed.pendingRestHeal = awaitsEndlessChoice(parsed) ? 0 : null;
      // 旧档没有存回充进度，沿用重建角色的初始值。真正开波时统一补满。
      parsed.rest.dash = parsed.prof === "warrior" && parsed.warriorStyle === "greatsword" &&
        parsed.player.picks.includes("三段斩") ? [0, 0, 0] : { charges: 1, recharge: 0 };
    }
    if (!isRunSnapshotBase(parsed, legacy)) {
      throw new Error("断点存档格式损坏或不兼容，保留原数据");
    }
    if (beforeRest && awaitsEndlessChoice(parsed)) {
      // v1–3 自然回复的唯一来源是已选属性。候选、地面药、停留时长均不参与。
      const modifiers = attributeModifiers(parsed.attributePicks.filter(point => point.stat === "regen"));
      const regen = resolveStats({ base: { regen: 0 }, modifiers }).regen ?? 0;
      parsed.pendingRestHeal = restHealingAmount(Math.min(ATTRIBUTE_CAPS.regen, regen), parsed.waveN, parsed.difficultyTier);
    }
    if (legacy) {
      parsed.runId = checkpointRunId(parsed);
      if (!isRunId(parsed.runId)) throw new Error("旧断点的局标识无效，保留原数据");
    }
    // 仅迁移解析后的副本。由正常断点保存流程写回，保留并发保护。
    if (legacy && parsed.prof === "warrior" && parsed.warriorStyle === "katana" && parsed.weapons.warrior?.ultimateEnergy === undefined) {
      const { player, rest, weapons } = parsed;
      const kept = player.picks.filter(name => !isRetiredKatanaTalent(name));
      rest.pendingLevels += player.picks.length - kept.length;
      player.picks = kept;
      for (const name of RETIRED_KATANA_TALENTS) delete player.upCounts[name];
      rest.slots = rest.slots.filter(slot => !isRetiredKatanaTalent(slot.name));
      const w = weapons.warrior;
      if (w) w.chainCount = Math.min(w.chainCount, WARRIOR_BALANCE.katanaChain.maxChain);
      const cap = katanaIaiCap(w?.katanaXp ?? 0);
      if (w && w.iaiStacks >= cap) {
        w.iaiStacks = cap;
        w.iaiDist = 0;
      }
    }
    // v300 允许副终极轮为空。进入严格校验前只补这轮的确定候选。
    const warrior = parsed.weapons.warrior;
    if (legacy && warrior?.katanaRoute && parsed.rest.bpMode === "level" && !parsed.rest.slots.length) {
      const draft = katanaDraft(warrior.katanaXp ?? 0, parsed.rest.pendingLevels, parsed.player.picks, warrior.katanaRoute);
      if (draft.kind === "secondaryUltimate")
        parsed.rest.slots = draft.cards.map(card => ({ name: card.n, used: false }));
    }
    return migrateRunGrowth(parsed, source);
  }

  /** 只有回到主菜单、重新展示断点并撤销新局确认时，才允许接受别处的新进度。 */
  refreshMenuSummary(): ActiveRunSummary | null {
    this.stale = false;
    this.protectedRun = false;
    this.expectedRaw = undefined;
    if (!this.heldSlot) this.legacyRaw = undefined;
    return this.getSummary();
  }

  getSummary(): ActiveRunSummary | null {
    const data = this.load();
    if (!data) return null;
    return {
      runId: checkpointRunId(data),
      runRecordTimestamp: data.runRecordTimestamp,
      ...(data.tech ? { tech: copyRunTech(data.tech) } : {}),
      savedAt: data.savedAt,
      waveN: data.waveN,
      lvl: data.player.lvl,
      prof: data.prof,
      warriorStyle: data.warriorStyle,
      shooterWeapon: data.shooterWeapon,
      mageWeapon: data.mageWeapon,
      difficultyTier: data.difficultyTier,
      fateTax: data.fateTax,
      endlessMode: data.endlessMode,
      victory: data.victory,
      ...(data.victory && !data.endlessMode && data.runRecordTimestamp === null && { checkVictory: true }),
    };
  }

  private readRaw(): string | null {
    // 空串与缺键都不含进度，但在临写核对时仍须区分两种原文。
    const raw = this.storage.getItem(ACTIVE_RUN_KEY);
    if (this.stale || (this.expectedRaw !== undefined && raw !== this.expectedRaw)) {
      this.stale = true;
      throw new Error("另一窗口已更改存档，本窗口不会覆盖它");
    }
    this.expectedRaw = raw;
    return raw;
  }

  private readCurrent(): RunSlot | null {
    const raw = this.readRaw();
    if (this.retryVictory?.original !== raw) this.retryVictory = undefined;
    if (this.heldSlot?.original === raw) return this.heldSlot.slot;
    this.heldSlot = null;
    return raw ? this.parseSlot(raw) : null;
  }

  private loadSlot(): RunSlot | null {
    this.lastError = null;
    try {
      return this.readCurrent();
    } catch (error) {
      // 首次读取被拒绝时，恢复访问后不能直接覆盖玩家没见过的非空存档。
      if (this.expectedRaw === undefined) this.expectedRaw = null;
      this.lastError = saveErrorMessage(error);
      return null;
    }
  }

  load(): ActiveRunSnapshot | null {
    const slot = this.loadSlot();
    return slot && !("kind" in slot) ? slot : null;
  }

  getPendingDefeat(): PendingDefeat | null {
    return this.getRecoverySlot()?.defeat ?? null;
  }

  /** 同窗口补记必须和断点原文绑定。练习会重置角色，其他窗口还可能改写同局同一毫秒的断点。 */
  rememberVictory(record: RunRecord & { runId: string }): void {
    if (this.stale || this.expectedRaw === undefined || !record.victory || record.settled) return;
    const held = this.heldSlot?.slot;
    if (held && ("kind" in held || checkpointRunId(held) !== record.runId)) return;
    this.retryVictory = { original: this.expectedRaw, record };
  }

  get pendingVictory(): (RunRecord & { runId: string }) | undefined {
    const retry = this.retryVictory;
    return !this.stale && retry && retry.original === this.expectedRaw ? retry.record : undefined;
  }

  /** 清档被拒时，不可续玩的旧断点也必须参与残片去重。读取失败由 lastError 区分。 */
  getRecoverySlot(): (RunIdentity & { defeat?: PendingDefeat }) | null {
    const slot = this.loadSlot();
    if (!slot) return null;
    return "kind" in slot ? { ...recordIdentity(slot.record), defeat: slot.record } : checkpointIdentity(slot);
  }

  /** 只允许暂存本局终局。恢复读取后仍需逐字核对原槽，不能遮住其他冒险或损坏数据。 */
  private holdResult(slot: RunSlot, runId: string): void {
    if (this.protectedRun) throw new Error("旧断点已保留，本局暂不保存断点");
    const original = this.expectedRaw === undefined ? this.readRaw() : this.expectedRaw;
    const previous = original ? this.parseSlot(original) : null;
    if (previous && ("kind" in previous ? previous.record.runId : checkpointRunId(previous)) !== runId) {
      throw new Error("存档槽属于其他冒险，已保留原数据");
    }
    if (previous && "kind" in previous && !("kind" in slot)) throw new Error("仍有待补发的终局记录");
    if (previous && this.history?.checkRun(slotIdentity(previous)) === "conflict")
      throw new Error("断点与战绩冲突，已保留原档");
    this.heldSlot = { original, slot };
  }

  /** 阵亡战绩写入失败时，保留同局终局和待发凭据，防止误续旧进度。 */
  savePendingDefeat(record: PendingDefeat): boolean {
    this.lastError = null;
    try {
      if (!isPendingDefeat(record)) throw new Error(IS_DEMO ? t("demo.incompatibleSave") : "待补发的终局记录无效");
      const slot: DefeatSlot = { ...(IS_DEMO && { edition: "web-demo" as const }), v: ACTIVE_RUN_VERSION, kind: "pending-defeat", record };
      this.holdResult(slot, record.runId);
      this.writeSlot(slot);
      return true;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return false;
    }
  }

  get hasHeldDefeat(): boolean { return !!this.heldSlot && "kind" in this.heldSlot.slot; }
  get hasHeldVictory(): boolean { return !!this.heldSlot && !("kind" in this.heldSlot.slot); }
  get hasHeldUnregisteredVictory(): boolean {
    const slot = this.heldSlot?.slot;
    return !!slot && !("kind" in slot) && slot.runRecordTimestamp === null;
  }
  get hasHeldShards(): boolean {
    const slot = this.heldSlot?.slot;
    return !!slot && ("kind" in slot ? !!slot.record.pendingShards : !!slot.tech?.pending.length);
  }

  retryHeldDefeat(): void {
    const slot = this.heldSlot?.slot;
    if (slot && "kind" in slot) this.savePendingDefeat(slot.record);
  }

  /** 离线继续后也可能直接阵亡或退出。写回、移除、兼容写空走同一保护。 */
  private prepareReplacement(slot: RunSlot, action: "save" | "clear"): boolean {
    const original = this.readRaw();
    this.verifySlot(slot, action);
    const upgrading = this.legacyRaw && original === this.legacyRaw.raw ? this.legacyRaw : null;
    if (upgrading) {
      this.backupLegacy(upgrading.raw, upgrading.backupKey);
      this.verifySlot(slot, action);
    }
    this.readRaw();
    return !!upgrading;
  }

  private writeSlot(slot: RunSlot): void {
    const raw = JSON.stringify(slot);
    const upgrading = this.prepareReplacement(slot, "save");
    this.storage.setItem(ACTIVE_RUN_KEY, raw);
    if (upgrading && this.storage.getItem(ACTIVE_RUN_KEY) !== raw) {
      throw new Error("升级断点写入校验失败，已保留旧档备份");
    }
    this.acceptWrite(raw);
  }

  /** 只在已校验旧槽确需写回时调用。备份不参与主菜单、残片或战绩的读取。 */
  private backupLegacy(original: string, key: string): void {
    const store = this.storage;
    const existing = store.getItem(key);
    if (existing === original) return;
    if (existing !== null) throw new Error("已有不同的旧断点备份，保留原存档");
    store.setItem(key, original);
    if (store.getItem(key) !== original) {
      throw new Error("旧断点备份校验失败，保留原存档");
    }
  }

  private acceptWrite(raw: string | null): void {
    this.expectedRaw = raw;
    this.legacyRaw = undefined;
    this.retryVictory = undefined;
    this.heldSlot = null;
  }

  /** 战绩使用独立的键。只有确认断点易主时，才禁止本窗口继续结算。 */
  hasChanged(): boolean {
    this.load();
    return this.stale;
  }

  save(snapshot: ActiveRunSnapshot, settled: boolean | null = false): boolean {
    this.lastError = null;
    try {
      if (settled) {
        this.markSettled();
        return false;
      }
      if (IS_DEMO) {
        snapshot = { ...snapshot, edition: "web-demo", tech: snapshot.tech ?? createRunTech() };
        if (!isActiveRunSnapshot(snapshot)) throw new Error(t("demo.incompatibleSave"));
      }
      if (!isActiveRunSnapshot(snapshot)) {
        throw new Error("待保存的断点存档校验未通过");
      }
      if (this.hasHeldDefeat) throw new Error("仍有待补发的终局记录");
      if (snapshot.victory && !snapshot.endlessMode && snapshot.waveN === STANDARD_VICTORY_WAVE &&
          (snapshot.runRecordTimestamp === null || this.hasHeldVictory)) {
        // 通关战绩尚未登记时，不能让此前的休整点取代本次通关。普通休整失败仍只认已写入的进度。
        this.holdResult(snapshot, checkpointRunId(snapshot));
      } else {
        const current = this.readCurrent();
        if (current && "kind" in current) throw new Error("仍有待补发的终局记录");
        if (current && checkpointRunId(current) !== checkpointRunId(snapshot))
          throw new Error("存档槽属于其他冒险，已保留原数据");
      }
      // 未核实前不覆盖既有断点。战绩与断点同时不可读时，通关凭据仍可保留在本窗口。
      if (settled === null && this.expectedRaw) throw new Error("暂时无法核对结算状态，保留原断点");
      this.writeSlot(snapshot);
      return true;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return false;
    }
  }

  /** 未存档时无需写入。读失败时保留原始数据和错误信息。 */
  clearIfValid(): boolean {
    const slot = this.loadSlot();
    if (!slot) return this.lastError === null;
    try {
      this.prepareReplacement(slot, "clear");
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return false;
    }
    if (this.clear(true)) return true;
    // 部分后端拒绝 removeItem 却允许写空值。只在旧档仍完全一致时使用兼容退路。
    if (typeof this.storage.removeItem !== "function" || !this.loadSlot()) return false;
    try {
      this.prepareReplacement(slot, "clear");
      this.storage.setItem(ACTIVE_RUN_KEY, "");
      this.acceptWrite("");
      return true;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return false;
    }
  }

  clear(checkOriginal = false): boolean {
    this.lastError = null;
    try {
      if (checkOriginal) this.readRaw();
      if (typeof this.storage.removeItem === "function") {
        this.storage.removeItem(ACTIVE_RUN_KEY);
        this.acceptWrite(null);
      } else {
        this.storage.setItem(ACTIVE_RUN_KEY, "");
        this.acceptWrite("");
      }
      this.stale = false;
      return true;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return false;
    }
  }
}
