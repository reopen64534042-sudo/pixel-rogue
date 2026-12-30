import { StaggerAction } from "./Stagger";
import { iaiFlashProgress, iaiFoldClock, iaiRushProgress } from "./IaiMotion";
import { applyDirectHealing } from "./Healing";
import { katanaIaiCap, katanaLevel, katanaMoveStep } from "../data/katanaGrowth";
import {
  WARRIOR_BALANCE as WB,
  dashRechargeSeconds,
} from "../data/warriorBalance";
import { leaveKatanaShadow } from "./KatanaShadow";
import { isKatanaRun, hasKatanaShadow, hasKatanaTechnique, SHADOW_CORE } from "../data/katanaRework";
import { WORLD, clamp, DASH_SPEED } from "../data/constants";
import { FIXED_STEP } from "./FixedClock";
import { compensateBossControl, canHitEnemy, canTargetEnemy } from "./EnemyDamageApplication";
import { KNOCK, KNOCK_DAMP } from "../data/knockback";
import { bossInvulnerable } from "./BossSystem";
import { isFrostLocked } from "./ElementMath";
import { canReleaseIai, spendTriCharge } from "./CombatInput";
import type { GameCore } from "./GameCore";
import type {
  DamageComponent, Enemy, IaiAfterblade, IaiEventRecord, IaiFlashResult, IaiStar, Point,
  WarriorAttackSnapshot, WarriorIaiRushState,
} from "./types";
import type { MeleeSwingOptions } from "./MeleeSystem";
import { PLAYER_ATTACK_PROFILES as PA } from "../data/attackProfiles";
import { applyDefenseReduction, getPlayerCombatStats } from "./CombatStats";
import { pointSegmentDistance, iaiDamageRatio, warriorFlurryDamage, warriorWaveDamage, warriorWaveHitDamage, warriorLeapDamage,
  warriorTriDamage, warriorAfterbladeDamage, warriorFlashDamage, warriorStarDamage, warriorResolvedDamage, warriorEchoDamage,
  warriorGaleDamage, warriorSpinDamage, warriorBladeEdgeDamage, isWarriorBladeEdgeOuter } from "./DamageMath";

export function captureWarriorAttack(core: GameCore): WarriorAttackSnapshot {
  return {
    attackerStats: getPlayerCombatStats(core.player),
    gambleAtLaunch: core.dodgeProcT > 0,
    warriorAtLaunch: {
      bloodDebtStacks: core.warriorBloodDebtStacks,
      ruiShi: core.warriorStyle === "katana" && core.warriorLianShanT > 0,
      lieJia: !!core.player.upCounts["裂甲"],
    },
  };
}

interface WarriorSwingSnapshot {
  stagger: StaggerAction;
  snapshot: WarriorAttackSnapshot;
  bladeLevel: number;
  angle: number;
  spread: number;
  radius: number;
  dmg: number;
  knock: number;
  heavy: boolean;
  resolveReady: boolean;
}

type WarriorLeapAttack = { kind: "leap"; impact: MeleeSwingOptions };

/** One locked destination and attack snapshot for windup -> fall -> impact. */
export type WarriorLeapState = WarriorLeapAttack & {
  phase: "windup" | "fall";
  elapsed: number;
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  radius: number;
  /** 三段斩第三段：落地附带眩晕、推进循环并开启 0.8s 无敌。 */
  triStage3?: boolean;
};

function beginWarriorLeap(
  core: GameCore,
  target: Point,
  attack: WarriorLeapAttack,
  triStage3 = false,
) {
  core.warriorLeapState = {
    ...attack,
    ...(triStage3 ? { triStage3: true } : {}),
    phase: "windup",
    elapsed: 0,
    fromX: core.player.x,
    fromY: core.player.y,
    x: clamp(target.x, 24, WORLD.w - 24),
    y: clamp(target.y, 24, WORLD.h - 24),
    radius: attack.impact.radius,
  };
}

/** Advance before player movement/camera; damage is settled by warrior combat. */
export function updateWarriorLeapMotion(this: GameCore, dt: number) {
  const leap = this.warriorLeapState;
  if (!leap) return;
  const total = WB.leapWindup + WB.leapFall;
  leap.elapsed = Math.min(total, leap.elapsed + dt);
  if (leap.elapsed < WB.leapWindup) return;
  leap.phase = "fall";
  const progress = Math.min(1, (leap.elapsed - WB.leapWindup) / WB.leapFall);
  const travel = 1 - (1 - progress) ** 2;
  this.player.x = leap.fromX + (leap.x - leap.fromX) * travel;
  this.player.y = leap.fromY + (leap.y - leap.fromY) * travel;
}

function landWarriorLeap(core: GameCore, leap: WarriorLeapState) {
  core.player.x = leap.x;
  core.player.y = leap.y;
  // Clear before settling damage: impact is grounded and cannot resolve twice.
  core.warriorLeapState = null;
  // 普通跃击替代冲刺，先按落地前的敌人位置结算穿越，再处理坠击击退。
  if (!leap.triStage3) core.warriorLianShanDash(leap.fromX, leap.fromY);
  const hits = core.meleeSwing(leap.impact);
  if (leap.triStage3) {
    for (const e of hits) {
      if (e.boss) compensateBossControl(core, e);
      else e.stunT = Math.max(e.stunT ?? 0, WB.triDash.stunT);
    }
    advanceWarriorTriDash.call(core);
    core.warriorLeapInvulnT = WB.triDash.leapInvulnT;
  }
  if ((core.player.upCounts["强袭"] || 0) > 0)
    core.warriorLeapHasteT = WB.leapHasteWindow;
  const style = WB.styles.greatsword;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    core.parts.push({
      x: leap.x, y: leap.y,
      vx: Math.cos(a) * 80, vy: Math.sin(a) * 80,
      life: 0.25, c: style.particle,
    });
  }
  core.audio.beep(220, 0.12, "square", 0.05, -120);
}

/**
 * 「居合」链（太刀专属）：势能槽由行势（移动/冲刺距离）与斩势
 * （普通挥砍命中）共同填充，满层后按「居合」键主动释放。
 *
 * 势只增不减——攒到上限后停在满层，等玩家按键释放居合斩并整槽清零。
 * 为什么行势不做「挥砍时倾泻」：实测两次挥砍之间只能移动 27px（2.5 刀/秒 ×
 * 68px/s × 0.4s），而一层需要 50–90px，那样势会永远停在 0–1 层、上限完全失去意义。
 */
export function iaiOwned(core: GameCore): boolean {
  return isKatanaRun(core);
}

export function warriorIaiCap(core: GameCore): number {
  if (!iaiOwned(core)) return 0;
  return katanaIaiCap(core.katanaXp);
}

export function warriorIaiStep(core: GameCore): number {
  const level = katanaLevel(core.katanaXp);
  return katanaMoveStep(level);
}

/**
 * 势能统一累积入口（行势与斩势共用同一个槽，地位平等）。
 * 满层后清空余量，避免释放后立刻又攒出零头。
 */
export function warriorIaiGainDistance(core: GameCore, px: number, source: "movement" | "refund" = "movement"): void {
  const cap = warriorIaiCap(core);
  if (cap <= 0 || core.warriorIaiStacks >= cap) return;
  const before = core.warriorIaiStacks;
  const step = warriorIaiStep(core);
  const boosted = source === "movement" && core.katanaClarityT > 0 && core.combatActive;
  core.warriorIaiDist += px * (boosted ? WB.clarity.gainMul : 1);
  while (core.warriorIaiDist >= step && core.warriorIaiStacks < cap) {
    core.warriorIaiDist -= step;
    core.warriorIaiStacks++;
  }
  if (core.warriorIaiStacks >= WB.iai.cap && core.warriorIaiStacks > before) {
    core.katanaIaiOverchargeAt = core.time;
  }
  if (core.warriorIaiStacks >= cap) core.warriorIaiDist = 0;
}

/** 斩势：太刀普通挥砍命中（至少 1 敌）积势；换算成 step px 走统一累积。 */
export function warriorIaiGainHit(core: GameCore): void {
  if (!iaiOwned(core)) return;
  warriorIaiGainDistance(core, warriorIaiStep(core) * WB.iai.hitGain);
}

/** 破围：以玩家为圆心、攻击距离+e.r 内同时有 ≥3 敌（不看朝向，不是身体接触）。 */
function warriorBreakoutActive(core: GameCore): boolean {
  const p = core.player;
  if ((p.upCounts["破围"] || 0) === 0) return false;
  let nearby = 0;
  for (const e of core.enemies) {
    if (!canHitEnemy(core, e)) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) <= p.attackRange + e.r) nearby++;
  }
  return nearby >= WB.breakoutCount;
}

