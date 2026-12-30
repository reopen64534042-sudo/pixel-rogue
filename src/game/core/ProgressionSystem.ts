import {
  CHEST_BLESSING_CAP, CHEST_HEAL,
  OVERFLOW_REWARD_XP, hitAmountText, potionHealAmount,
} from "../data/constants";
import { planRest, xpRequired } from "../data/growthRules";
import { isKatanaRun } from "../data/katanaRework";
import { settleLegacyGrowth } from "./growth/GrowthLedger";
import { hpAfterLevel } from "./growth/AttributeProjection";
import { showLevelGain, showReward } from "./ProgressNotices";
import { reachesDamageThreshold } from "./DamageMath";
import { applyDirectHealing, currentHealingEfficiency } from "./Healing";
import type { GameCore } from "./GameCore";
import { tutorialGemStep } from "./TutorialSystem";

/** 经验球和满额奖励共用升级结算，避免波末已满经验却要等到下一颗球。 */
export function grantPlayerXp(core: GameCore, amount: number) {
  const p = core.player;
  p.xp += amount;
  let gained = 0;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext;
    p.lvl++;
    p.xpNext = xpRequired("player", p.lvl, "v5")!;
    gained++;
  }
  if (gained > 0) applyLevelGain(core, gained);
}

function applyLevelGain(core: GameCore, gained: number) {
  const p = core.player;
  const hp = p.hp;
  core.recompute();
  p.hp = hpAfterLevel(core, hp, p.lvl - gained, p.lvl, p.maxhp);
  showLevelGain(core);
}

export function settleGrowth(this: GameCore) {
  if (!this.growth.legacy) return;
  const result = settleLegacyGrowth(this);
  this.growth = result.growth;
  this.attributePoints = result.attributePoints;
  this.attrPicks = result.attrPicks;
  Object.assign(this.player, result.player);
  if (result.gained) applyLevelGain(this, result.gained);
}

/** 拾取前后按同一排期判断。先预留本次加选，再留一枚到下一波。 */
export function nextEmblem(core: GameCore) {
  const plan = planRest(core.waveN, core.growth.emblems + 1, isKatanaRun(core));
  return plan.overflow ? "overflow" : plan.carry ? "carry" : "choice";
}

function consumePotion(core: GameCore) {
  const p = core.player;
  const healed = applyDirectHealing(core, potionHealAmount(core.waveN));
  if (healed > 0) {
    core.addText(p.x, p.y - 10, "+" + hitAmountText(healed), "#4dff88").playerHealth = true;
    core.audio.beep(700, 0.12, "triangle", 0.06, 200);
  }
  return healed;
}

/** 战斗中保留脚下掉落；收球或休整时直接兑现，避免存档早于下一帧拾取。 */
export function grantOverflowReward(core: GameCore) {
  grantPlayerXp(core, OVERFLOW_REWARD_XP);
  if (core.wavePhase === "fight") {
    core.potions.push({ x: core.player.x, y: core.player.y });
    return 0;
  }
  return consumePotion(core);
}

export function updateProgression(this: GameCore, dt: number) {
  const p = this.player;
  // ---- 宝石 & 药水 ----
  for (let i = this.gems.length - 1; i >= 0; i--) {
    const g = this.gems[i];
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.vx *= 0.9;
    g.vy *= 0.9;
    const dx = p.x - g.x,
      dy = p.y - g.y,
      d = Math.hypot(dx, dy);
    if (g.auto && d >= 6) {
      g.x += (dx / d) * 260 * dt;
      g.y += (dy / d) * 260 * dt;
    } // 休整清场后自动飞向玩家
    else if (d >= 6 && d < p.magnet) {
      const s = 160 + (p.magnet - d) * 4;
      g.x += (dx / d) * s * dt;
      g.y += (dy / d) * s * dt;
    }
    if (d < 6) {
      if (
        this.tutorialMode &&
        this.tutorialStep ===
          tutorialGemStep(this.tutorialProf ?? this.prof, this.mageWeapon)
      )
        this.tutorialGemPicked = true;
      this.gems.splice(i, 1);
      this.audio.beep(920 + Math.random() * 120, 0.05, "sine", 0.04);
      grantPlayerXp(this, g.v);
    }
  }
  // 自动吸附按半瓶有效药量，轻伤可主动踩药。每次取药后用真实缺口重判下一瓶。
  const pullR = p.magnet * 0.4; // 血瓶吸附范围 ≤ 经验球的一半
  const pullThreshold = Math.min(potionHealAmount(this.waveN) * currentHealingEfficiency(this), p.maxhp) / 2;
  for (let i = this.potions.length - 1; i >= 0; i--) {
    if (p.hp <= 0 || p.hp >= p.maxhp) break;
    const o = this.potions[i];
    const dx = p.x - o.x,
      dy = p.y - o.y;
    const d = Math.hypot(dx, dy);
    if (d >= 6 && d < pullR && reachesDamageThreshold(p.maxhp - p.hp, pullThreshold)) {
      const s = 140;
      o.x += (dx / d) * s * dt;
      o.y += (dy / d) * s * dt;
    }
    if (d < 6 && consumePotion(this) > 0) this.potions.splice(i, 1);
  }
  // 成长徽记 / 普通宝箱：平时留在原地等玩家踩上去；波次结束（auto）后像经验球一样飞过来。
  // 波末自动飞行**不看血量**：收球阶段要等 boxes 清空才开属性面板，
  // 满血不飞会让面板一直卡住（v91 修复）。
  for (let i = this.boxes.length - 1; i >= 0; i--) {
    const b = this.boxes[i];
    const dx = p.x - b.x,
      dy = p.y - b.y;
    const d = Math.hypot(dx, dy);
    if (b.auto && d > 0.01) {
      b.x += (dx / d) * 300 * dt;
      b.y += (dy / d) * 300 * dt;
    }
    if (dx * dx + dy * dy < 64) {
      this.boxes.splice(i, 1);
      // 满血时宝箱与徽记仍发放其他奖励。治疗只在显示时格式化。
      if (b.kind === "token") {
        const outcome = nextEmblem(this);
        const source = b.source === "obelisk" ? "方尖碑" : "成长徽记";
        if (b.source === "obelisk") this.obeliskReward = outcome;
        if (outcome === "overflow") {
          grantOverflowReward(this);
          showReward(this, `${source} · 经验 +${OVERFLOW_REWARD_XP} · 血包`, "#9aa3c7");
        } else {
          this.growth.emblems++;
          showReward(this, source + (outcome === "choice" ? " · 本波加选一次" : " · 留到下波"), "#57e6ff");
        }
      } else {
        const healed = applyDirectHealing(this, CHEST_HEAL);
        const healText = healed > 0 ? ` · 生命 +${hitAmountText(healed)}` : "";
        if (this.attrQualityBoosts < CHEST_BLESSING_CAP) {
          this.attrQualityBoosts++;
          showReward(this, `宝箱祝福 +1${healText}`);
        } else {
          grantOverflowReward(this);
          showReward(this, `祝福已满 · 经验 +${OVERFLOW_REWARD_XP} · 血包${healText}`, "#9aa3c7");
        }
      }
      this.audio.beep(1046, 0.1, "triangle", 0.05, 200);
    }
  }
}
