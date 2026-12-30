import type { Player, Talent } from "../../core/types";
import { COUNTER_CORE, SHADOW_CORE, SHADOW_SEVER, SHADOW_ENABLED, SHADOW_RETURN, SHADOW_WEAVE, SHADOW_SWAP } from "../katanaRework";
import { FIXED_STEP } from "../../core/FixedClock";
import { CONDITIONAL_DAMAGE, SHADOW_DAMAGE_RATIO, SHADOW_ART_DAMAGE } from "../combatBalance";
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
const sharedBreak = "「破甲」和「裂甲」各自计时，只取较强的减甲。再次触发只刷新自身。";

function leapRecharge(dashMax: number): number {
  return dashRechargeSeconds({ dashMax, upCounts: { "跃击": 1 } });
}

function triSeconds(p: Player): number {
  return Number(warriorTriDashCd(p.dashMax, p.lvl).toFixed(1));
}

function triRecharge(p: Player): string {
  return `每格独立回充 ${triSeconds(p)} 秒`;
}

/** 选卡和已学详情只解释当前组合。图鉴继续通过 d 展示两条路线。 */
function triDashDescription(p: Player): string {
  const finish = p.upCounts["跃击"]
    ? `扇斩 ${tri.dmgMul1 * 100}% → 旋斩 ${tri.dmgMul3 * 100}% → 跃击 ${tri.leapDmgMul * 100}%。${triLeapEffect}`
    : `前两段各接 ${tri.dmgMul1 * 100}% 扇斩，末段接 ${tri.dmgMul3 * 100}% 旋斩。`;
  const growth = p.lvl < tri.cdFullLevel ? `，${tri.cdFullLevel} 级降至 ${p.dashMax} 秒` : "";
  return `武器技三连，与冲刺共用 3 格。冲刺不推进连段。${finish}${triRecharge(p)}${growth}。不影响普攻每 ${WB.heavyEvery} 刀一次的重斩。与「连闪」互斥。`;
}

function leapDescription(p: Player): string {
  const extra = p.upCounts["强袭"] ? assaultRange : WB.leapRange;
  const target = `锁定攻击距离 +${extra}px 内最密的敌群，无目标原地跳。`;
  if (p.upCounts["三段斩"]) {
    return `第二段改为 ${tri.dmgMul3 * 100}% 旋斩，第三段跃击 ${tri.leapDmgMul * 100}% 并击退周围敌人。` +
      `${triLeapEffect}${target}${triRecharge(p)}。`;
  }
  const bonus = p.upCounts["连闪"] ? `已学「连闪」，落地后 ${lianShan.critWindow} 秒内下一刀重斩，保留挥砍计数。` : "";
  return `按武器技跃击，与冲刺共用充能。蓄力 ${WB.leapWindup} 秒时仍会受伤，下落 ${WB.leapFall} 秒时无敌。落地造成 ${WB.leapDamageMul * 100}% 范围伤害并击退。${target}` +
    `每格回充 ${leapRecharge(p.dashMax)} 秒，比基础冲刺多 ${WB.leapRechargeExtra} 秒。${bonus}`;
}

/** 太刀只注册已实现的流派卡，武器成长由 KatanaProgression 管理。 */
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

const { shadow } = WB;
const { sever, rewind } = shadow;
const shadowPercent = Math.round(SHADOW_DAMAGE_RATIO * 100);
const shadowRule = `每次居合对同一敌人最多造成一次影伤，等于首段原始伤害的 ${shadowPercent}%。`;

export const SHADOW_OPENING: Talent = {
  n: SHADOW_CORE, ico: "🌙✦", t: 1, cat: "核心", prof: "warrior", warriorStyle: "katana",
  max: 1, mech: 1,
  d: `居合时，分身沿出刀方向突进至 ${shadow.reach} px，途中拔刀斩向后排。${shadowRule}`,
  pv: () => "残影流 · 分身突进",
  cur: () => "沿居合方向突进，独立斩向后排",
  f: () => {},
};

