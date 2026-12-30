import { keyLabel } from "../game/data/keybindings";
import { CHARACTER_ART } from "../game/data/characterArt";
import { isDomain } from "../game/core/DomainSystem";
import type { GameCore } from "../game/core/GameCore";
import { shooterLessonProgress, tutorialGemStep, tutorialTotalSteps } from "../game/core/TutorialSystem";
import type {
  MageWeapon,
  ShooterWeapon,
  WarriorStyle,
} from "../game/core/types";
import { CHANGELOG, CURRENT_VERSION } from "../game/data/changelog";
import { SPECIAL_SHOT_EVERY } from "../game/data/constants";
import {
  ABYSS_FULL_WAVE,
  ABYSS_START_WAVE,
  DIFFICULTY_TIERS,
  FATE_TAX_REWARD_BONUS,
  difficultyPercent,
  difficultyTierConfig,
  resolveDifficulty,
  type DifficultyTier,
} from "../game/data/difficulty";
import { DOMAIN, DOMAIN_UNLOCK_LEVELS } from "../game/data/domain";
import { DOMAIN_TUTORIAL_STEPS as DS } from "../game/data/domainTutorial";
import { currentInput, actionLabel, keycap } from "./inputHints";
import { isPad } from "../input/controls";
import { PAD } from "../input/GamepadSource";
import { LASER } from "../game/data/laser";
import { MAGE_BALANCE } from "../game/data/mageBalance";
import { MISSILE } from "../game/data/missile";
import { statBase } from "../game/data/stats";
import {
  markTutorialSeen,
  tutorialSeen,
} from "../game/data/tutorialState";
import { SHADOW_LESSONS, startShadowPractice, type ShadowLesson } from "../game/core/TutorialSystem";
import { hasKatanaShadow, isKatanaRun, KATANA_ENTRY_PAUSED, KATANA_PAUSE_LABEL, SHADOW_ENABLED, SHADOW_PRACTICE_ENABLED } from "../game/data/katanaRework";
import { WARRIOR_BALANCE } from "../game/data/warriorBalance";
import { FIXED_STEP } from "../game/core/FixedClock";
import {
  checkpointIdentity,
  formatRunBuildLabel,
  type ActiveRunSummary,
} from "../services/RunSaveService";
import { CareerUI } from "./career/CareerUI";
import { syncPickBadges } from "./career/badges";
import { CareerIllustration } from "./career/illustration";
import { element, elementWithin } from "./dom";
import { esc, renderIcon, replaceEmojisWithIcons, type IconId } from "./icons";
import { TechTreeUI, techLoadoutLabel } from "./TechTreeUI";
import { greatswordHeavyHint, hide, show } from "./uiShared";

const START_BUTTON_IDS = [
  "btn-start",
  "btn-pick-shooter",
  "btn-pick-mage",
  "btn-pick-warrior",
] as const;

type PreviewKey =
  | "shooter-charged"
  | "shooter-laser"
  | "shooter-missile"
  | "mage-arcane"
  | "mage-domain"
  | "warrior-katana"
  | "warrior-greatsword";

type StatKey = "maxhp" | "speed" | "damage" | "defense";

const PICK_OVERLAY_IDS = [
  "ov-prof-pick",
  "ov-tutorial-pick",
  "ov-shooter-weapon",
  "ov-mage-weapon",
  "ov-warrior-style",
] as const;

const PREVIEW_OVERLAY_IDS = [...PICK_OVERLAY_IDS, "ov-career"];
const PREVIEW_FOOT_X = 24;
const PREVIEW_FOOT_Y = 40;
const PREVIEW_FRAME_MS = 100;
const WARRIOR_PREVIEW = KATANA_ENTRY_PAUSED ? "warrior-greatsword" : "warrior-katana";

const BUILD_BASE_STATS: Record<
  PreviewKey,
  { maxhp: number; speed: number; damage: number; defense: number }
> = (() => {
  const pick = (b: ReturnType<typeof statBase>) => ({
    maxhp: b.maxhp,
    speed: b.speed,
    damage: b.damage,
    defense: "defense" in b && typeof b.defense === "number" ? b.defense : 0,
  });
  return {
    "shooter-charged": pick(statBase("shooter")),
    "shooter-laser": pick(statBase("shooter")),
    "shooter-missile": pick(statBase("shooter")),
    "mage-arcane": pick(statBase("mage", "katana", "arcane")),
    "mage-domain": pick(statBase("mage", "katana", "domain")),
    "warrior-katana": pick(statBase("warrior", "katana")),
    "warrior-greatsword": pick(statBase("warrior", "greatsword")),
  };
})();

const STAT_MAX: Record<StatKey, number> = {
  maxhp: Math.max(...Object.values(BUILD_BASE_STATS).map((s) => s.maxhp)),
  speed: Math.max(...Object.values(BUILD_BASE_STATS).map((s) => s.speed)),
  damage: Math.max(...Object.values(BUILD_BASE_STATS).map((s) => s.damage)),
  defense: Math.max(...Object.values(BUILD_BASE_STATS).map((s) => s.defense)),
};

const STAT_META: readonly { key: StatKey; label: string; icon: IconId }[] = [
  { key: "maxhp", label: "生命", icon: "heart" },
  { key: "speed", label: "移速", icon: "boot" },
  { key: "damage", label: "基础攻击", icon: "sword" },
  { key: "defense", label: "护甲", icon: "armor" },
];

const WEAPON_ROW_INDEX: Record<ShooterWeapon, number> = {
  charged: 0,
  laser: 1,
  missile: 2,
};

interface SpriteAssets {
  katana?: HTMLImageElement;
  greatsword?: HTMLImageElement;
  shooterBody?: HTMLImageElement;
  shooterWeapons?: HTMLImageElement;
  mage?: HTMLImageElement;
  domainBody?: HTMLImageElement;
  domainSeal?: HTMLImageElement;
}

export class StartMenuUI {
  private shooterPickMode: "start" | "tutorial" = "start";
  private magePickMode: "start" | "tutorial" = "start";
  private warriorPickMode: "start" | "tutorial" = "start";
  private tutorialHudEl: HTMLElement | null = null;
  private tutorialSig = "";
  private manualPractice = false;
  private shadowLesson: ShadowLesson = "core";
  private shadowPicker?: HTMLDivElement;
  private readonly sprites: SpriteAssets = {};
  private spritesRequested = false;
  private previewTimer: number | undefined;
  private previewTime = 0;
  private readonly techTree: TechTreeUI;
  private readonly career: CareerUI;
  private readonly illustration = new CareerIllustration(() => this.renderVisiblePreviews());
  private readonly reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly syncPreviewVisibility = () => this.syncPreviewLoop();
  private savedSummary: ActiveRunSummary | null = null;
  private pendingReplacementRisk = false;
  private recordConflict = false;
  private recordPending = false;
  private newGameArmed = false;
  private newGameTimer: number | undefined;

  constructor(
    private readonly core: GameCore,
    private readonly onOpenSettings: () => void,
    private readonly onExitPractice: () => void,
  ) {
    this.techTree = new TechTreeUI(core, () => this.refreshContinueButton(), () => this.showStart());
    this.career = new CareerUI(core, () => this.showStart(), this.syncPreviewVisibility);
  }

