import { updateLaser } from "./LaserSystem";
import { updateMissile } from "./MissileSystem";
import type { GameCore } from "./GameCore";
import { PLAYER_ATTACK_PROFILES as PA } from "../data/attackProfiles";
import { SPECIAL_SHOT_EVERY } from "../data/constants";
import {
  DOUBLE_SHOT_DAMAGE_MUL,
  OVERLOAD_EVERY,
  PIERCE_FLOOR_OVERLOAD,
  getSpecialLevelStats,
} from "../data/specialShot";
import { currentHealingEfficiency } from "./CombatSystem";
import { getPlayerCombatStats } from "./CombatStats";
import {
  fireSpecialLaser,
  launchSpecialMissile,
  updateSpecialMissiles,
} from "./SpecialSystem";
import { professionPierce } from "./AttributeSources";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import {
  laserOutputRate,
  shooterBaseDamage,
  shooterLaunchDamage,
  chargedShotDamage,
  shooterShotDamage,
  shooterDistanceBonus,
  orbitDamage,
  meteorDamage,
  multishotSpread,
  burnGroundDps,
} from "./DamageMath";
import { updateWarriorCombat } from "./WarriorSystem";
import { KNOCK } from "../data/knockback";

/** 强化弹普通射击频率，包含狂热、战意与冲刺加速。 */
export function chargedFireRate(core: GameCore): number {
  return laserOutputRate(core.player) * (core.dashFireBoostT > 0 ? 1.2 : 1);
}

