import { BOSS } from "../data/boss";
import { tickCountdown } from "./FixedClock";
import { domainDash } from './DomainSystem';
import { WORLD, clamp, DASH_SPEED } from "../data/constants";
import { EYE_SLOW, WEB_SHOT } from "../data/enemies";
import { PLAYER_KNOCK_TIME } from "../data/knockback";
import { MAGE_BALANCE } from "../data/mageBalance";
import {
  WARRIOR_BALANCE as WB,
  dashRechargeSeconds,
  shieldRebuildSeconds,
} from "../data/warriorBalance";
import {
  finishWarriorTriDash,
  iaiOwned,
  updateWarriorIaiRush,
  updateWarriorLeapMotion,
  warriorIaiGainDistance,
} from "./WarriorSystem";
import { applyDirectHealing } from "./Healing";
import { dashCount, hasTriDash, spendTriCharge, weaponSkill } from "./CombatInput";
import type { GameCore } from "./GameCore";

/**
 * 当前实际移动速度：基础移速 × 闪避/冲刺加成 × 蛛网减速。
 * 移动与 C 面板共用，避免面板显示基础值、实战却按加成跑。
 */
export function playerMoveSpeed(core: GameCore): number {
  const p = core.player;
  const dashBoost =
    core.warriorDashBoostT > 0
      ? 1 + WB.dashBoostMul * (core.warriorDashBoostT / WB.dashBoostWindow)
      : 1;
  const boost = (core.dodgeBoostT > 0 ? 1.2 : 1) * dashBoost * (core.ultimate.cut ? WB.ultimate.speedMul : 1);
  if (core.mirrorActive) return p.speed * boost;
  const webSlow = core.webs.slowT > 0 ? WEB_SHOT.slow : 1;
  let bossSlow = core.bossSlowT > 0 ? 1 - BOSS.hazard.slow : 1;
  if (core.magePhaseT <= 0) {
    for (const h of core.bossHazards) {
      if (h.kind === "frost" && h.t > 0 && Math.hypot(p.x - h.x, p.y - h.y) <= h.r)
        bossSlow = Math.min(bossSlow, 1 - h.slowF);
    }
  }
  const escape=core.prof==='mage' && core.mageWeapon==='domain' && core.domain.escapeUntil>core.time ? 1+core.domain.escapeBonus : 1;
  return p.speed * boost * webSlow * Math.min(bossSlow, core.enemySlowT > 0 ? 1 - EYE_SLOW.factor : 1) * escape;
}

/**
 * #246：登记一次玩家受击退（目前仅精英践踏会传入 knock>0）。
 * 不再单帧写入坐标：初速 = 2 × 距离 ÷ 时长，updatePlayer 按剩余时间
 * 线性衰减推进，梯形积分总位移 ≈ 登记距离；世界边界由移动后的统一 clamp 处理。
 */
export function applyPlayerKnock(core: GameCore, dirX: number, dirY: number, distPx: number): void {
  const v0 = (2 * distPx) / PLAYER_KNOCK_TIME;
  core.playerKnockT = PLAYER_KNOCK_TIME;
  core.playerKnockVx = dirX * v0;
  core.playerKnockVy = dirY * v0;
}

