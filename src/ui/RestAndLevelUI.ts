import { katanaLevel } from "../game/data/katanaGrowth";
import { activeKatanaDraft, branchChoices } from "../game/core/TalentSystem";
import { canTakeRouteCard, isLegacyOffer } from "../game/core/TalentRoutes";
import { hasKatanaShadow, isKatanaRun, KATANA_OPENING_PLACEHOLDERS, SHADOW_CORE } from "../game/data/katanaRework";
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
import { laserDps, lifestealLimit } from "../game/core/DamageMath";
import type { GameCore } from "../game/core/GameCore";
import { laserRange, laserRecharge } from "../game/core/LaserSystem";
import { mageCircleRadius, mageInterval, mageWindup } from "../game/core/MageSystem";
import { missileRadius, missileRange, missileReload } from "../game/core/MissileSystem";
import { mageIsGrandmaster } from "../game/core/MageProgressionSystem";
import type { StatId } from "../game/core/StatModel";
import { applyTalentStatProjection } from "../game/core/TalentStatSources";
import { eliteQuotaForWave, isTalentWave } from "../game/core/WaveSystem";
import type { Player, Talent } from "../game/core/types";
import { ATTRIBUTE_CAPS, DODGE_OFFER_LIMIT } from "../game/data/attributeBalance";
import { DOMAIN_DAMAGE, LASER_DAMAGE, MISSILE_DAMAGE } from "../game/data/combatBalance";
import { domainCastInterval } from "../game/data/domain";
import { MISSILE } from "../game/data/missile";
import { BOSS, BOSS_HP_GROWTH, isBossWave } from "../game/data/boss";
import { REST_HEAL_SECONDS, TALENT_FALLBACK_POINTS, fmtTime, hitAmountText } from "../game/data/constants";
import { hpLossLabel } from "./hitInfo";
import {
  ABYSS_START_WAVE,
  STANDARD_VICTORY_WAVE,
  difficultyEffects,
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
import { statBase } from "../game/data/stats";
import { WARRIOR_BALANCE } from "../game/data/warriorBalance";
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
import { DMG_NAMES, hide, obeliskRewardLabel, talentDescription } from "./uiShared";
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
  derivedMitBefore: number | null;
  derivedMitAfter: number | null;
  blessed: AttrChoice | null;
  cappedWithoutBoost: boolean;
  qualityDelta: number;
}

