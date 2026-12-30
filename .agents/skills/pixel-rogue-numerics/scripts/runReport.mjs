function weaponProgress(c, m, weapon) {
  if (weapon === 'greatsword') return null
  if (weapon === 'katana') return { ...m.katanaProgress(c.katanaXp), totalXp: c.katanaXp }
  const prefix = weapon === 'charged' ? 'special' : weapon === 'staff' ? 'mageStaff' : weapon
  const state = ['domain', 'missile'].includes(weapon) ? c[weapon] : null
  const level = state ? state.level : c[prefix + 'Level']
  return { level, xp: state ? state.xp : c[prefix + 'Xp'], need: m.bars[level - 1] ?? null }
}

export function snapshot(c, m, weapon) {
  const p = c.player
  const attrs = {}
  for (const { stat, value } of c.attributePicks) attrs[stat] = (attrs[stat] ?? 0) + value
  const upgrades = { charged: c.specialUpgrades, laser: c.laserUpgrades, missile: c.missile.upgrades,
    staff: c.mageUpgrades, domain: c.domain.upgrades }[weapon]
  return { hp: p.hp, maxHp: p.maxhp, level: p.lvl, xp: p.xp, need: p.xpNext,
    weapon: weaponProgress(c, m, weapon), upgrades: [...(upgrades ?? [])],
    ...(weapon === 'staff' && { elements: [...c.mageElements], main: c.mageMainElement }),
    attack: p.damage, rate: p.fireRate, range: p.attackRange, talents: { ...p.upCounts }, attrs,
    attributeCount: c.attributePicks.length, emblems: c.growth.emblems, blessings: c.attrQualityBoosts,
    pending: { talent: c.pendingLevels, debt: c.growth.talentDebt, attribute: c.attrPicks,
      points: c.attributePoints, box: c.boxPicks, element: c.mageElementPickPending, queue: [...c.mageElementPickQueue] } }
}

const elapsed = (now, from) => ({ player: now.player - from.player, enemy: now.enemy - from.enemy })

// 保留敌人原引用，避免死亡或结算清空列表后丢掉最后一击。窗口损血按步首状态归类。
function encounter(c, m, e, row, now, log) {
  const role = e.boss ? 'boss' : e.bossSummon ? 'summon' : 'elite'
  const record = { type: e.type, appeared: now, maxHp: e.maxhp, hp: e.maxhp, loss: 0, zero: null, ttk: null, dead: false }
  if (role === 'boss') row.boss = { ...record, phases: [], windows: {} }
  else if (role === 'elite') row.elites.push(record)
  else row.summons.push(record)
  const data = role === 'boss' ? row.boss : record
  let active = [], last = now
  return at => {
    const hp = Math.max(0, e.hp)
    const loss = Math.max(0, data.hp - hp)
    data.loss += loss
    data.hp = hp
    data.dead = !!e.dead
    for (const key of active) {
      const window = data.windows[key]
      window.player += at.player - last.player
      window.enemy += at.enemy - last.enemy
      window.loss += loss
    }
    if (hp <= 0 && !data.zero) {
      data.zero = at
      data.ttk = elapsed(at, now)
      if (role === 'elite') data.staggerBeforeZero = !!data.windows?.stagger
      log('zero', { role, type: e.type })
    }
    const next = []
    if (hp > 0 && !e.dead) {
      if (m.isStaggered(c, e)) next.push('stagger')
      const boss = c.bossState
      if (role === 'boss' && boss?.enemy === e) {
        if (data.phases.at(-1)?.phase !== boss.phase) data.phases.push({ phase: boss.phase, at, hp })
        if (boss.openingT > 0) next.push('opening')
        if (boss.action === 'stagger') next.push('chargeRecovery')
        if (['intro','transition','windup','dash'].includes(boss.action)) next.push(boss.action)
        if (next.some(k => ['stagger','opening','chargeRecovery'].includes(k))) next.push('vulnerableUnion')
      }
    }
    for (const key of next) if (!active.includes(key)) {
      data.windows ??= {}
      const w = data.windows[key] ??= { count: 0, player: 0, enemy: 0, loss: 0, first: at }
      w.count++
      log('window', { role, type: e.type, key, hp })
    }
    active = next
    last = at
    return data.dead
  }
}

