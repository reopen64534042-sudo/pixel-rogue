import { katanaLevel } from "../data/katanaGrowth";
import { isKatanaRun } from "../data/katanaRework";
import { grantKatanaXp } from "./KatanaProgression";
import { BOSS } from "../data/boss";
import { CHARGER_CHARGE, enemyCodexKey, ETYPES } from "../data/enemies";
import { ARENA_CONTROLS } from "../data/arenaObjects";
import { enemyGuardMultiplier } from "./DamageMath";
import { interruptEnemyAction } from "./EnemyBehaviors";
import { emitEnemyVisual } from "./EnemyVisualEvents";
import { bossInvulnerable, clearBossTransient, syncBossPhase } from "./BossSystem";
import { CONDITIONAL_DAMAGE as CD } from "../data/combatBalance";
import { PLAYER_ATTACK_PROFILES as PA, type ARENA_ATTACK_PROFILES } from "../data/attackProfiles";
import { applyEnemyDotDamage, applyEnemyHpDamage, resolveEnemyHitDamage } from "./EnemyDamageApplication";
import type { GameCore } from "./GameCore";
import {
  BOX_DROP_CAP,
  BOX_DROP_RATE,
  ELITE_BOX_DROP_RATE,
  ELITE_XP_STEP,
  RECENT_HIT_LIMIT,
  WORLD,
  clamp,
  hash01,
} from "../data/constants";
import { DAMAGE_TYPES } from "../data/damageTypes";
import { resolveHealingEfficiency } from "../data/difficulty";
import { MAGE_ELEMENTS } from "../data/elementalMage";
import { KNOCK } from "../data/knockback";
import {
  WARRIOR_BALANCE,
  shieldRebuildSeconds,
} from "../data/warriorBalance";

import { calculateDamage } from "./DamageSystem";
import { applyDefenseReduction, getEnemyCombatStats, getPlayerCombatStats } from "./CombatStats";
import { extendFrostLock, isFrostLocked } from "./ElementMath";
import { moveOnGround } from "./EnemyMovement";
import { mageSpellPen, spreadMageAuraOnDeath } from "./ElementSystem";
import type {
  AttackProfile,
  DamageCause,
  DamageResult,
  DamageTakenEvent,
  Enemy,
  HitOptions,
  PlayerHitOptions,
  Point,
} from "./types";
import {
  FISSION_FRAGMENTS,
  FISSION_LIFE,
  FISSION_RANGE,
  FISSION_SPEED,
} from "../data/specialShot";
import {
  laserIncomingDamage,
  missileIncomingDamage,
  shieldShockDamage,
  bloodDebtDamage,
  markedShotDamage,
  armorBreakBurstDamage,
  gambleIncomingDamage,
  effectiveEnemyDamage,
  reachesDamageThreshold,
  fissionDamage,
  thornsDamage,
} from "./DamageMath";

/** 真实伤害飘字：银白填色 + 冷蓝描边/外发光，优先于强化弹/暴击的金色 */
const TRUE_DAMAGE_COLOR = "#eaf7ff";
export const TRUE_DAMAGE_OUTLINE = "#38bdf8";

// These attacks already have a per-action cue. A piercing shot or an explosion
// must not stack a second, unbounded layer of per-enemy hit tones.
const GROUPED_ATTACK_SOUNDS: ReadonlySet<string> = new Set([
  PA.bullet, PA.chargedBullet, PA.fission, PA.mageBody, PA.mageChain, PA.greatswordSwing,
  PA.laserMain, PA.laserAux, PA.laserPulse, PA.laserScatter,
  PA.missileMain, PA.missileSwarm, PA.missileArc, PA.missileDecode, PA.missileResonance, PA.missileBurn,
].map(profile => profile.skillId));

/** WP-07：当前波次与难度阶层下的有效治疗/吸血效率（1.0 → 0.70，高难最低 0.50）。 */
export function currentHealingEfficiency(core: GameCore): number {
  return resolveHealingEfficiency(core.waveN, core.difficultyTier);
}

/** §3.5：被闪避/护盾完全抵挡的命中——未进入数值计算，结算与实际损失均为 0 */
function blockedHit(
  raw: number,
  blocked: { dodged: boolean; shieldUsed: DamageResult["shieldUsed"] },
): DamageResult {
  return {
    rawDamage: raw,
    beforeMitigation: 0,
    settledDamage: 0,
    isCritical: false,
    effectiveHpLoss: 0,
    lethal: false,
    killed: false,
    preventedDeath: false,
    ...blocked,
  };
}

/** 场景纯控制入口。没有 HP 分量，不投递零伤命中，也不触发武器被动或消耗随机数。 */
export function applyArenaControl(
  core: GameCore,
  origin: Readonly<Point>,
  profile: typeof ARENA_ATTACK_PROFILES.obeliskPulse,
): void {
  const effect = ARENA_CONTROLS[profile.skillId];
  for (const e of core.enemies) {
    if (e.dead || core.ultimate.frozen(e) || e.boss || e.tutorialDummy || e.burrowState === "under") continue;
    const dx = e.x - origin.x, dy = e.y - origin.y;
    const distance = Math.hypot(dx, dy);
    if (distance > effect.radius) continue;
    if (e.action) interruptEnemyAction(e);
    // 强行打断冲锋，避免眩晕结束后从新位置无预警地继续冲撞。
    if (e.chargeState === "windup" || e.chargeState === "dash") {
      e.chargeState = undefined;
      e.chargeT = 0;
      e.chargeCd = CHARGER_CHARGE.cooldown;
    }
    e.stunT = Math.max(e.stunT ?? 0, effect.stunSeconds);
    if (e.noKnock || isFrostLocked(e)) continue;
    // 同心时按该敌人的稳定方向分散。带眩晕的敌人会跳过 AI 的末尾钳位。
    const angle = distance > 0 ? Math.atan2(dy, dx) : e.seed * Math.PI * 2;
    moveOnGround(e, Math.cos(angle) * effect.knock, Math.sin(angle) * effect.knock);
  }
}

