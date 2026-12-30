import { pickText } from "../../i18n";
import { IS_DEMO, isWeaponAvailable, isAchievementAvailable } from "../../config/edition";
import { isEn } from "../../i18n";
import type { GameCore } from "../../game/core/GameCore";
import { DIFFICULTY_TIERS, FATE_TAX_REWARD_BONUS, STANDARD_VICTORY_WAVE, difficultyPercent } from "../../game/data/difficulty";
import { ACHIEVEMENTS } from "../../game/meta/achievements";
import { HISTORY_LIMIT, isRecordWeapon, type CareerTotals } from "../../game/meta/career";
import type { RunRecordWeapon, StorageService } from "../../services/StorageService";
import { element, trapTabFocus } from "../dom";
import { hide, show } from "../uiShared";
import { AwardsView } from "./awards";
import { badge, overview, weaponPage } from "./badges";
import { action, blank, button, help, icon, number, row, weapons } from "./elements";
import { HistoryView } from "./history";

const pages = () => [
  ["overview", pickText("生涯总览", "Career Overview"), "compass"], ["history", pickText("历次战绩", "Run History"), "scroll"],
  ["weapons", pickText("武器徽章", "Weapon Badges"), "shieldBadge"], ["achieve", pickText("成就", "Achievements"), "trophy"],
] as const;
type Page = ReturnType<typeof pages>[number][0];
type Snapshot = ReturnType<StorageService["syncCareer"]>;
const currentTab = "#career-tabs .active";

/** 每次打开或重试时读取同一份快照，翻页、回看与筛选都不写存档。 */
export class CareerUI {
  private snapshot: Snapshot = null;
  private page: Page = "overview";
  private history = new HistoryView();
  private awards = new AwardsView();
  private weapon: RunRecordWeapon = weapons[0];
  private readonly resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(() => this.revealSelection());

  constructor(
    private readonly core: GameCore,
    private readonly showMenu: () => void,
    private readonly syncPreviews: () => void,
  ) {}

  get isOpen(): boolean { return !element("ov-career").classList.contains("hidden"); }
  private get dialog(): HTMLDialogElement { return element("career-info") as HTMLDialogElement; }

