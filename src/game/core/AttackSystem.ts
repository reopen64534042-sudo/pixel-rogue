import { statBase } from "../data/stats";
import { StaggerAction } from "./Stagger";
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
import { canTargetEnemy } from "./EnemyDamageApplication";
import {
  fireSpecialLaser,
  launchSpecialMissile,
  projectileSnapshot,
  snapshotChargedRound,
  updateSpecialMissiles,
} from "./SpecialSystem";
import { professionPierce } from "./AttributeSources";
import {
  laserOutputRate,
  shooterBaseDamage,
  shooterLaunchDamage,
  chargedShotDamage,
  shooterShotDamage,
  shooterDistanceBonus,
  multishotSpread,
} from "./DamageMath";
import { updateWarriorCombat } from "./WarriorSystem";

/** 强化弹普通射击频率，包含狂热、战意与冲刺加速。 */
export function chargedFireRate(core: GameCore): number {
  return laserOutputRate(core.player) * (core.dashFireBoostT > 0 ? 1.2 : 1);
}

export function updateAttacks(this: GameCore, dt: number) {
  const p = this.player;
  // ---- 自动攻击 ----
  // S3：法师的主输出是法阵施法（MageSystem），不是魔弹。
  // 射手路径条件恒真，逐位不变。
  p.fireCd -= dt;
  if (this.prof === "warrior") updateWarriorCombat.call(this, dt);
  if (this.prof === "shooter" && this.shooterWeapon === "laser") updateLaser.call(this, dt);
  if (this.prof === "shooter" && this.shooterWeapon === "missile") updateMissile.call(this, dt);
  if (this.prof === "shooter" && this.shooterWeapon === "charged" && p.fireCd <= 0) {
    // S1：射程改为玩家属性（base 130）；索敌半径与弹道 life 共用同一值
    const tgt = this.nearestEnemy(p.x, p.y, p.attackRange, undefined, canTargetEnemy);
    if (tgt) {
      const rate = chargedFireRate(this);
      p.fireCd = 1 / rate;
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
      const round = { ...snapshotChargedRound(this, special, enhancedNormal),
        stagger: StaggerAction.regular(special ? "charged" : "bullet", rate / statBase("shooter").fireRate) };
      const snapshot = projectileSnapshot(this);
      // 同轮各路共用一次目标密度判断，孤立目标近平行。
      const near = this.enemies.reduce(
        (n, e) => canTargetEnemy(this, e) &&
          (e.x - tgt.x) ** 2 + (e.y - tgt.y) ** 2 < 110 * 110 ? n + 1 : n,
        0,
      );
      for (let i = 0; i < shots; i++) {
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
            jumps: 0,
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
            round,
            ...snapshot,
          });
        }
      }
      if (special && this.specialUpgrades.includes("laser")) {
        fireSpecialLaser.call(this, tgt, shotDmg);
      }
      if (special && this.specialUpgrades.includes("missile")) {
        launchSpecialMissile.call(this, tgt, shotDmg);
      }
      // 每轮一次枪口和发射声，齐射、连发各弹体仍按实际轨迹绘制。
      this.weaponEvents.push({ kind: "shot", at: this.time, x: p.x, y: p.y, angle: base, special });
    } else p.fireCd = 0;
  }

  // 强化弹导弹留下的灼烧区域，伤害在发射时锁定。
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
    for (let j = 0, count = this.enemies.length; j < count; j++) {
      const e = this.enemies[j];
      if (e.dead) continue;
      const dx = e.x - z.x,
        dy = e.y - z.y;
      if (dx * dx + dy * dy < z.R * z.R) {
        // PR #4 评审 P1：经 fire/dot/preserve-float 管线结算（吃火抗与火系增伤），
        // 死亡/掉落顺序与旧直算一致；中性敌人数值逐位不变
        const result = this.applyBurnGroundDot(
          e,
          z.dps ?? 0,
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
  for (let i = this.lasers.length - 1; i >= 0; i--) {
    this.lasers[i].t -= dt;
    if (this.lasers[i].t <= 0) this.lasers.splice(i, 1);
  }
  updateSpecialMissiles.call(this, dt);
}
