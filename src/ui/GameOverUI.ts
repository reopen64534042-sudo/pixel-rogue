import type { GameCore } from "../game/core/GameCore";
import type { RunSummary } from "../game/core/types";
import { ENEMY_ENTRIES } from "../game/codex/codexData";
import { CURRENT_VERSION } from "../game/data/changelog";
import { fmtTime } from "../game/data/constants";
import { DAMAGE_TYPES } from "../game/data/damageTypes";
import {
  STANDARD_VICTORY_WAVE,
  difficultyTierConfig,
  normalizeDifficultyTier,
} from "../game/data/difficulty";
import {
  UPGRADES,
  chainDisplayLayer,
  displayTalentTier,
} from "../game/data/talents";
import { element } from "./dom";
import { esc, renderIcon, renderTalentIcon } from "./icons";
import { DMG_NAMES, hide, renderDamageLabel, show } from "./uiShared";

/** 伤害来源 → 主要解锁它的卡；只用于死亡总结的说明，不反推精确伤害归因。 */
const SOURCE_TALENT: Record<string, string> = {
  melee: "平A / 近战增幅",
  iai: "居合",
  qi: "剑气",
  fissure: "裂地",
  tri: "三段斩",
  orbit: "护刃 / 刃轮",
  reflect: "刃返",
  shock: "碎盾反震",
  thorns: "荆棘重铠",
  laser: "激光武器",
  missileMain: "导弹核心",
  missileSwarm: "蜂群",
  missileArc: "电弧 / 共振",
  missileBurn: "导弹余烬",
  bullet: "魔弹",
  chain: "雷霆连锁",
  meteor: "星陨",
  cast: "法阵",
  element: "元素印记",
  reaction: "元素反应",
  burn: "灼烧",
  explode: "爆炸",
};

function enemyDisplayName(type?: string): string {
  if (!type) return "未知敌人";
  const entry = ENEMY_ENTRIES.find(
    (e) => e.link === type || e.id === type || e.id === `${type}_elite`,
  );
  return entry?.name ?? type;
}

function damageCauseLabel(event: NonNullable<RunSummary["death"]>): string {
  const enemy = enemyDisplayName(event.sourceType);
  const prefix = event.sourceElite ? "精英·" : "";
  switch (event.cause) {
    case "contact":
      return `被 ${prefix}${enemy} 撞击`;
    case "projectile":
      return "被远程弹幕击杀";
    case "explosion":
      return event.sourceType === "boss_three"
        ? `被 ${enemy} 的招式击杀`
        : `被 ${prefix}${enemy} 的爆炸击杀`;
    case "dot":
      return "被持续伤害耗尽";
    default:
      return "未知伤害";
  }
}

export class GameOverUI {
  constructor(
    private readonly core: GameCore,
    private readonly onHome: () => void,
  ) {}

  bind(): void {
    element("btn-endless").onclick = () => {
      this.core.continueEndless();
    };
    // 重开保留当前职业与难度/命运税契约选择
    element("btn-retry").onclick = () =>
      this.core.startGame(
        this.core.prof,
        this.core.warriorStyle,
        this.core.shooterWeapon,
        this.core.mageWeapon,
        this.core.difficultyTier,
        this.core.fateTax,
      );
    element("btn-over-home").onclick = () => this.onHome();
  }

  open(): void {
    this.renderDeathSummary();
    show("ov-over");
    if (this.core.storage.lastError) {
      const warning = document.createElement("p");
      warning.className = "over-warning";
      warning.textContent = "战绩未保存：" + this.core.storage.lastError;
      element("over-stats").append(warning);
    }
  }

  hide(): void {
    hide("ov-over");
  }

