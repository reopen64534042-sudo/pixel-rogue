import { type Ctx, TAU, clamp, smooth, W, ink, stamp, fill, gloss, place, alpha, glow, hudText } from "./pixels";
import { smiths } from "./weapons";
import { weaponSignal } from "./signals";
import type { KatanaLight } from "./katanaLight";
import { type Forge, smith, growingBadge } from "./forge";
import { type Growth, mainTints } from "./growth";
import { type Sword } from "./resources";

const { round, PI, sin, cos, abs } = Math;

function temper(v: Forge, foreground: boolean) {
  const { s, c, n, w, h, a, b, full, flare, rise, wake, r, l, shine, side } = v;
  if (!s.live || n <= 1 || (full && wake >= 1) || (!full && rise >= 1)) return;
  if (!full) {
    if (!foreground) return;
    const x = round(30 + 98 * rise);
    alpha(c, flare, () => {
      glow(c, a, x, 0, 13, 9, 0.5);
      l(h, x - 12, 1, x, 1, x - 3, -2);
      shine(x, 0, s.big ? 3 : 1);
      if (s.big) for (let j = 0; j < 6; j++) r(j % 2 ? h : w, x - 3 - j * 3, round(sin(j * 4) * j * 1.8), 2);
    });
    return;
  }
  const focus = [28, 108, 21, 112, 82, 28, 23][s.k];
  const drawIn = smooth(wake / 0.29),
    outward = smooth((wake - 0.33) / 0.58);
  const front = smooth((wake - 0.28) / 0.54);
  const reach = focus + (s.k === 1 || s.k === 3 || s.k === 4 ? -1 : 1) * front * (s.k === 4 ? 57 : 104);
  if (!foreground) {
    if (drawIn < 1)
      for (let j = 0; j < 16; j++) {
        const u = 1 - drawIn,
          angle = j * 2.4 + u * 1.3,
          dx = (12 + j * 2.4) * cos(angle) * u,
          dy = sin(angle) * 17 * u;
        l(j % 2 ? w : a, focus + dx, dy, focus + dx * 1.25, dy * 1.2);
      }
    glow(c, a, focus, 0, 38, 19, 0.65 * (1 - abs(drawIn - front - 1)));
    if (flare > 0.02) {
      glow(c, a, 68, 0, 76, 18, 0.66 * flare);
      alpha(c, 0.64 * flare, () =>
        side((sign) => {
          const y = round(sign * (4 + 13 * outward));
          l(b, 3, y, 64, y + sign * 2, 131, y);
          r(h, 7 + 88 * outward, y, 27);
        }),
      );
    }
    return;
  }
  if (wake < 0.35) {
    const heat = sin(PI * clamp(wake / 0.35));
    alpha(c, heat, () => shine(focus, 0, round(heat * 6) + 1, w, 0.38));
    return;
  }
  if (flare < 0.005) return;
  alpha(c, flare, () => {
    const point = (x: number, i: boolean) => {
      glow(c, a, x, 0, 18, 13, 0.6);
      shine(x, 0, 4, h, 0.4);
      for (let j = 0; j < 7; j++) {
        const z = j + 1,
          dx = z * 3 * (i ? 1 : -1),
          dy = sin(j * 3.71) * z * 2;
        r(j % 3 ? h : w, x + dx, dy, j % 3 ? 2 : 1);
      }
    };
    point(reach, focus > 68);
    if (s.k === 4) point(82 + front * 51, false);
    if (s.k === 3)
      for (let j = 0; j < 3; j++) {
        const u = front * TAU + (j * TAU) / 3;
        gloss(c, mainTints[j][1], 112 + 19 * cos(u), 16 * sin(u), 2);
      }
    for (let j = 0; j < 18; j++) {
      const dx = cos(j * 2.4) * outward * 35,
        dy = sin(j * 2.4) * outward * 22;
      l(j % 2 ? h : w, focus + dx, dy, focus + dx * 0.84, dy * 0.84);
    }
  });
}
export function paintGrowth(c: Ctx, x: number, y: number, s: Growth, katana?: KatanaLight) {
  place(c, x, y, false, () => {
    c.beginPath();
    c.rect(-4, -20, 144, 40);
    c.clip();
    const v = smith(c, s);
    temper(v, false);
    if (s.full && s.wake < 0.16 && !s.swing) {
      // Keep the loaded silhouette for the gathering phase before its fittings open.
      const near = { ...s, level: s.cap - 1, full: false, tier: 3, ratio: 1, tag: false, open: 1 };
      smiths[s.k](smith(c, near));
    } else smiths[s.k](v);
    weaponSignal(v, s.link, katana);
    temper(v, true);
    if (s.tag) {
      if (s.swing) swingBadge(c, 50, -7, s.swing);
      else if (s.k !== 6) growingBadge(c, s);
      else if (s.full && s.wake < 0.16) {
        c.beginPath();
        c.rect(32, -17, 103, 12);
        c.clip();
        smiths[6](v);
      }
    }
  });
}

function swingBadge(c: Ctx, x: number, y: number, s: Sword) {
  const a = "#ffce53",
    h = "#fff9ba";
  const bonus = s.bonus || s.bonusHit < 0.26;
  const title = bonus ? "连闪重斩" : s.shine ? "重斩" : s.count === 2 ? "下一刀重斩" : "重斩 " + s.count + "/3";
  fill(c, ink, x - 2, y - 10, 67, 11);
  fill(c, ink, x - 3, y - 8, 69, 8);
  hudText(c, title, x, y - 1, s.shine ? W : h, "left");
  if (bonus)
    stamp(c, x + 53, y - 9, ["...h...", "..haw..", ".hawwh.", "hawwwah", ".hawah.", "..hah..", "...h..."], {
      a,
      h,
      w: W,
    });
}
