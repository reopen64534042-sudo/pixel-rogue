import { ELITE_SUMMON, ordinaryEnemyPool, rollOrdinaryEnemy } from "../data/enemies";
import { waveBatchPlan, type BatchPlan } from "../data/waveBatches";
import type { GameCore } from "./GameCore";
import type { Enemy } from "./types";

const RECENT_SECONDS = 3;
const FAST_CLEAR_CAP = 20;
// 危险组合仍在场时，争取每两次双出只混入一只对应的威胁。
const THREAT_SPACING = 4;

type SpawnQuotaEnemy = (core: GameCore, type: string, elite: boolean) => Enemy;

/** 只预排本批物种。位置、词缀、难度属性和掉落仍在真实生成或死亡时决定。 */
function drawRoster(core: GameCore, batch: BatchPlan, first: boolean): string[] {
  const guarantee = core.themeGuarantee;
  if (!batch.roster) {
    const pool = ordinaryEnemyPool(core.waveN);
    return Array.from({ length: batch.size - Number(!!batch.elite) }, (_, i) =>
      i === 0 && guarantee ? guarantee : rollOrdinaryEnemy(core.waveN, pool));
  }

  const queue: string[] = [];
  for (const [type, count] of Object.entries(batch.roster)) {
    for (let i = 0; i < count; i++) queue.push(type);
  }
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }

  // 从既有名额中取出教学位，避免首只保底或成对出场额外加怪。
  const place = (type: string, ...positions: number[]) => {
    for (let i = 0; i < positions.length; i++) {
      const index = queue.indexOf(type);
      if (index < 0) throw new Error(`W${core.waveN} missing ${type} in batch roster`);
      queue.splice(index, 1);
    }
    for (const at of positions) queue.splice(at, 0, type);
  };
  if (core.waveN === 4 && first) place("shooter", 2, 7);
  if (core.waveN === 11 && batch.roster.spinner) {
    // 若上一批仍有多只角兽，先上两轮普通怪，两只蜘蛛始终一起入场。
    const delay = !first && core.enemies.filter(e => !e.dead && e.type === "charger").length >= 2 ? 4 : 0;
    const half = batch.size / 2;
    place("spinner", delay, delay + 1, half, half + 1);
  }
  if (core.waveN === 19 && first) place("tether", 0, 1);
  if (guarantee && queue[0] !== guarantee) place(guarantee, 0);
  return queue;
}

/** 当场面仍有封路威胁时优先选同批其他名额，不丢弃已抽到的怪。 */
function deferThreat(type: string, counts: Record<string, number>, fires: number, eliteAlive: boolean): boolean {
  switch (type) {
    case "charger": return counts.spinner > 0 || counts.bomber >= 2;
    case "bomber": return counts.spinner > 0 || counts.charger >= 2 || eliteAlive;
    case "spinner": return counts.charger >= 2 || counts.bomber >= 2 || counts.shooter_elite > 0;
    case "lobber":
    case "tether": return fires >= 2 || counts.shooter_elite > 0;
    default: return false;
  }
}

/** 一波一个实例。除了配额怪的身份与最近击杀，只保留当前批的待出队列。 */
export class WaveBatches {
  private readonly plan: readonly BatchPlan[];
  private index = -1;
  private ordinary: string[] = [];
  private elite?: string;
  private deferred = 0;
  private lastSpawn = 0;
  private readonly quotaEnemies = new WeakSet<Enemy>();
  private readonly kills: number[] = [];

  constructor(wave: number) {
    this.plan = waveBatchPlan(wave);
  }

  recordKill(enemy: Enemy, time: number): void {
    if (!this.quotaEnemies.delete(enemy)) return;
    this.kills.push(time);
    if (this.kills.length > FAST_CLEAR_CAP) this.kills.shift();
  }

  private canAdvance(core: GameCore): boolean {
    const floor = Math.floor(this.plan[this.index].size / 3);
    while (this.kills.length && this.kills[0] < core.time - RECENT_SECONDS - 1e-8) this.kills.shift();
    const limit = Math.max(floor, this.kills.length);
    let alive = 0, summoned = 0, summoners = 0;
    for (const e of core.enemies) {
      if (e.dead) continue;
      if (++alive > Math.max(limit, floor + ELITE_SUMMON.count)) return false;
      if (e.elite && e.affix === "summon") summoners++;
      else if (e.type === "bat" && e.noDrop && !this.quotaEnemies.has(e)) summoned++;
    }
    if (alive <= limit) return true;
    // 若只剩一只持续召唤的精英和它的蝙蝠，等过一个召唤周期后最多容纳新的一对。
    return core.time - this.lastSpawn >= ELITE_SUMMON.interval && summoners === 1 && summoned + 1 === alive;
  }

