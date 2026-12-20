import {
  getSaveBackend,
  saveErrorMessage,
  type SyncSaveStore,
} from "./SaveBackend";

export type ScaleMode = "fit" | "integer";
export type ShakeStrength = 0 | 0.5 | 1;
export type DamageNumberMode = "all" | "important" | "off";

export interface DisplayPreferences {
  scaleMode: ScaleMode;
  shakeStrength: ShakeStrength;
  damageNumbers: DamageNumberMode;
  allyFxOpacity: number;
  highContrastTelegraph: boolean;
  lowHpVignette: boolean;
}

export const DISPLAY_SETTINGS_KEY = "pixelrogue_display_v1";
export const DEFAULT_DISPLAY_SETTINGS: Readonly<DisplayPreferences> = Object.freeze({
  scaleMode: "fit",
  shakeStrength: 1,
  damageNumbers: "all",
  allyFxOpacity: 1,
  highContrastTelegraph: false,
  lowHpVignette: true,
});

const MIN_ALLY_FX_OPACITY = 0.3;
const MAX_ALLY_FX_OPACITY = 1;

function isScaleMode(value: unknown): value is ScaleMode {
  return value === "fit" || value === "integer";
}

function isShakeStrength(value: unknown): value is ShakeStrength {
  return value === 0 || value === 0.5 || value === 1;
}

function isDamageNumberMode(value: unknown): value is DamageNumberMode {
  return value === "all" || value === "important" || value === "off";
}

function isAllyFxOpacity(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= MIN_ALLY_FX_OPACITY &&
    value <= MAX_ALLY_FX_OPACITY
  );
}

function clampAllyFxOpacity(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_DISPLAY_SETTINGS.allyFxOpacity;
  }
  return Math.min(MAX_ALLY_FX_OPACITY, Math.max(MIN_ALLY_FX_OPACITY, value));
}

function sanitizePreferences(next: Partial<DisplayPreferences>): DisplayPreferences {
  return {
    scaleMode: isScaleMode(next.scaleMode)
      ? next.scaleMode
      : DEFAULT_DISPLAY_SETTINGS.scaleMode,
    shakeStrength: isShakeStrength(next.shakeStrength)
      ? next.shakeStrength
      : DEFAULT_DISPLAY_SETTINGS.shakeStrength,
    damageNumbers: isDamageNumberMode(next.damageNumbers)
      ? next.damageNumbers
      : DEFAULT_DISPLAY_SETTINGS.damageNumbers,
    allyFxOpacity: clampAllyFxOpacity(next.allyFxOpacity),
    highContrastTelegraph:
      typeof next.highContrastTelegraph === "boolean"
        ? next.highContrastTelegraph
        : DEFAULT_DISPLAY_SETTINGS.highContrastTelegraph,
    lowHpVignette:
      typeof next.lowHpVignette === "boolean"
        ? next.lowHpVignette
        : DEFAULT_DISPLAY_SETTINGS.lowHpVignette,
  };
}

/** Independent v1 display & accessibility preferences; invalid data is never overwritten. */
export class DisplaySettings {
  lastError: string | null = null;

  constructor(private readonly store?: SyncSaveStore) {}

  private get storage(): SyncSaveStore {
    return this.store ?? getSaveBackend();
  }

  read(): DisplayPreferences {
    this.lastError = null;
    try {
      const raw = this.storage.getItem(DISPLAY_SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_DISPLAY_SETTINGS };
      const value: unknown = JSON.parse(raw);
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        throw new Error("画面设置格式不兼容");
      }
      const data = value as Record<string, unknown>;
      if (
        data.v !== 1 ||
        !isScaleMode(data.scaleMode) ||
        !isShakeStrength(data.shakeStrength) ||
        !isDamageNumberMode(data.damageNumbers) ||
        !isAllyFxOpacity(data.allyFxOpacity) ||
        typeof data.highContrastTelegraph !== "boolean" ||
        typeof data.lowHpVignette !== "boolean"
      ) {
        throw new Error("画面设置格式不兼容");
      }
      return {
        scaleMode: data.scaleMode,
        shakeStrength: data.shakeStrength,
        damageNumbers: data.damageNumbers,
        allyFxOpacity: data.allyFxOpacity,
        highContrastTelegraph: data.highContrastTelegraph,
        lowHpVignette: data.lowHpVignette,
      };
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return { ...DEFAULT_DISPLAY_SETTINGS };
    }
  }

  write(preferences: DisplayPreferences): boolean {
    this.lastError = null;
    this.read();
    if (this.lastError) return false;
    const sanitized = sanitizePreferences(preferences);
    try {
      this.storage.setItem(
        DISPLAY_SETTINGS_KEY,
        JSON.stringify({ v: 1, ...sanitized }),
      );
      return true;
    } catch (error) {
      this.lastError = saveErrorMessage(error);
      return false;
    }
  }
}

const defaultSettings = new DisplaySettings();
let cachedPreferences: Readonly<DisplayPreferences> | null = null;
const listeners = new Set<(prefs: Readonly<DisplayPreferences>) => void>();

export function getDisplayPreferences(): Readonly<DisplayPreferences> {
  if (!cachedPreferences) {
    cachedPreferences = Object.freeze(defaultSettings.read());
  }
  return cachedPreferences;
}

export function getDisplaySettingsError(): string | null {
  if (!cachedPreferences) {
    cachedPreferences = Object.freeze(defaultSettings.read());
  }
  return defaultSettings.lastError;
}

export function updateDisplayPreferences(next: DisplayPreferences): boolean {
  const sanitized = sanitizePreferences(next);
  cachedPreferences = Object.freeze({ ...sanitized });
  const persisted = defaultSettings.write(sanitized);
  for (const listener of listeners) {
    listener(cachedPreferences);
  }
  return persisted;
}

export function resetDisplayPreferences(): boolean {
  return updateDisplayPreferences({ ...DEFAULT_DISPLAY_SETTINGS });
}

export function subscribeDisplayPreferences(
  listener: (prefs: Readonly<DisplayPreferences>) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
