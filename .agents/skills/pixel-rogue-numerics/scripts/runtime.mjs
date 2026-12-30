import { fileURLToPath } from 'node:url'

export function requireThat(condition, message) {
  if (!condition) throw new Error(message)
}

export function number(value, name, min = 0, max = 1e12, integer = false) {
  const numeric = typeof value === 'number' ||
    (typeof value === 'string' && /^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value))
  const n = numeric ? Number(value) : NaN
  requireThat(Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isSafeInteger(n)),
    name + ' 需要 ' + min + ' 到 ' + max + (integer ? ' 的整数' : ' 的有限数字'))
  return n
}

// 只有实际参与当前分支计算的参数才会被消费。
export function options(input) {
  requireThat(input && typeof input === 'object' && !Array.isArray(input), '每个样本必须是对象')
  const unused = new Set(Object.keys(input))
  const has = k => Object.hasOwn(input, k)
  const get = (k, fallback) => {
    unused.delete(k)
    if (!has(k)) return fallback
    const v = input[k]
    requireThat(typeof v === 'boolean' || typeof v === 'number' ||
      (typeof v === 'string' && v.trim() && v === v.trim()), '非法参数 ' + k)
    return v
  }
  const one = (k, choices, fallback) => {
    const value = get(k, fallback)
    requireThat(choices.includes(value), k + ' 可选 ' + choices.join(', '))
    return value
  }
  const list = (k, fallback = '') => {
    const value = get(k, fallback)
    requireThat(typeof value === 'string', k + ' 请用逗号分隔')
    return value ? value.split(',') : []
  }
  return { has, get, one, list,
    num: (k, fallback, min, max) => number(get(k, fallback), k, min, max),
    int: (k, fallback, min = 0, max = 100000) => number(get(k, fallback), k, min, max, true),
    flag: k => [true, 'true'].includes(one(k, [true, false, 'true', 'false'], false)),
    done: () => requireThat(!unused.size, '未知、冲突或当前模式不适用的参数 ' + [...unused].join(', ')),
  }
}

function seeded(seed) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

export async function withRuntime(execute) {
  const originalEnv = process.env.NODE_ENV
  const originalRandom = Math.random
  let server, restore
  try {
    process.env.NODE_ENV = 'production'
    const { createServer } = await import('vite')
    const optimizeDeps = { noDiscovery: true, include: [] }
    server = await createServer({
      root: fileURLToPath(new URL('../../../../', import.meta.url)),
      mode: 'production', configFile: false, envDir: false, appType: 'custom',
      server: { middlewareMode: true, hmr: false, ws: false, watch: null, preTransformRequests: false },
      optimizeDeps, ssr: { optimizeDeps }, logLevel: 'error',
    })
    const module = path => server.ssrLoadModule('/src/' + path + '.ts')
    const load = path => module('game/' + path)
    const backend = await module('services/SaveBackend')
    const previous = backend.getSaveBackend()
    restore = () => backend.registerSaveBackend(previous)
    function reset(seed) {
      Math.random = seeded(number(seed, 'seed', 0, 0xffffffff, true))
      const data = new Map()
      backend.registerSaveBackend({
        kind: 'memory', getItem: k => data.get(k) ?? null,
        setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k),
      })
    }
    reset(1)
    const flags = await load('data/katanaRework')
    requireThat(server.config.isProduction && server.config.env.PROD && !server.config.env.DEV &&
      flags.KATANA_BRANCHING_ENABLED === false && flags.SHADOW_PRACTICE_ENABLED === false,
      '生产环境或太刀开关与预期不符，请核对当前源码')
    const { GameCore } = await load('core/GameCore')
    const { CURRENT_VERSION: version } = await load('data/changelog')
    return await execute({ load, GameCore, reset, version })
  } finally {
    Math.random = originalRandom
    try { restore?.() } finally {
      try { await server?.close() } finally {
        if (originalEnv === undefined) delete process.env.NODE_ENV
        else process.env.NODE_ENV = originalEnv
      }
    }
  }
}

export const weapons = {
  charged: ['shooter', undefined, 'charged'], laser: ['shooter', undefined, 'laser'],
  missile: ['shooter', undefined, 'missile'], staff: ['mage', undefined, undefined, 'arcane'],
  domain: ['mage', undefined, undefined, 'domain'], katana: ['warrior', 'katana'],
  greatsword: ['warrior', 'greatsword'],
}

export async function player(runtime, o, mode, fallback = 'charged', equip) {
  const { load, GameCore } = runtime
  const weapon = o.one('weapon', Object.keys(weapons), fallback)
  const [prof, style, gun, magic] = weapons[weapon]
  const level = o.int('level', 1, 1)
  const wave = mode === 'heal' || mode === 'incoming' || mode === 'hit' || mode === 'card' || mode === 'target'
    ? o.int('wave', 1, 1) : 1
  const { MAX_DIFFICULTY_TIER } = await load('data/difficulty')
  const tier = o.int('tier', 0, 0, MAX_DIFFICULTY_TIER)
  const tax = mode !== 'heal' && o.flag('tax')
  const core = new GameCore()
  core.audio.muted = true
  core.startGame(prof, style, gun, magic, tier, tax)
  requireThat(core.state === 'play', '无法建立独立对局')
  core.waveN = wave
  const p = core.player
  p.lvl = level
  p.xpNext = (await load('data/growthRules')).xpRequired('player', level, 'v5')
  core.recompute()
  const offers = await load('core/growth/AttributeOffers')
  const projection = await load('core/growth/AttributeProjection')
  const defs = (await load('core/AttributeSystem')).ATTR_DEFS.filter(d => offers.compatible(d, core))
  for (const item of o.list('attrs')) {
    const [stat, amount, ...rest] = item.split(':')
    const def = defs.find(d => d.stat === stat)
    requireThat(def && !rest.length, '属性来源不兼容 ' + item)
    core.attributePicks.push({ stat, stage: def.stage, value: number(amount, item, 0, 100000) })
  }
  core.recompute()
  if (equip) await equip(core, weapon)
  const { UPGRADES } = await load('data/talents/index')
  for (const name of o.list('talents')) {
    const talent = UPGRADES.find(t => t.n === name && core.canOffer(t))
    requireThat(talent && core.learnTalent(talent), '当前构筑或前置不允许学习 ' + name)
  }
  core.recompute()
  p.hp = p.maxhp
  if (tax || mode === 'card') core.qualityScore = o.num('score', 0, -1e6, 1e6)
  return { core, p, offers, projection, defs, weapon,
    context: { prof, weapon, level, wave, tier, tax, score: core.qualityScore, picks: [...p.picks],
      attributes: core.attributePicks, attack: p.damage, maxHp: p.maxhp } }
}

export async function spawn(load, core, o) {
  const { ETYPES } = await load('data/enemies')
  const id = o.one('enemy', Object.keys(ETYPES), 'slime')
  if (id === 'boss_three') {
    requireThat(core.waveN % 10 === 0, '首领请指定每十波的首领波')
    const { spawnBoss } = await load('core/BossSystem')
    spawnBoss(core)
    return core.bossState.enemy
  }
  return core.spawnEnemy(id, o.flag('elite'))
}
