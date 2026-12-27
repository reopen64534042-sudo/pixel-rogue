import type Phaser from "phaser";
import type { GameCore } from "../../core/GameCore";
import { H, W, clamp } from "../../data/constants";
import type { PixelPainter } from "../PixelPainter";
import { ammoCounter, capacitor, dashCells, domainCounter, magazine, spellCounter } from "./counters";
import { weaponGrowth, weaponRank } from "./growth";
import { paintGrowth } from "./paint";
import { KatanaLight } from "./katanaLight";
import { place } from "./pixels";
import { ResourceSampler, weaponIndex, type Signal, type WeaponIndex } from "./resources";

const PLATE = "hud-weapon-metal",
  FEET = "hud-weapon-cells";
const plateTop = H - 41;
const plateWidth = 144;

/** 两张原生像素小画布。只响应模拟时钟，不启动第二个动画循环。 */
export class WeaponHud {
  private readonly plate: Phaser.Textures.CanvasTexture;
  private readonly feet: Phaser.Textures.CanvasTexture;
  private readonly reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  private sampler = new ResourceSampler();
  private katanaLight?: KatanaLight;
  private player?: GameCore["player"];
  private weapon?: WeaponIndex;
  private wave = -1;
  private time = -1;
  private rank = 0;
  private levelAt = -Infinity;
  private frame = -1;
  private activeFeet = false;
  private dockRight = false;

  constructor(private readonly textures: Phaser.Textures.TextureManager) {
    const plate = textures.createCanvas(PLATE, plateWidth, 40);
    const feet = textures.createCanvas(FEET, 64, 32);
    if (!plate || !feet) throw new Error("Weapon HUD texture registration failed");
    this.plate = plate;
    this.feet = feet;
    plate.getContext().imageSmoothingEnabled = false;
    feet.getContext().imageSmoothingEnabled = false;
  }
  dispose() {
    this.textures.remove(PLATE);
    this.textures.remove(FEET);
  }
  capture(c: GameCore) {
    if (!c.player || c.state !== "play") return;
    const k = weaponIndex(c);
    const reset = c.player !== this.player || this.weapon !== k || c.time < this.time;
    if (reset || this.wave !== c.waveN) {
      this.dockRight = false;
      this.sampler = new ResourceSampler();
      this.frame = -1;
      this.wave = c.waveN;
    } else if (this.time === c.time) return;
    this.sampler.capture(c, k);
    const rank = weaponRank(c, k).level;
    if (reset || rank < this.rank) this.levelAt = -Infinity;
    else if (rank > this.rank) {
      this.levelAt = c.time;
      this.frame = -1;
    }
    this.rank = rank;
    this.time = c.time;
    this.player = c.player;
    this.weapon = k;
  }
  private refresh(c: GameCore) {
    const k = this.weapon;
    if (k === undefined) return;
    const frame = Math.floor(c.time * 30 + 1e-6);
    if (frame === this.frame) return;
    this.frame = frame;
    const live = !this.reduced.matches;
    const signal = this.sampler.signal(c, k, live);
    if (!c.tutorialMode) {
      const plate = this.plate.getContext();
      plate.clearRect(0, 0, plateWidth, 40);
      if (signal.k === 6) this.katanaLight ??= new KatanaLight();
      paintGrowth(plate, 4, 20, weaponGrowth(c, signal, c.time - this.levelAt), this.katanaLight);
      this.plate.refresh();
    }
    this.drawCells(signal);
  }

  private drawCells(signal: Signal) {
    if (signal.k === 6) {
      this.activeFeet = false;
      return;
    }
    const c = this.feet.getContext(),
      dash = this.sampler.dashFrame(signal.fx);
    const hasDash = !!dash && dash.cells.length > 0;
    this.activeFeet = hasDash || signal.k !== 5;
    if (!this.activeFeet) return;
    c.clearRect(0, 0, 64, 32);
    if (hasDash) dashCells(c, 32, 7, dash);
    const row = hasDash ? 17 : 10;
    switch (signal.k) {
      case 0:
        place(c, 32, row, false, () => ammoCounter(c, signal));
        break;
      case 1:
        capacitor(c, 32, row - 2, signal);
        break;
      case 2:
        magazine(c, 32, row - 2, signal);
        break;
      case 3:
        if (signal.attuned) place(c, 32, row, false, () => spellCounter(c, signal));
        break;
      case 4:
        place(c, 32, row, false, () => domainCounter(c, signal));
        break;
    }
    this.feet.refresh();
  }

  drawFeet(c: GameCore, p: PixelPainter, viewY: number) {
    if (c.state !== "play" || c.startTalentPending || c.wavePhase === "rest") return;
    this.refresh(c);
    if (!this.activeFeet) return;
    const x = clamp(Math.round(c.player.x - c.cam.x), 24, W - 24);
    const y = Math.round(c.player.y - viewY);
    // 靠下墙改放在头顶，避免脚下第二排被视口裁掉。
    const top = y + 32 > H ? y - 47 : y + 5;
    p.sprite(FEET, Math.round(c.cam.x + x) - 32, Math.round(viewY + top));
  }

  /** 贴近左下角时整组让到右侧。退出多留一段距离，防止轻微移动或震屏来回切换。 */
  drawPlate(c: GameCore, p: PixelPainter, viewY: number, showUltimate: boolean) {
    if (c.tutorialMode || c.startTalentPending || c.wavePhase === "rest") return 0;
    this.refresh(c);
    const x = c.player.x - c.cam.x;
    const y = c.player.y - viewY;
    const top = plateTop - (showUltimate && c.ultimate.art ? 22 : 0);
    const margin = this.dockRight ? 54 : 31;
    this.dockRight = x < plateWidth + margin && y > top - margin;
    const left = 2;
    const offset = this.dockRight ? W - plateWidth - 22 - left : 0;
    p.sprite(PLATE, left + offset, plateTop);
    return offset;
  }
}
