import {
  AUDIO_MIX_DEFAULTS,
  BGM_CATALOG,
  SFX_CATALOG,
  type BgmSceneId,
  type SfxEventId,
} from "../game/data/audioCatalog";
import { DOMAIN_AUDIO, type DomainSoundId } from "../game/data/domainAudio";
import { DOMAIN_ATTACKS, WeaponAudio } from "./WeaponAudio";
import {
  AudioSettings,
  DEFAULT_AUDIO_SETTINGS,
  type AudioVolumeChannel,
} from "./AudioSettings";

interface ActiveBgmTrack {
  readonly id: BgmSceneId;
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function alternateAudioUrl(url: string): string | null {
  if (/\.ogg$/i.test(url)) return url.replace(/\.ogg$/i, ".wav");
  if (/\.wav$/i.test(url)) return url.replace(/\.wav$/i, ".ogg");
  return null;
}

/**
 * Three-bus Web Audio engine (Master -> BGM / SFX) with:
 * - smooth volume transitions & window-blur auto-mute
 * - scene-driven looping BGM with crossfade & pause/stats ducking
 * - catalog-driven external BGM/SFX (null entries skip fetch, zero 404)
 * - domain audio playback compatible with both .ogg and .wav
 * - SFX concurrency capping, cooldown throttling, ±6% pitch jitter, and XP gem combo scale
 *
 * Uses its own local PRNG for pitch jitter so simulation Math.random() is never perturbed.
 */
export class AudioService {
  private readonly settingsStore = new AudioSettings();
  private preferences = this.settingsStore.read();
  private context: AudioContext | null = null;
  private autoplayUnlockArmed = false;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private warned = false;
  private cues: ReturnType<typeof setTimeout>[] = [];

  // External / domain buffers
  private buffers = new Map<DomainSoundId, Promise<AudioBuffer>>();
  private bgmBuffers = new Map<string, Promise<AudioBuffer>>();
  private sfxBuffers = new Map<string, Promise<AudioBuffer>>();

  readonly weapon = new WeaponAudio(
    () => ({
      ...this.ensureBuses(),
      buffer: this.fetchAndDecode(`${import.meta.env.BASE_URL}assets/audio/weapons/attacks-v1.wav`),
    }),
    () => typeof window !== "undefined" && this.audible,
    error => this.report(error),
  );

  // Domain voice tracking
  private samples = new Set<AudioBufferSourceNode>();
  private priorities = new Map<AudioBufferSourceNode, number>();
  private ambient: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientEpoch = 0;
  private ambientId: DomainSoundId | null = null;
  private audioEpoch = 0;
  private domainActive = true;

  // BGM controller state
  private bgmScene: BgmSceneId | null = null;
  private bgmActive: ActiveBgmTrack | null = null;
  private bgmFading = new Set<ActiveBgmTrack>();
  private bgmEpoch = 0;
  private bgmDucked = false;

  // Focus auto-mute state (transient; never persisted over user preferences)
  private windowFocused = true;

  // SFX anti-clipping / throttle / combo state
  private activeBeeps = new Set<OscillatorNode>();
  private sfxVoices = new Map<string, Set<AudioBufferSourceNode>>();
  private sfxLastPlayed = new Map<string, number>();
  private xpComboStep = 0;
  private xpLastAt = -Infinity;
  private jitterState = 0x9e3779b9;

