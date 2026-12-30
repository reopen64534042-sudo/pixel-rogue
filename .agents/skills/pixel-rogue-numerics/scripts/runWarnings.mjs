// 与 PhaseLanding 使用同一批已锁定几何。depth 在危险区内为正，区外为负。
// eta 是依据当前预警剩余时间作出的估计，不预演 AI 或下一轮目标。
const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y)
const circle = (o, r) => q => r - distance(q, o)
const ring = (o, inner, outer) => q => {
  const d = distance(q, o)
  return Math.min(outer - d, d - inner)
}
function line(o, dx, dy, length, radius, rectangular = false) {
  return q => {
    const x = q.x - o.x, y = q.y - o.y
    const along = x*dx + y*dy, across = Math.abs(x*dy - y*dx)
    const end = Math.max(-along, along-length)
    return rectangular ? Math.min(radius-across, -end) : radius-Math.hypot(across, Math.max(0,end))
  }
}

function enemyWarnings(c, m, e, add) {
  const p = c.player, skills = m.MONSTER_SKILLS
  if (e.fuse > 0) add(e.fuse, circle(e, m.BOMBER_RADIUS + p.r))
  if (e.novaT > 0) add(e.novaT, circle(e, m.ELITE_NOVA.radius))
  const charging = e.chargeState === 'windup'
  if (charging || (e.chargeState === 'dash' && !e.chargeHit)) {
    const dx = e.chargeDx ?? 1, dy = e.chargeDy ?? 0
    const along = (p.x-e.x)*dx + (p.y-e.y)*dy
    const eta = (charging ? e.chargeT : 0) + Math.max(0, along-e.r-p.r) / m.CHARGER_CHARGE.speed
    add(eta, line(e, dx, dy, m.chargeLaneLength(e, c.time), e.r+p.r))
  }
  const a = e.action
  if (!a || a.t <= 0) return
  const w = a.phase === 'windup', s = skills[a.kind]
  if (w && ['stomp','collapse','lob'].includes(a.kind)) add(a.t, circle(a, s.radius))
  if (a.kind === 'sonic' && !a.hit) {
    const front = w ? 0 : s.radius * (1 - a.t/a.max)
    const eta = (w ? a.t : 0) + Math.max(0,distance(p,a)-front-p.r)*s.duration/s.radius
    if (distance(p,a)+p.r >= front) add(eta, circle(a, s.radius+p.r))
  }
  const dx = Math.cos(a.angle), dy = Math.sin(a.angle)
  if ((w && a.kind === 'gaze') || (a.kind === 'tether' && a.ticks < s.ticks))
    add(w ? a.t : a.tickT, line(a, dx, dy, s.length, s.width/2+p.r))
  if (a.kind === 'thrust' && !a.hit) {
    const length = Math.min(m.distanceToWall(e,dx,dy), s.distance * (w ? 1 : a.t/s.duration))
    add(w ? a.t : 0, line(e, dx, dy, length, s.width/2+p.r))
  }
}

function bossWarnings(c, m, add) {
  const b = c.bossState, cfg = m.BOSS
  if (!b || b.enemy.dead || b.action === 'transition') return
  for (const z of c.bossStrikes) if (z.t > 0) add(z.t, z.innerR ? ring(z,z.innerR,z.r) : circle(z,z.r))
  const w = b.action === 'windup', e = b.enemy
  const dx = Math.cos(b.angle), dy = Math.sin(b.angle)
  if (b.attack === 'charge' && (w || (b.action === 'dash' && !b.dashHit))) {
    const lane = m.bossChargeLane(b, c.player.r, w ? cfg.charge.duration : b.actionT)
    const along = (c.player.x-e.x)*dx + (c.player.y-e.y)*dy
    const eta = (w ? b.actionT : 0) + Math.max(0,along-e.r)/cfg.charge.speed
    add(eta, line(lane,dx,dy,lane.length,lane.width/2,true))
  }
  if (b.attack === 'breath' && (w || (b.action === 'cast' && b.castRepeats > 0))) {
    const half = cfg.breath.arc/2
    add(w ? b.actionT : b.castTickT, q => {
      const x = q.x-e.x, y = q.y-e.y
      return Math.min(cfg.breath.radius - Math.hypot(x,y),
        (x*dx+y*dy)*Math.sin(half) - Math.abs(x*dy-y*dx)*Math.cos(half))
    })
    if (w) for (const d of cfg.breath.groundDistances)
      add(b.actionT, circle(m.bossBreathGround(b,d), cfg.hazard.radius))
  }
  if (!w) return
  if (b.attack === 'stomp') add(b.actionT, circle(e,m.BOSS_STOMP_RADIUS))
  if (b.attack === 'nova') {
    const n = cfg.nova
    add(b.actionT, ring(e,n.innerRadius,n.radius))
    add(b.actionT+n.repeatDelay, ring(e,n.secondInnerRadius,n.secondRadius))
  }
  if (b.attack === 'chain') {
    add(b.actionT, line(e,dx,dy,cfg.chain.length,cfg.chain.width/2,true))
    for (const relay of c.enemies) if (m.bossChainRelay(b,relay)) add(b.actionT,circle(relay,cfg.chain.jumpRange))
  }
}

export function warnings(c, m, enemies) {
  const zones = []
  function add(eta, depth, weight = 1) {
    if (depth(c.player) >= -125) zones.push({ eta, depth, weight })
  }
  for (const e of enemies) if (!e.boss) enemyWarnings(c,m,e,add)
  bossWarnings(c,m,add)
  for (const h of c.hazards) if (h.t > 0) add(h.tickT, circle(h,h.r), h.kind === 'frost' ? 0.32 : 0.7)
  for (const w of c.webs.shots) if (w.burst === null && !w.source?.dead) {
    const x = w.sx + w.dx - w.x, y = w.sy + w.dy - w.y
    const length = Math.hypot(x,y)
    if (length > 0) add(0,line(w,x/length,y/length,length,c.player.r+m.WEB_SHOT.radius),0.25)
  }
  return zones
}