/** 首段松向时自动瞄准；一闪只读取真实方向输入。 */
function iaiReleaseDirection(core: GameCore, autoAim = true): { dx: number; dy: number } {
  const mx = core.directionX, my = core.directionY;
  if (mx || my || !autoAim) return { dx: mx, dy: my };
  const p = core.player;
  let nearest = Infinity;
  let target: Enemy | undefined;
  for (const e of core.enemies) {
    if (!canTargetEnemy(core, e)) continue;
    const distance = Math.hypot(e.x - p.x, e.y - p.y);
    // 正重叠时任意方向都能命中，继续找下一个能提供方向的目标。
    if (distance < 1e-6 || distance >= nearest ||
        distance > WB.iai.rushDist + WB.iai.pathHalfWidth + e.r) continue;
    nearest = distance;
    target = e;
  }
  if (target) return { dx: target.x - p.x, dy: target.y - p.y };
  return p.dx || p.dy ? { dx: p.dx, dy: p.dy } : { dx: 1, dy: 0 };
}

/**
 * 武器技主动释放居合，普通冲刺独立。
 *
 * - 势未满、非战斗态、跃击中、普通冲刺中或已在居合冲刺中时直接拒绝；
 * - 释放成功立即消耗全部势能，方向在此时锁定（移动输入优先的八向，
 *   无输入瞄准最近可命中敌人，无目标沿用朝向，向量归一化），中途不转向；
 * - 攻击快照在释放时固化（伤害/击退/实际势层数），
 *   全路径扫掠在 updateWarriorIaiRush 逐固定步结算，仍走
 *   PA.warriorIai → hurtEnemy 管线，每目标每次居合只结算一次；
 * - 每次释放建立唯一事件记录（起点/方向/层数），冲刺中逐段填命中、
 *   结束回填终点后写入 warriorIaiEvents，供五大流派读取。
 */
export function warriorIaiRelease(this: GameCore): boolean {
  if (!canReleaseIai(this)) return false;
  const p = this.player;
  const raw = iaiReleaseDirection(this);
  const len = Math.hypot(raw.dx, raw.dy) || 1;
  const dx = raw.dx / len;
  const dy = raw.dy / len;
  const angle = Math.atan2(dy, dx);

  // 释放即消耗：势能整槽清零（含移动余量），追加/流派不得再消费。
  const stacks = this.warriorIaiStacks;
  const level = katanaLevel(this.katanaXp);
  const extreme = level >= WB.extreme.level && stacks === WB.iai.overflowCap;
  this.warriorIaiStacks = 0;
  this.warriorIaiDist = 0;
  this.katanaIaiOverchargeAt = -Infinity;
  // 释放后锁定方向：角色朝向同步为本次冲刺方向，冲刺中不再被移动输入改写。
  p.dx = dx;
  p.dy = dy;

  // 攻击快照：伤害/击退/流派状态在释放时固化，冲刺过程中不再读取变动状态。
  const style = WB.styles.katana;
  const breakout = warriorBreakoutActive(this);
  const dmg = warriorResolvedDamage(warriorSwingDamage(this), false, breakout)
    * iaiDamageRatio(stacks, extreme);
  const knock =
    style.knock *
    (breakout ? WB.breakoutKnockMul : 1) *
    WB.iai.spinKnockMul;

  const record: IaiEventRecord = {
    id: ++this.warriorIaiEventSeq,
    x: p.x,
    y: p.y,
    endX: p.x,
    endY: p.y,
    angle,
    dx,
    dy,
    stacks,
    t: this.time,
    hits: [],
    styles: [],
    flashes: [],
    refund: 0,
    followUps: 0,
  };
  const stagger = StaggerAction.iai(stacks);
  if (hasKatanaTechnique(this, SHADOW_CORE)) leaveKatanaShadow(this, record, dmg, stagger);
  // 生效后独占位移，清除先前受击留下的推力，避免与锁定路径叠加。
  this.playerKnockT = this.playerKnockVx = this.playerKnockVy = 0;
  this.warriorIaiRush = {
    stagger,
    snapshot: captureWarriorAttack(this),
    extreme,
    hasteReady: level >= WB.iai.hasteLevel,
    countsForClarity: level >= WB.clarity.level && this.katanaClarityT <= 0,
    dx,
    dy,
    angle,
    fromX: p.x,
    fromY: p.y,
    bladePath: hasKatanaTechnique(this, "居合·残刃") ? [] : undefined,
    traveled: 0,
    t: 0,
    dmg,
    knock: knock * KNOCK_DAMP,
    record,
  };
  return true;
}

/**
 * M1/M2 居合真实冲刺推进：由 updatePlayer 在跃击推进之后调用。
 * 位移归本状态独占；每步做世界边界 clamp（贴墙即停，不越界、不虚增距离）；
 * 每个固定步对「上一位置 → 新位置」的真实线段做连续扫掠命中（每目标一次），
 * 到达终点/时长结束 → 收尾（回填终点、事件入列）。
 */
export function updateWarriorIaiRush(this: GameCore, dt: number) {
  if (this.iaiAfterblades.length) updateAfterblades(this, dt);
  if (this.iaiStar && advanceStar(this, dt)) return;
  const rush = this.warriorIaiRush;
  if (!rush) return;
  if (rush.flash) {
    advanceFlash(this, rush, dt);
    return;
  }
  const before = iaiRushProgress(rush.t);
  rush.t += dt;
  const p = this.player;
  const step = (iaiRushProgress(rush.t) - before) * WB.iai.rushDist;
  const prevX = p.x;
  const prevY = p.y;
  const cx = clamp(prevX + rush.dx * step, 24, WORLD.w - 24);
  const cy = clamp(prevY + rush.dy * step, 24, WORLD.h - 24);
  rush.traveled += Math.hypot(cx - prevX, cy - prevY);
  p.x = cx;
  p.y = cy;
  traceBladeStep(rush, prevX, prevY, cx, cy);
  sweepWarriorIaiPath(this, rush, prevX, prevY, cx, cy);
  if (
    rush.t >= WB.iai.rushDuration ||
    rush.traveled >= WB.iai.rushDist - 1e-6
  )
    settleWarriorIaiRush(this, rush);
}

/** 全路径扫掠：线段与敌人中心的距离 ≤ 半宽+敌人半径 即命中；私有命中集去重。 */
function sweepWarriorIaiPath(
  core: GameCore,
  rush: WarriorIaiRushState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
) {
  for (const e of core.enemies.slice()) {
    if (!canTargetEnemy(core, e)) continue;
    if (rush.record.hits.some((h) => h.enemy === e)) continue;
    if (
      pointSegmentDistance(e.x, e.y, x1, y1, x2, y2) >
      WB.iai.pathHalfWidth + e.r
    )
      continue;
    if (rush.knock && !e.boss && !e.noKnock) {
      e.kx = rush.dx * rush.knock;
      e.ky = rush.dy * rush.knock;
    }
    const hit = core.hurtEnemy(e, rush.dmg, 0, 0, {
      ...rush.snapshot,
      stagger: rush.stagger,
      origin: { x: x1, y: y1 },
      src: "iai",
      ...PA.warriorIai,
      iaiHit: true,
    });
    const hpLost = hit?.effectiveHpLoss ?? 0;
    // 只处理主动首段首次实际扣血。追击有独立路径，空刀、免疫与多目标不重复结算。
    if (hpLost > 0 && !rush.record.hits.some(hit => hit.hpLost > 0)) {
      if (core.wavePhase === "fight") core.ultimate.charge.gain(WB.ultimate.iai);
      const p = core.player;
      const level = katanaLevel(core.katanaXp);
      if (rush.extreme && level >= WB.extreme.level) {
        const heal = applyDirectHealing(core, p.maxhp * WB.extreme.healRatio);
        // 满血时仍提示满势命中，只有有效回复才附加绿色数字。
        const amount = heal < 0.05 ? "<0.1" : String(+heal.toFixed(1));
        const text = core.addText(p.x, p.y - 29, heal > 0 ? "流·极 +" + amount : "流·极",
          heal > 0 ? "#80ffcd" : "#ffdf81");
        text.katanaNotice = {
          kind: "extreme", born: core.time, hitX: e.x, hitY: e.y, angle: rush.angle, healed: heal > 0,
        };
      }
      if (rush.countsForClarity && level >= WB.clarity.level && core.katanaClarityT <= 0) {
        core.katanaClarityCount++;
        if (core.katanaClarityCount >= WB.clarity.hits) {
          core.katanaClarityCount = 0;
          core.katanaClarityT = WB.clarity.duration;
          core.addText(p.x, p.y - 44, "刀心通明", "#ffe38a", true).katanaNotice = { kind: "clarity" };
        }
      }
    }
    rush.record.hits.push({
      enemy: e,
      hpLost,
      killed: hit?.lethal ?? false,
    });
  }
}