export function updatePlayer(this: GameCore, dt: number, motion?: "dash" | "skill") {
  if (this.combatActive && this.katanaClarityT > 0)
    this.katanaClarityT = this.katanaClarityT <= dt + 1e-9 ? 0 : this.katanaClarityT - dt;
  this.enemySlowT = Math.max(0, this.enemySlowT - dt);
  this.bossSlowT = Math.max(0, this.bossSlowT - dt);
  const p = this.player;
  // v131：跃击起手/坠落由 WarriorSystem 统一推进；先于移动和相机。
  updateWarriorLeapMotion.call(this, dt);
  // M1：居合真实冲刺推进（与跃击互斥的独立运行态，位移归它独占）。
  this.warriorIaiLanded = false;
  updateWarriorIaiRush.call(this, dt);
  this.ultimate.shadow?.beginStep(this);
  this.counter.walk(this);
  // 三格各自回充。普通冲刺与武器技都从已充好的格子中消费。
  const triOwned = hasTriDash(this);
  const resting = this.wavePhase === "rest";
  if (!resting && triOwned) {
    for (let i = 0; i < 3; i++)
      if (this.warriorTriSlotRe[i] > 0)
        this.warriorTriSlotRe[i] = Math.max(0, this.warriorTriSlotRe[i] - dt);
    p.dashCharges = Number(dashCount(this) > 0);
    p.dashRe = 0;
  } else if (!resting && this.warriorTriSlotRe.some((t) => t > 0)) {
    this.warriorTriSlotRe = [0, 0, 0];
  }
  let mx = resting ? 0 : this.directionX;
  let my = resting ? 0 : this.directionY;
  if (mx && my) {
    mx *= 0.7071;
    my *= 0.7071;
  }
  if (this.tutorialMode && (mx || my)) this.tutorialMoved = true;
  // M1：居合冲刺期间锁定朝向——移动输入不得中途改写方向。
  if (!this.inKatanaMotion && (mx || my)) {
    p.dx = mx;
    p.dy = my;
  }
  const dashingBefore = p.dashT > 0;
  p.dashT -= dt;
  if (dashingBefore && p.dashT <= 0 && !this.warriorLeapState) {
    // 看实际起步时的阶段。途中清场仍要结完这一趟的攻击和限时增益。
    const combatDash = !this.collectionDash;
    this.collectionDash = false;
    // S2「疾行」：冲刺刚结束的那一帧开一个 0.5 秒射速窗口，并装填下一发强化弹
    if ((p.upCounts["疾行"] || 0) > 0) {
      if (combatDash) this.dashFireBoostT = 0.5;
      this.specialLoaded = true;
    }
    // 「双段疾冲」：每次冲刺让强化弹装填计数前进一步
    if ((p.upCounts["双段疾冲"] || 0) > 0) this.shotCounter++;
    // 冲刺结束时处理连闪和三段斩；残心开启下一刀窗口。
    if (combatDash && this.prof === "warrior") {
      if (this.warriorDashFromX !== null && this.warriorDashFromY !== null) {
        this.warriorLianShanDash(
          this.warriorDashFromX,
          this.warriorDashFromY,
        );
      }
      // 三段斩第 1/2 段末尾攻击；第 3 段已在跃击落地时结算。
      if (this.warriorTriDashActive) finishWarriorTriDash.call(this);
      this.warriorDashFromX = null;
      this.warriorDashFromY = null;
      // 残心窗口改为读配置（原来写死 1 秒，warriorBalance.resolveWindow 是死字段）
      if ((p.upCounts["残心"] || 0) > 0)
        this.warriorResolveT = WB.resolveWindow;
      // 冲刺后移速爆发：每次冲刺结束都给，不占卡位（机动链的基础层）
      this.warriorDashBoostT = WB.dashBoostWindow;
    }
  }
  // 冲刺后移速爆发的倒计时
  if (this.warriorDashBoostT > 0)
    this.warriorDashBoostT = Math.max(0, this.warriorDashBoostT - dt);
  if (this.dashFireBoostT > 0) this.dashFireBoostT -= dt;
  // 冲刺充能制（「双段疾冲」增加上限）
  const dchMax = 1 + p.dashChargeLv;
  if (!resting && !triOwned && p.dashLv && p.dashCharges < dchMax) {
    p.dashRe -= dt;
    if (p.dashRe <= 0) {
      p.dashCharges++;
      if (p.dashCharges < dchMax) p.dashRe = dashRechargeSeconds(p);
    }
  }
  const iaiKatana = iaiOwned(this);
  if (!resting && motion && (motion === "dash" || this.combatActive)) {
    const skill = motion === "skill";
    this.warriorTriDashActive = skill && triOwned;
    if (skill && weaponSkill(this) === "跃击") {
      // 仅武器技走跃击。失败时不退回普通冲刺，也不推进连段。
      if (!this.warriorLeap(triOwned ? { triStage3: true } : undefined))
        this.warriorTriDashActive = false;
    } else {
      this.collectionDash = !this.combatActive;
      if (!this.collectionDash) {
        this.laserDash();
        this.missileDash();
        domainDash(this);
      }
      // 踏影：元素使冲刺时在起点留下仇恨残影；domain 不继承。
      if (
        !this.collectionDash && this.prof === "mage" &&
        this.mageWeapon === "arcane" &&
        (p.upCounts["踏影"] || 0) > 0
      )
        this.mageDecoys.push({
          x: p.x,
          y: p.y,
          t: MAGE_BALANCE.shadowStepDecoyDuration,
        });
      p.dashT = 0.16;
      if (triOwned) {
        spendTriCharge(this);
      } else {
        p.dashCharges--;
        if (p.dashCharges === dchMax - 1 && p.dashRe <= 0)
          p.dashRe = dashRechargeSeconds(p);
      }
      if (this.tutorialMode && !skill) this.tutorialDashed = true;
      this.warriorDashFromX = null;
      this.warriorDashFromY = null;
      if (!this.collectionDash && this.prof === "warrior") {
        if (this.warriorTriDashActive || (p.upCounts["连闪"] || 0) > 0) {
          this.warriorDashFromX = p.x;
          this.warriorDashFromY = p.y;
        }
      }
      // 仅普通冲刺打断元素使施法前摇，收束阶段仍按原规则处理。
      this.interruptMageCast();
      this.audio.beep(300, 0.1, "sine", 0.06, 500);
    }
  }
  // Dedicated leap motion owns position until its landing hit settles.
  // M1：居合冲刺同样独占位置，普通/冲刺移动在此期间全部跳过。
  if (!resting && !this.warriorLeapState && !this.inKatanaMotion && p.dashT > 0) {
    // 普通冲刺使用职业基础倍率，与居合距离独立。
    const triMul = this.warriorTriDashActive
      ? this.warriorTriDashStage === 0
        ? WB.triDash.distMul1
        : this.warriorTriDashStage === 1
          ? WB.triDash.distMul2
          : WB.triDash.distMul3
      : 1;
    const classDashMul =
      this.prof === "warrior" && this.warriorStyle === "greatsword"
        ? WB.greatswordDashMul
        : this.prof === "mage" && this.mageWeapon === "arcane"
          ? MAGE_BALANCE.dashDistMul
          : 1;
    const dashSpeed = DASH_SPEED * p.dashDistMul * classDashMul * triMul;
    const dashFromX = p.x;
    const dashFromY = p.y;
    p.x += p.dx * dashSpeed * dt;
    p.y += p.dy * dashSpeed * dt;
    // M2.1：持「居合」的太刀普通冲刺，按 clamp 后实际位移 × dashGainMul 积行势；
    // 贴墙无实际位移不虚增；居合冲刺走独立状态机，不经过这里。
    if (iaiKatana) {
      const actualX = clamp(p.x, 24, WORLD.w - 24) - dashFromX;
      const actualY = clamp(p.y, 24, WORLD.h - 24) - dashFromY;
      warriorIaiGainDistance(
        this,
        Math.hypot(actualX, actualY) * WB.iai.dashGainMul,
      );
    }
    this.parts.push({
      x: p.x,
      y: p.y + 2,
      vx: 0,
      vy: 0,
      life: 0.25,
      c:
        this.prof === "warrior"
          ? WB.styles[this.warriorStyle].trail
          : "#57e6ff",
    });
  } else if (!this.warriorLeapState && !this.inKatanaMotion) {
    // S2「滞空」：闪避成功后 0.5 秒的移速加成
    // 机动链基础层：冲刺后 dashBoostWindow 秒内线性衰减的移速爆发
    const moveSpeed = playerMoveSpeed(this) * (this.counter.guarding ? 0.36 : 1);
    p.x += mx * moveSpeed * dt;
    p.y += my * moveSpeed * dt;

    // 「居合」积势：行势走统一累积入口（与斩势共用同一槽，见 WarriorSystem）。
    // 势只增不减——挥砍不清空，只有主动释放的居合斩才会归零。
    warriorIaiGainDistance(this, Math.hypot(mx, my) * moveSpeed * dt);
  }
  // #246 受击退：按剩余时间比例线性衰减推进（梯形中点采样，总位移≈登记距离）；
  // 不计入「势」，世界边界由下方统一 clamp 处理。
  if (!resting && this.playerKnockT > 0 && !this.counter.inStep(this)) {
    const damp = Math.max(0, (this.playerKnockT - dt * 0.5) / PLAYER_KNOCK_TIME);
    p.x += this.playerKnockVx * damp * dt;
    p.y += this.playerKnockVy * damp * dt;
    this.playerKnockT = Math.max(0, this.playerKnockT - dt);
    if (this.playerKnockT <= 0) {
      this.playerKnockVx = 0;
      this.playerKnockVy = 0;
    }
  }
  // 世界边界
  p.x = clamp(p.x, 24, WORLD.w - 24);
  p.y = clamp(p.y, 24, WORLD.h - 24);
  p.hurtCd = tickCountdown(p.hurtCd, dt);
  if (this.combatActive && p.regen) applyDirectHealing(this, p.regen * dt);
  // 战斗中回层，收招、收球和读报告都不推进。
  if (this.combatActive && p.shieldMax && p.shield < p.shieldMax) {
    p.shieldCd = tickCountdown(p.shieldCd, dt);
    if (p.shieldCd <= 0) {
      p.shield++;
      p.shieldCd = shieldRebuildSeconds(p.upCounts);
      this.audio.beep(760, 0.1, "sine", 0.05, 150);
    }
  }
  // S2 闪避窗口递减（冷读/余韵是一次性标记，不在这里递减）
  if (this.dodgeProcT > 0) this.dodgeProcT = tickCountdown(this.dodgeProcT, dt);
  if (this.dodgeBoostT > 0) this.dodgeBoostT = tickCountdown(this.dodgeBoostT, dt);
  // S2「惊弓 / 逆矢」冷却
  if (this.contactKnockCd > 0) this.contactKnockCd -= dt;
  if (this.counterCd > 0) this.counterCd -= dt;
}
