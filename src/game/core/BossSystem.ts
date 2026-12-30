import { BOSS, BOSS_ATTACKS, BOSS_PHASES, BOSS_STOMP_RADIUS, THREE_HEADED_BEAST } from "../data/boss";
import { WORLD, clamp } from "../data/constants";
import { COUNTER } from "../data/katanaCounter";
import { hasCounter } from "../data/katanaRework";
import { BOSS_ATTACK_PROFILES } from "../data/attackProfiles";
import { bossAttackDamage, bossGroundTickDamage, bossRewardXp, bossVulnerability, reachesDamageThreshold } from "./DamageMath";
import { tickCountdown } from "./FixedClock";
import { emptyStagger, isStaggered, resolveStagger, type StaggerCredit } from "./Stagger";
import { frostSlowFactor } from "./ElementMath";
import { tickDefenseReductions } from "./CombatStats";
import { distanceToWall } from "./EnemyMovement";
import { addHostileHazard } from "./HostileHazards";
import type { GameCore } from "./GameCore";
import type { BossAttackId, BossPhase, BossState, Enemy, Point } from "./types";

export function clearBossTransient(core: GameCore, preserveSlows = false): void {
  if (core.bossState) delete core.bossState.enemy.stagger;
  core.bossState = null;
  core.bossHazards = [];
  core.bossStrikes = [];
  core.bossImpacts = [];
  if (!preserveSlows) {
    core.bossSlowT = 0;
    core.enemySlowT = 0;
  }
}

export function bossInvulnerable(core: GameCore, e: Enemy): boolean {
  return !!e.boss && core.bossState?.enemy === e && core.bossState.action === "transition";
}

export function bossDamageTakenMultiplier(core: GameCore, e: Enemy): number {
  const s = core.bossState;
  return e.boss && s?.enemy === e ? bossVulnerability(s.action === "stagger", s.openingT > 0, isStaggered(core, e)) : 1;
}

function cooldowns(): BossState["cooldowns"] {
  return { stomp: 0, charge: 0, breath: 0, nova: 0, spikes: 0, marks: 0, chain: 0 };
}

export function spawnBoss(core: GameCore): void {
  clearBossTransient(core);
  const e = core.spawnEnemy("boss_three");
  const a = Math.atan2(WORLD.h / 2 - core.player.y, WORLD.w / 2 - core.player.x);
  e.x = clamp(core.player.x + Math.cos(a) * BOSS.spawnDistance, BOSS.margin, WORLD.w - BOSS.margin);
  e.y = clamp(core.player.y + Math.sin(a) * BOSS.spawnDistance, BOSS.margin, WORLD.h - BOSS.margin);
  e.speed = THREE_HEADED_BEAST.speed; // Boss 不采用普通敌人的随机移速抖动。
  e.xp = bossRewardXp(core.waveN, e.xpMul ?? 1);
  e.boss = true;
  e.noKnock = true;
  core.bossState = {
    enemy: e, phase: 1, action: "intro", actionT: BOSS.intro,
    attack: null, lastAttack: null, cooldowns: cooldowns(), angle: a + Math.PI,
    targets: [], farT: 0, enraged: false, dashHit: false, summonedThrough: 1,
    castRepeats: 0, castTickT: 0, openingT: 0,
  };
  core.shake = Math.max(core.shake, 2);
  core.audio.beep(65, 0.5, "sawtooth", 0.07, -25);
}