function activateCard(event: KeyboardEvent): boolean {
  if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return false;
  event.preventDefault();
  return !event.repeat && !event.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey;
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
      return `${formatStatNum(value)}/秒`;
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
      return ATTRIBUTE_CAPS.lifesteal;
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

/** 攻速可能体现为每秒伤害、攻击频率或一个完整周期的用时。 */
function speedMeasure(core: GameCore, stat: "fireRate" | "moveSpeed", p: Player) {
  if (stat === "moveSpeed") return { value: p.speed, digits: 1, unit: "" };
  if (core.prof === "shooter" && core.shooterWeapon === "laser")
    return { value: laserDps(p, core.laserLevel), digits: 1, unit: "/秒" };
  if (core.prof === "shooter" && core.shooterWeapon === "missile")
    return { value: missileReload(core, p), digits: 3, unit: "秒", durationLabel: "装填用时" };
  if (core.prof === "mage") {
    const domain = core.mageWeapon === "domain";
    const value = domain
      ? domainCastInterval(p.fireRate)
      : mageWindup(core, p.fireRate) + mageInterval(core, p.fireRate);
    return { value, digits: 3, unit: "秒", durationLabel: domain ? "布场间隔" : "施法周期" };
  }
  return { value: p.fireRate, digits: 2, unit: "/秒" };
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
      if (stat === "laserRechargeEfficiency") return `${formatStatNum(laserRecharge(core, 0, p), 3)}秒`;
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
      return `下波回复效率 ${pct(healing)}，休整时补 ${REST_HEAL_SECONDS} 秒的量`;
    const limit = hitAmountText(lifestealLimit(core, after.maxhp, after.lifesteal, healing));
    const cap = `下波每秒至多回 ${limit}`;
    const rate = (n: number) => pct(n * healing * after.lifesteal);
    if (core.prof === "shooter" && core.shooterWeapon === "charged")
      return `${cap}，强化弹及轨迹按 ${pct(SPECIAL_LIFESTEAL_MUL)} 折算`;
    if (core.prof === "mage" && core.mageWeapon === "arcane")
      return `${cap}，棱镜、分影不吸血`;
    if (core.prof === "shooter" && core.shooterWeapon === "laser")
      return `${cap}，仅主光束吸 ${rate(LASER_DAMAGE.lifesteal)}`;
    if (core.prof === "shooter" && core.shooterWeapon === "missile")
      return `${cap}，仅主爆吸 ${rate(MISSILE_DAMAGE.lifesteal)}`;
    if (core.prof === "mage" && core.mageWeapon === "domain")
      return `下波黑洞主爆吸 ${rate(DOMAIN_DAMAGE.lifesteal)}，每次至多回 ${hitAmountText(after.maxhp * DOMAIN_DAMAGE.lifestealCap * healing)}`;
    return cap;
  }
  if (stat === "fireRate") {
    if (core.prof === "mage") return core.mageWeapon === "domain"
      ? "加快布场，不缩短两次收拢的最短间隔"
      : "含施法准备和间隔";
    if (core.prof === "shooter" && core.shooterWeapon === "laser") return "单束每秒伤害，回充时间不变";
    if (core.prof === "shooter" && core.shooterWeapon === "missile") return "常规装填用时，不含临时加速";
  }
  if (stat === "laserRechargeEfficiency") return core.player.upCounts["余能回收"]
    ? "两轮间的回充时间，未扣击杀回收" : "缩短两轮间的等待，聚焦速度不变";
  if (stat === "area" && core.prof === "shooter" && core.shooterWeapon === "missile")
    return "小弹和共振同步扩大";
  if (stat === "area" && core.prof === "mage")
    return core.mageWeapon === "domain" ? "扩大普通领域与黑洞半径" : "显示法阵半径，含咏唱调律";
  if (stat === "maxHp") return "保持当前生命比例";
  if (stat === "domainValue") return "增强伤害、牵引和控制，不扩大范围";
  if (stat === "attack" && core.prof === "mage" && core.mageWeapon === "domain")
    return "黑洞按敌人生命造成的伤害上限也提高";
  return undefined;
}

/** 选前、原卡和升档卡都按相同的永久属性来源投影，不修改候选或玩家。 */
function projectAttrPlayer(core: GameCore, extra?: AttrChoice): Player {
  const player = clonePlayerForPreview(core.player);
  const attrs = attributeStatSources(extra
    ? [...core.attributePicks, toAttributePoint(extra)] : core.attributePicks);
  applyTalentStatProjection(
    player, { potionMaxHpGrow: core.potionMaxHpGrow }, attrs.scalars,
    core.prof, core.warriorStyle, core.mageWeapon, attrs.keyed,
  );
  return player;
}

