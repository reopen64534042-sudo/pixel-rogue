import { KATANA_CHARACTER } from "../characters/KatanaCharacter";
import type { IaiBladeSegment, IaiStar } from "../../core/types";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import type { PixelPainter } from "../PixelPainter";

/**
 * M3 居合表现（A 蓝白疾风）：全部程序化绘制，零新增 PNG。
 * - 路径月弧：沿「真实已走段」的狭长弧带 + 速度亮芯，rush 视图随冲刺推进，
 *   release 视图为消散段（模拟时间驱动，暂停自动冻结）。
 * - 命中爆点：白蓝十字芒 + 扩散环，只画真实命中位置（每目标一次）。
 * 色板沿用居合系：#1a5f9e（暗部，暂未用）/ #57e6ff / #d8f7ff / #ffffff。
 */

/** 消散段寿命（秒）：模拟时间计时，与 rush 解耦，不延长无敌。 */
export const IAI_TRAIL_RELEASE_LIFE = 0.22;
/** 命中爆点寿命（秒）。 */
export const IAI_HIT_BURST_LIFE = 0.18;
/** 刃头复用 katana-dash 表（帧 0–4 冲刺 / 5–9 消散），缺失时回退程序化弧。 */
const BLADE_PREFIX = "katana-dash-";

export interface IaiRushTrailView {
  /** 真实起点（rush 的 fromX/fromY）。 */
  x1: number;
  y1: number;
  /** 当前位置（rush）或落点（release）。 */
  x2: number;
  y2: number;
  /** 释放方向（与 dx/dy 一致的弧度）。 */
  angle: number;
  flash?: boolean;
  followUps?: number;
  phase: "rush" | "release";
  /** rush: t/0.16；release: elapsed/0.22；均截断到 [0, 1)。 */
  progress: number;
}

export function drawIaiRushTrail(
  painter: PixelPainter,
  view: IaiRushTrailView,
): boolean {
  const { x1, y1, x2, y2, angle, phase, progress } = view;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  // 贴墙零位移不虚构路径；非法输入直接不画。
  if (
    length < 0.5 ||
    ![x1, y1, x2, y2, angle, progress].every(Number.isFinite) ||
    progress < 0 ||
    progress >= 1
  )
    return false;
  const ux = dx / length;
  const uy = dy / length;
  const nx = -uy;
  const ny = ux;
  const release = phase === "release";
  const fade = release ? (1 - progress) ** 1.4 : 0.65 + progress * 0.25;
  // release 阶段芯线尾端前进，月弧从落点向后消散。
  const tail = release ? progress ** 0.7 * 0.55 : 0;
  // 月弧回旋量：两端贴弦、中段鼓出，量级随真实路径长度收敛，不虚构大范围。
  const bend = Math.min(6, Math.max(2, length * 0.1));
  const point = (t: number, across: number): [number, number] => {
    const s = Math.sin(Math.PI * t);
    return [
      Math.round(x1 + dx * t + nx * (bend * s + across)),
      Math.round(y1 + dy * t + ny * (bend * s + across)),
    ];
  };
  const arcPolyline = (steps: number, across: number): number[] => {
    const pts: number[] = [];
    for (let i = 0; i < steps; i++) {
      const t0 = tail + ((1 - tail) * i) / steps;
      const t1 = tail + ((1 - tail) * (i + 1)) / steps;
      const tm = (t0 + t1) / 2;
      pts.push(...point(t0, across), ...point(tm, across), ...point(t1, across));
    }
    return pts;
  };
  const previousAlpha = painter.globalAlpha;
  try {
    if (view.flash) {
      // 一闪用更窄的白芯，消散时间短于主段。
      const chain = (view.followUps ?? 1) - 1;
      const light = release ? Math.max(0, 1 - progress * (chain ? 1.35 : 2)) : 1;
      if (chain > 0) {
        painter.polyline3(arcPolyline(4, -2), "#57e6ff", light * 0.6);
        painter.polyline3(arcPolyline(4, -1), "#d8f7ff", light * 0.85);
      }
      if (chain >= 2 && release && progress < 0.5) {
        const x = Math.round(x2), y = Math.round(y2);
        const size = Math.round(8 * (1 - progress * 2));
        painter.globalAlpha = previousAlpha * light;
        painter.fillStyle = "#ffffff";
        painter.fillRect(x - size, y, size * 2 + 1, 1);
        painter.fillRect(x, y - size, 1, size * 2 + 1);
        painter.globalAlpha = previousAlpha;
      }
      painter.polyline3(arcPolyline(4, 3), "#57e6ff", light * 0.45);
      painter.polyline3(arcPolyline(4, 1), "#acfbff", light * 0.95);
      painter.polyline3(arcPolyline(4, 0), "#ffffff", light);
      return true;
    }
    // 判定对应：主体亮部 ±2~6px（路径半宽 12px + 敌半径的可读通道），
    // 辉光层略宽但低 alpha，不让玩家误判巨大范围。
    painter.polyline3(arcPolyline(4, 9), "#57e6ff", fade * 0.1);
    painter.polyline3(arcPolyline(4, 6), "#57e6ff", fade * 0.2);
    painter.polyline3(arcPolyline(4, 4), "#57e6ff", fade * 0.35);
    painter.polyline3(arcPolyline(4, 2), "#d8f7ff", fade * 0.6);
    painter.polyline3(arcPolyline(4, 0), "#ffffff", fade * 0.85);
    // 速度亮芯：沿弧的稀疏白/蓝点（确定性分布，不用随机数）。
    for (let i = 0; i < 5; i++) {
      const t = tail + ((1 - tail) * (i + 1)) / 6;
      const [px, py] = point(t, i % 2 === 0 ? 2 : -2);
      painter.globalAlpha = fade * (0.5 + 0.4 * ((i % 3) / 2));
      painter.fillStyle = i % 3 === 0 ? "#ffffff" : "#d8f7ff";
      painter.fillRect(px, py, 1, 1);
    }
    // rush 阶段起步端的两条加速度短线，强调「从静止拔刀冲出」。
    if (!release) {
      for (const side of [-1, 1]) {
        const [ax, ay] = point(0.02, side * 3);
        const [bx, by] = point(0.12, side * 2);
        painter.polyline3(
          [ax, ay, Math.round(x1 + nx * side * 4), Math.round(y1 + ny * side * 4), bx, by],
          "#d8f7ff",
          fade * 0.5,
        );
      }
    }
    // 刃头：rush 帧随进度亮出，release 帧消散；纹理缺失回退程序化刃弧。
    const frame = release
      ? 5 + Math.min(4, Math.floor(progress / 0.42 * 5))
      : Math.min(4, Math.floor(progress * 5));
    if (release && progress >= 0.42) {
      // 消散完成度超过刃头表覆盖范围后只留弧带余晖。
      painter.globalAlpha = previousAlpha;
      return true;
    }
    painter.globalAlpha = 1;
    const key = `${BLADE_PREFIX}${frame}`;
    if (painter.hasTexture(key)) {
      painter.spriteRot(key, Math.round(x2), Math.round(y2), angle, 1.25);
    } else {
      const arc: number[] = [];
      for (let i = 0; i < 8; i += 2) {
        for (let j = 0; j < 3; j++) {
          const a = angle - 1.2 + (i + j) * 0.3;
          arc.push(
            Math.round(x2 + Math.cos(a) * 11),
            Math.round(y2 + Math.sin(a) * 11),
          );
        }
      }
      painter.polyline3(arc, "#d8f7ff", fade);
    }
  } finally {
    painter.globalAlpha = previousAlpha;
  }
  return true;
}

