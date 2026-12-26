import Phaser from "phaser";

/** 与 src/styles/tokens.css 的 @font-face 及 --font-pixel 保持一致。 */
export const PIXEL_FONT_FAMILY = '"Fusion Pixel 12px", monospace';

export interface AtlasSpritePose {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly originX: number;
  readonly originY: number;
  readonly silhouette?: number;
  readonly crop?: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}

interface TextDrawState {
  fontSize: number;
  fillStyle: string;
  alpha: number;
  depth: number;
  scrollFactor: number;
  textAlign: CanvasTextAlign;
  /** 额外底部留白：中文在像素字体下可能超出 font-size 高度，避免下半截被纹理裁掉。 */
  paddingBottom: number;
}

/**
 * 一组 Phaser Text label。伤害飘字用固定槽位池，HUD 和短提示各用一个顺序池。
 *
 * Phaser Text 每次 setText/setFontSize/setColor/setStroke 都会重绘内部 canvas
 * 并上传纹理；固定槽位让一条浮动文字在生命周期内复用同一个 label，
 * 只有内容真正变化（新文字占用该槽）时才重建。
 */
class TextLabelPool {
  // 固定槽按首次实际绘制创建，较小的槽号可能尚未使用。
  private labels: (Phaser.GameObjects.Text | undefined)[] = [];
  private labelVal: string[] = [];
  private labelSize: number[] = [];
  private labelColor: string[] = [];
  private labelPadding: number[] = [];
  constructor(private scene: Phaser.Scene, private readonly resolution = 1) {}
  begin() {
    for (const label of this.labels) label?.setVisible(false);
  }
  draw(index: number, value: string, x: number, y: number, state: TextDrawState) {
    let label = this.labels[index];
    if (!label) {
      label = this.scene.add.text(0, 0, "", {
        fontFamily: PIXEL_FONT_FAMILY,
        fontSize: 8,
        resolution: this.resolution,
      });
      this.labels[index] = label;
    }
    if (this.labelVal[index] !== value) {
      label.setText(value);
      this.labelVal[index] = value;
    }
    if (this.labelSize[index] !== state.fontSize) {
      label.setFontSize(state.fontSize);
      this.labelSize[index] = state.fontSize;
    }
    if (this.labelColor[index] !== state.fillStyle) {
      label.setColor(state.fillStyle);
      this.labelColor[index] = state.fillStyle;
    }
    if (this.labelPadding[index] !== state.paddingBottom) {
      label.setPadding(0, 0, 0, state.paddingBottom);
      this.labelPadding[index] = state.paddingBottom;
    }
    label.setOrigin(
      state.textAlign === "center"
        ? 0.5
        : state.textAlign === "right"
          ? 1
          : 0,
      0.8,
    );
    label
      .setPosition(x, y)
      .setVisible(true)
      .setAlpha(state.alpha)
      .setDepth(state.depth)
      .setScrollFactor(state.scrollFactor);
  }
  get count() {
    return this.labels.length;
  }
}