/** 优先直穿，附近被占时向前或向两侧找空位。贴墙或被围时保留净距最大的可命中落点。 */
function flashLanding(core: GameCore, target: Enemy, ux: number, uy: number) {
  const p = core.player;
  const cfg = WB.iai.flash;
  const reach = Math.max(cfg.overshoot, p.r + target.r + cfg.clearance);
  let best: { toX: number; toY: number; dx: number; dy: number } | undefined;
  let bestGap = -Infinity;
  for (const offset of [0, 8, 16, 24, 32]) {
    for (const side of offset ? [0, offset, -offset] : [0]) {
      const forward = side ? reach : reach + offset;
      const toX = clamp(target.x + ux * forward - uy * side, 24, WORLD.w - 24);
      const toY = clamp(target.y + uy * forward + ux * side, 24, WORLD.h - 24);
      const length = Math.hypot(toX - p.x, toY - p.y);
      if (length < 1e-6 || pointSegmentDistance(target.x, target.y, p.x, p.y, toX, toY) >
        WB.iai.pathHalfWidth + target.r) continue;
      let gap = Infinity;
      for (const e of core.enemies) {
        if (e.dead || core.ultimate.frozen(e) || e.hp <= 0 || e.burrowState !== undefined) continue;
        gap = Math.min(gap, Math.hypot(toX - e.x, toY - e.y) - p.r - e.r);
        if (gap <= bestGap) break;
      }
      if (gap <= bestGap) continue;
      bestGap = gap;
      best = { toX, toY, dx: (toX - p.x) / length, dy: (toY - p.y) / length };
      if (gap >= cfg.clearance - 1e-8) return best;
    }
  }
  return best;
}

/** 输入方向 ±45° 内优先首领、精英（可回斩），其余优先新目标。 */
function beginFlash(core: GameCore, rush: WarriorIaiRushState): boolean {
  const p = core.player;
  const cfg = WB.iai.flash;
  const { dx: ix, dy: iy } = iaiReleaseDirection(core, false);
  const inputLen = Math.hypot(ix, iy);
  const previous = new Set(rush.record.hits.map(h => h.enemy));
  if (rush.flash) previous.add(rush.flash.target);
  let target: Enemy | undefined;
  let bestRank = Infinity;
  let bestDistance = Infinity;
  for (const e of core.enemies) {
    if (!canTargetEnemy(core, e)) continue;
    const x = e.x - p.x, y = e.y - p.y;
    const distance = Math.hypot(x, y);
    if (distance > cfg.radius) continue;
    const guided = inputLen > 0 && distance > 0 &&
      x * ix + y * iy >= distance * inputLen * Math.SQRT1_2 - 1e-8;
    let rank: number;
    if (guided && e.boss) rank = -2;
    else if (guided && e.elite) rank = -1;
    else rank = (previous.has(e) ? 2 : 0) + (guided ? 0 : 1);
    if (rank < bestRank || (rank === bestRank && distance < bestDistance)) {
      target = e;
      bestRank = rank;
      bestDistance = distance;
    }
  }
  if (!target) return false;
  const landing = flashLanding(core, target,
    bestDistance ? (target.x - p.x) / bestDistance : rush.dx,
    bestDistance ? (target.y - p.y) / bestDistance : rush.dy);
  if (!landing) return false;
  const { toX, toY, dx, dy } = landing;
  const record = rush.record;
  if (!rush.flash) record.styles.push("一闪");
  else if (record.followUps === 1) record.styles.push("居合·连闪");
  const result: IaiFlashResult = {
    target, endX: p.x, endY: p.y, hit: false, hpLost: 0, killed: false, hits: [],
  };
  record.flash ??= result;
  record.followUps = record.flashes.push(result);
  p.dx = dx;
  p.dy = dy;
  core.warriorIaiRush = {
    ...rush, bladePath: rush.bladePath ? [] : undefined, fromX: p.x, fromY: p.y, dx, dy, angle: Math.atan2(dy, dx),
    t: 0, traveled: 0, flash: { target, toX, toY },
  };
  return true;
}

function advanceFlash(core: GameCore, rush: WarriorIaiRushState, dt: number): void {
  const flash = rush.flash;
  const result = rush.record.flashes[rush.record.followUps - 1];
  if (!flash || !result) throw new Error("一闪缺少追击记录");
  const e = flash.target;
  const p = core.player;
  // 斩中后即便击杀也走完穿身段。斩中前目标失效则原地结束，不改锁。
  if (!result.hits.length && (!canTargetEnemy(core, e) || !core.enemies.includes(e))) {
    settleWarriorIaiRush(core, rush);
    return;
  }
  const x = p.x, y = p.y;
  rush.t += dt;
  const t = iaiFlashProgress(rush.t, rush.record.followUps);
  p.x = result.endX = rush.fromX + (flash.toX - rush.fromX) * t;
  p.y = result.endY = rush.fromY + (flash.toY - rush.fromY) * t;
  // 一闪和连闪可以单步跨过断线距离。仅认可此处算出的终点，随后机关造成的传送仍会断线。
  if (core.katanaFootprints.size) core.katanaFootprints.expectPosition(p);
  traceBladeStep(rush, x, y, p.x, p.y);
  rush.traveled += Math.hypot(p.x - x, p.y - y);
  // 逐固定步扫掠真实位移。斩中锁定目标后，穿身尾段也可继续命中其它敌人。
  for (const enemy of core.enemies.slice()) {
    if (!canTargetEnemy(core, enemy)) continue;
    if (pointSegmentDistance(enemy.x, enemy.y, x, y, p.x, p.y) > WB.iai.pathHalfWidth + enemy.r) continue;
    if (result.hits.some(h => h.enemy === enemy)) continue;
    const hit = core.hurtEnemy(enemy, flashRaw(core, rush), 0, 0, {
      ...rush.snapshot,
      stagger: rush.stagger, staggerFallback: true,
      origin: { x, y },
      src: "iai", ...PA.warriorFlash, iaiHit: true,
    });
    const hpLost = hit?.effectiveHpLoss ?? 0;
    const killed = hit?.lethal ?? false;
    result.hits.push({ enemy, hpLost, killed });
    if (enemy === e) {
      result.hit = true;
      result.hpLost = hpLost;
      result.killed = killed;
    }
  }
  if (rush.t >= WB.iai.flash.duration) settleWarriorIaiRush(core, rush);
}

// 合并相邻同向直线，保留撞墙时的转折，避免生成起终点间的虚假斜线。
function traceBladeStep(rush: WarriorIaiRushState, x1: number, y1: number, x2: number, y2: number) {
  const parts = rush.bladePath;
  if (!parts || (x1 === x2 && y1 === y2)) return;
  const prev = parts[parts.length - 1];
  if (prev && prev.x2 === x1 && prev.y2 === y1) {
    const dx = x1 - prev.x1, dy = y1 - prev.y1;
    const sx = x2 - x1, sy = y2 - y1;
    if (Math.abs(dx * sy - dy * sx) < 1e-7 && dx * sx + dy * sy > 0) {
      prev.x2 = x2;
      prev.y2 = y2;
      return;
    }
  }
  parts.push({ x1, y1, x2, y2 });
}

// 每条刀痕只命中一次。贴墙转折或多段重叠时，保留首个覆盖目标的真实线段来向。
function bladeOrigin(path: IaiAfterblade, e: Enemy): Point | undefined {
  const reach = WB.iai.pathHalfWidth + e.r;
  const segment = path.segments.find(s => pointSegmentDistance(e.x, e.y, s.x1, s.y1, s.x2, s.y2) <= reach);
  return segment && { x: segment.x1, y: segment.y1 };
}

// 在本步生成新刀痕之前推进已有刀痕。仅跨过延迟阈值时扫一次当前敌人。
function updateAfterblades(core: GameCore, dt: number) {
  const { delay, fade } = WB.iai.afterblade;
  const paths = core.iaiAfterblades;
  for (const path of paths) {
    const before = path.age;
    path.age += dt;
    if (before >= delay || path.age < delay) continue;
    for (const e of core.enemies.slice()) {
      if (!canTargetEnemy(core, e)) continue;
      const origin = bladeOrigin(path, e);
      if (!origin) continue;
      core.hurtEnemy(e, path.damage, 0, 0, {
        ...path.snapshot,
        origin,
        src: "iai", ...PA.warriorAfterblade, iaiHit: true, noLifesteal: true, noCrit: true,
      });
    }
  }
  while (paths.length && paths[0].age >= delay + fade) paths.shift();
}

/** 折返独立于追击选一次阵心。沿用一闪的索敌半径，优先首领，再按最大生命和距离择强。 */
function foldbackCenter(core: GameCore): Point {
  const p = core.player;
  let best: Enemy | undefined;
  let bestDistance = Infinity;
  for (const e of core.enemies) {
    if (!(e.boss || e.elite) || !canTargetEnemy(core, e)) continue;
    const distance = Math.hypot(e.x - p.x, e.y - p.y);
    if (distance > WB.iai.flash.radius) continue;
    if (!best || (e.boss && !best.boss) ||
        (!!e.boss === !!best.boss && (e.maxhp > best.maxhp ||
          (e.maxhp === best.maxhp && distance < bestDistance)))) {
      best = e;
      bestDistance = distance;
    }
  }
  return best ?? p;
}

