import { nextTriSlot } from "../../core/CombatInput";
import { FIXED_STEP } from "../../core/FixedClock";
import type { GameCore } from "../../core/GameCore";
import { mageCurrentElement, mageElementForBeat, mageIsGrandmaster } from "../../core/MageProgressionSystem";
import { mageWindup } from "../../core/MageSystem";
import { warriorIaiStep, warriorIaiCap } from "../../core/WarriorSystem";
import { SPECIAL_SHOT_EVERY } from "../../data/constants";
import { DOMAIN } from "../../data/domain";
import { isShadowPrimary } from "../../data/katanaRework";
import { equippedLaserUpgrades } from "../../data/laser";
import { MAGE_CASTS_PER_ELEMENT } from "../../data/elementalMage";
import { MAGE_BALANCE as MB, type MageElement } from "../../data/mageBalance";
import { MISSILE } from "../../data/missile";
import { OVERLOAD_EVERY } from "../../data/specialShot";
import { dashRechargeSeconds, warriorTriDashCd, WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import { clamp, frac, smooth } from "./pixels";

// 固定顺序对应七组像素图案，脚下和左下角总是读取同一帧。
// 0 强化弹，1 激光，2 导弹，3 元素，4 领域，5 大剑，6 太刀。
export type WeaponIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const elementIds: readonly MageElement[] = ["fire", "frost", "lightning"];
export function weaponIndex(c: GameCore): WeaponIndex {
  if (c.prof === "shooter") return c.shooterWeapon === "charged" ? 0 : c.shooterWeapon === "laser" ? 1 : 2;
  if (c.prof === "mage") return c.mageWeapon === "arcane" ? 3 : 4;
  return c.warriorStyle === "greatsword" ? 5 : 6;
}

export interface Dash {
  k: WeaponIndex;
  cells: number[];
  readyAt: number[];
  stage: number;
  tri: boolean;
  t: number;
}
interface Motion {
  t: number;
  fx: boolean;
}
export type Rifle = Motion & {
  k: 0;
  count: number;
  ready: boolean;
  loaded: boolean;
  special: boolean;
  burst: boolean;
  extraBurst: boolean;
  shotAge: number;
  progressAge: number;
  preload: number;
  surge: boolean;
  boost: number;
  boostReady: boolean;
  inWindow: boolean;
  windowLeft: number;
};
export type Beam = Motion & { k: 1; charging: boolean; idle: boolean; laser: number; triple: boolean };
export type Rack = Motion & {
  k: 2;
  local: number;
  cycle: number;
  loaded: number;
  flash: boolean;
  ion: boolean;
  swarm: boolean;
  twin: boolean;
  recovery: boolean;
  ammo: number;
  reserve: number;
  refill: number;
  armor: boolean;
};
export type Staff = Motion & {
  k: 3;
  elem: MageElement;
  casts: number;
  beats: MageElement[];
  master: boolean;
  next: MageElement | null;
  casting: boolean;
  castProgress: number;
  lastElement: MageElement;
  lastStrong: boolean;
  castAge: number;
  turn: boolean;
  retrying: boolean;
  breakAge: number;
  attuned: boolean;
};
export type Deck = Motion & {
  k: 4;
  fields: number;
  slots: number[];
  ages: number[];
  remaining: number[];
  nextSlot: number;
  travel: number;
  merging: boolean;
  collapse: number;
  hole: boolean;
  holeAge: number;
  holeProgress: number;
  expiredAge: number;
};
export type Sword = Motion & {
  k: 5;
  count: number;
  bonus: boolean;
  bonusHit: number;
  age: number;
  heavy: boolean;
  shine: boolean;
  n: number;
};
/** 碎光回流保留给未来流派，暂不分配给现有核心。 */
export type KatanaLightStyle = "edge" | "mist" | "return";
export type Iai = Motion & {
  k: 6;
  iai: number;
  style: KatanaLightStyle;
  phase: number;
  readyAge: number;
  overAge: number;
  coverage: number;
  release: boolean;
  released: number;
  cutAge: number;
};
export type Signal = Rifle | Beam | Rack | Staff | Deck | Sword | Iai;

function dashState(c: GameCore, k: WeaponIndex, previous?: Dash): Dash {
  const p = c.player,
    tri = (p.upCounts["三段斩"] ?? 0) > 0;
  const cells: number[] = [];
  if (p.dashLv > 0) {
    if (tri) {
      const cd = warriorTriDashCd(p.dashMax, p.lvl);
      for (const left of c.warriorTriSlotRe) cells.push(clamp(1 - left / cd));
    } else {
      const re = p.dashRe > 0 ? clamp(1 - p.dashRe / dashRechargeSeconds(p)) : 0;
      for (let i = 0; i <= p.dashChargeLv; i++) cells.push(i < p.dashCharges ? 1 : i === p.dashCharges ? re : 0);
    }
  }
  const readyAt = cells.map((fill, i) =>
    previous && previous.cells[i] < 1 && fill === 1 ? c.time : (previous?.readyAt[i] ?? -Infinity),
  );
  return { k, cells, tri, stage: tri ? nextTriSlot(c) : c.warriorTriDashStage, t: c.time, readyAt };
}

/** 只保存表现用的上次采样。一次固定步可能横跨两次绘制，不能在绘制时消耗事件。 */
export class ResourceSampler {
  private dash?: Dash;
  private time = -Infinity;
  private fireCd = 0;
  private wasDashing = false;
  private counter = 0;
  private loaded = false;
  private proc = 0;
  private procDuration = 0;
  private special = false;
  private natural = false;
  private surge = false;
  private firedAt = -Infinity;
  private progressedAt = -Infinity;
  private preloadedAt = -Infinity;
  private rounds = 0;
  private ammo = 0;
  private reserve = 0;
  private refillAt = -Infinity;
  private casting: GameCore["castPhase"] = "idle";
  private casts = 0;
  private elem: MageElement | null = null;
  private lastElement: MageElement | null = null;
  private strong = false;
  private master = false;
  private castAt = -Infinity;
  private breakAt = -Infinity;
  private slotById = new Map<number, number>();
  private expiredAt = -Infinity;
  private swingCount = 0;
  private lastSlash?: GameCore["slashes"][number];
  private heavy = false;
  private bonusAt = -Infinity;
  private katana?: KatanaLightClock;
  private charge?: GameCore["ultimate"]["charge"];
  private previousCap = 0;
  private fullSegments = 0;
  ultimateReadyAt = -Infinity;

  capture(c: GameCore, k: WeaponIndex) {
    const start = this.time === -Infinity;
    this.dash = dashState(c, k, this.dash);
    if (k === 0) {
      const p = c.player;
      // 双段疾冲在冲刺结束时也推进一次计数，不是开火。空目标重试只会增加 fireCd。
      const dash = this.wasDashing && p.dashT <= 0;
      const advanced = this.counter + Number(dash && (p.upCounts["双段疾冲"] ?? 0) > 0);
      if (!start && c.shotCounter !== advanced && p.fireCd > this.fireCd + 1e-6) {
        this.firedAt = c.time;
        this.natural = c.shotCounter === 0;
        // 赌命窗口在开火前先递减，本步稍后才触发的闪避不能追溯到刚发出的子弹。
        this.special =
          this.natural || this.loaded || this.proc > FIXED_STEP || (dash && (p.upCounts["疾行"] ?? 0) > 0);
        this.surge =
          this.special &&
          c.specialUpgrades.includes("overload") &&
          c.specialShotCount > 0 &&
          c.specialShotCount % OVERLOAD_EVERY === 0;
      }
      if (!start && c.shotCounter > this.counter) this.progressedAt = c.time;
      if (!start && c.specialLoaded && !this.loaded) this.preloadedAt = c.time;
      if (c.dodgeProcT > this.proc) this.procDuration = c.dodgeProcT;
      this.proc = c.dodgeProcT;
      this.wasDashing = p.dashT > 0;
      this.fireCd = p.fireCd;
      this.counter = c.shotCounter;
      this.loaded = c.specialLoaded;
    } else if (k === 2) {
      const m = c.missile;
      if (!start && m.rounds > this.rounds) {
        this.firedAt = c.time;
        this.reserve = m.reservedAmmo;
      }
      if (!start && m.ammo > this.ammo) this.refillAt = c.time;
      this.ammo = m.ammo;
      this.rounds = m.rounds;
    } else if (k === 3) {
      if (!start && this.casting === "cast" && c.castPhase === "idle" && this.casts !== c.mageCastsInPhase) {
        this.lastElement = this.elem;
        this.strong = this.master && this.casts === MAGE_CASTS_PER_ELEMENT - 1;
        this.castAt = c.time;
        this.breakAt = -Infinity;
      } else if (this.casting === "windup" && c.castPhase === "idle" && c.wavePhase === "fight") {
        this.breakAt = c.time;
      }
      this.casts = c.mageCastsInPhase;
      this.casting = c.castPhase;
      this.elem = mageCurrentElement(c);
      this.master = mageIsGrandmaster(c);
    } else if (k === 4) {
      const { fields, blackHole } = c.domain;
      // 场消散只释放自己的卡位，未消散的场不向左跳格。
      for (const id of this.slotById.keys()) {
        if (!fields.some((f) => f.id === id)) {
          this.slotById.delete(id);
          if (!blackHole || blackHole.age > 0.05) this.expiredAt = c.time;
        }
      }
      for (const f of fields) if (!this.slotById.has(f.id)) this.slotById.set(f.id, this.freeSlot());
    } else if (k === 5) {
      for (let i = c.slashes.length - 1; i >= 0; i--) {
        const slash = c.slashes[i];
        if (slash.weapon !== "greatsword" || slash.dashSlash || slash.impact || slash.spin) continue;
        if (!start && this.lastSlash !== slash) {
          this.heavy = !!slash.heavy;
          this.firedAt = c.time;
          if (slash.heavy && this.swingCount === c.warriorSwingCount) this.bonusAt = c.time;
        }
        this.lastSlash = slash;
        break;
      }
      this.swingCount = c.warriorSwingCount;
    } else if (k === 6) {
      (this.katana ??= new KatanaLightClock()).capture(c, this.time);
      // 只采样同一份战斗余额的上穿。换波重建采样器，读档、扩容与 F2 换装只建立基准。
      const { charge } = c.ultimate;
      const segments = Math.floor((charge.energy + 1e-8) / WB.ultimate.cost);
      if (charge !== this.charge || charge.cap !== this.previousCap || c.wavePhase !== "fight" ||
          charge.active || segments < this.fullSegments) {
        this.ultimateReadyAt = -Infinity;
      } else if (segments > this.fullSegments) {
        this.ultimateReadyAt = c.time;
      }
      this.charge = charge;
      this.previousCap = charge.cap;
      this.fullSegments = segments;
    }
    this.time = c.time;
  }

  private freeSlot() {
    const used = [...this.slotById.values()];
    return [0, 1, 2].find((slot) => !used.includes(slot)) ?? -1;
  }

  dashFrame(live: boolean) {
    if (!this.dash || live) return this.dash;
    return { ...this.dash, readyAt: [] };
  }

  signal(c: GameCore, k: WeaponIndex, live: boolean): Signal {
    const motion = { t: live ? c.time : 2.35, fx: live };
    const age = (t: number) => c.time - t;
    switch (k) {
      case 0: {
        const boost = c.specialUpgrades.includes("overload") ? c.specialShotCount % OVERLOAD_EVERY : -1;
        const shotAge = age(this.firedAt),
          burst = shotAge < 0.17;
        return {
          ...motion,
          k,
          count: Math.min(c.shotCounter, SPECIAL_SHOT_EVERY - 1),
          ready: c.shotCounter >= SPECIAL_SHOT_EVERY - 1,
          special: this.special,
          loaded: c.specialLoaded,
          shotAge,
          burst: burst && this.natural,
          extraBurst: burst && this.special && !this.natural,
          surge: burst && this.surge,
          boost,
          boostReady: boost === OVERLOAD_EVERY - 1,
          inWindow: c.dodgeProcT > 0,
          windowLeft: clamp(c.dodgeProcT / Math.max(0.001, this.procDuration)),
          progressAge: age(this.progressedAt),
          preload: age(this.preloadedAt),
        };
      }
      case 1: {
        const l = c.laser,
          charging = l.phase === "recharge",
          idle = l.phase === "idle";
        const left = l.total > 0 ? clamp(l.remaining / l.total) : 0;
        return {
          ...motion,
          k,
          charging,
          idle,
          laser: idle ? 1 : charging ? 1 - left : left,
          triple: equippedLaserUpgrades(c).includes("triple"),
        };
      }
      case 2: {
        const m = c.missile,
          local = age(this.firedAt),
          cycle = m.rounds % MISSILE.cycle,
          third = m.rounds > 0 && cycle === 0;
        const loaded = m.reloadTotal > 0 ? clamp(1 - m.reload / m.reloadTotal) : 1;
        return {
          ...motion,
          k,
          local,
          cycle,
          loaded,
          flash: third && loaded < 0.15,
          ion: !!m.lastVolley?.ion,
          twin: m.upgrades.includes("twin"),
          swarm: third && !!m.lastVolley?.traits["蜂巢弹舱"],
          recovery: c.player.picks.includes("蜂群回收"),
          armor: c.time < m.armorUntil && m.reload > 0,
          ammo: m.ammo,
          reserve: this.reserve,
          refill: age(this.refillAt),
        };
      }
      case 3: {
        const elem = mageCurrentElement(c),
          master = mageIsGrandmaster(c),
          casts = c.mageCastsInPhase;
        const beats = Array.from(
          { length: MAGE_CASTS_PER_ELEMENT },
          (_, i) => mageElementForBeat(c, i) ?? elementIds[0],
        );
        const next =
          !master && c.mageElements.length > 1
            ? c.mageElements[(c.mageWheelIndex + 1) % c.mageElements.length]
            : null;
        const total = Math.max(0.001, mageWindup(c));
        const tail = c.castPhase === "windup" ? total * (1 - MB.castWindupInterruptible / MB.castWindup) : 0;
        const casting = c.castPhase !== "idle",
          castAge = age(this.castAt),
          breakAge = age(this.breakAt);
        return {
          ...motion,
          k,
          elem: elem ?? beats[0],
          attuned: !!elem,
          master,
          beats,
          next,
          casts,
          casting,
          castProgress: casting ? clamp(1 - (c.castT + tail) / total) : 0,
          lastElement: this.lastElement ?? beats[0],
          lastStrong: this.strong,
          castAge,
          turn: casts === 0 && castAge < 0.16,
          retrying: breakAge < 0.25,
          breakAge,
        };
      }
      case 4: {
        const { fields, deployment, collapse, blackHole: h } = c.domain;
        return {
          ...motion,
          k,
          fields: fields.length,
          ages: fields.map((f) => f.age),
          remaining: fields.map((f) => Math.max(0, f.life - f.age)),
          slots: fields.map((f) => this.slotById.get(f.id) ?? -1),
          nextSlot: this.freeSlot(),
          travel: deployment ? clamp(deployment.age / DOMAIN.deploy) : -1,
          merging: !!collapse,
          collapse: collapse ? clamp(collapse.age / DOMAIN.collapse) : 0,
          hole: !!h,
          holeAge: h?.age ?? Infinity,
          holeProgress: h ? clamp(h.age / h.life) : 0,
          expiredAge: age(this.expiredAt),
        };
      }
      case 5: {
        const count = c.warriorSwingCount,
          hitAge = age(this.firedAt),
          bonusHit = age(this.bonusAt);
        const shine = this.heavy && hitAge < 0.23 && bonusHit > 0.23;
        return {
          ...motion,
          k,
          count,
          bonus: c.warriorHeavyReadyT > 0,
          bonusHit,
          heavy: this.heavy,
          age: hitAge,
          shine,
          n: shine ? WB.heavyEvery : count,
        };
      }
      case 6: {
        return (this.katana ??= new KatanaLightClock()).frame(c, motion);
      }
    }
  }
}

// 颜色仅覆盖已有刃口。溢势从尖端向镡心回染，和由左至右的经验填充错开。
const OVER_REACH = [0, 0.095, 0.26, 0.52, 1] as const;
export const KATANA_TINT_TIME = 0.30;
export const KATANA_RELEASE_TIME = WB.iai.rushDuration + 0.4;
function focus(c: GameCore) {
  return Math.min(warriorIaiCap(c), c.warriorIaiStacks + Math.min(0.999, c.warriorIaiDist / warriorIaiStep(c)));
}
export function katanaTintReach(value: number) {
  return OVER_REACH[Math.max(0, Math.floor(value) - WB.iai.cap)] ?? 1;
}

/** 与 ResourceSampler 一起在换波、换人和重新开局时重建。只积累模拟时间。 */
class KatanaLightClock {
  private phase = 0.48;
  private ready = false;
  private readyAt = -Infinity;
  private overAt = -Infinity;
  private from = 0;
  private to = 0;
  private cutAt = -Infinity;
  private released = 0;

  private coverage(time: number) {
    return this.from + (this.to - this.from) * smooth((time - this.overAt) / KATANA_TINT_TIME);
  }

  capture(c: GameCore, previous: number) {
    const value = focus(c), first = !Number.isFinite(previous);
    const ready = value >= WB.iai.cap, target = katanaTintReach(value);
    if (!first) {
      const period = 1.4 + 1.3 * (1 - clamp(value / WB.iai.cap));
      this.phase = frac(this.phase + (c.time - previous) / period);
    }
    // 续玩直接显示原有层数，不伪造一次刚刚就绪的扫光。
    if (!ready) this.readyAt = -Infinity;
    else if (!first && !this.ready) this.readyAt = c.katanaIaiOverchargeAt;
    this.ready = ready;
    if (target !== this.to) {
      const animate = !first && target > this.to && c.katanaIaiOverchargeAt >= previous;
      this.from = animate ? this.coverage(c.time) : target;
      this.to = target;
      this.overAt = animate ? c.time : -Infinity;
    }
    const rush = c.warriorIaiRush;
    if (rush && !rush.flash && rush.record.t > this.cutAt) {
      this.cutAt = rush.record.t;
      this.released = rush.record.stacks;
    }
  }

  frame(c: GameCore, motion: Motion): Iai {
    const iai = focus(c), cutAge = c.time - this.cutAt;
    return {
      ...motion, k: 6, iai,
      style: isShadowPrimary(c.player.picks) ? "mist" : "edge",
      phase: motion.fx ? this.phase : 0.43,
      readyAge: motion.fx ? c.time - this.readyAt : Infinity,
      overAge: motion.fx ? c.time - this.overAt : Infinity,
      coverage: motion.fx ? this.coverage(c.time) : katanaTintReach(iai),
      release: cutAge >= 0 && cutAge < KATANA_RELEASE_TIME,
      cutAge, released: this.released,
    };
  }
}
