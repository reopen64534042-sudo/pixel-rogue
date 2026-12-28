import { CODEX_WEAPONS } from "../../game/codex/weaponCodex";
import { DIFFICULTY_TIERS, STANDARD_VICTORY_WAVE, type DifficultyTier } from "../../game/data/difficulty";
import { ACHIEVEMENTS, clearedWeapons } from "../../game/meta/achievements";
import { HISTORY_LIMIT, isRecordWeapon, type CareerTotals } from "../../game/meta/career";
import type { RunRecord, RunRecordWeapon as Weapon } from "../../services/StorageService";
import {
  action, avatar, bar, blank, button, chevron, date, digits, help, icon, metric, number,
  picture, pressed, result, row, section, tag, tier, tone, weaponIcon, weaponName, weapons,
} from "./elements";

// 各阶层不仅换色，也改变盾形、边翼和冠饰。命运税的骰子独立读档。
function shield(v: DifficultyTier, n: number): string {
  const accent = ["#9ab7dd", "#80eebf", "#63deff", "#c9a0ff", "#ffac58", "#ff8398"][v];
  const crown = v === 3 || v === 5;
  const sides = v === 2 || v === 5;
  const fine = v >= 4 ? "#ffe184" : accent;
  const edge = sides ? "M0 3h2v1h2v2H3v1H2V6H1V5H0ZM16 3h-2v1h-2v2h1v1h1V6h1V5h1ZM1 8h3v2H3v1H2v-1H1Zm14 0h-3v2h1v1h1v-1h1Z"
    : v === 4 ? "M1 1h2v2h2v3H3V5H2V4H1ZM15 1h-2v2h-2v3h2V5h1V4h1Z" : v === 1 ? "M4 2h8v2H4Z" : "";
  const center = [
    "M6 7h4v2H6Z", "M7 6h2v4H7Z", "M6 6h4v2H9v2H7V8H6Z",
    "M7 6h2v1h1v2H9v1H7V9H6V7h1Z", "M5 7h2V6h2v1h2v2H9v2H7V9H5Z", "M7 5h2v2h2v2H9v2H7V9H5V7h2Z",
  ][v];
  return `<svg aria-hidden="true" class="ico shield" width="${n}" height="${n}" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <path fill="#090e21" d="M2 3h12v8h-2v2h-2v2H6v-2H4v-2H2Z"/>
    <path fill="${accent}" d="M3 4h10v6h-2v2H9v2H7v-2H5v-2H3Z"/>
    <path fill="#263054" d="M5 5h6v5H9v2H7v-2H5Z"/>
    <path fill="${fine}" d="${center} ${edge}"/>
    <path fill="#fff9db" d="M3 4h3v1H4v2H3Z"/>
    ${crown ? `<path fill="${fine}" d="M3 1h2v1h2V0h2v2h2V1h2v3H3Z"/><path fill="#fff9db" d="M7 0h2v2H7Z"/>` : ""}
    ${v === 5 ? '<path fill="#ff6484" d="M7 7h2v2H7Z"/>' : ""}</svg>`;
}

export function badge(value: DifficultyTier | null | undefined, tax = false): string {
  if (value == null) return `<span class="rank unlit">${icon("lock")}未获得</span>`;
  const text = tier(value);
  const label = (tax ? "命运税通关 " : "最高通关 ") + text;
  const color = ["#a9c8ec", "#75edb1", "#57e6ff", "#d0a1ff", "#ffad64", "#ff788c"][value];
  return `<span class="rank${tax ? " tax" : ""}" style="--badge:${color}" title="${label}" aria-label="${label}">
    ${tax ? icon("dice") : shield(value, 20)}<span>T${value}<span class="tier-name"> ${DIFFICULTY_TIERS[value].name}</span></span></span>`;
}

/** 只在实际选武器时挂已获得的徽章。重开面板时也要清除旧窗口留下的显示。 */
export function syncPickBadges(panel: HTMLElement, totals?: CareerTotals): void {
  for (const card of panel.querySelectorAll<HTMLElement>(".prof-card[data-accent]")) {
    const weapon = card.dataset.accent;
    if (!isRecordWeapon(weapon)) continue;
    const progress = totals?.weapons[weapon];
    card.querySelector(".pick-badges")?.remove();
    if (progress?.bestTier == null) continue;
    const extra = progress.bestTaxTier != null ? badge(progress.bestTaxTier, true) : "";
    card.querySelector(".prof-card-name")?.insertAdjacentHTML("afterend",
      `<span class="pick-badges">${badge(progress.bestTier)}${extra}</span>`);
  }
}

function lineup(stats: CareerTotals, selected?: Weapon): string {
  const items = weapons.map((w, i) => {
    const p = stats.weapons[w];
    const note = p?.bestTier != null ? tier(p.bestTier) : !p ? "暂无战绩" :
      p.victories ? "未记难度" : p.knownResults === p.runs ? "未通关" : "未获徽章";
    const tax = p?.bestTaxTier != null;
    const title = weaponName(w) + " · " + note + (tax ? " · 命运税 " + tier(p.bestTaxTier) : "");
    const rank = p?.bestTier != null ? badge(p.bestTier) : `<span class="off">${note}</span>`;
    const medals = `<span class="ranks">${rank}${tax ? `<span class="dice">${icon("dice", 17)}</span>` : ""}</span>`;
    return button("weapon", w,
      `<span class="stage">${avatar(w)}</span><b>${weaponName(w)}</b>${selected ? "" : medals}`,
      "unit" + (selected === w ? " current" : ""),
      `style="${tone(w)};--nr:${i}" aria-label="${title}" title="${title}" ${selected ? pressed(selected === w) : ""}`);
  });
  return `<div class="lineup ${selected ? "selector" : "gallery"}">${items.join("")}</div>`;
}