  /** 每次至多消耗一个原有投放时点。批尾、精英和被延后的危险组合都不会跨批补双只。 */
  deploy(core: GameCore, spawn: SpawnQuotaEnemy): boolean {
    if (!this.elite && !this.ordinary.length) {
      if (this.index >= 0 && !this.canAdvance(core)) return false;
      const next = this.plan[++this.index];
      this.ordinary = drawRoster(core, next, this.index === 0);
      this.elite = next.elite;
      this.deferred = 0;
    }
    const batch = this.plan[this.index];
    const counts: Record<string, number> = {};
    let eliteAlive = false;
    for (const e of core.enemies) {
      if (e.dead) continue;
      if (e.elite) eliteAlive = true;
      counts[e.type] = (counts[e.type] ?? 0) + 1;
    }
    const fires = core.hazards.filter(h => h.kind === "fire" && h.t > 0).length;
    const issued = batch.size - this.ordinary.length - Number(!!this.elite);
    const waitElite = eliteAlive || (this.elite === "shooter_elite" && (fires > 0 || counts.tether > 0)) ||
      (core.waveN === 4 && counts.shooter > 0) || (core.waveN === 8 && counts.bomber > 0);
    if (this.elite && (!waitElite || issued >= batch.size / 2)) {
      this.quotaEnemies.add(spawn(core, this.elite, true));
      this.elite = undefined;
      this.lastSpawn = core.time;
      return true;
    }

    const slots = Math.min(core.waveN >= 5 ? 2 : 1, core.quota - core.spawnedThisWave);
    let sent = 0;
    let pairedWith: string | undefined;
    while (sent < slots && this.ordinary.length) {
      const index = this.pick(core, counts, fires, eliteAlive, pairedWith);
      if (index < 0) break;
      const [type] = this.ordinary.splice(index, 1);
      this.quotaEnemies.add(spawn(core, type, false));
      core.themeGuarantee = null;
      counts[type] = (counts[type] ?? 0) + 1;
      pairedWith = type;
      sent++;
    }
    if (sent) this.lastSpawn = core.time;
    return sent > 0;
  }

  private pick(core: GameCore, counts: Record<string, number>, fires: number, eliteAlive: boolean, pairedWith?: string): number {
    if (core.themeGuarantee) return 0;
    const batch = this.plan[this.index];
    const issued = batch.size - Number(!!batch.elite) - this.ordinary.length;
    if (core.waveN === 11 && batch.roster?.spinner) return 0;
    if (core.waveN === 19 && this.index === 0 && issued < 2) return 0;

    const allowed = (type: string) => !(core.waveN < 10 && type === "drummer" && counts.drummer >= 2);
    const head = this.ordinary.findIndex(allowed);
    if (head < 0) return -1;
    const risky = (type: string) => deferThreat(type, counts, fires, eliteAlive)
      || (pairedWith === "charger" && (type === "bomber" || type === "spinner"))
      || (pairedWith === "bomber" && (type === "charger" || type === "spinner"))
      || (pairedWith === "spinner" && (type === "charger" || type === "bomber"));
    const melee = () => this.ordinary.findIndex(type => type === "slime" || type === "bat" || type === "brute");
    // 批首先给横移空间。若继续延后会让威胁挤在批尾，就提前穿插一只。
    if (issued < 2 && (counts.spinner > 0 || eliteAlive || fires >= 2)) {
      const front = melee();
      if (front >= 0) return front;
    }
    if (!pairedWith && issued >= 2 && this.ordinary.filter(risky).length * THREAT_SPACING > this.ordinary.length) {
      this.deferred = 0;
      return this.ordinary.findIndex(risky);
    }
    if (risky(this.ordinary[head]) && (pairedWith || this.deferred < THREAT_SPACING)) {
      let safe = melee();
      if (safe < 0) safe = this.ordinary.findIndex(type => allowed(type) && !risky(type));
      if (safe >= 0) {
        this.deferred++;
        return safe;
      }
      if (pairedWith) return -1;
    }
    this.deferred = 0;
    return head;
  }
}
