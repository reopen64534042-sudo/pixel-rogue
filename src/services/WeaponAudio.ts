import { WEAPON_CUES, type WeaponCue } from "../game/data/weaponSound";
import type { DomainSoundId } from "../game/data/domainAudio";

type Mix = "normal" | "crowd" | "fast";
interface SoundState {
  focus: number | null;
  hole: boolean;
  casting: boolean;
  inFlight: boolean;
  mix: Mix;
}
type Bed = "beam" | "focused" | "gravity";
type Attack = Exclude<WeaponCue, Bed>;
type Output = { ac: AudioContext; sfx: GainNode; buffer: Promise<AudioBuffer> };
interface Voice {
  key: WeaponCue;
  source: AudioBufferSourceNode;
  gain: GainNode;
  level: number;
}

// One cue per action. The field lands on link and the triangle closes on
// convergence. Keep all talent, shield, level and remnant samples independent.
export const DOMAIN_ATTACKS: Partial<Record<DomainSoundId, Attack | null>> = {
  "field-deploy": null,
  "field-link": "field",
  "triangle-close": null,
  "collapse-in": "converge",
  "blackhole-impact": "collapse",
  "blackhole-release": "release",
  "blackhole-loop": null,
  "slash-a": "slash",
  "slash-b": "slash",
  "slash-c": "slash",
};

const priorityAttacks = new Set<Attack>(["blast", "heavyStrike", "laserMeltdown", "collapse"]);
const replaceableVoices = new Set<WeaponCue>(["blastMicro", "ignite", "contact", "shot"]);

const cooldown: Partial<Record<Attack, number>> = {
  contact: 0.115,
  pierce: 0.1,
  shot: 0.055,
  charged: 0.055,
  launch: 0.09,
  ignite: 0.09,
  blast: 0.085,
  blastMicro: 0.042,
  blastIon: 0.075,
  focus: 0.19,
  slash: 0.18,
  laserStart: 0.08,
  laserStop: 0.08,
  laserCollapse: 0.09,
  laserMeltdown: 0.12,
  laserScatter: 0.2,
  laserEcho: 0.12,
};

/** Audio time limits simultaneous voices. Game state alone owns sustained sounds.
 * Loading the bank never queues a delayed attack or restarts a stopped loop. */
export class WeaponAudio {
  private output?: Output;
  private bank?: AudioBuffer;
  private active = false;
  private mix: Mix = "normal";
  private readonly voices = new Set<Voice>();
  private readonly beds = new Map<Bed, Voice>();
  private readonly last = new Map<Attack, number>();
  private readonly sequence = new Map<Attack, number>();

  constructor(
    private readonly open: () => Output,
    private readonly audible: () => boolean,
    private readonly report: (error: unknown) => void,
  ) {}

  sync(active: boolean, { focus, hole, casting, inFlight, mix }: SoundState) {
    if (!active || !this.audible()) {
      if (this.active) this.stop();
      return;
    }
    this.mix = mix;
    if (!this.active) {
      this.active = true;
      try {
        if (!this.output) {
          const output = (this.output = this.open());
          void output.buffer
            .then((buffer) => {
              if (this.output === output) this.bank = buffer;
            })
            .catch((error) => {
              // Retry on the next activation, never once per frame.
              if (this.output !== output) return;
              this.output = undefined;
              this.report(error);
            });
        }
        if (this.output.ac.state === "suspended") void this.output.ac.resume().catch(this.report);
      } catch (error) {
        this.report(error);
      }
    }
    if (!this.bank) return;
    const angle = ((focus ?? 0) * Math.PI) / 2;
    this.bed("beam", focus === null ? 0 : Math.cos(angle));
    this.bed("focused", focus === null ? 0 : Math.sin(angle));
    this.bed("gravity", hole ? 1 : 0);
    for (const voice of this.voices) {
      if ((!casting && voice.key.endsWith("Wind")) || (!inFlight && voice.key === "ignite")) this.fade(voice);
    }
  }

  play(key: Attack, level = 1, rate = 1) {
    if (!this.active || !this.audible() || !this.bank || !this.output) return;
    const now = this.output.ac.currentTime;
    const age = (id: Attack) => now - (this.last.get(id) ?? -Infinity);
    if (age(key) < (cooldown[key] ?? 0.055)) return;
    if (key === "slash" && (age("collapse") < 0.2 || age("converge") < 0.36)) return;
    if (key === "field" && (this.beds.has("gravity") || age("converge") < 0.36)) level *= 0.33;
    if ((key === "contact" || key === "pierce") && Math.min(age("shot"), age("charged")) < 0.07) level *= 0.4;
    // Wind and slash are detail-only samples. Reuse their PCM at the
    // same reduced levels as the separately rendered grain in the other cues.
    if (key.endsWith("Wind") || key === "slash") {
      if (this.mix === "fast") level *= 0.48 / 0.87;
      if (this.mix === "crowd") level *= 0.58 / 0.87;
    }
    if (this.mix === "fast" && (key === "contact" || key === "pierce")) level *= 0.58 / 0.93;
    if (age(key) < 0.18) level *= 0.76;
    if (this.voices.size >= 8) {
      if (!priorityAttacks.has(key)) return;
      const victim = Array.from(this.voices).find((voice) => replaceableVoices.has(voice.key));
      if (!victim) return;
      this.fade(victim);
    }
    this.last.set(key, now);
    // Independent round-robin takes never consume combat randomness.
    const cue = WEAPON_CUES[key];
    const index = this.sequence.get(key) ?? 0;
    this.sequence.set(key, (index + 1) % cue.count);
    const voice = this.create(key, level / Math.sqrt(1 + 0.32 * this.voices.size));
    this.voices.add(voice);
    voice.source.playbackRate.value = rate;
    voice.source.start(now, cue[this.mix] + index * (cue.length + 0.01), cue.length);
  }

  private create(key: WeaponCue, level: number): Voice {
    const { ac, sfx } = this.output!;
    const source = ac.createBufferSource(),
      gain = ac.createGain();
    source.buffer = this.bank!;
    gain.gain.value = level * 0.45;
    source.connect(gain).connect(sfx);
    const voice = { key, source, gain, level };
    source.onended = () => {
      this.voices.delete(voice);
      source.disconnect();
      gain.disconnect();
    };
    return voice;
  }

  private bed(key: Bed, level: number) {
    let voice = this.beds.get(key);
    if (level < 0.001) {
      if (voice) {
        this.fade(voice);
        this.beds.delete(key);
      }
      return;
    }
    if (!voice) {
      voice = this.create(key, 0);
      const { normal: start, length } = WEAPON_CUES[key];
      voice.source.loop = true;
      voice.source.loopStart = start;
      voice.source.loopEnd = start + length;
      voice.source.start(0, start);
      this.beds.set(key, voice);
    }
    if (Math.abs(voice.level - level) > 0.001) {
      voice.level = level;
      voice.gain.gain.setTargetAtTime(level * 0.45, this.output!.ac.currentTime, key === "gravity" ? 0.055 : 0.021);
    }
  }

  private fade(voice: Voice) {
    const now = voice.source.context.currentTime;
    this.voices.delete(voice);
    voice.gain.gain.setTargetAtTime(0, now, 0.006);
    voice.source.stop(now + 0.032);
  }

  stop() {
    this.active = false;
    this.last.clear();
    for (const voice of this.voices) this.fade(voice);
    for (const voice of this.beds.values()) this.fade(voice);
    this.beds.clear();
  }

  dispose() {
    this.stop();
    this.output = undefined;
    this.bank = undefined;
    this.sequence.clear();
  }
}
