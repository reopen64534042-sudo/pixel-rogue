import { number, player, requireThat, weapons } from './runtime.mjs'

export async function trackInfo(load, track) {
  switch (track) {
    case 'player': {
      const { xpRequired, GROWTH_NODES } = await load('data/growthRules')
      return { need: level => xpRequired('player', level, 'v5'), source: '拾取经验球和满额奖励。普通选卡见 rest。',
        nodes: GROWTH_NODES }
    }
    case 'katana': {
      const { KATANA_THRESHOLDS: table, KATANA_PICK_LEVELS, KATANA_KILL_XP } = await load('data/katanaGrowth')
      return { bars: table.map((n, i) => i + 1 < table.length ? table[i + 1] - n : null),
        source: '配额击杀，首领按普通配额。开局首选，跨级轮次在波末处理，实际可选项取决于流派和已学卡。',
        killXp: KATANA_KILL_XP, pendingLevels: KATANA_PICK_LEVELS }
    }
    case 'staff': {
      const { STAFF_LEVELS, STAFF_XP_PER_CAST } = await load('data/elementalMage')
      return { bars: STAFF_LEVELS.map(row => row.xpToNext), source: '每次成功施法 +' + STAFF_XP_PER_CAST,
        grants: STAFF_LEVELS.map(({ note }, i) => ({ level: i + 1, note })) }
    }
    case 'domain': {
      const { DOMAIN, domainXpNext, DOMAIN_MILESTONES } = await load('data/domain')
      return { bars: Array.from({ length: DOMAIN.maxLevel }, (_, i) => domainXpNext(i + 1) || null),
        source: '黑洞形成爆发实际命中每洞 +1。升级时自动强化，固定项以外随机。',
        fixed: DOMAIN_MILESTONES.map(({ minLevel, name }) => ({ level: minLevel, name })) }
    }
    case 'charged': {
      const { SPECIAL_LEVELS } = await load('data/specialShot')
      return { bars: SPECIAL_LEVELS.map(row => row.xpToNext), source: '强化弹直接造成有效损血每次 +1，升级自动抽取。',
        autoLevels: SPECIAL_LEVELS.flatMap((row, i) => row.grantsUpgrade ? [i + 1] : []) }
    }
    case 'laser':
    case 'missile': {
      const laser = track === 'laser'
      const data = await load('data/' + track)
      const bars = laser ? data.LASER_XP : data.MISSILE_XP
      return { bars, source: laser ? '主束有效照射每秒 +' + data.LASER.xpPerSecond + '，受每轮预算限制，多目标不叠加。'
        : '主弹造成有效损血，每轮最多 +1。', autoLevels: bars.map((_, i) => i + 1).filter(level => level >= 4) }
    }
  }
}

function estimate(o, delta) {
  if (o.has('rate')) return { seconds: delta / o.num('rate', undefined, Number.EPSILON), timing: '匀速净经验' }
  if (o.has('events')) {
    const events = o.list('events')
    let end = 0, total = 0, seconds = delta === 0 ? 0 : null
    for (const item of events) {
      const [at, amount, ...rest] = item.split(':')
      requireThat(!rest.length, '事件用 秒:净经验 表示')
      end = number(at, item, end)
      total += number(amount, item)
      if (seconds === null && total >= delta) seconds = end
    }
    return { seconds, timing: '指定事件', missing: Math.max(0, delta - total) }
  }
  if (o.has('per-event')) {
    const count = Math.ceil(delta / o.num('per-event', undefined, Number.EPSILON))
    requireThat(Number.isSafeInteger(count), '事件数超出安全范围')
    if (!o.has('every')) return { count }
    const interval = o.num('every', undefined, Number.EPSILON)
    const first = o.num('first', interval)
    return { count, seconds: count ? first + interval * (count - 1) : 0, timing: '等间隔事件' }
  }
  return {}
}

export async function growth({ load }, o) {
  const track = o.one('track', ['player', ...Object.keys(weapons)], 'player')
  if (track === 'greatsword') return { summary: '大剑没有独立武器经验', track, applicable: false }
  const { bars, need, ...metadata } = await trackInfo(load, track)
  const limit = bars?.length ?? 100000
  let level, xp
  if (track === 'katana' && o.has('total')) {
    const { katanaProgress, KATANA_MAX_XP } = await load('data/katanaGrowth')
    ;({ level, xp } = katanaProgress(o.int('total', undefined, 0, KATANA_MAX_XP)))
  } else {
    level = o.int('level', 1, 1, limit)
    xp = o.num('xp', 0)
  }
  const to = o.int('to', Math.min(limit, level + 1), level, limit)
  const required = need ?? (n => bars[n - 1])
  const next = required(level)
  requireThat(next === null ? xp === 0 : xp < next, '当前条经验不应已满，满级经验应为 0')
  const thresholds = []
  let cumulative = 0
  for (let i = 1; i < to; i++) {
    const cost = required(i)
    cumulative += cost
    if (i >= level) thresholds.push({ from: i, to: i + 1, cost, cumulative })
  }
  const delta = to === level ? 0 : thresholds.reduce((sum, row) => sum + row.cost, 0) - xp
  const timing = estimate(o, delta)
  const time = timing.seconds === undefined ? '' : timing.seconds === null ? '给定事件未达标' : '预计 ' + timing.seconds + ' 秒'
  return { summary: [track, 'Lv.' + level, xp + '/' + (next ?? '满级'), '→ Lv.' + to, '还需', delta,
    timing.count === undefined ? '' : timing.count + ' 次', time, metadata.source].join(' '),
    track, level, xp, next, to, delta, totalXp: cumulative - delta + (to === level ? xp : 0),
    targetThreshold: cumulative, ...timing, ...metadata, trace: { thresholds },
    note: '估时只按输入的净经验，不模拟命中率、刷新、冷却或升级反馈。' }
}

