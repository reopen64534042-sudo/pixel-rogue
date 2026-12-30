import { pickText } from "../i18n";
import { applyDomTranslations, gameTitle, subscribeLocale, t } from "../i18n";
import { IS_DEMO } from "../config/edition";
import { nextEmblem } from "../game/core/ProgressionSystem";
import type { GameCore } from "../game/core/GameCore";
import { ARENA_OBJECTS } from "../game/data/arenaObjects";
import { isBossWave } from "../game/data/boss";
import { CURRENT_VERSION } from "../game/data/changelog";
import { fmtTime } from "../game/data/constants";
import { SHADOW_PRACTICE_ENABLED } from "../game/data/katanaRework";
import { keyForEvent, keyLabel, loadKeyBindings } from "../game/data/keybindings";
import { PAD, type PadFrame } from "../input/GamepadSource";
import { currentInput, keycap } from "./inputHints";
import { ControlPrompts } from "./ControlPrompts";
import { isPad } from "../input/controls";
import { getDisplayPreferences } from "../services/DisplaySettings";
import { CodexUI } from "./CodexUI";
import { ControllerNavigation, handleChoiceKey } from "./ControllerNavigation";
import { element, trapTabFocus } from "./dom";
import { GameOverUI } from "./GameOverUI";
import { ICON_IDS, renderIcon, type IconId } from "./icons";
import { RestAndLevelUI } from "./RestAndLevelUI";
import { closeTalentPanelDetail } from "./talentRoutes";
import { SettingsUI } from "./SettingsUI";
import { StartMenuUI } from "./StartMenuUI";
import { StatsPanelUI } from "./StatsPanelUI";
import { techLoadoutLabel } from "./TechTreeUI";
import { hide, obeliskRewardLabel, show } from "./uiShared";

/** 低血量红边阈值：与 HUD 血条变红阈值一致（draw.ts 的 <0.45）。 */
const LOW_HP_RATIO = 0.45;
const ICON_ID_SET: ReadonlySet<string> = new Set(ICON_IDS);
/** 全屏模态覆盖层：任一打开时临时隐匿底层非暂停浮层，根治文字透出串扰。 */
const MODAL_OVERLAY_IDS = [
  "ov-start",
  "ov-stats",
  "ov-pause",
  "ov-settings",
  "ov-audio",
  "ov-display",
  "ov-keybinds",
  "ov-input",
  "ov-codex",
  "ov-changelog",
  "ov-tech-tree",
  "ov-career",
  "ov-over",
  "ov-prof-pick",
  "ov-tutorial-pick",
  "ov-shooter-weapon",
  "ov-mage-weapon",
  "ov-warrior-style",
  "ov-orient",
] as const;

const COUNTDOWN_BLOCKED_IDS = ["bp-level", "bp-attr", "bp-rest", "tutorial-hud", "btn-dash"] as const;

/** 拾取前只说明当前还能增加多少次，普通徽记也可能先用掉这份额度。 */
function obeliskPauseDetail(core: GameCore): string {
  const spec = ARENA_OBJECTS.obelisk;
  if (core.obeliskReward) return ` · 本波已激活\n已领取 · ${obeliskRewardLabel(core.obeliskReward)}`;
  const obelisk = core.arena.objects.find(object => object.kind === "obelisk" && object.activatedAt === null);
  let detail: string;
  if (core.boxes.some(box => box.source === "obelisk")) {
    detail = "已激活\n徽记待拾取，清场自动回收";
  } else if (obelisk) {
    const percent = Math.floor(obelisk.progress * 100 + 1e-8);
    const seconds = Math.ceil((1 - obelisk.progress) * spec.holdSeconds * 10 - 1e-8) / 10;
    detail = `蓄能 ${percent}%\n圈内还需 ${seconds} 秒，离圈每秒回退 ${spec.decayPerSecond} 秒`;
  } else if (core.wavePhase === "fight" && core.runTech.enabled.includes(spec.node)) {
    const when = isBossWave(core.waveN) ? "首领半血" : "半数敌人登场";
    detail = `${when}时出现\n在圈内累计停留 ${spec.holdSeconds} 秒激活，离圈缓慢回退`;
  } else return "";

  const reward = obeliskRewardLabel(nextEmblem(core));
  return ` · ${detail}\n成长徽记 · ${reward}`;
}