/** 直伤和各 DoT 扣血后立即检查；同一帧后续命中也会受到转换无敌保护。 */
export function syncBossPhase(core: GameCore, e: Enemy, credit?: StaggerCredit): void {
  const s = core.bossState;
  if (!e.boss || !s || s.enemy !== e || e.dead || e.hp <= 0) return;
  const ratio = e.hp / e.maxhp;
  const phase: BossPhase = reachesDamageThreshold(BOSS.thresholds[1], ratio) ? 3
    : reachesDamageThreshold(BOSS.thresholds[0], ratio) ? 2 : 1;
  if (phase <= s.phase) return;
  // 过线先于兑现。DoT 与神速收刀也从这里截断失衡，不重新领取暂记贡献。
  e.stagger = resolveStagger(e.stagger ?? emptyStagger(), {
    target: "boss", step: core.combatStep, window: "phaseChange", credit,
  });
  s.phase = phase;
  s.action = "transition";
  s.actionT = BOSS.transition;
  s.openingT = 0;
  s.attack = null;
  s.lastAttack = null;
  s.targets = [];
  s.castRepeats = 0;
  s.castTickT = 0;
  s.cooldowns = cooldowns();
  core.ebullets = core.ebullets.filter((b) => b.reflected);
  core.bossHazards = [];
  core.bossStrikes = [];
  core.bossImpacts = [];
  core.bossSlowT = 0;
  core.shake = Math.max(core.shake, 3);
  core.audio.beep(85, 0.35, "sawtooth", 0.07, 45);
}

/** 预警与生成共用同一阶段、朝向和边界裁剪。跨过两个阈值时只落下最终阶段随从。 */
export function pendingBossSummon(s: BossState): "bat" | "charger" | null {
  if (s.action !== "transition" || s.phase <= s.summonedThrough) return null;
  return s.phase === 2 ? "bat" : "charger";
}

export function bossSummonPoint(s: BossState, index: number): Point {
  const a = s.angle + (index === 0 ? -Math.PI / 2 : Math.PI / 2);
  return {
    x: clamp(s.enemy.x + Math.cos(a) * BOSS.summonDistance, BOSS.margin, WORLD.w - BOSS.margin),
    y: clamp(s.enemy.y + Math.sin(a) * BOSS.summonDistance, BOSS.margin, WORLD.h - BOSS.margin),
  };
}

function summon(core: GameCore, s: BossState): void {
  const type = pendingBossSummon(s);
  if (!type) return;
  s.summonedThrough = s.phase;
  for (let i = 0; i < BOSS.summons; i++) {
    const e = core.spawnEnemy(type);
    const at = bossSummonPoint(s, i);
    e.x = at.x;
    e.y = at.y;
    e.noDrop = true;
    e.xp = 0;
    e.bossSummon = true;
  }
}

function ready(s: BossState, id: BossAttackId): boolean {
  return s.cooldowns[id] <= 0 && s.lastAttack !== id;
}

function chooseAttack(s: BossState, distance: number): BossAttackId | null {
  if (distance < BOSS.closeDistance && ready(s, "stomp")) return "stomp";
  if (distance > BOSS.chargePriorityDistance && ready(s, "charge")) return "charge";
  const stageAttack = BOSS_PHASES[s.phase].attacks.find((id) => ready(s, id) &&
    (id === "marks" || distance <= (id === "breath" ? BOSS.breath.radius :
      id === "nova" ? BOSS.nova.secondRadius : id === "spikes" ? BOSS.spikes.spacing * BOSS.spikes.count + BOSS.spikes.radius : BOSS.chain.length)));
  if (stageAttack) return stageAttack;
  if (distance >= BOSS.chargeMinDistance && ready(s, "charge")) return "charge";
  return null;
}

function startAttack(core: GameCore, s: BossState, attack: BossAttackId): void {
  s.attack = attack;
  s.lastAttack = attack;
  s.action = "windup";
  s.actionT = BOSS_ATTACKS[attack].windup;
  s.angle = Math.atan2(core.hostileTarget.y - s.enemy.y, core.hostileTarget.x - s.enemy.x);
  s.targets = [];
  s.castRepeats = 0;
  s.castTickT = 0;
  s.cooldowns[attack] = attack === "charge" ? BOSS.charge.cooldowns[s.phase - 1] : BOSS_ATTACKS[attack].cooldown;
  if (attack === "spikes") {
    for (let i = 1; i <= BOSS.spikes.count; i++) {
      const target = {
        x: clamp(s.enemy.x + Math.cos(s.angle) * BOSS.spikes.spacing * i, BOSS.margin, WORLD.w - BOSS.margin),
        y: clamp(s.enemy.y + Math.sin(s.angle) * BOSS.spikes.spacing * i, BOSS.margin, WORLD.h - BOSS.margin),
      };
      s.targets.push(target);
      const windup = s.actionT + (i - 1) * BOSS.spikes.stagger;
      core.bossStrikes.push({ ...target, attack: "spikes", windup, innerR: 0, r: BOSS.spikes.radius, t: windup,
        dmg: bossAttackDamage(s.enemy.dmg, "spikes"), type: BOSS_ATTACK_PROFILES.spikes.type });
    }
  } else if (attack === "marks") {
    queueMarks(core, s);
  }
  core.audio.beep(180, 0.12, "triangle", 0.035, 40);
}