/** 命中爆点：白蓝十字芒 + 扩散环 + 中心闪点；p ∈ [0,1)，确定性无随机。 */
export function drawIaiHitBurst(
  painter: PixelPainter,
  x: number,
  y: number,
  p: number,
): boolean {
  if (!Number.isFinite(p) || p < 0 || p >= 1) return false;
  const previousAlpha = painter.globalAlpha;
  try {
    // 十字芒：四主向外伸的白线，先长后短。
    const spike = 3 + 5 * (1 - p) ** 0.8;
    painter.globalAlpha = 0.9 * (1 - p);
    painter.fillStyle = "#ffffff";
    painter.fillRect(Math.round(x - spike), y, Math.round(spike * 2), 1);
    painter.fillRect(x, Math.round(y - spike), 1, Math.round(spike * 2));
    // 斜向短芒（青蓝），补层次。
    const diag = 2 + 3 * (1 - p);
    painter.fillStyle = "#57e6ff";
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        painter.fillRect(
          Math.round(x + sx * diag) - (sx < 0 ? 1 : 0),
          Math.round(y + sy * diag) - (sy < 0 ? 1 : 0),
          1,
          1,
        );
      }
    }
    // 扩散环：12 段折线近似圆，半径从 2 → 9。
    const radius = 2 + 7 * p;
    const pts: number[] = [];
    for (let i = 0; i < 12; i++) {
      const a0 = (i * Math.PI) / 6;
      const a1 = ((i + 1) * Math.PI) / 6;
      pts.push(
        Math.round(x + Math.cos(a0) * radius),
        Math.round(y + Math.sin(a0) * radius),
        Math.round(x + Math.cos((a0 + a1) / 2) * radius),
        Math.round(y + Math.sin((a0 + a1) / 2) * radius),
        Math.round(x + Math.cos(a1) * radius),
        Math.round(y + Math.sin(a1) * radius),
      );
    }
    painter.polyline3(pts, "#57e6ff", 0.6 * (1 - p));
    if (p < 0.4) {
      painter.globalAlpha = 1 - p / 0.4;
      painter.fillStyle = "#d8f7ff";
      painter.fillRect(x - 1, y - 1, 2, 2);
    }
  } finally {
    painter.globalAlpha = previousAlpha;
  }
  return true;
}

