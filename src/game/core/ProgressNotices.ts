import { ABYSS_START_WAVE, STANDARD_VICTORY_WAVE, difficultyPercent, resolveDifficulty } from "../data/difficulty";
import type { GameCore } from "./GameCore";
import type { FloatingText } from "./types";

/** 只在提示存活期间合并同类文字，沿用飘字的暂停和清理。 */
function notice(core: GameCore, active: FloatingText | undefined, text: string, color: string) {
  const p = core.player;
  const label = active ?? core.addText(p.x, p.y - 28, text, color);
  label.s = text;
  label.life = 1.5;
  label.vy = 0;
  return label;
}

/** 波数与首领名已在顶栏。换波只短暂提示主题、挑战和实际生效的难度。 */
export function showWaveStart(core: GameCore, theme: string) {
  const diff = resolveDifficulty(core.waveN, core.qualityScore, { tier: core.difficultyTier, fateTax: core.fateTax });
  const title: string[] = [];
  if (core.bossState) {
    if (core.waveN === STANDARD_VICTORY_WAVE && !core.endlessMode) title.push("终极首领");
    else if (core.endlessMode) title.push("无尽首领");
  } else {
    const name = diff.inAbyss ? `深渊${theme}` : theme;
    title.push(core.waveN === ABYSS_START_WAVE ? `${name}开启` : name);
  }
  if (diff.tier > 0 || diff.fateTax) title.push(`T${diff.tier} ${diff.tierName}`);
  if (diff.fateTax) title.push("命运税");

  const rules: string[] = [];
  if (diff.totalDr > 0) rules.push(`敌人减伤 ${difficultyPercent(diff.totalDr)}`);
  if (diff.inAbyss) rules.push(`治疗和吸血 -${difficultyPercent(diff.healingDecay)}`);
  const addLine = (parts: string[], color: string) => {
    if (!parts.length) return;
    const line = notice(core, undefined, parts.join(" · "), color);
    line.progressNotice = { kind: "wave" };
    line.life = Math.min(1.2, core.bossState?.actionT ?? core.spawnCd);
  };
  addLine(title, core.bossState || diff.inAbyss ? "#ffd24a" : "#57e6ff");
  addLine(rules, "#e8e8f0");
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
