import { pickText } from "../../i18n";
import { bossName, bossAttackName } from "../../i18n/enemyText";
import { BOSS, BOSS_ATTACKS, BOSS_PHASES, BOSS_STOMP_RADIUS } from "../data/boss";
import { PALETTE_HEX as P } from "../data/palette";
import { BOSS_DAMAGE } from "../data/combatBalance";
import { ETYPES } from "../data/enemies";
import { bossChainRelay, bossChargeLane, bossSummonPoint, pendingBossSummon } from "../core/BossSystem";
import type { GameCore } from "../core/GameCore";
import type { BossImpact, BossState, Point } from "../core/types";
import type { PixelPainter } from "./PixelPainter";
import { BOSS_ATLAS, bossFrame, bossPose } from "./BossAnimation";
import { generatedBossHeadPosition } from "./BossGeneratedAssets";
import { drawImpactFloor } from "./ImpactFloor";
import { dangerTicks } from "./MonsterFxRecipes";
import { drawGeneratedBreath, drawGeneratedImpact } from "./BossGeneratedVfx";

export type BossView = Pick<GameCore, "bossState" | "bossHazards" | "bossStrikes" | "bossImpacts" | "time" | "state" | "player" | "enemies">
  & Partial<Pick<GameCore, "enemyTime" | "ultimate" | "combatStep">>;
export const BOSS_STAGGER_LABEL = `易伤 +${Math.round((BOSS_DAMAGE.vulnerability - 1) * 100)}%`;

export const bossStaggerLabel = () => pickText(BOSS_STAGGER_LABEL, BOSS_STAGGER_LABEL.replace("易伤", "Vulnerable"));

/** 头顶只留一行。切阶段立即撤销旧状态，不向伤害飘字队列写入独立计时的副本。 */
export function bossNotice(state: BossState) {
  const { action, actionT, attack, enemy } = state;
  if (enemy.dead) return null;
  const phase = BOSS_PHASES[state.phase];
  // 贴近头顶，四字招式留在霜环的安全内圈中。
  const x = Math.round(enemy.x), y = Math.round(enemy.y) - 22;
  if (action === "windup" && attack) return { x, y, s: bossAttackName(attack), c: phase.color, life: 1 };
  if (action === "stagger") return { x, y, s: bossStaggerLabel(), c: P.gold, life: 1 };
  if (action !== "intro" && action !== "transition") return null;
  const elapsed = (action === "intro" ? BOSS.intro : BOSS.transition) - actionT;
  if (elapsed >= 0.7) return null;
  const s = action === "intro" ? bossName() : pickText(`${phase.name} · 苏醒`, `${bossName(state.phase)} · Awake`);
  return { x, y, s, c: phase.color, life: 0.7 - elapsed };
}

export function breathPulsesPending(s: BossState): boolean {
  return s.action === "cast" && s.attack === "breath" && s.castRepeats > 0;
}

/** 落点圈按出生时接触距离绘制，不预测出生后的走位。 */
export function forEachSummonWarning(s: BossState, playerRadius: number, draw: (x: number, y: number, radius: number) => void): void {
  const type = pendingBossSummon(s);
  if (!type) return;
  const radius = ETYPES[type].r + playerRadius;
  for (let i = 0; i < BOSS.summons; i++) {
    const { x, y } = bossSummonPoint(s, i);
    draw(x, y, radius);
  }
}

const TAU = Math.PI * 2;
const sat = (n: number) => Math.max(0, Math.min(1, n));
const noise = (n: number) => Math.sin(n * 127.1 + 311.7) * 0.5 + 0.5;

