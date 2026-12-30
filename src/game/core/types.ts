import type { StaggerAction, StaggerState } from "./Stagger";
import type { DamageTypeId } from "../data/damageTypes";
import type { MageElement, MageReactionId } from "../data/elementalMage";
export type Mode = "start" | "play" | "stats" | "pause" | "over";
export type Panel = "level" | "rest" | "box" | "attr" | null;
export type GameState = Mode | "levelup" | "report";
export type WavePhase = "fight" | "collect" | "rest";

/** 单个固定步的表现快照。只记录已经发生的事件，不反查结算或保存实体引用。 */
export type WeaponEvent = { x: number; y: number; angle: number; at: number } & (
  | { kind: "shot" | "contact"; special: boolean }
  | { kind: "launch" | "ignite"; micro: boolean }
  | { kind: "blast"; radius: number; micro: boolean; ion: boolean }
  | { kind: "swing"; radius: number; arc: number; heavy: boolean; reverse: boolean;
      hits: readonly { x: number; y: number }[] }
);

export type DamageSource =
  | "bullet"
  | "reflect"
  | "shock"
  | "orbit"
  | "chain"
  | "meteor"
  | "explode"
  | "thorns"
  | "burn"
  | "melee"
  // S3 法师池：法阵爆裂与元素印记 DoT 各自单列。
  // 不并入既有分项的原因：explode 是「击杀爆炸」、burn 是「火系 DoT」，
  // 法阵与霜蚀/电蚀塞进去会让玩家在伤害报告里看到错误的归因。
  // 基线影响：parity 的 dmgBy 逐字段对照需要摘除这两个键
  // （沿用 takeMelee 先例），登记在 docs/migration.md。
  | "cast"
  | "element"
  /** 元素法师六种配对反应的独立伤害分项。 */
  | "reaction"
  | "laser"
  | "missileMain" | "missileSwarm" | "missileArc" | "missileBurn"
  // 战士技能拆分：让死亡总结能区分平A、居合、剑气、裂地、三段斩。
  | "iai" | "blades" | "counterGuard" | "counter0" | "counter1" | "counter2" | "counter3" | "follow0" | "follow1" | "follow2" | "follow3" | "shadowRush" | "shadowReturn" | "shadowSever" | "shadowWeave" | "shadowSwap" | "qi" | "fissure" | "tri"
  // 旧留影斩和普攻追斩仅保留历史伤害归属，续局后的新攻击另计。
  | "shadow" | "shadowCross"
  | "domain";
/** 旧战绩与断点可缺省后续新增的分项。 */
export type OptionalDamageSource = "domain" | "blades" | "shadow" | "shadowCross" | "counterGuard" | "counter0" | "counter1" | "counter2" | "counter3" | "follow0" | "follow1" | "follow2" | "follow3" | "shadowRush" | "shadowReturn" | "shadowSever" | "shadowWeave" | "shadowSwap";
export type DamageTotals = Record<Exclude<DamageSource, OptionalDamageSource>, number> &
  Partial<Record<OptionalDamageSource, number>>;
export type DamageCause =
  | "contact"
  | "projectile"
  | "explosion"
  | "dot"
  | "unknown";
/** v329 起独立统计。旧局只从下一场完整战斗开始，不能从最近受击补算。 */
export interface PlayerHpLoss {
  fromWave: number;
  total: number;
  byCause: Record<DamageCause, number>;
}
/** 穿盾后的单击结果。免死重设生命不抵扣本次损血，也不计入治疗。 */
export interface PlayerHitOutcome {
  hpLoss: number;
  overkill: number;
  lethal: boolean;
  preventedBy: "mirror" | "unyielding" | null;
  killed: boolean;
  /** 本击与保命结算后的生命，独立的反伤吸血另计。 */
  hpAfter: number;
}
export interface DamageTakenEvent {
  t: number;
  wave?: number;
  skillId?: string;
  viaSummon?: boolean;
  amount: number;
  hpBefore: number;
  /** 带结果时 amount 始终是穿盾后完整威力，旧记录只能按原口径展示。 */
  outcome?: PlayerHitOutcome;
  cause: DamageCause;
  sourceType?: string;
  sourceElite?: boolean;
  type: DamageTypeId;
  form: AttackForm;
}
export interface RunSummary {
  time: number;
  wave: number;
  level: number;
  kills: number;
  totalDamage: number;
  damageBySource: DamageTotals;
  /** 仅在整局可核实时提供。上面两个旧字段始终包含溢出。 */
  effectiveDamageBySource?: DamageTotals;
  damageTaken: number;
  damageTakenByCause: Record<DamageCause, number>;
  hpLoss?: PlayerHpLoss;
  recentHits: DamageTakenEvent[];
  death: DamageTakenEvent | null;
  highestHit: { amount: number; source: DamageSource };
  eliteKills: number;
  bossKills: number;
  /** WP-07：标准通关与难度契约快照（可选以兼容旧夹具）。 */
  victory?: boolean;
  endless?: boolean;
  difficulty?: number;
  fateTax?: boolean;
  talents: string[];
  upCounts: Record<string, number>;
  attributePicks: ReadonlyArray<{ stat: string; key?: string; value: number }>;
}
/* ---------- Combat Foundation：运行时共用的伤害契约 ---------- */
/** 攻击方式：决定近战/远程增伤乘区适用范围；由技能显式指定，不按距离推断 */
export type AttackForm = "melee" | "ranged" | "spell" | "other";
/** 攻击特征由招式明确声明，不从伤害属性、弹道或范围反推。 */
export type AttackFeature = "slash" | "pierce" | "impact" | "beam" | "explosion";
/** 每条只加一次，任一候选匹配即可。两条独立词条可以分别命中。 */
export type DamageBonusEntry<T extends string = DamageTypeId> =
  | { readonly features: readonly AttackFeature[]; readonly bonus: number }
  | { readonly types: readonly T[]; readonly bonus: number };
