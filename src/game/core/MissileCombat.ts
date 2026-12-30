import { MISSILE as M, MISSILE_UPGRADES, MISSILE_XP, missileMarkActive } from "../data/missile";
import type { GuidedMissile, MissileVolley } from "../data/missile";
import { MISSILE_DAMAGE as MD } from "../data/combatBalance";
import { missileArcDamage, missileBlastDamage, missileBurnDps, missileDecodeDamage,
  missileDotAmount, missileGroundPower, missileHealing, missileMainFraction, missileResonanceDamage } from "./DamageMath";
import { currentHealingEfficiency } from "./CombatSystem";
import { canCollideWithEnemy, canHitEnemy, canTargetEnemy } from "./EnemyDamageApplication";
import { shooterUpgradePool } from "./ShooterUpgrades";
import type { GameCore } from "./GameCore";
import { showReward } from "./ProgressNotices";
import type { AttackProfile, CombatStatsSnapshot, DamageSource, Enemy, Point } from "./types";
import { PLAYER_ATTACK_PROFILES as PA, withDamageType } from "../data/attackProfiles";

function auxiliary(core: GameCore, enemy: Enemy, raw: number, volley: MissileVolley,
  profile: Readonly<AttackProfile>, src: DamageSource, origin?: Point) {
  return core.hurtEnemy(enemy, raw, 0, 0, { ...profile, src, origin, noCrit: true,
    noOnHit: true, noChain: true, noLifesteal: true, fromExplode: true, attackerStats: volley.stats });
}

function gainXp(core: GameCore, volley: MissileVolley) {
  if (volley.xpGiven) return;
  volley.xpGiven = true;
  if (core.tutorialMode) {
    if (core.tutorialStep === 3) core.tutorialSpecialHits++;
    return;
  }
  const s = core.missile;
  if (s.level >= MISSILE_XP.length) return;
  s.xp++;
  const need = MISSILE_XP[s.level - 1];
  if (need === null || s.xp < need) return;
  s.xp -= need; s.level++;
  if (s.level >= 4) {
    const pool = shooterUpgradePool(MISSILE_UPGRADES, s.upgrades, s.level, "twin", "reload");
    if (!pool.length) throw new Error(`Missile upgrade pool empty at level ${s.level}`);
    const upgrade = pool.length === 1 ? pool[0] : pool[Math.floor(Math.random() * pool.length)];
    s.upgrades.push(upgrade.id);
    showReward(core, upgrade.name);
  } else showReward(core, "导弹升级");
  if (s.level === MISSILE_XP.length) s.xp = 0;
}

function heal(core: GameCore, loss: number, volley: MissileVolley) {
  const s = core.missile, p = core.player;
  const healEff = currentHealingEfficiency(core);
  s.heals = s.heals.filter(h => core.time - h.at < 1);
  const budget = Math.max(0, p.maxhp * M.healHpPerSecond * healEff - s.heals.reduce((n, h) => n + h.amount, 0));
  const amount = Math.min(budget, Math.max(0, p.maxhp - p.hp), missileHealing(loss, volley.lifesteal) * healEff);
  if (amount > 0) { p.hp += amount; s.heals.push({ at: core.time, amount }); }
}

function impact(core: GameCore, x: number, y: number, radius: number, ion: boolean, micro = false, resonance = false) {
  core.missile.impacts.push({ x, y, at: core.time, radius, look: micro ? "micro" : ion ? "ion" : "heavy",
    ...(resonance ? { kind: "resonance" as const } : {}) });
}

