import { IS_DEMO, isWeaponAvailable, isProfessionAvailable, isShardsEnabled, isTechTreeEnabled } from "../../config/edition";
import type { KatanaShadow } from "./KatanaShadow";
import { KatanaFootprints } from "./KatanaReturn";
import { KatanaUltimate } from "./KatanaUltimate";
import { clearDevKatanaTrial } from "./KatanaProgression";
import { isKatanaRun, isKatanaArt, KATANA_ENTRY_PAUSED, KATANA_BRANCHING_ENABLED, type KatanaRoute } from "../data/katanaRework";
import { clearBossTransient } from "./BossSystem";
import { accumulateDamage, reachesDamageThreshold } from "./DamageMath";
import { restHealingAmount } from "./Healing";
import { createLaserState, type LaserUpgradeId } from "../data/laser";
import { createMissileState } from "../data/missile";
import { createDomainState } from '../data/domain';
import { createDomainTutorialProgress } from '../data/domainTutorial';
import { MISSILE } from "../data/missile";
import { clearDomainTransient, devSetDomainLevel } from './DomainSystem';
import { clearMissileTransient, devSetMissileLevel, missileDash } from "./MissileSystem";
import { devSetLaserLevel, laserDash } from "./LaserSystem";
import { AudioService } from "../../services/AudioService";
import {
  ACTIVE_RUN_VERSION, isActiveRunSnapshot,
  RunSaveService,
  awaitsEndlessChoice,
  checkpointIdentity,
  checkpointRunId,
  runIdentity,
  cloneCleanRecord,
  cloneDamageTotals,
  cloneMageDamage,
  deserializeTalentSlots,
  serializeSlots,
  type ActiveRunSnapshot,
  type ActiveRunSummary,
  type ProgressionSource,
} from "../../services/RunSaveService";
import {
  RUN_RECORD_VERSION,
  StorageService,
  createRunId,
  isPendingDefeat,
  recordIdentity,
  type PendingDefeat,
  type RunRecord,
} from "../../services/StorageService";
import type { Achievement } from "../meta/achievements";
import { CodexStore, type CodexStorage } from "../codex/CodexStore";
import { CodexSystem } from "../codex/CodexSystem";
import { TechStore, type TechCommand, type TechProfile } from "../meta/TechStore";
import { captureRunDetails } from "../meta/runDetails";
import { WebSystem } from "./WebSystem";
import { ArenaObjectSystem } from "./ArenaObjectSystem";
import { SHARD_MILESTONES, copyRunTech, createRunTech, shardTotal } from "../meta/techTree";
import { CONDITIONAL_DAMAGE } from "../data/combatBalance";
import { katanaLevel } from "../data/katanaGrowth";
import { WARRIOR_BALANCE } from "../data/warriorBalance";
import { WORLD } from "../data/constants";
import {
  normalizeDifficultyTier,
  type DifficultyTier,
  STANDARD_VICTORY_WAVE,
} from "../data/difficulty";
import { CombatInput, hasTriDash } from "./CombatInput";
import { DEFAULT_KEYBINDS, FIXED_MOVEMENT, type KeyBindings } from "../data/keybindings";
import { statBase } from "../data/stats";
import type { SpecialUpgradeId } from "../data/specialShot";
import type {
  MageElement,
  MageUpgradeId,
  MageReactionId,
  MageSuit,
} from "../data/elementalMage";
import {
  addText,
  applyBurnDot,
  applyBurnGroundDot,
  damagePlayer,
  hurtEnemy,
  killEnemy,
} from "./CombatSystem";
import type { AttributePoint } from "./AttributeSources";
import { deserializeOffersV5, serializeOffersV5 } from "../../services/RunGrowthV5";
import { grantAttrPicks, chooseAttr, openAttrPanel, refreshAttr } from "./growth/AttributeRuntime";
import type { AttributeOffer } from "./growth/AttributeOffers";
import { newGrowthLedger } from "./growth/GrowthLedger";
import { nearestEnemy, spawnEnemy } from "./EnemySystem";
import { updateMageElements } from "./ElementSystem";
import {
  devConfigureElementalMage,
  devSetStaffLevel,
  mageElementPickSlots,
  swapMageSubOrder as swapMageSubOrderCommand,
} from "./MageProgressionSystem";
import {
  interruptMageCast,
  triggerMirrorDecoy,
  triggerPhaseEscape,
  updateMageCasting,
} from "./MageSystem";
import { meleeSwing } from "./MeleeSystem";
import { grantOverflowReward, grantPlayerXp, settleGrowth } from "./ProgressionSystem";
import { devSetSpecialLevel, gainSpecialXp } from "./SpecialSystem";
import {
  warriorIaiCap,
  warriorIaiRelease,
  warriorLeap,
  warriorLianShanDash,
} from "./WarriorSystem";
import type { WarriorLeapState } from "./WarriorSystem";
import {
  advanceTutorial,
  finishTutorial,
  noteTutorialStatsOpened,
  startTutorial,
  updateTutorial,
} from "./TutorialSystem";
import { syncPlayerCamera, update } from "./Simulation";
import {
  availTalents,
  canOffer,
  hasTalentReplacement,
  closeTalentDetail,
  editTalentPriority,
  confirmTalentPriority,
  chooseSlot,
  learnTalent,
  openBoxPanel,
  openLevelPanel,
  pickTier,
  recompute,
  refreshSlot,
  rollBoxPicks,
  rollOne,
  rollPicks,
  tierWeights,
} from "./TalentSystem";
import { copyTalentRoute, createTalentRouteState, findTalentRoute } from "./TalentRoutes";
import { copyHit, copyHpLoss, emptyHpLoss } from "../meta/playerHpLoss";
import type {
  BossState,
  BossHazard,
  BossStrike,
  BossImpact,
  Bolt,
  Box,
  Bullet,
  CombatStatsSnapshot,
  DamageCause,
  DamageSource,
  DamageTakenEvent,
  PlayerHpLoss,
  DamageTotals,
  Enemy,
  EnemyBullet,
  EnemyVisualEvent,
  WeaponEvent,
  EliteAffix,
  FloatingText,
  GameState,
  GameView,
  Gem,
  IaiEventRecord,
  MageCastPhase,
  MageDecoy,
  Meteor,
  Missile,
  Mode,
  ObeliskReward,
  Panel,
  Particle,
  Player,
  Point,
  Profession,
  RunSummary,
  Slash,
  Slot,
  WavePhase,
  WarriorStyle,
  WarriorIaiRushState,
  WarriorAttackSnapshot,
  IaiAfterblade,
  IaiStar,
  ShooterWeapon,
  MageWeapon,
} from "./types";
import { silentView } from "./types";
import type { WaveBatches } from "./WaveBatches";
import { enterRest, startNextWave, waveQuota } from "./WaveSystem";

function emptyDamageTotals(): DamageTotals {
  return {
    bullet: 0, orbit: 0, chain: 0, meteor: 0, explode: 0, shock: 0, reflect: 0,
    thorns: 0, burn: 0, melee: 0, iai: 0, blades: 0, qi: 0, fissure: 0, tri: 0,
    cast: 0, element: 0, reaction: 0, laser: 0,
    missileMain: 0, missileSwarm: 0, missileArc: 0, missileBurn: 0,
  };
}

// 同波反复加小数时，两账的基数可能相差很大。补偿舍入尾差，避免报告和断点把它误判为溢出。
function addDamage(total: DamageTotals, errors: Partial<DamageTotals>, source: DamageSource, amount: number) {
  const change = accumulateDamage(total[source] ?? 0, amount, errors[source]);
  errors[source] = change.error;
  total[source] = change.value;
}

function damageSince(total: DamageTotals, start: DamageTotals): DamageTotals {
  const result = { ...total };
  for (const source of Object.keys(result) as DamageSource[])
    result[source] = Math.max(0, (result[source] ?? 0) - (start[source] ?? 0));
  return result;
}

function emptyMageDamage() {
  return {
    body: 0,
    refract: 0,
    reaction: {
      quench: 0,
      melt: 0,
      overload: 0,
      blaze: 0,
      superconduct: 0,
      frostbind: 0,
    } as Record<MageReactionId, number>,
  };
}

export class GameCore {
  state: Mode = "start";
  player!: Player;
  enemies: Enemy[] = [];
  enemyVisualEvents: EnemyVisualEvent[] = [];
  weaponEvents: WeaponEvent[] = [];
  bossState: BossState | null = null;
  bossHazards: BossHazard[] = [];
  /** Boss/minion shared hostile ground. Legacy name remains an alias for previews. */
  get hazards(): BossHazard[] { return this.bossHazards; }
  set hazards(value: BossHazard[]) { this.bossHazards = value; }
  enemySlowT = 0;
  /** Records species-slot affixes even if an earlier elite dies before the next spawn. */
  waveEliteAffixes: EliteAffix[] = [];
  bossStrikes: BossStrike[] = [];
  bossImpacts: BossImpact[] = [];
  bossSlowT = 0;
  bullets: Bullet[] = [];
  ebullets: EnemyBullet[] = [];
  gems: Gem[] = [];
  potions: Point[] = [];
  boxes: Box[] = [];
  /** 强化弹导弹燃烧区 */
  burnZones: {
    x: number;
    y: number;
    R: number;
    t: number;
    dps?: number;
    /** 导弹残留：每 0.5 秒把累计伤害合并成一次飘字 */
    showDamage?: boolean;
    tickT?: number;
    tickDmg?: number;
  }[] = [];
  /**
   * S2「贯穿轨迹」：子弹路径上留下的能量线。
   * 每个 zone 只对一个敌人结算一次（`hit` 记录），存活 0.6 秒。
   */
  trailZones: {
    x: number;
    y: number;
    R: number;
    t: number;
    dmg: number;
    hit: Enemy[];
    stats: Readonly<CombatStatsSnapshot>;
    gambleAtLaunch: boolean;
    lifestealMul?: number;
  }[] = [];
  readonly webs = new WebSystem();
  /** S2「疾行」：冲刺结束后的射速加成剩余时间（秒）。 */
  dashFireBoostT = 0;
  /** 「装填」：下一发必为强化弹（闪避/冲刺/接触装填）。 */
  specialLoaded = false;
  /**
   * S2 射手「生存」槽的闪避窗口状态。
   *
   * 都放在 GameCore 而不是 Player：它们是**计时/一次性标记**，不是属性。
   * 放进 Player 会被 `recompute` 的 `Object.assign(statBase())` 抹掉，
   * 或者被迫进 RuntimeStateProtection 白名单——两者都会让「闪避后下一击」
   * 这类一次性语义在重算时产生歧义。
   */
  /** 「冷读」：闪避后的一次性必暴，只在强化弹直击时消费。 */
  dodgeNextCrit = false;
  /** 「余韵」：闪避后的一次性伤害倍率，用掉即重置为 1。 */
  dodgeNextDmg = 1;
  /** 「赌命」：闪避后的全必暴窗口剩余秒数（2s；生命 ≤30% 时为 4s）。 */
  dodgeProcT = 0;
  /** 「滞空」：闪避后的移速加成剩余秒数。 */
  dodgeBoostT = 0;
  /** S2「惊弓」：接触弹开的冷却剩余秒数。 */
  contactKnockCd = 0;
  /** S2「逆矢」：近身反击的冷却剩余秒数。 */
  counterCd = 0;
  /* —— #246 受击退（精英践踏）——
   * 按 dodgeBoostT / contactKnockCd 先例放 GameCore：计时类运行状态，
   * 不进 Player（避免 parity 实体形状与 RuntimeStateProtection 白名单变动）。
   * resetGame 显式清零，与 contactKnockCd / counterCd 同批。 */
  /** 受击退剩余时间（秒）；> 0 时由 updatePlayer 按剩余时间比例衰减推进位移。 */
  playerKnockT = 0;
  /** 击退初速分量（px/s）：击退期间保持初值，位移按剩余时间收缩，总位移 ≈ 登记距离。 */
  playerKnockVx = 0;
  playerKnockVy = 0;
  /**
   * 本波是否已处理普通天赋排期或补选。
   *
   * 普通天赋按排期发放，空闲休整至多补一次。太刀按经验跨级入队。
   */
  waveTalentGiven = false;
  /** Issue #71：剩余宝箱点数转为经验 + 血包（无强化项时的兜底） */
  drainBoxPicks() {
    while (this.boxPicks > 0) {
      this.boxPicks--;
      grantOverflowReward(this);
    }
    this.addText(
      this.player.x,
      this.player.y - 14,
      "剩余宝箱转为经验 + 血包",
      "#57e6ff",
    );
  }
  parts: Particle[] = [];
  texts: FloatingText[] = [];
  meteors: Meteor[] = [];
  /** 导弹升级：独立飞行的追踪弹 */
  missiles: Missile[] = [];
  bolts: Bolt[] = [];
  slashes: Slash[] = [];
  cam = { x: 0, y: 0 };
  time = 0;
  /** 玩家战斗固定步。输入、命中、AI 与只读表现共用同一个编号。 */
  combatStep = 0;
  kills = 0;
  spawnCd = 1.2;
  shake = 0;
  hurtFlash = 0;
  /** 学习与断点只认本局所学。F2 双终极试装使用独立的动作与余额。 */
  learnedUltimate = new KatanaUltimate();
  declare devKatanaUltimate?: KatanaUltimate;
  get ultimate() {
    return import.meta.env.DEV && this.devKatanaUltimate ? this.devKatanaUltimate : this.learnedUltimate;
  }
  /** 敌人行动与表现共用的时钟，神速期间以敌方流速推进。 */
  enemyTime = 0;
  /** 太刀累计击杀经验。等级由门槛表推导，待选次数独立持久化。 */
  katanaXp = 0;
  /** 无标记的局沿用原单修。主副顺序直接由实际核心的学习顺序确定。 */
  declare katanaRoute?: KatanaRoute;
  /** 仅供 HUD 读取，重开和读档不重播升级。 */
  katanaLevelUpAt = -Infinity;
  pendingLevels = 0;
  /**
   * #136：开局天赋尚未选定。为 true 期间 `step()` 冻结整个模拟
   * （选完天赋才开始游戏）；由 `chooseSlot` 成功后清除。
   */
  startTalentPending = false;
  /**
   * S1：本局已选的属性强化（来源，不是缓存）。`recompute` 每次由它重建
   * 属性修饰符——禁止在此基础上维护累加值，否则重算会重放两次。
   * 空数组时属性零贡献，行为与改动前完全一致。
   */
  attributePicks: AttributePoint[] = [];
  /**
   * 非功能卡原品质相对抽取时同级期望的累计偏离，祝福不改变计分。
   * 未勾选「命运税」时完全不参与任何难度计算；勾选后正向偏离透明转化为敌人强化。
   */
  qualityScore = 0;
  /** WP-07：开局选择的显性难度阶层（0–5）与可选挑战词条「命运税」。 */
  difficultyTier: DifficultyTier = 0;
  fateTax = false;
  /** WP-07：本局是否已达成标准 30 波通关（继续无尽后阵亡仍保持 true）。 */
  victory = false;
  /** WP-07：玩家在 W30 胜利结算后选择「继续无尽模式（W31+）」。 */
  endlessMode = false;
  /** 局标识独立于登记时间。即使断点或战绩只有一个写入成功，重试也能识别同一局。 */
  private runId: string | undefined;
  private progressionSource: ProgressionSource = "v317";
  runTech = createRunTech();
  readonly arena = new ArenaObjectSystem();

