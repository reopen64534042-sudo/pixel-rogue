import { pickText } from "../i18n";
import type { AudioService } from "../services/AudioService";
import type { AudioVolumeChannel } from "../services/AudioSettings";
import { element, trapTabFocus } from "./dom";

const VOLUME_CONTROLS = [
  { channel: "masterVolume", id: "audio-master" },
  { channel: "bgmVolume", id: "audio-bgm" },
  { channel: "sfxVolume", id: "audio-sfx" },
] as const satisfies readonly { channel: AudioVolumeChannel; id: string }[];

/** DOM-only preferences panel; all playback and persistence belong to AudioService. */
export class AudioSettingsUI {
  private readonly overlay = element("ov-audio");

  constructor(private readonly audio: AudioService) {
    for (const { channel, id } of VOLUME_CONTROLS) {
      const input = element(id) as HTMLInputElement;
      input.oninput = () => {
        this.audio.setVolume(channel, Number(input.value) / 100);
        this.render();
      };
    }
    element("btn-audio-blur-mute").onclick = () => {
      this.audio.setMuteOnBlur(!this.audio.muteOnBlur);
      this.render();
    };
    element("btn-audio-mute").onclick = () => this.toggleMute();
    element("btn-audio-preview").onclick = () => this.audio.startCue();
    element("btn-audio-reset").onclick = () => {
      this.audio.resetSettings();
      this.render();
    };
    element("btn-audio-back").onclick = () => this.close(true);
  }

  get isOpen(): boolean {
    return !this.overlay.classList.contains("hidden");
  }

  open(): void {
    this.render();
    this.overlay.classList.remove("hidden");
    element("audio-master").focus();
  }

  close(restoreFocus = false): void {
    this.overlay.classList.add("hidden");
    this.audio.cancelCues();
    if (restoreFocus) element("btn-settings-audio").focus();
  }

  private toggleMute(): void {
    this.audio.muted = !this.audio.muted;
    this.render();
  }

  onLocaleChanged(): void {
    if (this.isOpen) this.render();
  }

  private render(): void {
    for (const { channel, id } of VOLUME_CONTROLS) {
      const percent = Math.round(this.audio[channel] * 100);
      const input = element(id) as HTMLInputElement;
      input.value = String(percent);
      input.setAttribute("aria-valuetext", `${percent}%`);
      input.style.setProperty("--audio-fill", `${percent}%`);
      element(`${id}-value`).textContent = `${percent}%`;
    }
    const blurMute = element("btn-audio-blur-mute");
    const muteOnBlur = this.audio.muteOnBlur;
    blurMute.textContent = muteOnBlur ? pickText("已开启", "On") : pickText("已关闭", "Off");
    blurMute.setAttribute("aria-pressed", String(muteOnBlur));
    blurMute.classList.toggle("is-active", muteOnBlur);

    const muted = this.audio.muted;
    const sfxSilent = muted || this.audio.masterVolume === 0 || this.audio.sfxVolume === 0;
    const mute = element("btn-audio-mute");
    mute.innerHTML = `${muted ? pickText("取消静音", "Unmute") : pickText("全部静音", "Mute All")} <span class="px-keycap">M</span>`;
    mute.setAttribute("aria-pressed", String(muted));
    (element("btn-audio-preview") as HTMLButtonElement).disabled = sfxSilent;
    element("audio-status").textContent = muted
      ? pickText("当前已静音 · 取消静音后恢复所设音量", "Muted. Unmute to restore volume.")
      : this.audio.masterVolume === 0
        ? pickText("总音量为 0 · 调高总音量后恢复声音", "Raise Master to hear sound.")
        : sfxSilent
          ? pickText("音效音量为 0 · 调高音效音量后可试听", "Raise SFX to test sounds.")
          : this.audio.bgmVolume === 0
            ? pickText("音效已开启 · 音乐音量为 0", "Sound on · Music at zero")
            : pickText("声音已开启 · 点击试听感受当前音量", "Sound on · Test your volume");
    const hint = element("audio-save-hint");
    hint.textContent = this.audio.settingsError
      ? pickText("本地设置无法读取或保存 · 当前调整仍在本次打开期间生效", "Storage unavailable. Changes last this session.")
      : pickText("调整立即生效，自动保存到此浏览器", "Changes apply now and save in this browser.");
    hint.classList.toggle("is-error", Boolean(this.audio.settingsError));
    hint.title = this.audio.settingsError ?? "";
  }

  handleKey(event: KeyboardEvent): boolean {
    if (!this.isOpen) return false;
    if (event.key === "Escape") {
      event.preventDefault();
      this.close(true);
    } else if (event.key.toLowerCase() === "m" && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      if (!event.repeat) this.toggleMute();
    } else trapTabFocus(event, this.overlay);
    // Preserve native range arrow keys / Tab / Enter behavior while preventing game shortcuts.
    return true;
  }

  dispose(): void {
    this.close();
    for (const { id } of VOLUME_CONTROLS) element(id).oninput = null;
    for (const id of [
      "btn-audio-blur-mute",
      "btn-audio-mute",
      "btn-audio-preview",
      "btn-audio-reset",
      "btn-audio-back",
    ])
      element(id).onclick = null;
  }
}