function queueMarks(core: GameCore, s: BossState): void {
  const angle = Math.atan2(core.hostileTarget.y - s.enemy.y, core.hostileTarget.x - s.enemy.x);
  s.targets = [];
  for (let i = 0; i < BOSS.marks.count; i++) {
    const offset = (i - (BOSS.marks.count - 1) / 2) * BOSS.marks.offset;
    const target = {
      x: clamp(core.hostileTarget.x - Math.sin(angle) * offset, BOSS.margin, WORLD.w - BOSS.margin),
      y: clamp(core.hostileTarget.y + Math.cos(angle) * offset, BOSS.margin, WORLD.h - BOSS.margin),
    };
    s.targets.push(target);
    core.bossStrikes.push({ ...target, attack: "marks", windup: BOSS_ATTACKS.marks.windup, innerR: 0,
      r: BOSS.marks.radius, t: BOSS_ATTACKS.marks.windup, dmg: bossAttackDamage(s.enemy.dmg, "marks"), type: BOSS_ATTACK_PROFILES.marks.type });
  }
}

/** 预警取完整行程，命中取本步行程。头尾各保留一个本体半径，侧向计入玩家半径。 */
export function bossChargeLane(s: BossState, playerRadius: number, seconds: number = BOSS.charge.duration) {
  const e = s.enemy, dx = Math.cos(s.angle), dy = Math.sin(s.angle);
  const wall = distanceToWall(e, dx, dy, BOSS.margin);
  const travel = Math.min(BOSS.charge.speed * seconds, wall);
  return {
    x: e.x - dx * e.r, y: e.y - dy * e.r, length: travel + 2 * e.r, width: 2 * (e.r + playerRadius),
    dx, dy, travel, hitWall: wall <= travel + 1e-8,
  };
}

export function bossLineContains(origin: Point, angle: number, point: Point, length: number, width: number): boolean {
  const dx = point.x - origin.x, dy = point.y - origin.y;
  const along = dx * Math.cos(angle) + dy * Math.sin(angle);
  const across = Math.abs(-dx * Math.sin(angle) + dy * Math.cos(angle));
  return along >= 0 && along <= length && across <= width / 2;
}

/** 仅在贯雷主线碰到存活随从时，才可能从该随从向玩家跳电。 */
export function bossChainRelay(s: BossState, o: Enemy): boolean {
  return !o.dead && !!o.bossSummon &&
    bossLineContains(s.enemy, s.angle, o, BOSS.chain.length, BOSS.chain.width + o.r * 2);
}

/** 所有 Boss 伤害先通过同一受击门禁，再委托现有 damagePlayer。 */
function hitPlayer(core: GameCore, s: BossState, damage: number, attack: BossAttackId, viaSummon = false): boolean {
  const p = core.player;
  if (core.state !== "play" || core.bossState !== s || s.enemy.dead || s.action === "transition" || p.hurtCd > 0 || core.dashProtected) return false;
  const profile = BOSS_ATTACK_PROFILES[attack];
  const hit = core.damagePlayer(damage, {
    ...profile, src: s.enemy, viaSummon,
    melee: profile.form === "melee",
    cause: "explosion", kind: "hit",
  });
  return core.bossState === s && core.state === "play" && !s.enemy.dead &&
    !core.mirrorActive && !hit.dodged && !hit.preventedDeath && hit.effectiveHpLoss > 0;
}

