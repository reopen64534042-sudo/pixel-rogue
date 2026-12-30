import { buttonLabel } from "../../../input/controls";
import type { InputDevice } from "../../../input/GamepadSource";
import type { GameCore } from "../../core/GameCore";
import type { Cut } from "../../core/CounterCut";
import { COUNTER } from "../../data/katanaCounter";
import type { PixelPainter } from "../PixelPainter";
import type { CounterAtlas } from "../characters/CounterAtlas";

const gold = "#ffcf69", ivory = "#fff6d2";
const facing = (a: number) => Math.cos(a) < -.01 ? -1 : 1;
const rotation = (a: number) => facing(a) === 1 ? a : a - Math.PI;

function stroke(p: PixelPainter, cut: Cut, age: number) {
  if (age < 0 || age >= 12) return;
  const { x,y,angle,reach } = cut;
  const dx = Math.cos(angle)*reach, dy = Math.sin(angle)*reach;
  const alpha = 1-age/12;
  p.beam(x,y-7,x+dx,y+dy-7,4,"#ad601d",alpha*.6);
  p.beam(x,y-8,x+dx,y+dy-8,2,ivory,alpha);
}

export function counterEffects(c: GameCore, p: PixelPainter, a: CounterAtlas) {
  const k = c.counter, n = c.combatStep, s = k.slash;
  if (s && n-s.at < [11,13,14][s.index] && !c.dashProtected && !k.guarding) {
    a.paint(p,"rays",16*s.index+n-s.at,c.player.x,c.player.y+5,facing(s.angle),1,rotation(s.angle));
  }
  const hurt = k.hurt;
  if (hurt && n-hurt.at < 4)
    p.glow(c.player.x+hurt.side*6,c.player.y-9,9,8,hurt.block ? 0xffdf96 : 0xff4422,.85-(n-hurt.at)*.18);
  for (const cut of k.cuts) {
    const age = n-cut.at, hit = n-cut.hitAt, x = cut.x, y = cut.y+5;
    const dir = facing(cut.angle), rot = rotation(cut.angle);
    if (cut.kind === "guard") {
      if (age < 11) a.paint(p,"replyFx",11+age,c.player.x,c.player.y+5,dir);
      continue;
    }
    if (cut.kind === "first") {
      if (age < 8) {
        const u = (age+1)/9, sx = x+dir*12, sy = y-15;
        p.glow(sx,sy,18,13,0xffb84a,.9*(1-u));
        for (let i=0;i<15;i++) {
          const angle = i*2.4, len = Math.sqrt(u)*(9+i%6*4);
          const dx = Math.cos(angle)*dir, dy = Math.sin(angle);
          p.beam(sx+dx*len*.6,sy+dy*len*.6,sx+dx*len,sy+dy*len+u*2,1,i%3 ? gold : ivory,1-u);
        }
      }
      if (!cut.rank || !a.paint(p,"edge"+cut.rank,age-(cut.rank === 1 ? 0 : 4),x,y,dir,1,rot))
        stroke(p,cut,hit);
      continue;
    }
    const scale = cut.reach / COUNTER.run;
    // 穿行结束留一道淡金细线，明确聚齐位置。刃和地面随真实路径截短。
    if (hit < 0) {
      const reach = cut.reach * Math.min(1,(age+1)/COUNTER.travel);
      p.beam(x,y,x+reach*Math.cos(cut.angle),y+reach*Math.sin(cut.angle),1,gold,.65);
    }
    if (cut.rank === 1) {
      a.paint(p,"verdict",hit,x,y,dir,1,rot,scale);
      if (hit >= 0 && hit < 16) {
        for (let i=0;i<40;i++) {
          const u = (i*17%40)/40, v = Math.sin(i*5.4)*Math.sqrt(hit+1)*2;
          const d = cut.reach*u, cos = Math.cos(cut.angle), sin = Math.sin(cut.angle);
          p.globalAlpha = (1-hit/16)*.6;
          p.fillStyle = i%3 ? "#ba925a" : ivory;
          p.fillRect(Math.round(x+d*cos-v*sin),Math.round(y+d*sin+v*cos),2,1);
        }
        p.globalAlpha = 1;
      }
    } else if (cut.rank === 2) {
      a.paint(p,"blade",hit+7,x,y,dir,1,rot,scale);
    } else if (cut.rank === 3) {
      a.paint(p,"fall",hit+42,x,y,dir,1,rot,scale);
    } else stroke(p,cut,hit);
  }
}

/** 黄光独立于己方技能透明度，绘制在所有刀光上方。 */
export function counterCues(c: GameCore, p: PixelPainter) {
  const k = c.counter;
  for (const e of c.enemies) {
    const wind = k.pounces.wind(c,e);
    if (wind === undefined || e.dead) continue;
    const x = Math.round(e.x);
    const y = Math.round(e.y - (e.burrowState === "surface" ? 1 : e.r + 7));
    if (!k.pounces.lit(e)) {
      if (wind > 0) p.beam(x-4,y,x+4,y,2,"#d58942",.65);
      continue;
    }
    const r = Math.max(6,Math.min(11,wind+6));
    p.glow(x,y+4,17,17,0xffb11d,.85);
    p.beam(x-r,y,x+r,y,3,"#783509",1);
    p.beam(x,y-r,x,y+r,3,"#783509",1);
    p.beam(x-r,y,x+r,y,2,"#ffdb39",1);
    p.beam(x,y-r,x,y+r,2,"#ffdb39",1);
    p.fillStyle = "#fffde1";
    p.fillRect(x-2,y-2,4,4);
  }
}

export function counterHud(c: GameCore, p: PixelPainter, x: number, y: number, device: InputDevice = "keyboard") {
  const k = c.counter, remaining = k.remaining(c);
  const face = ["白衣","残骨","半身","法相"][k.rank];
  const key = buttonLabel(device,c.keybinds,remaining ? "dash" : "guard");
  const label = remaining ? (k.canFollow(c) ? "见切" : "待充") :
    k.pounces.armed ? "接招" : k.replyReady(c) ? "松开反斩" : k.guarding ? "格挡" : "振刀";
  const hot = remaining || k.pounces.threat || k.replyReady(c);
  const old = p.font, align = p.textAlign, fill = p.fillStyle;
  p.fillStyle = "#17151c"; p.fillRect(x,y-22,134,21);
  p.fillStyle = hot ? gold : "#a87a32"; p.fillRect(x,y-22,2,21);
  p.font = '12px "Fusion Pixel 12px", monospace';
  p.textAlign = "left"; p.fillStyle = ivory;
  p.fillText(face+" "+k.points.toFixed(1),x+6,y-13);
  p.textAlign = "right"; p.fillStyle = hot ? gold : "#ede0c0";
  p.fillText(device === "touch" || k.replyReady(c) ? label : key+" "+label,x+129,y-13);
  p.fillStyle = "#544239"; p.fillRect(x+5,y-6,124,3);
  p.fillStyle = gold; p.fillRect(x+5,y-6,Math.round(124*k.tenths/200),3);
  p.fillStyle = ivory;
  for (const t of [2,8,20]) p.fillRect(x+4+Math.round(124*t/20),y-7,1,5);
  if (remaining) p.fillRect(x+5,y-22,Math.ceil(124*remaining/COUNTER.followSteps),1);
  p.font = old; p.textAlign = align; p.fillStyle = fill;
}
