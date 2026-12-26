import type { GameCore } from "../core/GameCore";
import type { Enemy } from "../core/types";
import { VIEW } from "../data/constants";
import type { PixelPainter } from "./PixelPainter";

const OUTLINE = "#07080f";
const BOSS_COLOR = "#ff4d6d";
const BOSS_TIP = "#ffd24a";
const ELITE_COLOR = "#ff5b5b";
const ELITE_TIP = "#ffd6d6";
const GOLD_COLOR = "#ffd24a";
const GOLD_GLINT = "#fff4c2";
const CYAN_COLOR = "#57e6ff";
const CYAN_GLINT = "#e8fbff";

/** 边缘留白：顶部避开 0..25px 的 HUD 条与进度条。 */
const PAD_LEFT = 12;
const PAD_RIGHT = VIEW.w - 12;
const PAD_TOP = 30;
const PAD_BOTTOM = VIEW.h - 12;

/** 视野内判定：落在 HUD 下方且未贴出视野边缘才视为可见。 */
const VIS_LEFT = 10;
const VIS_RIGHT = VIEW.w - 10;
const VIS_TOP = 26;
const VIS_BOTTOM = VIEW.h - 10;

const LAST_ENEMIES_THRESHOLD = 8;
const MAX_ELITE_INDICATORS = 6;
const MAX_GOLD_INDICATORS = 6;

interface EdgeProjection {
  x: number;
  y: number;
  ux: number;
  uy: number;
}

function isOnscreen(sx: number, sy: number): boolean {
  return sx > VIS_LEFT && sx < VIS_RIGHT && sy > VIS_TOP && sy < VIS_BOTTOM;
}

function projectToEdge(sx: number, sy: number): EdgeProjection {
  const midX = VIEW.w / 2;
  const midY = VIEW.h / 2;
  const rawDx = sx - midX;
  const rawDy = sy - midY;
  const len = Math.hypot(rawDx, rawDy);
  const ux = len > 1e-4 ? rawDx / len : 0;
  const uy = len > 1e-4 ? rawDy / len : -1;

  const tx = ux > 1e-6 ? (PAD_RIGHT - midX) / ux : ux < -1e-6 ? (PAD_LEFT - midX) / ux : Infinity;
  const ty = uy > 1e-6 ? (PAD_BOTTOM - midY) / uy : uy < -1e-6 ? (PAD_TOP - midY) / uy : Infinity;
  const t = Math.min(tx, ty);

  return {
    x: Math.round(midX + ux * t),
    y: Math.round(midY + uy * t),
    ux,
    uy,
  };
}

function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function fillBlock(ctx: PixelPainter, cx: number, cy: number, size: number, color: string): void {
  const half = Math.floor(size / 2);
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(cx) - half, Math.round(cy) - half, size, size);
}

/** 方向性粗像素箭头（纯 fillRect，含深色外描边与箭尖高光）。 */
function drawEdgeArrow(
  ctx: PixelPainter,
  edge: EdgeProjection,
  fill: string,
  tipHighlight: string,
  alpha: number,
  heavy: boolean,
  tailDots: number,
): void {
  const { x, y, ux, uy } = edge;
  const nx = -uy;
  const ny = ux;
  const wingSpread = heavy ? 4 : 3;
  const wingBack = heavy ? 4 : 3;
  const backX = x - ux * wingBack;
  const backY = y - uy * wingBack;

  // 1. 描边层（#07080f），保证亮/暗场景都清晰可读
  ctx.globalAlpha = alpha;
  fillBlock(ctx, x, y, heavy ? 6 : 5, OUTLINE);
  fillBlock(ctx, backX + nx * wingSpread, backY + ny * wingSpread, heavy ? 5 : 4, OUTLINE);
  fillBlock(ctx, backX - nx * wingSpread, backY - ny * wingSpread, heavy ? 5 : 4, OUTLINE);
  fillBlock(ctx, backX, backY, heavy ? 5 : 4, OUTLINE);
  if (heavy) {
    fillBlock(ctx, x - ux * 7, y - uy * 7, 4, OUTLINE);
  }
  for (let i = 1; i <= tailDots; i++) {
    const dist = (heavy ? 10 : 7) + (i - 1) * 4;
    fillBlock(ctx, x - ux * dist, y - uy * dist, 4, OUTLINE);
  }

  // 2. 主体填充层
  fillBlock(ctx, backX + nx * wingSpread, backY + ny * wingSpread, heavy ? 3 : 2, fill);
  fillBlock(ctx, backX - nx * wingSpread, backY - ny * wingSpread, heavy ? 3 : 2, fill);
  fillBlock(ctx, backX, backY, heavy ? 3 : 2, fill);
  fillBlock(ctx, x, y, heavy ? 4 : 3, fill);
  if (heavy) {
    fillBlock(ctx, x - ux * 7, y - uy * 7, 2, fill);
  }

  // 3. 箭尖高光
  fillBlock(ctx, x + ux, y + uy, 1, tipHighlight);

  // 4. 方向尾迹像素点（将方块转化为明确朝外的箭头）
  ctx.globalAlpha = alpha * 0.65;
  for (let i = 1; i <= tailDots; i++) {
    const dist = (heavy ? 10 : 7) + (i - 1) * 4;
    fillBlock(ctx, x - ux * dist, y - uy * dist, 2, fill);
  }
  ctx.globalAlpha = 1;
}

