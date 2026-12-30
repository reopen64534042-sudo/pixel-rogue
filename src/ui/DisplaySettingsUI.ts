import { pickText } from "../i18n";
import {
  getDisplayPreferences,
  getDisplaySettingsError,
  resetDisplayPreferences,
  subscribeDisplayPreferences,
  updateDisplayPreferences,
  type DamageNumberMode,
  type DisplayPreferences,
  type ScaleMode,
  type ShakeStrength,
} from "../services/DisplaySettings";
import { element, trapTabFocus } from "./dom";

const SCALE_CONTROLS = [
  { mode: "fit", id: "btn-display-scale-fit" },
  { mode: "integer", id: "btn-display-scale-integer" },
] as const satisfies readonly { mode: ScaleMode; id: string }[];

const SHAKE_CONTROLS = [
  { strength: 0, id: "btn-display-shake-0" },
  { strength: 0.5, id: "btn-display-shake-50" },
  { strength: 1, id: "btn-display-shake-100" },
] as const satisfies readonly { strength: ShakeStrength; id: string }[];

const DAMAGE_CONTROLS = [
  { mode: "all", id: "btn-display-dmg-all" },
  { mode: "important", id: "btn-display-dmg-important" },
  { mode: "off", id: "btn-display-dmg-off" },
] as const satisfies readonly { mode: DamageNumberMode; id: string }[];

const OPACITY_MIN_PERCENT = 30;
const OPACITY_MAX_PERCENT = 100;

/** DOM-only display & accessibility settings panel; state lives in DisplaySettings. */
export class DisplaySettingsUI {
  private readonly overlay = element("ov-display");
  private readonly opacityInput = element("display-ally-fx-opacity") as HTMLInputElement;
  private readonly unsubscribe: () => void;

  constructor() {
    for (const { mode, id } of SCALE_CONTROLS) {
      element(id).onclick = () => this.update({ scaleMode: mode });
    }
    for (const { strength, id } of SHAKE_CONTROLS) {
      element(id).onclick = () => this.update({ shakeStrength: strength });
    }
    for (const { mode, id } of DAMAGE_CONTROLS) {
      element(id).onclick = () => this.update({ damageNumbers: mode });
    }
    this.opacityInput.oninput = () => {
      const percent = Number(this.opacityInput.value);
      const clamped = Math.min(OPACITY_MAX_PERCENT, Math.max(OPACITY_MIN_PERCENT, percent));
      this.update({ allyFxOpacity: clamped / 100 });
    };
    element("btn-display-high-contrast").onclick = () => {
      const current = getDisplayPreferences();
      this.update({ highContrastTelegraph: !current.highContrastTelegraph });
    };
    element("btn-display-low-hp").onclick = () => {
      const current = getDisplayPreferences();
      this.update({ lowHpVignette: !current.lowHpVignette });
    };
    element("btn-display-reset").onclick = () => {
      resetDisplayPreferences();
      this.render();
    };
    element("btn-display-back").onclick = () => this.close(true);
    this.unsubscribe = subscribeDisplayPreferences(() => {
      if (this.isOpen) this.render();
    });
  }

  get isOpen(): boolean {
    return !this.overlay.classList.contains("hidden");
  }

  open(): void {
    this.render();
    this.overlay.classList.remove("hidden");
    element("btn-display-scale-fit").focus();
  }

  close(restoreFocus = false): void {
    this.overlay.classList.add("hidden");
    if (restoreFocus) element("btn-settings-display").focus();
  }

  private update(patch: Partial<DisplayPreferences>): void {
    updateDisplayPreferences({ ...getDisplayPreferences(), ...patch });
    this.render();
  }

  private setPressed(id: string, active: boolean): void {
    const node = element(id);
    node.setAttribute("aria-pressed", String(active));
    node.classList.toggle("is-active", active);
  }

  onLocaleChanged(): void {
    if (this.isOpen) this.render();
  }

  private render(): void {
    const prefs = getDisplayPreferences();
    for (const { mode, id } of SCALE_CONTROLS) {
      this.setPressed(id, prefs.scaleMode === mode);
    }
    for (const { strength, id } of SHAKE_CONTROLS) {
      this.setPressed(id, prefs.shakeStrength === strength);
    }
    for (const { mode, id } of DAMAGE_CONTROLS) {
      this.setPressed(id, prefs.damageNumbers === mode);
    }
    const percent = Math.round(prefs.allyFxOpacity * 100);
    const fill = Math.round(
      ((percent - OPACITY_MIN_PERCENT) / (OPACITY_MAX_PERCENT - OPACITY_MIN_PERCENT)) * 100,
    );
    this.opacityInput.value = String(percent);
    this.opacityInput.setAttribute("aria-valuetext", `${percent}%`);
    this.opacityInput.style.setProperty("--audio-fill", `${fill}%`);
    element("display-ally-fx-opacity-value").textContent = `${percent}%`;

    const highContrastBtn = element("btn-display-high-contrast");
    highContrastBtn.textContent = prefs.highContrastTelegraph ? pickText("已开启", "On") : pickText("已关闭", "Off");
    highContrastBtn.setAttribute("aria-pressed", String(prefs.highContrastTelegraph));
    highContrastBtn.classList.toggle("is-active", prefs.highContrastTelegraph);

    const lowHpBtn = element("btn-display-low-hp");
    lowHpBtn.textContent = prefs.lowHpVignette ? pickText("已开启", "On") : pickText("已关闭", "Off");
    lowHpBtn.setAttribute("aria-pressed", String(prefs.lowHpVignette));
    lowHpBtn.classList.toggle("is-active", prefs.lowHpVignette);

    const error = getDisplaySettingsError();
    const hint = element("display-save-hint");
    hint.textContent = error
      ? pickText("本地设置无法读取或保存 · 当前调整仍在本次打开期间生效", "Storage unavailable. Changes last this session.")
      : pickText("调整立即生效，自动保存到此浏览器", "Changes apply now and save in this browser.");
    hint.classList.toggle("is-error", Boolean(error));
    hint.title = error ?? "";
  }

  handleKey(event: KeyboardEvent): boolean {
    if (!this.isOpen) return false;
    if (event.key === "Escape") {
      event.preventDefault();
      this.close(true);
    } else {
      trapTabFocus(event, this.overlay);
    }
    return true;
  }

  dispose(): void {
    this.unsubscribe();
    this.close();
    for (const { id } of SCALE_CONTROLS) element(id).onclick = null;
    for (const { id } of SHAKE_CONTROLS) element(id).onclick = null;
    for (const { id } of DAMAGE_CONTROLS) element(id).onclick = null;
    this.opacityInput.oninput = null;
    for (const id of [
      "btn-display-high-contrast",
      "btn-display-low-hp",
      "btn-display-reset",
      "btn-display-back",
    ]) {
      element(id).onclick = null;
    }
  }
}