function ring(ctx: PixelPainter, x: number, y: number, r: number, color: string, alpha: number, width = 1): void {
  // Adjacent fine rings retain pixel detail without a bright filled disk.
  ctx.strokeStyle = color; ctx.globalAlpha = sat(alpha);
  for (let i = 0; i < width; i++) {
    ctx.beginPath(); ctx.arc(Math.round(x), Math.round(y), Math.max(1, r - i), 0, TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function shard(ctx: PixelPainter, x: number, y: number, width: number, height: number, angle: number, alpha: number, warm = false): void {
  const c = Math.cos(angle), s = Math.sin(angle);
  const point = (px: number, py: number) => [Math.round(x + px * c - py * s), Math.round(y + px * s + py * c)];
  const top = point(0, -height), left = point(-width, 0), right = point(width, 0), center = point(0, -2);
  ctx.polygon([...left, ...top, ...right, ...center], warm ? P.pBrown : P.iceDeep, alpha);
  ctx.polygon([...center, ...top, ...right], warm ? P.sand : P.iceCyan, alpha * 0.85);
  ctx.beam(top[0], top[1], center[0], center[1], 1, warm ? P.steelLight : P.bone, alpha * 0.8);
}

function bolt(ctx: PixelPainter, from: Point, to: Point, time: number, alpha: number, seed = 1): void {
  const dx = to.x - from.x, dy = to.y - from.y, d = Math.hypot(dx, dy) || 1;
  let x = from.x, y = from.y;
  for (let i = 1; i <= 9; i++) {
    const k = i / 9, offset = i === 9 ? 0 : Math.sin(i * 17 + Math.floor(time * 24) + seed * 11) * 7;
    const nx = Math.round(from.x + dx * k - dy / d * offset), ny = Math.round(from.y + dy * k + dx / d * offset);
    ctx.beam(x, y, nx, ny, 4, P.iceDeep, alpha * 0.35);
    ctx.beam(x, y, nx, ny, 2, P.iceCyan, alpha * 0.8);
    ctx.beam(x, y, nx, ny, 1, P.bone, alpha);
    if (i % 3 === 0) ctx.beam(nx, ny, nx + dy / d * 12, ny - dx / d * 12, 1, P.iceCyan, alpha * 0.6);
    x = nx; y = ny;
  }
}

function lane(ctx: PixelPainter, origin: Point, angle: number, length: number, width: number,
  progress: number, chain: boolean, highContrast: boolean): void {
  const c = Math.cos(angle), s = Math.sin(angle);
  const point = (d: number, v: number): [number, number] =>
    [origin.x + c*d - s*v, origin.y + s*d + c*v];
  const color = chain ? P.iceCyan : P.fireOrange;
  // Boss lines are flat-ended. Break the edges into short marks so the ground stays visible.
  for (const side of [-width/2, width/2]) {
    for (let d = length; d > 0; d -= highContrast ? 24 : 44) {
      const from = point(Math.max(0, d - 7), side), to = point(d, side);
      if (highContrast) ctx.beam(...from, ...to, 3, P.ink0, 0.92);
      ctx.beam(...from, ...to, 1, highContrast ? P.white : color, 0.68 + progress*0.32);
    }
  }
  if (chain) {
    for (let d = 28; d < length; d += 67) {
      const from = point(d, 0), to = point(Math.min(d + 18, length), 0);
      bolt(ctx, { x: from[0], y: from[1] }, { x: to[0], y: to[1] }, progress, 0.65 + 0.35*progress);
    }
  } else {
    for (let d = 57 + progress * 18; d < length; d += 48) {
      for (const side of [-4, 4]) {
        ctx.beam(...point(d - 7, side), ...point(d, 0), 3, P.ink0, 0.8);
        ctx.beam(...point(d - 7, side), ...point(d, 0), 1, P.sand, 0.9);
      }
    }
  }
}

function fireEdges(ctx: PixelPainter, origin: Point, angle: number, highContrast: boolean): void {
  const { radius, arc } = BOSS.breath;
  for (const i of [-3, -2, -1, 0, 1, 2, 3]) {
    const a = angle + i * arc / 6, dx = Math.cos(a), dy = Math.sin(a);
    const d = radius - 6;
    const fromX = origin.x + d*dx, fromY = origin.y + d*dy;
    const toX = origin.x + radius*dx, toY = origin.y + radius*dy;
    ctx.beam(fromX, fromY, toX, toY, 3, P.ink0, 0.92);
    ctx.beam(fromX, fromY, toX, toY, 1, highContrast ? P.white : P.fireOrange, 0.98);
    if (Math.abs(i) === 3) {
      for (let j=36; j<d; j+=22) ctx.beam(origin.x+j*dx, origin.y+j*dy,
        origin.x+(j+8)*dx, origin.y+(j+8)*dy, 2, P.fireYellow, 0.92);
    }
  }
}

/** 真实落点常被角色遮住。电弧从判定边缘向内分叉，最后一拍才接通雷芯。 */
function stormBranches(ctx: PixelPainter, at: Point, r: number, progress: number,
  time: number, highContrast: boolean, age = -1): void {
  const hit = age >= 0;
  const opacity = hit ? 1 - sat(age / 0.29) : 0.38 + 0.48 * progress;
  if (opacity <= 0) return;
  // 先勾出边界，蓄力后段才把折线接到雷击中心。描边和亮芯共用折点。
  const radii = [r - 5, r - 9, 15, 0];
  const offsets = [-3, 2, 0, 0];
  const segments = hit || progress > 0.78 ? 4 : 2;
  const edge = hit ? P.fireDeep : P.ink0;
  const core = hit || highContrast ? P.white : P.gold;
  for (let i = 0; i < 7; i++) {
    const angle = (i + 0.13) * TAU / 7;
    const c = Math.cos(angle), s = Math.sin(angle);
    offsets[2] = (noise(i + Math.floor(time * 12) + at.x) - 0.5) * 12;
    for (const width of [3, 1]) {
      const color = width === 3 ? edge : core;
      let x = at.x + c * r, y = at.y + s * r;
      for (let j = 0; j < segments; j++) {
        const d = radii[j], dy = offsets[j];
        const nx = at.x + d * c - dy * s, ny = at.y + d * s + dy * c;
        ctx.beam(x, y, nx, ny, width, color, opacity);
        x = nx;
        y = ny;
      }
    }
  }
}

function lightningSeal(ctx: PixelPainter, at: Point, r: number, progress: number, highContrast: boolean) {
  const x = Math.round(at.x), y = Math.round(at.y);
  const points = [x+2, y-8, x-4, y+1, x+2, y, x-2, y+8];
  for (const width of [4, 2]) {
    for (let i = 0; i < 6; i += 2) {
      ctx.beam(points[i], points[i+1], points[i+2], points[i+3], width,
        width === 4 ? P.ink0 : highContrast ? P.white : P.gold, 0.82 + 0.18*progress);
    }
  }
  if (progress > 0.64) {
    ctx.beam(x, y-16, x, y-12, 1, P.fireYellow, 0.9);
    ctx.beam(x, y-10, x, y-9, 2, P.white, 1);
  }
  if (highContrast) dangerTicks(ctx, x, y, r, P.gold, P, true);
}

function fireStream(ctx: PixelPainter, origin: Point, angle: number, time: number, alpha: number): void {
  if (drawGeneratedBreath(ctx, origin, angle, time, alpha)) return;
  const radius = BOSS.breath.radius;
  for (let ray = -4; ray <= 4; ray++) {
    const a = angle + ray / 4 * BOSS.breath.arc * 0.42, c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i < 7; i++) {
      const progress = (i / 7 + time * 1.25 + noise(ray + 10) * 0.2) % 1;
      const d = 12 + progress * (radius - 28), w = 3 + progress * 10, len = 12 + progress * 13;
      const x = origin.x + c * d, y = origin.y + s * d;
      const bend = Math.sin(i * 3 + ray + time * 12) * w * 0.45;
      const points = [];
      // Broad irregular tongues, with split tips and stepped lobes rather than repeated arrows.
      for (const [along, across] of [[-len * 0.6, 0], [-len * 0.3, -w], [len * 0.35, -w * 0.7],
        [len, -w * 0.5 + bend], [len * 0.55, 0], [len * 0.9, w * 0.7 + bend], [0, w], [-len * 0.4, w * 0.5]])
        points.push(Math.round(x + c * along - s * across), Math.round(y + s * along + c * across));
      ctx.polygon(points, P.fireDeep, alpha * (0.3 + progress * 0.25));
      ctx.beam(x - c * len * 0.25, y - s * len * 0.25, x + c * len * 0.45 - s * bend,
        y + s * len * 0.45 + c * bend, Math.max(2, w * 0.6), P.fireOrange, alpha * 0.6);
      if ((i + ray) % 3 === 0) ctx.beam(x, y, x + c * 5, y + s * 5, 1, P.gold, alpha * 0.8);
    }
  }
}

/** 二环缺图时向外长出冰牙。留出像素取整和描边，尖端也不越过危险区。 */
function frostTeeth(ctx: PixelPainter, at: Point, r: number, alpha: number, outer = Infinity, scale = 1): void {
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * TAU;
    const height = (7 + noise(i) * 8) * scale;
    const d = Math.min(r, outer - height - 2);
    shard(ctx, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, 2, height, a + Math.PI / 2, alpha);
  }
}

function impactGround(ctx: PixelPainter, v: BossImpact, time: number): void {
  const elapsed = v.max - v.t;
  const echo = v.attack === "nova" && v.innerR === BOSS.nova.secondInnerRadius;
  if (v.attack === "nova" && drawImpactFloor(ctx, echo ? "echo" : "frost", v, v.r, "release", elapsed)) return;
  if ((v.attack === "stomp" || v.attack === "spikes") &&
      drawImpactFloor(ctx, v.attack, v, v.r, "release", elapsed)) return;
  if (v.attack === "marks") stormBranches(ctx, v, v.r, 1, time, false, elapsed);
  // 旧图集只按外径缩放，不能表达二环扩大的安全内圈。
  if (!echo && drawGeneratedImpact(ctx, v)) return;
  const k = 1 - sat(v.t / v.max), fade = sat(v.t / (v.max * 0.65));
  if (v.attack === "stomp" || v.attack === "charge") {
    ring(ctx, v.x, v.y, v.r * (0.3 + k * 0.7), P.pBrown, fade * 0.7, 2);
    ring(ctx, v.x, v.y, v.r * (0.2 + k * 0.6), P.sand, fade * 0.5);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU + noise(i) * 0.18, d = v.r * (0.35 + k * 0.65);
      const x = v.x + Math.cos(a) * d, y = v.y + Math.sin(a) * d;
      ctx.beam(v.x + Math.cos(a) * 18, v.y + Math.sin(a) * 18, x, y, 1, P.ink2, fade * 0.9);
      shard(ctx, x, y - Math.sin(k * Math.PI) * 8, 2, 4 + noise(i) * 5, a, fade * 0.7, true);
    }
  } else if (v.attack === "nova") {
    const inner = echo ? v.innerR + 4 : v.innerR;
    const outer = echo ? v.r - 2 : v.r;
    const r = inner + (outer - inner) * Math.min(1, k * 3);
    ring(ctx, v.x, v.y, r, P.iceDeep, fade * 0.6, 3);
    ring(ctx, v.x, v.y, r - 2, P.iceCyan, fade * 0.8);
    frostTeeth(ctx, v, r, fade, echo ? v.r : Infinity);
  } else if (v.attack === "spikes") {
    const rise = Math.min(1, k * 7), fadeIce = Math.min(1, v.t / 0.28);
    ring(ctx, v.x, v.y, v.r, P.iceDeep, fadeIce * 0.35);
    for (let i = -1; i <= 1; i++) {
      shard(ctx, v.x + i * 12, v.y + Math.abs(i) * 4, 7 - Math.abs(i), (i === 0 ? 45 : 27) * rise,
        i * 0.25, fadeIce);
    }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU, d = k * 35;
      shard(ctx, v.x + Math.cos(a) * d, v.y + Math.sin(a) * d - Math.sin(k * Math.PI) * 12, 1.5, 4, a, fade);
    }
  } else if (v.attack === "marks") {
    ring(ctx, v.x, v.y, v.r * (0.2 + Math.min(1, k * 4) * 0.8), P.iceCyan, fade * 0.75, 2);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU + 0.4;
      ctx.beam(v.x + Math.cos(a) * 5, v.y + Math.sin(a) * 5,
        v.x + Math.cos(a) * v.r * (0.5 + k * 0.7), v.y + Math.sin(a) * v.r * (0.5 + k * 0.7), 1, P.fireYellow, fade);
    }
    if (k < 0.65) bolt(ctx, { x: v.x - 12, y: v.y - 170 }, v, time, fade, v.x);
  } else if (v.attack === "chain") {
    const end = { x: v.x + Math.cos(v.angle) * v.r, y: v.y + Math.sin(v.angle) * v.r };
    bolt(ctx, v, end, time, fade);
    if (v.points.length === 2) bolt(ctx, v.points[0], v.points[1], time, fade, 7);
  }
}