export type MaterialBonuses = Readonly<Partial<Record<AttackFeature, number>>>;
/** 一个来源的同类减防只保留最新时长，所有效果均从基础防御独立计算。 */
export type DefenseReduction = { readonly source: string; remaining: number } & (
  | { readonly kind: "armor"; readonly flat: number }
  | { readonly kind: "armorRatio"; readonly ratio: number }
  | { readonly kind: "resistance"; readonly type: DamageTypeId; readonly points: number }
);
/** 技能明确声明属性、形式及技能增伤键，三个维度不能相互推断。 */
export interface AttackProfile {
  readonly type: DamageTypeId;
  readonly form: AttackForm;
  readonly skillId: string;
  readonly features?: readonly AttackFeature[];
}
/** 结算方式：hit=离散命中；dot=持续伤害（固定 preserve-float 且不得暴击，运行时校验） */
export type DamageKind = "hit" | "dot";
/**
 * 正式命中与持续扣血均保留小数。round-min-one 只供旧计算契约对照。
 */
export type DamagePrecision = "round-min-one" | "preserve-float";
/** 按伤害属性索引的抗性映射，未声明视为 0；T 支持扩展注册表（如 frost） */
export type ResistanceMap<T extends string = DamageTypeId> = Partial<
  Record<T, number>
>;
/** 只读战斗属性快照：由 Player/Enemy 经适配器构造，不是另一个可变实体对象 */
export interface CombatStatsSnapshot<T extends string = DamageTypeId> {
  /** 统一攻击力。S1 计算不消费：rawAmount 已含技能系数，禁止再叠 ATK */
  attack: number;
  /** 护甲（physical / energy / gravity 的 armor 策略使用） */
  defense: number;
  /** 暴击率与暴伤倍率由编排层判定使用；纯计算只按 isCritical 应用 critMultiplier */
  critChance: number;
  critMultiplier: number;
  /** 通用减伤：所有非 none 策略生效，true 无视；与控制抗性无关 */
  tough: number;
  resistances: ResistanceMap<T>;
  /** 全局单独相乘，属性、形式、技能及多选词条共同加算。 */
  globalDamageBonus: number;
  typeDamageBonus: Partial<Record<T, number>>;
  formDamageBonus: Partial<Record<AttackForm, number>>;
  /** 技能额外增伤（不是技能自身系数），按 skillId 查找 */
  skillDamageBonus?: Readonly<Record<string, number>>;
  damageBonusEntries?: readonly DamageBonusEntry<T>[];
  materialBonuses?: MaterialBonuses;
}
/**
 * 伤害计算请求。泛型 T 绑定到所用注册表的属性 ID，扩展注册表（如 frost）
 * 天然获得编译期约束；运行时仍校验注册表成员关系。
 */
export interface DamageRequest<T extends string = DamageTypeId> {
  /** 技能已算好的原始伤害（含 player.damage 与天赋效果）；计算器禁止再乘攻击力 */
  rawAmount: number;
  type: T;
  form: AttackForm;
  /** 适配旧 DamageSource，用于伤害报告与专属增强；v1 为自由字符串 */
  origin: string;
  kind: DamageKind;
  /** 结算精度（§3.3）：hit 两种可选；dot 固定 preserve-float（运行时校验） */
  precision: DamagePrecision;
  skillId?: string;
  features?: readonly AttackFeature[];
  /** 反应中的旧附着元素，只参与增伤匹配，防御仍按 type。 */
  pairedType?: T;
  /** 独立的生命压缩等分量不使用普通增伤。 */
  skipBonuses?: boolean;
  /** 机制元数据标签（area/projectile/dot 等），只表达事实，不自动参与乘伤 */
  tags?: readonly string[];
  attackerStats: Readonly<CombatStatsSnapshot<T>>;
  defenderStats: Readonly<CombatStatsSnapshot<T>>;
  /** 暴击已由编排层判定完成；纯计算不掷随机数 */
  isCritical: boolean;
}
export interface DamageCalculation {
  rawDamage: number;
  beforeMitigation: number;
  settledDamage: number;
  isCritical: boolean;
}
/**
 * S2 编排层在 DamageCalculation 上追加的应用结果。
 * dodged/shieldUsed/killed/preventedDeath 依赖护盾/免死等运行状态，
 * 不能由纯 DamageSystem 推断（§3.5）。
 */
export interface DamageResult extends DamageCalculation {
  /** Compound hit's primary component share of actual HP loss (domain lifesteal). */
  primaryHpLoss?: number;
  /** 本次命中实际回到玩家生命的普通吸血，不含独立回复。 */
  lifestealHealed?: number;
  /**
   * 受击直接扣除的生命。闪避和全挡为 0。明镜先保留 1 点，不屈先损血再重设。
   * 例如 8/100 生命承受 20 点伤害，阵亡、明镜、不屈三种结果分别记 8、7、8。
   */
  effectiveHpLoss: number;
  /** dodged 兼容旧的保护/脱离返回值。只有实际掷出属性闪避才置此标记。 */
  attributeDodged?: true;
  dodged: boolean;
  shieldUsed: "none" | "temporary" | "normal";
  /** 达到原本致死的阈值，免死保命时也为真。 */
  lethal: boolean;
  /**
   * 死亡结算已执行：hurtEnemy/damagePlayer 内同步完成（与 lethal 同真）；
   * applyBurnDot 的死亡结算由调用侧（EnemySystem）随后按原顺序执行，
   * 因此其返回值恒为 false——到达阈值请读 lethal。
   */
  killed: boolean;
  preventedDeath: boolean;
}
export interface Point {
  x: number;
  y: number;
}
/** 仅保留历史断言依赖的字段形状。现役天赋不读写这些字段。 */
interface LegacyTalentFields {
  scorchVuln?: number;
  burnSpread?: number;
  meteorGuided?: number;
  burnGround?: number;
  bladeReflect?: number;
  frostLv?: number;
  ricochet?: number;
  slow?: number;
  burn?: number;
  chain?: number;
  meteor: number;
  meteorT?: number;
  thorns?: number;
  explode?: number;
  hasteLv: number;
  haste: number;
  hasteT?: number;
  luck?: number;
  orbit?: number;
  orbitDmg?: number;
  orbA?: number;
  rageLv: number;
  rageT?: number;
  barrierLv?: number;
  tempShield?: number;
  chainDmg?: number;
}

