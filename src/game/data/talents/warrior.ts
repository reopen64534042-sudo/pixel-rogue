import type { Player, Talent } from "../../core/types";
import { CONDITIONAL_DAMAGE } from "../combatBalance";
import { WARRIOR_BALANCE as WB, dashRechargeSeconds, warriorTriDashCd } from "../warriorBalance";

const tri = WB.triDash;
const triLeapEffect = `起跳至落地后 ${tri.leapInvulnT} 秒无敌，震晕非首领 ${tri.stunT} 秒。`;
const assaultRange = WB.leapRange * WB.leapRangeMul;
const lianShan = WB.lianShan;
const { qi, fissure } = WB.energyWaves;
const shield = WB.shieldChain;
const counter = WB.counterChain;
const { armorBreakStackCap, armorBreakBurstMul, armorBreakPct, armorBreakDuration } = CONDITIONAL_DAMAGE;
const armorBreak = `近战每命中同一目标 ${armorBreakStackCap} 次，末击伤害 +${Math.round((armorBreakBurstMul - 1) * 100)}%，随后减甲 ${armorBreakPct * 100}%，持续 ${armorBreakDuration} 秒。`;
const heavyBreak = `重斩命中后减甲 ${WB.heavyArmorBreakPct * 100}%，持续 ${WB.heavyArmorBreakT} 秒。`;
const sharedBreak = "「破甲」和「裂甲」的减甲不叠加，后触发的替换先前的效果。同一刀触发两者时，以「破甲」为准。";

function leapRecharge(dashMax: number): number {
  return dashRechargeSeconds({ dashMax, upCounts: { "跃击": 1 } });
}

function triSeconds(p: Player): number {
  return Number(warriorTriDashCd(p.dashMax, p.lvl).toFixed(1));
}

function triRecharge(p: Player): string {
  return `每段独立回充 ${triSeconds(p)} 秒`;
}

/** 选卡和已学详情只解释当前组合。图鉴继续通过 d 展示两条路线。 */
function triDashDescription(p: Player): string {
  const finish = p.upCounts["跃击"]
    ? `扇斩 ${tri.dmgMul1 * 100}% → 旋斩 ${tri.dmgMul3 * 100}% → 跃击 ${tri.leapDmgMul * 100}%。${triLeapEffect}`
    : `前两段各接 ${tri.dmgMul1 * 100}% 扇斩，末段接 ${tri.dmgMul3 * 100}% 旋斩。`;
  const growth = p.lvl < tri.cdFullLevel ? `，${tri.cdFullLevel} 级降至 ${p.dashMax} 秒` : "";
  return `冲刺可连用 3 次。${finish}${triRecharge(p)}${growth}。不影响普攻每 ${WB.heavyEvery} 刀一次的重斩。与「连闪」互斥。`;
}

function leapDescription(p: Player): string {
  const extra = p.upCounts["强袭"] ? assaultRange : WB.leapRange;
  const target = `锁定攻击距离 +${extra}px 内最密的敌群，无目标原地跳。`;
  if (p.upCounts["三段斩"]) {
    return `第二段改为 ${tri.dmgMul3 * 100}% 旋斩，第三段跃击 ${tri.leapDmgMul * 100}% 并击退周围敌人。` +
      `${triLeapEffect}${target}${triRecharge(p)}。`;
  }
  const bonus = p.upCounts["连闪"] ? `已学「连闪」，落地后 ${lianShan.critWindow} 秒内下一刀重斩，保留挥砍计数。` : "";
  return `冲刺改为跃击。蓄力 ${WB.leapWindup} 秒时仍会受伤，下落 ${WB.leapFall} 秒时无敌。落地造成 ${WB.leapDamageMul * 100}% 范围伤害并击退。${target}` +
    `每格回充 ${leapRecharge(p.dashMax)} 秒，比冲刺多 ${WB.leapRechargeExtra} 秒。${bonus}`;
}

