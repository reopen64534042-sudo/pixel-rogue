const priority = {
  charged: ['快速装填', '贯穿标记', '超载装填', '深痕', '处决', '齐射', '贯穿轨迹'],
  laser: ['锁相', '热穿', '熔断', '预热电池', '猎手接力'],
  missile: ['猎杀信标', '蜂巢弹舱', '弱点破译', '持续追击', '分导协同', '蜂群回收'],
  staff: ['第四拍', '轮转', '满印成势', '破法', '护咒壁', '相位', '镜像'],
  domain: ['引力核心', '坍缩理论', '静滞增幅', '裂界增幅', '禁锢', '引力护盾'],
  katana: ['雷光一闪', '居合·折返', '居合·残刃', '神速', '千刃'],
  greatsword: ['破甲', '剑气', '铁壁', '裂地', '碎盾反震', '三段斩', '跃击', '强袭'],
}
const elements = { first: 'fire', second: 'frost', third: 'lightning', grandmaster: 'frost' }
const offense = ['attack', 'globalDamageBonus', 'fireRate', 'critChance', 'critMultiplier', 'domainValue']
const survival = ['maxHp', 'defense']

function takeAttribute(c, m, config, choices, log) {
  const number = c.attributePicks.length + 1
  const defensive = (config.survival === 30 ? [2, 6, 10] : [2, 6]).includes((number - 1) % 10 + 1)
  const wanted = defensive ? survival : offense
  const candidates = () => c.attrChoices.flatMap((offer, index) => {
    const { valid, blessed } = m.resolveOffer(c, offer, c.attrQualityBoosts)
    const stat = offer.def.stat
    const rank = wanted.indexOf(stat)
    const score = (rank < 0 ? 0 : 100 - rank) + 2 * (offer.rarity + Number(blessed))
    return valid ? [{ index, stat, score, blessed, rarity: offer.rarity }] : []
  }).sort((a, b) => b.score - a.score)
  let offers = candidates()
  const refresh = defensive && !offers.some(o => survival.includes(o.stat)) && offers.some(o => o.stat === 'dodge')
  if (refresh) {
    log('refreshAttr', { offers })
    if (!c.refreshAttr()) return false
    offers = candidates()
  }
  const best = offers[0]
  log('attr', { number, offers })
  if (!best || !c.chooseAttr(best.index)) return false
  choices.push({ kind: 'attribute', number, defensive, refresh, matched: wanted.includes(best.stat),
    rarity: best.rarity, blessed: best.blessed, ...c.attributePicks.at(-1) })
  return true
}

function takeCard(c, m, config, choices, log) {
  if (c.blankKatanaChoice) {
    c.skipBlankKatanaChoice()
    choices.push({ kind: 'blank' })
    return true
  }
  const element = c.mageElementPickPending
  const kind = c.bpMode === 'box' ? 'box' : element ? 'element' : 'talent'
  const order = priority[config.weapon]
  const rank = name => {
    if (element) return m.elementOfChoice(name) === elements[element] ? 0 : 1
    const i = order.indexOf(name)
    return i < 0 ? 100 : i
  }
  const sorted = cards => cards.map(({ n }, index) => ({ name: n, index, rank: rank(n) })).sort((a,b) => a.rank - b.rank)
  let offers = sorted(c.slots.map(s => s.u))
  if (!offers.length) return false
  let replaced
  if (kind === 'talent' && config.weapon !== 'katana' && offers[0].rank === 100 && c.hasTalentReplacement()) {
    const last = offers.at(-1)
    if (!c.refreshSlot(last.index)) return false
    replaced = last.name
    offers = sorted(c.slots.map(s => s.u))
  }
  log(kind, { offers })
  const first = offers[0]
  if (!c.chooseSlot(first.index)) return false
  if (c.branchIndex !== null) {
    const branches = sorted(m.branchChoices(c, c.branchIndex))
    log('branch', { branches })
    if (!branches.length || !c.chooseSlot(branches[0].index)) return false
    choices.push({ kind, name: branches[0].name, from: first.name, replaced })
  } else choices.push({ kind, name: first.name, replaced, ...(element && { element, value: m.elementOfChoice(first.name) }) })
  return true
}

export function choose(c, m, config, choices, log) {
  for (let action = 0; action < 256; action++) {
    if (!c.bpMode || c.bpMode === 'rest') return null
    const ok = c.bpMode === 'attr' ? takeAttribute(c, m, config, choices, log)
      : ['level', 'box'].includes(c.bpMode) && takeCard(c, m, config, choices, log)
    if (!ok) return 'choice-rejected-' + c.bpMode
  }
  return 'menu-limit'
}
