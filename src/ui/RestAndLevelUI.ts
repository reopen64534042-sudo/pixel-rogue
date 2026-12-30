import { IS_DEMO } from "../config/edition";
import { pickText, isEn } from "../i18n";
import { attrGroupName, attrStatHint, attrStatLabel, damageSourceName, difficultyEffectsText, rarityName } from "../i18n/statText";
import { bossName, enemyName, waveTacticHint, waveThemeName } from "../i18n/enemyText";
import { talentName, talentCategory, talentRequirementText, talentPreviewText, talentDetailText } from "../i18n/rangerText";
import { katanaLevel } from "../game/data/katanaGrowth";
import { activeKatanaDraft, branchChoices } from "../game/core/TalentSystem";
import { canTakeRouteCard, isLegacyOffer } from "../game/core/TalentRoutes";
import { hasKatanaShadow, isKatanaRun, KATANA_OPENING_PLACEHOLDERS, SHADOW_CORE } from "../game/data/katanaRework";
import { ENEMY_ENTRIES, ENEMY_ID_PREFIX } from "../game/codex/codexData";
import { resolveOffer, type AttributeOffer } from "../game/core/growth/AttributeOffers";
import { ATTRIBUTE_EPSILON, permanentCap, permanentValue as readStatValue } from "../game/core/growth/AttributeProjection";
import {
  formatAttrDelta,
  type AttrGroup,
} from "../game/core/AttributeSystem";
import { laserDps, lifestealLimit } from "../game/core/DamageMath";
import type { GameCore } from "../game/core/GameCore";
import { laserRange, laserRecharge } from "../game/core/LaserSystem";
import { mageCircleRadius, mageInterval, mageWindup } from "../game/core/MageSystem";
import { missileRadius, missileRange, missileReload } from "../game/core/MissileSystem";
import { mageIsGrandmaster } from "../game/core/MageProgressionSystem";
import type { StatId } from "../game/core/StatModel";
import { eliteQuotaForWave, isTalentWave } from "../game/core/WaveSystem";
import type { Player, Talent } from "../game/core/types";
import { DOMAIN_DAMAGE, LASER_DAMAGE, MISSILE_DAMAGE } from "../game/data/combatBalance";
import { domainCastInterval } from "../game/data/domain";
import { MISSILE } from "../game/data/missile";
import { BOSS, BOSS_HP_GROWTH, isBossWave } from "../game/data/boss";
import { REST_HEAL_SECONDS, fmtTime, hitAmountText } from "../game/data/constants";
import { hpLossLabel } from "./hitInfo";
import {
  ABYSS_START_WAVE,
  STANDARD_VICTORY_WAVE,
  difficultyPercent,
  resolveDifficulty,
  resolveHealingEfficiency,
} from "../game/data/difficulty";
import { MAGE_CASTS_PER_ELEMENT, MAGE_ELEMENTS, MAGE_REACTIONS } from "../game/data/elementalMage";
import {
  ETYPES,
  eliteSpeciesForSlot,
  ordinaryEnemyPool,
  waveTheme,
} from "../game/data/enemies";
import { keyLabel } from "../game/data/keybindings";
import { PAD } from "../input/GamepadSource";
import { keycap } from "./inputHints";
import { SPECIAL_LIFESTEAL_MUL } from "../game/data/specialShot";
import { WARRIOR_BALANCE } from "../game/data/warriorBalance";
import {
  CAT_COLOR,
  CAT_ICO,
  UPGRADES,
  displayTalentTier,
  talentChain,
} from "../game/data/talents";
import { SHARD_MILESTONES, shardReward } from "../game/meta/techTree";
import { CHOICE_SIGIL, choiceFrame } from "./choiceArt";
import { element, hasNavigationFocus } from "./dom";
import {
  esc,
  renderIcon,
  renderSourceIcon,
  renderTalentIcon,
  type IconId,
} from "./icons";
import { formatTalentDesc } from "./talentText";
import { branchLabel, drawRouteFooter, finalCount, finalOffer, focusTalent, syncRouteBack } from "./talentRoutes";
import { hide, obeliskRewardLabel } from "./uiShared";
import { damageReport, reportValue } from "./damageReport";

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

