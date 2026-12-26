import { iaiFoldClock } from "../../core/IaiMotion";
import { KATANA_CHARACTER } from "../characters/KatanaCharacter";
import type { IaiAfterblade, IaiBladeSegment, IaiStar } from "../../core/types";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import type { PixelPainter } from "../PixelPainter";

/** 消散段寿命（秒）：模拟时间计时，与 rush 解耦，不延长无敌。 */
export const IAI_TRAIL_RELEASE_LIFE = 0.22;
/** 命中爆点寿命（秒）。 */
export const IAI_HIT_BURST_LIFE = 0.18;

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
  /** rush: t/该段时长；release: elapsed/0.22；均截断到 [0, 1)。 */
  progress: number;
}

// 每段刀光的局部坐标用像素计量。s 沿行进方向，h 沿法线，所有尖锋共用同一套笔触。
function cutBrush(p: PixelPainter, x: number, y: number, ux: number, uy: number) {
  return {
    line(a: number, h: number, b: number, k: number, color: string, alpha: number, width = 1) {
      if (alpha <= 0 || (a === b && h === k)) return;
      p.beam(x + ux*a - uy*h, y + uy*a + ux*h, x + ux*b - uy*k, y + uy*b + ux*k, width, color, alpha);
    },
    tip(a: number, h: number, b: number, k: number, width: number, color: string, alpha: number) {
      if (alpha <= 0) return;
      const ax = x + ux*a - uy*h, ay = y + uy*a + ux*h;
      p.polygon([ax - uy*width, ay + ux*width, x + ux*b - uy*k, y + uy*b + ux*k,
        ax + uy*width, ay - ux*width], color, alpha);
    },
  };
}

/** 刃尖随人前进，刃身逐段露出。刀痕留在经过的坐标上，消散时只减光。 */
export function drawIaiRushTrail(p: PixelPainter, view: IaiRushTrailView): boolean {
  const { x1, y1, x2, y2, progress, flash, phase } = view;
  const dx = x2 - x1, dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length < 0.5 || !Number.isFinite(length) || !Number.isFinite(view.angle) ||
      !Number.isFinite(progress) || progress < 0 || progress >= 1) return false;
  const chain = Math.max(0, (view.followUps ?? 1) - 1);
  const t = phase === "release" ? progress * (flash ? (chain ? 1.35 : 2) : 1) : 0;
  if (t >= 1) return true;
  const { line, tip } = cutBrush(p, x1, y1, dx / length, dy / length);
  const side = flash && chain % 2 === 0 ? -1 : 1;
  const alpha = p.globalAlpha;
  if (!flash && phase === "rush" && progress * WB.iai.rushDuration <= WB.iai.motion.drawTime + 1e-9) {
    // 压身时只亮一点刀口，保留爆发段的明暗反差。
    line(0, 0, length, 0, "#82edff", alpha * 0.65);
    line(length, -3, length, 2, "#f5ffff", alpha * 0.86);
    return true;
  }
  // 每一片只在刃尖经过后出现。远离刃尖的亮丝降为靛蓝，收刀后错时断开。
  const pitch = flash ? 15 : 18;
  for (let i = 0, s = 0; s < length; i++, s += pitch) {
    const stop = Math.min(s + pitch, length);
    const lag = length - s;
    const fade = Math.max(0, Math.min(1, (0.87 - Math.min(0.51, lag * 0.005) - t) * 3.6));
    const light = alpha * fade * Math.max(0.32, 1 - lag * 0.006);
    if (light <= 0) continue;
    line(s, 0, stop, 0, "#328ce7", light * 0.38, flash ? 2 : 3);
    line(s, 0, stop, 0, "#aeffff", light * 0.95);
    if (lag > pitch) {
      const base = i % 2 ? 1 : -1;
      tip(stop, base, s, 0, 0.9, "#4598e7", light * 0.72);
    }
    if (lag < 12) continue;
    const sign = i % 2 ? side : -side;
    const h = sign * ((flash ? 3 : 5) + (i * 5) % 4);
    const drift = sign * (t * 6 + Math.min(2, (lag - 12) / 28));
    const gleam = light * Math.min(1, (lag - 12) / 14);
    tip(s + 9, h + drift, s + 1, h + drift + sign, 0.9, "#3ab3fc", gleam * 0.65);
    line(s + 6, h + drift, s + 10, h + drift, "#a7ffff", gleam);
    if (t > 0) {
      const chip = alpha * Math.sin(t * Math.PI) * (i % 3 ? 0.82 : 0.48);
      line(s + 3, -drift, s + 5, -drift - sign, "#83edff", chip);
      line(s + 11, h + drift, s + 12, h + drift, "#ceffff", chip);
    }
  }

  // 两道斜锋前后错开。每笔都有固定长度、固定斜率，短途只裁掉超出起点的部分。
  const head = alpha * Math.max(0, 1 - t * 3.5);
  const width = flash ? 0.68 : 1;
  const bevel = (back: number, span: number, height: number, w: number, color: string, opacity: number) => {
    const end = length - back;
    if (end <= 0 || head <= 0) return;
    const visible = Math.min(1, end / span);
    tip(Math.max(0, end - span), height * visible * side * width, end, 0,
      w * visible * width, color, opacity * head);
  };
  // 刃肩向后削尖，尾侧有锐角缺口，避免出现横截面。
  if (length > 25 && head > 0) {
    const shoulder = length - 25;
    tip(shoulder, -side * width, Math.max(0, shoulder - 26), 0, 3.7 * width, "#258bd8", head * 0.88);
    tip(shoulder, -1.4 * side * width, Math.max(0, shoulder - 14), 0, 1.6 * width, "#6ef2ff", head);
  }
  bevel(0, 25, -1, 3.7, "#258bd8", 0.88);
  bevel(0, 25, 0.4, 2.4, "#65e8ff", 1);
  bevel(0, 22, -0.4, 1.65, "#f0ffff", 1);
  bevel(6, 31, -1.7, 1.05, "#4fcfff", 0.82);
  bevel(7, 16, -5.4, 1.05, "#92faff", 0.92);
  bevel(9, 13, 5.1, 0.95, "#caffff", 0.94);
  line(Math.max(0, length - 34), 0, length, 0, "#ffffff", head);
  if (flash && chain >= 2 && phase === "release") {
    line(length, -7, length, 7, "#ffffff", head);
  }
  return true;
}

