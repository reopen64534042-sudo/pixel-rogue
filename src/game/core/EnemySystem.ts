import { isStaggered } from "./Stagger";
import { COUNTER } from "../data/katanaCounter";
import { WORLD, clamp, hash01 } from "../data/constants";
import {
  BOMBER_RADIUS,
  BURROWER,
  CHARGER_CHARGE,
  CONTACT_RECHECK_SECONDS,
  DRUMMER_AURA,
  ELITE_AFFIXES,
  ELITE_NOVA,
  ELITE_SUMMON,
  WEB_SHOT,
  rollOrdinaryEnemy,
  ETYPES,
  BULWARK_GUARD,
  ELITE_DRUMMER_AURA,
} from "../data/enemies";
import { interruptEnemyAction, updateEnemyBehavior } from "./EnemyBehaviors";
import { chargeLaneLength, chase, distanceToWall, keepDistance, moveOnGround, pursuitTarget, separateEnemies } from "./EnemyMovement";
import { emitEnemyVisual } from "./EnemyVisualEvents";
import { ELEMENTAL_MAGE } from "../data/elementalMage";
import { resolveDifficulty } from "../data/difficulty";
import { getEnemyCombatStats, tickDefenseReductions } from "./CombatStats";
import { projectileSnapshot, snapshotChargedRound } from "./SpecialSystem";
import { professionPierce } from "./AttributeSources";
import { counterShotDamage, eliteNovaMultiplier, enemyAttackDamage, enemyContactDamage } from "./DamageMath";
import { getSpecialLevelStats } from "../data/specialShot";
import { frostSlowFactor, isFrostLocked, isFrozen, isParalyzed } from "./ElementMath";
import { resolveEnemyAttackBonuses, resolveEnemyDefense, resolveEnemySpawnStats } from "./EnemyStatSources";
import type { GameCore } from "./GameCore";
import { HOSTILE_ATTACK_PROFILES as HA, PLAYER_ATTACK_PROFILES as PA } from "../data/attackProfiles";
import { applyKnockback } from "./MeleeSystem";
import { constrainDomainWalking } from './DomainSystem';
import type { Enemy, Player } from "./types";

/**
 * 战鼓手光环：每帧按位置动态计算，不写回敌人字段（避免旧怪种对象形状变化）。
 * 多个战鼓手不叠加；被冻结/定身的鼓手不提供光环。
 */
function drummerAura(
  e: Enemy,
  drummers: readonly Enemy[],
): { speed: number; dmg: number } {
  let speed = 1, dmg = 1;
  for (const d of drummers) {
    if (d === e) continue;
    const dx = d.x - e.x;
    const dy = d.y - e.y;
    const aura = d.type === "drummer_elite" ? ELITE_DRUMMER_AURA : DRUMMER_AURA;
    if (dx * dx + dy * dy <= aura.radius * aura.radius) {
      speed = Math.max(speed, aura.speedMul);
      dmg = Math.max(dmg, aura.dmgMul);
    }
  }
  return { speed, dmg };
}

/** 麻痹：敌人下一次行动冷却 ×1.3（攻击间隔 +30%）。 */
function paraActionMul(e: Enemy): number {
  return isParalyzed(e) ? 1 + ELEMENTAL_MAGE.paralyze.attackSlow : 1;
}

