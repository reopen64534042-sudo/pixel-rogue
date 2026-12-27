import { CHARACTER_ART } from "../../data/characterArt";
import type Phaser from "phaser";
import type { GameCore } from "../../core/GameCore";
import type { Enemy, Slash } from "../../core/types";
import { FIXED_STEP } from "../../core/FixedClock";
import type { PixelPainter } from "../PixelPainter";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import { PALETTE_HEX as P } from "../../data/palette";
import {
  BLADE_ANGLES, BLADE_LENGTH, CUT_SHEET, GUARD_STEPS, RELEASE_STEPS, STROKE_STEPS, bladeTransform, cutLight, cutStep,
  drawSwingBlade, readyPose, releasePose, swingPose, type SwingPose,
} from "./KatanaSwing";

export const KATANA_CHARACTER = {
  texture: "character-katana-ronin",
  image: CHARACTER_ART.katana,
  frameSize: 64,
  columns: 4,
  rows: 16,
  anchorX: 32,
  anchorY: 59,
  footOffsetY: 5,
  hiltOffset: 32,
} as const;

type Action = "idle" | "run" | "attack" | "dash" | "iaidash";
const ACTION_ROW: Readonly<Record<Exclude<Action, "iaidash">, number>> = { idle: 0, run: 1, attack: 2, dash: 3 };
/**
 * 居合沿用基础表的压身、切出、减速和收刀，普攻另取独立握刀姿势。
 * 基础表右向 0–15，左向 +16，千刃只露刀柄与刀镡的同姿势 +32。
 */
const IAI_DASH_FRAMES_RIGHT = [14, 10, 13, 11] as const;
const IAI_DASH_FRAMES_LEFT = [30, 26, 29, 27] as const;
/** 居合三段占 0.16s 冲刺的前/中/后；收刀在其后 0.12 秒内完成，不延长无敌。 */
const IAI_SHEATH_SECONDS = 0.12;

interface Windup {
  target: Enemy;
  distance: number;
  left: boolean;
  step: number;
  compact: boolean;
}

export function registerKatanaCharacter(textures: Phaser.Textures.TextureManager, image: HTMLImageElement): void {
  const { texture, frameSize, columns, rows } = KATANA_CHARACTER;
  if (image.naturalWidth !== frameSize * columns || image.naturalHeight !== frameSize * rows)
    throw new Error("Katana character sheet must be 256x1024 pixels");
  if (textures.exists(texture)) return;
  if (!textures.addSpriteSheet(texture, image, { frameWidth: frameSize, frameHeight: frameSize }))
    throw new Error("Cannot register katana character sheet");
}

/** Scene-owned presentation state. It observes real movement and never writes to Core. */
export class KatanaCharacter {
  private player: GameCore["player"] | null = null;
  private time = 0;
  private x = 0;
  private y = 0;
  private direction: "right" | "left" = "right";
  private action: Action = "idle";
  private elapsed = 0;
  private frame: number | null = null;
  private fragmented = false;
  private cut: SwingPose | null = null;
  private activeSlash?: Slash;
  private windup: Windup | null = null;
  private stroke: { cross: boolean; left: boolean; aim: number; end: number } | null = null;
  private readonly tipTrail: ReturnType<typeof bladeTransform>[] = [];
  /** 最近一次看到居合冲刺的模拟时间；-1 = 当前不在/未进入居合动作。 */
  private iaiLastSeenT = -1;

  reset(): void {
    this.fragmented = false;
    this.cut = null;
    this.activeSlash = undefined;
    this.stroke = null;
    this.windup = null;
    this.tipTrail.length = 0;
    this.player = null;
    this.frame = null;
    this.elapsed = 0;
    this.action = "idle";
    this.direction = "right";
    this.iaiLastSeenT = -1;
  }