// 只记录发动时的坐标，不追踪目标或移动真身。无可选强敌时仍在角色脚下展开。
function beginStar(core: GameCore, rush: WarriorIaiRushState) {
  const { x, y } = foldbackCenter(core);
  const { radius } = WB.iai.foldback;
  const nearby = core.enemies.filter(e => canTargetEnemy(core, e) &&
    Math.hypot(e.x - x, e.y - y) <= radius + WB.iai.pathHalfWidth + e.r);
  let vertices: Point[] = [];
  let best = -Infinity;
  // 正五角星每转 72° 重合。只比较朝向，不再通过平移圆心追怪。
  const turn = 2 * Math.PI / 5;
  for (let j = 0; j < 24; j++) {
    const angle = rush.angle + (j - 12) * turn / 24;
    const path: Point[] = [];
    let score = Math.cos(angle - rush.angle) * 0.01;
    for (let i = 0; i < 5; i++) {
      const a = angle + i * 2 * turn;
      const v = { x: x + radius * Math.cos(a), y: y + radius * Math.sin(a) };
      // 贴墙只在覆盖相当时优先少出界的朝向，不挤扁星形，也不移动角色。
      const spill = Math.abs(v.x - clamp(v.x, 0, WORLD.w)) + Math.abs(v.y - clamp(v.y, 0, WORLD.h));
      score -= spill * 0.0001;
      path.push(v);
    }
    path.push(path[0]);
    for (const e of nearby) {
      const count = starCoverage(path, e);
      if (count) score += (e.boss || e.elite ? 5 : 1) * (1 + count * 0.35);
    }
    if (score > best) { best = score; vertices = path; }
  }
  // 靠墙时可从同一组顶点的另一笔起手，确保残影从场内出现。
  const first = vertices.findIndex(v => v.x >= 0 && v.x <= WORLD.w && v.y >= 0 && v.y <= WORLD.h);
  if (first > 0) {
    vertices = vertices.slice(first, 5).concat(vertices.slice(0, first + 1));
  }
  rush.record.styles.push("居合·折返");
  // 追击最多 0.24 秒，首刀残刃尚未引爆。接管同一轮刀痕，直到归位统一结算。
  const held = [];
  const paths = core.iaiAfterblades;
  while (paths.length && paths[paths.length - 1].eventId === rush.record.id) {
    held.push(paths.pop()!);
  }
  core.iaiStar = {
    snapshot: rush.snapshot,
    center: { x, y }, held,
    vertices, age: 0, damage: warriorStarDamage(rush.dmg),
    afterblade: hasKatanaTechnique(core, "居合·残刃"), hits: new Map(), edgeHits: new Set(), landed: false,
  };
}

function starCoverage(path: Point[], e: Enemy, origins?: Point[]) {
  let count = 0;
  for (let i = 0; i < 5 && count < WB.iai.foldback.maxHits; i++) {
    const a = path[i], b = path[i + 1];
    if (pointSegmentDistance(e.x, e.y, a.x, a.y, b.x, b.y) <= WB.iai.pathHalfWidth + e.r) {
      origins?.push(a);
      count++;
    }
  }
  return count;
}

function settleStarAfterblades(core: GameCore, star: IaiStar, e: Enemy) {
  // 只有举盾时才拆出额外来向，其他目标保留原先的整笔计算顺序。
  const origins: Point[] = [];
  const count = starCoverage(star.vertices, e, origins);
  const split = e.guard && e.guard.downT <= 0;
  const components: DamageComponent[] = [];
  let origin: Point | undefined = origins[0];
  let raw = warriorAfterbladeDamage(star.damage * (split && count > 1 ? 1 : count));
  if (split) {
    for (let i = 1; i < count; i++) {
      components.push({ ...PA.warriorAfterblade, origin: origins[i], rawAmount: raw, inheritBonuses: true });
    }
  }
  for (const mark of star.held) {
    const from = bladeOrigin(mark, e);
    if (!from) continue;
    if (split && origin) {
      components.push({ ...PA.warriorAfterblade, origin: from, rawAmount: mark.damage, inheritBonuses: true });
    } else {
      origin ??= from;
      raw += mark.damage;
    }
  }
  if (raw > 0) core.hurtEnemy(e, raw, 0, 0, {
    ...star.snapshot,
    origin,
    components: components.length ? components : undefined,
    src: "iai", ...PA.warriorAfterblade, iaiHit: true, noLifesteal: true, noCrit: true,
  });
}

