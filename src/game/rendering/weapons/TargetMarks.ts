import type { GameCore } from "../../core/GameCore";
import type { Enemy } from "../../core/types";
import { getLaserAim } from "../../data/laser";
import { missileMarkActive } from "../../data/missile";
import type { Brush } from "./PixelBrush";

type Lens = { focus: number; lockedAt: number };
type Beacon = { target: Enemy; id: number; at: number; refresh: boolean };

function visible(target: Enemy | null): target is Enemy {
  return !!target && !target.dead && target.burrowState !== "under";
}

/** One mark per enemy, even if several beams share a target. */
export class TargetMarks {
  private lenses = new Map<Enemy, Lens>();
  private beacon?: Beacon;

  clear() {
    this.lenses.clear();
    this.beacon = undefined;
  }

  capture(core: GameCore): boolean {
    let locked = false;
    const laser = core.laser;
    if (laser.phase === "channel") {
      const next = new Map<Enemy, Lens>();
      for (const line of laser.lines) {
        if (line.kind !== "main") continue;
        const { target, focus } = getLaserAim(laser, line.lane);
        if (!visible(target) || focus <= 0 || (next.get(target)?.focus ?? 0) >= focus) continue;
        const old = this.lenses.get(target);
        // A new channel can inherit full focus. Only pulse on a rising edge.
        const reached = focus === 1 && old !== undefined && old.focus < 1;
        locked ||= reached;
        next.set(target, { focus, lockedAt: reached ? core.time : (old?.lockedAt ?? -Infinity) });
      }
      this.lenses = next;
    } else this.lenses.clear();

    const { beacon, beaconUntil, beaconId, beaconAppliedAt } = core.missile;
    if (!visible(beacon) || !missileMarkActive(beaconUntil, core.time)) this.beacon = undefined;
    else if (this.beacon?.target !== beacon || this.beacon.id !== beaconId || this.beacon.at !== beaconAppliedAt) {
      const refresh = this.beacon?.target === beacon && this.beacon.id === beaconId;
      this.beacon = { target: beacon, id: beaconId, at: beaconAppliedAt, refresh };
    }
    return locked;
  }

  draw(brush: Brush, time: number, cx: number, cy: number, flash: (u: number, v: number, t: number) => void) {
    for (const [target, lens] of this.lenses) {
      const age = Math.floor((time - lens.lockedAt) * 30 + 1e-6);
      if (age < 6) flash(target.x - cx, target.y - cy, age);
      drawLens(brush, Math.round(target.x) - cx, Math.round(target.y) - cy, Math.round(target.r), lens.focus, age);
    }
    if (this.beacon) {
      const { target, at, refresh } = this.beacon;
      drawBeacon(
        brush,
        Math.round(target.x) - cx,
        Math.round(target.y) - cy,
        Math.round(target.r),
        Math.floor((time - at) * 30 + 1e-6),
        refresh,
      );
    }
  }
}

function drawLens(brush: Brush, x: number, y: number, radius: number, f: number, age: number) {
  const px = (u: number, v: number, c: string, a: number) => brush.dot(x + u, y + v, c, a);
  const locked = f === 1,
    hit = age >= 0 && age < 3;
  // Four cut-corner lens blades. The horizontal beam path and the
  // damage-number column stay open. A short white edge only on first lock.
  const outer = radius + 3 + Math.round((1 - f) * 3) - (age === 1 ? 1 : 0);
  const len = 3 + Math.floor(f * 2.25);
  const dark = "#09152e",
    shadow = "#184672",
    blue = "#159bd4",
    aqua = "#37edff",
    white = "#deffff";
  const light = 0.73 + 0.27 * f;
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const dot = (u: number, v: number, c: string, a: number) => px(sx * (outer - u), sy * (outer - v), c, a);
      for (let j = 1; j <= len; j++) {
        dot(j, -1, dark, 0.78 * light);
        dot(-1, j, dark, 0.78 * light);
        dot(j, 1, dark, 0.86 * light);
        dot(1, j, dark, 0.86 * light);
      }
      dot(0, 0, dark, 0.84 * light);
      if (outer - len > 4) {
        dot(len + 1, 0, dark, light);
        dot(0, len + 1, dark, light);
      }
      dot(1, 1, locked ? white : aqua, light);
      for (let j = 1; j <= len; j++) {
        const level = (j - 1) / len;
        const c = locked ? ((hit && j < 4) || j === 1 ? white : j === len ? blue : aqua) : level < f ? aqua : blue;
        dot(j, 0, c, light);
        dot(0, j, c, light);
      }
      if (f >= 0.33) {
        dot(2, 1, locked ? blue : shadow, light);
        dot(1, 2, locked ? blue : shadow, light);
      }
      if (locked) {
        dot(2, 2, hit ? white : "#98faff", 1);
        if (hit) dot(3, 3, aqua, 0.85 - age * 0.15);
      }
    }
}

function drawBeacon(brush: Brush, x: number, y: number, radius: number, age: number, refresh: boolean) {
  const px = (u: number, v: number, c: string, a: number) => brush.dot(x + u, y + v, c, a);
  // A short, upward-pointing warhead and two independent fins. It attaches
  // at the feet. A refresh lights the core but never replays the deployment.
  const slide = refresh ? 0 : [3, 2, 1, 1, 0][age] || 0;
  const pulse = !refresh && age >= 3 && age <= 5;
  const tip = radius - 6;
  const palette: Record<string, string> = {
    D: "#201024",
    R: "#f44039",
    O: "#ff7c33",
    W: pulse ? "#ffffff" : "#fff0b8",
    H: pulse ? "#fffad9" : "#ffbd60",
  };
  const center = ["...D...", "..DWD..", ".DHOHD.", "DORDROD", ".DDDDD."];
  const vane = [".....DD.", "....DHRD", "...DHORD", "..DORDD.", ".DDDDHD.", "DWHORD..", "DORRD...", ".DDD...."];
  function stamp(rows: string[], at: number, top: number, sign = 1) {
    for (let v = 0; v < rows.length; v++)
      for (let u = 0; u < rows[v].length; u++) {
        const k = rows[v][u];
        if (k !== ".") px(at + sign * u, tip + v + top, palette[k], k === "D" ? 0.93 : 1);
      }
  }
  for (const sign of [-1, 1]) stamp(vane, (4 + slide) * sign, 0, sign);
  if (refresh && age <= 2) {
    palette.W = "#ffffff";
    palette.H = "#fffad9";
  }
  stamp(center, -3, 3);
}
