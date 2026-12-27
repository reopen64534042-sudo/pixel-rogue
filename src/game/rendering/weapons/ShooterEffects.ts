import type { GameCore } from "../../core/GameCore";
import type { WeaponEvent } from "../../core/types";
import { SPECIAL_SHOT_EVERY } from "../../data/constants";
import { getLaserAim } from "../../data/laser";
import type { Brush } from "./PixelBrush";

export type BeamEnd = { x: number; y: number; angle: number; at: number };

/** Only paint a lead-in when the next shot can actually leave the muzzle. */
export function chargedAim(core: GameCore): number | null {
  const p = core.player;
  if (p.fireCd <= 0 || p.fireCd > 0.1) return null;
  if (core.shotCounter < SPECIAL_SHOT_EVERY - 1 && !core.specialLoaded && core.dodgeProcT <= 0) return null;
  const target = core.nearestEnemy(p.x, p.y, p.attackRange);
  return target ? Math.atan2(target.y - p.y + 3, target.x - p.x) : null;
}

/** Pixel highlights on top of the original projectiles and beam atlas. */
export function createShooterEffects(brush: Brush) {
  const { dot, line, sat, hash } = brush;
  const { cos, sin } = Math;
  const white = "#fffdeb",
    aqua = "#83f9ff",
    blue = "#38bef6",
    gold = "#ffca59",
    orange = "#fa7729";
  function ray(x: number, y: number, a: number, s: number, t: number, c: string, op = 1, j = 0) {
    const u = cos(a),
      v = sin(a);
    line(x + u * s - v * j, y + v * s + u * j, x + u * t - v * j, y + v * t + u * j, c, op);
  }
  function glint(x: number, y: number, n: number, c: string, op = 1, h = n) {
    for (const sign of [-1, 1]) {
      for (let j = 1; j <= Math.ceil(Math.max(n, h)); j++) {
        if (j <= n) dot(x + j * sign, y, c, op * (1 - (0.52 * j) / n));
        if (j <= h) dot(x, y + j * sign, c, op * (1 - (0.52 * j) / h));
      }
      if (h >= 3 && n >= 3) dot(x + sign, y - 1, c, 0.43 * op, 1, 3);
    }
    dot(x, y, white, op);
  }
  // All bursts originate at a real contact. Length, gravity and spread are independent.
  function flecks(
    x: number,
    y: number,
    t: number,
    n: number,
    a: number,
    span: number,
    speed: number,
    life: number,
    gravity: number,
    c: string,
    c2: string,
    seed = 3,
    origin = 0,
  ) {
    for (let j = 0; j < n; j++) {
      const m = seed * 73 + j * 17,
        q = a + span * ((j + 0.7 * hash(m)) / n - 0.5);
      const f = life * (0.63 + 0.45 * hash(m + 1)),
        v = speed * (0.43 + 0.68 * hash(m + 2)),
        p = t / f;
      if (p >= 1 || t < 0) continue;
      const u = cos(q),
        w = sin(q),
        k = origin + v * (t + 0.8) * (1 - 0.36 * p);
      const l = Math.max(0, v * (1 - p) * 0.88 - 0.2),
        xx = x + u * k,
        yy = y + w * k + gravity * t * t;
      const op = sat(1.45 * (1 - p));
      line(xx - l * u, yy - l * w, xx, yy, p > 0.49 ? c2 : c, op);
      if (p < 0.5) dot(xx, yy, white, op * 0.87);
    }
  }

  function muzzle(u: number, v: number, angle: number, strong: boolean, t: number) {
    const mx = u + cos(angle) * 15,
      my = v - 3 + sin(angle) * 15;
    if (t < 0) {
      if (strong) {
        for (const sign of [-1, 1]) ray(mx, my, angle, -3, 1, gold, 0.72, sign * (1 - t));
        glint(mx, my, 2 - t / 2, gold, 1 + t * 0.16, 2);
      }
      return;
    }
    const f = 1 - t / 5,
      c = strong ? gold : aqua,
      len = strong ? 15 : 8;
    for (const sign of [-1, 1]) {
      ray(mx, my, angle, -1, len * f * 0.66, c, 0.74 * f, sign);
      if (strong) ray(mx, my, angle, 0, len * f * 0.34, orange, 0.94 * f, 2 * sign);
      ray(mx, my, angle + sign * 0.75, 2 + t * 0.95, (strong ? 8 : 5) + t * 0.4, c, f * 0.82);
    }
    ray(mx, my, angle, -2, len * f, white, f);
    glint(mx, my, strong ? 5 : 2, c, f, strong ? 6 : 3);
    if (strong) flecks(mx, my, t, 5, angle, 2, 3.2, 5, 0.035, gold, orange);
  }

  function charged(core: GameCore, cx: number, cy: number, aim: number | null) {
    const p = core.player,
      x = p.x - cx,
      y = p.y - cy - 3;
    if (aim !== null) muzzle(x, y + 3, aim, true, -Math.ceil(p.fireCd * 30));
    for (const b of core.bullets) {
      const bx = b.x - cx,
        by = b.y - cy,
        a = Math.atan2(b.vy, b.vx),
        s = b.special,
        c = s ? gold : aqua;
      const dist = Math.hypot(bx - x, by - y);
      if (dist < 17) continue;
      const len = Math.min(dist - 16, s ? 19 : 9);
      ray(bx, by, a, -len, -2, s ? orange : blue, 0.62);
      for (const side of [-1, 1]) {
        ray(bx, by, a, -len * 0.72, 0, s ? orange : blue, s ? 0.64 : 0.33, side);
        if (s) {
          ray(bx, by, a, -8, -3, gold, 0.92, side * 2);
          ray(bx, by, a, -3, 1, gold, 1, side);
          ray(bx, by, a, -11, -9, orange, 0.68, side * 3);
        }
      }
      ray(bx, by, a, -len * 0.57, 1, c, 0.95);
      ray(bx, by, a, s ? -5 : -2, 1, white);
      if (s) glint(bx - 2, by, 1, white, 0.85, 2);
    }
  }

  function burst(e: WeaponEvent, t: number, u: number, v: number) {
    if (e.kind === "shot" && t < 5) muzzle(u, v, e.angle, e.special, t);
    if (e.kind === "contact" && t < 7) {
      const s = e.special;
      u -= 4 * cos(e.angle);
      v += 1 - 4 * sin(e.angle);
      flecks(
        u,
        v,
        t,
        s ? 11 : 5,
        e.angle - 0.21,
        4.2,
        s ? 4.8 : 3.2,
        s ? 7 : 5,
        0.08,
        s ? gold : aqua,
        s ? orange : blue,
        Math.round(e.at * 60),
        2,
      );
      if (t < 3) glint(u, v, s ? 11 - t * 2 : 5 - t, s ? gold : aqua, 1 - t * 0.26, s ? 7 - t : 3 - t);
    }
    if (e.kind === "launch" && t < 5) {
      flecks(
        u,
        v,
        t,
        e.micro ? 2 : 4,
        e.angle + Math.PI,
        1.45,
        2,
        5,
        0.16,
        "#ffe1a5",
        "#b28b79",
        Math.round(e.at * 60),
        2,
      );
    }
    if (e.kind === "ignite" && t < 4) glint(u, v, 5 - t, "#ffab46", (1 - t * 0.23) * (e.micro ? 0.65 : 1), 3 - t);
  }

  function laser(core: GameCore, cx: number, cy: number, tail: BeamEnd | null) {
    const l = core.laser;
    if (tail) {
      const t = Math.floor((core.time - tail.at) * 30 + 1e-6);
      if (t < 4) {
        const a = tail.angle,
          u = tail.x - cx,
          v = tail.y - cy;
        ray(u, v - 3, a, 12, 12 + (4 - t) * 3.3, aqua, 0.7 - t * 0.15);
        glint(u + cos(a) * 15, v - 3 + sin(a) * 15, 2, blue, 0.79 - t * 0.2, 4 - t);
      }
    }
    if (l.phase !== "channel") return;
    const k = Math.floor((l.total - l.remaining) * 30 + 1e-6);
    for (const beam of l.lines) {
      if (beam.kind !== "main") continue;
      const aim = getLaserAim(l, beam.lane),
        f = aim.focus;
      const a = Math.atan2(beam.y2 - beam.y, beam.x2 - beam.x);
      const x = beam.x - cx - 7 * cos(a),
        y = beam.y - cy - 7 * sin(a);
      const contact = l.contacts.find((hit) => hit.target && (hit.lane ?? 0) === (beam.lane ?? 0));
      const len = Math.hypot((contact?.x ?? beam.x2) - cx - x, (contact?.y ?? beam.y2) - cy - y);
      if (len > 24) {
        const travel = 20 + ((k * 8) % (len - 24));
        for (const sign of [-1, 1]) {
          ray(x, y, a, travel - 6, travel + 3, blue, 0.38 + 0.26 * f, sign);
          ray(x, y, a, travel - 2, travel + 1, aqua, 0.87, sign);
          ray(x, y, a, travel - 3, travel, blue, 0.33, sign * 2);
        }
      }
      glint(x + cos(a) * 15, y + sin(a) * 15, 2, aqua, 0.72, 2 + Number(k % 3 === 0));
      if (contact) {
        const tx = contact.x - cx,
          ty = contact.y - cy;
        const u = tx - 4 * cos(a),
          v = ty - 4 * sin(a) + 1;
        glint(u, v, 3 + f * 3, f > 0.92 ? white : aqua, 0.89, 2 + f * 2);
        flecks(u, v, k % 5, 3, a - 0.1, 3.6, 1.86 + f * 1.5, 5, 0, aqua, blue, Math.floor(k / 5));
        if (f > 0.98) {
          for (const j of [-1, 1]) {
            ray(tx, ty, a, 11, 15, aqua, 0.89, j * 1.1);
            dot(tx - 2, ty + 11 * j, white, 0.85);
          }
        }
      }
    }
  }

  function lock(u: number, v: number, t: number) {
    const n = 6 + t,
      alpha = 1 - t / 6;
    for (const a of [0.6, 2.45, 3.72, 5.55]) ray(u, v, a, n, n + 5, white, alpha);
    glint(u - 1, v, 11 - t, blue, alpha, 6 - t);
  }

  function missiles(core: GameCore, cx: number, cy: number) {
    const frame = Math.floor(core.time * 30);
    for (const m of core.missile.flights) {
      const age = m.age - m.volley.eject;
      if (!m.alive || age < 0) continue;
      const u = m.x - cx,
        v = m.y - cy,
        a = m.angle,
        dist = Math.min((age + 0.025) * 72, m.source === "main" ? 16 : 9);
      ray(u, v, a, -6, -dist - 5, orange, 0.7);
      ray(u, v, a, -6, -dist * 0.46 - 5, white, 0.98);
      for (const j of [-1, 1]) ray(u, v, a, -7, -8 - dist * 0.75, gold, 0.64, j);
      // Sample this missile's own history after ejection, including curved flights.
      for (let j = 0; j < 5; j++) {
        const last = m.trail.at(-3 - j * 2);
        if (!last || last.at < m.born + m.volley.eject) break;
        const wave = sin(frame - j) * 1.7;
        dot(
          last.x - cx - 6 * cos(a) - sin(a) * wave,
          last.y - cy - 6 * sin(a) + cos(a) * wave,
          j < 2 ? "#ffce62" : "#e36a2e",
          0.91 - 0.157 * j,
        );
      }
    }
  }
  return { charged, burst, laser, lock, missiles };
}
