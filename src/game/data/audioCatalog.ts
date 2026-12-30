export type BgmSceneId =
  | "menu"
  | "combat"
  | "abyss"
  | "boss"
  | "rest"
  | "victory";

export interface BgmTrackConfig {
  /** Relative path under public/ (e.g. "assets/audio/bgm/menu.ogg"). null skips fetch (zero 404). */
  readonly file: string | null;
  readonly label: string;
  readonly volume: number;
  readonly loop: boolean;
  readonly crossfadeSec?: number;
}

export type SfxEventId =
  | "katana.cue" | "katana.40" | "katana.80" | "katana.120" | "katana.counter" | "katana.guard" | "katana.cut"
  | "ui.click"
  | "ui.confirm"
  | "ui.cancel"
  | "ui.levelup"
  | "pickup.xp"
  | "pickup.potion"
  | "pickup.chest"
  | "player.dash"
  | "player.hurt"
  | "weapon.shoot"
  | "weapon.laser"
  | "weapon.missile"
  | "weapon.slash"
  | "weapon.greatsword"
  | "weapon.mage"
  | "combat.hit"
  | "combat.crit"
  | "combat.kill"
  | "boss.spawn"
  | "boss.phase"
  | "wave.clear"
  | "run.start"
  | "run.over"
  | "run.victory";

export interface SfxCatalogEntry {
  /** Relative path under public/ (e.g. "assets/audio/sfx/pickup-xp.ogg"). null skips fetch (zero 404). */
  readonly file: string | null;
  readonly volume?: number;
  readonly cooldownMs?: number;
  /** Symmetric pitch randomization ratio (0.06 means ±6%). */
  readonly pitchJitter?: number;
  readonly maxVoices?: number;
  readonly priority?: number;
}

export const AUDIO_MIX_DEFAULTS = Object.freeze({
  /** BGM bus attenuation when paused or viewing C stats panel. */
  bgmDuckGain: 0.35,
  bgmDuckDownSec: 0.2,
  bgmDuckUpSec: 0.25,
  bgmCrossfadeSec: 0.8,
  masterRampSec: 0.025,
  channelRampSec: 0.02,
  focusMuteRampSec: 0.08,
  focusRestoreRampSec: 0.12,
  /** Default minimum cooldown for synthesized high-frequency combat beeps. */
  beepThrottleMs: 36,
  /** Maximum concurrent synthesized oscillator voices to avoid clipping. */
  maxBeepVoices: 16,
  /** Default symmetric pitch randomization (±6%) for combat/pickup SFX. */
  defaultPitchJitter: 0.06,
  /** XP gem combo pitch escalation window (ms) and cap. */
  xpComboWindowMs: 450,
  xpComboMaxSteps: 12,
  xpComboBaseFreq: 740,
  /** Major pentatonic semitone offsets across octaves for pleasant rapid pickups. */
  xpScaleSemitones: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28] as const,
});

/**
 * Route B dark sci-fi electronic MP3 tracks (CC0 1.0, commercial use permitted).
 * See public/THIRD_PARTY_NOTICES.md for credits.
 */
export const BGM_CATALOG: Readonly<Record<BgmSceneId, BgmTrackConfig>> = {
  menu: {
    file: "assets/audio/bgm/menu.mp3",
    label: "主界面",
    volume: 0.72,
    loop: true,
    crossfadeSec: 0.8,
  },
  combat: {
    file: "assets/audio/bgm/combat.mp3",
    label: "常规战",
    volume: 0.65,
    loop: true,
    crossfadeSec: 0.8,
  },
  abyss: {
    file: "assets/audio/bgm/abyss.mp3",
    label: "深渊战",
    volume: 0.7,
    loop: true,
    crossfadeSec: 0.9,
  },
  boss: {
    file: "assets/audio/bgm/boss.mp3",
    label: "首领战",
    volume: 0.75,
    loop: true,
    crossfadeSec: 0.6,
  },
  rest: {
    file: "assets/audio/bgm/rest.mp3",
    label: "休整",
    volume: 0.58,
    loop: true,
    crossfadeSec: 0.8,
  },
  victory: {
    file: "assets/audio/bgm/victory.mp3",
    label: "胜利",
    volume: 0.75,
    loop: true,
    crossfadeSec: 0.8,
  },
};

/**
 * External SFX manifest covering all weapons, combat, pickups, boss, and UI events.
 * Leave `file: null` until sample files are placed under `public/assets/audio/sfx/`.
 * When registered, AudioService automatically fetches, caches, decodes, and applies throttle/jitter.
 */