/** 真实命中处亮起一枚斜向四芒，尖端先分开再消失，中心让给伤害数字。 */
export function drawIaiHitBurst(painter: PixelPainter, x: number, y: number, p: number): boolean {
  if (!Number.isFinite(p) || p < 0 || p >= 1) return false;
  const alpha = painter.globalAlpha * (1 - p);
  const inner = p * 7;
  const outer = 9 + 4 * (1 - (1 - p) ** 3);
  for (const side of [-1, 1]) {
    const tipX = x + side * outer * 0.51;
    const tipY = y + side * outer;
    const rootX = x + side * inner * 0.51;
    const rootY = y + side * inner;
    const w = 1.8 * (1 - p);
    painter.polygon([rootX - w, rootY, tipX, tipY, rootX + w, rootY], "#52d8ff", alpha);
    painter.beam(rootX, rootY, tipX, tipY, 1, "#ffffff", alpha);
    painter.beam(x + side * inner, y - side * inner * 0.51,
      x + side * outer * 0.6, y - side * outer * 0.31, 1, "#cdfbff", alpha);
    const offset = side * (3 + p * 6);
    painter.beam(x - offset, y - side, x - offset - side * 2, y + side, 1, "#60caff", alpha * 0.82);
  }
  return true;
}

interface ScarSpan {
  start: number;
  end: number;
  age: number;
}

interface ScarLine {
  x: number;
  y: number;
  ux: number;
  uy: number;
  spans: ScarSpan[];
}