  bind(): void {
    // v99：主界面只保留「开始游戏」，职业在二级界面选择；存在断点存档时优先显示「继续冒险」。
    // 职业必须在 startGame 里先定，否则 openLevelPanel 会按上一个职业抽第一批卡。
    this.techTree.bind();
    this.career.bind();
    this.reducedMotion.addEventListener("change", this.syncPreviewVisibility);
    document.addEventListener("visibilitychange", this.syncPreviewVisibility);
    element("btn-continue").onclick = () => this.onContinueClick();
    element("btn-start").onclick = () => this.onStartClick();
    element("btn-pick-shooter").onclick = () =>
      this.startProfession("shooter");
    element("btn-shooter-charged").onclick = () =>
      this.chooseShooterWeapon("charged");
    element("btn-shooter-laser").onclick = () =>
      this.chooseShooterWeapon("laser");
    element("btn-shooter-missile").onclick = () =>
      this.chooseShooterWeapon("missile");
    element("btn-shooter-weapon-back").onclick = () => this.closeShooterWeapon();
    element("btn-pick-mage").onclick = () => this.startProfession("mage");
    element("btn-mage-arcane").onclick = () => this.chooseMageWeapon("arcane");
    element("btn-mage-domain").onclick = () => this.chooseMageWeapon("domain");
    element("btn-mage-weapon-back").onclick = () => this.closeMageWeapon();
    element("btn-pick-warrior").onclick = () => this.openWarriorStyle("start");
    element("btn-prof-pick-back").onclick = () => this.closeProfessionPick();
    this.renderDifficultyPicker();
    this.renderProfessionStats();
    this.preloadPreviewSprites();
    const katana = element("btn-warrior-katana");
    const role = elementWithin(katana, ".prof-card-role");
    if (KATANA_ENTRY_PAUSED) {
      for (const id of ["btn-pick-warrior", "btn-tutorial-warrior"]) {
        const card = element(id);
        elementWithin(card, "canvas[data-preview]").dataset.preview = WARRIOR_PREVIEW;
        elementWithin(card, ".prof-card-role").textContent =
          id === "btn-pick-warrior" ? "近战 · 大剑" : "大剑 · 贴身挥砍";
      }
      katana.setAttribute("disabled", "");
      katana.setAttribute("aria-label", "太刀流 · " + KATANA_PAUSE_LABEL);
      role.textContent = KATANA_PAUSE_LABEL;
    } else {
      role.textContent = SHADOW_ENABLED ? "极速流 / 残影流 · 各两种终极" : "极速流 · 神速 / 千刃";
      katana.onclick = () => this.chooseWarriorStyle("katana");
    }
    element("btn-warrior-greatsword").onclick = () =>
      this.chooseWarriorStyle("greatsword");
    element("btn-warrior-style-back").onclick = () =>
      this.backFromWarriorStyle();
    // Issue #55：开始界面版本号 + 更新日志面板（仅展示正式版本名）
    element("start-version").textContent = `Pixel Rogue · ${CURRENT_VERSION}`;
    element("btn-tutorial").onclick = () => this.openTutorialPick();
    element("btn-tutorial-shooter").onclick = () =>
      this.startTutorialFor("shooter");
    element("btn-tutorial-mage").onclick = () => this.startTutorialFor("mage");
    element("btn-tutorial-warrior").onclick = () =>
      this.openWarriorStyle("tutorial");
    element("btn-tutorial-pick-back").onclick = () => this.closeTutorialPick();
    element("btn-tutorial-skip").onclick = () => this.skipTutorial();
    element("btn-tutorial-next").onclick = () => this.nextLesson();
    if (SHADOW_PRACTICE_ENABLED) {
      const practice = document.createElement("button");
      practice.className = "btn pick-back-btn";
      practice.id = "btn-shadow-practice";
      practice.textContent = "残影流 · 练习";
      practice.onclick = () => this.openShadowPractice("both");
      const picker = document.createElement("div");
      picker.className = "shadow-lesson-picker";
      picker.setAttribute("role", "group");
      picker.setAttribute("aria-label", "选择残影练习");
      for (const lesson of Object.keys(SHADOW_LESSONS) as ShadowLesson[]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "btn";
        button.dataset.lesson = lesson;
        button.textContent = SHADOW_LESSONS[lesson];
        button.onclick = () => {
          button.blur();
          this.openShadowPractice(lesson);
        };
        picker.appendChild(button);
      }
      element("tutorial-hud").after(picker);
      this.shadowPicker = picker;
      element("btn-tutorial-pick-back").before(practice);
    }
    element("btn-tutorial-stats").onclick = () => {
      if (
        this.core.tutorialMode &&
        isDomain(this.core) &&
        this.core.tutorialStep === DS.growth &&
        this.core.state === "play"
      )
        this.core.toggleStats();
    };
    element("btn-tutorial-start").onclick = () => this.finishTutorialRun();
    element("btn-changelog").onclick = () => {
      element("changelog-list").innerHTML = CHANGELOG.map(
        (e) =>
          `<div class="px-card cl-entry"><div class="cl-head">${esc(e.version)} · ${esc(e.date)} · ${replaceEmojisWithIcons(e.title)}</div><ul>${e.items
            .map((it) => `<li>${replaceEmojisWithIcons(it)}</li>`)
            .join("")}</ul></div>`,
      ).join("");
      show("ov-changelog");
      element("btn-changelog-close").focus();
    };
    element("btn-changelog-close").onclick = () => this.closeChangelog();
    element("btn-start-settings").onclick = () => this.onOpenSettings();
    element("btn-start").onblur = () => this.cancelNewGame();
    this.enableStartButtons();
    this.refreshContinueButton();
  }

  dispose(): void {
    element("btn-start").onblur = null;
    this.techTree.dispose();
    this.career.dispose();
    this.illustration.dispose();
    this.reducedMotion.removeEventListener("change", this.syncPreviewVisibility);
    document.removeEventListener("visibilitychange", this.syncPreviewVisibility);
    if (SHADOW_PRACTICE_ENABLED) {
      this.shadowPicker?.remove();
      document.getElementById("btn-shadow-practice")?.remove();
    }
    this.disarmNewGame();
    this.stopPreviewLoop();
  }