  capture(core: GameCore): void {
    if (core.prof !== "warrior" || core.warriorStyle !== "katana") {
      this.reset();
      return;
    }
    const p = core.player;
    if (this.player !== p || core.time < this.time) {
      this.reset();
      this.player = p;
      this.time = core.time;
      this.x = p.x;
      this.y = p.y;
      this.direction = p.dx < 0 ? "left" : "right";
    }
    this.fragmented = !!core.ultimate.blades;
    // No simulation step means no animation, input-facing change, or pause snap.
    const dt = core.time - this.time;
    if (dt === 0 && this.frame !== null) return;
    const previous = this.cut;
    const windup = this.windup;
    this.windup = null;
    const wasLeft = this.direction === "left";
    const moved = Math.hypot(p.x - this.x, p.y - this.y) > 0.01;
    if (moved && Math.abs(p.dx) > 0.01 && !this.activeSlash?.spin)
      this.direction = p.dx < 0 ? "left" : "right";
    // 只接新刀或当前这一刀。移动不会截断随挥，技能也不会结束后再捡起旧刀光。
    let slash: Slash | undefined, spin: Slash | undefined;
    for (let i = core.slashes.length - 1; i >= 0; i--) {
      const candidate = core.slashes[i];
      if (candidate.weapon !== "katana" || candidate.life <= 0 || candidate.impact) continue;
      if (candidate !== this.activeSlash && candidate.max - candidate.life > FIXED_STEP + 1e-6) continue;
      // 普通冲刺也能出新刀。高速离开落刀点后回到低伏，不把远处的残光拖回来。
      if (p.dashT > 0 && Math.hypot(p.x - candidate.x, p.y - candidate.y) > 18) continue;
      if (candidate.spin) { spin ??= candidate; continue; }
      slash = candidate;
      break;
    }
    slash ??= spin;
    // 连斩在相邻固定步追加时，真身沿第一刀继续切过目标。所有刀光仍逐刀独立播放。
    const active = this.activeSlash;
    if (slash && active && slash !== active && !slash.spin && !active.spin &&
        active.life > 0 && cutStep(active, FIXED_STEP) <= 2 &&
        Math.cos(slash.a - active.a) > 0.94 && core.slashes.includes(active)) {
      slash = active;
    }
    const beat = slash ? cutStep(slash, FIXED_STEP) : 0;
    const fresh = slash !== this.activeSlash;
    const drawTrail = slash && !slash.spin && !this.fragmented && cutLight(beat) < 4;
    if (!drawTrail || fresh) this.tipTrail.length = 0;
    this.cut = null;
    this.activeSlash = undefined;
    // M3 居合专属动作：rush 进行中按 t 选拔刀→突进→最前三段；结束后 0.12s 内
    // 播收刀帧（纯表现，不延长无敌、不追加伤害）。方向取本次锁定的冲刺方向。
    const rush = core.warriorIaiRush;
    const swap = core.ultimate.shadow;
    // 击杀最后一只怪后保留该刀的转肩方向，退场时不再接下一刀。
    if (rush || swap?.returning || (!slash && (p.dashT > 0 || core.wavePhase !== "fight"))) this.stroke = null;
    if (swap?.motion?.body && !rush) {
      const age = swap.step - swap.motion.start;
      const travel = WB.shadow.swap.travel;
      if (age <= travel || (age < travel + 15 && !moved && !slash && p.dashT <= 0)) {
        this.direction = Math.cos(swap.motion.angle) < 0 ? "left" : "right";
        const pose = age < 3 ? 14 : age < 10 ? 10 : age <= travel ? 13 : age < travel + 6 ? 10 : 11;
        this.frame = (this.direction === "left" ? 16 : 0) + pose;
        this.action = "attack";
        this.time = core.time; this.x = p.x; this.y = p.y;
        return;
      }
    }
    const sheathing =
      !rush && !slash && this.action === "iaidash" &&
      this.iaiLastSeenT >= 0 && core.time - this.iaiLastSeenT < IAI_SHEATH_SECONDS;
    if (rush || sheathing) {
      this.iaiLastSeenT = rush ? core.time : this.iaiLastSeenT;
      if (rush) this.direction = rush.dx < 0 ? "left" : "right";
      // 真身原地朝锁定的阵心出刀，移动的只有刀影。
      if (core.iaiStar && core.iaiStar.age < WB.iai.foldback.duration) {
        const offset = core.iaiStar.center.x - p.x;
        if (Math.abs(offset) > 1) this.direction = offset < 0 ? "left" : "right";
        const progress = core.iaiStar.age / WB.iai.foldback.duration;
        this.action = "iaidash";
        this.frame = (this.direction === "left" ? 16 : 0) + (progress < 0.15 ? 8 : core.iaiStar.age <= WB.iai.motion.fifthStart ? 9 : 10);
        this.time = core.time;
        this.x = p.x;
        this.y = p.y;
        return;
      }
      const frames = this.direction === "left" ? IAI_DASH_FRAMES_LEFT : IAI_DASH_FRAMES_RIGHT;
      const stage = rush
        ? rush.flash || rush.t <= WB.iai.motion.drawTime ? 0
          : rush.t <= WB.iai.motion.burstEnd ? 1
            : 2
        : 3;
      this.action = "iaidash";
      this.frame = frames[stage];
      this.time = core.time;
      this.x = p.x;
      this.y = p.y;
      return;
    }
    let action: Action, frame: number;
    if (p.dashT > 0 && !slash) {
      action = "dash";
      frame = Math.min(3, Math.max(0, Math.floor((1 - p.dashT / 0.16) * 4)));
    } else if (slash) {
      action = "attack";
      this.activeSlash = slash;
      if (!slash.spin) this.direction = Math.cos(slash.a) < 0 ? "left" : "right";
      if (fresh) {
        const left = this.direction === "left";
        this.stroke = slash.spin ? null : {
          cross: this.followingCut(core.time, left),
          left, aim: Math.atan2(Math.sin(slash.a), Math.abs(Math.cos(slash.a))),
          end: core.time + slash.life,
        };
      }
      this.cut = swingPose(slash, beat, this.stroke?.cross ?? false);
      if (drawTrail) {
        const left = this.direction === "left";
        if (fresh && previous && previous.body % STROKE_STEPS === GUARD_STEPS - 1 && left === wasLeft &&
            Math.floor(previous.body / STROKE_STEPS) === Math.floor(this.cut.body / STROKE_STEPS)) {
          const turn = (this.cut.blade - previous.blade) * 2 * Math.PI / BLADE_ANGLES;
          if (Math.sin(turn) > 0) this.tipTrail.push(bladeTransform(previous, this.x, this.y, left));
        }
        this.tipTrail.push(bladeTransform(this.cut, p.x, p.y, left));
        if (this.tipTrail.length > 4) this.tipTrail.shift();
      }
      // 挥刀图集缺失时，按高位到低位播放基础表的攻击行。
      frame = Math.min(3, Math.max(0, Math.floor((1 - slash.life / slash.max) * 4)));
    } else {
      action = moved ? "run" : "idle";
      this.elapsed = action === this.action ? this.elapsed + Math.max(0, dt) : 0;
      frame = Math.floor(this.elapsed * (action === "run" ? 10 : 3)) % 4;
      if (this.stroke) {
        const release = Math.floor((core.time - this.stroke.end) / FIXED_STEP + 1e-6);
        if (release >= 0 && release < RELEASE_STEPS) {
          this.direction = this.stroke.left ? "left" : "right";
          this.cut = releasePose(release, this.stroke.aim, this.stroke.cross);
        }
      }
    }
    // 前刀的锋芒已过才能借随挥接下一刀。时间不足时贴腰引刀，避免跳回肩后的大蓄势。
    if ((!slash || (!slash.spin && beat >= 6)) && p.dashT <= 0 && !core.tutorialMode &&
        core.wavePhase === "fight" && p.fireCd > 0 && p.fireCd <= GUARD_STEPS * FIXED_STEP) {
      this.prepareCut(core, windup);
    }
    if (action !== this.action) this.elapsed = 0;
    this.action = action;
    this.frame = (this.direction === "left" ? 16 : 0) + ACTION_ROW[action] * 4 + frame;
    this.time = core.time;
    this.x = p.x;
    this.y = p.y;
  }