export interface Player extends Point, LegacyTalentFields {
  r: number;
  hp: number;
  lvl: number;
  xp: number;
  xpNext: number;
  fireCd: number;
  upCounts: Record<string, number>;
  picks: string[];
  maxhp: number;
  speed: number;
  projSpeed: number;
  /**
   * 攻击射程（px）：索敌半径与弹道最大飞行距离共用。
   * S1 之前是 `AttackSystem` 里的硬编码 130，现改为属性（base 130），
   * 供「射程」类属性成长与长弓/短弓改造；语义与 StatModel 的 attackRange 一致。
   */
  attackRange: number;
  damage: number;
  boltDmgMul: number;
  fireRate: number;
  multishot: number;
  /**
   * 穿透次数（还能穿过几个敌人）。
   * 与 `pierceFalloff` 配对：每穿过一个目标，剩余伤害乘以该系数。
   */
  pierce: number;
  /**
   * 穿透衰减系数（S2）：每穿一个目标后剩余伤害的倍率。
   * v40 硬编码 0.85；射手职业被动把它改为 0.5（"第二目标 50%"），
   * 核心链 L1「快速装填」提升到 0.8、L2「超载装填」提升到 1.0。
   */
  pierceFalloff: number;
  /** 「距离即收益」开关（0/1）：发射时按目标距离占射程的比例追加伤害。 */
  distanceDmg: number;
  /** 冲刺距离倍率（1 = 基础 280 px/s × 0.28s）。 */
  dashDistMul: number;
  area: number;
  /** 激光专属回充效率；缺省为 0，0.15 表示 +15%。 */
  laserRechargeEfficiency?: number;
  /** Independent domain-effect points; present only for the domain mage weapon. */
  domainValue?: number;
  crit: number;
  critMul: number;
  lifesteal: number;
  shieldMax: number;
  shield: number;
  shieldCd: number;
  dashLv: number;
  dashT: number;
  dashMax: number;
  dashCharges: number;
  dashRe: number;
  dashChargeLv: number;
  dx: number;
  dy: number;
  magnet: number;
  regen: number;
  hurtCd: number;
  dodge: number;
  tough: number;
  nd: number;
  ndUsed: boolean;

  /* —— Combat Foundation S3-A 可配置战斗属性（全部可选、默认不写入）——
   * 字段命名与 CombatStatsSnapshot 一致；仅有数值来源（S3-B 批准后）时才出现，
   * 保证实体序列化形状与 v8/parity 逐字段对照一致（先例：Enemy.kx）。
   * 注意 p.damage 是攻击基线（已含天赋强化，进 rawAmount），不是 globalDamageBonus。 */
  /** 物理护甲（physical 减伤策略） */
  defense?: number;
  resistances?: ResistanceMap;
  globalDamageBonus?: number;
  typeDamageBonus?: Partial<Record<DamageTypeId, number>>;
  formDamageBonus?: Partial<Record<AttackForm, number>>;
  skillDamageBonus?: Readonly<Record<string, number>>;
  damageBonusEntries?: readonly DamageBonusEntry[];
}
export interface Talent {
  hidden?: number;
  /**
   * S2 退役标记：卡仍在表内（parity 的逐字段对照、图鉴 id、存档兼容都要它），
   * 但不进任何抽取池。
   *
   * 与 `hidden` 分开是必要的：`hidden` 是**原版就有**的语义（如「不屈」）；
   * `retired` 只表示「被新体系取代」。
   */
  retired?: number;
  n: string;
  ico: string;
  t: number;
  cat: string;
  d: string;
  /**
   * 动态说明：需要按当前构筑变化的卡面文字。
   * 显示时优先于 `d`；图鉴等全局列表仍用 `d`，避免依赖某一局的玩家状态。
   */
  dyn?: (p: Player) => string;
  max: number;
  mech?: number;
  req?: (p: Player) => boolean;
  /** `req` 的人类可读提示（作弊面板/未来 UI 用），如「需 元素卡」。 */
  reqHint?: string;
  pv: (p: Player) => string;
  f: (p: Player) => void;
  cur?: (p: Player) => string;
  // ---- S2 职业池 / 链 / 互斥 ----
  /** 职业池归属。不填视为「不属于任何职业池」（旧版通用卡）。 */
  prof?: Profession;
  /** 槽位是用途标签。是否构成递进链取决于层级和前置关系。 */
  slot?: string;
  /** 链的层级：1 开通（从无到有）、2 放大（从有到强）、3 转向（从强到变）。 */
  layer?: 1 | 2 | 3;
  /** 前置卡名：未持有该卡时本卡不进抽取池（混合式抽取的依赖侧）。 */
  requires?: string;
  /** 由 req 判定的多选一前置，用于展示跨变体的进阶关系。 */
  chainAlternatives?: readonly string[];
  /** 互斥卡名：持有其中任意一张时本卡不进池，反之亦然。 */
  excludes?: string[];
  /** 战士流派归属：另一流派的卡不进本局池。 */
  warriorStyle?: WarriorStyle;
  /** 射手主武器归属；旧射手卡缺省为 charged。 */
  shooterWeapon?: ShooterWeapon;
  mageWeapon?: MageWeapon;
  /** 元素使专属：必须已领悟该反应才进入三选一池。 */
  mageRequiresReaction?: MageReactionId;
  /** 元素使专属：至少持有 N 个元素（通常 2，确保有反应循环）才进入三选一池。 */
  mageMinElements?: number;
  /** Offer a Domain enhancement only after its weapon ability is unlocked. */
  requiresDomainUpgrade?: 'slash' | 'void';
  /** 变体组：同一组在一局内只能取一张。与 excludes 的区别是组合规模可变（N 选 1）。 */
  variant?: string;
  /**
   * 变体组豁免。
   *
   * 变体组是「N 选 1」，但有些机制卡**本身就要打破这个排他**。
   * 值为**被豁免的变体组 id**（不是卡名）。旧法师「双修」曾使用，
   * 当前保留通用能力供未来职业池复用。
   */
  variantBypass?: string;
}
/** 职业标识。`common` 表示三职业共用池。 */
export type Profession = "shooter" | "mage" | "warrior" | "common";
/** 精英词缀：分裂 / 召唤蝙蝠 / 冰霜新星。 */
export type EliteAffix = "split" | "summon" | "nova";