  bind(): void {
    element("btn-career").onclick = () => {
      if (this.core.state !== "start") return;
      this.history = new HistoryView();
      this.awards = new AwardsView();
      this.page = "overview";
      this.read();
      this.weapon = this.snapshot?.records.find(r => r.weapon && isWeaponAvailable(r.weapon))?.weapon ?? weapons[0];
      hide("ov-start");
      show("ov-career");
      this.render();
      this.resize?.observe(element("career-content"));
    };
    const root = element("ov-career");
    root.onclick = event => {
      if (!(event.target instanceof Element)) return;
      const control = event.target.closest<HTMLButtonElement>("button[data-do]");
      if (control) this.activate(control.dataset.do!, control.dataset.v ?? "");
      else if (event.target === this.dialog) {
        const rect = this.dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right ||
            event.clientY < rect.top || event.clientY > rect.bottom) this.dialog.close();
      }
    };
    root.onchange = event => {
      if (!(event.target instanceof HTMLSelectElement)) return;
      const { id, value } = event.target;
      if (id === "career-awards") {
        this.awards.filter = value;
        this.awards.selected = "";
      } else {
        if (id === "career-weapon") this.history.filter = value;
        else if (id === "career-outcome") this.history.outcome = value;
        else return;
        this.history.select(-1);
      }
      this.render("#" + id);
    };
  }

  private read(): void {
    const data = this.core.storage.syncCareer();
    this.snapshot = data && { ...data, records: [...data.records].reverse() };
  }

  dispose(): void {
    this.hide();
    element("btn-career").onclick = null;
    element("ov-career").onclick = null;
    element("ov-career").onchange = null;
  }

  hide(): void {
    this.resize?.disconnect();
    if (this.dialog.open) this.dialog.close();
    hide("ov-career");
    element("career-content").replaceChildren();
    this.snapshot = null;
  }

  back(): void {
    if (this.dialog.open) this.dialog.close();
    else if (this.page !== "overview") this.go("overview");
    else this.close();
  }

  private close(): void {
    this.hide();
    this.showMenu();
    element("btn-career").focus({ preventScroll: true });
  }

  private go(page: Page, focus = currentTab): void {
    this.page = page;
    this.render(focus);
  }

  private activate(act: string, value: string): void {
    const target = `[data-do="${act}"][data-v="${CSS.escape(value)}"]`;
    switch (act) {
      case "go": {
        const page = pages().find(([id]) => id === value);
        if (page) this.go(page[0]);
        break;
      }
      case "back": this.back(); break;
      case "close": this.close(); break;
      case "dismiss": this.dialog.close(); break;
      case "retry": {
        this.read();
        this.render(this.snapshot && !this.snapshot.achievements.error ? currentTab : target);
        break;
      }
      case "help": this.explain(value); break;
      case "weapon":
        if (isRecordWeapon(value) && isWeaponAvailable(value)) {
          this.weapon = value;
          this.go("weapons", target);
        }
        break;
      case "last": case "find": case "reset":
        this.history = new HistoryView();
        if (act === "find") this.history.filter = value;
        if (act === "last" && this.snapshot?.records[0]?.details) this.history.setDetail("talents");
        this.go("history", ".run.current");
        break;
      case "record":
        this.history.select(Number(value));
        this.render(target, [".entries"]);
        break;
      case "detail":
        this.history.setDetail(value);
        this.render(".subtabs .current", [".entries"]);
        break;
      case "mode":
        this.history.ordered = !this.history.ordered;
        this.render(target, [".entries"]);
        break;
      case "expand":
        this.history.expanded = this.history.expanded === value ? "" : value;
        this.render(target, [".entries", ".paper"]);
        break;
      case "award":
        this.awards.selected = value;
        this.render(target, [".award-list"]);
        break;
      case "category":
        this.awards.group = value;
        this.awards.selected = "";
        this.render(target);
        break;
      case "reset-awards":
        this.awards = new AwardsView();
        this.render(".subtabs .current");
        break;
    }
  }

  /** 键盘统一由 GameScene 路由，保留原生下拉框、按钮激活和卷动区操作。 */
  handleKey(event: KeyboardEvent): boolean {
    if (!this.isOpen) return false;
    if (this.dialog.open) {
      if (event.key === "Tab") trapTabFocus(event, this.dialog);
      return event.key === "Tab" || event.key.startsWith("Arrow");
    }
    if (!(event.target instanceof Element) || !event.key.startsWith("Arrow")) return false;
    if (event.target instanceof HTMLSelectElement) return true;
    const horizontal = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const vertical = event.key === "ArrowDown" ? 1 : -1;
    const group = event.target.closest(horizontal ? ".subtabs,.lineup,.award-list" : ".entries,.award-list");
    if (horizontal && !group) {
      event.preventDefault();
      const index = pages().findIndex(([id]) => id === this.page);
      this.go(pages()[(index + horizontal + pages().length) % pages().length][0]);
    } else if (group) {
      event.preventDefault();
      const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
      const index = buttons.findIndex(b => b === document.activeElement);
      if (!buttons.length) return true;
      const cols = group.matches(".award-list") ? getComputedStyle(group).gridTemplateColumns.split(" ").length : 1;
      const next = horizontal ? (index + horizontal + buttons.length) % buttons.length : index + vertical * cols;
      buttons[index < 0 ? 0 : next]?.click();
    }
    return true;
  }

  private content(): string {
    if (!this.snapshot) return blank("warning", pickText("无法读取战绩", "Cannot load records"),
      pickText("存储暂不可用，或战绩损坏、版本不兼容。原数据已保留。", "Storage unavailable or incompatible. Records kept."), action("retry", "", pickText("重新读取", "Reload")));
    const { totals, records, achievements } = this.snapshot;
    switch (this.page) {
      case "overview": return overview(totals, records[0], ACHIEVEMENTS.filter(a => isAchievementAvailable(a.id) && achievements.unlocked.has(a.id)).length);
      case "history": return this.history.render(records);
      case "weapons": return weaponPage(totals, records, this.weapon);
      case "achieve": return this.awards.render(totals, achievements);
    }
  }

  private footer(): string {
    if (!this.snapshot) return `<span>${pickText("读取失败时保留原档。", "Original save kept on read failure.")}</span>`;
    const { totals, records, achievements } = this.snapshot;
    if (achievements.error && (this.page === "overview" || this.page === "achieve"))
      return `<span class="warn">${icon("warning", 18)} ${pickText("成就未能同步，仅显示可核实的进度。", "Sync failed. Showing verified progress.")}</span>${action("retry", "", pickText("重试", "Retry"), "line")}`;
    switch (this.page) {
      case "overview": {
        const missing = totals.runs - totals.knownResults;
        const note = missing ? pickText(`含 ${number(missing)} 局胜负未记录的旧战绩。`, `${number(missing)} unknown results.`) : pickText("每局结算后记录，无尽与通关合计一局。", "Endless and the clear count as one run.");
        return `<span>${icon("info", 16)} ${note}</span>${action("go", "history", pickText("查看战绩", "History"), "line")}`;
      }
      case "history": return `<span>${icon("scroll", 16)} ${pickText("生涯", "Runs")} ${number(totals.runs)} · ${pickText("可回看", "Reports")} ${records.length}</span>` +
        help("scope", pickText("旧档如何显示", "Legacy Runs"));
      case "weapons": return `<span>${icon("dice", 18)} ${IS_DEMO ? pickText("徽章不增加属性。", "Badges grant no stats.") : pickText("命运税另记最高通关阶层，徽章不增加属性。", "Fate Tax clears are separate. Badges grant no stats.")}</span>` +
        action("go", "overview", pickText("回到总览", "Overview"), "line");
      case "achieve": return `<span>${icon("medal", 18)} ${pickText("结算时解锁，进度保存在本机。", "Unlocked after runs and saved locally.")}</span>${help("awards", pickText("解锁说明", "How to Unlock"))}`;
    }
  }

  private render(focus = currentTab, keep: string[] = []): void {
    const root = element("ov-career");
    const content = element("career-content");
    const positions = keep.map(selector => [selector, content.querySelector(selector)?.scrollTop ?? 0] as const);
    element("career-tabs").innerHTML = pages().map(([id, name, art]) =>
      button("go", id, icon(art, 21) + name, id === this.page ? "active" : "", id === this.page ? 'aria-current="page"' : "")).join("");
    root.querySelector(".back")?.setAttribute("aria-label", this.page === "overview" ? pickText("返回主菜单", "Main Menu") : pickText("返回生涯总览", "Back to Overview"));
    content.innerHTML = this.content();
    element("career-foot").innerHTML = this.footer();
    this.syncPreviews();
    if (!keep.length) content.scrollTop = 0;
    for (const [selector, y] of positions) {
      const list = content.querySelector(selector);
      if (list) list.scrollTop = y;
    }
    if (!keep.length) this.revealSelection();
    const dest = root.querySelector<HTMLElement>(focus) ?? content;
    dest.focus({ preventScroll: true });
    (dest.closest(".pick.is-open") ?? dest).scrollIntoView({ block: "nearest", inline: "nearest" });
    element("career-status").textContent = content.querySelector(".blank h2,.rec-title,.achievement-card h2,.spot h2")?.textContent
      ?? element("career-tabs").querySelector(".active")?.textContent ?? "";
  }

  // 缩放舞台会改变成就列表的列数。只定位列表自身，避免外层舞台或右侧详情跳动。
  private revealSelection(): void {
    const current = element("career-content").querySelector<HTMLElement>(".run.current,.award.current");
    const list = current?.parentElement;
    if (!current || !list) return;
    const r = current.getBoundingClientRect(), b = list.getBoundingClientRect();
    if (r.top < b.top) list.scrollTop += r.top - b.top;
    else if (r.bottom > b.bottom) list.scrollTop += r.bottom - b.bottom;
  }

  onLocaleChanged(): void {
    if (!this.isOpen) return;
    this.render();
    if (this.dialog.open) this.explain(this.dialog.dataset.topic ?? "scope");
  }

  private explain(key: string): void {
    this.dialog.dataset.topic = key;
    if (!this.snapshot) return;
    const { totals, records } = this.snapshot;
    const [title, details] = explanation(key, totals, records.length);
    this.dialog.innerHTML = `<div class="modal-bar"><h2 id="career-info-title">${title}</h2>
        ${button("dismiss", "", icon("close", 19), "close", `aria-label="${pickText("关闭", "Off")}"`)}</div>
      <div class="modal-content scroll" tabindex="0"><div class="facts">${details}</div></div>`;
    if (!this.dialog.open) this.dialog.showModal();
  }
}