  get muted(): boolean {
    return this.preferences.muted;
  }
  set muted(value: boolean) {
    this.preferences.muted = value;
    this.applySettings();
  }
  get masterVolume(): number {
    return this.preferences.masterVolume;
  }
  get bgmVolume(): number {
    return this.preferences.bgmVolume;
  }
  get sfxVolume(): number {
    return this.preferences.sfxVolume;
  }
  get muteOnBlur(): boolean {
    return this.preferences.muteOnBlur;
  }
  get isWindowFocused(): boolean {
    return this.windowFocused;
  }
  get currentBgm(): BgmSceneId | null {
    return this.bgmScene;
  }
  get isBgmDucked(): boolean {
    return this.bgmDucked;
  }
  get settingsError(): string | null {
    return this.settingsStore.lastError;
  }
  private get effectivelyMuted(): boolean {
    return this.preferences.muted || (!this.windowFocused && this.preferences.muteOnBlur);
  }
  private get audible(): boolean {
    return !this.effectivelyMuted && this.masterVolume > 0 && this.sfxVolume > 0;
  }
  private get bgmAudible(): boolean {
    return !this.effectivelyMuted && this.masterVolume > 0 && this.bgmVolume > 0;
  }

  setVolume(channel: AudioVolumeChannel, volume: number): void {
    if (!Number.isFinite(volume)) return;
    this.preferences[channel] = clamp01(volume);
    this.applySettings();
  }

  setMuteOnBlur(enabled: boolean): void {
    if (this.preferences.muteOnBlur === enabled) return;
    this.preferences.muteOnBlur = enabled;
    this.applySettings();
  }

  setWindowFocused(focused: boolean): void {
    if (this.windowFocused === focused) return;
    this.windowFocused = focused;
    this.applyBusVolumes(
      focused
        ? AUDIO_MIX_DEFAULTS.focusRestoreRampSec
        : AUDIO_MIX_DEFAULTS.focusMuteRampSec,
    );
    if (!focused && this.preferences.muteOnBlur) {
      this.weapon.stop();
      this.cancelCues();
    }
  }

  resetSettings(): void {
    this.preferences = { ...DEFAULT_AUDIO_SETTINGS };
    this.applySettings();
  }

  private rampGain(param: AudioParam, target: number, durationSec: number): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(target, now + Math.max(0.005, durationSec));
  }

  private applyBusVolumes(masterRampSec: number = AUDIO_MIX_DEFAULTS.masterRampSec): void {
    if (!this.context || !this.masterGain || !this.bgmGain || !this.bgmDuckGain || !this.sfxGain) {
      return;
    }
    const targetMaster = this.effectivelyMuted ? 0 : this.masterVolume;
    this.rampGain(this.masterGain.gain, targetMaster, masterRampSec);
    this.rampGain(this.bgmGain.gain, this.bgmVolume, AUDIO_MIX_DEFAULTS.channelRampSec);
    this.rampGain(this.sfxGain.gain, this.sfxVolume, AUDIO_MIX_DEFAULTS.channelRampSec);
    const duckTarget = this.bgmDucked ? AUDIO_MIX_DEFAULTS.bgmDuckGain : 1;
    const duckRamp = this.bgmDucked
      ? AUDIO_MIX_DEFAULTS.bgmDuckDownSec
      : AUDIO_MIX_DEFAULTS.bgmDuckUpSec;
    this.rampGain(this.bgmDuckGain.gain, duckTarget, duckRamp);
  }

  private applySettings(): void {
    this.applyBusVolumes();
    if (!this.audible) this.weapon.stop();
    if (this.muted || this.masterVolume === 0 || this.sfxVolume === 0) {
      this.cancelCues();
      this.stopDomainAudio();
    }
    this.settingsStore.write(this.preferences);
  }