/**
 * 战士池（S3b，基础可玩批次）。
 *
 * 太刀核心：
 * - 居合：势/居合斩/主动突进/命中攻速合并为 1 张核心；
 * - 连闪：冲刺充能/冷却/破空/锐势。
 *
 * 太刀可选增幅：流·初/续/极（只增幅居合）、一闪及其深化、残心；
 * 大剑自带重斩基础机制；破甲 → 剑气 → 裂地依次强化，铁壁 → 碎盾反震 → 重壁护盾链，入场三段斩/跃击/强袭；
 * 共享点缀：裂甲/破围；连斩归太刀；太刀反远程链（护刃/刃返/刃轮）与大剑反击链（荆棘重铠/血偿/不屈战魂）已接入。
 */
export const LIGHTNING_FLASH: Talent = {
  n: "雷光一闪", ico: "⚡", t: 1, cat: "核心", prof: "warrior", warriorStyle: "katana",
  max: 1, mech: 1,
  d: "居合造成伤害后自动追斩（" + WB.iai.flash.damageRatio * 100 + "%）。追斩造成伤害有 " +
    WB.iai.chain.chance * 100 + "% 概率续闪，击杀必续。最多再闪 " + WB.iai.chain.maxExtra +
    " 次，每次造成居合首段 " + WB.iai.chain.damageRatio * 100 + "% 的伤害。",
  pv: () => "极速流 · 自带连闪",
  cur: () => "极速流 · 方向引导追击，击杀必续",
  f: () => {},
};