  enableStartButtons(): void {
    for (const id of START_BUTTON_IDS) {
      const button = element(id) as HTMLButtonElement;
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  }

  hideOverlays(includeChangelog = false): void {
    this.techTree.hide();
    this.career.hide();
    const ids: string[] = [...PICK_OVERLAY_IDS];
    if (includeChangelog) ids.unshift("ov-changelog");
    ids.forEach(hide);
    this.stopPreviewLoop();
  }

  showStart(): void {
    show("ov-start");
    this.enableStartButtons();
    this.refreshContinueButton();
    this.stopPreviewLoop();
  }

  hideStart(): void {
    hide("ov-start");
  }

  get isManualPractice(): boolean {
    return this.manualPractice;
  }

  resetState(): void {
    this.manualPractice = false;
    this.tutorialHudEl?.classList.add("hidden");
    this.tutorialSig = "";
    this.stopPreviewLoop();
  }

  isOverlayOpen(): boolean {
    return this.core.state === "start" &&
      (this.techTree.isOpen || this.career.isOpen || this.hasVisiblePickOverlay() || !element("ov-changelog").classList.contains("hidden"));
  }

  handleCareerKey(event: KeyboardEvent): boolean {
    return this.career.handleKey(event);
  }

  dismissOverlay(): boolean {
    if (this.core.state !== "start") return false;
    const visible = (id: string) => !element(id).classList.contains("hidden");
    if (this.career.isOpen) this.career.back();
    else if (this.techTree.isOpen) this.techTree.close();
    else if (visible("ov-changelog")) this.closeChangelog();
    else if (visible("ov-shooter-weapon")) this.closeShooterWeapon();
    else if (visible("ov-mage-weapon")) this.closeMageWeapon();
    else if (visible("ov-warrior-style")) this.backFromWarriorStyle();
    else if (visible("ov-prof-pick")) this.closeProfessionPick();
    else if (visible("ov-tutorial-pick")) this.closeTutorialPick();
    else return false;
    return true;
  }

  private closeChangelog(): void {
    hide("ov-changelog");
    element("btn-changelog").focus();
  }

  /** WP-08：实时读取断点存档摘要并同步主界面「继续冒险 / 开始新游戏」按钮状态。 */
  refreshContinueButton(resumeFailed = false): void {
    const { runSave } = this.core;
    const conflicted = runSave.conflicted;
    const wasHeld = runSave.hasHeldVictory || runSave.hasHeldDefeat;
    const latest = runSave.refreshMenuSummary();
    // 补记成功也会清掉暂存，只在重新读取原槽后、重试之前判断是否换档。
    const changed = conflicted || (wasHeld && !runSave.hasHeldVictory && !runSave.hasHeldDefeat);
    const status = latest ? this.core.storage.checkRun(checkpointIdentity(latest)) : "missing";
    const settled = status === "settled";
    // 结算状态未知时保留旧局摘要和新局二次确认。继续按钮只重试核对，通过后才恢复。
    const summary = settled ? null : latest;
    const recovered = this.core.recoverShardClaims(latest);
    this.recordConflict = status === "conflict" || recovered.conflict;
    this.pendingReplacementRisk = !recovered.checkpoint;
    const historyUnverified = !recovered.history && !!this.core.storage.lastError;
    const heldVictory = !settled && this.core.runSave.hasHeldVictory;
    // 刷新窗口后只剩已写入的通关断点。点击继续才会按原构筑重建战绩。
    const resumeToVerify = !this.recordConflict && !!summary?.checkVictory && !recovered.recordPending && !historyUnverified &&
      !this.core.storage.read().some(row => row.runId === summary.runId && row.victory);
    this.recordPending = recovered.recordPending || resumeToVerify;
    this.savedSummary = summary;
    this.disarmNewGame();
    const notice = element("run-notice");
    notice.textContent = this.recordConflict
      ? "断点与战绩不一致，已保留原档。请重新核对，或开始不保存断点的新局。"
      : this.core.runSave.hasHeldDefeat
      ? "结算暂存于本窗口，关闭窗口可能丢失。"
      : status === "unavailable" ? "战绩暂不可读，原冒险断点已保留。选择「继续冒险」重试核对结算状态。"
      : heldVictory ? ""
      : this.core.runSave.lastError ? "存档读写异常，已保留原数据。新进度可能无法保存。"
      : settled ? "上一局已结算，未能清理的旧断点已停用。"
      : resumeToVerify ? "选择「继续冒险」核对通关战绩。"
      : changed ? "另一窗口已更改存档。已刷新，请重新选择。"
      : latest && this.core.lastRunSaveError && this.core.lastRunRecordError
        ? "上次结算未能完整保存。选择「继续冒险」将从当前断点恢复。"
      : resumeFailed ? "未能恢复冒险，请稍后再试。" : "";
    const shardsWaiting = this.pendingReplacementRisk || (!recovered.history && !historyUnverified);
    const issues: string[] = [];
    if (heldVictory) issues.push("通关断点仅在本窗口，关闭或刷新可能丢失。");
    if (shardsWaiting) issues.push("星渊残片待补发。");
    if (recovered.recordPending) issues.push(heldVictory || summary?.victory ? "通关战绩待补记。" : "上一局已结束，战绩待补记。");
    else if (historyUnverified) issues.push("暂时无法核对战绩中的残片补发记录。");
    this.techTree.syncMenu(summary, issues.join(""));
    if (!this.recordConflict && issues.length) notice.textContent += issues.join("") + "可在星渊科技树中重试。";
    notice.hidden = !notice.textContent;
    // 结算补发与断点检查完成后，再静默核对旧战绩。独立成就档的错误由生涯页处理。
    this.core.storage.syncCareer();
    const contBtn = document.getElementById("btn-continue");
    const metaEl = document.getElementById("continue-meta");
    if (!(contBtn instanceof HTMLButtonElement) || !metaEl) return;
    if (!summary) {
      contBtn.classList.add("hidden");
      contBtn.disabled = true;
      contBtn.removeAttribute("aria-label");
      metaEl.innerHTML = "";
      return;
    }
    const paused = KATANA_ENTRY_PAUSED && isKatanaRun(summary);
    const buildLabel = formatRunBuildLabel(summary);
    const tierCfg = difficultyTierConfig(summary.difficultyTier);
    const location = `W${summary.waveN} ${summary.victory && !summary.endlessMode ? "通关结算" : "休整"}`;
    const chips = [
      `<span class="continue-chip is-wave">${location}</span>`,
      `<span class="continue-chip">${esc(buildLabel)}</span>`,
      `<span class="continue-chip">Lv.${summary.lvl}</span>`,
      `<span class="continue-chip is-tier">${esc(tierCfg.shortLabel)}</span>`,
    ];
    if (summary.endlessMode) {
      chips.push('<span class="continue-chip is-endless">无尽</span>');
    }
    if (summary.fateTax) {
      chips.push('<span class="continue-chip is-tax">命运税</span>');
    }
    const tech = techLoadoutLabel(summary.tech);
    chips.push(`<span class="continue-chip is-tech">${esc(tech)}</span>`);
    if (paused) chips.unshift(`<span class="continue-chip">太刀${KATANA_PAUSE_LABEL} · 断点已保留</span>`);
    metaEl.innerHTML = chips.join("");
    contBtn.setAttribute(
      "aria-label",
      `继续冒险 · ${location} · ${buildLabel} · Lv.${summary.lvl} · ${tierCfg.shortLabel}` +
        `${summary.endlessMode ? " · 无尽" : ""}${summary.fateTax ? " · 命运税" : ""} · ${tech}`,
    );
    contBtn.disabled = paused;
    if (paused) contBtn.setAttribute("aria-label", `太刀${KATANA_PAUSE_LABEL}，暂停继续，已保留 ${location} 断点`);
    contBtn.classList.remove("hidden");
  }

  private onContinueClick(): void {
    if (this.core.state !== "start") return;
    this.disarmNewGame();
    if (!this.core.resumeSavedRun()) {
      this.refreshContinueButton(true);
    }
  }

  private onStartClick(): void {
    if (this.core.state !== "start") return;
    const summary = this.savedSummary;
    const previousReadError = !!this.core.runSave.lastError;
    if (this.core.runSave.hasChanged()) {
      this.refreshContinueButton();
      return;
    }
    if (!this.newGameArmed && (summary || this.pendingReplacementRisk || this.recordPending ||
        previousReadError || this.core.runSave.lastError)) {
      this.armNewGame(summary?.waveN);
      return;
    }
    this.disarmNewGame();
    if (this.recordConflict) this.core.runSave.protectRun();
    this.openProfessionPick();
  }

  private armNewGame(waveN?: number): void {
    this.newGameArmed = true;
    const btn = element("btn-start");
    const pending = [
      this.recordPending ? "待补记战绩" : "",
      this.pendingReplacementRisk ? "待发残片" : "",
    ].filter(Boolean);
    if (waveN) pending.unshift(`W${waveN} 存档`);
    btn.textContent = this.recordConflict ? "保留旧档，新局不保存断点 · 再点确认"
      : pending.length
      ? `新局将放弃${pending.join("、")} · 再点确认`
      : "存档状态异常，可能丢失进度 · 再点确认";
    btn.classList.add("armed");
    window.clearTimeout(this.newGameTimer);
    this.newGameTimer = window.setTimeout(() => this.disarmNewGame(), 4000);
  }

  cancelNewGame(): boolean {
    if (!this.newGameArmed) return false;
    this.disarmNewGame();
    return true;
  }

  private disarmNewGame(): void {
    this.newGameArmed = false;
    window.clearTimeout(this.newGameTimer);
    this.newGameTimer = undefined;
    const btn = document.getElementById("btn-start");
    if (!btn) return;
    btn.classList.remove("armed");
    if (this.savedSummary) {
      btn.classList.remove("btn-primary");
      btn.classList.add("px-card", "start-secondary");
      btn.textContent = "开始新游戏";
    } else {
      btn.classList.add("btn-primary");
      btn.classList.remove("px-card", "start-secondary");
      btn.innerHTML = `${renderIcon("play", "1em")} 开始游戏`;
    }
  }

  /** 新开一层从标题和第一张卡开始。返回时由调用方恢复原来选中的职业。 */
  private showChoices(id: typeof PICK_OVERLAY_IDS[number]): void {
    show(id);
    const panel = elementWithin(element(id), ".pick-panel");
    if (id === "ov-shooter-weapon" || id === "ov-mage-weapon" || id === "ov-warrior-style") {
      syncPickBadges(panel, this.core.storage.readCareer()?.totals);
    }
    panel.scrollTop = 0;
    elementWithin(panel, ".prof-card:not(:disabled)").focus({ preventScroll: true });
    this.syncPreviewLoop();
  }

  /** v99：主界面「开始游戏」进入二级职业选择。 */
  private openProfessionPick(): void {
    if (this.core.state !== "start") return;
    const profile = this.core.readTechProfile();
    element("pick-tech").textContent = profile ? "新冒险 · " + techLoadoutLabel(profile)
      : "科技档暂不可读，新冒险将以纯净模式开始。";
    this.renderDifficultyPicker();
    hide("ov-start");
    this.showChoices("ov-prof-pick");
  }

  /** WP-07：渲染并同步开局难度阶层（T0–T5）与「命运税」契约开关。 */
  private renderDifficultyPicker(): void {
    const host = document.getElementById("difficulty-picker");
    const tier = this.core.difficultyTier;
    const fateTax = this.core.fateTax;
    const cfg = difficultyTierConfig(tier);
    if (host) {
      // 开局尚无选卡品质。命运税随本局实际选择变化，不能算进固定预告。
      const full = resolveDifficulty(ABYSS_FULL_WAVE, 0, { tier });
      const abyss = `W${ABYSS_START_WAVE} 起深渊狂潮，W${ABYSS_FULL_WAVE} 敌人减伤升至 ${difficultyPercent(full.totalDr)}` +
        `${fateTax ? "（命运税另计）" : ""}，你的治疗和吸血降低 ${difficultyPercent(full.healingDecay)}`;
      host.innerHTML =
        `<div class="diff-top-row">` +
        `<span class="diff-label">${renderIcon("shield", "1.05em")} 难度阶层</span>` +
        `<div class="diff-tiers" role="group" aria-label="选择难度阶层">` +
        DIFFICULTY_TIERS.map(
          (item) =>
            `<button class="btn diff-tier-btn${item.tier === tier ? " is-active" : ""}" type="button" data-diff-tier="${item.tier}" aria-pressed="${item.tier === tier ? "true" : "false"}">${esc(item.shortLabel)}</button>`,
        ).join("") +
        `</div>` +
        `<label class="diff-fate-toggle${fateTax ? " is-active" : ""}">` +
        `<input id="chk-fate-tax" type="checkbox"${fateTax ? " checked" : ""}>` +
        `<span>命运税 · 残片 +${difficultyPercent(FATE_TAX_REWARD_BONUS)}</span>` +
        `</label>` +
        `</div>` +
        `<div class="diff-rules-row">` +
        [...cfg.rules, abyss]
          .map((rule) => `<span class="diff-rule-item">· ${esc(rule)}</span>`)
          .join("") +
        (fateTax
          ? `<span class="diff-rule-item is-tax">· 战斗属性累计品质超过预期时，敌人生命、攻击与减伤提高。功能属性不计入。每次阶段奖励额外发放残片。</span>`
          : `<span class="diff-rule-item">· 命运税关闭，选高品质属性不会强化敌人。</span>`) +
        `</div>`;
      host
        .querySelectorAll<HTMLButtonElement>("[data-diff-tier]")
        .forEach((btn) => {
          btn.onclick = () => {
            const nextTier = Number(btn.dataset.diffTier) as DifficultyTier;
            this.core.setDifficulty(nextTier, this.core.fateTax);
            this.renderDifficultyPicker();
            elementWithin(host, '[data-diff-tier][aria-pressed="true"]').focus();
          };
        });
      const chk = host.querySelector<HTMLInputElement>("#chk-fate-tax");
      if (chk) {
        chk.onchange = () => {
          this.core.setDifficulty(this.core.difficultyTier, chk.checked);
          this.renderDifficultyPicker();
          element("chk-fate-tax").focus();
        };
      }
    }
    const badgeText = fateTax
      ? `${cfg.shortLabel} · 命运税挑战`
      : cfg.shortLabel;
    document
      .querySelectorAll<HTMLElement>("[data-diff-badge]")
      .forEach((el) => {
        el.classList.toggle("is-tax", fateTax);
        el.innerHTML = `${renderIcon(fateTax ? "diamond" : "shield", "1em")} <span>${esc(badgeText)}</span>`;
      });
  }

  private closeProfessionPick(): void {
    hide("ov-prof-pick");
    this.showStart();
    element("btn-start").focus();
  }

  /** 预加载 7 套正式角色素材，仅用于选人卡像素预览。 */
  private preloadPreviewSprites(): void {
    if (this.spritesRequested) return;
    this.spritesRequested = true;
    const base = import.meta.env.BASE_URL;
    const list: readonly [keyof SpriteAssets, string][] = [
      ["katana", base + CHARACTER_ART.katana],
      ["greatsword", base + CHARACTER_ART.greatsword],
      ["shooterBody", base + CHARACTER_ART.shooterBody],
      ["shooterWeapons", base + CHARACTER_ART.shooterWeapons],
      ["mage", base + CHARACTER_ART.mage],
      ["domainBody", base + CHARACTER_ART.domain],
      ["domainSeal", base + CHARACTER_ART.domainSeal],
    ];
    for (const [key, url] of list) {
      const img = new Image();
      img.onload = () => {
        this.sprites[key] = img;
        this.renderVisiblePreviews();
      };
      img.onerror = () => {
        if (import.meta.env.DEV) {
          console.warn(`[start-menu] 角色预览素材加载失败: ${url}`);
        }
      };
      img.src = url;
    }
  }

  private hasVisiblePickOverlay(): boolean {
    return PICK_OVERLAY_IDS.some((id) => {
      const el = document.getElementById(id);
      return !!el && !el.classList.contains("hidden");
    });
  }

  private hasPreviews(): boolean {
    return !document.hidden && (this.hasVisiblePickOverlay() ||
      (this.career.isOpen && !!element("career-content").querySelector("canvas")));
  }

  private syncPreviewLoop(): void {
    if (!this.hasPreviews()) {
      this.stopPreviewLoop();
      return;
    }
    this.renderVisiblePreviews();
    if (this.reducedMotion.matches) return this.stopPreviewLoop();
    if (this.previewTimer !== undefined) return;
    this.previewTimer = window.setInterval(() => {
      if (!this.hasPreviews()) return this.stopPreviewLoop();
      this.previewTime += PREVIEW_FRAME_MS / 1000;
      this.renderVisiblePreviews();
    }, PREVIEW_FRAME_MS);
  }

  private stopPreviewLoop(): void {
    if (this.previewTimer !== undefined) {
      window.clearInterval(this.previewTimer);
      this.previewTimer = undefined;
    }
  }

  private renderVisiblePreviews(): void {
    if (document.hidden) return;
    const time = this.reducedMotion.matches ? 0 : this.previewTime;
    const idleFrame = Math.floor(time * 3) % 4;
    for (const id of PREVIEW_OVERLAY_IDS) {
      const overlay = document.getElementById(id);
      if (!overlay || overlay.classList.contains("hidden")) continue;
      overlay
        .querySelectorAll<HTMLCanvasElement>("canvas[data-preview]")
        .forEach((canvas) => {
          const key = canvas.dataset.preview as PreviewKey | undefined;
          if (key) this.drawPreviewFrame(canvas, key, idleFrame);
        });
      if (id === "ov-career") this.illustration.draw(overlay, time);
    }
  }

  private drawPreviewFrame(
    canvas: HTMLCanvasElement,
    key: PreviewKey,
    idleFrame: number,
  ): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    // 低束发和刀尖共占 46 px，脚底偏左才能完整放入 48 px 画布。
    const footX = key === "warrior-katana" ? 18 : PREVIEW_FOOT_X;
    ctx.fillStyle = "rgba(7, 8, 15, 0.6)";
    ctx.fillRect(footX - 8, PREVIEW_FOOT_Y - 1, 16, 3);
    ctx.fillRect(footX - 6, PREVIEW_FOOT_Y - 2, 12, 1);

    if (key === "warrior-katana") {
      const img = this.sprites.katana;
      if (!img) return;
      ctx.drawImage(
        img,
        idleFrame * 64,
        0,
        64,
        64,
        footX - 32,
        PREVIEW_FOOT_Y - 59,
        64,
        64,
      );
      return;
    }

    if (key === "warrior-greatsword") {
      const img = this.sprites.greatsword;
      if (!img) return;
      ctx.drawImage(
        img,
        idleFrame * 96,
        0,
        96,
        96,
        PREVIEW_FOOT_X - 48,
        PREVIEW_FOOT_Y - 83,
        96,
        96,
      );
      return;
    }

    if (key === "mage-arcane") {
      const img = this.sprites.mage;
      if (!img) return;
      ctx.drawImage(
        img,
        idleFrame * 64,
        0,
        64,
        64,
        PREVIEW_FOOT_X - 32,
        PREVIEW_FOOT_Y - 59,
        64,
        64,
      );
      return;
    }

    if (key === "mage-domain") {
      const body = this.sprites.domainBody;
      const seal = this.sprites.domainSeal;
      const drawSeal = (i: number) => {
        if (!seal) return;
        const angle = this.previewTime * 1.2 + (i * Math.PI * 2) / 3;
        const cx = Math.round(PREVIEW_FOOT_X + Math.cos(angle) * 12);
        const cy = Math.round(PREVIEW_FOOT_Y - 18 + Math.sin(angle) * 6);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.sin(angle) * 0.25);
        ctx.drawImage(seal, -4, -5, 8, 10);
        ctx.restore();
      };
      for (let i = 0; i < 3; i++) {
        if (Math.sin(this.previewTime * 1.2 + (i * Math.PI * 2) / 3) < 0) {
          drawSeal(i);
        }
      }
      if (body) {
        ctx.drawImage(
          body,
          idleFrame * 64,
          0,
          64,
          64,
          PREVIEW_FOOT_X - 32,
          PREVIEW_FOOT_Y - 59,
          64,
          64,
        );
      }
      for (let i = 0; i < 3; i++) {
        if (Math.sin(this.previewTime * 1.2 + (i * Math.PI * 2) / 3) >= 0) {
          drawSeal(i);
        }
      }
      return;
    }