/** Retained-mode Phaser objects, batched and reused. No per-frame Canvas texture upload. */
export class PixelPainter {
  fillStyle = "#ffffff";
  strokeStyle = "#ffffff";
  globalAlpha = 1;
  /** 纯表现层全局透明度倍率（用于友方特效透明度设置，不影响 HUD/敌人）。 */
  alphaScale = 1;
  /** 按绘制层启用。世界褪色不影响玩家、攻击提示与 HUD。 */
  worldFade = 0;
  /** 临时纯色剪影覆盖色（如敌人受击白闪），由调用方成对设置/复位。 */
  silhouetteOverride: number | null = null;
  font = `8px ${PIXEL_FONT_FAMILY}`;
  textAlign: CanvasTextAlign = "left";
  /** 浮动文字的额外底部留白（中文非像素字体时防裁切）。 */
  textPaddingBottom = 0;
  private graphics: Phaser.GameObjects.Graphics[] = [];
  private images: Phaser.GameObjects.Image[] = [];
  private hudLabels: TextLabelPool;
  private noticeLabels: TextLabelPool;
  private floatLabels: TextLabelPool;
  private gi = 0;
  private ii = 0;
  private hudIndex = 0;
  private noticeIndex = 0;
  private depth = 0;
  private hud = false;
  private active: Phaser.GameObjects.Graphics | null = null;
  constructor(private scene: Phaser.Scene) {
    // 12px 字体直接栅格化会留下半透明笔画。奇数倍纹理配合最近邻采到像素中心。
    // 短提示单独复用，出现和消失时不挤动顶栏槽位。高频伤害飘字仍用原分辨率。
    this.hudLabels = new TextLabelPool(scene, 3);
    this.noticeLabels = new TextLabelPool(scene, 3);
    this.floatLabels = new TextLabelPool(scene);
  }
  begin() {
    for (const g of this.graphics) g.setVisible(false).clear();
    for (const i of this.images) i.setVisible(false);
    this.hudLabels.begin();
    this.noticeLabels.begin();
    this.floatLabels.begin();
    this.gi = 0;
    this.ii = 0;
    this.hudIndex = 0;
    this.noticeIndex = 0;
    this.depth = 0;
    this.hud = false;
    this.active = null;
    this.globalAlpha = 1;
    this.alphaScale = 1;
    this.worldFade = 0;
    this.silhouetteOverride = null;
  }
  private scaledAlpha(alpha: number): number {
    return Math.max(0, Math.min(1, alpha * this.alphaScale));
  }
  screen() {
    this.active = null;
    this.hud = true;
  }
  private batch() {
    if (!this.active) {
      const g = this.graphics[this.gi] ?? this.scene.add.graphics();
      this.graphics[this.gi++] = g;
      g.setVisible(true)
        .setDepth(this.depth++)
        .setScrollFactor(this.hud ? 0 : 1);
      this.active = g;
    }
    return this.active;
  }
  private color(s: string) {
    const rgb = Number.parseInt(s.replace("#", ""), 16);
    const t = this.worldFade;
    if (!t) return rgb;
    const r = rgb >> 16, g = rgb >> 8 & 255, b = rgb & 255;
    const gray = 0.213 * r + 0.715 * g + 0.072 * b;
    return Math.round(r + (gray - r) * t) << 16 |
      Math.round(g + (gray - g) * t) << 8 | Math.round(b + (gray - b) * t);
  }
  /** 每张敌人图集只生成一次等尺寸灰阶副本，保留原始帧名和透明像素。 */
  private grayAtlas(key: string): string {
    const textures = this.scene.textures;
    const name = "gray:" + key;
    if (textures.exists(name)) return name;
    const atlas = textures.get(key), image = atlas.getSourceImage();
    if (!(image instanceof HTMLImageElement || image instanceof HTMLCanvasElement)) return key;
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return key;
    ctx.filter = "grayscale(100%)";
    ctx.drawImage(image, 0, 0);
    const copy = textures.addCanvas(name, canvas);
    if (!copy) return key;
    for (const id of atlas.getFrameNames()) {
      const f = atlas.get(id);
      copy.add(id, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight);
    }
    return name;
  }
  /** 一张共用的像素光晕。用原有图像池和透明叠绘，不改变后续对象的混合模式。 */
  glow(x: number, y: number, rx: number, ry: number, color: number, alpha: number, angle = 0) {
    if (alpha <= 0 || rx <= 0 || ry <= 0) return;
    const key = "pixel-light-64";
    if (!this.scene.textures.exists(key)) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, "rgba(255,255,255,1)");
      gradient.addColorStop(0.3, "rgba(255,255,255,0.46)");
      gradient.addColorStop(0.68, "rgba(255,255,255,0.12)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 64);
      if (!this.scene.textures.addCanvas(key, canvas)) return;
    }
    const before = this.globalAlpha;
    this.globalAlpha = alpha;
    this.spriteFrame(key, "__BASE", {
      x: Math.round(x), y: Math.round(y), angle, scaleX: rx / 32, scaleY: ry / 32,
      originX: 0.5, originY: 0.5, silhouette: color,
    });
    this.globalAlpha = before;
  }
  fillRect(x: number, y: number, w: number, h: number) {
    this.batch()
      .fillStyle(this.color(this.fillStyle), this.scaledAlpha(this.globalAlpha))
      .fillRect(x, y, w, h);
  }
  beginPath() {
    this.batch()
      .lineStyle(1, this.color(this.strokeStyle), this.scaledAlpha(this.globalAlpha))
      .beginPath();
  }
  moveTo(x: number, y: number) {
    this.batch().moveTo(x, y);
  }
  lineTo(x: number, y: number) {
    this.batch().lineTo(x, y);
  }
  arc(x: number, y: number, r: number, start: number, end: number) {
    this.batch().arc(x, y, r, start, end);
  }
  stroke() {
    this.batch().strokePath();
  }
  /**
   * 批量绘制陨石预警：圆环 + 十字（#112）。
   * 原先每个陨石要 2 次 beginPath + 2 次 strokePath，多个陨石时会反复打断批次；
   * 合并为一次 lineStyle + 一次 strokePath。pts 为扁平数组 [x,y,r, ...]。
   */
  meteorRing(pts: readonly number[], color: string, alpha: number) {
    if (pts.length < 3) return;
    this.active = null;
    const g = this.batch();
    g.lineStyle(1, this.color(color), this.scaledAlpha(alpha));
    g.beginPath();
    for (let i = 0; i + 2 < pts.length; i += 3) {
      const x = pts[i],
        y = pts[i + 1],
        r = pts[i + 2];
      // arc 会从上一条子路径的终点连线过来，先 moveTo 到弧起点断开
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, Math.PI * 2);
      g.moveTo(x - 6, y);
      g.lineTo(x + 6, y);
      g.moveTo(x, y - 6);
      g.lineTo(x, y + 6);
    }
    g.strokePath();
  }
  /**
   * 批量绘制三点折线（#112）。
   * 同色同 alpha 的折线合并到一次 lineStyle + beginPath + strokePath，
   * 避免每条线都走一遍 Path 生命周期而反复打断 Image 批次。
   * pts 为扁平数组 [x1,y1,mx,my,x2,y2, ...]，避免为每条线新建对象。
   */
  polyline3(pts: readonly number[], color: string, alpha: number) {
    if (pts.length < 6) return;
    this.active = null;
    const g = this.batch();
    g.lineStyle(1, this.color(color), this.scaledAlpha(alpha));
    g.beginPath();
    for (let i = 0; i + 5 < pts.length; i += 6) {
      g.moveTo(pts[i], pts[i + 1]);
      g.lineTo(pts[i + 2], pts[i + 3]);
      g.lineTo(pts[i + 4], pts[i + 5]);
    }
    g.strokePath();
  }
  /** 固定宽度束线，复用现有 Graphics 批次；不创建额外动画或纹理。 */
  beam(x1: number, y1: number, x2: number, y2: number, width: number, color: string, alpha: number) {
    this.batch().lineStyle(width, this.color(color), this.scaledAlpha(alpha)).beginPath()
      .moveTo(x1, y1).lineTo(x2, y2).strokePath();
  }
  /** 细束收尖与折射节点共用的实心多边形，沿用 Graphics 对象池。 */
  polygon(points: readonly number[], color: string, alpha: number) {
    if (points.length < 6) return;
    const g = this.batch().fillStyle(this.color(color), this.scaledAlpha(alpha)).beginPath();
    g.moveTo(points[0], points[1]);
    for (let i = 2; i + 1 < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    g.closePath().fillPath();
  }
  sprite(key: string, x: number, y: number, w?: number, h?: number, silhouette?: boolean) {
    this.active = null;
    const img =
      this.images[this.ii] ?? this.scene.add.image(0, 0, key).setOrigin(0);
    this.images[this.ii++] = img;
    img
      .setTexture(key)
      .clearTint()
      .setCrop()
      .setPosition(x, y)
      .setVisible(true)
      .setAlpha(this.scaledAlpha(this.globalAlpha))
      // 对象池跨帧复用：必须把 spriteRot 留下的旋转与「居中原点」复位。
      // 否则飞刃用过的槽位被普通贴图复用时，会带着上一帧的旋转角绘制（画面整体转动），
      // 并按中心定位导致坐标偏移半个贴图（主角偏离视觉中心）。见 Issue #85。
      .setOrigin(0)
      .setRotation(0)
      .setDepth(this.depth++)
      .setScrollFactor(this.hud ? 0 : 1);
    const tint = silhouette ? 0xffffff : this.silhouetteOverride;
    if (tint !== null) img.setTint(tint).setTintMode(Phaser.TintModes.FILL);
    if (w !== undefined && h !== undefined) img.setDisplaySize(w, h);
    else img.setScale(1);
  }
  /** 居中原点 + 旋转的精灵（Issue #3：环绕飞刃刀形绘制） */
  spriteRot(
    key: string,
    cx: number,
    cy: number,
    angle: number,
    scale = 1,
  ) {
    this.active = null;
    const img =
      this.images[this.ii] ?? this.scene.add.image(0, 0, key);
    this.images[this.ii++] = img;
    img
      .setTexture(key)
      .clearTint()
      .setCrop()
      .setVisible(true)
      .setAlpha(this.scaledAlpha(this.globalAlpha))
      .setOrigin(0.5)
      .setPosition(cx, cy)
      .setRotation(angle)
      .setScale(scale)
      .setDepth(this.depth++)
      .setScrollFactor(this.hud ? 0 : 1);
  }
  /** Atlas frame drawing shares the world sprite pool and existing draw order. */
  spriteFrame(key: string, frame: string, pose: AtlasSpritePose) {
    // 仅在褪色过渡的几帧叠画彩色与灰阶两层。其他时间复用单个精灵。
    if (this.worldFade && this.silhouetteOverride === null && pose.silhouette === undefined) {
      const gray = this.grayAtlas(key);
      if (gray !== key) {
        if (this.worldFade >= 1) key = gray;
        else {
          const t = this.worldFade, alpha = this.globalAlpha;
          this.worldFade = 0;
          this.spriteFrame(key, frame, pose);
          this.globalAlpha = alpha * t;
          this.spriteFrame(gray, frame, pose);
          this.globalAlpha = alpha;
          this.worldFade = t;
          return;
        }
      }
    }
    this.active = null;
    const img = this.images[this.ii] ?? this.scene.add.image(0, 0, key, frame);
    this.images[this.ii++] = img;
    img.setTexture(key, frame).clearTint().setCrop().setVisible(true)
      .setOrigin(pose.originX, pose.originY).setPosition(pose.x, pose.y)
      .setRotation(pose.angle).setScale(pose.scaleX, pose.scaleY)
      .setAlpha(this.scaledAlpha(this.globalAlpha)).setDepth(this.depth++)
      .setScrollFactor(this.hud ? 0 : 1);
    const tint = pose.silhouette !== undefined ? pose.silhouette : this.silhouetteOverride;
    if (tint !== null) img.setTint(tint).setTintMode(Phaser.TintModes.FILL);
    if (pose.crop) img.setCrop(pose.crop.x, pose.crop.y, pose.crop.width, pose.crop.height);
  }
  private textState(): TextDrawState {
    return {
      fontSize: Number.parseInt(this.font, 10),
      fillStyle: this.fillStyle,
      alpha: this.scaledAlpha(this.globalAlpha),
      depth: this.depth++,
      scrollFactor: this.hud ? 0 : 1,
      textAlign: this.textAlign,
      paddingBottom: this.textPaddingBottom,
    };
  }
  fillText(value: string, x: number, y: number) {
    this.active = null;
    this.hudLabels.draw(this.hudIndex++, value, x, y, this.textState());
  }
  fillNoticeText(value: string, x: number, y: number) {
    this.active = null;
    this.noticeLabels.draw(this.noticeIndex++, value, x, y, this.textState());
  }
  /** 浮动文字专用：slot 在文字生命周期内保持稳定，避免每帧重建纹理。 */
  fillTextSlot(slot: number, value: string, x: number, y: number) {
    this.active = null;
    this.floatLabels.draw(slot, value, x, y, this.textState());
  }
  /** 素材类特效按帧绘制前先确认纹理已加载，避免首帧丢图。 */
  hasTexture(key: string) {
    return this.scene.textures.exists(key);
  }
  get counts() {
    return {
      graphics: this.graphics.length,
      images: this.images.length,
      text: this.hudLabels.count + this.noticeLabels.count + this.floatLabels.count,
    };
  }
}