export function hurtEnemy(
  this: GameCore,
  e: Enemy,
  dmg: number,
  kx = 0,
  ky = 0,
  opts: HitOptions = {},
): DamageResult | undefined {
  if (e.dead || e.hp <= 0 || this.ultimate.frozen(e) || this.state !== "play" || bossInvulnerable(this, e)) return undefined;
  const p = this.player;
  const isHit = opts.kind !== "dot";
  const onHit = isHit && !opts.noOnHit;
  const shadowHit = opts.src === "shadowRush" || opts.src === "shadowReturn" || opts.src === "shadowSever" ||
    opts.src === "shadowWeave" || opts.src === "shadowSwap";
  if (this.tutorialMode) this.tutorialHit = true;
  // §3.4 步骤 3：暴击判定留在编排层，掷骰条件与次数与旧路径一致。
  // PR #4 评审 P2：暴击率与倍率同源——弹丸命中优先读发射时快照的 critChance，
  // 其余路径读当前玩家；不新增随机调用、不改变命中执行顺序
  // S2：必暴来源统一在这里裁决——冷读（闪避后一次性）、赌命（闪避后窗口内全部）、
  // 处决（低血标记目标）。三者都只把 critChance 抬到 1，**掷骰次数不变**，
  // 因此不改变随机序列（parity 的种子 LCG 依赖调用次数恒定）。
  const coldRead = onHit && opts.specialHit === true && this.dodgeNextCrit;
  const forcedByDodge = coldRead || this.dodgeProcT > 0;
  const executing =
    opts.specialHit === true &&
    (p.upCounts["处决"] || 0) > 0 &&
    e.markStacks > 0 &&
    e.hp <= e.maxhp * 0.2;
  // 连闪·锐势：冲刺后 2 秒内，太刀近战暴击率/暴击伤害 +30%。
  // 大剑的连闪特化走「下一刀视为重斩」，不吃锐势暴击。
  const ruiShi =
    this.prof === "warrior" &&
    this.warriorStyle !== "greatsword" &&
    this.warriorLianShanT > 0 &&
    opts.form === "melee";
  const critChance =
    !opts.noCrit && (forcedByDodge || executing)
      ? 1
      : Math.min(
          1,
          (opts.attackerStats?.critChance ?? p.crit) +
            (ruiShi ? WARRIOR_BALANCE.lianShan.critBonus : 0),
        );
  let crit = false;
  if (isHit && !opts.noCrit && (opts.critical ?? (Math.random() < critChance))) {
    crit = true;
  }
  // 居合残影与残影终极各用自身起手快照，不重复读取血偿或触发旧裂甲。
  if (
    !shadowHit &&
    this.prof === "warrior" &&
    opts.form === "melee" &&
    this.warriorBloodDebtStacks > 0
  )
    dmg = bloodDebtDamage(dmg, this.warriorBloodDebtStacks);
  // 冷读只消费一次强化弹直击。在途普通弹即使自然暴击也不消耗它。
  if (crit && coldRead) this.dodgeNextCrit = false;
  // 「贯穿标记」/「深痕」：标记只放大强化弹直接命中，每层 +15%。
  if (opts.specialHit && e.markStacks > 0) dmg = markedShotDamage(dmg, e.markStacks);
  // 「余韵」：闪避后的一次性强化弹伤害加成，命中强化弹时消费
  if (onHit && opts.specialHit && this.dodgeNextDmg > 1) {
    dmg *= this.dodgeNextDmg;
    this.dodgeNextDmg = 1;
  }
  // 裂甲：本次命中是第 3 层时，本次伤害 +80%，随后破甲并清空层数。
  const lieJiaOwned =
    onHit &&
    !shadowHit &&
    opts.form === "melee" &&
    dmg > 0 &&
    (p.upCounts["裂甲"] || 0) > 0;
  const lieJiaNext = lieJiaOwned
    ? Math.min(CD.armorBreakStackCap, (e.lieJiaStacks ?? 0) + 1)
    : 0;
  const lieJiaBurst =
    lieJiaOwned && lieJiaNext >= CD.armorBreakStackCap;
  if (lieJiaBurst) dmg = armorBreakBurstDamage(dmg);
  // 处决的暴伤 +40% 走攻击方快照（与暴击率同源，避免第二次取属性）
  const baseStats = opts.attackerStats ?? getPlayerCombatStats(p);
  const attackerStats = executing
    ? {
        ...baseStats,
        critMultiplier: baseStats.critMultiplier + CD.executionCritBonus,
      }
    : baseStats;
  const effectiveAttackerStats = ruiShi
    ? {
        ...attackerStats,
        critMultiplier:
          attackerStats.critMultiplier + WARRIOR_BALANCE.lianShan.critBonus,
      }
    : attackerStats;
  // 战士职业底座：近战无视 30% 护甲。其他职业与伤害形式保持原状。
  const armorPen =
    opts.armorPen ?? (this.prof === "warrior" && opts.form === "melee"
      ? WARRIOR_BALANCE.armorPen
      : 0);
  const resistancePen =
    opts.resistancePen ??
    (this.prof === "mage" ? mageSpellPen(this) : 0);
  // 所有分量先完成计算，再一次性应用。计算期间不扣血、不改防御和朝向。
  const defenderStats = getEnemyCombatStats(e, armorPen, resistancePen);
  const calc = calculateDamage(DAMAGE_TYPES, {
    rawAmount: dmg * enemyGuardMultiplier(e, opts.origin ?? p, opts.type ?? "physical", opts.kind ?? "hit"),
    type: opts.type ?? "physical",
    form: opts.form ?? "other",
    origin: opts.src ?? "hit",
    skillId: opts.skillId,
    features: opts.features,
    pairedType: opts.pairedType,
    kind: opts.kind ?? "hit",
    precision: "preserve-float",
    isCritical: crit,
    attackerStats: effectiveAttackerStats,
    defenderStats,
  });
  let settled = calc.settledDamage;
  const primarySettled = settled;
  let trueDamage = 0;
  for (const component of opts.components ?? []) {
    // 只有同一攻击形式可以复用主段的专属穿透。独立声明的 0 也有效。
    const form = component.form ?? opts.form ?? "other";
    const sharedForm = form === (opts.form ?? "other");
    const componentArmorPen = component.armorPen ?? (sharedForm ? armorPen
      : this.prof === "warrior" && form === "melee" ? WARRIOR_BALANCE.armorPen : 0);
    const componentResistancePen = component.resistancePen ?? (sharedForm ? resistancePen
      : this.prof === "mage" && form === "spell" ? mageSpellPen(this) : 0);
    const extra = calculateDamage(DAMAGE_TYPES, {
      rawAmount: component.rawAmount * enemyGuardMultiplier(e, opts.origin ?? p, component.type, opts.kind ?? "hit"),
      type: component.type,
      form,
      origin: opts.src ?? "hit",
      skillId: component.skillId ?? opts.skillId,
      features: component.features,
      pairedType: component.pairedType,
      skipBonuses: !component.inheritBonuses,
      kind: opts.kind ?? "hit",
      precision: "preserve-float",
      isCritical: component.shareCritical === true && crit,
      attackerStats: component.attackerStats ?? effectiveAttackerStats,
      defenderStats: componentArmorPen === armorPen && componentResistancePen === resistancePen
        ? defenderStats
        : getEnemyCombatStats(e, componentArmorPen, componentResistancePen),
    });
    settled += extra.settledDamage;
    if (component.type === "true") trueDamage += extra.settledDamage;
  }
  if (opts.trueFraction && opts.trueFraction > 0) {
    // 附带真实伤害是额外一层，不替换主伤害；同样吃暴击与增伤，但绕过减伤。
    const trueCalc = calculateDamage(DAMAGE_TYPES, {
      rawAmount: dmg * opts.trueFraction,
      type: "true",
      form: opts.form ?? "other",
      origin: opts.src ?? "hit",
      skillId: opts.skillId,
      features: opts.features,
      kind: opts.kind ?? "hit",
      precision: "preserve-float",
      isCritical: crit,
      attackerStats: effectiveAttackerStats,
      defenderStats,
    });
    trueDamage += trueCalc.settledDamage;
    settled += trueCalc.settledDamage;
  }
  const cut = this.ultimate.cut;
  // 神速同样按单击登记。收刀汇总和纯持续扣血都不参评。
  const source = opts.src ?? "melee";
  if (isHit && settled > this.runHighestHit.amount)
    this.runHighestHit = { amount: settled, source };
  const finalDamage = resolveEnemyHitDamage(this, e, settled, trueDamage);
  dmg = finalDamage.settledDamage;
  trueDamage = finalDamage.trueDamage;
  // v76 反应保护是唯一保留的专用向上取整。目标生命为小数时可剩不足 1。
  // 反应基数由调用方另传，反应/连锁不得使用 lethalCap。
  const protectedHit = opts.lethalCap === true && e.hp > 1 && reachesDamageThreshold(dmg, e.hp);
  if (protectedHit) {
    dmg = Math.ceil(e.hp - 1);
    trueDamage *= dmg / finalDamage.settledDamage;
  }
  // 主伤害和附带的真实伤害分开显示：主数字保持原样式，真实部分用小号 +N 紧跟右侧。
  const mainIsTrue = opts.type === "true" || (trueDamage > 0 && trueDamage >= dmg);
  const mainSpecial = opts.specialHit === true && !mainIsTrue;
  // 先给整击取显示值，再从中分配附伤，不把两笔小数都显示成 1。
  const totalLabel = Math.max(1, Math.round(dmg));
  const trueLabel = mainIsTrue ? 0 : Math.min(totalLabel - 1, Math.round(trueDamage));
  const mainDamageLabel = totalLabel - trueLabel;
  if (!cut && !opts.silent && dmg > 0) {
    const mainText = this.addText(
      e.x,
      e.y - e.r - 2,
      mainDamageLabel,
      // 居合/三段斩优先用专属主色（配对应四层描边，见 draw.ts）
      opts.src === "shadowWeave" ? "#b5fffa" : opts.src === "shadowSwap" ? "#9ebfff" :
      opts.src === "shadowReturn" ? "#93b8ff"
        : opts.src === "shadowSever" ? "#99f7e2" : opts.src === "shadowRush" ? "#dcb3ff" : opts.triHit
        ? "#fff1c4"
        : opts.iaiHit
          ? "#e8ffff"
          : mainIsTrue
            ? TRUE_DAMAGE_COLOR
            : opts.specialHit || crit
              ? "#ffd24a"
              : opts.type === "fire" ||
                  opts.type === "frost" ||
                  opts.type === "lightning"
                ? MAGE_ELEMENTS[opts.type].color
                : "#ffffff",
      crit,
      mainIsTrue,
      false,
      mainSpecial,
      crit,
      opts.iaiHit === true,
      opts.triHit === true,
    );
    // 只缩小折返连击与归位时的残刃飘字。保留 iaiDmg，沿用居合数字的显示设置。
    if (opts.iaiHit && (opts.skillId === PA.warriorStar.skillId ||
        (opts.skillId === PA.warriorAfterblade.skillId && this.iaiStar))) {
      mainText.small = true;
      mainText.life = 0.38;
      mainText.c = "#a7edff";
    }
    if (opts.domainHit) {
      mainText.domainDmg=opts.domainHit;
      mainText.domainTrue=trueLabel;
      mainText.life=opts.domainHit==='collapse'?(crit?.82:.68):opts.domainHit==='slash'?.32:.48;
      mainText.domainMaxLife=mainText.life;
      mainText.s=String(mainDamageLabel);
    }
    if (opts.reactionId) {
      mainText.reactionId = opts.reactionId;
      mainText.life = 0.82;
    }
    if (crit) {
      // 暴击火花：不推进随机数，按敌人 seed 给四向金色/白色短粒子。
      for (let i = 0; i < 4; i++) {
        const a = e.seed + (i * Math.PI) / 2;
        this.parts.push({
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * 70,
          vy: Math.sin(a) * 70,
          life: 0.25,
          c: i % 2 === 0 ? "#ffd24a" : "#ffffff",
        });
      }
    }
    if (opts.iaiHit === true) {
      // M3 居合命中反馈：白蓝爆点 + 短促粒子 + 专属音。连续穿身不逐目标叠加震屏。
      // 全路径扫掠每目标只调一次 hurtEnemy，这里天然去重，不会逐帧重复。
      // 粒子角同样取 e.seed，不推进随机序列。
      for (let i = 0; i < 6; i++) {
        const a = e.seed + (i * Math.PI) / 3;
        const speed = 90 + (i % 3) * 18;
        this.parts.push({
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          life: 0.2,
          c: i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? "#57e6ff" : "#d8f7ff",
        });
      }
      if (this.warriorIaiHitFx.length > 16)
        this.warriorIaiHitFx.splice(0, this.warriorIaiHitFx.length - 16);
      this.warriorIaiHitFx.push({ x: e.x, y: e.y, born: this.time });
      this.audio.beep(1250, 0.06, "square", 0.035, -500);
    }
    if (trueLabel > 0 && !opts.domainHit) {
      const subLabel = `+${trueLabel}`;
      // Press Start 2P 近似等宽：按字号估宽，给主数字和 +N 之间留 3px 空隙。
      const mainCharW = mainIsTrue ? (crit ? 16 : 12) : mainSpecial ? 9 : 8;
      const mainW = Math.max(8, String(mainDamageLabel).length * mainCharW);
      const subW = subLabel.length * 8;
      this.addText(
        mainText.x + mainW / 2 + 3 + subW / 2,
        mainText.y,
        subLabel,
        TRUE_DAMAGE_COLOR,
        false,
        true,
        true,
      );
    }
  }
  // 「贯穿标记」：只有强化弹直接命中才叠层，普通命中不叠。
  // 上限由「深痕」决定；标记常驻，不因换目标清空。
  if (onHit && opts.specialHit && (p.upCounts["贯穿标记"] || 0) > 0) {
    const cap = (p.upCounts["深痕"] || 0) > 0 ? 2 : 1;
    e.markStacks = Math.min(cap, e.markStacks + 1);
    e.markHits = 0;
  }
  const hpBefore = cut ? cut.record(this, e, dmg, source) : applyEnemyHpDamage(e, dmg, protectedHit);
  // v148：吸血按目标实际损失的生命结算，溢出伤害不回血。
  const dealtHpLoss = effectiveEnemyDamage(hpBefore, dmg);
  if (dmg > 0 && opts.kind !== "dot" && e.action?.kind === "tether") interruptEnemyAction(e);
  // 霜牢：受到直接伤害延长 0.4 秒（0.2 秒内最多一次，总时长至多 4.5 秒）。
  // DoT 不是直接伤害，不延长。
  if (onHit && e.hp > 0 && isFrostLocked(e))
    extendFrostLock(e, this.time);
  if (!cut) syncBossPhase(this, e);
  if (opts.kind !== 'dot' && !opts.noFlash) e.flash = 0.08;
  // 裂甲：非引爆命中叠层；第 3 层命中已在上方加伤，这里清空并破甲。
  if (lieJiaOwned) {
    if (lieJiaBurst) {
      e.lieJiaStacks = 0;
      applyDefenseReduction(e, { source: "裂甲", kind: "armorRatio",
        remaining: CD.armorBreakDuration, ratio: CD.armorBreakPct });
      this.addText(
        e.x,
        e.y - e.r - 12,
        "裂甲",
        "#ffb347",
        false,
        false,
        true,
      );
    } else {
      e.lieJiaStacks = lieJiaNext;
    }
  }
  if (!cut) this.recordDamage(source, dmg, dealtHpLoss);
  if (isHit && this.player.lifesteal && !opts.noLifesteal)
    this.player.hp = Math.min(
      this.player.maxhp,
      this.player.hp +
        dealtHpLoss *
          this.player.lifesteal *
          (opts.lifestealMul ?? 1) *
          currentHealingEfficiency(this),
    );
  if ((kx || ky) && !e.noKnock && !e.boss && !isFrostLocked(e)) {
    moveOnGround(e, kx, ky);
  }
  if (!opts.silent && !opts.silentSound) {
    // 保持已有随机数消费顺序。新武器音按一次攻击聚合，避免贯穿与群攻逐只叠响。
    const frequency = 200 + Math.random() * 80;
    const counter = opts.skillId === PA.counterShot.skillId && this.prof === "shooter" && this.shooterWeapon === "charged";
    if (!counter && (!opts.skillId || !GROUPED_ATTACK_SOUNDS.has(opts.skillId)))
      this.audio.beep(frequency, 0.04, "square", 0.025, -80);
  }
  if (e.hp <= 0) {
    // 「裂变」：强化弹击杀时向附近敌人发射碎片；碎片是普通弹，不再触发裂变。
    if (isHit && !opts.noChain && opts.specialHit && this.specialUpgrades.includes("fission")) {
      const targets = this.enemies
        .filter(
          (o) =>
            o !== e &&
            !o.dead &&
            Math.hypot(o.x - e.x, o.y - e.y) <= FISSION_RANGE,
        )
        .slice(0, FISSION_FRAGMENTS);
      for (const target of targets) {
        const a = Math.atan2(target.y - e.y, target.x - e.x);
        this.bullets.push({
          attackProfile: PA.fission,
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * FISSION_SPEED,
          vy: Math.sin(a) * FISSION_SPEED,
          dmg: fissionDamage(dmg),
          pierce: 0,
          falloff: 1,
          life: FISSION_LIFE,
          size: 2,
          jumps: 0,
          hitList: [],
          stats: getPlayerCombatStats(p),
        });
      }
      if (targets.length) {
        for (let j = 0; j < 6; j++) {
          const a = (j / 6) * Math.PI * 2;
          this.parts.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 90,
            vy: Math.sin(a) * 90,
            life: 0.25,
            c: "#ffd24a",
          });
        }
      }
    }
    this.killEnemy(e, opts.fromExplode, opts.iaiHit || shadowHit);
  }
  // §3.5：结算伤害与实际生命损失分开，溢出部分不计入 effectiveHpLoss；
  // 击杀爆炸/掉落等副作用已在上方按原顺序执行，killed 与 lethal 同真
  return {
    ...calc,
    settledDamage: dmg,
    effectiveHpLoss: dealtHpLoss,
    ...(opts.components ? {primaryHpLoss: settled > 0 ? dealtHpLoss * primarySettled / settled : 0} : {}),
    dodged: false,
    shieldUsed: "none",
    lethal: e.hp <= 0 || this.ultimate.frozen(e),
    killed: e.hp <= 0,
    preventedDeath: false,
  };
}