function circleContains(core: GameCore, target: Point, r: number): boolean {
  return Math.hypot(core.player.x - target.x, core.player.y - target.y) <= r;
}

/** 黄光只给本轮仍可打到玩家的冲撞。沿锁定路径计算进刀圈时间，撞墙处截断。 */
function chargeEntry(core: GameCore, s: BossState): number {
  const windup = s.action === "windup";
  const lane = bossChargeLane(s, core.player.r, windup ? BOSS.charge.duration : Math.max(0, s.actionT));
  if (!bossLineContains(lane, s.angle, core.player, lane.length, lane.width)) return Infinity;
  const x = core.player.x - s.enemy.x, y = core.player.y - s.enemy.y;
  const side = x * lane.dy - y * lane.dx;
  const reach = Math.sqrt(Math.max(0, COUNTER.radius ** 2 - side ** 2));
  const entry = Math.max(0, x * lane.dx + y * lane.dy - reach);
  return (windup ? s.actionT : 0) + entry / BOSS.charge.speed;
}

function offerBossCounter(core: GameCore, s: BossState): void {
  if (!hasCounter(core) || s.enemy.dead || core.bossState !== s) return;
  if (s.action === "windup" && s.attack === "stomp") {
    if (circleContains(core, s.enemy, BOSS_STOMP_RADIUS))
      core.counter.pounces.offer(core, s.enemy, "bossStomp", s.actionT);
  } else if ((s.action === "windup" && s.attack === "charge") || (s.action === "dash" && !s.dashHit)) {
    const eta = chargeEntry(core, s);
    if (Number.isFinite(eta)) core.counter.pounces.offer(core, s.enemy, "bossCharge", eta);
  }
}

function addHazard(core: GameCore, s: BossState, kind: "fire" | "frost", at: Point, r: number): void {
  if (core.bossState !== s || s.enemy.dead || s.action === "transition") return;
  addHostileHazard(core, {
    kind, ...at, r, t: BOSS.hazard.duration, tickT: BOSS.hazard.tick,
    dmg: bossGroundTickDamage(s.enemy.dmg, kind),
    slowF: kind === "frost" ? BOSS.hazard.slow : 0,
    source: s.enemy, interval: BOSS.hazard.tick,
  });
}

function recover(s: BossState): void {
  s.action = "recover";
  s.actionT = BOSS.recover;
}

function chase(s: BossState): void {
  s.action = "chase";
  s.actionT = BOSS.actionInterval * (s.phase === 3 ? BOSS.finalIntervalMul : 1);
  s.attack = null;
}

function hasOpening(attack: BossState["attack"]): boolean {
  return attack === "breath" || attack === "nova" || attack === "marks";
}

/** 步末统一切换。巨兽行动前的普攻和之后的反震、千刃读取同一段破绽。 */
export function advanceBossOpening(core: GameCore, playerDt: number): void {
  const s = core.bossState;
  if (!s || s.enemy.dead || core.ultimate.frozen(s.enemy)) return;
  if (s.action === "cast" && hasOpening(s.attack)) {
    // 施放计时、待喷吐或待锁定轮次、已锁定的直接打击都结束才可反打。余火独立。
    if (s.actionT > 0 || s.castRepeats > 0 || core.bossStrikes.some(z => z.attack === s.attack)) return;
    recover(s);
    s.openingT = BOSS.openingDuration;
  } else if (s.action === "recover" && s.openingT > 0) {
    s.openingT = tickCountdown(s.openingT, playerDt);
    if (s.openingT === 0 && s.actionT <= 0) chase(s);
  }
}

function impact(core: GameCore, s: BossState, attack: NonNullable<BossState["attack"]>, at: Point = s.enemy,
  r = 0, innerR = 0, points: Point[] = []): void {
  if (core.bossState !== s || s.enemy.dead || s.action === "transition") return;
  if (core.bossImpacts.length >= 24) core.bossImpacts.shift();
  const max = attack === "spikes" ? 0.85 : attack === "breath" ? 0.38 : 0.55;
  core.bossImpacts.push({ x: at.x, y: at.y, attack, phase: s.phase, angle: s.angle, r, innerR, t: max, max, points });
}

