import type { KatanaShadow } from "../../core/KatanaShadow";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import { KATANA_CHARACTER as sheet } from "../characters/KatanaCharacter";
import type { PixelPainter } from "../PixelPainter";

const cfg = WB.shadow;

/** 复用浪人原帧的剪影。原点持刀、压身、拔刀、还鞘，禁止读取真身当前帧。 */
function drawOrigin(ctx: PixelPainter, shadow: KatanaShadow, alpha: number, age: number) {
  const x = Math.round(shadow.x), y = Math.round(shadow.y);
  const facing = shadow.end.x < shadow.x ? -1 : 1;
  const frame = (facing < 0 ? 16 : 0) +
    (age >= 4 ? 11 : age >= 0 ? 10 : shadow.step >= cfg.lockStep ? 14 : 8);
  if (ctx.hasTexture(sheet.texture)) {
    const pose = {
      x, y: y + sheet.footOffsetY,
      originX: sheet.anchorX / sheet.frameSize, originY: sheet.anchorY / sheet.frameSize,
      angle: 0, scaleX: 1, scaleY: 1,
    };
    ctx.globalAlpha = alpha * 0.88;
    ctx.spriteFrame(sheet.texture, String(frame), { ...pose, x: x - facing, y: pose.y - 1, silhouette: 0xc296ff });
    ctx.globalAlpha = alpha;
    ctx.spriteFrame(sheet.texture, String(frame), { ...pose, silhouette: 0x241238 });
    ctx.globalAlpha = alpha * 0.25;
    ctx.spriteFrame(sheet.texture, String(frame), pose);
  } else {
    ctx.polygon([x - 7, y + 4, x - 4, y - 11, x, y - 14, x + 6, y + 3], "#2a1745", alpha);
  }
  // 收束的起笔印与两点微光，在密集怪群里标出留影位置。
  const span = 10 - Math.min(1, shadow.step / cfg.lockStep) * 4;
  ctx.polygon([x - span, y + 5, x, y + 3, x + span, y + 5, x, y + 7], "#ad68ff", alpha * 0.75);
  ctx.beam(x - 3, y + 5, x + 3, y + 5, 1, "#f4dcff", alpha);
  for (let i = 0; i < 3; i++) {
    const t = (shadow.step + i * 13) % 25;
    const sx = x + (i - 1) * 8 - facing * t * 0.1;
    ctx.beam(sx, y + 2 - t, sx + facing, y + 4 - t, 1.5, "#dab2ff", alpha * (1 - t / 25));
  }
}

/** 一笔弧锋。刀背留紫墨，亮刃偏向一侧，起点的拖痕先散，刀尖始终落在真实终点。 */
function drawShadowCut(ctx: PixelPainter, s: KatanaShadow, len: number, fade: number) {
  if (len < 1) return;
  const vx = s.end.x - s.x, vy = s.end.y - s.y;
  const side = vx < 0 ? -1 : 1;
  const nx = -vy / len * side, ny = vx / len * side;
  const scale = Math.min(1, len / 72);
  const release = 1 - fade;
  const steps = 12;
  // PixelPainter 同步提交顶点，在同一次绘制中复用缓冲。
  const points = new Array<number>(steps * 4);

  // 沿刀路采样单侧笔锋。根部略厚，越接近尖端越薄，不把判定半宽画成封闭色块。
  function stroke(from: number, to: number, bow: number, width: number, color: string, alpha: number) {
    if (to <= from) return;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const t = from + (to - from) * u;
      const bend = 4 * t * (1 - t) * bow * scale;
      const thickness = 4 * u * (1 - u) * (1.6 - 1.3 * u) * width * scale;
      const x = s.x + vx * t + nx * bend, y = s.y + vy * t + ny * bend;
      points[2 * i] = x;
      points[2 * i + 1] = y;
      if (i === 0 || i === steps) continue;
      const j = (steps * 2 - i) * 2;
      points[j] = x + nx * thickness;
      points[j + 1] = y + ny * thickness;
    }
    ctx.polygon(points, color, alpha * fade);
  }

  const tail = release * release * 0.85;
  const bow = 5.5 + release * 2;
  stroke(tail, 1, bow - 1.5, -8.5 * fade, "#682fc2", 0.66);
  stroke(tail, 1, bow, -5.6 * fade, "#ab59fc", 0.95);
  stroke(tail, 1, bow, -2.4 * fade, "#e1acff", 1);
  stroke(tail, 1, bow, -1.6, "#fffaff", 1);
  // 细于一个像素的刃尖也要落在锁向点上。
  const tip = 0.13 * fade;
  const offset = 4 * tip * (1 - tip) * bow * scale;
  ctx.beam(s.end.x - vx * tip + nx * offset, s.end.y - vy * tip + ny * offset,
    s.end.x, s.end.y, 1, "#f6dbff", fade);
  // 断开的两缕飞白随收刀向前飘散，留出刀身与余光间的空隙。
  stroke(0.09 + release * 0.49, 0.53 + release * 0.36, bow - 11 - release * 4, -1.4, "#c982ff", 0.85);
  stroke(0.61 + release * 0.19, 0.96, bow - 10.5, -1.1, "#bf80ff", 0.82);
  stroke(0.32 + release * 0.5, 0.91 + release * 0.08, bow + 3.6, 1, "#e2beff", 0.78);
}

export function drawKatanaShadows(ctx: PixelPainter, shadows: readonly KatanaShadow[]) {
  const initial = ctx.globalAlpha;
  for (const s of shadows) {
    const { x, y, end } = s;
    const age = s.step - cfg.cutStep;
    const len = Math.hypot(end.x - x, end.y - y);
    const dx = len ? (end.x - x) / len : s.dx, dy = len ? (end.y - y) / len : s.dy;
    const fade = 1 - Math.max(0, age) / cfg.fadeSteps;
    const locked = s.step >= cfg.lockStep;
    // 虚线、锁向和实斩使用同一个裁切后的世界线段。
    if (!locked) {
      for (let d = 7; d < len; d += 10) {
        const to = Math.min(d + 5, len);
        ctx.beam(x + dx*d, y + dy*d, x + dx*to, y + dy*to, 1, "#cf99ff", 0.72);
      }
    } else if (age < 0) {
      ctx.beam(x, y, end.x, end.y, 4, "#9e49ff", 0.36);
      ctx.beam(x, y, end.x, end.y, 1, "#f6ccff", 0.97);
    } else {
      drawShadowCut(ctx, s, len, fade);
      for (const p of s.impacts) {
        const r = 9 * fade;
        ctx.beam(p.x - r, p.y + r, p.x + r, p.y - r, 2, "#f3d4ff", fade);
        ctx.beam(p.x - r/2, p.y - r/2, p.x + r/2, p.y + r/2, 1, "#dc98ff", fade);
      }
    }
    if (age < 0) {
      const tip = locked ? 5 : 3;
      ctx.polygon([end.x - tip, end.y, end.x, end.y - tip, end.x + tip, end.y, end.x, end.y + tip],
        locked ? "#fff1ff" : "#c78bff", 1);
    }
    drawOrigin(ctx, s, fade, age);
    ctx.globalAlpha = initial;
  }
}
