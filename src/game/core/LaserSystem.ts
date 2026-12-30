import { LASER as LB, LASER_UPGRADES, LASER_XP, createLaserState, equippedLaserUpgrades, getLaserAim } from "../data/laser";
import type { LaserAim, LaserAuxSample, LaserExposure, LaserLane, LaserLine, LaserUpgradeId } from "../data/laser";
import { LASER_DAMAGE as LD } from "../data/combatBalance";
import { WORLD } from "../data/constants";
import { getPlayerCombatStats } from "./CombatStats";
import {
  damageBeforeCritical, guardedHitPower, laserAuxDps, laserDps, laserEscapeDamage, laserExposureDamage,
  laserFocusMultiplier, laserFocusPenetration, laserLaneDamage, laserPierceMultiplier, laserPierceRetention, laserPulseDamage,
} from "./DamageMath";
import { currentHealingEfficiency } from "./CombatSystem";
import { canCollideWithEnemy, canHitEnemy, canTargetEnemy } from "./EnemyDamageApplication";
import { shooterUpgradePool } from "./ShooterUpgrades";
import type { GameCore } from "./GameCore";
import { PLAYER_ATTACK_PROFILES as PA } from "../data/attackProfiles";
import type { AttackProfile, CombatStatsSnapshot, Enemy } from "./types";

const has = (core: GameCore, name: string) => (core.player.upCounts[name] ?? 0) > 0;
const upgraded = (core: GameCore, id: LaserUpgradeId) => equippedLaserUpgrades(core).includes(id);
const EPSILON = 1e-9;
export const laserCycleDps = (core: GameCore) =>
  laserDps(core.player, core.laser.phase === "idle" ? core.laserLevel : core.laser.cycleLevel);
export const laserRange = (core: GameCore, p = core.player) => p.attackRange * (upgraded(core, "long") ? 1.25 : 1);
export const laserDuration = (core: GameCore) => upgraded(core, "capacitor") ? LB.capacitorDuration : LB.duration;
/** 快速回充在收束时取已得配件，不回写已开出的光束。先扣回收，再按效率缩短。 */
export const laserRecharge = (core: GameCore, recovered = 0, p = core.player) => Math.max(
  LB.minRecharge,
  ((core.laserUpgrades.includes("cooling") ? 0.2 : LB.recharge) - recovered) /
    (1 + (p.laserRechargeEfficiency ?? 0)),
);
export const laserBeamCount = (core: GameCore) => upgraded(core, "triple") ? 3 : 1;
export const laserWidth = (core: GameCore) => LB.width * core.player.area * (upgraded(core, "wide") ? 1.5 : 1);

function angleDifference(a: number, b: number) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

/** 矩形束身＋圆形端点；按沿束距离排序，决定贯穿衰减。 */
function lineHits(core: GameCore, line: LaserLine): Enemy[] {
  const dx = line.x2 - line.x, dy = line.y2 - line.y;
  const length2 = dx * dx + dy * dy;
  if (length2 <= 0) return [];
  const along = (e: Enemy) => ((e.x - line.x) * dx + (e.y - line.y) * dy) / length2;
  return core.enemies.filter(e => {
    // 转场中的首领仍挡在原处，沿途贯穿衰减照算，实际命中另查。
    if (!canCollideWithEnemy(core, e)) return false;
    const t = Math.max(0, Math.min(1, along(e)));
    return Math.hypot(e.x - line.x - t * dx, e.y - line.y - t * dy) <= e.r + line.width / 2;
  }).sort((a, b) => along(a) - along(b));
}

function makeLine(core: GameCore, x: number, y: number, angle: number, length: number,
  kind: LaserLine["kind"], dps: number, stats: Readonly<CombatStatsSnapshot>, life = 0): LaserLine {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  // 束身到达世界边界即结束，与真实碰撞线完全共用。
  const edgeX = dx > 0 ? (WORLD.w - x) / dx : dx < 0 ? -x / dx : Infinity;
  const edgeY = dy > 0 ? (WORLD.h - y) / dy : dy < 0 ? -y / dy : Infinity;
  const reach = Math.max(0, Math.min(length, edgeX, edgeY));
  return { x, y, x2: x + dx * reach, y2: y + dy * reach,
    width: laserWidth(core), kind, dps, t: life, max: life,
    stats, lane: 0 };
}

