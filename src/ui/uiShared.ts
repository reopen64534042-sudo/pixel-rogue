import { isEn, pickText } from "../i18n";
import { talentName } from "../i18n/rangerText";
import { difficultyEffectsText, difficultyTierName, damageSourceName } from "../i18n/statText";
import { bossName, waveThemeName } from "../i18n/enemyText";
import { resolveEnemySpawnStats } from "../game/core/EnemyStatSources";
import type { GameCore } from "../game/core/GameCore";
import type { ObeliskReward, Talent } from "../game/core/types";
import { eliteQuotaForWave } from "../game/core/WaveSystem";
import { isBossWave, THREE_HEADED_BEAST } from "../game/data/boss";
import { ABYSS_START_WAVE, difficultyPercent, resolveDifficulty } from "../game/data/difficulty";
import { CHEST_BLESSING_CAP, OVERFLOW_REWARD_XP } from "../game/data/constants";
import { GROWTH_NODES, planRest } from "../game/data/growthRules";
import { isKatanaRun } from "../game/data/katanaRework";
import { MISSILE } from "../game/data/missile";
import { UPGRADES, chainDisplayLayer, displayTalentTier } from "../game/data/talents";
import { WARRIOR_BALANCE, dashRechargeSeconds } from "../game/data/warriorBalance";
import { HEAVY_HIT_TARGET, highestHitProgress } from "../game/meta/achievements";
import { element } from "./dom";
import { esc, renderSourceIcon, renderTalentIcon, type IconId } from "./icons";

/** 七把武器共用选卡的显示颜色与进阶层级，天赋等级另计。 */
export function renderTalentBadge(u: Talent, level: number): string {
  const layer = chainDisplayLayer(u, UPGRADES);
  const tier = displayTalentTier(u, UPGRADES);
  const pip = u.max > 1 ? `Lv.${level}` : layer ? `L${layer}` : "";
  const domain = u.mageWeapon === "domain" ? ' data-domain-talent="1"' : "";
  return `<span class="talent-badge px-card px-card-r${tier} t${tier}" data-n="${esc(u.n)}"${domain} aria-controls="talent-detail-slot" aria-pressed="false" tabindex="0" role="button" aria-label="${esc(talentName(u.n))}${pip ? ` ${esc(pip)}` : ""}">` +
    (pip ? `<span class="tb-pip">${esc(pip)}</span>` : "") +
    `<span class="tb-ico" aria-hidden="true">${renderTalentIcon(u.ico, "22px")}</span><span class="tb-name">${esc(talentName(u.n))}</span></span>`;
}

export function obeliskRewardLabel(reward: ObeliskReward): string {
  return reward === "choice" ? pickText("属性加选一次", "Extra stat pick") : reward === "carry" ? pickText("保留一枚徽记", "Save one emblem") : pickText(`徽记溢出，经验 +${OVERFLOW_REWARD_XP} 和血包`, `Emblem overflow: +${OVERFLOW_REWARD_XP} XP and a health pack`);
}

/** 去掉浮点尾数。实际进度还没达到门槛时，不因四舍五入提前显示已满。 */
export function displayProgress(value: number, cap: number, digits = 2): number {
  if (value >= cap) return cap;
  return Number(Math.min(value, cap - 10 ** -digits).toFixed(digits));
}

