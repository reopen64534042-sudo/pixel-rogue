import type { GameCore } from "../core/GameCore";
import type { PixelPainter } from "./PixelPainter";
import { MISSILE as M, missileMarkActive } from "../data/missile";
import { PALETTE_HEX as C } from "../data/palette";
import { captureMissileVfx } from "./vfx/missile/MissileVfxBridge";
import { missileVfxCommands } from "./vfx/missile/MissileVfxPlayer";
import { drawMissileVfxPainter } from "./vfx/missile/MissileVfxPainter";

const active = (core: GameCore) => core.prof === "shooter" && core.shooterWeapon === "missile";
export function drawMissile(core: GameCore, ctx: PixelPainter, separateAttacks = false) {
  if (!active(core)) return;
  drawMissileVfxPainter(ctx, missileVfxCommands(captureMissileVfx(core), !separateAttacks));
  const alpha = ctx.globalAlpha;
  for (const e of core.missile.escapes) {
    const u = (core.time - e.at) / 0.25;
    if (u < 0 || u >= 1) continue;
    ctx.globalAlpha = 1 - u; ctx.strokeStyle = C.gold;
    ctx.beginPath(); ctx.arc(e.x, e.y, M.escapeRange * u, e.angle - M.escapeArc / 2, e.angle + M.escapeArc / 2); ctx.stroke();
  }
  ctx.globalAlpha = alpha;
}

/** Burn grounds are below actors; their quiet boundary matches the actual radius. */
export function drawMissileGround(core: GameCore, ctx: PixelPainter) {
  if (!active(core)) return;
  const alpha = ctx.globalAlpha;
  for (const ground of core.missile.grounds) {
    const age = core.time - ground.born, fade = Math.min(1, (ground.until - core.time) / 0.25);
    ctx.globalAlpha = fade * 0.18; ctx.strokeStyle = C.fireDeep;
    ctx.beginPath(); ctx.arc(ground.x, ground.y, ground.radius, 0, Math.PI * 2); ctx.stroke();
    drawMissileVfxPainter(ctx, [{ kind: "sprite", clip: "debris", frame: 2 + Math.floor(age * 16) % 4,
      x: ground.x, y: ground.y, angle: age * 0.25, scaleX: ground.radius / 16, scaleY: ground.radius / 16, alpha: fade * 0.55 }]);
  }
  ctx.globalAlpha = alpha;
}

/** 破译层数在头顶。脚下信标由 TargetMarks 独立绘制。 */
export function drawMissileBeacon(core: GameCore, ctx: PixelPainter) {
  if (!active(core)) return;
  const s=core.missile, alpha=ctx.globalAlpha;
  ctx.globalAlpha=1;
  if (s.beacon && !s.beacon.dead && s.beacon.burrowState !== "under" && missileMarkActive(s.beaconUntil, core.time)) {
    const e = s.beacon;
    for (let i = 0; i < s.decode; i++) { ctx.fillStyle = C.bone; ctx.fillRect(Math.round(e.x - 3 + i * 4), Math.round(e.y - e.r - 6), 2, 1); }
  }
  ctx.globalAlpha = alpha;
}