export const WARRIOR_TALENTS: Talent[] = [
  LIGHTNING_FLASH,
  // ================= 太刀：流 =================
  {
    n: "流·初",
    ico: "🌊",
    t: 0,
    cat: "核心",
    slot: "流",
    layer: 1,
    prof: "warrior",
    warriorStyle: "katana",
    mech: 1,
    requires: "居合",
    d: "每次挥砍命中叠 1 层「流」（上限 5），每层 +3% 居合伤害；4 秒未命中清空。",
    max: 1,
    pv: () => "流 5 层 · 每层 +3% 居合伤害",
    f: () => {},
    cur: () => "挥砍命中叠流（增幅居合）",
  },
  {
    n: "流·续",
    ico: "🌊",
    t: 0,
    cat: "核心",
    slot: "流",
    layer: 2,
    prof: "warrior",
    warriorStyle: "katana",
    requires: "流·初",
    mech: 1,
    d: "流上限 10 层，每层额外 +2.5% 攻速；维持时间 6 秒。",
    max: 1,
    pv: () => "流 10 层 · 每层 +2.5% 攻速",
    f: () => {},
    cur: () => "流上限 10 · 维持 6 秒",
  },
  {
    n: "流·极",
    ico: "🌊",
    t: 0,
    cat: "核心",
    slot: "流",
    layer: 3,
    prof: "warrior",
    warriorStyle: "katana",
    requires: "流·续",
    mech: 1,
    d: "流上限 15；满 15 层后下一次居合斩消耗 10 层，本次伤害 +80%，命中后回复 5% 最大生命（受治疗效率影响）。",
    max: 1,
    pv: () => "15 层 · 居合 +80% · 回 5% 生命",
    f: () => {},
    cur: () => "满 15 层强化下次主动居合",
  },

  // ================= 太刀：居合 =================
  // 居合 L1–L3 合并为一张核心卡：一张卡就给出「移动或挥砍积势 → 主动居合」的完整爽感。
  {
    n: "居合",
    ico: "⚔️",
    t: 0,
    cat: "核心",
    slot: "居合",
    layer: 1,
    prof: "warrior",
    warriorStyle: "katana",
    mech: 1,
    d: `移动与普通挥砍命中共同积势（上限 8），每层移动距离从 90px 降至 50px（20 级封顶）。满势按冲刺键或居合键（默认 J），按住方向手动瞄准，松开方向自动瞄准最近可命中的敌人。突进 ${WB.iai.rushDist}px，持续 ${WB.iai.rushDuration} 秒，全程免伤。收刀后 ${WB.iai.contactGuardSeconds} 秒免疫接触伤害。路径上每个敌人受到一次 420% 伤害。首段造成伤害后，整套收刀起 1.5 秒内攻速 +50%，已学「流·初」时补 2 层流。未满势时普通冲刺按实际位移的 1/3 积势。`,
    max: 1,
    pv: () => "势 8 层 · 每层 90→50px · 420% 伤害 · 全路径斩击",
    f: () => {},
    cur: () => "移动/挥砍积势，满势按冲刺键/居合键释放居合",
  },
  {
    n: "一闪",
    ico: "⚡",
    t: 1,
    cat: "核心",
    slot: "居合",
    layer: 2,
    prof: "warrior",
    warriorStyle: "katana",
    requires: "居合",
    max: 1,
    mech: 1,
    d: `居合造成伤害后，自动向落点 ${WB.iai.flash.radius}px 内的敌人追加一次瞬闪，优先追斩移动方向上的首领、精英，否则优先新目标。落点尽量避开敌人。瞬闪全程免伤，沿途每个敌人各斩一次，伤害为本次居合的 ${WB.iai.flash.damageRatio * 100}%，不额外耗势。`,
    pv: () => "追斩 1 次 · 定向优先首领和精英",
    cur: () => "移动方向引导追击 · 沿途群斩",
    f: () => {},
  },
  {
    n: "居合·连闪",
    ico: "⚡",
    t: 1,
    cat: "核心",
    slot: "居合",
    layer: 3,
    prof: "warrior",
    warriorStyle: "katana",
    requires: "一闪",
    mech: 1,
    max: 1,
    d: `一闪和连闪均斩中沿途敌人。每段造成伤害后，有 ${WB.iai.chain.chance * 100}% 概率再闪一次，沿途击杀必续，每段只判一次。每次居合最多额外连闪 ${WB.iai.chain.maxExtra} 次，每段造成居合伤害的 ${WB.iai.flash.damageRatio * 100}%。每段可用方向引导，无目标时收刀。`,
    pv: () => `击杀必续 · 最多额外 ${WB.iai.chain.maxExtra} 闪`,
    cur: () => `命中续闪 ${WB.iai.chain.chance * 100}% · 击杀必续`,
    f: () => {},
  },
  {
    n: "居合·折返",
    ico: "↩",
    t: 1,
    cat: "核心",
    slot: "居合",
    layer: 3,
    prof: "warrior",
    warriorStyle: "katana",
    requires: "一闪",
    mech: 1,
    max: 1,
    d: "居合首段造成伤害即触发五芒星斩，有追击时等追击结束再发动。残影在 0.40 秒内连斩五笔并回到原点，期间免伤。每笔造成居合首段 25% 的伤害，每敌最多 3 次。造成伤害返 1 层势。星斩不暴击、不吸血。",
    pv: () => "五芒星斩 · 五笔闭合 · 命中返势",
    cur: () => "五笔各 25% · 每敌最多三次 · 返 1 层势",
    f: () => {},
  },
  {
    n: "居合·残刃",
    ico: "⚔️",
    t: 1,
    cat: "核心",
    slot: "居合",
    layer: 3,
    prof: "warrior",
    warriorStyle: "katana",
    requires: "一闪",
    mech: 1,
    max: 1,
    d: `居合首段和每次追击各留下一道刀痕。每段结束 ${WB.iai.afterblade.delay} 秒后，刀痕斩中此时仍在或刚进入路径的敌人，造成该段 ${WB.iai.afterblade.damageRatio * 100}% 的伤害。若触发折返，整套刀痕改为归位 0.09 秒后同时再斩，星形部分每敌最多三笔。不暴击、不吸血，不触发续闪或返势。`,
    pv: () => `每段留痕 · ${WB.iai.afterblade.delay} 秒后再斩`,
    cur: () => `残刃伤害为该段的 ${WB.iai.afterblade.damageRatio * 100}%`,
    f: () => {},
  },

  // ================= 太刀：反远程链 =================
  {
    n: "护刃",
    ico: "🔪",
    t: 0,
    cat: "防御",
    slot: "反远程",
    layer: 1,
    prof: "warrior",
    warriorStyle: "katana",
    mech: 1,
    d: "获得 1 把环绕飞刃，接触敌人造成 60% 近战伤害。",
    max: 1,
    pv: () => "环绕飞刃 1 把 · 60% 近战伤害",
    f: (p) => {
      p.orbit += 1;
    },
    cur: (p) => `飞刃 ${p.orbit} 把`,
  },
  {
    n: "刃返",
    ico: "↩️",
    t: 1,
    cat: "防御",
    slot: "反远程",
    layer: 2,
    prof: "warrior",
    warriorStyle: "katana",
    requires: "护刃",
    mech: 1,
    d: "飞刃 +2 把（共 3 把）；飞刃可反弹敌方弹幕，反弹伤害 = 弹幕伤害 + 50% 近战伤害。",
    max: 1,
    pv: () => "飞刃 3 把 · 弹幕反弹 + 50% 近战",
    f: (p) => {
      p.orbit += 2;
      p.bladeReflect = 1;
    },
    cur: (p) => `飞刃 ${p.orbit} 把 · 可反弹弹幕`,
  },
  {
    n: "刃轮",
    ico: "🌀",
    t: 2,
    cat: "防御",
    slot: "反远程",
    layer: 3,
    prof: "warrior",
    warriorStyle: "katana",
    requires: "刃返",
    mech: 1,
    d: "飞刃 +2 把（共 5 把）；环绕更快、刀身更长（攻击与反弹范围 +4px）；每次飞刃命中回复 0.8% 最大生命。",
    max: 1,
    pv: () => "飞刃 5 把 · 加速加长 · 命中回 0.8% 生命",
    f: (p) => {
      p.orbit += 2;
    },
    cur: (p) => `飞刃 ${p.orbit} 把 · 刃轮加速回血`,
  },

  // ================= 大剑：重斩链 =================
  // 重斩是大剑基础机制（每第 3 下自动触发），不再占卡位；
  // 破甲/剑气/裂地依次强化它。
  {
    n: "破甲",
    ico: "🪓",
    t: 0,
    cat: "核心",
    slot: "重斩",
    layer: 1,
    prof: "warrior",
    warriorStyle: "greatsword",
    mech: 1,
    d: `${heavyBreak}学会后可选「剑气」。${sharedBreak}`,
    max: 1,
    pv: (p) => heavyBreak + (p.upCounts["裂甲"] ? "与「裂甲」不叠加。" : ""),
    f: () => {},
    cur: () => "重斩附带破甲",
  },
  {
    n: "剑气",
    ico: "🗡️",
    t: 0,
    cat: "核心",
    slot: "重斩",
    layer: 2,
    prof: "warrior",
    warriorStyle: "greatsword",
    requires: "破甲",
    mech: 1,
    d: `自动锁敌距离变为 ${qi.targetRangeMul} 倍，挥砍范围不变。重斩即使挥空，也会向前发出一道剑气。剑气飞行约 ${Math.round(qi.speed * qi.life / 10) * 10}px，可穿透多个敌人，造成 ${qi.dmgMul * 100}% 伤害并强力击退。`,
    max: 1,
    pv: () => `锁敌距离 ×${qi.targetRangeMul}，挥砍范围不变。重斩发出 ${qi.dmgMul * 100}% 伤害的穿透剑气。`,
    f: () => {},
    cur: () => "重斩后放出平推剑气",
  },
  {
    n: "裂地",
    ico: "🌋",
    t: 0,
    cat: "核心",
    slot: "重斩",
    layer: 3,
    prof: "warrior",
    warriorStyle: "greatsword",
    requires: "剑气",
    mech: 1,
    d: `重斩的正面剑气改为向四个斜角发射。每个敌人最多受到一次 ${fissure.dmgMul * 100}% 伤害和强击退，非首领眩晕 ${fissure.stunT} 秒。对已被「破甲」或「裂甲」降低护甲的目标，剑气伤害 +${fissure.armorBonus * 100}%。`,
    max: 1,
    pv: () => `改发四道斜向剑气，每个敌人只中一次。伤害 ${fissure.dmgMul * 100}%，晕非首领 ${fissure.stunT} 秒。`,
    f: () => {},
    cur: () => "重斩后四方强化剑气",
  },

  // ================= 大剑：护盾链 =================
  {
    n: "铁壁",
    ico: "🧱",
    t: 0,
    cat: "防御",
    slot: "护盾",
    layer: 1,
    prof: "warrior",
    warriorStyle: "greatsword",
    excludes: ["荆棘重铠"],
    mech: 1,
    d: `获得 1 层护盾，上限 +1。每波开始至少有 1 层。每层抵挡一次伤害，消耗后 ${shield.rebuild} 秒恢复 1 层。与「荆棘重铠」互斥。`,
    max: 1,
    pv: () => `开波至少 1 层盾，可挡一次伤害，${shield.rebuild} 秒恢复。与「荆棘重铠」互斥。`,
    f: () => {},
    cur: (p) => `护盾 ${p.shield}/${p.shieldMax} 层`,
  },
  {
    n: "碎盾反震",
    ico: "💥",
    t: 1,
    cat: "防御",
    slot: "护盾",
    layer: 2,
    prof: "warrior",
    warriorStyle: "greatsword",
    requires: "铁壁",
    mech: 1,
    d: `获得 1 层护盾，上限 +1。每消耗 1 层，对 80px 内敌人造成 ${shield.shockDmgMul * 100}% 近战伤害，非首领眩晕 ${shield.shockStunT} 秒。再次消耗护盾时，恢复时间重新计算。`,
    max: 1,
    pv: () => `护盾上限 +1。破盾对周围造成 ${shield.shockDmgMul * 100}% 伤害，非首领眩晕 ${shield.shockStunT} 秒。`,
    f: () => {},
    cur: () => "护盾破裂时反震并眩晕",
  },
  {
    n: "重壁",
    ico: "🏰",
    t: 2,
    cat: "防御",
    slot: "护盾",
    layer: 3,
    prof: "warrior",
    warriorStyle: "greatsword",
    requires: "碎盾反震",
    mech: 1,
    d: `获得 1 层护盾，上限升至 3 层。护盾抵挡伤害时有 ${shield.guardChance * 100}% 概率不消耗护盾，此时不会触发反震。每层恢复时间减少 ${shield.rebuildCut} 秒。`,
    max: 1,
    pv: () => `护盾上限 3 层，恢复快 ${shield.rebuildCut} 秒。挡伤时有 ${shield.guardChance * 100}% 概率不消耗护盾。`,
    f: () => {},
    cur: () => "护盾上限提升，概率保全，恢复加快",
  },

  // ================= 大剑：反击链 =================
  {
    n: "荆棘重铠",
    ico: "🌵",
    t: 0,
    cat: "防御",
    slot: "反击",
    layer: 1,
    prof: "warrior",
    warriorStyle: "greatsword",
    excludes: ["铁壁"],
    mech: 1,
    d: `被敌人近身碰伤时，向它反弹相当于你近战伤害 ${counter.thornsMeleeMul * 100}% 的伤害。反伤不会暴击。与「铁壁」互斥。`,
    max: 1,
    pv: () => `被敌人碰伤时，反弹自身近战伤害的 ${counter.thornsMeleeMul * 100}%。与「铁壁」互斥。`,
    f: () => {},
    cur: (p) =>
      `反伤 ${Math.round(p.damage * WB.counterChain.thornsMeleeMul)} 点`,
  },
  {
    n: "血偿",
    ico: "🩸",
    t: 1,
    cat: "防御",
    slot: "反击",
    layer: 2,
    prof: "warrior",
    warriorStyle: "greatsword",
    requires: "荆棘重铠",
    mech: 1,
    d: `受伤掉血后，近战伤害每层 +${counter.bloodDebtPerStack * 100}%，最多 ${counter.bloodDebtMaxStacks} 层。再次受伤会叠层，并将持续时间刷新到 ${counter.bloodDebtT} 秒。`,
    max: 1,
    pv: () => `掉血后 ${counter.bloodDebtT} 秒内近战伤害 +${counter.bloodDebtPerStack * 100}%，最多 ${counter.bloodDebtMaxStacks} 层。`,
    f: () => {},
    cur: () => "受伤后短时强化挥砍",
  },
  {
    n: "不屈战魂",
    ico: "🏅",
    t: 2,
    cat: "防御",
    slot: "反击",
    layer: 3,
    prof: "warrior",
    warriorStyle: "greatsword",
    requires: "血偿",
    mech: 1,
    d: "每波一次，受到致命伤害时免死，生命回到最大生命的 20%。",
    max: 1,
    pv: () => "每波可免死 1 次，生命恢复到上限的 20%。",
    // nd 由 TalentStatSources 声明；f 保持空操作，避免 recompute 重放。
    f: () => {},
    cur: (p) => `每波一次免死 · ${p.ndUsed ? "本波已触发" : "本波可用"}`,
  },

  // ================= 太刀入场 =================
  {
    n: "残心",
    ico: "🌬️",
    t: 0,
    cat: "机动",
    slot: "入场",
    layer: 1,
    prof: "warrior",
    warriorStyle: "katana",
    mech: 1,
    d: "普通冲刺结束后 2 秒内，下一次挥砍命中后 0.25 秒追加一次 50% 伤害的残影斩（独立命中，不叠流、不触发重斩/连斩）。",
    max: 1,
    pv: () => "冲刺后 2 秒 · 下一刀追加 50% 残影斩",
    f: () => {},
    cur: () => "冲刺后下一刀附带残影追击",
  },

  // ================= 大剑入场 =================
  {
    n: "三段斩",
    ico: "🌪️",
    t: 0,
    cat: "核心",
    slot: "入场",
    layer: 1,
    prof: "warrior",
    warriorStyle: "greatsword",
    mech: 1,
    excludes: ["连闪"],
    d: `冲刺可连用 3 次。短冲和中冲各接 130° 扇斩（${tri.dmgMul1 * 100}%），远冲接 360° 旋斩（${tri.dmgMul3 * 100}%）。` +
      `学会「跃击」后改为扇斩（${tri.dmgMul1 * 100}%）、旋斩（${tri.dmgMul3 * 100}%）、跃击（${tri.leapDmgMul * 100}%，半径为攻击距离的 ${tri.leapRadiusMul} 倍）。${triLeapEffect}` +
      `每段独立回充，从 1 级的 ${tri.cdLv1} 秒逐级缩短，到 ${tri.cdFullLevel} 级等于基础冲刺冷却。不影响重斩计数，与「连闪」互斥。`,
    dyn: triDashDescription,
    max: 1,
    pv: (p) => {
      const attacks = p.upCounts["跃击"]
        ? `扇斩→旋斩→跃击。末段无敌，晕非首领 ${tri.stunT} 秒。`
        : `前两段扇斩各 ${tri.dmgMul1 * 100}%，末段旋斩 ${tri.dmgMul3 * 100}%。`;
      return `冲刺三连，${attacks}每段独立回充 ${triSeconds(p)} 秒。与「连闪」互斥。`;
    },
    f: () => {},
    cur: () => "三段独立充能 · 冲刺三段循环",
  },
  {
    n: "跃击",
    ico: "🦘",
    t: 0,
    cat: "机动",
    slot: "入场",
    layer: 1,
    prof: "warrior",
    warriorStyle: "greatsword",
    mech: 1,
    d: `锁定攻击距离 +${WB.leapRange}px 内最密集的敌群，无目标时原地跳。普通跃击蓄力 ${WB.leapWindup} 秒时仍会受伤，下落 ${WB.leapFall} 秒时无敌，落地造成范围伤害并击退。` +
      `普通冲刺改为 ${WB.leapDamageMul * 100}% 跃击，每格回充多 ${WB.leapRechargeExtra} 秒。学会「三段斩」后，第二段改为旋斩，第三段才跃击（${tri.leapDmgMul * 100}%），各段回充不加时。${triLeapEffect}`,
    dyn: leapDescription,
    max: 1,
    pv: (p) => p.upCounts["三段斩"]
      ? `第 2 段旋斩，第 3 段跃击 ${tri.leapDmgMul * 100}%。跃击无敌，晕非首领 ${tri.stunT} 秒。`
      : `冲刺改为跃向敌群，落地 ${WB.leapDamageMul * 100}% 伤害。仅下落时无敌，每格回充 ${leapRecharge(p.dashMax)} 秒。`,
    f: () => {},
    cur: (p) => p.upCounts["三段斩"] ? "第三段变为跃击" : "冲刺变为跃击",
  },
  {
    n: "强袭",
    ico: "⚡",
    t: 0,
    cat: "机动",
    slot: "入场",
    layer: 2,
    prof: "warrior",
    warriorStyle: "greatsword",
    requires: "跃击",
    mech: 1,
    d: `跃击锁定距离从攻击距离 +${WB.leapRange}px 提至 +${assaultRange}px。落地后 ${WB.leapHasteWindow} 秒内攻速 +${WB.leapHasteMul * 100}%。三段斩的跃击也生效。`,
    dyn: (p) => `${p.upCounts["三段斩"] ? "第三段" : ""}跃击锁定距离增加 ${assaultRange - WB.leapRange}px（攻击距离 +${assaultRange}px）。落地后 ${WB.leapHasteWindow} 秒内攻速 +${WB.leapHasteMul * 100}%。`,
    max: 1,
    pv: (p) => `${p.upCounts["三段斩"] ? "第三段" : ""}跃击锁定距离 +${assaultRange - WB.leapRange}px。落地后 ${WB.leapHasteWindow} 秒攻速 +${WB.leapHasteMul * 100}%。`,
    f: () => {},
    cur: () => "跃击后短时加速",
  },

  // ================= 共享：机动 =================
  {
    n: "连闪",
    ico: "💫",
    t: 0,
    cat: "机动",
    slot: "机动",
    layer: 1,
    prof: "warrior",
    mech: 1,
    excludes: ["三段斩"],
    d: `冲刺可存 2 次，每格回充 ${lianShan.cdTarget} 秒，改为跃击时每格 ${leapRecharge(lianShan.cdTarget)} 秒。` +
      `每穿过一个敌人回充 ${lianShan.refundPerHit * 100}%（最多 ${lianShan.refundCap * 100}%），并使其减速 ${lianShan.slowF * 100}% 持续 ${lianShan.slowT} 秒。` +
      `太刀冲刺后 ${lianShan.critWindow} 秒内近战暴击率和暴击伤害 +${lianShan.critBonus * 100}%。大剑冲刺结束或跃击落地后 ${lianShan.critWindow} 秒内，下一刀变为重斩，不影响普攻计数。与「三段斩」互斥。`,
    max: 1,
    pv: (p) => {
      const action = p.upCounts["跃击"] ? "跃击" : "冲刺";
      const seconds = dashRechargeSeconds(p, Math.min(p.dashMax, lianShan.cdTarget));
      return `${action}可存 2 次，每格回充 ${seconds} 秒。结束后 ${lianShan.critWindow} 秒内下一刀重斩，保留计数。与「三段斩」互斥。`;
    },
    f: () => {},
    cur: (p) =>
      `冲刺 ${1 + p.dashChargeLv} 次 · 冷却 ${dashRechargeSeconds(p).toFixed(1)}s · 流派特化`,
  },

  // ================= 共享 =================
  {
    n: "裂甲",
    ico: "🪨",
    t: 0,
    cat: "增幅",
    slot: "增幅",
    prof: "warrior",
    mech: 1,
    d: `${armorBreak}每个目标分别计数，剑气和跃击也算近战。${sharedBreak}`,
    max: 1,
    pv: (p) => armorBreak + (p.upCounts["破甲"] ? "与「破甲」不叠加。" : ""),
    f: () => {},
    cur: () => "近战命中叠裂甲，3 层引爆",
  },
  {
    n: "破围",
    ico: "💥",
    t: 0,
    cat: "增幅",
    slot: "补救",
    prof: "warrior",
    mech: 1,
    d: "近战范围内同时有 ≥3 个敌人时（以自身为圆心、攻击距离内，不看朝向），本次挥砍伤害 +35%、击退 ×3。",
    max: 1,
    pv: () => `近战范围内至少有 ${WB.breakoutCount} 个敌人时，挥砍伤害 +${Math.round((WB.breakoutDamageMul - 1) * 100)}%，击退 ×${WB.breakoutKnockMul}。`,
    f: () => {},
    cur: () => "近战范围 ≥3 敌时挥砍强化",
  },
  {
    n: "连斩",
    ico: "🌀",
    t: 0,
    cat: "核心",
    slot: "清场",
    prof: "warrior",
    warriorStyle: "katana",
    mech: 1,
    d: "每次挥砍命中时 30% 概率立即重置攻击间隔（最多连 3 次），并回复 3% 最大生命。",
    max: 1,
    pv: () => "30% 重置间隔（最多 3 连）· 回 3% 生命",
    f: () => {},
    cur: () => "挥砍有概率连斩",
  },
];
