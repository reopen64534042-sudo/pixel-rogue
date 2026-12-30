import type Phaser from "phaser";
import type { GameCore } from "../../core/GameCore";
import type { KatanaCounter } from "../../core/KatanaCounter";
import { hasCounter } from "../../data/katanaRework";
import type { PixelPainter } from "../PixelPainter";
import { CounterAtlas } from "./CounterAtlas";

const side = (angle: number) => Math.cos(angle) < -0.01 ? -1 : 1;

/** 仅记录动作衔接所需的足迹与朝向。固定步取样，停顿与暂停不重复记帧。 */
export class CounterCharacter {
  readonly atlas = new CounterAtlas();
  private owner?: KatanaCounter;
  private seen = -1;
  private x = 0;
  private y = 0;
  private distance = 0;
  private moving = false;
  private face = 1;
  private reverse = 0;
  private turn = 0;
  private spiritFace = 1;
  private dashAt = -Infinity;
  private iaiAt = -Infinity;
  private braceAt = -Infinity;
  private readonly ghosts: { x: number; y: number; at: number; face: number; pose: number }[] = [];

  get ready() { return !!this.owner && this.atlas.ready; }

  capture(scene: Phaser.Scene, c: GameCore) {
    if (!hasCounter(c)) { this.owner = undefined; return; }
    const p = c.player, k = c.counter, n = c.combatStep;
    if (this.owner !== k) {
      this.owner = k;
      this.x = p.x; this.y = p.y;
      this.face = this.spiritFace = p.dx < 0 ? -1 : 1;
      this.turn = this.reverse = this.distance = 0;
      this.seen = -1;
      this.dashAt = this.iaiAt = this.braceAt = -Infinity;
      this.ghosts.length = 0;
    }
    if (this.seen === n) return;
    this.atlas.warm(scene, k.rank);
    this.seen = n;
    const d = Math.hypot(p.x-this.x, p.y-this.y);
    this.moving = d > 0.02;
    this.distance = this.moving ? (this.distance + d) % 34 : 0;
    if (Math.abs(p.dx) > .01) this.face = Math.sign(p.dx);
    this.x = p.x; this.y = p.y;
    if (this.face !== this.spiritFace) this.reverse++;
    else this.reverse = 0;
    if (!this.turn && this.reverse >= 12) this.turn = 14;
    if (this.turn && --this.turn === 7) this.spiritFace = this.face;
    if (!k.guarding && !k.pounces.armed) this.braceAt = -Infinity;
    else if (!Number.isFinite(this.braceAt)) this.braceAt = n;
    if (c.inIaiStep && n-this.iaiAt >= 10) this.iaiAt = n;
    if (p.dashT > 0 || k.inStep(c)) {
      if (n-this.dashAt >= 10) this.dashAt = n;
      const pose = n-this.dashAt;
      if (pose === 0 || pose === 3 || pose === 6)
        this.ghosts.push({ x: p.x, y: p.y+5, at: n, pose, face: this.face });
    }
    while (this.ghosts.length && n-this.ghosts[0].at > 12) this.ghosts.shift();
  }

