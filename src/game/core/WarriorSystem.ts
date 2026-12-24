import {
  WARRIOR_BALANCE as WB,
  dashRechargeSeconds,
  warriorTriDashCd,
} from "../data/warriorBalance";
import { WORLD, clamp } from "../data/constants";
import { KNOCK, KNOCK_DAMP } from "../data/knockback";
import { currentHealingEfficiency } from "./CombatSystem";
import type { GameCore } from "./GameCore";
import type { Enemy, IaiEventRecord, Point, WarriorIaiRushState } from "./types";
import type { MeleeSwingOptions } from "./MeleeSystem";
import { PLAYER_ATTACK_PROFILES as PA } from "../data/attackProfiles";
import { warriorFlowDamageMultiplier, warriorWaveDamage, warriorWaveHitDamage, warriorLeapDamage,
  warriorTriDamage, warriorDashDamage as warriorDashHitDamage, warriorResolvedDamage, warriorEchoDamage } from "./DamageMath";

interface WarriorSwingSnapshot {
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
    for (const e of hits)
      if (!e.boss) e.stunT = Math.max(e.stunT ?? 0, WB.triDash.stunT);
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

function flowOwned(core: GameCore): boolean {
  return (core.player.upCounts["流·初"] || 0) > 0;
}

/** 当前流派可见的流上限：L3 > L2 > L1 > 无。 */
export function warriorFlowCap(core: GameCore): number {
  const p = core.player;
  if (!flowOwned(core)) return 0;
  if ((p.upCounts["流·极"] || 0) > 0) return WB.flow.cap3;
  if ((p.upCounts["流·续"] || 0) > 0) return WB.flow.cap2;
  return WB.flow.cap1;
}

function flowDuration(core: GameCore): number {
  return (core.player.upCounts["流·续"] || 0) > 0
    ? WB.flow.duration2
    : WB.flow.duration1;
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
  return (core.player.upCounts["居合"] || 0) > 0;
}

/** 势上限：核心 8；「居合·迅」作为可选增幅再 +4。 */
export function warriorIaiCap(core: GameCore): number {
  if (!iaiOwned(core)) return 0;
  return (
    WB.iai.cap +
    ((core.player.upCounts["居合·迅"] || 0) > 0 ? WB.iai.capBonus : 0)
  );
}

/** 每层势距离：1 级 90px → 20 级 50px 线性；「居合·迅」再减 10。 */
export function warriorIaiStep(core: GameCore): number {
  const lvl = Math.max(1, Math.min(20, core.player.lvl));
  const t = (lvl - 1) / 19;
  const base = WB.iai.stepLv1 + (WB.iai.stepLv20 - WB.iai.stepLv1) * t;
  return (
    base -
    ((core.player.upCounts["居合·迅"] || 0) > 0
      ? WB.iai.stepReduction
      : 0)
  );
}

/**
 * 势能统一累积入口（行势与斩势共用同一个槽，地位平等）。
 * 满层后清空余量，避免释放后立刻又攒出零头。
 */
export function warriorIaiGainDistance(core: GameCore, px: number): void {
  const cap = warriorIaiCap(core);
  if (cap <= 0 || core.warriorIaiStacks >= cap) return;
  const step = warriorIaiStep(core);
  core.warriorIaiDist += px;
  while (core.warriorIaiDist >= step && core.warriorIaiStacks < cap) {
    core.warriorIaiDist -= step;
    core.warriorIaiStacks++;
  }
  if (core.warriorIaiStacks >= cap) core.warriorIaiDist = 0;
}

/** 斩势：太刀普通挥砍命中（至少 1 敌）积势；换算成 step px 走统一累积。 */
export function warriorIaiGainHit(core: GameCore): void {
  if (warriorIaiCap(core) <= 0) return;
  warriorIaiGainDistance(core, warriorIaiStep(core) * WB.iai.hitGain);
}

/** 「流」只增幅居合斩伤害（不再给普通挥砍/冲刺路径通用增伤）。 */
function flowIaiMul(core: GameCore): number {
  return warriorFlowDamageMultiplier(core.warriorFlowStacks, flowOwned(core));
}

/** 破围：以玩家为圆心、攻击距离+e.r 内同时有 ≥3 敌（不看朝向，不是身体接触）。 */
function warriorBreakoutActive(core: GameCore): boolean {
  const p = core.player;
  if ((p.upCounts["破围"] || 0) === 0) return false;
  let nearby = 0;
  for (const e of core.enemies) {
    if (e.dead) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) <= p.attackRange + e.r) nearby++;
  }
  return nearby >= WB.breakoutCount;
}

