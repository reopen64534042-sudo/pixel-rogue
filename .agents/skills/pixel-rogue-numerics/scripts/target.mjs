import { number, requireThat } from './runtime.mjs'
import { setup } from './targetSetup.mjs'
import { observe } from './targetObserver.mjs'

async function rules(load) {
  const names = ['FixedClock', 'CombatInput', 'CombatStats', 'DamageMath', 'Stagger', 'Simulation',
    'PlayerSystem', 'AttackSystem', 'MageSystem', 'DomainSystem', 'ElementSystem', 'MeleeSystem',
    'ProjectileSystem', 'EffectsSystem', 'BossSystem', 'WarriorSystem', 'KatanaShadow']
  const modules = {}
  for (const name of names) Object.assign(modules, await load('core/' + name))
  return modules
}

// 对照 Simulation.update。只推进玩家、武器和必要的敌方计时，首领转阶段沿用原倒计时。
function step(fixture, m, observer, input) {
  const { core: c, targets } = fixture
  const dt = m.FIXED_STEP
  c.mageVisualEvents = []
  c.weaponEvents = []
  c.enemyVisualEvents = []
  c.combatStep = Math.round((c.time + dt) / dt)
  const old = observer.before()
  if (input.has(c.combatStep)) {
    const ready = m.canUseSkill(c)
    c.combatInput.press(c, 'skill')
    observer.emit({ kind: 'input', action: 'skill', ready })
    if (ready) observer.count.activeUses++
  }
  const motion = c.combatInput.consume(c)
  c.time += dt
  c.enemyTime += dt
  const { x, y } = c.player
  m.updatePlayer.call(c, dt, motion)
  c.webs.update(c.player, x, y, dt, dt, c.mirrorActive, c.magePhaseT > 0)
  if (c.katanaShadows.length) m.updateKatanaShadows(c)
  c.ultimate.shadow?.resolve(c)
  m.syncPlayerCamera(c, dt)
  m.updateAttacks.call(c, dt)
  m.updateMageCasting.call(c, dt)
  m.updateDomain.call(c, dt)
  m.updateMageElements.call(c, dt)
  m.updateMelee.call(c, dt)
  requireThat(!m.updateProjectiles.call(c, dt, dt), '静靶出现敌方投射物中断')
  if (c.bossState?.action === 'transition') {
    c.bossState.summonedThrough = c.bossState.phase
    m.updateBosses(c, dt)
  } else {
    for (const e of targets) if (!e.dead) {
      m.tickDefenseReductions(e, dt)
      e.flash = Math.max(0, e.flash - dt)
      e.slowT = Math.max(0, e.slowT - dt)
    }
  }
  c.enemies = c.enemies.filter(e => !e.dead)
  c.ultimate.update(c, dt)
  m.advanceBossOpening(c, dt)
  m.updateEffects.call(c, dt)
  observer.after(old)
}

function range(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return { min: sorted[0], median: (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2, max: sorted.at(-1) }
}

function distinct(values, label) {
  requireThat(new Set(values).size === values.length, label + ' 不允许重复')
  return new Set(values)
}

async function simulate(runtime, o, m, config, seed, trace) {
  runtime.reset(seed)
  const fixture = await setup(runtime, o)
  const { core, weapon, targets, context } = fixture
  const { limit, requested, windows } = config
  if (weapon === 'katana') {
    core.warriorIaiStacks = o.int('iai-stacks', 0, 0, m.warriorIaiCap(core))
    context.iaiStacks = core.warriorIaiStacks
  }
  const input = m.weaponSkill(core) ? distinct(o.list('skill-steps').map(v =>
    number(v, 'skill-steps', 1, limit, true)), '主动技输入') : new Set()
  o.done()
  const observer = observe(fixture, m, trace)
  const samples = []
  for (let i = 1; i <= limit; i++) {
    step(fixture, m, observer, input)
    if (windows.has(i)) samples.push(observer.snapshot())
    if (targets.every(e => e.dead)) break
  }
  const result = observer.finish()
  for (const i of windows) if (i > result.step) samples.push({ step: i, unavailable: '已全部击杀' })
  const status = result.ttk ? 'killed' : limit < requested ? 'step-limit' : 'timeout'
  return { seed, context, status, requestedSteps: requested, limit, ...result, windows: samples,
    inputsNotReached: [...input].filter(i => i > result.step) }
}

export async function target(runtime, o, { seed, trace }) {
  const m = await rules(runtime.load)
  const steps = seconds => {
    const exact = seconds / m.FIXED_STEP
    requireThat(Math.abs(exact - Math.round(exact)) < 1e-8, '时间需对齐固定步 1/60 秒')
    return Math.round(exact)
  }
  const requested = steps(o.num('seconds', 30, m.FIXED_STEP, 3600))
  const limit = Math.min(requested, o.int('max-steps', requested, 1, 216000))
  const windows = distinct(o.list('windows').map(v => steps(number(v, 'windows', m.FIXED_STEP, limit * m.FIXED_STEP))), '窗口')
  requireThat(!o.has('seeds') || !o.has('seed'), '--seed 和 --seeds 二选一')
  const seeds = distinct(o.list('seeds', String(seed)).map(v => number(v, 'seeds', 0, 0xffffffff, true)), '种子')
  requireThat(seeds.size <= 100 && limit * seeds.size <= 1000000, '最多 100 个种子、合计 100 万步')
  const runs = []
  for (const value of seeds) runs.push(await simulate(runtime, o, m, { limit, requested, windows }, value, trace))
  const note = '静靶固定坐标，隔离刷怪、敌方行动、掉落、拾取和自然回复。保留武器成长、吸血和首领转场，跳过入场与召唤。DPS 从第 1 步计至全灭或截止。'
  const first = runs[0]
  if (runs.length === 1) {
    const timing = stamp => stamp ? stamp.seconds + ' 秒' : '无'
    return { ...first, note, summary: [first.context.weapon, first.context.targets.length + ' 靶',
      first.ttk ? '全灭 ' + timing(first.ttk) : '截止 ' + first.seconds + ' 秒，剩 ' + first.alive + ' 靶',
      '首次出手', timing(first.firstAttack), '首中', timing(first.firstHit), first.rounds + ' 轮',
      first.projectiles + ' 枚', first.hits + ' 次有效命中', '结算', first.settled, '有效', first.effective,
      '溢出', first.overflow, '有效 DPS', first.effectiveDps, '实回', first.healed].join(' ') }
  }
  const successes = runs.filter(r => r.ttk)
  const ttk = range(successes.map(r => r.ttk.seconds))
  const dps = range(runs.map(r => r.effectiveDps))
  const traces = trace ? runs.map(r => ({ seed: r.seed, events: r.trace })) : undefined
  for (const run of runs) delete run.trace
  return { seed: [...seeds], summary: first.context.weapon + ' 全灭 ' + successes.length + '/' + runs.length
      + (ttk ? '，成功用时中位数 ' + ttk.median + ' 秒，范围 ' + ttk.min + '–' + ttk.max + ' 秒' : '')
      + '，全样本有效 DPS 中位数 ' + dps.median,
    successes: successes.length, failures: runs.length - successes.length, ttk, effectiveDps: dps,
    healed: range(runs.map(r => r.healed)), runs, trace: traces, note }
}
