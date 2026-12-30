import { number, player, requireThat, spawn } from './runtime.mjs'

const basic = {
  charged: 'bullet', katana: 'katanaSwing', greatsword: 'greatswordSwing',
  laser: 'laserMain', missile: 'missileMain', staff: 'mageBody', domain: 'domainField',
}
// 正式分量归属以攻击调用和天赋限制为准。公共或新增的未登记分量必须显式选武器。
const owners = Object.fromEntries(Object.entries({
  charged: ['bullet', 'chargedBullet', 'fission', 'counterShot', 'trail', 'legacyLaser', 'legacyMissile'],
  laser: ['laserMain', 'laserAux', 'laserPulse', 'laserScatter'],
  missile: ['missileMain', 'missilePursuit', 'missileSwarm', 'missileArc', 'missileDecode', 'missileResonance', 'missileBurn'],
  staff: ['mageBody', 'mageMeteor', 'mageRefract', 'mageChain', 'mageReaction', 'mageBurn', 'mageGround'],
  domain: ['domainField', 'domainHole', 'domainFieldSlash', 'domainHoleSlash', 'domainTerminal', 'domainBirth', 'domainCompression'],
  katana: ['katanaSwing', 'bladePlace', 'bladeRecall', 'bladeBurst', 'warriorAfterblade', 'warriorStar', 'warriorFlash',
    'katanaShadowReturn', 'katanaShadowSever', 'katanaShadow', 'shadowWeave', 'shadowSwapPath', 'shadowSwapRing',
    'warriorIai', 'warriorFlurry', 'warriorGale', 'warriorSpin', 'warriorEcho'],
  greatsword: ['greatswordSwing', 'greatswordHeavy', 'warriorTri', 'warriorTriLeap', 'warriorLeap', 'qi', 'fissure', 'shock', 'thorns'],
}).flatMap(([weapon, keys]) => keys.map(key => [key, weapon])))

async function rawDamage(load, o, core, math, key, profile) {
  if (o.has('raw')) return o.num('raw')
  const p = core.player
  if (o.has('attack')) p.damage = o.num('attack')
  switch (key) {
    case 'bullet':
    case 'chargedBullet': {
      const special = key === 'chargedBullet'
      requireThat(!special || !p.upCounts['齐射'], '齐射请传单弹 --raw')
      const distance = p.distanceDmg > 0 ? math.shooterDistanceBonus(o.num('distance-ratio', undefined, 0, 1)).damage : 1
      const base = math.shooterBaseDamage(p, distance)
      const { SPECIAL_LEVELS } = await load('data/specialShot')
      const level = special ? o.int('weapon-level', 1, 1, SPECIAL_LEVELS.length) : 1
      const charged = math.chargedShotDamage(base, SPECIAL_LEVELS[level - 1].mul)
      return math.projectileBodyDamage(math.shooterShotDamage(base, charged, special, false, false), profile.type === 'true')
    }
    case 'greatswordSwing':
    case 'greatswordHeavy':
    case 'katanaSwing': {
      const { warriorSwingDamage } = await load('core/WarriorSystem')
      return math.warriorResolvedDamage(warriorSwingDamage(core), key === 'greatswordHeavy', false)
    }
    case 'laserMain': {
      const { LASER_XP } = await load('data/laser')
      const level = o.int('weapon-level', 1, 1, LASER_XP.length)
      return math.laserExposureDamage(math.laserDps(p, level), o.num('seconds', undefined, Number.EPSILON))
    }
    case 'missileMain': {
      const { MISSILE_XP } = await load('data/missile')
      const level = o.int('weapon-level', 1, 1, MISSILE_XP.length)
      const base = math.missileBaseDamage(p, level, false)
      return math.missileBlastDamage(base, math.missileMainFraction(false, profile.type === 'lightning'), 0, 1, false, false, true)
    }
    case 'mageBody': {
      const { MAGE_ELEMENTS } = await load('data/elementalMage')
      requireThat(Object.hasOwn(MAGE_ELEMENTS, profile.type), '法杖本体需指定正式元素')
      const { mageDirectDamageMul } = await load('core/MageProgressionSystem')
      return math.mageDirectHitDamage(math.mageElementDamageBase(p.damage), mageDirectDamageMul(core), profile.type)
    }
    case 'domainField': {
      const { domainSnapshot } = await load('core/DomainSystem')
      const snapshot = domainSnapshot(core)
      return math.domainDamage(snapshot, 'field')
    }
    default: throw new Error('该分量需要提供 --raw，不能用面板代替')
  }
}