// 只在本局数组实例上转发 push，保留接收者、返回值、原对象及调用顺序。
// push 后立即观察，覆盖同一步内被拾取或清算的生成物。保留步末扫描作为补充。
function watchDrops(c, drops, seen) {
  const groups = ['gems', 'potions', 'boxes']
  function record(group, item) {
    if (seen.has(item)) return
    seen.add(item)
    drops[group === 'boxes' ? item.kind ?? 'chest' : group]++
    if (group === 'gems') drops.gemXp += item.v
  }
  const undo = groups.map(group => {
    const list = c[group], push = list.push
    const original = Object.getOwnPropertyDescriptor(list, 'push')
    function forward(...items) {
      const result = Reflect.apply(push, this, items)
      if (this === list) for (const item of items) record(group,item)
      return result
    }
    Object.defineProperty(list, 'push', { value: forward, writable: true, configurable: true })
    return () => {
      if (list.push !== forward || c[group] !== list) drops.incomplete = true
      if (list.push !== forward) return
      if (original) Object.defineProperty(list, 'push', original)
      else delete list.push
    }
  })
  return {
    scan() { for (const group of groups) for (const item of c[group]) record(group,item) },
    stop() { for (const restore of undo) restore() },
  }
}

export function observe(c, m, weapon, log) {
  const start = { player: c.time, enemy: c.enemyTime }
  const before = snapshot(c, m, weapon)
  const seen = new WeakSet(), tracking = new Map()
  const hpLoss = c.hpLoss.total, causes = { ...c.hpLoss.byCause }, kills = c.kills
  let playerLevel = before.level, weaponLevel = before.weapon?.level
  let priorHit = c.runRecentHits.at(-1)
  const drops = { gems: 0, gemXp: 0, potions: 0, token: 0, chest: 0, incomplete: false }
  const dropObserver = watchDrops(c, drops, seen)
  const bySkill = Object.create(null)
  const row = { wave: c.waveN, start, before, clear: null, collect: null, boss: null, elites: [], summons: [],
    levels: [], drops, bySkill, lifesteal: 0, preventionReset: 0, inputs: {}, choices: [] }
  function sample() {
    const at = elapsed({ player: c.time, enemy: c.enemyTime }, start)
    row.elapsed = at
    if (c.waveCleared) row.clear ??= at
    if (c.wavePhase === 'collect') row.collect ??= at
    for (const e of c.enemies) if ((e.elite || e.boss || e.bossSummon) && !seen.has(e)) {
      seen.add(e)
      tracking.set(e, encounter(c, m, e, row, at, log))
    }
    for (const [e, read] of tracking) if (read(at)) tracking.delete(e)
    dropObserver.scan()
    const progress = weaponProgress(c, m, weapon)
    while (playerLevel < c.player.lvl) row.levels.push({ track: 'player', level: ++playerLevel, at })
    while (progress && weaponLevel < progress.level) row.levels.push({ track: weapon, level: ++weaponLevel, at })
    const entry = c.lifestealWindow.at(-1)
    if (entry && entry.at === c.time && at.player > 0) row.lifesteal += entry.amount
    const hit = c.runRecentHits.at(-1)
    if (hit && hit !== priorHit) {
      const recent = c.runRecentHits
      for (let i = recent.length-1; i >= 0 && recent[i] !== priorHit; i--) {
        const { outcome, hpBefore, skillId, cause } = recent[i]
        const hits = bySkill[skillId ?? 'cause:' + cause] ??= { count: 0, hpLoss: 0 }
        hits.count++
        hits.hpLoss += outcome?.hpLoss ?? 0
        if (outcome?.preventedBy) row.preventionReset += outcome.hpAfter - (hpBefore - outcome.hpLoss)
        log('hit', { skillId, cause, hpLoss: outcome?.hpLoss })
      }
      priorHit = hit
    }
  }
  function finish() {
    dropObserver.stop()
    row.after = snapshot(c, m, weapon)
    row.kills = c.kills - kills
    row.hpLoss = c.hpLoss.total - hpLoss
    row.unattributedLoss = row.hpLoss - Object.values(bySkill).reduce((n,v) => n + v.hpLoss,0)
    row.byCause = Object.fromEntries(Object.entries(c.hpLoss.byCause).map(([key,n]) => [key,n - (causes[key] ?? 0)]))
    row.growthHp = row.after.maxHp - before.maxHp
    row.healingEstimate = row.after.hp - before.hp + row.hpLoss - row.growthHp - row.preventionReset
    row.drops.ordinary = c.boxDropsThisWave
    row.summonLoss = row.summons.reduce((n,e) => n+e.loss, 0)
    row.damage = c.waveDamage()
    row.effective = c.waveEffectiveDamage()
    row.effectiveTotal = row.effective && Object.values(row.effective).reduce((n,v) => n+v,0)
    row.report = c.waveResult ? { ...c.waveResult } : null
    row.grantedAttributes = c.attrGrantedThisWave
  }
  sample()
  return { row, sample, finish }
}