export const SFX_CATALOG: Readonly<Record<SfxEventId, SfxCatalogEntry>> = {
  "ui.click": { file: null, volume: 0.6, cooldownMs: 40, pitchJitter: 0.02, priority: 40 },
  "ui.confirm": { file: null, volume: 0.65, cooldownMs: 50, pitchJitter: 0, priority: 50 },
  "ui.cancel": { file: null, volume: 0.55, cooldownMs: 50, pitchJitter: 0, priority: 45 },
  "ui.levelup": { file: null, volume: 0.75, cooldownMs: 120, pitchJitter: 0, priority: 90 },
  "katana.cue": { file: "assets/counter/strikecue.ogg", volume: 1, cooldownMs: 200, maxVoices: 3, priority: 80 },
  "katana.40": { file: "assets/counter/strike40.ogg", volume: 1, cooldownMs: 50, maxVoices: 3, priority: 80 },
  "katana.80": { file: "assets/counter/strike80.ogg", volume: 1, cooldownMs: 50, maxVoices: 3, priority: 80 },
  "katana.120": { file: "assets/counter/strike120.ogg", volume: 1, cooldownMs: 50, maxVoices: 3, priority: 80 },
  "katana.counter": { file: "assets/counter/strikecounter.ogg", volume: 1, cooldownMs: 50, maxVoices: 3, priority: 80 },
  "katana.guard": { file: "assets/counter/strikeguard.ogg", volume: 1, cooldownMs: 50, maxVoices: 3, priority: 80 },
  "katana.cut": { file: "assets/counter/strikecut.ogg", volume: 1, cooldownMs: 50, maxVoices: 3, priority: 80 },
  "pickup.xp": { file: null, volume: 0.45, cooldownMs: 32, pitchJitter: 0, maxVoices: 4, priority: 35 },
  "pickup.potion": { file: null, volume: 0.65, cooldownMs: 80, pitchJitter: 0.04, priority: 60 },
  "pickup.chest": { file: null, volume: 0.75, cooldownMs: 100, pitchJitter: 0, priority: 80 },
  "player.dash": { file: null, volume: 0.55, cooldownMs: 90, pitchJitter: 0.06, priority: 60 },
  "player.hurt": { file: null, volume: 0.75, cooldownMs: 110, pitchJitter: 0.05, priority: 85 },
  "weapon.shoot": { file: null, volume: 0.35, cooldownMs: 45, pitchJitter: 0.06, maxVoices: 4, priority: 30 },
  "weapon.laser": { file: null, volume: 0.38, cooldownMs: 60, pitchJitter: 0.04, maxVoices: 3, priority: 35 },
  "weapon.missile": { file: null, volume: 0.5, cooldownMs: 70, pitchJitter: 0.06, maxVoices: 3, priority: 45 },
  "weapon.slash": { file: null, volume: 0.48, cooldownMs: 55, pitchJitter: 0.06, maxVoices: 3, priority: 45 },
  "weapon.greatsword": { file: null, volume: 0.62, cooldownMs: 80, pitchJitter: 0.05, maxVoices: 2, priority: 55 },
  "weapon.mage": { file: null, volume: 0.48, cooldownMs: 55, pitchJitter: 0.06, maxVoices: 3, priority: 45 },
  "combat.hit": { file: null, volume: 0.38, cooldownMs: 38, pitchJitter: 0.06, maxVoices: 5, priority: 30 },
  "combat.crit": { file: null, volume: 0.55, cooldownMs: 55, pitchJitter: 0.06, maxVoices: 3, priority: 50 },
  "combat.kill": { file: null, volume: 0.42, cooldownMs: 45, pitchJitter: 0.06, maxVoices: 4, priority: 40 },
  "boss.spawn": { file: null, volume: 0.85, cooldownMs: 250, pitchJitter: 0, priority: 100 },
  "boss.phase": { file: null, volume: 0.85, cooldownMs: 250, pitchJitter: 0, priority: 100 },
  "wave.clear": { file: null, volume: 0.78, cooldownMs: 200, pitchJitter: 0, priority: 90 },
  "run.start": { file: null, volume: 0.7, cooldownMs: 150, pitchJitter: 0, priority: 85 },
  "run.over": { file: null, volume: 0.75, cooldownMs: 200, pitchJitter: 0, priority: 95 },
  "run.victory": { file: null, volume: 0.82, cooldownMs: 200, pitchJitter: 0, priority: 100 },
};

/**
 * Pure helper to map an active run state to the corresponding BGM scene.
 * Kept read-only and separate from Core so audio routing never affects rules or RNG.
 */
export function resolveBgmScene(input: {
  state: string;
  wavePhase: string;
  waveN: number;
  hasBoss: boolean;
  victory?: boolean;
}): BgmSceneId | null {
  if (input.state === "start") return "menu";
  if (input.state === "over") return input.victory ? "victory" : null;
  if (input.hasBoss) return "boss";
  if (input.wavePhase === "rest") return "rest";
  if (input.waveN >= 21) return "abyss";
  return "combat";
}
