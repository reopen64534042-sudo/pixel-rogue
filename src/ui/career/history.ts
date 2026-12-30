import { DIFFICULTY_TIERS, STANDARD_VICTORY_WAVE } from "../../game/data/difficulty";
import { hitAmountText } from "../../game/data/constants";
import { HISTORY_LIMIT } from "../../game/meta/career";
import { TECH_NODES } from "../../game/meta/techTree";
import type { RunRecord } from "../../services/StorageService";
import { damageReport, reportValue } from "../damageReport";
import { hitDetails, hitInfo, hpLossLabel } from "../hitInfo";
import { DMG_SOURCE_ICON, esc } from "../icons";
import { DMG_NAMES, formatHighestHit } from "../uiShared";
import { growth, points, talents } from "./buildDetails";
import {
  action, avatar, bar, blank, button, date, duration, icon, metric, notice, number, pressed, result,
  row, section, select, tag, tier, tone, weaponIcon, weaponName, weapons,
} from "./elements";

const details = {
  report: ["战报", "chart"], talents: ["天赋", "book"],
  points: ["属性", "arrowUp"], growth: ["武器成长", "sparkle"],
} as const;
type Detail = keyof typeof details;

export class HistoryView {
  filter = "all";
  outcome = "all";
  selected = 0;
  detail: Detail = "report";
  ordered = false;
  expanded = "talent0";

  setDetail(id: string): void {
    if (!Object.hasOwn(details, id)) return;
    this.detail = id as Detail;
    this.ordered = false;
    this.expanded = id === "growth" ? "up0" : "talent0";
  }

  select(index: number): void {
    this.selected = index;
    this.setDetail(this.detail);
  }

  render(records: readonly RunRecord[]): string {
    if (!records.length) return blank("scroll", "暂无战绩", `首局结束后，最近 ${HISTORY_LIMIT} 局的战报会保留在这里。`,
      action("close", "", "返回主菜单"));
    const rows = records.map((record, index) => ({ record, index })).filter(({ record: r }) =>
      (this.filter === "all" || (r.weapon ?? "old") === this.filter) &&
      (this.outcome === "all" || result(r) === this.outcome ||
        (this.outcome === "tax" && r.details?.fateTax) || (this.outcome === "endless" && r.details?.endless)));
    if (!rows.some(r => r.index === this.selected)) this.select(rows[0]?.index ?? -1);
    const r = records[this.selected];
    const filters = select("weapon", "筛选武器", [
      ["all", "全部武器"], ...weapons.map((k): [string, string] => [k, weaponName(k)]), ["old", "未记武器"],
    ], this.filter) + select("outcome", "筛选结果", [
      ["all", "全部结果"], ["win", "已通关"], ["loss", "阵亡"], ["endless", "进入无尽"],
      ["tax", "开启命运税"], ["unknown", "胜负未记"],
    ], this.outcome);
    const list = rows.map(({ record, index }) => recordButton(record, index, index === this.selected)).join("");
    return `<div class="history">
      <section class="logbook">
        ${section("scroll", "最近 " + records.length + " 局", `<span class="count">${rows.length} 条</span>`)}
        <div class="filters">${filters}</div>
        <div class="entries scroll" role="region" aria-label="最近战绩">${list || '<div class="nada">没有符合条件的战绩</div>'}</div>
      </section>
      ${r ? this.recap(r) : blank("search", "没有符合条件的战绩", `筛选仅覆盖最近 ${records.length} 局。`,
        action("reset", "", "重置筛选"))}</div>`;
  }

  private recap(r: RunRecord): string {
    const tabs = Object.entries(details).map(([key, [label, image]]) =>
      button("detail", key, icon(image, 18) + label, key === this.detail ? "current" : "", pressed(key === this.detail))).join("");
    const body = this.detail === "report" ? report(r) : this.detail === "talents" ? talents(r, this.expanded)
      : this.detail === "points" ? points(r, this.ordered) : growth(r, this.expanded);
    return `<section class="recap" style="${tone(r.weapon)}">
      <header class="rec-head">${avatar(r.weapon)}<div>
        <div class="rec-title"><h2>${r.weapon ? weaponName(r.weapon) : "旧版战绩"}</h2>
          ${chip(r)}<span class="wave">${wave(r)}</span></div>
        <div class="metadata"><span>${date(r.d, true)}</span><span>${tier(r.difficulty)}</span>
          ${r.details?.fateTax ? tag("dice", "命运税", "pink") : ""}</div></div>
        ${r.weapon ? button("weapon", r.weapon, icon("shieldBadge", 22) + " 徽章", "subtle see-rank") : ""}
      </header>
      <nav aria-label="战绩详情" class="subtabs">${tabs}</nav>
      <section class="paper scroll" tabindex="0" aria-label="${details[this.detail][0]}">${body}</section></section>`;
  }
}