function explanation(key: string, t: CareerTotals, recent: number): [string, string] {
  if (isEn()) {
    if (key === "badges") return ["Clear Badges", "Beat the Wave 30 boss to earn a badge. T0 counts. Each weapon keeps its best tier." + (IS_DEMO ? "" : " Fate Tax clears also have a separate badge.")];
    if (key === "awards") return ["Achievements", "Only real runs count. Achievements are saved locally at settlement and grant no stat bonuses."];
    return ["Career Stats", `Results are known for ${t.knownResults} of ${t.runs} runs. The last ${recent} reports are available. Endless updates the same run. Reaching Wave 30 alone does not count as a clear.`];
  }
  if (IS_DEMO && key === "badges") return ["通关徽章", "击败第 30 波首领获得通关徽章，每把武器保留最高通关阶层。"];
  if (key === "badges") return ["通关徽章", `
    <p>每把武器有两枚独立徽章。最高通关包含全部已记录的通关局，骰子徽章只看开启命运税并通关的局。</p>
    <p>T0 标准也算通关。旧档缺少难度时保留通关次数。低难度胜利不会覆盖更高阶层。</p>
    <div class="all-tier">${DIFFICULTY_TIERS.map(tier => badge(tier.tier)).join("")}</div>
    <p>命运税是开局可选挑战。选取部分高品质属性会强化敌人，结算残片增加 ${difficultyPercent(FATE_TAX_REWARD_BONUS)}。</p>`];
  if (key === "awards") return [pickText("解锁说明", "How to Unlock"), `
    <p>共 ${ACHIEVEMENTS.filter(a => isAchievementAvailable(a.id)).length} 项，分为远征、战斗、武器和挑战。只统计正式冒险，练习不会解锁成就。</p>
    <p>新成就在结算时合并提示。旧战绩能确认的成就会自动补登，不重复弹出提示。</p>
    <p>成就保存在本机，暂未接入 Steam。成就不增加战斗属性。</p>`];
  return ["战绩如何统计", `
    ${row("生涯战绩", number(t.runs) + " 局")}${row("可回看", recent + " 局")}
    ${row("胜负已记录", number(t.knownResults) + " 局")}${row("胜负未记录", number(t.runs - t.knownResults) + " 局")}
    <p>战绩按首次登记排序。第 ${STANDARD_VICTORY_WAVE} 波通关后继续无尽，结果更新在同一局，保留通关和首次登记时间。</p>
    <p>旧档缺失的胜负、难度、武器或构筑不会推算。只到达第 ${STANDARD_VICTORY_WAVE} 波不能算作通关。</p>
    <p>总览保留累计，战报只保留最近 ${HISTORY_LIMIT} 局。旧版已移除的记录无法补回。最近一局配图为章节插画。</p>`];
}