/** 将往返和部分重叠的刀痕投影到同一轴。只合并像素上共线的线段，拐角和交叉仍分开。 */
function addScar(lines: ScarLine[], part: Readonly<IaiBladeSegment>, age: number) {
  const { x1, y1, x2, y2 } = part;
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 0.5) return;
  for (const { x, y, ux, uy, spans } of lines) {
    if (Math.abs((x1 - x) * uy - (y1 - y) * ux) > 0.5 ||
        Math.abs((x2 - x) * uy - (y2 - y) * ux) > 0.5) continue;
    const a = (x1 - x) * ux + (y1 - y) * uy;
    const b = (x2 - x) * ux + (y2 - y) * uy;
    spans.push({ start: Math.min(a, b), end: Math.max(a, b), age });
    return;
  }
  lines.push({ x: x1, y: y1, ux: (x2 - x1) / length, uy: (y2 - y1) / length,
    spans: [{ start: 0, end: length, age }] });
}

/** 蓄刃是一道暗青细痕，复斩时亮白一瞬，随后原地断裂成几枚错位冰屑。 */
function drawScar(p: PixelPainter, axis: ScarLine, start: number, end: number, age: number) {
  const { delay, fade } = WB.iai.afterblade;
  const { x, y, ux, uy } = axis;
  const { line } = cutBrush(p, x, y, ux, uy);
  const t = (age - delay) / fade;
  const alpha = p.globalAlpha;
  if (t < 0) {
    line(start, 0, end, 0, "#83dfff", alpha * (0.20 + 0.34 * age / delay));
    return;
  }
  if (t < 0.2) {
    line(start, 0, end, 0, "#f4ffff", alpha);
    return;
  }
  const progress = (t - 0.2) / 0.8;
  const count = Math.max(1, Math.ceil((end - start) / 16));
  const step = (end - start) / count;
  for (let i = 0; i < count; i++) {
    const u = Math.min(1, progress * (1 + (i * 3 % 5) * 0.12));
    if (u >= 1) continue;
    const at = start + step * (i + (i % 2 ? 0.6 : 0.4));
    const half = step * (i % 3 === 0 ? 0.34 : 0.23) * (1 - u);
    const drift = (i % 2 ? -1 : 1) * u * (2 + i * 5 % 7);
    line(at - half, drift, at + half, drift * 0.75, i % 3 ? "#a7f7ff" : "#f1ffff", alpha * (1 - u));
  }
}

/** 重叠区只显示最近触发的复斩，未触发时取蓄刃最久的一段。绘制不改结算队列。 */
export function drawIaiAfterblades(p: PixelPainter, paths: readonly IaiAfterblade[], star: IaiStar | null) {
  if (!paths.length && !star?.held.length) return;
  const { delay, fade } = WB.iai.afterblade;
  const lines: ScarLine[] = [];
  for (const path of paths) {
    for (const part of path.segments) addScar(lines, part, path.age);
  }
  if (star?.held.length) {
    // 折返接管后，首段与所有追击共用同一复斩时刻。
    const end = WB.iai.foldback.duration + WB.iai.foldback.delay;
    const age = star.age < end ? delay * (star.age / end) : delay + (star.age - end);
    if (age < delay + fade) {
      for (const path of star.held) {
        for (const part of path.segments) addScar(lines, part, age);
      }
    }
  }
  for (const axis of lines) {
    const { spans } = axis;
    if (spans.length === 1) {
      const { start, end, age } = spans[0];
      drawScar(p, axis, start, end, age);
      continue;
    }
    // 只在端点处分区，避免一条短追击提前点亮整条长刀痕。
    const edges = [...new Set(spans.flatMap(s => [s.start, s.end]))].sort((a, b) => a - b);
    let start = edges[0], age = -1;
    for (let i = 1; i < edges.length; i++) {
      let active = -1;
      for (const s of spans) {
        if (s.start > edges[i - 1] || s.end < edges[i]) continue;
        if (active < delay ? s.age > active : s.age >= delay && s.age < active) active = s.age;
      }
      if (active !== age) {
        if (age >= 0) drawScar(p, axis, start, edges[i - 1], age);
        start = edges[i - 1];
        age = active;
      }
    }
    if (age >= 0) drawScar(p, axis, start, edges[edges.length - 1], age);
  }
}