export function drawBossWorld(core: BossView, ctx: PixelPainter, highContrast = false): void {
  const s = core.bossState;
  if (!s || s.enemy.dead || core.state === "start" || core.state === "over") return;
  const e = s.enemy, t = core.ultimate?.cut?.marks.get(e)?.frozenAt ?? core.enemyTime ?? core.time;
  for (const h of core.bossHazards) {
    if (h.source && !h.source.boss) continue;
    const fade = sat(h.t / 0.6), fire = h.kind === "fire";
    // Persistent terrain has its own fragmented rim, separate from an imminent hit.
    if (highContrast) dangerTicks(ctx, h.x, h.y, h.r, fire ? P.fireOrange : P.iceCyan, P, true, 8);
    for (let i = 0; i < 17; i++) {
      const a = i * TAU / 17, b = a + 0.22;
      ctx.beam(h.x + Math.cos(a)*h.r, h.y + Math.sin(a)*h.r,
        h.x + Math.cos(b)*(h.r-2), h.y + Math.sin(b)*(h.r-2), 1, fire ? P.fireOrange : P.iceCyan, fade*0.76);
    }
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, r = Math.sqrt(noise(i + h.x)) * (h.r - 4);
      const x = h.x + Math.cos(a) * r, y = h.y + Math.sin(a) * r;
      if (fire) {
        const k = (t * 2 + noise(i)) % 1, height = 4 + (1 - k) * 9;
        ctx.polygon([x - 3, y + 2, x - 1, y - height * 0.4, x + 1, y - height, x + 3, y + 1], P.fireDeep, fade * 0.55);
        ctx.beam(x, y, x + 1, y - height * 0.6, 1, i % 3 ? P.fireOrange : P.gold, fade * (1 - k) * 0.8);
      } else shard(ctx, x, y, 2, 3 + noise(i) * 5, a, fade * 0.45);
    }
  }
  for (const z of core.bossStrikes) {
    const progress = sat(1 - z.t / z.windup);
    if (z.attack === "marks") {
      stormBranches(ctx, z, z.r, progress, t, highContrast);
      lightningSeal(ctx, z, z.r, progress, highContrast);
    } else {
      const drawn = drawImpactFloor(ctx, z.attack === "nova" ? "echo" : "spikes", z, z.r, "windup", progress);
      if (!drawn && z.attack === "nova")
        frostTeeth(ctx, z, z.innerR + 3, 0.55 + progress * 0.4, z.r, 0.35 + progress * 0.4);
      if (!drawn || highContrast)
        dangerTicks(ctx, z.x, z.y, z.r, P.iceCyan, P, highContrast, z.innerR > 0 ? 16 : 6);
    }
  }
  if (s.action === "intro" || s.action === "transition") {
    const k = sat(1 - s.actionT / (s.action === "intro" ? BOSS.intro : BOSS.transition));
    ring(ctx, e.x, e.y, 24 + k * 90, BOSS_PHASES[s.phase].color, (1 - k) * 0.45);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU, r = 26 + k * 80;
      shard(ctx, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 2, 5, a, (1 - k) * 0.4, s.phase === 1);
    }
    forEachSummonWarning(s, core.player.r, (x, y, radius) => {
      dangerTicks(ctx, x, y, radius, P.danger, P, highContrast);
      // 向下的箭头区别于本体无伤害的扩散光环。
      const tip = y - radius - 2 - (1 - k) * 6;
      for (const side of [-1, 1]) ctx.beam(x + side * 3, tip - 3, x, tip, 2, P.fireYellow, 0.95);
    });
  }
  if (s.action === "windup" && s.attack) {
    const progress = sat(1 - s.actionT / BOSS_ATTACKS[s.attack].windup);
    if (s.attack === "stomp") {
      const drawn = drawImpactFloor(ctx, "stomp", e, BOSS_STOMP_RADIUS, "windup", progress);
      if (!drawn || highContrast) dangerTicks(ctx, e.x, e.y, BOSS_STOMP_RADIUS, P.fireOrange, P, highContrast, 12);
    } else if (s.attack === "charge") {
      const path = bossChargeLane(s, core.player.r);
      lane(ctx, path, s.angle, path.length, path.width, progress, false, highContrast);
    } else if (s.attack === "breath") {
      const drawn = drawImpactFloor(ctx, "breath", e, BOSS.breath.radius, "windup", progress, s.angle);
      if (!drawn || highContrast) fireEdges(ctx, e, s.angle, highContrast);
    } else if (s.attack === "nova") {
      const drawn = drawImpactFloor(ctx, "frost", e, BOSS.nova.radius, "windup", progress);
      if (!drawn || highContrast) dangerTicks(ctx, e.x, e.y, BOSS.nova.radius, P.iceCyan, P, highContrast, 16);
    } else if (s.attack === "chain") {
      lane(ctx, e, s.angle, BOSS.chain.length, BOSS.chain.width, progress, true, highContrast);
      for (const o of core.enemies) if (bossChainRelay(s, o)) {
        lightningSeal(ctx, { x: o.x, y: o.y - o.r - 8 }, o.r, progress, false);
        if (highContrast || progress > 0.72)
          dangerTicks(ctx, o.x, o.y, BOSS.chain.jumpRange, P.iceCyan, P, highContrast, 8);
      }
    }
  }
  // All three pulses share one fan. Residual per-pulse events must not restart the burst.
  for (const v of core.bossImpacts) if (v.attack !== "breath") impactGround(ctx, v, t);
  if (s.action === "cast" && s.attack === "breath") {
    const elapsed = BOSS.breath.duration - s.actionT;
    const drawn = drawImpactFloor(ctx, "breath", e, BOSS.breath.radius, "release", elapsed, s.angle);
    if (!drawn) fireStream(ctx, e, s.angle, t, Math.min(1, s.actionT / 0.15));
    if ((!drawn || highContrast) && breathPulsesPending(s)) fireEdges(ctx, e, s.angle, highContrast);
  }
  ctx.globalAlpha = 1;
}