function computeAttrPreview(core: GameCore, choice: AttrChoice, simBefore: Player): AttrPreview {
  const { choice: effective, blessed, qualityDelta } = resolveAttrChoice(core, choice);
  const simAfter = projectAttrPlayer(core, effective);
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

  let capState: AttrPreview["capState"] = "none";
  if (cap !== null && cap > 0) {
    if (before >= cap - 1e-6) capState = "already";
    else if (after >= cap - 1e-6) capState = "at";
    else if (after / cap >= 0.8) capState = "near";
  }
  // 只有触顶才需多投影一次。闪避只停止出卡，越过阈值的部分仍然生效。
  const cappedWithoutBoost = blessed && stat !== "dodge" && cap !== null &&
    (capState === "at" || capState === "already") &&
    readStatValue(projectAttrPlayer(core, choice), stat) >= cap - 1e-6;

  let label = choice.label;
  let gainUnit = effective.def.unit;
  let gainText = cap !== null && effective.def.stage === "flat"
    ? formatAttrDelta(effective.def, Math.max(0, after - before))
    : effective.text;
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

  let derivedMitBefore: number | null = null;
  let derivedMitAfter: number | null = null;
  if (stat === "defense") {
    derivedMitBefore = physMitPct(before);
    derivedMitAfter = physMitPct(after);
  }

  return {
    label,
    weaponNote: weaponNote(core, stat, simAfter),
    gainText,
    gainUnit,
    capLabel,
    beforeText: formatProjectedStat(core, stat, simBefore),
    afterText: formatProjectedStat(core, stat, simAfter),
    capText,
    capState,
    derivedMitBefore,
    derivedMitAfter,
    blessed: blessed ? effective : null,
    cappedWithoutBoost,
    qualityDelta,
  };
}

/** 闪避的阈值只控制后续候选。秒数越小越快，沿用武器自己的极限单位。 */
function capNote(stat: StatId, preview: AttrPreview): string {
  const { capState, capText, capLabel } = preview;
  if (capState === "none" || !capText) return "";
  if (stat === "dodge") return capState === "near"
    ? `达到 ${capText} 后停止出卡` : `本次全额生效，之后停止出卡`;
  if (preview.cappedWithoutBoost) return "不升档也达上限，仍扣 1 次祝福";
  // 触顶时，箭头右侧已是上限值。只在尚未达到时补充具体上限。
  if (capState === "near") return `${capLabel} ${capText}`;
  return `${capState === "at" ? "本次达到" : "已达"}${capLabel}`;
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
  return `<span class="choice-count">${renderIcon("check", 16)} 可选 <b>${count}</b> 次</span>`;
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
  const req = expand ? `<span class="chain-req route-expand">展开二选一${renderIcon("play", 12)}</span>`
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
    return `<span class="chain-row is-secret"><span class="chain-secret-tag">${renderIcon("crown", "0.95em")} 秘传</span>${req}</span>`;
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
  const hint = WAVE_TACTICS[key];
  return `<span class="intel-chip is-cyan">${guaranteed ? "必出" : "可能出现"} ${esc(enemyDisplayName(key))}${hint ? ` · ${esc(hint)}` : ""}</span>`;
}