export function spawnEnemy(
  this: GameCore,
  forceType?: string | null,
  elite = false,
) {
  const type = forceType || rollOrdinaryEnemy(this.waveN);
  const T = ETYPES[type];
  elite ||= T.eliteOnly === true;
  const difficulty = resolveDifficulty(this.waveN, this.qualityScore, {
    tier: this.difficultyTier,
    fateTax: this.fateTax,
  });
  // 防御属性只在生成时解析一次；伤害/快照路径继续读取实体字段。
  const defenseStats = resolveEnemyDefense(
    T,
    this.waveN,
    difficulty.armorAdd,
  );
  // 在世界内、远离玩家的位置生成
  let sx = this.player.x,
    sy = this.player.y;
  for (let tries = 0; tries < 5; tries++) {
    const a = Math.random() * Math.PI * 2;
    const x = this.player.x + Math.cos(a) * 300;
    const y = this.player.y + Math.sin(a) * 300;
    sx = clamp(x, 30, WORLD.w - 30);
    sy = clamp(y, 30, WORLD.h - 30);
    if (Math.hypot(sx - this.player.x, sy - this.player.y) > 150) break;
    if (tries === 4) {
      // 五次都被墙角截短时，仅翻转最后一次越界的分量，不再抽随机数。
      if (x !== sx) sx = clamp(2 * this.player.x - x, 30, WORLD.w - 30);
      if (y !== sy) sy = clamp(2 * this.player.y - y, 30, WORLD.h - 30);
    }
  }
  const speedJitter = 0.9 + Math.random() * 0.2;
  const spawnStats = resolveEnemySpawnStats(T, {
    wave: this.waveN,
    elite,
    speedJitter,
    ...(type === "boss_three" ? { boss: true } : {}),
    hpMul: type === "boss_three" ? difficulty.bossHpMul : difficulty.hpMul,
    eliteHpMul: difficulty.eliteHpMul,
    attackMul: difficulty.attackMul,
    speedMul: difficulty.speedMul,
  });
  this.enemies.push({
    type,
    spr: T.spr,
    x: sx,
    y: sy,
    hp: spawnStats.maxHp,
    maxhp: spawnStats.maxHp,
    speed: spawnStats.moveSpeed,
    dmg: spawnStats.attack,
    r: T.r * (elite ? 1.8 : 1),
    xp: elite ? 25 : T.xp,
    ...(difficulty.xpMul !== 1 ? { xpMul: difficulty.xpMul } : {}),
    elite: !!elite,
    flash: 0,
    orbCd: 0,
    slowT: 0,
    slowF: 0,
    burnT: 0,
    burnDps: 0,
    burnStacks: 0,
    // 「贯穿标记」：标记是敌人的属性，不是玩家的——同一目标才累计
    markHits: 0,
    markStacks: 0,
    markT: 0,
    frostStacks: 0,
    frozenT: 0,
    frostImmuneT: 0,
    seed: Math.random() * 10,
    shootCd: 1 + Math.random() * 1.5,
    fuse: 0,
    noDrop: false,
    // 每只敌人独立解析护甲、抗性、材质与通用减伤，保留未声明字段的缺省语义。
    ...defenseStats,
    ...(difficulty.damageTakenMul !== 1
      ? { damageTakenMul: difficulty.damageTakenMul }
      : {}),
    ...resolveEnemyAttackBonuses(T),
  });
  const spawned = this.enemies[this.enemies.length - 1];
  this.counter.pounces.register(this, spawned);
  if (T.behavior === "bulwark") spawned.guard = {
    angle: Math.atan2(this.player.y - sy, this.player.x - sx), ...BULWARK_GUARD, downT: 0,
  };
  if (elite && this.waveN >= difficulty.eliteAffixFrom) {
    // 用生成 seed 做确定性抽取，避免多消耗一次 Math.random 打乱既有序列。
    const roll = hash01(spawned.seed, this.waveN + 0.37);
    const used = new Set(this.waveEliteAffixes);
    const first = Math.floor(roll * ELITE_AFFIXES.length);
    spawned.affix = ELITE_AFFIXES[first];
    for (let offset = 0; offset < ELITE_AFFIXES.length; offset++) {
      const affix = ELITE_AFFIXES[(first + offset) % ELITE_AFFIXES.length];
      if (!used.has(affix)) { spawned.affix = affix; break; }
    }
    this.waveEliteAffixes.push(spawned.affix);
  }
  return spawned;
}

function defaultTarget(core: GameCore, e: Enemy): boolean {
  return !e.dead && !core.ultimate.frozen(e) && e.burrowState === undefined;
}

