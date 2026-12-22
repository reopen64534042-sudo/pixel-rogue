import type { GameCore } from "../game/core/GameCore";
import {
  domainCurrentHpDamage,
  domainDamage,
  domainFieldDamage,
  domainWeaponMultiplier,
} from "../game/core/DamageMath";
import { currentHealingEfficiency } from "../game/core/CombatSystem";
import { domainSnapshot } from "../game/core/DomainSystem";
import { playerMoveSpeed } from "../game/core/PlayerSystem";
import {
  ATTRIBUTE_CAPS,
  DOMAIN_VALUE_GAINS,
} from "../game/data/attributeBalance";
import { COMBAT_BALANCE, DOMAIN_DAMAGE } from "../game/data/combatBalance";
import { fmtHp } from "../game/data/constants";
import { DAMAGE_TYPES, RESISTANCE_TYPES } from "../game/data/damageTypes";
import { difficultyPercent } from "../game/data/difficulty";
import {
  DOMAIN,
  DOMAIN_UNLOCK_LEVELS,
  DOMAIN_UPGRADES,
  domainCastInterval,
  domainHas,
  domainUpgrade,
} from "../game/data/domain";
import { levelGrowthSteps, levelGrowthSummary } from "../game/data/levelGrowth";
import { CAT_COLOR, CAT_ICO } from "../game/data/talents";
import { DOMAIN_TALENTS } from "../game/data/talents/domain";
import {
  esc,
  renderIcon,
  renderTalentIcon,
  replaceEmojisWithIcons,
  type IconId,
} from "./icons";

import { waveInfo } from "./uiShared";

type Row = readonly [string, string | number];

const icons: Readonly<Record<string, IconId>> = {
  基础伤害: "sword",
  领域值: "orb",
  领域效果倍率: "galaxy",
  武器伤害倍率: "sword",
  全局增伤: "starburst",
  施法间隔: "clock",
  暴击率: "target",
  暴击伤害: "explosion",
  领域牵引: "magnet",
  收拢牵引: "swirl",
  黑洞牵引: "galaxy",
  黑洞巡游: "compass",
  领域减速: "hourglass",
  黑洞减速: "hourglass",
  生命: "heart",
  护甲: "armor",
  通用减伤: "shield",
  闪避: "dash",
  引力护盾: "shield",
  护盾剩余: "hourglass",
  生命回复: "heart",
  当前治疗效率: "heart",
  吸血属性: "fang",
  爆发吸血效率: "blood",
  单次吸血上限: "blood",
  单次总回复上限: "heart",
  质量虹吸: "gem",
  当前移速: "boot",
  施法距离: "ruler",
  范围倍率: "globe",
  领域半径: "globe",
  领域最长持续: "hourglass",
  收拢时长: "clock",
  人物等级: "chart",
  当前波次: "wave",
  下一波: "wave",
  难度阶层: "shield",
  本波规则: "tornado",
  下波规则: "tornado",
  场内领域: "orb",
  当前阶段: "refresh",
  收拢锁定: "target",
  黑洞剩余: "hourglass",
  坍缩锁剩余: "lock",
  已用退款: "recycle",
  领域每跳伤害: "orb",
  跳伤间隔: "clock",
  空间斩伤害: "sword",
  连斩间隔: "clock",
  无量空处: "galaxy",
  信息灌注: "orb",
  普通首段停滞: "dizzy",
  过载恢复间隔: "hourglass",
  形成主爆发: "explosion",
  附带真伤: "gem",
  生命压缩比例: "swirl",
  生命压缩上限: "ruler",
  持续跳伤: "repeat",
  黑洞半径: "galaxy",
  基础持续: "hourglass",
  击杀续时: "repeat",
  黑洞斩击: "sword",
  护甲穿透: "axe",
  结束爆发: "explosion",
  数值说明: "book",
  领域落点: "target",
  合成锁定: "target",
  领域重叠: "link",
  伤害分量: "sword",
  控制抗性: "shield",
  共享递减: "chart",
  吸血与虹吸: "gem",
  武器经验: "book",
  升级生效: "arrowUp",
  武器成长: "chart",
  下一级武器倍率: "arrowUp",
  人物每级: "sprout",
  等级累计: "leaf",
  领域值强化: "orb",
  脚下指示: "diamond",
};

const DIMMABLE_ZERO_KEYS = new Set([
  "护甲",
  "通用减伤",
  "全局增伤",
  "闪避",
  "吸血属性",
  "生命回复",
]);