/** 射手开局主武器；未指定时沿用强化弹。 */
export type ShooterWeapon = "charged" | "laser" | "missile";
export type MageWeapon = "arcane" | "domain";
/** 战士开局流派：太刀（快、近、弱击退）/ 大剑（慢、远、强击退）。 */
export type WarriorStyle = "katana" | "greatsword";

export type BossPhase = 1 | 2 | 3;
export type BossAttackId = "stomp" | "charge" | "breath" | "nova" | "spikes" | "marks" | "chain";
export interface BossState {
  enemy: Enemy;
  phase: BossPhase;
  action: "intro" | "chase" | "windup" | "dash" | "stagger" | "recover" | "transition" | "cast";
  actionT: number;
  /** 招牌技能的自然破绽。按玩家战斗时间计，与敌方时钟的收招并行。 */
  openingT: number;
  attack: BossAttackId | null;
  lastAttack: BossAttackId | null;
  cooldowns: Record<BossAttackId, number>;
  angle: number;
  targets: Point[];
  farT: number;
  enraged: boolean;
  dashHit: boolean;
  summonedThrough: BossPhase;
  castRepeats: number;
  castTickT: number;
}
export interface BossHazard extends Point {
  /** 地面效果创建时声明攻击身份；旧构造可缺省，按 kind 使用公共声明。 */
  attackProfile?: Readonly<AttackProfile>;
  kind: "fire" | "frost" | "lightning";
  r: number;
  t: number;
  tickT: number;
  dmg: number;
  slowF: number;
  /** Shared hostile ground pool; dmg is damage per tick, not DPS. */
  source?: Enemy;
  stats?: Readonly<CombatStatsSnapshot>;
  interval?: number;
  hostile?: true;
}
export type EnemyActionKind = "lob" | "thrust" | "tether" | "stomp" | "gaze" | "collapse" | "blink" | "sonic";
export type EnemyVisualKind = EnemyActionKind | "contact" | "shot" | "explosion" | "split" | "web" | "emerge" | "charge" | "summon" | "nova";
/** Emitted at an actual attack/release; presentation only, never consulted by combat. */
export interface EnemyVisualEvent extends Point {
  kind: EnemyVisualKind;
  source: Enemy;
  at: number;
  duration: number;
  angle: number;
  radius: number;
}
export interface EnemyAction extends Point {
  kind: EnemyActionKind;
  phase: "windup" | "active";
  angle: number;
  t: number;
  max: number;
  tickT: number;
  ticks: number;
  hit: boolean;
  /** 晶甲虫首次扫中后，等待身体真正贴近才交给同怪的连续接触。 */
  thrustUntil?: number;
}
export interface BossStrike extends Point {
  attack: "marks" | "spikes" | "nova";
  windup: number;
  innerR: number;
  r: number;
  t: number;
  dmg: number;
  type: "lightning" | "frost";
}
/** 固定步生成的短期表现事件，不参与伤害，生命周期随 Boss 清理。 */
export interface BossImpact extends Point {
  attack: BossAttackId;
  phase: BossPhase;
  angle: number;
  r: number;
  innerR: number;
  t: number;
  max: number;
  points: Point[];
}
export interface Enemy extends Point {
  stagger?: StaggerState;
  action?: EnemyAction;
  actionCd?: number;
  secondaryCd?: number;
  blinkCd?: number;
  guard?: { angle: number; arc: number; mul: number; downT: number };
  rallyUntil?: number;
  boss?: boolean;
  bossSummon?: boolean;
  type: string;
  spr: string;
  hp: number;
  /** 本目标逐次扣血的浮点尾差，仅在战斗中保留。 */
  hpDamageError?: number;
  maxhp: number;
  speed: number;
  dmg: number;
  r: number;
  xp: number;
  /** 动态难度：击杀经验倍率（1 或缺省 = 无补偿；仅射手高波次物化）。 */
  xpMul?: number;
  elite: boolean;
  flash: number;
  orbCd: number;
  slowT: number;
  slowF: number;
  burnT: number;
  burnDps: number;
  burnStacks: number;
  /** 旧标记累计字段；「贯穿标记」按强化弹命中直接叠层，不再使用。 */
  markHits: number;
  /** 标记层数（0/1/2，上限由「深痕」决定）。 */
  markStacks: number;
  /** 旧标记维持计时；「贯穿标记」常驻，不再使用。 */
  markT: number;
  frostStacks: number;
  frozenT: number;
  frostImmuneT: number;
  /**
   * v128 大剑三段斩第三段：通用眩晕剩余秒数。
   * 可选字段只在首次被震地命中时物化——射手/法师路径不会出现该键，
   * 保持 parity 的逐字段对象形状对照。
   */
  stunT?: number;
  /** Domain-only control state, measured in frozen simulation-clock seconds. */
  domainStunUntil?: number;
  domainRootUntil?: number;
  domainCcLevel?: 0 | 1 | 2;
  domainCcResetAt?: number;
  domainImmuneUntil?: number;
  domainPulseAt?: number;
  domainInside?: boolean;
  domainSlowF?: number;
  /** Ordinary-field damage feedback is only raised by actual HP loss. */
  domainDamageAt?: number;
  domainDamageUntil?: number;
  /** Information load [0,1] and the recovery deadline after a successful overload. */
  domainInfo?: number;
  domainOverloadReadyAt?: number;
  /* —— 元素法师 v2：元素状态/标记（全部为**可选字段**）——
   *
   * 为什么是可选而不是初始化：敌人实体的对象形状会被 parity 逐字段对照，
   * v8 没有元素概念。可选 + 「施加时才物化」保证**射手路径下这些键永不存在**。
   *
   * 计时语义：
   * - elemFire / elemFrost 是**每层一个剩余秒数**的数组，每层独立过期；
   * - 其余为单值计时，施加时物化、归零后删除。
   */
  /** 灼烧：每层的剩余秒数（独立计时，最多 3 层）。 */
  elemFire?: number[];
  /** 灼烧跳伤计时：每 0.5 秒按当前层数结算一次。 */
  elemFireTickT?: number;
  /** 凝冰：每层的剩余秒数（独立计时，最多 3 层）。 */
  elemFrost?: number[];
  /** 麻痹：剩余秒数（不刷新、不覆盖）。 */
  elemParaT?: number;
  /** 冻结：剩余秒数（凝冰满 3 层触发）。 */
  elemFrozenT?: number;
  /** 雷印：剩余秒数（任何雷元素伤害施加，不增伤）。 */
  elemShockT?: number;
  /** 脆化：剩余秒数（急淬施加，提高受到的元素反应伤害）。 */
  elemBrittleT?: number;
  /** 霜牢：剩余秒数（霜缚施加，锚定并停止行动）。 */
  elemFrostLockT?: number;
  /** 霜牢自施加以来累计的总时长：受击延长至多 4.5 秒。 */
  elemFrostLockTotal?: number;
  /** 上一次霜牢延长的时间点：0.2 秒内最多延长一次。 */
  elemFrostLockExtendAt?: number;
  /** 最近一次施加的元素附着：死亡传播据此选择传播元素；只在有实际状态时读取。 */
  elemLastAura?: MageElement;
  seed: number;
  shootCd: number;
  fuse: number;
  /** 仅波次原始配额怪携带。召唤、分裂和教程生成不继承。 */
  katanaReward?: number;
  noDrop: boolean;
  /** 动态难度：最终伤害乘区（1 或缺省 = 无减伤；仅射手高波次物化）。 */
  damageTakenMul?: number;
  /** 角兽冲锋状态：windup 预警 / dash 冲刺 / stun 撞墙硬直。 */
  chargeState?: "windup" | "dash" | "stun";
  /** 本次冲锋已真实碰到玩家，保护期间碰到也算。 */
  chargeHit?: true;
  /** 玩家时钟。普通接触闪避即使分开仍计时，突进后的连续接触则分开即止。 */
  contactDodgeUntil?: number;
  thrustContactUntil?: number;
  /** 当前冲锋状态剩余秒数。 */
  chargeT?: number;
  /** 下一次冲锋冷却；只有 charger 会物化。 */
  chargeCd?: number;
  /** 预警时锁定的冲锋方向。 */
  chargeDx?: number;
  chargeDy?: number;
  /** 织网蛛的吐网冷却；只有 spinner 会物化。 */
  webCd?: number;
  /** 掘地虫钻地状态：dive 下沉 / under 地下移动 / surface 地面预警。 */
  burrowState?: "dive" | "under" | "surface";
  /** 当前钻地状态剩余时间。 */
  burrowT?: number;
  /** 下一次钻地冷却；只有 burrower 会物化。 */
  burrowCd?: number;
  /** 精英词缀与对应计时；只有精英会物化。 */
  affix?: EliteAffix;
  affixT?: number;
  /** 冰霜新星预警剩余时间。 */
  novaT?: number;
  /**
   * 实际移动速度（px/s）：**仅法师路径**每帧物化，用于陨星/法阵的落点提前量。
   * 可选字段——射手路径永不写入，敌人对象形状与 v8 逐字段对照保持不变。
   */
  vx?: number;
  vy?: number;
  /**
   * 击退速度 (px/s)，由近战模块写入，每帧衰减。
   * 必须是可选字段：未发生击退时对象上不存在该属性，
   * 以保证敌人对象结构与 v8 逐字段对照一致。
   */
  kx?: number;
  ky?: number;
  /** 教程木桩：免疫击退（不因子弹 kx/ky 被推远）。 */
  noKnock?: boolean;
  /** 练习场木桩不触发接触伤害、受击冷却或施法打断。 */
  tutorialDummy?: true;
  defenseReductions?: DefenseReduction[];
  materialBonuses?: MaterialBonuses;
  /** 战士「裂甲」：近战命中叠层（0-2；第 3 层引爆后清空）。 */
  lieJiaStacks?: number;
  dead?: boolean;
  /* —— Combat Foundation S3-A 可配置战斗属性（全部可选、默认不写入）——
   * EnemyConfig 同名字段存在时由 spawnEnemy 拷贝；防御/抗性作防守方，
   * 三个增伤乘区作攻击方（随发射时快照固化进 EnemyBullet.stats）。
   * 既有敌人配置不含这些键 → 对象形状与 v8/parity 对照一致。 */
  defense?: number;
  resistances?: ResistanceMap;
  tough?: number;
  globalDamageBonus?: number;
  typeDamageBonus?: Partial<Record<DamageTypeId, number>>;
  formDamageBonus?: Partial<Record<AttackForm, number>>;
  skillDamageBonus?: Readonly<Record<string, number>>;
}
interface IaiHit {
  enemy: Enemy;
  hpLost: number;
  killed: boolean;
}

