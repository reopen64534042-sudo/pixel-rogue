import type { GameCore } from "../../core/GameCore";
import { SPECIAL_LEVELS } from "../../data/specialShot";
import { LASER_XP } from "../../data/laser";
import { MISSILE_XP } from "../../data/missile";
import { STAFF_LEVELS } from "../../data/elementalMage";
import { DOMAIN, domainXpNext } from "../../data/domain";
import { KATANA_THRESHOLDS, katanaProgress } from "../../data/katanaGrowth";
import { type Signal, type WeaponIndex, elementIds } from "./resources";
import { TAU, clamp, frac, smooth } from "./pixels";

// 五段外观在同一轮廓上逐件加装，等级间的变化独立于本次攻击。
const steps = [1, 4, 7, 10, 12];
const katanaSteps = [1, 5, 9, 12, 15];
export const idleSpan = 6.4;
const awakeningSpan = 1.2;
const shadowMetal = ["#88aff8", "#4677d1", "#214ca6", "#102c66", "#060d25"];
export const metalTones = [
  ["#fffadd", "#ffe39c", "#ffb435", "#c85823", "#763c34"],
  ["#edffff", "#acfffb", "#38e8ff", "#2685ee", "#293d9b"],
  ["#fff3d6", "#ffcc83", "#ff7743", "#d8342b", "#7b2233"],
  ["#f6ffdf", "#c6ffc3", "#52ecb2", "#209998", "#1f5567"],
  ["#fffcff", "#efd2ff", "#c488ff", "#8352ef", "#382784"],
  ["#fff9e4", "#ffeb9a", "#ffb63f", "#e65e29", "#813134"],
  ["#f4feff", "#c2fbff", "#5adfff", "#2c89df", "#284880"],
];
export const mainTints = [
  ["#fffde2", "#ffe883", "#ff9141", "#ea3c25", "#922945"],
  ["#ffffff", "#c7feff", "#5adaff", "#259aff", "#304db4"],
  ["#fffce4", "#ffea91", "#cf96ff", "#9054ff", "#5026a0"],
  metalTones[3],
];

function progress(level: number, cap: number, xp: number, need: number | null) {
  return { level, cap, ratio: need ? clamp(xp / need) : 1 };
}
export function weaponRank(c: GameCore, k: WeaponIndex) {
  switch (k) {
    case 0:
      return progress(
        c.specialLevel,
        SPECIAL_LEVELS.length,
        c.specialXp,
        SPECIAL_LEVELS[c.specialLevel - 1].xpToNext,
      );
    case 1:
      return progress(c.laserLevel, LASER_XP.length, c.laserXp, LASER_XP[c.laserLevel - 1]);
    case 2:
      return progress(c.missile.level, MISSILE_XP.length, c.missile.xp, MISSILE_XP[c.missile.level - 1]);
    case 3:
      return progress(
        c.mageStaffLevel,
        STAFF_LEVELS.length,
        c.mageStaffXp,
        STAFF_LEVELS[c.mageStaffLevel - 1].xpToNext,
      );
    case 4:
      return progress(c.domain.level, DOMAIN.maxLevel, c.domain.xp, domainXpNext(c.domain.level));
    // 大剑沿用重斩三格。没有武器经验，单独使用完整的宽刃外形。
    case 5:
      return { level: 0, cap: 0, ratio: 0 };
    case 6: {
      const { level, ratio } = katanaProgress(c.katanaXp);
      return { level, ratio, cap: KATANA_THRESHOLDS.length };
    }
  }
}

export function weaponGrowth(core: GameCore, link: Signal, age: number) {
  const { k, fx: live, t: clock } = link;
  const { level, cap, ratio } = weaponRank(core, k);
  const sword = k === 5,
    full = !sword && level === cap;
  const milestones = k === 6 ? katanaSteps : steps;
  const tier = sword ? 4 : milestones.reduce((n, step, i) => (step <= level ? i : n), 0);
  const big = milestones.includes(level);
  const element = k === 3 && full && core.mageMainElement ? elementIds.indexOf(core.mageMainElement) : 3;
  const p = link.k === 6 && link.style === "mist"
    ? shadowMetal : k === 3 ? mainTints[element] : metalTones[k];
  const enhanced = (link.k === 1 && link.triple) || (link.k === 2 && link.twin);
  const wake = full && live ? clamp(age / awakeningSpan) : 1;
  const rise = level <= 1 || !live ? 1 : clamp(age / (full ? awakeningSpan : big ? 0.54 : 0.34));
  const open = full ? smooth((wake - 0.16) / 0.51) : big && level > 1 ? smooth(rise * 1.4) : 1;
  const flashProgress = full ? clamp((wake - 0.24) / 0.73) : rise;
  const flare = flashProgress === 1 ? 0 : Math.sin(Math.PI * flashProgress) ** 2;
  const turn = TAU * frac(clock / idleSpan);
  return {
    core,
    link,
    k,
    cap,
    level,
    ratio,
    full,
    tier,
    element,
    enhanced,
    p,
    t: clock,
    turn,
    rise,
    big,
    open,
    flare,
    wake,
    live,
    tag: true,
    swing: link.k === 5 ? link : null,
  };
}
export type Growth = ReturnType<typeof weaponGrowth>;