/** 五笔只保留眼下的出锋和上一笔的飞白。刃口到转身处留空，碎光在原来经过的地方散去。 */
function drawFoldStroke(p: PixelPainter, star: IaiStar, i: number, beat: number) {
  if (beat <= 0 || beat >= 1.86) return;
  const a = star.vertices[i], b = star.vertices[i + 1];
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const { line, tip } = cutBrush(p, a.x, a.y, dx / len, dy / len);
  const end = Math.min(len - 5, len * beat);
  if (end <= 5) return;
  const side = i % 2 ? -1 : 1;
  const release = Math.max(0, beat - 1);
  const ink = p.globalAlpha * Math.min(1, (end - 5) / 12);
  const hot = ink * Math.max(0, 1 - release / 0.62);
  // 单侧斜切面与笔直的白刃。侧光只留两道错开的短划，避免闭合成梭形。
  if (hot > 0) {
    const root = Math.max(5, end - 86);
    const back = Math.max(5, end - 47);
    line(root, 0, end, 0, "#1668bb", hot * 0.48, 3);
    tip(back, -1.3 * side, end, 0, 1.8, "#46cfff", hot * 0.93);
    line(root, 0, end, 0, "#ecffff", hot, 1.25);
    if (end > 29) {
      line(Math.max(5, end - 59), side * 3, end - 24, side * 3, "#55dbff", hot);
      line(end - 21, -side * 4, end - 12, -side * 4, "#9ffaff", hot);
    }
  }

  // 白刃消失后仅余断光，沿旧刀路侧向分离。
  for (let j = 0; j < 3; j++) {
    const s = 14 + j * 28 + (i * 7 + j * 3) % 9;
    const t = beat - s / len;
    if (t <= 0.14 || t >= 1) continue;
    const h = (j === 1 ? -side : side) * (4 + 6 * t);
    const span = Math.min(end - s, (j === 1 ? 16 : 10) * (1 - t));
    if (span > 0) line(s, h, s + span, h, j === 1 ? "#a9faff" : "#57b4ee", ink * (1 - t));
  }
}

// 真实交叉时短暂唤醒旧刀的局部切面。两道锋的交错来自原来的笔序，不在交点叠加爆点。
const STAR_INSET = (3 - Math.sqrt(5)) / 2;
const CROSSINGS = [
  [0, 2, 1 - STAR_INSET], [0, 3, STAR_INSET], [1, 3, 1 - STAR_INSET],
  [1, 4, STAR_INSET], [2, 4, 1 - STAR_INSET],
] as const;

function drawFoldCrossings(p: PixelPainter, star: IaiStar, clock: number, release: number) {
  const v = star.vertices;
  for (const [first, second, u] of CROSSINGS) {
    const lag = clock - second - u + (second < 4 ? release : 0);
    if (lag < -0.12 || lag >= 1.1) continue;
    const a = v[second], b = v[second + 1];
    const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u;
    const dx = v[first + 1].x - v[first].x, dy = v[first + 1].y - v[first].y;
    const length = Math.hypot(dx, dy);
    if (length < 1) continue;
    const { line, tip } = cutBrush(p, x, y, dx / length, dy / length);
    const t = Math.max(0, lag / 1.1);
    const shine = p.globalAlpha * Math.min(1, (lag + 0.12) / 0.24) * (1 - t * t);
    // 两边长短不同，白芯先断，两端冰屑沿原方向飞离。
    for (const sign of [-1, 1]) {
      const len = sign === 1 ? 35 : 25;
      const root = sign * len * Math.max(0, (t - 0.2) / 0.8);
      const end = sign * len;
      tip(root, 0, end, 0, 2.4 * (1 - t), "#398eff", shine * 0.49);
      line(root, 0, end, 0, "#abfcff", shine);
      const s = end - sign * 10;
      const drift = sign * (2 + t * 5);
      tip(s, drift, end + sign * 3, drift * 0.6, 1.25, "#51caff", shine * 0.86);
      line(s + sign * 4, -drift, end, -drift, "#c1feff", shine * 0.74);
    }
  }
}

