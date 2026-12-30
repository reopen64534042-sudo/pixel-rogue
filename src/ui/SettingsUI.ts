import { getLocale, setLocale, t, isEn, pickText, getLocaleLastError } from "../i18n";
import { BATTLE_BUTTONS, isPad, padLabel } from "../input/controls";
import { PAD } from "../input/GamepadSource";
import { currentInput, padCap } from "./inputHints";
import type { GameCore } from "../game/core/GameCore";
import {
  DEFAULT_KEYBINDS,
  KEY_ACTIONS,
  findKeyConflict,
  getKeyBindingsLastError,
  isBindableKey,
  keyLabel,
  keyForEvent,
  saveKeyBindings,
  type KeyAction,
} from "../game/data/keybindings";
import { AudioSettingsUI } from "./AudioSettingsUI";
import { DisplaySettingsUI } from "./DisplaySettingsUI";
import { element, trapTabFocus } from "./dom";
import { hide, show } from "./uiShared";

export class SettingsUI {
  /** 设置菜单 / 键位子窗口 / 改键捕获态（v79，v81 拆子窗口） */
  private settingsOpen = false;
  private readonly audioSettings: AudioSettingsUI;
  private readonly displaySettings: DisplaySettingsUI;
  private settingsOrigin: HTMLElement | null = null;
  private keybindsOpen = false;
  private captureAction: KeyAction | null = null;
  private settingsHint = "";

  constructor(
    private readonly core: GameCore,
    private readonly onKeybindsChanged: () => void,
  ) {
    this.audioSettings = new AudioSettingsUI(core.audio);
    this.displaySettings = new DisplaySettingsUI();
  }

  get isOpen(): boolean {
    return this.settingsOpen;
  }

  get isKeybindsOpen(): boolean {
    return this.keybindsOpen;
  }

  get isCapturing(): boolean {
    return this.captureAction !== null;
  }

  onLocaleChanged(): void {
    for (const code of ["zh-CN", "en"] as const) {
      const button = element(code === "en" ? "btn-lang-en" : "btn-lang-zh");
      button.setAttribute("aria-pressed", String(getLocale() === code));
      button.classList.toggle("is-active", getLocale() === code);
    }
    if (this.keybindsOpen) {
      this.settingsHint = "";
      this.renderKeybindings();
    }
    this.audioSettings.onLocaleChanged();
    this.displaySettings.onLocaleChanged();
  }

  bind(): void {
    this.onLocaleChanged();
    for (const code of ["zh-CN", "en"] as const) {
      element(code === "en" ? "btn-lang-en" : "btn-lang-zh").onclick = () => {
        const saved = setLocale(code);
        element("settings-lang-hint").textContent = t(saved ? "settings.langSaved" : "settings.langError");
      };
    }
    element("btn-pause-settings").onclick = () => this.open();
    element("btn-settings-audio").onclick = () => this.audioSettings.open();
    element("btn-settings-display").onclick = () => this.displaySettings.open();
    element("btn-settings-keys").onclick = () => this.openKeybinds();
    element("btn-keyreset").onclick = () => {
      this.core.keybinds = { ...DEFAULT_KEYBINDS };
      const saved = saveKeyBindings(this.core.keybinds);
      this.captureAction = null;
      this.settingsHint = saved ? pickText("已恢复默认键位", "Defaults restored") : pickText("恢复默认仅本次有效，未覆盖原设置", "Session only. Original settings kept.");
      this.renderKeybindings();
      this.onKeybindsChanged();
    };
    element("btn-keybinds-back").onclick = () => this.closeKeybinds();
    element("btn-settings-close").onclick = () => this.close();
  }

  /** 开始界面与暂停界面共用设置菜单；具体设置项走子窗口。 */
  open(): void {
    element("settings-lang-hint").textContent = getLocaleLastError() ? t("settings.langError") : "";
    if (this.core.state !== "pause" && this.core.state !== "start") return;
    this.settingsOrigin =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.audioSettings.close();
    this.displaySettings.close();
    this.settingsOpen = true;
    this.keybindsOpen = false;
    this.captureAction = null;
    hide("ov-keybinds");
    show("ov-settings");
    element("btn-settings-audio").focus();
  }

  close(): void {
    this.audioSettings.close();
    this.displaySettings.close();
    hide("ov-input");
    this.settingsOpen = false;
    this.keybindsOpen = false;
    this.captureAction = null;
    hide("ov-keybinds");
    hide("ov-settings");
    this.settingsOrigin?.focus();
    this.settingsOrigin = null;
  }

  resetState(): void {
    this.audioSettings.close();
    this.displaySettings.close();
    hide("ov-input");
    this.hideOverlays();
    this.settingsOpen = false;
    this.keybindsOpen = false;
    this.captureAction = null;
  }

  hideOverlays(): void {
    hide("ov-settings");
    hide("ov-keybinds");
  }

  dismissAudio(): boolean {
    if (!this.audioSettings.isOpen) return false;
    this.audioSettings.close(true);
    return true;
  }

  dismissDisplay(): boolean {
    if (!this.displaySettings.isOpen) return false;
    this.displaySettings.close(true);
    return true;
  }

  dismissWindow(): boolean {
    if (this.captureAction) {
      this.captureAction = null;
      this.settingsHint = pickText("已取消", "Cancelled");
      this.renderKeybindings();
      return true;
    }
    if (this.settingsOpen && !element("ov-input").classList.contains("hidden")) {
      hide("ov-input");
      element("btn-settings-input").focus();
      return true;
    }
    if (this.keybindsOpen) {
      this.closeKeybinds();
      return true;
    }
    if (this.settingsOpen) {
      this.close();
      return true;
    }
    return false;
  }