function activeAims(core: GameCore): { lane: LaserLane; aim: LaserAim }[] {
  const lanes: LaserLane[] = laserBeamCount(core) === 3 ? [0, -1, 1] : [0];
  return lanes.map(lane => ({ lane, aim: getLaserAim(core.laser, lane) }));
}

/** 先保留有效且不同的锁定，再为剩余束找空闲目标；不足时允许集火。 */
function selectTargets(core: GameCore) {
  const p = core.player, range = laserRange(core);
  const distance = (e: Enemy) => (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
  const candidates = core.enemies.filter(e => canTargetEnemy(core, e) && distance(e) <= range * range)
    .sort((a, b) => distance(a) - distance(b));
  const valid = new Set(candidates);
  const claimed = new Set<Enemy>();
  const pending: LaserAim[] = [];
  for (const { aim } of activeAims(core)) {
    if (aim.target && valid.has(aim.target) && !claimed.has(aim.target)) claimed.add(aim.target);
    else pending.push(aim);
  }
  for (const aim of pending) {
    const next = candidates.find(e => !claimed.has(e)) ??
      (aim.target && valid.has(aim.target) ? aim.target : candidates[0] ?? null);
    // 猎手接力在击杀时清 target 并保留部分焦点；普通失锁则清空。
    if (aim.target && aim.target !== next) { aim.focus = 0; aim.focusMiss = 0; }
    aim.target = next;
    if (next) claimed.add(next);
  }
}

/** 每束由自身方向决定枪口位置，允许同时向前、后、侧面发射。 */
function mainLines(core: GameCore): LaserLine[] {
  const p = core.player, stats = getPlayerCombatStats(p), dps = laserCycleDps(core);
  return activeAims(core).filter(({ aim }) => aim.aimReady).map(({ lane, aim }) => ({
    ...makeLine(core, p.x + Math.cos(aim.angle) * 7, p.y - 3 + Math.sin(aim.angle) * 7,
      aim.angle, Math.max(0, laserRange(core) - 7), "main", laserLaneDamage(dps, lane), stats),
    lane,
  }));
}

function addAux(core: GameCore, line: LaserLine) {
  const l = core.laser;
  if (l.aux.length >= LB.auxCap) l.aux.shift();
  l.aux.push(line);
}

function addExposure(batch: Map<Enemy, LaserExposure[]>, e: Enemy, rawAmount: number,
  line: LaserLine, armorPen: number) {
  if (rawAmount <= 0) return;
  const parts = batch.get(e) ?? [];
  appendExposure(parts, rawAmount, line, armorPen);
  batch.set(e, parts);
}

/** 只有属性、穿甲和实际起点都相同的份额才可合并。目标朝向在结算时读取。 */
function appendExposure(parts: LaserExposure[], rawAmount: number,
  line: Pick<LaserLine, "x" | "y" | "stats">, armorPen: number) {
  const last = parts.at(-1);
  const { x, y, stats } = line;
  if (last && last.attackerStats === stats && last.armorPen === armorPen &&
      last.origin.x === x && last.origin.y === y) last.rawAmount += rawAmount;
  else parts.push({ rawAmount, origin: { x, y }, attackerStats: stats, armorPen });
}

/** 各段独立读取属性、暴伤与穿甲。一次应用，只有主束能共享本目标的暴击。 */
function laserParts(parts: LaserExposure[], profile: AttackProfile, shareCritical: boolean) {
  const first = parts[0];
  return {
    origin: first.origin, attackerStats: first.attackerStats, armorPen: first.armorPen,
    components: parts.slice(1).map(part => ({ ...profile, ...part, inheritBonuses: true, shareCritical })),
  };
}

function recordDamage(core: GameCore, e: Enemy, damage: number, crit: boolean) {
  if (damage <= 0) return;
  const l = core.laser;
  const text = l.texts.get(e) ?? { amount: 0, crit: false, next: core.time + LB.textInterval };
  text.amount += damage;
  text.crit ||= crit;
  l.texts.set(e, text);
}

function flushTexts(core: GameCore) {
  for (const [e, entry] of core.laser.texts) {
    if (core.time < entry.next && !e.dead) continue;
    core.addText(e.x, e.y - e.r - 3, Math.max(1, Math.round(entry.amount)),
      entry.crit ? "#ffd24a" : "#bafaff", entry.crit);
    core.laser.texts.delete(e);
  }
}

/** 主束一目标每 0.4s 一个暴击/命中特效窗口；附属束没有触发收益。 */
function settleMain(core: GameCore) {
  const l = core.laser, p = core.player;
  let healed = 0;
  for (const [e, parts] of l.pendingMain) {
    if (!canHitEnemy(core, e)) continue;
    let proc = l.procs.get(e);
    const ready = !proc || core.time + EPSILON >= proc.next;
    if (ready) {
      proc = { next: core.time + LB.procInterval, crit: Math.random() < p.crit };
      l.procs.set(e, proc);
    }
    const pressure = ready && has(core, "光压退敌") ? LB.pressureKnock : 0;
    const distance = Math.hypot(e.x - p.x, e.y - p.y) || 1;
    const result = core.hurtEnemy(e, parts[0].rawAmount, (e.x - p.x) / distance * pressure,
      (e.y - p.y) / distance * pressure, {
        src: "laser", ...PA.laserMain, continuous: true,
        critical: proc?.crit ?? false, noOnHit: !ready, noChain: !ready,
        noLifesteal: true, silent: true, ...laserParts(parts, PA.laserMain, true),
      });
    if (!result) continue;
    recordDamage(core, e, result.effectiveHpLoss, result.isCritical);
    // 实际 HP 损失决定吸血；整把武器共享 2% 最大生命/秒预算（随深渊腐化衰减），多目标不能突破。
    const heal = Math.min(l.healBudget, Math.max(0, p.maxhp - p.hp),
      result.effectiveHpLoss * p.lifesteal * LD.lifesteal * currentHealingEfficiency(core));
    p.hp = Math.min(p.maxhp, p.hp + heal);
    l.healBudget -= heal;
    healed += heal;
    if (result.killed) {
      if (has(core, "余能回收")) l.recycle = Math.min(LB.recycleCap, l.recycle + LB.recyclePerKill);
      for (const { aim } of activeAims(core)) if (aim.target === e) {
        aim.focus = has(core, "猎手接力") ? aim.focus * LD.focusRelay : 0;
        aim.target = null;
      }
    }
  }
  l.pendingMain.clear();
  if (healed > 0) l.heals.push({ at: core.time, amount: healed });
  for (const e of l.procs.keys()) if (e.dead) l.procs.delete(e);
}

function settleAux(core: GameCore) {
  for (const [e, samples] of core.laser.pendingAux) {
    if (!canHitEnemy(core, e)) continue;
    // 覆盖按原固定步，方向盾按结算时的位置与朝向。强段先到期时，弱段只补余下时间。
    if (e.guard) {
      const power = (s: LaserAuxSample) => guardedHitPower(s.power, e, s, PA.laserAux.type);
      samples.sort((a, b) => a.start - b.start || power(b) - power(a));
    }
    const parts: LaserExposure[] = [];
    let coveredUntil = 0;
    for (const sample of samples) {
      const from = Math.max(coveredUntil, sample.start);
      if (sample.end <= from + EPSILON) continue;
      appendExposure(parts, laserExposureDamage(sample.dps, sample.end - from), sample, 0);
      coveredUntil = sample.end;
    }
    if (!parts.length) continue;
    const result = core.hurtEnemy(e, parts[0].rawAmount, 0, 0, {
      src: "laser", ...PA.laserAux, continuous: true,
      noCrit: true, noOnHit: true, noChain: true, noLifesteal: true,
      fromExplode: true, silent: true, ...laserParts(parts, PA.laserAux, false),
    });
    if (result) recordDamage(core, e, result.effectiveHpLoss, false);
  }
  core.laser.pendingAux.clear();
}

function accumulateAux(core: GameCore, lines: { line: LaserLine; dt: number }[]) {
  if (!lines.length) return;
  // 只判断这一步实际覆盖了谁。保留所有候选，不能用采样时的方向盾提前淘汰弱段。
  const { auxTickT: start, pendingAux } = core.laser;
  const ranked = lines.filter(({ line, dt }) => line.dps > 0 && dt > EPSILON)
    .map(({ line, dt }) => ({ line, dt, power: damageBeforeCritical(line.dps, line.stats, PA.laserAux) }))
    .sort((a, b) => b.power - a.power);
  for (const { line, dt, power } of ranked) {
    const { x, y, dps, stats } = line;
    const sample = { x, y, dps, stats, power, start, end: start + dt };
    for (const e of lineHits(core, line)) {
      if (!canHitEnemy(core, e)) continue;
      const samples = pendingAux.get(e);
      if (samples) samples.push(sample);
      else pendingAux.set(e, [sample]);
    }
  }
}

function gainLaserXp(core: GameCore, seconds: number) {
  if (core.tutorialMode || core.laserLevel >= LASER_XP.length) return;
  const l = core.laser;
  const xp = Math.max(0, Math.min(seconds * LB.xpPerSecond, l.cycleXpCap - l.cycleXp));
  l.cycleXp += xp;
  if (l.cycleXp + EPSILON >= l.cycleXpCap) l.cycleXp = l.cycleXpCap;
  core.laserXp += xp;
  while (core.laserLevel < LASER_XP.length) {
    const need = LASER_XP[core.laserLevel - 1];
    if (need === null || core.laserXp + EPSILON < need) break;
    core.laserXp = Math.max(0, core.laserXp - need);
    core.laserLevel++;
    if (core.laserLevel >= 4) {
      const pool = shooterUpgradePool(LASER_UPGRADES, core.laserUpgrades, core.laserLevel, "triple", "cooling");
      if (!pool.length) throw new Error(`Laser upgrade pool empty at level ${core.laserLevel}`);
      const upgrade = pool.length === 1 ? pool[0] : pool[Math.floor(Math.random() * pool.length)];
      core.laserUpgrades.push(upgrade.id);
    }
    core.audio.beep(1046, 0.12, "triangle", 0.04, 200);
  }
  if (core.laserLevel >= LASER_XP.length) core.laserXp = 0;
}

function firePulse(core: GameCore) {
  const l = core.laser;
  const collapse = upgraded(core, "collapse");
  const melted: LaserAim[] = [];
  const retention = laserPierceRetention(upgraded(core, "pierce"), has(core, "偏振穿透"));
  const damage = new Map<Enemy, LaserExposure[]>();
  for (const beam of mainLines(core)) {
    const aim = getLaserAim(l, beam.lane);
    const meltdown = has(core, "熔断") && aim.focus >= 1;
    if (!meltdown && !collapse) continue;
    if (meltdown) melted.push(aim);
    const line: LaserLine = { ...beam, kind: "pulse", t: 0.12, max: 0.12, dps: 0,
      pulse: meltdown ? "meltdown" : "collapse" };
    const base = laserLaneDamage(laserPulseDamage(core.player, meltdown, collapse), line.lane ?? 0);
    lineHits(core, line).forEach((e, index) => {
      if (!canHitEnemy(core, e)) return;
      const raw = laserExposureDamage(base, 1, laserPierceMultiplier(retention, index));
      const pen = e === aim.target ? laserFocusPenetration(aim.focus, has(core, "锁相")) : 0;
      addExposure(damage, e, raw, line, pen);
    });
    addAux(core, line);
  }
  for (const [e, parts] of damage) {
    core.hurtEnemy(e, parts[0].rawAmount, 0, 0, { src: "laser", ...PA.laserPulse,
      ...laserParts(parts, PA.laserPulse, false), noCrit: true,
      noOnHit: true, noChain: true, noLifesteal: true, fromExplode: true });
  }
  for (const aim of melted) aim.focus = LD.meltdownRetention;
}

function emergencyScatter(core: GameCore) {
  const l = core.laser, p = core.player;
  if (l.escapeCd > 0 || !has(core, "紧急散射")) return;
  const target = core.nearestEnemy(p.x, p.y, LB.escapeRange, undefined, canTargetEnemy);
  if (!target) return;
  l.escapeCd = LB.escapeCooldown;
  const angle = Math.atan2(target.y - p.y, target.x - p.x);
  const stats = getPlayerCombatStats(p), damage = laserEscapeDamage(p);
  for (const e of [...core.enemies]) {
    if (!canHitEnemy(core, e)) continue;
    const distance = Math.hypot(e.x - p.x, e.y - p.y);
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    if (distance > LB.escapeRange + e.r || Math.abs(angleDifference(a, angle)) > LB.escapeArc / 2) continue;
    core.hurtEnemy(e, damage, Math.cos(a) * LB.escapeKnock, Math.sin(a) * LB.escapeKnock,
      { src: "laser", ...PA.laserScatter, attackerStats: stats, noCrit: true, noChain: true,
        noOnHit: true, noLifesteal: true, fromExplode: true });
  }
  for (const offset of [-LB.escapeArc / 2, 0, LB.escapeArc / 2]) {
    addAux(core, { ...makeLine(core, p.x, p.y - 3, angle + offset, LB.escapeRange,
      "pulse", 0, stats, 0.12), pulse: "scatter" });
  }
}

/** 从 PlayerSystem 的实际冲刺入口调用，按下但未成功冲刺不会触发。 */
export function laserDash(this: GameCore) {
  if (this.prof !== "shooter" || this.shooterWeapon !== "laser") return;
  if (this.wavePhase !== "fight" && !this.tutorialMode) return;
  const l = this.laser;
  if (l.phase === "channel" && has(this, "折光步")) {
    for (const line of mainLines(this))
      addAux(this, { ...line, kind: "echo", dps: laserAuxDps(line.dps, "echo"), t: LB.echoLife, max: LB.echoLife });
  }
  if (l.phase === "recharge" && has(this, "冷却滑行") && !l.dashCoolingUsed) {
    l.remaining *= LB.coolingDash;
    l.dashCoolingUsed = true;
  }
}

export function updateLaser(this: GameCore, dt: number) {
  if (this.prof !== "shooter" || this.shooterWeapon !== "laser") return;
  if (this.wavePhase !== "fight" && !this.tutorialMode) {
    if (this.laser.phase !== "idle" || this.laser.aux.length || this.laser.texts.size) {
      settleMain(this);
      settleAux(this);
      flushTexts(this);
      this.laser = createLaserState();
    }
    return;
  }
  const l = this.laser, p = this.player;
  l.lines = [];
  l.contacts = [];
  l.escapeCd = Math.max(0, l.escapeCd - dt);
  l.heals = l.heals.filter(entry => this.time - entry.at + EPSILON < 1);
  l.healBudget = Math.max(0, p.maxhp * LB.lifeStealHpPerSecond * currentHealingEfficiency(this) -
    l.heals.reduce((sum, entry) => sum + entry.amount, 0));
  const auxiliary = l.aux.map(line => ({ line, dt: Math.min(dt, line.t) }));
  for (const line of l.aux) line.t -= dt;
  l.aux = l.aux.filter(line => line.t > EPSILON);
  emergencyScatter(this);
  selectTargets(this);
  if (l.phase === "recharge") {
    // 最后一帧回充不能同时计为一帧照射。电容和快充时 78 步照射、12 步回充。
    l.remaining -= dt;
    if (l.remaining <= EPSILON) { l.remaining = 0; l.phase = "idle"; }
  } else if (l.phase === "idle" && l.target) {
    l.cycleLevel = this.laserLevel;
    l.cycleUpgrades = [...this.laserUpgrades];
    l.phase = "channel";
    l.remaining = l.total = laserDuration(this);
    l.cycleXp = 0;
    l.cycleXpCap = l.total * LB.xpPerSecond;
    l.tickT = 0;
    l.recycle = 0;
    l.dashCoolingUsed = false;
    l.afterglowT = 0;
  }
  accumulateAux(this, auxiliary);
  l.auxTickT += dt;
  if (l.phase === "channel") {
    const active = Math.min(dt, l.remaining);
    const turn = LB.turnRate * (upgraded(this, "stable") ? 1.35 : 1) * (has(this, "稳束扫描") ? 1.4 : 1) * active;
    for (const { aim } of activeAims(this)) if (aim.target) {
      const desired = Math.atan2(aim.target.y - (p.y - 3), aim.target.x - p.x);
      if (!aim.aimReady) { aim.angle = desired; aim.aimReady = true; }
      else aim.angle += Math.max(-turn, Math.min(turn, angleDifference(desired, aim.angle)));
    }
    const beams = mainLines(this);
    const exposures = beams.map(line => ({ line, hits: lineHits(this, line) }));
    l.lines.push(...beams);
    let exposed = false;
    const locked = has(this, "锁相");
    // 只有本束实际照中锁定目标才积累焦点，先增长再计算本步穿甲。
    for (const { line, hits } of exposures) {
      const aim = getLaserAim(l, line.lane);
      if (aim.target && hits.includes(aim.target) && canHitEnemy(this, aim.target)) {
        const far = has(this, "远距校准") && Math.hypot(aim.target.x - p.x, aim.target.y - p.y) >= laserRange(this) * 0.6;
        aim.focus += active / LB.focusTime * (far ? LD.farFocusSpeed : 1);
        if (aim.focus + EPSILON >= 1) aim.focus = 1;
        else if (Math.abs(aim.focus - LD.highFocus) <= EPSILON) aim.focus = LD.highFocus;
        aim.focusMiss = 0;
        if (this.tutorialMode && aim === l && this.tutorialStep === 3) this.tutorialSpecialHits += active;
      } else {
        aim.focusMiss += active;
        if (aim.focusMiss > (has(this, "预热电池") ? 0.4 : LB.focusGrace) + EPSILON) aim.focus = 0;
      }
    }
    const retention = laserPierceRetention(upgraded(this, "pierce"), has(this, "偏振穿透"));
    const shown = new Set<Enemy>();
    for (const { line, hits } of exposures) {
      const aim = getLaserAim(l, line.lane);
      const a = Math.atan2(line.y2 - line.y, line.x2 - line.x);
      const length = Math.hypot(line.x2 - line.x, line.y2 - line.y);
      const ux = Math.cos(a), uy = Math.sin(a);
      const focusIndex = aim.target ? hits.indexOf(aim.target) : -1;
      hits.forEach((e, index) => {
        if (!canHitEnemy(this, e)) return;
        exposed = true;
        const hot = has(this, "热穿") && aim.focus >= LD.highFocus && focusIndex >= 0 && index > focusIndex;
        const attenuation = laserPierceMultiplier(retention, hot ? focusIndex : index);
        const pen = e === aim.target ? laserFocusPenetration(aim.focus, locked) : 0;
        const focus = e === aim.target && locked ? laserFocusMultiplier(aim.focus) : 1;
        const raw = laserExposureDamage(line.dps, active, attenuation, focus);
        addExposure(l.pendingMain, e, raw, line, pen);
        if ((!shown.has(e) && shown.size < 6) || e === aim.target) {
          const along = Math.max(0, Math.min(length, (e.x - line.x) * ux + (e.y - line.y) * uy));
          l.contacts.push({ x: line.x + ux * along, y: line.y + uy * along,
            target: e === aim.target, lane: line.lane });
          shown.add(e);
        }
      });
    }
    if (exposed) gainLaserXp(this, active);
    if (upgraded(this, "afterglow")) {
      l.afterglowT -= active;
      // 沿用原余辉节奏。0.15 秒倒计时在 60 Hz 下每 10 步留一次，独立于主束时钟。
      if (l.afterglowT <= 0) {
        for (const line of beams)
          addAux(this, { ...line, kind: "afterglow", dps: laserAuxDps(line.dps, "afterglow"),
            t: LB.afterglowLife, max: LB.afterglowLife });
        l.afterglowT = LB.afterglowInterval;
      }
    }
    l.remaining -= active;
    l.tickT += active;
    if (l.tickT + EPSILON >= LB.tick || l.remaining <= EPSILON) {
      l.tickT = Math.max(0, l.tickT - LB.tick);
      settleMain(this);
    }
    if (l.remaining <= EPSILON) {
      // 先结算最后一段照射，死亡与焦点接力均在收束脉冲之前完成。
      settleAux(this);
      l.auxTickT = 0;
      firePulse(this);
      l.phase = "recharge";
      l.remaining = l.total = laserRecharge(this, l.recycle);
      l.lines = [];
      l.contacts = [];
    }
  }
  if (l.auxTickT + EPSILON >= LB.tick) {
    l.auxTickT = Math.max(0, l.auxTickT - LB.tick);
    settleAux(this);
  }
  flushTexts(this);
}

/** DEV 面板复用相同等级门控；不提供生产环境控制入口。 */
export function devSetLaserLevel(this: GameCore, level: number) {
  if (!Number.isFinite(level)) return;
  this.laserLevel = Math.max(1, Math.min(LASER_XP.length, Math.floor(level)));
  this.laserXp = 0;
  this.laserUpgrades = [];
  for (let lv = 4; lv <= this.laserLevel; lv++) {
    const [next] = shooterUpgradePool(LASER_UPGRADES, this.laserUpgrades, lv, "triple", "cooling");
    if (next) this.laserUpgrades.push(next.id);
  }
  this.laser = createLaserState();
}