export interface IaiFlashResult {
  /** 本段独立命中集，包含锁定者和穿透目标。下方单体字段只描述锁定者。 */
  hits: IaiHit[];
  target: Enemy;
  endX: number;
  endY: number;
  hit: boolean;
  hpLost: number;
  killed: boolean;
}

/**
 * 主动居合（太刀 v229 第一批）的唯一攻击事件记录。
 *
 * 每次按键释放生成一条；五大流派后续读取**同一条**记录追加派生效果：
 * 追加攻击不得重新触发完整居合、不得重复消耗势能、不得无限循环
 * （由 styles / followUps 标识已触发的派生）。
 * 挂在 GameCore 而非 Player：recompute 会重建 Player，且本记录不进
 * parity 实体对照。
 */
export interface IaiEventRecord {
  /** 本局唯一递增事件 ID。 */
  id: number;
  /** 释放位置（px）：冲刺起点。 */
  x: number;
  y: number;
  /** 冲刺终点（斩击结算点，px）；释放时暂填起点，落点结算时回填。 */
  endX: number;
  endY: number;
  /** 释放方向（弧度，八向输入或角色朝向）。 */
  angle: number;
  /** 归一化释放方向向量（与 angle 一致，供流派直接取用）。 */
  dx: number;
  dy: number;
  /** 释放时消耗的势层数。 */
  stacks: number;
  /** 释放时间（模拟时钟秒）。 */
  t: number;
  /** 实际命中结算：每目标实际损失生命与是否击杀（hpLost 封顶在受击前 HP）。 */
  hits: IaiHit[];
  /** 本次居合已触发的流派效果。 */
  styles: string[];
  /** 首次一闪与按顺序保存的全部追击，共用首项引用。 */
  flash?: IaiFlashResult;
  flashes: IaiFlashResult[];
  /** 本轮已返还的势（层数，含小数）。 */
  refund: number;
  /** 由本次居合派生的追加攻击次数。 */
  followUps: number;
}
/**
 * M1/M2 居合真实冲刺运行态（太刀专属，挂在 GameCore）。
 *
 * 与普通冲刺（p.dashT）完全独立：不复用其状态与结束钩子；位移期间
 * 独占玩家位置、方向在释放时锁定、期间完全免伤。M2 起伤害改为
 * 全路径连续扫掠（每目标一次），攻击快照在释放时固化。
 */