/** 返回 true 表示本步仍由折返接管。跨顶点时分两段扫掠，避免切角漏判。 */
function advanceStar(core: GameCore, dt: number): boolean {
  const star = core.iaiStar!;
  const cfg = WB.iai.foldback;
  const prev = star.age;
  star.age += dt;
  // 24 个固定步恰好是 0.4 秒，消除浮点累加导致的额外一帧锁定。
  if (Math.abs(star.age - cfg.duration) < 1e-9) star.age = cfg.duration;
  const path = star.vertices;
  const end = cfg.duration + cfg.delay;
  const active = prev < cfg.duration;
  if (active) {
    const from = iaiFoldClock(prev), to = Math.min(5, iaiFoldClock(star.age));
    for (let i = Math.floor(from); i < to; i++) {
      if (i >= from) star.edgeHits.clear();
      const a = path[i], b = path[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const u = Math.max(0, from - i), v = Math.min(1, to - i);
      const origin = { x: a.x + dx*u, y: a.y + dy*u };
      for (const e of core.enemies.slice()) {
        const count = star.hits.get(e) ?? 0;
        if (count >= cfg.maxHits || star.edgeHits.has(e) || !canTargetEnemy(core, e)) continue;
        if (pointSegmentDistance(e.x, e.y, origin.x, origin.y, a.x + dx*v, a.y + dy*v) >
          WB.iai.pathHalfWidth + e.r) continue;
        star.edgeHits.add(e);
        star.hits.set(e, count + 1);
        const hit = core.hurtEnemy(e, star.damage, 0, 0, {
          ...star.snapshot,
          origin,
          src: "iai", ...PA.warriorStar, iaiHit: true, noLifesteal: true, noCrit: true,
        });
        if (hit && hit.effectiveHpLoss > 0) star.landed = true;
      }
      if (v === 1) core.ultimate.blades?.path(core, a, b, "star");
    }
    if (star.age >= cfg.duration) {
      const rush = core.warriorIaiRush!;
      if (star.landed) {
        rush.record.refund = cfg.refund;
        warriorIaiGainDistance(core, cfg.refund * warriorIaiStep(core), "refund");
      }
      finishIai(core, rush);
    }
  }
  // 归位后按同一时刻的位置统一判定，每敌只提交一笔伤害。
  if (star.afterblade && prev < end && star.age >= end) {
    for (const e of core.enemies.slice()) {
      if (!canTargetEnemy(core, e)) continue;
      settleStarAfterblades(core, star, e);
    }
  }
  if (star.age >= cfg.duration + cfg.hold + WB.iai.afterblade.fade) core.iaiStar = null;
  return active;
}

function flashRaw(core: GameCore, rush: WarriorIaiRushState) {
  return warriorFlashDamage(rush.dmg, rush.record.followUps > 1 && hasKatanaTechnique(core, "雷光一闪"));
}

function shouldFlash(core: GameCore, rush: WarriorIaiRushState): boolean {
  const { record } = rush;
  if (!hasKatanaTechnique(core, "雷光一闪")) return false;
  if (!rush.flash) return record.hits.some(h => h.hpLost > 0);
  const cfg = WB.iai.chain;
  if (record.followUps >= 1 + cfg.maxExtra) return false;
  const last = record.flashes[record.followUps - 1];
  // 整段只判定一次，穿透多杀不叠加追击次数。
  if (!last.hits.some(h => h.hpLost > 0)) return false;
  return last.hits.some(h => h.killed) || Math.random() < cfg.chance;
}

/** 首段与追击共享释放快照，整套结束只发布一次事件。 */
function settleWarriorIaiRush(core: GameCore, rush: WarriorIaiRushState) {
  const p = core.player;
  const record = rush.record;
  if (!rush.flash) {
    record.endX = p.x;
    record.endY = p.y;
  }
  const last = record.flashes[record.followUps - 1];
  core.ultimate.blades?.path(core, { x: rush.fromX, y: rush.fromY }, p, "rush");
  if (rush.bladePath?.length) {
    if (!record.styles.includes("居合·残刃")) record.styles.push("居合·残刃");
    const raw = last ? flashRaw(core, rush) : rush.dmg;
    core.iaiAfterblades.push({
      snapshot: rush.snapshot,
      eventId: record.id, segments: rush.bladePath,
      age: 0, damage: warriorAfterbladeDamage(raw),
    });
  }
  // M3 表现：固化最后一段真实路径供月弧消散段绘制（只读，不参与判定）。
  core.warriorIaiTrailRelease = {
    flash: !!rush.flash,
    followUps: record.followUps,
    x1: rush.fromX,
    y1: rush.fromY,
    x2: p.x,
    y2: p.y,
    angle: rush.angle,
    endT: core.time,
  };
  const landedHit = record.hits.some(h => h.hpLost > 0);
  if (shouldFlash(core, rush) && beginFlash(core, rush)) return;
  // 首段清场时没有追击目标，仍在居合落点画星。追击存在时等整套结束。
  if (hasKatanaTechnique(core, "居合·折返") && landedHit) {
    beginStar(core, rush);
    return;
  }
  finishIai(core, rush);
}

function finishIai(core: GameCore, rush: WarriorIaiRushState) {
  const { record } = rush;
  const landedHit = record.hits.some(h => h.hpLost > 0);
  // Lv.4 疾刃：起手锁定资格，首段实际扣血后在整套追击/折返收刀时兑现一次。
  if (landedHit && isKatanaRun(core) && rush.hasteReady)
    core.warriorIaiHasteT = WB.iai.hasteWindow;
  core.warriorIaiLanded = true;
  core.warriorIaiContactUntil = core.time + WB.iai.contactGuardSeconds;
  core.warriorIaiRush = null;
  core.warriorIaiEvents.push(record);
}

function inWarriorGale(core: GameCore, e: Enemy, angle: number): boolean {
  const dx = e.x - core.player.x;
  const dy = e.y - core.player.y;
  const distance = Math.hypot(dx, dy);
  if (distance > WB.gale.radius + e.r) return false;
  if (distance < 1e-6) return true;
  const diff = Math.abs(Math.atan2(
    Math.sin(Math.atan2(dy, dx) - angle),
    Math.cos(Math.atan2(dy, dx) - angle),
  ));
  const pad = distance > e.r ? Math.asin(Math.min(1, e.r / distance)) : Math.PI;
  return diff <= WB.gale.spread / 2 + pad;
}

/**
 * 引风斩：沿太刀挥砍方向牵引可移动的敌人，再对扇形内目标结算一次物理近战伤害。
 * 被 Boss 免疫、霜牢、钻地、不可击退或贴墙阻挡而未实际位移的目标，不计入护体人数。
 */
export function warriorGale(core: GameCore, angle: number): number {
  if (!isKatanaRun(core) || katanaLevel(core.katanaXp) < WB.gale.level) return 0;
  const p = core.player;
  const cfg = WB.gale;
  const px = p.x;
  const py = p.y;
  const candidates = core.enemies.filter(e =>
    canTargetEnemy(core, e) && inWarriorGale(core, e, angle)
  );
  const trails: { x1: number; y1: number; x2: number; y2: number }[] = [];
  let pulled = 0;
  for (const e of candidates) {
    if (e.dead || e.hp <= 0 || e.burrowState !== undefined ||
        e.boss || e.noKnock || isFrostLocked(e)) continue;
    const dx = px - e.x;
    const dy = py - e.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= cfg.stopDistance + 1e-6) continue;
    const step = Math.min(distance - cfg.stopDistance, cfg.maxPull);
    const fromX = e.x;
    const fromY = e.y;
    const nx = clamp(e.x + dx / distance * step, 20, WORLD.w - 20);
    const ny = clamp(e.y + dy / distance * step, 20, WORLD.h - 20);
    if (Math.hypot(nx - fromX, ny - fromY) <= 0.5) continue;
    e.x = nx;
    e.y = ny;
    pulled++;
    trails.push({ x1: fromX, y1: fromY, x2: nx, y2: ny });
  }
  core.katanaGales.push({
    x: px,
    y: py,
    angle,
    radius: cfg.radius,
    age: 0,
    life: cfg.fxLife,
    trails,
  });
  const damage = warriorGaleDamage(warriorSwingDamage(core));
  const snapshot = captureWarriorAttack(core);
  for (const e of candidates) {
    if (!canTargetEnemy(core, e)) continue;
    core.hurtEnemy(e, damage, 0, 0, { src: "melee", ...PA.warriorGale, ...snapshot });
  }
  core.ultimate.blades?.fan(core, "gale", angle, cfg.radius, candidates);
  if (pulled > 0) {
    const counted = Math.min(cfg.shieldMaxTargets, pulled);
    core.katanaWindShield = Math.min(
      cfg.shieldMaxRatio,
      counted * cfg.shieldPerTarget,
    ) * p.maxhp;
    core.katanaWindShieldT = cfg.shieldDuration;
    core.addText(px, py - 18, "引风护体", "#a9f7e8");
  }
  return pulled;
}

/**
 * Lv.8 回旋斩：附近同时存在至少 4 名可攻击敌人时自动发动 360° 环斩。
 * 独立冷却，不占用普通挥砍间隔；沿用物理近战 hurtEnemy 管线与现有回旋斩素材。
 */
export function tryWarriorSpin(core: GameCore): boolean {
  if (!isKatanaRun(core) || katanaLevel(core.katanaXp) < WB.spin.level ||
      core.katanaSpinCd > 0 || !core.combatActive) {
    return false;
  }
  const p = core.player;
  const radius = p.attackRange * WB.spin.radiusMul;
  let nearby = 0;
  for (const e of core.enemies) {
    if (!canTargetEnemy(core, e)) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) > radius + e.r) continue;
    if (++nearby >= WB.spin.surroundCount) break;
  }
  if (nearby < WB.spin.surroundCount) return false;
  const base = warriorSpinDamage(warriorSwingDamage(core));
  const edgeOwned = katanaLevel(core.katanaXp) >= WB.bladeEdge.level;
  const style = WB.styles.katana;
  core.katanaSpinCd = WB.spin.cooldown;
  const hits = core.meleeSwing({
    attackProfile: PA.warriorSpin,
    snapshot: captureWarriorAttack(core),
    angle: 0,
    spread: Math.PI * 2,
    radius,
    dmg: base,
    color: style.color,
    particleColor: style.particle,
    weapon: "katana",
    spin: true,
    life: WB.spin.life,
    shake: 2,
    ...(edgeOwned ? {
      damageAtDistance: (damage: number, distance: number) =>
        warriorBladeEdgeDamage(damage, isWarriorBladeEdgeOuter(distance, radius)),
    } : {}),
  });
  core.ultimate.blades?.fan(core, "spin", 0, radius, hits);
  return true;
}

/**
 * 基准挥砍伤害（#178）：攻击基线。
 *
 * 这是战士普通挥砍的共同基准；流只增幅居合斩，因此不再乘进这里。
 * **不含** heavy（大剑第 3 下）、breakout（被围）、resolve 这些条件倍率——
 * 它们随敌群状态逐帧跳动，放进面板会让数字无解释地变化；
 * 这些条件倍率由各自的行单独标注（如「重斩 每 3 下 · 250%」）。
 */
export function warriorSwingDamage(core: GameCore): number {
  return core.player.damage;
}

function warriorLeapRange(core: GameCore): number {
  const p = core.player;
  const extra =
    (p.upCounts["强袭"] || 0) > 0 ? WB.leapRangeMul : 1;
  return p.attackRange + WB.leapRange * extra;
}

/** 跃击目标：可锁定范围内最密集的敌群，同密度取最近。 */
function findLeapTarget(core: GameCore): Enemy | null {
  const p = core.player;
  const range = warriorLeapRange(core);
  const clusterR = Math.max(40, p.attackRange);
  let best: Enemy | null = null;
  let bestCount = -1;
  let bestDist = Infinity;
  for (const e of core.enemies) {
    if (!canTargetEnemy(core, e)) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > range) continue;
    let count = 0;
    for (const o of core.enemies) {
      if (!canTargetEnemy(core, o)) continue;
      if (Math.hypot(o.x - e.x, o.y - e.y) <= clusterR) count++;
    }
    if (count > bestCount || (count === bestCount && d < bestDist)) {
      best = e;
      bestCount = count;
      bestDist = d;
    }
  }
  return best;
}

/** 三段斩第三段：只有同时持有三段斩与跃击时才存在。 */
function warriorTriStage3(core: GameCore): boolean {
  return (
    core.warriorTriDashActive &&
    core.warriorTriDashStage === 2 &&
    (core.player.upCounts["三段斩"] || 0) > 0 &&
    (core.player.upCounts["跃击"] || 0) > 0
  );
}

/**
 * 跃击（v131 状态机）：锁定落点，起手 + 坠落结束后才结算 AOE。
 *
 * - 普通跃击：消耗一次共享冲刺充能，锁定最密集敌群；无目标时原地起跳。
 * - 三段斩第三段（triStage3）：消耗一个可用的共享充能格；无目标时也原地起跳；
 *   落地附带眩晕、推进三段循环，并开启 0.8s 落地无敌。
 */