// 在同一防御、方向和暴击结果下二分。正浮点数的位模式顺序与数值顺序一致。
function invert(raw, hp, settle, reaches) {
  const damage = settle(raw)
  const kills = count => reaches(damage * count, hp)
  if (!damage) return { hits: null, reason: '结算为零' }
  let low = 0, high = 1
  while (!kills(high)) {
    high *= 2
    requireThat(Number.isSafeInteger(high), '击数超出安全整数范围')
  }
  while (low + 1 < high) {
    const mid = Math.floor((low + high) / 2)
    if (kills(mid)) high = mid
    else low = mid
  }
  requireThat(!kills(low) && kills(high), '击数边界不稳定')
  if (!low) return { hits: high, reason: '已经一击' }
  const bits = new DataView(new ArrayBuffer(8))
  const value = n => { bits.setBigUint64(0, n); return bits.getFloat64(0) }
  const passes = amount => reaches(settle(amount) * low, hp)
  let a = raw, b = raw
  while (!passes(b)) {
    b *= 2
    requireThat(Number.isFinite(b), '无法表示原伤阈值')
  }
  bits.setFloat64(0, a)
  let left = bits.getBigUint64(0)
  bits.setFloat64(0, b)
  let right = bits.getBigUint64(0)
  while (right - left > 1n) {
    const mid = (left + right) / 2n
    if (passes(value(mid))) right = mid
    else left = mid
  }
  a = value(left)
  b = value(right)
  requireThat(!passes(a) && passes(b), '阈值边界不稳定')
  return { hits: high, wanted: low, belowRaw: a, thresholdRaw: b, belowTotal: settle(a) * low, thresholdTotal: settle(b) * low }
}

function setFeatures(o, profile, enemy, stats, allowDefense, bonuses) {
  const keys = ['slash', 'pierce', 'impact', 'beam', 'explosion']
  const features = o.list('features', profile.features?.join(',') ?? '')
  requireThat(new Set(features).size === features.length && features.every(key => keys.includes(key)), '攻击特征无效或重复')
  profile.features = features
  for (const name of ['material', 'feature-bonus', 'types-bonus']) {
    if (name === 'material' ? !allowDefense : !bonuses) continue
    const seen = new Set()
    for (const item of o.list(name)) {
      const [feature, amount, ...extra] = item.split(':')
      const group = feature.split('+')
      const types = name === 'types-bonus'
      const available = types ? [profile.type, profile.pairedType] : features
      requireThat(!extra.length && group.every(key => available.includes(key)) && new Set(group).size === group.length,
        '词条未匹配或键重复 ' + item)
      const bonus = number(amount, item)
      if (name === 'material') {
        requireThat(group.length === 1 && !seen.has(feature), '材质每项只覆盖一个特征且不能重复')
        seen.add(feature)
        enemy.materialBonuses = { ...enemy.materialBonuses, [feature]: bonus }
      } else (stats.damageBonusEntries ??= []).push(types ? { types: group, bonus } : { features: group, bonus })
    }
  }
}

