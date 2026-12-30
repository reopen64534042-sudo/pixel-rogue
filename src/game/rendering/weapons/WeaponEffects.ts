import type Phaser from "phaser";
import type { GameCore } from "../../core/GameCore";
import type { WeaponEvent } from "../../core/types";
import { statBase } from "../../data/stats";
import { chargedFireRate } from "../../core/AttackSystem";
import { mageCurrentElement } from "../../core/MageProgressionSystem";
import { mageCircleRadius, mageWindup } from "../../core/MageSystem";
import { H, W, clamp } from "../../data/constants";
import { MAGE_BALANCE as MB, type MageElement } from "../../data/mageBalance";
import type { DomainHole } from "../../data/domain";
import { getLaserAim, type LaserLine } from "../../data/laser";
import type { WeaponAudio } from "../../../services/WeaponAudio";
import type { PixelPainter } from "../PixelPainter";
import { createBrush } from "./PixelBrush";
import { drawElement } from "./ElementEffects";
import { drawWell } from "./DomainEffects";
import { drawSwing } from "./SwordEffects";
import { drawImpact } from "./MissileImpact";
import { chargedAim, createShooterEffects, type BeamEnd } from "./ShooterEffects";
import { TargetMarks } from "./TargetMarks";

type Spell = GameCore["mageVisualEvents"][number];
const frame = (age: number) => Math.floor(age * 30 + 1e-6);
const margin = 8; // Keep the edge filled during camera shake.
const weaponOf = (c: GameCore) =>
  c.prof === "shooter" ? c.shooterWeapon : c.prof === "mage" ? c.mageWeapon : c.warriorStyle;

// Ignore off-screen waves. Use the same crowd threshold for paint and sound.
function crowded({ enemies, cam }: GameCore) {
  if (enemies.length < 8) return false;
  let count = 0;
  for (const e of enemies) {
    if (e.dead || e.burrowState === "under" || e.x < cam.x || e.x > cam.x + W || e.y < cam.y || e.y > cam.y + H)
      continue;
    if (++count === 8) return true;
  }
  return false;
}

/** A single nearest-neighbour texture per depth, shared by all the attacks
 * in that layer. No texture allocation per hit, upload or clock on pause. */
function layer(textures: Phaser.Textures.TextureManager, key: string) {
  const texture = textures.createCanvas(key, W + margin * 2, H + margin * 2);
  if (!texture) throw new Error(`Cannot register weapon texture ${key}`);
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  const brush = createBrush(ctx);
  let last = -1,
    x = 0,
    y = 0;
  return {
    brush,
    draw(p: PixelPainter, revision: number, cx: number, cy: number, paint: () => void) {
      if (last !== revision || x !== cx || y !== cy) {
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        paint();
        texture.refresh();
        last = revision;
        x = cx;
        y = cy;
      }
      p.sprite(key, cx, cy);
    },
    dispose() {
      textures.remove(key);
    },
  };
}

function playAttack(audio: WeaponAudio, event: WeaponEvent) {
  switch (event.kind) {
    case "shot":
      return audio.play(event.special ? "charged" : "shot");
    case "contact":
      return audio.play(event.special ? "pierce" : "contact");
    case "launch":
    case "ignite":
      return audio.play(event.kind, event.micro ? 0.55 : 1);
    case "blast": {
      if (event.micro) {
        audio.play("blastMicro", 0.78, 1);
      } else {
        const radiusScale = clamp((event.radius - 44) / 60, -0.1, 0.25);
        const rate = clamp(1 - radiusScale * 0.22, 0.88, 1.06);
        audio.play("blast", clamp(1 + radiusScale * 0.25, 0.95, 1.15), rate);
      }
      if (event.ion) audio.play("blastIon", event.micro ? 0.62 : 0.92, event.micro ? 1.12 : 1);
      return;
    }
    case "swing": {
      const strike = event.hits.length > 0;
      return audio.play(event.heavy ? (strike ? "heavyStrike" : "heavySwing") : strike ? "strike" : "swing");
    }
  }
}

/** Samples the fixed steps, including all steps between two renders. Attack
 * events contain world positions and never write back into combat or saves. */
export class WeaponEffects {
  private readonly ground: ReturnType<typeof layer>;
  private readonly front: ReturnType<typeof layer>;
  private readonly shooter: ReturnType<typeof createShooterEffects>;
  private readonly marks = new TargetMarks();
  private owner?: GameCore["player"];
  private weapon?: ReturnType<typeof weaponOf>;
  private revision = 0;
  private baseRate = 1;
  private many = false;
  private time = -1;
  private lastEvents?: WeaponEvent[];
  private lastSpells?: Spell[];
  private attacks: WeaponEvent[] = [];
  private spells: Spell[] = [];
  private seenLaserAux = new Set<LaserLine>();
  private channel = false;
  private beamEnd: BeamEnd | null = null;
  private winding: MageElement | null = null;
  private hole: DomainHole | null = null;
  private release: { x: number; y: number; at: number } | null = null;

