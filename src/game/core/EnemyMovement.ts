import { WORLD, clamp, hash01 } from "../data/constants";
import { ENEMY_WALK } from "../data/enemies";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { isFrozen, isFrostLocked } from "./ElementMath";
import type { GameCore } from "./GameCore";
import type { Enemy, Point } from "./types";

const { margin: ENEMY_MARGIN, stopDistance, yieldStart, yieldStop } = ENEMY_WALK;
const RIGHT = WORLD.w - ENEMY_MARGIN;
const BOTTOM = WORLD.h - ENEMY_MARGIN;

function outside(x: number, y: number): boolean {
  return x < ENEMY_MARGIN || x > RIGHT || y < ENEMY_MARGIN || y > BOTTOM;
}

/** 沿锁定的单位方向到第一面墙的距离。忽略正交方向的三角函数舍入误差，贴墙平行走不算撞墙。 */
export function distanceToWall(origin: Point, dx: number, dy: number, margin: number = ENEMY_MARGIN): number {
  const x = Math.abs(dx) < 1e-8 ? Infinity : ((dx > 0 ? WORLD.w - margin : margin) - origin.x) / dx;
  const y = Math.abs(dy) < 1e-8 ? Infinity : ((dy > 0 ? WORLD.h - margin : margin) - origin.y) / dy;
  return Math.max(0, Math.min(x, y));
}

/** 普通怪的活动边界。击退和分离也要当步生效，不能等下次 AI 行动再修正。 */
export function moveOnGround(e: Enemy, dx: number, dy: number): void {
  e.x = clamp(e.x + dx, ENEMY_MARGIN, RIGHT);
  e.y = clamp(e.y + dy, ENEMY_MARGIN, BOTTOM);
}

/** 距目标中心一像素时停下，保留接触方向，避免在静止目标两侧来回越步。 */
export function chase(core: GameCore, e: Enemy, target: Point, angle: number, step: number): void {
  if (!step) return;
  const dx = target.x - e.x, dy = target.y - e.y, d2 = dx * dx + dy * dy;
  if (d2 <= stopDistance ** 2) return;
  if (d2 < (step + stopDistance) ** 2) step = Math.sqrt(d2) - stopDistance;
  walkPastAllies(core, e, Math.cos(angle) * step, Math.sin(angle) * step);
}

/** 射程内沿用各物种的横移。只有主动后撤撞到单面墙时，才把余下步长用于沿墙移动。 */
export function keepDistance(
  e: Enemy, angle: number, distance: number, step: number, near: number, far: number, strafe = 0,
): void {
  const x = Math.cos(angle), y = Math.sin(angle);
  if (distance >= near) {
    if (distance > far) moveOnGround(e, x * step, y * step);
    else if (strafe) {
      const dx = -y * strafe * step, dy = x * strafe * step;
      // 横移撞墙时等待摆动换向。单轴截断会让怪物反复跨越后撤阈值。
      if (!outside(e.x + dx, e.y + dy)) moveOnGround(e, dx, dy);
    }
    return;
  }
  let dx = -x * step, dy = -y * step;
  const wallX = e.x + dx < ENEMY_MARGIN || e.x + dx > RIGHT;
  const wallY = e.y + dy < ENEMY_MARGIN || e.y + dy > BOTTOM;
  // 直对墙面时沿出生种子稳定选边，不占用战斗随机序列。两面墙封住时保留堵角。
  const side = e.seed < 5 ? -1 : 1;
  if (wallX && !wallY) {
    dx = clamp(e.x + dx, ENEMY_MARGIN, RIGHT) - e.x;
    dy = (Math.abs(y) < 1e-8 ? side : -Math.sign(y)) * Math.sqrt(Math.max(0, step * step - dx * dx));
  } else if (wallY && !wallX) {
    dy = clamp(e.y + dy, ENEMY_MARGIN, BOTTOM) - e.y;
    dx = (Math.abs(x) < 1e-8 ? side : -Math.sign(x)) * Math.sqrt(Math.max(0, step * step - dy * dy));
  }
  moveOnGround(e, dx, dy);
}

/** 仅限制同伴造成的推挤。技能击退、控制打断和领域牵引仍由各自系统决定。 */
function holdsPosition(e: Enemy, time: number): boolean {
  return !!e.noKnock || e.frozenT > 0 || isFrozen(e) || isFrostLocked(e) ||
    (e.stunT ?? 0) > 0 || (e.domainRootUntil ?? 0) > time || (e.domainStunUntil ?? 0) > time ||
    e.chargeState !== undefined || e.action !== undefined || e.fuse > 0;
}

