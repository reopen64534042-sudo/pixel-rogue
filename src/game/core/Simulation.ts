import { updateBosses } from "./BossSystem";
import { updateHostileHazards } from "./HostileHazards";
import { updateDomain } from './DomainSystem';
import { VIEW, WORLD, clamp } from "../data/constants";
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

/** 重建玩家后立即对齐视野，后续每步在移动和机关交互后跟随。 */
export function syncPlayerCamera(core: GameCore): void {
  core.cam.x = clamp(core.player.x - VIEW.w / 2, 0, WORLD.w - VIEW.w);
  core.cam.y = clamp(core.player.y - VIEW.h / 2, 0, WORLD.h - VIEW.h);
}

/** Original update order is significant (projectiles → waves → AI → pickups). */
export function update(this: GameCore, dt: number) {
  this.time += dt;
  updatePlayer.call(this, dt);
  // 以移动后的真实位置判定机关，传送等位移在相机、出手和敌人行动前完成。
  this.arena.update(this, dt);
  syncPlayerCamera(this);
  updateAttacks.call(this, dt);
  // S3 法师：施法状态机（射手路径直接返回）与元素印记推进。
  // 位置在自动攻击之后、弹丸之前——法阵伤害走 hurtEnemy，与弹丸伤害
  // 同属「本帧已结算的攻击」；元素 DoT 在这里推进，敌人死亡判定随后
  // 由 updateEnemies 的清理循环收掉（dead 标记）。
  updateMageCasting.call(this, dt);
  updateDomain.call(this, dt);
  updateMageElements.call(this, dt);
  updateMelee.call(this, dt);
  if (updateProjectiles.call(this, dt)) return;
  updateWave.call(this, dt);
  if (this.state !== "play") return; // 通关已完成结算，不在同帧继续更新拾取与状态。
  if (updateHostileHazards(this, dt)) return;
  if (updateBosses(this, dt)) return;
  if (updateEnemies.call(this, dt)) return;
  updateProgression.call(this, dt);
  updateEffects.call(this, dt);
  this.updateTutorial(dt);
}