export function warriorLeap(
  this: GameCore,
  opts?: { triStage3?: boolean },
): boolean {
  const p = this.player;
  const tri = opts?.triStage3 === true;
  if (
    !this.combatActive ||
    this.prof !== "warrior" ||
    this.warriorStyle !== "greatsword" ||
    this.warriorLeapState ||
    p.dashT > 0
  )
    return false;
  if (tri) {
    if (!warriorTriStage3(this)) return false;
    if (!spendTriCharge(this)) return false;
  } else if (
    (p.upCounts["跃击"] || 0) === 0 ||
    p.dashCharges <= 0
  ) {
    return false;
  }
  const target = findLeapTarget(this);
  const point = target
    ? { x: target.x, y: target.y }
    : { x: p.x, y: p.y };
  if (!tri) {
    const dchMax = 1 + p.dashChargeLv;
    p.dashCharges = Math.max(0, p.dashCharges - 1);
    if (p.dashCharges < dchMax && p.dashRe <= 0)
      p.dashRe = dashRechargeSeconds(p);
  }
  const style = WB.styles[this.warriorStyle];
  beginWarriorLeap(
    this,
    point,
    {
      kind: "leap",
      impact: {
        attackProfile: tri ? PA.warriorTriLeap : PA.warriorLeap,
        snapshot: captureWarriorAttack(this),
        angle: 0,
        spread: Math.PI * 2,
        radius: p.attackRange * (tri ? WB.triDash.leapRadiusMul : 1.2),
        dmg: warriorLeapDamage(p.damage, tri),
        knock:
          KNOCK.warrior.leap *
          KNOCK_DAMP *
          (tri ? WB.triDash.leapKnockMul : 1),
        color: style.color,
        particleColor: style.particle,
        weapon: "greatsword",
        impact: true,
        ...(tri ? { triHit: true } : {}),
        life: WB.leapImpactLife,
        shake: tri ? 6 : 4,
      },
    },
    tri,
  );
  return true;
}

function advanceWarriorTriDash(this: GameCore): void {
  this.warriorTriDashActive = false;
  this.warriorTriDashStage = (this.warriorTriDashStage + 1) % 3;
}

/** 重斩挥出后生成平推剑气；裂地以本次刀锋为正前方，四道共用命中记录。 */
function spawnWarriorHeavyWaves(this: GameCore, angle: number, snapshot: WarriorAttackSnapshot): void {
  const p = this.player;
  if ((p.upCounts["裂地"] || 0) > 0) {
    const cfg = WB.energyWaves.fissure;
    const sharedHit: Enemy[] = [];
    for (let i = 0; i < 4; i++) {
      const dir = angle + i * Math.PI / 2;
      this.warriorWaves.push({
        snapshot,
        kind: "fissure",
        x: p.x + Math.cos(dir) * cfg.offset,
        y: p.y + Math.sin(dir) * cfg.offset,
        vx: Math.cos(dir) * cfg.speed,
        vy: Math.sin(dir) * cfg.speed,
        angle: dir,
        t: cfg.life,
        max: cfg.life,
        halfW: cfg.halfW,
        halfH: cfg.halfH,
        dmg: warriorWaveDamage(snapshot.attackerStats.attack, "fissure"),
        knock: KNOCK.warrior.fissure,
        stun: cfg.stunT,
        scale: cfg.scale,
        hit: sharedHit,
      });
    }
    this.audio.beep(180, 0.12, "sawtooth", 0.05, -40);
    return;
  }
  if ((p.upCounts["剑气"] || 0) > 0) {
    const cfg = WB.energyWaves.qi;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.warriorWaves.push({
      snapshot,
      kind: "qi",
      x: p.x + cos * cfg.offset,
      y: p.y + sin * cfg.offset,
      vx: cos * cfg.speed,
      vy: sin * cfg.speed,
      angle,
      t: cfg.life,
      max: cfg.life,
      halfW: cfg.halfW,
      halfH: cfg.halfH,
      dmg: warriorWaveDamage(snapshot.attackerStats.attack, "qi"),
      knock: KNOCK.warrior.qi,
      stun: 0,
      scale: 1,
      hit: [],
    });
    this.audio.beep(280, 0.1, "sine", 0.04, 120);
  }
}

/** 推进波面并按“方向半宽/垂直半高”碰撞盒结算，每个波面/整次裂地只命中一次。 */
function updateWarriorWaves(this: GameCore, dt: number): void {
  let group: Enemy[] | undefined;
  let count = 0;
  for (let i = this.warriorWaves.length - 1; i >= 0; i--) {
    const w = this.warriorWaves[i];
    w.t -= dt;
    if (w.t <= 0) {
      this.warriorWaves.splice(i, 1);
      continue;
    }
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    const cos = Math.cos(w.angle);
    const sin = Math.sin(w.angle);
    // 同组波连续入队。击杀分裂只向末尾追加，下一步或另一招才能命中新生目标。
    if (group !== w.hit) {
      group = w.hit;
      count = this.enemies.length;
    }
    for (let j = 0; j < count; j++) {
      const e = this.enemies[j];
      if (e.dead || w.hit.includes(e)) continue;
      const dx = e.x - w.x;
      const dy = e.y - w.y;
      const forward = dx * cos + dy * sin;
      const lateral = -dx * sin + dy * cos;
      if (
        Math.abs(forward) > w.halfW + e.r ||
        Math.abs(lateral) > w.halfH + e.r
      )
        continue;
      w.hit.push(e);
      const broken = e.defenseReductions?.some(r => r.kind === "armorRatio" &&
        (r.source === "破甲" || r.source === "裂甲") && r.remaining > 0) ?? false;
      const hit = this.hurtEnemy(e, warriorWaveHitDamage(w.dmg, w.kind === "fissure", broken), cos * w.knock, sin * w.knock, {
        ...w.snapshot,
        origin: w,
        src: w.kind === "qi" ? "qi" : "fissure",
        ...(w.kind === "qi" ? PA.qi : PA.fissure),
      });
      if (hit && hit.effectiveHpLoss > 0 && !e.dead && w.stun > 0) {
        if (e.boss) compensateBossControl(this, e);
        else e.stunT = Math.max(e.stunT ?? 0, w.stun);
      }
    }
  }
}

/**
 * 三段斩末尾攻击：第 1/2 段为扇斩（同级，只差冲刺距离），第 3 段为旋斩。
 * 第 3 段若持有跃击，会走 updateWarriorLeap 的跃击状态机，不进入这里。
 */
export function finishWarriorTriDash(this: GameCore): void {
  if (!this.warriorTriDashActive) return;
  const p = this.player;
  const style = WB.styles[this.warriorStyle];
  const stage = this.warriorTriDashStage;
  const fromX = this.warriorDashFromX;
  const fromY = this.warriorDashFromY;
  let angle = Math.atan2(p.dy, p.dx);
  if (fromX !== null && fromY !== null) {
    const dx = p.x - fromX;
    const dy = p.y - fromY;
    if (Math.hypot(dx, dy) > 0.5) angle = Math.atan2(dy, dx);
  }
  // 持跃击时三段组成改为：扇斩 → 旋斩 → 跃击。
  // 因此第 2 段在没有跃击时仍是扇斩，持跃击时提前变成旋斩。
  const leapOwned = (p.upCounts["跃击"] || 0) > 0;
  const spin = stage === 2 || (stage === 1 && leapOwned);
  this.meleeSwing({
    attackProfile: PA.warriorTri,
    snapshot: captureWarriorAttack(this),
    angle,
    spread: spin ? Math.PI * 2 : style.spread,
    radius: p.attackRange,
    dmg: warriorTriDamage(p.damage, stage, spin),
    knock: style.knock * KNOCK_DAMP,
    color: style.color,
    particleColor: style.particle,
    weapon: "greatsword",
    ...(spin ? { spin: true } : {}),
    ...(this.warriorStyle === "greatsword"
      ? { dashSlash: true, triHit: true }
      : {}),
    shake: spin ? 3 : 2,
  });
  advanceWarriorTriDash.call(this);
}

/**
 * 连闪·破空：冲刺穿过敌人时减速并返还冷却；无论是否命中都开启 2 秒锐势窗口。
 * 穿越效果不造成伤害。
 */