export function killEnemy(this: GameCore, e: Enemy, _fromExplode?: boolean, suppressKillShake = false) {
  if (e.dead) return;
  e.dead = true;
  this.waveBatches?.recordKill(e, this.time);
  // v176 元素使死亡传播：带附着死亡时把最近附着传给附近敌人；只施加状态，不触发反应。
  spreadMageAuraOnDeath(this, e);
  this.kills++;
  if (e.katanaReward) grantKatanaXp(this, e.katanaReward);
  if (e.boss) {
    this.runBossKills++;
    clearBossTransient(this);
  } else if (e.elite) this.runEliteKills++;
  // Issue #82 图鉴：只登记类型与数量，不参与任何战斗计算。
  // 写普通字段 killLog（不依赖 CodexSystem），波末 / 局末由图鉴消费后清空。
  // 重构本函数时必须保留：删除后图鉴的敌人击杀数会静默归零（tests/codex.test.ts 会红）。
  const codexKey = e.boss ? "boss_three" : enemyCodexKey(e.type, e.elite);
  this.killLog[codexKey] = (this.killLog[codexKey] ?? 0) + 1;
  // 掉落 (自爆虫自毁不掉落)
  if (!e.noDrop) {
    if (e.boss) {
      this.gems.push({ x: e.x, y: e.y, vx: 0, vy: 0, v: e.xp, e: true });
      for (let i = 0; i < BOSS.reward.chests; i++)
        this.boxes.push({ x: clamp(e.x + (i === 0 ? -12 : 12), 24, WORLD.w - 24), y: e.y, kind: "chest" });
      for (let i = 0; i < BOSS.reward.potions; i++) this.potions.push({ x: e.x, y: e.y + 10 });
      if (!suppressKillShake) this.shake = Math.max(this.shake, 3);
    } else if (e.elite) {
      // S2 修订（用户反馈）：天赋**不再由精英死亡触发**。
      // 原实现是「打死节点精英才给」，等于把奖励放在苦战之后——玩家打精英时
      // 没有任何新能力，观感就是「刮痧」。现在改到 WaveSystem.enterRest：
      // 精英波的前一波结束时就发，让玩家带着新天赋去打精英。
      // 精英本身仍照常掉宝箱（下面的经验/掉落逻辑不变）。
      // #17：精英经验随波次成长，避免后期相对升级阈值贬值
      const eliteXp = Math.round(
        (25 + (this.waveN - 1) * ELITE_XP_STEP) * (e.xpMul ?? 1),
      );
      this.gems.push({ x: e.x, y: e.y, vx: 0, vy: 0, v: eliteXp, e: true });
      this.potions.push({ x: e.x + 8, y: e.y });
      if (!suppressKillShake) this.shake = Math.min(this.shake + 5, 8);
      // 精英宝箱：2026-10-30 用户裁定改回概率掉落（50%），不再必掉。
      // 用确定性 pseudo-random，避免像 Math.random 那样推进 parity 随机序列。
      if (hash01(e.seed, this.waveN + 0.5) < ELITE_BOX_DROP_RATE)
        this.boxes.push({ x: e.x - 8, y: e.y, kind: "chest" });
    } else {
      // 保持后续掉落与散布使用的随机序列。
      Math.random();
      const v = e.xp * (e.xpMul ?? 1);
      this.gems.push({
        x: e.x,
        y: e.y,
        vx: (Math.random() - 0.5) * 30,
        vy: (Math.random() - 0.5) * 30,
        v,
      });
      if (Math.random() < 0.02)
        this.potions.push({ x: e.x, y: e.y });
      // #15：普通怪按确定性伪随机掉宝箱，每波上限 BOX_DROP_CAP。
      // 这里必须用 hash01 而不是 Math.random —— 后者会推进随机序列，
      // 让 parity 的确定性模拟在后续所有随机点分叉。
      if (
        this.boxDropsThisWave < BOX_DROP_CAP &&
        hash01(e.seed, this.waveN) < BOX_DROP_RATE
      ) {
        this.boxDropsThisWave++;
        this.boxes.push({ x: e.x, y: e.y, kind: "token" });
      }
    }
  }
  // 精英「分裂」词缀：死亡裂成两只非精英小一号本体，不产生额外掉落。
  if (e.elite && e.affix === "split") {
    emitEnemyVisual(this, e, "split", e, e.r * 2);
    for (let i = 0; i < 2 && this.enemies.length < 160; i++) {
      this.spawnEnemy(ETYPES[e.type]?.baseType ?? e.type);
      const child = this.enemies[this.enemies.length - 1];
      if (!child || child.elite) continue;
      child.maxhp = Math.max(1, Math.round(e.maxhp * 0.25));
      child.hp = child.maxhp;
      child.dmg = Math.max(1, Math.round(e.dmg * 0.45));
      child.speed = e.speed * 1.1;
      child.x = clamp(e.x + (i === 0 ? -14 : 14), 20, WORLD.w - 20);
      child.y = clamp(e.y + (i === 0 ? -8 : 8), 20, WORLD.h - 20);
      child.noDrop = true;
      child.xp = 0;
    }
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      this.parts.push({
        x: e.x,
        y: e.y,
        vx: Math.cos(a) * 100,
        vy: Math.sin(a) * 100,
        life: 0.4,
        c: "#ff8a2b",
      });
    }
  }
  // 裂胶史莱姆：先分裂再结算击杀爆炸，让范围伤害有机会连子体一起清掉。
  // 子体不占波次配额、不再分裂、不掉落，同屏数量仍受 160 上限约束。
  if (e.type === "splitter") {
    emitEnemyVisual(this, e, "split", e, 18);
    for (let i = 0; i < 2 && this.enemies.length < 160; i++) {
      this.spawnEnemy("splitling");
      const child = this.enemies[this.enemies.length - 1];
      if (!child || child.type !== "splitling") continue;
      child.x = clamp(e.x + (i === 0 ? -6 : 6), 20, WORLD.w - 20);
      child.y = clamp(e.y + (i === 0 ? -3 : 3), 20, WORLD.h - 20);
      child.maxhp = Math.max(1, Math.round(e.maxhp * 0.45));
      child.hp = child.maxhp;
      child.dmg = Math.max(1, Math.round(e.dmg * 0.5));
      child.speed = e.speed * 1.15;
      child.r = 3;
      child.xp = 0;
      child.noDrop = true;
    }
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      this.parts.push({
        x: e.x,
        y: e.y,
        vx: Math.cos(a) * 70,
        vy: Math.sin(a) * 70,
        life: 0.35,
        c: "#9dff9d",
      });
    }
  }
  for (let i = 0; i < (e.elite ? 20 : 7); i++) {
    this.parts.push({
      x: e.x,
      y: e.y,
      vx: (Math.random() - 0.5) * 90,
      vy: (Math.random() - 0.5) * 90,
      life: 0.4 + Math.random() * 0.3,
      c: e.elite ? "#ffe14a" : "#4dd44d",
    });
  }
  this.audio.beep(
    e.elite ? 120 : 160,
    e.elite ? 0.3 : 0.08,
    "sawtooth",
    0.04,
    -100,
  );
}

