import type { GameCore } from "../../core/GameCore";
import type { ShadowUltimate } from "../../core/ShadowUltimate";
import type { Point } from "../../core/types";
import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import { mix, ramp, smooth } from "./katanaShadowArt";
import { axis, hand, ink, jade, lilac, local, noise, offset, out, type Palette, type ShadowBrush } from "./shadowArtBrush";

const cfg = WB.shadow.weave;
const distanceOf = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const colors = [jade, lilac];

function inkStep(brush: ShadowBrush, pos: Point, pal: Palette, t: number, power: number, alpha: number) {
  if (alpha <= .002) return;
  const base = offset(pos, 0, 5);
  brush.aura(base, 26, pal[2], (.18 + power * .34) * alpha, .34);
  brush.ellipse(base, 10 + 3 * power, 2.7 + power, ink, .97 * alpha);
  brush.ellipse(base, 7 + power * 2, 1.6, pal[1], .66 * alpha);
  for (let j = 0; j < 2; j++) {
    const a = j * Math.PI + t * .035;
    brush.arc(base, 11 + 3.5 * power, 2.8 + 1.4 * power, a, a + 2.2, .76 + power * .38, pal[3], alpha * (.39 + .5 * power));
    if (power > .4) brush.arc(base, 10 + power * 4, 3.1 + power, a + 1.5, a + 2.15, .71, pal[4], alpha * power);
  }
}
function rushWake(brush: ShadowBrush, track: Point[], i: number, yaw: number, pal: Palette, t: number, strength: number, side: number) {
  if (i < 1 || strength < .005) return;
  const q = track[i], distance = distanceOf(track[Math.max(0, i - 5)], q);
  if (distance < 2) return;
  const sign = Math.cos(yaw) > 0 ? 1 : -1;
  for (let j = 4; j >= 1; j--) {
    const prev = track[Math.max(0, i - j)];
    if (distanceOf(q, prev) < 2.75) continue;
    const tint = j < 2 ? pal[3] : j === 2 ? pal[2] : pal[1];
    const at = offset(prev, 0, -1.3 * strength);
    brush.stamp(14 + (sign < 0 ? 16 : 0), at, tint, (.36 - .062 * j) * strength);
  }
  const length = Math.min(distance + 5, 31);
  const base = offset(q, -2 * sign, -6);
  for (let j = 0; j < 5; j++) {
    const h = (j - 2) * 3.4, range = length * (.67 + .35 * noise(j + 80));
    const fn = (u: number) => local(base, yaw, -3 - u * range, h * (.57 + .49 * u) + side * Math.sin(Math.PI * u) * (1.35 + Math.sin(j + .2 * t)));
    brush.ribbon(fn, j === 2 ? pal[1] : pal[2], (.38 + .11 * (j % 2)) * strength, (u: number) => (j === 2 ? 7 : 2.15) * (1 - u) * (.76 + .24 * Math.sin(u * Math.PI)));
    if (j % 2 === 0) brush.ribbon(fn, pal[j === 2 ? 4 : 3], strength * .66, (u: number) => 1.16 * (1 - u));
  }
  for (let j = 0; j < 12; j++) {
    const v = (noise(j + 3) + t * .076) % 1;
    const p = local(base, yaw, -4 - v * (length + 5), (j % 2 ? 1 : -1) * (3 + noise(j + 58) * 6) * (1 + v * .35));
    brush.lozenge(p, 1 + 1.65 * noise(j), .58, pal[2 + j % 3], Math.sin(v * Math.PI) * .91 * strength, yaw - .16 * side);
  }
}
// 刀口只在冲刺中的剑士身前显形。刃根接手，尾部随两侧动作反向扫开。
function rushingCut(brush: ShadowBrush, pos: Point, yaw: number, pal: Palette, side: number, progress: number, alpha: number) {
  if (alpha < .008) return;
  const sign = side ? 1 : -1;
  const power = Math.sin(Math.PI * progress), forward = 13 + power * 6;
  const center = offset(pos, 0, -5.8);
  const roll = sign * mix(-.71, .72, smooth(progress));
  const a = yaw + roll;
  const grip = local(center, yaw, 4, sign * 1.8);
  const pointAt = (u: number, dx = 0, dy = 0) => {
    const ang = (-1.55 + 1.96 * u) * sign;
    return local(center, a, (forward + dx) * Math.cos(ang) + 1, (forward + dy) * Math.sin(ang));
  };
  const tip = pointAt(1), taper = (u: number) => Math.pow(Math.max(0, Math.sin(Math.PI * u)), .7) * (.25 + 1.28 * u);
  const width = (u: number) => (3 + power * 2.3) * taper(u);
  brush.aura(tip, 13, pal[3], alpha * .39);
  brush.ribbon((u: number) => pointAt(u), pal[2], .34 * alpha, (u: number) => width(u) * 2.15);
  brush.ribbon((u: number) => pointAt(u), pal[1], alpha, (u: number) => width(u) * 1.24);
  brush.ribbon((u: number) => pointAt(u, 1, 1), pal[3], alpha, (u: number) => width(u) * .93);
  brush.ribbon((u: number) => pointAt(u, -.15, -.15), pal[0], alpha, (u: number) => width(u) * .56);
  brush.ribbon((u: number) => pointAt(u, 2.25, 2.25), pal[5], alpha, (u: number) => 1.75 * taper(u) + .18);
  brush.ribbon((u: number) => pointAt(u * .74, 4, 4), pal[4], alpha * .77, 1);
  brush.pen(grip, tip, 2.9, pal[1], alpha);
  brush.pen(grip, tip, 1.5, pal[4], alpha);
  brush.pen(grip, tip, .72, pal[5], alpha);
  brush.shine(tip, 2.5 + power * 3.4, pal, alpha, a);
}