function enemyDisplayName(key: string, elite = false): string {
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
  private displayedChoices?: readonly AttrChoice[];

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
    syncRouteBack(this.core);
    const nextKey = keyLabel(this.core.keybinds.nextWave);
    const statsKey = keyLabel(this.core.keybinds.stats);
    const nextBtn = document.getElementById("bp-next");
    if (nextBtn) {
      const label = this.core.runSave.conflicted ? "不存档继续"
        : this.core.lastRunSaveError ? "进度未保存，继续下一波" : "开始下一波";
      nextBtn.innerHTML = `${renderIcon("play", "1.05em")} <span>${label}</span> ${keycap(nextKey, PAD.accept, true)}`;
    }
    for (const id of ["bp-attr-stats", "bp-level-stats", "bp-rest-stats"]) {
      const btn = document.getElementById(id);
      if (btn) {
        btn.innerHTML = `${renderIcon("chart", 16)} <span>查看属性</span> ${keycap(statsKey, PAD.stats)}`;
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
      const name = offer?.name ?? u.n;
      const oldIon = u.n === "离子战斗部" && isLegacyOffer(this.core.talentRoute, i, u.n, s.used);
      const lv = this.core.player.upCounts[u.n] || 0;
      // 选卡先说明触发、收益和代价，完整细节保留在已学天赋与图鉴。
      const greatsword = u.prof === "warrior" && this.core.prof === "warrior" && this.core.warriorStyle === "greatsword";
      const desc = offer?.desc ?? (oldIon ? `旧局每 ${MISSILE.cycle} 轮主爆全额转雷。${u.pv(this.core.player)}`
        : u.max === 1 && (greatsword || (!u.dyn && (u.prof === "shooter" || u.mageWeapon === "domain")))
        ? u.pv(this.core.player)
        : talentDescription(u, this.core));
      const displayTier = displayTalentTier(u, UPGRADES);
      const chain = isElementPick ? null : talentChain(u, UPGRADES);
      const requirement = isElementPick ? "" : talentRequirement(u);
      const next = chain?.steps[chain.current]
        ?.filter(card => canTakeRouteCard(this.core.talentRoute, this.core.player.picks, card.n))
        .map(card => card.n).join(" / ") ?? "";
      const isNew = lv === 0 && (u.mech || firstPick) && !isElementPick;
      const joinCore = joining && u === draft.other.core;
      const categoryName = branch !== null && branchLabel[u.n] ? u.cat + " · " + branchLabel[u.n]
        : joining ? (joinCore ? `副修 · ${draft.other.name}` : `主修 · ${draft.primary.name}`)
        : opening ? (u.n === SHADOW_CORE ? u.pv(this.core.player) : "极速流") : isElementPick ? u.pv(this.core.player) : u.cat;
      const catColor = joining ? (joinCore ? "#93daff" : "#ffda80") : CAT_COLOR[u.cat] ?? "#eef1fb";
      const el = document.createElement("div");
      el.className =
        `card px-card px-card-r${displayTier} talent-card` +
        (isNew ? " new" : "");
      el.dataset.talent = name;
      el.classList.toggle("dealing", previous[i] !== name);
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
        [`第 ${i + 1} 项：${name}`, categoryName, TIERS[displayTier], chain && `第 ${chain.current} 层，共 ${chain.max} 层`, requirement, next && `后续可选 ${next}`, desc, offer && "展开二选一，返回不消耗次数"].filter(Boolean).join("，"),
      );
      const category = `<span class="talent-category" style="--category:${esc(catColor)}">${renderTalentIcon(CAT_ICO[u.cat] ?? "", 16)} ${esc(categoryName)}</span>`;
      const newBadge = !joining && isNew && !firstPick ? `<span class="new-badge">${renderIcon("star", 16)} 新</span>` : "";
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
          ? `${renderIcon("check", 16)} <span>已更换</span>`
          : `${renderIcon("refresh", 16)} <span>换一张</span>`;
        rb.setAttribute("aria-label", s.used ? `已更换第 ${i + 1} 张卡片` : `换一张，第 ${i + 1} 张卡片限换一次`);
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
        ? `${renderIcon("gift", "1.1em")} <span>开启宝箱</span>`
        : pending === "grandmaster"
          ? `${renderIcon("crown", "1.1em")} <span>元素大法师觉醒</span>`
          : pending
            ? `${renderIcon("orb", "1.1em")} <span>法杖 Lv.${this.core.mageStaffLevel}</span>`
            : `${renderIcon("arrowUp", "1.1em")} <span>${esc(branch?.name ?? "天赋强化")}</span>`;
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
          ? `<span class="choice-resource is-special">${renderIcon("star", 16)} 开局首卡</span>` : "";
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
        hint.textContent = "当前可选天赋已全部列出";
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
   * 属性强化面板。对照数值直接放在各自的卡片上，整组可刷新一次。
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
      title.innerHTML = `${renderIcon("diamond", "1.1em")} <span>属性强化</span>`;
    }
    const pills = document.getElementById("attr-pills");
    if (pills) {
      const list = [
        `<span class="choice-resource">${renderIcon("diamond", 16)} 属性点 <b>${g.attributePoints}</b></span>`,
        `<span class="choice-resource">${renderIcon("scroll", 16)} 选择额度 <b>${g.attrPicks}</b></span>`,
        choiceCount(Math.min(g.attributePoints, g.attrPicks)),
      ];
      if (g.attrQualityBoosts > 0) {
        list.unshift(
          `<span class="choice-resource attr-boost is-special" role="img" aria-label="宝箱祝福剩余 ${g.attrQualityBoosts} 次，选带宝箱的卡消耗一次" title="选择带宝箱标记的卡会消耗一次祝福">` +
          `${renderIcon("blessedChest", "var(--resource-icon)")} ×${g.attrQualityBoosts}</span>`,
        );
      }
      pills.innerHTML = list.join("");
      const tax = element("attr-tax");
      tax.classList.toggle("hidden", !g.fateTax);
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
    const tax = this.core.fateTax ? document.getElementById("attr-tax") : null;
    const currentTax = tax ? nextWaveTax(this.core, 0) : null;
    const taxLabel = `W${this.core.waveN + 1} 命运税`;
    const currentText = currentTax ? `${taxLabel} · 当前 · ${currentTax.text}` : "";
    if (tax) tax.textContent = currentText;
    const reveal = this.displayedChoices !== this.core.attrChoices;
    this.displayedChoices = this.core.attrChoices;
    const before = projectAttrPlayer(this.core);
    const previews = this.core.attrChoices.map(c => computeAttrPreview(this.core, c, before));
    const hint = element("attr-hint");
    const rules: string[] = [];
    if (this.core.attributePicks.length === 0)
      rules.push("<span>每张用 1 属性点和 1 次额度</span>");
    if (this.core.attrQualityBoosts > 0) {
      const cost = previews.some(p => p.blessed)
        ? "带宝箱的卡另用 1 次祝福" : "本组不消耗祝福";
      rules.push(`<span class="attr-boost-rule">${renderIcon("blessedChest", 16)} ${cost}</span>`);
    }
    hint.innerHTML = rules.join("");
    hint.classList.toggle("hidden", rules.length === 0);
    this.core.attrChoices.forEach((c, i) => {
      const preview = previews[i];
      const iconId = ATTR_STAT_ICON[c.def.stat] ?? GROUP_ICON[c.def.group];
      const effectiveRarity = preview.blessed ? preview.blessed.rarity : c.rarity;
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
        const label = change === "same" ? "税不变" : change === "up" ? "增税" : "减税";
        const touchInfo = same ? "" : `<span class="tax-outcome">后 · ${esc(after.text)}</span>`;
        taxTag = `<span class="attr-tax-change is-${change}">${label}${touchInfo}</span>`;
        taxDetail = `，${label}，选后${taxLabel} · ${after.text}`;
        const showTax = () => { tax.textContent = el.dataset.taxPreview ?? currentText; };
        const resetTax = () => {
          const other = box.querySelector<HTMLElement>(".card:focus-visible, .card:hover");
          tax.textContent = other?.dataset.taxPreview || currentText;
        };
        el.dataset.taxPreview = `${taxLabel} · 选${preview.label}后 · ${after.text}`;
        el.onmouseenter = showTax;
        el.onfocus = showTax;
        el.onmouseleave = resetTax;
        el.onblur = resetTax;
      }
      const cap = capNote(c.def.stat, preview);
      const condition = preview.derivedMitBefore !== null && preview.derivedMitAfter !== null
        ? `物理减伤 ${preview.derivedMitBefore}% → ${preview.derivedMitAfter}%`
        : preview.weaponNote ?? c.hint;
      const boost = preview.blessed
        ? preview.cappedWithoutBoost ? "，宝箱祝福升档" : "，宝箱祝福升档，选取消耗一次"
        : this.core.attrQualityBoosts > 0 ? "，保留宝箱祝福" : "";
      const benefit = `${preview.label} ${preview.gainText}，${groupLabel(c.def.group)}，${rarityLabel(effectiveRarity)}${boost}`;
      const notes = [cap, condition].filter(Boolean).map(note => `，${note}`).join("");
      el.setAttribute(
        "aria-label",
        `第 ${i + 1} 项：${benefit}，当前 ${preview.beforeText} 到 ${preview.afterText}${notes}${taxDetail}`,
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
        `<div class="attr-compare"><span class="cmp-before">${esc(preview.beforeText)}</span>` +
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
      title.innerHTML = `<span class="rest-seal">${renderIcon(iconId, "1.2em")}</span> <span>第 ${g.waveN} 波 · 清场完成</span>`;
    }
    const badges = document.getElementById("rest-badges");
    if (badges) {
      const stats = g.waveResult ?? { elapsed: g.time, kills: g.kills, damageTaken: g.runDamageTaken };
      const suffix = g.waveResult ? "" : "（累计）";
      const loss = g.waveResult ? g.waveResult.hpLoss : g.hpLoss?.total;
      const value = loss ?? stats.damageTaken;
      const label = g.waveResult ? (loss === undefined ? "承伤（旧）" : "实际损血")
        : hpLossLabel(g.hpLoss) + suffix;
      const dmgBadge = value <= 0
        ? `<div class="rest-badge is-flawless">${renderIcon("shieldBadge", "1.05em")} <span class="badge-k">${label}</span> <strong class="badge-v">无伤</strong></div>`
        : `<div class="rest-badge is-hurt">${renderIcon("heart", "1.05em")} <span class="badge-k">${label}</span> <strong class="badge-v">${esc(hitAmountText(value))}</strong></div>`;
      badges.innerHTML =
        `<div class="rest-badge">${renderIcon("clock", "1.05em")} <span class="badge-k">用时${suffix}</span> <strong class="badge-v">${esc(fmtTime(stats.elapsed))}</strong></div>` +
        `<div class="rest-badge">${renderIcon("skull", "1.05em")} <span class="badge-k">击杀${suffix}</span> <strong class="badge-v">${stats.kills}</strong></div>` +
        dmgBadge;
      // 点数和额度缺一都会结束选卡，战报只列实际剩余的资源。
      if (!g.tutorialMode && (g.attributePoints > 0 || g.attrPicks > 0 || g.attrQualityBoosts > 0)) {
        const carry: string[] = [];
        if (g.attributePoints > 0) carry.push(`${g.attributePoints} 属性点`);
        if (g.attrPicks > 0) carry.push(`${g.attrPicks} 次选择额度`);
        if (g.attrQualityBoosts > 0) carry.push(`${g.attrQualityBoosts} 次宝箱祝福`);
        badges.insertAdjacentHTML("beforeend",
          `<div class="rest-badge is-carry"><span class="badge-k">带入下波</span>` +
          `<span>${carry.join(" · ")}</span></div>`);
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
    const report = damageReport(g.waveDamage(), g.waveEffectiveDamage());
    const totalBadge = document.getElementById("rest-total-dmg");
    if (totalBadge) totalBadge.textContent = `${report.label} ${reportValue(report.total)}`;
    let html = `<div class="dmg-row-detail">${report.detail}</div>`;
    if (!report.rows.length) {
      html += '<div class="dmg-empty">本波没有造成伤害</div>';
    } else {
      html += '<div class="dmg-bars">';
      for (const it of report.rows) {
        const color = DMG_BAR_COLOR[it.key] ?? "#57e6ff";
        const name = DMG_NAMES[it.key] ?? it.key;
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
    for (const effect of difficultyEffects(nextDiff)) {
      chips.push(`<span class="intel-chip is-abyss">${esc(effect)}</span>`);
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
      ? `${renderIcon("check", 16)} <span>本轮已刷新</span>`
      : `${renderIcon("refresh", 16)} <span>刷新全部</span> ${keycap("Y", PAD.refresh)}`;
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
      if (secTitle && !document.getElementById("rest-total-dmg")) {
        secTitle.classList.add("rest-section-head");
        secTitle.innerHTML =
          `<span>${renderIcon("chart", 16)} 本波伤害构成</span><span id="rest-total-dmg" class="rest-total-chip">总伤害 0</span>`;
      }
    }
    const actions = restPanel.querySelector<HTMLElement>(".bp-actions");
    if (actions) ensureStatsButton(actions, "bp-rest-stats", () => this.core.toggleStats(), element("bp-subswap"));
    element("bp-next").classList.add("rest-next-btn");
  }
}