export function updateAttacks(this: GameCore, dt: number) {
  const p = this.player;
  // ---- 自动攻击 ----
  // S3：法师的主输出是法阵施法（MageSystem），不是魔弹。
  // 只门控「发射弹丸」这一段——环绕飞刃等共享机制仍在下面照常结算。
  // 射手路径条件恒真，逐位不变。
  p.fireCd -= dt;
  if (this.prof === "warrior") updateWarriorCombat.call(this, dt);
  if (this.prof === "shooter" && this.shooterWeapon === "laser") updateLaser.call(this, dt);
  if (this.prof === "shooter" && this.shooterWeapon === "missile") updateMissile.call(this, dt);
  if (this.prof === "shooter" && this.shooterWeapon === "charged" && p.fireCd <= 0) {
    // S1：射程改为玩家属性（base 130）；索敌半径与弹道 life 共用同一值
    const tgt = this.nearestEnemy(p.x, p.y, p.attackRange);
    if (tgt) {
      p.fireCd = 1 / chargedFireRate(this);
      const base = Math.atan2(tgt.y - (p.y - 3), tgt.x - p.x);
      // S2「距离即收益」：按目标距离占射程的比例分档，发射时固化到这一发。
      // 为什么按比例而不是固定 px：射程会随长弓/属性成长，固定 px 档位在后期
      // 会退化成「贴身档」，同一句描述的语义就崩了。
      const dist = Math.hypot(tgt.x - p.x, tgt.y - p.y);
      let distMul = 1;
      let critBonus = 0;
      let specialRangePierce = 0;
      if (p.distanceDmg > 0) {
        const ratio = dist / p.attackRange;
        const bonus = shooterDistanceBonus(ratio);
        distMul = bonus.damage;
        critBonus = bonus.crit;
        specialRangePierce = bonus.pierce;
      }
      // S2「贯穿轨迹」：弹道留下 0.6 秒能量线（机制在 ProjectileSystem 结算）
      // 强化弹专属触发，普通弹不再留轨迹。
      const hasTrail =
        (p.upCounts["贯穿轨迹"] || 0) > 0;
      // 核心链：基础固定每 4 发；快速/超载只改穿透与衰减，不再减少计数。
      const specialEvery = SPECIAL_SHOT_EVERY;
      this.shotCounter++;
      const naturalSpecial = this.shotCounter >= specialEvery;
      if (naturalSpecial) this.shotCounter = 0;
      // 「装填」/「赌命」：闪避、冲刺或接触装填的下一发，以及赌命窗口内全部按强化弹处理。
      const special =
        naturalSpecial || this.specialLoaded || this.dodgeProcT > 0;
      if (this.specialLoaded) this.specialLoaded = false;
      const specialStats = getSpecialLevelStats(this.specialLevel);
      const baseDmg = shooterBaseDamage(p, distMul);
      const specialBaseDmg = chargedShotDamage(baseDmg, specialStats.mul);
      const enhancedNormal =
        !special && this.specialUpgrades.includes("enhancedNormal");
      // 「过载」按强化弹触发次数计，不按弹丸数；齐射/连发只算一次。
      let overloaded = false;
      if (special && this.specialUpgrades.includes("overload")) {
        this.specialShotCount++;
        overloaded = this.specialShotCount % OVERLOAD_EVERY === 0;
      }
      // 「齐射」：只让强化弹一次 3 发，普通射击仍按原弹道数。
      const volley =
        special && (p.upCounts["齐射"] || 0) > 0 ? 3 : 1;
      const volleyMul = volley > 1 ? 0.5 : 1;
      const shotDmg = shooterShotDamage(baseDmg, specialBaseDmg, special, enhancedNormal, overloaded);
      const copies =
        special && this.specialUpgrades.includes("doubleShot") ? 2 : 1;
      const copyDamageMul = copies > 1 ? DOUBLE_SHOT_DAMAGE_MUL : 1;
      const shots = special ? volley : p.multishot;
      for (let i = 0; i < shots; i++) {
        // Issue #36 动态散布：目标附近敌人越少，弹道越收拢（孤立目标近平行）
        const near = this.enemies.reduce(
          (n, e) =>
            (e.x - tgt.x) ** 2 + (e.y - tgt.y) ** 2 < 110 * 110 ? n + 1 : n,
          0,
        );
        const center = base + (i - (shots - 1) / 2) * multishotSpread(near);
        for (let copy = 0; copy < copies; copy++) {
          const a = center + (copy - (copies - 1) / 2) * 0.05;
          // 出膛横向错开：多弹道/连发从枪口就看得见，避免贴在一起像命中后才分裂。
          const lateral =
            (copy - (copies - 1) / 2) * 5 +
            (i - (shots - 1) / 2) * 3;
          const sx = p.x + Math.cos(a + Math.PI / 2) * lateral;
          const sy = p.y - 3 + Math.sin(a + Math.PI / 2) * lateral;
          const launchDmg = shooterLaunchDamage(shotDmg, copyDamageMul, volleyMul);
          const inheritsSpecial = special || enhancedNormal;
          const hasPierceFloor =
            inheritsSpecial && (p.upCounts["超载装填"] || 0) > 0;
          this.bullets.push({
            attackProfile: special ? PA.chargedBullet : PA.bullet,
            x: sx,
            y: sy,
            vx: Math.cos(a) * p.projSpeed,
            vy: Math.sin(a) * p.projSpeed,
            dmg: launchDmg,
            // S2：穿透次数 = 天赋写入值 + 职业基础（射手 +1）。
            // 强化普通弹继承强化弹的穿透；普通弹不继承。
            pierce:
              p.pierce +
              professionPierce(this.prof) +
              (inheritsSpecial
                ? specialStats.pierceBonus + specialRangePierce
                : 0),
            falloff: p.pierceFalloff,
            life:
              special && specialStats.infiniteFlight
                ? Number.POSITIVE_INFINITY
                : p.attackRange / p.projSpeed,
            size: 2 * p.area,
            jumps: p.ricochet,
            hitList: [],
            trail: hasTrail && special ? 0.6 : 0,
            critBonus,
            ...(special ? { special: true } : {}),
            ...(hasPierceFloor
              ? {
                  launchDmg,
                  pierceFloor: PIERCE_FLOOR_OVERLOAD,
                }
              : {}),
            ...(enhancedNormal
              ? {
                  inheritTrue: this.specialUpgrades.includes("trueDamage"),
                  inheritHoming: this.specialUpgrades.includes("homing"),
                }
              : {}),
            // S3-B 定稿接口：攻击方属性发射时固化，与敌方弹丸快照对称
            stats: getPlayerCombatStats(p),
          });
        }
      }
      if (special && this.specialUpgrades.includes("laser")) {
        fireSpecialLaser.call(this, tgt, shotDmg);
      }
      if (special && this.specialUpgrades.includes("missile")) {
        launchSpecialMissile.call(this, tgt, shotDmg);
      }
      this.audio.beep(
        special ? 880 : 620,
        special ? 0.08 : 0.05,
        special ? "triangle" : "square",
        special ? 0.04 : 0.02,
        special ? -160 : -250,
      );
    } else p.fireCd = 0.06;
  }

  // ---- 环绕飞刃 ----
  if (p.orbit > 0) {
    const warriorBlades =
      this.prof === "warrior" && (p.upCounts["护刃"] || 0) > 0;
    const cfg = WB.antiRanged;
    p.orbA += (warriorBlades ? cfg.orbitSpeed : 4) * dt;
    const orbitR = warriorBlades ? cfg.orbitRadius : 26 * p.area;
    const hitBonus = warriorBlades
      ? cfg.hitRadiusBonus
      : 3 + 3 * p.area;
    for (let i = 0; i < p.orbit; i++) {
      const a = p.orbA + (i * Math.PI * 2) / p.orbit;
      const bx = p.x + Math.cos(a) * orbitR,
        by = p.y + Math.sin(a) * orbitR;
      for (const e of this.enemies) {
        if (e.dead || e.orbCd > 0) continue;
        const dx = e.x - bx,
          dy = e.y - by;
        const orbR = e.r + hitBonus;
        if (dx * dx + dy * dy < orbR * orbR) {
          e.orbCd = 0.35;
          const kd = Math.hypot(e.x - p.x, e.y - p.y) || 1;
          this.hurtEnemy(
            e,
            orbitDamage(p, warriorBlades),
            ((e.x - p.x) / kd) * KNOCK.orbit,
            ((e.y - p.y) / kd) * KNOCK.orbit,
            {
              src: "orbit",
              ...(warriorBlades ? PA.warriorOrbit : PA.orbit),
            },
          );
          if (warriorBlades && (p.upCounts["刃轮"] || 0) > 0)
            p.hp = Math.min(
              p.maxhp,
              p.hp + p.maxhp * cfg.healPct * currentHealingEfficiency(this),
            );
        }
      }
    }
  }

  // ---- 焦土燃烧地带（Issue #45） ----
  for (let i = this.burnZones.length - 1; i >= 0; i--) {
    const z = this.burnZones[i];
    z.t -= dt;
    if (z.t <= 0) {
      const shown = Math.round(z.tickDmg ?? 0);
      if (z.showDamage && shown > 0)
        this.addText(z.x, z.y - 8, shown, "#ff9a3d");
      this.burnZones.splice(i, 1);
      continue;
    }
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - z.x,
        dy = e.y - z.y;
      if (dx * dx + dy * dy < z.R * z.R) {
        // PR #4 评审 P1：经 fire/dot/preserve-float 管线结算（吃火抗与火系增伤），
        // 死亡/掉落顺序与旧直算一致；中性敌人数值逐位不变
        const result = this.applyBurnGroundDot(
          e,
          z.dps ?? burnGroundDps(p),
          dt,
        );
        if (z.showDamage)
          z.tickDmg = (z.tickDmg ?? 0) + result.effectiveHpLoss;
        if (e.hp <= 0) this.killEnemy(e);
      }
    }
    if (z.showDamage && z.tickT !== undefined) {
      z.tickT -= dt;
      if (z.tickT <= 0) {
        const shown = Math.round(z.tickDmg ?? 0);
        if (shown > 0) this.addText(z.x, z.y - 8, shown, "#ff9a3d");
        z.tickDmg = 0;
        z.tickT = 0.5;
      }
    }
  }

  // ---- 陨星 ----
  if (p.meteor > 0) {
    p.meteorT -= dt;
    if (p.meteorT <= 0) {
      p.meteorT = Math.max(2.2, 4.6 - p.meteor * 0.4);
      const tgt = this.enemies.filter((e) => !e.dead);
      if (tgt.length) {
        let t = tgt[Math.floor(Math.random() * tgt.length)];
        // Issue #45 天眼制导：砸向敌人最密集处
        if (p.meteorGuided) {
          let best = -1;
          for (const c of tgt) {
            const n = tgt.filter(
              (o) => (o.x - c.x) ** 2 + (o.y - c.y) ** 2 < 90 * 90,
            ).length;
            if (n > best) {
              best = n;
              t = c;
            }
          }
        }
        this.meteors.push({ x: t.x, y: t.y, t: 0.8, R: 34 * p.area });
      }
    }
  }
  for (let i = this.meteors.length - 1; i >= 0; i--) {
    const m = this.meteors[i];
    m.t -= dt;
    if (m.t <= 0) {
      this.meteors.splice(i, 1);
      const R = m.R;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dx = e.x - m.x,
          dy = e.y - m.y;
        if (dx * dx + dy * dy < R * R)
          this.hurtEnemy(e, meteorDamage(p), 0, 0, {
            origin: m,
            noChain: true,
            fromExplode: true,
            src: "meteor",
            ...PA.meteor,
          });
      }
      // Issue #45 焦土燃烧：陨星落点燃烧地带
      if (p.burnGround) this.burnZones.push({ x: m.x, y: m.y, R: m.R, t: 5 });
      for (let j = 0; j < 14; j++) {
        const a = Math.random() * Math.PI * 2;
        this.parts.push({
          x: m.x,
          y: m.y,
          vx: Math.cos(a) * 140,
          vy: Math.sin(a) * 140,
          life: 0.4,
          c: Math.random() < 0.5 ? "#ff9a3d" : "#ffe14a",
        });
      }
      this.shake = Math.min(this.shake + 3, 6);
      this.audio.beep(90, 0.25, "sawtooth", 0.07, -40);
    }
  }

  for (let i = this.lasers.length - 1; i >= 0; i--) {
    this.lasers[i].t -= dt;
    if (this.lasers[i].t <= 0) this.lasers.splice(i, 1);
  }
  updateSpecialMissiles.call(this, dt);
}
