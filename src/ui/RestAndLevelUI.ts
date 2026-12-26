import { katanaLevel } from "../game/data/katanaGrowth";
import { SPEED_ADVANCED } from "../game/data/talents/warrior";
import { WARRIOR_BALANCE } from "../game/data/warriorBalance";
import { isKatanaRun, KATANA_OPENING_PLACEHOLDERS } from "../game/data/katanaRework";
import { ENEMY_ENTRIES, ENEMY_ID_PREFIX } from "../game/codex/codexData";
import { attributeStatSources } from "../game/core/AttributeSources";
import {
  formatAttrDelta,
  groupLabel,
  rarityLabel,
  resolveAttrChoice,
  toAttributePoint,
  type AttrChoice,
  type AttrGroup,
} from "../game/core/AttributeSystem";
import { laserDps } from "../game/core/DamageMath";
import type { GameCore } from "../game/core/GameCore";
import { laserRange, laserRecharge } from "../game/core/LaserSystem";
import { mageCircleRadius, mageInterval, mageWindup } from "../game/core/MageSystem";
import { missileRadius, missileRange, missileReload } from "../game/core/MissileSystem";
import { mageIsGrandmaster } from "../game/core/MageProgressionSystem";
import type { StatId } from "../game/core/StatModel";
import { applyTalentStatProjection } from "../game/core/TalentStatSources";
import { eliteQuotaForWave, isTalentWave } from "../game/core/WaveSystem";
import type { Player, Talent } from "../game/core/types";
import { ATTRIBUTE_CAPS, DODGE_OFFER_LIMIT, lifestealCap } from "../game/data/attributeBalance";
import { DOMAIN_DAMAGE, LASER_DAMAGE, MISSILE_DAMAGE } from "../game/data/combatBalance";
import { domainCastInterval } from "../game/data/domain";
import { LASER } from "../game/data/laser";
import { MISSILE } from "../game/data/missile";
import { BOSS, BOSS_HP_GROWTH, isBossWave } from "../game/data/boss";
import { TALENT_FALLBACK_POINTS, fmtTime } from "../game/data/constants";
import {
  ABYSS_START_WAVE,
  STANDARD_VICTORY_WAVE,
  difficultyPercent,
  resolveDifficulty,
  resolveHealingEfficiency,
} from "../game/data/difficulty";
import { MAGE_ELEMENTS, MAGE_REACTIONS } from "../game/data/elementalMage";
import {
  ETYPES,
  eliteSpeciesForSlot,
  ordinaryEnemyPool,
  waveTheme,
} from "../game/data/enemies";
import { keyLabel } from "../game/data/keybindings";
import { SPECIAL_LIFESTEAL_MUL } from "../game/data/specialShot";
import { statBase } from "../game/data/stats";
import {
  CAT_COLOR,
  CAT_ICO,
  TIERS,
  UPGRADES,
  displayTalentTier,
  talentChain,
  talentRequirement,
  physMitPct,
} from "../game/data/talents";
import { SHARD_MILESTONES, shardReward } from "../game/meta/techTree";
import { element } from "./dom";
import {
  esc,
  renderIcon,
  renderSourceIcon,
  renderTalentIcon,
  replaceEmojisWithIcons,
  type IconId,
} from "./icons";
import { DMG_NAMES, hide, lianShanDesc, obeliskRewardLabel } from "./uiShared";

const ATTR_STAT_ICON: Readonly<Partial<Record<StatId, IconId>>> = {
  attack: "sword",
  domainValue: "galaxy",
  fireRate: "fastForward",
  critChance: "target",
  critMultiplier: "explosion",
  globalDamageBonus: "starburst",
  maxHp: "heart",
  defense: "armor",
  dodge: "swirl",
  lifesteal: "fang",
  regen: "sparkle",
  moveSpeed: "boot",
  attackRange: "ruler",
  area: "globe",
  laserRechargeEfficiency: "battery",
};

const GROUP_STYLE: Readonly<Record<AttrGroup, { icon: IconId; cls: string }>> = {
  offense: { icon: "sword", cls: "grp-offense" },
  defense: { icon: "shield", cls: "grp-defense" },
  special: { icon: "fang", cls: "grp-special" },
  utility: { icon: "compass", cls: "grp-utility" },
};

const DMG_BAR_COLOR: Readonly<Record<string, string>> = {
  bullet: "#57e6ff",
  laser: "#57e6ff",
  missileMain: "#ff8c3a",
  missileSwarm: "#ffd24a",
  missileArc: "#ffe14a",
  missileBurn: "#ff5b5b",
  orbit: "#4dd44d",
  chain: "#ffe14a",
  meteor: "#ff8c3a",
  explode: "#ff5b5b",
  thorns: "#4dd44d",
  burn: "#ff8c3a",
  shock: "#c07bff",
  reflect: "#9dff9d",
  melee: "#ff4d6d",
  iai: "#ff4d6d",
  blades: "#7af1d7",
  qi: "#57e6ff",
  fissure: "#ff8c3a",
  tri: "#ffd24a",
  cast: "#b05cff",
  element: "#57e6ff",
  reaction: "#c07bff",
  domain: "#8a5cff",
};

const ENEMY_NAME_MAP: ReadonlyMap<string, string> = new Map(
  ENEMY_ENTRIES.map((entry) => [
    entry.id.slice(ENEMY_ID_PREFIX.length),
    entry.name,
  ]),
);

const STAT_SHORT_NOTE: Readonly<Partial<Record<StatId, string>>> = {
  attack: "提升基础伤害基准",
  fireRate: "提升基础攻击频率",
  critChance: "提高触发暴击概率",
  critMultiplier: "提高暴击伤害倍率",
  globalDamageBonus: "放大全来源输出伤害",
  maxHp: "按当前比例同步提升生命",
  dodge: "概率完全免除单次伤害",
  lifesteal: "命中按比例回复生命",
  regen: "每秒持续回复生命",
  moveSpeed: "提升角色移动速度",
  attackRange: "扩大索敌与攻击距离",
  area: "扩大技能与法阵半径",
};