export async function card(runtime, o) {
  const { core, offers, projection, defs, context } = await player(runtime, o, 'card')
  const { load } = runtime
  const { CHEST_BLESSING_CAP } = await load('data/constants')
  const { rarityLabel } = await load('core/AttributeSystem')
  const { resolveDifficulty } = await load('data/difficulty')
  const blessings = o.int('blessings', 0, 0, CHEST_BLESSING_CAP)
  const manual = o.has('choices')
  const drawLevel = manual ? o.int('draw-level', context.level, 1) : context.level
  const drawRules = manual ? o.one('draw-rules', ['v5', 'legacy'], 'v5') : 'v5'
  const valueRules = manual ? o.one('value-rules', ['v5', 'legacy'], 'v5') : 'v5'
  const weights = offers.qualityWeights(drawLevel, drawRules)
  const candidates = o.has('choices') ? o.list('choices').map(item => {
    const [stat, quality, ...extra] = item.split(':')
    const def = defs.find(d => d.stat === stat)
    requireThat(def && !extra.length, '候选不兼容 ' + item + '，可选 ' + defs.map(d => d.stat).join(', '))
    const room = stat === 'domainValue' && valueRules === 'legacy'
      ? o.num('domain-room', undefined, Number.EPSILON, 100) : undefined
    return offers.makeOffer(def, { rarity: number(quality, item, 0, 3, true), drawLevel, drawRules }, valueRules, room)
  }) : offers.drawAttributeOffers(core, Math.random)
  const taxAt = score => {
    const { qualityDr, fateTaxHpBonus, fateTaxAttackBonus, damageTakenMul, hpMul, bossHpMul, attackMul } =
      resolveDifficulty(context.wave, score, { tier: context.tier, fateTax: context.tax })
    return { score, qualityDr, fateTaxHpBonus, fateTaxAttackBonus, damageTakenMul, hpMul, bossHpMul, attackMul }
  }
  const rows = candidates.map(offer => {
    const result = offers.resolveOffer(core, offer, blessings)
    const { stat, label } = offer.def
    const read = p => projection.permanentValue(p, stat)
    return { stat, label, rarity: offer.rarity, quality: rarityLabel(offer.rarity), value: offer.value,
      nextValue: offer.nextValue, expectedMultiplier: offer.expectedMultiplier,
      before: read(result.before), unblessed: read(result.raw), after: read(result.after),
      gain: result.gain, cap: projection.permanentCap(core, stat), valid: result.valid,
      blessed: result.valid && result.blessed, remainingBlessings: blessings - Number(result.valid && result.blessed),
      resistances: result.after.resistances, point: result.point, qualityDelta: result.valid ? result.qualityDelta : 0,
      afterTax: taxAt(core.qualityScore + (result.valid ? result.qualityDelta : 0)) }
  })
  return { summary: '品质概率% ' + weights.join('/') + '  ' + rows.map(row =>
    row.label + '(' + row.quality + ') ' + (row.valid ? row.before + '→' + row.after + (row.blessed ? ' 用祝福' : '') : '不可选')).join('；'),
    context: { ...context, blessings, drawLevel, drawRules, valueRules }, qualityPercent: weights, beforeTax: taxAt(core.qualityScore), rows,
    note: '各项从同一构筑独立预览。概率为单卡原始品质，指定候选不代表同屏可抽到。税按指定波新生成敌人计算。' }
}

export async function rest({ load }, o) {
  const { planRest, scheduledTalentCount, emblemDropChance } = await load('data/growthRules')
  const weapon = o.one('weapon', Object.keys(weapons), 'charged')
  const wave = o.int('wave', 1, 1)
  const emblems = o.int('emblems', 0)
  const normalDrops = o.int('drops', 0)
  const katana = weapon === 'katana'
  const plan = planRest(wave, emblems, katana)
  const schedule = []
  for (let w = 1; w <= wave; w++) if (planRest(w, 0, katana).scheduled) schedule.push(w)
  return { summary: ['第', wave, '波普通天赋', Number(plan.scheduled), '属性次数', plan.picks,
    '徽记消耗', plan.spend, '留存', plan.carry, '溢出经验', plan.overflowXp].join(' '),
    context: { wave, weapon, emblems, normalDrops }, ...plan, schedule,
    totalIncludingOpening: katana ? null : scheduledTalentCount('v5', wave),
    dropChance: emblemDropChance(wave, normalDrops),
    note: '按实际进入正式休整计算，含本次。首次胜利页尚未发放，太刀另按武器等级排选卡。普通掉落概率与携带数独立。' }
}