function cast(s: BossState, duration: number): void {
  s.action = "cast";
  s.actionT = duration;
}

/** 相位和正式判定共用锁定扇区与落火位置；首段伤害结算时地火还未写入。 */
export function bossBreathContains(s: BossState, p: Point): boolean {
  const e = s.enemy;
  const dx = p.x - e.x, dy = p.y - e.y;
  const a = Math.atan2(Math.sin(Math.atan2(dy, dx) - s.angle), Math.cos(Math.atan2(dy, dx) - s.angle));
  return Math.hypot(dx, dy) <= BOSS.breath.radius && Math.abs(a) <= BOSS.breath.arc / 2;
}

export function bossBreathGround(s: BossState, distance: number): Point {
  return {
    x: clamp(s.enemy.x + Math.cos(s.angle) * distance, BOSS.margin, WORLD.w - BOSS.margin),
    y: clamp(s.enemy.y + Math.sin(s.angle) * distance, BOSS.margin, WORLD.h - BOSS.margin),
  };
}

function resolveBreath(core: GameCore, s: BossState): void {
  const e = s.enemy;
  if (bossBreathContains(s, core.player))
    hitPlayer(core, s, bossAttackDamage(e.dmg, "breath"), "breath");
  impact(core, s, "breath", e, BOSS.breath.radius);
}

function resolveAttack(core: GameCore, s: BossState): void {
  const e = s.enemy, p = core.player;
  const attack = s.attack;
  if (!attack) return;
  if (attack === "charge") {
    s.action = "dash";
    s.actionT = BOSS.charge.duration;
    s.dashHit = false;
    if (core.arena.acceptsHits) core.arena.beginSweep(e);
    core.audio.beep(70, 0.25, "sawtooth", 0.06, 40);
    return;
  }
  if (attack === "stomp") {
    if (circleContains(core, e, BOSS_STOMP_RADIUS) && !core.counter.pounces.catchAttack(core, e, "bossStomp"))
      hitPlayer(core, s, bossAttackDamage(e.dmg, "stomp"), "stomp");
    impact(core, s, "stomp", e, BOSS_STOMP_RADIUS);
  }
  if (attack === "breath") {
    resolveBreath(core, s);
    for (const d of BOSS.breath.groundDistances) addHazard(core, s, "fire", bossBreathGround(s, d), BOSS.hazard.radius);
  }
  if (attack === "nova") {
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (d >= BOSS.nova.innerRadius && d <= BOSS.nova.radius && hitPlayer(core, s, bossAttackDamage(e.dmg, "nova"), "nova"))
      core.bossSlowT = BOSS.slowDuration;
    impact(core, s, "nova", e, BOSS.nova.radius, BOSS.nova.innerRadius);
    if (core.bossState === s && s.action !== "transition") {
      core.bossStrikes.push({ x: e.x, y: e.y, attack: "nova", r: BOSS.nova.secondRadius,
        innerR: BOSS.nova.secondInnerRadius, windup: BOSS.nova.repeatDelay, t: BOSS.nova.repeatDelay,
        dmg: bossAttackDamage(e.dmg, "nova"), type: BOSS_ATTACK_PROFILES.nova.type });
    }
  }
  if (attack === "chain") {
    // 随从作为导电节点：主线命中玩家 100%；主线命中随从时可向 100px 内玩家跳跃 60%。
    let points: Point[] = [];
    if (bossLineContains(e, s.angle, p, BOSS.chain.length, BOSS.chain.width)) {
      hitPlayer(core, s, bossAttackDamage(e.dmg, "chain"), "chain");
    } else {
      const relay = !core.mirrorActive && core.enemies.find((o) => bossChainRelay(s, o) &&
        Math.hypot(o.x - p.x, o.y - p.y) <= BOSS.chain.jumpRange);
      if (relay) {
        points = [{ x: relay.x, y: relay.y }, { x: p.x, y: p.y }];
        hitPlayer(core, s, bossAttackDamage(e.dmg, "chainJump"), "chain", true);
      }
    }
    impact(core, s, "chain", e, BOSS.chain.length, 0, points);
  }
  if (core.bossState !== s || e.dead || s.action !== "windup") return;
  if (attack === "breath") {
    cast(s, BOSS.breath.duration);
    s.castRepeats = BOSS.breath.repeats;
    s.castTickT = BOSS.breath.tick;
  } else if (attack === "nova") cast(s, BOSS.nova.repeatDelay);
  else if (attack === "spikes") cast(s, (BOSS.spikes.count - 1) * BOSS.spikes.stagger);
  else if (attack === "marks") {
    cast(s, (BOSS.marks.salvos - 1) * (BOSS_ATTACKS.marks.windup + BOSS.marks.salvoGap));
    s.castRepeats = BOSS.marks.salvos - 1;
    s.castTickT = BOSS.marks.salvoGap;
  } else recover(s);
  core.shake = Math.max(core.shake, attack === "stomp" ? 3 : 2);
  core.audio.beep(attack === "chain" ? 1200 : 80, 0.18, "sawtooth", 0.055, -45);
}