const GROUP_ICON: Readonly<Record<AttrGroup, IconId>> = {
  offense: "sword",
  defense: "shield",
  special: "fang",
  utility: "compass",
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
  shadow: "#c699ff",
  shadowCross: "#99f7e2",
  shadowRush: "#c699ff",
  shadowReturn: "#93b8ff",
  shadowSever: "#99f7e2",
  shadowWeave: "#95e4ec",
  shadowSwap: "#83aeff",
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

interface AttrPreview {
  label: string;
  weaponNote?: string;
  gainText: string;
  gainUnit?: string;
  capLabel: string;
  beforeText: string;
  afterText: string;
  capText: string | null;
  capState: "none" | "near" | "at" | "already";
  resistance?: string;
  blessed: boolean;
  rawText: string;
  cappedWithoutBoost: boolean;
  qualityDelta: number;
}

function activateCard(event: KeyboardEvent): boolean {
  if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return false;
  event.preventDefault();
  return !event.repeat && !event.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey;
}

function formatStatNum(v: number, digits = 1): string {
  return String(Number(v.toFixed(digits)));
}

function formatStatValue(stat: StatId, value: number): string {
  switch (stat) {
    case "attack":
    case "maxHp":
    case "domainValue":
    case "defense":
      return formatStatNum(value);
    case "critChance":
    case "dodge":
    case "lifesteal":
      return `${formatStatNum(value * 100, 2)}%`;
    case "critMultiplier":
    case "area":
      return `${formatStatNum(value * 100)}%`;
    case "globalDamageBonus":
    case "laserRechargeEfficiency":
      return `${value > 0 ? "+" : ""}${formatStatNum(value * 100)}%`;
    case "regen":
      return pickText(`${formatStatNum(value)}/秒`, `${formatStatNum(value)}/s`);
    case "moveSpeed":
      return formatStatNum(value, 1);
    case "attackRange":
      return `${Math.round(value)}px`;
    default:
      return formatStatNum(value, 1);
  }
}

/** 攻速可能体现为每秒伤害、攻击频率或一个完整周期的用时。 */
function speedMeasure(core: GameCore, stat: "fireRate" | "moveSpeed", p: Player) {
  if (stat === "moveSpeed") return { value: p.speed, digits: 1, unit: "" };
  if (core.prof === "shooter" && core.shooterWeapon === "laser")
    return { value: laserDps(p, core.laserLevel), digits: 1, unit: pickText("/秒", "/s") };
  if (core.prof === "shooter" && core.shooterWeapon === "missile")
    return { value: missileReload(core, p), digits: 3, unit: pickText("秒", "s"), durationLabel: pickText("装填用时", "Reload Time") };
  if (core.prof === "mage") {
    const domain = core.mageWeapon === "domain";
    const value = domain
      ? domainCastInterval(p.fireRate)
      : mageWindup(core, p.fireRate) + mageInterval(core, p.fireRate);
    return { value, digits: 3, unit: pickText("秒", "s"), durationLabel: domain ? pickText("布场间隔", "Cast Interval") : pickText("施法周期", "Cast Cycle") };
  }
  return { value: p.fireRate, digits: 2, unit: pickText("/秒", "/s") };
}

/** 选前、选后用武器的实际单位，上限判断仍按底层属性计算。 */
function formatProjectedStat(core: GameCore, stat: StatId, p: Player): string {
  if (stat === "fireRate" || stat === "moveSpeed") {
    const { value, digits, unit } = speedMeasure(core, stat, p);
    return formatStatNum(value, digits) + unit;
  }
  const radius = (v: number) => `${formatStatNum(v)}px`;
  if (stat === "attackRange" && isKatanaRun(core)) return `${Number(p.attackRange.toFixed(2))}px`;
  if (core.prof === "shooter") {
    if (core.shooterWeapon === "laser") {
      if (stat === "attackRange") return radius(laserRange(core, p));
      if (stat === "laserRechargeEfficiency") return pickText(`${formatStatNum(laserRecharge(core, 0, p), 3)}秒`, `${formatStatNum(laserRecharge(core, 0, p), 3)}s`);
    } else if (core.shooterWeapon === "missile") {
      if (stat === "attackRange") return radius(missileRange(core, p));
      if (stat === "area") return radius(missileRadius(core, p));
    }
  }
  if (stat === "area" && core.prof === "mage" && core.mageWeapon === "arcane")
    return radius(mageCircleRadius(core, p));
  return formatStatValue(stat, readStatValue(p, stat));
}

function weaponNote(core: GameCore, stat: StatId, after: Player): string | undefined {
  const pct = (n: number) => Math.round(n * 10000) / 100 + "%";
  if (stat === "regen" || stat === "lifesteal") {
    const healing = resolveHealingEfficiency(core.waveN + 1, core.difficultyTier);
    if (stat === "regen")
      return pickText(`下波回复效率 ${pct(healing)}，休整时补 ${REST_HEAL_SECONDS} 秒的量`, `Next wave: ${pct(healing)} healing. Rest grants ${REST_HEAL_SECONDS}s of regen.`);
    const limit = hitAmountText(lifestealLimit(core, after.maxhp, after.lifesteal, healing));
    const cap = pickText(`下波每秒至多回 ${limit}`, `Next wave: max ${limit}/s`);
    const rate = (n: number) => pct(n * healing * after.lifesteal);
    if (core.prof === "shooter" && core.shooterWeapon === "charged")
      return pickText(`${cap}，强化弹及轨迹按 ${pct(SPECIAL_LIFESTEAL_MUL)} 折算`, `${cap}. Charged shots & trails: ${pct(SPECIAL_LIFESTEAL_MUL)}.`);
    if (core.prof === "mage" && core.mageWeapon === "arcane")
      return pickText(`${cap}，棱镜、分影不吸血`, `${cap}. No prism or shade life steal.`);
    if (core.prof === "shooter" && core.shooterWeapon === "laser")
      return pickText(`${cap}，仅主光束吸 ${rate(LASER_DAMAGE.lifesteal)}`, `${cap}. Main beam only: ${rate(LASER_DAMAGE.lifesteal)}.`);
    if (core.prof === "shooter" && core.shooterWeapon === "missile")
      return pickText(`${cap}，仅主爆吸 ${rate(MISSILE_DAMAGE.lifesteal)}`, `${cap}. Main blast only: ${rate(MISSILE_DAMAGE.lifesteal)}.`);
    if (core.prof === "mage" && core.mageWeapon === "domain")
      return pickText(`下波黑洞主爆吸 ${rate(DOMAIN_DAMAGE.lifesteal)}，每次至多回 ${hitAmountText(after.maxhp * DOMAIN_DAMAGE.lifestealCap * healing)}`, `Next blast: ${rate(DOMAIN_DAMAGE.lifesteal)}, cap ${hitAmountText(after.maxhp * DOMAIN_DAMAGE.lifestealCap * healing)} HP per hit.`);
    return cap;
  }
  if (stat === "fireRate") {
    if (core.prof === "mage") return core.mageWeapon === "domain"
      ? pickText("加快布场，不缩短两次收拢的最短间隔", "Faster casts. Minimum collapse interval unchanged.")
      : pickText("含施法准备和间隔", "Includes windup and delay.");
    if (core.prof === "shooter" && core.shooterWeapon === "laser") return pickText("单束每秒伤害，回充时间不变", "DPS per beam. Same recharge.");
    if (core.prof === "shooter" && core.shooterWeapon === "missile") return pickText("常规装填用时，不含临时加速", "Base reload without temporary buffs.");
  }
  if (stat === "laserRechargeEfficiency") return core.player.upCounts["余能回收"]
    ? pickText("两轮间的回充时间，未扣击杀回收", "Recharge before kill refunds.") : pickText("缩短两轮间的等待，聚焦速度不变", "Less downtime. Same focus speed.");
  if (stat === "area" && core.prof === "shooter" && core.shooterWeapon === "missile")
    return pickText("小弹和共振同步扩大", "Also widens minis and resonance.");
  if (stat === "area" && core.prof === "mage")
    return core.mageWeapon === "domain" ? pickText("扩大普通领域与黑洞半径", "Wider domains and black holes.") : pickText("显示法阵半径，含咏唱调律", "Radius includes casting bonuses.");
  if (stat === "maxHp") return pickText("保持当前生命比例", "Keeps current HP ratio.");
  if (stat === "domainValue") return pickText("增强伤害、牵引和控制，不扩大范围", "More damage, pull and control. Same area.");
  if (stat === "attack" && core.prof === "mage" && core.mageWeapon === "domain")
    return pickText("黑洞按敌人生命造成的伤害上限也提高", "Also raises the HP damage cap.");
  return undefined;
}

/** 选前、原卡和升档卡都按相同的永久属性来源投影，不修改候选或玩家。 */
function computeAttrPreview(core: GameCore, choice: AttributeOffer): AttrPreview {
  const { before: simBefore, after: simAfter, raw, blessed, qualityDelta, point } =
    resolveOffer(core, choice, core.attrQualityBoosts);
  const { def } = choice;
  const stat = def.stat;
  const weapon = core.prof === "mage" ? core.mageWeapon : core.prof === "shooter" ? core.shooterWeapon : core.prof;
  const before = readStatValue(simBefore, stat);
  const after = readStatValue(simAfter, stat);
  const cap = permanentCap(core, stat);
  const capText = cap === null ? null :
    stat === "fireRate" || stat === "laserRechargeEfficiency"
      ? formatProjectedStat(core, stat, { ...simAfter, [stat]: cap })
      : formatStatValue(stat, cap);
  const capLabel =
    stat === "laserRechargeEfficiency" ? pickText("最快回充", "Min Recharge") :
    stat === "fireRate" && core.prof === "mage" ? pickText("最短周期", "Min Cycle") :
    stat === "fireRate" && core.prof === "shooter" && core.shooterWeapon === "missile" ? pickText("最快装填", "Min Reload") : pickText("上限", "Cap");

  let capState: AttrPreview["capState"] = "none";
  if (cap !== null && cap > 0) {
    if (before >= cap - ATTRIBUTE_EPSILON) capState = "already";
    else if (after >= cap - ATTRIBUTE_EPSILON) capState = "at";
    else if (after / cap >= 0.8) capState = "near";
  }
  const cappedWithoutBoost = !blessed && core.attrQualityBoosts > 0 && choice.nextValue !== null &&
    cap !== null && readStatValue(raw, stat) >= cap - ATTRIBUTE_EPSILON;
  let label = stat === "defense" ? "防护" : stat === "critChance" ? "暴击率"
    : def.labels?.[weapon] ?? def.labels?.[core.prof] ?? def.label;
  let gainUnit = def.unit;
  let gainText = def.stage === "flat"
    ? formatAttrDelta(def, Number((after - before).toFixed(9)))
    : formatAttrDelta(def, point.value);
  if (stat === "attackRange" && capState === "at") {
    gainUnit = "px";
    gainText = "+" + formatStatNum(after - before, 2) + gainUnit;
  }
  // 触顶时不能继续宣传完整的加成百分比，按卡面实际单位显示差值。
  if ((capState === "at" || capState === "already") && (stat === "fireRate" || stat === "moveSpeed")) {
    const start = speedMeasure(core, stat, simBefore);
    const end = speedMeasure(core, stat, simAfter);
    const diff = end.value - start.value;
    const rounded = Number(end.value.toFixed(end.digits)) - Number(start.value.toFixed(start.digits));
    const amount = rounded ? formatStatNum(Math.abs(rounded), end.digits)
      : formatStatNum(Math.abs(diff), end.digits + 2);
    label = end.durationLabel ?? label;
    gainUnit = end.unit;
    gainText = `${diff < 0 ? "−" : "+"}${amount}${gainUnit}`;
  }

  const resistance = (p: Player) => formatStatNum((p.resistances?.fire ?? 0) * 100, 2) + "%";
  return {
    label: attrStatLabel(label),
    weaponNote: weaponNote(core, stat, simAfter) ?? (attrStatHint(def.hints?.[weapon] ?? def.hints?.[core.prof]) || undefined),
    gainText: isEn() ? gainText.replace("秒", "s") : gainText,
    gainUnit: isEn() ? gainUnit?.replace("秒", "s") : gainUnit,
    capLabel,
    beforeText: formatProjectedStat(core, stat, simBefore),
    afterText: formatProjectedStat(core, stat, simAfter),
    capText,
    capState,
    resistance: stat === "defense" ? pickText(`抗性点 +${point.value} · ${resistance(simBefore)} → ${resistance(simAfter)}`, `Resist +${point.value} · ${resistance(simBefore)} → ${resistance(simAfter)}`) : undefined,
    rawText: formatProjectedStat(core, stat, raw),
    blessed,
    cappedWithoutBoost,
    qualityDelta,
  };
}

/** 触顶时比较原卡与升档后的实际收益。 */
function capNote(stat: StatId, preview: AttrPreview): string {
  const { capState, capText, capLabel } = preview;
  if (capState === "none" || !capText) return "";
  if (preview.cappedWithoutBoost) return pickText("原卡已满 · 保留祝福", "Maxed · Keep Blessing");
  if (preview.blessed && capState === "at" && stat === "critChance") return pickText("原卡 ", "Base ") + preview.rawText + pickText(" · 升档封顶", " · Tier Cap");
  // 触顶时，箭头右侧已是上限值。只在尚未达到时补充具体上限。
  if (capState === "near") return `${capLabel} ${capText}`;
  if (isEn()) return capState === "at" ? `Cap reached · ${capLabel}` : "Maxed";
  return `${capState === "at" ? "本次达到" : "已达"}${capLabel}`;
}

/** 只列命运税本身的倍率。W20 起首领生命走独立成长。 */
function nextWaveTax(core: GameCore, qualityDelta: number) {
  const wave = core.waveN + 1;
  const diff = resolveDifficulty(wave, core.qualityScore + qualityDelta, {
    tier: core.difficultyTier, fateTax: core.fateTax,
  });
  const independentBossHp = isBossWave(wave) && wave >= BOSS_HP_GROWTH.fromWave;
  const hp = `${independentBossHp ? pickText("仅随从", "Minion") : pickText("敌方", "Enemy")}${pickText("生命", " HP")} +${difficultyPercent(diff.fateTaxHpBonus)}`;
  return {
    text: `${hp} · ${pickText("攻击", "ATK")} +${difficultyPercent(diff.fateTaxAttackBonus)} · ${pickText("额外减伤", "Extra DR")} ${difficultyPercent(diff.qualityDr)}`,
    hp: diff.fateTaxHpBonus,
    attack: diff.fateTaxAttackBonus,
    dr: diff.qualityDr,
  };
}

/** 两类选卡共用标题、星纹和次数标记。图标单独传入以兼容元素和武器天赋。 */
function choiceHeading(name: string, icon: string): string {
  return `<span class="choice-name">${esc(name)}</span>` +
    `<span class="choice-symbol">${CHOICE_SIGIL}${icon}</span>`;
}

type BranchDraft = NonNullable<ReturnType<typeof activeKatanaDraft>>;

function katanaChoiceText(draft: BranchDraft) {
  const { level, kind, primary, other, paired, cards } = draft;
  const title = (stage: string) => `太刀 Lv.${level} · ${stage}`;
  if (kind === "join") {
    return {
      title: title(level === 5 ? "选择修行路线" : "最后一次分流"),
      hint: level === 5
        ? `主修${primary.name}。现在可副修${other.name}，也可等到 Lv.7 再决定。`
        : `主修${primary.name}。本轮可加入${other.name}，保持单修后本局不再分流。`,
    };
  }
  if (kind === "primary") {
    return {
      title: title(`主修 · ${primary.name}`),
      hint: level === 3 ? `先学一项进阶，Lv.5 可副修${other.name}或补齐主修。` :
        `补齐${primary.name}进阶，Lv.11 可选主修终极。`,
    };
  }
  if (kind === "secondary") {
    return {
      title: title(`副修 · ${other.name}`),
      hint: cards.length === 2 ? `选择副修进阶。Lv.11 先选${primary.name}终极，Lv.12 补另一项。` :
        `补齐${other.name}进阶，Lv.13 可选副修终极。`,
    };
  }
  if (kind === "ultimate") {
    return {
      title: title(`${primary.name}终极`),
      hint: `主修终极二选一。首次获得时充满能量，按主终极键消耗 ${WARRIOR_BALANCE.ultimate.cost} 点释放。`,
    };
  }
  if (kind === "secondaryUltimate") {
    return {
      title: title(`副修 · ${other.name}终极`),
      hint: "主、副终极各自发动和收招。" +
        `补满 ${2 * WARRIOR_BALANCE.ultimate.cost} 点，每招 ${WARRIOR_BALANCE.ultimate.cost} 点，可同时生效。`,
    };
  }
  if (kind === "blank") {
    const hint = !paired && level === 9
      ? `已选${primary.name}单修。通用刀术尚未开放，跳过不影响 Lv.11 终极。`
      : "本轮天赋尚未开放，跳过只结清本次选择。";
    return { title: title("天赋选择"), hint };
  }
  return undefined;
}

/** 只显示路线操作。不给玩家增加卡片、图鉴记录或战力。 */
function singleSchoolAction(draft: BranchDraft, select: () => void) {
  const final = draft.stay === "solo";
  const name = final ? "保持单修" : "暂不副修";
  const desc = final ? "本局只修当前流派。通用刀术尚未开放，本轮不获得新天赋。" :
    "主修进阶已齐。本轮不学习副核心，Lv.7 还可决定。";
  const card = document.createElement("div");
  card.className = "card px-card px-card-r1 talent-card dealing";
  const label = document.createElement("label");
  label.className = "talent-select";
  const face = document.createElement("span");
  face.className = "choice-face";
  face.innerHTML = choiceFrame(1) + choiceHeading(name, renderIcon("sword", "var(--choice-icon)")) +
    `<span class="talent-meta"><span class="talent-category" style="--category:#ffda80">主修 · ${esc(draft.primary.name)}</span></span>`;
  const pick = document.createElement("button");
  pick.type = "button";
  pick.className = "talent-pick brief";
  pick.setAttribute("aria-label", `第 2 项，${name}。${desc}`);
  pick.innerHTML = `<span class="ds">${esc(desc)}</span>`;
  pick.onclick = select;
  face.append(pick);
  label.append(face);
  card.append(label);
  return card;
}

function choiceCount(count: number): string {
  return `<span class="choice-count">${renderIcon("check", 16)} ${pickText(`可选 <b>${count}</b> 次`, `Picks <b>${count}</b>`)}</span>`;
}

/** 开发中的流派与波末空位仅展示，不能进入实际候选、键盘焦点或换卡流程。 */
function katanaPlaceholder(school?: string, name?: string): HTMLButtonElement {
  const card = document.createElement("button");
  card.type = "button";
  card.disabled = true;
  card.className = "card px-card katana-blank";
  card.innerHTML = choiceFrame(0) + (school && name
    ? `<small>${esc(school)}</small><strong>${esc(name)}</strong><small>${renderIcon("lock", 16)} 开发中</small>`
    : `${renderIcon("diamondHollow", 24)}<span>空白天赋</span>`);
  return card;
}

function renderChainBar(u: Talent, meta: ReturnType<typeof talentChain>, requirement: string, next: string, expand: boolean): string {
  const req = expand ? `<span class="chain-req route-expand">${pickText("展开二选一", "Compare")}${renderIcon("play", 12)}</span>`
    : requirement ? `<span class="chain-req">${esc(requirement)}</span>` : "";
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
    const preview = next ? `<span class="chain-req">→ ${esc(next)}</span>` : "";
    return `<span class="chain-row"><span class="chain-dots" aria-hidden="true">${dots.join("")}</span><span class="chain-label">L${meta.current}/${meta.max}</span>${req}${preview}</span>`;
  }
  if (u.slot === "秘传") {
    return `<span class="chain-row is-secret"><span class="chain-secret-tag">${renderIcon("crown", "0.95em")}${pickText(" 秘传", " Secret")}</span>${req}</span>`;
  }
  return req ? `<span class="chain-row">${req}</span>` : "";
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
  spinner: "侧移躲飞网",
  burrower: "离开出土圈",
  lobber: "绕开火地",
  bulwark: "绕到侧面",
  tether: "横移出线",
};