const BOSS_HIT_LIGHT = Number.parseInt(P.bone.slice(1), 16);

export function drawAnimatedBoss(core: BossView, ctx: PixelPainter): boolean {
  const s = core.bossState;
  if (!s || s.enemy.dead || !ctx.hasTexture(BOSS_ATLAS)) return false;
  const t = core.ultimate?.cut?.marks.get(s.enemy)?.frozenAt ?? core.enemyTime ?? core.time;
  const e = s.enemy;
  const held = e.stagger && core.combatStep !== undefined && core.combatStep < e.stagger.activeUntil;
  const pose = held ? "stagger" : bossPose(s, t);
  const frame = bossFrame(s.phase, pose);
  // Fixed anchor and integer placement; never resize each pose independently.
  const y = Math.round(e.y + (!held && s.action === "chase" ? Math.sin(t * 14) > 0 ? 1 : 0 : 0));
  ctx.polygon([e.x - 27, e.y + 19, e.x - 19, e.y + 15, e.x + 20, e.y + 15,
    e.x + 29, e.y + 21, e.x + 18, e.y + 25, e.x - 19, e.y + 25], P.ink0, 0.4);
  if (s.action === "dash") for (let i = 3; i >= 1; i--) {
    ctx.globalAlpha = 0.16 - i * 0.035;
    ctx.spriteFrame(BOSS_ATLAS, frame, { x: Math.round(e.x - Math.cos(s.angle) * i * 14),
      y: Math.round(y - Math.sin(s.angle) * i * 14), angle: 0, scaleX: 1, scaleY: 1, originX: 0.5, originY: 0.5 });
  }
  ctx.globalAlpha = 1;
  const body = { x: Math.round(e.x), y, angle: 0, scaleX: 1, scaleY: 1, originX: 0.5, originY: 0.5 };
  ctx.spriteFrame(BOSS_ATLAS, frame, body);
  if (e.flash > 0) {
    // 用受击当帧的轮廓，保留三颗头各自的颜色和前景元素。
    ctx.globalAlpha = Math.min(0.38, e.flash * 6);
    ctx.spriteFrame(BOSS_ATLAS, frame, { ...body, silhouette: BOSS_HIT_LIGHT });
    ctx.globalAlpha = 1;
  }
  const head = generatedBossHeadPosition(pose, s.phase - 1);
  const headX = Math.round(e.x) + head.x, headY = y + head.y;
  if (s.action === "windup") {
    const color = [P.fireOrange, P.iceCyan, P.fireYellow][s.phase - 1];
    for (let i = 0; i < 7; i++) {
      const r = 5 + (1 - (t * 3.36 + i * 0.13) % 1) * 10;
      const dx = Math.cos(i * 2.4 - 0.1), dy = Math.sin(i * 2.4 - 0.1);
      ctx.beam(headX + r*dx, headY + r*dy, headX + (r-2)*dx, headY + (r-2)*dy, 1, color, 0.9);
    }
  }
  for (let i = 0; i < 5; i++) {
    const k = (t * 1.8 + i / 5) % 1;
    const a = i * 2.4 + t * 0.7;
    const x = headX + Math.cos(a) * (3 + k * 7), py = headY - k * 10;
    if (s.phase === 1) ctx.beam(x, py, x + 1, py - 3, 1, P.fireOrange, (1 - k) * 0.7);
    else if (s.phase === 2) shard(ctx, x, py, 1, 3, a, (1 - k) * 0.6);
    else if (i % 2 === 0) ctx.beam(headX, headY, x, py, 1, P.fireYellow, (1 - k) * 0.8);
  }
  ctx.globalAlpha = 1;
  return true;
}