  get earnedShards(): number {
    return shardTotal(this.runTech.paid, this.fateTax);
  }

  get pendingShards(): number {
    return shardTotal(this.runTech.pending, this.fateTax);
  }
  private pendingVictoryRecord: (RunRecord & { runId: string }) | null = null;
  private runRecordTimestamp: number | null = null;
  lastRunRecordError: string | null = null;
  /** 仅供本次结算显示。恢复旧断点和后台补发不重播。 */
  runUnlocks: readonly Achievement[] = [];

  get victoryRecordPending(): boolean {
    return this.victory && this.runRecordTimestamp === null;
  }

  /** 普通阵亡和无尽止步都可能需要补记，不能用 R 直接覆盖。 */
  get pendingDefeat(): boolean {
    return (!this.victory || this.endlessMode) && !!this.lastRunRecordError;
  }

  get canRetry(): boolean {
    return !this.runSave.conflicted && !this.victoryRecordPending && !this.pendingDefeat;
  }

  /** WP-08：最近一次休整期自动存档是否成功 / 错误信息（供 UI 展示克制提示）。 */
  hasSavedCheckpoint = false;
  lastRunSaveError: string | null = null;
  /**
   * S3：当前职业池。
   *
   * S2 只有射手，职业被硬编码；S3 起开局可选「射手 / 法师」，
   * 由 `startGame(prof)` 写入。`canOffer` 用它过滤职业卡。
   *
   * 战士（`"warrior"`）自 v99 起接入基础可玩池（核心/入场/共享 13 张）。
   */
  prof: Profession = "shooter";
  /** 战士开局流派；非战士恒为 katana。 */
  warriorStyle: WarriorStyle = "katana";
  shooterWeapon: ShooterWeapon = "charged";
  mageWeapon: MageWeapon = 'arcane';
  domain = createDomainState();
  missile = createMissileState();
  laser = createLaserState();
  /** 当前战斗的普通吸血实回记录。与武器临时状态分离，不写入休整断点。 */
  readonly lifestealWindow: { at: number; amount: number }[] = [];
  laserLevel = 1;
  laserXp = 0;
  laserUpgrades: LaserUpgradeId[] = [];
  /** 旧断点兼容字段，不参与战斗。 */
  warriorFlowStacks = 0;
  katanaThrusts: { x: number; y: number; dx: number; dy: number; damage: number; delay: number; blade: KatanaUltimate["blades"]; snapshot: WarriorAttackSnapshot }[] = [];
  /** 引风斩连续普攻计数；与乱刃的 warriorSwingCount 独立。 */
  katanaGaleCount = 0;
  /** 引风护体：按值吸收的限时护盾，与层数护盾 p.shield 独立。 */
  katanaWindShield = 0;
  katanaWindShieldT = 0;
  /** 回旋斩自动冷却（秒）；只在太刀 Lv.8+ 使用，不存档。 */
  katanaSpinCd = 0;
  katanaClarityCount = 0;
  katanaClarityT = 0;
  katanaMirrorUsed = false;
  katanaMirror: { x: number; y: number; until: number } | null = null;