export class GameUI {
  /** 图鉴面板：开始界面与暂停界面共用同一实例（Issue #78） */
  readonly codex: CodexUI;
  private readonly startMenu: StartMenuUI;
  private readonly restAndLevel: RestAndLevelUI;
  private readonly statsPanel: StatsPanelUI;
  private readonly gameOver: GameOverUI;
  private readonly settings: SettingsUI;
  private readonly navigation = new ControllerNavigation();
  private readonly prompts = new ControlPrompts();
  private topOverlay: HTMLElement | null = null;
  /** 重新开始的二次确认态（Issue #81） */
  private restartArmed = false;
  private restartTimer: number | undefined;
  /** v147：暂停恢复倒计时；倒计时期间 core 保持 pause，模拟继续冻结 */
  private resumeTimer: number | undefined;
  private resumeCount = 0;
  /** 低血量屏幕边缘提示层（index.html 的静态节点） */
  private lowHpEl: HTMLElement | null = null;
  /** 监听模态层 class 切换，统一维护 #stage.modal-open 状态。 */
  private modalObserver: MutationObserver | null = null;
  private statsOrigin: HTMLElement | null = null;
  private panelObserver: ResizeObserver | null = null;
  /** 开局和休整时面板上方的可见比例。只在尺寸变化时测量，不在帧循环中读取布局。 */
  freeStageRatio = 1;

  private readonly unsubscribeLocale: () => void;

  private onLocaleChanged(): void {
    applyDomTranslations();
    this.syncKeyLabels();
    if (this.core.state === "pause") this.renderPause();
    this.startMenu.onLocaleChanged();
    this.settings.onLocaleChanged();
    this.codex.onLocaleChanged();
    this.gameOver.onLocaleChanged();
    this.restAndLevel.onLocaleChanged();
    this.statsPanel.onLocaleChanged();
    this.prompts.invalidate();
  }