/** 只调整普通追击。向前一步会撞上同伴时，跟随行进中的前排，绕开固定的前排。 */
function walkPastAllies(core: GameCore, e: Enemy, vx: number, vy: number): void {
  let nearest: Enemy | undefined, closest = Infinity;
  for (const other of core.enemies) {
    if (other === e || other.dead || other.boss || other.burrowState !== undefined || core.ultimate.frozen(other)) continue;
    const ox = other.x - e.x, oy = other.y - e.y, r = e.r + other.r;
    const gap = (ox - vx) ** 2 + (oy - vy) ** 2;
    if (gap >= r * r) continue;
    const d2 = ox * ox + oy * oy;
    if (d2 < closest && gap < d2) { closest = d2; nearest = other; }
  }
  if (!nearest) return moveOnGround(e, vx, vy);
  const radius = e.r + nearest.r, distance = Math.sqrt(closest);
  if (!holdsPosition(nearest, core.time)) {
    // 仅在继续向前挤时逐渐放慢，向外走不受限制。
    const pace = clamp((distance / radius - yieldStop) / (yieldStart - yieldStop), 0, 1);
    return moveOnGround(e, vx * pace, vy * pace);
  }
  const dx = nearest.x - e.x, dy = nearest.y - e.y;
  const cross = dx * vy - dy * vx;
  const sign = Math.abs(cross) < 1e-8 ? (e.seed < 5 ? -1 : 1) : Math.sign(cross);
  const step = Math.hypot(vx, vy);
  const scale = sign * step / distance;
  const tx = -dy * scale, ty = dx * scale;
  // 先检查绕到侧面时能否容身，避免在墙缝或相邻两只怪之间逐帧换向。
  const sideX = nearest.x - sign * vy / step * radius;
  const sideY = nearest.y + sign * vx / step * radius;
  const blocked = outside(e.x + tx, e.y + ty) || outside(sideX, sideY) ||
    core.enemies.some(o => o !== nearest && o !== e && !o.dead && !o.boss && o.burrowState === undefined &&
      !core.ultimate.frozen(o) && (sideX - o.x) ** 2 + (sideY - o.y) ** 2 < (e.r + o.r) ** 2 - 1e-8 && holdsPosition(o, core.time));
  moveOnGround(e, blocked ? -tx : tx, blocked ? -ty : ty);
}

/** 延续原有 30% 软分离。重合时从两个种子选方向，潜地中的敌人不参与地面推挤。 */
export function separateEnemies(core: GameCore): void {
  const { time, hostileTarget: target, ultimate } = core;
  // 神速期间已致命的目标停在命中位置，不参与绕行和推挤。其余敌人按敌方时钟分离。
  const enemies = ultimate.cut ? core.enemies.filter(e => !ultimate.frozen(e)) : core.enemies;
  const separation = ENEMY_WALK.separation * (ultimate.cut ? WB.ultimate.enemyRate : 1);
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i];
    if (a.dead || a.boss || a.burrowState !== undefined) continue;
    const fixed = holdsPosition(a, time);
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j];
      if (b.dead || b.boss || b.burrowState !== undefined) continue;
      let dx = b.x - a.x, dy = b.y - a.y;
      const rr = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      const distance = Math.sqrt(d2);
      const fixedB = holdsPosition(b, time);
      if (fixed && fixedB) continue;
      if (distance > 1e-8) {
        dx /= distance;
        dy /= distance;
        // 完全共线的队列只沿原轴分离会把前排推过玩家。首次重合时给一点侧向分量。
        if (!fixed && !fixedB && Math.abs((target.x - a.x) * dy - (target.y - a.y) * dx) < 1e-8) {
          const side = a.seed < b.seed ? 1 : -1;
          [dx, dy] = [(dx - side * dy) * Math.SQRT1_2, (dy + side * dx) * Math.SQRT1_2];
        }
      } else {
        const angle = hash01(a.seed, b.seed) * Math.PI * 2;
        dx = Math.cos(angle);
        dy = Math.sin(angle);
      }
      const push = (rr - distance) * separation;
      if (!fixed) moveOnGround(a, -dx * push, -dy * push);
      if (!fixedB) moveOnGround(b, dx * push, dy * push);
    }
  }
}
