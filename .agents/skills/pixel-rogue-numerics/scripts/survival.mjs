import { player, requireThat, spawn } from './runtime.mjs'

function health(o, p, context) {
  p.maxhp = o.num('max-hp', p.maxhp, Number.EPSILON)
  p.hp = o.num('hp', p.maxhp, Number.EPSILON, p.maxhp)
  Object.assign(context, { hp: p.hp, maxHp: p.maxhp })
}

export async function incoming(runtime, o) {
  const { load } = runtime
  const { core, p, context, weapon } = await player(runtime, o, 'incoming')
  health(o, p, context)
  const enemy = await spawn(load, core, o)
  const { ENEMY_ATTACK_PROFILES, HOSTILE_ATTACK_PROFILES, BOSS_ATTACK_PROFILES } = await load('data/attackProfiles')
  const profiles = { ...HOSTILE_ATTACK_PROFILES, ...ENEMY_ATTACK_PROFILES }
  if (enemy.boss) for (const [name, info] of Object.entries(BOSS_ATTACK_PROFILES)) profiles['boss-' + name] = info
  const key = o.one('profile', Object.keys(profiles), o.has('raw') ? 'projectile' : 'contact')
  const { DAMAGE_TYPES } = await load('data/damageTypes')
  const type = o.one('type', Object.keys(DAMAGE_TYPES), profiles[key].type)
  const kind = o.one('kind', ['hit', 'dot'], key.startsWith('ground') ? 'dot' : 'hit')
  const math = await load('core/DamageMath')
  const contact = key === 'contact' || key === 'chargeContact'
  const move = key.startsWith('boss-') ? key.slice(5) : null
  requireThat(!enemy.boss || move, '首领请指定 --profile boss-charge 等正式招式，无普通接触伤害')
  requireThat(!move || kind === 'hit', '首领招式本体为直击')
  requireThat(contact || move || o.has('raw'), '非接触来袭需指定 --raw')
  const raw = o.has('raw') ? o.num('raw') : move ? math.bossAttackDamage(enemy.dmg, move)
    : math.enemyContactDamage(enemy.dmg, key === 'chargeContact', 1)
  const strategy = DAMAGE_TYPES[type].mitigation
  if (strategy === 'armor') p.defense = o.num('armor', p.defense ?? 0, -1e12)
  if (strategy === 'resistance') p.resistances = { ...p.resistances, [type]: o.num('resist', p.resistances?.[type] ?? 0, -1, 1) }
  if (strategy !== 'none') p.tough = o.num('tough', p.tough, 0, 1)
  p.hurtCd = o.num('protection', 0)
  p.dodge = o.num('dodge', p.dodge, 0, 1)
  p.shield = o.int('layers', p.shield)
  if (o.has('unyielding')) p.nd = Number(o.flag('unyielding'))
  if (weapon === 'katana') {
    const { KATANA_THRESHOLDS } = await load('data/katanaGrowth')
    core.katanaXp = KATANA_THRESHOLDS[o.int('weapon-level', 1, 1, KATANA_THRESHOLDS.length) - 1]
    core.katanaWindShield = o.num('wind-shield', 0)
  }
  if (core.prof === 'mage') core.mageShield = o.num('mage-shield', 0)
  if (weapon === 'domain') core.domain.shield = o.num('domain-shield', 0)
  const snapshot = () => ({ hp: p.hp, layers: p.shield, wind: core.katanaWindShield, mage: core.mageShield,
    domain: core.domain.shield, protectionSeconds: p.hurtCd, mirrorUsed: core.katanaMirrorUsed, unyieldingUsed: p.ndUsed })
  const before = snapshot()
  const stats = await load('core/CombatStats')
  const defender = stats.getPlayerCombatStats(p)
  defender.tough = stats.activePlayerMitigation(core, kind)
  const attacker = stats.getEnemyCombatStats(enemy)
  const profile = { ...profiles[key], type, kind }
  const melee = move ? profile.form === 'melee' : contact
  const cause = move ? 'explosion' : contact ? 'contact' : 'unknown'
  const result = core.damagePlayer(raw, { ...profile, src: enemy, melee, cause, viaSummon: false, attackerStats: attacker })
  const after = snapshot()
  const absorbed = before.wind - after.wind + before.mage - after.mage + before.domain - after.domain
  return {
    summary: [enemy.type, key, type, '基础攻击', enemy.dmg, '原伤', raw, '数值盾吸收', absorbed, '次数盾', before.layers, '→', after.layers,
      '实损', result.effectiveHpLoss, '剩余', after.hp, '保护秒', after.protectionSeconds,
      result.dodged ? '躲避/无敌' : result.preventedDeath ? '免死' : result.killed ? '死亡' : ''].join(' '),
    context: { ...context, enemy: enemy.type, elite: enemy.elite, profile: key, ...profile, dodge: p.dodge },
    baseAttack: enemy.dmg, raw, melee, cause, before, after, absorbed, result,
    trace: { attacker, defender, outcome: core.runRecentHits.at(-1)?.outcome },
    note: move ? '假设首领本体招式单次有资格命中，不含走位、连跳、地面持续伤害和连续攻击。'
      : '单次 damagePlayer，按种子判定闪避。未模拟走位、攻击资格、光环和连续攻击，非接触分量只复用分类。',
  }
}

export async function heal(runtime, o) {
  const { core, p, context, weapon } = await player(runtime, o, 'heal')
  health(o, p, context)
  const healing = await runtime.load('core/Healing')
  const math = await runtime.load('core/DamageMath')
  const efficiency = healing.currentHealingEfficiency(core)
  const mode = o.one('mode', ['direct', 'rest', 'lifesteal'], 'direct')
  let healed, budget, limit, used, rate, coefficient
  if (mode === 'lifesteal') {
    requireThat(weapon !== 'domain', '领域形成单独结算，不能按普通吸血窗口计算')
    rate = o.num('rate', p.lifesteal, 0, 1)
    const loss = o.num('loss')
    coefficient = o.num('coefficient', 1)
    limit = math.lifestealLimit(core, p.maxhp, rate, efficiency)
    used = o.num('used', 0)
    if (used) core.lifestealWindow.push({ at: core.time, amount: used })
    budget = math.lifestealAmount(loss, rate, coefficient, efficiency, limit, used)
    healed = healing.applyLifesteal(core, loss, coefficient, rate)
  } else if (mode === 'rest') {
    budget = healing.restHealingAmount(o.num('regen', p.regen), core.waveN, core.difficultyTier)
    core.pendingRestHeal = budget
    healed = healing.settleRestHealing(core)
  } else {
    const amount = o.num('amount')
    healed = healing.applyDirectHealing(core, amount)
  }
  const remaining = mode === 'lifesteal' ? math.remainingAfterAbsorption(limit, used + healed) : undefined
  return { summary: [mode, '效率', efficiency, '实回', healed, '生命', context.hp, '→', p.hp,
    remaining === undefined ? '' : '一秒剩余额度 ' + remaining].join(' '),
    context: { ...context, mode, efficiency, rate, coefficient }, healed, hp: p.hp, budget, limit, used, remaining,
    note: '按指定缺口单次结算。普通吸血输入为有效损血，已用额度为近一秒实回。' }
}