  constructor(textures: Phaser.Textures.TextureManager) {
    this.ground = layer(textures, "weapon-attack-ground");
    this.front = layer(textures, "weapon-attack-front");
    this.shooter = createShooterEffects(this.front.brush);
  }

  private clear() {
    this.owner = this.weapon = undefined;
    this.lastEvents = this.lastSpells = undefined;
    this.attacks.length = this.spells.length = 0;
    this.seenLaserAux.clear();
    this.channel = false;
    this.beamEnd = this.winding = this.hole = this.release = null;
    this.marks.clear();
    this.time = -1;
    this.revision++;
  }

  capture(core: GameCore) {
    const { time, player, laser, domain, missile } = core;
    const audio = core.audio.weapon;
    const weapon = weaponOf(core);
    if (
      this.owner !== player ||
      this.weapon !== weapon ||
      time < this.time ||
      core.state === "start" ||
      core.state === "over"
    ) {
      if (this.owner) {
        this.clear();
        audio.stop();
      }
      if (core.state === "start" || core.state === "over" || weapon === "katana") return;
      this.owner = player;
      this.weapon = weapon;
      this.baseRate = statBase(core.prof, core.warriorStyle, core.mageWeapon).fireRate;
    }
    const channel = weapon === "laser" && laser.phase === "channel";
    let laserFocus: number | null = null;
    if (channel) {
      laserFocus = laser.focus;
      for (const line of laser.lines) {
        if (line.kind !== "main") continue;
        const f = getLaserAim(laser, line.lane).focus;
        if (f > laserFocus) laserFocus = f;
      }
    }
    const element =
      weapon === "arcane" && (core.castPhase === "windup" || core.castPhase === "cast")
        ? mageCurrentElement(core)
        : null;
    const hole = weapon === "domain" ? domain.blackHole : null;
    const firing = weapon === "missile" && missile.flights.some((m) => m.alive && m.age >= m.volley.eject);
    if (time !== this.time) this.many = crowded(core);
    const rate = weapon === "charged" ? chargedFireRate(core) : player.fireRate;
    audio.sync(core.state === "play", {
      focus: laserFocus,
      hole: !!hole,
      casting: !!element,
      inFlight: firing,
      mix: rate >= this.baseRate * 1.5 ? "fast" : this.many ? "crowd" : "normal",
    });

    // Render-only frames still sync mute, pause and focus, but never replay events.
    if (this.lastEvents === core.weaponEvents && this.lastSpells === core.mageVisualEvents && time === this.time)
      return;
    this.time = time;
    this.revision++;
    if (this.attacks.length)
      this.attacks = this.attacks.filter(
        (e) => frame(time - e.at) < (e.kind === "blast" ? 18 : e.kind === "swing" ? 14 : 7),
      );
    if (this.spells.length) this.spells = this.spells.filter((e) => frame(time - e.at) < 17);
    if (this.lastEvents !== core.weaponEvents) {
      this.lastEvents = core.weaponEvents;
      for (const event of core.weaponEvents) {
        this.attacks.push(event);
        playAttack(audio, event);
      }
    }
    if (element && element !== this.winding) {
      audio.play(`${element}Wind`, 1, clamp(0.55 / mageWindup(core), 0.78, 1.5));
    }
    this.winding = element;
    if (this.lastSpells !== core.mageVisualEvents) {
      this.lastSpells = core.mageVisualEvents;
      for (const e of core.mageVisualEvents)
        if (e.kind === "body") {
          this.spells.push(e);
          audio.play(e.element);
        }
    }

    let sawMeltdown = false;
    let sawCollapse = false;
    let sawScatter = false;
    let sawEcho = false;
    if (weapon === "laser") {
      const currentAux = new Set(laser.aux);
      for (const line of laser.aux) {
        if (this.seenLaserAux.has(line)) continue;
        if (line.kind === "pulse") {
          if (line.pulse === "meltdown") sawMeltdown = true;
          else if (line.pulse === "collapse") sawCollapse = true;
          else if (line.pulse === "scatter") sawScatter = true;
        } else if (line.kind === "echo") {
          sawEcho = true;
        }
      }
      this.seenLaserAux = currentAux;
    } else if (this.seenLaserAux.size) {
      this.seenLaserAux.clear();
    }

    if (channel !== this.channel) {
      if (channel) {
        const triple = laser.lines.filter((line) => line.kind === "main").length >= 3;
        audio.play("laserStart", triple ? 1.08 : 1);
      } else if (sawMeltdown) {
        audio.play("laserMeltdown");
      } else if (sawCollapse) {
        audio.play("laserCollapse");
      } else {
        audio.play("laserStop");
      }
      this.beamEnd = channel ? null : { x: player.x, y: player.y, angle: laser.angle, at: time };
      this.channel = channel;
    } else if (sawMeltdown) {
      audio.play("laserMeltdown");
    } else if (sawCollapse) {
      audio.play("laserCollapse");
    }
    if (sawScatter) audio.play("laserScatter");
    if (sawEcho) audio.play("laserEcho");
    if (this.beamEnd && frame(time - this.beamEnd.at) >= 4) this.beamEnd = null;
    if ((weapon === "laser" || weapon === "missile") && this.marks.capture(core)) audio.play("focus");
    if (this.hole && !hole && this.hole.age >= this.hole.life - 1e-8)
      this.release = { x: this.hole.x, y: this.hole.y, at: time };
    this.hole = hole;
    if (this.release && frame(time - this.release.at) >= 9) this.release = null;
  }

