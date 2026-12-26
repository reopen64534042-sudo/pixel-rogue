import { resolveEnemySpawnStats } from "../game/core/EnemyStatSources";
import type { GameCore } from "../game/core/GameCore";
import type { ObeliskReward, Talent } from "../game/core/types";
import { eliteQuotaForWave } from "../game/core/WaveSystem";
import { BOSS, isBossWave, THREE_HEADED_BEAST } from "../game/data/boss";
import { ABYSS_START_WAVE, difficultyPercent, resolveDifficulty } from "../game/data/difficulty";
import { ATTRIBUTE_POINTS_PER_LEVEL, CHEST_BLESSING_CAP, OVERFLOW_REWARD_XP } from "../game/data/constants";
import { waveTheme } from "../game/data/enemies";
import { UPGRADES, chainDisplayLayer, displayTalentTier } from "../game/data/talents";
import { WARRIOR_BALANCE, dashRechargeSeconds } from "../game/data/warriorBalance";
import { element } from "./dom";
import { esc, renderSourceIcon, renderTalentIcon, type IconId } from "./icons";

/** 七把武器共用选卡的显示颜色与进阶层级，天赋等级另计。 */
export function renderTalentBadge(u: Talent, level: number): string {
  const layer = chainDisplayLayer(u, UPGRADES);
  const tier = displayTalentTier(u, UPGRADES);
  const pip = u.max > 1 ? `Lv.${level}` : layer ? `L${layer}` : "";
  const domain = u.mageWeapon === "domain" ? ' data-domain-talent="1"' : "";
  return `<span class="talent-badge px-card px-card-r${tier} t${tier}" data-n="${esc(u.n)}"${domain} tabindex="0" role="button" aria-label="${esc(u.n)}${pip ? ` ${esc(pip)}` : ""}">` +
    (pip ? `<span class="tb-pip">${esc(pip)}</span>` : "") +
    `<span class="tb-ico" aria-hidden="true">${renderTalentIcon(u.ico, "22px")}</span><span class="tb-name">${esc(u.n)}</span></span>`;
}

export function obeliskRewardLabel(reward: ObeliskReward): string {
  return reward === "choice" ? "选择额度 +1" : `本波新增额度已满，经验 +${OVERFLOW_REWARD_XP} 和血包`;
}

/** 普通武器和坍缩领域共用人物经验与休整资源。练习场不进入波末选卡。 */
export function growthRows(core: GameCore): [string, string, IconId][] {
  const { player, attributePoints, attrPicks, attrQualityBoosts } = core;
  const rows: [string, string, IconId][] = [
    ["人物经验", `${player.xp}/${player.xpNext}`, "book"],
  ];
  if (core.tutorialMode) return rows;
  const count = Math.min(attributePoints, attrPicks);
  const available = count > 0 ? `可选 ${count} 次`
    : attributePoints > 0 ? "缺选择额度" : attrPicks > 0 ? "缺属性点" : "暂无次数";
  rows.push(
    ["属性点", `${attributePoints} 点 · 人物每升一级 +${ATTRIBUTE_POINTS_PER_LEVEL}`, "diamond"],
    ["选择额度", `${attrPicks} 次 · 每波发放，成长徽记可追加`, "scroll"],
    ["休整强化", `${available} · 每次各用 1，剩余跨波保留`, "check"],
    ["宝箱祝福", `${attrQualityBoosts}/${CHEST_BLESSING_CAP} 次 · ${attrQualityBoosts
      ? "带宝箱的卡升一档，选中用 1 次" : "普通宝箱可让属性卡升一档"}`, "blessedChest"],
  );
  return rows;
}

export const DMG_NAMES: Record<string, string> = {
  bullet: "魔弹",
  laser: "激光",
  missileMain: "主导弹与追击",
  missileSwarm: "蜂群",
  missileArc: "电弧与共振",
  missileBurn: "导弹余烬",
  orbit: "飞刃",
  chain: "闪电",
  meteor: "陨星",
  explode: "爆炸",
  thorns: "荆棘",
  burn: "灼烧",
  shock: "反震",
  reflect: "飞刃反弹",
  melee: "近战",
  iai: "居合",
  qi: "剑气",
  fissure: "裂地",
  tri: "三段斩",
  // S3 法师池：法阵爆裂与元素 DoT 的分项（types.DamageSource 的 cast/element）。
  // 缺这两项时报告按 DMG_NAMES 的键遍历，法师的主要伤害会整行消失。
  cast: "法阵",
  element: "元素",
  reaction: "反应",
  domain: "坍缩领域",
};