  constructor(public core: GameCore, clearInput: () => void) {
    applyDomTranslations();
    this.unsubscribeLocale = subscribeLocale(() => this.onLocaleChanged());
    this.codex = new CodexUI(core);
    this.settings = new SettingsUI(core, () => this.syncKeyLabels());
    this.startMenu = new StartMenuUI(core, () => this.settings.open(), () => this.returnToStart());
    this.restAndLevel = new RestAndLevelUI(core, () => this.hasOverlay());
    this.statsPanel = new StatsPanelUI(core);
    this.gameOver = new GameOverUI(core, () => this.returnToStart());

    core.keybinds = loadKeyBindings();
    core.view = {
      reset: () => {
        this.statsOrigin = null;
        clearInput();
        this.reset();
      },
      started: () => {
        this.settings.resetState();
        this.startMenu.hideStart();
        this.gameOver.hide();
        hide("ov-pause");
        this.statsPanel.hide();
        this.startMenu.hideOverlays();
        this.startMenu.resetState();
        this.clearResumeCountdown();
        // S2 修订（用户反馈）：开局送 1 次天赋 → 选完再进入战斗。
        // 面板由**UI 层**弹出而不是 GameCore.startGame：core 里开面板会走
        // rollPicks，消耗 Math.random 打乱确定性序列，所有基于种子随机的
        // 测试与 parity 都会错位。放在这里，单测（silentView）完全不受影响。
        // 注意调的是 **core 的逻辑方法**（会 rollPicks 并写 bpMode），
        // 不是 UI 自己的 openLevelPanel()（那个只负责把面板显示出来）。
        // 写成 this.openLevelPanel() 会静默无效：它只检查 bpMode 是否已是
        // "level"，而此刻还是 null，于是直接返回、面板永远不出现。
        if (this.core.pendingLevels > 0) this.core.openLevelPanel();
      },
      checkpointChanged: () => this.returnToStart(),
      resumed: () => {
        this.settings.resetState();
        this.startMenu.hideStart();
        this.gameOver.hide();
        hide("ov-pause");
        this.statsPanel.hide();
        this.startMenu.hideOverlays();
        this.startMenu.resetState();
        this.clearResumeCountdown();
        this.restAndLevel.hideAll();
        if (this.lowHpEl) this.lowHpEl.style.opacity = "0";
        this.syncModalState();
      },
      paused: (p) => {
        if (p) {
          clearInput();
          this.renderPause();
          show("ov-pause");
          this.statsOrigin?.focus({ preventScroll: true });
          this.statsOrigin = null;
        } else {
          if (this.core.wavePhase === "rest") this.restAndLevel.syncCheckpoint();
          // 防御：恢复游戏时若图鉴/设置仍开着，一并收起，避免盖住战斗画面
          this.codex.close();
          if (this.settings.isOpen) this.settings.close();
          hide("ov-pause");
        }
        this.syncModalState();
      },
      stats: (open) => {
        if (open) {
          clearInput();
          this.statsOrigin = this.core.statsFrom === "pause" ? element("btn-pause-stats")
            : document.activeElement instanceof HTMLElement
            ? document.activeElement : null;
          this.statsPanel.open();
        } else this.statsPanel.close();
        this.syncModalState();
        if (!open && this.core.statsFrom !== "pause") {
          // 等底部卡片重新可见后再回焦，保留短屏原有阅读位置。
          this.statsOrigin?.focus({ preventScroll: true });
          this.statsOrigin = null;
        }
      },
      level: () => this.openLevelPanel(),
      attr: () => this.openAttrPanel(),
      rest: () => this.showRestBar(),
      over: () => {
        this.clearResumeCountdown();
        this.restAndLevel.hideAll();
        this.gameOver.open();
        this.syncModalState();
      },
      endless: () => {
        this.clearResumeCountdown();
        this.gameOver.hide();
        this.syncModalState();
      },
    };

    this.statsPanel.bind();
    this.startMenu.bind();
    this.gameOver.bind();
    element("btn-resume").onclick = () => this.startResumeCountdown();
    element("btn-pause-codex").onclick = () => this.codex.open();
    // Issue #100：触屏没有 C 键，属性面板从暂停界面进入
    element("btn-pause-stats").onclick = () => this.core.openStatsFromPause();
    this.settings.bind();
    element("btn-restart").onblur = () => {
      if (this.restartArmed) this.disarmRestart();
    };
    element("btn-restart").onclick = () => {
      if (!this.restartArmed) {
        this.armRestart();
        return;
      }
      this.returnToStart();
    };
    element("btn-pause").onclick = () => {
      element("btn-pause").blur();
      if (this.cancelResumeCountdown()) return;
      this.core.togglePause();
    };
    this.restAndLevel.bind();
    this.hydrateIcons();
    this.observeModalOverlays();
    this.observeBottomPanels();
    // #182：按钮上的键位文案跟随已保存的键位，不再依赖 index.html 的硬编码
    this.syncKeyLabels();
    this.syncModalState();
    if (SHADOW_PRACTICE_ENABLED) {
      const lesson = new URLSearchParams(location.search).get("shadowPractice");
      if (lesson !== null)
        this.startMenu.openShadowPractice(lesson === "ink" || lesson === "return" ? "return"
          : lesson === "cross" || lesson === "sever" ? "sever"
          : lesson === "both" || lesson === "weave" || lesson === "swap" ? lesson : "core");
    }
  }

  private observeBottomPanels(): void {
    if (typeof ResizeObserver === "undefined") return;
    this.panelObserver?.disconnect();
    const stage = element("stage");
    const panels = ["bp-level", "bp-attr", "bp-rest"].map(element);
    this.panelObserver = new ResizeObserver(() => {
      const height = stage.clientHeight;
      const occupied = Math.max(...panels.map(panel => panel.offsetHeight));
      this.freeStageRatio = occupied && height ? Math.max(0, 1 - (occupied + 6) / height) : 1;
    });
    for (const el of [stage, ...panels]) this.panelObserver.observe(el);
  }

  /** 将 index.html 中静态 `[data-icon]` 占位符统一水合为 icons.ts 像素 SVG。 */
  private hydrateIcons(): void {
    const nodes = document.querySelectorAll<HTMLElement>("[data-icon]");
    for (const node of nodes) {
      if (node.dataset.iconHydrated === "1") continue;
      const id = node.dataset.icon as IconId | undefined;
      if (!id || !ICON_ID_SET.has(id)) continue;
      const rawSize = node.dataset.iconSize?.trim() || "1.1em";
      const size = /^\d+$/.test(rawSize) ? Number(rawSize) : rawSize;
      const cls = node.dataset.iconClass?.trim() || "";
      node.innerHTML = renderIcon(id, size, cls);
      node.dataset.iconHydrated = "1";
    }
  }