/** 同轮主弹直击与电弧共享一次叠层，后续合格命中只续时，不重复放电。 */
function charge(core: GameCore, e: Enemy, v: MissileVolley, bursts: { x: number; y: number }[]) {
  if (!v.traits["过载共振"] || !canCollideWithEnemy(core, e)) return;
  const old = core.missile.charges.get(e);
  const active = old && missileMarkActive(old.until, core.time) ? old : undefined;
  const until = core.time + M.chargeLife;
  if (v.charged.has(e)) {
    if (active) active.until = until;
    return;
  }
  v.charged.add(e);
  let count = (active?.count ?? 0) + 1;
  if (count >= M.chargeThreshold) { count -= M.chargeCost; bursts.push({ x: e.x, y: e.y }); }
  core.missile.charges.set(e, { count, until });
}

function arcs(core: GameCore, missile: GuidedMissile, hits: readonly Enemy[], bursts: { x: number; y: number }[]) {
  const { x, y, radius, volley: v } = missile;
  for (const e of hits) v.arcVisited.add(e);
  // 分裂子体不在原命中名单中。首跳还需核对主爆边界，接力只排除已访问目标。
  const next = (px: number, py: number, root = false) => core.enemies.filter(e => canTargetEnemy(core, e) && !v.arcVisited.has(e) &&
    (!root || Math.hypot(e.x - x, e.y - y) > radius + e.r) &&
    Math.hypot(e.x - px, e.y - py) <= v.range * M.arcRange)
    .sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))[0];
  // Reserve both roots before relaying, so a relay cannot consume the other branch's root.
  const roots: Enemy[] = [];
  for (let i = 0; i < M.arcRoots; i++) { const e = next(x, y, true); if (!e) break; v.arcVisited.add(e); roots.push(e); }
  const hit = (px: number, py: number, e: Enemy, relay: boolean) => {
    const result = auxiliary(core, e, missileArcDamage(v.damage, relay), v, PA.missileArc, "missileArc", { x: px, y: py });
    if (!result) return false;
    core.missile.arcs.push({ x: px, y: py, x2: e.x, y2: e.y, at: core.time, ...(relay ? { relay: true } : {}) });
    charge(core, e, v, bursts);
    return true;
  };
  for (const e of roots) {
    if (!hit(x, y, e, false) || !v.traits["电弧接力"]) continue;
    const target = next(e.x, e.y);
    if (target) { v.arcVisited.add(target); hit(e.x, e.y, target, true); }
  }
}

export interface MissilePursuit {
  x: number; y: number; target: Enemy; volley: MissileVolley; source: "pursuit" | "sustained";
}

/** 同标续时沿用进度。换标后回到原目标也是新标，不恢复旧进度。 */
function setBeacon(core: GameCore, target: Enemy, transfer = false) {
  const s = core.missile;
  if (s.beacon !== target || !missileMarkActive(s.beaconUntil, core.time)) {
    s.beaconId++;
    s.decode = transfer ? Math.min(1, s.decode) : 0;
  }
  s.beacon = target;
  s.beaconAppliedAt = core.time;
  s.beaconUntil = core.time + M.beaconLife;
}