/** 读取释放方向：八向移动输入优先（触控摇杆同键盘），无输入时回退角色当前朝向。 */
function iaiReleaseDirection(core: GameCore): { dx: number; dy: number } {
  const kb = core.keybinds;
  let mx = core.moveX;
  let my = core.moveY;
  if (!mx && !my) {
    mx =
      (core.keys[kb.right] || core.keys["arrowright"] ? 1 : 0) -
      (core.keys[kb.left] || core.keys["arrowleft"] ? 1 : 0);
    my =
      (core.keys[kb.down] || core.keys["arrowdown"] ? 1 : 0) -
      (core.keys[kb.up] || core.keys["arrowup"] ? 1 : 0);
  }
  if (mx || my) return { dx: mx, dy: my };
  const p = core.player;
  return p.dx || p.dy ? { dx: p.dx, dy: p.dy } : { dx: 1, dy: 0 };
}

/**
 * 主动释放居合（M1/M2：冲刺键与「居合」键为同一命令的两个输入别名）。
 *
 * - 势未满、未持有「居合」、非战斗态（暂停/面板/休整）、跃击中、
 *   普通冲刺中或已在居合冲刺中时直接拒绝（未满势的普通冲刺兜底
 *   由 PlayerSystem 的分流处理，不走本命令）；
 * - 释放成功立即消耗全部势能，方向在此时锁定（移动输入优先的八向，
 *   无输入回退角色最后非零朝向，对角归一化），中途不转向；
 * - 攻击快照在释放时固化（伤害/击退/居合·极/流消耗/流层/流上限），
 *   全路径扫掠在 updateWarriorIaiRush 逐固定步结算，仍走
 *   PA.warriorIai → hurtEnemy 管线，每目标每次居合只结算一次；
 * - 每次释放建立唯一事件记录（起点/方向/层数），冲刺中逐段填命中、
 *   结束回填终点后写入 warriorIaiEvents，供五大流派读取。
 */
export function warriorIaiRelease(this: GameCore): boolean {
  if (this.prof !== "warrior" || this.warriorStyle !== "katana") return false;
  if (
    this.state !== "play" ||
    this.bpMode !== null ||
    this.wavePhase !== "fight"
  )
    return false;
  if (this.warriorLeapState || this.inIaiStep) return false;
  if (this.player.dashT > 0) return false;
  const cap = warriorIaiCap(this);
  if (cap <= 0 || this.warriorIaiStacks < cap) return false;
  const p = this.player;
  const raw = iaiReleaseDirection(this);
  const len = Math.hypot(raw.dx, raw.dy) || 1;
  const dx = raw.dx / len;
  const dy = raw.dy / len;
  const angle = Math.atan2(dy, dx);

  // 释放即消耗：势能整槽清零（含移动余量），追加/流派不得再消费。
  const stacks = this.warriorIaiStacks;
  this.warriorIaiStacks = 0;
  this.warriorIaiDist = 0;
  // 释放后锁定方向：角色朝向同步为本次冲刺方向，冲刺中不再被移动输入改写。
  p.dx = dx;
  p.dy = dy;

  // 攻击快照：伤害/击退/流派状态在释放时固化，冲刺过程中不再读取变动状态。
  const style = WB.styles.katana;
  const greatIai = (p.upCounts["居合·极"] || 0) > 0;
  const flowConsume =
    (p.upCounts["流·极"] || 0) > 0 &&
    this.warriorFlowStacks >= WB.flow.cap3;
  const breakout = warriorBreakoutActive(this);
  const flowIai = flowIaiMul(this);
  const dmg = warriorResolvedDamage(
    warriorSwingDamage(this),
    false,
    breakout,
    cap,
    flowIai,
    flowConsume,
  );
  const knock =
    style.knock *
    (breakout ? WB.breakoutKnockMul : 1) *
    (greatIai ? WB.iai.upgradeKnockMul : WB.iai.spinKnockMul);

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
    followUps: 0,
  };
  // 生效后独占位移，清除先前受击留下的推力，避免与锁定路径叠加。
  this.playerKnockT = this.playerKnockVx = this.playerKnockVy = 0;
  this.warriorIaiRush = {
    dx,
    dy,
    angle,
    fromX: p.x,
    fromY: p.y,
    traveled: 0,
    t: 0,
    dmg,
    knock: knock * KNOCK_DAMP,
    greatIai,
    flowConsume,
    flowOwned: flowOwned(this),
    flowCap: flowOwned(this) ? warriorFlowCap(this) : 0,
    record,
  };
  return true;
}