/** 机关在箭头内侧再加一枚空心符文，错开外层敌人与掉落标记。 */
function drawArenaIndicators(core: GameCore, ctx: PixelPainter): void {
  for (const object of core.arena.objects) {
    const marker = object.indicator;
    if (!marker) continue;
    const sx = object.x - core.cam.x, sy = object.y - core.cam.y;
    if (isOnscreen(sx, sy)) continue;
    const edge = projectToEdge(sx, sy);
    const { ux, uy } = edge;
    const color = marker === "gold" ? GOLD_COLOR : CYAN_COLOR;
    const highlight = marker === "gold" ? GOLD_GLINT : CYAN_GLINT;
    const x = Math.round(edge.x - ux * 24), y = Math.round(edge.y - uy * 24);
    drawEdgeArrow(ctx, { x, y, ux, uy }, color, highlight, 0.95, false, 0);
    const cx = Math.round(x - ux * 10), cy = Math.round(y - uy * 10);
    for (let dy = -3; dy <= 3; dy++) {
      const w = 3 - Math.abs(dy);
      ctx.fillStyle = OUTLINE;
      ctx.fillRect(cx - w - 1, cy + dy, w * 2 + 3, 1);
      ctx.fillStyle = color;
      ctx.fillRect(cx - w, cy + dy, 1, 1);
      ctx.fillRect(cx + w, cy + dy, 1, 1);
    }
    if (marker === "gold") fillBlock(ctx, cx, cy, 2, highlight);
  }
}

/** 屏幕边缘金色菱形：标示视野外的宝箱、成长徽记与精英金宝石。 */
function drawGoldDiamond(ctx: PixelPainter, edge: EdgeProjection, pulse: number): void {
  const px = Math.round(edge.x);
  const py = Math.round(edge.y);

  // 暗色外菱形（7px 宽）
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(px, py - 4, 1, 9);
  ctx.fillRect(px - 1, py - 3, 3, 7);
  ctx.fillRect(px - 2, py - 2, 5, 5);
  ctx.fillRect(px - 3, py - 1, 7, 3);
  ctx.fillRect(px - 4, py, 9, 1);

  // 金色主体菱形（5px 宽）
  ctx.globalAlpha = Math.max(0.65, Math.min(1, pulse));
  ctx.fillStyle = GOLD_COLOR;
  ctx.fillRect(px, py - 3, 1, 7);
  ctx.fillRect(px - 1, py - 2, 3, 5);
  ctx.fillRect(px - 2, py - 1, 5, 3);
  ctx.fillRect(px - 3, py, 7, 1);

  // 宝石反光芯
  ctx.globalAlpha = 1;
  ctx.fillStyle = GOLD_GLINT;
  ctx.fillRect(px - 1, py - 1, 1, 2);
  ctx.fillRect(px, py - 2, 1, 1);
  ctx.globalAlpha = 1;
}

/** 视野内残局最近敌人的头顶青色折角标记（不遮挡精灵本体）。 */
function drawOverheadCyanMarker(ctx: PixelPainter, sx: number, sy: number, r: number, pulse: number): void {
  const cx = Math.round(sx);
  const by = Math.round(sy - r - 9);

  // 外描边倒三角
  ctx.globalAlpha = Math.max(0.6, Math.min(1, pulse));
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(cx - 3, by - 3, 7, 2);
  ctx.fillRect(cx - 2, by - 1, 5, 2);
  ctx.fillRect(cx - 1, by + 1, 3, 2);

  // 青色主体倒三角
  ctx.fillStyle = CYAN_COLOR;
  ctx.fillRect(cx - 2, by - 2, 5, 1);
  ctx.fillRect(cx - 1, by - 1, 3, 1);
  ctx.fillRect(cx, by, 1, 2);

  // 顶部亮芯
  ctx.fillStyle = CYAN_GLINT;
  ctx.fillRect(cx - 1, by - 2, 3, 1);
  ctx.globalAlpha = 1;
}

/** 若最近敌人已显示为红箭，在其内侧错开画青色呼吸点避免重叠遮盖红箭。 */
function drawCyanOffsetCue(ctx: PixelPainter, edge: EdgeProjection, pulse: number, heavy: boolean): void {
  const dist = heavy ? 15 : 12;
  const px = Math.round(edge.x - edge.ux * dist);
  const py = Math.round(edge.y - edge.uy * dist);
  ctx.globalAlpha = pulse;
  fillBlock(ctx, px, py, 5, OUTLINE);
  fillBlock(ctx, px, py, 3, CYAN_COLOR);
  fillBlock(ctx, px, py, 1, CYAN_GLINT);
  ctx.globalAlpha = 1;
}

