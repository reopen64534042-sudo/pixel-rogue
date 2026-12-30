import { isStaggered } from "./Stagger";
import { WORLD, clamp, hash01 } from "../data/constants";
import { CHARGER_CHARGE, ENEMY_WALK } from "../data/enemies";
import { WARRIOR_BALANCE as WB } from "../data/warriorBalance";
import { isFrozen, isFrostLocked } from "./ElementMath";
import { FIXED_STEP } from "./FixedClock";
import type { GameCore } from "./GameCore";
import type { Enemy, Point } from "./types";

const {
  margin: ENEMY_MARGIN, stopDistance, yieldStart, yieldStop,
  personalSpace, paddedRadiusLimit, approachRange, spacingCorrectionLimit,
} = ENEMY_WALK;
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

/** 相位和预警共用角兽的剩余行程。定身恰好到期的那一步可以移动。 */
export function chargeLaneLength(e: Enemy, time: number): number {
  const windup = e.chargeState === "windup";
  let mobile = e.chargeT ?? 0;
  const until = e.domainRootUntil ?? 0;
  if (!windup && until > time) {
    for (let t = time + FIXED_STEP; t < until && mobile > 0; t += FIXED_STEP) mobile -= FIXED_STEP;
  }
  const travel = windup ? CHARGER_CHARGE.distance :
    Math.max(0, mobile) * CHARGER_CHARGE.speed * (1 - (e.domainSlowF ?? 0));
  return Math.min(travel, distanceToWall(e, e.chargeDx ?? 1, e.chargeDy ?? 0));
}

/** 普通怪的活动边界。击退和分离也要当步生效，不能等下次 AI 行动再修正。 */
export function moveOnGround(e: Enemy, dx: number, dy: number): void {
  e.x = clamp(e.x + dx, ENEMY_MARGIN, RIGHT);
  e.y = clamp(e.y + dy, ENEMY_MARGIN, BOTTOM);
}

/** 法师镜像吸引追击。行走和同伴分离都朝最近残影，不用真身位置修正方向。 */
export function pursuitTarget(core: GameCore, e: Enemy, visible: Point): Point {
  let target = visible, best = Infinity;
  for (const decoy of core.mageDecoys) {
    const distance = Math.hypot(decoy.x - e.x, decoy.y - e.y);
    if (distance < best) {
      best = distance;
      target = decoy;
    }
  }
  return target;
}