/** 原位重现、压身、冲过锁点和散影。冲刺只绘制模拟已经走过的短尾迹。 */
export function drawWeave(core: GameCore, brush: ShadowBrush, art: ShadowUltimate, front: boolean) {
  const f = art.step;
  const n = Math.min(cfg.rounds - 1, Math.floor(f / cfg.period));
  const l = f - n * cfg.period;
  for (let i = 0; i < 2; i++) {
    const start = art.anchors[i], run = art.round?.runs[i];
    const j = run ? run.track.length - 1 : 0;
    const here = run?.track[j] ?? start;
    const angle = run?.angle ?? axis(start, core.player, art.dir);
    const pal = colors[i], sign = Math.cos(angle) < 0 ? -1 : 1;
    const charge = smooth(ramp(l, 12, cfg.rush));
    const rise = smooth(ramp(l, 0, 9));
    const active = j > 0 && l <= cfg.stop;
    const speed = active ? ramp(l, cfg.rush, 34) * (1 - smooth(ramp(l, 50, 57))) : 0;
    const fade = rise * (1 - smooth(ramp(l, 52, cfg.period)));
    const place = offset(here, 0, -1.75 * speed);
    if (!front) {
      const opacity = 1 - smooth(ramp(f, art.finish - 10, art.finish + 9));
      const power = l < cfg.rush ? rise * (.6 + .4 * charge) : 1 - ramp(l, cfg.rush, 36);
      inkStep(brush, start, pal, f, power, opacity * (.37 + .63 * (1 - smooth(ramp(l, 25, 35)))));
      if (l <= 16) brush.plume(start, f, pal, 16, ramp(l, 0, 16), sign);
      if (l >= cfg.rush && l < 39) {
        const v = ramp(l, cfg.rush, 39);
        brush.spray(offset(start, 0, 3), v, pal, i + 44, 14, 19, angle + Math.PI, 2.38, 4);
        brush.arc(offset(start, 0, 4), 10 + 12 * out(v), 3 + 2 * out(v), angle + 1.7, angle + 4.9, 1, pal[3], .67 * (1 - v));
      }
      if (active && run) rushWake(brush, run.track, j, angle, pal, f, speed, i ? -1 : 1);
      if (l >= 52 && l < 60) brush.plume(here, f, pal, 21, ramp(l, 51, 60), sign);
      continue;
    }
    if (fade < .01 || f >= art.finish) continue;
    const pose = l < 9 ? 14 : l < 17 ? 8 : l < 23 ? 12 : l < 31 ? 14 : l < 39 ? 13 : l < 43 ? 14 : l < 51 ? 10 : l < 55 ? 13 : 11;
    if (active) brush.ellipse(offset(here, 0, 5), 10, 2.35, pal[0], fade * .65);
    if (l >= cfg.rush && l < 50)
      brush.tails(offset(place, -sign * 3, -7), angle, f, pal, 7 + 9 * speed, fade * .8, sign);
    const edge = active ? fade * ramp(l, 32, 37) * (1 - smooth(ramp(l, 49, 54))) : 0;
    brush.spirit(place, pose, angle, pal, fade, active ? 1.125 : 1, Math.min(rise, 1 - ramp(l, 55, 61)), edge > 0);
    if (l > 12 && l < 27) {
      const k = ramp(l, 13, 22) * (1 - ramp(l, 22, 27));
      brush.shine(offset(place, sign * 5, -4), 1.8 + k * 3.6, pal, k, angle);
    }
    if (edge > 0) rushingCut(brush, place, angle, pal, i, ramp(l, 33, 52), edge);
    if (art.round && l >= cfg.cut && l <= cfg.stop)
      brush.spray(hand(art.round.mark), (l - cfg.cut) / 9, pal, i + 16 + n, 8, 15, angle, 1.8, 3);
  }
}