  // 第一只敌人常在冷却即将结束时才进圈。只观察同一个目标连续两步的相对距离，
  // 预计能在本次起手内接近才先转身。外圈停住或退开时放松回位，不产生刀光和命中。
  private prepareCut(core: GameCore, previous: Windup | null): void {
    const p = core.player;
    const target = core.nearestEnemy(p.x, p.y, p.attackRange + 16);
    if (!target) return;
    const dx = target.x - p.x, dy = target.y - p.y;
    const left = dx < 0, distance = Math.hypot(dx, dy);
    const last = previous?.target === target && previous.left === left ? previous : null;
    const closing = last ? last.distance - distance : 0;
    const gap = distance - p.attackRange;
    // 判定要求严格进入射程。静止或远离时让等待步数大于完整预备段。
    const approach = gap < 0 ? 0 : closing > 0.05 ? 1 + Math.floor(gap / closing) : GUARD_STEPS + 1;
    const remaining = Math.max(approach, Math.ceil(p.fireCd / FIXED_STEP));
    let step = GUARD_STEPS - remaining;
    const continuing = last && last.step >= 0;
    if (continuing) step = step < 0 ? last.step - 1 : Math.max(last.step, step);
    const compact = continuing ? last.compact :
      step >= 2 || this.followingCut(core.time + remaining * FIXED_STEP, left);
    this.windup = { target, distance, left, step: Math.max(-1, step), compact };
    if (step < 0) return;
    this.direction = left ? "left" : "right";
    this.cut = readyPose(step, Math.atan2(dy, Math.abs(dx)), compact);
  }