// 残刃仍在同一刻沿五条原路径爆发。把每笔断成两束错开的短刃，避免重新描出闭合边框。
function drawFoldEcho(p: PixelPainter, star: IaiStar, t: number) {
  if (t < 0 || t >= 1) return;
  for (let i = 0; i < 5; i++) {
    const a = star.vertices[i], b = star.vertices[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    if (length < 1) continue;
    const { line } = cutBrush(p, a.x, a.y, dx / length, dy / length);
    const center = length * (i % 2 ? 0.42 : 0.58);
    for (const side of [-1, 1]) {
      const s = center + side * (7 + 27 * t);
      const h = side * t * (6 + i);
      const alpha = p.globalAlpha * (1 - t);
      line(s, h, s + side * (28 - 21 * t), h * 0.7, "#e4fcff", alpha);
    }
  }
}

/** 起手五枚短锋从锁定的阵心向各顶点散开，归位时反向收光。仅是提示，不增加径向判定。 */
function drawFoldLaunch(p: PixelPainter, star: IaiStar, clock: number) {
  const opening = clock < 1;
  const t = opening ? clock : clock - 4.5;
  if (t < 0 || t >= 1) return;
  const { x, y } = star.center;
  const fade = p.globalAlpha * (opening ? 1 - t * t : Math.sin(Math.PI * t));
  const distance = opening ? 12 + 33 * (1 - (1 - t) ** 2) : 40 - 28 * t;
  for (let i = 0; i < 5; i++) {
    const v = star.vertices[i];
    const ux = (v.x - x) / WB.iai.foldback.radius, uy = (v.y - y) / WB.iai.foldback.radius;
    const { line, tip } = cutBrush(p, x, y, ux, uy);
    const head = distance + (opening ? 8 : -6);
    tip(distance, 0, head, 0, 1.2, "#68daff", fade);
    line(distance, 0, head, 0, opening ? "#edffff" : "#ffe3a0", fade);
  }
}

/** 五次瞬身与扫掠共用顶点、笔序和模拟时钟。每一笔独立退场。 */
export function drawIaiStar(p: PixelPainter, star: IaiStar) {
  const { duration, delay } = WB.iai.foldback;
  const { vertices, age } = star;
  const clock = iaiFoldClock(age);
  const burst = age - duration - delay;
  // 第四笔结束后残光继续衰减，停顿期间第五笔还没有判定。
  const { fourthEnd, fifthStart } = WB.iai.motion;
  const release = Math.min(1, Math.max(0, (age - fourthEnd) / (fifthStart - fourthEnd)));
  drawFoldLaunch(p, star, clock);
  drawFoldCrossings(p, star, clock, release);
  for (let i = 0; i < 5; i++) drawFoldStroke(p, star, i, clock - i + (i < 4 ? release : 0));
  if (star.afterblade) drawFoldEcho(p, star, burst / WB.iai.afterblade.fade);

  if (age >= duration) return;
  const alpha = p.globalAlpha;
  const { texture, frameSize, anchorX, anchorY, footOffsetY } = KATANA_CHARACTER;
  if (!p.hasTexture(texture)) return;
  for (let n = 2; n >= 0; n--) {
    // 残影采样稍早的真实位置，停顿时自然追上并收拢。
    const t = iaiFoldClock(age - n * 0.015);
    if (t < 0 || (n > 0 && t === clock)) continue;
    const i = Math.min(4, Math.floor(t));
    const a = vertices[i], b = vertices[i + 1];
    const x = a.x + (b.x - a.x) * (t - i), y = a.y + (b.y - a.y) * (t - i);
    const appear = Math.min(1, t * 2.5, (5 - clock) * 2.5);
    p.globalAlpha = alpha * appear * (n ? 0.33 - n * 0.11 : 0.64);
    p.spriteFrame(texture, b.x < a.x ? "30" : "14", {
      x: Math.round(x), y: Math.round(y) + footOffsetY, silhouette: n ? 0x55cfff : undefined,
      originX: anchorX / frameSize, originY: anchorY / frameSize, angle: 0, scaleX: 1, scaleY: 1,
    });
  }
  p.globalAlpha = alpha;
}
