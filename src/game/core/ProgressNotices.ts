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

/** 连升只续期。等级徽章在 HUD 绘制，成长明细保留在属性页。 */
export function showLevelGain(core: GameCore) {
  const active = core.texts.find(t => t.progressNotice?.kind === "level");
  notice(core, active, "升级", "#ffd24a").progressNotice = { kind: "level" };
}

export function showReward(core: GameCore, label: string, color = "#ffd24a") {
  const active = core.texts.find(t => t.progressNotice?.kind === "reward" && t.progressNotice.label === label);
  const previous = active?.progressNotice;
  const count = previous?.kind === "reward" ? previous.count + 1 : 1;
  const text = count > 1 ? `${label}（${count} 次）` : label;
  notice(core, active, text, color).progressNotice = { kind: "reward", label, count };
}