export interface WarriorIaiRushState {
  readonly stagger: StaggerAction;
  snapshot: WarriorAttackSnapshot;
  /** 以出刀时为准，击杀升级不追溯本刀。 */
  extreme?: boolean;
  hasteReady: boolean;
  countsForClarity?: boolean;
  /** 本段实际扫过的路径，仅学会残刃时记录。 */
  bladePath?: IaiBladeSegment[];
  /** 存在时为追击段；目标与落点在交接时锁定，途中不重新索敌。 */
  flash?: { target: Enemy; toX: number; toY: number };
  /** 归一化冲刺方向（八向锁定，释放后不再改变）。 */
  dx: number;
  dy: number;
  /** 与 dx/dy 一致的弧度角（斩击方向）。 */
  angle: number;
  /** 冲刺起点（px）。 */
  fromX: number;
  fromY: number;
  /** 已实际位移的累计距离（px；贴墙 clamp 时不虚增）。 */
  traveled: number;
  /** 已进行时间（秒）。 */
  t: number;
  /** 释放时固化的单次斩击伤害（已含 420% 倍率与破围/流增幅）。 */
  dmg: number;
  /** 释放时固化的击退速度（已 × KNOCK_DAMP），沿冲刺方向施加。 */
  knock: number;
  /** 本次居合的事件记录（释放时建立，冲刺中逐段填 hits，结束后入列）。 */
  record: IaiEventRecord;
}
export interface EnemyConfig {
  behavior?: "lobber" | "bulwark" | "tether" | "eyeElite" | "drummerElite";
  baseType?: string;
  eliteOnly?: boolean;
  hp: number;
  speed: number;
  dmg: number;
  r: number;
  xp: number;
  spr: string;
  w0: number;
  wt: number;
  /* —— Combat Foundation S3-A：可选战斗属性，spawnEnemy 在存在时拷贝到实体 —— */
  defense?: number;
  materialBonuses?: MaterialBonuses;
  resistances?: ResistanceMap;
  tough?: number;
  globalDamageBonus?: number;
  typeDamageBonus?: Partial<Record<DamageTypeId, number>>;
  formDamageBonus?: Partial<Record<AttackForm, number>>;
  skillDamageBonus?: Readonly<Record<string, number>>;
}
/** 一次射击只创建一份，齐射与连发共用对象身份。逆矢独立一轮，碎片和轨迹没有此身份。 */
export interface ChargedRound {
  readonly stagger?: StaggerAction;
  readonly trueDamage: boolean;
  readonly homing: boolean;
  readonly partialTrue: boolean;
  readonly currentHpDamage: boolean;
  readonly maxHpDamage: boolean;
  readonly fission: boolean;
  readonly execution: boolean;
  readonly markCap: 0 | 1 | 2;
}
export interface Bullet extends Point {
  /** 发射时保留攻击身份，派生弹与普通弹不混用技能增伤键。 */
  attackProfile?: Readonly<AttackProfile>;
  vx: number;
  vy: number;
  dmg: number;
  pierce: number;
  /** 每穿一个目标后的剩余伤害倍率（发射时从玩家属性固化）。 */
  falloff: number;
  /** 超载装填：发射时伤害，用于穿透伤害地板（仅特殊弹物化）。 */
  launchDmg?: number;
  /** 超载装填：穿透后的伤害地板（相对 launchDmg）。 */
  pierceFloor?: number;
  life: number;
  size: number;
  jumps: number;
  hitList: Enemy[];
  /** 「贯穿轨迹」：>0 时在飞行路径上留下能量线（秒），沿途敌人受一次 15% 伤害。 */
  trail?: number;
  /** 轨迹投放节流计时（内部用）。 */
  trailT?: number;
  /** 「距离即收益」满档的暴击加成，发射时固化到暴击判定上。 */
  critBonus?: number;
  /** 射手强化弹标记；普通弹不写该键，保持旧对象形状。 */
  special?: boolean;
  round?: ChargedRound;
  gambleAtLaunch?: boolean;
  /**
   * 发射时攻击者快照（Combat Foundation S3-B 定稿接口）：
   * 与 EnemyBullet.stats 对称——增伤等攻击方属性按发射时固化，
   * 飞行中学习/修改天赋不回溯。可选字段保持旧对象形状。
   */
  stats?: Readonly<CombatStatsSnapshot>;
}
/** 导弹升级：独立于强化弹飞行的追踪弹，命中或寿命结束时爆炸 */
export interface Missile extends Point {
  vx: number;
  vy: number;
  target: Enemy | null;
  damage: number;
  t: number;
}