/** 渲染带像素图标的伤害来源 HTML 标签。 */
export function renderDamageLabel(
  sourceKey: string,
  size: number | string = "1.1em",
): string {
  const name = esc(DMG_NAMES[sourceKey] ?? sourceKey);
  const icon = renderSourceIcon(sourceKey, size);
  return icon ? `${icon} ${name}` : name;
}

export const show = (id: string) => element(id).classList.remove("hidden");
export const hide = (id: string) => element(id).classList.add("hidden");

/** 休整选卡已经影响下一波。这里只预告敌人和环境，玩家当前回复仍取本波。 */
export function waveInfo(core: GameCore) {
  const preview = core.wavePhase === "rest" && !core.tutorialMode;
  const wave = core.waveN + (preview ? 1 : 0);
  const boss = !core.tutorialMode && isBossWave(wave);
  const diff = resolveDifficulty(wave, core.qualityScore, { tier: core.difficultyTier, fateTax: core.fateTax });
  const name = boss ? `首领 ${BOSS.name}` : waveTheme(wave).name;
  const title = core.tutorialMode ? "练习场" : `W${wave} · ${name}`;
  const quota = preview ? core.waveQuota(wave) : core.quota;
  const objective = core.tutorialMode ? "不推进波次" : boss ? "清除首领与随从" : `配额 ${quota}`;
  const tier = `T${diff.tier} ${diff.tierName}${core.endlessMode ? " · 无尽" : ""}${diff.fateTax ? " · 命运税" : ""}`;
  const rules: string[] = [];
  if (boss) {
    // 与 spawnBoss 一样，本体生命按首领生成路径解析，起始速度覆盖普通怪倍率与抖动。
    const hp = resolveEnemySpawnStats(THREE_HEADED_BEAST, {
      wave, boss: true, elite: false, speedJitter: 1, hpMul: diff.hpMul,
    }).maxHp;
    rules.push(`本体生命 ${Math.ceil(hp)} · 基础移速 ${THREE_HEADED_BEAST.speed}`);
  }
  const mul = (n: number) => `×${Number(n.toFixed(4))}`;
  if (diff.hpMul !== 1 || diff.speedMul !== 1) {
    rules.push(`${boss ? "随从" : "敌方"}生命${mul(diff.hpMul)} · 移速${mul(diff.speedMul)}`);
  }
  if (eliteQuotaForWave(wave) && diff.eliteHpMul > 1) rules.push(`精英生命额外${mul(diff.eliteHpMul)}`);
  if (diff.attackMul !== 1 || diff.armorAdd !== 0) {
    rules.push(`敌方攻击${mul(diff.attackMul)} · 护甲+${Number(diff.armorAdd.toFixed(1))}`);
  }
  if (diff.totalDr > 0) rules.push(`总韧性 ${difficultyPercent(diff.totalDr)}`);
  rules.push(diff.inAbyss ? `深渊治疗效率 ${difficultyPercent(diff.healingEfficiency)}` :
    `治疗 100% · W${ABYSS_START_WAVE} 进入深渊`);
  return {
    preview, boss, diff, tier,
    label: preview ? `下波 ${title}` : title,
    waveText: `${title} · ${objective}`,
    rules: core.tutorialMode ? "练习不计入冒险战绩" : rules.join(" · "),
  };
}

/** 卡面和已学详情共用当前构筑。共享卡「连闪」还要区分战士流派。 */
export function talentDescription(u: Talent, core: GameCore): string {
  const p = core.player;
  if (u.n !== "连闪") return u.dyn?.(p) ?? u.d;

  const cfg = WARRIOR_BALANCE.lianShan;
  const leap = core.warriorStyle === "greatsword" && p.upCounts["跃击"];
  const seconds = dashRechargeSeconds(p, Math.min(p.dashMax, cfg.cdTarget));
  const bonus = core.warriorStyle === "katana"
    ? `冲刺后 ${cfg.critWindow} 秒内近战暴击率和暴击伤害 +${cfg.critBonus * 100}%。`
    : `${leap ? "落地" : "冲刺结束"}后 ${cfg.critWindow} 秒内下一刀变为重斩，不影响普攻计数。`;
  return `${leap ? "跃击" : "冲刺"}可存 2 次，每格回充 ${seconds} 秒。${bonus}` +
    `每穿过一个敌人回充 ${cfg.refundPerHit * 100}%（最多 ${cfg.refundCap * 100}%），并使其减速 ${cfg.slowF * 100}% 持续 ${cfg.slowT} 秒。与「三段斩」互斥。`;
}
