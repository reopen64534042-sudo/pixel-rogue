import { player, requireThat, spawn, number } from './runtime.mjs'
import { trackInfo } from './growth.mjs'

// 起手构筑只选择已解锁的升级，传入顺序为获得顺序。没有指定时取可选池第一项。
async function upgrades(load, weapon, o, level, autoLevels) {
  const selected = o.list('upgrades')
  const owned = []
  const { shooterUpgradePool } = await load('core/ShooterUpgrades')
  const data = await load('data/' + (weapon === 'charged' ? 'specialShot' : weapon))
  for (let lv = 2; lv <= level; lv++) {
    if (autoLevels && !autoLevels.includes(lv)) continue
    let pool
    if (weapon === 'domain') {
      const fixed = data.DOMAIN_MILESTONES.find(u => u.minLevel === lv)
      pool = fixed ? [fixed] : data.DOMAIN_RANDOM_UPGRADES.filter(u => u.minLevel <= lv && !owned.includes(u.id))
    } else if (weapon === 'charged') {
      pool = data.SPECIAL_UPGRADES.filter(u => u.minPick <= owned.length + 1 && !owned.includes(u.id))
    } else pool = weapon === 'laser'
      ? shooterUpgradePool(data.LASER_UPGRADES, owned, lv, 'triple', 'cooling')
      : shooterUpgradePool(data.MISSILE_UPGRADES, owned, lv, 'twin', 'reload')
    if (!pool.length) continue
    const id = selected.length ? selected[owned.length] : pool[0].id
    requireThat(pool.some(u => u.id === id), 'Lv.' + lv + ' 升级可选 ' + pool.map(u => u.id).join(','))
    owned.push(id)
  }
  requireThat(!selected.length || selected.length === owned.length, '升级数量应为 ' + owned.length)
  return owned
}

async function equipWeapon(load, core, weapon, o) {
  if (weapon === 'greatsword') return () => null
  const { bars, autoLevels } = await trackInfo(load, weapon)
  const level = o.int('weapon-level', 1, 1, bars.length)
  const next = bars[level - 1]
  const xp = o.num('weapon-xp', 0, 0, next ?? 0)
  requireThat(next === null || xp < next, '武器起始经验需小于本级门槛')
  if (weapon === 'katana') {
    const { KATANA_THRESHOLDS, katanaProgress } = await load('data/katanaGrowth')
    requireThat(Number.isInteger(xp), '太刀经验为整数')
    core.katanaXp = KATANA_THRESHOLDS[level - 1] + xp
    return () => ({ ...katanaProgress(core.katanaXp), totalXp: core.katanaXp })
  }
  if (weapon === 'staff') {
    const { MAGE_ELEMENT_ORDER, MAGE_ELEMENT_CHOICES, elementOfChoice } = await load('data/elementalMage')
    const { gainStaffXp, chooseMageElement } = await load('core/MageProgressionSystem')
    const elements = o.list('elements')
    let index = 0
    for (let lv = 1; lv <= level; lv++) {
      if (lv > 1) gainStaffXp(core, bars[lv - 2])
      if (!core.mageElementPickPending) continue
      const el = elements.length ? elements[index] : MAGE_ELEMENT_ORDER[index] ?? core.mageElements[0]
      const card = MAGE_ELEMENT_CHOICES.find(t => elementOfChoice(t.n) === el)
      requireThat(card && chooseMageElement(core, card.n), '法杖第 ' + (index + 1) + ' 次元素选择不可用')
      index++
    }
    requireThat(!elements.length || elements.length === index, '元素选择次数应为 ' + index)
    core.mageStaffXp = xp
    return () => ({ level: core.mageStaffLevel, xp: core.mageStaffXp, elements: [...core.mageElements],
      main: core.mageMainElement, upgrades: [...core.mageUpgrades], pending: core.mageElementPickPending })
  }
  const ids = await upgrades(load, weapon, o, level, autoLevels)
  if (weapon === 'charged' || weapon === 'laser') {
    const prefix = weapon === 'charged' ? 'special' : 'laser'
    core[prefix + 'Level'] = level
    core[prefix + 'Xp'] = xp
    core[prefix + 'Upgrades'] = ids
    if (weapon === 'charged') {
      const { SPECIAL_SHOT_EVERY } = await load('data/constants')
      core.shotCounter = o.int('shot-counter', 0, 0, SPECIAL_SHOT_EVERY - 1)
      core.specialLoaded = o.flag('loaded')
    }
    return () => ({ level: core[prefix + 'Level'], xp: core[prefix + 'Xp'], upgrades: [...core[prefix + 'Upgrades']],
      ...(weapon === 'charged' && { shotCounter: core.shotCounter, loaded: core.specialLoaded }) })
  }
  const state = core[weapon]
  Object.assign(state, { level, xp, upgrades: ids })
  return () => ({ level: state.level, xp: state.xp, upgrades: [...state.upgrades] })
}