const wave = (r: RunRecord) => (r.details?.endless ? "无尽 " : "") + "W" + r.w;
function chip(r: RunRecord): string {
  const status = result(r);
  return `<span class="outcome ${status}">${{ win: "通关", loss: "阵亡", unknown: "胜负未记" }[status]}</span>`;
}

function recordButton(r: RunRecord, i: number, active: boolean): string {
  const tierName = r.difficulty != null && DIFFICULTY_TIERS[r.difficulty] ? "T" + r.difficulty + " · " : "";
  return button("record", i, `<span class="stamp">${weaponIcon(r.weapon, 25)}</span>
    <span class="run-name"><b>${weaponName(r.weapon)}${r.details?.fateTax ? icon("dice", 16) : ""}</b>
      <small>${date(r.d)}</small></span>
    <span class="run-end"><span>${wave(r)}</span><small>${tierName}${chip(r)}</small></span>`,
    active ? "run current" : "run", `${pressed(active)} style="${tone(r.weapon)}" tabindex="${active ? 0 : -1}"`);
}

const sourceName = (id: string) => esc(Object.hasOwn(DMG_NAMES, id) ? DMG_NAMES[id] : id);
const damageColors = ["#57e6ff", "#bf96ff", "#ffd24a", "#7cefaa", "#ff9393"];

function report(r: RunRecord): string {
  const d = r.details;
  const stats = damageReport(r.dmg, r.effectiveDmg, r.totalDamage);
  const lines = stats.rows.map(({ key: id, value, percent, detail }, i) => {
    const image = Object.hasOwn(DMG_SOURCE_ICON, id) ? DMG_SOURCE_ICON[id] : "scroll";
    return `<div class="damage" style="--bar:${damageColors[i % damageColors.length]}">
      <span>${icon(image)}${sourceName(id)}</span>${stats.total ? bar(value, stats.total) : '<span class="track"></span>'}
      <strong>${reportValue(value)}</strong><small>${percent}</small>
      ${detail ? `<small class="damage-detail">${detail}</small>` : ""}</div>`;
  }).join("");
  const cause = d?.death;
  const finish = cause ? esc(hitInfo(cause).label) + " · " + hitDetails(cause) :
    result(r) === "win" ? `击败第 ${STANDARD_VICTORY_WAVE} 波首领` : "未记录";
  const tech = !d ? "未记录" : d.tech.pure ? "纯净模式" :
    d.tech.enabled.map(k => TECH_NODES[k].name).join("、") || "未启用机关";
  const hit = d?.highestHit;
  return `<div class="report">
    <div class="four">${metric("clock", "战斗时长", duration(r.t))}${metric("star", "角色等级", "Lv." + r.lv)}
      ${metric("skull", "击杀", number(r.k))}${metric("shield", d ? hpLossLabel(d.hpLoss) : "实际损血", d ? hitAmountText(d.hpLoss?.total ?? d.damageTaken) : "—")}</div>
    ${d?.hpLoss && d.hpLoss.fromWave > 1 ? notice(`整局承伤（旧）${hitAmountText(d.damageTaken)}，此前未记录实际损血。`) : ""}
    ${d ? "" : notice("旧版只显示已保存的数据，未记录的项目用「—」表示。")}
    ${section("chart", "伤害来源", `<span class="amount">${stats.label} <b>${reportValue(stats.total)}</b></span>`)}
    <div class="damage-detail">${stats.detail}</div>
    <div class="damage-list">${lines || "<p>未记录到伤害</p>"}</div>
    <div class="pairs">
      ${row("精英 / 首领击杀", (r.eliteKills ?? "—") + " / " + (r.bossKills ?? "—"))}
      ${row("最高一击（最终修正前）", hit?.amount ? sourceName(hit.source) + " · " + formatHighestHit(hit.amount) : "—")}
      ${row("开局科技", tech)}${row(cause ? "致命一击" : "结局", finish, cause ? "fatal" : "")}
    </div>
    ${d?.endless ? notice(`第 ${STANDARD_VICTORY_WAVE} 波已经通关。无尽模式的结果并入同一局。`) : ""}
  </div>`;
}
