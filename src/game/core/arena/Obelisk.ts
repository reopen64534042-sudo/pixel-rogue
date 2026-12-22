import { ARENA_OBJECTS, type ArenaIndicator } from "../../data/arenaObjects";
import { isBossWave } from "../../data/boss";
import { WORLD, clamp, hash01 } from "../../data/constants";
import type { ArenaObject, ArenaPlugin } from "../ArenaObjectSystem";
import { applyArenaControl } from "../CombatSystem";
import type { GameCore } from "../GameCore";
import type { Point } from "../types";

const SPEC = ARENA_OBJECTS.obelisk;

/** 在玩家身边找能容纳完整光环的位置。优先避开已有危险地面与人群，不推进战斗随机序列。 */
function place(core: GameCore): Point {
  const p = core.player;
  const margin = SPEC.radius + 24;
  const start = hash01(core.waveN, SPEC.radius) * Math.PI * 2;
  let best = { x: clamp(p.x, margin, WORLD.w - margin), y: clamp(p.y, margin, WORLD.h - margin) };
  let bestScore = -Infinity;
  for (let i = 0; i < 12; i++) {
    const angle = start + i * Math.PI / 6;
    const x = Math.round(p.x + Math.cos(angle) * SPEC.spawnDistance);
    const y = Math.round(p.y + Math.sin(angle) * SPEC.spawnDistance);
    if (x < margin || y < margin || x > WORLD.w - margin || y > WORLD.h - margin) continue;
    let score = 0;
    for (const h of core.hazards) if (Math.hypot(h.x - x, h.y - y) < h.r + SPEC.radius) score -= 100;
    for (const z of core.webZones) if (Math.hypot(z.x - x, z.y - y) < z.R + SPEC.radius) score -= 20;
    for (const e of core.enemies) {
      if (!e.dead && Math.hypot(e.x - x, e.y - y) < e.r + SPEC.radius) score -= e.boss ? 50 : 1;
    }
    if (score > bestScore) {
      best = { x, y };
      bestScore = score;
      if (score === 0) break;
    }
  }
  return best;
}

function announce(core: GameCore, at: Point, text: string, color: string): void {
  const label = core.addText(at.x, at.y - 28, text, color);
  label.arenaNotice = true;
  label.life = 1.25;
  label.vy = -12;
}

class Obelisk implements ArenaObject {
  readonly kind = "obelisk";
  readonly radius = SPEC.radius;
  activatedAt: number | null = null;
  inside = false;
  private charge = 0;

  constructor(readonly x: number, readonly y: number) {}

  get progress(): number { return this.charge / SPEC.holdSeconds; }

  get indicator(): ArenaIndicator | null {
    if (this.activatedAt !== null) return null;
    return this.charge > 0 ? "gold" : "cyan";
  }

  update(core: GameCore, dt: number, inside: boolean): boolean {
    if (this.activatedAt !== null) return core.time - this.activatedAt < SPEC.pulseLife;
    this.inside = inside;
    if (!inside) this.charge = Math.max(0, this.charge - dt * SPEC.decayPerSecond);
    return true;
  }

  onPlayerOverlap(core: GameCore, dt: number): void {
    if (this.activatedAt !== null) return;
    this.charge += dt;
    if (this.charge + 1e-8 < SPEC.holdSeconds) return;
    this.charge = SPEC.holdSeconds;
    this.activatedAt = core.time;
    applyArenaControl(core, this, SPEC.pulse);
    // 与普通成长徽记共用拾取、满额补偿及波末回收，不占用怪物掉落名额。
    core.boxes.push({ x: this.x, y: this.y, kind: "token", source: "obelisk" });
    announce(core, this, "星渊脉冲", "#ffd24a");
    core.audio.beep(460, 0.22, "triangle", 0.06, 520);
  }
}

export const obeliskPlugin: ArenaPlugin = {
  node: SPEC.node,
  spawn(core) {
    if (isBossWave(core.waveN)) {
      const boss = core.bossState?.enemy;
      if (!boss || boss.dead || boss.hp > boss.maxhp / 2) return null;
    } else if (core.spawnedThisWave * 2 < core.quota) return null;
    const { x, y } = place(core);
    if (core.waveN === 1) announce(core, { x, y: y - SPEC.radius / 2 },
      `方尖碑 · 圈内累计 ${SPEC.holdSeconds} 秒`, "#57e6ff");
    core.audio.beep(740, 0.13, "sine", 0.035, 170);
    return [new Obelisk(x, y)];
  },
};
