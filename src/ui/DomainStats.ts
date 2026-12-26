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
  DOMAIN_MILESTONES,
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
  type IconId,
} from "./icons";

import { growthRows, lifestealRule, renderTalentBadge, waveInfo } from "./uiShared";

type Row = readonly [string, string | number, IconId?];

const icons: Readonly<Record<string, IconId>> = {
  基础伤害: "sword",
  领域值: "orb",
  领域效果倍率: "galaxy",
  武器伤害倍率: "sword",
  全局增伤: "starburst",
  布场间隔: "clock",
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
  本波治疗和吸血效率: "heart",
  吸血属性: "fang",
  爆发吸血基础效率: "blood",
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
  收拢目标: "target",
  已捕获: "magnet",
  形成黑洞: "galaxy",
  领域落地: "orb",
  布场冷却: "clock",
  黑洞剩余: "hourglass",
  收拢冷却: "lock",
  质量回收: "recycle",
  领域每跳伤害: "orb",
  跳伤间隔: "clock",
  空间斩伤害: "sword",
  连斩间隔: "clock",
  无量空处: "galaxy",
  过载所需: "orb",
  普通敌人首次停滞: "dizzy",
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
  收拢目标选择: "target",
  收拢间隔: "lock",
  领域重叠: "link",
  形成爆发: "sword",
  生命压缩: "swirl",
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
    .map(([k, v, icon]) => {
      const dim = isDimRow(k, v);
      const formatted = compactSep(v);
      const wide = formatted.length >= 11;
      return `<div class="row${dim ? " dim" : ""}${wide ? " wide" : ""}"><span class="k">${label(k, icon)}</span><span class="v${dim ? " dim" : ""}">${esc(formatted)}</span></div>`;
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

/** 收拢时只记录当时圈内的敌人。黑洞形成时是否伤敌，要到爆发结算后才知道。 */
function domainReadout(c: GameCore): Row[] {
  const d = c.domain;
  const items: Row[] = [];
  const seconds = (t: number) => `${Number(Math.max(0, t).toFixed(2))} 秒`;
  if (c.wavePhase !== "fight") return items;
  if (d.collapse) {
    const { age, target, targets } = d.collapse;
    items.push(
      ["收拢目标", target ? (target.boss ? "首领" : target.elite ? "精英" : "普通敌人") : "最后落点"],
      ["已捕获", `${targets.length} 个敌人`],
      ["形成黑洞", `还需 ${seconds(DOMAIN.collapse - age)}`],
    );
  } else if (d.deployment) {
    items.push(["领域落地", `还需 ${seconds(DOMAIN.deploy - d.deployment.age)}`]);
  } else if (d.castCd > 1e-8) {
    items.push(["布场冷却", seconds(d.castCd)]);
  }
  if (d.blackHole) items.push(["黑洞剩余", seconds(d.blackHole.life - d.blackHole.age)]);
  if (d.collapseLockedUntil > c.time + 1e-8)
    items.push(["收拢冷却", seconds(d.collapseLockedUntil - c.time)]);
  if (c.player.picks.includes("质量回收"))
    items.push(["质量回收", `已用 ${Number(d.refundUsed.toFixed(3))}/${DOMAIN.refundCap} 秒`]);
  return items;
}

/** C panel consumes the same pure formula/snapshots as live Domain settlement. */
export function buildDomainStats(c: GameCore, wave = waveInfo(c)) {
  const p = c.player;
  const d = c.domain;
  const captured = d.collapse?.targets.length ?? 0;
  const next = domainSnapshot(c, captured);
  const hole = d.blackHole;
  const s = hole?.stats ?? next;
  const slash = domainUpgrade(next, "slash");
  const voidActive = domainUpgrade(next, "void");
  const holeSlash = domainUpgrade(s, "slash");
  const shield = domainHas(next, "引力护盾");
  const healing = currentHealingEfficiency(c);
  const nextLevel = d.level + 1;
  const milestone = DOMAIN_MILESTONES.find((u) => u.minLevel === nextLevel);
  const nextUpgrade = milestone ? `解锁${milestone.name}` : "随机解锁新效果";

  put("stat-combat", [
    ["基础伤害", f(p.damage)],
    ["领域值", p.domainValue ?? DOMAIN.valueBase],
    ["领域效果倍率", `×${next.M.toFixed(3).replace(/0$/, "")}`],
    ["武器伤害倍率", `×${next.power.toFixed(2)}`],
    ["全局增伤", pct(p.globalDamageBonus ?? 0)],
    ["布场间隔", `${Number(domainCastInterval(p.fireRate).toFixed(3))} 秒`],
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
    ["护盾剩余", shield ? `${f(Math.max(0, d.shieldUntil - c.time))} 秒` : "—"],
  ]);

  put("stat-sustain", [
    ["生命回复", `${(p.regen * healing).toFixed(2)}/s`],
    ["本波治疗和吸血效率", difficultyPercent(healing)],
    ["吸血属性", pct(p.lifesteal)],
    ["爆发吸血基础效率", pct(DOMAIN_DAMAGE.lifesteal)],
    ["单次吸血上限", `${f(p.maxhp * DOMAIN_DAMAGE.lifestealCap * healing)} HP`],
    ["单次总回复上限", `${f(p.maxhp * DOMAIN_DAMAGE.healingCap * healing)} HP`],
    ["质量虹吸", domainHas(next, "质量虹吸") ? "已学习" : "未学习"],
  ]);

  put("stat-utility", [
    ["当前移速", `${f(playerMoveSpeed(c))} px/s`],
    ["施法距离", `${f(p.attackRange)} px`],
    ["范围倍率", `×${p.area.toFixed(2)}`],
    ["领域半径", `${f(next.fieldR)} px`],
    ["领域最长持续", `${f(next.fieldLife)} 秒`],
    ["收拢时长", `${DOMAIN.collapse} 秒`],
  ]);

  put("stat-info", [
    ["人物等级", p.lvl],
    ...growthRows(c),
    [wave.preview ? "下一波" : "当前波次", wave.waveText],
    ["难度阶层", wave.tier],
    [wave.preview ? "下波规则" : "本波规则", wave.rules],
  ]);

  show("stat-weapon");
  show("stat-special");
  show("stat-special-upgrades");
  show("stat-special-rules");
  const title = show("stat-special-title");
  if (title) {
    const phase = d.collapse ? "正在收拢" : c.wavePhase === "rest" ? "下波重新布场" :
      c.wavePhase === "collect" ? "收球中" : `已布 ${d.fields.length}/3`;
    title.textContent = `坍缩领域 · ${phase}`;
  }

  const special = domainReadout(c);
  special.push(
    ["领域每跳伤害", f(domainFieldDamage(next))],
    ["跳伤间隔", `${DOMAIN.fieldTick} 秒`],
    ["空间斩伤害", slash ? f(domainDamage(next, "fieldSlash")) : `Lv.${DOMAIN_UNLOCK_LEVELS.slash} 解锁`],
    ["无量空处", voidActive ? "已解锁" : `Lv.${DOMAIN_UNLOCK_LEVELS.void} 解锁`],
  );
  if (slash) special.push(["连斩间隔", `${DOMAIN.fieldSlash} 秒`]);
  if (voidActive) special.push(
    ["过载所需", `${(DOMAIN.infoBuild / next.M).toFixed(2)} 秒`],
    ["普通敌人首次停滞", `${f(Math.min(DOMAIN.ccCap, DOMAIN.infoHold * next.M))} 秒`],
    ["过载恢复间隔", `${DOMAIN.infoRecovery} 秒`],
  );
  put("stat-special", special);

  show("stat-special-status");
  const statusTitle = show("stat-special-status-title");
  document.getElementById("stat-special-status-list")?.classList.remove("mage-status");
  if (statusTitle) statusTitle.textContent = hole
    ? `当前黑洞 · 形成时武器 Lv.${s.level}`
    : d.collapse ? "即将形成的黑洞" : domainHas(next, "引力核心") ? "黑洞预览 · 按捕获 0 个敌人计算" : "黑洞预览";

  const holeRows: Row[] = [
    ["形成主爆发", f(domainDamage(s, "birth"))],
    ["附带真伤", f(domainDamage(s, "true"))],
    ["生命压缩比例", pct(DOMAIN_DAMAGE.currentHp * s.M)],
    ["生命压缩上限", f(domainCurrentHpDamage(s, Number.MAX_VALUE))],
    ["持续跳伤", f(domainDamage(s, "holeTick"))],
    ["跳伤间隔", `${DOMAIN.holeTick} 秒`],
    ["黑洞半径", `${f(s.holeR)} px`],
    ["基础持续", `${f(s.holeLife)} 秒`],
    ["护甲穿透", pct(s.armorPen)],
  ];
  if (hole && domainHas(s, "回响奇点")) holeRows.push(["击杀续时", `${Number(hole.extension.toFixed(2))} 秒`]);
  if (holeSlash) holeRows.push(
    ["黑洞斩击", f(domainDamage(s, "holeSlash"))],
    ["连斩间隔", `${DOMAIN.holeSlash} 秒`],
  );
  if (domainUpgrade(s, "terminal")) holeRows.push(["结束爆发", f(domainDamage(s, "terminal"))]);
  put("stat-special-status-list", holeRows);

  const progress = document.getElementById("stat-special-progress");
  if (progress) {
    progress.hidden = false;
    const hint = c.tutorialMode ? "练习不计经验。正式对局靠黑洞形成时伤敌升级武器。" :
      d.level >= DOMAIN.maxLevel ? `武器已满级。领域值上限为 ${DOMAIN.valueCap}，与武器等级分开计算。` :
      `黑洞形成时伤敌，武器经验 +1，多目标只算一次。Lv.${nextLevel} ${nextUpgrade}。`;
    progress.innerHTML = `<p class="stats-help">${esc(hint)}</p>`;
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
      : `<div class="special-upgrade-empty">Lv.${DOMAIN_UNLOCK_LEVELS.slash} 解锁斩击领域，Lv.${DOMAIN_UNLOCK_LEVELS.void} 解锁无量空处。其他等级随机获得一项不重复的升级。</div>`;
  }

  put("stat-special-rules-list", [
    [
      "武器经验",
      "黑洞形成时，爆发让至少一个敌人损失生命，武器经验 +1。击杀也算，打中多个仍只加 1 点。只捕获、落空或被无敌挡住都不计。普通领域、后续持续伤害、斩击、终末和余烬也不计。",
    ],
    [
      "升级生效",
      "整次爆发结算完才获得经验。已展开的领域和已形成的黑洞保留原来的数值，新布下的领域和之后形成的黑洞才会变强。",
    ],
    [
      "领域落点",
      `自动瞄准最近的敌人，预判它 ${DOMAIN.deploy} 秒后的位置。落地后固定在原地，吸入途中和中心都有伤害。`,
    ],
    [
      "收拢间隔",
      `三个领域收拢成黑洞。每次开始收拢后，至少等 ${DOMAIN.collapseLock} 秒才能再次收拢，称为坍缩锁。收拢结束就可以继续布场。已有三个领域时，新领域会替换最早的一个。` +
        (domainHas(next, "质量回收") ? `质量回收只减少布场冷却，每轮最多减 ${DOMAIN.refundCap} 秒，开始收拢时重置额度。` : ""),
    ],
    [
      "收拢目标选择",
      `开始收拢时，三个圈内的敌人算作捕获，重叠只算一次。接下来 ${DOMAIN.collapse} 秒，中心跟随射程内的目标。优先锁定可攻击的首领，其次是捕获的敌人，再选最近敌人。目标失效才重选，无目标时保留落点。`,
    ],
    [
      "领域重叠",
      `同一敌人最多受到两份普通领域的持续伤害。最强的一份按全额，第二份按 ${difficultyPercent(DOMAIN_DAMAGE.overlap)}。第二个领域有引力汇流时提高到 ${difficultyPercent(DOMAIN_DAMAGE.confluenceOverlap)}。普通领域的连斩每轮只打它一次。`,
    ],
    [
      "黑洞巡游",
      "形成后缓慢追向附近密集的怪群，伤害与牵引跟随黑洞移动。移动不会重复触发形成爆发，也不会延长持续时间。",
    ],
    [
      "数值说明",
      "面板列出伤害基准，未计全局增伤、暴击、敌人状态或防御。普通领域显示下次施放的数值。收拢时按已捕获的数量预览黑洞，形成后显示当前黑洞的数值。",
    ],
    [
      "形成爆发",
      "黑洞形成时同时造成引力主爆发、附带真伤和生命压缩。主爆发和空间斩可暴击，真伤、生命压缩、持续伤害和结束爆发不暴击。",
    ],
    [
      "生命压缩",
      "按敌人受击前的当前生命计算，最多造成面板所列的压缩上限。属于引力伤害，仍受护甲、减伤与无敌影响。捕获加成、质量聚焦和全局增伤不提高这部分伤害。",
    ],
    [
      "无量空处",
      `武器 Lv.${DOMAIN_UNLOCK_LEVELS.void} 解锁。敌人留在圈内约 ${(DOMAIN.infoBuild / next.M).toFixed(2)} 秒后会过载，暂停行动和牵引。普通敌人首次停滞约 ${f(Math.min(DOMAIN.ccCap, DOMAIN.infoHold * next.M))} 秒。恢复 ${DOMAIN.infoRecovery} 秒后才可重新积累，多个圈重叠不会加快过载。`,
    ],
    [
      "控制抗性",
      "精英所受牵引和定身、停滞时间减半。首领免疫定身和停滞，减速效果减半。学会绝对引力，精英受到全额领域牵引，首领追逐时受到 30% 的收拢和黑洞牵引。",
    ],
    [
      "共享递减",
      `定身和停滞连续生效时，时长依次为 ${DOMAIN.ccDiminishing.map(difficultyPercent).join("、")}。第三次后不再接受新的定身和停滞，直到两者都结束再过 ${DOMAIN.ccImmunity} 秒。`,
    ],
    [
      "吸血与虹吸",
      lifestealRule("黑洞形成时的主爆发", DOMAIN_DAMAGE.lifesteal, DOMAIN_DAMAGE.lifestealCap, healing, "每次") +
        `质量虹吸同受治疗效率影响，合计上限为最大生命的 ${difficultyPercent(DOMAIN_DAMAGE.healingCap * healing)}。`,
    ],
    [
      "武器成长",
      `Lv.1–4 伤害倍率依次为 ${[1, 2, 3, 4].map((lv) => `×${domainWeaponMultiplier(lv).toFixed(2)}`).join("、")}。Lv.${DOMAIN_DAMAGE.earlyPowerRecoveryLevel} 为 ×${domainWeaponMultiplier(DOMAIN_DAMAGE.earlyPowerRecoveryLevel).toFixed(2)}，之后每级增加 ${DOMAIN_DAMAGE.levelGain}，满级 ×${domainWeaponMultiplier(DOMAIN.maxLevel).toFixed(2)}。`,
    ],
    [
      "下一级武器倍率",
      d.level < DOMAIN.maxLevel
        ? `Lv.${nextLevel} ×${domainWeaponMultiplier(nextLevel).toFixed(2)}，${nextUpgrade}`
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
      `领域值除以 ${DOMAIN.valueBase} 得到效果倍率，用于增强伤害、牵引、控制和辅助。白、绿、紫、金卡依次增加 ${DOMAIN_VALUE_GAINS.join("、")} 点，和人物升级合计最多 ${ATTRIBUTE_CAPS.domainValue} 点。`,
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
            items.map((u) => renderTalentBadge(u, p.upCounts[u.n] ?? 1)).join("") +
            `</div></div>`
          );
        })
        .join("");
    }
  }
}
