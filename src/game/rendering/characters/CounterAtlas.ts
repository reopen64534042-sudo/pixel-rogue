import type Phaser from "phaser";
import type { PixelPainter } from "../PixelPainter";

type Cell = [number, number, number, number, number, number];
type Sprite = { key: string; ox: number; oy: number; w: number; h: number };
const folder = import.meta.env.BASE_URL + "assets/counter/";

/** 角色选派后才读底层动作。按阶位预取下一套，裁空后的脚底锚点允许在单格外。 */
export class CounterAtlas {
  private readonly requested = new Set<number>();
  private readonly frames = new Map<string, Sprite>();

  warm(scene: Phaser.Scene, rank: number) {
    for (let group = 0; group <= Math.min(3, rank + 1); group++) {
      if (this.requested.has(group)) continue;
      this.requested.add(group);
      void this.load(scene, group).catch(error => {
        console.warn("反击流图集加载失败", group, error);
      });
    }
  }

  private async load(scene: Phaser.Scene, group: number) {
    const res = await fetch(folder + group + ".json");
    if (!res.ok) throw new Error(String(res.status));
    const sheets: Record<string, Cell>[] = await res.json();
    await Promise.all(sheets.map(async (cells, i) => {
      const key = "counter-" + group + "-" + i;
      const ext = group === 3 && [0, 1, 3].includes(i) ? ".png" : ".webp";
      if (!scene.textures.exists(key)) {
        const image = new Image();
        image.src = folder + group + "-" + i + ext;
        await image.decode();
        if (!scene.sys.isActive()) { this.requested.delete(group); return; }
        const texture = scene.textures.addImage(key, image);
        if (!texture) throw new Error(key);
        for (const [id, [x, y, w, h]] of Object.entries(cells)) texture.add(id, 0, x, y, w, h);
      }
      for (const [id, [, , w, h, ox, oy]] of Object.entries(cells))
        this.frames.set(id, { key, ox, oy, w, h });
    }));
  }

  get ready() { return this.frames.has("idle-0"); }

  paint(p: PixelPainter, name: string, step: number, x: number, y: number, face = 1, opacity = 1,
    angle = 0, scale = 1, shutter = 0) {
    const id = name + "-" + step, f = this.frames.get(id);
    if (!f || opacity <= 0 || !p.hasTexture(f.key)) return false;
    const alpha = p.globalAlpha;
    p.globalAlpha *= opacity;
    const pose = { x: Math.round(x), y: Math.round(y), angle, scaleX: face * scale, scaleY: 1,
      originX: f.ox/f.w, originY: f.oy/f.h };
    if (shutter > 0) {
      for (let row = 0; row < f.h; row += 7) {
        const height = Math.min(f.h-row, Math.round(7*(1-shutter)));
        if (height) p.spriteFrame(f.key, id, { ...pose, crop: { x: 0, y: row, width: f.w, height } });
      }
    } else p.spriteFrame(f.key, id, pose);
    p.globalAlpha = alpha;
    return true;
  }
}
