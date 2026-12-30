import { isEn, pickText } from "../../i18n";
import { difficultyEffectsText, difficultyTierName } from "../../i18n/statText";
import { waveThemeName } from "../../i18n/enemyText";
import { missileUpgradeName } from "../../i18n/upgradeText";
import { ABYSS_START_WAVE, STANDARD_VICTORY_WAVE, resolveDifficulty } from "../data/difficulty";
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
    if (core.waveN === STANDARD_VICTORY_WAVE && !core.endlessMode) title.push(pickText("终极首领", "Final Boss"));
    else if (core.endlessMode) title.push(pickText("无尽首领", "Endless Boss"));
  } else {
    const name = diff.inAbyss ? pickText(`深渊${theme}`, `Abyss · ${waveThemeName(theme)}`) : waveThemeName(theme);
    title.push(core.waveN === ABYSS_START_WAVE ? pickText(`${name}开启`, `${name} Begins`) : name);
  }
  if (diff.tier > 0 || diff.fateTax) title.push(`T${diff.tier} ${difficultyTierName(diff.tier)}`);
  if (diff.fateTax) title.push(pickText("命运税", "Fate Tax"));

  const addLine = (parts: string[], color: string) => {
    if (!parts.length) return;
    const line = notice(core, undefined, parts.join(" · "), color);
    line.progressNotice = { kind: "wave" };
    line.life = Math.min(1.2, core.bossState?.actionT ?? core.spawnCd);
  };
  addLine(title, core.bossState || diff.inAbyss ? "#ffd24a" : "#57e6ff");
  addLine(difficultyEffectsText(diff), "#e8e8f0");
}

/** 连升只续期。等级徽章在 HUD 绘制，成长明细保留在属性页。 */
export function showLevelGain(core: GameCore) {
  const active = core.texts.find(t => t.progressNotice?.kind === "level");
  notice(core, active, pickText("升级", "LEVEL UP"), "#ffd24a").progressNotice = { kind: "level" };
}

export function showReward(core: GameCore, label: string, color = "#ffd24a") {
  const active = core.texts.find(t => t.progressNotice?.kind === "reward" && t.progressNotice.label === label);
  const previous = active?.progressNotice;
  const count = previous?.kind === "reward" ? previous.count + 1 : 1;
  const display = isEn() ? missileUpgradeName(label)
    .replace("天赋选择 +1", "Talent +1").replace("天赋待补 · 满足条件后补选", "Talent saved until eligible")
    .replace("已学完可用天赋", "All talents learned").replace("导弹升级", "Missile Level Up")
    .replace("已用宝箱祝福", "Blessing used").replace("宝箱祝福", "Chest Blessing")
    .replace("祝福已满", "Blessings full").replace("成长徽记", "Growth Emblem").replace("方尖碑", "Obelisk")
    .replace("本波加选一次", "Extra pick").replace("留到下波", "Saved for next wave")
    .replace("经验", "XP").replace("血包", "Health Pack").replace("生命", "HP") : label;
  const text = count > 1 ? pickText(`${label}（${count} 次）`, `${display} ×${count}`) : display;
  notice(core, active, text, color).progressNotice = { kind: "reward", label, count };
}
