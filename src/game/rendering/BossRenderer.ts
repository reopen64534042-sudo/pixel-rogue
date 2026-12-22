import { BOSS, BOSS_ATTACKS, BOSS_PHASES } from "../data/boss";
import { W } from "../data/constants";
import { PALETTE_HEX as P } from "../data/palette";
import { BOSS_STAGGER_LABEL, breathPulsesPending, drawBossWorld } from "./BossVfx";
import { pendingBossSummon } from "../core/BossSystem";
import type { BossState } from "../core/types";
import type { GameCore } from "../core/GameCore";
import type { PixelPainter } from "./PixelPainter";
import { spriteEntry } from "./assetRegistry";

function ring(ctx: PixelPainter, x: number, y: number, r: number, color: string, alpha = 0.6): void {
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(Math.round(x), Math.round(y), r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** 正式 Boss 世界层与离线素材预览共用同一套绘制函数。 */
export function drawBossGround(core: GameCore, ctx: PixelPainter): void {
  drawBossWorld(core, ctx);
}

const RING_AXES = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/** 友方特效上方仅强调内缘。第二环取已经锁定的落点，不跟随首领或残留冰花。 */
export function drawFrostRingGuide(core: GameCore, ctx: PixelPainter, highContrast: boolean): void {
  const s = core.bossState;
  if (!s || s.enemy.dead || s.attack !== "nova" || core.state === "start" || core.state === "over") return;
  const strike = s.action === "cast" ? core.bossStrikes.find((z) => z.attack === "nova" && z.t > 0) : undefined;
  if (s.action !== "windup" && !strike) return;
  const center = strike ?? s.enemy;
  const x = Math.round(center.x), y = Math.round(center.y);
  const r = strike?.innerR ?? BOSS.nova.innerRadius;
  ring(ctx, x, y, r + 1, P.ink0, 0.95);
  ring(ctx, x, y, r, P.iceCyan, highContrast ? 1 : 0.8);
  if (highContrast) ring(ctx, x, y, r - 1, P.white, 0.85);
  // 箭头留在伤害一侧，尖端朝内。角色穿过标记时只保留圈线，避免盖住人物。
  for (const [dx, dy] of RING_AXES) {
    const tipX = x + dx * (r + 3), tipY = y + dy * (r + 3);
    if (Math.hypot(tipX - core.player.x, tipY - core.player.y) < 12) continue;
    for (const side of [-1, 1]) {
      const endX = tipX + (dx - dy * side) * 4, endY = tipY + (dy + dx * side) * 4;
      ctx.beam(tipX, tipY, endX, endY, 4, P.ink0, 0.95);
      ctx.beam(tipX, tipY, endX, endY, 2, P.white, 1);
    }
  }
}

/** 外部阶段变体缺失时退回基础图；基础图本身由程序化贴图保底。 */
export function bossSpriteKey(core: GameCore): string {
  const s = core.bossState;
  if (!s) return "boss_three";
  const key = BOSS_PHASES[s.phase].sprite;
  return spriteEntry(key) ? key : "boss_three";
}

export function drawBossHead(core: GameCore, ctx: PixelPainter): void {
  const s = core.bossState;
  if (!s || s.enemy.dead) return;
  const e = s.enemy, phase = BOSS_PHASES[s.phase];
  const x = e.x + (s.phase - 2) * 12;
  ring(ctx, x, e.y - 7, 7, phase.color, 0.65);
  ctx.fillStyle = phase.color;
  ctx.globalAlpha = 0.8;
  ctx.fillRect(Math.round(x - 3), Math.round(e.y - 8), 2, 1);
  ctx.fillRect(Math.round(x + 2), Math.round(e.y - 8), 2, 1);
  ctx.globalAlpha = 1;
  if (s.action === "stagger") {
    const font = ctx.font, align = ctx.textAlign;
    ctx.fillStyle = "#ffd24a";
    ctx.font = '8px "Press Start 2P", monospace';
    ctx.textAlign = "center";
    ctx.fillText(BOSS_STAGGER_LABEL, e.x, e.y - 24);
    ctx.textAlign = align;
    ctx.font = font;
  } else if (s.action === "windup" && s.attack) {
    const font = ctx.font, align = ctx.textAlign;
    ctx.fillStyle = phase.color;
    ctx.font = '8px "Press Start 2P", monospace';
    ctx.textAlign = "center";
    ctx.fillText(BOSS_ATTACKS[s.attack].name, e.x, e.y - 24);
    ctx.textAlign = align;
    ctx.font = font;
  }
}

function bossHudTitle(s: BossState): string {
  const phase = BOSS_PHASES[s.phase].name;
  if (s.action === "transition") {
    const summon = pendingBossSummon(s);
    const warning = summon ? ` · ${summon === "bat" ? "蝙蝠" : "角兽"}将至` : "";
    return `${phase} · 免伤${warning}`;
  }
  if (s.action === "stagger") return `${phase} · 硬直 · ${BOSS_STAGGER_LABEL}`;
  if (s.attack && (s.action === "windup" || s.action === "dash" ||
    (s.action === "cast" && (s.attack !== "breath" || breathPulsesPending(s))))) {
    const step = s.attack === "nova" ? (s.action === "windup" ? " 1/2" : " 2/2") : "";
    return `${phase} · ${BOSS_ATTACKS[s.attack].name}${step}`;
  }
  if (s.action === "chase" && s.enraged) return `${phase} · 加速追击`;
  return `${BOSS.name} · ${phase}`;
}

export function drawBossHud(core: GameCore, ctx: PixelPainter): void {
  const s = core.bossState;
  if (!s || s.enemy.dead || core.wavePhase !== "fight" || core.state === "start" || core.state === "over") return;
  const font = ctx.font, align = ctx.textAlign;
  const phase = BOSS_PHASES[s.phase], x = Math.round(W / 2 - 120), y = 48;
  ctx.globalAlpha = s.action === "intro" ? Math.min(1, (BOSS.intro - s.actionT) / 0.4) : 1;
  if (s.action === "transition") ctx.globalAlpha = 0.65 + Math.sin(core.time * 16) * 0.15;
  ctx.fillStyle = "#10131f";
  ctx.fillRect(x - 1, y - 1, 242, 8);
  ctx.fillStyle = "#342a36";
  ctx.fillRect(x, y, 240, 6);
  ctx.fillStyle = s.enemy.flash > 0 ? "#e8e8f0" : phase.color;
  ctx.fillRect(x, y, Math.round(240 * Math.max(0, s.enemy.hp / s.enemy.maxhp)), 6);
  ctx.fillStyle = "#10131f";
  for (const threshold of BOSS.thresholds) ctx.fillRect(x + Math.round(240 * threshold), y, 1, 6);
  // 固定标题必须压住同色的首领爆发和伤害飘字。转阶段只让血条闪烁，提示保持清晰。
  const hudAlpha = s.action === "transition" ? 1 : ctx.globalAlpha;
  ctx.globalAlpha = hudAlpha * 0.94;
  ctx.fillRect(x + 36, y - 19, 168, 18);
  ctx.fillRect(x + 212, y - 15, 29, 11);
  ctx.globalAlpha = hudAlpha;
  ctx.font = '12px "Fusion Pixel 12px", monospace';
  ctx.textAlign = "center";
  ctx.fillStyle = phase.color;
  ctx.fillText(bossHudTitle(s), W / 2, y - 6);
  for (const i of [1, 2, 3] as const) {
    ring(ctx, x + 218 + (i - 1) * 8, y - 10, i === s.phase ? 2.5 : 1.5,
      i <= s.phase ? BOSS_PHASES[i].color : "#525266", hudAlpha);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = align;
  ctx.font = font;
}