export function warriorLianShanDash(
  this: GameCore,
  fromX: number,
  fromY: number,
): void {
  const p = this.player;
  if (this.prof !== "warrior" || (p.upCounts["连闪"] || 0) === 0) return;
  if (this.warriorStyle === "greatsword") {
    // 大剑特化：把太刀的锐势暴击窗口换成「下一刀视为重斩」。
    this.warriorHeavyReadyT = WB.lianShan.critWindow;
  } else {
    this.warriorLianShanT = WB.lianShan.critWindow;
  }
  // 原地跃击也准备重斩，但没有穿越路径，不能减速或返还冷却。
  if (fromX === p.x && fromY === p.y) return;
  let hits = 0;
  for (const e of this.enemies) {
    if (!canHitEnemy(this, e)) continue;
    if (pointSegmentDistance(e.x, e.y, fromX, fromY, p.x, p.y) > 12 + e.r)
      continue;
    e.slowT = WB.lianShan.slowT;
    e.slowF = WB.lianShan.slowF;
    hits++;
  }
  if (!hits) return;
  const refund = Math.min(
    WB.lianShan.refundCap,
    hits * WB.lianShan.refundPerHit,
  );
  if (p.dashRe > 0)
    p.dashRe = Math.max(0, p.dashRe - dashRechargeSeconds(p) * refund);
}

/** 常规挥砍频率。重斩后摇、连斩重置在命中结算时单独处理。 */
export function warriorSwingRate(core: GameCore): number {
  const p = core.player;
  const flowSpeed =
    isKatanaRun(core) && katanaLevel(core.katanaXp) >= WB.flow.level
      ? 1 + WB.flow.atkSpeedPerStack * core.warriorIaiStacks
      : 1;
  const haste =
    (core.warriorLeapHasteT > 0 ? 1 + WB.leapHasteMul : 1) *
    (core.warriorIaiHasteT > 0 ? 1 + WB.iai.hasteMul : 1);
  return p.fireRate * flowSpeed * haste * (core.ultimate.cut ? WB.ultimate.speedMul : 1) * (core.katanaClarityT > 0 ? WB.clarity.attackSpeedMul : 1);
}

/** 优先最近的刀身可达目标。没有时才沿用剑气的三倍中心距离。 */
function greatswordTarget(core: GameCore, radius: number): Enemy | null {
  const p = core.player;
  let near: Enemy | null = null;
  let far: Enemy | null = null;
  let nearDist = Infinity;
  let farDist = p.upCounts["剑气"] ? p.attackRange * WB.energyWaves.qi.targetRangeMul : 0;
  for (const e of core.enemies) {
    if (!canTargetEnemy(core, e)) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d <= radius + e.r && d < nearDist) {
      near = e;
      nearDist = d;
    } else if (d < farDist) {
      far = e;
      farDist = d;
    }
  }
  return near ?? far;
}

/** 移动先于索敌，本步已走过。仅沿当前普通冲刺的剩余路径预判，不锁定目标。 */
function willDashIntoReach(core: GameCore, target: Enemy, radius: number): boolean {
  const p = core.player;
  if (core.warriorTriDashActive || p.dashT <= FIXED_STEP) return false;
  const step = DASH_SPEED * p.dashDistMul * WB.greatswordDashMul * FIXED_STEP;
  const reach = radius + target.r;
  let { x, y } = p;
  if (Math.hypot(target.x - x, target.y - y) <= reach) return false;
  for (let t = p.dashT - FIXED_STEP; t > 0; t -= FIXED_STEP) {
    const nx = clamp(x + p.dx * step, 24, WORLD.w - 24);
    const ny = clamp(y + p.dy * step, 24, WORLD.h - 24);
    if (pointSegmentDistance(target.x, target.y, x, y, nx, ny) <= reach) return true;
    x = nx;
    y = ny;
  }
  return false;
}

/**
 * 战士自动挥砍 + 乱刃/重斩/共享卡核心链。
 *
 * 由 AttackSystem 每帧调用（与射手共用 p.fireCd）。扇形命中走 `meleeSwing`，
 * 所有伤害都是 `form: "melee"`。
 */
export function updateWarriorCombat(this: GameCore, dt: number) {
  if (this.prof !== "warrior") return;
  const p = this.player;

  // 引风斩纯表现与引风护体的限时值盾；阵亡、重开与暂停时由主流程冻结/清理。
  if (isKatanaRun(this)) {
    for (let i = this.katanaGales.length - 1; i >= 0; i--) {
      const gale = this.katanaGales[i];
      gale.age += dt;
      if (gale.age >= gale.life) this.katanaGales.splice(i, 1);
    }
    if (this.katanaWindShieldT > 0) {
      this.katanaWindShieldT = Math.max(0, this.katanaWindShieldT - dt);
      if (this.katanaWindShieldT === 0) this.katanaWindShield = 0;
    }
    if (this.katanaSpinCd > 0)
      this.katanaSpinCd = Math.max(0, this.katanaSpinCd - dt);
    if (katanaLevel(this.katanaXp) < WB.gale.level) {
      this.katanaGaleCount = 0;
      this.katanaWindShield = 0;
      this.katanaWindShieldT = 0;
    }
    if (katanaLevel(this.katanaXp) < WB.spin.level) this.katanaSpinCd = 0;
    if (katanaLevel(this.katanaXp) < WB.iai.hasteLevel) this.warriorIaiHasteT = 0;
  } else {
    this.katanaGaleCount = 0;
    this.katanaWindShield = 0;
    this.katanaWindShieldT = 0;
    this.katanaSpinCd = 0;
    this.katanaGales.length = 0;
  }

  // 剑气/地裂表现层衰减
  for (let i = this.warriorQi.length - 1; i >= 0; i--) {
    this.warriorQi[i].t -= dt;
    if (this.warriorQi[i].t <= 0) this.warriorQi.splice(i, 1);
  }
  // 剑气/裂地波面：先于跃击早退推进，飞行与命中不受当前动作阻塞。
  updateWarriorWaves.call(this, dt);
  if (this.warriorResolveT > 0)
    this.warriorResolveT = Math.max(0, this.warriorResolveT - dt);
  if (this.warriorLeapHasteT > 0)
    this.warriorLeapHasteT = Math.max(0, this.warriorLeapHasteT - dt);
  if (this.warriorIaiHasteT > 0 && !this.warriorIaiLanded)
    this.warriorIaiHasteT = Math.max(0, this.warriorIaiHasteT - dt);
  if (this.warriorLianShanT > 0)
    this.warriorLianShanT = Math.max(0, this.warriorLianShanT - dt);
  if (this.warriorHeavyReadyT > 0)
    this.warriorHeavyReadyT = Math.max(0, this.warriorHeavyReadyT - dt);
  if (this.warriorLeapInvulnT > 0)
    this.warriorLeapInvulnT = Math.max(0, this.warriorLeapInvulnT - dt);
  if (this.warriorBloodDebtT > 0) {
    this.warriorBloodDebtT = Math.max(0, this.warriorBloodDebtT - dt);
    if (this.warriorBloodDebtT === 0) this.warriorBloodDebtStacks = 0;
  }

  updateFlurry(this, dt);

  // 残心·残影追击：延迟 0.25s 的第二刀；不叠流、不触发重斩/连斩。
  for (let i = this.warriorEchoes.length - 1; i >= 0; i--) {
    const echo = this.warriorEchoes[i];
    echo.t -= dt;
    if (echo.t > 0) continue;
    this.warriorEchoes.splice(i, 1);
    this.meleeSwing({
      attackProfile: PA.warriorEcho,
      snapshot: echo.snapshot,
      angle: echo.angle,
      spread: echo.spread,
      radius: echo.radius,
      dmg: echo.dmg,
      color: "#a8f0ff",
      particleColor: "#e8ffff",
      weapon: "katana",
      preciseSector: true,
      life: 0.12,
      shake: 1,
      ...(echo.spin ? { spin: true } : {}),
    });
  }

  // 路径斩击已结算，落地这一步也不补普通挥砍。
  if (this.inKatanaMotion) return;
  if (this.counter.busy(this)) return;
  // 残影练习只演示一次主动居合及其三条影路，避免普攻抢先击杀或遮住飘字。
  if (this.tutorialMode && hasKatanaShadow(this)) return;
  const leap = this.warriorLeapState;
  if (leap) {
    if (leap.elapsed >= WB.leapWindup + WB.leapFall)
      landWarriorLeap(this, leap);
    return;
  }
  // 回旋斩自动触发不依赖普通攻击冷却；触发后同帧若普攻就绪仍可正常挥砍。
  if (this.waveCleared) return;
  tryWarriorSpin(this);
  if (p.fireCd > 0) return;

  const style = WB.styles[this.warriorStyle];
  // 先预览本刀，不消耗连闪或推进刀序；太刀仍按中心严格小于射程。
  const greatsword = this.warriorStyle === "greatsword";
  const naturalHeavy = greatsword && (this.warriorSwingCount + 1) % WB.heavyEvery === 0;
  const dashHeavy = greatsword && this.warriorHeavyReadyT > 0;
  const heavy = naturalHeavy || dashHeavy;
  const radius = p.attackRange * (heavy ? WB.heavyRangeMul : 1);
  const target = greatsword
    ? greatswordTarget(this, radius)
    : this.nearestEnemy(p.x, p.y, p.attackRange, undefined, canTargetEnemy);
  if (!target) {
    if (this.bossState && bossInvulnerable(this, this.bossState.enemy)) {
      p.fireCd = 0;
      return;
    }
    if (isKatanaRun(this)) {
      this.warriorSwingCount = 0;
      this.katanaGaleCount = 0;
    }
    p.fireCd = 0.06;
    return;
  }
  if (greatsword && willDashIntoReach(this, target, radius)) {
    p.fireCd = 0.06;
    return;
  }
  const angle = Math.atan2(target.y - p.y, target.x - p.x);
  // 大剑版连闪：冲刺后的下一刀也按重斩结算，但不推进自然重斩计数。
  if (!dashHeavy && greatsword)
    this.warriorSwingCount = (this.warriorSwingCount + 1) % WB.heavyEvery;
  if (dashHeavy) this.warriorHeavyReadyT = 0;

  // 破围：以玩家为圆心、攻击距离+e.r 内同时有 ≥3 敌（不看朝向，不是身体接触）。
  const breakout = warriorBreakoutActive(this);

  const resolveReady = this.warriorResolveT > 0;
  // 居合改为主动释放（v229）：普通挥砍不再触发居合，势满后按「居合」键走 warriorIaiRelease。
  // #178：基准伤害统一走 warriorSwingDamage（面板显示同一个函数），
  // 条件倍率在外层相乘，避免「面板值」与「实战值」两处公式各自漂移。
  const dmg = warriorResolvedDamage(warriorSwingDamage(this), heavy, breakout);
  const knock =
    style.knock *
    (heavy ? WB.heavyKnockMul : 1) *
    (breakout ? WB.breakoutKnockMul : 1);
  // 普通挥砍保留前方扇形（重斩同），居合独立按位移路径结算。
  const spread = style.spread;

  const swing: WarriorSwingSnapshot = {
    stagger: StaggerAction.regular(greatsword ? (heavy ? "heavy" : "light") : "katana",
      warriorSwingRate(this) / style.fireRate),
    snapshot: captureWarriorAttack(this),
    bladeLevel: isKatanaRun(this) ? katanaLevel(this.katanaXp) : 0,
    angle, spread, radius, dmg, knock: knock * KNOCK_DAMP,
    heavy, resolveReady,
  };
  // 在刀术结算前判断等级：击杀后刚升到门槛的这一刀不倒计。
  let galeReady = false;
  if (isKatanaRun(this)) {
    const { bladeLevel } = swing;
    if (bladeLevel < WB.flurry.level) {
      this.warriorSwingCount = 0;
    } else if (++this.warriorSwingCount >= WB.flurry.every) {
      this.warriorSwingCount = 0;
      const reach = radius * WB.flurry.reach;
      const damage = warriorFlurryDamage(warriorSwingDamage(this));
      const blades = this.ultimate.blades;
      for (let i = 0; i < WB.flurry.count; i++) {
        const offset = (i - (WB.flurry.count - 1) / 2) * 3;
        this.katanaThrusts.push({
          snapshot: swing.snapshot,
          x: p.x - Math.sin(angle) * offset, y: p.y + Math.cos(angle) * offset,
          dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach,
          damage, delay: (i + 1) * WB.flurry.interval,
          blade: i !== 1 && !blades?.requested ? blades : null,
        });
      }
    }
    if (bladeLevel < WB.gale.level) {
      this.katanaGaleCount = 0;
    } else if (++this.katanaGaleCount >= WB.gale.every) {
      this.katanaGaleCount = 0;
      galeReady = true;
    }
  }
  // 引风斩先聚怪，再让本刀普攻命中被收拢到近身的目标。
  if (galeReady) warriorGale(this, angle);
  resolveWarriorSwing.call(this, swing);
}

