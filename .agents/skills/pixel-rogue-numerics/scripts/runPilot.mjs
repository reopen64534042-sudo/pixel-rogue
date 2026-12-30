import { warnings } from './runWarnings.mjs'

// 约 133ms 一次反应。basic 只评估下一次移动，弹道用当前速度外推。
export const reaction = 8
const directions = [[0,0],[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]]
const distance = (p, e) => Math.hypot(p.x - e.x, p.y - e.y)
function nearest(p, items) {
  let best, min = Infinity
  for (const item of items) {
    const d = distance(p, item)
    if (d < min) { min = d; best = item }
  }
  return best
}

export function basic(c, m, inputs, log) {
  if (c.wavePhase !== 'fight' || c.waveCleared) return c.setMoveAxis(0, 0)
  const p = c.player, boss = c.bossState
  const melee = c.prof === 'warrior'
  const enemies = c.enemies.filter(e => !e.dead && e.hp > 0)
  const target = nearest(p, enemies.filter(e => m.canTargetEnemy(c, e)))
  const potion = p.hp < p.maxhp * 0.85 && nearest(p, c.potions)
  const loot = nearest(p, c.boxes) ?? nearest(p, c.gems)
  const ideal = p.attackRange * (melee ? 0.79 : 0.68)
  const lane = boss?.attack === 'charge' && ['windup', 'dash'].includes(boss.action)
    ? m.bossChargeLane(boss, p.r) : null
  const windup = boss?.action === 'windup'
  const horizon = m.FIXED_STEP * reaction
  const threats = c.ebullets.filter(b => !b.reflected && distance(p,b) < 90)
  const nearby = enemies.filter(e => distance(p, e) < e.r + 70)
  function risk(q) {
    let cost = 0
    for (const e of nearby) {
      const gap = distance(q, e) - p.r - e.r
      cost += Math.max(0, (melee ? 3 : 21) - gap) * 2 + Math.max(0, 1 - gap) * 8
    }
    for (const b of threats) {
      const dx = b.x - p.x, dy = b.y - p.y
      const x = b.vx * horizon - q.x + p.x, y = b.vy * horizon - q.y + p.y
      const t = Math.max(0, Math.min(1, -(dx*x + dy*y) / (x*x + y*y || 1)))
      cost += 12 * Math.max(0, b.r + p.r + 3 - Math.hypot(dx+t*x, dy+t*y))
    }
    for (const h of c.hazards) cost += 5 * Math.max(0, h.r + p.r + 3 - distance(q, h))
    if (windup) {
      for (const t of boss.targets) cost += 3 * Math.max(0, 26 - distance(q, t))
      if (boss.attack === 'stomp') cost += 4 * Math.max(0, 62 - distance(q, boss.enemy))
    }
    if (lane && m.bossLineContains(lane, boss.angle, q, lane.length, lane.width + 6)) {
      const across = Math.abs((q.x-lane.x)*lane.dy - (q.y-lane.y)*lane.dx)
      cost += 100 + 6 * (lane.width / 2 + 3 - across)
    }
    return cost
  }
  let best = Infinity, axis
  for (const [x, y] of directions) {
    const stride = p.speed * horizon / (Math.hypot(x,y) || 1)
    const q = { x: p.x + x * stride, y: p.y + y * stride }
    const wall = Math.min(q.x, q.y, m.WORLD.w - q.x, m.WORLD.h - q.y)
    let score = risk(q) + Math.max(0, 42 - wall) * 0.8 + Math.max(0, p.r - wall) * 10
    if (target) {
      const d = distance(q, target)
      score += Math.abs(d - ideal) * (melee ? 2 : 0.72)
      score += 0.44 * ((q.x-p.x)*(target.y-p.y) - (q.y-p.y)*(target.x-p.x)) / (d || 1)
    }
    if (potion && distance(p,potion) < 140) score += distance(q,potion) * (p.hp < p.maxhp/2 ? 2.6 : 0.8)
    else if (loot && distance(p,loot) < 85) score += 0.38 * distance(q, loot)
    if (score < best) { best = score; axis = [x,y] }
  }
  c.setMoveAxis(...axis)
  let action
  const d = target ? distance(p,target) : Infinity
  if (axis.some(Boolean) && risk(p) >= 45 && m.canDash(c)) action = 'dash'
  else if (d < 110 && c.ultimate.slotState('primary').ready) action = 'ultimate'
  else if (d < 110 && c.ultimate.slotState('secondary').ready) action = 'secondaryUltimate'
  else if (d < 85 && m.canUseSkill(c)) action = 'skill'
  if (action) {
    c.combatInput.press(c, action)
    inputs[action] = (inputs[action] ?? 0) + 1
    log('press', { action, axis, distance: target ? d : null })
  }
}

// 对当前一个反应周期求相对运动最近距离，不假定后续敌弹会生成或改变方向。
function projectileRisk(p, q, bullets, seconds) {
  let risk = 0
  for (const b of bullets) {
    const dx = b.x-p.x, dy = b.y-p.y
    const x = b.vx*seconds + p.x-q.x, y = b.vy*seconds + p.y-q.y
    const t = Math.max(0,Math.min(1,-(dx*x+dy*y)/(x*x+y*y || 1)))
    const gap = Math.hypot(dx+t*x,dy+t*y) - b.r-p.r
    risk += 12 * Math.max(0,3-gap)
  }
  return risk
}