  /** 明镜期间只留下触发时的坐标，敌人无法跟踪之后的位移。 */
  get mirrorActive() {
    return this.katanaMirror !== null && this.time + 1e-9 < this.katanaMirror.until;
  }
  get hostileTarget() {
    return this.katanaMirror && this.mirrorActive ? this.katanaMirror : this.player;
  }
  resetKatanaFocus() {
    this.katanaClarityCount = this.katanaClarityT = 0;
    this.katanaMirrorUsed = false;
    this.katanaMirror = null;
  }
  /** 引风斩纯表现队列；只读模拟时间与真实牵引位移，不参与结算。 */
  katanaGales: {
    x: number;
    y: number;
    angle: number;
    radius: number;
    age: number;
    life: number;
    trails: { x1: number; y1: number; x2: number; y2: number }[];
  }[] = [];
  /** 大剑重斩或已解锁乱刃的连续普攻计数。 */
  warriorSwingCount = 0;
  /** 大剑起手 / 坠落中的落点与攻击快照；空值表示可以自由行动。 */
  warriorLeapState: WarriorLeapState | null = null;
  /**
   * 太刀 Lv.7 连斩上限 2 次，达到上限后必须走完一次
   * 正常攻击间隔才能重新掷概率。放 GameCore 而非 Player——recompute 会重建
   * Player 字段，运行时状态放那儿会被抹掉；旧档仍按原上限 3 校验。
   */
  warriorChainCount = 0;
  /**
   * 「居合」的势层数 / 距离余量 / 收刀攻速窗口（太刀专属链）。
   *
   * 移动和挥砍命中共同积势，势足后按武器技释放并清零，普通冲刺保留势。零碎积累不会被
   * 单次挥砍浪费（实测两次挥砍之间只移动 27px，若挥砍就倾泻则永远停在 0–1 层）。
   * 与 warriorFlowStacks 一样放 GameCore——recompute 会重建 Player 字段。
   */
  warriorIaiStacks = 0;
  warriorIaiDist = 0;
  warriorIaiHasteT = 0;
  /** 纯表现：最近一次跨入居合就绪或超额积势的战斗时间；不写入存档。 */
  katanaIaiOverchargeAt = -Infinity;
  /**
   * M1 居合真实冲刺运行态（太刀专属）：独立于 p.dashT 的位移状态机，
   * 位移期间独占玩家位置；落点结算一次过渡斩击（M2 改全路径）。
   * 放 GameCore 而非 Player：不进 parity 实体对照，也不被 recompute 抹掉。
   */
  warriorIaiRush: WarriorIaiRushState | null = null;
  iaiStar: IaiStar | null = null;
  /** F2 仅为本局试招，选卡、主副归属和存档始终读取实际所学。 */
  declare devKatanaDual?: ReadonlySet<string>;
  readonly katanaShadows: KatanaShadow[] = [];
  readonly katanaFootprints = new KatanaFootprints();
  clearKatanaShadows() {
    this.katanaShadows.length = 0;
    this.katanaFootprints.clear();
    this.ultimate.clearShadow();
  }
  readonly iaiAfterblades: IaiAfterblade[] = [];
  // 突进在玩家移动阶段结算，仍需保护同一固定步内稍后的敌方判定。
  warriorIaiLanded = false;
  warriorIaiContactUntil = -1;
  get inIaiStep(): boolean {
    return this.warriorIaiRush !== null || this.warriorIaiLanded;
  }
  /** 换影回身与居合都独占位移，仅居合触发自身的派生和积势规则。 */
  get inKatanaMotion(): boolean {
    return this.inIaiStep || this.ultimate.returning;
  }
  get dashProtected(): boolean {
    return this.player.dashT > 0 || this.inKatanaMotion;
  }
  /**
   * M3 居合表现辅助状态（表现层只读，不参与伤害/判定）：
   * 冲刺收尾时固化最后一段真实路径，供路径月弧消散段绘制；随 resetGame 清零。
   */
  warriorIaiTrailRelease: {
    flash: boolean;
    followUps: number;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    angle: number;
    endT: number;
  } | null = null;
  /** M3 居合命中爆点（每目标一次，扫掠去重保证）；表现队列，0.18 秒后过期。 */
  warriorIaiHitFx: { x: number; y: number; born: number }[] = [];
  /**
   * 主动居合事件记录（v229 第一批）：每次按键释放追加一条；
   * 五大流派后续读取同一条记录追加派生，见 types.IaiEventRecord。
   * 放 GameCore 而非 Player：不进 parity 实体对照，也不被 recompute 抹掉。
   */
  warriorIaiEvents: IaiEventRecord[] = [];
  /** 居合事件本局递增序号。 */
  warriorIaiEventSeq = 0;
  /** 剑气表现层（直线，寿命很短）。 */
  warriorQi: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    t: number;
    max: number;
    c: string;
    /** qi=剑气直线；slam=跃击落地冲击波环。 */
    kind: "qi" | "slam";
  }[] = [];
  /** 剑气沿刀锋向前，裂地沿刀锋前后左右移动。 */
  warriorWaves: {
    snapshot: WarriorAttackSnapshot;
    kind: "qi" | "fissure";
    x: number;
    y: number;
    vx: number;
    vy: number;
    angle: number;
    t: number;
    max: number;
    /** 沿飞行方向的半宽 / 垂直方向的半高（与敌人身体半径相加）。 */
    halfW: number;
    halfH: number;
    dmg: number;
    /** 命中瞬间的位移 px（hurtEnemy 的 kx/ky 口径）。 */
    knock: number;
    stun: number;
    scale: number;
    /** 每个波面（裂地四道共享）已命中的敌人。 */
    hit: Enemy[];
  }[] = [];
  /** 连闪和三段斩记录的冲刺起点。 */
  warriorDashFromX: number | null = null;
  warriorDashFromY: number | null = null;
  /** 残心：冲刺后的下一刀残影追击窗口。 */
  warriorResolveT = 0;
  /** 残心·残影追击：延迟触发的第二刀。 */
  warriorEchoes: {
    snapshot: WarriorAttackSnapshot;
    t: number;
    angle: number;
    spread: number;
    radius: number;
    dmg: number;
    spin: boolean;
  }[] = [];
  /** 强袭：跃击落地后的攻速窗口。 */
  warriorLeapHasteT = 0;
  /** 三段斩下一段，只有武器技结算推进，与共用充能槽位无关。 */
  warriorTriDashStage = 0;
  /** 本次冲刺是否由三段斩接管（用于结束帧结算末尾攻击）。 */
  warriorTriDashActive = false;
  /** 三段斩：3 个独立冲刺槽的剩余充能时间；0 = 可用。 */
  warriorTriSlotRe: [number, number, number] = [0, 0, 0];
  /** 冲刺后移速爆发的剩余时间（战士基础机制，见 PlayerSystem 的 boost 乘区）。 */
  warriorDashBoostT = 0;
  /** 连闪·锐势：冲刺后 2 秒的暴击率/暴击伤害窗口（太刀）。 */
  warriorLianShanT = 0;
  /** 连闪·大剑特化：冲刺后 2 秒内下一刀视为重斩的窗口。 */
  warriorHeavyReadyT = 0;
  /** 三段斩第三段跃击：落地后的额外无敌时间。 */
  warriorLeapInvulnT = 0;
  /** 血偿：受伤后的挥砍增伤层数与剩余时间。 */
  warriorBloodDebtStacks = 0;
  warriorBloodDebtT = 0;
  /** 教程核心步骤：是否已经打出过重斩。 */
  tutorialHeavyDone = false;
  /** 新手教程（v83）：练习场标记与分步状态 */
  tutorialMode = false;
  tutorialStep = 0;
  /** 当前步骤条件已满足：UI 显示「下一步」，由玩家点击推进 */
  tutorialStepReady = false;
  tutorialProf: Profession | null = null;
  tutorialStartX = 0;
  tutorialStartY = 0;
  tutorialDashed = false;
  tutorialHit = false;
  tutorialProfDone = false;
  /** 射手教程第 3 步：强化弹直击造成生命损失的次数 */
  tutorialSpecialHits = 0;
  /** 教程第 1 步：按过任意移动键（不再等走满距离） */
  tutorialMoved = false;
  tutorialGemPicked = false;
  tutorialGemSpawned = false;
  tutorialDomain = createDomainTutorialProgress();
  /* —— S3 法师池运行态 ——
   *
   * 全部放 GameCore 而不是 Player：`recompute` 会用
   * `Object.assign(player, statBase())` 重建 Player，计时与标记类状态
   * 放进去会被抹掉。先例：射手池的 dodgeNextCrit / contactKnockCd。
   */
  /** 施法阶段：idle / windup（抬手，可打断）/ cast（收束，不可打断）。 */
  castPhase: MageCastPhase = "idle";
  castRateAtStart = 1;
  /** 当前施法段的剩余时间（秒）。 */
  castT = 0;
  /** 施法间隔倒计时（秒）。 */
  castCd = 0;
  /** 本次法阵的落点（起手时固化）。 */
  castX = 0;
  castY = 0;
  /**
   * 开发者无敌（仅 DEV 作弊面板使用）。
   *
   * 消费点在 `damagePlayer` 的最前面，并用 `import.meta.env.DEV` 门控：
   * 生产构建下条件恒假、整段被 tree-shake。跨重开保留（属于开发设置，
   * 不是局内状态），`resetGame` 不重置它。
   */
  devInvincible = false;
  /**
   * 开发者复活（仅 DEV）：开启后死亡不结束本局，按当前波满血复活；
   * 天赋、属性、等级等构筑原样保留。跨重开保留（属于开发设置）。
   */
  devRevive = false;
  /** 充能条：每 MB.chargeFull 次成功施法满一次，满时结算循环轴。 */
  mageCharge = 0;
  /** 满充能触发后「三格全亮」的剩余时间（秒）——读条旁 1→2→3 的计数反馈。 */
  mageChargeFlashT = 0;
  /** 值型限时护盾现值（与既有层数制护盾是两套模型）。 */
  mageShield = 0;
  /** 值型限时护盾剩余时间（秒）。 */
  mageShieldT = 0;
  /** 值型护盾本次计时的总时长（秒）：绘制剩余时间弧的基准。 */
  mageShieldMaxT = 0;
  /** 「相位」冷却剩余秒数。 */
  magePhaseCd = 0;
  /** 「镜像」冷却剩余秒数。 */
  mageMirrorCd = 0;
  /** 「镜像」虚影剩余秒数（期间不可受击、无视碰撞、不能开始新施法）。 */
  magePhaseT = 0;
  /** 「镜像」残影（吸引仇恨的诱饵）。 */
  mageDecoys: MageDecoy[] = [];
  /* —— 元素法师 v2：法杖成长与轮盘 ——
   *
   * 元素/反应/法杖等级是**职业成长**，不放 Player.upCounts：upCounts 是
   * 普通天赋卡计数器，混用会让旧卡与元素进度互相污染。
   * 全部放 GameCore，与充能/相位/镜像一致，且 recompute 不会抹掉。
   */
  /** 已获得元素，按获得顺序（最多 3 个）。 */
  mageElements: MageElement[] = [];
  /** 法杖等级 1–12（独立于玩家等级）。 */
  mageStaffLevel = 1;
  /** 当前法杖等级已累计经验。 */
  mageStaffXp = 0;
  /** 当前轮盘索引（指向 mageElements）。 */
  mageWheelIndex = 0;
  /** 当前元素阶段内已完成成功施法次数（0–3）。 */
  mageCastsInPhase = 0;
  /** 本局套装：第二元素获得后确定。 */
  mageSuit: MageSuit | null = null;
  /** 已领悟的配对反应（Lv4 一条，Lv7 补齐两条）。 */
  mageReactionIds: MageReactionId[] = [];
  /** 与 mageReactionIds 对齐的解锁法杖等级；DEV 直接配装时为 0。 */
  mageReactionUnlockLevels: number[] = [];
  /** 与 mageElements 对齐的元素选择等级；DEV 直接配装时为空。 */
  mageElementPickLevels: number[] = [];
  /** Lv12 元素大法师：主元素；未觉醒时为 null。 */
  mageMainElement: MageElement | null = null;
  /** 大法师的两个副元素出场顺序（休整期可交换）。 */
  mageSubOrder: MageElement[] = [];
  /** 法杖等级成长已获得项。 */
  mageUpgrades: MageUpgradeId[] = [];
  /**
   * 元素棱镜：第 4 次成功施法留下，下一次起可折射 2 发后消失。
   * 负责存储位置、剩余时间、记录元素、剩余折射次数与折射预算。
   */
  magePrism: {
    x: number;
    y: number;
    t: number;
    maxT: number;
    element: MageElement;
    charges: number;
    budget: number;
  } | null = null;
  /** 技能 VFX 的只读表现事件；每个固定步重建，供渲染层采样。 */
  mageVisualEvents: {
    kind: "body" | "refract" | "shadow" | "burst";
    at: number;
    element: MageElement;
    x: number;
    y: number;
    radius: number;
    source?: { x: number; y: number };
  }[] = [];
  /** 大法师主强：延迟生效的陨火/新星。 */
  mageDelayedBlasts: {
    x: number;
    y: number;
    R: number;
    t: number;
    maxT: number;
    element: MageElement;
    kind: "meteor" | "nova";
    damage: number;
    attackerStats: Readonly<CombatStatsSnapshot>;
    resistancePen: number;
  }[] = [];
  /** 大法师主强留下的燃烧地面/寒霜减速场。 */
  mageGroundZones: {
    x: number;
    y: number;
    R: number;
    t: number;
    maxT: number;
    tickT: number;
    element: MageElement;
    kind: "burn" | "frost";
    damage: number;
    attackerStats?: Readonly<CombatStatsSnapshot>;
    resistancePen?: number;
  }[] = [];
  /** 重叠火地共享节拍。逐目标保存各最强来源实际覆盖的秒数。 */
  mageFirePulse: {
    remaining: number;
    coverage: Map<Enemy, Map<GameCore["mageGroundZones"][number], number>>;
  } | null = null;
  /** 副元素拍的主球→落点连线与主元素盖章表现。 */
  mageBridgeFx: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    element: MageElement;
    rune: MageElement;
    t: number;
    maxT: number;
  } | null = null;
  /** 休整面板的法师细分伤害；不并入通用 dmgBy，避免双重计数。 */
  mageDmgBy = emptyMageDamage();
  private mageWaveStartDmgBy = emptyMageDamage();
  /** 棱镜折射的纯表现事件：从棱镜射向落点的光束与命中闪光。 */
  magePrismBeams: {
    x: number;
    y: number;
    points: { x: number; y: number }[];
    /** 当前法阵元素（伤害/状态按它结算）。 */
    element: MageElement;
    /** 棱镜记录元素（水晶颜色）。 */
    stored: MageElement;
    t: number;
    maxT: number;
  }[] = [];
  /** 分影/双影协奏的残影表现。 */
  mageShadows: {
    side: -1 | 1;
    t: number;
    maxT: number;
    element: MageElement;
  }[] = [];
  /**
   * 法杖 Lv1/4/7 的元素选择与 Lv12 主元素选择：待选类型。
   * 复用旧补选面板的 slots 展示，但不消耗天赋次数。
   */
  mageElementPickPending:
    | "first"
    | "second"
    | "third"
    | "grandmaster"
    | null = null;
  /** 一波内连续触发多次选择时排队，休整时在 pending 之后依次处理。 */
  mageElementPickQueue: ("second" | "third" | "grandmaster")[] = [];
  growth = newGrowthLedger();
  settleGrowth = settleGrowth.bind(this);
  /** v5 两字段同步记录剩余次数。旧待选结清前分别表示额度和点数。 */
  attrPicks = 0;
  attributePoints = 0;
  attrQualityBoosts = 0;
  /** 已正式发放属性的最后一次休整。胜利页仍是上一波。 */
  attrMilestoneWave = 0;
  attrGrantedThisWave = 0;
  attrChoices: AttributeOffer[] = [];
  /** 本「次选择」的刷新额度是否已用掉（每次选择各有一次，选完重置） */
  attrRefreshUsed = false;
  chainCd = 0;
  /** 强化弹定期触发进度。自动射击与双段疾冲结束时推进，达到 SPECIAL_SHOT_EVERY 时随射击重置。 */
  shotCounter = 0;
  /** 「过载」：已触发的强化弹次数（只计强化弹触发，不计弹丸数）。 */
  specialShotCount = 0;
  /** 强化弹等级/经验/已获得升级（一局内成长，resetGame 重置） */
  specialLevel = 1;
  specialXp = 0;
  specialUpgrades: SpecialUpgradeId[] = [];
  /** 激光升级的短寿命表现层 */
  lasers: { x1: number; y1: number; x2: number; y2: number; t: number }[] = [];
  wavePhase: WavePhase = "fight";
  /** 清场早于收球，等待清尸、跃击落地和换影回身时仍可能处在 fight。 */
  waveCleared = false;
  /** 含本波治疗效率。0 表示尚未领取但没有回复来源，null 表示没有待领额度。 */
  pendingRestHeal: number | null = null;
  collectionDash = false;
  private resolvingPlayerHit = false;

  get combatActive() {
    return this.state === "play" && this.wavePhase === "fight" && !this.startTalentPending && !this.waveCleared;
  }

  confirmWaveClear() {
    if (!this.combatActive || this.tutorialMode || this.resolvingPlayerHit || this.player.hp <= 0 ||
        this.quota <= 0 || this.spawnedThisWave < this.quota || this.enemies.some(e => !e.dead)) return;
    // hp 为零仍可能等着分裂或神速收刀。确认死亡后才撤销尚未命中的敌方攻击。
    this.waveCleared = true;
    this.pendingRestHeal = restHealingAmount(this.player.regen, this.waveN, this.difficultyTier);
    this.ebullets.length = 0;
    this.hazards.length = 0;
    this.webs.cancelShots();
  }
  waveN = 1;
  quota = 20;
  spawnedThisWave = 0;
  /** 普通波临时调度。休整断点只保存整波结果。 */
  waveBatches: WaveBatches | null = null;
  /** 本波首个普通槽位的主题保底怪；消费一次后清空。 */
  themeGuarantee: string | null = null;
  /** 本波已由满血血包转化的最大生命点数（换波清零，加成本身永久保留） */
  potionGrow = 0;
  /**
   * Combat Foundation S4-C C3-A（D-C3-01）：满血血包永久 maxHp 成长的**实例级
   * 持久来源**（权威）。每波转化时累计，跨换波保留、仅 resetGame 重置；
   * 属性投影（TalentStatSources.applyTalentStatProjection）以本值参与 maxHp
   * 解析（base = statBase().maxhp + potionMaxHpGrow，只计一次）。Player 实体
   * 上的 maxhp 为兼容投影（转化处即时双写保持当帧读取行为），非持久来源。
   * 非 Player 字段：不进实体序列化（parity 快照不受影响，先例 potionGrow）。
   */
  potionMaxHpGrow = 0;
  /** 本波普通怪已掉落的成长徽记数（精英普通宝箱不占此名额） */
  boxDropsThisWave = 0;
  /** 历史精英宝箱点数（当前不再投放，保留给后续 Boss 强化宝箱） */
  eliteBoxPointsThisWave = 0;
  /** 已拾取、待开启的宝箱数 */
  boxPicks = 0;
  /** 旧口径包含溢出。新账只记实际扣血，旧断点的缺口不得补零。 */
  dmgBy = emptyDamageTotals();
  private waveStartDamage = emptyDamageTotals();
  effectiveDmgBy: DamageTotals | null = emptyDamageTotals();
  private waveStartEffectiveDamage: DamageTotals | null = emptyDamageTotals();
  effectiveFromWave: number | null = 1;
  private damageErrors: Partial<DamageTotals> = {};
  private effectiveErrors: Partial<DamageTotals> = {};

  recordDamage(source: DamageSource, settled: number, effective: number) {
    addDamage(this.dmgBy, this.damageErrors, source, settled);
    if (this.effectiveDmgBy)
      addDamage(this.effectiveDmgBy, this.effectiveErrors, source, effective);
  }
  private waveStartTotals = { time: 0, kills: 0, damageTaken: 0, hpLoss: 0 };
  waveResult: ActiveRunSnapshot["stats"]["waveResult"];
  /** 按实际拾取记账，未拾取时不能推断徽记会增加额度还是触发满额补偿。 */
  obeliskReward?: ObeliskReward;

  beginWaveReport() {
    this.waveCleared = false;
    this.pendingRestHeal = null;
    this.collectionDash = false;
    this.playerKnockT = this.playerKnockVx = this.playerKnockVy = 0;
    // DEV 工具可保留构筑并回跳波次。未来波的受击不能写入更早的断点。
    if (import.meta.env.DEV && this.runRecentHits.some((hit) => (hit.wave ?? 0) > this.waveN))
      this.runRecentHits = this.runRecentHits.filter((hit) => (hit.wave ?? 0) <= this.waveN);
    // 只有真正开波才能接续旧局实损，和对敌有效伤害的起算波无关。
    if (import.meta.env.DEV && this.hpLoss && this.hpLoss.fromWave > this.waveN) this.hpLoss = undefined;
    if (!this.hpLoss && this.waveN > 1) this.hpLoss = emptyHpLoss(this.waveN);
    this.waveStartTotals = {
      time: this.time, kills: this.kills, damageTaken: this.runDamageTaken, hpLoss: this.hpLoss?.total ?? 0,
    };
    this.waveResult = undefined;
    this.obeliskReward = undefined;
    this.mageDelayedBlasts = [];
    this.mageGroundZones = [];
    this.mageFirePulse = null;
    this.mageBridgeFx = null;
    this.waveStartDamage = { ...this.dmgBy };
    this.damageErrors = {};
    this.effectiveErrors = {};
    // 续玩重读、选卡及从胜利页进入无尽休整均不经过此处。
    if (import.meta.env.DEV && this.waveN === 1 && this.effectiveFromWave !== 1) {
      // 旧局通过开发面板跳回第一波，仍然无法补齐历史。下个完整波再单独起算。
      this.effectiveFromWave = null;
      this.effectiveDmgBy = null;
    } else {
      this.effectiveFromWave = Math.min(this.effectiveFromWave ?? this.waveN, this.waveN);
      this.effectiveDmgBy ??= emptyDamageTotals();
    }
    this.waveStartEffectiveDamage = this.effectiveDmgBy && { ...this.effectiveDmgBy };
    this.mageWaveStartDmgBy = {
      ...this.mageDmgBy,
      reaction: { ...this.mageDmgBy.reaction },
    };
  }
  /** 首次进入休整时固定战果，之后选卡、续玩或转入无尽均不重新计时。 */
  finishWaveReport() {
    // 极早期胜利断点没有单波战果，转无尽休整时仍只显示累计值。
    if (this.victory && this.endlessMode && this.wavePhase === "rest" && !this.waveResult) return;
    const start = this.waveStartTotals;
    this.waveResult ??= {
      elapsed: Math.max(0, this.time - start.time),
      kills: Math.max(0, this.kills - start.kills),
      damageTaken: Math.max(0, this.runDamageTaken - start.damageTaken),
      ...(this.hpLoss && { hpLoss: Math.max(0, this.hpLoss.total - start.hpLoss) }),
      ...(this.obeliskReward && { obeliskReward: this.obeliskReward }),
    };
  }
  waveDamage(): DamageTotals {
    const result = damageSince(this.dmgBy, this.waveStartDamage);
    if (this.effectiveDmgBy && this.waveStartEffectiveDamage) {
      // 两账的累计基数不同。仅在原累计精度内对齐差值，避免无溢出的来源显示微量溢出。
      for (const key of Object.keys(result) as DamageSource[]) {
        const total = this.dmgBy[key] ?? 0;
        const effective = (this.effectiveDmgBy[key] ?? 0) - (this.waveStartEffectiveDamage[key] ?? 0);
        const expected = (this.waveStartDamage[key] ?? 0) + effective;
        if (effective > 0 && reachesDamageThreshold(total, expected) && reachesDamageThreshold(expected, total))
          result[key] = effective;
      }
    }
    return result;
  }
  waveEffectiveDamage(): DamageTotals | null {
    return this.effectiveDmgBy && this.waveStartEffectiveDamage &&
      damageSince(this.effectiveDmgBy, this.waveStartEffectiveDamage);
  }
  waveMageDamage() {
    const result = emptyMageDamage();
    for (const key of ["body", "refract"] as const)
      result[key] = this.mageDmgBy[key] - this.mageWaveStartDmgBy[key];
    for (const id of Object.keys(result.reaction) as MageReactionId[])
      result.reaction[id] =
        this.mageDmgBy.reaction[id] - this.mageWaveStartDmgBy.reaction[id];
    return result;
  }
  bpMode: Panel = null;
  slots: Slot[] = [];
  talentRoute = createTalentRouteState();
  /** 只影响本次展开，返回和读档始终复用原 slots。 */
  branchIndex: number | null = null;
  priorityDraft: string | null = null;
  keys: Record<string, boolean> = {};
  /** 键位设置（v79）：GameUI 启动时从 localStorage 载入；resetGame 不重置。 */
  keybinds: KeyBindings = { ...DEFAULT_KEYBINDS };
  /**
   * 触屏或手柄的八向向量（取值只可能是 -1 / 0 / 1）。
   *
   * 刻意与 `keys` 分开：物理键盘的按下态和虚拟摇杆的当前方向必须能同时存在，
   * 合到同一张表里会互相覆盖（症状是松手后角色仍在走）。
   * 两者都没有方向输入时，`PlayerSystem` 走原键盘分支。
   */
  moveX = 0;
  moveY = 0;
  readonly combatInput = new CombatInput();
  /** 八向走位与居合瞄准统一取向。摇杆有输入时不掺入键盘的另一轴。 */
  get directionX() {
    return this.moveX || this.moveY ? this.moveX : Number(!!this.keys[FIXED_MOVEMENT.right]) - Number(!!this.keys[FIXED_MOVEMENT.left]);
  }
  get directionY() {
    return this.moveX || this.moveY ? this.moveY : Number(!!this.keys[FIXED_MOVEMENT.down]) - Number(!!this.keys[FIXED_MOVEMENT.up]);
  }
  /** 仅用于识别触屏冲刺的按下沿。 */
  dashHeld = false;
  view: GameView = silentView;
  /** 图鉴：旁路观测状态，不参与模拟，也不在 parity 快照的字段白名单内 */
  codex!: CodexSystem;
  /**
   * 图鉴击杀计数（M4）：按**裸类型键**累计本局击杀（如 `slime`、`brute_elite`）。
   * 由 `CombatSystem.killEnemy` 写入，波末 / 局末由图鉴消费后清空。
   * 刻意做成普通字段而非图鉴 API —— 战斗系统因此完全不依赖 `CodexSystem`。
   */
  killLog: Record<string, number> = {};
  /* ---- v147 死亡总结运行统计：只服务局末回顾，不参与战斗数值 ---- */
  runDamageTaken = 0;
  hpLoss: PlayerHpLoss | undefined = emptyHpLoss(1);
  runDamageTakenByCause: Record<DamageCause, number> = {
    contact: 0,
    projectile: 0,
    explosion: 0,
    dot: 0,
    unknown: 0,
  };
  runRecentHits: DamageTakenEvent[] = [];
  runHighestHit: { amount: number; source: DamageSource } = {
    amount: 0,
    source: "melee",
  };
  runEliteKills = 0;
  runBossKills = 0;
  runSummary: RunSummary | null = null;
  constructor(
    public audio = new AudioService(),
    public storage = new StorageService(),
    codexStore?: CodexStorage,
    public runSave = new RunSaveService(),
    private readonly techStore = new TechStore(undefined, () => {
      const checkpointId = runSave.getRecoverySlot()?.runId;
      return runSave.lastError ? null : storage.pendingShardRunIds(checkpointId);
    }),
  ) {
    runSave.bindHistory(storage);
    this.codex = new CodexSystem(new CodexStore(codexStore));
    this.codex.load();
    this.resetGame();
  }
  tierWeights = tierWeights.bind(this);
  pickTier = pickTier.bind(this);
  availTalents = availTalents.bind(this);
  canOffer = canOffer.bind(this);
  hasTalentReplacement = hasTalentReplacement.bind(this);
  recompute = recompute.bind(this);
  rollPicks = rollPicks.bind(this);
  rollBoxPicks = rollBoxPicks.bind(this);
  rollOne = rollOne.bind(this);
  learnTalent = learnTalent.bind(this);
  openLevelPanel = openLevelPanel.bind(this);
  openBoxPanel = openBoxPanel.bind(this);
  openAttrPanel = openAttrPanel.bind(this);
  grantAttrPicks = grantAttrPicks.bind(this);
  refreshAttr = refreshAttr.bind(this);
  chooseAttr = chooseAttr.bind(this);
  refreshSlot = refreshSlot.bind(this);
  chooseSlot = chooseSlot.bind(this);
  closeTalentDetail = closeTalentDetail.bind(this);
  editTalentPriority = editTalentPriority.bind(this);
  confirmTalentPriority = confirmTalentPriority.bind(this);
  spawnEnemy = spawnEnemy.bind(this);
  nearestEnemy = nearestEnemy.bind(this);
  hurtEnemy = hurtEnemy.bind(this);
  killEnemy = killEnemy.bind(this);
  applyBurnDot = applyBurnDot.bind(this);
  applyBurnGroundDot = applyBurnGroundDot.bind(this);
  meleeSwing = meleeSwing.bind(this);
  warriorLeap = warriorLeap.bind(this);
  releaseIai = warriorIaiRelease.bind(this);
  warriorLianShanDash = warriorLianShanDash.bind(this);
  // S3 法师池：施法状态机、元素状态、以及「脱离」槽的两个触发器。
  // 后两者由 CombatSystem.damagePlayer 调用——CombatSystem 不 import
  // MageSystem（避免运行时循环），统一走 GameCore 上的方法引用。
  updateMageCasting = updateMageCasting.bind(this);
  updateMageElements = updateMageElements.bind(this);
  devSetStaffLevel = devSetStaffLevel.bind(this);
  devConfigureElementalMage = devConfigureElementalMage.bind(this);
  swapMageSubOrder = () => {
    const changed = swapMageSubOrderCommand(this);
    if (changed && this.wavePhase === "rest") this.saveRunCheckpoint();
    return changed;
  };
  interruptMageCast = interruptMageCast.bind(this);
  triggerPhaseEscape = triggerPhaseEscape.bind(this);
  triggerMirrorDecoy = triggerMirrorDecoy.bind(this);
  startTutorial = startTutorial.bind(this);
  updateTutorial = updateTutorial.bind(this);
  advanceTutorial = advanceTutorial.bind(this);
  finishTutorial = finishTutorial.bind(this);
  addText = addText.bind(this);
  damagePlayer = (...args: Parameters<typeof damagePlayer>) => {
    // 荆棘、碎盾反震可以在受击中消灭最后一只怪。先结清不屈、阵亡或 DEV 同波重开。
    const nested = this.resolvingPlayerHit, enemies = this.enemies, kills = this.kills;
    this.resolvingPlayerHit = true;
    try {
      return damagePlayer.call(this, ...args);
    } finally {
      this.resolvingPlayerHit = nested;
      if (!nested && this.enemies === enemies && this.kills !== kills) this.confirmWaveClear();
    }
  };
  gainSpecialXp = gainSpecialXp.bind(this);
  devSetSpecialLevel = devSetSpecialLevel.bind(this);
  devSetLaserLevel = devSetLaserLevel.bind(this);
  devSetMissileLevel = devSetMissileLevel.bind(this);
  devSetDomainLevel = devSetDomainLevel.bind(this);
  clearDomainTransient() { clearDomainTransient(this); }
  clearArenaObjects() { this.arena.clearOnRest(this); }
  missileDash = missileDash.bind(this);
  clearMissileTransient(clearInventory = false) { clearMissileTransient(this, clearInventory); }
  /** 返回开始页的 Boss 清理命令，UI 不直接改危险区或敌人字段。 */
  clearBossEncounter() {
    clearBossTransient(this);
    this.enemyVisualEvents = [];
    this.enemies = this.enemies.filter((e) => !e.boss && !e.bossSummon);
  }
  resetMissileWeapon() { this.missile = createMissileState(); }
  laserDash = laserDash.bind(this);
  update = update.bind(this);
  waveQuota = waveQuota.bind(this);
  startNextWave = startNextWave.bind(this);
  enterRest = enterRest.bind(this);
  resetGame(
    prof: Profession = "shooter",
    warriorStyle: WarriorStyle = "katana",
    shooterWeapon: ShooterWeapon = "charged",
    mageWeapon: MageWeapon = 'arcane',
    difficultyTier: DifficultyTier = 0,
    fateTax = false,
  ) {
    if (!isProfessionAvailable(prof)) return;
    // S3：职业必须在重建 Player 之前确定——属性投影以 statBase(prof) 重建，
    // 法师的施法速度/施法距离与战士的武器形态来自职业 base。
    if (import.meta.env.DEV) clearDevKatanaTrial(this);
    this.prof = prof;
    this.setDifficulty(difficultyTier, fateTax);
    this.victory = false;
    this.endlessMode = false;
    this.runId = undefined;
    this.progressionSource = "v317";
    this.arena.clearOnRest(this);
    this.runTech = createRunTech();
    this.pendingVictoryRecord = null;
    this.runRecordTimestamp = null;
    this.lastRunRecordError = null;
    this.runUnlocks = [];
    this.hasSavedCheckpoint = false;
    this.lastRunSaveError = null;
    this.audio.stopDomainAudio();
    this.mageWeapon = prof === 'mage' ? mageWeapon : 'arcane';
    this.domain = createDomainState();
    this.shooterWeapon = prof === "shooter" ? shooterWeapon : "charged";
    this.missile = createMissileState();
    this.laser = createLaserState();
    this.lifestealWindow.length = 0;
    this.laserLevel = 1;
    this.laserXp = 0;
    this.laserUpgrades = [];
    this.warriorStyle =
      prof === "warrior" ? warriorStyle : "katana";
    this.audio.cancelCues();
    this.tutorialMode = false;
    this.tutorialStep = 0;
    this.tutorialStepReady = false;
    this.tutorialProf = null;
    this.tutorialDashed = false;
    this.tutorialHit = false;
    this.tutorialProfDone = false;
    this.tutorialSpecialHits = 0;
    this.tutorialMoved = false;
    this.tutorialHeavyDone = false;
    this.tutorialGemPicked = false;
    this.tutorialGemSpawned = false;
    this.tutorialDomain = createDomainTutorialProgress();
    this.player = {
      x: WORLD.w / 2,
      y: WORLD.h / 2,
      r: 4,
      hp: 100,
      lvl: 1,
      xp: 0,
      xpNext: 6,
      fireCd: 0,
      upCounts: {},
      picks: [],
      ...statBase(prof, this.warriorStyle, this.mageWeapon),
    };
    this.player.hp = this.player.maxhp;
    clearBossTransient(this);
    this.enemyVisualEvents = [];
    this.enemies = [];
    this.bullets = [];
    this.gems = [];
    this.potions = [];
    this.boxes = [];
    this.burnZones = [];
    this.trailZones = [];
    this.webs.clear();
    this.waveEliteAffixes = [];
    this.dashFireBoostT = 0;
    this.specialLoaded = false;
    this.dodgeNextCrit = false;
    this.dodgeNextDmg = 1;
    this.dodgeProcT = 0;
    this.dodgeBoostT = 0;
    this.contactKnockCd = 0;
    this.counterCd = 0;
    this.playerKnockT = 0;
    this.playerKnockVx = 0;
    this.playerKnockVy = 0;
    // 新局尚未处理波末天赋。
    this.waveTalentGiven = false;
    this.parts = [];
    this.texts = [];
    this.meteors = [];
    this.missiles = [];
    this.bolts = [];
    this.slashes = [];
    this.ebullets = [];
    // 首卡选定前模拟冻结，场景也要立即显示角色所在区域。
    syncPlayerCamera(this);
    this.time = 0;
    this.combatStep = 0;
    this.kills = 0;
    this.killLog = {};
    this.runDamageTaken = 0;
    this.hpLoss = emptyHpLoss(1);
    this.runDamageTakenByCause = {
      contact: 0,
      projectile: 0,
      explosion: 0,
      dot: 0,
      unknown: 0,
    };
    this.runRecentHits = [];
    this.runHighestHit = { amount: 0, source: "melee" };
    this.runEliteKills = 0;
    this.runBossKills = 0;
    this.runSummary = null;
    this.spawnCd = 1.2;
    this.shake = 0;
    this.hurtFlash = 0;
    this.learnedUltimate = new KatanaUltimate();
    this.enemyTime = 0;
    this.katanaXp = 0;
    if (KATANA_BRANCHING_ENABLED) this.katanaRoute = undefined;
    this.katanaLevelUpAt = -Infinity;
    this.pendingLevels = 0;
    this.startTalentPending = false;
    // S3 法师池运行态归零
    this.castPhase = "idle";
    this.castT = 0;
    this.castCd = 0;
    this.castX = 0;
    this.castY = 0;
    this.mageCharge = 0;
    this.mageChargeFlashT = 0;
    this.mageShield = 0;
    this.mageShieldT = 0;
    this.mageShieldMaxT = 0;
    this.magePhaseCd = 0;
    this.mageMirrorCd = 0;
    this.magePhaseT = 0;
    this.mageDecoys = [];
    this.mageElements = [];
    this.mageStaffLevel = 1;
    this.mageStaffXp = 0;
    this.mageWheelIndex = 0;
    this.mageCastsInPhase = 0;
    this.mageSuit = null;
    this.mageMainElement = null;
    this.mageSubOrder = [];
    this.mageReactionIds = [];
    this.mageReactionUnlockLevels = [];
    this.mageElementPickLevels = [];
    this.mageUpgrades = [];
    this.magePrism = null;
    this.magePrismBeams = [];
    this.mageVisualEvents = [];
    this.weaponEvents = [];
    this.mageDelayedBlasts = [];
    this.mageGroundZones = [];
    this.mageFirePulse = null;
    this.mageBridgeFx = null;
    this.mageShadows = [];
    this.mageElementPickPending = prof === "mage" && this.mageWeapon === "arcane" ? "first" : null;
    this.mageElementPickQueue = [];
    this.warriorFlowStacks = 0;
    this.katanaThrusts.length = 0;
    this.katanaGaleCount = 0;
    this.katanaWindShield = 0;
    this.katanaWindShieldT = 0;
    this.katanaSpinCd = 0;
    this.resetKatanaFocus();
    this.katanaGales.length = 0;
    this.warriorSwingCount = 0;
    this.warriorLeapState = null;
    this.warriorChainCount = 0;
    this.warriorIaiStacks = 0;
    this.warriorIaiDist = 0;
    this.warriorIaiHasteT = 0;
    this.katanaIaiOverchargeAt = -Infinity;
    this.warriorIaiEvents = [];
    this.warriorIaiEventSeq = 0;
    this.iaiStar = null;
    this.iaiAfterblades.length = 0;
    this.clearKatanaShadows();
    this.warriorIaiRush = null;
    this.combatInput.clear();
    this.warriorIaiLanded = false;
    this.warriorIaiContactUntil = -1;
    this.warriorIaiTrailRelease = null;
    this.warriorIaiHitFx = [];
    this.warriorQi = [];
    this.warriorWaves = [];
    this.warriorDashFromX = null;
    this.warriorDashFromY = null;
    this.warriorResolveT = 0;
    this.warriorEchoes = [];
    this.warriorLeapHasteT = 0;
    this.warriorTriDashStage = 0;
    this.warriorTriDashActive = false;
    this.warriorTriSlotRe = [0, 0, 0];
    this.warriorDashBoostT = 0;
    this.warriorLianShanT = 0;
    this.warriorHeavyReadyT = 0;
    this.warriorLeapInvulnT = 0;
    this.warriorBloodDebtStacks = 0;
    this.warriorBloodDebtT = 0;
    this.tutorialHeavyDone = false;
    this.growth = newGrowthLedger();
    this.attributePicks = [];
    this.attributePoints = 0;
    this.attrQualityBoosts = 0;
    this.attrMilestoneWave = 0;
    this.qualityScore = 0;
    this.attrPicks = 0;
    this.attrGrantedThisWave = 0;
    this.attrChoices = [];
    this.attrRefreshUsed = false;
    this.chainCd = 0;
    this.shotCounter = 0;
    this.specialShotCount = 0;
    this.specialLevel = 1;
    this.specialXp = 0;
    this.specialUpgrades = [];
    this.lasers = [];
    this.wavePhase = "fight";
    this.waveN = 1;
    this.quota = this.waveQuota(1);
    this.spawnedThisWave = 0;
    this.waveBatches = null;
    this.themeGuarantee = null;
    this.potionGrow = 0;
    this.potionMaxHpGrow = 0; // C3-A：新游戏重置累计永久成长（D-C3-01/契约 §6 生命⑤）
    this.boxDropsThisWave = 0;
    this.eliteBoxPointsThisWave = 0;
    this.boxPicks = 0;
    this.dmgBy = emptyDamageTotals();
    this.effectiveDmgBy = emptyDamageTotals();
    this.effectiveFromWave = 1;
    this.mageDmgBy = emptyMageDamage();
    this.beginWaveReport();
    this.bpMode = null;
    this.slots = [];
    this.talentRoute = createTalentRouteState();
    this.branchIndex = null;
    this.priorityDraft = null;
    this.keys = {};
    this.moveX = 0;
    this.moveY = 0;
    this.dashHeld = false;
    this.statsFrom = "play";
    this.view.reset();
  }
  /**
   * 写入触屏或手柄方向。只接受八向量，防止上层误传模拟量
   * 悄悄改变移动规则（摇杆是离散八向，不是 360° 自由方向）。
   */
  setMoveAxis(x: number, y: number) {
    this.moveX = Math.max(-1, Math.min(1, Math.round(x)));
    this.moveY = Math.max(-1, Math.min(1, Math.round(y)));
  }
  /** 触屏点按只送一次。松手不撤回两次采样间的短按。 */
  setDashHeld(held: boolean) {
    if (held && !this.dashHeld) this.combatInput.press(this, "dash");
    this.dashHeld = held;
  }
  /** 清空触屏或手柄输入（沿用原接口） */
  clearTouchInput() {
    this.moveX = 0;
    this.moveY = 0;
    this.dashHeld = false;
  }
  /**
   * 开局。
   *
   * @param prof 职业（S3 起可选射手 / 法师）。职业在 `resetGame(prof)` 里
   * 写定——`view.started()` 的 `openLevelPanel` 会立刻按 `this.prof` 过滤
   * 卡池，职业必须先定，否则第一批卡是按上一个职业抽的；Player 的
   * 施法速度/施法距离 base 也随职业重建。
   */
  setDifficulty(tier: DifficultyTier, fateTax: boolean) {
    this.difficultyTier = IS_DEMO ? 0 : normalizeDifficultyTier(tier);
    this.fateTax = IS_DEMO ? false : fateTax;
  }
  startGame(
    prof?: Profession,
    warriorStyle?: WarriorStyle,
    shooterWeapon?: ShooterWeapon,
    mageWeapon?: MageWeapon,
    difficultyTier: DifficultyTier = this.difficultyTier,
    fateTax: boolean = this.fateTax,
  ) {
    const nextProf = prof ?? "shooter";
    if (!isProfessionAvailable(nextProf)) return;
    if (IS_DEMO && (!isWeaponAvailable(shooterWeapon ?? "charged") || difficultyTier !== 0 || fateTax !== false)) return;
    // 新局、重试及教程转正式局都必须在替换旧断点前拦截。
    if (KATANA_ENTRY_PAUSED && prof === "warrior" && warriorStyle !== "greatsword") return;
    // 选职业、武器或自动教程期间可能已经换档。清档前核对，避免先重建新局再发现冲突。
    if (this.state === "over" && !this.canRetry) return;
    // 选人或自动引导期间存储可能恢复，替换断点前再尝试一次未到账的残片和通关战绩。
    const previous = this.runSave.getSummary();
    const defeat = previous ? null : this.runSave.getPendingDefeat();
    const status = previous ? this.storage.checkRun(checkpointIdentity(previous))
      : defeat ? this.storage.checkRun(recordIdentity(defeat)) : "missing";
    if (this.runSave.protectedSlot || status === "conflict" || status === "unavailable") {
      this.runSave.protectRun();
    } else if (previous) {
      if (previous.tech?.pending.length) this.creditSavedShards(previous);
      if (this.state !== "over") this.retryPendingVictory(previous);
    } else this.retryPendingDefeat(defeat);
    if (this.state === "over" && this.victory && !this.endlessMode) {
      this.leaveVictory();
    } else if (!this.runSave.protectedSlot) {
      if (!this.clearSavedRun() && !this.runSave.conflicted) this.runSave.protectRun();
    }
    if (this.runSave.conflicted) {
      this.view.checkpointChanged?.();
      return;
    }
    this.resetGame(
      nextProf,
      warriorStyle,
      shooterWeapon,
      mageWeapon,
      difficultyTier,
      fateTax,
    );
    if (KATANA_BRANCHING_ENABLED && isKatanaRun(this)) this.katanaRoute = "branch";
    this.runTech = isTechTreeEnabled() ? createRunTech(this.techStore.load()) : createRunTech();
    this.lastRunSaveError = this.runSave.lastError;
    if (this.prof === 'mage' && this.mageWeapon === 'domain') this.audio.warmDomain();
    this.state = "play";
    // S2 修订（用户反馈）：开局送 1 次天赋，让第 1 波起就有一次成长。
    // **必须在 view.started() 之前记账**：面板是 UI 在 started 回调里按
    // pendingLevels 打开的，写在后面会让回调读到 0、面板根本不弹
    //（已验证踩坑：测试全绿但功能未生效，靠截图才发现）。
    // 也不在这里直接调 openLevelPanel：那会走 rollPicks 消耗 Math.random，
    // 把基于种子的确定性测试与 parity 全部打乱。
    // 太刀按武器等级入队。其他武器开局选一次，后续由 WaveSystem.enterRest 按 planRest 排期发放。
    this.pendingLevels = 1;
    this.startTalentPending = true; // #136：选完天赋才开跑（step 冻结）
    this.view.started();
    this.audio.startCue();
  }
  togglePause() {
    this.combatInput.clear();
    if (this.state === "play") {
      // 休整回复只结算一次。返回主菜单前保留暂停时的进度。
      if (this.wavePhase === "rest") this.saveRunCheckpoint();
      this.state = "pause";
      this.view.paused(true);
    } else if (this.state === "pause") {
      this.state = "play";
      this.view.paused(false);
    }
  }
  /**
   * Issue #100：属性面板的来源层，决定关闭时回到哪里。
   * 从暂停进入的必须回暂停——玩家只是看一眼属性，返回却直接恢复战斗会挨打。
   * 该字段不进 parity 快照白名单，也不参与任何数值计算。
   */
  statsFrom: "play" | "pause" = "play";
  /** Issue #34：底部面板(Z:11/12)会压住属性面板(Z:10)——
   *  面板命令入口先自动关闭属性面板，保证底部面板按钮始终可用。 */
  ensurePlay() {
    // Issue #100：先复位来源，保持「面板命令强制回战斗态」的既有语义
    if (this.state === "stats") {
      this.statsFrom = "play";
      this.toggleStats();
    }
  }
  toggleStats() {
    if (this.state === "play" && this.priorityDraft !== null) return;
    this.combatInput.clear();
    if (this.state === "play") {
      this.statsFrom = "play";
      this.state = "stats";
      noteTutorialStatsOpened(this);
      this.view.stats(true);
    } else if (this.state === "stats") {
      this.view.stats(false);
      if (this.statsFrom === "pause") {
        this.statsFrom = "play";
        this.state = "pause";
        this.view.paused(true);
      } else {
        this.state = "play";
      }
    }
  }
  /**
   * Issue #100：从暂停界面进入属性面板（触屏无 C 键时的唯一入口）。
   * 先收起暂停面板再开属性——`#ov-stats`(30) 低于 `#ov-pause`(60)，同时存在会被盖住。
   * @returns 是否进入成功（非暂停态直接拒绝）
   */
  openStatsFromPause(): boolean {
    if (this.state !== "pause") return false;
    this.statsFrom = "pause";
    this.state = "stats";
    this.view.paused(false);
    noteTutorialStatsOpened(this);
    this.view.stats(true);
    return true;
  }
  get phase(): GameState {
    if (this.state !== "play") return this.state;
    if (this.bpMode === "level") return "levelup";
    if (this.wavePhase === "rest") return "report";
    return "play";
  }
  step(dt: number) {
    // 每个固定步换新数组，渲染层按引用去重，不会重播上一帧事件。
    this.mageVisualEvents = [];
    this.weaponEvents = [];
    // #136：开局天赋未选定时冻结整个模拟——选完天赋才开始游戏。
    // 局中升级/报告面板的「非暂停」语义不变（v14 设计）。
    if (
      this.state === "play" &&
      !(this.startTalentPending && this.bpMode === "level")
    )
      this.update(dt);
  }
  get katanaOpening(): boolean {
    return isKatanaRun(this) && this.startTalentPending && this.bpMode === "level";
  }

  get blankKatanaChoice(): boolean {
    return isKatanaRun(this) && this.bpMode === "level" && this.pendingLevels > 0 &&
      !this.mageElementPickPending && this.slots.length === 0;
  }

  skipBlankKatanaChoice(): void {
    if (this.state !== "play" || !this.blankKatanaChoice) return;
    this.pendingLevels--;
    this.startTalentPending = false;
    this.bpMode = null;
    if (this.wavePhase === "rest") this.advanceRestChoices();
    else if (this.pendingLevels > 0) this.openLevelPanel();
    else this.view.level();
  }

  skipBoxChoices() {
    if (this.state !== "play" || this.bpMode !== "box") return;
    this.drainBoxPicks();
    this.slots = [];
    this.bpMode = null;
    if (this.wavePhase === "rest") this.advanceRestChoices();
    else this.view.level();
  }

  /** 只在进入休整或结清一轮选择后调用。已有候选的断点直接复用，不走重抽。 */
  advanceRestChoices(): void {
    if (this.state !== "play" || this.wavePhase !== "rest" || this.growth.legacy?.phase === "victory") return;
    if (this.bpMode === "attr" && this.attrChoices.length || this.bpMode === "level" && this.slots.length ||
        this.bpMode === "box" && this.slots.length) return;
    this.settleGrowth();
    if (this.player.xp >= this.player.xpNext) grantPlayerXp(this, 0);
    this.bpMode = null;
    this.attrChoices = [];
    this.slots = [];
    if (this.attributePoints > 0 && this.attrPicks > 0) return this.openAttrPanel();
    if (this.mageElementPickPending || this.pendingLevels > 0) return this.openLevelPanel();
    if (!isKatanaRun(this) && !this.waveTalentGiven && this.growth.talentDebt > 0) {
      this.waveTalentGiven = true;
      this.growth.talentDebt--;
      this.pendingLevels++;
      return this.openLevelPanel();
    }
    if (this.boxPicks > 0) return this.openBoxPanel();
    this.bpMode = "rest";
    this.saveRunCheckpoint();
    this.showRestBar();
  }

  showRestBar() {
    this.view.rest();
  }
  /**
   * DEV 复活：保留本局构筑（天赋/属性/等级），清场后从当前波重新开始。
   * 只由 `gameOver` 在 `devRevive` 开启时调用；不写战绩。
   */
  private devReviveRun() {
    clearDomainTransient(this);
    clearMissileTransient(this, true);
    this.laser = createLaserState();
    this.warriorLeapState = null;
    this.iaiStar = null;
    this.iaiAfterblades.length = 0;
    this.clearKatanaShadows();
    this.warriorIaiRush = null;
    this.combatInput.clear();
    this.warriorIaiLanded = false;
    this.warriorIaiContactUntil = -1;
    this.warriorIaiTrailRelease = null;
    this.warriorIaiHitFx = [];
    const wave = Math.max(1, this.waveN);
    clearBossTransient(this);
    this.enemyVisualEvents = [];
    this.enemies = [];
    this.ebullets = [];
    this.bullets = [];
    this.gems = [];
    this.boxes = [];
    this.potions = [];
    this.meteors = [];
    this.burnZones = [];
    this.trailZones = [];
    this.webs.clear();
    this.mageDecoys = [];
    this.magePrism = null;
    this.magePrismBeams = [];
    this.mageShadows = [];
    this.parts = [];
    this.texts = [];
    this.slashes = [];
    this.bolts = [];
    this.castPhase = "idle";
    this.castT = 0;
    this.castCd = 0;
    this.magePhaseT = 0;
    // DEV 重开本波需短暂清空队列才能通过 startNextWave，保留已跨过的武器门槛。
    const queued = isKatanaRun(this) ? this.pendingLevels : 0;
    this.pendingLevels = 0;
    this.startTalentPending = false;
    this.warriorTriDashActive = false;
    this.warriorTriSlotRe = [0, 0, 0];
    this.warriorHeavyReadyT = 0;
    this.warriorLeapInvulnT = 0;
    this.warriorBloodDebtStacks = 0;
    this.warriorBloodDebtT = 0;
    this.katanaGaleCount = 0;
    this.katanaWindShield = 0;
    this.katanaWindShieldT = 0;
    this.katanaSpinCd = 0;
    this.resetKatanaFocus();
    this.katanaGales.length = 0;
    this.warriorWaves = [];
    this.bpMode = null;
    this.state = "play";
    this.wavePhase = "rest";
    this.waveN = wave - 1;
    this.player.hp = this.player.maxhp;
    this.player.hurtCd = Math.max(this.player.hurtCd, 1.5);
    this.addText(this.player.x, this.player.y - 26, "复活", "#57e86b", true);
    this.audio.beep(660, 0.18, "sine", 0.06, 300);
    this.startNextWave();
    this.pendingLevels = queued;
  }

  /**
   * DEV：清空已学天赋并重算属性。
   * 保留：属性加点、等级/经验、强化箭等级与升级、血包永久成长。
   * 清掉：picks/upCounts 与依赖天赋的运行态（护盾/充能/陨星/残域/法阵读条）。
   */
  devClearTalents() {
    if (import.meta.env.DEV) clearDevKatanaTrial(this);
    this.learnedUltimate = new KatanaUltimate();
    clearDomainTransient(this);
    clearMissileTransient(this, true);
    this.laser = createLaserState();
    this.warriorLeapState = null;
    const p = this.player;
    // 原地清空，避免任何持有 upCounts/picks 引用的系统读到旧对象。
    for (const key of Object.keys(p.upCounts)) delete p.upCounts[key];
    p.picks.length = 0;
    this.talentRoute = createTalentRouteState();
    this.branchIndex = null;
    this.priorityDraft = null;
    p.shield = 0;
    p.shieldCd = 0;
    this.dashFireBoostT = 0;
    this.specialLoaded = false;
    this.dodgeNextCrit = false;
    this.dodgeNextDmg = 1;
    this.dodgeBoostT = 0;
    this.dodgeProcT = 0;
    this.castPhase = "idle";
    this.castT = 0;
    this.castCd = 0;
    this.mageCharge = 0;
    this.mageChargeFlashT = 0;
    this.mageShield = 0;
    this.mageShieldT = 0;
    this.mageShieldMaxT = 0;
    this.mageDecoys = [];
    this.magePhaseT = 0;
    this.magePrism = null;
    this.magePrismBeams = [];
    this.mageShadows = [];
    this.warriorFlowStacks = 0;
    this.katanaThrusts.length = 0;
    this.katanaGaleCount = 0;
    this.katanaWindShield = 0;
    this.katanaWindShieldT = 0;
    this.katanaSpinCd = 0;
    this.resetKatanaFocus();
    this.katanaGales.length = 0;
    this.warriorSwingCount = 0;
    this.warriorChainCount = 0;
    this.warriorIaiStacks = 0;
    this.warriorIaiDist = 0;
    this.warriorIaiHasteT = 0;
    this.katanaIaiOverchargeAt = -Infinity;
    this.warriorIaiEvents = [];
    this.warriorIaiEventSeq = 0;
    this.iaiStar = null;
    this.iaiAfterblades.length = 0;
    this.clearKatanaShadows();
    this.warriorIaiRush = null;
    this.combatInput.clear();
    this.warriorIaiLanded = false;
    this.warriorIaiContactUntil = -1;
    this.warriorIaiTrailRelease = null;
    this.warriorIaiHitFx = [];
    this.warriorQi = [];
    this.warriorWaves = [];
    this.warriorDashFromX = null;
    this.warriorDashFromY = null;
    this.warriorResolveT = 0;
    this.warriorEchoes = [];
    this.warriorLeapHasteT = 0;
    this.warriorTriDashStage = 0;
    this.warriorTriDashActive = false;
    this.warriorTriSlotRe = [0, 0, 0];
    this.warriorDashBoostT = 0;
    this.warriorLianShanT = 0;
    this.warriorHeavyReadyT = 0;
    this.warriorLeapInvulnT = 0;
    this.warriorBloodDebtStacks = 0;
    this.warriorBloodDebtT = 0;
    this.recompute();
    // 清空天赋后，终阶与太刀终极候选可能已不满足前置，按剩余次数重新开组。
    if (this.bpMode === "level" && !this.mageElementPickPending) {
      this.bpMode = null;
      this.openLevelPanel();
    }
    this.addText(p.x, p.y - 26, "已清空天赋", "#ffd24a", true);
  }

  private buildRunSummary(death: RunSummary["death"]): RunSummary {
    const p = this.player;
    const totalDamage = Object.values(this.dmgBy).reduce(
      (sum, value) => sum + value,
      0,
    );
    return {
      time: this.time,
      wave: this.waveN,
      level: p.lvl,
      kills: this.kills,
      totalDamage,
      damageBySource: { ...this.dmgBy },
      ...(this.effectiveFromWave === 1 && this.effectiveDmgBy && {
        effectiveDamageBySource: { ...this.effectiveDmgBy },
      }),
      damageTaken: this.runDamageTaken,
      damageTakenByCause: { ...this.runDamageTakenByCause },
      ...(this.hpLoss && { hpLoss: copyHpLoss(this.hpLoss) }),
      recentHits: this.runRecentHits.map(copyHit),
      death,
      highestHit: { ...this.runHighestHit },
      eliteKills: this.runEliteKills,
      bossKills: this.runBossKills,
      victory: this.victory,
      endless: this.endlessMode,
      difficulty: this.difficultyTier,
      fateTax: this.fateTax,
      talents: p.picks.slice(),
      upCounts: { ...p.upCounts },
      attributePicks: this.attributePicks.map(({ stat, key, value }) => ({
        stat,
        ...(key !== undefined ? { key } : {}),
        value,
      })),
    };
  }

  private runStatus(): "active" | "changed" | "unverified" {
    if (this.runSave.hasChanged()) return "changed";
    if (!this.runId) return "active";
    const status = this.storage.checkRun(runIdentity(this, this.runId, this.runRecordTimestamp));
    if (status === "unavailable") return "unverified";
    if (status === "conflict") {
      this.runSave.protectRun();
      this.lastRunSaveError = this.runSave.lastError;
      return "changed";
    }
    if (status !== "settled") return "active";
    this.runSave.markSettled();
    return "changed";
  }

  /** 只有自然收球完毕才产生凭据。W30 进入无尽再次 enterRest 不经过这里。 */
  completeShardMilestone(): void {
    if (!isShardsEnabled()) return;
    if (this.tutorialMode || this.prof === "common" || this.wavePhase !== "collect" ||
        this.endlessMode || this.state !== "play") return;
    const stage = SHARD_MILESTONES.find(({ wave }) => wave === this.waveN);
    if (!stage || this.runTech.paid.includes(stage.wave) || this.runTech.pending.includes(stage.wave)) return;
    this.runTech.pending.push(stage.wave);
  }

  /** 先落科技账，再将凭据从待发移到已领。断点写失败时靠同一 runId + 实际波次去重。 */
  private retryRunShards(): void {
    if (!isShardsEnabled()) return;
    const tech = this.runTech;
    if (!tech.pending.length || this.tutorialMode || this.runStatus() !== "active" || this.runSave.lastError) return;
    this.runId ??= createRunId();
    if (this.techStore.claim(this.runId, { waves: tech.pending, fateTax: this.fateTax })) {
      tech.paid.push(...tech.pending);
      tech.pending = [];
    }
  }

  private creditSavedShards(summary: ActiveRunSummary): boolean {
    if (!isShardsEnabled() || !summary.tech?.pending.length) return true;
    if (this.runSave.hasChanged() || this.runSave.lastError) return false;
    const status = this.storage.checkRun(checkpointIdentity(summary));
    if (status !== "missing" && status !== "active") return false;
    return this.techStore.claim(summary.runId, {
      waves: summary.tech.pending, fateTax: summary.fateTax,
    });
  }

  /** 主菜单只修改下一局的偏好，不写回 runTech 或当前断点。 */
  readTechProfile(): TechProfile | null {
    return isTechTreeEnabled() && this.state === "start" ? this.techStore.load() : null;
  }

  configureTech(command: TechCommand): TechProfile | null {
    return isTechTreeEnabled() && this.state === "start" ? this.techStore.configure(command) : null;
  }

  /** 战绩和残片独立恢复。即使残片先到账，也要留住未登记的终局。 */
  private retryPendingDefeat(record = this.runSave.getPendingDefeat()): { checkpoint: boolean; recordPending: boolean } {
    if (!record) return {
      checkpoint: !this.runSave.hasHeldShards, recordPending: this.runSave.hasHeldDefeat,
    };
    const status = this.storage.checkRun(recordIdentity(record));
    if (status === "conflict" || status === "unavailable") {
      return { checkpoint: !record.pendingShards, recordPending: true };
    }
    const paid = !isShardsEnabled() || !record.pendingShards || this.techStore.claim(record.runId, record.pendingShards);
    const result: PendingDefeat = { ...record };
    if (paid) delete result.pendingShards;
    const saved = this.storage.saveRunResult(result) !== null;
    this.lastRunRecordError = this.storage.lastError;
    // 同局已有通关记录时有可能保留原成绩，登记时间本身不能证明待发凭据已转存。
    const checkpoint = paid || (saved && this.storage.hasShardClaim(record));
    if (saved && checkpoint) this.clearSavedRun();
    else if (paid && record.pendingShards) this.runSave.savePendingDefeat(result);
    else this.runSave.retryHeldDefeat();
    return { checkpoint, recordPending: !saved };
  }

  /** 只用结算时留下的战绩与断点。进菜单后武器可能已重置，不能再从当前角色重建。 */
  private retryPendingVictory(summary: ActiveRunSummary): boolean {
    if (!summary.victory || summary.endlessMode) return false;
    if (!this.runSave.pendingVictory && !this.runSave.hasHeldVictory) return false;
    const snap = this.runSave.load();
    if (!snap || !snap.victory || snap.endlessMode || checkpointRunId(snap) !== summary.runId ||
        snap.savedAt !== summary.savedAt) return false;
    const status = this.storage.checkRun(checkpointIdentity(snap));
    if (status !== "active" && status !== "missing") return status !== "settled" && snap.runRecordTimestamp === null;
    const record = this.runSave.pendingVictory;
    if (record && record.runId !== summary.runId) return false;
    // 战绩与断点分别重试。更新登记时间失败不能把原本可读的通关断点判成丢失。
    const held = this.runSave.hasHeldVictory;
    const timestamp = snap.runRecordTimestamp ?? (record ? this.persistRunRecord(record) : null);
    if (held || timestamp !== snap.runRecordTimestamp) {
      const saved = this.saveVerifiedSnapshot({ ...snap, runId: summary.runId, runRecordTimestamp: timestamp });
      if (record && timestamp === null) this.runSave.rememberVictory(record);
      this.hasSavedCheckpoint = saved || (!held && !this.runSave.conflicted);
      this.lastRunSaveError = this.runSave.lastError;
    }
    return !!record && timestamp === null;
  }

  /** 主菜单只重放已校验的凭据，不从战绩波数、死亡或旧档推测已达阶段。 */
  recoverShardClaims(summary: ActiveRunSummary | null) {
    if (this.state !== "start") return { history: false, checkpoint: false, recordPending: false, conflict: false };
    const slot = summary ? null : this.runSave.getRecoverySlot();
    const checkpointId = summary?.runId ?? slot?.runId;
    const unknownSlot = !checkpointId && !!this.runSave.lastError;
    const identity = summary ? checkpointIdentity(summary) : slot;
    const status = identity && this.storage.checkRun(identity);
    const conflict = status === "conflict";
    const recovery = conflict
      ? { checkpoint: false, recordPending: !!slot?.defeat }
      : summary && status === "settled"
      ? { checkpoint: true, recordPending: false }
      : summary
      ? { checkpoint: this.creditSavedShards(summary), recordPending: this.retryPendingVictory(summary) }
      : unknownSlot && this.runSave.hasHeldVictory
      ? { checkpoint: !this.runSave.hasHeldShards, recordPending: this.runSave.hasHeldUnregisteredVictory }
      : this.retryPendingDefeat(slot?.defeat ?? null);
    if (!isShardsEnabled()) return { history: true, ...recovery, conflict };
    let credited = false;
    const history = this.storage.retryShardClaims((id, claim, retain) => {
      if (id === checkpointId && conflict) return false;
      const paid = this.techStore.claim(id, claim, unknownSlot ? null : retain);
      if (paid) credited = true;
      return paid;
    }, checkpointId, identity ?? undefined);
    // 63 局积压时，第 64 局战绩可能因归档已满而暂存。腾出位置后在本次菜单内补齐。
    if (!unknownSlot && history && credited && recovery.recordPending && recovery.checkpoint) {
      if (summary) return { history, checkpoint: true, recordPending: this.retryPendingVictory(summary), conflict };
      return { history, ...this.retryPendingDefeat(), conflict };
    }
    return { history, ...recovery, conflict };
  }

  /** 正式局才写入图鉴。仅同步天赋时不消费包含在旧断点中的待记击杀。 */
  syncRunCodex(scope: "all" | "talents" = "all"): void {
    if (this.tutorialMode || this.runStatus() !== "active") return;
    if (scope === "all" && this.codex.syncEnemies(this.killLog)) this.killLog = {};
    this.codex.syncTalents(this.player.upCounts);
  }

  private writeRunRecord(
    summary: RunSummary, settled: boolean, recoveredAt?: number,
  ): (RunRecord & { runId: string }) | undefined {
    this.runUnlocks = [];
    if (this.tutorialMode) return;
    this.retryRunShards();
    // 战绩读取失败时仍构建终局凭据。saveRunResult 会重读并去重，失败则进入待补流程。
    if (this.runStatus() === "changed") return;
    const runId = this.runId ??= createRunId();
    const { weapon } = runIdentity(this, runId, this.runRecordTimestamp);
    const record: RunRecord & { runId: string } = {
      v: RUN_RECORD_VERSION,
      runId,
      ...(settled ? { settled: true } : {}),
      ...(isShardsEnabled() && this.runTech.pending.length ? {
        pendingShards: { waves: [...this.runTech.pending], fateTax: this.fateTax },
      } : {}),
      d: this.runRecordTimestamp ?? this.pendingVictoryRecord?.d ?? recoveredAt ?? Date.now(),
      t: Math.round(summary.time),
      k: summary.kills,
      lv: summary.level,
      w: summary.wave,
      up: { ...summary.upCounts },
      dmg: { ...summary.damageBySource },
      ...(summary.effectiveDamageBySource && { effectiveDmg: { ...summary.effectiveDamageBySource } }),
      prof: this.prof,
      ...(weapon !== undefined ? { weapon, details: captureRunDetails(this, weapon, summary) } : {}),
      difficulty: this.difficultyTier,
      victory: this.victory,
      totalDamage: summary.totalDamage,
      eliteKills: summary.eliteKills,
      bossKills: summary.bossKills,
    };
    if (this.persistRunRecord(record) !== null && recoveredAt === undefined) {
      this.runUnlocks = this.storage.lastUnlocks;
    }
    return record;
  }

  private persistRunRecord(record: RunRecord & { runId: string }): number | null {
    const savedAt = this.storage.saveRunResult(record, this.runId === record.runId ? this.runRecordTimestamp : null);
    this.lastRunRecordError = this.storage.lastError;
    // 手动练习返回时，补记的是进入练习之前的冒险，不能把它当作当前角色的战绩。
    if (this.runId !== record.runId) return savedAt;
    if (savedAt !== null) {
      this.runRecordTimestamp = savedAt;
      this.pendingVictoryRecord = null;
    } else if (!record.settled) {
      this.pendingVictoryRecord = record;
    }
    return savedAt;
  }

  /** 只有通关战绩已经落盘才清理胜利断点。未能清理时标记已结算，避免恢复旧局。 */
  leaveVictory(): void {
    if (this.state !== "over" || !this.victory || this.endlessMode || this.runSave.conflicted) return;
    const status = this.runStatus();
    if (status === "changed") return;
    if (this.victoryRecordPending) {
      if (!this.hasSavedCheckpoint && !this.runSave.hasHeldVictory) this.persistCheckpoint();
      const summary = this.runSave.getSummary();
      if (summary) this.retryPendingVictory(summary);
      return;
    }
    if (status !== "active") return;
    if (!this.clearSavedRun() && !this.runSave.conflicted && this.runSummary) {
      this.writeRunRecord(this.runSummary, true);
    }
  }

  /** WP-07：标准模式通关第 30 波后触发胜利结算（保留构筑供无缝切入无尽）。 */
  triggerVictory(): void {
    if (this.state === "over" || this.victory) return;
    this.finishWaveReport();
    this.arena.clearOnRest(this);
    clearDomainTransient(this, true);
    this.clearBossEncounter();
    clearMissileTransient(this, false, true);
    this.laser = { ...createLaserState(), escapeCd: this.laser.escapeCd };
    this.warriorLeapState = null;
    this.victory = true;
    if (!awaitsEndlessChoice(this)) this.pendingRestHeal = null;
    this.wavePhase = "rest";
    this.iaiStar = null;
    this.iaiAfterblades.length = 0;
    this.clearKatanaShadows();
    this.state = "over";
    this.bpMode = null;
    this.enemyVisualEvents = [];
    this.runSummary = this.buildRunSummary(null);
    this.syncRunCodex();
    this.writeRunRecord(this.runSummary, false);
    // 保留尚未选择无尽的胜利结算，包含刚写入的战绩时间戳。
    this.persistCheckpoint();
    this.view.over();
    this.audio.victoryCue();
  }

  /** WP-07：从 W30 胜利结算无缝进入 W31 无尽休整流程，保留本次已达成的通关认证。 */
  continueEndless(): boolean {
    if (this.state !== "over" || !this.victory || this.endlessMode) return false;
    if (IS_DEMO && (this.waveN !== STANDARD_VICTORY_WAVE || this.prof !== "shooter" || !isWeaponAvailable(this.shooterWeapon) || this.difficultyTier !== 0 || this.fateTax)) return false;
    // 当前窗口的胜利可继续挑战。战绩未核实时，persistCheckpoint 不会覆盖已有通关断点。
    if (this.runStatus() === "changed") {
      this.view.checkpointChanged?.();
      return false;
    }
    if (this.victoryRecordPending && !this.hasSavedCheckpoint) this.persistCheckpoint();
    this.audio.cancelCues();
    this.endlessMode = true;
    this.runUnlocks = [];
    this.state = "play";
    this.wavePhase = "rest";
    this.runSummary = null;
    this.view.endless?.();
    this.enterRest();
    return true;
  }

  /** WP-08：构建当前休整期可持久化快照；非正式职业或非休整期返回 null。 */
  buildActiveRunSnapshot(): (ActiveRunSnapshot & { runId: string }) | null {
    if (this.tutorialMode || this.wavePhase !== "rest" || this.prof === "common") {
      return null;
    }
    return {
      ...(IS_DEMO && { edition: "web-demo" as const }),
      v: ACTIVE_RUN_VERSION,
      growth: structuredClone(this.growth),
      pendingRestHeal: awaitsEndlessChoice(this) ? this.pendingRestHeal ?? 0 : null,
      progressionSource: this.progressionSource,
      ...(this.talentRoute.round || this.player.picks.some(findTalentRoute)
        ? { talentRoute: copyTalentRoute(this.talentRoute) } : {}),
      runId: this.runId ??= createRunId(),
      tech: copyRunTech(this.runTech),
      savedAt: this.pendingVictoryRecord?.d ?? Date.now(),
      prof: this.prof,
      warriorStyle: this.warriorStyle,
      shooterWeapon: this.shooterWeapon,
      mageWeapon: this.mageWeapon,
      difficultyTier: this.difficultyTier,
      fateTax: this.fateTax,
      victory: this.victory,
      endlessMode: this.endlessMode,
      runRecordTimestamp: this.runRecordTimestamp,
      waveN: this.waveN,
      time: this.time,
      kills: this.kills,
      killLog: cloneCleanRecord(this.killLog),
      qualityScore: this.qualityScore,
      potionMaxHpGrow: this.potionMaxHpGrow,
      attrMilestoneWave: this.attrMilestoneWave,
      attrGrantedThisWave: this.attrGrantedThisWave,
      waveTalentGiven: this.waveTalentGiven,
      player: {
        hp: this.player.hp,
        lvl: this.player.lvl,
        xp: this.player.xp,
        xpNext: this.player.xpNext,
        picks: [...this.player.picks],
        upCounts: cloneCleanRecord(this.player.upCounts),
      },
      attributePicks: this.attributePicks.map((point) => ({
        stat: point.stat,
        ...(point.key !== undefined ? { key: point.key } : {}),
        stage: point.stage,
        value: point.value,
      })),
      rest: {
        dash: hasTriDash(this) ? [...this.warriorTriSlotRe] : {
          charges: this.player.dashCharges, recharge: Math.max(0, this.player.dashRe),
        },
        bpMode: this.bpMode,
        pendingLevels: this.pendingLevels,
        attributePoints: this.attributePoints,
        attrPicks: this.attrPicks,
        attrQualityBoosts: this.attrQualityBoosts,
        boxPicks: this.boxPicks,
        attrChoices: serializeOffersV5(this.attrChoices),
        attrRefreshUsed: this.attrRefreshUsed,
        slots: serializeSlots(this.slots),
      },
      weapons: {
        special: {
          level: this.specialLevel,
          xp: this.specialXp,
          upgrades: [...this.specialUpgrades],
          shotCounter: this.shotCounter,
          specialShotCount: this.specialShotCount,
          specialLoaded: this.specialLoaded,
          coldReadReady: this.dodgeNextCrit,
          aftertoneReady: this.dodgeNextDmg > 1,
        },
        laser: {
          level: this.laserLevel,
          xp: this.laserXp,
          upgrades: [...this.laserUpgrades],
        },
        missile: {
          level: this.missile.level,
          xp: this.missile.xp,
          upgrades: [...this.missile.upgrades],
          rounds: this.missile.rounds,
          chaseRemaining: Math.min(MISSILE.pursuitCooldown, Math.max(0, this.missile.chaseUntil - this.time)),
          ammo: Math.min(MISSILE.ammoCap, Math.max(0, Math.floor(this.missile.ammo))),
        },
        mage: {
          elements: [...this.mageElements],
          staffLevel: this.mageStaffLevel,
          staffXp: this.mageStaffXp,
          wheelIndex: this.mageWheelIndex,
          castsInPhase: this.mageCastsInPhase,
          charge: this.mageCharge,
          suit: this.mageSuit,
          mainElement: this.mageMainElement,
          subOrder: [...this.mageSubOrder],
          reactionIds: [...this.mageReactionIds],
          reactionUnlockLevels: [...this.mageReactionUnlockLevels],
          elementPickLevels: [...this.mageElementPickLevels],
          upgrades: [...this.mageUpgrades],
          elementPickPending: this.mageElementPickPending,
          elementPickQueue: [...this.mageElementPickQueue],
        },
        ...(this.prof === "warrior" && {
          warrior: {
            katanaSpinCd: this.katanaSpinCd,
            ...(isKatanaRun(this) && {
              katanaXp: this.katanaXp,
              ...(KATANA_BRANCHING_ENABLED && this.katanaRoute && { katanaRoute: this.katanaRoute }),
              ultimateEnergy: this.learnedUltimate.charge.energy,
              clarityCount: this.katanaClarityCount,
              clarityT: this.katanaClarityT,
            }),
            swingCount: isKatanaRun(this) ? 0 : this.warriorSwingCount,
            chainCount: this.warriorChainCount,
            iaiStacks: this.warriorIaiStacks,
            iaiDist: this.warriorIaiDist,
            triDashStage: this.warriorTriDashStage,
            shield: this.player.shield,
            shieldCd: Math.max(0, this.player.shieldCd),
          },
        }),
        domain: {
          level: this.domain.level,
          xp: this.domain.xp,
          upgrades: [...this.domain.upgrades],
        },
      },
      stats: {
        ...(this.waveResult && { waveResult: { ...this.waveResult } }),
        dmgBy: cloneDamageTotals(this.dmgBy),
        waveStartDamage: cloneDamageTotals(this.waveStartDamage),
        effectiveDmgBy: this.effectiveDmgBy && cloneDamageTotals(this.effectiveDmgBy),
        waveStartEffectiveDamage: this.waveStartEffectiveDamage && cloneDamageTotals(this.waveStartEffectiveDamage),
        effectiveFromWave: this.effectiveFromWave,
        mageDmgBy: cloneMageDamage(this.mageDmgBy),
        mageWaveStartDmgBy: cloneMageDamage(this.mageWaveStartDmgBy),
        runDamageTaken: this.runDamageTaken,
        runDamageTakenByCause: { ...this.runDamageTakenByCause },
        ...(this.hpLoss && { hpLoss: copyHpLoss(this.hpLoss) }),
        runRecentHits: this.runRecentHits.map(copyHit),
        runHighestHit: { ...this.runHighestHit },
        runEliteKills: this.runEliteKills,
        runBossKills: this.runBossKills,
      },
    };
  }

  /** WP-08：保存当前休整期断点存档（教程局或非休整期直接跳过）。 */
  saveRunCheckpoint(): boolean {
    if (
      this.tutorialMode ||
      this.wavePhase !== "rest" ||
      this.state === "start" ||
      this.state === "over"
    ) {
      return false;
    }
    return this.persistCheckpoint();
  }

  private persistCheckpoint(): boolean {
    this.retryRunShards();
    if (this.endlessMode && this.pendingVictoryRecord && this.runStatus() !== "changed") {
      // 战绩库不可用也能挑战无尽。先重试原始 W30 成绩，成功前保留通关断点。
      this.persistRunRecord(this.pendingVictoryRecord);
      if (this.victoryRecordPending) {
        this.lastRunSaveError = "通关战绩待登记，暂不保存无尽进度";
        return false;
      }
    }
    const snapshot = this.buildActiveRunSnapshot();
    if (!snapshot) return false;
    const saved = this.saveVerifiedSnapshot(snapshot);
    if (this.pendingVictoryRecord && (saved || this.runSave.hasHeldVictory)) {
      this.runSave.rememberVictory(this.pendingVictoryRecord);
    }
    this.hasSavedCheckpoint = saved;
    this.lastRunSaveError = this.runSave.lastError;
    return saved;
  }

  private saveVerifiedSnapshot(snapshot: ActiveRunSnapshot): boolean {
    const status = this.storage.checkRun(checkpointIdentity(snapshot));
    if (status === "conflict") {
      this.runSave.protectRun();
      return false;
    }
    return this.runSave.save(snapshot, status === "unavailable" ? null : status === "settled");
  }

  /** WP-08：清理断点存档（开新局、死亡、W30 胜利离开本局）。 */
  clearSavedRun(): boolean {
    const ok = this.runSave.clearIfValid();
    this.hasSavedCheckpoint = false;
    this.lastRunSaveError = this.runSave.lastError;
    return ok;
  }

  /** WP-08：从断点存档恢复至休整期（不触发开局选天赋、不重播获得时治疗/赠盾）。 */
  resumeSavedRun(): boolean {
    const snap = this.runSave.load();
    if (!snap) {
      this.lastRunSaveError = this.runSave.lastError;
      return false;
    }
    if ((IS_DEMO && !isActiveRunSnapshot(snap)) || !isProfessionAvailable(snap.prof)) return false;
    const katana = isKatanaRun(snap);
    if (katana && KATANA_ENTRY_PAUSED) return false;
    const runId = checkpointRunId(snap);
    const status = this.storage.checkRun(checkpointIdentity(snap));
    if (status === "conflict") {
      this.lastRunSaveError = "断点与战绩冲突，已保留原档";
      return false;
    }
    if (status === "unavailable") {
      this.lastRunSaveError = "战绩暂不可读，无法核对结算状态，已保留原断点";
      return false;
    }
    if (status === "settled") {
      this.runSave.markSettled();
      this.lastRunSaveError = this.runSave.lastError;
      return false;
    }
    let restoredAttrChoices = this.attrChoices;
    let restoredTalentSlots = this.slots;
    const isElementSlotState =
      snap.rest.bpMode === "level" && snap.weapons.mage.elementPickPending !== null;
    try {
      restoredAttrChoices = deserializeOffersV5(snap);
      restoredTalentSlots =
        !isElementSlotState && snap.rest.slots.length
          ? deserializeTalentSlots(snap.rest.slots)
          : [];
    } catch (error) {
      this.lastRunSaveError = error instanceof Error ? error.message : String(error);
      return false;
    }

    // 先重建整局并清零全部战斗瞬态，位置回到世界中央。
    this.resetGame(
      snap.prof,
      snap.warriorStyle,
      snap.shooterWeapon,
      snap.mageWeapon,
      IS_DEMO ? 0 : snap.difficultyTier,
      IS_DEMO ? false : snap.fateTax,
    );
    if (this.prof === "mage" && this.mageWeapon === "domain") {
      this.audio.warmDomain();
    }
    this.victory = snap.victory;
    this.endlessMode = snap.endlessMode;
    this.pendingRestHeal = snap.pendingRestHeal;
    this.runId = runId;
    this.progressionSource = snap.progressionSource;
    this.growth = structuredClone(snap.growth);
    this.talentRoute = snap.talentRoute ? copyTalentRoute(snap.talentRoute) : createTalentRouteState();
    this.runTech = isTechTreeEnabled() && snap.tech ? copyRunTech(snap.tech) : createRunTech();
    this.runRecordTimestamp = snap.runRecordTimestamp;
    this.waveN = snap.waveN;
    this.time = this.enemyTime = snap.time;
    this.kills = snap.kills;
    this.killLog = cloneCleanRecord(snap.killLog);
    this.qualityScore = snap.qualityScore;
    this.potionMaxHpGrow = snap.potionMaxHpGrow;
    this.attrMilestoneWave = snap.attrMilestoneWave;
    this.attrGrantedThisWave = snap.attrGrantedThisWave;
    this.waveTalentGiven = snap.waveTalentGiven;
    this.quota = this.waveQuota(snap.waveN);
    this.spawnedThisWave = this.quota;
    this.wavePhase = "rest";
    this.startTalentPending = false;

    // 先写入角色与属性来源数组，再调用一次 recompute() 重建标量与键控属性，最后恢复并夹紧 HP。
    this.player.lvl = snap.player.lvl;
    this.player.xp = snap.player.xp;
    this.player.xpNext = snap.player.xpNext;
    this.player.picks = [...snap.player.picks];
    this.player.upCounts = cloneCleanRecord(snap.player.upCounts);
    this.attributePicks = snap.attributePicks.map((point) => ({
      stat: point.stat,
      ...(point.key !== undefined ? { key: point.key } : {}),
      stage: point.stage,
      value: point.value,
    }));

    // 先恢复职业成长。依赖天赋上限的资源在重算完成后恢复，不重放获得时效果。
    this.specialLevel = snap.weapons.special.level;
    this.specialXp = snap.weapons.special.xp;
    this.specialUpgrades = [...snap.weapons.special.upgrades];
    this.shotCounter = snap.weapons.special.shotCounter;
    this.specialShotCount = snap.weapons.special.specialShotCount;
    this.specialLoaded = snap.weapons.special.specialLoaded;
    if (this.prof === "shooter" && this.shooterWeapon === "charged") {
      this.dodgeNextCrit = !!snap.weapons.special.coldReadReady && this.player.picks.includes("冷读");
      this.dodgeNextDmg = snap.weapons.special.aftertoneReady && this.player.picks.includes("余韵")
        ? CONDITIONAL_DAMAGE.dodgeNextHit : 1;
    }
    this.laserLevel = snap.weapons.laser.level;
    this.laserXp = snap.weapons.laser.xp;
    this.laserUpgrades = [...snap.weapons.laser.upgrades];
    this.missile = {
      ...createMissileState(),
      level: snap.weapons.missile.level,
      xp: snap.weapons.missile.xp,
      upgrades: [...snap.weapons.missile.upgrades],
      rounds: snap.weapons.missile.rounds,
      chaseUntil: this.time + snap.weapons.missile.chaseRemaining,
      ammo: snap.weapons.missile.ammo ?? 0,
    };
    this.mageElements = [...snap.weapons.mage.elements];
    this.mageStaffLevel = snap.weapons.mage.staffLevel;
    this.mageStaffXp = snap.weapons.mage.staffXp;
    this.mageWheelIndex = snap.weapons.mage.wheelIndex;
    this.mageCastsInPhase = snap.weapons.mage.castsInPhase;
    if (this.prof === "mage" && this.mageWeapon === "arcane")
      this.mageCharge = snap.weapons.mage.charge ?? 0;
    this.mageSuit = snap.weapons.mage.suit;
    this.mageMainElement = snap.weapons.mage.mainElement;
    this.mageSubOrder = [...snap.weapons.mage.subOrder];
    this.mageReactionIds = [...snap.weapons.mage.reactionIds];
    this.mageReactionUnlockLevels = [...snap.weapons.mage.reactionUnlockLevels];
    this.mageElementPickLevels = [...snap.weapons.mage.elementPickLevels];
    this.mageUpgrades = [...snap.weapons.mage.upgrades];
    this.mageElementPickPending = snap.weapons.mage.elementPickPending;
    this.mageElementPickQueue = [...snap.weapons.mage.elementPickQueue];
    this.domain = {
      ...createDomainState(),
      level: snap.weapons.domain.level,
      xp: snap.weapons.domain.xp,
      upgrades: [...snap.weapons.domain.upgrades],
    };

    // 统计数据
    this.waveResult = snap.stats.waveResult && { ...snap.stats.waveResult };
    this.obeliskReward = this.waveResult?.obeliskReward;
    this.dmgBy = cloneDamageTotals(snap.stats.dmgBy);
    this.waveStartDamage = cloneDamageTotals(snap.stats.waveStartDamage);
    this.effectiveDmgBy = snap.stats.effectiveDmgBy && cloneDamageTotals(snap.stats.effectiveDmgBy);
    this.waveStartEffectiveDamage = snap.stats.waveStartEffectiveDamage &&
      cloneDamageTotals(snap.stats.waveStartEffectiveDamage);
    this.effectiveFromWave = snap.stats.effectiveFromWave;
    this.mageDmgBy = cloneMageDamage(snap.stats.mageDmgBy);
    this.mageWaveStartDmgBy = cloneMageDamage(snap.stats.mageWaveStartDmgBy);
    this.runDamageTaken = snap.stats.runDamageTaken;
    this.runDamageTakenByCause = { ...snap.stats.runDamageTakenByCause };
    this.hpLoss = snap.stats.hpLoss && copyHpLoss(snap.stats.hpLoss);
    this.runRecentHits = (snap.stats.runRecentHits ?? []).map(copyHit);
    this.runHighestHit = { ...snap.stats.runHighestHit };
    this.runEliteKills = snap.stats.runEliteKills;
    this.runBossKills = snap.stats.runBossKills;

    if (katana) {
      this.katanaXp = snap.weapons.warrior?.katanaXp ?? 0;
      if (KATANA_BRANCHING_ENABLED) this.katanaRoute = snap.weapons.warrior?.katanaRoute;
    }
    this.recompute();
    this.player.hp = Math.min(snap.player.hp, this.player.maxhp);
    const dash = snap.rest.dash;
    if (Array.isArray(dash)) {
      this.warriorTriSlotRe = [...dash];
      this.player.dashCharges = Number(dash.includes(0));
      this.player.dashRe = 0;
    } else {
      this.player.dashCharges = dash.charges;
      this.player.dashRe = dash.recharge;
    }
    const warrior = snap.weapons.warrior;
    if (this.prof === "warrior" && warrior) {
      if (this.warriorStyle === "katana") {
        this.katanaSpinCd = warrior.katanaSpinCd;
        // 两槽按真实核心归属重建。最后恢复断点余额，避免首次解锁的满能覆盖存量。
        for (const name of this.player.picks) {
          if (isKatanaArt(name)) this.learnedUltimate.equipLearned(name, this.player.picks);
        }
        this.learnedUltimate.charge.energy = warrior.ultimateEnergy ?? 0;
        if (katanaLevel(this.katanaXp) >= WARRIOR_BALANCE.clarity.level) {
          this.katanaClarityT = warrior.clarityT ?? 0;
          this.katanaClarityCount = this.katanaClarityT > 0 ? 0 : warrior.clarityCount ?? 0;
        }
        const cap = warriorIaiCap(this);
        this.warriorIaiStacks = Math.min(cap, warrior.iaiStacks);
        this.katanaIaiOverchargeAt = -Infinity;
        if (this.warriorIaiStacks < cap) this.warriorIaiDist = warrior.iaiDist;
        if (katanaLevel(this.katanaXp) >= WARRIOR_BALANCE.katanaChain.level)
          this.warriorChainCount = Math.min(warrior.chainCount, WARRIOR_BALANCE.katanaChain.maxChain);
      } else {
        this.warriorSwingCount = warrior.swingCount;
        if (this.player.upCounts["三段斩"]) this.warriorTriDashStage = warrior.triDashStage;
        if (this.player.shieldMax > 0) {
          this.player.shield = Math.min(this.player.shieldMax, warrior.shield);
          this.player.shieldCd = warrior.shieldCd;
        }
      }
    }

    this.pendingLevels = snap.rest.pendingLevels;
    this.attributePoints = snap.rest.attributePoints;
    this.attrPicks = snap.rest.attrPicks;
    this.attrQualityBoosts = snap.rest.attrQualityBoosts;
    this.boxPicks = snap.rest.boxPicks;
    this.attrRefreshUsed = snap.rest.attrRefreshUsed;
    this.hasSavedCheckpoint = !this.runSave.hasHeldVictory;
    this.lastRunSaveError = null;
    this.state = "play";

    this.retryRunShards();
    this.syncRunCodex("talents");
    this.view.resumed?.();

    if (this.victory && !this.endlessMode) {
      // 不重复发放 W30 休整奖励。此前未登记成功才按同一局标识补写。
      this.state = "over";
      this.runSummary = this.buildRunSummary(null);
      if (this.victoryRecordPending) {
        this.writeRunRecord(this.runSummary, false, snap.savedAt);
        if (this.pendingVictoryRecord) this.runSave.rememberVictory(this.pendingVictoryRecord);
        if (!this.victoryRecordPending && !this.persistCheckpoint() && !this.runSave.conflicted) {
          // 元数据更新失败也不影响先前可读的胜利断点，下次仍可按 runId 查到对应成绩。
          this.hasSavedCheckpoint = !this.runSave.hasHeldVictory;
        }
      }
      this.view.over();
      return true;
    }

    if (
      snap.rest.bpMode === "attr" &&
      this.attrPicks > 0 &&
      this.attributePoints > 0 &&
      restoredAttrChoices.length > 0
    ) {
      this.bpMode = "attr";
      this.attrChoices = restoredAttrChoices;
      this.slots = [];
      this.view.attr();
      return true;
    }
    if (isElementSlotState && this.mageElementPickPending) {
      const liveSlots = mageElementPickSlots(this);
      if (liveSlots.length > 0) {
        const ordered = snap.rest.slots
          .map((saved) => liveSlots.find((slot) => slot.u.n === saved.name))
          .filter((slot): slot is typeof liveSlots[number] => slot !== undefined);
        this.bpMode = "level";
        this.attrChoices = [];
        this.slots = ordered.length > 0 ? ordered : liveSlots;
        this.view.level();
        return true;
      }
      this.mageElementPickPending = null;
    }
    if (
      snap.rest.bpMode === "level" &&
      this.pendingLevels > 0 &&
      (katana || restoredTalentSlots.length > 0)
    ) {
      this.bpMode = "level";
      this.attrChoices = [];
      this.slots = katana && !restoredTalentSlots.length
        ? this.rollPicks().map(u => ({ u, used: false })) : restoredTalentSlots;
      this.view.level();
      return true;
    }
    if (
      snap.rest.bpMode === "box" &&
      this.boxPicks > 0 &&
      restoredTalentSlots.length > 0
    ) {
      this.bpMode = "box";
      this.attrChoices = [];
      this.slots = restoredTalentSlots;
      this.view.level();
      return true;
    }
    if (this.growth.legacy || this.boxPicks > 0 || this.player.xp >= this.player.xpNext ||
        this.mageElementPickPending || this.pendingLevels > 0 || this.attrPicks > 0 ||
        (!this.waveTalentGiven && this.growth.talentDebt > 0)) {
      this.advanceRestChoices();
      return true;
    }
    this.bpMode = "rest";
    this.attrChoices = [];
    this.slots = [];
    this.showRestBar();
    return true;
  }

  gameOver() {
    this.waveBatches = null;
    this.combatInput.clear();
    this.ultimate.cancel();
    this.katanaThrusts.length = 0;
    this.iaiStar = null;
    this.iaiAfterblades.length = 0;
    this.clearKatanaShadows();
    this.arena.clearOnRest(this);
    clearDomainTransient(this);
    this.clearBossEncounter();
    clearMissileTransient(this, true);
    this.laser = createLaserState();
    this.warriorLeapState = null;
    if (this.state === "over") return;    // DEV-only：允许复活时拦截死亡，保留本局构筑并重开当前波。
    if (import.meta.env.DEV && this.devRevive) {
      this.devReviveRun();
      return;
    }
    if (import.meta.env.DEV) clearDevKatanaTrial(this);
    this.state = "over";
    this.enemyVisualEvents = [];
    const lastHit = this.runRecentHits.at(-1);
    const death = lastHit && (!this.hpLoss || lastHit.outcome?.killed) ? copyHit(lastHit) : null;
    this.runSummary = this.buildRunSummary(death);
    this.syncRunCodex();
    const record = this.writeRunRecord(this.runSummary, true);
    if (record) {
      if (this.pendingDefeat) {
        this.hasSavedCheckpoint = false;
        if (isPendingDefeat(record)) {
          this.runSave.savePendingDefeat(record);
          this.lastRunSaveError = this.runSave.lastError;
        } else this.lastRunSaveError = "无法核对阵亡时的结算记录，已保留原断点";
      } else this.clearSavedRun();
    }
    this.view.over();
    this.audio.overCue();
  }
}