const compactSep = (value: string | number): string =>
  String(value)
    .replace(/／/g, "/")
    .replace(/\s*\/\s*/g, "/");

const isDimRow = (key: string, value: string | number): boolean => {
  const s = compactSep(value);
  if (
    s === "—" ||
    s === "未学习" ||
    s === "未解锁" ||
    /^Lv\.\d+ 解锁$/.test(s)
  )
    return true;
  if (DIMMABLE_ZERO_KEYS.has(key) && /^0(?:\.0+)?(?:%|\/s)?$/.test(s))
    return true;
  return false;
};

const label = (name: string, icon: IconId = icons[name] ?? "star") =>
  `<span class="stat-icon" aria-hidden="true">${renderIcon(icon, "1.05em")}</span><span class="stat-label-text">${esc(compactSep(name))}</span>`;

const rows = (items: readonly Row[]) =>
  items
    .map(([k, v]) => {
      const dim = isDimRow(k, v);
      const formatted = compactSep(v);
      const wide = formatted.length >= 11;
      return `<div class="row${dim ? " dim" : ""}${wide ? " wide" : ""}"><span class="k">${label(k)}</span><span class="v${dim ? " dim" : ""}">${esc(formatted)}</span></div>`;
    })
    .join("");

const put = (id: string, items: readonly Row[]) => {
  const el = document.getElementById(id);
  if (el) el.innerHTML = rows(items);
};

const show = (id: string) => {
  const el = document.getElementById(id);
  if (el) {
    el.hidden = false;
    el.style.display = "";
  }
  return el;
};

const f = (n: number) => n.toFixed(1);
const pct = (n: number) => `${f(n * 100)}%`;

/** Render fixed detail card content for a learned Collapse Domain talent badge. */
export function renderDomainTalentDetail(name: string): string | null {
  const u = DOMAIN_TALENTS.find((item) => item.n === name);
  if (!u) return null;
  const catColor = CAT_COLOR[u.cat] || "#c8afff";
  return `
    <div class="td-header">
      <span class="td-ico" aria-hidden="true">${renderTalentIcon(u.ico, "22px")}</span>
      <div class="td-title-wrap">
        <div class="td-name t0">${esc(u.n)}</div>
        <div class="td-sub">
          <span class="td-tier t0">领域天赋</span>
          <span class="td-cat" style="color:${catColor}">[${esc(u.cat)}${u.layer ? `·L${u.layer}` : ""}]</span>
        </div>
      </div>
    </div>
    <div class="td-desc">${replaceEmojisWithIcons(compactSep(u.d))}</div>
  `;
}