export function addText(
  this: GameCore,
  x: number,
  y: number,
  s: string | number,
  c: string,
  big = false,
  trueDmg = false,
  small = false,
  specialDmg = false,
  critDmg = false,
  iaiDmg = false,
  triDmg = false,
) {
  // 同位置叠字是玩家实机反馈的问题（伤害数字与机制标签互相盖住，两个都看不清）。
  // 生成时就按当前飘字错开：同一列（x 差 <18px）每撞到一条，新字上移 9px（最多 4 层）。
  // 只读现有飘字位置，不消耗随机数、不改变任何战斗数值；飘字本来就在上浮，
  // 因此错位在视觉上是一条「字往上排」的队列。
  let ny = y;
  if (!small) {
    for (let i = 0; i < 4; i++) {
      const clash = this.texts.some(
        (t) => !t.progressNotice && Math.abs(t.x - x) < 18 && Math.abs(t.y - ny) < 8,
      );
      if (!clash) break;
      ny -= 9;
    }
  }
  const text = {
    x,
    y: ny,
    s: String(s),
    c,
    life: 0.7,
    vy: -22,
    big: !!big,
    ...(trueDmg ? { trueDmg: true } : {}),
    ...(specialDmg ? { specialDmg: true } : {}),
    ...(critDmg ? { critDmg: true } : {}),
    ...(iaiDmg ? { iaiDmg: true } : {}),
    ...(triDmg ? { triDmg: true } : {}),
    ...(small ? { small: true } : {}),
  };
  this.texts.push(text);
  return this.texts[this.texts.length - 1];
}