export async function hit(runtime, o) {
  const { load } = runtime
  const { PLAYER_ATTACK_PROFILES: profiles } = await load('data/attackProfiles')
  const selected = o.has('profile') ? o.one('profile', Object.keys(profiles)) : undefined
  requireThat(!selected || owners[selected] || o.has('weapon'), '该分量需显式指定 --weapon')
  requireThat(selected || o.has('weapon') || o.get('form') !== 'melee', '自定义近战需显式指定 --weapon')
  const { core, p, context, weapon } = await player(runtime, o, 'hit', owners[selected])
  requireThat(!owners[selected] || weapon === owners[selected], '分量归属 ' + owners[selected] + '，请勿指定其他武器')
  const key = selected ?? (o.has('raw') ? null : basic[weapon])
  const math = await load('core/DamageMath')
  const stats = await load('core/CombatStats')
  const system = await load('core/DamageSystem')
  const app = await load('core/EnemyDamageApplication')
  const { DAMAGE_TYPES: registry } = await load('data/damageTypes')
  const profile = key ? { ...profiles[key] } : { type: 'physical', form: 'other' }
  profile.type = o.one('type', Object.keys(registry), profile.type)
  profile.form = o.one('form', ['ranged', 'melee', 'spell', 'other'], profile.form)
  if (o.has('skill')) profile.skillId = o.one('skill', Object.values(profiles).map(x => x.skillId))
  const kind = o.one('kind', ['hit', 'dot'], ['mageBurn', 'mageGround', 'burn', 'ground', 'missileBurn'].includes(key) ? 'dot' : 'hit')
  const precision = o.one('precision', ['preserve-float', 'round-min-one'], 'preserve-float')
  const compression = key === 'domainCompression'
  if (compression) requireThat(profile.type === 'true' && kind === 'hit', '生命压缩仅支持真实直伤')
  const critical = kind === 'hit' && !compression && o.flag('crit')
  const enemy = await spawn(load, core, o)
  const generated = { hp: enemy.hp, ...stats.getEnemyCombatStats(enemy) }
  const type = profile.type
  const strategy = registry[type].mitigation
  const raw = await rawDamage(load, o, core, math, key, profile)
  requireThat(o.has('raw') || owners[key] === weapon, '自动原伤需要与武器匹配的攻击分量')
  if (!o.has('raw') && weapon === 'domain') requireThat(!p.picks.length, '带卡领域需明确快照，请传 --raw 及对应分量增伤')
  const attacker = stats.getPlayerCombatStats(p)
  if (critical) attacker.critMultiplier = o.num('crit-mul', attacker.critMultiplier)
  if (!compression) {
    attacker.globalDamageBonus = o.num('global', attacker.globalDamageBonus, -1)
    for (const [name, field, id] of [['type-bonus', 'typeDamageBonus', type],
      ['form-bonus', 'formDamageBonus', profile.form], ['skill-bonus', 'skillDamageBonus', profile.skillId]]) {
      if (id && o.has(name)) (attacker[field] ??= {})[id] = o.num(name)
    }
    if (o.has('paired')) profile.pairedType = o.one('paired', Object.keys(registry).filter(t => t !== type))
  }
  setFeatures(o, profile, enemy, attacker, strategy !== 'none', !compression)
  if (o.has('hp')) enemy.hp = enemy.maxhp = o.num('hp', undefined, Number.EPSILON)
  if (strategy !== 'none') enemy.tough = o.num('tough', enemy.tough ?? 0, 0, 1)
  const debuff = effect => stats.applyDefenseReduction(enemy, { ...effect, source: 'calculator', remaining: 1 })
  let armorPen = 0, resistancePen = 0
  if (strategy === 'armor') {
    enemy.defense = o.num('armor', enemy.defense ?? 0, -1e12)
    if (o.has('shred')) debuff({ kind: 'armor', flat: o.num('shred') })
    if (o.has('shred-ratio')) debuff({ kind: 'armorRatio', ratio: o.num('shred-ratio', undefined, 0, 1) })
    const { WARRIOR_BALANCE } = await load('data/warriorBalance')
    const base = core.prof === 'warrior' && profile.form === 'melee' && kind === 'hit' ? WARRIOR_BALANCE.armorPen : 0
    armorPen = o.num('armor-pen', base, 0, 1)
  } else if (strategy === 'resistance') {
    enemy.resistances = { ...enemy.resistances, [type]: o.num('resist', enemy.resistances?.[type] ?? 0, -1, 1) }
    if (o.has('reduce')) debuff({ kind: 'resistance', type, points: o.num('reduce', undefined, 0, 1) })
    const { mageSpellPen } = await load('core/ElementSystem')
    resistancePen = o.num('resist-pen', core.prof === 'mage' ? mageSpellPen(core) : 0, 0, 1)
  }
  const defender = stats.getEnemyCombatStats(enemy, armorPen, resistancePen)
  const { COMBAT_BALANCE } = await load('data/combatBalance')
  const direction = enemy.guard && strategy !== 'none' && kind === 'hit' ?
    o.one('direction', ['front', 'back', 'center'], 'front') : null
  const origin = direction === 'center' ? enemy : direction === 'back' ?
    { x: 2 * enemy.x - p.x, y: 2 * enemy.y - p.y } : p
  const guard = math.enemyGuardMultiplier(enemy, origin, type, kind)
  const request = { ...profile, kind, precision, isCritical: critical, skipBonuses: compression,
    attackerStats: attacker, defenderStats: defender, origin: 'hit' }
  function calculate(amount) {
    const calc = system.calculateDamage(registry, { ...request, rawAmount: amount * guard })
    const settled = kind === 'dot' ? math.enemyDotTakenDamage(calc.settledDamage, enemy.damageTakenMul ?? 1, 1)
      : app.resolveEnemyHitDamage(core, enemy, calc.settledDamage, type === 'true' ? calc.settledDamage : 0).settledDamage
    return { ...calc, settled }
  }
  const calc = calculate(raw)
  const effective = math.effectiveEnemyDamage(enemy.hp, calc.settled)
  const overflow = calc.settled - effective
  const reverse = o.flag('reverse') ? invert(raw, enemy.hp, n => calculate(n).settled, math.reachesDamageThreshold) : undefined
  const enemyCopy = { ...enemy }
  app.applyEnemyHpDamage(enemyCopy, calc.settled)
  const note = '单击单分量，固定方向和暴击，默认无武器升级词条、临时状态、附伤、处决或触发。强制生成不判断出场资格。'
    + (enemy.type === 'boss_three' ? '首领按可攻击计算。' : '')
    + (reverse ? '同击反推只比较固定伤害总量，非实战循环。' : '')
    + (precision === 'round-min-one' ? '历史取整对照。' : '')
  return {
    summary: [weapon, key ?? '自定', type, '→', enemy.type, '原伤', raw, '结算', calc.settled,
      '有效', effective, '溢出', overflow].join(' ') + (reverse ? reverse.hits === null ? '，结算为零'
        : '，同样伤害需 ' + reverse.hits + ' 击' + (reverse.wanted ? '，' + reverse.wanted + ' 击原伤门槛约 ' + reverse.thresholdRaw : '') : ''),
    defense: { generated, overridden: { hp: enemy.hp, ...stats.getEnemyCombatStats({ ...enemy, defenseReductions: [] }) },
      strategy, effectiveArmor: strategy === 'armor' ? defender.defense : null,
      effectiveResistance: strategy === 'resistance' ? Math.max(COMBAT_BALANCE.resistanceFloor,
        Math.min(COMBAT_BALANCE.resistanceCap, defender.resistances?.[type] ?? 0)) : null,
      typeFactor: system.typeMitigationFactor(registry, type, defender, undefined, profile.features),
      toughFactor: system.generalMitigationFactor(registry, type, defender),
      material: strategy === 'none' ? 0 : math.materialBonus(defender.materialBonuses, profile.features),
      direction, guard, tough: defender.tough, damageTakenMul: enemy.damageTakenMul ?? 1 },
    context: { ...context, attack: p.damage, profile: key, ...profile, kind, precision, critical, direction,
      enemy: enemy.type, elite: enemy.elite, hp: enemy.hp, armorPen, resistancePen },
    raw, guard, beforeMitigation: calc.beforeMitigation, beforeFinal: calc.settledDamage,
    settled: calc.settled, effective, overflow, remaining: Math.max(0, enemyCopy.hp), reverse, note,
    trace: { attacker, defender, generated, overrides: stats.getEnemyCombatStats({ ...enemy, defenseReductions: [] }), reductions: enemy.defenseReductions,
      damageTakenMul: enemy.damageTakenMul ?? 1, material: strategy === 'none' ? 0 : math.materialBonus(defender.materialBonuses, profile.features),
      typeFactor: system.typeMitigationFactor(registry, type, defender, undefined, profile.features),
      toughFactor: system.generalMitigationFactor(registry, type, defender) },
  }
}