  /** Lazily initialize the three-bus AudioContext graph (Master -> BGM / SFX). */
  private ensureBuses(): {
    ac: AudioContext;
    master: GainNode;
    bgm: GainNode;
    bgmDuck: GainNode;
    sfx: GainNode;
  } {
    if (this.context && this.masterGain && this.bgmGain && this.bgmDuckGain && this.sfxGain) {
      return {
        ac: this.context,
        master: this.masterGain,
        bgm: this.bgmGain,
        bgmDuck: this.bgmDuckGain,
        sfx: this.sfxGain,
      };
    }
    const ac = (this.context ??= new AudioContext());
    this.masterGain = ac.createGain();
    this.bgmGain = ac.createGain();
    this.bgmDuckGain = ac.createGain();
    this.sfxGain = ac.createGain();

    this.masterGain.gain.value = this.effectivelyMuted ? 0 : this.masterVolume;
    this.bgmGain.gain.value = this.bgmVolume;
    this.bgmDuckGain.gain.value = this.bgmDucked ? AUDIO_MIX_DEFAULTS.bgmDuckGain : 1;
    this.sfxGain.gain.value = this.sfxVolume;

    this.bgmDuckGain.connect(this.bgmGain);
    this.bgmGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(ac.destination);

    return {
      ac,
      master: this.masterGain,
      bgm: this.bgmGain,
      bgmDuck: this.bgmDuckGain,
      sfx: this.sfxGain,
    };
  }

  /** Every oscillator, sample and domain ambient loop shares the SFX bus. */
  private output(): GainNode {
    return this.ensureBuses().sfx;
  }

  /** All BGM tracks route through the ducking node into the BGM bus. */
  private bgmOutput(): GainNode {
    return this.ensureBuses().bgmDuck;
  }

  private nextJitterSigned(): number {
    // xorshift32: never touches Math.random(), so gameplay RNG stays deterministic.
    let x = this.jitterState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.jitterState = x >>> 0;
    return (this.jitterState / 0xffffffff) * 2 - 1;
  }

  private shouldThrottle(key: string, cooldownMs: number): boolean {
    if (cooldownMs <= 0) return false;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const prev = this.sfxLastPlayed.get(key);
    if (prev !== undefined && now - prev < cooldownMs) return true;
    this.sfxLastPlayed.set(key, now);
    // Bound map growth across very long sessions.
    if (this.sfxLastPlayed.size > 160) {
      for (const [k, t] of this.sfxLastPlayed) {
        if (now - t > 4000) this.sfxLastPlayed.delete(k);
      }
    }
    return false;
  }

