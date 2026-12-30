import { number, requireThat, weapons } from './runtime.mjs'
import { trackInfo } from './growth.mjs'
import { choose } from './runChoices.mjs'
import { basic, evade, reaction } from './runPilot.mjs'
import { observe, snapshot } from './runReport.mjs'

async function rules(load, weapon) {
  const paths = ['core/FixedClock', 'core/CombatInput', 'core/Stagger', 'core/BossSystem', 'core/EnemyDamageApplication',
    'core/TalentSystem', 'core/growth/AttributeOffers', 'data/boss', 'data/constants', 'data/katanaGrowth',
    'data/elementalMage', 'data/difficulty', 'data/enemies', 'data/warriorBalance', 'data/mageBalance',
    'core/PlayerSystem', 'core/EnemyMovement']
  const rules = Object.assign({}, ...await Promise.all(paths.map(load)))
  if (weapon !== 'greatsword') rules.bars = (await trackInfo(load, weapon)).bars
  return rules
}

function counts(choices) {
  const result = { attribute: 0, talent: 0, box: 0, blank: 0, element: 0, survival: 0 }
  for (const pick of choices) {
    result[pick.kind]++
    if (pick.kind === 'attribute' && ['defense','maxHp'].includes(pick.stat)) result.survival++
  }
  return result
}

function simulate(runtime, m, config, seed, trace) {
  runtime.reset(seed)
  const c = new runtime.GameCore()
  c.audio.muted = true
  const [prof, style, gun, magic] = weapons[config.weapon]
  c.startGame(prof, style, gun, magic, config.tier, config.tax)
  requireThat(c.state === 'play' && c.waveN === 1 && !c.runTech.enabled.length &&
    c.difficultyTier === config.tier && c.fateTax === config.tax, '未能按指定难度、税和纯净机关配置建立新局')
  const waves = [], opening = [], events = []
  const pilot = config.pilot === 'basic' ? basic : evade
  let truncated = 0, completed = 0
  function log(kind, info) {
    if (!trace) return
    if (events.length >= 320) { truncated++; return }
    events.push({ wave: c.waveN, seconds: c.time, kind, ...info })
  }
  function end(status, reason = null) {
    const hit = c.runRecentHits.at(-1)
    const death = status === 'death' && hit?.outcome?.killed
      ? { cause: hit.cause, skill: hit.skillId, source: hit.sourceType, summon: !!hit.viaSummon, loss: hit.outcome.hpLoss } : null
    const final = snapshot(c, m, config.weapon)
    const bySkill = Object.create(null)
    for (const wave of waves) for (const [skill, hits] of Object.entries(wave.bySkill)) {
      const totals = bySkill[skill] ??= { count: 0, hpLoss: 0 }
      totals.count += hits.count
      totals.hpLoss += hits.hpLoss
    }
    return { seed, status, reason, completed, wave: c.waveN, victory: c.victory, endless: c.endlessMode, death, bySkill,
      elapsed: { player: c.time, enemy: c.enemyTime }, phase: c.wavePhase, panel: c.bpMode, opening,
      counts: counts(opening.concat(waves.flatMap(w => w.choices))), final, waves,
      ...(trace && { trace: { events, truncated } }) }
  }
  if (c.pendingLevels > 0) c.openLevelPanel()
  const error = choose(c, m, config, opening, log)
  if (error || c.startTalentPending) return end('blocked', error ?? 'start-talent-pending')
  for (let wave = 1; wave <= config.to; wave++) {
    const { row, sample, finish } = observe(c, m, config.weapon, log)
    waves.push(row)
    let steps = 0
    while (c.state === 'play' && c.wavePhase !== 'rest' && steps < config.steps) {
      if (steps % reaction === 0) pilot(c, m, row.inputs, log)
      c.step(m.FIXED_STEP)
      sample()
      steps++
    }
    row.steps = steps
    finish()
    const victory = c.state === 'over' && c.victory && !c.endlessMode
    if (c.player.hp <= 0 || c.state === 'over' && !victory) return end('death', 'player-died')
    if (c.wavePhase !== 'rest') return steps === config.steps ? end('timeout', c.wavePhase) : end('blocked', c.state)
    if (m.isBossWave(wave) && !row.boss?.zero) return end('blocked', row.boss ? 'boss-not-zero' : 'boss-not-seen')
    if (!row.clear || !row.report) return end('blocked', 'missing-clear-or-report')
    completed = wave
    if (victory) {
      row.victory = true
      if (wave === config.to) return end('victory')
      if (!c.continueEndless()) return end('blocked', 'continue-endless-rejected')
      row.grantedAttributes = c.attrGrantedThisWave
    }
    const failure = choose(c, m, config, row.choices, log)
    row.counts = counts(row.choices)
    row.afterChoices = snapshot(c, m, config.weapon)
    if (failure || c.bpMode !== 'rest') return end('blocked', failure ?? 'missing-report-panel')
    if (wave === config.to) return end('reached')
    if (!c.startNextWave() || c.waveN !== wave + 1) return end('blocked', 'next-wave-rejected')
  }
  throw new Error('波次调度越界')
}

export async function run(runtime, o, { seed, trace }) {
  const weapon = o.one('weapon', Object.keys(weapons), 'charged')
  const m = await rules(runtime.load, weapon)
  const timeout = o.num('timeout', 180, m.FIXED_STEP, 3600)
  const steps = Math.round(timeout / m.FIXED_STEP)
  requireThat(Math.abs(steps * m.FIXED_STEP - timeout) < 1e-8, '单波超时需对齐 1/60 秒')
  const config = { weapon, pilot: o.one('pilot', ['basic','evade'], 'evade'),
    tier: o.int('tier', 0, 0, m.MAX_DIFFICULTY_TIER), tax: o.flag('tax'),
    to: o.int('to', m.STANDARD_VICTORY_WAVE, 1, 1000), timeout, steps, reaction, survival: o.int('survival', 20, 20, 30) }
  requireThat([20, 30].includes(config.survival), '生存占比只接受 20 或 30')
  requireThat(!o.has('seeds') || !o.has('seed'), '--seed 和 --seeds 二选一')
  const seeds = o.list('seeds', String(seed)).map(v => number(v, 'seeds', 0, 0xffffffff, true))
  requireThat(seeds.length <= 100 && new Set(seeds).size === seeds.length, '最多 100 个互异种子')
  o.done()
  const runs = seeds.map(value => simulate(runtime, m, config, value, trace))
  const outcomes = {}
  for (const r of runs) outcomes[r.status] = (outcomes[r.status] ?? 0) + 1
  const lines = runs.map(r => {
    const boss = r.waves.filter(w => w.boss).map(w => 'W' + w.wave + '本体秒(玩家/敌方)=' +
      (w.boss.ttk ? w.boss.ttk.player + '/' + w.boss.ttk.enemy : '未归零')).join(' ')
    return '种子' + r.seed + ' ' + r.status + (r.reason ? '(' + r.reason + ')' : '') +
      ' 完成' + r.completed + '波 人物Lv' + r.final.level + ' HP' + r.final.hp + '/' + r.final.maxHp +
      ' 属性' + r.counts.attribute + ' 天赋' + r.counts.talent + ' ' + boss
  })
  return { config, outcomes, runs, summary: weapon + ' ' + config.pilot + ' T' + config.tier + ' 目标W' + config.to + '\n' + lines.join('\n'),
    note: '受控新局，选卡不耗时。死亡和超时保留在分母中，同种子跨武器掉落可能不同。逐波与窗口口径见 SKILL.md。' }
}