  private observeModalOverlays(): void {
    if (typeof MutationObserver === "undefined") return;
    this.modalObserver?.disconnect();
    const observer = new MutationObserver(() => this.syncModalState());
    for (const id of MODAL_OVERLAY_IDS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el, { attributes: true, attributeFilter: ["class"] });
    }
    this.modalObserver = observer;
  }

  /** 任一全屏模态层打开时为 #stage 加上 modal-open，隐匿底部非暂停面板防透字串扰。 */
  private syncModalState(): void {
    const stage = document.getElementById("stage");
    if (!stage) return;
    this.topOverlay = null;
    for (const id of MODAL_OVERLAY_IDS) {
      const el = document.getElementById(id);
      if (el && !el.classList.contains("hidden")) this.topOverlay = el;
    }
    element("hud-demo-badge").classList.toggle("hidden", !IS_DEMO || this.core.state !== "play" || !!this.topOverlay);
    stage.classList.toggle("modal-open", !!this.topOverlay);
  }

  /**
   * #182：把当前键位写回按钮文案。
   *
   * 此前 `index.html` 把 `(P)` / `(C)` 直接写在按钮里，设置里改键后永远不更新。
   * 固定键（R 重开、F/X 教程、M 静音、F2 开发者面板）不参与改键，保持原样。
   * 构造、切换输入设备、恢复默认或改键时同步。
   */
  syncKeyLabels(): void {
    const pad = isPad(currentInput());
    element("stage").classList.toggle("pad-mode", pad);
    for (const back of document.querySelectorAll<HTMLElement>("[data-back-key]"))
      back.innerHTML = keycap("Esc", PAD.back);
    this.settings.syncPadLabels();
    element("btn-pause").innerHTML =
      `${renderIcon("pause", "1.05em")} ${t("hud.pause")} ${keycap(keyLabel(this.core.keybinds.pause), PAD.menu)}`;
    this.statsPanel.syncKeyLabel();
    this.restAndLevel.syncKeyLabel();
  }

  canUseNextWaveShortcut(): boolean {
    return this.restAndLevel.canUseNextWaveShortcut();
  }

  nextWave(): boolean {
    return this.restAndLevel.nextWave();
  }

  reset(): void {
    this.settings.resetState();
    this.restAndLevel.hideAll();
    this.startMenu.hideOverlays();
    this.startMenu.resetState();
    if (this.lowHpEl) this.lowHpEl.style.opacity = "0";
    this.syncModalState();
  }

  /**
   * 低血量屏幕边缘提示（v77）。
   *
   * 仅战斗中显示；与 HUD 血条同阈值（<45%），越低越明显；不做循环闪烁
   * （表现层铁律：状态优先用颜色，不用动画抢注意力）。
   */
  syncLowHp(): void {
    const overlay =
      this.lowHpEl ??
      (this.lowHpEl = document.getElementById("low-hp-vignette"));
    if (!overlay) return;
    if (!getDisplayPreferences().lowHpVignette) {
      if (overlay.style.opacity !== "0") overlay.style.opacity = "0";
      return;
    }
    const p = this.core.player;
    const ratio = p.maxhp > 0 ? p.hp / p.maxhp : 0;
    const active =
      this.core.state === "play" && ratio > 0 && ratio < LOW_HP_RATIO;
    const opacity = active
      ? Math.min(0.95, 0.34 + (LOW_HP_RATIO - ratio) * 3.0)
      : 0;
    const next = opacity.toFixed(3);
    if (overlay.style.opacity !== next) overlay.style.opacity = next;
  }

  choose(index: number): void {
    this.restAndLevel.choose(index);
  }

  dispose(): void {
    this.unsubscribeLocale();
    this.modalObserver?.disconnect();
    this.modalObserver = null;
    this.panelObserver?.disconnect();
    this.panelObserver = null;
    this.navigation.reset();
    this.prompts.dispose();
    element("btn-restart").onblur = null;
    this.disarmRestart();
    this.startMenu.dispose();
    this.gameOver.hide();
    this.settings.dispose();
    this.clearResumeCountdown();
    this.core.view = {
      reset() {},
      started() {},
      paused() {},
      stats() {},
      level() {},
      attr() {},
      rest() {},
      over() {},
    };
    for (const node of document.querySelectorAll<HTMLElement>(
      "#stage button, #bp-cards .card, #attr-cards .card, #talent-list",
    )) {
      node.onclick = null;
      node.onmouseover = null;
      node.onmousemove = null;
      node.onmouseleave = null;
    }
    this.statsPanel.dispose();
  }

  drawCards(): void {
    this.restAndLevel.drawCards();
  }

  buildStats(): void {
    this.statsPanel.buildStats();
  }

  openLevelPanel(): void {
    this.restAndLevel.openLevelPanel();
  }

  closeLevelPanelIfDone(): void {
    this.restAndLevel.closeLevelPanelIfDone();
  }

  openAttrPanel(): void {
    this.navigation.reset();
    this.restAndLevel.openAttrPanel();
  }

  drawAttrCards(): void {
    this.restAndLevel.drawAttrCards();
  }

  closeAttrPanelIfDone(): void {
    this.restAndLevel.closeAttrPanelIfDone();
  }

  showRestBar(): void {
    this.restAndLevel.showRestBar();
  }

  handleTutorialKey(key: string): boolean {
    return this.startMenu.handleTutorialKey(key);
  }

  tutorialCommand(action: "advance" | "skip"): boolean {
    return this.startMenu.tutorialCommand(action);
  }

  syncPrompts(right: boolean): void {
    this.prompts.sync(this.core, currentInput(), right, !!this.topOverlay || this.isResumeCounting());
  }

  syncTutorial(): void {
    this.startMenu.syncTutorial();
  }

  handleController(pad: PadFrame): void {
    if (this.settings.isCapturing) return;
    const mode = this.core.bpMode;
    const root = this.topOverlay ?? (mode ? element("bp-" + (mode === "box" ? "level" : mode)) : null);
    if (!root || root.classList.contains("hidden") || root.inert) return;
    const dialog = root.id === "ov-career" ? root.querySelector<HTMLElement>("dialog[open]") : null;
    this.navigation.update(dialog ?? root, pad);
  }

  releaseController(): boolean {
    this.navigation.reset();
    return this.cancelConfirmation();
  }

  private cancelConfirmation(): boolean {
    if (this.restartArmed) {
      this.disarmRestart();
      return true;
    }
    return this.startMenu.cancelNewGame();
  }

  controllerBack(): boolean {
    if (this.navigation.cancelEdit() || this.cancelConfirmation() || this.dismissOverlay()) return true;
    if (!this.hasOverlay() && !this.isResumeCounting() && closeTalentPanelDetail(this.core)) return true;
    if (this.core.state === "over") {
      // 通关时直接退出会失去无尽入口。返回只定位按钮，仍需明确确认。
      element("btn-over-home").focus();
      return true;
    }
    return false;
  }

  handleMenuKey(event: KeyboardEvent): boolean {
    // 设置负责自己的按键捕获和子窗口。其余弹层只在最上层循环 Tab。
    if (this.settings.handleKey(event)) return true;
    if (this.startMenu.handleCareerKey(event)) return true;
    const mode = this.core.bpMode;
    if (mode && this.core.state === "play" && !this.hasOverlay() && !this.isResumeCounting()) {
      const root = element("bp-" + (mode === "box" ? "level" : mode));
      if (event.key === "Escape" && !root.inert && !root.classList.contains("hidden") && closeTalentPanelDetail(this.core)) {
        event.preventDefault();
        return true;
      }
      if (!root.inert && !root.classList.contains("hidden") &&
          handleChoiceKey(root, keyForEvent(event, this.core.keybinds), event)) return true;
    }
    if (event.key !== "Tab") return false;
    const id = [...MODAL_OVERLAY_IDS].reverse().find((id) => !element(id).classList.contains("hidden"));
    if (id && id !== "ov-start") trapTabFocus(event, element(id));
    if (!id && this.core.state === "play" && this.core.bpMode) {
      // 从主菜单或已移除的卡片按 Tab 时，浏览器可能越过整块面板而使游戏失焦暂停。
      const stage = element("stage");
      const mode = this.core.bpMode === "box" ? "level" : this.core.bpMode;
      trapTabFocus(event, stage.contains(document.activeElement) ? stage : element("bp-" + mode));
    }
    return true;
  }

  /** 关闭最上层覆盖面板；返回是否关闭了某层（键位路由据此决定是否继续处理）。 */
  dismissOverlay(): boolean {
    if (this.settings.dismissAudio()) {
      this.syncModalState();
      return true;
    }
    if (this.settings.dismissDisplay()) {
      this.syncModalState();
      return true;
    }
    if (this.startMenu.dismissOverlay()) {
      this.syncModalState();
      return true;
    }
    if (this.settings.dismissWindow()) {
      this.syncModalState();
      return true;
    }
    if (this.codex.isOpen) {
      this.codex.close();
      this.syncModalState();
      return true;
    }
    return false;
  }

  /** 是否有覆盖面板打开：用于屏蔽 C 键等战斗内快捷键。 */
  hasOverlay(): boolean {
    return (
      this.codex.isOpen ||
      this.settings.isOpen ||
      this.settings.isKeybindsOpen ||
      this.startMenu.isOverlayOpen()
    );
  }

  /**
   * v147：暂停界面点「继续战斗」后不立即恢复模拟，而是回到游戏画面倒数
   * 3-2-1。倒数期间 core 仍是 pause，输入与模拟都保持冻结；倒数结束才恢复。
   */
  startResumeCountdown(): void {
    if (this.core.state !== "pause" || this.resumeTimer !== undefined) return;
    this.codex.close();
    if (this.settings.isOpen) this.settings.close();
    hide("ov-pause");
    // 倒数需要露出战场，但不能让指针或 Tab 操作底下的卡片、教程与触屏冲刺。
    for (const id of COUNTDOWN_BLOCKED_IDS) element(id).inert = true;
    this.setResumeCount(3);
    show("resume-countdown");
    this.resumeTimer = window.setInterval(() => {
      if (this.resumeCount <= 1) {
        this.finishResumeCountdown();
        return;
      }
      this.setResumeCount(this.resumeCount - 1);
    }, 1000);
  }

  isResumeCounting(): boolean {
    return this.resumeTimer !== undefined;
  }

  /** 返回 true 表示取消了一次进行中的倒数（仍保持暂停，不会恢复模拟）。 */
  cancelResumeCountdown(): boolean {
    if (this.resumeTimer === undefined) return false;
    this.clearResumeCountdown();
    if (this.core.state === "pause") {
      this.renderPause();
      show("ov-pause");
    }
    return true;
  }

  private setResumeCount(value: number): void {
    this.resumeCount = value;
    const number = document.getElementById("resume-count-number");
    if (number) {
      number.textContent = String(value);
      // 重新触发缩放动画：连续修改 textContent 不会重播 CSS animation
      number.classList.remove("pop");
      void number.offsetWidth;
      number.classList.add("pop");
    }
    this.core.audio.beep(value === 1 ? 880 : 620, 0.09, "square", 0.05);
  }

  private finishResumeCountdown(): void {
    this.clearResumeCountdown();
    if (this.core.state !== "pause") return;
    this.core.audio.beep(1040, 0.12, "square", 0.06);
    this.core.togglePause();
  }

  private clearResumeCountdown(): void {
    if (this.resumeTimer !== undefined) {
      window.clearInterval(this.resumeTimer);
      this.resumeTimer = undefined;
      for (const id of COUNTDOWN_BLOCKED_IDS) element(id).inert = false;
    }
    this.resumeCount = 0;
    hide("resume-countdown");
    document.getElementById("resume-count-number")?.classList.remove("pop");
  }

  private renderPause(): void {
    this.disarmRestart();
    const core = this.core;
    const talentCount = Object.keys(core.player.upCounts).length;
    const stats = [pickText(`第 ${core.waveN} 波 · ${fmtTime(core.time)} · Lv.${core.player.lvl} ｜ 击杀 ${core.kills} · 天赋 ${talentCount}`, `W${core.waveN} · ${fmtTime(core.time)} · Lv.${core.player.lvl} | Kills ${core.kills} · Talents ${talentCount}`)];
    if (!IS_DEMO && !core.tutorialMode) {
      stats.push(`本局 · ${techLoadoutLabel(core.runTech)}${obeliskPauseDetail(core)}`);
    }
    element("pause-stats").textContent = stats.join("\n");
    element("pause-version").textContent = `${gameTitle()} · ${IS_DEMO ? "DEMO · " : ""}${CURRENT_VERSION}`;
    const notice = element("pause-checkpoint");
    const saved = core.tutorialMode ? null : core.runSave.getSummary();
    notice.classList.toggle("accent", !core.tutorialMode && !saved);
    if (core.tutorialMode) {
      notice.textContent = pickText("离开练习场不会改动冒险存档。", "Leaving practice keeps your run safe.");
    } else if (core.runSave.conflicted) {
      notice.textContent = pickText("另一窗口已更改存档。本窗口的进度不会保存，请返回主菜单查看。", "Save changed in another window. This run won’t save. Check the main menu.");
    } else if (core.endlessMode && core.runSave.hasHeldVictory) {
      notice.textContent = pickText("通关断点仅暂存在本窗口。返回主菜单时将重试，本次无尽进度暂未保存。", "Clear saved in this window only. Returning retries saving. Endless progress unsaved.");
    } else if (core.victoryRecordPending && saved?.victory && !saved.endlessMode) {
      notice.textContent = pickText("通关战绩待登记。返回后可从通关结算继续，本次无尽进度暂未保存。", "Clear pending. Resume at results. Endless progress unsaved.");
    } else if (core.lastRunSaveError || core.runSave.lastError || (core.hasSavedCheckpoint && !saved)) {
      notice.textContent = pickText("存档异常，返回主菜单可能丢失未保存的进度。", "Save error. Returning may lose progress.");
    } else if (!saved) {
      notice.textContent = pickText("首次休整时自动保存。现在返回需从头开始。", "Autosave at first rest. Leaving now restarts the run.");
    } else {
      notice.textContent = core.wavePhase === "rest"
        ? pickText(`已保存至第 ${saved.waveN} 波休整，返回后可继续。`, `Saved at W${saved.waveN} rest. Resume from the menu.`)
        : pickText(`已保存至第 ${saved.waveN} 波休整。现在返回需重打本波。`, `Saved at W${saved.waveN} rest. This wave will restart.`);
    }
    if (!IS_DEMO && core.pendingShards && !core.runSave.conflicted) {
      notice.textContent += ` 星渊残片 ${core.pendingShards} 枚待补发。`;
    }
  }

  /**
   * 暂停界面的「返回主界面」回到主界面，允许重新选择职业。
   *
   * 不立即重置 player：职业按钮调用 startGame 时才重建新局，避免先按本局
   * 职业重建一次再被覆盖。
   */
  private returnToStart(): void {
    // 练习结束和暂停退出共用此处。重置后会丢失手动练习与首次开局引导的区别。
    const fromPractice = this.startMenu.isManualPractice;
    const leavingVictory =
      this.core.state === "over" && this.core.victory && !this.core.endlessMode;
    this.disarmRestart();
    this.clearResumeCountdown();
    this.codex.close();
    this.core.clearTouchInput();
    if (leavingVictory) this.core.leaveVictory();
    this.core.resetMissileWeapon();
    this.core.clearDomainTransient();
    this.core.clearBossEncounter();
    this.core.clearArenaObjects();
    this.core.ultimate.cancel();
    this.core.clearKatanaShadows();
    this.core.state = "start";
    if (this.core.tutorialMode) {
      const g = this.core;
      g.resetGame(g.prof, g.warriorStyle, g.shooterWeapon, g.mageWeapon, g.difficultyTier, g.fateTax);
    } else {
      this.core.view.reset();
    }
    if (this.settings.isOpen) this.settings.close();
    hide("ov-pause");
    this.gameOver.hide();
    this.statsPanel.hide();
    this.settings.hideOverlays();
    this.startMenu.hideOverlays(true);
    this.startMenu.resetState();
    this.startMenu.showStart();
    this.syncModalState();
    if (fromPractice) element("btn-tutorial").focus();
  }

  /** 重新开始需二次确认：首次点击只改按钮文案，4 秒内没有第二次点击则自动复原。 */
  private armRestart(): void {
    this.restartArmed = true;
    const button = element("btn-restart");
    button.textContent = pickText("再点一次确认", "Confirm");
    button.classList.add("armed");
    window.clearTimeout(this.restartTimer);
    this.restartTimer = window.setTimeout(() => this.disarmRestart(), 4000);
  }

  private disarmRestart(): void {
    this.restartArmed = false;
    window.clearTimeout(this.restartTimer);
    this.restartTimer = undefined;
    const button = element("btn-restart");
    button.textContent = pickText("返回主界面", "Main Menu");
    button.classList.remove("armed");
  }
}
