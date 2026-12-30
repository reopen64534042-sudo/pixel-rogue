// 纵向长列表可能与固定页头、页脚在屏幕坐标上重叠。先在列表里找相邻条目，到边缘才跨区。
const SETTINGS = ".settings-menu,.input-controls,.audio-controls,.display-controls,#keybind-list";
export const LISTS = SETTINGS + ",.settings-actions,#codex-grid,#tech-branches,.entries,.award-list," +
  ".paper,.lineup,.weapon-data,.subtabs,.filters,#stat-grid,#stat-weapon,#talent-list,#talent-detail-slot";

const PREVIEW = "#codex-grid .cx-cell,#tech-branches [role=tab],.entries .run,.award-list .award,.selector .unit";

/** 只对浏览条目触发原本的详情选择。总览的武器按钮会跳页，必须显式确认。 */
export function previewSelection(node: HTMLElement): boolean {
  if (node.matches(":disabled,.is-demo-locked") || !node.matches(PREVIEW) || node.matches('[aria-pressed="true"],[aria-selected="true"]')) return false;
  node.click();
  return true;
}

/** 屏幕坐标无法区分的分栏入口和返回路径。其余控件交给通用方向导航。 */
export function listLink(root: HTMLElement, current: HTMLElement, dx: number, dy: number) {
  const get = (selector: string) => root.querySelector<HTMLElement>(selector);
  // 下到固定底栏优先选返回，需要横向移动才能还原设置。
  if (dy > 0 && current.closest(SETTINGS)) return get(".settings-actions button:last-child");
  if (dy < 0 && current.closest(".settings-actions")) {
    const items = get(SETTINGS)?.querySelectorAll<HTMLElement>("button:enabled:not(.hidden,.is-demo-locked),input:enabled:not(.is-demo-locked)");
    return items?.item(items.length - 1);
  }
  switch (root.id) {
    case "ov-stats": {
      // 详情与属性在桌面并排，短屏共用卷轴。两种布局都能从明细直接向右读武器。
      const weapon = get("#stat-weapon");
      const pinned = get("#talent-list .is-active") ?? get("#talent-list .talent-badge");
      const close = get("#btn-statclose");
      if (current.matches(".stats-container") && dx > 0) return weapon;
      if (current.closest("#stat-grid")) {
        if (dx > 0) return weapon;
        if (dy > 0) return get(".stats-container")?.tabIndex === 0 ? weapon : close;
      }
      if (current.closest(".stats-col-right")) {
        if (dx < 0) return get("#stat-grid");
        if (current.closest("#stat-weapon")) {
          if (dy < 0) return current === weapon ? get("#stat-grid") : weapon;
          if (dy > 0) return pinned ?? close;
        }
        if (current.closest("#talent-list")) {
          if (dy < 0) return weapon;
          if (dy > 0) return get("#talent-detail-slot:not([hidden])") ?? close;
        }
        if (current.closest("#talent-detail-slot")) {
          if (dy < 0) return pinned ?? weapon;
          if (dy > 0) return close;
        }
      }
      if (current === close && dy < 0) return pinned ?? weapon;
      break;
    }
    case "ov-tech-tree":
      if (current.id === "btn-tech-back" && dy > 0)
        return get("#btn-tech-pure:enabled, #tech-issue:not([hidden]) button");
      if (current.id === "btn-tech-pure" && dy > 0)
        return get("#tech-issue:not([hidden]) button") ?? get('#tech-branches [aria-selected="true"]');
      if (current.id === "btn-tech-reload" && dy > 0)
        return get('#tech-branches [aria-selected="true"]');
      if (current.closest("#tech-branches") && dy < 0)
        return get("#tech-issue:not([hidden]) button") ?? get("#btn-tech-pure:enabled");
      if (current.closest("#tech-branches") && dx > 0)
        return get("#tech-feature:not([hidden]) button:enabled:not([hidden])");
      if (current.closest("#tech-detail") && dx < 0) return get('#tech-branches [aria-selected="true"]');
      break;
    case "ov-codex":
      if (dy > 0 && current.closest("#codex-tabs")) return get("#codex-grid .selected") ?? get("#codex-grid .cx-cell");
      if (dy < 0 && current.closest("#codex-grid")) return get('#codex-tabs [aria-pressed="true"]');
      break;
    case "ov-career": {
      const tab = "#career-tabs .active";
      if (current.closest("#career-head") && dy > 0) {
        return get("#career-weapon,.selector .current,.achieve-head .current,[data-do=last]");
      }
      if (current.closest(".entries")) {
        if (dx > 0) return get(".recap .subtabs .current");
        if (dy < 0) return get("#career-weapon");
        if (dy > 0) return get("#career-foot button");
      }
      if (current.closest(".recap .subtabs")) {
        if (dx < 0) return get(".entries .current");
        if (dy > 0) return get(".paper button") ?? get(".paper");
      }
      if (current.closest(".paper")) {
        if (dx < 0) return get(".entries .current");
        if (dy < 0) return get(".recap .subtabs .current");
        if (dy > 0) return get("#career-foot button");
      }
      if (current.closest("#career-foot")) {
        if (dx < 0) return get(".entries .current,.award-list .current");
        if (dy < 0) return get(".entries .current,.award-list .current") ?? get("[data-do=reset],[data-do=reset-awards]");
      }
      if (current.closest(".filters") && dy > 0) return get(".entries .current") ?? get("[data-do=reset]");
      if (current.closest(".selector") && dy > 0) return get(".weapon-data button");
      if (current.closest(".weapon-data")) {
        if (dy < 0) return get(".selector .current");
        if (dy > 0) return get("#career-foot button");
      }
      if (current.closest(".achieve-head") && dy > 0) return get(".award-list .current") ?? get("[data-do=reset-awards]");
      if (current.closest(".award-list")) {
        if (dy < 0) return get(".achieve-head .current");
        if (dy > 0) return get("#career-foot button");
        if (dx > 0) return get(".achievement-card");
      }
      if (current.matches(".achievement-card") && dx < 0) return get(".award-list .current");
      if (current.closest(".filters,.selector,.achieve-head") && dy < 0) return get(tab);
      break;
    }
  }
  return null;
}

/** 下拉框不能由轮询事件唤起系统弹窗。临时选择只有显式确认才派发 change。 */
export class ControllerSelect {
  private target?: HTMLSelectElement;
  private original = 0;

  get active() { return !!this.target; }

  toggle(node: HTMLSelectElement) {
    if (this.target === node) {
      this.finish(true);
      return;
    }
    this.finish();
    this.target = node;
    this.original = node.selectedIndex;
    node.dataset.editing = "true";
  }

  move(step: number) {
    const select = this.target;
    if (!select || !step) return;
    for (let i = select.selectedIndex + step; i >= 0 && i < select.options.length; i += step) {
      const option = select.options[i];
      if (option.matches(":disabled,[hidden]")) continue;
      select.selectedIndex = i;
      return;
    }
  }

  finish(commit = false): boolean {
    const node = this.target;
    if (!node) return false;
    this.target = undefined;
    delete node.dataset.editing;
    if (!commit) node.selectedIndex = this.original;
    else if (node.selectedIndex !== this.original) node.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
}