/** Sole entry for one projectile's detonation. Every hit still goes through CombatSystem. */
export function detonateMissile(core: GameCore, p: GuidedMissile, direct: Enemy): MissilePursuit | null {
  const s = core.missile, v = p.volley, main = p.source === "main";
  const micro = p.source === "swarm" || p.source === "recovered";
  const ion = main && v.ion;
  const beacon = missileMarkActive(s.beaconUntil, core.time) ? s.beacon : null;
  const sustained = p.source === "sustained";
  const hits = core.enemies.filter(e => canCollideWithEnemy(core, e) && (e === direct || (!sustained && Math.hypot(e.x - p.x, e.y - p.y) <= p.radius + e.r)))
    .sort((a, b) => a === b ? 0 : a === direct ? -1 : b === direct ? 1 : Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  const fraction = main ? missileMainFraction(v.twin, ion && !v.legacyIon)
    : p.source === "swarm" ? MD.swarm : p.source === "recovered" ? MD.recovered : sustained ? MD.sustained : MD.pursuit;
  const profile = main ? withDamageType(PA.missileMain, ion ? "lightning" : "physical")
    : micro ? PA.missileSwarm : PA.missilePursuit;
  // 撞击仍会引爆，只有通过受击资格的主弹直击才消耗齐射首击。
  const firstContact = main && !v.contactUsed;
  const reserved = beacon && beacon === v.lockedBeacon && s.beaconId === v.lockedBeaconId &&
    canCollideWithEnemy(core, beacon) && core.enemies.includes(beacon);
  const markContact = main && !v.beaconUsed && v.traits["猎杀信标"] && (reserved ? direct === beacon : firstContact);
  let directAccepted = false;
  let pursuit: MissilePursuit | null = null;
  let killedBeacon = false, killedAny = false, effective = false;
  const bursts: { x: number; y: number }[] = [];
  impact(core, p.x, p.y, p.radius, ion, micro);
  core.weaponEvents.push({ kind: "blast", x: p.x, y: p.y, at: core.time, angle: p.angle, radius: p.radius, ion, micro });
  for (const e of hits) {
    if (e.dead) continue;
    const distance = Math.hypot(e.x - p.x, e.y - p.y);
    const raw = missileBlastDamage(v.damage, fraction, Math.max(0, distance - e.r), p.radius,
      main && v.pressure, main && e === beacon && v.traits["猎杀信标"], e === direct);
    const knock = main ? M.mainKnock : micro ? M.microKnock : 0;
    const result = core.hurtEnemy(e, raw, distance ? (e.x - p.x) / distance * knock : 0,
      distance ? (e.y - p.y) / distance * knock : 0, {
        src: micro ? "missileSwarm" : "missileMain",
        ...profile,
        origin: p,
        noCrit: !main, critical: main ? v.critical : undefined,
        noOnHit: !(firstContact && e === direct), noChain: !(firstContact && e === direct),
        noLifesteal: true, fromExplode: true, attackerStats: v.stats,
      });
    if (!result) continue;
    if (main && e === direct) {
      directAccepted = true;
      v.contactUsed = true;
    }
    if (result.effectiveHpLoss > 0) { effective = true; if (main) { gainXp(core, v); heal(core, result.effectiveHpLoss, v); } }
    killedAny ||= result.killed;
    if (e === beacon && result.killed) killedBeacon = true;
  }
  // Read the pre-impact beacon above; establish/refresh after damage, never retroactively boost it.
  if (markContact && directAccepted && canCollideWithEnemy(core, direct)) {
    v.beaconUsed = true;
    setBeacon(core, direct);
    if (v.traits["弱点破译"]) {
      const next = s.decode + 1;
      if (next >= M.decodeThreshold) {
        const result = auxiliary(core, direct, missileDecodeDamage(v.damage), v, PA.missileDecode, "missileMain");
        // 直击可刚好跨过转场血线。此时独立破译无效，保留原进度。
        if (result) {
          s.decode = next - M.decodeCost;
          if (v.traits["持续追击"] && !v.chaseUsed && canHitEnemy(core, direct)) {
            v.chaseUsed = true;
            pursuit = { source: "sustained", x: p.x, y: p.y, target: direct, volley: v };
          }
        }
        if (result?.killed) { killedAny = true; killedBeacon = true; }
      } else s.decode = next;
    }
  }
  if (main && v.arcRound) {
    if (directAccepted) charge(core, direct, v, bursts);
    if (effective && !v.arcUsed) { v.arcUsed = true; arcs(core, p, hits, bursts); }
  }
  for (const burst of bursts) {
    impact(core, burst.x, burst.y, v.resonanceRadius, true, false, true);
    for (const e of core.enemies.slice()) {
      if (e.dead) continue;
      const d = Math.max(0, Math.hypot(e.x - burst.x, e.y - burst.y) - e.r);
      if (d <= v.resonanceRadius) auxiliary(core, e,
        missileBlastDamage(missileResonanceDamage(v.damage), 1, d, v.resonanceRadius, false, false), v, PA.missileResonance, "missileArc", burst);
    }
  }
  if (main && v.traits["余烬滞留"]) s.grounds.push({ x: p.x, y: p.y,
    radius: v.mainRadius * M.groundRadius, dps: missileBurnDps(v.damage), born: core.time,
    until: core.time + M.groundLife, stats: v.stats });
  if (main && v.traits["弹幕掩护"]) {
    core.ebullets = core.ebullets.filter(b => {
      if (b.reflected || v.cleared >= M.clearedBullets || Math.hypot(b.x - p.x, b.y - p.y) > p.radius + b.r) return true;
      v.cleared++; return false;
    });
  }
  if (p.source === "swarm" && killedAny && v.traits["蜂群回收"]) s.ammo = Math.min(M.ammoCap, s.ammo + 1);
  if (main && killedBeacon && v.traits["终结指令"] && !v.chaseUsed && core.time >= s.chaseUntil) {
    const target = core.enemies.filter(e => canTargetEnemy(core, e) && Math.hypot(e.x - p.x, e.y - p.y) <= v.range)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (target) {
      v.chaseUsed = true; s.chaseUntil = core.time + M.pursuitCooldown;
      setBeacon(core, target, true);
      return { source: "pursuit", x: p.x, y: p.y, target, volley: v };
    }
  }
  return pursuit;
}

/** Integrate highest overlapping offensive ground power; settle float damage on shared ticks. */
export function updateMissileGround(core: GameCore, dt: number) {
  const s = core.missile;
  const start = core.time - dt;
  // 只在覆盖变化处分段。先比每秒速率，再按有效时长累计，不能用整步总伤替代强度。
  const cuts = [start, core.time];
  for (const g of s.grounds) for (const t of [g.born, g.until]) {
    if (t > start && t < core.time) cuts.push(t);
  }
  cuts.sort((a, b) => a - b);
  for (let i = 1; i < cuts.length && s.grounds.length; i++) {
    const seconds = cuts[i] - cuts[i - 1];
    if (seconds <= 1e-9) continue;
    for (const e of core.enemies) {
      if (!canHitEnemy(core, e)) continue;
      let best: (typeof s.grounds)[number] | null = null, power = -Infinity;
      for (const ground of s.grounds) {
        if (ground.born >= cuts[i] || ground.until <= cuts[i - 1] ||
            Math.hypot(e.x - ground.x, e.y - ground.y) > ground.radius + e.r) continue;
        const candidate = missileGroundPower(ground.dps, ground.stats);
        if (candidate > power) { best = ground; power = candidate; }
      }
      if (best) {
        const byStats = s.groundDamage.get(e) ?? new Map<Readonly<CombatStatsSnapshot>, number>();
        byStats.set(best.stats, (byStats.get(best.stats) ?? 0) + missileDotAmount(best.dps, seconds));
        s.groundDamage.set(e, byStats);
      }
    }
  }
  const expired = s.grounds.some(g => g.until <= core.time + 1e-9);
  if (expired) s.grounds = s.grounds.filter(g => g.until > core.time + 1e-9);
  s.groundTick += dt;
  if (s.groundTick + 1e-9 < M.groundTick && !expired) return;
  s.groundTick = 0;
  for (const [e, byStats] of s.groundDamage) {
    if (e.dead || !byStats.size) continue;
    // 不同齐射的增伤分别计算。同一跳只扣血一次，避免转阶段截掉后半跳。
    const [[stats, raw], ...rest] = byStats;
    core.hurtEnemy(e, raw, 0, 0, { src: "missileBurn", ...PA.missileBurn, kind: "dot", continuous: true,
      noCrit: true, noOnHit: true, noChain: true, noLifesteal: true, fromExplode: true, attackerStats: stats,
      components: rest.map(([attackerStats, rawAmount]) => ({
        ...PA.missileBurn, rawAmount, attackerStats, inheritBonuses: true,
      })),
    });
  }
  s.groundDamage.clear();
}
