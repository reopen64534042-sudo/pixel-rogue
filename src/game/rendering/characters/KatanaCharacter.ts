import { CHARACTER_ART } from "../../data/characterArt";
import type Phaser from "phaser";
import type { GameCore } from "../../core/GameCore";
import type { PixelPainter } from "../PixelPainter";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";

export const KATANA_CHARACTER = {
  texture: "character-katana-ronin",
  image: CHARACTER_ART.katana,
  frameSize: 64,
  columns: 4,
  rows: 16,
  anchorX: 32,
  anchorY: 59,
  footOffsetY: 5,
} as const;

type Action = "idle" | "run" | "attack" | "dash" | "iaidash";
const ACTION_ROW: Readonly<Record<Exclude<Action, "iaidash">, number>> = { idle: 0, run: 1, attack: 2, dash: 3 };
// Hits already settle when a Slash is emitted: start on the cut, never add a windup.
const ATTACK_FRAMES = [2, 2, 3, 0] as const;
/**
 * M3 居合专属四帧序列：只复用现有表的出刀/冲刺帧重编排（不重画像素），
 * 帧序为 压身(dash2) → 切出(attack2) → 减速(dash1) → 收刀(attack3)。
 * 与普通冲刺（dash 行四帧低伏循环）和跑动（run 行摆臂）有可辨认的剪影差异；
 * 左右向各一套（右侧表内帧 0-15，左侧 +16）。
 */
const IAI_DASH_FRAMES_RIGHT = [14, 10, 13, 11] as const;
const IAI_DASH_FRAMES_LEFT = [30, 26, 29, 27] as const;
/** 居合三段占 0.16s 冲刺的前/中/后；收刀在其后 0.12 秒内完成，不延长无敌。 */
const IAI_SHEATH_SECONDS = 0.12;

// 千刃展开时取同姿势的无刀帧，刀柄、衣摆和镜像仍完整。
const FRAGMENTED_OFFSET = 32;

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
  /** 最近一次看到居合冲刺的模拟时间；-1 = 当前不在/未进入居合动作。 */
  private iaiLastSeenT = -1;

  reset(): void {
    this.fragmented = false;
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
    const moved = Math.hypot(p.x - this.x, p.y - this.y) > 0.01;
    if (moved && Math.abs(p.dx) > 0.01) this.direction = p.dx < 0 ? "left" : "right";
    let slash: GameCore["slashes"][number] | undefined;
    for (let i = core.slashes.length - 1; i >= 0; i--) {
      const candidate = core.slashes[i];
      if (candidate.weapon === "katana" && candidate.life > 0 && !candidate.impact &&
          Math.hypot(candidate.x - p.x, candidate.y - p.y) < 18) {
        slash = candidate;
        break;
      }
    }
    // M3 居合专属动作：rush 进行中按 t 选拔刀→突进→最前三段；结束后 0.12s 内
    // 播收刀帧（纯表现，不延长无敌、不追加伤害）。方向取本次锁定的冲刺方向。
    const rush = core.warriorIaiRush;
    const swap = core.ultimate.shadow;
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
      !rush && this.action === "iaidash" &&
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
    if (p.dashT > 0) {
      action = "dash";
      frame = Math.min(3, Math.max(0, Math.floor((1 - p.dashT / 0.16) * 4)));
    } else if (slash) {
      action = "attack";
      const facing = Math.cos(slash.a);
      if (Math.abs(facing) > 0.1) this.direction = facing < 0 ? "left" : "right";
      const progress = Math.min(3, Math.max(0, Math.floor((1 - slash.life / slash.max) * 4)));
      frame = ATTACK_FRAMES[progress];
    } else {
      action = moved ? "run" : "idle";
      this.elapsed = action === this.action ? this.elapsed + Math.max(0, dt) : 0;
      frame = Math.floor(this.elapsed * (action === "run" ? 10 : 3)) % 4;
    }
    if (action !== this.action) this.elapsed = 0;
    this.action = action;
    this.frame = (this.direction === "left" ? 16 : 0) + ACTION_ROW[action] * 4 + frame;
    this.time = core.time;
    this.x = p.x;
    this.y = p.y;
  }

  /** The same pose is reused by the body and its actual dash afterimages. */
  draw(painter: PixelPainter, x: number, y: number): boolean {
    if (this.frame === null || !painter.hasTexture(KATANA_CHARACTER.texture)) return false;
    const { texture, frameSize, anchorX, anchorY, footOffsetY } = KATANA_CHARACTER;
    const frame = this.frame + (this.fragmented ? FRAGMENTED_OFFSET : 0);
    painter.spriteFrame(texture, String(frame), {
      x: Math.round(x), y: Math.round(y) + footOffsetY,
      originX: anchorX / frameSize, originY: anchorY / frameSize,
      angle: 0, scaleX: 1, scaleY: 1,
    });
    return true;
  }
}