export function damagePlayer(
  this: GameCore,
  dmg: number,
  opts: PlayerHitOptions = {},
): DamageResult {
  if (this.mirrorActive) return blockedHit(dmg, { dodged: true, shieldUsed: "none" });
  if (opts.cause === "contact" && opts.src) emitEnemyVisual(this, opts.src, "contact", this.player, opts.src.r + 5);
  const p = this.player;
  if (
    this.prof === "shooter" && this.shooterWeapon === "laser" &&
    this.laser.phase === "recharge" && p.upCounts["冷凝护甲"]
  ) dmg = laserIncomingDamage(dmg);
  if (this.prof === "shooter" && this.shooterWeapon === "missile" && opts.kind !== "dot" &&
    this.missile.reload > 0 && this.time < this.missile.armorUntil && p.upCounts["应急装甲"])
    dmg = missileIncomingDamage(dmg);
  const rawDmg = dmg;
  // 大剑仅坠落段离地免伤；0.24 秒起手仍按正常规则受击。
  if (this.warriorLeapState?.phase === "fall")
    return blockedHit(dmg, { dodged: true, shieldUsed: "none" });
  // 开发者无敌（仅 DEV）：作弊面板的开关，生产构建下 `import.meta.env.DEV`
  // 恒为 false，整段被 tree-shake，玩家侧没有任何影响。
  if (import.meta.env.DEV && this.devInvincible)
    return blockedHit(dmg, { dodged: true, shieldUsed: "none" });
  // S3 法师「镜像」虚影：虚影期间不可受击。
  // 放在最前面——虚影是「完全躲开」而不是「减伤」。
  if (this.magePhaseT > 0) {
    this.addText(p.x, p.y - 10, "虚影", "#c07bff");
    return blockedHit(dmg, { dodged: true, shieldUsed: "none" });
  }
  // v128 三段斩第三段跃击：起手渐隐与落地 0.8s 完全无敌，
  // 覆盖接触、弹幕、自爆和精英新星等所有伤害入口。
  if (this.warriorLeapInvulnT > 0 || this.warriorLeapState?.triStage3) {
    return blockedHit(dmg, { dodged: true, shieldUsed: "none" });
  }
  // 居合和换影回身独占移动的固定步均免伤，含抵达那一步。留守影子不保护玩家。
  if (this.inKatanaMotion) {
    return blockedHit(dmg, { dodged: true, shieldUsed: "none" });
  }
  // 闪避本能: 完全无效化
  if (p.dodge > 0 && Math.random() < p.dodge) {
    this.addText(p.x, p.y - 10, "闪避!", "#4dff88");
    this.audio.beep(700, 0.06, "sine", 0.04, 200);
    // S2 射手「生存」槽：四种卡的窗口都在闪避成功这一刻开。
    // 这里只写窗口，不写属性——消费点在 hurtEnemy（必暴/增伤）与 PlayerSystem（移速）。
    if ((p.upCounts["冷读"] || 0) > 0) this.dodgeNextCrit = true;
    if ((p.upCounts["滞空"] || 0) > 0) {
      // 0.5 秒无敌走受击无敌计时（与受击后的无敌同一套语义）
      p.hurtCd = Math.max(p.hurtCd, 0.5);
      this.dodgeBoostT = 0.5;
    }
    // 冷读/滞空都装填下一发强化弹；余韵只是放大这一发。
    if ((p.upCounts["冷读"] || 0) > 0 || (p.upCounts["滞空"] || 0) > 0)
      this.specialLoaded = true;
    if ((p.upCounts["余韵"] || 0) > 0) this.dodgeNextDmg = CD.dodgeNextHit;
    if ((p.upCounts["赌命"] || 0) > 0)
      this.dodgeProcT = p.hp <= p.maxhp * 0.3 ? 4 : 2;
    return blockedHit(dmg, { dodged: true, shieldUsed: "none" });
  }
  // S2「赌命」的代价：窗口内所有命中必暴，但受到的伤害 +25%
  if (this.dodgeProcT > 0 && (p.upCounts["赌命"] || 0) > 0) dmg = gambleIncomingDamage(dmg);
  if (p.shield > 0) {
    // 重壁：20% 概率受击不消耗护盾层，视作免伤。
    if (
      (p.upCounts["重壁"] || 0) > 0 &&
      Math.random() < WARRIOR_BALANCE.shieldChain.guardChance
    ) {
      p.hurtCd = 0.5;
      this.audio.beep(1040, 0.1, "sine", 0.05, 120);
      return blockedHit(dmg, { dodged: false, shieldUsed: "normal" });
    }
    p.shield--;
    p.shieldCd = shieldRebuildSeconds(p.upCounts);
    p.hurtCd = 0.5;
    // 碎盾反震：破盾时对 80px 内敌人造成 250% 近战伤害 + 1s 眩晕。
    if ((p.upCounts["碎盾反震"] || 0) > 0) {
      const targets = this.enemies.filter(
        (o) => !o.dead && Math.hypot(o.x - p.x, o.y - p.y) < 80,
      );
      const shockDmg = shieldShockDamage(
        p,
        WARRIOR_BALANCE.shieldChain.shockDmgMul,
      );
      for (const o of targets) {
        this.hurtEnemy(o, shockDmg, 0, 0, {
          noCrit: true,
          src: "shock",
          ...PA.shock,
        });
        if (!o.boss) o.stunT = Math.max(
          o.stunT ?? 0,
          WARRIOR_BALANCE.shieldChain.shockStunT,
        );
      }
      if (targets.length) this.addText(p.x, p.y - 16, "反震!", "#ffd24a");
    }
    this.addText(p.x, p.y - 10, "护盾抵挡!", "#57e6ff");
    this.audio.beep(980, 0.12, "sine", 0.06, -200);
    return blockedHit(dmg, { dodged: false, shieldUsed: "normal" });
  }
  // 引风护体：太刀 Lv.5 按值吸收的限时护盾。先吸收再进入伤害计算；
  // 与层数护盾、法师/领域值盾各自独立，破盾后剩余伤害继续向下结算。
  if (this.katanaWindShield > 0) {
    const absorbed = Math.min(this.katanaWindShield, dmg);
    this.katanaWindShield -= absorbed;
    dmg -= absorbed;
    this.addText(p.x, p.y - 10, String(Math.round(absorbed)), "#a9f7e8");
    if (this.katanaWindShield <= 1e-6) {
      this.katanaWindShield = 0;
      this.katanaWindShieldT = 0;
    }
    if (dmg <= 0) {
      return blockedHit(rawDmg, { dodged: false, shieldUsed: "temporary" });
    }
  }
  // S3 法师「循环」轴的值型限时护盾：**按值吸收**，与上面的层数制护盾
  // （挡整伤）是两套模型。护盾归零后仍继续结算剩余伤害。
  if (this.mageShield > 0) {
    const absorbed = Math.min(this.mageShield, dmg);
    this.mageShield -= absorbed;
    dmg -= absorbed;
    // 只显示被护盾抵消的数值（青色），不再带「护盾」字样——
    // 玩家要的是「这一下被挡了多少」，前缀是噪音。
    this.addText(p.x, p.y - 10, String(Math.round(absorbed)), "#57e6ff");
    if (dmg <= 0)
      return blockedHit(rawDmg, { dodged: false, shieldUsed: "temporary" });
  }
  if (this.prof==='mage' && this.mageWeapon==='domain' && this.domain.shield>0) {
    const absorbed=Math.min(this.domain.shield,dmg);
    this.domain.shield-=absorbed;dmg-=absorbed;
    this.audio.domainSound(this.domain.shield>0?'shield-hit':'shield-break');
    this.addText(p.x,p.y-10,Math.round(absorbed),'#a98cff');
    if (dmg<=0) return blockedHit(rawDmg,{dodged:false,shieldUsed:'temporary'});
  }
  // S3 法师：受击打断抬手段（前摇）。收束段不可打断。
  this.interruptMageCast();
  // S3 法师「脱离」槽：相位与镜像都规避触发本次伤害；施法已在上一行被打断。
  if (this.triggerPhaseEscape())
    return blockedHit(rawDmg, { dodged: true, shieldUsed: "none" });
  if (this.triggerMirrorDecoy())
    return blockedHit(rawDmg, { dodged: true, shieldUsed: "none" });
  // §3.4 步骤 4：玩家受击固定 preserve-float（§3.3 浮点扣血，UI 取整仅显示）；
  // tough 经通用减伤乘区生效，S2 其余乘区全为 1。
  // 攻击者上下文优先用发射时快照（弹丸），其次接触敌人（opts.src）
  const calc = calculateDamage(DAMAGE_TYPES, {
    rawAmount: dmg,
    type: opts.type ?? "physical",
    form: opts.form ?? "other",
    origin: opts.src ? "contact" : "enemy",
    skillId: opts.skillId,
    kind: opts.kind ?? "hit",
    precision: "preserve-float",
    isCritical: false,
    attackerStats: opts.attackerStats ?? getEnemyCombatStats(opts.src),
    defenderStats: getPlayerCombatStats(p),
  });
  dmg = calc.settledDamage;
  const hpBefore = p.hp;
  p.hurtCd = 0.6;
  // 盾、闪避和减伤之后才判定。保留原致死标志，统计只记实际损失。
  const lethal = hpBefore - dmg <= 0;
  const mirror = WARRIOR_BALANCE.mirror;
  const triggered = isKatanaRun(this) && !this.katanaMirrorUsed && this.wavePhase === "fight" &&
    katanaLevel(this.katanaXp) >= mirror.level && hpBefore > 0 && dmg > 0 &&
    hpBefore - dmg < p.maxhp * mirror.threshold && (hpBefore >= p.maxhp * mirror.threshold || lethal);
  if (triggered) {
    this.katanaMirrorUsed = true;
    this.katanaMirror = { x: p.x, y: p.y, until: this.time + mirror.duration };
    this.enemySlowT = this.bossSlowT = this.webs.slowT = 0;
    this.playerKnockT = this.playerKnockVx = this.playerKnockVy = 0;
    this.warriorIaiStacks = WARRIOR_BALANCE.iai.overflowCap;
    this.warriorIaiDist = 0;
    this.katanaIaiOverchargeAt = this.time;
    if (lethal) dmg = Math.max(0, hpBefore - 1);
    this.addText(p.x, p.y - 30, "明镜止水", "#8fffff", true);
  }
  p.hp -= dmg;
  if (triggered && lethal) p.hp = 1;
  if (this.prof==='mage' && this.mageWeapon==='domain') this.domain.hurtUntil=this.time+.25;
  // 死亡总结：只记录实际掉血；护盾/闪避/无敌在上方已提前返回。
  const cause: DamageCause =
    opts.cause ?? (opts.melee ? "contact" : "unknown");
  const source = opts.src ?? opts.firedBy;
  const hitEvent: DamageTakenEvent = {
    t: this.time,
    wave: this.waveN,
    skillId: opts.skillId,
    ...(opts.viaSummon ? { viaSummon: true } : {}),
    amount: dmg,
    hpBefore,
    cause,
    sourceType: source?.type,
    sourceElite: source?.elite === true,
    type: opts.type ?? "physical",
    form: opts.form ?? "other",
  };
  this.runDamageTaken += dmg;
  this.runDamageTakenByCause[cause] += dmg;
  this.runRecentHits.push(hitEvent);
  if (this.runRecentHits.length > RECENT_HIT_LIMIT) this.runRecentHits.shift();
  // 血偿：实际掉血后叠层并刷新 3 秒窗口。
  if (
    this.prof === "warrior" &&
    this.warriorStyle === "greatsword" &&
    (p.upCounts["血偿"] || 0) > 0
  ) {
    this.warriorBloodDebtStacks = Math.min(
      WARRIOR_BALANCE.counterChain.bloodDebtMaxStacks,
      this.warriorBloodDebtStacks + 1,
    );
    this.warriorBloodDebtT = WARRIOR_BALANCE.counterChain.bloodDebtT;
  }
  const applied = (killed: boolean, preventedDeath = false): DamageResult => ({
    ...calc,
    effectiveHpLoss: Math.min(hpBefore, dmg),
    dodged: false,
    shieldUsed: "none",
    lethal,
    killed,
    preventedDeath,
  });
  const thornsDmg = thornsDamage(p);
  if (opts.melee && thornsDmg && opts.src) {
    const dx = p.x - opts.src.x,
      dy = p.y - opts.src.y,
      kd = Math.hypot(dx, dy) || 1;
    this.hurtEnemy(
      opts.src,
      thornsDmg,
      (-dx / kd) * KNOCK.thorns,
      (-dy / kd) * KNOCK.thorns,
      {
        noCrit: true,
        src: "thorns",
        ...PA.thorns,
      },
    );
  }
  this.hurtFlash = 0.35;
  this.shake = Math.min(this.shake + 3, 6);
  this.addText(p.x, p.y - 10, "-" + Math.round(dmg), "#ff5b5b").playerHealth = true;
  this.audio.beep(110, 0.15, "sawtooth", 0.08, -40);
  if (triggered && lethal) return applied(false, true);
  if (p.hp <= 0) {
    // 不屈战魂：每波一次，免除致命伤害并回到 20% 最大生命。
    if (p.nd && !p.ndUsed) {
      p.ndUsed = true;
      p.hp = Math.max(1, Math.round(p.maxhp * 0.2));
      this.addText(p.x, p.y - 16, "不屈战魂!!", "#ffd24a", true);
      this.audio.beep(1046, 0.3, "square", 0.08, 200);
      return applied(false, true);
    }
    this.gameOver();
    return applied(true);
  }
  return applied(false);
}

