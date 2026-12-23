import {
  getSaveBackend,
  saveErrorMessage,
  type SyncSaveStore,
} from "./SaveBackend";

export interface AudioPreferences {
  masterVolume: number;
  bgmVolume: number;
  sfxVolume: number;
  muted: boolean;
  muteOnBlur: boolean;
}

export type AudioVolumeChannel = "masterVolume" | "bgmVolume" | "sfxVolume";
export const AUDIO_SETTINGS_KEY = "pixelrogue_audio";
export const DEFAULT_AUDIO_SETTINGS: Readonly<AudioPreferences> = Object.freeze({
  masterVolume: 1,
  bgmVolume: 0.7,
  sfxVolume: 1,
  muted: false,
  muteOnBlur: true,
});

function isVolume(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

/** Independent v1/v2 preferences; reading or writing invalid data never overwrites it. */
export class AudioSettings {
  lastError: string | null = null;

  constructor(private readonly store?: SyncSaveStore) {}

  private get storage(): SyncSaveStore {
    return this.store ?? getSaveBackend();
  }

  read(): AudioPreferences {
    this.lastError = null;
    try {
      const raw = this.storage.getItem(AUDIO_SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
      const value: unknown = JSON.parse(raw);
      if (typeof value !== "object" || value === null || Array.isArray(value))
        throw new Error("音频设置格式不兼容");
      const data = value as Record<string, unknown>;
      if (data.v === 1) {
        if (
          !isVolume(data.masterVolume) ||
          !isVolume(data.sfxVolume) ||
          typeof data.muted !== "boolean"
        ) {
          throw new Error("音频设置格式不兼容");
        }
        if (data.bgmVolume !== undefined && !isVolume(data.bgmVolume))
          throw new Error("音频设置格式不兼容");
        if (data.muteOnBlur !== undefined && typeof data.muteOnBlur !== "boolean")
          throw new Error("音频设置格式不兼容");
        return {
          masterVolume: data.masterVolume,
          bgmVolume: data.bgmVolume ?? DEFAULT_AUDIO_SETTINGS.bgmVolume,
          sfxVolume: data.sfxVolume,
          muted: data.muted,
          muteOnBlur: data.muteOnBlur ?? DEFAULT_AUDIO_SETTINGS.muteOnBlur,
        };
      }
      if (
        data.v !== 2 ||
        !isVolume(data.masterVolume) ||
        !isVolume(data.bgmVolume) ||
        !isVolume(data.sfxVolume) ||
        typeof data.muted !== "boolean" ||
        typeof data.muteOnBlur !== "boolean"
      ) {
        throw new Error("音频设置格式不兼容");
      }
      return {
        masterVolume: data.masterVolume,
        bgmVolume: data.bgmVolume,
        sfxVolume: data.sfxVolume,
        muted: data.muted,
        muteOnBlur: data.muteOnBlur,
      };
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
  }

  write(preferences: AudioPreferences): boolean {
    this.lastError = null;
    this.read();
    if (this.lastError) return false;
    try {
      this.storage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ v: 2, ...preferences }));
      return true;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return false;
    }
  }
}
