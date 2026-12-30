import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { FIXED_STEP } from "./FixedClock";
import { advanceBossOpening, updateBosses } from "./BossSystem";
import { updateHostileHazards } from "./HostileHazards";
import { updateDomain } from './DomainSystem';
import { BACKDROP_HEIGHT, VIEW, WORLD, clamp } from "../data/constants";
import { SHADOW_CORE, SHADOW_PRACTICE_ENABLED, SHADOW_RETURN, hasKatanaTechnique } from "../data/katanaRework";
import { updateKatanaShadows } from "./KatanaShadow";
import { updateAttacks } from "./AttackSystem";
import { updateEffects } from "./EffectsSystem";
import { updateEnemies } from "./EnemySystem";
import type { GameCore } from "./GameCore";
import { updateMageElements } from "./ElementSystem";
import { updateMageCasting } from "./MageSystem";
import { updateMelee } from "./MeleeSystem";
import { updatePlayer } from "./PlayerSystem";
import { updateProgression } from "./ProgressionSystem";
import { updateProjectiles } from "./ProjectileSystem";
import { updateWave } from "./WaveSystem";

/** 居合时让角色在镜头内穿梭，避免镜头跟着每次折返急转。重建玩家时直接对齐。 */
export function syncPlayerCamera(core: GameCore, dt = 0): void {
  // 终极练习让起点、靶阵和落点同时入镜，玩家靠近边缘时才跟随。
  const practice = SHADOW_PRACTICE_ENABLED && core.tutorialMode && !!core.ultimate.art;
  const cx = practice ? clamp(core.tutorialStartX + 65, core.player.x - 166, core.player.x + 166) : core.player.x;
  const cy = practice ? clamp(core.tutorialStartY, core.player.y - 62, core.player.y + 62) : core.player.y;
  const x = clamp(cx - VIEW.w / 2, 0, WORLD.w - VIEW.w);
  const y = clamp(cy - VIEW.h / 2, -BACKDROP_HEIGHT, WORLD.h - VIEW.h);
  // 见切的化身留在起点。落刃前保留部分旧视野，滑回时仍给真身留出走位空间。
  const path = core.counter.paths.at(-1);
  if (path && dt > 0 && !core.inIaiStep && core.combatStep < path.hitAt + 48) {
    const age = core.combatStep - path.hitAt;
    const weight = clamp((40-age)/32, 0, 1);
    const fx = clamp((path.x-cx)*.53,-106,106) * weight;
    const fy = clamp((path.y-cy)*.53,-66,54) * weight;
    const ease = 1-Math.exp(-dt/.095);
    const aimX = clamp(cx+fx-VIEW.w/2,0,WORLD.w-VIEW.w);
    const aimY = clamp(cy+fy-VIEW.h/2,-BACKDROP_HEIGHT,WORLD.h-VIEW.h);
    core.cam.x = clamp(core.cam.x+(aimX-core.cam.x)*ease,x-112,x+112);
    core.cam.y = clamp(core.cam.y+(aimY-core.cam.y)*ease,y-72,y+60);
    return;
  }
  const release = core.warriorIaiTrailRelease;
  const shadow = core.ultimate.shadow;
  const sinceReturn = shadow?.motion?.body ? (shadow.step - shadow.finish) * FIXED_STEP : Infinity;
  const elapsed = core.inKatanaMotion ? 0 : Math.min(sinceReturn, release ? core.time - release.endT : Infinity);
  const settleSeconds = 0.25;
  if (dt > 0 && elapsed >= 0 && elapsed < settleSeconds) {
    const dx = x - core.cam.x, dy = y - core.cam.y;
    // 收刀后逐渐恢复贴身跟随。限制滞后距离，长距离连闪和传送也不会把角色甩出视野。
    const lag = Math.min(Math.exp(-dt / 0.12) * (1 - elapsed / settleSeconds),
      72 / Math.max(1, Math.hypot(dx, dy)));
    core.cam.x = x - dx * lag;
    core.cam.y = y - dy * lag;
    return;
  }
  core.cam.x = x;
  core.cam.y = y;
}

/** Original update order is significant (projectiles → waves → AI → pickups). */
export function update(this: GameCore, dt: number) {
  this.combatStep = Math.round((this.time + dt) / FIXED_STEP);
  // 在敌方时间缩放和真身位移之前采样，保留换影最后一步的回身机会。
  const motion = this.combatInput.consume(this);
  // 只记录本波出刀前的真实坐标。静止也占用时间，暂停不推进。
  if (this.wavePhase === "fight" && hasKatanaTechnique(this, SHADOW_CORE) && hasKatanaTechnique(this, SHADOW_RETURN))
    this.katanaFootprints.record(this.player);
  this.time += dt;
  const enemyDt = this.ultimate.cut ? dt * WB.ultimate.enemyRate : dt;
  this.enemyTime += enemyDt;
  const fromX = this.player.x, fromY = this.player.y;
  updatePlayer.call(this, dt, motion);
  // 移动与飞网取同一段虚影时间。太刀明镜解除旧网，元素使镜像只避开新网。
  this.webs.update(this.player, fromX, fromY, dt, enemyDt, this.mirrorActive, this.magePhaseT > 0);
  // 以移动后的真实位置判定机关，传送等位移在相机、出手和敌人行动前完成。
  this.arena.update(this, dt);
  if (this.katanaShadows.length) updateKatanaShadows(this);
  this.ultimate.shadow?.resolve(this);
  this.counter.update(this);
  syncPlayerCamera(this, dt);
  updateAttacks.call(this, dt);
  // S3 法师：施法状态机（射手路径直接返回）与元素印记推进。
  // 位置在自动攻击之后、弹丸之前——法阵伤害走 hurtEnemy，与弹丸伤害
  // 同属「本帧已结算的攻击」；元素 DoT 在这里推进，敌人死亡判定随后
  // 由 updateEnemies 的清理循环收掉（dead 标记）。
  updateMageCasting.call(this, dt);
  updateDomain.call(this, dt);
  updateMageElements.call(this, dt);
  updateMelee.call(this, dt);
  if (updateProjectiles.call(this, dt, enemyDt)) return;
  // 战斗仍在敌方行动前检查波次。收球的最后一步则先允许落脚拾取，再结余药和写断点。
  const collecting = this.wavePhase === "collect";
  if (!collecting) updateWave.call(this, dt);
  if (updateHostileHazards(this, enemyDt)) return;
  if (updateBosses(this, enemyDt)) return;
  if (updateEnemies.call(this, enemyDt)) return;
  this.ultimate.update(this, dt);
  advanceBossOpening(this, dt);
  updateProgression.call(this, dt);
  if (collecting) {
    updateWave.call(this, dt);
    if (this.state !== "play") return;
  }
  updateEffects.call(this, dt);
  this.updateTutorial(dt);
}