/**
 * 屏幕逻辑坐标下的分级离屏/残局指示器（调用时机：ctx.screen() 之后）。
 * - 零 Math.random：全部呼吸动画由 core.time 确定性驱动。
 * - 纯 fillRect 像素块：符合 PixelPainter 原语约束。
 * - 仅在 state === "play" && wavePhase === "fight" 时绘制。
 */
export function drawOffscreenIndicators(core: GameCore, ctx: PixelPainter, bossNoticeVisible = false): void {
  if (core.state !== "play" || core.wavePhase !== "fight") return;

  const camX = core.cam.x;
  const camY = core.cam.y;
  const playerX = core.player.x;
  const playerY = core.player.y;
  const pulse = 0.65 + 0.35 * Math.sin(core.time * 7);

  // 收集存活敌人（dead 仍留在数组内，必须过滤）
  const alive: Enemy[] = [];
  const offscreenElites: Enemy[] = [];
  let offscreenBoss: Enemy | null = null;
  let nearest: Enemy | null = null;
  let nearestDist = Infinity;

  for (const e of core.enemies) {
    if (e.dead) continue;
    alive.push(e);

    const d2 = distSq(e.x, e.y, playerX, playerY);
    if (d2 < nearestDist) {
      nearestDist = d2;
      nearest = e;
    }

    const sx = e.x - camX;
    const sy = e.y - camY;
    if (isOnscreen(sx, sy)) continue;

    if (e.boss) offscreenBoss = e;
    else if (e.elite) offscreenElites.push(e);
  }

  // 若 bossState 指向存活且未在 enemies 中匹配的 Boss，补充检查
  if (!offscreenBoss && core.bossState && !core.bossState.enemy.dead) {
    const be = core.bossState.enemy;
    const sx = be.x - camX;
    const sy = be.y - camY;
    if (!isOnscreen(sx, sy)) offscreenBoss = be;
  }

  // 1. 最底层：金色菱形（视野外宝箱 / 成长徽记 / 精英金宝石）
  const goldTargets: Array<{ x: number; y: number; d2: number }> = [];
  for (const b of core.boxes) {
    const sx = b.x - camX;
    const sy = b.y - camY;
    if (isOnscreen(sx, sy)) continue;
    goldTargets.push({ x: sx, y: sy, d2: distSq(b.x, b.y, playerX, playerY) });
  }
  for (const g of core.gems) {
    if (!g.e) continue;
    const sx = g.x - camX;
    const sy = g.y - camY;
    if (isOnscreen(sx, sy)) continue;
    goldTargets.push({ x: sx, y: sy, d2: distSq(g.x, g.y, playerX, playerY) });
  }
  if (goldTargets.length > 1) {
    goldTargets.sort((a, b) => a.d2 - b.d2);
  }
  const goldCount = Math.min(MAX_GOLD_INDICATORS, goldTargets.length);
  const goldPulse = 0.78 + 0.22 * Math.sin(core.time * 5);
  for (let i = 0; i < goldCount; i++) {
    const target = goldTargets[i];
    drawGoldDiamond(ctx, projectToEdge(target.x, target.y), goldPulse);
  }

  drawArenaIndicators(core, ctx);

  // 记录已作为红箭显示的 Boss/Elite，避免残局青箭与之完全重叠
  if (offscreenElites.length > 1) {
    offscreenElites.sort(
      (a, b) => distSq(a.x, a.y, playerX, playerY) - distSq(b.x, b.y, playerX, playerY),
    );
  }
  const drawnElites = offscreenElites.slice(0, MAX_ELITE_INDICATORS);
  const redDrawn = new Set<Enemy>();
  if (offscreenBoss) redDrawn.add(offscreenBoss);
  for (const e of drawnElites) redDrawn.add(e);

  // 2. 残局青色呼吸指示器：存活 1..8 只时指向最近敌人
  if (nearest && alive.length >= 1 && alive.length <= LAST_ENEMIES_THRESHOLD) {
    const sx = nearest.x - camX;
    const sy = nearest.y - camY;
    if (isOnscreen(sx, sy)) {
      // 首领短提示已标明位置，避免折角盖住招式。离屏箭头不受影响。
      if (!nearest.boss || !bossNoticeVisible) drawOverheadCyanMarker(ctx, sx, sy, nearest.r, pulse);
    } else if (redDrawn.has(nearest)) {
      drawCyanOffsetCue(ctx, projectToEdge(sx, sy), pulse, Boolean(nearest.boss));
    } else {
      drawEdgeArrow(ctx, projectToEdge(sx, sy), CYAN_COLOR, CYAN_GLINT, pulse, false, 2);
    }
  }

  // 3. 精英红箭（较高优先级）
  for (const e of drawnElites) {
    const edge = projectToEdge(e.x - camX, e.y - camY);
    drawEdgeArrow(ctx, edge, ELITE_COLOR, ELITE_TIP, 0.96, false, 1);
  }

  // 4. Boss 粗红箭（最高优先级，始终压在最上层）
  if (offscreenBoss) {
    const edge = projectToEdge(offscreenBoss.x - camX, offscreenBoss.y - camY);
    drawEdgeArrow(ctx, edge, BOSS_COLOR, BOSS_TIP, 1, true, 1);
  }

  ctx.globalAlpha = 1;
}