const SVG_SPLIT_RE = /(<svg\b[\s\S]*?<\/svg>)/gi;
const NUM_HIGHLIGHT_RE =
  /(?:&[a-zA-Z0-9#]+;)|(?<![A-Za-z_])([+\-−×]?\d+(?:\.\d+)?(?:\s*(?:%|px|秒|次|层|发|把|道|格|段|只|点|倍))?)/g;

interface AttrPreview {
  gainText: string;
  capLabel: string;
  beforeText: string;
  afterText: string;
  cap: number | null;
  capText: string | null;
  pctBefore: number;
  pctAfter: number;
  capState: "none" | "near" | "at" | "already";
  derivedMitBefore: number | null;
  derivedMitAfter: number | null;
  blessed: AttrChoice | null;
  qualityDelta: number;
}

function activateCard(event: KeyboardEvent): boolean {
  if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return false;
  event.preventDefault();
  return !event.repeat && !event.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey;
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function clonePlayerForPreview(p: Player): Player {
  return {
    ...p,
    // 只比较永久属性。休整期间消退的狂热与战意不应改变卡片对比。
    haste: 0,
    rageT: 0,
    ...(p.resistances ? { resistances: { ...p.resistances } } : {}),
    ...(p.typeDamageBonus ? { typeDamageBonus: { ...p.typeDamageBonus } } : {}),
    ...(p.formDamageBonus ? { formDamageBonus: { ...p.formDamageBonus } } : {}),
    ...(p.skillDamageBonus
      ? { skillDamageBonus: { ...p.skillDamageBonus } }
      : {}),
  };
}

function readStatValue(p: Player, stat: StatId): number {
  switch (stat) {
    case "attack":
      return p.damage;
    case "domainValue":
      return p.domainValue ?? 100;
    case "fireRate":
      return p.fireRate;
    case "critChance":
      return Math.min(1, p.crit);
    case "critMultiplier":
      return p.critMul;
    case "globalDamageBonus":
      return p.globalDamageBonus ?? 0;
    case "maxHp":
      return p.maxhp;
    case "defense":
      return p.defense ?? 0;
    case "dodge":
      return p.dodge;
    case "lifesteal":
      return p.lifesteal;
    case "regen":
      return p.regen;
    case "moveSpeed":
      return p.speed;
    case "attackRange":
      return p.attackRange;
    case "area":
      return p.area;
    case "laserRechargeEfficiency":
      return p.laserRechargeEfficiency ?? 0;
    default:
      return 0;
  }
}

function formatStatNum(v: number, digits = 1): string {
  const fixed = v.toFixed(digits);
  return fixed.replace(/\.0+$/, "");
}

function formatStatValue(stat: StatId, value: number): string {
  switch (stat) {
    case "attack":
    case "maxHp":
    case "domainValue":
    case "defense":
      return formatStatNum(value);
    case "fireRate":
      return `${value.toFixed(2)}/秒`;
    case "critChance":
    case "dodge":
    case "lifesteal":
      return `${formatStatNum(value * 100, 2)}%`;
    case "critMultiplier":
    case "area":
      return `${formatStatNum(value * 100)}%`;
    case "globalDamageBonus":
    case "laserRechargeEfficiency":
      return `+${formatStatNum(value * 100)}%`;
    case "regen":
      return `${value.toFixed(1)}/秒`;
    case "moveSpeed":
      return formatStatNum(value, 1);
    case "attackRange":
      return `${Math.round(value)}px`;
    default:
      return formatStatNum(value, 1);
  }
}

function resolveStatCap(core: GameCore, stat: StatId): number | null {
  const base = statBase(core.prof, core.warriorStyle, core.mageWeapon);
  switch (stat) {
    case "domainValue":
      return ATTRIBUTE_CAPS.domainValue;
    case "fireRate":
      return base.fireRate * ATTRIBUTE_CAPS.fireRateMul;
    case "critChance":
      return 1;
    case "dodge":
      return DODGE_OFFER_LIMIT;
    case "lifesteal":
      return lifestealCap(core.prof);
    case "regen":
      return ATTRIBUTE_CAPS.regen;
    case "attackRange":
      return isKatanaRun(core) ? ATTRIBUTE_CAPS.katanaRange : null;
    case "moveSpeed":
      return base.speed * ATTRIBUTE_CAPS.moveSpeedMul;
    case "laserRechargeEfficiency":
      return ATTRIBUTE_CAPS.laserRechargeEfficiency;
    default:
      return null;
  }
}

/** 比较数字用武器的实际单位，进度条仍按底层属性离上限有多远计算。 */
function formatProjectedStat(core: GameCore, stat: StatId, p: Player): string {
  const seconds = (v: number) => `${v.toFixed(3).replace(/0$/, "")}秒`;
  const radius = (v: number) => `${formatStatNum(v)}px`;
  if (stat === "attackRange" && isKatanaRun(core)) return `${Number(p.attackRange.toFixed(2))}px`;
  if (core.prof === "shooter") {
    if (core.shooterWeapon === "laser") {
      if (stat === "fireRate") return `${laserDps(p, core.laserLevel).toFixed(1)} DPS`;
      if (stat === "attackRange") return radius(laserRange(core, p));
      if (stat === "laserRechargeEfficiency") return seconds(laserRecharge(core, 0, p));
    } else if (core.shooterWeapon === "missile") {
      if (stat === "fireRate") return seconds(missileReload(core, p));
      if (stat === "attackRange") return radius(missileRange(core, p));
      if (stat === "area") return radius(missileRadius(core, p));
    }
  }
  if (core.prof === "mage") {
    if (stat === "fireRate") {
      return core.mageWeapon === "domain"
        ? seconds(domainCastInterval(p.fireRate))
        : seconds(mageWindup(core, p.fireRate) + mageInterval(core, p.fireRate));
    }
    if (stat === "area" && core.mageWeapon === "arcane") return radius(mageCircleRadius(core, p));
  }
  return formatStatValue(stat, readStatValue(p, stat));
}

function weaponNote(core: GameCore, stat: StatId): string | undefined {
  const pct = (n: number) => Math.round(n * 10000) / 100 + "%";
  if (stat === "regen" || stat === "lifesteal") {
    const healing = resolveHealingEfficiency(core.waveN + 1, core.difficultyTier);
    const effective = (n: number) => pct(n * healing);
    if (stat === "regen")
      return healing < 1 ? `下波受腐化影响，按 ${pct(healing)} 回复` : undefined;
    if (core.prof === "shooter" && core.shooterWeapon === "charged")
      return `下波吸血效率 · 普通弹 ${pct(healing)} · 强化弹及轨迹 ${effective(SPECIAL_LIFESTEAL_MUL)}`;
    if (core.prof === "mage" && core.mageWeapon === "arcane")
      return `下波本体吸血效率 ${pct(healing)}，棱镜与分影不吸血`;
    if (core.prof === "shooter" && core.shooterWeapon === "laser")
      return `下波仅主束 · ${effective(LASER_DAMAGE.lifesteal)} 效率 · 每秒上限 ${effective(LASER.lifeStealHpPerSecond)} 最大生命`;
    if (core.prof === "shooter" && core.shooterWeapon === "missile")
      return `下波仅主爆炸 · ${effective(MISSILE_DAMAGE.lifesteal)} 效率 · 每秒上限 ${effective(MISSILE.healHpPerSecond)} 最大生命`;
    if (core.prof === "mage" && core.mageWeapon === "domain")
      return `下波仅形成爆发 · ${effective(DOMAIN_DAMAGE.lifesteal)} 效率 · 每次上限 ${effective(DOMAIN_DAMAGE.lifestealCap)} 最大生命`;
    if (healing < 1) return `下波受腐化影响，吸血效率 ${pct(healing)}`;
  }
  if (stat === "fireRate") {
    if (core.prof === "mage") return core.mageWeapon === "domain"
      ? "缩短布场间隔，连斩频率与坍缩锁不变"
      : "当前拍周期，含施法前摇与间隔";
    if (core.prof === "shooter" && core.shooterWeapon === "laser") return "单束基础秒伤，不含聚焦和临时加速";
    if (core.prof === "shooter" && core.shooterWeapon === "missile") return "常规装填用时，不含临时加速";
  }
  if (stat === "laserRechargeEfficiency") return "常规回充用时，不含击杀回收";
  if (stat === "area" && core.prof === "shooter" && core.shooterWeapon === "missile")
    return "显示主弹半径，小弹和共振范围也会扩大";
  if (stat === "area" && core.prof === "mage")
    return core.mageWeapon === "domain" ? "扩大普通领域与黑洞半径" : "显示法阵半径，含咏唱调律";
  if (stat === "dodge") return `达到 ${pct(DODGE_OFFER_LIMIT)} 后不再抽到，本次增量全部生效`;
  return undefined;
}

function computeAttrPreview(core: GameCore, choice: AttrChoice): AttrPreview {
  const { choice: effective, blessed, qualityDelta } = resolveAttrChoice(core, choice);
  const simBefore = clonePlayerForPreview(core.player);
  const simAfter = clonePlayerForPreview(core.player);
  const attrsBefore = attributeStatSources(core.attributePicks);
  const attrsAfter = attributeStatSources([
    ...core.attributePicks,
    toAttributePoint(effective),
  ]);
  const persistent = { potionMaxHpGrow: core.potionMaxHpGrow };
  applyTalentStatProjection(
    simBefore,
    persistent,
    attrsBefore.scalars,
    core.prof,
    core.warriorStyle,
    core.mageWeapon,
    attrsBefore.keyed,
  );
  applyTalentStatProjection(
    simAfter,
    persistent,
    attrsAfter.scalars,
    core.prof,
    core.warriorStyle,
    core.mageWeapon,
    attrsAfter.keyed,
  );

  const stat = effective.def.stat;
  const before = readStatValue(simBefore, stat);
  const after = readStatValue(simAfter, stat);
  const cap = resolveStatCap(core, stat);
  const capText = cap === null ? null :
    stat === "fireRate" || stat === "laserRechargeEfficiency"
      ? formatProjectedStat(core, stat, { ...simAfter, [stat]: cap })
      : formatStatValue(stat, cap);
  const capLabel = stat === "dodge" ? "停止出卡" :
    stat === "laserRechargeEfficiency" ? "最快回充" :
    stat === "fireRate" && core.prof === "mage" ? "最短周期" :
    stat === "fireRate" && core.prof === "shooter" && core.shooterWeapon === "missile" ? "最快装填" : "上限";
  const gainText = cap !== null && effective.def.stage === "flat"
    ? formatAttrDelta(effective.def, Math.max(0, after - before))
    : effective.text;

  let pctBefore = 0;
  let pctAfter = 0;
  let capState: AttrPreview["capState"] = "none";
  if (cap !== null && cap > 0) {
    pctBefore = clampPct((before / cap) * 100);
    pctAfter = clampPct((after / cap) * 100);
    if (before >= cap - 1e-6) capState = "already";
    else if (after >= cap - 1e-6) capState = "at";
    else if (after / cap >= 0.8) capState = "near";
  }

  let derivedMitBefore: number | null = null;
  let derivedMitAfter: number | null = null;
  if (stat === "defense") {
    derivedMitBefore = physMitPct(before);
    derivedMitAfter = physMitPct(after);
  }

  return {
    gainText,
    capLabel,
    beforeText: formatProjectedStat(core, stat, simBefore),
    afterText: formatProjectedStat(core, stat, simAfter),
    cap,
    capText,
    pctBefore,
    pctAfter,
    capState,
    derivedMitBefore,
    derivedMitAfter,
    blessed: blessed ? effective : null,
    qualityDelta,
  };
}

/** 只列命运税本身的倍率。W20 起首领生命走独立成长。 */
function nextWaveTax(core: GameCore, qualityDelta: number) {
  const wave = core.waveN + 1;
  const diff = resolveDifficulty(wave, core.qualityScore + qualityDelta, {
    tier: core.difficultyTier, fateTax: core.fateTax,
  });
  const independentBossHp = isBossWave(wave) && wave >= BOSS_HP_GROWTH.fromWave;
  const hp = `${independentBossHp ? "仅随从" : "敌方"}生命 +${difficultyPercent(diff.fateTaxHpBonus)}`;
  return {
    text: `${hp} · 攻击 +${difficultyPercent(diff.fateTaxAttackBonus)} · 额外减伤 ${difficultyPercent(diff.qualityDr)}`,
    hp: diff.fateTaxHpBonus,
    attack: diff.fateTaxAttackBonus,
    dr: diff.qualityDr,
  };
}

function formatTalentDesc(text: string): string {
  const iconHtml = replaceEmojisWithIcons(text, "1.05em");
  return iconHtml
    .split(SVG_SPLIT_RE)
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      return part.replace(NUM_HIGHLIGHT_RE, (full, num: string | undefined) => {
        if (!num) return full;
        return `<strong class="num-hi">${num}</strong>`;
      });
    })
    .join("");
}

function renderChainBar(u: Talent, meta: ReturnType<typeof talentChain>, requirement: string): string {
  const req = requirement ? `<span class="chain-req">${esc(requirement)}</span>` : "";
  if (meta) {
    const dots: string[] = [];
    for (let step = 1; step <= meta.max; step++) {
      if (step > 1) dots.push('<span class="chain-link"></span>');
      const cls =
        step < meta.current
          ? "is-done"
          : step === meta.current
            ? "is-curr"
            : "is-next";
      dots.push(`<span class="chain-dot ${cls}"></span>`);
    }
    const next = meta.steps[meta.current]?.map((card) => card.n).join(" / ");
    const preview = next ? `<span class="chain-req">→ ${esc(next)}</span>` : "";
    return `<div class="chain-row"><span class="chain-dots" aria-hidden="true">${dots.join("")}</span><span class="chain-label">L${meta.current}/${meta.max}</span>${req}${preview}</div>`;
  }
  if (u.slot === "秘传") {
    return `<div class="chain-row is-secret"><span class="chain-secret-tag">${renderIcon("crown", "0.95em")} 秘传</span>${req}</div>`;
  }
  return req ? `<div class="chain-row">${req}</div>` : "";
}

/** 短提示只在保底或新加入普通池时出现，完整数值留给图鉴。 */
const WAVE_TACTICS: Readonly<Record<string, string>> = {
  bat: "留出退路",
  shooter: "横移避弹",
  brute: "绕开正面",
  charger: "横移躲冲锋",
  drummer: "优先击杀",
  bomber: "避开爆心",
  splitter: "留意分裂",
  spinner: "绕开蛛网",
  burrower: "离开出土圈",
  lobber: "绕开火地",
  bulwark: "绕到侧面",
  tether: "横移出线",
};

function waveThreat(key: string, guaranteed: boolean): string {
  const hint = WAVE_TACTICS[key];
  return `<span class="intel-chip is-cyan">${guaranteed ? "必出" : "可能出现"} ${esc(enemyDisplayName(key))}${hint ? ` · ${esc(hint)}` : ""}</span>`;
}

function enemyDisplayName(key: string, elite = false): string {
  if (elite && key === "brute") {
    return ENEMY_NAME_MAP.get("brute_elite") ?? ENEMY_NAME_MAP.get(key) ?? key;
  }
  return ENEMY_NAME_MAP.get(key) ?? key;
}

function formatDamageTaken(value: number): string {
  if (value <= 0) return "0";
  if (value < 1) return value.toFixed(1);
  return String(Math.round(value));
}

function ensureChildDiv(
  parent: HTMLElement,
  id: string,
  className: string,
  insertBefore?: Node | null,
): HTMLElement {
  const existing = document.getElementById(id);
  if (existing) {
    if (existing.parentElement !== parent) {
      parent.insertBefore(existing, insertBefore ?? null);
    }
    return existing;
  }
  const node = document.createElement("div");
  node.id = id;
  node.className = className;
  parent.insertBefore(node, insertBefore ?? null);
  return node;
}

function ensureStatsButton(
  parent: HTMLElement,
  id: string,
  onClick: () => void,
  insertBefore?: Node | null,
): HTMLButtonElement {
  const existing = document.getElementById(id);
  if (existing instanceof HTMLButtonElement) {
    existing.onclick = onClick;
    if (existing.parentElement !== parent) {
      parent.insertBefore(existing, insertBefore ?? null);
    }
    return existing;
  }
  const btn = document.createElement("button");
  btn.id = id;
  btn.type = "button";
  btn.className = "btn bp-sub-btn";
  btn.onclick = onClick;
  parent.insertBefore(btn, insertBefore ?? null);
  return btn;
}

export class RestAndLevelUI {
  constructor(
    private readonly core: GameCore,
    private readonly hasOverlay: () => boolean,
  ) {}

  bind(): void {
    this.ensureStructure();
    element("attr-refresh").onclick = () => {
      this.core.refreshAttr();
    };
    element("bp-katana-skip").onclick = () => this.core.skipBlankKatanaChoice();
    element("bp-boxskip").onclick = () => this.core.skipBoxChoices();
    element("bp-next").onclick = () => {
      this.nextWave();
    };
    element("bp-subswap").onclick = () => {
      if (!this.core.swapMageSubOrder()) return;
      this.showRestBar();
    };
    this.syncKeyLabel();
  }

  hideAll(): void {
    ["bp-level", "bp-attr", "bp-rest", "bottom-bar"].forEach(hide);
  }

  private syncChoiceWarning(): void {
    const g = this.core;
    const warning = element("choice-save-warning");
    warning.textContent = g.tutorialMode || g.wavePhase !== "rest" ? ""
      : g.runSave.conflicted ? "另一窗口已更改存档，本窗口不再保存"
      : g.victoryRecordPending ? "通关战绩待登记，无尽进度暂未保存"
      : g.lastRunSaveError ? "本次选择未保存，可按暂停键重试"
      : "";
  }

  syncKeyLabel(): void {
    const nextKey = keyLabel(this.core.keybinds.nextWave);
    const statsKey = keyLabel(this.core.keybinds.stats);
    const nextBtn = document.getElementById("bp-next");
    if (nextBtn) {
      const label = this.core.runSave.conflicted ? "不存档继续"
        : this.core.lastRunSaveError ? "进度未保存，继续下一波" : "开始下一波";
      nextBtn.innerHTML = `${renderIcon("play", "1.05em")} <span>${label}</span> <span class="px-keycap keycap-on-primary">${esc(nextKey)}</span>`;
    }
    for (const id of ["bp-attr-stats", "bp-level-stats"]) {
      const btn = document.getElementById(id);
      if (btn) {
        btn.innerHTML = `${renderIcon("chart", "1em")} <span>查看属性</span> <span class="px-keycap">${esc(statsKey)}</span>`;
      }
    }
    this.syncRefreshButton();
  }

  /** v128：休整面板的「下一波」快捷键是否可用（按钮实际可见时才生效）。 */
  canUseNextWaveShortcut(): boolean {
    const bar = document.getElementById("bp-rest");
    return (
      !!bar &&
      !bar.classList.contains("hidden") &&
      this.core.state === "play" &&
      !this.hasOverlay()
    );
  }

  /** 与「下一波」按钮完全同一条路径；返回是否真的进入了下一波。 */
  nextWave(): boolean {
    if (!this.core.startNextWave()) return false;
    element("bottom-bar").classList.add("hidden");
    element("bp-rest").classList.add("hidden");
    return true;
  }

  choose(index: number): void {
    this.core.chooseSlot(index);
  }

  drawCards(hasReplacement = this.core.hasTalentReplacement()): void {
    const box = element("bp-cards");
    box.innerHTML = "";
    // 仅在选择核心或第二项进阶时并排显示四个流派。占位不写入 slots。
    const offerSchools = isKatanaRun(this.core) && this.core.bpMode === "level" &&
      (this.core.slots[0]?.u.cat === "核心" ||
        (this.core.slots[0]?.u.cat === "进阶" && SPEED_ADVANCED.some(card => this.core.player.upCounts[card.n])));
    box.classList.toggle("katana-opening", offerSchools);
    if (this.core.blankKatanaChoice) {
      for (let i = 0; i < 3; i++) {
        const card = document.createElement("button");
        card.type = "button";
        card.disabled = true;
        card.className = "card px-card katana-blank";
        card.innerHTML = '<span aria-hidden="true">◇</span><span>空白天赋</span>';
        box.appendChild(card);
      }
      return;
    }
    const firstPick = this.core.player.picks.length === 0;
    const isElementPick = this.core.mageElementPickPending !== null;
    const showKeycap = this.core.bpMode === "level" || this.core.bpMode === "box";
    this.core.slots.forEach((s, i) => {
      const u = s.u;
      const lv = this.core.player.upCounts[u.n] || 0;
      const desc =
        u.n === "连闪"
          ? lianShanDesc(this.core.warriorStyle)
          : u.dyn
            ? u.dyn(this.core.player)
            : u.d;
      const displayTier = displayTalentTier(u, UPGRADES);
      const chain = isElementPick ? null : talentChain(u, UPGRADES);
      const requirement = isElementPick ? "" : talentRequirement(u);
      const next = chain?.steps[chain.current]?.map((card) => card.n).join(" 或 ");
      const isNew = lv === 0 && (u.mech || firstPick) && !isElementPick;
      const catColor = CAT_COLOR[u.cat] ?? "#eef1fb";
      const el = document.createElement("div");
      el.className =
        `card px-card px-card-r${displayTier} talent-card` +
        (isNew ? " new" : "");
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      el.setAttribute(
        "aria-label",
        [`第 ${i + 1} 项：${u.n}`, TIERS[displayTier], chain && `第 ${chain.current} 层，共 ${chain.max} 层`, requirement, next && `后续可选 ${next}`, desc].filter(Boolean).join("，"),
      );
      el.onkeydown = (event) => {
        if (activateCard(event)) this.choose(i);
      };

      const tierBadge =
        displayTier > 0
          ? `<span class="ribbon-tier">${renderIcon("diamond", "0.9em")} ${esc(TIERS[displayTier])}</span>`
          : `<span class="ribbon-tier is-common">${esc(TIERS[0])}</span>`;
      const category = this.core.katanaOpening ? "极速流" : u.cat;
      const catChip = `<span class="ribbon-cat" style="color:${esc(catColor)}">${renderTalentIcon(CAT_ICO[u.cat] ?? "", "1em")} <span>${esc(category)}</span></span>`;
      const keycapHtml = showKeycap
        ? `<span class="px-keycap card-keycap">${i + 1}</span>`
        : "";
      const newBadge = isNew
        ? `<span class="new-badge">${renderIcon("star", "0.85em")} NEW</span>`
        : "";
      const chainHtml = isElementPick ? "" : renderChainBar(u, chain, requirement);

      el.innerHTML =
        `<div class="card-ribbon r${displayTier}">` +
        `<div class="ribbon-left">${tierBadge}${catChip}</div>` +
        keycapHtml +
        `</div>` +
        `<div class="talent-head">` +
        `<span class="ico-frame">${renderTalentIcon(u.ico, 24)}</span>` +
        `<div class="talent-title-col">` +
        `<div class="nm">${esc(u.n)}</div>` +
        newBadge +
        `</div></div>` +
        chainHtml +
        `<div class="ds"><span class="ds-inner">${formatTalentDesc(desc)}</span></div>`;

      if (!s.used && hasReplacement) {
        const rb = document.createElement("button");
        rb.type = "button";
        rb.className = "refr";
        rb.innerHTML = `${renderIcon("refresh", "0.95em")} <span>换一张</span>`;
        rb.setAttribute("aria-label", `刷新第 ${i + 1} 张卡片（限一次）`);
        rb.onclick = (e) => {
          e.stopPropagation();
          if (this.core.refreshSlot(i)) {
            const nextCard = box.querySelectorAll<HTMLElement>(".card")[i];
            if (e.detail === 0) nextCard?.focus();
            nextCard?.scrollIntoView({ block: "nearest" });
          }
        };
        el.appendChild(rb);
      }
      el.onclick = () => {
        this.choose(i);
      };
      box.appendChild(el);
    });
    if (offerSchools) {
      for (const [school, name] of KATANA_OPENING_PLACEHOLDERS) {
        const card = document.createElement("button");
        card.type = "button";
        card.disabled = true;
        card.className = "card px-card katana-blank";
        card.innerHTML = '<small>' + esc(school) + '</small><strong>' +
          (this.core.katanaOpening ? esc(name) : "空白天赋") + '</strong><small>开发中</small>';
        box.appendChild(card);
      }
    }
  }

  openLevelPanel(): void {
    const mode = this.core.bpMode;
    if (mode !== "level" && mode !== "box") {
      this.closeLevelPanelIfDone();
      return;
    }
    this.ensureStructure();
    const blank = this.core.blankKatanaChoice;
    const speedStage = isKatanaRun(this.core) && mode === "level" ? this.core.slots[0]?.u.cat : undefined;
    element("bp-katana-skip").classList.toggle("hidden", !blank);
    element("bp-boxskip").classList.toggle("hidden", mode !== "box");
    const box = mode === "box";
    const pending = this.core.mageElementPickPending;
    const title = document.querySelector<HTMLElement>("#bp-level .bp-title");
    if (title) {
      title.innerHTML = speedStage === "核心" ? "太刀 · 选择流派核心"
        : speedStage === "进阶" ? "极速流 · 居合进阶"
        : speedStage === "终极" ? "极速流 · 终极二选一"
        : blank ? `太刀 Lv.${katanaLevel(this.core.katanaXp)} · 天赋选择`
        : box
        ? `${renderIcon("gift", "1.1em")} <span>开启宝箱</span>`
        : pending === "grandmaster"
          ? `${renderIcon("crown", "1.1em")} <span>元素大法师觉醒</span>`
          : pending
            ? `${renderIcon("orb", "1.1em")} <span>法杖 Lv.${this.core.mageStaffLevel}</span>`
            : `${renderIcon("arrowUp", "1.1em")} <span>天赋强化</span>`;
    }
    const pills = document.getElementById("level-pills");
    if (pills) {
      const items: string[] = [];
      if (box) {
        items.push(
          `<span class="bp-pill is-gold">剩余强化 ${this.core.boxPicks} 次</span>`,
        );
      } else if (pending === "grandmaster") {
        items.push('<span class="bp-pill is-gold">选择主元素</span>');
      } else if (pending) {
        items.push(
          `<span class="bp-pill is-cyan">选择第${pending === "first" ? "一" : pending === "second" ? "二" : "三"}元素</span>`,
        );
      } else {
        if (this.core.startTalentPending) {
          items.push('<span class="bp-pill is-gold">开局首卡</span>');
        }
        items.push(
          `<span class="bp-pill is-cyan">待选 ${this.core.pendingLevels}</span>`,
        );
      }
      pills.innerHTML = items.join("");
    }
    const hasReplacement = this.core.hasTalentReplacement();
    const hint = document.querySelector<HTMLElement>(
      "#bp-level .level-subhint",
    );
    if (hint) {
      if (speedStage === "核心") {
        hint.textContent = `移动或挥砍命中积势。满 ${WARRIOR_BALANCE.iai.cap} 层，脚下势条开始呼吸，按 ${keyLabel(this.core.keybinds.iai)} 或 ${keyLabel(this.core.keybinds.dash)} 释放居合。`;
        hint.classList.remove("hidden");
      } else if (speedStage === "进阶") {
        hint.textContent = this.core.slots.length === 1
          ? "继续专精极速流，学齐两项进阶后，太刀 Lv.11 可选终极。其余流派开发中。"
          : "先选一项，下一次可学另一项。两项都学会后，太刀 Lv.11 可选终极。";
        hint.classList.remove("hidden");
      } else if (speedStage === "终极") {
        hint.textContent = `首次获得时充满能量，战斗中按 [${keyLabel(this.core.keybinds.ultimate)}] 消耗 ${WARRIOR_BALANCE.ultimate.cost} 点释放。两种终极互斥。`;
        hint.classList.remove("hidden");
      } else if (blank) {
        hint.textContent = this.core.ultimate.art
          ? "本次天赋尚未开放，跳过只消耗本次选择。"
          : "本次天赋尚未开放，跳过不影响 Lv.11 的终极选择。";
        hint.classList.remove("hidden");
      } else if (pending === "grandmaster") {
        hint.textContent = "每 4 拍：副1 → 副2 → 主基础 → 主强";
        hint.classList.remove("hidden");
      } else if (pending) {
        hint.textContent = "仅显示尚未持有的元素";
        hint.classList.remove("hidden");
      } else if (!box && !hasReplacement) {
        hint.textContent = "当前可选天赋已全部列出";
        hint.classList.remove("hidden");
      } else {
        hint.textContent = "";
        hint.classList.add("hidden");
      }
    }
    this.syncKeyLabel();
    this.syncChoiceWarning();
    this.drawCards(hasReplacement);
    element("bp-attr").classList.add("hidden");
    element("bp-level").classList.remove("hidden");
    element("bp-level").scrollTop = 0;
    element("bp-rest").classList.add("hidden");
    element("bottom-bar").classList.remove("hidden");
  }

  closeLevelPanelIfDone(): void {
    if (this.core.pendingLevels > 0 || this.core.mageElementPickPending) return;
    element("bp-level").classList.add("hidden");
    if (this.core.boxPicks > 0) {
      this.core.openBoxPanel();
      return;
    }
    if (this.core.wavePhase === "rest") {
      this.showRestBar();
    } else {
      element("bottom-bar").classList.add("hidden");
    }
  }

  /**
   * 属性强化面板（S1）：四方向各一格 + 整体刷新一次 + 决策对照条。
   */
  openAttrPanel(): void {
    if (this.core.bpMode !== "attr") {
      this.closeAttrPanelIfDone();
      return;
    }
    this.ensureStructure();
    const g = this.core;
    // 刷新会替换整组 DOM。只有键盘焦点原本在卡片或刷新键上时才把它移到新卡。
    const focus = document.activeElement;
    const focusIndex = !g.attrRefreshUsed || !focus?.matches(":focus-visible") ? -1
      : focus.id === "attr-refresh" ? 0 : Array.from(element("attr-cards").children).indexOf(focus);
    const title = document.querySelector<HTMLElement>("#attr-title");
    if (title) {
      title.innerHTML = `${renderIcon("diamond", "1.1em")} <span>属性强化</span>`;
    }
    const pills = document.getElementById("attr-pills");
    if (pills) {
      const list = [
        `<span class="bp-pill is-cyan">属性点 ${g.attributePoints}</span>`,
        `<span class="bp-pill">选择额度 ${g.attrPicks}</span>`,
        `<span class="bp-pill is-green">可选 ${Math.min(g.attributePoints, g.attrPicks)} 次</span>`,
      ];
      if (g.attrQualityBoosts > 0) {
        list.push(
          `<span class="bp-pill is-gold">${renderIcon("sparkle", "0.95em")} 祝福 ×${g.attrQualityBoosts}</span>`,
        );
      }
      if (g.fateTax) {
        list.push('<span id="attr-tax" class="bp-pill is-gold"></span>');
      }
      pills.innerHTML = list.join("");
    }
    const hint = document.querySelector<HTMLElement>("#attr-hint");
    if (hint) {
      hint.textContent = "";
      hint.classList.add("hidden");
    }
    this.syncKeyLabel();
    this.syncChoiceWarning();
    this.drawAttrCards();
    const panel = element("bp-attr");
    panel.classList.remove("hidden");
    panel.scrollTop = 0;
    if (focusIndex >= 0) element("attr-cards").querySelectorAll<HTMLElement>(".card")[focusIndex]?.focus();
    element("bp-level").classList.add("hidden");
    element("bp-rest").classList.add("hidden");
    element("bottom-bar").classList.remove("hidden");
  }

  drawAttrCards(): void {
    const box = element("attr-cards");
    box.innerHTML = "";
    const tax = this.core.fateTax ? document.getElementById("attr-tax") : null;
    const currentTax = tax ? nextWaveTax(this.core, 0) : null;
    const taxLabel = `W${this.core.waveN + 1} 命运税`;
    const currentText = currentTax ? `${taxLabel} · 当前 · ${currentTax.text}` : "";
    if (tax) tax.textContent = currentText;
    this.core.attrChoices.forEach((c, i) => {
      const preview = computeAttrPreview(this.core, c);
      const grp = GROUP_STYLE[c.def.group];
      const iconId = ATTR_STAT_ICON[c.def.stat] ?? grp.icon;
      const effectiveRarity = preview.blessed ? preview.blessed.rarity : c.rarity;
      const el = document.createElement("div");
      el.className = `card px-card px-card-r${c.rarity} attr-card`;
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      let taxTag = "";
      let taxDetail = "";
      if (tax && currentTax) {
        const after = nextWaveTax(this.core, preview.qualityDelta);
        const same = currentTax.hp === after.hp && currentTax.attack === after.attack && currentTax.dr === after.dr;
        const change = same ? "same" : preview.qualityDelta > 0 ? "up" : "down";
        const label = change === "same" ? "税不变" : change === "up" ? "增税" : "减税";
        taxTag = `<span class="attr-tax-change is-${change}">${label}</span>`;
        taxDetail = `，${label}，选后${taxLabel} · ${after.text}`;
        const showTax = () => { tax.textContent = `${taxLabel} · 选 ${i + 1} 后 · ${after.text}`; };
        const resetTax = () => { tax.textContent = currentText; };
        el.onmouseenter = showTax;
        el.onfocus = showTax;
        el.onmouseleave = resetTax;
        el.onblur = resetTax;
      }
      const atLimit = preview.capState === "at" || preview.capState === "already";
      const capMsg = preview.capText && (atLimit || preview.capState === "near")
        ? `，${preview.capLabel} ${preview.capText}`
        : "";
      const noteText =
        weaponNote(this.core, c.def.stat) ??
        c.hint ??
        (c.def.stat === "defense" ? "按护甲公式减免物理伤害" : null) ??
        STAT_SHORT_NOTE[c.def.stat] ??
        "";
      el.setAttribute(
        "aria-label",
        `第 ${i + 1} 项：${c.label} ${preview.gainText}，${rarityLabel(effectiveRarity)}，当前 ${preview.beforeText} 到 ${preview.afterText}${capMsg}${noteText ? "，" + noteText : ""}${taxDetail}`,
      );
      el.onkeydown = (event) => {
        if (activateCard(event)) this.core.chooseAttr(i);
      };

      const blessHtml = preview.blessed
        ? `<span class="bless-chip">${renderIcon("sparkle", "0.9em")} ${c.def.stage === "flat" ? "实得" : "祝福"} ${esc(preview.gainText)} (${esc(rarityLabel(effectiveRarity))})</span>`
        : "";
      const capBadge = c.def.stat === "dodge"
        ? (atLimit ? '<span class="cap-tag is-at">不再出现</span>' : "")
        : preview.capState === "already"
          ? '<span class="cap-tag is-at">已达上限</span>'
          : preview.capState === "at"
            ? '<span class="cap-tag is-at">将达上限</span>'
            : preview.capState === "near"
              ? '<span class="cap-tag is-near">接近上限</span>'
              : "";

      let barHtml = "";
      if (preview.cap !== null && preview.capText) {
        const gainPct = Math.max(0, preview.pctAfter - preview.pctBefore);
        barHtml =
          `<div class="cmp-bar-meta"><span>${preview.capLabel} ${esc(preview.capText)}</span>${capBadge}</div>` +
          `<div class="cmp-bar" aria-hidden="true">` +
          `<span class="cmp-bar-curr" style="width:${preview.pctBefore.toFixed(1)}%"></span>` +
          `<span class="cmp-bar-gain${preview.capState === "at" ? " is-cap" : ""}" style="left:${preview.pctBefore.toFixed(1)}%;width:${gainPct.toFixed(1)}%"></span>` +
          `</div>`;
      } else if (
        preview.derivedMitBefore !== null &&
        preview.derivedMitAfter !== null
      ) {
        const mitGain = Math.max(
          0,
          preview.derivedMitAfter - preview.derivedMitBefore,
        );
        barHtml =
          `<div class="cmp-bar-meta"><span>物理减伤 ${preview.derivedMitBefore}% → ${preview.derivedMitAfter}%</span></div>` +
          `<div class="cmp-bar" aria-hidden="true">` +
          `<span class="cmp-bar-curr" style="width:${clampPct(preview.derivedMitBefore).toFixed(1)}%"></span>` +
          `<span class="cmp-bar-gain" style="left:${clampPct(preview.derivedMitBefore).toFixed(1)}%;width:${clampPct(mitGain).toFixed(1)}%"></span>` +
          `</div>`;
      }

      el.innerHTML =
        `<div class="card-ribbon r${c.rarity}">` +
        `<div class="ribbon-left">` +
        `<span class="ribbon-tier">${renderIcon("diamond", "0.9em")} ${esc(rarityLabel(c.rarity))}</span>` +
        `<span class="ribbon-cat ${grp.cls}">${renderIcon(grp.icon, "0.95em")} <span>${esc(groupLabel(c.def.group))}</span></span>` +
        `</div>` +
        `<span class="px-keycap card-keycap">${i + 1}</span>` +
        `</div>` +
        `<div class="attr-head">` +
        `<span class="ico-frame attr-ico-32">${renderIcon(iconId, 32)}</span>` +
        `<div class="nm attr-name">${esc(c.label)}</div>` +
        taxTag +
        `</div>` +
        `<div class="attr-delta-row">` +
        `<span class="attr-delta r${c.rarity}">${preview.blessed ? "原档 " + esc(c.text) : esc(preview.gainText)}</span>` +
        blessHtml +
        `</div>` +
        `<div class="attr-compare">` +
        `<div class="cmp-values">` +
        `<span class="cmp-before">${esc(preview.beforeText)}</span>` +
        `<span class="cmp-arrow" aria-hidden="true">→</span>` +
        `<span class="cmp-after">${esc(preview.afterText)}</span>` +
        `</div>` +
        barHtml +
        `</div>` +
        (noteText ? `<div class="attr-note">${esc(noteText)}</div>` : "");

      el.onclick = () => this.core.chooseAttr(i);
      box.appendChild(el);
    });
  }

  closeAttrPanelIfDone(): void {
    if (this.core.attrPicks > 0 && this.core.attributePoints > 0) return;
    element("bp-attr").classList.add("hidden");
    if (this.core.mageElementPickPending || this.core.pendingLevels > 0) {
      this.core.openLevelPanel();
      return;
    }
    if (this.core.boxPicks > 0) {
      this.core.openBoxPanel();
      return;
    }
    if (this.core.wavePhase === "rest") {
      this.showRestBar();
    } else {
      element("bottom-bar").classList.add("hidden");
    }
  }

  syncCheckpoint(): void {
    const g = this.core;
    this.syncKeyLabel();
    this.syncChoiceWarning();
    const shards = element("rest-shards");
    const paid = g.runTech.paid.some((wave) => wave === g.waveN);
    const pending = g.pendingShards;
    shards.classList.toggle("hidden", g.tutorialMode || (!paid && !pending));
    shards.classList.toggle("is-error", pending > 0);
    const hint = g.waveN === SHARD_MILESTONES[0].wave && !g.runTech.pure && !g.runTech.enabled.length
      ? " · 主菜单「星渊科技树」可配置机关，仅新局生效" : "";
    const reward = pending ? `残片 ${pending} 待补发`
      : paid ? `本波已领 ${shardReward(g.waveN, g.fateTax)} 枚残片${hint}` : "";
    shards.innerHTML = reward ? `${renderIcon("shard")} <span>${esc(reward)}</span>` : "";
    const saveBadge = document.getElementById("rest-autosave-badge");
    if (saveBadge) {
      if (g.tutorialMode) {
        saveBadge.classList.add("hidden");
        saveBadge.classList.remove("is-error");
        saveBadge.textContent = "";
        saveBadge.removeAttribute("title");
      } else if (g.runSave.conflicted || g.lastRunSaveError) {
        saveBadge.classList.remove("hidden");
        saveBadge.classList.add("is-error");
        saveBadge.innerHTML = `${renderIcon("warning", "0.95em")} <span>${g.runSave.conflicted ? "存档已变更" : "存档失败"}</span>`;
        saveBadge.title = g.runSave.conflicted
          ? "另一窗口已更改存档。本窗口不会覆盖它，请返回主菜单查看。"
          : g.victoryRecordPending ? "通关战绩待登记，暂不保存无尽进度。"
          : "本次进度未保存。请检查原存档是否兼容、存储空间与权限是否可用。";
      } else if (g.hasSavedCheckpoint) {
        saveBadge.classList.remove("hidden");
        saveBadge.classList.remove("is-error");
        saveBadge.innerHTML = `${renderIcon("check", "0.95em")} <span>已自动存档</span>`;
        saveBadge.title = "退出后可在主界面点击「继续冒险」从当前休整点续玩";
      } else {
        saveBadge.classList.add("hidden");
        saveBadge.classList.remove("is-error");
        saveBadge.textContent = "";
        saveBadge.removeAttribute("title");
      }
    }
  }

  showRestBar(): void {
    this.ensureStructure();
    this.syncCheckpoint();
    const g = this.core;

    // 顶部标题、战果、留存额度与机关收益
    const title = document.querySelector<HTMLElement>("#bp-rest .rest-title");
    if (title) {
      const iconId: IconId = isBossWave(g.waveN) ? "crown" : "check";
      title.innerHTML = `${renderIcon(iconId, "1.1em")} <span>第 ${g.waveN} 波 · 清场完成</span>`;
    }
    const badges = document.getElementById("rest-badges");
    if (badges) {
      const stats = g.waveResult ?? { elapsed: g.time, kills: g.kills, damageTaken: g.runDamageTaken };
      const suffix = g.waveResult ? "" : "（累计）";
      const isNoHit = stats.damageTaken <= 0;
      const dmgBadge = isNoHit
        ? `<div class="rest-badge is-flawless">${renderIcon("shieldBadge", "1.05em")} <span class="badge-k">承伤${suffix}</span> <strong class="badge-v">无伤</strong></div>`
        : `<div class="rest-badge is-hurt">${renderIcon("heart", "1.05em")} <span class="badge-k">承伤${suffix}</span> <strong class="badge-v">${esc(formatDamageTaken(stats.damageTaken))}</strong></div>`;
      badges.innerHTML =
        `<div class="rest-badge">${renderIcon("clock", "1.05em")} <span class="badge-k">用时${suffix}</span> <strong class="badge-v">${esc(fmtTime(stats.elapsed))}</strong></div>` +
        `<div class="rest-badge">${renderIcon("skull", "1.05em")} <span class="badge-k">击杀${suffix}</span> <strong class="badge-v">${stats.kills}</strong></div>` +
        dmgBadge;
      // 所有来源的未用额度都会跨波保留。没有属性点时不会再打开选卡面板。
      if (g.attributePoints === 0 && g.attrPicks > 0 && !g.tutorialMode) {
        badges.insertAdjacentHTML("beforeend",
          `<div class="rest-badge is-carry" title="获得属性点后，可在休整时继续使用这些选择额度。">` +
          `<span class="badge-k">属性点 0</span> <span>保留 ${g.attrPicks} 次额度</span></div>`);
      }
      const reward = g.waveResult?.obeliskReward;
      if (reward) {
        badges.insertAdjacentHTML("beforeend",
          `<div class="rest-badge is-obelisk">${renderIcon("obelisk", "1.1em")} <span>方尖碑 · ${obeliskRewardLabel(reward)}</span></div>`);
      }
    }

    // 副元素交换按钮（元素大法师）
    const subSwap = element("bp-subswap");
    const grandmaster = mageIsGrandmaster(g);
    subSwap.classList.toggle("hidden", !grandmaster);
    if (grandmaster) {
      const names = g.mageSubOrder.map((e) => MAGE_ELEMENTS[e].name);
      subSwap.innerHTML = `${renderIcon("swap", "1.05em")} <span>副元素 ${esc(names.join(" → "))}</span>`;
    }

    // 中部：横向可视化伤害柱状占比条
    const damage = g.waveDamage();
    const reportValue = (n: number) => n > 0 && n < 1 ? "＜1" : String(Math.round(n));
    const total = Object.values(damage).reduce((a, b) => a + (b ?? 0), 0);
    const totalBadge = document.getElementById("rest-total-dmg");
    if (totalBadge) {
      totalBadge.textContent = `本波 ${reportValue(total)}（含溢出）`;
    }
    const items = Object.keys(DMG_NAMES)
      .map((k) => ({
        k,
        v: damage[k as keyof typeof damage] || 0,
      }))
      .filter((x) => x.v > 0);
    items.sort((a, b) => b.v - a.v);

    let html = "";
    if (total <= 0 || items.length === 0) {
      html = '<div class="dmg-empty">本波没有造成伤害</div>';
    } else {
      html += '<div class="dmg-bars">';
      for (const it of items) {
        const pct = (it.v / total) * 100;
        const pctText = pct < 1 ? "<1%" : `${Math.round(pct)}%`;
        const color = DMG_BAR_COLOR[it.k] ?? "#57e6ff";
        const name = DMG_NAMES[it.k] ?? it.k;
        html +=
          `<div class="dmg-bar-row">` +
          `<div class="dmg-src">${renderSourceIcon(it.k, 16)}<span class="dmg-name">${esc(name)}</span></div>` +
          `<div class="dmg-track" aria-hidden="true"><div class="dmg-fill" style="width:${clampPct(pct).toFixed(1)}%;background-color:${color}"></div></div>` +
          `<div class="dmg-val">${reportValue(it.v)}</div>` +
          `<div class="dmg-pct">${pctText}</div>` +
          `</div>`;
      }
      html += "</div>";
      if (g.prof === "mage" && g.mageWeapon === "arcane") {
        const detail = g.waveMageDamage();
        const direct = (
          [
            ["本体", detail.body],
            ["折射", detail.refract],
          ] as [string, number][]
        ).filter(([, v]) => v > 0);
        const reactions = Object.entries(detail.reaction)
          .filter(([, value]) => value > 0)
          .map(
            ([id, value]) =>
              `${esc(MAGE_REACTIONS[id as keyof typeof MAGE_REACTIONS].name)} <b>${reportValue(value)}</b>`,
          );
        if (direct.length || reactions.length) {
          html += '<div class="mage-sub-row">';
          if (direct.length) {
            html += `<span class="mage-sub-chip">法阵扣血 ${direct.map(([n, v]) => `${esc(n)} <b>${reportValue(v)}</b>`).join(" · ")}</span>`;
          }
          if (reactions.length) {
            html += `<span class="mage-sub-chip">反应扣血 ${reactions.join(" · ")}</span>`;
          }
          html += "</div>";
        }
      }
    }
    element("bp-report").innerHTML = html;

    // 底部：下一波情报栏
    this.renderNextWaveIntel(g.waveN + 1);
    element("bp-attr").classList.add("hidden");

    element("bp-level").classList.add("hidden");
    element("bp-rest").classList.remove("hidden");
    element("rest-details").scrollTop = 0;
    element("bottom-bar").classList.remove("hidden");
  }

  private renderNextWaveIntel(nextWave: number): void {
    const intel = document.getElementById("rest-intel");
    if (!intel) return;
    const boss = isBossWave(nextWave);
    const isFinalBoss =
      boss && nextWave === STANDARD_VICTORY_WAVE && !this.core.endlessMode;
    const isAbyssStart = nextWave === ABYSS_START_WAVE;
    const nextDiff = resolveDifficulty(nextWave, this.core.qualityScore, {
      tier: this.core.difficultyTier,
      fateTax: this.core.fateTax,
    });
    const eliteCount = eliteQuotaForWave(nextWave);
    const nextQuota = this.core.waveQuota(nextWave);
    const theme = waveTheme(nextWave);

    intel.classList.toggle("is-boss", boss);
    intel.classList.toggle("is-abyss", !boss && isAbyssStart);
    intel.classList.toggle("is-elite", !boss && !isAbyssStart && eliteCount > 0);

    const chips: string[] = [];
    const reward = shardReward(nextWave, this.core.fateTax);
    if (reward && !this.core.endlessMode && !this.core.tutorialMode) {
      chips.push(`<span class="intel-chip is-gold">${renderIcon("shard")} 清场奖励 · 星渊残片 ${reward}</span>`);
    }
    if (nextDiff.tier > 0 || nextDiff.fateTax) {
      chips.push(
        `<span class="intel-chip${nextDiff.fateTax ? " is-gold" : ""}">T${nextDiff.tier}${nextDiff.fateTax ? "·命运税" : ""}</span>`,
      );
    }
    if (isAbyssStart) {
      chips.push('<span class="intel-chip is-abyss">深渊狂潮开启</span>');
    }
    if (nextDiff.totalDr > 0) {
      chips.push(
        `<span class="intel-chip is-abyss">总韧性 ${esc(difficultyPercent(nextDiff.totalDr))}</span>`,
      );
    }
    if (nextDiff.inAbyss) {
      chips.push(
        `<span class="intel-chip is-abyss">腐化 ${esc(difficultyPercent(nextDiff.healingDecay))}</span>`,
      );
    }
    if (boss) {
      if (isFinalBoss) {
        chips.push('<span class="intel-chip is-gold">标准通关战</span>');
      }
      chips.push('<span class="intel-chip is-danger">三阶段 · 转阶段免伤</span>');
      chips.push('<span class="intel-chip is-cyan">首领与随从都要清完</span>');
      chips.push(
        `<span class="intel-chip">必掉 ${BOSS.reward.chests} 宝箱 · ${BOSS.reward.potions} 血包</span>`,
      );
      const bossHeading = isFinalBoss
        ? `下一波：W${nextWave} 终极首领 · ${BOSS.name}`
        : `下一波：W${nextWave} 首领 · ${BOSS.name}`;
      intel.innerHTML =
        `<div class="intel-main">${renderIcon("warning", "1.05em")}${renderIcon("crown", "1.05em")} <span>${esc(bossHeading)}</span></div>` +
        `<div class="intel-chips">${chips.join("")}</div>`;
      return;
    }

    chips.push(`<span class="intel-chip">配额 ${nextQuota}</span>`);
    if (theme.signature) chips.push(waveThreat(theme.signature, true));
    for (const key of ordinaryEnemyPool(nextWave)) {
      if (key !== theme.signature && ETYPES[key].w0 === nextWave) chips.push(waveThreat(key, false));
    }
    if (nextWave === 5) {
      chips.push('<span class="intel-chip">普通怪开始成对出现</span>');
    }
    if (isTalentWave(nextWave) && !isKatanaRun(this.core)) {
      chips.push(`<span class="intel-chip is-gold">清场选天赋 · 无候选补 ${TALENT_FALLBACK_POINTS} 属性点</span>`);
    }

    if (eliteCount > 0) {
      const elites: string[] = [];
      for (let slot = 0; slot < eliteCount; slot++) {
        elites.push(enemyDisplayName(eliteSpeciesForSlot(slot), true));
      }
      chips.unshift(
        `<span class="intel-chip is-danger">${esc(elites.join(" / "))}</span>`,
      );
      if (nextWave >= nextDiff.eliteAffixFrom) {
        chips.push('<span class="intel-chip is-danger">带词缀</span>');
      }
      intel.innerHTML =
        `<div class="intel-main">${renderIcon("warning", "1.05em")} <span>下一波：W${nextWave} ${esc(theme.name)} · 精英 ×${eliteCount}</span></div>` +
        `<div class="intel-chips">${chips.join("")}</div>`;
      return;
    }

    intel.innerHTML =
      `<div class="intel-main">${renderIcon(isAbyssStart ? "tornado" : "compass", "1.05em")} <span>下一波：W${nextWave} ${esc(theme.name)}${isAbyssStart ? " · 深渊狂潮" : ""}</span></div>` +
      `<div class="intel-chips">${chips.join("")}</div>`;
  }

  private syncRefreshButton(): void {
    const btn = document.getElementById("attr-refresh");
    if (!(btn instanceof HTMLButtonElement)) return;
    const used = this.core.attrRefreshUsed;
    btn.disabled = used;
    btn.innerHTML = used
      ? `${renderIcon("refresh", "1em")} <span>本轮已刷新</span>`
      : `${renderIcon("refresh", "1em")} <span>刷新</span> <span class="px-keycap">R</span>`;
  }

  private ensureStructure(): void {
    const levelPanel = element("bp-level");
    const attrPanel = element("bp-attr");
    const restPanel = element("bp-rest");
    levelPanel.classList.add("px-panel");
    attrPanel.classList.add("px-panel");
    restPanel.classList.add("px-panel");

    // #bp-level header pills + footer
    const levelHeader = levelPanel.querySelector<HTMLElement>(".level-header");
    if (levelHeader) {
      const hint = levelHeader.querySelector(".level-subhint");
      ensureChildDiv(levelHeader, "level-pills", "bp-pills", hint);
    }
    const levelFooter = ensureChildDiv(
      levelPanel,
      "level-footer",
      "bp-footer",
    );
    const blankSkip = element("bp-katana-skip");
    if (blankSkip.parentElement !== levelFooter) levelFooter.appendChild(blankSkip);
    const boxSkip = element("bp-boxskip");
    boxSkip.classList.add("bp-sub-btn");
    if (boxSkip.parentElement !== levelFooter) {
      levelFooter.appendChild(boxSkip);
    }
    ensureStatsButton(
      levelFooter,
      "bp-level-stats",
      () => this.core.toggleStats(),
      boxSkip,
    );

    // #bp-attr header pills + footer
    const attrHeader = attrPanel.querySelector<HTMLElement>(".level-header");
    if (attrHeader) {
      const hint = attrHeader.querySelector("#attr-hint");
      ensureChildDiv(attrHeader, "attr-pills", "bp-pills", hint);
    }
    const attrFooter = ensureChildDiv(attrPanel, "attr-footer", "bp-footer");
    const refreshBtn = element("attr-refresh");
    refreshBtn.classList.add("bp-sub-btn");
    if (refreshBtn.parentElement !== attrFooter) {
      attrFooter.appendChild(refreshBtn);
    }
    ensureStatsButton(attrFooter, "bp-attr-stats", () =>
      this.core.toggleStats(),
    );

    // #bp-rest header badges + total damage chip
    const restHeader = restPanel.querySelector<HTMLElement>(".rest-header");
    if (restHeader) {
      ensureChildDiv(restHeader, "rest-badges", "rest-badges");
    }
    const reportWrap =
      restPanel.querySelector<HTMLElement>(".rest-report-wrap");
    if (reportWrap) {
      const secTitle =
        reportWrap.querySelector<HTMLElement>(".rest-section-title");
      if (secTitle && !document.getElementById("rest-total-dmg")) {
        secTitle.classList.add("rest-section-head");
        secTitle.innerHTML =
          '<span>本波伤害构成</span><span id="rest-total-dmg" class="rest-total-chip">总伤害 0</span>';
      }
    }
    element("bp-next").classList.add("rest-next-btn");
  }
}
