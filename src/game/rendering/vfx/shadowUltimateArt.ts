import type { GameCore } from "../../core/GameCore";
import type { ShadowUltimate } from "../../core/ShadowUltimate";
import { SHADOW_WEAVE } from "../../data/katanaRework";
import type { PixelPainter } from "../PixelPainter";
import { deep, edge, jade, lilac, offset, polar, ShadowBrush } from "./shadowArtBrush";
import { drawSwap } from "./shadowSwap";
import { drawWeave } from "./shadowWeave";

export function drawShadowUltimate(core: GameCore, ctx: PixelPainter, art: ShadowUltimate, front = true) {
  const brush = new ShadowBrush(ctx);
  if (art.art === SHADOW_WEAVE) drawWeave(core, brush, art, front);
  else drawSwap(core, brush, art, front);
  if (!front) return;
  for (const hit of art.impacts) {
    const age = (art.step - hit.step) / 16;
    if (age < 0 || age >= 1) continue;
    const pal = hit.part === "weave" ? hit.side ? lilac : jade : hit.part === "ring" ? edge : deep;
    const angle = hit.angle + (hit.side ? .77 : -.77);
    const radius = 11 * Math.min(1, age * 3 + .28), a = 1 - age;
    const p = polar(hit, angle, radius), q = polar(hit, angle, -radius);
    brush.pen(q, p, 3 * a, pal[1], a * .8);
    brush.pen(q, p, 1.1, pal[5], a);
    brush.shine(hit, (hit.double ? 9 : 6) * a, pal, a, hit.angle);
    if (hit.double) {
      const tip = offset(hit, 0, -13 - 6 * age);
      brush.lozenge(offset(tip, -2.4, 0), 1.7, 2.6, hit.part === "weave" ? jade[4] : edge[4], a);
      brush.lozenge(offset(tip, 2.4, 0), 1.7, 2.6, hit.part === "weave" ? lilac[4] : deep[4], a);
    }
  }
}
