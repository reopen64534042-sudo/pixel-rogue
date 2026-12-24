import { WORLD } from "../data/constants";
import {
  HOMING_RANGE,
  HOMING_TURN_RATE,
  PARTIAL_TRUE_FRACTION,
  SPECIAL_LIFESTEAL_MUL,
} from "../data/specialShot";
import { KNOCK } from "../data/knockback";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import type { GameCore } from "./GameCore";
import type { Bullet } from "./types";
import { HOSTILE_ATTACK_PROFILES as HA, PLAYER_ATTACK_PROFILES as PA, withDamageType } from "../data/attackProfiles";
import { projectileTrailDamage, projectileHitDamage, projectilePierceDamage, ricochetDamage, reflectedProjectileDamage } from "./DamageMath";

// 在每个接触点读取当前强化，不改变穿透弹命中敌人后才获得升级的顺序。
function isTrueBullet(core: GameCore, b: Bullet): boolean {
  return (b.special === true && core.specialUpgrades.includes("trueDamage")) || b.inheritTrue === true;
}

export function updateProjectiles(this: GameCore, dt: number) {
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
    if (
      (b.special || b.inheritHoming) &&
      this.specialUpgrades.includes("homing")
    ) {
      let target = null;
      let best = HOMING_RANGE * HOMING_RANGE;
      for (const e of this.enemies) {
        if (e.dead || b.hitList.includes(e)) continue;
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
    b.x += b.vx * travelTime;
    b.y += b.vy * travelTime;
    b.life -= travelTime;
    if (this.arena.acceptsHits) {
      const profile = b.attackProfile ?? (b.special ? PA.chargedBullet : PA.bullet);
      const isTrue = isTrueBullet(this, b);
      this.arena.sweep(this, {
        source: "player", once: b, profile: isTrue ? withDamageType(profile, "true") : profile,
      }, b.x - b.vx * travelTime, b.y - b.vy * travelTime, b, b.size);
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
          ...(b.special ? { lifestealMul: SPECIAL_LIFESTEAL_MUL } : {}),
        });
      }
    }
    let remove = false;
    for (const e of this.enemies) {
      if (e.dead || b.hitList.includes(e)) continue;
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
        const isTrue = isTrueBullet(this, b);
        const hitDmg = projectileHitDamage(b.dmg, e.hp, e.maxhp,
          special && this.specialUpgrades.includes("currentHpDamage"),
          special && this.specialUpgrades.includes("maxHpDamage"), isTrue);
        const partialTrue =
          special && this.specialUpgrades.includes("partialTrue");
        // 完全真实伤害：无视防御，但直伤只结算 80%；分裂/穿透衰减仍作用在 b.dmg 上。
        // 强化普通弹继承真伤时同样吃 80%，但仍不是 special（不叠标记/裂变/强化弹经验）。
        this.hurtEnemy(e, hitDmg, kx, ky, {
          src: "bullet",
          ...withDamageType(b.attackProfile ?? (special ? PA.chargedBullet : PA.bullet),
            isTrue ? "true" : b.attackProfile?.type ?? "physical"),
          attackerStats: stats,
          specialHit: special,
          ...(special
            ? { lifestealMul: SPECIAL_LIFESTEAL_MUL }
            : {}),
          ...(partialTrue ? { trueFraction: PARTIAL_TRUE_FRACTION } : {}),
        });
        if (special) {
          if (this.tutorialMode) this.tutorialSpecialHits += 1;
          else this.gainSpecialXp(1);
        }
        b.hitList.push(e);
        if (b.pierce > 0) {
          b.pierce--;
          // S2：衰减系数从硬编码 0.85 改为发射时固化的属性值
          //（射手职业 0.5、快速装填 0.8；超载装填改为 30% 地板，不再回到 100%）
          b.dmg = projectilePierceDamage(b.dmg, b.falloff, b.launchDmg, b.pierceFloor);
        } else if (b.jumps > 0) {
          // 弹射: 转向最近的未命中敌人
          const t = this.nearestEnemy(b.x, b.y, 95, e);
          if (t) {
            const a = Math.atan2(t.y - b.y, t.x - b.x);
            const sp = Math.hypot(b.vx, b.vy);
            b.vx = Math.cos(a) * sp;
            b.vy = Math.sin(a) * sp;
            b.dmg = ricochetDamage(b.dmg);
            b.jumps--;
            b.life = 1.1;
            this.audio.beep(900, 0.04, "square", 0.02, 200);
          } else {
            remove = true;
          }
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
    for (const e of this.enemies) {
      if (e.dead || z.hit.includes(e)) continue;
      const dx = e.x - z.x,
        dy = e.y - z.y;
      const rr = z.R + e.r;
      if (dx * dx + dy * dy < rr * rr) {
        z.hit.push(e);
        this.hurtEnemy(e, z.dmg, 0, 0, {
          src: "bullet",
          ...PA.trail,
          ...(z.lifestealMul !== undefined
            ? { lifestealMul: z.lifestealMul }
            : {}),
        });
      }
    }
  }

  // ---- 敌方弹幕 ----
  for (let i = this.ebullets.length - 1; i >= 0; i--) {
    const b = this.ebullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0) {
      this.ebullets.splice(i, 1);
      continue;
    }
    // Issue #49：环绕飞刃反弹敌方弹幕（碰到即反弹，伤害不衰减，无冷却）
    if (p.bladeReflect && !b.reflected && p.orbit > 0) {
      const warriorReflect =
        this.prof === "warrior" && (p.upCounts["刃返"] || 0) > 0;
      const orbitR = warriorReflect ? WB.antiRanged.orbitRadius : 26;
      const longerBlade =
        warriorReflect && (p.upCounts["刃轮"] || 0) > 0
          ? WB.antiRanged.hitRadiusBonus
          : 0;
      const hitR = b.r + 5 + longerBlade;
      for (let i = 0; i < p.orbit; i++) {
        const ba = p.orbA + (i * Math.PI * 2) / p.orbit;
        const bx = p.x + Math.cos(ba) * orbitR;
        const by = p.y + Math.sin(ba) * orbitR;
        const rdx = b.x - bx,
          rdy = b.y - by;
        if (rdx * rdx + rdy * rdy < hitR * hitR) {
          b.vx = -b.vx;
          b.vy = -b.vy;
          if (warriorReflect)
            b.dmg = reflectedProjectileDamage(b.dmg, p.damage);
          b.reflected = true;
          b.life = Math.max(b.life, 3);
          this.addText(b.x, b.y - 6, "反弹", "#9fe1ff");
          this.audio.beep(1200, 0.05, "square", 0.03, 250);
          break;
        }
      }
    }
    // 反弹后的弹幕对敌人结算（不衰减；不再伤害玩家）
    if (b.reflected) {
      let hit = false;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const edx = e.x - b.x,
          edy = e.y - b.y;
        const err = e.r + b.r;
        if (edx * edx + edy * edy < err * err) {
          const kx = (b.vx / 200) * KNOCK.shooter.reflect,
            ky = (b.vy / 200) * KNOCK.shooter.reflect;
          this.hurtEnemy(e, b.dmg, kx, ky, {
            src: "reflect",
            ...PA.reflect,
          });
          hit = true;
          break;
        }
      }
      if (hit) {
        this.ebullets.splice(i, 1);
        continue;
      }
      continue;
    }
    const dx = p.x - b.x,
      dy = p.y - b.y,
      rr = p.r + b.r;
    if (
      dx * dx + dy * dy < rr * rr &&
      p.hurtCd <= 0 &&
      !this.dashProtected &&
      this.warriorLeapInvulnT <= 0 &&
      this.warriorLeapState?.phase !== "fall" &&
      this.warriorLeapState?.triStage3 !== true
    ) {
      this.ebullets.splice(i, 1);
      const hit = this.damagePlayer(b.dmg, {
        ...(b.attackProfile ?? HA.projectile),
        cause: "projectile",
        firedBy: b.firedBy,
        attackerStats: b.stats,
      });
      if (hit.killed) return true;
    }
  }
}