export async function setup(runtime, o) {
  const { load } = runtime
  let progress
  const { core, weapon, p, context } = await player(runtime, o, 'target', 'charged', async (c, w) => {
    progress = await equipWeapon(load, c, w, o)
  })
  core.startTalentPending = false
  core.pendingLevels = 0
  core.bpMode = null
  core.enemies = []
  const critical = o.one('critical', ['off', 'normal'], 'off')
  const before = { attack: p.damage, global: p.globalDamageBonus ?? 0, regen: p.regen, crit: p.crit }
  p.damage = o.num('attack', p.damage)
  p.globalDamageBonus = o.num('global', before.global, -1)
  p.hp = o.num('player-hp', p.maxhp, Number.EPSILON, p.maxhp)
  if (critical === 'off') p.crit = 0
  p.regen = 0
  const count = o.int('count', 1, 1, 64)
  const { WORLD } = await load('data/constants')
  const distance = o.num('distance', core.prof === 'warrior' ? 20 : 85, 0, WORLD.w - p.x - 1)
  const spacing = count > 1 ? o.num('spacing', 16, 0, 2 * Math.min(p.y, WORLD.h - p.y) / (count - 1)) : 0
  const { RESISTANCE_TYPES } = await load('data/damageTypes')
  const { getEnemyCombatStats } = await load('core/CombatStats')
  const { KATANA_KILL_XP } = await load('data/katanaGrowth')
  const targets = [], initial = []
  for (let i = 0; i < count; i++) {
    const e = await spawn(load, core, o)
    requireThat(!e.boss || count === 1, '静靶首领只能单体')
    requireThat(e.type !== 'splitter', '静靶不支持死亡分裂的物种')
    const snapshot = () => ({ hp: e.hp, ...getEnemyCombatStats(e), affix: e.affix ?? null })
    const generated = snapshot()
    const x = p.x + distance, y = p.y + (i - (count - 1) / 2) * spacing
    // 冻结实际坐标，包括同一步内挥砍、牵引和坍缩对位置的写入。
    for (const [key, value] of Object.entries({ x, y })) Object.defineProperty(e, key,
      { configurable: true, enumerable: true, get: () => value, set: () => {} })
    e.noKnock = e.noDrop = true
    if (e.affix === 'split') delete e.affix
    if (e.boss) Object.assign(core.bossState, { action: 'chase', actionT: 0 })
    if (weapon === 'katana') e.katanaReward = e.boss ? Math.min(150, 20 + (core.waveN - 1) * 10)
      : e.elite ? KATANA_KILL_XP.elite : KATANA_KILL_XP.normal
    if (o.has('hp')) e.hp = e.maxhp = o.num('hp', undefined, Number.EPSILON)
    if (o.has('armor')) e.defense = o.num('armor', undefined, -1e12)
    if (o.has('tough')) e.tough = o.num('tough', undefined, 0, 1)
    if (o.has('resist')) e.resistances = Object.fromEntries(RESISTANCE_TYPES.map(t => [t, o.num('resist', undefined, -1, 1)]))
    const seen = new Set()
    for (const token of o.list('resistances')) {
      const [type, amount, ...rest] = token.split(':')
      requireThat(!rest.length && RESISTANCE_TYPES.includes(type) && !seen.has(type), '未知或重复抗性 ' + token)
      seen.add(type)
      e.resistances = { ...e.resistances, [type]: number(amount, type, -1, 1) }
    }
    if (o.flag('no-material')) delete e.materialBonuses
    const direction = e.guard ? o.one('direction', ['front', 'back'], 'front') : null
    if (e.guard) e.guard.angle = Math.atan2(p.y - y, p.x - x) + (direction === 'back' ? Math.PI : 0)
    initial.push({ id: i + 1, type: e.type, elite: e.elite, direction, x, y,
      distance: Math.hypot(x - p.x, y - p.y), generated, overridden: snapshot() })
    targets.push(e)
  }
  return { core, weapon, targets, progress, context: { ...context, before, attack: p.damage, global: p.globalDamageBonus,
    hp: p.hp, lifesteal: p.lifesteal, fireRate: p.fireRate, range: p.attackRange, critical, crit: p.crit,
    start: progress(), distance, spacing, targets: initial } }
}
