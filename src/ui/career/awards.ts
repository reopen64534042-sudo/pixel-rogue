import { ACHIEVEMENTS, ACHIEVEMENT_GROUPS, type Achievement } from "../../game/meta/achievements";
import type { CareerTotals } from "../../game/meta/career";
import type { AchievementProgress } from "../../services/AchievementStore";
import { displayProgress } from "../uiShared";
import { achievementIcon } from "./achievementArt";
import { action, bar, blank, button, icon, number, pressed, select, weaponName } from "./elements";

function progressText(goal: Achievement, current: number, brief = false): string {
  const { target, unit } = goal;
  if (unit === "tier") return (current ? "T" + (current - 1) : "—") + " / T" + (target - 1);
  if (brief && target >= 50000) return Math.floor(100 * current / target) + "%";
  const value = displayProgress(current, target).toLocaleString("en-US");
  return value + " / " + number(target) + " " + unit;
}

function achievementCard(goal: Achievement, current: number, unlocked: boolean): string {
  const condition = "weapon" in goal ? "使用" + weaponName(goal.weapon) + "通关一次。" : goal.condition;
  return `<div class="achievement-card" tabindex="0" role="region" aria-label="成就详情">
    <span class="overline">${ACHIEVEMENT_GROUPS[goal.group]} · ${unlocked ? "已获得" : "未获得"}</span>
    <div class="large-crest ${unlocked ? "earned" : ""}">${icon(achievementIcon(goal), 64)}</div>
    <h2>${goal.name}</h2><p>${condition}</p>
    <div class="goal">${bar(current, goal.target)}<b>${progressText(goal, current)}</b></div>
    ${goal.hint ? `<small>${goal.hint}</small>` : ""}
  </div>`;
}

export class AwardsView {
  group = "all";
  filter = "all";
  selected = "";

  render(totals: CareerTotals, { unlocked }: AchievementProgress): string {
    const list = ACHIEVEMENTS.filter(goal =>
      (this.group === "all" || this.group === goal.group) &&
      (this.filter === "all" || unlocked.has(goal.id) === (this.filter === "done")));
    const active = list.find(goal => goal.id === this.selected) ?? list[0];
    this.selected = active?.id ?? "";
    const filters = Object.entries({ all: "全部", ...ACHIEVEMENT_GROUPS }).map(([id, name]) =>
      button("category", id, name, this.group === id ? "current" : "", pressed(this.group === id))).join("");
    const entries = list.map(goal => {
      const done = unlocked.has(goal.id);
      const progress = done ? "已获得" : progressText(goal, goal.measure(totals), true);
      return button("award", goal.id,
        `<span class="crest">${icon(achievementIcon(goal), 30)}</span>
          <span><b>${goal.name}</b><small>${progress}</small></span>${done ? icon("check", 16) : ""}`,
        "award " + (done ? "done" : "locked") + (active === goal ? " current" : ""),
        `${pressed(active === goal)} tabindex="${active === goal ? 0 : -1}"`);
    }).join("");
    // 已获得的徽记由独立档保留。低于门槛的新统计不应把它变回未解锁。
    const card = active ? achievementCard(active,
      unlocked.has(active.id) ? active.target : active.measure(totals), unlocked.has(active.id)) :
      blank("search", "没有符合条件的成就", "可切换分类，或显示全部成就。", action("reset-awards", "", "显示全部"));
    return `<div class="achieve">
      <div class="achieve-head"><h2>${icon("trophy", 26)} 已获得 <strong>${unlocked.size} / ${ACHIEVEMENTS.length}</strong></h2>
        <nav class="subtabs" aria-label="成就类别">${filters}</nav>
        ${select("awards", "筛选成就", [["all", "全部进度"], ["done", "已获得"], ["todo", "未获得"]], this.filter)}</div>
      <div class="achieve-main">
        <div class="award-list scroll" role="region" aria-label="成就列表">${entries || '<div class="nada">本分类下没有匹配项。</div>'}</div>
        ${card}
      </div></div>`;
  }
}