  private async fetchAndDecode(url: string): Promise<AudioBuffer> {
    const { ac } = this.ensureBuses();
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Audio fetch failed (${response.status}): ${url}`);
    const bytes = await response.arrayBuffer();
    return ac.decodeAudioData(bytes);
  }

  private loadExternalBuffer(
    cache: Map<string, Promise<AudioBuffer>>,
    file: string,
  ): Promise<AudioBuffer> {
    const existing = cache.get(file);
    if (existing) return existing;
    const url = `${import.meta.env.BASE_URL}${file}`;
    const pending = this.fetchAndDecode(url)
      .catch(async (primaryError) => {
        const fallback = alternateAudioUrl(url);
        if (!fallback) throw primaryError;
        return this.fetchAndDecode(fallback);
      })
      .catch((error) => {
        if (cache.get(file) === pending) cache.delete(file);
        throw error;
      });
    cache.set(file, pending);
    return pending;
  }

  // ---- Scene-driven BGM controller ----

  private readonly unlockAutoplay = () => {
    if (!this.context || this.context.state === "running") {
      this.disarmAutoplayUnlock();
      return;
    }
    if (this.context.state === "suspended" && (this.audible || this.bgmAudible)) {
      void this.context.resume().then(() => {
        if (this.context?.state === "running") this.disarmAutoplayUnlock();
      }).catch((error) => this.report(error));
    }
  };

  private armAutoplayUnlock(): void {
    if (this.autoplayUnlockArmed || typeof window === "undefined") return;
    this.autoplayUnlockArmed = true;
    const options = { passive: true, capture: true };
    window.addEventListener("pointerdown", this.unlockAutoplay, options);
    window.addEventListener("keydown", this.unlockAutoplay, options);
  }

  private disarmAutoplayUnlock(): void {
    if (!this.autoplayUnlockArmed) return;
    this.autoplayUnlockArmed = false;
    window.removeEventListener("pointerdown", this.unlockAutoplay, true);
    window.removeEventListener("keydown", this.unlockAutoplay, true);
  }

  syncBgm(scene: BgmSceneId | null, ducked: boolean): void {
    this.setBgmDucked(ducked);
    this.setBgmScene(scene);
  }

  setBgmDucked(ducked: boolean): void {
    if (this.bgmDucked === ducked) return;
    this.bgmDucked = ducked;
    if (!this.context || !this.bgmDuckGain) return;
    const target = ducked ? AUDIO_MIX_DEFAULTS.bgmDuckGain : 1;
    const ramp = ducked
      ? AUDIO_MIX_DEFAULTS.bgmDuckDownSec
      : AUDIO_MIX_DEFAULTS.bgmDuckUpSec;
    this.rampGain(this.bgmDuckGain.gain, target, ramp);
  }

  setBgmScene(scene: BgmSceneId | null, opts?: { crossfadeSec?: number }): void {
    if (scene === this.bgmScene) return;
    this.bgmScene = scene;
    const epoch = ++this.bgmEpoch;
    const fadeSec = Math.max(
      0.02,
      opts?.crossfadeSec ??
        (scene ? BGM_CATALOG[scene].crossfadeSec : undefined) ??
        AUDIO_MIX_DEFAULTS.bgmCrossfadeSec,
    );

    if (this.bgmActive) {
      this.fadeOutBgmTrack(this.bgmActive, fadeSec);
      this.bgmActive = null;
    }

    if (!scene || typeof window === "undefined") return;
    const track = BGM_CATALOG[scene];
    if (!track.file) return;

    // fetchAndDecode creates the context before awaiting the network.
    const pending = this.loadExternalBuffer(this.bgmBuffers, track.file);
    if (this.context?.state === "suspended") this.armAutoplayUnlock();
    void pending
      .then((buffer) => {
        if (epoch !== this.bgmEpoch || this.bgmScene !== scene) return;
        const { ac } = this.ensureBuses();
        if (ac.state === "suspended") {
          this.armAutoplayUnlock();
          if (this.bgmAudible) this.unlockAutoplay();
        }
        const source = ac.createBufferSource();
        const gain = ac.createGain();
        source.buffer = buffer;
        source.loop = track.loop;
        const now = ac.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(clamp01(track.volume), now + fadeSec);
        source.connect(gain);
        gain.connect(this.bgmOutput());
        const active: ActiveBgmTrack = { id: scene, source, gain };
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
          this.bgmFading.delete(active);
          if (this.bgmActive === active) this.bgmActive = null;
        };
        this.bgmActive = active;
        source.start();
      })
      .catch((error) => this.report(error));
  }

  private fadeOutBgmTrack(track: ActiveBgmTrack, fadeSec: number): void {
    this.bgmFading.add(track);
    if (!this.context) {
      this.bgmFading.delete(track);
      return;
    }
    const now = this.context.currentTime;
    try {
      track.gain.gain.cancelScheduledValues(now);
      track.gain.gain.setValueAtTime(track.gain.gain.value, now);
      track.gain.gain.linearRampToValueAtTime(0, now + fadeSec);
      track.source.stop(now + fadeSec + 0.04);
    } catch {
      this.bgmFading.delete(track);
    }
  }

  private stopAllBgm(): void {
    this.bgmEpoch++;
    this.bgmScene = null;
    if (this.bgmActive) {
      try {
        this.bgmActive.source.stop();
      } catch {
        // Ignore already-stopped source nodes.
      }
      this.bgmActive = null;
    }
    for (const track of this.bgmFading) {
      try {
        track.source.stop();
      } catch {
        // Ignore already-stopped source nodes.
      }
    }
    this.bgmFading.clear();
  }

  // ---- Catalog-driven external SFX ----

  playSfx(id: SfxEventId, playbackRate = 1): boolean {
    if (!this.audible || typeof window === "undefined") return false;
    const entry = SFX_CATALOG[id];
    if (!entry.file) return false;
    const cooldown = entry.cooldownMs ?? AUDIO_MIX_DEFAULTS.beepThrottleMs;
    if (this.shouldThrottle(`sfx:${id}`, cooldown)) return true;

    const rate =
      playbackRate *
      (1 + this.nextJitterSigned() * (entry.pitchJitter ?? 0));
    const maxVoices = entry.maxVoices ?? 4;

    void this.loadExternalBuffer(this.sfxBuffers, entry.file)
      .then((buffer) => {
        if (!this.audible) return;
        const { ac } = this.ensureBuses();
        if (ac.state === "suspended") {
          void ac.resume().catch((error) => this.report(error));
        }
        let voices = this.sfxVoices.get(id);
        if (!voices) {
          voices = new Set();
          this.sfxVoices.set(id, voices);
        }
        if (voices.size >= maxVoices) return;
        const source = ac.createBufferSource();
        const gain = ac.createGain();
        source.buffer = buffer;
        source.playbackRate.value = Math.max(0.25, Math.min(4, rate));
        gain.gain.value = clamp01(entry.volume ?? 0.6);
        source.connect(gain);
        gain.connect(this.output());
        voices.add(source);
        source.onended = () => {
          voices?.delete(source);
          source.disconnect();
          gain.disconnect();
        };
        source.start();
      })
      .catch((error) => this.report(error));
    return true;
  }

  // ---- Domain audio (supports both .ogg and .wav) ----

  syncDomainAudio(active: boolean, ambient: DomainSoundId | null) {
    if (!active && this.domainActive) this.stopDomainAudio();
    this.domainActive = active;
    if (active) this.setDomainAmbient(ambient);
  }

  warmDomain() {
    if (typeof window === "undefined") return;
    try {
      const { ac } = this.ensureBuses();
      void ac.resume().catch((error) => this.report(error));
      for (const id of Object.keys(DOMAIN_AUDIO) as DomainSoundId[]) {
        if (!(id in DOMAIN_ATTACKS)) void this.domainBuffer(id).catch((error) => this.report(error));
      }
    } catch (error) {
      this.report(error);
    }
  }

  private async domainBuffer(id: DomainSoundId): Promise<AudioBuffer> {
    const existing = this.buffers.get(id);
    if (existing) return existing;
    this.ensureBuses();
    const primaryUrl = `${import.meta.env.BASE_URL}${DOMAIN_AUDIO[id].file}`;
    const pending = this.fetchAndDecode(primaryUrl).catch(async (primaryError) => {
      const fallbackUrl = alternateAudioUrl(primaryUrl);
      if (!fallbackUrl) throw primaryError;
      return this.fetchAndDecode(fallbackUrl);
    });
    this.buffers.set(id, pending);
    return pending;
  }

  domainSound(id: DomainSoundId) {
    if (!this.audible || !this.domainActive || typeof window === "undefined") return;
    if (id in DOMAIN_ATTACKS) {
      const cue = DOMAIN_ATTACKS[id];
      if (cue) this.weapon.play(cue);
      return;
    }
    const epoch = this.audioEpoch;
    const requested = Date.now();
    void this.domainBuffer(id)
      .then((buffer) => {
        if (!this.audible || epoch !== this.audioEpoch || Date.now() - requested > 200 || !this.context) return;
        const priority =
          id === "blackhole-impact" || id === "terminal-impact"
            ? 100
            : id === "collapse-in" || id.startsWith("learn-")
              ? 80
              : 60;
        if (this.samples.size >= 8) {
          const weakest = [...this.priorities].sort((a, b) => a[1] - b[1])[0];
          if (!weakest || weakest[1] >= priority) return;
          weakest[0].stop();
          this.samples.delete(weakest[0]);
          this.priorities.delete(weakest[0]);
        }
        const ac = this.context;
        const source = ac.createBufferSource();
        const gain = ac.createGain();
        const modifier = [
          "gravity-core",
          "collapse-theory",
          "gravity-crush",
          "absolute-gravity",
          "mass-focus",
          "critical-impact",
          "true-tear",
        ].includes(id);
        source.buffer = buffer;
        gain.gain.value = modifier ? 0.18 : 0.5;
        source.connect(gain);
        gain.connect(this.output());
        this.samples.add(source);
        this.priorities.set(source, priority);
        source.onended = () => {
          this.samples.delete(source);
          this.priorities.delete(source);
          source.disconnect();
          gain.disconnect();
        };
        source.start();
      })
      .catch((error) => this.report(error));
  }

  setDomainAmbient(id: DomainSoundId | null) {
    if (!this.audible) id = null;
    if (id === this.ambientId) return;
    const ticket = ++this.ambientEpoch;
    if (this.ambient && this.context) {
      const now = this.context.currentTime;
      this.ambientGain?.gain.cancelScheduledValues(now);
      this.ambientGain?.gain.setValueAtTime(this.ambientGain.gain.value, now);
      this.ambientGain?.gain.linearRampToValueAtTime(0, now + 0.012);
      this.ambient.stop(now + 0.012);
    }
    this.ambient = null;
    this.ambientGain = null;
    this.ambientId = id;
    if (!id || typeof window === "undefined") return;
    const epoch = this.audioEpoch;
    void this.domainBuffer(id)
      .then((buffer) => {
        if (
          epoch !== this.audioEpoch ||
          ticket !== this.ambientEpoch ||
          this.ambientId !== id ||
          !this.audible ||
          !this.context
        )
          return;
        const source = this.context.createBufferSource();
        const gain = this.context.createGain();
        source.buffer = buffer;
        source.loop = true;
        gain.gain.setValueAtTime(0, this.context.currentTime);
        gain.gain.linearRampToValueAtTime(0.18, this.context.currentTime + 0.012);
        source.connect(gain);
        gain.connect(this.output());
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
        };
        this.ambient = source;
        this.ambientGain = gain;
        source.start();
      })
      .catch((error) => this.report(error));
  }

  stopDomainAudio() {
    this.audioEpoch++;
    this.setDomainAmbient(null);
    for (const source of this.samples) {
      try {
        source.stop();
      } catch {
        // Ignore already-stopped nodes.
      }
    }
    this.samples.clear();
    this.priorities.clear();
  }

  // ---- Synthesized cues & anti-clipping SFX ----

  cancelCues() {
    this.cues.forEach(clearTimeout);
    this.cues = [];
  }

  startCue() {
    if (this.playSfx("run.start")) return;
    this.playTone(523, 0.1, "square", 0.06, 0);
    if (this.audible && typeof window !== "undefined") {
      this.cues.push(
        setTimeout(() => this.playTone(784, 0.15, "square", 0.06, 0), 110),
      );
    }
  }

  overCue() {
    if (this.playSfx("run.over")) return;
    this.playTone(220, 0.4, "sawtooth", 0.09, -160);
    if (this.audible && typeof window !== "undefined") {
      this.cues.push(
        setTimeout(() => this.playTone(160, 0.6, "sawtooth", 0.09, -110), 300),
      );
    }
  }

  victoryCue() {
    if (this.playSfx("run.victory")) return;
    this.playTone(523, 0.14, "triangle", 0.08, 0);
    if (this.audible && typeof window !== "undefined") {
      this.cues.push(
        setTimeout(() => this.playTone(659, 0.14, "triangle", 0.08, 0), 120),
        setTimeout(() => this.playTone(784, 0.16, "triangle", 0.08, 0), 240),
        setTimeout(() => this.playTone(1047, 0.36, "triangle", 0.09, 0), 360),
      );
    }
  }

  /** Rising pentatonic scale within a 0.45s rolling combo window; capped and resets after timeout. */
  playXpGemPickup(): void {
    if (!this.audible || typeof window === "undefined") return;
    if (this.shouldThrottle("xp-gem", 32)) return;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now - this.xpLastAt <= AUDIO_MIX_DEFAULTS.xpComboWindowMs) {
      this.xpComboStep = Math.min(AUDIO_MIX_DEFAULTS.xpComboMaxSteps, this.xpComboStep + 1);
    } else {
      this.xpComboStep = 0;
    }
    this.xpLastAt = now;

    const semitones =
      AUDIO_MIX_DEFAULTS.xpScaleSemitones[
        Math.min(this.xpComboStep, AUDIO_MIX_DEFAULTS.xpScaleSemitones.length - 1)
      ];
    const ratio = Math.pow(2, semitones / 12);
    if (this.playSfx("pickup.xp", ratio)) return;
    this.playTone(AUDIO_MIX_DEFAULTS.xpComboBaseFreq * ratio, 0.055, "sine", 0.04, 0);
  }

  /** Synthesized SFX entry with automatic cooldown throttling, ±6% pitch jitter, and XP gem combo scale. */
  beep(
    freq = 440,
    dur = 0.08,
    type: OscillatorType = "square",
    vol = 0.06,
    slide = 0,
  ) {
    if (!this.audible || typeof window === "undefined") return;
    // Detect ProgressionSystem XP gem pickup signature without modifying Core or RNG.
    if (
      dur === 0.05 &&
      type === "sine" &&
      vol === 0.04 &&
      slide === 0 &&
      freq >= 920 &&
      freq <= 1040
    ) {
      this.playXpGemPickup();
      return;
    }
    const eventKey = `beep:${type}:${Math.round(freq / 20) * 20}:${Math.round(dur * 100)}:${Math.round(slide / 20) * 20}`;
    if (this.shouldThrottle(eventKey, AUDIO_MIX_DEFAULTS.beepThrottleMs)) return;
    const jitter = 1 + this.nextJitterSigned() * AUDIO_MIX_DEFAULTS.defaultPitchJitter;
    this.playTone(freq * jitter, dur, type, vol, slide);
  }

  private playTone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    slide: number,
  ): void {
    if (!this.audible || typeof window === "undefined") return;
    if (this.activeBeeps.size >= AUDIO_MIX_DEFAULTS.maxBeepVoices) return;
    try {
      const { ac, sfx } = this.ensureBuses();
      if (ac.state === "suspended") {
        void ac.resume().catch((error) => this.report(error));
      }
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.value = Math.max(40, freq);
      if (slide) {
        o.frequency.exponentialRampToValueAtTime(
          Math.max(40, freq + slide),
          ac.currentTime + dur,
        );
      }
      g.gain.setValueAtTime(vol, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      o.connect(g);
      g.connect(sfx);
      this.activeBeeps.add(o);
      o.start();
      o.stop(ac.currentTime + dur);
      o.onended = () => {
        this.activeBeeps.delete(o);
        o.disconnect();
        g.disconnect();
      };
    } catch (error) {
      this.report(error);
    }
  }

  private report(error: unknown) {
    if (!this.warned) {
      console.warn("音频不可用，游戏继续以静音运行", error);
      this.warned = true;
    }
  }

  dispose() {
    this.disarmAutoplayUnlock();
    this.weapon.dispose();
    this.stopAllBgm();
    this.stopDomainAudio();
    for (const voices of this.sfxVoices.values()) {
      for (const source of voices) {
        try {
          source.stop();
        } catch {
          // Ignore already-stopped nodes.
        }
      }
    }
    this.sfxVoices.clear();
    for (const osc of this.activeBeeps) {
      try {
        osc.stop();
      } catch {
        // Ignore already-stopped nodes.
      }
    }
    this.activeBeeps.clear();
    this.buffers.clear();
    this.bgmBuffers.clear();
    this.sfxBuffers.clear();
    this.sfxLastPlayed.clear();
    this.cancelCues();
    if (this.context) {
      void this.context.close().catch((error) => this.report(error));
    }
    this.context = null;
    this.bgmDuckGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.masterGain = null;
  }
}