function waveThreat(key: string, guaranteed: boolean): string {
  const hint = isEn() ? waveTacticHint(key) : WAVE_TACTICS[key];
  return `<span class="intel-chip is-cyan">${guaranteed ? pickText("必出", "Guaranteed") : pickText("可能出现", "Possible")} ${esc(enemyDisplayName(key))}${hint ? ` · ${esc(hint)}` : ""}</span>`;
}

function enemyDisplayName(key: string, elite = false): string {
  if (isEn()) return enemyName(key, elite);
  if (elite && key === "brute") {
    return ENEMY_NAME_MAP.get("brute_elite") ?? ENEMY_NAME_MAP.get(key) ?? key;
  }
  return ENEMY_NAME_MAP.get(key) ?? key;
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
  btn.className = "btn bp-sub-btn choice-action";
  btn.onclick = onClick;
  parent.insertBefore(btn, insertBefore ?? null);
  return btn;
}

export class RestAndLevelUI {
  // 每次发牌、刷新和恢复都会生成新的候选数组。重画同一组时不重复播放升档。
  private displayedChoices?: readonly AttributeOffer[];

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

  onLocaleChanged(): void {
    this.syncKeyLabel();
    this.syncCheckpoint();
    const mode = this.core.bpMode;
    if (!mode || element(mode === "box" ? "bp-level" : "bp-" + mode).classList.contains("hidden")) return;
    if (mode === "attr") this.openAttrPanel();
    else if (mode === "rest") this.showRestBar();
    else {
      if (this.core.priorityDraft !== null) this.drawCards();
      this.openLevelPanel();
    }
  }

