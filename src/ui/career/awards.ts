import { IS_DEMO, isAchievementAvailable } from "../../config/edition";
import { isEn, t, pickText } from "../../i18n";
import { achievementName, achievementCondition, achievementHint, achievementGroupName } from "../../i18n/gameText";
import { ACHIEVEMENTS, ACHIEVEMENT_GROUPS, type Achievement } from "../../game/meta/achievements";
import type { CareerTotals } from "../../game/meta/career";
import type { AchievementProgress } from "../../services/AchievementStore";
import { displayProgress } from "../uiShared";
import { achievementIcon } from "./achievementArt";
import { action, bar, blank, button, icon, number, pressed, select } from "./elements";

function progressText(goal: Achievement, current: number, brief = false): string {
  const { target, unit } = goal;
  if (unit === "tier") return (current ? "T" + (current - 1) : "—") + " / T" + (target - 1);
  if (brief && target >= 50000) return Math.floor(100 * current / target) + "%";
  const value = displayProgress(current, target).toLocaleString("en-US");
  return value + " / " + number(target) + " " + (isEn() ? "" : unit);
}

function achievementCard(goal: Achievement, current: number, unlocked: boolean): string {
  const condition = achievementCondition(goal);
  return `<div class="achievement-card" tabindex="0" role="region" aria-label="${pickText("成就详情", "Achievement details")}">
    <span class="overline">${achievementGroupName(goal.group)} · ${unlocked ? pickText("已获得", "Earned") : pickText("未获得", "Unearned")}</span>
    <div class="large-crest ${unlocked ? "earned" : ""}">${icon(achievementIcon(goal), 64)}</div>
    <h2>${achievementName(goal)}</h2><p>${condition}</p>
    <div class="goal">${bar(current, goal.target)}<b>${progressText(goal, current)}</b></div>
    ${goal.hint ? `<small>${achievementHint(goal)}</small>` : ""}
  </div>`;
}

export class AwardsView {
  group = "all";
  filter = "all";
  selected = "";

  render(totals: CareerTotals, { unlocked }: AchievementProgress): string {
    const available = ACHIEVEMENTS.filter(goal => isAchievementAvailable(goal.id));
    const list = available.filter(goal =>
      (this.group === "all" || this.group === goal.group) &&
      (this.filter === "all" || unlocked.has(goal.id) === (this.filter === "done")));
    const active = list.find(goal => goal.id === this.selected) ?? list[0];
    this.selected = active?.id ?? "";
    const filters = Object.entries({ all: pickText("全部", "All"), ...ACHIEVEMENT_GROUPS }).map(([id, name]) =>
      button("category", id, id === "all" ? name : achievementGroupName(id as Achievement["group"]), this.group === id ? "current" : "", pressed(this.group === id))).join("");
    const entries = list.map(goal => {
      const done = unlocked.has(goal.id);
      const progress = done ? pickText("已获得", "Earned") : progressText(goal, goal.measure(totals), true);
      return button("award", goal.id,
        `<span class="crest">${icon(achievementIcon(goal), 30)}</span>
          <span><b>${achievementName(goal)}</b><small>${progress}</small></span>${done ? icon("check", 16) : ""}`,
        "award " + (done ? "done" : "locked") + (active === goal ? " current" : ""),
        `${pressed(active === goal)} tabindex="${active === goal ? 0 : -1}"`);
    }).join("");
    // 已获得的徽记由独立档保留。低于门槛的新统计不应把它变回未解锁。
    const card = active ? achievementCard(active,
      unlocked.has(active.id) ? active.target : active.measure(totals), unlocked.has(active.id)) :
      blank("search", pickText("没有符合条件的成就", "No matching achievements"), pickText("可切换分类，或显示全部成就。", "Change category or show all achievements."), action("reset-awards", "", pickText("显示全部", "Show All")));
    return `<div class="achieve">
      <div class="achieve-head"><h2>${icon("trophy", 26)} ${pickText("已获得", "Earned")} <strong>${available.filter(goal => unlocked.has(goal.id)).length} / ${available.length}</strong></h2>
        <nav class="subtabs" aria-label="${pickText("成就类别", "Categories")}">${filters}</nav>
        ${select("awards", pickText("筛选成就", "Filter achievements"), [["all", pickText("全部进度", "All Progress")], ["done", pickText("已获得", "Earned")], ["todo", pickText("未获得", "Unearned")]], this.filter)}</div>
      <div class="achieve-main">
        <div class="award-list scroll" role="region" aria-label="${pickText("成就列表", "Achievements")}">${entries || `<div class="nada">${pickText("本分类下没有匹配项。", "No matches.")}</div>`}
          ${IS_DEMO ? `<section class="locked-awards"><h3>${icon("lock")} ${t("career.lockedSection")}</h3>${ACHIEVEMENTS.filter(goal => !isAchievementAvailable(goal.id)).map(goal => `<p><b>${achievementName(goal)}</b> · ${achievementCondition(goal)}</p>`).join("")}</section>` : ""}</div>
        ${card}
      </div></div>`;
  }
}