    // 射手三武器：身体层 + 独立瞄准武器层（偏移严格对齐 ShooterCharacter.ts）
    const weapon: ShooterWeapon =
      key === "shooter-laser"
        ? "laser"
        : key === "shooter-missile"
          ? "missile"
          : "charged";
    const body = this.sprites.shooterBody;
    const weapons = this.sprites.shooterWeapons;
    if (body) {
      ctx.drawImage(
        body,
        idleFrame * 64,
        0,
        64,
        64,
        PREVIEW_FOOT_X - 32,
        PREVIEW_FOOT_Y - 59,
        64,
        64,
      );
    }
    if (weapons) {
      ctx.drawImage(
        weapons,
        0,
        WEAPON_ROW_INDEX[weapon] * 24,
        32,
        24,
        PREVIEW_FOOT_X - 17,
        PREVIEW_FOOT_Y - 20,
        32,
        24,
      );
    }
  }

  /** 职业卡与武器卡属性全部源自 statBase 与武器配置，数值调整后自动同步。 */
  private renderProfessionStats(): void {
    const domainUnlocks = document.getElementById("domain-weapon-unlocks");
    if (domainUnlocks) {
      domainUnlocks.textContent = `领域武器 Lv.${DOMAIN_UNLOCK_LEVELS.slash} 解锁连斩，Lv.${DOMAIN_UNLOCK_LEVELS.void} 可让敌人停滞。领域值增强伤害、牵引和控制。`;
    }

    // 1. 一级职业选择页（射手 / 法师 / 战士）
    document
      .querySelectorAll<HTMLElement>("[data-prof-stats]")
      .forEach((container) => {
        const prof = container.dataset.profStats as "shooter" | "mage" | "warrior" | undefined;
        if (!prof) return;
        const primary =
          prof === "warrior"
            ? BUILD_BASE_STATS[WARRIOR_PREVIEW]
            : prof === "mage"
              ? BUILD_BASE_STATS["mage-arcane"]
              : BUILD_BASE_STATS["shooter-charged"];
        const secondary =
          prof === "warrior" && !KATANA_ENTRY_PAUSED
            ? BUILD_BASE_STATS["warrior-greatsword"]
            : prof === "mage"
              ? BUILD_BASE_STATS["mage-domain"]
              : null;

        container.innerHTML = STAT_META.map(({ key, label, icon }) => {
          const a = primary[key];
          const b = secondary ? secondary[key] : a;
          const text =
            secondary && a !== b
              ? `${a} / ${b}`
              : key === "defense" && !a
                ? "—"
                : String(a);
          const order = prof === "warrior" ? "太刀 / 大剑" : "元素使 / 坍缩领域";
          const hint = a === b ? "" : ` title="${order}"`;
          const peak = Math.max(a, b);
          const pct =
            STAT_MAX[key] > 0
              ? Math.max(0, Math.min(100, Math.round((peak / STAT_MAX[key]) * 100)))
              : 0;
          return (
            `<span class="prof-stat-block">` +
            `<span class="prof-stat"><span class="prof-stat-lbl">${renderIcon(icon, "1.05em")} ${esc(label)}</span><b><span data-prof="${prof}" data-stat="${key}"${hint}>${esc(text)}</span></b></span>` +
            `<span class="prof-bar"><i data-bar-prof="${prof}" data-bar-stat="${key}" data-empty="${pct === 0 ? "1" : "0"}" style="width:${pct}%"></i></span>` +
            `</span>`
          );
        }).join("");
      });

    // 2. 二级武器/流派选择页：四维进度条 + 真实配置摘要标签
    document
      .querySelectorAll<HTMLElement>("[data-build-stats]")
      .forEach((container) => {
        const buildKey = container.dataset.buildStats as PreviewKey | undefined;
        if (!buildKey || !(buildKey in BUILD_BASE_STATS)) return;
        const stats = BUILD_BASE_STATS[buildKey];
        container.innerHTML = STAT_META.map(({ key, label, icon }) => {
          const val = stats[key];
          const text = key === "defense" && !val ? "—" : String(val);
          const pct =
            STAT_MAX[key] > 0
              ? Math.max(0, Math.min(100, Math.round((val / STAT_MAX[key]) * 100)))
              : 0;
          return (
            `<span class="prof-stat-block">` +
            `<span class="prof-stat"><span class="prof-stat-lbl">${renderIcon(icon, "1.05em")} ${esc(label)}</span><b>${esc(text)}</b></span>` +
            `<span class="prof-bar"><i data-empty="${pct === 0 ? "1" : "0"}" style="width:${pct}%"></i></span>` +
            `</span>`
          );
        }).join("");
      });

    const shooterBase = statBase("shooter");
    element("charged-cycle").textContent = String(SPECIAL_SHOT_EVERY);
    const weaponMetaMap: Record<PreviewKey, string> = {
      "shooter-charged": `射程 ${shooterBase.attackRange} · 攻速 ${shooterBase.fireRate}/s`,
      "shooter-laser": `射程 ${shooterBase.attackRange} · 照射 ${LASER.duration} 秒 · 回充 ${LASER.recharge} 秒`,
      "shooter-missile": `装填 ${MISSILE.reload}s · 爆炸半径 ${MISSILE.mainRadius}`,
      "mage-arcane": `射程 ${MAGE_BALANCE.castRange} · 法阵半径 ${MAGE_BALANCE.circleRadius}`,
      "mage-domain": `射程 ${MAGE_BALANCE.castRange} · 每 ${DOMAIN.castInterval} 秒布场一次`,
      "warrior-katana": `射程 ${WARRIOR_BALANCE.styles.katana.range} · 攻速 ${WARRIOR_BALANCE.styles.katana.fireRate}/s`,
      "warrior-greatsword": `近战范围 ${WARRIOR_BALANCE.styles.greatsword.range} · 重斩伤害 ×${WARRIOR_BALANCE.heavyDamageMul}`,
    };
    document
      .querySelectorAll<HTMLElement>("[data-weapon-meta]")
      .forEach((el) => {
        const key = el.dataset.weaponMeta as PreviewKey | undefined;
        if (key && key in weaponMetaMap) {
          el.textContent = weaponMetaMap[key];
        }
      });
  }

  /** 首次选职业自动进入教程；已看过的职业直接正式开局。 */
  private startProfession(
    prof: "shooter" | "mage" | "warrior",
    warriorStyle?: WarriorStyle,
    shooterWeapon?: ShooterWeapon,
    mageWeapon?: MageWeapon,
  ): void {
    if (prof === "mage" && !mageWeapon) {
      this.openMageWeapon("start");
      return;
    }
    if (prof === "shooter" && !shooterWeapon) {
      this.openShooterWeapon("start");
      return;
    }
    if (prof === "warrior" && !warriorStyle) {
      this.openWarriorStyle("start");
      return;
    }
    const weapon = prof === "shooter" ? shooterWeapon : prof === "warrior" ? warriorStyle : mageWeapon;
    if (tutorialSeen(prof, weapon))
      this.core.startGame(
        prof,
        warriorStyle,
        shooterWeapon,
        mageWeapon,
        this.core.difficultyTier,
        this.core.fateTax,
      );
    else this.core.startTutorial(prof, warriorStyle, shooterWeapon, mageWeapon);
  }

  private openMageWeapon(mode: "start" | "tutorial"): void {
    this.magePickMode = mode;
    hide(mode === "start" ? "ov-prof-pick" : "ov-tutorial-pick");
    this.showChoices("ov-mage-weapon");
  }

  private closeMageWeapon(): void {
    hide("ov-mage-weapon");
    show(this.magePickMode === "start" ? "ov-prof-pick" : "ov-tutorial-pick");
    element(this.magePickMode === "start" ? "btn-pick-mage" : "btn-tutorial-mage").focus();
    this.syncPreviewLoop();
  }

  private chooseMageWeapon(weapon: MageWeapon): void {
    hide("ov-mage-weapon");
    this.syncPreviewLoop();
    if (this.magePickMode === "tutorial")
      this.startTutorialFor("mage", undefined, undefined, weapon);
    else this.startProfession("mage", undefined, undefined, weapon);
  }

  private openShooterWeapon(mode: "start" | "tutorial"): void {
    this.shooterPickMode = mode;
    hide(mode === "start" ? "ov-prof-pick" : "ov-tutorial-pick");
    this.showChoices("ov-shooter-weapon");
  }

  private closeShooterWeapon(): void {
    hide("ov-shooter-weapon");
    show(this.shooterPickMode === "start" ? "ov-prof-pick" : "ov-tutorial-pick");
    element(this.shooterPickMode === "start" ? "btn-pick-shooter" : "btn-tutorial-shooter").focus();
    this.syncPreviewLoop();
  }

  private chooseShooterWeapon(weapon: ShooterWeapon): void {
    hide("ov-shooter-weapon");
    this.syncPreviewLoop();
    if (this.shooterPickMode === "tutorial")
      this.startTutorialFor("shooter", undefined, weapon);
    else this.startProfession("shooter", undefined, weapon);
  }

  private openWarriorStyle(mode: "start" | "tutorial"): void {
    this.warriorPickMode = mode;
    hide(mode === "start" ? "ov-prof-pick" : "ov-tutorial-pick");
    this.showChoices("ov-warrior-style");
  }

  private closeWarriorStyle(): void {
    hide("ov-warrior-style");
  }

  /** 流派返回：回到打开它的上一层，而不是透出两层按钮。 */
  private backFromWarriorStyle(): void {
    this.closeWarriorStyle();
    show(
      this.warriorPickMode === "start" ? "ov-prof-pick" : "ov-tutorial-pick",
    );
    element(this.warriorPickMode === "start" ? "btn-pick-warrior" : "btn-tutorial-warrior").focus();
    this.syncPreviewLoop();
  }

  private chooseWarriorStyle(style: WarriorStyle): void {
    this.closeWarriorStyle();
    hide("ov-tutorial-pick");
    this.syncPreviewLoop();
    if (this.warriorPickMode === "tutorial")
      this.startTutorialFor("warrior", style);
    else this.startProfession("warrior", style);
  }

  /** 开始界面的教程入口：选择要练习的职业，可重看。 */
  private openTutorialPick(): void {
    if (this.core.state !== "start") return;
    this.disarmNewGame();
    this.showChoices("ov-tutorial-pick");
  }

  private closeTutorialPick(): void {
    hide("ov-tutorial-pick");
    element("btn-tutorial").focus();
    this.syncPreviewLoop();
  }

  private startTutorialFor(
    prof: "shooter" | "mage" | "warrior",
    warriorStyle?: WarriorStyle,
    shooterWeapon?: ShooterWeapon,
    mageWeapon?: MageWeapon,
  ): void {
    if (prof === "mage" && !mageWeapon) {
      this.openMageWeapon("tutorial");
      return;
    }
    if (prof === "shooter" && !shooterWeapon) {
      this.openShooterWeapon("tutorial");
      return;
    }
    hide("ov-tutorial-pick");
    this.syncPreviewLoop();
    this.core.startTutorial(prof, warriorStyle, shooterWeapon, mageWeapon);
    // startTutorial 同步重置视图。只有从主菜单主动进入的练习才返回菜单。
    this.manualPractice = true;
  }

  openShadowPractice(lesson: ShadowLesson = this.shadowLesson): void {
    if (!SHADOW_PRACTICE_ENABLED) return;
    this.shadowLesson = lesson;
    startShadowPractice(this.core, lesson);
    this.shadowPicker?.querySelectorAll("button").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.lesson === lesson));
    });
    this.manualPractice = true;
  }

  private nextLesson(): boolean {
    if (this.core.tutorialMode && hasKatanaShadow(this.core)) {
      this.openShadowPractice();
      return true;
    }
    return this.core.advanceTutorial();
  }

  /** 跳过与完成均记录该职业教程已看。 */
  private skipTutorial(): void {
    this.completeTutorial();
  }

  private finishTutorialRun(): void {
    const prof = this.core.tutorialProf ?? this.core.prof;
    if (this.core.tutorialStep < tutorialTotalSteps(prof, this.core.mageWeapon)) return;
    this.completeTutorial();
  }

  /** 用下一波键推进教程，跳过键结束练习。手动练习结束后回主菜单，开局引导结束后正式开局。 */
  handleTutorialKey(key: string): boolean {
    if (key === this.core.keybinds.nextWave) return this.tutorialCommand("advance");
    if (key === this.core.keybinds.skipTutorial) return this.tutorialCommand("skip");
    return false;
  }

  tutorialCommand(action: "advance" | "skip"): boolean {
    if (!this.core.tutorialMode || this.core.state !== "play") return false;
    const prof = this.core.tutorialProf ?? this.core.prof;
    const total = tutorialTotalSteps(prof, this.core.mageWeapon);
    // 最后一步的去向与 HUD 按钮一致。
    if (this.core.tutorialStep >= total) {
      if (action === "advance") {
        this.finishTutorialRun();
        return true;
      }
      return false;
    }
    if (action === "advance") {
      if (!this.core.tutorialStepReady && !hasKatanaShadow(this.core)) return false;
      return this.nextLesson();
    }
    this.skipTutorial();
    return true;
  }

  private completeTutorial(): void {
    if (!this.core.tutorialMode || this.core.state !== "play") return;
    const prof = this.core.tutorialProf ?? this.core.prof;
    const { shooterWeapon, warriorStyle, mageWeapon } = this.core;
    const weapon = prof === "shooter" ? shooterWeapon : prof === "warrior" ? warriorStyle : mageWeapon;
    if (prof !== "common" && !hasKatanaShadow(this.core)) markTutorialSeen(prof, weapon);
    this.tutorialSig = "";
    if (this.manualPractice) this.onExitPractice();
    else this.core.finishTutorial();
  }

  /** 每帧同步练习场顶部的教程 HUD（不挡操作）。 */
  syncTutorial(): void {
    const hud =
      this.tutorialHudEl ??
      (this.tutorialHudEl = document.getElementById("tutorial-hud"));
    if (!hud) return;
    if (!this.core.tutorialMode) {
      if (!hud.classList.contains("hidden")) hud.classList.add("hidden");
      this.tutorialSig = "";
      return;
    }
    const prof = this.core.tutorialProf ?? this.core.prof;
    const step = this.core.tutorialStep;
    const total = tutorialTotalSteps(prof, this.core.mageWeapon);
    const kb = this.core.keybinds;
    const shadow = hasKatanaShadow(this.core);
    hud.classList.toggle("art-running", shadow && !!this.core.ultimate.shadow);
    const progress = shadow ? this.shadowProgress()
      : this.core.tutorialStepReady ? "" : this.lessonHint(prof, step);
    const sig = `${shadow}:${this.shadowLesson}:${prof}:${this.core.mageWeapon}:${this.core.shooterWeapon}:${this.core.warriorStyle}:${step}:${this.core.tutorialStepReady}:${this.manualPractice}:${currentInput()}:${kb.up}:${kb.down}:${kb.left}:${kb.right}:${kb.dash}:${kb.skill}:${kb.ultimate}:${kb.finish}:${kb.pause}:${kb.stats}:${kb.nextWave}:${kb.skipTutorial}`;
    // 进度变化只更新标题，保持教程按钮与键盘焦点稳定。
    if (sig === this.tutorialSig && progress === this.lessonProgress) return;
    this.lessonProgress = progress;
    const content = shadow ? this.shadowContent() : this.tutorialContent(prof, step);
    element("tutorial-title").textContent = progress ? `${content.title} · ${progress}` : content.title;
    if (sig === this.tutorialSig) return;
    this.tutorialSig = sig;
    hud.classList.remove("hidden");

    hud.classList.toggle("shadow-lesson", shadow);
    hud.classList.toggle("has-art", shadow && !!this.core.ultimate.art);
    const course = isDomain(this.core) ? "领域师教程" : "新手教程";
    element("tutorial-step").textContent =
      shadow ? (this.core.ultimate.art ? "残影练习 · 终极试招" : "残影练习 · 起手满势") : step >= total
        ? course
        : `${course} · ${step + 1} / ${total}${this.core.tutorialStepReady ? " · 已达成" : ""}`;

    const next = keycap(keyLabel(kb.nextWave), PAD.accept);
    element("tutorial-body").textContent = this.manualPractice && step >= total
      ? "返回主菜单后，已有的冒险进度会保留。"
      : content.body;
    element("btn-tutorial-skip").innerHTML =
      (this.manualPractice ? "结束练习" : "跳过教程") + keycap(keyLabel(kb.skipTutorial), PAD.back);
    element("btn-tutorial-start").innerHTML =
      (this.manualPractice ? "返回主菜单" : "开始正式战斗") + next;
    element("btn-tutorial-next").innerHTML = (shadow ? "再练一次" : "下一步") + next;
    element("btn-tutorial-next").classList.toggle(
      "hidden",
      !shadow && !(this.core.tutorialStepReady && step < total),
    );
    element("btn-tutorial-stats").classList.toggle(
      "hidden",
      !(isDomain(this.core) && step === DS.growth),
    );
    element("btn-tutorial-skip").classList.toggle("hidden", step >= total);
    element("btn-tutorial-start").classList.toggle("hidden", step < total);
  }

  private shadowProgress(): string {
    const g = this.core;
    if (this.shadowLesson === "weave" || this.shadowLesson === "swap") {
      const art = g.ultimate.shadow;
      const damage = this.shadowLesson === "weave" ? g.dmgBy.shadowWeave : g.dmgBy.shadowSwap;
      if (g.tutorialStepReady) return `本次终极 ${damage ?? 0} 伤害`;
      if (!art) return "准备开招";
      if (art.waiting) return art.returnBlock(g) || "可回身，也可等影子来";
      if (art.motion) return art.motion.body ? "真身回冲" : "影子出击";
      const { rounds, period } = WARRIOR_BALANCE.shadow.weave;
      return `第 ${Math.min(rounds, Math.floor(art.step / period) + 1)} 轮 · 伤害 ${damage ?? 0}`;
    }
    const rewind = this.shadowLesson === "return" || this.shadowLesson === "both";
    if (!g.warriorIaiEventSeq) {
      if (!rewind) return "向右出刀";
      const distance = g.player.x - g.tutorialStartX;
      if (distance < 62) return "先跑过两只正桩";
      return distance <= 108 ? "现在向右出刀" : "向右出刀看回程";
    }
    const rows = ["突斩 " + (g.dmgBy.shadowRush ?? 0)];
    if (rewind) rows.push("回斩 " + (g.dmgBy.shadowReturn ?? 0));
    if (this.shadowLesson === "sever" || this.shadowLesson === "both")
      rows.push("斩影 " + (g.dmgBy.shadowSever ?? 0));
    return rows.join(" · ");
  }

  private shadowContent() {
    const key = this.touchPractice ? "「居合」" : actionLabel(this.core.keybinds, "skill");
    const right = currentInput() === "keyboard" ? "按住 D" : "向右推左摇杆";
    const preview = `${right} 跑过前两桩，看到「现在向右出刀」时按 ${key}，再松开方向。`;
    const ult = this.touchPractice ? "终极键" : actionLabel(this.core.keybinds, "ultimate");
    const finish = this.touchPractice ? "「回身」" : actionLabel(this.core.keybinds, "finish");
    const hints: Record<ShadowLesson, string> = {
      core: `松开方向按 ${key}。真身停下后，紫色分身会继续向前斩中远桩。`,
      return: preview + "回斩从脚下直切旧影。",
      sever: `松开方向按 ${key}。分身钩回三道地影，斩断时三只侧桩受伤。`,
      both: preview + "直切旧影，前方钩三只。",
      weave: `按 ${ult} 开阵，移动引导双影。每轮起冲时锁定交点，随后可以冲刺离开。`,
      swap: `按 ${ult} 留刀，${right}。${WARRIOR_BALANCE.shadow.swap.wait * FIXED_STEP} 秒内按 ${finish} 回身，距离不限。到期未回身，影子会冲到你身边环斩。`,
    };
    return { title: SHADOW_LESSONS[this.shadowLesson], body: hints[this.shadowLesson] };
  }

  private lessonProgress = "";

  private lessonHint(prof: string, step: number): string {
    const g = this.core;
    if (prof === "shooter" && (step === 2 || step === 3)) {
      const { current, goal, atRange, tooFar } = shooterLessonProgress(g);
      if (step === 2) return tooFar ? "靠近史莱姆" : "";
      const distance = tooFar ? "靠近史莱姆" : atRange ? "保持距离" : "后退一点";
      const count = g.shooterWeapon === "laser"
        ? `${(Math.floor(current * 10) / 10).toFixed(1)} / ${goal} 秒`
        : `${current} / ${goal} ${g.shooterWeapon === "missile" ? "轮" : "次"}`;
      return `${distance} · ${count}`;
    }
    if (isDomain(g)) {
      // 和 updateTutorial 的达成条件一致。同一刻命中多个目标只计一次。
      if (step === DS.field) return `持续伤害 ${g.tutorialDomain.fieldTicks} / 3 次`;
      if (step === DS.slash) return `命中 ${g.tutorialDomain.slashTicks} / 5 轮`;
    }
    if (prof === "warrior" && step === 4) {
      return g.warriorStyle === "katana"
        ? `势 ${g.warriorIaiStacks}/${WARRIOR_BALANCE.iai.cap}`
        : greatswordHeavyHint(g);
    }
    return "";
  }
  private get touchPractice(): boolean {
    return currentInput() === "touch";
  }

  private tutorialContent(
    prof: string,
    step: number,
  ): { title: string; body: string } {
    const kb = this.core.keybinds;
    if (step === 0)
      return {
        title: "移动",
        body: this.touchPractice
          ? "拖动左下角的摇杆移动，松手停下。"
          : isPad(currentInput()) ? "推左摇杆移动，松开停下。十字键用于菜单。" : "按 W / A / S / D 移动，松开停下。方向键用于菜单。",
      };
    if (step === 1)
      return {
        title: "冲刺",
        body: this.touchPractice
          ? "用摇杆选方向，点右侧「冲刺」。冲刺时短暂无敌。"
          : `按 ${actionLabel(kb, "dash")} 沿最近的移动方向冲刺。也可先按住方向选路，冲刺时短暂无敌。`,
      };
    if (isDomain(this.core)) {
      if (step === DS.field)
        return {
          title: "自动布场",
          body: "留在绿色史莱姆附近。领域会把圈内的敌人拉向中心，持续造成伤害。",
        };
      if (step === DS.collapse)
        return {
          title: "三个领域合成黑洞 · 命中史莱姆",
          body: "实战中，只有黑洞形成时伤敌才给武器经验。每个黑洞最多 1 点。",
        };
      if (step === DS.slash)
        return {
          title: `斩击领域 · 武器 Lv.${DOMAIN_UNLOCK_LEVELS.slash}`,
          body: "观察圈内的刀光。领域和黑洞都能连斩，同时打中多只也只算一轮。",
        };
      if (step === DS.void)
        return {
          title: `无量空处 · 武器 Lv.${DOMAIN_UNLOCK_LEVELS.void} · 圈内过载`,
          body: "青白标记表示停滞，不能行动也不受牵引。精英停滞较短，首领免疫停滞。",
        };
      if (step === DS.growth)
        return {
          title: "查看属性 · 领域值",
          body: `${this.touchPractice ? "" : `按 ${actionLabel(kb, "stats")} 或`}点「查看属性」，找到「领域值」后关闭面板。领域值从 ${DOMAIN.valueBase} 起，最高 ${DOMAIN.valueCap}，提高伤害、牵引和控制效果。`,
        };
      if (step === DS.gems)
        return {
          title: "靠近蓝色经验球 · 人物经验",
          body: "人物升级提升基础伤害、生命、施法速度和领域值。捡球不会增加武器经验。",
        };
      return {
        title: "领域师教程完成",
        body: "正式战斗从武器 Lv.1 开始。让敌人留在圈内，等三个领域收拢。",
      };
    }
    const greatsword = prof === "warrior" && this.core.warriorStyle === "greatsword";
    if (step === 2 && greatsword)
      return {
        title: "自动挥砍",
        body: "靠近绿色史莱姆，大剑会自动朝最近的目标挥砍。练习用的史莱姆不会反击。",
      };
    if (step === 2 && prof === "shooter")
      return {
        title: "自动射击",
        body: "你会自动攻击射程内的绿色史莱姆。下一步与它相隔至少六成射程。",
      };
    if (step === 2)
      return {
        title: "自动攻击",
        body: "靠近绿色史莱姆就会自动攻击。练习场的史莱姆不会反击。",
      };
    if (step === 3) {
      if (prof === "mage")
        return {
          title: "火焰法阵 · 一次打中至少 2 只史莱姆",
          body: "练习用火，正式开局再选元素。实战每完成一次施法，法杖经验 +1。",
        };
      if (prof === "warrior")
        return {
          title: "贴身挥砍",
          body: greatsword
            ? "靠近中间的史莱姆，一刀打中至少 2 只。一次打中多只也只算挥了 1 刀。"
            : "靠近中间的史莱姆，让扇形挥砍一次打中至少 2 只。",
        };
      if (this.core.shooterWeapon === "missile")
        return {
          title: "主弹爆炸",
          body: "实战中主弹炸伤敌人才得武器经验，一轮打中多只也只得 1 点。",
        };
      if (this.core.shooterWeapon === "laser")
        return {
          title: "激光照射",
          body: `初始照射 ${LASER.duration} 秒，回充 ${LASER.recharge} 秒。实战主光束照中敌人每秒得 ${LASER.xpPerSecond} 点武器经验，电容延长的照射也计入。`,
        };
      return {
        title: "强化弹直击",
        body: `每 ${SPECIAL_SHOT_EVERY} 枪强化一次。强化弹直击每伤到一只敌人，武器经验 +1，穿透后也算。`,
      };
    }
    if (prof === "warrior" && step === 4) {
      return this.core.warriorStyle === "katana"
        ? {
            title: "势与居合",
            body: `移动或挥砍命中史莱姆，积满 ${WARRIOR_BALANCE.iai.cap} 层势即可过关。实战中脚下势条开始呼吸时，${this.touchPractice ? "点「居合」" : `按 ${actionLabel(kb, "skill")}`}释放居合。普通冲刺保留势。`,
          }
        : {
            title: "保持近身",
            body: `用第 ${WARRIOR_BALANCE.heavyEvery} 刀重斩击中史莱姆。伤害 ×${WARRIOR_BALANCE.heavyDamageMul}，范围 +${Math.round((WARRIOR_BALANCE.heavyRangeMul - 1) * 100)}%。学会「破甲」还能降低护甲。`,
          };
    }
    if (greatsword && step === tutorialGemStep(prof, this.core.mageWeapon))
      return {
        title: "拾取经验球",
        body: "靠近蓝色经验球提升人物等级。大剑没有单独等级，开局和第 2 波后可选天赋。",
      };
    if (step === tutorialGemStep(prof, this.core.mageWeapon))
      return {
        title: "靠近蓝色经验球 · 人物经验",
        body: "升级提升人物属性和抽卡品质。每次休整强化一次，首领波再加一次。",
      };
    return {
      title: "教程完成",
      body: "选择「开始正式战斗」进入新局，练习进度不会带入。",
    };
  }
}