function updateHazards(core: GameCore, s: BossState, dt: number): void {
  // 每轮三个落点同步到期，下一轮另行锁定。先让整轮判完位置并显示，再处理一次伤害与脱离。
  let marksDamage: number | undefined;
  for (const strike of core.bossStrikes) {
    strike.t = strike.attack === "spikes" ? strike.t - dt : tickCountdown(strike.t, dt);
    if (strike.t <= 0) {
      const d = Math.hypot(core.player.x - strike.x, core.player.y - strike.y);
      if (d >= strike.innerR && d <= strike.r) {
        if (strike.attack === "marks") marksDamage ??= strike.dmg;
        else if (hitPlayer(core, s, strike.dmg, strike.attack) && strike.attack === "nova")
          core.bossSlowT = BOSS.slowDuration;
      }
      impact(core, s, strike.attack, strike, strike.r, strike.innerR);
      if (strike.attack === "spikes") addHazard(core, s, "frost", strike, strike.r);
      core.shake = Math.max(core.shake, strike.attack === "marks" ? 2.4 : 1.8);
      core.audio.beep(strike.attack === "marks" ? 1500 : 240, 0.1, "triangle", 0.035, -160);
    }
    if (core.bossState !== s || core.state !== "play" || s.action === "transition") return;
  }
  core.bossStrikes = core.bossStrikes.filter((strike) => strike.t > 0);
  if (marksDamage !== undefined) hitPlayer(core, s, marksDamage, "marks");
}