export const COUNTER_OPENING: Talent = {
  n: COUNTER_CORE, ico: "⚔", t: 1, cat: "核心", prof: "warrior", warriorStyle: "katana",
  max: 1, mech: 1,
  d: "黄光时按振刀震退来敌，成功后 0.8 秒内可见切穿阵。按住格挡普通接触，挡后半秒内松开反斩。积至 2、8、20 点唤醒修罗。",
  pv: () => "反击流 · 墨骨修罗",
  cur: () => "振刀、见切各 +1，格挡 +0.2，受伤 −0.5",
  f: () => {},
};

export const KATANA_CORES = [LIGHTNING_FLASH, ...(SHADOW_ENABLED ? [SHADOW_OPENING] : []), COUNTER_OPENING];

function shadowCard(n: string, ico: string, d: string, summary: string): Talent {
  return {
    n, ico, d, t: 2, cat: "进阶", prof: "warrior", warriorStyle: "katana",
    max: 1, mech: 1, requires: SHADOW_CORE,
    pv: () => summary, cur: () => summary, f: () => {},
  };
}

export const SHADOW_ADVANCED = SHADOW_ENABLED ? [
  shadowCard(SHADOW_RETURN, "🌙返",
    `居合时，从当前位置直切 ${rewind.historySteps * FIXED_STEP} 秒前的旧影。刀路宽 ${rewind.halfWidth * 2} px，落点半径 ${rewind.radius} px。共用影伤，真身不回位。`,
    "从当前位置直切旧影，截住追兵"),
  shadowCard(SHADOW_SEVER, "🌙斩",
    `分身在前方 ${shadow.drawDistance}–${shadow.reach} px、刀路两侧 ${sever.range} px 内钩取地影。前冲时补钩，最多 ${sever.maxTargets} 只。不拉动本体，共用影伤。`,
    `最多钩回 ${sever.maxTargets} 道地影，同侧也能钩满`),
] : [];

function shadowUltimate(n: string, ico: string, d: string, summary: string): Talent {
  return {
    n, ico, d, t: 3, cat: "终极", prof: "warrior", warriorStyle: "katana", max: 1, mech: 1,
    variant: "残影终极", reqHint: "需分身突斩、原路回斩和斩影",
    pv: () => summary, cur: () => summary, f: () => {},
  };
}

const { weave, swap } = shadow;
export const SHADOW_ULTIMATES = SHADOW_ENABLED ? [
  shadowUltimate(SHADOW_WEAVE, "🌙织",
    `双影每秒交斩一次，共 ${weave.rounds} 轮。每轮起冲时锁定你所在的位置。每刀 ${Math.round(SHADOW_ART_DAMAGE.weave * 100)}%，同一目标全中 ${Math.round(SHADOW_ART_DAMAGE.weave * 2 * weave.rounds * 100)}%。`,
    "起冲定点 · 双影交斩"),
  shadowUltimate(SHADOW_SWAP, "🌙换",
    `留刀 ${swap.wait * FIXED_STEP} 秒。按收招键回到刀旁，距离不限。到期由影子冲向你。两者沿途 ${SHADOW_ART_DAMAGE.path * 100}%，环斩 ${SHADOW_ART_DAMAGE.ring * 100}%，两段全中 ${(SHADOW_ART_DAMAGE.path + SHADOW_ART_DAMAGE.ring) * 100}%。`,
    "收招回身 · 留守召影"),
] : [];

function speedCard(n: string, ico: string, d: string, summary: string, ultimate = false): Talent {
  return {
    n, ico, d, t: ultimate ? 3 : 2, cat: ultimate ? "终极" : "进阶",
    prof: "warrior", warriorStyle: "katana", max: 1, mech: 1,
    ...(ultimate ? { variant: "极速终极", reqHint: "需雷光一闪、残刃和折返" } : { requires: LIGHTNING_FLASH.n }),
    pv: () => summary, cur: () => summary, f: () => {},
  };
}