/** 锁定出刀位置与方向。延迟跨零时只扫一次，负值阶段只显示刺痕。 */
function updateFlurry(core: GameCore, dt: number) {
  const queue = core.katanaThrusts;
  for (let i = queue.length - 1; i >= 0; i--) {
    const thrust = queue[i];
    const pending = thrust.delay > 0;
    thrust.delay -= dt;
    if (pending && thrust.delay <= 0) {
      const { x, y, dx, dy, damage } = thrust;
      for (const e of core.enemies.slice()) {
        if (!canTargetEnemy(core, e)) continue;
        if (pointSegmentDistance(e.x, e.y, x, y, x + dx, y + dy) > WB.flurry.halfWidth + e.r) continue;
        core.hurtEnemy(e, damage, 0, 0, { src: "melee", ...PA.warriorFlurry, ...thrust.snapshot, origin: thrust });
      }
      if (thrust.blade && thrust.blade === core.ultimate.blades)
        thrust.blade.path(core, { x, y }, { x: x + dx, y: y + dy }, "thrust");
    }
    if (thrust.delay <= -WB.flurry.trail) queue.splice(i, 1);
  }
}

/** Shared actual-hit settlement, used immediately by normal swings and once at
 * combo landing. Heavy talents, chain procs and cooldown keep one owner. */
function resolveWarriorSwing(
  this: GameCore,
  swing: WarriorSwingSnapshot,
  elapsed = 0,
  impact = false,
) {
  const p = this.player;
  const style = WB.styles[this.warriorStyle];
  const { angle, spread, radius, dmg, knock, heavy, resolveReady } = swing;

  const katanaOwnedNow = isKatanaRun(this);
  this.counter.swing(this, angle);
  const bladeEdgeOwned =
    katanaOwnedNow && swing.bladeLevel >= WB.bladeEdge.level;
  const chainOwned =
    katanaOwnedNow && swing.bladeLevel >= WB.katanaChain.level;
  const hits = this.meleeSwing({
    snapshot: swing.snapshot,
    stagger: swing.stagger,
    angle,
    spread,
    radius,
    dmg,
    knock,
    color: heavy ? "#ffd24a" : style.color,
    particleColor: heavy ? "#ffe8a3" : style.particle,
    weapon: this.warriorStyle,
    preciseSector: this.warriorStyle === "katana",
    ...(bladeEdgeOwned ? {
      damageAtDistance: (base: number, distance: number) =>
        warriorBladeEdgeDamage(base, isWarriorBladeEdgeOuter(distance, radius)),
    } : {}),
    ...(heavy ? { heavy: true } : {}),
    ...(impact ? { impact: true, life: WB.leapImpactLife } : {}),
    ...(this.warriorStyle === "katana" ? { life: 0.167 } : {}),
    shake: this.warriorStyle === "katana" ? 1 : heavy ? 3 : 2,
  });
  if (resolveReady && hits.length) {
    this.warriorEchoes.push({
      snapshot: swing.snapshot,
      t: WB.resolveEchoDelay,
      angle,
      spread,
      radius,
      dmg: warriorEchoDamage(dmg),
      spin: false,
    });
    this.warriorResolveT = 0;
  }

  // 斩势（v229）：太刀普通挥砍命中积势；主动居合走 warriorIaiRelease 自行消耗势能，
  // 不经过这里，因此不会「居合又给自己积势」。
  if (katanaOwnedNow) {
    if (hits.length) {
      warriorIaiGainHit(this);
      if (this.wavePhase === "fight") this.ultimate.charge.gain(WB.ultimate.swing);
    }
    this.ultimate.blades?.fan(this, "swing", angle, radius, hits);
  }

  if (heavy) {
    if (hits.length) {
      this.tutorialHeavyDone = true;
      // 破甲：重斩命中后护甲 −40%，持续 4 秒
      if ((p.upCounts["破甲"] || 0) > 0) {
        for (const e of hits) {
          if (e.dead) continue;
          applyDefenseReduction(e, { source: "破甲", kind: "armorRatio",
            remaining: WB.heavyArmorBreakT, ratio: WB.heavyArmorBreakPct });
        }
      }
    }
    // 三倍远距索敌允许刀身落空时照常发波。
    spawnWarriorHeavyWaves.call(this, angle, swing.snapshot);
  }

  // 连斩（Lv.7）：每次普攻至少命中 1 个敌人，20% 概率立即重置间隔，最多连 2 次。
  // 新体系已移除旧卡的 3% 回血；达到上限后必须走完一次正常间隔才归零。
  let resetCd = false;
  if (
    chainOwned &&
    hits.length &&
    this.warriorChainCount < WB.katanaChain.maxChain &&
    Math.random() < WB.katanaChain.chance
  ) {
    this.warriorChainCount++;
    resetCd = true;
  } else {
    // 没触发（含达到上限、未命中、未解锁）：链结束，重新计数
    this.warriorChainCount = 0;
  }

  if (
    this.tutorialMode &&
    this.tutorialProf === "warrior" &&
    this.tutorialStep === 3 &&
    hits.length >= 2
  )
    this.tutorialProfDone = true;

  p.fireCd = resetCd
    ? 0
    : Math.max(0, (1 / warriorSwingRate(this)) *
      (heavy ? WB.heavyIntervalMul : 1) - elapsed);
}