  body(c: GameCore, p: PixelPainter, x: number, y: number) {
    if (!this.ready) return false;
    const k = c.counter, n = c.combatStep, last = k.last;
    const parry = n - (last?.at ?? -Infinity), hit = n - (k.hurt?.at ?? -Infinity);
    const swing = k.slash, age = n - (swing?.at ?? -Infinity);
    const reply = k.cuts.at(-1);
    const answer = reply?.kind === "guard" ? n-reply.at : Infinity;
    const pose = (name: string, step: number, facing = this.face) =>
      this.atlas.paint(p, name, step, x, y+5, facing, k.pounces.threat && parry > 10 ? .78 : 1);
    if (c.inIaiStep || (n-this.iaiAt < 17 && parry > n-this.iaiAt && age > n-this.iaiAt && !this.moving))
      return pose("iai", Math.min(17,n-this.iaiAt));
    if (c.player.dashT > 0 || k.inStep(c)) return pose("dash", Math.min(9,n-this.dashAt));
    if (last && parry < 12) {
      const start = [0,29,50,75][last.chain];
      return pose("braceChain",start+parry,side(last.angle));
    }
    if (reply && (answer < 12 || (!this.moving && answer < 40 && answer < age && answer < hit)))
      return pose("reply", answer, side(reply.angle));
    if (k.guarding || k.pounces.armed)
      return k.hurt?.block && hit < 12 ? pose("block",hit,k.hurt.side) : pose("brace",Math.min(11,n-this.braceAt));
    if (swing && age < 46 && (hit >= age || age-hit < [11,13,14][swing.index])) {
      return pose((this.moving ? "walkCut" : "cut")+swing.index, age, age < 10 ? side(swing.angle) : this.face);
    }
    if (k.hurt && !k.hurt.block && hit < (this.moving ? 17 : 23))
      return pose(this.moving ? "painRun" : k.hurt.side === this.face ? "hurt" : "back",hit);
    if (last && parry < 26 && !this.moving) return pose("parry",parry,side(last.angle));
    return this.moving ? pose("run",Math.floor(this.distance*30/34)) : pose("idle",Math.floor(n/6)%42);
  }

  behind(c: GameCore, p: PixelPainter) {
    if (!this.ready) return;
    const k = c.counter, n = c.combatStep, x = c.player.x, y = c.player.y+5;
    for (const g of this.ghosts) {
      const age = n-g.at;
      if (age) this.atlas.paint(p,"dash",g.pose,g.x,g.y,g.face,.55*(1-age/13));
    }
    const reply = k.cuts.at(-1);
    if (reply?.kind === "guard" && n-reply.at < 11)
      this.atlas.paint(p,"replyFx",n-reply.at,x,y,side(reply.angle));
    const last = k.last, path = k.paths.at(-1);
    const fade = k.pounces.threat ? .34 : 1;
    // 连振只替换化身的当前姿势。旧刀路与伤害事件保留各自的时钟。
    let transition = k.changedAt;
    if (last && last.at <= transition && k.previous < k.rank) {
      const follow = path && path.at >= last.at ? path : undefined;
      const returnAt = follow ? follow.hitAt + [6,37,45,165][follow.rank] : last.at + 57;
      transition = Math.max(transition, returnAt);
    }
    const changing = n-transition;
    const gaining = k.previous < k.rank;
    const recent = !last || last.at <= k.changedAt;
    if (recent && changing >= 0 && changing < (gaining ? 64 : 47)) {
      this.atlas.paint(p,gaining ? "up"+k.rank : "down"+k.previous, changing,x,y,this.spiritFace,fade);
      return;
    }
    if (last && last.rank && (!recent || changing < 0)) {
      if (path && path.at >= last.at) {
        const r = path.rank, impact = n-path.hitAt;
        const f = impact+[0,47,61,137][r];
        const hidden = [0,78,101,297][r], end = [0,94,133,329][r];
        const comeback = f > hidden;
        if (f <= end && (r > 1 || f >= 63) && f >= 29) {
          if (gaining && recent && comeback) return;
          const name = r === 1 ? "return" : r === 2 ? "torrent" : "sky";
          this.atlas.paint(p,name,f-(r === 1 ? 63 : 29),comeback ? x : path.x,comeback ? y : path.y+5,
            comeback ? this.face : side(path.angle),fade);
          return;
        }
      }
      const age = n-last.at;
      if (age < 64) {
        this.atlas.paint(p,"spirit"+last.rank+last.chain,age,last.x,last.y+5,side(last.angle),fade);
        return;
      }
    }
    const rank = recent && changing < 0 ? k.previous : k.rank;
    if (!rank) return;
    const step = Math.floor(n/6)%42, shutter = this.turn ? 1-Math.abs(this.turn-7)/7 : 0;
    if (rank === 3) this.atlas.paint(p,"sun",step,x,y,this.spiritFace,fade,0,1,shutter);
    this.atlas.paint(p,"rest"+rank,step,x,y,this.spiritFace,fade*[0,.72,.80,.78][rank],0,1,shutter);
  }
}