  hideAll(): void {
    ["bp-level", "bp-attr", "bp-rest", "bottom-bar"].forEach(hide);
  }

  private syncChoiceWarning(): void {
    const g = this.core;
    const warning = element("choice-save-warning");
    warning.textContent = g.tutorialMode || g.wavePhase !== "rest" ? ""
      : g.runSave.conflicted ? pickText("另一窗口已更改存档，本窗口不再保存", "Save changed elsewhere. Saving disabled.")
      : g.victoryRecordPending ? pickText("通关战绩待登记，无尽进度暂未保存", "Clear record pending. Endless progress unsaved.")
      : g.lastRunSaveError ? pickText("本次选择未保存，可按暂停键重试", "Pick unsaved. Pause to retry.")
      : "";
  }

  syncKeyLabel(): void {
    syncRouteBack(this.core);
    const nextKey = keyLabel(this.core.keybinds.nextWave);
    const statsKey = keyLabel(this.core.keybinds.stats);
    const nextBtn = document.getElementById("bp-next");
    if (nextBtn) {
      const label = this.core.runSave.conflicted ? pickText("不存档继续", "Continue Unsaved")
        : this.core.lastRunSaveError ? pickText("进度未保存，继续下一波", "Unsaved · Continue") : pickText("开始下一波", "Next Wave");
      nextBtn.innerHTML = `${renderIcon("play", "1.05em")} <span>${label}</span> ${keycap(nextKey, PAD.accept, true)}`;
    }
    for (const id of ["bp-attr-stats", "bp-level-stats", "bp-rest-stats"]) {
      const btn = document.getElementById(id);
      if (btn) {
        btn.innerHTML = `${renderIcon("chart", 16)} <span>${pickText("查看属性", "View Stats")}</span> ${keycap(statsKey, PAD.stats)}`;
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
    if (this.core.chooseSlot(index) && this.core.branchIndex !== null) focusTalent(0);
  }

  drawCards(hasReplacement = this.core.hasTalentReplacement()): void {
    const box = element("bp-cards");
    // 局部换卡时只让新候选入场。打开属性再返回也不会重播整排。
    const previous = Array.from(box.children, (node) => node.getAttribute("data-talent"));
    box.scrollTop = 0;
    box.innerHTML = "";
    const opening = this.core.katanaOpening;
    const draft = activeKatanaDraft(this.core);
    const joining = draft?.kind === "join";
    // 开局与分流只补三派占位。旧局的单修面板保留原布局。
    const offerSchools = joining || (!draft && isKatanaRun(this.core) && this.core.bpMode === "level" &&
      (this.core.slots[0]?.u.cat === "核心" ||
        (this.core.slots[0]?.u.cat === "进阶" && this.core.slots.length === 1)));
    box.classList.toggle("katana-opening", offerSchools);
    box.classList.toggle("katana-two-cores", joining || (opening && this.core.slots.length === 2));
    box.classList.toggle("katana-branch", joining);
    if (this.core.blankKatanaChoice) {
      for (let i = 0; i < 3; i++) box.appendChild(katanaPlaceholder());
      return;
    }
    const firstPick = this.core.player.picks.length === 0;
    const isElementPick = this.core.mageElementPickPending !== null;
    const branch = this.core.branchIndex;
    const cards = branch === null ? this.core.slots : branchChoices(this.core, branch).map(u => ({ u, used: false }));
    cards.forEach((s, i) => {
      const u = s.u;
      const offer = branch === null && branchChoices(this.core, i).length ? finalOffer(u.n) : undefined;
      const name = offer?.name ?? talentName(u.n);
      const oldIon = u.n === "离子战斗部" && isLegacyOffer(this.core.talentRoute, i, u.n, s.used);
      const lv = this.core.player.upCounts[u.n] || 0;
      // 选卡先说明触发、收益和代价，完整细节保留在已学天赋与图鉴。
      const greatsword = u.prof === "warrior" && this.core.prof === "warrior" && this.core.warriorStyle === "greatsword";
      const desc = offer?.desc ?? (oldIon && !isEn() ? `旧局每 ${MISSILE.cycle} 轮主爆全额转雷。${u.pv(this.core.player)}`
        : u.max === 1 && (greatsword || (!u.dyn && (u.prof === "shooter" || u.mageWeapon === "domain")))
        ? talentPreviewText(u, this.core.player)
        : talentDetailText(u, this.core));
      const displayTier = displayTalentTier(u, UPGRADES);
      const chain = isElementPick ? null : talentChain(u, UPGRADES);
      const requirement = isElementPick ? "" : talentRequirementText(u);
      const next = chain?.steps[chain.current]
        ?.filter(card => canTakeRouteCard(this.core.talentRoute, this.core.player.picks, card.n))
        .map(card => talentName(card.n)).join(" / ") ?? "";
      const isNew = lv === 0 && (u.mech || firstPick) && !isElementPick;
      const joinCore = joining && u === draft.other.core;
      const categoryName = branch !== null && branchLabel[u.n] ? talentCategory(u.cat) + " · " + branchLabel[u.n]
        : joining ? (joinCore ? `副修 · ${draft.other.name}` : `主修 · ${draft.primary.name}`)
        : opening ? (u.n === SHADOW_CORE ? talentPreviewText(u, this.core.player) : "极速流") : isElementPick ? talentPreviewText(u, this.core.player) : talentCategory(u.cat);
      const catColor = joining ? (joinCore ? "#93daff" : "#ffda80") : CAT_COLOR[u.cat] ?? "#eef1fb";
      const el = document.createElement("div");
      el.className =
        `card px-card px-card-r${displayTier} talent-card` +
        (isNew ? " new" : "");
      el.dataset.talent = u.n;
      el.classList.toggle("dealing", previous[i] !== u.n);
      // 让可滚动的正文自身成为选卡按钮，避免浏览器把长说明当成额外的 Tab 停靠点。
      // 标签覆盖整个卡面，换卡是标签外的独立按钮，已用过的换卡键也不会选中天赋。
      const label = document.createElement("label");
      label.className = "talent-select";
      const face = document.createElement("span");
      face.className = "choice-face";
      const pick = document.createElement("button");
      pick.type = "button";
      pick.className = "talent-pick";
      if (!isElementPick && desc.length <= 46 && !desc.includes("\n")) pick.classList.add("brief");
      pick.setAttribute(
        "aria-label",
        [pickText(`第 ${i + 1} 项：${name}`, `Option ${i + 1}: ${name}`), categoryName, rarityName(displayTier), chain && pickText(`第 ${chain.current} 层，共 ${chain.max} 层`, `Tier ${chain.current} of ${chain.max}`), requirement, next && pickText(`后续可选 ${next}`, `Next: ${next}`), desc, offer && pickText("展开二选一，返回不消耗次数", "Compare two. Back costs no picks.")].filter(Boolean).join(pickText("，", ", ")),
      );
      const category = `<span class="talent-category" style="--category:${esc(catColor)}">${renderTalentIcon(CAT_ICO[u.cat] ?? "", 16)} ${esc(categoryName)}</span>`;
      const newBadge = !joining && isNew && !firstPick ? `<span class="new-badge">${renderIcon("star", 16)} ${pickText("新", "NEW")}</span>` : "";
      const chainHtml = isElementPick ? "" : renderChainBar(u, chain, requirement, next, !!offer);
      face.innerHTML = choiceFrame(displayTier) +
        choiceHeading(name, renderTalentIcon(offer?.icon ?? u.ico, "var(--choice-icon)")) +
        `<span class="talent-meta">${category}${newBadge}</span>`;
      const paragraphs = isElementPick ? desc.split("\n") : [desc];
      pick.innerHTML = paragraphs
        .map((line) => `<span class="ds">${formatTalentDesc(line)}</span>`)
        .join("") + chainHtml;
      // 短屏上的长说明可用翻页键阅读，方向键留给面板导航。
      pick.onkeydown = (event) => {
        if (event.key !== "PageDown" && event.key !== "PageUp") return;
        if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
            Object.values(this.core.keybinds).includes(event.key.toLowerCase()) ||
            pick.scrollHeight <= pick.clientHeight) return;
        event.preventDefault();
        pick.scrollTop += (event.key === "PageDown" ? 1 : -1) * Math.max(16, pick.clientHeight - 18);
      };
      pick.onclick = () => this.choose(i);
      face.appendChild(pick);
      label.appendChild(face);
      el.appendChild(label);

      if (hasReplacement) {
        const rb = document.createElement("button");
        rb.type = "button";
        rb.className = s.used ? "choice-action replaced" : "choice-action refr";
        rb.disabled = s.used;
        rb.innerHTML = s.used
          ? `${renderIcon("check", 16)} <span>${pickText("已更换", "Rerolled")}</span>`
          : `${renderIcon("refresh", 16)} <span>${pickText("换一张", "Reroll")}</span>`;
        rb.setAttribute("aria-label", s.used ? pickText(`已更换第 ${i + 1} 张卡片`, `Card ${i + 1} rerolled`) : pickText(`换一张，第 ${i + 1} 张卡片限换一次`, `Reroll card ${i + 1} once`));
        rb.onclick = (event) => {
          if (!this.core.refreshSlot(i)) return;
          const nextCard = box.querySelectorAll<HTMLButtonElement>(".talent-pick")[i];
          if (event.detail === 0) nextCard?.focus({ preventScroll: true });
          nextCard?.closest(".talent-card")?.scrollIntoView({ block: "nearest" });
        };
        el.appendChild(rb);
      }
      box.appendChild(el);
    });
    if (draft?.stay) box.appendChild(singleSchoolAction(draft, () => this.choose(1)));
    if (offerSchools) {
      const shadow = hasKatanaShadow(this.core);
      if (!joining && shadow) box.appendChild(katanaPlaceholder("极速流", "空白天赋"));
      for (const [school, name] of KATANA_OPENING_PLACEHOLDERS) {
        if (name === SHADOW_CORE && (shadow || joining)) continue;
        if (opening && this.core.slots.some(slot => slot.u.n === name)) continue;
        box.appendChild(katanaPlaceholder(school, opening ? name : "空白天赋"));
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
    const draft = activeKatanaDraft(this.core);
    const route = draft && katanaChoiceText(draft);
    const katanaStage = isKatanaRun(this.core) && mode === "level" ? this.core.slots[0]?.u.cat : undefined;
    element("bp-katana-skip").classList.toggle("hidden", !blank);
    element("bp-boxskip").classList.toggle("hidden", mode !== "box");
    const box = mode === "box";
    const pending = this.core.mageElementPickPending;
    const branch = this.core.branchIndex === null ? undefined : finalOffer(this.core.slots[this.core.branchIndex].u.n);
    const editing = this.core.priorityDraft !== null;
    const title = document.querySelector<HTMLElement>("#bp-level .bp-title");
    if (title) {
      const katanaTitle = route ? route.title : katanaStage === "核心" ? "太刀 · 选择流派核心"
        : katanaStage === "进阶" ? (hasKatanaShadow(this.core) ? "残影流 · 选择进阶" : "极速流 · 居合进阶")
        : katanaStage === "终极" ? (hasKatanaShadow(this.core) ? "残影流 · 终极二选一" : "极速流 · 终极二选一")
        : blank ? `太刀 Lv.${katanaLevel(this.core.katanaXp)} · 天赋选择`
        : undefined;
      title.innerHTML = katanaTitle ? `${renderIcon("dagger", "1.1em")} <span>${katanaTitle}</span>`
        : box
        ? `${renderIcon("gift", "1.1em")} <span>${pickText("开启宝箱", "Open Chest")}</span>`
        : pending === "grandmaster"
          ? `${renderIcon("crown", "1.1em")} <span>元素大法师觉醒</span>`
          : pending
            ? `${renderIcon("orb", "1.1em")} <span>法杖 Lv.${this.core.mageStaffLevel}</span>`
            : `${renderIcon("arrowUp", "1.1em")} <span>${esc(branch?.name ?? pickText("天赋强化", "Talent Upgrade"))}</span>`;
    }
    const pills = document.getElementById("level-pills");
    if (pills) {
      if (blank) {
        pills.innerHTML = `<span class="choice-resource is-special">待跳过 <b>${this.core.pendingLevels}</b> 次</span>`;
      } else if (box) {
        pills.innerHTML = choiceCount(this.core.boxPicks);
      } else if (pending) {
        const prompt = pending === "grandmaster" ? "选择主元素"
          : `选择第${pending === "first" ? "一" : pending === "second" ? "二" : "三"}元素`;
        pills.innerHTML = `<span class="choice-resource is-special">${renderIcon("orb", 16)} ${prompt}</span>`;
      } else {
        const opening = this.core.startTalentPending
          ? `<span class="choice-resource is-special">${renderIcon("star", 16)} ${pickText("开局首卡", "First Pick")}</span>` : "";
        pills.innerHTML = finalCount(this.core) + opening + choiceCount(this.core.pendingLevels);
      }
    }
    const hasReplacement = this.core.hasTalentReplacement();
    const hint = document.querySelector<HTMLElement>(
      "#bp-level .level-subhint",
    );
    if (hint) {
      if (route) {
        hint.textContent = route.hint;
        hint.classList.remove("hidden");
      } else if (katanaStage === "核心") {
        hint.textContent = `移动或挥砍命中积势。满 ${WARRIOR_BALANCE.iai.cap} 层，脚下势条开始呼吸，按武器技释放居合。普通冲刺保留势。`;
        hint.classList.remove("hidden");
      } else if (katanaStage === "进阶" && hasKatanaShadow(this.core)) {
        hint.textContent = this.core.slots.length === 1
          ? "补齐第二项残影进阶。学齐后太刀 Lv.11 可选影织或换影。"
          : "把敌人引到自己和旧影之间可用回斩。想攻击侧翼可选斩影。太刀 Lv.5 可学另一项。";
        hint.classList.remove("hidden");
      } else if (katanaStage === "进阶") {
        hint.textContent = this.core.slots.length === 1
          ? "补齐第二项极速进阶。学齐后太刀 Lv.11 可选神速或千刃。"
          : "先选一项，下一次可学另一项。两项都学会后，太刀 Lv.11 可选终极。";
        hint.classList.remove("hidden");
      } else if (katanaStage === "终极") {
        hint.textContent = `首次获得时充满能量，战斗中按主终极键消耗 ${WARRIOR_BALANCE.ultimate.cost} 点释放。两种终极互斥。`;
        hint.classList.remove("hidden");
      } else if (blank && hasKatanaShadow(this.core)) {
        hint.textContent = this.core.learnedUltimate.art
          ? "本次天赋尚未开放，跳过只结清本轮。"
          : "学齐原路回斩和斩影，太刀 Lv.11 起可选终极。跳过只结清本轮。";
        hint.classList.remove("hidden");
      } else if (blank) {
        hint.textContent = this.core.learnedUltimate.art
          ? "本次天赋尚未开放，跳过只消耗本次选择。"
          : "本次天赋尚未开放，跳过不影响 Lv.11 的终极选择。";
        hint.classList.remove("hidden");
      } else if (pending === "grandmaster") {
        hint.textContent = "六种反应全开，主元素固定，休整可调整副元素顺序";
        hint.classList.remove("hidden");
      } else if (pending) {
        hint.textContent = pending === "first"
          ? "法杖 Lv.4 再选一种元素"
          : pending === "second"
            ? "按顺序击中同一敌人"
            : `每施法 ${MAGE_CASTS_PER_ELEMENT} 次切换元素`;
        hint.classList.remove("hidden");
      } else if (!box && !hasReplacement && !branch && !editing) {
        hint.textContent = pickText("当前可选天赋已全部列出", "All available talents shown");
        hint.classList.remove("hidden");
      } else {
        hint.textContent = "";
        hint.classList.add("hidden");
      }
    }
    this.syncKeyLabel();
    this.syncChoiceWarning();
    if (!editing) this.drawCards(hasReplacement);
    drawRouteFooter(this.core);
    element("bp-attr").classList.add("hidden");
    element("bp-level").classList.toggle("safe-choice", this.core.startTalentPending || this.core.wavePhase === "rest");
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
   * ${pickText("属性强化", "Stat Upgrade")}面板。对照数值直接放在各自的卡片上，整组可刷新一次。
   */
  openAttrPanel(): void {
    if (this.core.bpMode !== "attr") {
      this.closeAttrPanelIfDone();
      return;
    }
    this.ensureStructure();
    const g = this.core;
    // 刷新和连选都会替换整组 DOM。键盘和手柄都应回到原卡位。
    const focus = document.activeElement;
    const focusIndex = !focus || !hasNavigationFocus(focus) ? -1
      : focus.id === "attr-refresh" ? 0 : Array.from(element("attr-cards").children).indexOf(focus);
    const title = document.querySelector<HTMLElement>("#attr-title");
    if (title) {
      title.innerHTML = `${renderIcon("diamond", "1.1em")} <span>${pickText("属性强化", "Stat Upgrade")}</span>`;
    }
    const pills = document.getElementById("attr-pills");
    if (pills) {
      const count = Math.min(g.attributePoints, g.attrPicks);
      const extra = isBossWave(g.waveN) ? pickText("首领", "Boss") : pickText("徽记", "Emblem");
      const source = g.growth.legacy || g.attrGrantedThisWave !== 1 && g.attrGrantedThisWave !== 2
        ? pickText("已保留", "Saved") : g.attrGrantedThisWave === 1 ? pickText("基础", "Base") : count === 2 ? pickText("基础 + ", "Base + ") + extra : extra;
      const list = [
        `<span class="choice-resource">${renderIcon("diamond", 16)} ${source}</span>`,
        `<span class="choice-resource">${renderIcon("scroll", 16)} ${pickText("剩余徽记", "Emblems")} <b>${g.growth.emblems}</b></span>`,
        choiceCount(count),
      ];
      if (g.attrQualityBoosts > 0) {
        list.unshift(
          `<span class="choice-resource attr-boost is-special" role="img" aria-label="${pickText(`宝箱祝福剩余 ${g.attrQualityBoosts} 次，选带宝箱的卡消耗一次`, `${g.attrQualityBoosts} Chest Blessings left. Chest cards cost one.`)}" title="${pickText("选择带宝箱标记的卡会消耗一次祝福", "Chest cards cost one blessing")}">` +
          `${renderIcon("blessedChest", "var(--resource-icon)")} ×${g.attrQualityBoosts}</span>`,
        );
      }
      pills.innerHTML = list.join("");
      const tax = element("attr-tax");
      tax.classList.toggle("hidden", IS_DEMO || !g.fateTax);
      tax.textContent = "";
    }
    this.syncKeyLabel();
    this.syncChoiceWarning();
    this.drawAttrCards();
    const panel = element("bp-attr");
    panel.classList.toggle("safe-choice", g.wavePhase === "rest");
    panel.classList.remove("hidden");
    panel.scrollTop = 0;
    if (focusIndex >= 0) element("attr-cards").querySelectorAll<HTMLElement>(".card")[focusIndex]?.focus();
    element("bp-level").classList.add("hidden");
    element("bp-rest").classList.add("hidden");
    element("bottom-bar").classList.remove("hidden");
  }

  drawAttrCards(): void {
    const box = element("attr-cards");
    box.scrollTop = 0;
    box.innerHTML = "";
    const tax = !IS_DEMO && this.core.fateTax ? document.getElementById("attr-tax") : null;
    const currentTax = tax ? nextWaveTax(this.core, 0) : null;
    const taxLabel = `W${this.core.waveN + 1} ${pickText("命运税", "Fate Tax")}`;
    const currentText = currentTax ? `${taxLabel} · ${pickText("当前", "Now")} · ${currentTax.text}` : "";
    if (tax) tax.textContent = currentText;
    const reveal = this.displayedChoices !== this.core.attrChoices;
    this.displayedChoices = this.core.attrChoices;
    const previews = this.core.attrChoices.map(c => computeAttrPreview(this.core, c));
    const hint = element("attr-hint");
    const rules: string[] = [];
    if (this.core.mageElementPickPending) rules.push(pickText("<span>选后选择元素</span>", "<span>Pick an element next</span>"));
    else if (this.core.pendingLevels > 0) rules.push(pickText("<span>选后学习天赋</span>", "<span>Pick a talent next</span>"));
    else if (this.core.growth.talentDebt > 0 && !this.core.waveTalentGiven)
      rules.push(pickText("<span>满足条件后补选天赋</span>", "<span>Talent saved until eligible</span>"));
    if (this.core.attrQualityBoosts > 0) {
      const cost = previews.some(p => p.blessed)
        ? pickText("带宝箱的卡另用 1 次祝福", "Chest cards cost 1 blessing") : pickText("本组不消耗祝福", "No blessing cost");
      rules.push(`<span class="attr-boost-rule">${renderIcon("blessedChest", 16)} ${cost}</span>`);
    }
    hint.innerHTML = rules.join("");
    hint.classList.toggle("hidden", rules.length === 0);
    this.core.attrChoices.forEach((c, i) => {
      const preview = previews[i];
      const iconId = ATTR_STAT_ICON[c.def.stat] ?? GROUP_ICON[c.def.group];
      const effectiveRarity = c.rarity + Number(preview.blessed);
      const el = document.createElement("div");
      el.className = `card px-card px-card-r${effectiveRarity} attr-card`;
      el.classList.toggle("dealing", reveal);
      if (reveal && preview.blessed) {
        el.style.setProperty("--from-tier", c.rarity === 0 ? "var(--px-rarity-r0-border)" : `var(--px-rarity-r${c.rarity})`);
      }
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      let taxTag = "";
      let taxDetail = "";
      if (tax && currentTax) {
        const after = nextWaveTax(this.core, preview.qualityDelta);
        const same = currentTax.hp === after.hp && currentTax.attack === after.attack && currentTax.dr === after.dr;
        const change = same ? "same" : preview.qualityDelta > 0 ? "up" : "down";
        const label = change === "same" ? pickText("税不变", "Same Tax") : change === "up" ? pickText("增税", "Tax Up") : pickText("减税", "Tax Down");
        const touchInfo = same ? "" : `<span class="tax-outcome">${pickText("后", "After")} · ${esc(after.text)}</span>`;
        taxTag = `<span class="attr-tax-change is-${change}">${label}${touchInfo}</span>`;
        taxDetail = pickText(`，${label}，选后${taxLabel} · ${after.text}`, `, ${label}, after pick · ${taxLabel} · ${after.text}`);
        const showTax = () => { tax.textContent = el.dataset.taxPreview ?? currentText; };
        const resetTax = () => {
          const other = box.querySelector<HTMLElement>(".card:focus-visible, .card:hover");
          tax.textContent = other?.dataset.taxPreview || currentText;
        };
        el.dataset.taxPreview = pickText(`${taxLabel} · 选${preview.label}后 · ${after.text}`, `${taxLabel} · After ${preview.label} · ${after.text}`);
        el.onmouseenter = showTax;
        el.onfocus = showTax;
        el.onmouseleave = resetTax;
        el.onblur = resetTax;
      }
      const cap = capNote(c.def.stat, preview);
      const condition = preview.resistance ?? preview.weaponNote;
      const boost = preview.blessed
        ? pickText("，宝箱祝福升档，选取消耗一次", ", tier up for one blessing")
        : this.core.attrQualityBoosts > 0 ? pickText("，保留宝箱祝福", ", keep blessing") : "";
      const benefit = `${preview.label} ${preview.gainText}${pickText("，", ", ")}${attrGroupName(c.def.group)}${pickText("，", ", ")}${rarityName(effectiveRarity)}${boost}`;
      const notes = [cap, condition].filter(Boolean).map(note => pickText(`，${note}`, `, ${note}`)).join("");
      el.setAttribute(
        "aria-label",
        isEn() ? `Option ${i + 1}: ${benefit}, ${preview.beforeText} to ${preview.afterText}${notes}${taxDetail}` : `第 ${i + 1} 项：${benefit}，当前 ${preview.beforeText} 到 ${preview.afterText}${notes}${taxDetail}`,
      );
      el.onkeydown = (event) => {
        if (activateCard(event)) this.core.chooseAttr(i);
      };

      const badge = preview.blessed
        ? `<span class="attr-blessed">${renderIcon("blessedChest", "var(--badge-size)")}</span>` : "";
      const unit = preview.gainUnit;
      const gain = unit && preview.gainText.endsWith(unit)
        ? `${esc(preview.gainText.slice(0, -unit.length))}<small>${esc(unit)}</small>`
        : esc(preview.gainText);
      el.innerHTML =
        `<div class="choice-face">${choiceFrame(effectiveRarity, reveal ? c.rarity : undefined)}${badge}` +
        choiceHeading(preview.label, renderIcon(iconId, "var(--choice-icon)")) +
        `<div class="attr-delta">${gain}</div>` +
        `<div class="attr-compare">${preview.resistance ? pickText("<span>护甲</span>", "<span>Armor</span>") : ""}<span class="cmp-before">${esc(preview.beforeText)}</span>` +
        `<span class="cmp-arrow" aria-hidden="true">→</span><span class="cmp-after">${esc(preview.afterText)}</span></div>` +
        `<div class="attr-note">` +
        (cap ? `<span class="cap-tag">${esc(cap)}</span>` : "") +
        (condition ? `<span>${esc(condition)}</span>` : "") + taxTag +
        `</div></div>`;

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
    shards.classList.toggle("hidden", IS_DEMO || g.tutorialMode || (!paid && !pending));
    shards.classList.toggle("is-error", pending > 0);
    const hint = g.waveN === SHARD_MILESTONES[0].wave && !g.runTech.pure && !g.runTech.enabled.length
      ? pickText(" · 主菜单「星渊科技树」可配置机关，仅新局生效", " · Configure devices in the Tech Tree for new runs.") : "";
    const reward = pending ? pickText(`残片 ${pending} 待补发`, `${pending} Shards pending`)
      : paid ? pickText(`本波已领 ${shardReward(g.waveN, g.fateTax)} 枚残片${hint}`, `Claimed ${shardReward(g.waveN, g.fateTax)} Shards${hint}`) : "";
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
        saveBadge.innerHTML = `${renderIcon("warning", "0.95em")} <span>${g.runSave.conflicted ? pickText("存档已变更", "Save Changed") : pickText("存档失败", "Save Failed")}</span>`;
        saveBadge.title = g.runSave.conflicted
          ? pickText("另一窗口已更改存档。本窗口不会覆盖它，请返回主菜单查看。", "Save changed in another window. Return to the menu to view it. This window will not overwrite it.")
          : g.victoryRecordPending ? pickText("通关战绩待登记，暂不保存无尽进度。", "Clear record pending. Endless progress is not saved yet.")
          : pickText("本次进度未保存。请检查原存档是否兼容、存储空间与权限是否可用。", "Progress unsaved. Check save compatibility, free space and permissions.");
      } else if (g.hasSavedCheckpoint) {
        saveBadge.classList.remove("hidden");
        saveBadge.classList.remove("is-error");
        saveBadge.innerHTML = `${renderIcon("check", "0.95em")} <span>${pickText("已自动存档", "Autosaved")}</span>`;
        saveBadge.title = pickText("退出后可在主界面点击「继续冒险」从当前休整点续玩", "Choose Continue on the main menu to resume from this rest.");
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
      title.innerHTML = `<span class="rest-seal">${renderIcon(iconId, "1.2em")}</span> <span>${pickText(`第 ${g.waveN} 波 · 清场完成`, `Wave ${g.waveN} · Cleared`)}</span>`;
    }
    const badges = document.getElementById("rest-badges");
    if (badges) {
      const stats = g.waveResult ?? { elapsed: g.time, kills: g.kills, damageTaken: g.runDamageTaken };
      const suffix = g.waveResult ? "" : pickText("（累计）", " (Run)");
      const loss = g.waveResult ? g.waveResult.hpLoss : g.hpLoss?.total;
      const value = loss ?? stats.damageTaken;
      const label = g.waveResult ? (loss === undefined ? pickText("承伤（旧）", "Damage (Legacy)") : pickText("实际损血", "HP Lost"))
        : hpLossLabel(g.hpLoss) + suffix;
      const dmgBadge = value <= 0
        ? `<div class="rest-badge is-flawless">${renderIcon("shieldBadge", "1.05em")} <span class="badge-k">${label}</span> <strong class="badge-v">${pickText("无伤", "Flawless")}</strong></div>`
        : `<div class="rest-badge is-hurt">${renderIcon("heart", "1.05em")} <span class="badge-k">${label}</span> <strong class="badge-v">${esc(hitAmountText(value))}</strong></div>`;
      badges.innerHTML =
        `<div class="rest-badge">${renderIcon("clock", "1.05em")} <span class="badge-k">${pickText("用时", "Time")}${suffix}</span> <strong class="badge-v">${esc(fmtTime(stats.elapsed))}</strong></div>` +
        `<div class="rest-badge">${renderIcon("skull", "1.05em")} <span class="badge-k">${pickText("击杀", "Kills")}${suffix}</span> <strong class="badge-v">${stats.kills}</strong></div>` +
        dmgBadge;
      if (!g.tutorialMode && (g.growth.emblems || g.growth.talentDebt || g.attrQualityBoosts)) {
        const carry: string[] = [];
        if (g.growth.emblems) carry.push(pickText(`${g.growth.emblems} 枚徽记`, `Emblems ×${g.growth.emblems}`));
        if (g.growth.talentDebt) carry.push(pickText(`${g.growth.talentDebt} 次天赋待补`, `Pending talents ×${g.growth.talentDebt}`));
        if (g.attrQualityBoosts > 0) carry.push(pickText(`${g.attrQualityBoosts} 次宝箱祝福`, `Blessings ×${g.attrQualityBoosts}`));
        badges.insertAdjacentHTML("beforeend",
          `<div class="rest-badge is-carry"><span class="badge-k">${pickText("带入下波", "Carry Over")}</span>` +
          `<span>${carry.join(" · ")}</span></div>`);
      }
      const reward = g.waveResult?.obeliskReward;
      if (!IS_DEMO && reward) {
        badges.insertAdjacentHTML("beforeend",
          `<div class="rest-badge is-obelisk">${renderIcon("obelisk", "1.1em")} <span>${pickText("方尖碑 · ", "Obelisk · ")}${obeliskRewardLabel(reward)}</span></div>`);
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
    const report = damageReport(g.waveDamage(), g.waveEffectiveDamage());
    const totalBadge = document.getElementById("rest-total-dmg");
    if (totalBadge) totalBadge.textContent = `${report.label} ${reportValue(report.total)}`;
    let html = `<div class="dmg-row-detail">${report.detail}</div>`;
    if (!report.rows.length) {
      html += `<div class="dmg-empty">${pickText("本波没有造成伤害", "No damage this wave")}</div>`;
    } else {
      html += '<div class="dmg-bars">';
      for (const it of report.rows) {
        const color = DMG_BAR_COLOR[it.key] ?? "#57e6ff";
        const name = damageSourceName(it.key);
        html +=
          `<div class="dmg-bar-row">` +
          `<div class="dmg-src">${renderSourceIcon(it.key, 16)}<span class="dmg-name">${esc(name)}</span></div>` +
          `<div class="dmg-track" aria-hidden="true">${it.value > 0 ? `<div class="dmg-fill" style="width:${it.ratio.toFixed(1)}%;background-color:${color}"></div>` : ""}</div>` +
          `<div class="dmg-val">${reportValue(it.value)}</div>` +
          `<div class="dmg-pct">${it.percent}</div>` +
          (it.detail ? `<div class="dmg-row-detail">${it.detail}</div>` : "") +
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
    if (!IS_DEMO && reward && !this.core.endlessMode && !this.core.tutorialMode) {
      chips.push(`<span class="intel-chip is-gold">${renderIcon("shard")} ${pickText("清场奖励 · 星渊残片", "Clear Reward · Shards")} ${reward}</span>`);
    }
    if (nextDiff.tier > 0 || (!IS_DEMO && nextDiff.fateTax)) {
      chips.push(
        `<span class="intel-chip${!IS_DEMO && nextDiff.fateTax ? " is-gold" : ""}">T${nextDiff.tier}${!IS_DEMO && nextDiff.fateTax ? pickText("·命运税", " · Fate Tax") : ""}</span>`,
      );
    }
    if (isAbyssStart) {
      chips.push(`<span class="intel-chip is-abyss">${pickText("深渊狂潮开启", "Abyss Surge Begins")}</span>`);
    }
    for (const effect of difficultyEffectsText(nextDiff)) {
      chips.push(`<span class="intel-chip is-abyss">${esc(effect)}</span>`);
    }
    if (boss) {
      if (isFinalBoss) {
        chips.push(`<span class="intel-chip is-gold">${pickText("标准通关战", "Standard Finale")}</span>`);
      }
      chips.push(`<span class="intel-chip is-danger">${pickText("三阶段 · 转阶段免伤", "3 phases · Immune on transition")}</span>`);
      chips.push(`<span class="intel-chip is-cyan">${pickText("首领与随从都要清完", "Clear boss and minions")}</span>`);
      chips.push(
        `<span class="intel-chip">${pickText(`必掉 ${BOSS.reward.chests} 宝箱 · ${BOSS.reward.potions} 血包`, `Drops: ${BOSS.reward.chests} chests · ${BOSS.reward.potions} health packs`)}</span>`,
      );
      const bossHeading = isFinalBoss
        ? `${pickText("下一波：W", "Next: W")}${nextWave}${pickText(" 终极首领 · ", " Final Boss · ")}${bossName()}`
        : `${pickText("下一波：W", "Next: W")}${nextWave}${pickText(" 首领 · ", " Boss · ")}${bossName()}`;
      intel.innerHTML =
        `<div class="intel-main">${renderIcon("warning", "1.05em")}${renderIcon("crown", "1.05em")} <span>${esc(bossHeading)}</span></div>` +
        `<div class="intel-chips">${chips.join("")}</div>`;
      return;
    }

    chips.push(`<span class="intel-chip">${pickText("配额 ", "Quota ")}${nextQuota}</span>`);
    if (theme.signature) chips.push(waveThreat(theme.signature, true));
    for (const key of ordinaryEnemyPool(nextWave)) {
      if (key !== theme.signature && ETYPES[key].w0 === nextWave) chips.push(waveThreat(key, false));
    }
    if (nextWave === 5) {
      chips.push(`<span class="intel-chip">${pickText("普通怪开始成对出现", "Enemies now spawn in pairs")}</span>`);
    }
    if (isTalentWave(nextWave) && !isKatanaRun(this.core)) {
      chips.push(`<span class="intel-chip is-gold">${pickText("清场选天赋 · 暂无候选时保留机会", "Talent on clear · Saved if unavailable")}</span>`);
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
        chips.push(`<span class="intel-chip is-danger">${pickText("带词缀", "Affixed")}</span>`);
      }
      intel.innerHTML =
        `<div class="intel-main">${renderIcon("warning", "1.05em")} <span>${pickText("下一波：W", "Next: W")}${nextWave} ${esc(waveThemeName(theme.name))}${pickText(" · 精英 ×", " · Elites ×")}${eliteCount}</span></div>` +
        `<div class="intel-chips">${chips.join("")}</div>`;
      return;
    }

    intel.innerHTML =
      `<div class="intel-main">${renderIcon(isAbyssStart ? "tornado" : "compass", "1.05em")} <span>${pickText("下一波：W", "Next: W")}${nextWave} ${esc(waveThemeName(theme.name))}${isAbyssStart ? pickText(" · 深渊狂潮", " · Abyss Surge") : ""}</span></div>` +
      `<div class="intel-chips">${chips.join("")}</div>`;
  }

  private syncRefreshButton(): void {
    const btn = document.getElementById("attr-refresh");
    if (!(btn instanceof HTMLButtonElement)) return;
    const used = this.core.attrRefreshUsed;
    btn.disabled = used;
    btn.innerHTML = used
      ? `${renderIcon("check", 16)} <span>${pickText("本轮已刷新", "Reroll Used")}</span>`
      : `${renderIcon("refresh", 16)} <span>${pickText("刷新全部", "Reroll All")}</span> ${keycap("Y", PAD.refresh)}`;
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
    boxSkip.classList.add("bp-sub-btn", "choice-action");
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
    refreshBtn.classList.add("bp-sub-btn", "choice-action");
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
      if (secTitle && secTitle.lang !== document.documentElement.lang) {
        secTitle.lang = document.documentElement.lang;
        secTitle.classList.add("rest-section-head");
        secTitle.innerHTML =
          `<span>${renderIcon("chart", 16)} ${pickText("本波伤害构成", "Wave Damage")}</span><span id="rest-total-dmg" class="rest-total-chip">${pickText("总伤害 0", "Total 0")}</span>`;
      }
    }
    const actions = restPanel.querySelector<HTMLElement>(".bp-actions");
    if (actions) ensureStatsButton(actions, "bp-rest-stats", () => this.core.toggleStats(), element("bp-subswap"));
    element("bp-next").classList.add("rest-next-btn");
  }
}