function lastRun(last?: RunRecord): string {
  if (!last) return blank("compass", "准备好第一次冒险了吗？", "首局结束后，这里会留下你的战报。",
    action("close", "", "返回主菜单"));
  const status = result(last);
  const title = status === "win" ? "已通关" : status === "loss" ? "阵亡" : "旧版战绩";
  return `<div class="last">
    ${picture(last.w, last.weapon)}<div class="veil"></div>
    <div class="last-text">
      <div class="mini">${icon("clock", 18)}最近一局 <time>${date(last.d)}</time></div>
      <h2 class="result ${status}">${title}<span>${last.details?.endless ? "无尽 " : ""}W${last.w}</span></h2>
      <div class="last-sub">${weaponIcon(last.weapon)}${weaponName(last.weapon)}<i></i>${tier(last.difficulty)}
        ${last.details?.fateTax ? tag("dice", "命运税", "pink") : ""}</div>
      ${action("last", "", last.details ? "回看构筑" : "查看战报", "golden")}
    </div></div>`;
}

export function overview(stats: CareerTotals, last: RunRecord | undefined, wonCount: number): string {
  const { runs, time, victories, knownResults, taxVictories, withDetails } = stats;
  const count = ACHIEVEMENTS.length;
  const clock = time < 3600 ? digits(Math.floor(time / 60)) + " 分 " + digits(Math.floor(time % 60)) + " 秒"
    : Math.floor(time / 3600) + " 时 " + digits(Math.floor(time / 60) % 60) + " 分";
  return `<div class="overview">
    <div class="highlights">${lastRun(last)}
      <section class="scores">${section("trophy", "生涯纪录", help("scope", "统计口径"))}
        <div class="metrics">
          ${metric("castle", "最远波次", runs ? "W" + stats.furthestWave : "—", "gold")}
          ${metric("crown", "最高通关", stats.bestTier != null ? tier(stats.bestTier) : "—", "aqua")}
          ${metric("skull", "累计击杀", number(stats.kills))}
          ${metric("clock", "战斗时长", clock)}
        </div>
        <div class="ledger"><span>出战 <b>${number(runs)}</b> 局</span>
          <span>通关 <b class="gold">${runs && !knownResults ? "—" : number(victories)}</b> 局</span>
          <span>${icon("dice", 17)} 命运税通关 <b class="pink">${runs && !withDetails ? "—" : number(taxVictories)}</b> 局</span></div>
      </section></div>
    <section class="hall">
      ${section("shieldBadge", "武器徽章", `<span class="owned">已通关 <b>${clearedWeapons(stats)}</b> / ${weapons.length}</span>
        <span class="legend">${icon("dice", 18)} 命运税通关</span>`)}
      ${lineup(stats)}
    </section>
    ${button("go", "achieve", `${icon("medal", 26)}<b>成就进度</b>${bar(wonCount, count, count)}
      <strong>${wonCount} <small>/ ${count}</small></strong>${chevron}`, "ribbon")}
    </div>`;
}

export function weaponPage(stats: CareerTotals, records: readonly RunRecord[], w: Weapon): string {
  const p = stats.weapons[w];
  const recent = records.filter(r => r.weapon === w).length;
  const desc = !p ? "这把武器还没有记录。" : !p.knownResults ? "旧档未记录胜负。" :
    !p.victories ? `尚无通关记录。击败第 ${STANDARD_VICTORY_WAVE} 波首领可获得徽章。` :
    p.bestTier == null ? "通关已记录，旧档没有保存难度。" : `击败第 ${STANDARD_VICTORY_WAVE} 波首领后获得，保留最高阶层。`;
  return `<div class="weapons">${lineup(stats, w)}
    <section class="weapon-selected" style="${tone(w)}">
      <div class="portrait">${picture(p?.furthestWave ?? 1)}
        <div class="spot"><div class="pedestal">${avatar(w)}</div><small>${CODEX_WEAPONS[w].group}</small>
          <h2>${weaponIcon(w, 30)}${weaponName(w)}</h2></div></div>
      <div class="weapon-data">
        ${section("medal", "通关纪录", help("badges", "徽章规则"))}
        <div class="prizes">${row("最高通关", badge(p?.bestTier))}${row("命运税通关", badge(p?.bestTaxTier, true))}</div>
        <p>${desc}</p>
        <div class="four">${metric("compass", "出战", number(p?.runs ?? 0))}
          ${metric("crown", "通关", p?.knownResults ? number(p.victories) : "—")}
          ${metric("castle", "最远波次", p ? "W" + p.furthestWave : "—")}${metric("skull", "累计击杀", p ? number(p.kills) : "—")}</div>
        <div class="weapon-actions">${recent ? action("find", w, "查看最近 " + recent + " 局", "golden")
          : `<small>最近 ${HISTORY_LIMIT} 局中未找到这把武器。</small>`}</div>
      </div></section></div>`;
}