/** 结算和回看使用同一显示精度，在成就门槛前不提前进位。 */
export function formatHighestHit(amount: number): string {
  if (amount > 0 && amount < 0.01) return "＜0.01";
  const value = amount < HEAVY_HIT_TARGET ? displayProgress(highestHitProgress(amount), HEAVY_HIT_TARGET) : amount;
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** 普通武器和坍缩领域共用人物经验与休整资源。练习场不进入波末选卡。 */
export function growthRows(core: GameCore): [string, string, IconId][] {
  const { player, attributePoints, attrPicks, attrQualityBoosts } = core;
  const rows: [string, string, IconId][] = [
    [pickText("人物经验", "Character XP"), `${displayProgress(player.xp, player.xpNext)}/${player.xpNext}`, "book"],
  ];
  if (core.tutorialMode) return rows;
  const count = Math.min(attributePoints, attrPicks);
  const plan = planRest(core.waveN, core.growth.emblems, isKatanaRun(core));
  const next = GROWTH_NODES.find(node => player.lvl < node.level);
  if (isEn()) {
    rows.push(
      ["Level Milestones", next ? `Lv.${next.level} · ATK +${next.attack} · HP +${next.maxHp}` : "All reached", "diamond"],
      ["Upgrade Quality", player.lvl < 40 ? "Scales with level. Green or better at Lv.40." : "Green or better", "scroll"],
      ["Rest Upgrades", core.wavePhase === "rest" ? `${count} left` : `${plan.picks} expected`, "check"],
      ["Growth Emblems", core.wavePhase === "rest" ? `${core.growth.emblems} saved` : `Use ${plan.spend} · Save ${plan.carry}`, "diamond"],
      ["Chest Blessing", `${attrQualityBoosts}/${CHEST_BLESSING_CAP} · ${attrQualityBoosts ? "Chest cards gain a tier and cost 1 blessing" : "Chests can raise a card by one tier"}`, "blessedChest"],
    );
    if (core.growth.talentDebt) rows.push(["Pending Talents", `${core.growth.talentDebt} · Pick when eligible`, "scroll"]);
    return rows;
  }
  rows.push(
    ["等级节点", next ? `Lv.${next.level} · 攻击 +${next.attack} · 生命 +${next.maxHp}` : "已达成全部节点", "diamond"],
    ["强化品质", player.lvl < 40 ? "随人物等级提高，40 级起至少绿色" : "新抽至少绿色", "scroll"],
    ["休整强化", core.wavePhase === "rest" ? `剩余 ${count} 次` : `本波预计 ${plan.picks} 次`, "check"],
    ["成长徽记", core.wavePhase === "rest" ? `留存 ${core.growth.emblems} 枚`
      : `本波使用 ${plan.spend} 枚 · 留存 ${plan.carry} 枚`, "diamond"],
    ["宝箱祝福", `${attrQualityBoosts}/${CHEST_BLESSING_CAP} 次 · ${attrQualityBoosts
      ? "带宝箱的卡升一档，选中用 1 次" : "普通宝箱可让属性卡升一档"}`, "blessedChest"],
  );
  if (core.growth.talentDebt) rows.push(["待补天赋", `${core.growth.talentDebt} 次 · 满足条件后分次补选`, "scroll"]);
  return rows;
}

export const DMG_NAMES: Record<string, string> = {
  bullet: "普通弹与强化弹",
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
  blades: "千刃",
  shadow: "留影斩",
  shadowReturn: "原路回斩",
  shadowCross: "普攻追斩",
  shadowRush: "分身突斩",
  shadowSever: "斩影",
  shadowWeave: "影织",
  shadowSwap: "换影",
  qi: "剑气",
  fissure: "裂地",
  tri: "三段斩",
  // S3 法师池：法阵爆裂与元素 DoT 的分项（types.DamageSource 的 cast/element）。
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
  const name = esc(damageSourceName(sourceKey));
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
  const name = boss ? bossName() : waveThemeName(wave);
  const title = core.tutorialMode ? pickText("练习场", "Practice") : `W${wave} · ${name}`;
  const quota = preview ? core.waveQuota(wave) : core.quota;
  const objective = core.tutorialMode ? pickText("不推进波次", "No wave progress") : boss ? pickText("清除首领与随从", "Clear boss and minions") : pickText(`配额 ${quota}`, `Quota ${quota}`);
  const tier = `T${diff.tier} ${difficultyTierName(diff.tier)}${core.endlessMode ? pickText(" · 无尽", " · Endless") : ""}${diff.fateTax ? pickText(" · 命运税", " · Fate Tax") : ""}`;
  const rules: string[] = [];
  if (boss) {
    // 与 spawnBoss 一样，本体生命按首领生成路径解析，起始速度覆盖普通怪倍率与抖动。
    const hp = resolveEnemySpawnStats(THREE_HEADED_BEAST, {
      wave, boss: true, elite: false, speedJitter: 1, hpMul: diff.bossHpMul,
    }).maxHp;
    rules.push(pickText(`本体生命 ${Math.ceil(hp)}`, `Boss HP ${Math.ceil(hp)}`), pickText(`基础移速 ${THREE_HEADED_BEAST.speed}`, `Base Speed ${THREE_HEADED_BEAST.speed}`));
  }
  const bonus = (label: string, multiplier: number) => {
    if (multiplier === 1) return;
    const pct = difficultyPercent(multiplier - 1);
    const sign = multiplier < 1 ? " " : pct.startsWith("<") ? pickText("增幅 ", " boost ") : " +";
    rules.push(`${label}${sign}${pct}`);
  };
  const group = boss ? pickText("随从", "Minion") : pickText("敌人", "Enemy");
  bonus(pickText(`${group}生命`, `${group} HP`), diff.hpMul);
  bonus(pickText(`${group}移速`, `${group} Speed`), diff.speedMul);
  if (eliteQuotaForWave(wave)) bonus(pickText("精英生命额外", "Extra Elite HP"), diff.eliteHpMul);
  bonus(pickText("敌人攻击", "Enemy ATK"), diff.attackMul);
  bonus(pickText("击杀经验", "Kill XP"), diff.xpMul);
  if (diff.armorAdd) rules.push(pickText(`敌人护甲 +${Number(diff.armorAdd.toFixed(1))}`, `Enemy Armor +${Number(diff.armorAdd.toFixed(1))}`));
  const effects = core.tutorialMode ? [] : difficultyEffectsText(diff);
  rules.push(...effects);
  if (!diff.inAbyss) rules.push(pickText(`W${ABYSS_START_WAVE} 起进入深渊狂潮`, `Abyss Surge from W${ABYSS_START_WAVE}`));
  return {
    preview, boss, diff, tier, effects,
    label: preview ? pickText(`下波 ${title}`, `Next ${title}`) : title,
    waveText: `${title} · ${objective}`,
    // 数字跟着对应的规则换行，避免窄栏把降幅单独挤到下一行。
    rules: core.tutorialMode ? pickText("练习不计入冒险战绩", "Practice does not count toward runs") : isEn() ? rules.join(" · ") : rules.map(rule => rule.replaceAll(" ", "\u00a0")).join("\u00a0· "),
  };
}

/** 吸血比例和回复上限都按本波折算，休整时也不预扣下一波的降幅。 */
export function lifestealRule(
  source: string, base: number, cap: number, healing: number, period: "近 1 秒" | "每次",
): string {
  if (isEn()) {
    const attack = source === "主光束" ? "main beam" : source === "主弹爆炸（含溅射）" ? "main missile blast (including splash)" : "black hole burst";
    const rate = difficultyPercent(base * healing);
    return `Only the ${attack} steals life from HP actually lost. Uses ${rate} of Life Steal${healing < 1 ? ` (base ${difficultyPercent(base)})` : ""}. Cap: ${difficultyPercent(cap * healing)} max HP ${period === "每次" ? "per hit" : "over 1s"}. `;
  }
  const rate = healing < 1
    ? `本波吸血属性按 ${difficultyPercent(base * healing)} 生效（基础 ${difficultyPercent(base)}）`
    : `吸血属性按 ${difficultyPercent(base)} 生效`;
  return `仅${source}按目标实际损失的生命吸血。${rate}，${period}上限为最大生命的 ${difficultyPercent(cap * healing)}。`;
}

/** 正在生效的短倒计时不显示为 0 秒。 */
export function warriorTimeLeft(seconds: number): string {
  return seconds < 0.1 ? pickText("不足 0.1 秒", "<0.1s") : pickText(`剩 ${seconds.toFixed(1)} 秒`, `${seconds.toFixed(1)}s left`);
}

/** 只读挥砍进度。连闪的限时重斩优先，消耗时保留普通挥砍计数。 */
export function greatswordHeavyHint(core: GameCore): string {
  if (core.warriorHeavyReadyT > 0) {
    return pickText(`连闪重斩 · ${warriorTimeLeft(core.warriorHeavyReadyT)}`, `Dash Heavy Slash · ${warriorTimeLeft(core.warriorHeavyReadyT)}`);
  }
  const remaining = WARRIOR_BALANCE.heavyEvery - core.warriorSwingCount;
  return remaining === 1 ? pickText("下一刀重斩", "Heavy slash next") : pickText(`再挥 ${remaining} 刀触发重斩`, `Heavy slash in ${remaining} swings`);
}

/** 已学详情按当前构筑说明。共享卡「连闪」还要区分战士流派。 */
export function talentDescription(u: Talent, core: GameCore): string {
  const p = core.player;
  if (u.n === "离子战斗部" && core.talentRoute.legacyIon)
    return `旧局保留每 ${MISSILE.cycle} 轮主爆全额转雷。${u.pv(p)}。终阶仅有过载共振。`;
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