/**
 * M1/M2 居合真实冲刺推进：由 updatePlayer 在跃击推进之后调用。
 * 位移归本状态独占；每步做世界边界 clamp（贴墙即停，不越界、不虚增距离）；
 * 每个固定步对「上一位置 → 新位置」的真实线段做连续扫掠命中（每目标一次），
 * 到达终点/时长结束 → 收尾（回填终点、每事件一次流结算、事件入列）。
 */
export function updateWarriorIaiRush(this: GameCore, dt: number) {
  const rush = this.warriorIaiRush;
  if (!rush) return;
  rush.t += dt;
  const p = this.player;
  const speed = WB.iai.rushDist / WB.iai.rushDuration;
  const step = Math.min(speed * dt, WB.iai.rushDist - rush.traveled);
  const prevX = p.x;
  const prevY = p.y;
  const cx = clamp(prevX + rush.dx * step, 24, WORLD.w - 24);
  const cy = clamp(prevY + rush.dy * step, 24, WORLD.h - 24);
  rush.traveled += Math.hypot(cx - prevX, cy - prevY);
  p.x = cx;
  p.y = cy;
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
  for (const e of core.enemies) {
    if (e.dead) continue;
    if (rush.record.hits.some((h) => h.enemy === e)) continue;
    if (
      pointSegmentDistance(e.x, e.y, x1, y1, x2, y2) >
      WB.iai.pathHalfWidth + e.r
    )
      continue;
    const before = e.hp;
    if (rush.knock && !e.boss && !e.noKnock) {
      e.kx = rush.dx * rush.knock;
      e.ky = rush.dy * rush.knock;
    }
    core.hurtEnemy(e, rush.dmg, 0, 0, {
      src: "iai",
      ...PA.warriorIai,
      iaiHit: true,
    });
    if (rush.greatIai) {
      e.armorBreakT = WB.iai.upgradeArmorBreakT;
      e.armorBreakPct = WB.iai.upgradeArmorBreakPct;
    }
    const after = e.hp;
    rush.record.hits.push({
      enemy: e,
      hpLost: Math.max(0, Math.min(before, before - after)),
      killed: e.dead || after <= 0,
    });
  }
}