function dashDistance(c,m) {
  const factor = c.prof === 'warrior' && c.warriorStyle === 'greatsword' ? m.WARRIOR_BALANCE.greatswordDashMul
    : c.prof === 'mage' && c.mageWeapon === 'arcane' ? m.MAGE_BALANCE.dashDistMul : 1
  return m.DASH_SPEED * c.player.dashDistMul * factor * 0.16
}

export function evade(c, m, inputs, log) {
  if (c.wavePhase !== 'fight' || c.waveCleared) return c.setMoveAxis(0, 0)
  const p = c.player, melee = c.prof === 'warrior'
  const enemies = c.enemies.filter(e => !e.dead && e.hp > 0)
  const target = nearest(p,enemies.filter(e => m.canTargetEnemy(c,e)))
  const d = target ? distance(p,target) : Infinity
  const zones = warnings(c,m,enemies)
  const nearby = enemies.filter(e => distance(p,e) < 160+e.r)
  const bullets = c.ebullets.filter(b => !b.reflected && distance(p,b) < 115)
  const potion = p.hp < p.maxhp*0.85 && nearest(p,c.potions)
  const loot = nearest(p,c.boxes) ?? nearest(p,c.gems)
  const seconds = reaction * m.FIXED_STEP, speed = m.playerMoveSpeed(c)
  const ideal = p.attackRange * (melee ? 0.84 : 0.81)
  function position(q) {
    const wall = Math.min(q.x,q.y,m.WORLD.w-q.x,m.WORLD.h-q.y)-24
    let cost = Math.max(0,50-wall) * 0.6 + Math.max(0,-wall)*30
    for (const e of nearby) {
      const gap = distance(q,e)-p.r-e.r
      cost += Math.max(0,(melee ? 5 : 28)-gap)*1.6 + Math.max(0,2-gap)*10
    }
    if (target) {
      const radius = distance(q,target)
      cost += Math.abs(radius-ideal) * (melee ? 1.9 : 0.93)
      cost += 0.45 * ((q.x-p.x)*(target.y-p.y) - (q.y-p.y)*(target.x-p.x)) / (d || 1)
    }
    if (potion && distance(p,potion)<145) cost += distance(q,potion)*(p.hp < p.maxhp/2 ? 2.4 : 0.72)
    else if (loot && distance(p,loot)<90) cost += distance(q,loot)*0.36
    return cost
  }
  // 负深度是安全余量。离开后仍保留约一步的余量，避免反复走回锁定范围。
  // 第二采样点可提前识别死角，但抵达安全区后允许停步，不强求继续直走。
  function forecast(axis, dash) {
    const [x,y] = axis
    const stride = (dash ? dashDistance(c,m) : speed*seconds)/(Math.hypot(x,y) || 1)
    const q = { x: p.x+x*stride, y: p.y+y*stride }
    const far = dash ? q : { x: p.x+2*x*stride, y: p.y+2*y*stride }
    const bullet = dash ? 0 : projectileRisk(p,q,bullets,seconds)
    let risk = bullet, urgent = false
    for (const z of zones) {
      const gap = z.depth(q), later = z.depth(far)
      const margin = 6
      const depth = Math.max(0,gap+margin)
      const weight = z.weight * (z.eta < 0.35 ? 18 : z.eta < 0.95 ? 10 : 4)
      risk += weight * (depth + 0.45*Math.min(depth,Math.max(0,later+margin)))
      if (z.weight >= 0.7 && z.eta <= seconds*1.6 && gap > -2 && z.depth(p) > -3) urgent = true
    }
    const cost = position(q) + 0.3 * position(far)
    return { axis, risk, urgent, bullet, cost: cost+risk }
  }
  const walk = directions.map(a => forecast(a,false)).sort((a,b) => a.cost-b.cost)[0]
  const trapped = nearby.some(e => distance(p,e) < p.r+e.r+1) && p.hurtCd <= 0
  let action, axis = walk.axis
  if ((walk.urgent || walk.bullet >= 36 || trapped) && m.canDash(c)) {
    const dash = directions.slice(1).map(a => forecast(a,true)).sort((a,b) => a.cost-b.cost)[0]
    if (dash.risk < walk.risk || trapped && dash.risk === 0) {
      action = 'dash'
      axis = dash.axis
    }
  }
  const danger = zones.some(z => z.depth(p) > -12 && z.eta < 0.8)
  if (!action && !danger && !c.dashProtected) {
    if (d < 110 && c.ultimate.slotState('primary').ready) action = 'ultimate'
    else if (d < 110 && c.ultimate.slotState('secondary').ready) action = 'secondaryUltimate'
    else if (d < 85 && m.canUseSkill(c)) action = 'skill'
  }
  c.setMoveAxis(...axis)
  if (action) {
    c.combatInput.press(c, action)
    inputs[action] = (inputs[action] ?? 0) + 1
    log('press', { action, axis, distance: target ? d : null })
  }
}