/**
 * §3.3/§5 灼烧与焦土共用的火系 DoT 结算：无副作用触发链——不取整、不保底、
 * 不暴击、不触发吸血/飘字/连锁/击退，记账到 dmgBy.burn；死亡判定由调用侧
 * 按原顺序执行（PR #2 三审：lethal 表示已达阈值，killed 恒为 false）。
 * 攻击方快照每帧读取当前玩家（与 DPS 的动态口径一致，见任务书 DoT 政策）。
 */
function applyFireDot(
  core: GameCore,
  e: Enemy,
  dps: number,
  dt: number,
  profile: Readonly<AttackProfile>,
): DamageResult {
  return applyEnemyDotDamage(core, e, dps * dt, {
    ...profile, src: "burn",
  });
}

/** 保留供历史伤害契约检查使用，现役战斗不再调度旧灼烧。 */
export function applyBurnDot(
  this: GameCore,
  e: Enemy,
  dt: number,
): DamageResult {
  return applyFireDot(this, e, e.burnDps, dt, PA.burn);
}

/** 强化弹导弹燃烧区使用落地时记录的 DPS，逐帧结算火抗与增伤。 */
export function applyBurnGroundDot(
  this: GameCore,
  e: Enemy,
  dps: number,
  dt: number,
): DamageResult {
  return applyFireDot(this, e, dps, dt, PA.ground);
}