  // 同侧持续出刀时交替转肩。换向、脱战和技能打断后重新起势。
  private followingCut(time: number, left: boolean): boolean {
    return !!this.stroke && !this.stroke.cross && this.stroke.left === left && time - this.stroke.end < 0.36;
  }

  /** The same pose is reused by the body and its actual dash afterimages. */
  draw(painter: PixelPainter, x: number, y: number, deferWeapon = false): boolean {
    if (this.frame === null) return false;
    if (this.cut && painter.hasTexture(CUT_SHEET.key)) {
      const left = this.direction === "left";
      if (this.cut.behind && !this.fragmented) drawSwingBlade(painter, this.cut, x, y, left, false);
      painter.spriteFrame(CUT_SHEET.key, String(this.cut.body), {
        x: Math.round(x), y: Math.round(y), originX: 0.5, originY: 54 / 64,
        angle: 0, scaleX: left ? -1 : 1, scaleY: 1,
      });
      if (!deferWeapon) drawSwingBlade(painter, this.cut, x, y, left, this.fragmented || this.cut.behind);
      return true;
    }
    if (!painter.hasTexture(KATANA_CHARACTER.texture)) return false;
    const { texture, frameSize, anchorX, anchorY, footOffsetY } = KATANA_CHARACTER;
    const frame = this.frame + (this.fragmented ? KATANA_CHARACTER.hiltOffset : 0);
    painter.spriteFrame(texture, String(frame), {
      x: Math.round(x), y: Math.round(y) + footOffsetY,
      originX: anchorX / frameSize, originY: anchorY / frameSize,
      angle: 0, scaleX: 1, scaleY: 1,
    });
    return true;
  }

  /** 真身手中钢刃放在脚下势条前，残像和上举时的背侧刀身仍随人物分层。 */
  drawWeapon(painter: PixelPainter, alpha: number, fxAlpha: number): void {
    if (!this.cut || alpha <= 0.02 || !painter.hasTexture(CUT_SHEET.key)) return;
    // 刀尖绕移动中的握点扫弧。两帧间角度较大时也不抄近路穿过人物。
    for (let i = 1; i < this.tipTrail.length; i++) {
      const a = this.tipTrail[i - 1], b = this.tipTrail[i];
      const turn = Math.atan2(Math.sin(b.angle - a.angle), Math.cos(b.angle - a.angle));
      const steps = Math.max(1, Math.ceil(Math.abs(turn) / 0.23));
      let x = a.x + BLADE_LENGTH * Math.cos(a.angle), y = a.y + BLADE_LENGTH * Math.sin(a.angle);
      for (let n = 1; n <= steps; n++) {
        const t = n / steps, angle = a.angle + turn * t;
        const px = a.x + (b.x - a.x) * t + BLADE_LENGTH * Math.cos(angle);
        const py = a.y + (b.y - a.y) * t + BLADE_LENGTH * Math.sin(angle);
        const k = (i - 1 + t) / (this.tipTrail.length - 1);
        painter.beam(x, y, px, py, 3.5 * k, P.iceDeep, alpha * fxAlpha * k * 0.34);
        painter.beam(x, y, px, py, 1, P.iceCyan, alpha * fxAlpha * k * 0.82);
        x = px;
        y = py;
      }
    }
    const previous = painter.globalAlpha;
    painter.globalAlpha = alpha;
    drawSwingBlade(painter, this.cut, this.x, this.y, this.direction === "left", this.fragmented || this.cut.behind);
    painter.globalAlpha = previous;
  }
}
