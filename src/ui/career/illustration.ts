import { BACKDROP_HEIGHT } from "../../game/data/constants";

/** 生涯插画复用已画好的选人帧。只在有插画的页面请求图集，不驱动场景或战斗计时。 */
export class CareerIllustration {
  private readonly images = new Map<string, HTMLImageElement>();

  constructor(private readonly redraw: () => void) {}

  dispose(): void {
    for (const image of this.images.values()) image.onload = image.onerror = null;
    this.images.clear();
  }

  private loaded(path: string): HTMLImageElement | undefined {
    const cached = this.images.get(path);
    if (cached) return cached.complete && cached.naturalWidth ? cached : undefined;
    const image = new Image();
    this.images.set(path, image);
    image.onload = this.redraw;
    image.onerror = () => {
      if (import.meta.env.DEV) console.warn("[career] 章节插画加载失败", path);
    };
    image.src = import.meta.env.BASE_URL + "assets/expedition/" + path;
  }

  draw(root: HTMLElement, time: number): void {
    const canvas = root.querySelector<HTMLCanvasElement>("canvas[data-field]");
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { width, height } = canvas;
    const { hero, field } = canvas.dataset;
    const background = this.loaded(`field-${field}.png?sky=${BACKDROP_HEIGHT}`);
    const beast = hero && this.loaded("beast.png");
    if (!background) return;
    ctx.imageSmoothingEnabled = false;
    const left = Math.round(background.naturalWidth / 2 - width * (hero ? 0.7 : 0.5));
    ctx.drawImage(background, left, 0, width, height, 0, 0, width, height);
    if (!hero) return;
    if (beast) {
      const x = Math.round(width * 0.82), y = height - 21;
      ctx.fillStyle = "#0707147f";
      ctx.fillRect(x - 32, y - 2, 64, 5);
      ctx.fillRect(x - 27, y - 4, 54, 9);
      const pose = time % 6 > 5.45 ? 2 : 0;
      ctx.drawImage(beast, pose * 72, (Number(field) - 1) * 56, 72, 56, x - 36, y - 52, 72, 56);
    }
    const actor = root.querySelector<HTMLCanvasElement>(`canvas[data-preview$="-${hero}"]`);
    if (actor) ctx.drawImage(actor, Math.round(width * 0.57) - 24, height - 14 - 40);
    for (let i = 0; i < 20; i++) {
      const t = (i * 19 + Math.floor(time * 9)) % 100;
      ctx.fillStyle = field === "2" ? "#ffb04b" : i % 2 ? "#95ebff" : "#f8ccff";
      ctx.globalAlpha = Math.sin(t * Math.PI / 100) * 0.7;
      ctx.fillRect(Math.round(width * 0.49) + (i * 43 % Math.floor(width * 0.51)), height - t - 4, 1, i % 5 ? 1 : 2);
    }
    ctx.globalAlpha = 1;
  }
}
