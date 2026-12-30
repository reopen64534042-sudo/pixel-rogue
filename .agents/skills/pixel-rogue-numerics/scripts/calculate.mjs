import { readFileSync } from 'node:fs'
import { options, requireThat, withRuntime } from './runtime.mjs'
import { hit } from './hit.mjs'
import { heal, incoming } from './survival.mjs'
import { card, growth, rest } from './growth.mjs'
import { target } from './target.mjs'
import { run } from './run.mjs'

const handlers = { hit, incoming, heal, growth, card, rest, target, run }
const help = `用法：node .agents/skills/pixel-rogue-numerics/scripts/calculate.mjs 模式 [--参数 值] [--seed 1] [--trace] [--json]
模式和单位：数值均为点数，比率 0.1 表示 10%，时间用秒，等级和波次从 1 起。
构筑：--weapon charged|laser|missile|staff|domain|katana|greatsword --level 人物等级 --wave 波次 --tier 0..5
      --talents 名称,名称 --attrs attack:2,fireRate:0.035 --tax --score 品质偏离
hit   --enemy slime [--elite] [--hp 血量] [--profile 攻击键] [--raw 原伤 | --attack 攻击]
      --type 属性 --form 形式 --features slash,impact --skill 技能ID --paired 副属性 --kind hit|dot
      --crit --crit-mul 倍率 --global 比率 --type-bonus 比率 --form-bonus 比率 --skill-bonus 比率
      --feature-bonus slash+impact:0.2 --types-bonus fire+frost:0.2 --material slash:0.15
      --armor 护甲 --armor-pen 比率 --shred 点数 --shred-ratio 比率 --resist 抗性比率 --resist-pen 比率 --reduce 比率
      --tough 比率 --direction front|back|center --precision preserve-float|round-min-one --reverse
      --weapon-level 等级（强化弹、激光、导弹） --seconds 主束有效照射 --distance-ratio 射程占比（距离天赋）
target 静靶 --enemy slime [--elite] --count 数量 --distance 像素 --spacing 纵向间隔 --hp 单靶生命
      --armor 护甲 --tough 比率 --resist 全抗 --resistances fire:0.2,frost:0.1 --no-material --direction front|back
      --attack 面板攻击 --global 全局增伤 --player-hp 当前生命 --critical off|normal --seconds 30 --max-steps 步数
      --weapon-level 等级 --weapon-xp 本级经验 --upgrades 升级键,升级键 --elements fire,frost,lightning,fire
      --shot-counter 已计数发数 --loaded 另装强化弹 --iai-stacks 起始势 --skill-steps 主动技步号,步号
      --windows 3,10,20 --seeds 1,2,3 （与 --seed 二选一）
incoming --enemy slime [--elite] [--profile contact] [--raw 原伤] --type 属性 --kind hit|dot
      或 --enemy boss_three --wave 30 --profile boss-charge （首领本体直击）
      --hp 当前 --max-hp 上限 --armor 护甲 --resist 抗性比率 --tough 比率 --layers 次数盾 --protection 保护秒
      --mage-shield 法师盾 --domain-shield 领域盾 --wind-shield 引风盾 --weapon-level 太刀等级 --dodge 比率 --unyielding
heal  --hp 当前 --max-hp 上限 --mode direct --amount 基础治疗 | --mode rest --regen 每秒回复
      或 --mode lifesteal --loss 有效损血 --rate 吸血率 --coefficient 招式倍率 --used 一秒内实回
growth --track player|武器名 --level 当前等级 --xp 当前条经验 --to 目标等级（太刀也可用 --total 累计经验）
      可选 --rate 净经验每秒 | --per-event 每次净经验 [--every 间隔 --first 首次秒] | --events 1:3,2:4
card  构筑参数 [--blessings 祝福数] [--choices attack:0,defense:1]，品质普通到传奇为 0..3
      指定候选时可用 --draw-rules legacy|v5 --draw-level 等级 --value-rules legacy|v5 --domain-room 旧领域剩余空间
rest  --weapon 武器 --wave 已进入的休整波 --emblems 总徽记 --drops 本波普通掉落数
run   受控新局 --weapon 武器 --tier 0..5 --to 结束波次 --timeout 单波秒数 --survival 20|30 [--tax] [--pilot evade|basic]
      --seed 1 或 --seeds 1,2,3，默认 T0 纯净无税，到第 30 波，每波最多 180 秒，二成生存
批量：用 --batch 文件.json 或 --batch -（标准输入）替代模式，内容为对象数组，字段 modeName 指定模式，
      其余字段用去掉 -- 的参数名，列表用逗号字符串。各样本单独设置 seed。详见 SKILL.md。`

function parse(args) {
  const fields = Object.create(null)
  const flags = new Set(['json', 'trace', 'elite', 'crit', 'tax', 'reverse', 'unyielding', 'loaded', 'no-material'])
  const modeName = args[0]?.startsWith('--') ? undefined : args.shift()
  while (args.length) {
    const option = args.shift()
    requireThat(/^--[a-z][a-z0-9-]*$/.test(option), '需要 --参数 值，收到 ' + option)
    const key = option.slice(2)
    requireThat(!Object.hasOwn(fields, key), '重复参数 ' + option)
    if (flags.has(key)) fields[key] = true
    else {
      requireThat(args.length && !args[0].startsWith('--'), '缺少参数值 ' + option)
      fields[key] = args.shift()
    }
  }
  const { json, trace, batch, ...input } = fields
  if (batch === undefined) return { json, trace, samples: [{ ...input, modeName }] }
  requireThat(!modeName && !Object.keys(input).length, '批量模式只接受 --json 和 --trace')
  const samples = JSON.parse(readFileSync(batch === '-' ? 0 : batch, 'utf8').replace(/^\uFEFF/, ''))
  requireThat(Array.isArray(samples) && samples.length > 0 && samples.length <= 1000, '批量需要 1 至 1000 个样本')
  return { json, trace, samples, batch: true }
}

async function calculate(runtime, input, includeTrace) {
  const o = options(input)
  const modeName = o.one('modeName', Object.keys(handlers))
  const seed = o.int('seed', 1, 0, 0xffffffff)
  runtime.reset(seed)
  const result = await handlers[modeName](runtime, o, { seed, trace: !!includeTrace })
  o.done()
  if (!includeTrace) delete result.trace
  result.summary = result.summary.replace(/-?\d+\.\d+(?:e[+-]?\d+)?/gi, token => {
    const n = Number(token)
    return String(Number(Math.abs(n) < 0.001 ? n.toPrecision(3) : n.toFixed(3)))
  })
  return { version: runtime.version, seed, input, ...result }
}

async function main(args) {
  if (!args.length || args.length === 1 && args[0] === '--help') return console.log(help)
  const { json, trace, samples, batch } = parse(args)
  const results = await withRuntime(async runtime => {
    const rows = []
    for (const sample of samples) {
      try { rows.push(await calculate(runtime, sample, trace)) }
      catch (error) { throw new Error('样本 ' + (rows.length + 1) + '：' + error.message, { cause: error }) }
    }
    return rows
  })
  const encoded = JSON.stringify(batch ? results : results[0], (key, value) => {
    requireThat(typeof value !== 'number' || Number.isFinite(value), '结果非有限 ' + key)
    return value
  })
  if (json) return console.log(encoded)
  for (const row of results) {
    console.log(row.version, 'seed=' + row.seed, row.summary)
    if (row.note) console.log(row.note)
    if (trace) console.log(JSON.stringify(row, null, 2))
  }
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