export const SPEED_ADVANCED = [
  speedCard("居合·残刃", "✦", "居合与每段追击留下刀痕，0.35 秒后按该段 30% 伤害复斩。有折返时，归位后统一复斩。", "每段留痕 · 复斩 30%"),
  speedCard("居合·折返", "✴", `首段命中后，追击结束时无敌斩出五芒星。阵心优先锁定 ${WB.iai.flash.radius}px 内的首领，其次精英，否则以自身为中心。每笔造成首段 ${WB.iai.foldback.ratio * 100}% 伤害，每敌至多三笔。命中返 1 层势。`, "优先强敌 · 命中返势"),
];
export const SPEED_ULTIMATES = [
  speedCard("神速", "⚡⏱", "4 秒内敌方减速 90%，自身移速与攻速提高 50%。已有吸血与续闪即时生效，收刀时统一结算伤害。", "时缓穿行 · 收刀结算", true),
  speedCard("千刃", "🗡✧", "6 秒内攻击留刃。按收招键或到期时，等已起手的乱刃和居合连招结束再召回。每 5 枚贯穿同一目标，触发一次爆刃。", "随斩留刃 · 召回贯敌", true),
];

export const WARRIOR_TALENTS: Talent[] = [
  ...KATANA_CORES, ...SPEED_ADVANCED, ...SPEED_ULTIMATES, ...SHADOW_ADVANCED, ...SHADOW_ULTIMATES,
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
    pv: (p) => heavyBreak + (p.upCounts["裂甲"] ? "与「裂甲」各自计时，取强。" : ""),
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
    d: `优先砍近敌，够不到时可向 ${qi.targetRangeMul} 倍射程内的敌人挥刀。普通冲刺能追上就等靠近再砍。重斩即使挥空，也会向前发出一道穿透剑气，飞行约 ${Math.round(qi.speed * qi.life / 10) * 10}px，造成 ${qi.dmgMul * 100}% 伤害并强力击退。`,
    max: 1,
    pv: () => `锁敌距离 ×${qi.targetRangeMul}，普通冲刺能追上就留刀。重斩发出 ${qi.dmgMul * 100}% 伤害的穿透剑气。`,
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
    d: `重斩改为沿刀锋向前、后、左、右各发一道剑气。每个敌人最多受到一次 ${fissure.dmgMul * 100}% 伤害和强击退，非首领眩晕 ${fissure.stunT} 秒。目标已有「破甲」或「裂甲」减甲时，剑气伤害 +${fissure.armorBonus * 100}%，两者同在也只加一次。`,
    max: 1,
    pv: () => `沿刀锋前后左右发四道剑气，每敌只中一次。伤害 ${fissure.dmgMul * 100}%，晕非首领 ${fissure.stunT} 秒。`,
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
    d: `获得 1 层护盾，上限 +1。每层挡一次伤害，消耗后战斗 ${shield.rebuild} 秒恢复 1 层。开波无盾补 1 层，有盾保留进度。与「荆棘重铠」互斥。`,
    max: 1,
    pv: () => `开波至少 1 层盾，每层挡一次伤害，战斗 ${shield.rebuild} 秒恢复。与「荆棘重铠」互斥。`,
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
    d: `获得 1 层护盾，上限 +1。每消耗 1 层，对 80px 内敌人造成 ${shield.shockDmgMul * 100}% 近战伤害，非首领眩晕 ${shield.shockStunT} 秒。反震不能吸血。再次消耗护盾时重新计时恢复。`,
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
    d: `被近身碰伤时，反弹自身近战伤害的 ${counter.thornsMeleeMul * 100}%。反伤不暴击，只有本次受伤未达到致死量时能吸血。与「铁壁」互斥。`,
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
    d: "每波一次，受到致命伤害时免死，生命重设为上限的 20%，挡住本击附带的控制。",
    max: 1,
    pv: () => "每波可免死 1 次，生命恢复到上限的 20%。",
    // nd 由 TalentStatSources 声明；f 保持空操作，避免 recompute 重放。
    f: () => {},
    cur: (p) => `每波一次免死 · ${p.ndUsed ? "本波已触发" : "本波可用"}`,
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
    d: `武器技三连，与冲刺共用 3 格。冲刺不推进连段。短冲和中冲各接 130° 扇斩（${tri.dmgMul1 * 100}%），远冲接 360° 旋斩（${tri.dmgMul3 * 100}%）。` +
      `学会「跃击」后改为扇斩（${tri.dmgMul1 * 100}%）、旋斩（${tri.dmgMul3 * 100}%）、跃击（${tri.leapDmgMul * 100}%，半径为攻击距离的 ${tri.leapRadiusMul} 倍）。${triLeapEffect}` +
      `每格独立回充，从 1 级的 ${tri.cdLv1} 秒逐级缩短，到 ${tri.cdFullLevel} 级等于基础冲刺冷却。不影响重斩计数，与「连闪」互斥。`,
    dyn: triDashDescription,
    max: 1,
    pv: (p) => {
      const attacks = p.upCounts["跃击"]
        ? `扇斩→旋斩→跃击。末段无敌，晕非首领 ${tri.stunT} 秒。`
        : `前两段扇斩各 ${tri.dmgMul1 * 100}%，末段旋斩 ${tri.dmgMul3 * 100}%。`;
      return `武器技与冲刺共用 3 格。${attacks}每格独立回充 ${triSeconds(p)} 秒。与「连闪」互斥。`;
    },
    f: () => {},
    cur: () => "与冲刺共用三格 · 武器技三段循环",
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
      `按武器技发动 ${WB.leapDamageMul * 100}% 跃击，与冲刺共用充能，每格回充多 ${WB.leapRechargeExtra} 秒。学会「三段斩」后，第二段改为旋斩，第三段才跃击（${tri.leapDmgMul * 100}%），各段回充不加时。${triLeapEffect}`,
    dyn: leapDescription,
    max: 1,
    pv: (p) => p.upCounts["三段斩"]
      ? `第 2 段旋斩，第 3 段跃击 ${tri.leapDmgMul * 100}%。跃击无敌，晕非首领 ${tri.stunT} 秒。`
      : `按武器技跃向敌群，与冲刺共用充能。落地 ${WB.leapDamageMul * 100}% 伤害。仅下落时无敌，每格回充 ${leapRecharge(p.dashMax)} 秒。`,
    f: () => {},
    cur: (p) => p.upCounts["三段斩"] ? "第三段变为跃击" : "冲刺与跃击共用充能",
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
    d: `冲刺可存 2 次，每格回充 ${lianShan.cdTarget} 秒，学会跃击后共用充能，每格 ${leapRecharge(lianShan.cdTarget)} 秒。` +
      `每穿过一个敌人回充 ${lianShan.refundPerHit * 100}%（最多 ${lianShan.refundCap * 100}%），并使其减速 ${lianShan.slowF * 100}% 持续 ${lianShan.slowT} 秒。` +
      `太刀冲刺后 ${lianShan.critWindow} 秒内近战暴击率和暴击伤害 +${lianShan.critBonus * 100}%。大剑冲刺结束或跃击落地后 ${lianShan.critWindow} 秒内，下一刀变为重斩，不影响普攻计数。与「三段斩」互斥。`,
    max: 1,
    pv: (p) => {
      const action = p.upCounts["跃击"] ? "冲刺与跃击共用充能，" : "冲刺";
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
    pv: (p) => armorBreak + (p.upCounts["破甲"] ? "与「破甲」各自计时，取强。" : ""),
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
];