  /** v147：把局末快照渲染成死亡总结；不读取已重置的运行数组。 */
  private renderDeathSummary(): void {
    const core = this.core;
    const summary = core.runSummary;
    if (!summary) {
      element("over-stats").textContent =
        `存活时间 ${fmtTime(core.time)} ｜ 击杀 ${core.kills} ｜ 等级 ${core.player.lvl}`;
      return;
    }
    const pct = (value: number) =>
      summary.totalDamage > 0
        ? ((value / summary.totalDamage) * 100).toFixed(0) + "%"
        : "0%";
    const num = (value: number) => Math.round(value).toLocaleString();
    const profLabel =
      core.prof === "warrior"
        ? core.warriorStyle === "greatsword"
          ? "战士 · 大剑"
          : "战士 · 太刀"
        : core.prof === "mage"
          ? core.mageWeapon === "domain"
            ? "法师 · 坍缩领域"
            : "法师 · 元素使"
          : core.shooterWeapon === "laser"
            ? "射手 · 激光"
            : core.shooterWeapon === "missile"
              ? "射手 · 导弹"
              : "射手 · 强化弹";
    const isVictoryScreen = summary.victory === true && summary.endless !== true;
    const isEndlessDeath = summary.victory === true && summary.endless === true;
    const tierCfg = difficultyTierConfig(
      normalizeDifficultyTier(summary.difficulty ?? core.difficultyTier),
    );
    const fateTax = summary.fateTax ?? core.fateTax;
    const summaryEl = element("over-summary");
    summaryEl.classList.toggle("is-victory", isVictoryScreen);
    summaryEl.classList.toggle("is-endless-clear", isEndlessDeath);
    element("btn-endless").classList.toggle("hidden", !isVictoryScreen);
    element("btn-over-home").innerHTML =
      `${renderIcon("reply", "1em")} ${isVictoryScreen ? "结算并返回主菜单" : "返回主界面"}`;
    element("over-actions").classList.toggle("has-endless", isVictoryScreen);
    element("over-title").innerHTML = isVictoryScreen
      ? `${renderIcon("crown", "1.05em")} 标准通关！`
      : isEndlessDeath
        ? `${renderIcon("skull", "1.05em")} 无尽止步`
        : `${renderIcon("skull", "1.05em")} 本局结束`;
    element("over-cause-title").innerHTML = isVictoryScreen
      ? `${renderIcon("crown", "1em")} 通关认证`
      : `${renderIcon("warning", "1em")} 死亡原因`;

    const badges: string[] = [
      `<span class="over-badge is-tier">${renderIcon("shield", "1em")} ${esc(tierCfg.shortLabel)}</span>`,
    ];
    if (fateTax) {
      badges.push(
        `<span class="over-badge is-tax">${renderIcon("diamond", "1em")} 命运税挑战</span>`,
      );
    }
    if (isVictoryScreen || isEndlessDeath) {
      badges.push(
        `<span class="over-badge is-gold">${renderIcon("crown", "1em")} W${STANDARD_VICTORY_WAVE} 通关认证</span>`,
      );
    }

    element("over-meta").textContent = isVictoryScreen
      ? `第 ${summary.wave} 波通关 · ${fmtTime(summary.time)} · Lv.${summary.level}`
      : isEndlessDeath
        ? `已通关 W${STANDARD_VICTORY_WAVE} · 无尽第 ${summary.wave} 波 · ${fmtTime(summary.time)} · Lv.${summary.level}`
        : `第 ${summary.wave} 波 · ${fmtTime(summary.time)} · Lv.${summary.level}`;
    element("over-class").innerHTML =
      `<div>${esc(`${profLabel} · ${CURRENT_VERSION}`)}</div>` +
      `<div class="over-badges">${badges.join("")}</div>`;

    const cause = summary.death;
    if (isVictoryScreen) {
      element("over-cause").innerHTML =
        `<div class="over-cause-main">已击败终极首领，完成 ${STANDARD_VICTORY_WAVE} 波标准试炼！</div>` +
        `<div class="over-cause-detail">难度阶层：<b>${esc(tierCfg.shortLabel)}</b>（${esc(tierCfg.summary)}）` +
        (fateTax
          ? `<br>已完成 <b>命运税挑战</b>。`
          : "") +
        (core.lastRunSaveError ? "<br>通关断点保存失败，请在离开前选择是否继续无尽。" : "") +
        `<br>可继续挑战无尽模式（W${STANDARD_VICTORY_WAVE + 1}+），后续阵亡仍保留本次 W${STANDARD_VICTORY_WAVE} 通关认证。</div>`;
    } else if (cause) {
      const overkill = Math.max(0, cause.amount - cause.hpBefore);
      const typeLabel = esc(DAMAGE_TYPES[cause.type]?.label ?? "未知");
      const formLabel =
        cause.form === "melee" ? "近战" : cause.form === "ranged" ? "远程" : "其他";
      element("over-cause").innerHTML =
        `<div class="over-cause-main">${esc(damageCauseLabel(cause))}</div>` +
        `<div class="over-cause-detail">最后一击 <b>${num(cause.amount)}</b> 伤害` +
        ` · ${typeLabel} · ${formLabel}` +
        (overkill > 0.5 ? ` · 溢出 ${num(overkill)}` : "") +
        `<br>当时生命 ${num(cause.hpBefore)}` +
        (isEndlessDeath
          ? `<br>本次已保留 <b>W${STANDARD_VICTORY_WAVE} 标准通关</b> 认证`
          : "") +
        `</div>`;
    } else {
      element("over-cause").innerHTML =
        '<div class="over-cause-main">未记录到最后一击</div>';
    }
    const recent = summary.recentHits.slice(-3).reverse();
    element("over-recent").innerHTML = recent.length
      ? `<div class="over-subtitle">最近受击</div>${recent
          .map(
            (hit) =>
              `<div class="over-hit"><span>${fmtTime(hit.t)}</span><span>${num(hit.amount)} 伤害</span><span>${esc(damageCauseLabel(hit))}</span></div>`,
          )
          .join("")}`
      : "";

    const metrics: [Parameters<typeof renderIcon>[0], string, string][] = [
      ["skull", "击杀", num(summary.kills)],
      ["sword", "总伤害", num(summary.totalDamage)],
      ["heart", "承受伤害", num(summary.damageTaken)],
      ["crown", "精英 / 首领", `${summary.eliteKills} / ${summary.bossKills}`],
      ["diamond", "属性选择", `${summary.attributePicks.length} 次`],
    ];
    element("over-stats").innerHTML = metrics
      .map(
        ([icon, label, value]) =>
          `<div class="over-metric"><span class="over-metric-k">${renderIcon(icon, "1em")} ${esc(label)}</span><b>${esc(value)}</b></div>`,
      )
      .join("");
    const causeLabels: Record<string, string> = {
      contact: "接触",
      projectile: "弹幕",
      explosion: "爆炸",
      dot: "持续伤害",
      unknown: "其他",
    };
    const taken = Object.entries(summary.damageTakenByCause)
      .filter(([, value]) => value > 0.5)
      .sort((a, b) => b[1] - a[1]);
    const takenMax = taken[0]?.[1] ?? 1;
    element("over-damage-taken").innerHTML = taken.length
      ? `<div class="over-subtitle">承伤构成</div>${taken
          .map(
            ([cause, value]) =>
              `<div class="over-dmg-row"><div class="over-dmg-head"><span>${esc(causeLabels[cause] ?? cause)}</span><span>${num(value)} <i>${((value / summary.damageTaken) * 100).toFixed(0)}%</i></span></div>` +
              `<div class="over-dmg-track over-dmg-track-taken"><i style="width:${Math.max(2, Math.round((value / takenMax) * 100))}%"></i></div></div>`,
          )
          .join("")}`
      : "";
    element("over-highlights").innerHTML =
      `<div class="over-subtitle">本局亮点</div>` +
      `<div class="over-hit"><span>最高一击</span><span>${num(summary.highestHit.amount)}</span><span>${renderDamageLabel(summary.highestHit.source)}</span></div>`;

    const dmgEntries = Object.keys(DMG_NAMES)
      .map((key) => ({
        key,
        value: summary.damageBySource[key as keyof typeof summary.damageBySource] ?? 0,
      }))
      .filter((entry) => entry.value > 0.5)
      .sort((a, b) => b.value - a.value);
    const maxDamage = dmgEntries[0]?.value ?? 1;
    element("over-damage").innerHTML = dmgEntries.length
      ? dmgEntries
          .map(
            (entry) =>
              `<div class="over-dmg-row"><div class="over-dmg-head"><span>${renderDamageLabel(entry.key)}</span><span>${num(entry.value)} <i>${pct(entry.value)}</i></span></div>` +
              `<div class="over-dmg-track"><i style="width:${Math.max(2, Math.round((entry.value / maxDamage) * 100))}%"></i></div>` +
              `<small>${esc(SOURCE_TALENT[entry.key] ?? "")}</small></div>`,
          )
          .join("")
      : '<div class="over-empty">本局没有造成伤害</div>';

    const owned: { u: (typeof UPGRADES)[number]; lv: number }[] = [];
    for (const [name, lv] of Object.entries(summary.upCounts)) {
      if (lv <= 0) continue;
      const u = UPGRADES.find((item) => item.n === name);
      if (u) owned.push({ u, lv });
    }
    owned.sort((a, b) => (a.u.layer ?? 9) - (b.u.layer ?? 9));
    element("over-talents").innerHTML = owned.length
      ? owned
          .map(({ u, lv }) => {
            const tier = displayTalentTier(u, UPGRADES);
            const chain = chainDisplayLayer(u, UPGRADES);
            const suffix = u.max > 1 ? ` Lv.${lv}` : chain ? ` L${chain}` : "";
            return `<span class="over-talent t${tier}">${renderTalentIcon(u.ico, "1.05em")} ${esc(u.n)}${esc(suffix)}</span>`;
          })
          .join("")
      : '<div class="over-empty">本局没有获得天赋</div>';
    const groups = new Map<string, { slot: string; cards: (typeof UPGRADES)[number][] }>();
    for (const u of UPGRADES) {
      if (
        !u.layer ||
        !u.slot ||
        (u.prof !== core.prof && u.prof !== "common") ||
        (u.warriorStyle && u.warriorStyle !== core.warriorStyle)
      )
        continue;
      const key = `${u.prof}|${u.warriorStyle ?? ""}|${u.slot}`;
      const group = groups.get(key);
      if (group) group.cards.push(u);
      else groups.set(key, { slot: u.slot, cards: [u] });
    }
    const chainItems: string[] = [];
    for (const group of groups.values()) {
      const maxLayer = Math.max(...group.cards.map((u) => u.layer ?? 0));
      if (maxLayer <= 1) continue;
      const learned = group.cards.filter((u) => (summary.upCounts[u.n] || 0) > 0);
      if (!learned.length) continue;
      const learnedMax = Math.max(...learned.map((u) => u.layer ?? 0));
      chainItems.push(
        `${esc(group.slot)} ${learnedMax}/${maxLayer}${learnedMax >= maxLayer ? ` ${renderIcon("check", "1em")}` : ""}`,
      );
    }
    element("over-chains").innerHTML = chainItems.length
      ? `<div class="over-subtitle">链进度</div><div class="over-chain-list">${chainItems.join(" · ")}</div>`
      : "";
  }
}
