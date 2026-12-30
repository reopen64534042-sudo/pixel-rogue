import { resolveHealingEfficiency } from "../data/difficulty";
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