/** 冲刺收尾：先清状态（先例 landWarriorLeap），回填终点，每事件一次流结算后入列。 */
function settleWarriorIaiRush(core: GameCore, rush: WarriorIaiRushState) {
  core.warriorIaiLanded = true;
  core.warriorIaiRush = null;
  const p = core.player;
  const record = rush.record;
  record.endX = p.x;
  record.endY = p.y;
  // M3 表现：固化最后一段真实路径供月弧消散段绘制（只读，不参与判定）。
  core.warriorIaiTrailRelease = {
    x1: record.x,
    y1: record.y,
    x2: p.x,
    y2: p.y,
    angle: rush.angle,
    endT: core.time,
  };
  // 流消耗/补层/锐势窗口：每事件只处理一次，且在确有命中时。
  if (record.hits.length) {
    if (rush.flowConsume) {
      core.warriorFlowStacks = Math.max(
        0,
        core.warriorFlowStacks - WB.flow.iaiConsumeStacks,
      );
      p.hp = Math.min(
        p.maxhp,
        p.hp + p.maxhp * WB.flow.iaiConsumeHeal * currentHealingEfficiency(core),
      );
      core.warriorFlowT = flowDuration(core);
    }
    if (rush.flowOwned) {
      core.warriorFlowStacks = Math.min(
        rush.flowCap,
        core.warriorFlowStacks + WB.iai.flowGain,
      );
      core.warriorFlowT = flowDuration(core);
    }
    core.warriorIaiHasteT = WB.iai.hasteWindow;
  }
  core.warriorIaiEvents.push(record);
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

function pointSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(
    0,
    Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2),
  );
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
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
    if (e.dead) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > range) continue;
    let count = 0;
    for (const o of core.enemies) {
      if (o.dead) continue;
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
 * - 三段斩第三段（triStage3）：消费第 3 个独立冲刺槽；无目标时也原地起跳；
 *   落地附带眩晕、推进三段循环，并开启 0.8s 落地无敌。
 */
export function warriorLeap(
  this: GameCore,
  opts?: { triStage3?: boolean },
): boolean {
  const p = this.player;
  const tri = opts?.triStage3 === true;
  if (
    this.state !== "play" ||
    this.prof !== "warrior" ||
    this.warriorStyle !== "greatsword" ||
    this.warriorLeapState ||
    p.dashT > 0
  )
    return false;
  if (tri) {
    if (!warriorTriStage3(this)) return false;
    if (this.warriorTriSlotRe[2] > 0) return false;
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
  if (tri) {
    // 三段斩第三段消费第 3 个独立冲刺槽。
    this.warriorTriSlotRe[2] = warriorTriDashCd(p.dashMax, p.lvl);
    p.dashCharges = 0;
    p.dashRe = 0;
  } else {
    const dchMax = 1 + p.dashChargeLv;
    p.dashCharges = Math.max(0, p.dashCharges - 1);
    if (p.dashCharges < dchMax && p.dashRe <= 0)
      p.dashRe = dashRechargeSeconds(p);
  }
  if (this.tutorialMode) this.tutorialDashed = true;
  const style = WB.styles[this.warriorStyle];
  beginWarriorLeap(
    this,
    point,
    {
      kind: "leap",
      impact: {
        attackProfile: tri ? PA.warriorTri : PA.warriorLeap,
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

/** 重斩挥出后生成平推剑气；持裂地时改为四斜向强化剑气。 */
function spawnWarriorHeavyWaves(this: GameCore, angle: number): void {
  const p = this.player;
  if ((p.upCounts["裂地"] || 0) > 0) {
    const cfg = WB.energyWaves.fissure;
    const sharedHit: Enemy[] = [];
    for (const dir of [
      (-3 * Math.PI) / 4,
      -Math.PI / 4,
      Math.PI / 4,
      (3 * Math.PI) / 4,
    ]) {
      this.warriorWaves.push({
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
        dmg: warriorWaveDamage(p.damage, "fissure"),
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
      dmg: warriorWaveDamage(p.damage, "qi"),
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
    for (const e of this.enemies) {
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
      this.hurtEnemy(e, warriorWaveHitDamage(w.dmg, w.kind === "fissure", (e.armorBreakT ?? 0) > 0), cos * w.knock, sin * w.knock, {
        origin: w,
        src: w.kind === "qi" ? "qi" : "fissure",
        ...(w.kind === "qi" ? PA.qi : PA.fissure),
      });
      if (!e.boss && w.stun > 0) e.stunT = Math.max(e.stunT ?? 0, w.stun);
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

/** 斩浪：冲刺路径上每个敌人各吃一次 100% 伤害，不叠流、不触发重斩。 */
export function warriorDashDamage(
  this: GameCore,
  fromX: number,
  fromY: number,
): void {
  const p = this.player;
  if (this.prof !== "warrior" || (p.upCounts["斩浪"] || 0) === 0) return;
  const style = WB.styles[this.warriorStyle];
  const dmg = warriorDashHitDamage(p.damage);
  for (const e of this.enemies) {
    if (e.dead) continue;
    if (pointSegmentDistance(e.x, e.y, fromX, fromY, p.x, p.y) > 12 + e.r)
      continue;
    this.hurtEnemy(e, dmg, 0, 0, {
      src: "melee",
      ...PA.warriorDash,
    });
  }
  this.warriorQi.push({
    x1: fromX,
    y1: fromY,
    x2: p.x,
    y2: p.y,
    t: 0.42,
    max: 0.42,
    c: style.trail,
    kind: "dash",
  });
  // 路径火花：沿冲刺方向两侧交替甩出，强化「这一刀划过去」的体感。
  const dx = p.x - fromX;
  const dy = p.y - fromY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 0; i < 12; i++) {
    const k = (i + 1) / 13;
    const side = i % 2 === 0 ? 1 : -1;
    const speed = 30 + (i % 3) * 18;
    this.parts.push({
      x: fromX + dx * k,
      y: fromY + dy * k,
      vx: nx * side * speed,
      vy: ny * side * speed,
      life: 0.22 + (i % 4) * 0.04,
      c: i % 3 === 0 ? "#ffffff" : style.particle,
    });
  }
}

/**
 * 连闪·破空：冲刺穿过敌人时减速并返还冷却；无论是否命中都开启 2 秒锐势窗口。
 * 不造成伤害——路径伤害仍归「斩浪」，两者可以同时持有。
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
    if (e.dead) continue;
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
  const flowSpeed = (p.upCounts["流·续"] || 0) > 0
    ? 1 + WB.flow.atkSpeedPerStack * core.warriorFlowStacks
    : 1;
  const haste =
    (core.warriorLeapHasteT > 0 ? 1 + WB.leapHasteMul : 1) *
    (core.warriorIaiHasteT > 0 ? 1 + WB.iai.hasteMul : 1);
  return p.fireRate * flowSpeed * haste;
}

/**
 * 战士自动挥砍 + 流/重斩/共享卡核心链。
 *
 * 由 AttackSystem 每帧调用（与射手共用 p.fireCd）。扇形命中走 `meleeSwing`，
 * 所有伤害都是 `form: "melee"`。
 */
export function updateWarriorCombat(this: GameCore, dt: number) {
  if (this.prof !== "warrior") return;
  const p = this.player;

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
  if (this.warriorIaiHasteT > 0)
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

  // 流计时：断档清空
  if (this.warriorFlowT > 0) {
    this.warriorFlowT = Math.max(0, this.warriorFlowT - dt);
    if (this.warriorFlowT === 0) this.warriorFlowStacks = 0;
  }

  // 残心·残影追击：延迟 0.25s 的第二刀；不叠流、不触发重斩/连斩。
  for (let i = this.warriorEchoes.length - 1; i >= 0; i--) {
    const echo = this.warriorEchoes[i];
    echo.t -= dt;
    if (echo.t > 0) continue;
    this.warriorEchoes.splice(i, 1);
    this.meleeSwing({
      attackProfile: PA.warriorEcho,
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
  if (this.inIaiStep) return;
  const leap = this.warriorLeapState;
  if (leap) {
    if (leap.elapsed >= WB.leapWindup + WB.leapFall)
      landWarriorLeap(this, leap);
    return;
  }
  if (p.fireCd > 0) return;

  const style = WB.styles[this.warriorStyle];
  // 剑气让自动挥砍能朝更远的敌人挥出第三段波面；挥砍半径仍用 attackRange。
  const targetRange =
    p.attackRange *
    ((p.upCounts["剑气"] || 0) > 0
      ? WB.energyWaves.qi.targetRangeMul
      : 1);
  const target = this.nearestEnemy(p.x, p.y, targetRange);
  if (!target) {
    p.fireCd = 0.06;
    return;
  }
  const angle = Math.atan2(target.y - p.y, target.x - p.x);
  // 重斩是大剑流派的核心机制；太刀只走流，不出重斩。
  // 大剑版连闪：冲刺后的下一刀也按重斩结算，但不推进自然重斩计数。
  const naturalHeavy =
    this.warriorStyle === "greatsword" &&
    (this.warriorSwingCount + 1) % WB.heavyEvery === 0;
  const dashHeavy =
    this.warriorStyle === "greatsword" && this.warriorHeavyReadyT > 0;
  const heavy = naturalHeavy || dashHeavy;
  if (!dashHeavy)
    this.warriorSwingCount = (this.warriorSwingCount + 1) % WB.heavyEvery;
  if (dashHeavy) this.warriorHeavyReadyT = 0;

  // 破围：以玩家为圆心、攻击距离+e.r 内同时有 ≥3 敌（不看朝向，不是身体接触）。
  const breakout = warriorBreakoutActive(this);

  const resolveReady = this.warriorResolveT > 0;
  // 居合改为主动释放（v229）：普通挥砍不再触发居合，势满后按「居合」键走 warriorIaiRelease。
  // #178：基准伤害统一走 warriorSwingDamage（面板显示同一个函数），
  // 条件倍率在外层相乘，避免「面板值」与「实战值」两处公式各自漂移。
  const dmg = warriorResolvedDamage(warriorSwingDamage(this), heavy, breakout, null, 1, false);
  const radius =
    p.attackRange *
    (heavy ? WB.heavyRangeMul : 1);
  const knock =
    style.knock *
    (heavy ? WB.heavyKnockMul : 1) *
    (breakout ? WB.breakoutKnockMul : 1);
  // 普通挥砍保留前方扇形（重斩同）；居合的方向扇形只由主动释放产生。
  const spread = style.spread;

  const swing: WarriorSwingSnapshot = {
    angle, spread, radius, dmg, knock: knock * KNOCK_DAMP,
    heavy, resolveReady,
  };
  resolveWarriorSwing.call(this, swing);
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

  const hits = this.meleeSwing({
    angle,
    spread,
    radius,
    dmg,
    knock,
    color: heavy ? "#ffd24a" : style.color,
    particleColor: heavy ? "#ffe8a3" : style.particle,
    weapon: this.warriorStyle,
    preciseSector: this.warriorStyle === "katana",
    ...(heavy ? { heavy: true } : {}),
    ...(impact ? { impact: true, life: WB.leapImpactLife } : {}),
    ...(this.warriorStyle === "katana" ? { life: 0.167 } : {}),
    shake: heavy ? 3 : 2,
  });
  if (resolveReady && hits.length) {
    this.warriorEchoes.push({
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
  if (this.warriorStyle === "katana" && hits.length)
    warriorIaiGainHit(this);

  if (heavy) {
    if (hits.length) {
      this.tutorialHeavyDone = true;
      // 破甲：重斩命中后护甲 −40%，持续 4 秒
      if ((p.upCounts["破甲"] || 0) > 0) {
        for (const e of hits) {
          e.armorBreakT = WB.heavyArmorBreakT;
          e.armorBreakPct = WB.heavyArmorBreakPct;
        }
      }
    }
    // 剑气/裂地不依赖挥砍命中：索敌翻倍后，第三段可以朝远敌空挥出波面。
    spawnWarriorHeavyWaves.call(this, angle);
  }

  // 流：命中叠层；只增幅居合，不再触发独立 3 秒爆发。
  if (flowOwned(this) && hits.length) {
    const cap = warriorFlowCap(this);
    this.warriorFlowStacks = Math.min(cap, this.warriorFlowStacks + 1);
    this.warriorFlowT = flowDuration(this);
  }

  // 连斩：每次挥砍只要至少命中 1 个敌人，30% 重置间隔并回 3% 生命。
  // #179：单次链式最多连 lianZhanMaxChain 次（用户裁决 3）。达到上限后必须
  // 走完一次正常间隔（即下一次挥砍没触发连斩）才归零，节奏因此可预期。
  let resetCd = false;
  if (
    (p.upCounts["连斩"] || 0) > 0 &&
    hits.length &&
    this.warriorChainCount < WB.lianZhanMaxChain &&
    Math.random() < WB.lianZhanChance
  ) {
    const heal = p.maxhp * WB.lianZhanHeal * currentHealingEfficiency(this);
    p.hp = Math.min(p.maxhp, p.hp + heal);
    this.warriorChainCount++;
    resetCd = true;
  } else {
    // 没触发（含达到上限、未命中、未学卡）：链结束，重新计数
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