  /** Under enemies and hostile telegraphs, so a crowd remains readable. */
  drawGround(core: GameCore, p: PixelPainter, viewY: number) {
    const d = core.domain;
    const well =
      this.weapon === "domain" &&
      (d.deployment || d.fields.length || d.blackHole || this.release || d.effects.some((e) => e.kind === "slash"));
    if (
      !well &&
      !this.winding &&
      !this.spells.length &&
      !this.attacks.some((e) => e.kind === "blast" || e.kind === "swing")
    )
      return;
    const cx = Math.round(core.cam.x) - margin,
      cy = Math.round(viewY) - margin;
    const brush = this.ground.brush;
    const { many } = this;
    this.ground.draw(p, this.revision, cx, cy, () => {
      if (well) drawWell(brush, core, cx, cy, many, this.release);
      if (this.spells.length || this.winding) {
        const x = core.player.x - cx,
          y = core.player.y - cy;
        const total = Math.max(0.001, mageWindup(core));
        const fast = total < MB.castWindup * 0.75;
        for (const e of this.spells)
          drawElement(brush, e.element, x, y, e.x - cx, e.y - cy, e.radius, frame(core.time - e.at), null, fast, many);
        if (this.winding) {
          const remain =
            core.castT + (core.castPhase === "windup" ? total * (1 - MB.castWindupInterruptible / MB.castWindup) : 0);
          drawElement(
            brush,
            this.winding,
            x,
            y,
            core.castX - cx,
            core.castY - cy,
            mageCircleRadius(core),
            0,
            clamp(1 - remain / total, 0, 1),
            fast,
            many,
          );
        }
      }
      for (const event of this.attacks) {
        const t = frame(core.time - event.at);
        if (event.kind === "swing") drawSwing(brush, event, t, cx, cy);
        if (event.kind === "blast") drawImpact(brush, event, t, event.x - cx, event.y - cy, many);
      }
    });
  }

  /** Above actors and projectiles, below hostile shots and floating labels. */
  drawForeground(core: GameCore, p: PixelPainter, viewY: number) {
    const { weapon, shooter } = this;
    if (weapon !== "charged" && weapon !== "laser" && weapon !== "missile") return;
    if (weapon === "laser" && !this.channel && !this.beamEnd) return;
    if (weapon === "missile" && !core.missile.flights.length && !core.missile.beacon && !this.attacks.length) return;
    const aim = weapon === "charged" ? chargedAim(core) : null;
    if (weapon === "charged" && !core.bullets.length && !this.attacks.length && aim === null) return;
    const cx = Math.round(core.cam.x) - margin,
      cy = Math.round(viewY) - margin;
    this.front.draw(p, this.revision, cx, cy, () => {
      for (const e of this.attacks) shooter.burst(e, frame(core.time - e.at), e.x - cx, e.y - cy);
      if (weapon === "charged") shooter.charged(core, cx, cy, aim);
      if (weapon === "laser") shooter.laser(core, cx, cy, this.beamEnd);
      if (weapon === "missile") shooter.missiles(core, cx, cy);
      this.marks.draw(this.front.brush, core.time, cx, cy, shooter.lock);
    });
  }

  dispose() {
    this.clear();
    this.ground.dispose();
    this.front.dispose();
  }
}