export interface EnemyBullet extends Point {
  attackProfile?: Readonly<AttackProfile>;
  /** 命中时射手可能已死亡，仅供战报识别，不参与反伤或攻击快照解析。 */
  firedBy?: Readonly<Pick<Enemy, "type" | "elite">>;
  vx: number;
  vy: number;
  dmg: number;
  r: number;
  life: number;
  /** Issue #49：被飞刃反弹后标记为友方，可命中敌人 */
  reflected?: boolean;
  /**
   * 发射时攻击者快照（Combat Foundation S2 · PR #2 评审 P2-3）：
   * 发射者可能在命中前死亡/移除，因此存快照而非敌人引用；必须可选，
   * 未携带时（如手工构造）对象结构与 v8 对照一致。
   */
  stats?: Readonly<CombatStatsSnapshot>;
}
export interface Gem extends Point {
  vx: number;
  vy: number;
  v: number;
  e?: boolean;
  auto?: boolean;
}
/** 宝箱（#15）：掉落在地等待拾取，波次结束时统一吸附加收，休整期开启 */
export interface BurnZone extends Point {
  R: number;
  t: number;
}
/** 方尖碑徽记的实际领取结果，只用于本波提示。 */
export type ObeliskReward = "choice" | "carry" | "overflow";
export interface Box extends Point {
  /** 机关掉落与普通成长徽记共用结算，拾取时据此标记来源。 */
  source?: "obelisk";
  /** 波次结束后自动飞向玩家 */
  auto?: boolean;
  /** token=成长徽记；chest=普通宝箱；缺省按 chest 兼容。 */
  kind?: "token" | "chest";
  /** 历史特殊宝箱标记；强化宝箱留给后续 Boss，当前不再投放。 */
  special?: boolean;
}
export interface Particle extends Point {
  vx: number;
  vy: number;
  life: number;
  c: string;
}
export interface FloatingText extends Point {
  /** 玩家受伤或药水恢复，独立于输出数字的显示档位与颜色。 */
  playerHealth?: boolean;
  /** 首段实际扣血后才生成，保存命中点供刃痕使用。只随飘字存活。 */
  katanaNotice?:
    | { kind: "extreme"; born: number; hitX: number; hitY: number; angle: number; healed: boolean }
    | { kind: "clarity" };
  /** 机关说明使用原生像素字号，不套用伤害数字样式。 */
  arenaNotice?: boolean;
  /** 只合并尚未消失的同波提示，不参与升级、奖励或断点结算。 */
  progressNotice?:
    | { kind: "level" }
    | { kind: "wave" }
    | { kind: "reward"; label: string; count: number };
  s: string;
  c: string;
  life: number;
  vy: number;
  big: boolean;
  /** 真实伤害专属样式：银白字 + 冷蓝描边并放大，和普通白字区分 */
  trueDmg?: boolean;
  /** 强化弹专属样式：金色主体 + 青色外圈，和普通暴击区分 */
  specialDmg?: boolean;
  /** 暴击专属样式：橙红外圈 + 金色主体；强化弹暴击会再叠青色内圈 */
  critDmg?: boolean;
  /** 小号飘字：附带真实伤害的补充数字、折返连击与归位残刃 */
  small?: boolean;
  /**
   * 太刀「居合斩」专属样式：全场最大字号 + 冰白主体 + 双层青蓝描边。
   * 居合是周期性爆发（每波 2–6 次），数字需要一眼能从满屏白字里认出来。
   */
  iaiDmg?: boolean;
  /** 大剑三段斩专属样式：与居合同级的四层大字，但改为暗金/暖白。 */
  triDmg?: boolean;
  domainDmg?: "collapse" | "slash" | "terminal";
  domainTrue?: number;
  domainMaxLife?: number;
  /** 元素反应专属样式：前元素外圈、后元素主体、反应强调色内圈。 */
  reactionId?: MageReactionId;
  /** 元素反应名称：只显示反应名，不带元素方向。 */
  reactionName?: boolean;
}
export interface Meteor extends Point {
  t: number;
  R: number;
}

/* —— 法师镜像残影（保留旧卡「镜像」）—— */

/** 镜像残影：吸引仇恨的诱饵（限时存在，不因接触破碎）。 */
export interface MageDecoy extends Point {
  /** 剩余存在时间（秒）。 */
  t: number;
}

/**
 * 法师施法阶段（S3）。
 *
 * - `idle`：等待下一次起手（冷却中）
 * - `windup`：**抬手**段，可被受击打断（打断 → 回到 idle）
 * - `cast`：**法阵收束**段，不可打断；归零时法阵爆裂
 */
export type MageCastPhase = "idle" | "windup" | "cast";
export interface Bolt {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
}
/** 近战刀光（纯表现，不参与判定） */
export interface Slash extends Point {
  /** 中心方向（弧度） */
  a: number;
  /** 张角（弧度），2π 表示全向 */
  arc: number;
  /** 半径 */
  r: number;
  /** 剩余寿命 */
  life: number;
  /** 初始寿命，用于插值 */
  max: number;
  /** 颜色 */
  c: string;
  /** 近战武器类型：太刀/大剑使用各自刀光，旧卡使用同心弧。 */
  weapon?: "katana" | "greatsword";
  /** 360° 回旋斩：以出刀位置为中心，按本次半径绘制。 */
  spin?: boolean;
  /** 本次挥砍是否为重斩，仅供表现选择；不参与命中与伤害。 */
  heavy?: boolean;
  /** 三段斩的冲刺斩：追加一层后退残影，和平 A 刀光作轻量区分。 */
  dashSlash?: boolean;
  /** 大剑跃击落地：使用全向地面冲击素材，绘制在角色下层。 */
  impact?: boolean;
}
export interface DamageComponent {
  readonly rawAmount: number;
  readonly type: DamageTypeId;
  readonly inheritBonuses: boolean;
  /** 同击各束可有不同来向，未指定时沿用主段入射点。 */
  readonly origin?: Readonly<Point>;
  /** 默认为独立附伤，不共用主伤暴击，也不自动继承主伤特征。 */
  readonly shareCritical?: boolean;
  readonly features?: readonly AttackFeature[];
  readonly pairedType?: DamageTypeId;
  readonly form?: AttackForm;
  readonly armorPen?: number;
  readonly resistancePen?: number;
  readonly attackerStats?: Readonly<CombatStatsSnapshot>;
  /** 继承增伤时可覆盖主攻击的技能键；否则不应用技能增伤。 */
  readonly skillId?: string;
}
/** 同一招的延迟段共用出手属性，逐次命中另算目标防御、层数和暴击。 */
export interface WarriorAttackSnapshot {
  readonly attackerStats: Readonly<CombatStatsSnapshot>;
  readonly gambleAtLaunch: boolean;
  readonly warriorAtLaunch: {
    readonly bloodDebtStacks: number;
    readonly ruiShi: boolean;
    readonly lieJia: boolean;
  };
}

