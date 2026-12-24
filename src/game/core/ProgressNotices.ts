import { levelGrowthSummary } from "../data/levelGrowth";
import type { GameCore } from "./GameCore";
import type { FloatingText } from "./types";

/** 升级与拾取逐次结算。只在提示存活期间合并同类文字，沿用飘字的暂停和清理。 */
function notice(core: GameCore, active: FloatingText | undefined, text: string, color: string) {
  const p = core.player;
  const label = active ?? core.addText(p.x, p.y - 28, text, color);
  label.s = text;
  label.life = 1.5;
  label.vy = 0;
  return label;
}

export function showLevelGain(core: GameCore, gained: number) {
  const title = core.texts.find(t => t.progressNotice?.kind === "level");
  const detail = core.texts.find(t => t.progressNotice?.kind === "growth");
  const previous = title?.progressNotice;
  const levels = gained + (previous?.kind === "level" ? previous.levels : 0);
  const heading = levels > 1 ? `连升 ${levels} 级` : "升级";
  const growth = levelGrowthSummary(core.prof, levels, core.mageWeapon, core.warriorStyle);
  notice(core, title, `${heading} · 属性点 +${levels * 2}`, "#ffd24a").progressNotice = { kind: "level", levels };
  notice(core, detail, `等级成长 · ${growth}`, "#57e6ff").progressNotice = { kind: "growth" };
}

export function showReward(core: GameCore, label: string, color = "#ffd24a") {
  const active = core.texts.find(t => t.progressNotice?.kind === "reward" && t.progressNotice.label === label);
  const previous = active?.progressNotice;
  const count = previous?.kind === "reward" ? previous.count + 1 : 1;
  const text = count > 1 ? `${label}（${count} 次）` : label;
  notice(core, active, text, color).progressNotice = { kind: "reward", label, count };
}