/** C panel consumes the same pure formula/snapshots as live Domain settlement. */
export function buildDomainStats(c: GameCore, wave = waveInfo(c)) {
  const p = c.player;
  const d = c.domain;
  const next = domainSnapshot(c);
  const hole = d.blackHole;
  const s = hole?.stats ?? next;
  const slash = domainUpgrade(next, "slash");
  const voidActive = domainUpgrade(next, "void");
  const holeSlash = domainUpgrade(s, "slash");
  const shield = domainHas(next, "引力护盾");
  const healing = currentHealingEfficiency(c);

  put("stat-combat", [
    ["基础伤害", f(p.damage)],
    ["领域值", p.domainValue ?? DOMAIN.valueBase],
    ["领域效果倍率", `×${next.M.toFixed(2)}`],
    ["武器伤害倍率", `×${next.power.toFixed(2)}`],
    ["全局增伤", pct(p.globalDamageBonus ?? 0)],
    [
      "施法间隔",
      `${domainCastInterval(p.fireRate).toFixed(2)}s`,
    ],
    ["暴击率", pct(Math.min(1, p.crit))],
    ["暴击伤害", `×${p.critMul.toFixed(2)}`],
  ]);

  put("stat-knockback", [
    ["领域牵引", `${f(next.fieldPull)} px/s`],
    ["收拢牵引", `${f(next.collapsePull)} px/s`],
    ["黑洞牵引", `${f(s.holePull)} px/s`],
    ["黑洞巡游", `${f(s.holeMove)} px/s`],
    ["领域减速", pct(next.fieldSlow)],
    ["黑洞减速", pct(s.holeSlow)],
  ]);

  put("stat-defense", [
    ["生命", fmtHp(p.hp, p.maxhp)],
    ["护甲", f(p.defense ?? 0)],
    ["通用减伤", pct(p.tough)],
    ["闪避", pct(p.dodge)],
    ...RESISTANCE_TYPES.filter((type) => (p.resistances?.[type] ?? 0) !== 0).map(
      (type): Row => [
        `${DAMAGE_TYPES[type].label}抗性`,
        pct(
          Math.max(
            COMBAT_BALANCE.resistanceFloor,
            Math.min(COMBAT_BALANCE.resistanceCap, p.resistances?.[type] ?? 0),
          ),
        ),
      ],
    ),
    [
      "引力护盾",
      shield ? `${f(d.shield)}/${f(p.maxhp * DOMAIN.shieldCap)}` : "未学习",
    ],
    ["护盾剩余", shield ? `${f(Math.max(0, d.shieldUntil - c.time))}s` : "—"],
  ]);

  put("stat-sustain", [
    ["生命回复", `${(p.regen * healing).toFixed(2)}/s`],
    ["当前治疗效率", difficultyPercent(healing)],
    ["吸血属性", pct(p.lifesteal)],
    ["爆发吸血效率", pct(DOMAIN_DAMAGE.lifesteal)],
    ["单次吸血上限", `${f(p.maxhp * DOMAIN_DAMAGE.lifestealCap * healing)} HP`],
    ["单次总回复上限", `${f(p.maxhp * DOMAIN_DAMAGE.healingCap * healing)} HP`],
    ["质量虹吸", domainHas(next, "质量虹吸") ? "已学习" : "未学习"],
  ]);

  put("stat-utility", [
    ["当前移速", `${f(playerMoveSpeed(c))} px/s`],
    ["施法距离", `${f(p.attackRange)} px`],
    ["范围倍率", `×${p.area.toFixed(2)}`],
    ["领域半径", `${f(next.fieldR)} px`],
    ["领域最长持续", `${f(next.fieldLife)}s`],
    ["收拢时长", `${DOMAIN.collapse}s`],
  ]);

  put("stat-info", [
    ["人物等级", p.lvl],
    [wave.preview ? "下一波" : "当前波次", wave.waveText],
    ["难度阶层", wave.tier],
    [wave.preview ? "下波规则" : "本波规则", wave.rules],
    ["场内领域", `${d.fields.length}/3`],
    [
      "当前阶段",
      d.collapse
        ? "收拢中"
        : d.deployment
          ? "部署中"
          : hole
            ? "黑洞持续"
            : "围猎就绪",
    ],
    [
      "收拢锁定",
      d.collapse
        ? d.collapse.target
          ? d.collapse.target.boss
            ? "Boss"
            : "普通目标"
          : "最后落点"
        : "—",
    ],
    ["黑洞剩余", hole ? `${f(Math.max(0, hole.life - hole.age))}s` : "—"],
    ["坍缩锁剩余", `${f(Math.max(0, d.collapseLockedUntil - c.time))}s`],
    ["已用退款", `${f(d.refundUsed)}/${f(DOMAIN.refundCap)}s`],
  ]);

  show("stat-weapon");
  show("stat-special");
  show("stat-special-upgrades");
  show("stat-special-rules");
  const title = show("stat-special-title");
  if (title) title.textContent = "坍缩领域";

  put("stat-special", [
    ["领域每跳伤害", f(domainFieldDamage(next))],
    ["跳伤间隔", `${DOMAIN.fieldTick}s`],
    [
      "空间斩伤害",
      slash
        ? f(domainDamage(next, "fieldSlash"))
        : `Lv.${DOMAIN_UNLOCK_LEVELS.slash} 解锁`,
    ],
    ["连斩间隔", slash ? `${DOMAIN.fieldSlash}s` : "—"],
    [
      "无量空处",
      voidActive ? "已解锁" : `Lv.${DOMAIN_UNLOCK_LEVELS.void} 解锁`,
    ],
    [
      "信息灌注",
      voidActive ? `${(DOMAIN.infoBuild / next.M).toFixed(2)}s` : "—",
    ],
    [
      "普通首段停滞",
      voidActive
        ? `${f(Math.min(DOMAIN.ccCap, DOMAIN.infoHold * next.M))}s`
        : "—",
    ],
    ["过载恢复间隔", voidActive ? `${DOMAIN.infoRecovery}s` : "—"],
  ]);

  show("stat-special-status");
  const statusTitle = show("stat-special-status-title");
  if (statusTitle) statusTitle.textContent = hole ? "当前黑洞" : "黑洞预览（捕获0）";

  put("stat-special-status-list", [
    ["形成主爆发", f(domainDamage(s, "birth"))],
    ["附带真伤", f(domainDamage(s, "true"))],
    ["生命压缩比例", pct(DOMAIN_DAMAGE.currentHp * s.M)],
    ["生命压缩上限", f(domainCurrentHpDamage(s, Number.MAX_VALUE))],
    ["持续跳伤", f(domainDamage(s, "holeTick"))],
    ["跳伤间隔", `${DOMAIN.holeTick}s`],
    ["黑洞半径", `${f(s.holeR)} px`],
    ["基础持续", `${f(s.holeLife)}s`],
    ["黑洞剩余", hole ? `${f(Math.max(0, hole.life - hole.age))}s` : "—"],
    ["击杀续时", hole ? `${f(hole.extension)}s` : "—"],
    ["黑洞斩击", holeSlash ? f(domainDamage(s, "holeSlash")) : "未解锁"],
    ["连斩间隔", holeSlash ? `${DOMAIN.holeSlash}s` : "—"],
    ["护甲穿透", pct(s.armorPen)],
    [
      "结束爆发",
      domainUpgrade(s, "terminal") ? f(domainDamage(s, "terminal")) : "未解锁",
    ],
  ]);

  const progress = document.getElementById("stat-special-progress");
  if (progress) {
    progress.hidden = false;
    progress.innerHTML = `<p class="stats-help">黑洞落地爆发实际命中才记经验，每次最多1点。</p>`;
  }

  const upgrades = DOMAIN_UPGRADES.filter((u) => d.upgrades.includes(u.id));
  const upTitle = document.getElementById("stat-special-upgrades-title");
  if (upTitle)
    upTitle.textContent = `当前升级 (${upgrades.length}/${DOMAIN_UPGRADES.length})`;
  const upList = document.getElementById("stat-special-upgrades-list");
  if (upList) {
    upList.innerHTML = upgrades.length
      ? upgrades
          .map(
            (u) =>
              `<div class="special-upgrade"><span class="su-name">${label(u.name, "orb")}</span><span class="su-desc">${esc(compactSep(u.desc))}</span></div>`,
          )
          .join("")
      : `<div class="special-upgrade-empty">Lv.2–3 先获得基础升级；Lv.${DOMAIN_UNLOCK_LEVELS.slash} 斩击领域；Lv.${DOMAIN_UNLOCK_LEVELS.void} 无量空处；其余等级继续获得升级，满级全拿</div>`;
  }

  put("stat-special-rules-list", [
    [
      "数值说明",
      "伤害显示减伤前数值，未计算暴击或目标条件增幅。普通领域显示下一次施放的数值；黑洞存在时显示当前黑洞，否则按捕获0个目标预览。",
    ],
    [
      "领域落点",
      `瞄准施法范围内最近敌人，保留${DOMAIN.deploy}s部署提前量；落地后固定，吸入途中和中心都持续伤害。`,
    ],
    [
      "合成锁定",
      `三领域在${DOMAIN.collapse}s内向锁定目标收拢：范围内可攻击Boss优先，其次捕获目标，再选最近敌人。目标失效才重选，无目标保留最后落点。`,
    ],
    [
      "领域重叠",
      `普通跳伤最多两份，第一份100%、第二份${pct(DOMAIN_DAMAGE.overlap)}；第二片持有引力汇流时提高到${pct(DOMAIN_DAMAGE.confluenceOverlap)}。普通领域连斩同轮按目标去重。`,
    ],
    [
      "黑洞巡游",
      "形成后缓慢追向附近密集怪群，伤害与牵引使用实际位置；移动不重复形成爆发或刷新寿命。",
    ],
    [
      "伤害分量",
      "形成主爆发与空间斩可暴击；附带真伤、生命压缩、持续跳伤及结束爆发不暴击。生命压缩属于引力伤害，受目标减伤与无敌规则影响。",
    ],
    [
      "无量空处",
      `Lv.${DOMAIN_UNLOCK_LEVELS.void}解锁后，约${(DOMAIN.infoBuild / next.M).toFixed(2)}s灌注→${f(Math.min(DOMAIN.ccCap, DOMAIN.infoHold * next.M))}s首段过载；暂停自主行动与领域牵引，恢复后继续吸入，至少${DOMAIN.infoRecovery}s再灌注间隔，重叠不加速灌注。`,
    ],
    [
      "控制抗性",
      "精英基础牵引与硬控时长减半；Boss硬控免疫、减速半效。绝对引力可让精英牵引全效，只在Boss追逐时开放30%收拢/黑洞牵引。",
    ],
    [
      "共享递减",
      "同一步申请合并；100% → 50% → 25%，第三次后立即阻止新申请，到全部领域硬控结束后再免疫 2s",
    ],
    [
      "吸血与虹吸",
      `只有形成主爆发按吸血属性的${pct(DOMAIN_DAMAGE.lifesteal)}效率回复，每次最多${pct(DOMAIN_DAMAGE.lifestealCap)}最大生命；与质量虹吸合计最多${pct(DOMAIN_DAMAGE.healingCap)}最大生命。回复量与这两项上限均受腐化影响。`,
    ],
    [
      "武器经验",
      "黑洞形成落地的爆发实际命中至少一个目标后+1经验；同次命中多人仍只记1点。空落、普通领域、后续跳伤/连斩/终末/余烬不给经验；击杀也计数，无敌挡住不计",
    ],
    [
      "升级生效",
      "形成爆发全部结算后获得经验；升级作用于之后创建的领域/黑洞，当前黑洞保留形成时的数值",
    ],
    [
      "武器成长",
      `Lv.1–4倍率${[1, 2, 3, 4].map((lv) => `×${domainWeaponMultiplier(lv).toFixed(2)}`).join("/")}；Lv.${DOMAIN_DAMAGE.earlyPowerRecoveryLevel}起回到每级+${pct(DOMAIN_DAMAGE.levelGain)}的原曲线，满级×${domainWeaponMultiplier(DOMAIN.maxLevel).toFixed(2)}。Lv.${DOMAIN_UNLOCK_LEVELS.slash}连斩、Lv.${DOMAIN_UNLOCK_LEVELS.void}无量；新实体应用新快照`,
    ],
    [
      "下一级武器倍率",
      d.level < DOMAIN.maxLevel
        ? `Lv.${d.level + 1} ×${domainWeaponMultiplier(d.level + 1).toFixed(2)}，同时获得一项升级`
        : "已满级",
    ],
    ["人物每级", levelGrowthSummary(c.prof, 1, c.mageWeapon)],
    [
      "等级累计",
      levelGrowthSteps(p.lvl) > 0
        ? `${levelGrowthSummary(c.prof, levelGrowthSteps(p.lvl), c.mageWeapon)}（上限前的等级来源）`
        : "—",
    ],
    [
      "领域值强化",
      `白/绿/紫/金：${DOMAIN_VALUE_GAINS.map((v) => `+${v}`).join("/")}，与等级成长合计上限${ATTRIBUTE_CAPS.domainValue}；独立增强伤害、牵引、控制和辅助。`,
    ],
    [
      "脚下指示",
      "自上而下为冲刺充能、领域数量、武器经验。领域与黑洞的详细状态可在本面板查看。",
    ],
  ]);

  const learned = DOMAIN_TALENTS.filter((u) => p.picks.includes(u.n));
  const talentTitle = document.getElementById("stat-talents-title");
  if (talentTitle) talentTitle.textContent = `已学领域天赋 · ${learned.length} 项`;
  const talents = document.getElementById("talent-list");
  if (talents) {
    if (!learned.length) {
      talents.innerHTML = '<div class="talent-empty">暂未习得领域天赋</div>';
    } else {
      const usedCats = [...new Set(learned.map((u) => u.cat))];
      talents.innerHTML = usedCats
        .map((cat) => {
          const items = learned.filter((u) => u.cat === cat);
          const catIco = CAT_ICO[cat]
            ? renderTalentIcon(CAT_ICO[cat], "1.05em")
            : "";
          const catColor = CAT_COLOR[cat] || "#c8afff";
          return (
            `<div class="talent-cat-group">` +
            `<div class="talent-cat-header" style="color:${catColor}">${catIco ? `${catIco} ` : ""}${esc(cat)} <span class="talent-cat-count">${items.length}</span></div>` +
            `<div class="talent-badge-grid">` +
            items
              .map(
                (u) =>
                  `<span class="talent-badge px-card px-card-r0 t0" data-n="${esc(u.n)}" data-domain-talent="1" tabindex="0" role="button" aria-label="${esc(u.n)}">${u.layer ? `<span class="tb-pip">L${u.layer}</span>` : ""}<span class="tb-ico" aria-hidden="true">${renderTalentIcon(u.ico, "22px")}</span><span class="tb-name">${esc(u.n)}</span></span>`,
              )
              .join("") +
            `</div></div>`
          );
        })
        .join("");
    }
  }
}