/** 距目标中心一像素时停下，保留接触方向，避免在静止目标两侧来回越步。 */
export function chase(core: GameCore, e: Enemy, target: Point, angle: number, step: number): void {
  if (!step) return;
  const dx = target.x - e.x, dy = target.y - e.y, d2 = dx * dx + dy * dy;
  if (d2 <= stopDistance ** 2) return;
  if (d2 < (step + stopDistance) ** 2) step = Math.sqrt(d2) - stopDistance;
  walkPastAllies(core, e, target, Math.cos(angle), Math.sin(angle), step);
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
function holdsPosition(e: Enemy, core: GameCore): boolean {
  const { time } = core;
  return core.counter.pulling(e) || !!e.noKnock || isStaggered(core, e) || e.frozenT > 0 || isFrozen(e) || isFrostLocked(e) ||
    (e.stunT ?? 0) > 0 || (e.domainRootUntil ?? 0) > time || (e.domainStunUntil ?? 0) > time ||
    e.chargeState !== undefined || e.action !== undefined || e.fuse > 0;
}

/** 小怪身体比受击圆宽。大体型沿用更大的自身半径，牵引时仍能紧密聚集。 */
function walkingRadius(e: Enemy, target: Point, playerRadius: number): number {
  if (e.r >= paddedRadiusLimit) return e.r;
  const distance = Math.sqrt((target.x - e.x) ** 2 + (target.y - e.y) ** 2);
  const gap = distance - e.r - playerRadius;
  const padding = Math.min(personalSpace, paddedRadiusLimit - e.r, gap * personalSpace / approachRange);
  return e.r + Math.max(0, padding);
}

/** 只调整普通追击。考虑前排两侧的近邻，用原步长向空的一侧分流。 */
function walkPastAllies(core: GameCore, e: Enemy, target: Point, ux: number, uy: number, step: number): void {
  const pulls = core.domain.fieldPullCenters;
  const tight = pulls.has(e);
  const vx = ux * step, vy = uy * step;
  const space = tight ? e.r : walkingRadius(e, target, core.player.r);
  let leftBlocked = false, rightBlocked = false;
  let nearest: Enemy | undefined, closest = Infinity, radius = 0;
  for (const other of core.enemies) {
    if (other === e || other.dead || other.boss || other.burrowState !== undefined || core.ultimate.frozen(other)) continue;
    const ox = other.x - e.x, oy = other.y - e.y;
    const d2 = ox * ox + oy * oy;
    const reach = space + other.r + personalSpace;
    if (d2 > (reach * 1.6 + step) ** 2) continue;
    // 略过后排和中间的窄带，避免把正前方同伴当成侧路障碍。
    const lateral = oy * ux - ox * uy;
    if (ox * ux + oy * uy > -reach * 0.15) {
      if (lateral > reach * 0.35) rightBlocked = true;
      if (lateral < -reach * 0.35) leftBlocked = true;
    }
    const gap = (ox - vx) ** 2 + (oy - vy) ** 2;
    if (d2 >= closest || gap >= d2) continue;
    const r = tight || pulls.has(other) || holdsPosition(other, core)
      ? e.r + other.r : space + walkingRadius(other, target, core.player.r);
    if (gap < r * r) { closest = d2; nearest = other; radius = r; }
  }
  if (!nearest) return moveOnGround(e, vx, vy);
  const distance = Math.sqrt(closest);
  const dx = nearest.x - e.x, dy = nearest.y - e.y;
  const cross = dx * uy - dy * ux;
  if (!holdsPosition(nearest, core)) {
    if (!tight && !pulls.has(nearest) && space > e.r && Math.abs(cross) < distance * 0.75) {
      // 用挡路者的位置试探侧路，避免自己刚跨过墙边阈值就反向。
      rightBlocked ||= outside(nearest.x - uy * radius, nearest.y + ux * radius);
      leftBlocked ||= outside(nearest.x + uy * radius, nearest.y - ux * radius);
      // 迎面相遇时按出生种子选边。已经明显错开时，宁可让行也不横穿同伴。
      const side = Math.abs(cross) < radius * 0.15 ? (e.seed < 5 ? -1 : 1) : Math.sign(cross);
      const blocked = side > 0 ? rightBlocked : leftBlocked;
      if (!blocked || (!(leftBlocked && rightBlocked) && Math.abs(cross) < radius * 0.3)) {
        const open = blocked ? -side : side;
        // 前进与横移按 4:3 合成，保持原步长和前进方向。
        return moveOnGround(e, (ux * 0.8 - uy * open * 0.6) * step, (uy * 0.8 + ux * open * 0.6) * step);
      }
    }
    // 仅在继续向前挤时逐渐放慢，向外走不受限制。
    const body = e.r + nearest.r;
    const pace = clamp(((distance - (radius - body)) / body - yieldStop) / (yieldStart - yieldStop), 0, 1);
    return moveOnGround(e, vx * pace, vy * pace);
  }
  const sign = Math.abs(cross) < 1e-8 ? (e.seed < 5 ? -1 : 1) : Math.sign(cross);
  const scale = sign * step / distance;
  const tx = -dy * scale, ty = dx * scale;
  // 先检查绕到侧面时能否容身，避免在墙缝或相邻两只怪之间逐帧换向。
  const sideX = nearest.x - sign * uy * radius;
  const sideY = nearest.y + sign * ux * radius;
  const blocked = outside(e.x + tx, e.y + ty) || outside(sideX, sideY) ||
    core.enemies.some(o => o !== nearest && o !== e && !o.dead && !o.boss && o.burrowState === undefined &&
      !core.ultimate.frozen(o) && (sideX - o.x) ** 2 + (sideY - o.y) ** 2 < (e.r + o.r) ** 2 - 1e-8 && holdsPosition(o, core));
  moveOnGround(e, blocked ? -tx : tx, blocked ? -ty : ty);
}

/** 身体重叠照常分离。额外间距只沿目标的切向修正，不推前排贴脸或让远程来回进退。 */
function makeRoom(e: Enemy, target: Point, dx: number, dy: number, body: number, extra: number): void {
  if (!extra) return moveOnGround(e, dx * body, dy * body);
  const x = target.x - e.x, y = target.y - e.y;
  const d2 = x * x + y * y;
  if (!d2) return moveOnGround(e, dx * body, dy * body);
  const trim = extra * (x * dx + y * dy) / d2;
  moveOnGround(e, dx * (body + extra) - x * trim, dy * (body + extra) - y * trim);
}

/** 延续原有 30% 软分离。重合时从两个种子选方向，潜地中的敌人不参与地面推挤。 */
export function separateEnemies(core: GameCore): void {
  const { hostileTarget: visible, ultimate } = core;
  const pulls = core.domain.fieldPullCenters;
  // 神速期间已致命的目标停在命中位置，不参与绕行和推挤。其余敌人按敌方时钟分离。
  const enemies = ultimate.cut ? core.enemies.filter(e => !ultimate.frozen(e)) : core.enemies;
  const targets = core.mageDecoys.length ? enemies.map(e => pursuitTarget(core, e, visible)) : null;
  const separation = ENEMY_WALK.separation * (ultimate.cut ? WB.ultimate.enemyRate : 1);
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i];
    if (a.dead || a.boss || a.burrowState !== undefined) continue;
    const fixed = holdsPosition(a, core);
    const tight = fixed || pulls.has(a);
    const target = targets?.[i] ?? visible;
    const space = tight ? a.r : walkingRadius(a, target, core.player.r);
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j];
      if (b.dead || b.boss || b.burrowState !== undefined) continue;
      let dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= (space + b.r + personalSpace) ** 2) continue;
      const fixedB = holdsPosition(b, core);
      if (fixed && fixedB) continue;
      const contact = a.r + b.r;
      const otherTarget = targets?.[j] ?? visible;
      const rr = tight || fixedB || pulls.has(b) ? contact : space + walkingRadius(b, otherTarget, core.player.r);
      if (d2 >= rr * rr) continue;
      const distance = Math.sqrt(d2);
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
      const body = Math.max(0, contact - distance) * separation;
      const extra = Math.max(0, Math.min(rr - distance, spacingCorrectionLimit) * separation - body);
      if (!fixed) makeRoom(a, target, -dx, -dy, body, extra);
      if (!fixedB) makeRoom(b, otherTarget, dx, dy, body, extra);
    }
  }
}