/** 蓄刃时两端的亮线向内合拢，结算时分开，再淡出。 */
export function drawIaiAfterblade(painter: PixelPainter, path: Readonly<IaiBladeSegment>, age: number) {
  const { x1, y1, x2, y2 } = path;
  const { delay, fade } = WB.iai.afterblade;
  const dx = x2 - x1, dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length < 0.5 || age >= delay + fade) return;
  const nx = -dy / length, ny = dx / length;
  const line = (a: number, b: number, offset: number, color: string, alpha: number) => {
    const t = (a + b) / 2;
    painter.polyline3([
      x1 + dx * a, y1 + dy * a,
      x1 + dx * t + nx * offset, y1 + dy * t + ny * offset,
      x1 + dx * b, y1 + dy * b,
    ], color, alpha);
  };
  if (age < delay) {
    const t = age / delay;
    line(0, 1, 0, "#539cff", 0.36 + t * 0.36);
    line(0, t / 2, 1, "#94f6ff", 0.8);
    line(1, 1 - t / 2, -1, "#94f6ff", 0.8);
    return;
  }
  const t = (age - delay) / fade;
  for (const side of [-1, 1]) {
    line(0, 1, side * (2 + 9 * t), "#49cfff", (1 - t) * 0.85);
    line(0.08, 0.92, side * (1 + 3 * t), "#c1faff", 1 - t);
  }
  line(0, 1, 0, "#ffffff", 1 - t * t);
}

/** 固定镜头下的瞬身。与扫掠共用顶点、笔序和模拟时钟。 */
export function drawIaiStar(p: PixelPainter, star: IaiStar) {
  const { duration, delay, hold } = WB.iai.foldback;
  const { vertices, age } = star;
  const q = Math.min(5, age * 5 / duration);
  for (const mark of star.held) {
    const visualAge = mark.age + age * (WB.iai.afterblade.delay - mark.age) / (duration + delay);
    const elapsed = age - (duration + delay);
    for (const part of mark.segments)
      drawIaiAfterblade(p, part, elapsed < 0 ? visualAge : WB.iai.afterblade.delay + elapsed);
  }
  const burst = age - (duration + delay);
  const fade = 1 - Math.max(0, (age - duration - hold) / WB.iai.afterblade.fade);
  const at = (t: number) => {
    const i = Math.min(4, Math.floor(t));
    const a = vertices[i], b = vertices[i + 1];
    return { x: a.x + (b.x - a.x) * (t - i), y: a.y + (b.y - a.y) * (t - i) };
  };
  const alpha = p.globalAlpha;
  for (let i = 0; i < q; i++) {
    const a = vertices[i], b = at(Math.min(i + 1, q));
    // 星形白芯独立于残刃消散。爆发只叠加一次，不提前擦掉完整轮廓。
    p.beam(a.x, a.y, b.x, b.y, 4, "#318fff", fade * 0.46);
    p.beam(a.x, a.y, b.x, b.y, 2, "#bdffff", fade * (age >= duration ? 1 : 0.85));
    if (star.afterblade && burst >= 0) {
      drawIaiAfterblade(p, { x1: a.x, y1: a.y, x2: b.x, y2: b.y }, WB.iai.afterblade.delay + burst);
    }
    const size = i + 1 > q ? 5 : 2;
    p.globalAlpha = alpha * fade;
    p.fillStyle = "#dcffff";
    p.fillRect(b.x - size, b.y, size * 2 + 1, 1);
    p.fillRect(b.x, b.y - size, 1, size * 2 + 1);
    p.globalAlpha = alpha;
  }
  if (age >= duration) return;
  const origin = vertices[0];
  p.fillStyle = "#ffd171";
  p.fillRect(origin.x - 5, origin.y + 5, 11, 1);
  const { texture, frameSize, anchorX, anchorY, footOffsetY } = KATANA_CHARACTER;
  if (!p.hasTexture(texture)) return;
  for (let n = 5; n >= 0; n--) {
    const t = q - n * 0.16;
    if (t < 0) continue;
    const pos = at(t), i = Math.min(4, Math.floor(t));
    p.globalAlpha = alpha * (n ? 0.55 - n * 0.09 : 1);
    p.spriteFrame(texture, vertices[i+1].x < vertices[i].x ? "30" : "14", {
      x: Math.round(pos.x), y: Math.round(pos.y) + footOffsetY,
      originX: anchorX / frameSize, originY: anchorY / frameSize, angle: 0, scaleX: 1, scaleY: 1,
    });
  }
  p.globalAlpha = alpha;
}
