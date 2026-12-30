import { resolveHealingEfficiency, type DifficultyTier } from "../data/difficulty";
import { REST_HEAL_SECONDS, SURPLUS_POTION_RATIO, potionHealAmount } from "../data/constants";
import { lifestealAmount, lifestealLimit } from "./DamageMath";
import type { GameCore } from "./GameCore";
import type { Player } from "./types";

export function currentHealingEfficiency(core: GameCore): number {
  return resolveHealingEfficiency(core.waveN, core.difficultyTier);
}

/** 只写仍存活角色的实际缺口。成长、生命卡换算和免死重设不走治疗。 */
function restoreHp(player: Player, amount: number): number {
  const before = player.hp;
  if (before <= 0 || before >= player.maxhp || amount <= 0) return 0;
  player.hp = Math.min(player.maxhp, before + amount);
  return player.hp - before;
}

export function applyDirectHealing(core: GameCore, baseAmount: number): number {
  return restoreHp(core.player, baseAmount * currentHealingEfficiency(core));
}

/** 清场锁定实付额度，缺口到休整时再取。旧胜利断点按同一口径接续。 */
export function restHealingAmount(regen: number, wave: number, tier: DifficultyTier): number {
  return Math.max(0, regen) * resolveHealingEfficiency(wave, tier) * REST_HEAL_SECONDS;
}

/** 已拾取的药、宝箱及满额补偿已单独结算。剩下的地面药不跨波。 */
export function settleSurplusPotions(core: GameCore): number {
  if (!core.potions.length) return 0;
  core.potions.length = 0;
  return applyDirectHealing(core, Math.min(potionHealAmount(core.waveN), core.player.maxhp * SURPLUS_POTION_RATIO));
}

export function settleRestHealing(core: GameCore): number {
  const amount = core.pendingRestHeal;
  core.pendingRestHeal = null;
  return restoreHp(core.player, amount ?? 0);
}

/** 每个玩家时间步只留一笔实回。暂停不走时钟，换目标、换招和重算均不会清账。 */
export function applyLifesteal(core: GameCore, loss: number, coefficient = 1, rate = core.player.lifesteal): number {
  const { player, time, lifestealWindow: window } = core;
  if (loss <= 0 || rate <= 0 || player.hp <= 0 || player.hp >= player.maxhp) return 0;
  while (window.length && time - window[0].at + 1e-9 >= 1) window.shift();
  const efficiency = currentHealingEfficiency(core);
  const limit = lifestealLimit(core, player.maxhp, rate, efficiency);
  const used = window.reduce((sum, entry) => sum + entry.amount, 0);
  const healed = restoreHp(player, lifestealAmount(loss, rate, coefficient, efficiency, limit, used));
  if (healed > 0) {
    const last = window.at(-1);
    if (last?.at === time) last.amount += healed;
    else window.push({ at: time, amount: healed });
  }
  return healed;
}
