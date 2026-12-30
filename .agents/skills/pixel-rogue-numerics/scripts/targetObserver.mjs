import { requireThat } from './runtime.mjs'

const totals = () => ({ contacts: 0, blocked: 0, guarded: 0, hits: 0, lethalHits: 0, criticalHits: 0,
  records: 0, settled: 0, effective: 0, overflow: 0, lifesteal: 0 })

// 同一命中可能有多个分量。仅 recordDamage 记账，hurtEnemy 提供上下文和资格。
export function observe(fixture, modules, trace) {
  const { core: c, targets, weapon, progress, context } = fixture
  const { FIXED_STEP: dt, enemyGuardMultiplier, isStaggered } = modules
  const stamp = () => ({ step: c.combatStep, seconds: c.combatStep * dt })
  const events = [], growth = [], bySkill = new Map(), bySource = new Map()
  const targetRows = targets.map((_, i) => ({ id: i + 1, death: null, firstHit: null, staggerStarts: 0, staggerSteps: 0 }))
  const count = { ...totals(), rounds: 0, starts: 0, projectiles: 0, healed: 0, staggerStarts: 0, staggerTargetSteps: 0,
    bossImmuneSteps: 0, specialRounds: 0, activeUses: 0 }
  const emit = event => { if (trace) events.push({ ...stamp(), ...event }) }
  const lookup = (map, key) => {
    if (!map.has(key)) map.set(key, totals())
    return map.get(key)
  }
  const groups = (skill, source) => [count, lookup(bySkill, skill), lookup(bySource, source)]
  const frames = []
  let firstStart = null, firstAttack = null, firstHit = null, previousLevel = context.start?.level
  const lastHealth = targets.map(e => e.hp)
  const record = c.recordDamage.bind(c)
  c.recordDamage = (source, settled, effective) => {
    const frame = frames.at(-1)
    const skill = frame?.skill ?? null
    // 元素持续伤害绕过 hurtEnemy。只在扣血实体能唯一识别时标明目标。
    const changed = targets.filter((e, i) => e.hp !== lastHealth[i])
    const enemy = frame?.enemy ?? (changed.length === 1 ? changed[0] : null)
    const index = targets.indexOf(enemy)
    if (index >= 0) lastHealth[index] = enemy.hp
    const lethal = effective > 0 && enemy && enemy.hp <= 0
    for (const row of groups(skill, source)) {
      row.records++
      row.settled += settled
      row.effective += effective
      row.overflow += settled - effective
      if (effective > 0) row.hits++
      if (lethal) row.lethalHits++
    }
    if (effective > 0) {
      firstHit ??= stamp()
      if (index >= 0) targetRows[index].firstHit ??= stamp()
    }
    const event = { kind: 'damage', skill, source, target: index >= 0 ? index + 1 : null,
      settled, effective, lethal: enemy ? !!lethal : null }
    if (frame) frame.event = event
    else emit(event)
    return record(source, settled, effective)
  }
  const hurt = c.hurtEnemy
  c.hurtEnemy = (enemy, raw, kx, ky, opts = {}) => {
    const skill = opts.skillId ?? null, source = opts.src ?? 'melee'
    const guard = enemyGuardMultiplier(enemy, opts.origin ?? c.player, opts.type ?? 'physical', opts.kind ?? 'hit')
    const frame = { enemy, skill }
    frames.push(frame)
    let hit
    try { hit = hurt(enemy, raw, kx, ky, opts) } finally { frames.pop() }
    if (context.critical === 'off') requireThat(!hit?.isCritical, '当前构筑含额外或强制暴击，请指定 --critical normal')
    for (const row of groups(skill, source)) {
      row.contacts++
      if (!hit) row.blocked++
      else if (guard < 1) row.guarded++
      if (hit?.isCritical && hit.effectiveHpLoss > 0) row.criticalHits++
      row.lifesteal += hit?.lifestealHealed ?? 0
    }
    emit({ ...frame.event, kind: hit ? 'damage' : 'blocked', skill, source, raw, guard,
      target: targets.indexOf(enemy) + 1, critical: hit?.isCritical ?? null, lifesteal: hit?.lifestealHealed ?? 0 })
    return hit
  }

  const start = type => {
    firstStart ??= stamp()
    count.starts++
    emit({ kind: 'start', type })
  }
  const attack = (type, special = false) => {
    firstAttack ??= stamp()
    count.rounds++
    if (special) count.specialRounds++
    emit({ kind: 'round', type, special, round: count.rounds })
  }
  const swing = c.meleeSwing
  c.meleeSwing = opts => {
    if (!opts.attackProfile && !opts.iaiHit && !opts.triHit && !opts.dashSlash && opts.weapon === weapon) {
      start(weapon)
      attack(weapon, !!opts.heavy)
    }
    return swing(opts)
  }
  // 子弹可在出膛同一步消失，不能用帧末数组长度之差计数。
  const watched = new WeakSet()
  function watch(list, type) {
    if (watched.has(list)) return
    watched.add(list)
    const push = list.push
    Object.defineProperty(list, 'push', { configurable: true, writable: true, value(...items) {
      const result = push.apply(this, items)
      count.projectiles += items.length
      emit({ kind: 'projectile', type, amount: items.length })
      return result
    } })
  }
  function before() {
    watch(c.bullets, 'bullet')
    watch(c.missiles, 'legacyMissile')
    watch(c.missile.flights, 'guided')
    return { cast: c.castPhase, deployment: c.domain.deployment, volley: c.missile.lastVolley,
      beam: c.laser.phase, hp: c.player.hp, immune: c.bossState?.action === 'transition' }
  }
  function after(old) {
    if (old.immune) count.bossImmuneSteps++
    for (const event of c.weaponEvents) if (event.kind === 'shot') {
      start(weapon)
      attack(weapon, event.special)
    }
    if (c.missile.lastVolley && old.volley !== c.missile.lastVolley) { start(weapon); attack(weapon) }
    if (old.beam !== 'channel' && c.laser.phase === 'channel') { start(weapon); attack(weapon) }
    if (old.cast === 'idle' && c.castPhase === 'windup') start(weapon)
    if (old.cast === 'cast' && c.castPhase === 'idle') attack(weapon)
    if (c.domain.deployment && old.deployment !== c.domain.deployment) { start(weapon); attack(weapon) }
    const healed = c.player.hp - old.hp
    if (healed > 0) { count.healed += healed; emit({ kind: 'heal', amount: healed }) }
    const current = progress()
    if (current && previousLevel !== current.level) {
      growth.push({ ...stamp(), from: previousLevel, ...current })
      previousLevel = current.level
    }
    targets.forEach((e, i) => {
      const row = targetRows[i]
      if (row.death) return
      if (e.dead) {
        row.death = { ...stamp(), roundsFired: count.rounds, projectilesFired: count.projectiles }
        emit({ kind: 'death', target: row.id })
      } else if (isStaggered(c, e)) {
        if (row.lastStagger !== c.combatStep - 1) {
          count.staggerStarts++
          row.staggerStarts++
          emit({ kind: 'stagger', target: row.id })
        }
        row.lastStagger = c.combatStep
        row.staggerSteps++
        count.staggerTargetSteps++
      }
    })
  }
  const split = (map, key) => [...map].map(([name, row]) => ({ [key]: name, ...row,
    ...(name === null && { reason: '正式记账未给出唯一技能，如元素持续伤害。' }) }))
  function snapshot() {
    const seconds = c.combatStep * dt
    return { ...stamp(), ...count, dpsSeconds: seconds, settledDps: count.settled / seconds,
      effectiveDps: count.effective / seconds, playerHp: c.player.hp, weaponState: progress(),
      alive: targets.filter(e => !e.dead).length }
  }
  function finish() {
    const result = snapshot()
    return { ...result, firstStart, firstAttack, firstHit, growth, ttk: result.alive ? null : stamp(),
      roundsFiredAtDeath: result.alive ? null : count.rounds,
      bySource: split(bySource, 'source'), bySkill: split(bySkill, 'skill'),
      targets: targetRows.map(({ lastStagger, ...row }, i) => ({ ...row, hp: Math.max(0, targets[i].hp),
        staggerPoints: targets[i].stagger?.points ?? 0 })),
      trace: events }
  }
  return { before, after, finish, snapshot, emit, count }
}