export function nearestEnemy(
  this: GameCore,
  x: number,
  y: number,
  maxD: number,
  exclude?: Enemy,
  eligible = defaultTarget,
) {
  let best = null,
    bd = maxD * maxD;
  for (const e of this.enemies) {
    if (e === exclude || !eligible(this, e)) continue;
    const dx = e.x - x,
      dy = e.y - y,
      d = dx * dx + dy * dy;
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

/** 追击、击退、其他怪的推挤或玩家位移都可能中止晶甲虫的连续贴身。 */
function releaseThrustContact(e: Enemy, p: Player, time: number) {
  if (e.thrustContactUntil !== undefined && (time + 1e-8 >= e.thrustContactUntil ||
      Math.hypot(p.x - e.x, p.y - e.y) >= p.r + e.r)) delete e.thrustContactUntil;
}

export function updateEnemies(this: GameCore, dt: number) {
  const p = this.player;
  const drummers = this.enemies.filter(
    (d) =>
      (d.type === "drummer" || d.type === "drummer_elite") &&
      !d.dead && !this.ultimate.frozen(d) && !isStaggered(this, d) &&
      !isFrozen(d) &&
      !isFrostLocked(d) && (d.type !== "drummer_elite" || ((d.stunT ?? 0) <= 0 && (d.domainStunUntil ?? 0) <= this.time)),
  );
  // 自动复活会同步重开本波，state 仍是 play，但旧敌人列表已失效。
  const waveEnemies = this.enemies;
  for (let i = waveEnemies.length - 1; i >= 0; i--) {
    const e = waveEnemies[i];
    if (e.dead) {
      waveEnemies.splice(i, 1);
      continue;
    }
    // 先于冻结、眩晕、追击处理。已经离开的玩家不能因怪物这一步追上来而延续贴身。
    releaseThrustContact(e, p, this.time);
    // Boss 的移动、持续状态与攻击由独立固定步系统推进。
    if (e.boss || this.ultimate.frozen(e)) continue;
    e.flash -= dt;
    e.slowT -= dt;
    tickDefenseReductions(e, dt);
    // 击退位移（近战模块写入，先于 AI 移动结算）
    const pulled = this.counter.pulling(e);
    if (!pulled) applyKnockback(e, dt);
    if (e.thrustContactUntil !== undefined) releaseThrustContact(e, p, this.time);
    // S5：陨星/法阵的落点提前量必须用**敌人真实速度**——旧实现假设
    // 「朝玩家移动」，射手后撤/横移时落点会落在玩家与敌人中间，永远打空。
    // 先归零，只有真正移动的分支在下面写回；冻结/死亡的敌人保持 0。
    // 仅法师路径物化，射手路径的敌人对象形状不变（parity 逐字段对照）。
    if (this.prof === "mage") {
      e.vx = 0;
      e.vy = 0;
    }
    const moveX0 = e.x;
    const moveY0 = e.y;
    const committedCharge = e.chargeState === "dash";
    // 最后一次位移会移除 action，仍须区分这一步的突进和下一步的普通接触。
    const thrust = e.action?.kind === "thrust" && e.action.phase === "active" ? e.action : undefined;
    // 表现层：精英滴熔岩、火囊虫奔袭掉火星。
    // 刻意用确定性相位而非 Math.random —— 后者会错开随机序列，破坏 parity 对照。
    if (e.elite && Math.sin(this.enemyTime * 7 + e.seed * 13) > 0.97) {
      this.parts.push({
        x: e.x + Math.sin(e.seed * 31) * 5,
        y: e.y + 4,
        vx: 0,
        vy: 42,
        life: 0.7,
        c: "#ff6a2b",
      });
    }
    if (
      e.type === "bomber" &&
      !e.fuse &&
      Math.sin(this.enemyTime * 23 + e.seed * 11) > 0.93
    ) {
      this.parts.push({
        x: e.x,
        y: e.y + 2,
        vx: 0,
        vy: -18,
        life: 0.25,
        c: "#ff8a2b",
      });
    }
    // 「贯穿标记」为常驻标记；markT/markHits 仅保留给旧存档与实体形状。
    if (e.action && (isFrozen(e) || isFrostLocked(e) ||
      (e.stunT ?? 0) > 0 || (e.domainStunUntil ?? 0) > this.time)) interruptEnemyAction(e);
    // 元素法师：冻结（凝冰满层）与霜牢都定身。计时由
    // ElementSystem.updateMageElements 推进，这里只判定。
    if (isFrozen(e)) continue;
    if (isFrostLocked(e)) continue;
    // 大剑震地与方尖碑等共用眩晕。期间跳过整段 AI，仍可受击。
    if (e.stunT !== undefined) {
      if (e.stunT > 0) {
        e.stunT -= dt;
        if (e.stunT > 0) continue;
      }
      delete e.stunT;
    }
    if (pulled || (e.domainStunUntil??0)>this.time || isStaggered(this, e)) continue;
    // 明镜锁定最后可见位置。法师残影仍只改变原本受嘲讽的攻击。
    const visible = this.hostileTarget;
    const target = pursuitTarget(this, e, visible);
    const { x: targetX, y: targetY } = target;
    let a = Math.atan2(targetY - e.y, targetX - e.x);
    if (e.type === "bat") a += Math.sin(this.enemyTime * 6 + e.seed) * 0.5;
    const aura = drummerAura(e, drummers);
    if ((e.rallyUntil ?? 0) > this.enemyTime) aura.speed = Math.max(aura.speed, ELITE_DRUMMER_AURA.speedMul);
    // 精英词缀：召唤蝙蝠 / 冰霜新星；分裂在 killEnemy 结算。
    if (e.elite && e.affix) {
      if (e.affix === "summon") {
        e.affixT = (e.affixT ?? 3.2) - dt;
        if (e.affixT <= 0) {
          const livingBats = this.enemies.filter(
            (o) => !o.dead && o.type === "bat",
          ).length;
          if (livingBats < 12) {
            for (let i = 0; i < ELITE_SUMMON.count && this.enemies.length < 160; i++) {
              this.spawnEnemy("bat");
              const bat = this.enemies[this.enemies.length - 1];
              bat.x = clamp(e.x + (i === 0 ? -12 : 12), 24, WORLD.w - 24);
              bat.y = clamp(e.y + 8, 24, WORLD.h - 24);
              bat.maxhp = Math.max(1, Math.round(bat.maxhp * 0.7));
              bat.hp = bat.maxhp;
              bat.noDrop = true;
              bat.xp = 0;
            }
            this.addText(e.x, e.y - e.r - 12, "召唤", "#b05cff");
            emitEnemyVisual(this, e, "summon", e, 26);
            this.audio.beep(520, 0.12, "triangle", 0.05, 120);
          }
          e.affixT = ELITE_SUMMON.interval * paraActionMul(e);
        }
      } else if (e.affix === "nova") {
        if ((e.novaT ?? 0) > 0) {
          e.novaT = (e.novaT ?? 0) - dt;
          if (e.novaT <= 0) {
            emitEnemyVisual(this, e, "nova", e, ELITE_NOVA.radius);
            const hit =
              Math.hypot(p.x - e.x, p.y - e.y) < ELITE_NOVA.radius;
            if (hit && p.hurtCd <= 0 && !this.dashProtected) {
              const result = this.damagePlayer(enemyAttackDamage(e.dmg, aura.dmg, eliteNovaMultiplier(e.type)), {
                ...HA.eliteNova,
                src: e,
                cause: "explosion",
              });
              if (result.killed) return true;
            }
            for (let i = 0; i < 18; i++) {
              const na = (i / 18) * Math.PI * 2;
              this.parts.push({
                x: e.x,
                y: e.y,
                vx: Math.cos(na) * 120,
                vy: Math.sin(na) * 120,
                life: 0.4,
                c: "#57e6ff",
              });
            }
            this.addText(e.x, e.y - e.r - 12, "冰霜新星", "#57e6ff");
            this.audio.beep(220, 0.2, "sine", 0.06, -40);
          }
        } else {
          e.affixT = (e.affixT ?? 3.5) - dt;
          if (
            e.affixT <= 0 &&
            Math.hypot(visible.x - e.x, visible.y - e.y) < ELITE_NOVA.triggerRange
          ) {
            e.novaT = ELITE_NOVA.windup;
            e.affixT = ELITE_NOVA.cooldown * paraActionMul(e);
            this.audio.beep(320, 0.1, "square", 0.04, 40);
          }
        }
      }
    }
    if (e.dead) continue; // 新星触发的碎盾反震可能击杀发招者。
    // 元素法师：凝冰每层减速、麻痹降低移速。
    // 射手路径上两个因子恒为 1 → 乘 1 精确，数值逐位不变。
    const domainMove=(e.domainRootUntil??0)>this.time ? 0 : 1-(e.domainSlowF??0);
    const spd =
      e.speed *
      aura.speed *
      (e.slowT > 0 ? 1 - e.slowF : 1) *
      (1 - frostSlowFactor(e)) *
      (isParalyzed(e) ? 1 - ELEMENTAL_MAGE.paralyze.moveSlow : 1) * domainMove;
    if (this.counter.pounces.advance(this, e)) {
      if (e.dead || (e.stunT ?? 0) > 0) continue;
    } else if (updateEnemyBehavior(this, e, target, spd, aura.dmg, dt)) {
      if (this.state !== "play" || this.enemies !== waveEnemies) return true;
      if (e.dead || (e.stunT ?? 0) > 0) continue;
    } else if (e.type === "shooter") {
      // 远程: 远则靠近、近则后撤、中距离横向游走并射击
      // 距离与射击方向共用当前可见目标。
      const d = Math.hypot(targetX - e.x, targetY - e.y);
      // #180 残局收拢：场上只剩少量敌人时，远程怪不再游走风筝，改为主动靠近。
      // 否则近战职业清到剩几只 shooter 会陷入「满地图追」的垃圾时间。
      //
      // 阈值 12 是实测定的（v110）：第 4 波「最后 6–12 只分散射击」这段的耗时与
      // DPS 无关，是纯跑图成本，所以伤害/攻速/扇形怎么调都被它淹没。对照数据
      // （同条件单次运行）：阈值 5 → 波 4 102s；阈值 12 → 85.8s（−16s）。
      // 而同期测得的「扇形 100°→130°」只有 −1～2s（噪声内，因为 meleeSwing
      // 本来就是扇形内全命中、无目标上限，贴脸时 100° 已覆盖实际命中范围）。
      const fewLeft = this.enemies.filter((x) => !x.dead).length <= 12;
      if (fewLeft) keepDistance(e, a, d, spd * dt, 0, 60);
      else keepDistance(e, a, d, spd * dt, 90, 150, Math.sin(this.enemyTime * 1.5 + e.seed) * 0.7);
      e.shootCd -= dt;
      if (e.shootCd <= 0 && d < 210) {
        // 元素法师：麻痹使攻击间隔 +30%。
        e.shootCd = 2.0 * paraActionMul(e);
        this.ebullets.push({
          attackProfile: HA.projectile,
          firedBy: { type: e.type, elite: e.elite },
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * 95,
          vy: Math.sin(a) * 95,
          dmg: enemyAttackDamage(e.dmg, aura.dmg),
          r: 2,
          life: 4,
          // 发射时攻击者快照：发射者可能在命中前死亡/移除，不依赖存活引用
          stats: getEnemyCombatStats(e),
        });
        emitEnemyVisual(this, e, "shot", e, 12, a);
        this.audio.beep(340, 0.08, "square", 0.03, -60);
      }
    } else if (e.type === "bomber") {
      // 特殊: 高速逼近 → 引爆 (0.5s 预警闪烁)
      if (!e.fuse) {
        chase(this, e, target, a, spd * dt);
        if (Math.hypot(targetX - e.x, targetY - e.y) < 26) {
          e.fuse = 0.5;
          this.audio.beep(220, 0.2, "sawtooth", 0.05, 200);
        }
      } else {
        e.fuse -= dt;
        if (e.fuse <= 0) {
          // 已进入自爆。伤人时的碎盾反震也可能先结死亡，不能因此产生掉落。
          e.noDrop = true;
          emitEnemyVisual(this, e, "explosion", e, BOMBER_RADIUS + p.r);
          const d2p = Math.hypot(p.x - e.x, p.y - e.y);
          if (
            d2p < BOMBER_RADIUS + p.r &&
            p.hurtCd <= 0 &&
            !this.dashProtected &&
            this.warriorLeapInvulnT <= 0 &&
            this.warriorLeapState?.triStage3 !== true
          ) {
            const result = this.damagePlayer(enemyAttackDamage(e.dmg, aura.dmg), {
              ...HA.bomber,
              src: e,
              cause: "explosion",
              attackerStats: getEnemyCombatStats(e),
            });
            if (result.killed) return true;
          }
          for (let j = 0; j < 12; j++) {
            const an = Math.random() * Math.PI * 2;
            this.parts.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(an) * 130,
              vy: Math.sin(an) * 130,
              life: 0.4,
              c: "#ff9a3d",
            });
          }
          this.shake = Math.min(this.shake + 3, 6);
          this.audio.beep(80, 0.3, "sawtooth", 0.08, -30);
          if (!e.dead) {
            e.hp = 0;
            this.killEnemy(e);
          }
          continue;
        }
      }
    } else if (e.type === "drummer") {
      // 战鼓手：保持 90–150px 的中后距离，不贴脸；光环在 spd/伤害结算时读取。
      const d = Math.hypot(targetX - e.x, targetY - e.y);
      keepDistance(e, a, d, spd * dt, 90, 150, Math.sin(this.enemyTime * 1.8 + e.seed) * 0.6);
      // 鼓点火星：确定性相位，避免推进 parity 的随机序列。
      if (Math.sin(this.enemyTime * 5 + e.seed * 17) > 0.93) {
        this.parts.push({
          x: e.x,
          y: e.y - 4,
          vx: (Math.sin(e.seed * 7) * 8) | 0,
          vy: -16,
          life: 0.3,
          c: "#ffd24a",
        });
      }
    } else if (e.type === "burrower") {
      // 掘地虫：追近 → 下沉 → 地下突进 → 地面预警 → 钻出。钻地期间不参与自动索敌与接触伤害。
      if (e.burrowCd === undefined) e.burrowCd = 1.2 + Math.random() * 1.2;
      if (e.burrowState === "dive") {
        e.burrowT = (e.burrowT ?? 0) - dt;
        if (e.burrowT <= 0) {
          e.burrowState = "under";
          e.burrowT = BURROWER.under;
        }
        this.parts.push({
          x: e.x + (Math.random() - 0.5) * 8,
          y: e.y + 3,
          vx: 0,
          vy: -18,
          life: 0.3,
          c: "#5a3a20",
        });
      } else if (e.burrowState === "under") {
        const d = Math.hypot(targetX - e.x, targetY - e.y);
        if (d > 1) {
          const step = Math.min(d, BURROWER.underSpeed * dt * domainMove);
          moveOnGround(e, ((targetX - e.x) / d) * step, ((targetY - e.y) / d) * step);
        }
        e.burrowT = (e.burrowT ?? 0) - dt;
        if (Math.random() < dt * 12)
          this.parts.push({
            x: e.x + (Math.random() - 0.5) * 8,
            y: e.y + 2,
            vx: 0,
            vy: -10,
            life: 0.25,
            c: "#5a3a20",
          });
        if (e.burrowT <= 0) {
          e.burrowState = "surface";
          e.burrowT = BURROWER.surface;
          this.audio.beep(140, 0.08, "square", 0.03, -30);
        }
      } else if (e.burrowState === "surface") {
        e.burrowT = (e.burrowT ?? 0) - dt;
        // 预警只接受预按。破土后才重新成为可命中的实体，不另造地面伤害。
        const inCircle = Math.hypot(p.x - e.x, p.y - e.y) <= COUNTER.radius;
        if (inCircle && e.burrowT > 0) this.counter.pounces.offer(this, e, "emerge", e.burrowT);
        if (e.burrowT <= 0) {
          e.burrowState = undefined;
          e.burrowT = 0;
          e.burrowCd = BURROWER.cooldown * paraActionMul(e);
          emitEnemyVisual(this, e, "emerge", e, 24);
          this.audio.beep(90, 0.12, "sawtooth", 0.04, 20);
          for (let i = 0; i < 8; i++) {
            const dustA = (i / 8) * Math.PI * 2;
            this.parts.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(dustA) * 55,
              vy: Math.sin(dustA) * 55 - 8,
              life: 0.35,
              c: "#5a3a20",
            });
          }
          if (inCircle && this.counter.pounces.catchAttack(this, e, "emerge")) continue;
        }
      } else {
        e.burrowCd = Math.max(0, (e.burrowCd ?? 0) - dt);
        const d = Math.hypot(targetX - e.x, targetY - e.y);
        if (
          e.burrowCd <= 0 &&
          d > BURROWER.rangeMin &&
          d < BURROWER.rangeMax
        ) {
          e.burrowState = "dive";
          e.burrowT = BURROWER.dive;
          this.audio.beep(180, 0.08, "sine", 0.03, -60);
        } else {
          chase(this, e, target, a, spd * dt);
        }
      }
    } else if (e.type === "spinner") {
      // 织网蛛：保持中距离，出手后只沿锁定方向飞行。
      if (e.webCd === undefined) e.webCd = 1.4 + Math.random() * 1.2;
      e.webCd = Math.max(0, e.webCd - dt);
      const d = Math.hypot(targetX - e.x, targetY - e.y);
      keepDistance(e, a, d, spd * dt, 100, 170, Math.sin(this.enemyTime * 1.6 + e.seed) * 0.5);
      if (
        e.webCd <= 0 &&
        d < WEB_SHOT.range &&
        this.webs.launch(e, target)
      ) {
        e.webCd = WEB_SHOT.cooldown * paraActionMul(e);
        emitEnemyVisual(this, e, "web", e, 12, a);
        this.audio.beep(260, 0.08, "triangle", 0.03, -30);
      }
    } else if (e.type === "charger") {
      // 角兽：追近 → 0.6s 红线预警 → 0.5s 直线冲锋 → 撞墙/结束硬直 1.2s。
      // 冲锋方向在预警开始时锁定，玩家可以靠侧移或冲刺躲开。
      if (e.chargeCd === undefined) e.chargeCd = 0.9 + Math.random() * 1.2;
      if (e.chargeState === "windup") {
        e.chargeT = (e.chargeT ?? 0) - dt;
        if (e.chargeT <= 0) {
          e.chargeState = "dash";
          delete e.chargeHit;
          if (this.arena.acceptsHits) this.arena.beginSweep(e);
          e.chargeT = CHARGER_CHARGE.dash;
          this.audio.beep(90, 0.18, "sawtooth", 0.06, 80);
        }
        this.counter.pounces.lane(this, e, "charge", e.chargeDx ?? 1, e.chargeDy ?? 0,
          chargeLaneLength(e, this.time), CHARGER_CHARGE.speed, e.chargeState === "windup" ? e.chargeT : 0, e.r + p.r);
      } else if (e.chargeState === "dash") {
        const dx = e.chargeDx ?? 0;
        const dy = e.chargeDy ?? 0;
        const remaining = Math.max(0, e.chargeT ?? 0);
        const wall = distanceToWall(e, dx, dy);
        const step = Math.min(wall, CHARGER_CHARGE.speed * Math.min(dt, remaining) * domainMove);
        e.chargeT = remaining - dt;
        const hitWall = domainMove > 0 && wall <= step + 1e-8;
        moveOnGround(e, dx * step, dy * step);
        if (this.arena.acceptsHits) {
          this.arena.sweep(this, { source: "enemy", once: e, profile: HA.chargeContact },
            moveX0, moveY0, e, e.r);
        }
        // 本步已经走过的路径仍可击中机关。玩家只能接住尚未消耗伤害机会的这一趟。
        const parried = !e.chargeHit && this.counter.pounces.lane(this, e, "charge", dx, dy,
          chargeLaneLength(e, this.time), CHARGER_CHARGE.speed * domainMove, 0, e.r + p.r) &&
          this.counter.pounces.catchAttack(this, e, "charge");
        if (e.dead) continue;
        if (parried || hitWall || e.chargeT <= 1e-8) {
          e.chargeState = "stun";
          emitEnemyVisual(this, e, "charge", e, 24, Math.atan2(e.chargeDy ?? 0, e.chargeDx ?? 1));
          e.chargeT = CHARGER_CHARGE.stun;
          e.chargeCd = CHARGER_CHARGE.cooldown * paraActionMul(e);
          if (parried) {
            e.chargeHit = true;
            // 震退保留。冲锋硬直已覆盖本次振刀眩晕，不叠两段计时。
            delete e.stunT;
            continue;
          }
          this.shake = Math.min(this.shake + 1.5, 6);
          this.audio.beep(70, 0.2, "square", 0.05, -40);
          for (let i = 0; i < 6; i++) {
            const dustA = Math.PI + dx * (i / 6);
            this.parts.push({
              x: e.x - dx * 4,
              y: e.y - dy * 4,
              vx: Math.cos(dustA) * 45,
              vy: Math.sin(dustA) * 45 - 10,
              life: 0.35,
              c: "#c05050",
            });
          }
        }
      } else if (e.chargeState === "stun") {
        e.chargeT = (e.chargeT ?? 0) - dt;
        if (e.chargeT <= 0) {
          e.chargeState = undefined;
          e.chargeT = 0;
        }
      } else {
        e.chargeCd = Math.max(0, (e.chargeCd ?? 0) - dt);
        const d = Math.hypot(targetX - e.x, targetY - e.y);
        if (e.chargeCd <= 0 && d > 50 && d < 230) {
          e.chargeState = "windup";
          e.chargeT = CHARGER_CHARGE.windup;
          e.chargeDx = Math.cos(a);
          e.chargeDy = Math.sin(a);
          this.audio.beep(150, 0.1, "square", 0.04, 60);
        } else {
          chase(this, e, target, a, spd * dt);
        }
      }
    } else {
      chase(this, e, target, a, spd * dt);
    }
    if (!committedCharge) constrainDomainWalking(this,e,moveX0,moveY0);
    if (this.prof === "mage") {
      e.vx = (e.x - moveX0) / dt;
      e.vy = (e.y - moveY0) / dt;
    }
    // 练习木桩不发起接触攻击。
    if (this.tutorialMode && e.tutorialDummy) continue;
    // 接触伤害
    const dx = p.x - e.x,
      dy = p.y - e.y,
      rr = e.r + p.r;
    if (dx * dx + dy * dy < rr * rr) {
      // 钻地各阶段与角兽硬直都没有接触，不能消耗射手的脱离天赋。
      // 预警结束只切状态，仍算普通接触。末步已切入硬直，但本步真实突进仍可命中。
      const charging = e.type === "charger" && committedCharge &&
        (e.chargeState === "dash" || e.x !== moveX0 || e.y !== moveY0);
      if ((e.type === "charger" && e.chargeState === "stun" && !charging) ||
          (e.type === "burrower" && e.burrowState !== undefined)) continue;
      const thrusting = !!thrust || (e.action?.kind === "thrust" && e.action.phase === "active");
      if (thrust?.thrustUntil !== undefined) {
        e.thrustContactUntil = thrust.thrustUntil;
        delete thrust.thrustUntil;
      }
      const damageReady = charging ? !e.chargeHit : !thrusting &&
        this.time + 1e-8 >= (e.thrustContactUntil ?? 0) && this.time + 1e-8 >= (e.contactDodgeUntil ?? 0);
      if (charging) e.chargeHit = true;
      // S2 射手「脱离」槽：被贴身的自救手段。两者的共同前提是「接触」，
      // 但效果不同——惊弓把玩家推离（保距离），逆矢原地反击（换伤害）。
      // 都不消耗随机数，只写冷却，所以不改变 parity 的随机序列。
      const dist = Math.hypot(dx, dy) || 1;
      if ((p.upCounts["惊弓"] || 0) > 0 && this.contactKnockCd <= 0) {
        p.x = clamp(p.x + (dx / dist) * 40, 24, WORLD.w - 24);
        p.y = clamp(p.y + (dy / dist) * 40, 24, WORLD.h - 24);
        this.contactKnockCd = 3;
        // 惊弓的弹开同时装填下一发强化弹，形成「被贴身反而更强」的节奏。
        this.specialLoaded = true;
        this.addText(p.x, p.y - 12, "惊弓", "#57e6ff");
        this.audio.beep(520, 0.08, "square", 0.04, 260);
      }
      if ((p.upCounts["逆矢"] || 0) > 0 && this.counterCd <= 0) {
        const a = Math.atan2(e.y - p.y, e.x - p.x);
        const specialStats = getSpecialLevelStats(this.specialLevel);
        this.bullets.push({
          attackProfile: PA.counterShot,
          x: p.x,
          y: p.y - 3,
          vx: Math.cos(a) * p.projSpeed,
          vy: Math.sin(a) * p.projSpeed,
          dmg: counterShotDamage(p, specialStats.mul),
          pierce:
            p.pierce +
            professionPierce(this.prof) +
            specialStats.pierceBonus,
          falloff: p.pierceFalloff,
          life: specialStats.infiniteFlight
            ? Number.POSITIVE_INFINITY
            : p.attackRange / p.projSpeed,
          size: 2 * p.area,
          jumps: 0,
          hitList: [],
          trail: (p.upCounts["贯穿轨迹"] || 0) > 0 ? 0.6 : 0,
          special: true,
          round: snapshotChargedRound(this, true),
          ...projectileSnapshot(this),
        });
        this.counterCd = 3;
        this.addText(p.x, p.y - 12, "逆矢", "#ffd24a");
      }
      // 伤害次数与上述身体接触天赋分开。角兽在检查保护前就消耗本趟机会。
      if (
        damageReady && !this.counter.pounces.bracedAgainst(e) &&
        this.time > this.warriorIaiContactUntil + 1e-8 &&
        p.hurtCd <= 0 &&
        !this.dashProtected &&
        this.warriorLeapInvulnT <= 0 &&
        this.warriorLeapState?.triStage3 !== true &&
        this.magePhaseT <= 0
      ) {
        const contactDmg = enemyContactDamage(e.dmg, charging, aura.dmg);
        const hit = this.damagePlayer(contactDmg, {
          melee: true,
          src: e,
          cause: "contact",
          ...(charging ? HA.chargeContact : HA.contact),
        });
        if (!charging && hit.attributeDodged) e.contactDodgeUntil = this.time + CONTACT_RECHECK_SECONDS;
        if (hit.killed) return true;
      }
    } else if (e.thrustContactUntil !== undefined) delete e.thrustContactUntil;
  }
  separateEnemies(this);
  this.counter.pounces.finish(this);
  for (const e of waveEnemies) {
    if (e.thrustContactUntil !== undefined) releaseThrustContact(e, p, this.time);
  }
}