  dispose(): void {
    element("btn-lang-zh").onclick = null;
    element("btn-lang-en").onclick = null;
    this.audioSettings.dispose();
    this.displaySettings.dispose();
  }

  /**
   * 设置面板/改键捕获的按键入口（GameScene 在游戏按键处理前调用）。
   * 返回 true 表示本事件已被设置面板消费，游戏不再处理。
   */
  handleKey(event: KeyboardEvent): boolean {
    if (this.audioSettings.handleKey(event)) return true;
    if (this.displaySettings.handleKey(event)) return true;
    if (this.settingsOpen && !element("ov-input").classList.contains("hidden")) {
      if (event.key === "Escape") {
        event.preventDefault();
        this.dismissWindow();
      }
      trapTabFocus(event, element("ov-input"));
      return true;
    }
    if (!this.settingsOpen && !this.keybindsOpen && !this.captureAction)
      return false;
    if (this.captureAction) {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return true;
      if (event.key === "Escape") {
        this.dismissWindow();
        return true;
      }
      const key = keyForEvent(event);
      if (!isBindableKey(key, this.captureAction)) {
        this.settingsHint = pickText("固定操作或系统保留键，请换一个", "Fixed or reserved key. Try another.");
        this.renderKeybindings();
        return true;
      }
      const conflict = findKeyConflict(
        this.core.keybinds,
        key,
        this.captureAction,
      );
      if (conflict) {
        const name =
          KEY_ACTIONS.find((item) => item.action === conflict)?.label ??
          conflict;
        this.settingsHint = t("keybinds.used", { name: isEn() ? t(`keybinds.${conflict}`) : name });
        this.renderKeybindings();
        return true;
      }
      this.core.keybinds = {
        ...this.core.keybinds,
        [this.captureAction]: key,
      };
      const saved = saveKeyBindings(this.core.keybinds);
      this.captureAction = null;
      this.settingsHint = saved ? pickText("已保存", "Saved") : pickText("未能保存，仅本次有效，原设置已保留", "Session only. Original settings kept.");
      this.renderKeybindings();
      this.onKeybindsChanged();
      return true;
    }
    // 设置/键位子窗口打开但未捕获：吞掉所有游戏键；Esc 逐层返回。
    trapTabFocus(event, element(this.keybindsOpen ? "ov-keybinds" : "ov-settings"));
    if (event.key === "Escape") {
      event.preventDefault();
      this.dismissWindow();
    }
    return true;
  }

  /** 设置子窗口：键位。 */
  private openKeybinds(): void {
    if (!this.settingsOpen) return;
    this.keybindsOpen = true;
    this.captureAction = null;
    this.settingsHint = getKeyBindingsLastError() ? pickText("原设置读取或保存失败，已保留原数据", "Settings unavailable. Original data kept.") : "";
    this.renderKeybindings();
    show("ov-keybinds");
    element("keybind-list").querySelector("button")?.focus();
  }

  private closeKeybinds(): void {
    this.keybindsOpen = false;
    this.captureAction = null;
    hide("ov-keybinds");
    element("btn-settings-keys").focus();
  }

  /** 手柄映射只读。切换设备时保留行、当前焦点与改键捕获状态。 */
  syncPadLabels(): void {
    if (!this.keybindsOpen) return;
    const device = currentInput();
    const cancel = isPad(device) ? padLabel(device, PAD.back) : "Esc";
    const prompt = this.captureAction ? t("keybinds.capture", { cancel })
      : isPad(device) ? pickText("手柄按键固定 · 右侧可改键盘按键", "Gamepad controls are fixed. Edit keys on the right.") : pickText("选择动作后按下新键 · Esc 取消", "Pick an action, then a key. Esc cancels.");
    element("keybind-hint").textContent = this.settingsHint || prompt;
    for (const node of element("keybind-list").querySelectorAll<HTMLElement>("[data-pad-action]")) {
      const action = KEY_ACTIONS.find(item => item.action === node.dataset.padAction)?.action;
      if (!action) continue;
      const bit = action === "nextWave" ? PAD.accept : BATTLE_BUTTONS[action];
      node.innerHTML = isPad(device) ? padCap(device, bit) : "";
    }
  }

  /** 重建设置列表；捕获中的动作显示「按下新键...」。 */
  private renderKeybindings(): void {
    const box = element("keybind-list");
    const focused = document.activeElement;
    const actionToFocus = focused instanceof HTMLElement && box.contains(focused)
      ? focused.dataset.action : this.captureAction;
    box.innerHTML = "";
    for (const { action, label: original } of KEY_ACTIONS) {
      const label = isEn() ? t(`keybinds.${action}`) : original;
      const row = document.createElement("div");
      row.className = "keybind-row";
      const name = document.createElement("span");
      name.className = "keybind-name";
      name.textContent = label + (!import.meta.env.DEV && action.startsWith("secondary") ? pickText(" · 预留", " · Reserved") : "");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.action = action;
      btn.className =
        "keybind-btn" + (this.captureAction === action ? " capturing" : "");
      btn.textContent =
        this.captureAction === action
          ? pickText("按下新键...", "Press a Key")
          : keyLabel(this.core.keybinds[action]);
      btn.setAttribute("aria-label", `${label} · ${btn.textContent}`);
      btn.onclick = () => {
        this.captureAction = action;
        this.settingsHint = "";
        this.renderKeybindings();
      };
      const pad = document.createElement("span");
      pad.dataset.padAction = action;
      row.append(name, pad, btn);
      box.appendChild(row);
      if (actionToFocus === action) btn.focus({ preventScroll: true });
    }
    this.syncPadLabels();
  }
}
