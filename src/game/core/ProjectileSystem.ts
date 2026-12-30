import { WORLD } from "../data/constants";
import {
  HOMING_RANGE,
  HOMING_TURN_RATE,
  PARTIAL_TRUE_FRACTION,
  SPECIAL_LIFESTEAL_MUL,
} from "../data/specialShot";
import { KNOCK } from "../data/knockback";
import type { GameCore } from "./GameCore";
import { HOSTILE_ATTACK_PROFILES as HA, PLAYER_ATTACK_PROFILES as PA, withDamageType } from "../data/attackProfiles";
import { projectileTrailDamage, projectileBodyDamage, projectileHpComponents, projectilePierceDamage } from "./DamageMath";
import { canCollideWithEnemy, canHitEnemy, canTargetEnemy } from "./EnemyDamageApplication";
import { launchFission, projectileSnapshot } from "./SpecialSystem";

export function updateProjectiles(this: GameCore, dt: number, enemyDt = dt) {
  const p = this.player;
  // ---- 子弹 ----
  for (let i = this.bullets.length - 1; i >= 0; i--) {
    const b = this.bullets[i];
    // 最后一帧只走剩余寿命内的距离，仍检查端点碰撞。
    const travelTime = Math.min(dt, Math.max(0, b.life));
    if (travelTime <= 0) {
      this.bullets.splice(i, 1);
      continue;
    }
    if (b.round?.homing) {
      let target = null;
      let best = HOMING_RANGE * HOMING_RANGE;
      for (const e of this.enemies) {
        if (!canTargetEnemy(this, e) || b.hitList.includes(e)) continue;
        const d = (e.x - b.x) ** 2 + (e.y - b.y) ** 2;
        if (d < best) {
          best = d;
          target = e;
        }
      }
      if (target) {
        const speed = Math.hypot(b.vx, b.vy) || p.projSpeed;
        const desired = Math.atan2(target.y - b.y, target.x - b.x);
        const current = Math.atan2(b.vy, b.vx);
        let diff = desired - current;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turn = HOMING_TURN_RATE * travelTime;
        const next = current + Math.max(-turn, Math.min(turn, diff));
        b.vx = Math.cos(next) * speed;
        b.vy = Math.sin(next) * speed;
      }
    }
    const origin = { x: b.x, y: b.y };
    b.x += b.vx * travelTime;
    b.y += b.vy * travelTime;
    b.life -= travelTime;
    const isTrue = b.round?.trueDamage === true;
    if (this.arena.acceptsHits) {
      const profile = b.attackProfile ?? (b.special ? PA.chargedBullet : PA.bullet);
      this.arena.sweep(this, {
        source: "player", once: b, profile: isTrue ? withDamageType(profile, "true") : profile,
      }, origin.x, origin.y, b, b.size);
    }
    // S2「贯穿轨迹」：沿路径投放能量线节点（节流 0.05s，寿命 0.6s）。
    // 用节点而不是连续几何，是为了让结算保持 O(节点数 × 敌人数) 的简单上界。
    if (b.trail && b.trail > 0) {
      b.trailT = (b.trailT ?? 0) - travelTime;
      if (b.trailT <= 0) {
        b.trailT = 0.05;
        this.trailZones.push({
          x: b.x,
          y: b.y,
          R: 7,
          t: 0.6,
          dmg: projectileTrailDamage(b.dmg),
          hit: [],
          ...projectileSnapshot(this),
          ...(b.special ? { lifestealMul: SPECIAL_LIFESTEAL_MUL } : {}),
        });
      }
    }
    let remove = false;
    // 每枚弹本步只检查开始时的名单。下一枚弹、下一步推进都能击中新生成的子体。
    for (let j = 0, count = this.enemies.length; j < count; j++) {
      const e = this.enemies[j];
      if (!canCollideWithEnemy(this, e) || b.hitList.includes(e)) continue;
      const dx = e.x - b.x,
        dy = e.y - b.y;
      const rr = e.r + b.size;
      if (dx * dx + dy * dy < rr * rr) {
        const knockPx = b.special
          ? KNOCK.shooter.charged
          : KNOCK.shooter.bolt;
        const kx = (b.vx / p.projSpeed) * knockPx,
          ky = (b.vy / p.projSpeed) * knockPx;
        // S2「距离即收益」满档：发射时固化的暴击加成，在命中这一刻并入快照。
        // 用浅拷贝而不是改 b.stats（快照是只读的，且多发子弹可能共享同一对象）。
        const stats =
          b.critBonus && b.stats
            ? { ...b.stats, critChance: b.stats.critChance + b.critBonus }
            : b.stats;
        const special = b.special === true;
        const contactBase = b.dmg;
        const round = special ? b.round : undefined;
        // 每次接触只结算一击。弹体和附真共用暴击，物理生命附伤不随它们放大。
        const x = e.x, y = e.y;
        const hit = this.hurtEnemy(e, projectileBodyDamage(contactBase, isTrue), kx, ky, {
          src: "bullet",
          ...withDamageType(b.attackProfile ?? (special ? PA.chargedBullet : PA.bullet),
            isTrue ? "true" : b.attackProfile?.type ?? "physical"),
          attackerStats: stats,
          origin,
          gambleAtLaunch: b.gambleAtLaunch,
          specialHit: round,
          stagger: b.round?.stagger,
          components: projectileHpComponents(contactBase, e, round),
          ...(special
            ? { lifestealMul: SPECIAL_LIFESTEAL_MUL }
            : {}),
          ...(round?.partialTrue ? { trueFraction: PARTIAL_TRUE_FRACTION } : {}),
        });
        if (hit && hit.effectiveHpLoss > 0 && this.prof === "shooter" && this.shooterWeapon === "charged") {
          this.weaponEvents.push({ kind: "contact", at: this.time, x, y, angle: Math.atan2(b.vy, b.vx), special });
        }
        if (special && hit && hit.effectiveHpLoss > 0) {
          const split = hit.killed && round?.fission;
          if (this.tutorialMode) this.tutorialSpecialHits += 1;
          else this.gainSpecialXp(1);
          if (split) launchFission(this, e, contactBase);
        }
        // 已出膛的弹丸碰上转场首领仍会消耗贯穿，不能等到无敌结束再补打。
        b.hitList.push(e);
        if (b.pierce > 0) {
          b.pierce--;
          // S2：衰减系数从硬编码 0.85 改为发射时固化的属性值
          //（射手职业 0.5、快速装填 0.8；超载装填改为 30% 地板，不再回到 100%）
          b.dmg = projectilePierceDamage(b.dmg, b.falloff, b.launchDmg, b.pierceFloor);
        } else remove = true;
        if (remove) break;
      }
    }
    if (
      b.x < -20 ||
      b.x > WORLD.w + 20 ||
      b.y < -20 ||
      b.y > WORLD.h + 20
    )
      remove = true;
    if (remove || b.life <= 0) this.bullets.splice(i, 1);
  }

  // ---- S2「贯穿轨迹」能量线结算 ----
  // 每个节点对同一个敌人只结算一次（hit 记录），所以「穿过其间」的敌人
  // 无论停留多久都只吃一次 15%，符合「擦过即受伤」的直觉且有明确上界。
  for (let i = this.trailZones.length - 1; i >= 0; i--) {
    const z = this.trailZones[i];
    z.t -= dt;
    if (z.t <= 0) {
      this.trailZones.splice(i, 1);
      continue;
    }
    for (let j = 0, count = this.enemies.length; j < count; j++) {
      const e = this.enemies[j];
      if (!canHitEnemy(this, e) || z.hit.includes(e)) continue;
      const dx = e.x - z.x,
        dy = e.y - z.y;
      const rr = z.R + e.r;
      if (dx * dx + dy * dy < rr * rr) {
        z.hit.push(e);
        this.hurtEnemy(e, z.dmg, 0, 0, {
          src: "bullet",
          ...PA.trail,
          origin: z,
          attackerStats: z.stats,
          gambleAtLaunch: z.gambleAtLaunch,
          ...(z.lifestealMul !== undefined
            ? { lifestealMul: z.lifestealMul }
            : {}),
        });
      }
    }
  }

  // ---- 敌方弹幕 ----
  if (this.waveCleared) return;
  for (let i = this.ebullets.length - 1; i >= 0; i--) {
    const b = this.ebullets[i];
    b.x += b.vx * enemyDt;
    b.y += b.vy * enemyDt;
    b.life -= enemyDt;
    if (b.life <= 0) {
      this.ebullets.splice(i, 1);
      continue;
    }
    const dx = p.x - b.x,
      dy = p.y - b.y,
      rr = p.r + b.r;
    if (dx * dx + dy * dy < rr * rr) {
      // 首次重叠就用完本弹。不计入导弹清弹额度，保护结束后也不补判。
      this.ebullets.splice(i, 1);
      if (p.hurtCd > 0 || this.dashProtected || this.warriorLeapInvulnT > 0 ||
          this.warriorLeapState?.phase === "fall" || this.warriorLeapState?.triStage3) continue;
      const hit = this.damagePlayer(b.dmg, {
        ...(b.attackProfile ?? HA.projectile),
        cause: "projectile",
        firedBy: b.firedBy,
        attackerStats: b.stats,
      });
      if (hit.killed) return true;
      if (this.waveCleared) break; // 本弹触发碎盾反震，剩余弹幕已撤销。
    }
  }
}