export interface HitOptions {
  stagger?: StaggerAction;
  staggerFallback?: boolean;
  warriorAtLaunch?: WarriorAttackSnapshot["warriorAtLaunch"];
  /** Incoming direction for shields. Direct attacks default to player position; AoE passes its center. */
  origin?: Readonly<Point>;
  /** Extra components settle atomically with the primary hit, never as recursive hits. */
  components?: readonly DamageComponent[];
  features?: readonly AttackFeature[];
  pairedType?: DamageTypeId;
  armorPen?: number;
  /** 元素抗性穿透（0–1）：只削正抗性，负抗性不放大；缺省按玩家破法来源。 */
  resistancePen?: number;
  domainHit?: "collapse" | "slash" | "terminal";
  silentSound?: boolean;
  /** Rapid domain cuts use their own trails; avoid keeping the whole enemy solid white. */
  noFlash?: boolean;
  /** Discrete weapon fields may settle true DoT through the same orchestration. */
  kind?: "hit" | "dot";
  /** 持续束采用浮点结算，避免高频最少 1 点伤害放大。 */
  continuous?: boolean;
  /** 由持续武器按时间窗复用暴击结果，不额外掷骰。 */
  critical?: boolean;
  /** 弹体发射、碎片生成或轨迹落下时锁定赌命，不预先消费一次性必暴。 */
  gambleAtLaunch?: boolean;
  /** 附属光束与非触发时间窗不施加命中特效。 */
  noOnHit?: boolean;
  /** 持续武器合并飘字与音效。 */
  silent?: boolean;
  noCrit?: boolean;
  noChain?: boolean;
  /** 导弹/激光/爆炸等附加效果不参与生命汲取 */
  noLifesteal?: boolean;
  /** 导弹主爆与溅射使用齐射时的吸血率，其余取结算时的属性。 */
  lifestealRate?: number;
  /** 招式吸血系数。缺省 1，强化弹直击、轨迹、主束和主弹爆炸为 0.3。 */
  lifestealMul?: number;
  /** 「附带真实伤害」：按转真、标记与余韵生效后的弹体计算，不含生命附伤。 */
  trueFraction?: number;
  /** 只有强化弹直击传入这一轮的标记和处决资格。 */
  specialHit?: ChargedRound;
  /** 太刀「居合斩」：伤害数字用专属大字样式（见 FloatingText.iaiDmg） */
  iaiHit?: boolean;
  /** 大剑三段斩：伤害数字用暗金大字样式（见 FloatingText.triDmg） */
  triHit?: boolean;
  /** 元素反应伤害：用六反应专属四层配色（见 FloatingText.reactionId） */
  reactionId?: MageReactionId;
  src?: DamageSource;
  fromExplode?: boolean;
  /** Combat Foundation S2（§5）：伤害属性，缺省 physical；所有既有调用点均已显式声明 */
  type?: DamageTypeId;
  /** Combat Foundation S2（§5）：攻击方式，缺省 other */
  form?: AttackForm;
  /** 精确技能增伤键，与伤害统计来源 src 独立。 */
  skillId?: string;
  /** 发射时攻击者快照（S3-B）：玩家弹丸命中按发射时属性结算；缺省读当前实体 */
  attackerStats?: Readonly<CombatStatsSnapshot>;
  /**
   * 法师反应保护：目标生命大于 1、满足反应条件且这一发会击杀时，
   * 本体法阵或棱镜直伤最多留 1 HP，小数生命可以留不足 1；
   * 反应、连锁、灼烧等伤害不得传本选项（否则反应永远收不了尾）。
   */
  lethalCap?: boolean;
}
export interface PlayerHitOptions {
  kind?: "hit" | "dot";
  melee?: boolean;
  src?: Enemy;
  /** 远程弹幕只携带发射者身份，不建立对存活实体的依赖。 */
  firedBy?: EnemyBullet["firedBy"];
  /** 贯雷锁链通过随从跳跃命中。 */
  viaSummon?: boolean;
  /** 死亡总结用的受击来源分类；缺省按 melee/unknown 推断。 */
  cause?: DamageCause;
  /** Combat Foundation S2（§5）：伤害属性，缺省 physical（接触=physical/melee、弹幕=physical/ranged、自爆=fire/other） */
  type?: DamageTypeId;
  /** Combat Foundation S2（§5）：攻击方式，缺省 other */
  form?: AttackForm;
  /** 攻击者快照中的 skillDamageBonus 按此键消费。 */
  skillId?: string;
  /** 发射时/引爆时攻击者快照（PR #2 评审 P2-3）：优先于 opts.src 构造默认快照 */
  attackerStats?: Readonly<CombatStatsSnapshot>;
}
export interface Slot {
  u: Talent;
  used: boolean;
}
export interface GameView {
  reset(): void;
  started(): void;
  paused(paused: boolean): void;
  stats(open: boolean): void;
  level(): void;
  /** 属性四选一面板（S1）。与 level() 分开：卡片内容与快捷键数量都不同。 */
  attr(): void;
  rest(): void;
  over(): void;
  /** WP-07：从 W30 胜利结算无缝进入无尽模式休整。 */
  endless?(): void;
  /** WP-08：从休整断点存档恢复本局（收起菜单与覆盖层，不触发开局选天赋）。 */
  resumed?(): void;
  /** 断点在其他窗口发生变化，撤销当前开局操作并回主菜单重新选择。 */
  checkpointChanged?(): void;
}
export const silentView: GameView = {
  reset() {},
  started() {},
  paused() {},
  stats() {},
  level() {},
  attr() {},
  rest() {},
  over() {},
};

export interface IaiStar {
  snapshot: WarriorAttackSnapshot;
  /** 折返开始时锁定的强敌或角色坐标，残刃复斩仍使用同一阵心。 */
  center: Readonly<Point>;
  vertices: Point[];
  age: number;
  damage: number;
  afterblade: boolean;
  held: IaiAfterblade[];
  hits: Map<Enemy, number>;
  edgeHits: Set<Enemy>;
  landed: boolean;
}

export interface IaiBladeSegment {
  x1: number; y1: number; x2: number; y2: number;
}

/** 一次突进共用一个计时和伤害快照，沿墙拐弯也只斩一次。 */
export interface IaiAfterblade {
  snapshot: WarriorAttackSnapshot;
  eventId: number;
  segments: readonly IaiBladeSegment[];
  age: number;
  damage: number;
}