export function updateBosses(core: GameCore, dt: number): boolean {
  const s = core.bossState;
  if (!s || s.enemy.dead || core.ultimate.frozen(s.enemy)) return false;
  for (const v of core.bossImpacts) v.t -= dt;
  core.bossImpacts = core.bossImpacts.filter((v) => v.t > 0);
  const e = s.enemy;
  syncBossPhase(core, e);
  updateHazards(core, s, dt);
  if (core.bossState !== s || core.state !== "play") return true;
  e.flash = Math.max(0, e.flash - dt);
  e.slowT = Math.max(0, e.slowT - dt);
  if (s.action !== "transition") tickDefenseReductions(e, dt);
  for (const id of Object.keys(s.cooldowns) as BossAttackId[]) s.cooldowns[id] = Math.max(0, s.cooldowns[id] - dt);
  const distance = Math.hypot(core.hostileTarget.x - e.x, core.hostileTarget.y - e.y);
  const moveX = e.x, moveY = e.y;
  if (core.prof === "mage") { e.vx = 0; e.vy = 0; }
  if (distance > BOSS.enrageDistance) s.farT += dt;
  else s.farT = 0;
  if (s.farT >= BOSS.enrageTime) s.enraged = true;
  if (distance < BOSS.enrageEndDistance) s.enraged = false;
  if (s.action === "chase" && isStaggered(core, e)) return false;
  s.actionT = hasOpening(s.attack) ? tickCountdown(s.actionT, dt) : s.actionT - dt;
  if (s.action === "intro" || s.action === "transition") {
    if (s.actionT <= 0) {
      if (s.action === "transition") summon(core, s);
      chase(s);
    }
  } else if (s.action === "windup") {
    if (s.actionT <= 0) resolveAttack(core, s);
  } else if (s.action === "cast") {
    s.castTickT -= dt;
    if (s.castRepeats > 0 && s.castTickT <= 1e-9) {
      s.castRepeats--;
      if (s.attack === "breath") {
        resolveBreath(core, s);
        s.castTickT += BOSS.breath.tick;
      } else if (s.attack === "marks") {
        queueMarks(core, s);
        s.castTickT += BOSS_ATTACKS.marks.windup + BOSS.marks.salvoGap;
      }
    }
    if (core.bossState !== s || core.state !== "play") return true;
    if (s.action === "cast" && s.actionT <= 0 && !hasOpening(s.attack)) recover(s);
  } else if (s.action === "dash") {
    const x0 = e.x, y0 = e.y;
    const lane = bossChargeLane(s, core.player.r, Math.min(dt, Math.max(0, s.actionT + dt)));
    e.x = clamp(x0 + lane.dx * lane.travel, BOSS.margin, WORLD.w - BOSS.margin);
    e.y = clamp(y0 + lane.dy * lane.travel, BOSS.margin, WORLD.h - BOSS.margin);
    if (core.arena.acceptsHits) {
      core.arena.sweep(core, { source: "enemy", once: e, profile: BOSS_ATTACK_PROFILES.charge },
        x0, y0, e, e.r);
    }
    const hits = !s.dashHit && bossLineContains(lane, s.angle, core.player, lane.length, lane.width);
    const caught = !s.dashHit && hasCounter(core) && (hits || chargeEntry(core, s) === 0) &&
      core.counter.pounces.catchAttack(core, e, "bossCharge");
    // 零阶反击可以当步击杀或触发转场，不能把转场覆盖成撞墙硬直。
    if (hits && !caught) {
      s.dashHit = true;
      hitPlayer(core, s, bossAttackDamage(e.dmg, "charge"), "charge");
    }
    if (core.bossState !== s || core.state !== "play") return true;
    if (e.dead || s.action !== "dash") return false;
    if (caught || s.actionT <= 1e-8 || lane.hitWall) {
      if (caught) s.dashHit = true;
      s.action = "stagger";
      s.actionT = BOSS.charge.stagger;
      impact(core, s, "charge", e, 55);
      core.shake = Math.max(core.shake, 2);
    }
  } else if (s.action === "recover" || s.action === "stagger") {
    if (s.actionT <= 0 && s.openingT === 0) chase(s);
  } else {
    const attack = s.actionT <= 0 ? chooseAttack(s, distance) : null;
    if (attack) startAttack(core, s, attack);
    else if (distance > e.r + core.player.r) {
      s.angle = Math.atan2(core.hostileTarget.y - e.y, core.hostileTarget.x - e.x);
      const slow = (1 - (e.slowT > 0 ? e.slowF : 0) * BOSS.slowEffectMul) *
        (1 - frostSlowFactor(e) * BOSS.slowEffectMul);
      const speed = e.speed * slow * (1 - (e.domainSlowF ?? 0)) * (s.phase === 3 ? BOSS.finalSpeedMul : 1) * (s.enraged ? BOSS.enrageSpeedMul : 1);
      e.x = clamp(e.x + Math.cos(s.angle) * speed * dt, BOSS.margin, WORLD.w - BOSS.margin);
      e.y = clamp(e.y + Math.sin(s.angle) * speed * dt, BOSS.margin, WORLD.h - BOSS.margin);
    }
  }
  offerBossCounter(core, s);
  if (core.prof === "mage" && dt > 0) {
    e.vx = (e.x - moveX) / dt;
    e.vy = (e.y - moveY) / dt;
  }
  return core.state !== "play";
}
