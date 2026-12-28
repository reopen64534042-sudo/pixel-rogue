import type { GameCore } from "../game/core/GameCore";
import {
  DEFAULT_KEYBINDS,
  KEY_ACTIONS,
  findKeyConflict,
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

  bind(): void {
    element("btn-pause-settings").onclick = () => this.open();
    element("btn-settings-audio").onclick = () => this.audioSettings.open();
    element("btn-settings-display").onclick = () => this.displaySettings.open();
    element("btn-settings-keys").onclick = () => this.openKeybinds();
    element("btn-keyreset").onclick = () => {
      this.core.keybinds = { ...DEFAULT_KEYBINDS };
      saveKeyBindings(this.core.keybinds);
      this.captureAction = null;
      this.settingsHint = "已恢复默认键位";
      this.renderKeybindings();
      this.onKeybindsChanged();
    };
    element("btn-keybinds-back").onclick = () => this.closeKeybinds();
    element("btn-settings-close").onclick = () => this.close();
  }

  /** 开始界面与暂停界面共用设置菜单；具体设置项走子窗口。 */
  open(): void {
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
      this.settingsHint = "已取消";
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
      if (!isBindableKey(key)) {
        this.settingsHint = "这个键被保留，请换一个";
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
        this.settingsHint = `已被「${name}」使用`;
        this.renderKeybindings();
        return true;
      }
      this.core.keybinds = {
        ...this.core.keybinds,
        [this.captureAction]: key,
      };
      saveKeyBindings(this.core.keybinds);
      this.captureAction = null;
      this.settingsHint = "已保存 · 方向键与 Esc 始终可用";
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
    this.settingsHint = "点击按键后按下新键 · Esc 取消 · 方向键与 Esc 始终可用";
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

  /** 重建设置列表；捕获中的动作显示「按下新键...」。 */
  private renderKeybindings(): void {
    const box = element("keybind-list");
    const focused = document.activeElement;
    const actionToFocus = focused instanceof HTMLElement && box.contains(focused)
      ? focused.dataset.action : this.captureAction;
    box.innerHTML = "";
    for (const { action, label } of KEY_ACTIONS) {
      const row = document.createElement("div");
      row.className = "keybind-row";
      const name = document.createElement("span");
      name.className = "keybind-name";
      name.textContent = label;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.action = action;
      btn.className =
        "keybind-btn" + (this.captureAction === action ? " capturing" : "");
      btn.textContent =
        this.captureAction === action
          ? "按下新键..."
          : keyLabel(this.core.keybinds[action]);
      btn.setAttribute("aria-label", `${label}，${btn.textContent}`);
      btn.onclick = () => {
        this.captureAction = action;
        this.settingsHint = "按下新键 · Esc 取消";
        this.renderKeybindings();
      };
      row.appendChild(name);
      row.appendChild(btn);
      box.appendChild(row);
      if (actionToFocus === action) btn.focus({ preventScroll: true });
    }
    element("keybind-hint").textContent = this.settingsHint;
  }
}
