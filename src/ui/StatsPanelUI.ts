import { isEn, pickText } from "../i18n";
import { professionName, weaponName } from "../i18n/gameText";
import { attrStatLabel, difficultyTierName } from "../i18n/statText";
import { talentCategory, talentName, talentRequirementText, talentDetailText, talentPreviewText } from "../i18n/rangerText";
import { laserUpgradeName, laserUpgradeDesc, missileUpgradeName, missileUpgradeDesc, specialUpgradeName, specialUpgradeDesc } from "../i18n/upgradeText";
import { weaponGrowth } from "../game/rendering/weaponHud/growth";
import { readUltimateSlot } from "../game/rendering/weaponHud/ultimateState";
import { paintGrowth } from "../game/rendering/weaponHud/paint";
import { ResourceSampler, weaponIndex } from "../game/rendering/weaponHud/resources";
import { bindTalentTerms, explainableDescription, formatTalentDesc } from "./talentText";
import { CHARACTER_ART as PORTRAIT_ASSETS } from "../game/data/characterArt";
import { ATTRIBUTE_CAPS } from "../game/data/attributeBalance";
import { FIXED_STEP } from "../game/core/FixedClock";
import { SHADOW_ART_DAMAGE, SHADOW_DAMAGE_RATIO } from "../game/data/combatBalance";
import { katanaSchools } from "../game/data/katanaDraft";
import { hasKatanaTechnique, isKatanaRun, SHADOW_CORE, SHADOW_SEVER, SHADOW_RETURN } from "../game/data/katanaRework";
import { iaiDamageRatio, lifestealLimit, playerMitigation, playerResistance } from "../game/core/DamageMath";
import { activePlayerMitigation } from "../game/core/CombatStats";
import { chargedFireRate } from "../game/core/AttackSystem";
import { professionPierce } from "../game/core/AttributeSources";
import {
  boltDamage,
  chargedShotDamage,
  shooterDistanceBonus,
  shooterShotDamage,
  critMultiplier,
  laserDps,
  laserFocusMultiplier,
  laserFocusPenetration,
  laserOutputRate,
  laserPierceRetention,
  mageBeatDamageMul,
  mageDirectHitDamage,
  mageElementDamageBase,
} from "../game/core/DamageMath";
import { isDomain } from "../game/core/DomainSystem";
import type { GameCore } from "../game/core/GameCore";
import {
  laserBeamCount,
  laserCycleDps,
  laserDuration,
  laserRange,
  laserRecharge,
  laserWidth,
} from "../game/core/LaserSystem";
import {
  mageBeatKind,
  mageBeatLabel,
  mageCurrentElement,
  mageDirectDamageMul,
  mageIsGrandmaster,
  magePrismTier,
} from "../game/core/MageProgressionSystem";
import {
  mageBodyDirectMul, mageCircleRadius, mageInterval, mageWardShieldAmount, mageWindup,
} from "../game/core/MageSystem";
import {
  missileDamage,
  missileRadius,
  missileRange,
  missileReload,
} from "../game/core/MissileSystem";
import { playerMoveSpeed } from "../game/core/PlayerSystem";
import { katanaLevel } from "../game/data/katanaGrowth";
import { warriorIaiCap, warriorIaiStep, warriorSwingDamage, warriorSwingRate } from "../game/core/WarriorSystem";
import { currentHealingEfficiency } from "../game/core/CombatSystem";
import { CONDITIONAL_DAMAGE, LASER_DAMAGE, MISSILE_DAMAGE } from "../game/data/combatBalance";
import { fmtHp, hitAmountText, SPECIAL_SHOT_EVERY } from "../game/data/constants";
import { DAMAGE_TYPES, RESISTANCE_TYPES } from "../game/data/damageTypes";
import { difficultyPercent } from "../game/data/difficulty";
import { DOMAIN, domainXpNext } from "../game/data/domain";
import {
  ELEMENTAL_MAGE,
  MAGE_REACTION_SOURCES,
  PRISM_TARGETS,
  MAGE_BUILD,
  MAGE_CASTS_PER_ELEMENT,
  MAGE_ELEMENTS,
  MAGE_REACTIONS,
  MAGE_UPGRADE_SLOTS,
  STAFF_LEVELS,
  elementOrderLabel,
  mageUpgradeInfo,
  reactionLabel as mageReactionLabel,
} from "../game/data/elementalMage";
import { keyForEvent, keyLabel } from "../game/data/keybindings";
import { COMBAT_ACTIONS, dashCount, nextTriSlot, weaponSkill, type CombatAction } from "../game/core/CombatInput";
import { PAD } from "../input/GamepadSource";
import { actionLabel, currentInput, keycap } from "./inputHints";
import { KNOCK, knockLevel } from "../game/data/knockback";
import { LASER, LASER_UPGRADES, LASER_XP, equippedLaserUpgrades } from "../game/data/laser";
import { levelGrowthSteps, levelGrowthSummary } from "../game/data/levelGrowth";
import { MAGE_BALANCE } from "../game/data/mageBalance";
import { MISSILE, MISSILE_UPGRADES, MISSILE_XP, missileMarkActive } from "../game/data/missile";
import {
  OVERLOAD_DAMAGE_MUL,
  OVERLOAD_EVERY,
  SPECIAL_LEVELS,
  SPECIAL_LIFESTEAL_MUL,
  SPECIAL_UPGRADES,
  getSpecialLevelStats,
} from "../game/data/specialShot";
import { statBase } from "../game/data/stats";
import {
  CAT_COLOR,
  physMitPct,
  UPGRADES,
  talentChain,
  displayTalentTier,
} from "../game/data/talents";
import { WARRIOR_BALANCE, dashRechargeSeconds, warriorTriDashCd } from "../game/data/warriorBalance";
import { buildDomainStats } from "./DomainStats";
import { bindKatanaGrowth, centerKatanaGrowth, katanaGrowthMarkup } from "./KatanaGrowth";
import { element, hasNavigationFocus } from "./dom";
import {
  WEAPON_ICON_ID,
  esc,
  renderIcon,
  renderTalentIcon,
  replaceEmojisWithIcons,
  type IconId,
} from "./icons";
import {
  displayProgress, greatswordHeavyHint, growthRows, hide, lifestealRule, renderTalentBadge,
  show, warriorTimeLeft, waveInfo,
} from "./uiShared";

const compactSep = (value: string | number): string =>
  String(value)
    .replace(/／/g, "/")
    .replace(/\s*\/\s*/g, "/");

const shortStats = new Map(Object.entries({
  本轮照射: "This Beam", 每轮照射: "Beam Time", 下轮单束: "Next DPS", 预计回充: "Est. Recharge",
  本轮回充: "Recharge", 当前焦点: "Focus", 本轮经验: "Cycle XP", 单束每秒伤害: "Beam DPS",
  主弹基准伤害: "Missile DMG", 普通弹基准: "Shot DMG", 强化弹基准: "Charged DMG",
  每次贯穿: "Per Pierce", 全局增伤: "Global DMG", 雷电增伤: "Lightning DMG",
  火焰增伤: "Fire DMG", 冰霜增伤: "Frost DMG", 激光: "Laser", 主导弹: "Main Missile",
  微型弹: "Mini Missile", 普通弹: "Normal Shot", 强化弹: "Charged Shot", 导弹: "Missile",
  荆棘反伤: "Thorns", 护盾反震: "Shield Shock", "赌命 · 额外承伤": "All In · Damage Taken", 生命回复: "HP Regen",
  "近 1 秒吸血上限": "Life Steal Cap (1s)", 本波治疗和吸血效率: "Healing & Life Steal",
  下一波: "Next Wave", 当前波次: "Wave", 难度阶层: "Difficulty", 下波规则: "Next Rules", 本波规则: "Rules",
  已发射: "Fired", 装填: "Reload", 每轮主弹: "Per Volley", 最近一轮主弹: "Last Volley",
  信标剩余: "Beacon Time", 回收库存: "Salvage Stock", 已安排补射: "Queued", 带电目标: "Charged Foes",
  装甲剩余: "Armor Time", 定期强化: "Periodic Shot", 已装填: "Loaded", 下次强化弹直击: "Next Charged Hit",
  聚焦: "Focus", 照射结束: "Beam End", 暴击与命中: "Crit & On-Hit", 武器升级: "Upgrades",
  旧局离子: "Legacy Ion", 强化轮: "Boosted Volley", 主弹基准: "Base Missile", 穿透与射程: "Pierce & Range",
  伤害基准: "Base Damage", 弱: "Low", 中: "Medium", 强: "High", 引力抗性: "Gravity Resistance",
}));
function statText(key: string): string {
  return isEn() ? shortStats.get(key) ?? talentName(attrStatLabel(key)) : key;
}

function growthSummary(...args: Parameters<typeof levelGrowthSummary>) {
  const summary = levelGrowthSummary(...args);
  return isEn() ? summary.replace(/生命|基础伤害|元素伤害|攻击|领域值|暴击|施法速度|护甲|吸血/g, statText) : summary;
}

const lbl = (icon: IconId, text: string) =>
  `<span class="stat-icon" aria-hidden="true">${renderIcon(icon, "1.05em")}</span><span class="stat-label-text"${DIMMABLE_ZERO_LABELS.has(text) ? " data-zero" : ""}>${esc(compactSep(statText(text)))}</span>`;

function command(core: GameCore, action: CombatAction) {
  return ` <span data-stat-command="${action}">[${esc(actionLabel(core.keybinds, action))}]</span>`;
}

function katanaUltimateRows(core: GameCore): [string, string][] {
  const rows: [string, string][] = [];
  const { charge } = core.ultimate;
  for (const slot of ["primary", "secondary"] as const) {
    const view = readUltimateSlot(core, slot);
    if (!view) continue;
    const { art, shadow, cut, blades, ready, icon, block, remaining } = view;
    const timer = (Math.ceil(Math.max(0, remaining * 10 - 1e-8)) / 10).toFixed(1) + "s";
    const power = art === "影织"
      ? ` · 每刀 ${Math.round(SHADOW_ART_DAMAGE.weave * 100)}% × ${WARRIOR_BALANCE.shadow.weave.rounds * 2}`
      : art === "换影" ? ` · 沿途 ${SHADOW_ART_DAMAGE.path * 100}% ＋ 环斩 ${SHADOW_ART_DAMAGE.ring * 100}%` : "";
    let state = ready ? "可释放" : charge.active ? "能量不足" : "充能中";
    if (shadow) {
      state = shadow.waiting ? `${timer} · ${block || "收招回身"}`
        : shadow.motion ? `${shadow.motion.body ? "真身回冲" : "影子出击"} · ${timer}`
        : `双影交斩 · ${timer}`;
    } else if (cut) {
      state = `已标记 ${cut.marks.size} 个目标 · ${timer}`;
    } else if (blades) {
      const action = blades.recall ? `正在召回 · ${timer}` : blades.requested ? "连招结束后归鞘" : `${timer} · 收招召回`;
      state = `碎刃 ${blades.pieces.length} 枚 · ${action}`;
    }
    const action = view.finishName ? view.finishAction : view.startAction;
    rows.push([lbl(icon, art) + command(core, action), state + power]);
  }
  if (rows.length) {
    const cfg = WARRIOR_BALANCE.ultimate;
    const recovery = charge.active ? "暂停恢复" : `每秒 +${cfg.passive} · 普攻 +${cfg.swing} · 居合 +${cfg.iai}`;
    rows.push([lbl("wave", "终极能量"), `${Math.floor(charge.energy + 1e-8)}/${charge.cap} · ${recovery}`]);
  }
  return rows;
}

/** 回充所需的总时长放在左栏。这里显示此刻的动作、可用次数或当前段剩余时间。 */
function greatswordMovement(core: GameCore): [string, string] {
  const p = core.player;
  const leap = !!p.upCounts["跃击"];
  if (p.upCounts["三段斩"]) {
    const i = core.warriorTriDashStage;
    const attack = weaponSkill(core);
    const timer = core.warriorTriSlotRe[nextTriSlot(core)];
    const status = core.wavePhase === "rest" ? "开波补满"
      : core.warriorLeapState?.triStage3 ? "无敌中"
      : core.warriorTriDashActive ? "施放中" : timer <= 0 ? "就绪"
      : timer < 0.1 ? "即将就绪" : `${timer.toFixed(1)} 秒后就绪`;
    return [lbl("swirl", `第 ${i + 1} 段`) + command(core, "skill"), `${dashCount(core)}/3 格 · ${attack} · ${status}`];
  }
  const action = core.warriorLeapState
    ? core.warriorLeapState.phase === "fall" ? "下落无敌" : "蓄力中"
    : p.dashT > 0 ? "冲刺中" : "";
  const capacity = 1 + p.dashChargeLv;
  const progress = core.wavePhase === "rest" ? "开波补满"
    : p.dashCharges >= capacity ? "已充满"
    : p.dashRe < 0.1 ? "即将充好" : `下一格还需 ${p.dashRe.toFixed(1)} 秒`;
  return [leap ? lbl("leap", "跃击") + command(core, "skill") : lbl("dagger", "冲刺") + command(core, "dash"), `${p.dashCharges}/${capacity} 格 · ${action || progress}`];
}

/** 自动射击的常驻数值。发射目标、齐射与过载等条件不计入基准。 */
function chargedStats(core: GameCore) {
  const p = core.player;
  const stats = getSpecialLevelStats(core.specialLevel);
  const enhanced = core.specialUpgrades.includes("enhancedNormal");
  const base = boltDamage(p);
  const special = chargedShotDamage(base, stats.mul);
  const pierce = p.pierce + professionPierce(core.prof);
  return {
    normal: shooterShotDamage(base, special, false, enhanced, false),
    special,
    normalPierce: pierce + (enhanced ? stats.pierceBonus : 0),
    specialPierce: pierce + stats.pierceBonus,
    enhanced,
  };
}

/** 当前面板随照射更新。中途获得的武器等级和配件另标下轮生效。 */
function laserReadout(core: GameCore, healing: number) {
  const p = core.player, l = core.laser;
  const channel = l.phase === "channel", recharge = l.phase === "recharge";
  const seconds = (v: number) => pickText(`${Number(v.toFixed(3))} 秒`, `${Number(v.toFixed(3))}s`);
  const pct = difficultyPercent;
  const hasLock = !!p.upCounts["锁相"];
  const count = laserBeamCount(core);
  const maxed = core.laserLevel >= LASER_XP.length;
  const state = channel ? pickText(`照射剩 ${l.remaining.toFixed(2)} 秒`, `Firing · ${l.remaining.toFixed(2)}s`) :
    recharge ? pickText(`回充剩 ${l.remaining.toFixed(2)} 秒`, `Recharge · ${l.remaining.toFixed(2)}s`) : pickText("已就绪", "Ready");
  const rows: [string, string][] = [
    [lbl("clock", channel ? "本轮照射" : "每轮照射"), seconds(channel ? l.total : laserDuration(core))],
    [lbl("battery", "常规回充"), seconds(laserRecharge(core))],
  ];
  if (l.phase !== "idle" && l.cycleLevel !== core.laserLevel)
    rows.push([lbl("lightning", "下轮单束"), pickText(`${laserDps(p, core.laserLevel).toFixed(1)}/秒`, `${laserDps(p, core.laserLevel).toFixed(1)}/s`)]);
  if (l.phase !== "idle" && l.recycle > 0)
    rows.push([lbl("recycle", channel ? "预计回充" : "本轮回充"), seconds(channel ? laserRecharge(core, l.recycle) : l.total)]);
  if (recharge && p.upCounts["冷却滑行"])
    rows.push([lbl("boot", "冷却滑行"), l.dashCoolingUsed ? pickText("本轮已用", "Used") : pickText("冲刺可减半", "Dash to halve")]);
  const aims = count === 3 ? [l, l.sideAims[-1], l.sideAims[1]] : [l];
  const maxPen = laserFocusPenetration(1, hasLock);
  aims.forEach((aim, i) => {
    const threshold = aim.focus < LASER_DAMAGE.highFocus ? LASER_DAMAGE.highFocus : 1;
    const focus = displayProgress(aim.focus * 100, threshold * 100, 1) + "%";
    const pen = displayProgress(laserFocusPenetration(aim.focus, hasLock) * 100, maxPen * 100, 1);
    const bonus = displayProgress((laserFocusMultiplier(aim.focus) - 1) * 100, LASER_DAMAGE.focusBonus * 100, 1);
    const value = aim.target ? `${focus} · ${pickText("穿甲", "Pen")} ${pen}%` + (hasLock ? ` · ${pickText("增伤", "DMG")} ${bonus}%` : "") :
      aim.focus > 0 ? pickText(`接力保留 ${focus}`, `Relay: ${focus}`) : pickText("等待锁定", "Awaiting lock");
    rows.push([lbl("target", count === 3 ? pickText(`第 ${i + 1} 束焦点`, `Beam ${i + 1} Focus`) : "当前焦点"), value]);
  });

  rows.push([lbl("diamond", "武器等级"), `${core.laserLevel}/${LASER_XP.length}`]);
  if (l.phase !== "idle" && !core.tutorialMode && !maxed)
    rows.push([lbl("sprout", "本轮经验"), `${displayProgress(l.cycleXp, l.cycleXpCap)}/${l.cycleXpCap}`]);

  const grace = p.upCounts["预热电池"] ? 0.4 : LASER.focusGrace;
  const rules: [string, string][] = [
    ["武器经验", pickText(`主光束有效照射每秒 +${LASER.xpPerSecond}，本轮上限 ${laserDuration(core) * LASER.xpPerSecond}。多束、多目标只计一次，余辉、残像与脉冲不计。升级不改变已开出的光束，快速回充从本轮收束起生效。`, `Main beam contact earns ${LASER.xpPerSecond} XP/s, up to ${laserDuration(core) * LASER.xpPerSecond} per cycle. Multiple beams or targets count once. Afterglow, images and pulses give none. Level changes apply next cycle. Fast Recharge applies as this one ends.`)],
    ["光束输出", pickText("提高单束每秒伤害。照射中随面板变化，不含聚焦、暴击、增伤或敌人防御。", "Increases live DPS per beam before focus, crits, bonuses and enemy defenses.")],
    ["聚焦", pickText(`每束照中自己的锁定目标，通常 ${LASER.focusTime} 秒蓄满，对它最多穿甲 ${pct(maxPen)}。${hasLock ? `锁相还使主束最多增伤 ${pct(LASER_DAMAGE.focusBonus)}。` : ""}回充保留焦点。照偏超过 ${grace} 秒或失锁会清空。${p.upCounts["猎手接力"] ? `主束击杀锁定目标时保留 ${pct(LASER_DAMAGE.focusRelay)} 焦点。` : ""}`, `Keep each beam on its target for ${LASER.focusTime}s to reach ${pct(maxPen)} armor penetration.${hasLock ? ` Phase Lock grants up to ${pct(LASER_DAMAGE.focusBonus)} main beam damage.` : ""} Recharge keeps focus. Miss for over ${grace}s or lose lock to reset.${p.upCounts["猎手接力"] ? ` Main beam kills on the locked target retain ${pct(LASER_DAMAGE.focusRelay)} focus.` : ""}`)],
    ["回充效率", pickText(`缩短两轮之间的等待，聚焦速度不变。${p.upCounts["余能回收"] ? "先减去击杀回收的时间，再算效率。" : ""}回充开始时最短 ${LASER.minRecharge} 秒。${p.upCounts["冷却滑行"] ? "回充中首次冲刺可再减半剩余时间。" : ""}`, `Shortens downtime without changing focus speed.${p.upCounts["余能回收"] ? " Kill refunds apply before efficiency." : ""} Minimum initial recharge: ${LASER.minRecharge}s.${p.upCounts["冷却滑行"] ? " First dash during recharge halves remaining time." : ""}`)],
  ];
  if (hasLock) {
    if (p.upCounts["远距校准"])
      rules.push(["远距校准", pickText(`目标距离达到射程的 60% 时，焦点积累速度 ×${LASER_DAMAGE.farFocusSpeed}。`, `At 60% range or farther, focus builds ×${LASER_DAMAGE.farFocusSpeed} as fast.`)]);
    if (p.upCounts["热穿"])
      rules.push(["热穿", pickText(`焦点达到 ${pct(LASER_DAMAGE.highFocus)}，主光束穿过锁定目标后不再继续衰减。前面的衰减仍保留。`, `At ${pct(LASER_DAMAGE.highFocus)} focus, the main beam stops losing damage after piercing its target. Earlier losses remain.`)]);
  }
  const collapse = equippedLaserUpgrades(core).includes("collapse");
  const melt = !!p.upCounts["熔断"];
  if (melt || collapse) {
    const pulse = [
      collapse ? pickText(`坍缩脉冲造成 ${pct(LASER_DAMAGE.collapse)} 攻击伤害。`, `Collapse Pulse deals ${pct(LASER_DAMAGE.collapse)} ATK. `) : "",
      melt ? pickText(`满焦时熔断造成 ${pct(LASER_DAMAGE.meltdown)} 攻击伤害，保留 ${pct(LASER_DAMAGE.meltdownRetention)} 焦点。`, `At full focus, Meltdown deals ${pct(LASER_DAMAGE.meltdown)} ATK and retains ${pct(LASER_DAMAGE.meltdownRetention)} focus. `) : "",
      melt && collapse ? pickText(`同一束同时触发时合为 ${pct(LASER_DAMAGE.collapse + LASER_DAMAGE.meltdown)}。`, `Together on one beam: ${pct(LASER_DAMAGE.collapse + LASER_DAMAGE.meltdown)}. `) : "",
    ].join("");
    rules.push(["照射结束", pulse + pickText("脉冲逐个贯穿衰减，只对原目标继承聚焦穿甲，不继承锁相增伤。不暴击、不吸血、不触发命中特效。", "Pulses weaken per pierce. Only the original target takes focus penetration. No Phase Lock bonus, crits, life steal or on-hit effects.")]);
  }
  rules.push(
    ["暴击与命中", pickText(`同一敌人每 ${LASER.procInterval} 秒最多判定一次暴击、触发一次命中特效。多束共用这次判定，暴击伤害随照射时的面板变化。`, `All beams share one crit roll and one on-hit trigger per enemy every ${LASER.procInterval}s. Crit damage uses live stats.`)],
    ["吸血", lifestealRule("主光束", LASER_DAMAGE.lifesteal, lifestealLimit(core, 1, p.lifesteal, 1), healing, "近 1 秒") +
      pickText("照射时读取吸血率，多束、多目标共享上限。", "Uses live Life Steal. All beams and targets share the cap.")],
  );
  return { rows, rules, state };
}

const DIMMABLE_ZERO_LABELS = new Set([
  "护甲",
  "闪避",
  "吸血",
  "生命回复",
  "全局增伤",
  "火焰增伤",
  "雷电增伤",
  "冰霜增伤",
  "火焰抗性",
  "冰霜抗性",
  "雷电抗性",
  "引力抗性",
]);

const GROUP_META: Readonly<
  Record<string, { cls: string; icon: IconId; fallbackTitle: string }>
> = {
  "stat-combat": { cls: "cat-output", icon: "sword", fallbackTitle: "输出" },
  "stat-knockback": {
    cls: "cat-control",
    icon: "magnet",
    fallbackTitle: "击退",
  },
  "stat-defense": { cls: "cat-survival", icon: "shield", fallbackTitle: "生存" },
  "stat-sustain": { cls: "cat-sustain", icon: "heart", fallbackTitle: "续航" },
  "stat-utility": { cls: "cat-utility", icon: "compass", fallbackTitle: "功能" },
  "stat-info": { cls: "cat-info", icon: "book", fallbackTitle: "局内信息" },
};

interface PortraitSpec {
  id:
    | "katana"
    | "greatsword"
    | "shooter-charged"
    | "shooter-laser"
    | "shooter-missile"
    | "mage"
    | "domain";
  weaponIcon: IconId;
  profName: string;
  weaponName: string;
}

const PORTRAIT_SIZE = 48;
const PORTRAIT_INNER = 44;

export class StatsPanelUI {
  private chromeReady = false;
  private foldDim = true;
  private selectedTalent: string | null = null;
  private heroBannerEl: HTMLElement | null = null;
  private keyBadgeEl: HTMLElement | null = null;
  private dimToggleBtn: HTMLButtonElement | null = null;
  private warriorStyleCard: HTMLElement | null = null;
  private detailSlotEl: HTMLElement | null = null;
  private leftPaneEl: HTMLElement | null = null;
  private rightPaneEl: HTMLElement | null = null;
  private scrollTargets: HTMLElement[] = [];
  private talentFocusCleanups: (() => void)[] = [];
  private focusBound = false;
  private resizeObserver: ResizeObserver | null = null;
  private portraitImages = new Map<string, HTMLImageElement>();
  private portraitReqId = 0;
  private readonly onWindowResize = () => {
    this.revealSelectedTalent();
    this.updateAllScrollHints();
    const growth = this.heroBannerEl?.querySelector<HTMLDetailsElement>(".katana-growth[open]");
    if (growth) centerKatanaGrowth(growth);
  };
  private readonly onScroll = () => this.updateAllScrollHints();

  constructor(private readonly core: GameCore) {}

  bind(): void {
    // 属性面板保留原生方向键滚动与 Space 展开，避免传给游戏后被取消。
    const overlay = element("ov-stats");
    overlay.onpointerdown = (event) => {
      const growth = overlay.querySelector<HTMLDetailsElement>(".katana-growth[open]");
      if (growth && event.target instanceof Node && !growth.contains(event.target)) growth.open = false;
    };
    overlay.onkeydown = (event) => {
      const key = keyForEvent(event, this.core.keybinds);
      if (
        [" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key) &&
        key !== this.core.keybinds.stats &&
        key !== this.core.keybinds.pause
      )
        event.stopPropagation();
    };
    element("btn-statclose").onclick = () => this.core.toggleStats();
  }

  open(): void {
    this.ensureChrome();
    this.syncCloseButton();
    this.buildStats();
    show("ov-stats");
    const body = element("ov-stats").querySelector<HTMLElement>(".stats-container");
    if (body) {
      body.scrollTop = 0;
      for (const panel of this.scrollTargets) panel.scrollTop = 0;
      this.revealSelectedTalent();
      // 短屏共用一个滚动区，桌面版从属性明细开始键盘阅读。
      const shared = body.scrollHeight > body.clientHeight + 2;
      body.tabIndex = shared ? 0 : -1;
      (shared ? body : element("stat-grid")).focus({ preventScroll: true });
    }
    this.updateAllScrollHints();
  }

  close(): void {
    hide("ov-stats");
    document.getElementById("talent-tooltip")?.classList.add("hidden");
  }

  hide(): void {
    hide("ov-stats");
  }

  onLocaleChanged(): void {
    const overlay = element("ov-stats");
    const setText = (selector: string, label: string) => {
      overlay.querySelectorAll(selector).forEach(node => { node.textContent = label; });
    };
    setText(".stats-main-title > span:last-child", attrStatLabel("角色属性与天赋"));
    setText(".stats-toolbar-title > span:last-child", pickText("属性明细", "Stats"));
    setText(".stat-card-empty", pickText("暂无已激活属性（点击展开空值项）", "No active stats. Show zeros."));
    this.heroBannerEl?.setAttribute("aria-label", pickText("角色总览", "Character Overview"));
    overlay.querySelector(".stats-container")?.setAttribute("aria-label", pickText("角色总览、属性与天赋", "Overview, stats and talents"));
    element("stat-grid").setAttribute("aria-label", pickText("属性明细", "Stats"));
    this.detailSlotEl?.setAttribute("aria-label", pickText("天赋效果", "Talent Effects"));
    if (this.detailSlotEl) delete this.detailSlotEl.dataset.talent;
    this.syncKeyLabel();
    if (!overlay.classList.contains("hidden")) this.buildStats();
  }

  syncKeyLabel(): void {
    this.syncCloseButton();
    for (const node of element("ov-stats").querySelectorAll<HTMLElement>("[data-stat-command]")) {
      const action = COMBAT_ACTIONS.find(item => item === node.dataset.statCommand);
      if (action) node.textContent = `[${actionLabel(this.core.keybinds, action)}]`;
    }
  }

  dispose(): void {
    window.removeEventListener("resize", this.onWindowResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    for (const el of this.scrollTargets) {
      el.removeEventListener("scroll", this.onScroll);
    }
    this.scrollTargets = [];
    this.portraitReqId += 1;
    this.portraitImages.clear();
    const overlay = document.getElementById("ov-stats");
    if (overlay) {
      overlay.onpointerdown = null;
      overlay.onkeydown = null;
    }
    if (this.dimToggleBtn) this.dimToggleBtn.onclick = null;
    for (const cleanup of this.talentFocusCleanups) cleanup();
    this.talentFocusCleanups = [];
    this.focusBound = false;
    const tl = document.getElementById("talent-list");
    if (tl) {
      tl.onmouseover = null;
      tl.onmouseleave = null;
      tl.onclick = null;
      tl.onkeydown = null;
      tl.onpointerdown = null;
    }
  }

  /** 只移动独立的列表，保留短屏的整页阅读位置。 */
  private revealSelectedTalent(): void {
    const list = document.getElementById("talent-list");
    if (!list?.clientHeight || list.scrollHeight <= list.clientHeight) return;
    const pinned = list.querySelector<HTMLElement>(".talent-badge.is-active");
    if (!pinned) return;
    const badge = pinned.getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    if (badge.top < bounds.top + 4) list.scrollTop += Math.floor(badge.top - bounds.top - 4);
    else if (badge.bottom > bounds.bottom - 4) list.scrollTop += Math.ceil(badge.bottom - bounds.bottom + 4);
  }

  private syncCloseButton(): void {
    const statClose = document.getElementById("btn-statclose");
    const fromPause = this.core.statsFrom === "pause";
    const keyText = keyLabel(this.core.keybinds.stats);
    const touch = currentInput() === "touch";
    const back = this.core.tutorialMode ? pickText("返回练习", "Practice")
      : this.core.wavePhase === "rest" ? pickText("返回休整", "Rest") : pickText("返回战斗", "Resume");
    if (statClose) statClose.innerHTML = `${fromPause ? pickText("返回", "Back") : back} ${keycap("Esc", PAD.back)}`;
    if (this.keyBadgeEl) {
      this.keyBadgeEl.hidden = fromPause || touch;
      this.keyBadgeEl.innerHTML = `<span class="stats-key-hint">${pickText("开关", "Toggle")}</span>${keycap(keyText, PAD.stats)}`;
    }
  }

  /**
   * Idempotently upgrade static #ov-stats markup into the WP-04 RPG dossier
   * structure while preserving every existing DOM id referenced by Core/DomainStats.
   */
  private ensureChrome(): void {
    if (this.chromeReady) return;
    const overlay = document.getElementById("ov-stats");
    if (!overlay) return;
    this.chromeReady = true;
    overlay.classList.add("px-mask");

    const titleEl = overlay.querySelector<HTMLElement>(":scope > h2");
    const containerEl = overlay.querySelector<HTMLElement>(
      ":scope > .stats-container",
    );

    if (titleEl) {
      const topbar = document.createElement("div");
      topbar.className = "stats-topbar";
      titleEl.classList.add("stats-main-title");
      titleEl.innerHTML =
        `${renderIcon("scroll", "1.1em")} <span>${pickText("角色属性与天赋", "Stats & Talents")}</span>`;
      const keyBadge = document.createElement("div");
      keyBadge.id = "stats-key-badge";
      keyBadge.className = "stats-key-badge";
      this.keyBadgeEl = keyBadge;
      overlay.insertBefore(topbar, titleEl);
      const currentWave = document.createElement("div");
      currentWave.className = "stats-wave";
      topbar.append(titleEl, currentWave, keyBadge);
    }

    if (containerEl) {
      const banner = document.createElement("section");
      banner.id = "stats-hero-banner";
      banner.className = "px-panel stats-hero";
      banner.setAttribute("aria-label", pickText("角色总览", "Character Overview"));
      containerEl.setAttribute("role", "region");
      containerEl.setAttribute("aria-label", pickText("角色总览、属性与天赋", "Overview, stats and talents"));
      containerEl.prepend(banner);
      this.heroBannerEl = banner;
    }

    // Wrap left column inside a scroll-fade pane and convert flat groups into .px-card blocks.
    const leftCol = document.getElementById("stat-grid");
    if (leftCol && leftCol.parentElement) {
      this.leftPaneEl = this.wrapScrollPane(leftCol, "stats-pane-left");
      leftCol.tabIndex = 0;
      leftCol.setAttribute("aria-label", pickText("属性明细", "Stats"));
      leftCol.classList.toggle("fold-dim", this.foldDim);

      const toolbar = document.createElement("div");
      toolbar.className = "stats-left-toolbar";
      const labelEl = document.createElement("span");
      labelEl.className = "stats-toolbar-title";
      labelEl.innerHTML = `${renderIcon("chart", "1.05em")} <span>${pickText("属性明细", "Stats")}</span>`;
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.id = "btn-toggle-dim";
      toggleBtn.className = "stats-dim-toggle";
      toggleBtn.setAttribute("aria-pressed", String(!this.foldDim));
      toggleBtn.onclick = () => {
        this.foldDim = !this.foldDim;
        leftCol.classList.toggle("fold-dim", this.foldDim);
        toggleBtn.setAttribute("aria-pressed", String(!this.foldDim));
        this.syncDimBadges();
        this.updateAllScrollHints();
      };
      this.dimToggleBtn = toggleBtn;
      toolbar.append(labelEl, toggleBtn);
      leftCol.insertBefore(toolbar, leftCol.firstChild);

      const groupIds = [
        "stat-combat",
        "stat-knockback",
        "stat-defense",
        "stat-sustain",
        "stat-utility",
        "stat-info",
      ];
      for (const gridId of groupIds) {
        const gridEl = document.getElementById(gridId);
        if (!gridEl) continue;
        const meta = GROUP_META[gridId];
        const prevTitle =
          gridEl.previousElementSibling instanceof HTMLElement &&
          gridEl.previousElementSibling.classList.contains("stats-group-title")
            ? gridEl.previousElementSibling
            : null;
        const card = document.createElement("section");
        card.className = `px-card stat-group-card ${meta.cls}`;
        card.dataset.group = gridId;

        const header = document.createElement("div");
        header.className = "stat-group-header";

        const titleWrap = document.createElement("div");
        titleWrap.className = "stat-group-head-left";
        const iconSpan = document.createElement("span");
        iconSpan.className = "stat-group-ico";
        iconSpan.setAttribute("aria-hidden", "true");
        iconSpan.innerHTML = renderIcon(meta.icon, "1.05em");
        titleWrap.appendChild(iconSpan);

        if (prevTitle) {
          leftCol.insertBefore(card, prevTitle);
          titleWrap.appendChild(prevTitle);
        } else {
          leftCol.insertBefore(card, gridEl);
          const fallback = document.createElement("div");
          fallback.className = "stats-group-title";
          fallback.textContent = meta.fallbackTitle;
          titleWrap.appendChild(fallback);
        }

        const countBtn = document.createElement("button");
        countBtn.type = "button";
        countBtn.className = "stat-group-dim-chip hidden";
        countBtn.onclick = () => {
          this.foldDim = false;
          leftCol.classList.remove("fold-dim");
          if (this.dimToggleBtn)
            this.dimToggleBtn.setAttribute("aria-pressed", "true");
          this.syncDimBadges();
          this.updateAllScrollHints();
        };

        header.append(titleWrap, countBtn);

        const emptyNote = document.createElement("div");
        emptyNote.className = "stat-card-empty hidden";
        emptyNote.textContent = pickText("暂无已激活属性（点击展开空值项）", "No active stats. Show zeros.");
        emptyNote.onclick = () => countBtn.click();

        card.append(header, gridEl, emptyNote);
      }

      this.registerScrollTarget(leftCol);
    }

    // 武器概览在上，已学天赋的详情紧随徽章列表。
    const rightCol = overlay.querySelector<HTMLElement>(".stats-col-right");
    if (rightCol && rightCol.parentElement) {
      this.rightPaneEl = this.wrapScrollPane(rightCol, "stats-pane-right");

      const weaponEl = document.getElementById("stat-weapon");
      if (weaponEl) {
        weaponEl.classList.add("px-card", "weapon-card");
        const rulesEl = document.getElementById("stat-special-rules");
        const upgradesEl = document.getElementById("stat-special-upgrades");
        if (rulesEl && upgradesEl && !weaponEl.querySelector(".weapon-folds")) {
          const folds = document.createElement("div");
          folds.className = "weapon-folds";
          weaponEl.appendChild(folds);
          folds.append(rulesEl, upgradesEl);
        }
        rulesEl?.addEventListener("toggle", () => this.updateAllScrollHints());
        upgradesEl?.addEventListener("toggle", () =>
          this.updateAllScrollHints(),
        );
        weaponEl.tabIndex = 0;
        this.registerScrollTarget(weaponEl);
      }

      if (!document.getElementById("stat-warrior-style")) {
        const wCard = document.createElement("section");
        wCard.id = "stat-warrior-style";
        wCard.className = "stats-section px-card weapon-card warrior-style-card";
        wCard.hidden = true;
        rightCol.insertBefore(wCard, weaponEl ?? rightCol.firstChild);
        this.warriorStyleCard = wCard;
      }

      const talentListEl = document.getElementById("talent-list");
      const talentSection = talentListEl?.closest("section");
      if (talentSection && talentListEl) {
        talentSection.id = "stat-talents-card";
        talentSection.classList.add("px-card", "talents-card");

        const talentTitleEl = document.getElementById("stat-talents-title");
        const talentHelpEl = document.getElementById("stat-talents-help");
        if (
          talentTitleEl &&
          !talentSection.querySelector(".talents-card-header")
        ) {
          const head = document.createElement("div");
          head.className = "talents-card-header";
          talentSection.insertBefore(head, talentTitleEl);
          head.appendChild(talentTitleEl);
          if (talentHelpEl) head.appendChild(talentHelpEl);
        }

        if (!document.getElementById("talent-detail-slot")) {
          const slot = document.createElement("div");
          slot.id = "talent-detail-slot";
          slot.className = "talent-detail-slot";
          slot.setAttribute("aria-live", "polite");
          slot.setAttribute("aria-label", pickText("天赋效果", "Talent Effects"));
          slot.tabIndex = 0;
          talentSection.appendChild(slot);
          this.detailSlotEl = slot;
        }
        this.registerScrollTarget(talentListEl);
      }

      this.registerScrollTarget(rightCol);
    }

    window.addEventListener("resize", this.onWindowResize);
    if (typeof ResizeObserver !== "undefined" && containerEl) {
      this.resizeObserver = new ResizeObserver(this.onWindowResize);
      this.resizeObserver.observe(containerEl);
    }
  }

  private wrapScrollPane(col: HTMLElement, paneClass: string): HTMLElement {
    const parent = col.parentElement!;
    if (parent.classList.contains("stats-pane")) return parent;
    const pane = document.createElement("div");
    pane.className = `stats-pane ${paneClass}`;
    parent.insertBefore(pane, col);

    const fadeTop = document.createElement("div");
    fadeTop.className = "stats-scroll-fade top";
    fadeTop.setAttribute("aria-hidden", "true");

    const fadeBottom = document.createElement("div");
    fadeBottom.className = "stats-scroll-fade bottom";
    fadeBottom.setAttribute("aria-hidden", "true");

    pane.append(fadeTop, col, fadeBottom);
    return pane;
  }

  private registerScrollTarget(el: HTMLElement): void {
    if (this.scrollTargets.includes(el)) return;
    el.addEventListener("scroll", this.onScroll, { passive: true });
    this.scrollTargets.push(el);
  }

  private updateScrollHint(pane: HTMLElement | null, scroller: HTMLElement | null): void {
    if (!pane || !scroller) return;
    const maxScroll = scroller.scrollHeight - scroller.clientHeight;
    pane.classList.toggle("can-scroll-top", maxScroll > 2 && scroller.scrollTop > 2);
    pane.classList.toggle(
      "can-scroll-bottom",
      maxScroll > 2 && scroller.scrollTop < maxScroll - 2,
    );
  }

  private updateAllScrollHints(): void {
    const leftCol = document.getElementById("stat-grid");
    this.updateScrollHint(this.leftPaneEl, leftCol);
    const weaponEl = document.getElementById("stat-weapon");
    const talentListEl = document.getElementById("talent-list");
    if (this.rightPaneEl) {
      const rightCol = this.rightPaneEl.querySelector<HTMLElement>(
        ".stats-col-right",
      );
      this.updateScrollHint(this.rightPaneEl, rightCol);
    }
    for (const box of [weaponEl, talentListEl]) {
      if (!box) continue;
      const max = box.scrollHeight - box.clientHeight;
      box.classList.toggle("is-scrollable-top", max > 2 && box.scrollTop > 2);
      box.classList.toggle(
        "is-scrollable-bottom",
        max > 2 && box.scrollTop < max - 2,
      );
    }
  }

  private resolvePortrait(): PortraitSpec {
    if (this.core.prof === "mage") {
      if (isDomain(this.core)) {
        return {
          id: "domain",
          weaponIcon: WEAPON_ICON_ID.domain,
          profName: professionName("mage"),
          weaponName: weaponName("domain"),
        };
      }
      return {
        id: "mage",
        weaponIcon: WEAPON_ICON_ID.arcane,
        profName: professionName("mage"),
        weaponName: weaponName("arcane"),
      };
    }
    if (this.core.prof === "warrior") {
      if (this.core.warriorStyle === "greatsword") {
        return {
          id: "greatsword",
          weaponIcon: WEAPON_ICON_ID.greatsword,
          profName: professionName("warrior"),
          weaponName: weaponName("greatsword"),
        };
      }
      return {
        id: "katana",
        weaponIcon: WEAPON_ICON_ID.katana,
        profName: professionName("warrior"),
        weaponName: weaponName("katana"),
      };
    }
    if (this.core.shooterWeapon === "laser") {
      return {
        id: "shooter-laser",
        weaponIcon: WEAPON_ICON_ID.laser,
        profName: professionName("shooter"),
        weaponName: weaponName("laser"),
      };
    }
    if (this.core.shooterWeapon === "missile") {
      return {
        id: "shooter-missile",
        weaponIcon: WEAPON_ICON_ID.missile,
        profName: professionName("shooter"),
        weaponName: weaponName("missile"),
      };
    }
    return {
      id: "shooter-charged",
      weaponIcon: WEAPON_ICON_ID.charged,
      profName: professionName("shooter"),
      weaponName: weaponName("charged"),
    };
  }

  private loadPortraitImg(
    src: string,
    onReady: () => void,
  ): HTMLImageElement | null {
    const cached = this.portraitImages.get(src);
    if (cached) {
      if (cached.complete && cached.naturalWidth > 0) return cached;
      return null;
    }
    const img = new Image();
    img.onload = onReady;
    img.src = src;
    this.portraitImages.set(src, img);
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  private drawPortraitCrop(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | HTMLCanvasElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
  ): void {
    const scale = Math.min(PORTRAIT_INNER / sw, PORTRAIT_INNER / sh);
    const dw = Math.round(sw * scale);
    const dh = Math.round(sh * scale);
    const dx = Math.round((PORTRAIT_SIZE - dw) / 2);
    const dy = Math.round((PORTRAIT_SIZE - dh) / 2);
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  private paintPortrait(
    canvas: HTMLCanvasElement,
    id: PortraitSpec["id"],
    reqId: number,
  ): void {
    if (reqId !== this.portraitReqId || !canvas.isConnected) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
    const redraw = () => this.paintPortrait(canvas, id, reqId);

    if (id === "katana") {
      const img = this.loadPortraitImg(PORTRAIT_ASSETS.katana, redraw);
      if (img) this.drawPortraitCrop(ctx, img, 15, 30, 47, 30);
      return;
    }
    if (id === "greatsword") {
      const img = this.loadPortraitImg(PORTRAIT_ASSETS.greatsword, redraw);
      if (img) this.drawPortraitCrop(ctx, img, 25, 51, 34, 33);
      return;
    }
    if (id === "mage") {
      const img = this.loadPortraitImg(PORTRAIT_ASSETS.mage, redraw);
      if (img) this.drawPortraitCrop(ctx, img, 16, 28, 31, 32);
      return;
    }
    if (id === "domain") {
      const body = this.loadPortraitImg(PORTRAIT_ASSETS.domain, redraw);
      const seal = this.loadPortraitImg(PORTRAIT_ASSETS.domainSeal, redraw);
      if (seal) ctx.drawImage(seal, 3, 19, 8, 10);
      if (body) this.drawPortraitCrop(ctx, body, 20, 33, 21, 27);
      if (seal) ctx.drawImage(seal, 37, 13, 8, 10);
      return;
    }

    const body = this.loadPortraitImg(PORTRAIT_ASSETS.shooterBody, redraw);
    const weapons = this.loadPortraitImg(
      PORTRAIT_ASSETS.shooterWeapons,
      redraw,
    );
    if (!body) return;
    const row =
      id === "shooter-laser" ? 1 : id === "shooter-missile" ? 2 : 0;
    const off = document.createElement("canvas");
    off.width = 64;
    off.height = 64;
    const octx = off.getContext("2d");
    if (!octx) return;
    octx.imageSmoothingEnabled = false;
    octx.drawImage(body, 0, 0, 64, 64, 0, 0, 64, 64);
    if (weapons) octx.drawImage(weapons, 0, row * 24, 32, 24, 15, 39, 32, 24);
    this.drawPortraitCrop(ctx, off, 14, 31, 34, 29);
  }

  private renderHeroBanner(domain: boolean, wave: ReturnType<typeof waveInfo>): void {
    const banner = this.heroBannerEl;
    if (!banner) return;
    const p = this.core.player;
    const portrait = this.resolvePortrait();
    const isMage = this.core.prof === "mage";
    const isWarrior = this.core.prof === "warrior";
    const isLaser =
      this.core.prof === "shooter" && this.core.shooterWeapon === "laser";
    const isMissile =
      this.core.prof === "shooter" && this.core.shooterWeapon === "missile";
    const { boss: isBoss, label: waveLabel, diff } = wave;

    // Real weapon progress (zero fake values for warrior styles without weapon XP)
    let progressHtml = "";
    if (domain) {
      const lv = this.core.domain.level;
      const maxLv = DOMAIN.maxLevel;
      const need = domainXpNext(lv);
      const pct = need ? displayProgress((this.core.domain.xp / need) * 100, 100, 1) : 100;
      const txt = this.core.tutorialMode ? pickText("练习不计", "Practice") : need ? `${displayProgress(this.core.domain.xp, need)}/${need} 点经验` : pickText("已满级", "MAX");
      progressHtml = this.heroProgressBar(pickText(`武器 Lv.${lv}/${maxLv}`, `Weapon Lv.${lv}/${maxLv}`), txt, pct, "domain");
    } else if (isMage) {
      const lv = this.core.mageStaffLevel;
      const maxLv = STAFF_LEVELS.length;
      const need = STAFF_LEVELS[lv - 1]?.xpToNext ?? null;
      const pct = need === null ? 100 : displayProgress((this.core.mageStaffXp / need) * 100, 100, 1);
      const txt = need === null ? pickText("已满级", "MAX") : `${displayProgress(this.core.mageStaffXp, need)}/${need} 点经验`;
      progressHtml = this.heroProgressBar(`法杖 Lv.${lv}/${maxLv}`, txt, pct, "mage");
    } else if (isLaser) {
      const lv = this.core.laserLevel;
      const maxLv = LASER_XP.length;
      const need = LASER_XP[lv - 1];
      const pct = need == null ? 100 : displayProgress((this.core.laserXp / need) * 100, 100, 1);
      const txt = this.core.tutorialMode ? pickText("练习不计", "Practice") : need == null ? pickText("已满级", "MAX") : pickText(`${displayProgress(this.core.laserXp, need)}/${need} 点经验`, `${displayProgress(this.core.laserXp, need)}/${need} XP`);
      progressHtml = this.heroProgressBar(pickText(`武器 Lv.${lv}/${maxLv}`, `Weapon Lv.${lv}/${maxLv}`), txt, pct, "cyan");
    } else if (isMissile) {
      const lv = this.core.missile.level;
      const maxLv = MISSILE_XP.length;
      const need = MISSILE_XP[lv - 1];
      const pct = need == null ? 100 : Math.max(0, Math.min(100, (this.core.missile.xp / need) * 100));
      const txt = this.core.tutorialMode && isEn() ? "Practice" : need == null ? pickText("已满级", "MAX") : pickText(`主弹伤敌 ${this.core.missile.xp}/${need} 轮`, `${this.core.missile.xp}/${need} volleys`);
      progressHtml = this.heroProgressBar(pickText(`武器 Lv.${lv}/${maxLv}`, `Weapon Lv.${lv}/${maxLv}`), txt, pct, "gold");
    } else if (isWarrior && this.core.warriorStyle === "katana") {
      progressHtml = katanaGrowthMarkup(this.core.katanaXp);
    } else if (isWarrior) {
      const learnedCount = Object.values(p.upCounts).filter((v) => v > 0).length;
      const xp = displayProgress(p.xp, p.xpNext);
      const progress = p.xpNext > 0 ? displayProgress((p.xp / p.xpNext) * 100, 100, 1) : 0;
      progressHtml =
        `<div class="hero-prog">` +
        `<div class="hero-prog-top"><strong class="hero-prog-lv">大剑天赋</strong><span class="hero-prog-txt">${this.core.tutorialMode ? "练习临时获得" : "本局已学"} ${learnedCount} 项</span></div>` +
        `<div class="hero-prog-meta"><span>人物经验</span><strong>${xp}/${p.xpNext}</strong></div>` +
        `<div class="hero-prog-track" role="progressbar" aria-label="人物经验" aria-valuemin="0" aria-valuemax="${p.xpNext}" aria-valuenow="${xp}"><div class="hero-prog-fill is-warrior" style="width:${progress}%"></div></div>` +
        `</div>`;
    } else {
      const lv = this.core.specialLevel;
      const maxLv = SPECIAL_LEVELS.length;
      const st = getSpecialLevelStats(lv);
      const maxed = lv >= maxLv || st.xpToNext === null;
      const pct = maxed ? 100 : Math.max(0, Math.min(100, (this.core.specialXp / st.xpToNext!) * 100));
      const txt = this.core.tutorialMode && isEn() ? "Practice" : maxed ? pickText("已满级", "MAX") : pickText(`${this.core.specialXp}/${st.xpToNext} 次直击`, `${this.core.specialXp}/${st.xpToNext} hits`);
      progressHtml = this.heroProgressBar(pickText(`武器 Lv.${lv}/${maxLv}`, `Weapon Lv.${lv}/${maxLv}`), txt, pct, "gold");
    }

    // 4 Core KPI metrics — strictly derived from live game state / DamageMath / COMBAT_BALANCE
    const atkLabel = domain
      ? "基础伤害"
      : isMage
        ? "元素伤害"
        : isWarrior
          ? "近战伤害"
          : pickText("基础攻击", "Base ATK");
    const atkVal = isWarrior
      ? warriorSwingDamage(this.core).toFixed(1)
      : p.damage.toFixed(1);
    const atkSub = domain
      ? `领域值 ${p.domainValue ?? DOMAIN.valueBase}`
      : isMage
        ? `元素基准 ${mageElementDamageBase(p.damage).toFixed(1)}`
        : isWarrior
          ? `穿甲 ${Math.round(WARRIOR_BALANCE.armorPen * 100)}%`
          : isLaser
            ? pickText(`单束 ${laserCycleDps(this.core).toFixed(1)}/秒`, `Beam ${laserCycleDps(this.core).toFixed(1)}/s`)
            : isMissile
              ? pickText(`主弹基准 ${missileDamage(this.core).toFixed(1)}`, `Missile ${missileDamage(this.core).toFixed(1)}`)
              : pickText(`强化基准 ${chargedStats(this.core).special.toFixed(1)}`, `Charged ${chargedStats(this.core).special.toFixed(1)}`);

    const hpRatio = p.maxhp > 0 ? Math.max(0, Math.min(100, (p.hp / p.maxhp) * 100)) : 0;
    const hpLow = hpRatio > 0 && hpRatio < 45;
    const hpWidth = p.hp > 0 && p.hp < p.maxhp
      ? `clamp(1px, ${hpRatio}%, 100% - 1px)` : `${hpRatio}%`;

    const defVal = p.defense ?? 0;
    const physMit = physMitPct(defVal);
    const armorText = pickText(`护甲 ${Number(defVal.toFixed(1))}`, `Armor ${Number(defVal.toFixed(1))}`);
    const armorSub = p.tough > 0
      ? pickText(`${armorText}·减伤 ${Math.round(playerMitigation(p.tough) * 100)}%`, `${armorText} · DR ${Math.round(playerMitigation(p.tough) * 100)}%`)
      : armorText;

    const lianShanActive = isWarrior && this.core.warriorLianShanT > 0;
    const critEff = Math.min(
      1,
      p.crit + (lianShanActive ? WARRIOR_BALANCE.lianShan.critBonus : 0),
    );
    const critMulEff = domain
      ? p.critMul
      : critMultiplier(p) +
        (lianShanActive ? WARRIOR_BALANCE.lianShan.critBonus : 0);

    const tierPill = `<span class="hero-pill${diff.tier > 0 ? " is-diff" : ""}">${renderIcon("shield", "1em")} T${diff.tier} ${esc(difficultyTierName(diff.tier))}</span>`;
    const taxPill = diff.fateTax
      ? `<span class="hero-pill is-diff">${renderIcon("diamond", "1em")}${pickText(" 命运税", " Fate Tax")}</span>`
      : "";
    const endlessPill = this.core.endlessMode
      ? `<span class="hero-pill is-endless">${renderIcon("crown", "1em")}${pickText(" 无尽", " Endless")}</span>`
      : "";
    const effectPill = wave.effects.length
      ? `<span class="hero-pill is-abyss">${renderIcon("tornado", "1em")} ${wave.preview ? pickText("下波", "Next") : diff.inAbyss ? pickText("深渊", "Abyss") : pickText("本波", "Wave")} ` +
        `<span class="hero-effects">${wave.effects.map(effect => `<span>${esc(effect)}</span>`).join(" ")}</span></span>`
      : "";

    const currentWave = document.querySelector(".stats-topbar .stats-wave");
    if (currentWave) {
      currentWave.innerHTML = tierPill + taxPill + endlessPill +
        `<span class="hero-pill${isBoss ? " is-boss" : " is-wave"}">${renderIcon(isBoss ? "warning" : "sprout", "1em")} ${esc(waveLabel)}</span>`;
    }
    banner.innerHTML = `
      <div class="stats-hero-id">
        <div class="stats-portrait px-card" aria-hidden="true">
          <canvas class="stats-portrait-canvas" width="${PORTRAIT_SIZE}" height="${PORTRAIT_SIZE}"></canvas>
          <span class="stats-portrait-badge">${renderIcon(portrait.weaponIcon, "13px")}</span>
        </div>
        <div class="stats-hero-meta">
          <div class="stats-hero-name-row">
            <strong class="stats-hero-name">${esc(portrait.profName)}</strong>
            <span class="stats-player-level" aria-label="${pickText("角色等级 ", "Level ")}${p.lvl}">Lv.${p.lvl}</span>
          </div>
          <span class="stats-weapon-name">${esc(portrait.weaponName)}</span>
          ${effectPill}
        </div>
      </div>
      <div class="stats-hero-prog">${progressHtml}</div>
      <div class="stats-kpi-grid">
        <div class="px-card stats-kpi kpi-atk">
          <div class="kpi-k">${renderIcon(domain ? "orb" : isMage ? "orb" : "sword", "1em")} <span>${atkLabel}</span></div>
          <div class="kpi-v px-num">${atkVal}</div>
          <div class="kpi-sub">${esc(atkSub)}</div>
        </div>
        <div class="px-card stats-kpi kpi-hp${hpLow ? " is-low" : ""}">
          <div class="kpi-k">${renderIcon("heart", "1em")} <span>${pickText("生命", "HP")}</span></div>
          <div class="kpi-v px-num">${esc(fmtHp(p.hp, p.maxhp))}</div>
          <div class="kpi-hp-track" aria-hidden="true"><div class="kpi-hp-fill" style="width:${hpWidth}"></div></div>
        </div>
        <div class="px-card stats-kpi kpi-def">
          <div class="kpi-k">${renderIcon("armor", "1em")} <span>${pickText("护甲减伤", "Armor DR")}</span></div>
          <div class="kpi-v px-num">${physMit}%</div>
          <div class="kpi-sub">${esc(armorSub)}</div>
        </div>
        <div class="px-card stats-kpi kpi-crit">
          <div class="kpi-k">${renderIcon("explosion", "1em")} <span>${pickText("暴击", "Crit")}</span></div>
          <div class="kpi-v px-num">${Math.round(critEff * 100)}%</div>
          <div class="kpi-sub">${pickText("暴伤 ", "Crit DMG ")}${Math.round(critMulEff * 100)}%${lianShanActive ? "·锐势" : ""}</div>
        </div>
      </div>
    `;
    const canvas = banner.querySelector<HTMLCanvasElement>(".hero-growth");
    const context = canvas?.getContext("2d");
    if (canvas && context) {
      // 属性页冻结模拟，只投影一次当前级别、配色与武器状态。
      const sampler = new ResourceSampler();
      const weapon = weaponIndex(this.core);
      sampler.capture(this.core, weapon);
      const snapshot = sampler.signal(this.core, weapon, false);
      paintGrowth(context, 4, 20, weaponGrowth(this.core, snapshot, Infinity));
      canvas.hidden = false;
    }
    const growth = banner.querySelector<HTMLDetailsElement>(".katana-growth");
    if (growth) bindKatanaGrowth(growth);
    const portraitCanvas = banner.querySelector<HTMLCanvasElement>(
      ".stats-portrait-canvas",
    );
    if (portraitCanvas) {
      this.portraitReqId += 1;
      this.paintPortrait(portraitCanvas, portrait.id, this.portraitReqId);
    }
  }

  private heroProgressBar(
    labelText: string,
    xpText: string,
    percent: number,
    tone: "domain" | "mage" | "cyan" | "gold",
  ): string {
    return (
      `<div class="hero-prog">` +
      `<div class="hero-prog-top"><strong class="hero-prog-lv">${esc(labelText)}</strong><span class="hero-prog-txt">${esc(xpText)}</span></div>` +
      `<div class="hero-meter" role="progressbar" aria-label="${pickText("武器升级进度", "Weapon progress")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent.toFixed(1)}" aria-valuetext="${esc(xpText)}">` +
      `<canvas hidden aria-hidden="true" class="hero-growth" width="144" height="40"></canvas>` +
      `<div class="hero-prog-track"><div class="hero-prog-fill is-${tone}" style="width:${percent.toFixed(1)}%"></div></div></div>` +
      `</div>`
    );
  }

  private syncDimBadges(): void {
    const leftCol = document.getElementById("stat-grid");
    if (!leftCol) return;
    let totalDim = 0;
    for (const card of leftCol.querySelectorAll<HTMLElement>(
      ".stat-group-card",
    )) {
      const allRows = card.querySelectorAll<HTMLElement>(".stat-group-grid .row");
      const dimRows = card.querySelectorAll<HTMLElement>(
        ".stat-group-grid .row.dim",
      );
      const dimCount = dimRows.length;
      const activeCount = allRows.length - dimCount;
      totalDim += dimCount;

      const chip = card.querySelector<HTMLButtonElement>(".stat-group-dim-chip");
      if (chip) {
        if (this.foldDim && dimCount > 0) {
          chip.classList.remove("hidden");
          chip.textContent = pickText(`隐藏空值 ${dimCount}`, `Hidden: ${dimCount}`);
        } else {
          chip.classList.add("hidden");
        }
      }
      const emptyNote = card.querySelector<HTMLElement>(".stat-card-empty");
      if (emptyNote) {
        const showEmpty = this.foldDim && allRows.length > 0 && activeCount === 0;
        emptyNote.classList.toggle("hidden", !showEmpty);
      }
    }

    if (this.dimToggleBtn) {
      if (totalDim === 0) {
        this.dimToggleBtn.classList.add("hidden");
      } else {
        this.dimToggleBtn.classList.remove("hidden");
        this.dimToggleBtn.innerHTML = this.foldDim
          ? `${renderIcon("arrowDown", "0.95em")} <span>${pickText("显示空值 (", "Show zeros (")}${totalDim})</span>`
          : `${renderIcon("arrowUp", "0.95em")} <span>${pickText("收起空值 (", "Hide zeros (")}${totalDim})</span>`;
      }
    }
  }

  buildStats(): void {
    this.ensureChrome();
    this.syncCloseButton();

    const domain = isDomain(this.core);
    const statsPanel = document.getElementById("ov-stats");
    if (statsPanel) statsPanel.dataset.weapon = domain ? "domain" : "other";
    const controlTitle = document.getElementById("stat-control-title");
    if (controlTitle)
      controlTitle.textContent = domain ? "牵引与控制" : pickText("击退 (弱/中/强)", "Knockback (Low / Medium / High)");
    const talentHelp = document.getElementById("stat-talents-help");
    if (talentHelp) {
      talentHelp.hidden = false;
      talentHelp.textContent = element("stage").classList.contains("touch-mode")
        ? pickText("轻触查看详情", "Tap for details") : pickText("悬停预览　点选固定", "Hover to preview · Click to pin");
    }
    const domainStatusTitle = document.getElementById(
      "stat-special-status-title",
    );
    if (domainStatusTitle) domainStatusTitle.textContent = pickText("专属机制", "Mechanics");

    if (this.warriorStyleCard) this.warriorStyleCard.hidden = true;

    const wave = waveInfo(this.core);
    if (domain) {
      buildDomainStats(this.core, wave);
      this.renderHeroBanner(true, wave);
      this.syncDimBadges();
      this.bindTalentGrid();
      this.updateAllScrollHints();
      return;
    }

    const p = this.core.player;
    const pct = (v: number) => (v * 100).toFixed(0) + "%";
    const resist = p.resistances ?? {};
    const typeBonus = p.typeDamageBonus ?? {};
    const isMage = this.core.prof === "mage";
    const isLaser =
      this.core.prof === "shooter" && this.core.shooterWeapon === "laser";
    const isMissile =
      this.core.prof === "shooter" && this.core.shooterWeapon === "missile";
    const isWarrior = this.core.prof === "warrior";
    const charged = this.core.prof === "shooter" && this.core.shooterWeapon === "charged"
      ? chargedStats(this.core) : null;
    const bladeLevel = katanaLevel(this.core.katanaXp);
    const { flurry, iai, extreme, mirror, clarity } = WARRIOR_BALANCE;
    const currentElement = isMage ? mageCurrentElement(this.core) : null;
    const bodyDamage = currentElement
      ? mageDirectHitDamage(
          mageElementDamageBase(p.damage) * mageBeatDamageMul(mageBeatKind(this.core)),
          mageDirectDamageMul(this.core),
          currentElement,
          mageBodyDirectMul(this.core),
        )
      : 0;
    const iaiCap =
      isWarrior && this.core.warriorStyle === "katana"
        ? warriorIaiCap(this.core)
        : 0;
    const triOwned = !!p.upCounts["三段斩"];
    const leapOwned = !!p.upCounts["跃击"];
    const iaiStacks = this.core.warriorIaiStacks;
    const katanaLv =
      isWarrior && this.core.warriorStyle === "katana" ? bladeLevel : 0;
    const gale = WARRIOR_BALANCE.gale;
    const schools = import.meta.env.DEV && iaiCap > 0 && this.core.katanaRoute && p.picks.length
      ? katanaSchools(p.picks) : undefined;
    const flowSpeedBonus =
      katanaLv >= WARRIOR_BALANCE.flow.level
        ? WARRIOR_BALANCE.flow.atkSpeedPerStack * iaiStacks
        : 0;
    // 与角色下方势条一致，计入移动余量，未满时不四舍五入到满层。
    const iaiProgress = iaiCap > 0
      ? iaiStacks + Math.min(9, Math.floor(10 * this.core.warriorIaiDist / warriorIaiStep(this.core))) / 10
      : 0;

    const outputRows: [string, string | number][] = [
      isMage
        ? [lbl("orb", "元素伤害"), p.damage.toFixed(1)]
        : isWarrior
          ? [lbl("sword", "近战伤害"), warriorSwingDamage(this.core).toFixed(1)]
          : [lbl("sword", "基础攻击"), p.damage.toFixed(1)],
      ...(isWarrior
        ? ([[lbl("axe", "护甲穿透"), pct(WARRIOR_BALANCE.armorPen)]] as [
            string,
            string | number,
          ][])
        : []),
      ...(isMage
        ? ([
            [
              lbl("meteor", "法阵基础伤害"),
              currentElement ? bodyDamage.toFixed(1) : "—",
            ],
            [
              lbl("starburst", "元素基准"),
              mageElementDamageBase(p.damage).toFixed(1),
            ],
          ] as [string, string | number][])
        : isWarrior
          ? this.core.warriorStyle === "greatsword"
            ? ([
                [
                  lbl("axe", "重斩"),
                  `每 ${WARRIOR_BALANCE.heavyEvery} 刀 · 伤害 ${pct(WARRIOR_BALANCE.heavyDamageMul)} · 范围 +${pct(WARRIOR_BALANCE.heavyRangeMul - 1)}`,
                ],
                triOwned
                  ? [lbl("swirl", "三段斩回充"), `与冲刺共用三格 · 每格独立回充 ${warriorTriDashCd(p.dashMax, p.lvl).toFixed(1)} 秒`]
                  : [leapOwned ? lbl("leap", "冲刺与跃击回充") : lbl("dagger", "冲刺回充"), `${dashRechargeSeconds(p).toFixed(1)} 秒/格`],
                ...(this.core.warriorLeapHasteT > 0
                  ? [[lbl("lightning", "强袭"), `攻速 +${pct(WARRIOR_BALANCE.leapHasteMul)} · ${warriorTimeLeft(this.core.warriorLeapHasteT)}`] as [string, string]]
                  : []),
                ...(this.core.warriorLeapInvulnT > 0
                  ? ([
                      [
                        lbl("shield", "跃击无敌"),
                        warriorTimeLeft(this.core.warriorLeapInvulnT),
                      ],
                    ] as [string, string][])
                  : []),
                ...(p.shieldMax > 0
                  ? ([
                      [
                        lbl("shield", "护盾"),
                        `${p.shield}/${p.shieldMax}${
                          p.shield < p.shieldMax
                            ? this.core.wavePhase === "rest" && p.shield === 0
                              ? " · 开波补 1 层"
                              : ` · 再战 ${Math.ceil(p.shieldCd)} 秒回 1 层`
                            : ""
                        }`,
                      ],
                    ] as [string, string][])
                  : []),
                ...(this.core.warriorBloodDebtStacks > 0
                  ? ([
                      [
                        lbl("blood", "血偿"),
                        `${this.core.warriorBloodDebtStacks} 层 · 近战 +${pct(this.core.warriorBloodDebtStacks * WARRIOR_BALANCE.counterChain.bloodDebtPerStack)} · ${warriorTimeLeft(this.core.warriorBloodDebtT)}`,
                      ],
                    ] as [string, string][])
                  : []),
              ] as [string, string | number][])
            : iaiCap > 0
              ? ([
                  [
                    lbl("sword", "势 · 固有被动"),
                    `${iaiProgress}/${iaiCap} · 移动或挥砍积累`,
                  ],
                  [
                    lbl("sword", "居合") + command(this.core, "skill"),
                    `${+(iaiDamageRatio(iaiStacks, katanaLv >= extreme.level) * 100).toFixed(1)}% · ${iaiStacks >= iai.cap ? "可释放" : iai.cap + " 层可用"}`,
                  ],
                  ...(schools ? [[lbl("sword", "太刀流派"), schools.paired
                    ? `主修${schools.primary.name} · 副修${schools.other.name}`
                    : this.core.katanaRoute === "solo" ? `${schools.primary.name} · 单修` : `主修${schools.primary.name}`]] : []),
                  ...(import.meta.env.DEV && this.core.devKatanaDual ? [[lbl("sword", "双修试装"),
                    this.core.devKatanaUltimate ? "六卡与双终极临时生效，能量不写入断点" :
                      "极速 × 残影 · 六张基础卡临时生效，不改变所学与选卡"]] : []),
                  ...(hasKatanaTechnique(this.core, SHADOW_CORE) ? [[lbl("shadowCut", SHADOW_CORE),
                    `${WARRIOR_BALANCE.shadow.drawDistance}–${WARRIOR_BALANCE.shadow.reach} px · 影伤 ${Math.round(SHADOW_DAMAGE_RATIO * 100)}% · 每敌共享一次 · 不暴击、不吸血`]] : []),
                  ...(hasKatanaTechnique(this.core, SHADOW_RETURN) ? [[lbl("shadowReturn", SHADOW_RETURN),
                    `直切 ${WARRIOR_BALANCE.shadow.rewind.historySteps * FIXED_STEP} 秒前的旧影 · ${WARRIOR_BALANCE.shadow.endStep * FIXED_STEP} 秒抵达 · 宽 ${WARRIOR_BALANCE.shadow.rewind.halfWidth * 2} px · 落点半径 ${WARRIOR_BALANCE.shadow.rewind.radius} px`]] : []),
                  ...(hasKatanaTechnique(this.core, SHADOW_SEVER) ? [[lbl("shadowSever", SHADOW_SEVER),
                    `前方 ${WARRIOR_BALANCE.shadow.drawDistance}–${WARRIOR_BALANCE.shadow.reach} px · 侧距 ${WARRIOR_BALANCE.shadow.sever.range} px · 前冲补钩 · 最多 ${WARRIOR_BALANCE.shadow.sever.maxTargets} 只`]] : []),
                  ...katanaUltimateRows(this.core),
                  ...(katanaLv >= iai.hasteLevel
                    ? ([
                        [
                          lbl("lightning", "疾刃"),
                          this.core.warriorIaiHasteT > 0
                            ? `+${Math.round(iai.hasteMul * 100)}% · 剩 ${this.core.warriorIaiHasteT.toFixed(1)}s`
                            : `整套收刀后 +${Math.round(iai.hasteMul * 100)}% · ${iai.hasteWindow.toFixed(1)}s`,
                        ],
                      ] as [string, string][])
                    : []),
                  ...(katanaLv >= gale.level
                    ? ([
                        [
                          lbl("wind", "引风斩"),
                          `每 ${gale.every} 刀 · ${Math.round(gale.ratio * 100)}% 伤害 · ${Math.round((gale.spread * 180) / Math.PI)}° / ${gale.radius}px`,
                        ],
                        [
                          lbl("shield", "引风护体"),
                          this.core.katanaWindShield > 0
                            ? `吸收 ${this.core.katanaWindShield.toFixed(1)} 伤害 · 剩 ${this.core.katanaWindShieldT.toFixed(1)}s`
                            : `每牵引 1 敌 ${(gale.shieldPerTarget * 100).toFixed(1)}% 生命；上限 ${Math.round(gale.shieldMaxTargets * gale.shieldPerTarget * 100)}% / ${gale.shieldDuration.toFixed(0)}s`,
                        ],
                      ] as [string, string][])
                    : []),
                  ...(katanaLv >= WARRIOR_BALANCE.flow.level
                    ? ([
                        [
                          lbl("wind", "流·续"),
                          `每层势 +${(WARRIOR_BALANCE.flow.atkSpeedPerStack * 100).toFixed(1)}% 攻速 · 当前 +${(flowSpeedBonus * 100).toFixed(1)}%`,
                        ],
                      ] as [string, string][])
                    : []),
                  ...(katanaLv >= WARRIOR_BALANCE.katanaChain.level
                    ? ([
                        [
                          lbl("repeat", "连斩"),
                          `普攻命中 ${Math.round(WARRIOR_BALANCE.katanaChain.chance * 100)}% 重置间隔 · 最多连 ${WARRIOR_BALANCE.katanaChain.maxChain} 次 · 无回血`,
                        ],
                      ] as [string, string][])
                    : []),
                  ...(katanaLv >= WARRIOR_BALANCE.spin.level
                    ? ([
                        [
                          lbl("swirl", "回旋斩"),
                          this.core.katanaSpinCd > 0
                            ? `冷却 ${this.core.katanaSpinCd.toFixed(1)}s · 被 ${WARRIOR_BALANCE.spin.surroundCount} 敌近身包围时自动`
                            : `就绪 · 被 ${WARRIOR_BALANCE.spin.surroundCount} 敌近身包围时自动 · ${Math.round(WARRIOR_BALANCE.spin.ratio * 100)}% 伤害`,
                        ],
                      ] as [string, string][])
                    : []),
                  ...(katanaLv >= WARRIOR_BALANCE.bladeEdge.level
                    ? ([
                        [
                          lbl("sword", "刃锋"),
                          `普攻/回旋斩最外侧 ${Math.round((1 - WARRIOR_BALANCE.bladeEdge.innerRatio) * 100)}% 命中伤害 +${Math.round((WARRIOR_BALANCE.bladeEdge.outerMul - 1) * 100)}%`,
                        ],
                      ] as [string, string][])
                    : []),
                  ...(katanaLv >= extreme.level ? [[lbl("sword", "流·极"),
                    `${iai.overflowCap} 层居合 ${Math.round(iaiDamageRatio(iai.overflowCap, true) * 100)}% · 首段命中回血 ${extreme.healRatio * 100}%`]] : []),
                  ...(katanaLv >= mirror.level ? [[lbl("wave", "明镜止水"),
                    this.core.mirrorActive ? "无敌 · 不可锁定" : this.core.katanaMirrorUsed ? "本波已用" :
                      `低于 ${mirror.threshold * 100}% 生命 · 满势无敌 ${mirror.duration}s`]] : []),
                  ...(katanaLv >= clarity.level ? [[lbl("sword", "刀心通明"),
                    this.core.katanaClarityT > 0
                      ? `剩 ${this.core.katanaClarityT.toFixed(1)}s · 积势 ×${clarity.gainMul} · 攻速 +${Math.round((clarity.attackSpeedMul - 1) * 100)}%`
                      : `居合命中 ${this.core.katanaClarityCount}/${clarity.hits} · 持续 ${clarity.duration}s`]] : []),
                ] as [string, string | number][])
              : []
          : isLaser
            ? ([
                [
                  lbl("laser", "单束每秒伤害"),
                  laserCycleDps(this.core).toFixed(1),
                ],
              ] as [string, string | number][])
            : isMissile
              ? ([
                  [lbl("missile", "主弹基准伤害"), missileDamage(this.core).toFixed(1)],
                  [lbl("clock", "常规装填"), missileReload(this.core).toFixed(2) + "s"],
                ] as [string, string | number][])
              : charged ? ([
                  [lbl("bow", "普通弹基准"), charged.normal.toFixed(1)],
                  [lbl("sparkle", "强化弹基准"), charged.special.toFixed(1)],
                ] as [string, string | number][]) : []),
      isMage
        ? [
            lbl("lightning", "施法速度"),
            (() => {
              const windup = mageWindup(this.core);
              const interval = mageInterval(this.core);
              const rate = 1 / (windup + interval);
              return `${rate.toFixed(2)}/秒 · 周期 ${(1 / rate).toFixed(2)}s（准备${windup.toFixed(2)}/间隔${interval.toFixed(2)}）`;
            })(),
          ]
        : isLaser
          ? [
              lbl("lightning", "光束输出"),
              "×" + (laserOutputRate(p) / statBase("shooter").fireRate).toFixed(2),
            ]
          : isMissile
            ? [
                lbl("lightning", "装填速率"),
                "×" + (laserOutputRate(p) / statBase("shooter").fireRate).toFixed(2),
              ]
            : [
                lbl("lightning", isWarrior ? "常规挥砍" : "当前攻速"),
                (isWarrior ? warriorSwingRate(this.core) : chargedFireRate(this.core)).toFixed(2) +
                    pickText("/秒", "/s"),
              ],
      [
        lbl("explosion", "暴击"),
        (
          Math.min(
            1,
            p.crit +
              (isWarrior && this.core.warriorLianShanT > 0
                ? WARRIOR_BALANCE.lianShan.critBonus
                : 0),
          ) * 100
        ).toFixed(0) +
          "%" +
          (isWarrior && this.core.warriorLianShanT > 0
            ? `（锐势+${(WARRIOR_BALANCE.lianShan.critBonus * 100).toFixed(0)}% · 剩${this.core.warriorLianShanT.toFixed(1)}s）`
            : ""),
      ],
      [
        lbl("explosion", "暴击伤害"),
        (
          (critMultiplier(p) +
            (isWarrior && this.core.warriorLianShanT > 0
              ? WARRIOR_BALANCE.lianShan.critBonus
              : 0)) *
          100
        ).toFixed(0) +
          "%" +
          (isWarrior && this.core.warriorLianShanT > 0
            ? `（锐势+${(WARRIOR_BALANCE.lianShan.critBonus * 100).toFixed(0)}%）`
            : ""),
      ],
      ...(isMage
        ? []
        : isWarrior
          ? iaiCap > 0 && bladeLevel >= flurry.level
            ? ([
                [lbl("sword", "乱刃"), `每 ${flurry.every} 刀追加 ${flurry.count} 刺 · 每刺 ${flurry.ratio * 100}%`],
                ...(bladeLevel >= iai.overflowLevel
                  ? [[lbl("wave", "流·初"), `${iai.cap} 层后增伤 · ${iaiCap} 层 ${Math.round(iaiDamageRatio(iaiCap, katanaLv >= extreme.level) * 100)}%`]]
                  : []),
              ] as [string, string | number][])
            : []
          : isLaser
            ? ([[lbl("laser", "每次贯穿"), `${pickText("保留 ", "Retain ")}${pct(laserPierceRetention(
                equippedLaserUpgrades(this.core).includes("pierce"), !!p.upCounts["偏振穿透"],
              ))}${pickText(" 伤害", " damage")}`]] as [
                string,
                string | number,
              ][])
            : charged
              ? ([
                  [lbl("trident", "普通弹穿透"), pickText(`${charged.normalPierce} 次`, `${charged.normalPierce}`)],
                  [lbl("trident", "强化弹穿透"), pickText(`${charged.specialPierce} 次`, `${charged.specialPierce}`)],
                ] as [string, string | number][])
              : []),
      ...(isMage || p.globalDamageBonus
        ? ([
            [
              lbl("starburst", "全局增伤"),
              p.globalDamageBonus ? "+" + pct(p.globalDamageBonus) : "—",
            ],
          ] as [string, string | number][])
        : []),
      ...(isMage
        ? ([
            [lbl("thermometer", "火焰增伤"), typeBonus.fire ? "+" + pct(typeBonus.fire) : "—"],
            [
              lbl("storm", "雷电增伤"),
              typeBonus.lightning ? "+" + pct(typeBonus.lightning) : "—",
            ],
            [lbl("frost", "冰霜增伤"), typeBonus.frost ? "+" + pct(typeBonus.frost) : "—"],
          ] as [string, string | number][])
        : []),
    ];

    const knockRows: [string, string | number][] = [];
    if (isMage) {
      knockRows.push([lbl("orb", "法阵"), knockLevel(KNOCK.mage.cast)]);
    } else if (isWarrior) {
      const style = WARRIOR_BALANCE.styles[this.core.warriorStyle];
      knockRows.push([lbl("sword", "挥砍"), knockLevel(style.knock)]);
      if (this.core.warriorStyle === "greatsword")
        knockRows.push([
          lbl("axe", "重斩"),
          knockLevel(style.knock * WARRIOR_BALANCE.heavyKnockMul),
        ]);
      if ((p.upCounts["破围"] || 0) > 0)
        knockRows.push([
          lbl("axe", "破围挥砍（3敌+）"),
          knockLevel(style.knock * WARRIOR_BALANCE.breakoutKnockMul),
        ]);
      if (p.upCounts["裂地"])
        knockRows.push([lbl("dagger", "裂地"), knockLevel(KNOCK.warrior.fissure)]);
      else if (p.upCounts["剑气"])
        knockRows.push([lbl("dagger", "剑气"), knockLevel(KNOCK.warrior.qi)]);
      if (leapOwned)
        knockRows.push([lbl("leap", triOwned ? "第三段跃击" : "跃击"), knockLevel(KNOCK.warrior.leap * (triOwned ? WARRIOR_BALANCE.triDash.leapKnockMul : 1))]);
    } else if (isLaser) {
      knockRows.push([
        lbl("laser", "激光"),
        p.upCounts["光压退敌"] ? pickText("弱（每0.4秒）", "Low (0.4s)") : pickText("无", "None"),
      ]);
      if (p.upCounts["紧急散射"])
        knockRows.push([lbl("laser", "紧急散射"), knockLevel(LASER.escapeKnock)]);
    } else if (isMissile) {
      knockRows.push([lbl("missile", "主导弹"), knockLevel(MISSILE.mainKnock)]);
      if (p.upCounts["蜂巢弹舱"])
        knockRows.push([lbl("satellite", "微型弹"), knockLevel(MISSILE.microKnock)]);
      if (p.upCounts["近炸保险"])
        knockRows.push([lbl("laser", "近炸保险"), knockLevel(MISSILE.escapeKnock)]);
    } else {
      knockRows.push([lbl("bow", "普通弹"), knockLevel(KNOCK.shooter.bolt)]);
      knockRows.push([lbl("sparkle", pickText("强化弹", "Charged Shot")), knockLevel(KNOCK.shooter.charged)]);
      if (this.core.specialUpgrades.includes("missile"))
        knockRows.push([lbl("missile", pickText("导弹", "Missile")), knockLevel(KNOCK.shooter.missile)]);
      if (this.core.specialUpgrades.includes("laser"))
        knockRows.push([lbl("laser", "激光"), knockLevel(KNOCK.shooter.laser)]);
    }
    if (p.shield > 0) knockRows.push([lbl("shield", "护盾反震"), knockLevel(KNOCK.shock)]);
    if (p.upCounts["荆棘重铠"]) knockRows.push([lbl("cactus", "荆棘反伤"), knockLevel(KNOCK.thorns)]);

    const direct = activePlayerMitigation(this.core, "hit");
    const continuous = activePlayerMitigation(this.core, "dot");
    const survivalRows: [string, string | number][] = [
      [lbl("heart", "生命"), fmtHp(p.hp, p.maxhp)],
      [
        lbl("armor", "护甲"),
        p.defense ? pickText(`${Number(p.defense.toFixed(1))}（物理/能量/引力减伤 ${physMitPct(p.defense)}%）`, `${Number(p.defense.toFixed(1))} (${physMitPct(p.defense)}% physical/energy/gravity DR)`) : "—",
      ],
      ...(isMage || RESISTANCE_TYPES.some((type) => (resist[type] ?? 0) !== 0)
        ? RESISTANCE_TYPES.map((type): [string, string | number] => {
            const icon: IconId =
              type === "fire"
                ? "volcano"
                : type === "frost"
                  ? "frost"
                  : type === "lightning"
                    ? "storm"
                    : "shield";
            const value = resist[type] ?? 0;
            return [
              lbl(icon, `${DAMAGE_TYPES[type].label}抗性`),
              value ? pct(playerResistance(value)) : "—",
            ];
          })
        : []),
      [lbl("swirl", "闪避"), p.dodge ? (p.dodge * 100).toFixed(1) + "%" : "—"],
    ];
    if (direct > 0 || continuous > 0)
      survivalRows.push([lbl("shield", "当前普通减伤"), direct === continuous
        ? difficultyPercent(direct)
        : pickText(`直接 ${difficultyPercent(direct)} / 持续 ${difficultyPercent(continuous)}`, `Direct ${difficultyPercent(direct)} / DoT ${difficultyPercent(continuous)}`)]);
    if (this.core.dodgeProcT > 0 && p.upCounts["赌命"])
      survivalRows.push([lbl("heart", "赌命 · 额外承伤"), "+" + pct(CONDITIONAL_DAMAGE.gambleIncoming - 1)]);

    const healing = currentHealingEfficiency(this.core);
    const sustainRows: [string, string | number][] = [
      [lbl("fang", "吸血"), p.lifesteal ? Number((p.lifesteal * 100).toFixed(2)) + "%" : "—"],
      [lbl("sparkle", "生命回复"), p.regen ? pickText("战斗中 ", "In combat ") + (p.regen * healing).toFixed(2) + pickText("/秒", "/s") : "—"],
    ];
    if (p.lifesteal > 0) sustainRows.push([lbl("blood", "近 1 秒吸血上限"),
      `${hitAmountText(lifestealLimit(this.core, p.maxhp, p.lifesteal, healing))} HP`]);
    if (healing < 1 || wave.preview) {
      sustainRows.push([lbl("tornado", "本波治疗和吸血效率"), difficultyPercent(healing)]);
    }

    const utilityRows: [string, string | number][] = [
      [lbl("boot", "移动速度"), Math.round(playerMoveSpeed(this.core))],
      [
        isMage ? lbl("target", "施法距离") : isWarrior ? lbl("target", "近战范围") : lbl("target", "射程"),
        isKatanaRun(this.core) ? `${Number(p.attackRange.toFixed(2))} / ${ATTRIBUTE_CAPS.katanaRange}` : Math.round(
          isLaser
            ? laserRange(this.core)
            : isMissile
              ? missileRange(this.core)
              : p.attackRange,
        ),
      ],
      ...(isMage
        ? ([[lbl("globe", "法阵范围"), "×" + p.area.toFixed(2)]] as [
            string,
            string | number,
          ][])
        : isLaser
          ? ([
              [lbl("globe", "光束宽度"), laserWidth(this.core).toFixed(1) + " px"],
              [
                lbl("battery", "回充效率"),
                "+" + ((p.laserRechargeEfficiency ?? 0) * 100).toFixed(1) + "%",
              ],
            ] as [string, string | number][])
          : isMissile
            ? ([
                [lbl("explosion", "主弹爆炸半径"), missileRadius(this.core).toFixed(1) + " px"],
              ] as [string, string | number][])
            : []),
    ];

    const infoRows: [string, string | number][] = [
      [lbl("chart", "人物等级"), p.lvl],
      ...growthRows(this.core).map<[string, string]>(([name, value, icon]) => [lbl(icon, name), value]),
      [
        lbl("sprout", "等级成长/级"),
        growthSummary(this.core.prof, 1, this.core.mageWeapon, this.core.warriorStyle),
      ],
      [
        lbl("leaf", "等级成长累计"),
        levelGrowthSteps(p.lvl) > 0
          ? growthSummary(
              this.core.prof,
              levelGrowthSteps(p.lvl),
              this.core.mageWeapon,
              this.core.warriorStyle,
            )
          : "—",
      ],
      [lbl("wave", wave.preview ? "下一波" : "当前波次"), wave.waveText],
      [lbl("shield", "难度阶层"), wave.tier],
      [lbl("tornado", wave.preview ? "下波规则" : "本波规则"), wave.rules],
    ];

    const isDimRow = (rawLabel: string, v: string | number): boolean => {
      const s = compactSep(v);
      if (s === "—" || s === "未学习" || s === "未解锁") return true;
      return rawLabel.includes(" data-zero") && /^0(?:\.0+)?(?:%|\/s|\/秒)?$/.test(s);
    };

    const renderRows = (
      items: [string, string | number][],
      isWide: (label: string) => boolean = () => false,
    ) =>
      items
        .map(([k, v]) => {
          const isDim = isDimRow(k, v);
          const formatted = compactSep(typeof v === "string" && ["弱", "中", "强"].includes(v) ? statText(v) : v);
          const wide = isWide(k) || formatted.length >= 10;
          return `<div class="row${isDim ? " dim" : ""}${wide ? " wide" : ""}"><span class="k">${k.startsWith("<") ? k : esc(statText(k))}</span><span class="v${isDim ? " dim" : ""}">${esc(formatted)}</span></div>`;
        })
        .join("");

    const outputEl = document.getElementById("stat-combat");
    const knockEl = document.getElementById("stat-knockback");
    const survivalEl = document.getElementById("stat-defense");
    const sustainEl = document.getElementById("stat-sustain");
    const utilityEl = document.getElementById("stat-utility");
    const infoEl = document.getElementById("stat-info");
    if (outputEl) outputEl.innerHTML = renderRows(outputRows);
    if (knockEl) knockEl.innerHTML = renderRows(knockRows);
    if (survivalEl) survivalEl.innerHTML = renderRows(survivalRows);
    if (sustainEl) sustainEl.innerHTML = renderRows(sustainRows);
    if (utilityEl) utilityEl.innerHTML = renderRows(utilityRows);
    if (infoEl) infoEl.innerHTML = renderRows(infoRows);

    const specialTitle = document.getElementById("stat-special-title");
    const specialEl = document.getElementById("stat-special");
    const specialUpgradesTitle = document.getElementById(
      "stat-special-upgrades-title",
    );
    const specialUpgradesEl = document.getElementById("stat-special-upgrades");
    const specialUpgradesList = document.getElementById(
      "stat-special-upgrades-list",
    );
    const isShooter = this.core.prof === "shooter";
    const weaponEl = document.getElementById("stat-weapon");
    const rulesEl = document.getElementById("stat-special-rules");
    const rulesList = document.getElementById("stat-special-rules-list");
    const progressEl = document.getElementById("stat-special-progress");
    const statusEl = document.getElementById("stat-special-status");
    const statusList = document.getElementById("stat-special-status-list");
    const statusTitle = document.getElementById("stat-special-status-title");

    if (statusEl) statusEl.hidden = true;
    if (statusList) {
      statusList.innerHTML = "";
      statusList.classList.remove("mage-status");
    }
    if (statusTitle) statusTitle.textContent = pickText("专属机制", "Mechanics");
    if (weaponEl) weaponEl.hidden = !isShooter && !isMage;
    if (rulesEl) rulesEl.hidden = !isShooter && !isMage;
    if (rulesList) rulesList.innerHTML = "";

    // Compact style summary card for Warrior so right-top matches Shooter/Mage structure.
    if (this.warriorStyleCard) {
      if (isWarrior) {
        const isGreatsword = this.core.warriorStyle === "greatsword";
        const count = this.core.warriorSwingCount;
        const heavyEvery = WARRIOR_BALANCE.heavyEvery;
        const chain = this.core.warriorHeavyReadyT <= 0 ? ""
          : count === heavyEvery - 1 ? " · 连闪后可再重斩" : " · 连闪重斩不计数";
        this.warriorStyleCard.hidden = false;
        this.warriorStyleCard.innerHTML = isGreatsword
          ? `<div class="weapon-card-head"><h3 class="stats-group-title">${renderIcon("dagger", "1.05em")} <span>大剑</span></h3><span class="hero-pill is-lv">${esc(greatswordHeavyHint(this.core))}</span></div>` +
            `<div class="stat-group-grid weapon-stats">${renderRows([
              [lbl("axe", "挥砍计数"), `${count}/${heavyEvery} 刀${chain}`],
              greatswordMovement(this.core),
            ], () => true)}</div>`
          : `<div class="weapon-card-head"><h3 class="stats-group-title">${renderIcon("sword", "1.05em")} <span>太刀流核心</span></h3><span class="hero-pill is-lv">快攻连击</span></div>` +
            `<div class="stat-group-grid weapon-stats">` +
            `<div class="row"><span class="k">${lbl("sword", "挥砍伤害")}</span><span class="v">${warriorSwingDamage(this.core).toFixed(1)}</span></div>` +
            `<div class="row"><span class="k">${lbl("axe", "护甲穿透")}</span><span class="v">${pct(WARRIOR_BALANCE.armorPen)}</span></div>` +
            `</div>`;
      } else {
        this.warriorStyleCard.hidden = true;
      }
    }

    if (progressEl) {
      progressEl.innerHTML = "";
      progressEl.hidden = true;
    }

    if (specialTitle) {
      specialTitle.style.display = isShooter || isMage ? "" : "none";
      specialTitle.textContent = isMage
        ? "元素使"
        : isLaser
          ? pickText(`激光 · ${laserBeamCount(this.core)} 束`, `Laser · ×${laserBeamCount(this.core)}`)
          : isMissile
            ? pickText("导弹", "Missile")
            : pickText("强化弹", "Charged Shot");
    }
    if (specialUpgradesEl)
      specialUpgradesEl.style.display = isShooter || isMage ? "" : "none";
    if (specialEl) {
      specialEl.style.display = isShooter || isMage ? "" : "none";
      if (isShooter && isLaser) {
        const { rows, rules, state } = laserReadout(this.core, healing);
        if (specialTitle) {
          const pill = document.createElement("span");
          pill.className = "hero-pill is-wave";
          pill.textContent = state;
          specialTitle.append(pill);
        }
        specialEl.innerHTML = renderRows(rows);
        if (rulesList) rulesList.innerHTML = renderRows(rules);
        const upgrades = LASER_UPGRADES.filter((u) =>
          this.core.laserUpgrades.includes(u.id),
        );
        const equipped = equippedLaserUpgrades(this.core);
        if (specialUpgradesTitle)
          specialUpgradesTitle.textContent =
            pickText(`当前升级 (${upgrades.length}/${LASER_UPGRADES.length})`, `Upgrades (${upgrades.length}/${LASER_UPGRADES.length})`);
        if (specialUpgradesList)
          specialUpgradesList.innerHTML = upgrades.length
            ? upgrades
                .map(
                  (u) =>
                    `<div class="special-upgrade"><span class="su-name">${esc(laserUpgradeName(u))}${u.id === "cooling" || equipped.includes(u.id) ? "" : pickText(" · 下轮生效", " · Next cycle")}</span><span class="su-desc">${esc(compactSep(laserUpgradeDesc(u)))}</span></div>`,
                )
                .join("")
            : `<div class="special-upgrade-empty">${pickText("Lv.4 起每级一项，最迟 Lv.9 获得快速回充，Lv.10 获得三联激光", "One per level from Lv.4. Fast Recharge by Lv.9, Triple Laser at Lv.10.")}</div>`;
      } else if (isShooter && isMissile) {
        const m = this.core.missile;
        const twin = m.upgrades.includes("twin");
        const untilBoost = MISSILE.cycle - (m.rounds % MISSILE.cycle);
        const thirdEffects = [
          ...(m.upgrades.includes("pressure") ? [pickText("增压", "Pressure")] : []),
          ...(p.upCounts["蜂巢弹舱"] ? [pickText("蜂群", "Swarm")] : []),
          ...(p.upCounts["离子战斗部"] ? [pickText("电弧", "Arc")] : []),
          ...(this.core.talentRoute.legacyIon || p.upCounts["雷爆攻坚"] ? [pickText("雷爆", "Thunder")] : []),
        ];
        const rows: [string, string][] = [
          [lbl("repeat", "已发射"), pickText(`${m.rounds} 轮`, `${m.rounds} volleys`)],
          [lbl("clock", "装填"), m.reload > 0 ? pickText(`还需 ${m.reload.toFixed(2)} 秒`, `${m.reload.toFixed(2)}s left`) : pickText("已就绪", "Ready")],
        ];
        if (thirdEffects.length) {
          const when = untilBoost === 1 ? pickText("下一轮", "Next volley") : pickText(`再发射 ${untilBoost} 轮`, `In ${untilBoost} volleys`);
          rows.push([lbl("lightning", when), thirdEffects.join(" · ")]);
        }
        rows.push(
          [lbl("missile", "每轮主弹"), twin ? pickText(`2 枚 × ${pct(MISSILE_DAMAGE.twin)}`, `2 × ${pct(MISSILE_DAMAGE.twin)}`) : pickText("1 枚", "1")],
          [lbl("sprout", "武器经验"), this.core.tutorialMode ? pickText("练习不计", "Practice") :
            m.level >= MISSILE_XP.length ? pickText("已满级", "MAX") : pickText("主弹伤敌每轮 +1", "+1 per damaging volley")],
        );
        if (m.lastVolley) {
          const active = m.flights.some(f => f.volley === m.lastVolley && f.source === "main") ||
            m.pending.some(q => q.volley === m.lastVolley && q.source === "main");
          rows.push([lbl("target", "最近一轮主弹"),
            m.lastVolley.xpGiven ? pickText("已造成伤害", "Hit") : active ? pickText("尚未命中", "In flight") : pickText("未造成伤害", "No damage")]);
        }
        specialEl.innerHTML = renderRows(rows);
        const statusRows: [string, string | number][] = [];
        const beaconActive =
          !!m.beacon && !m.beacon.dead && missileMarkActive(m.beaconUntil, this.core.time);
        const beaconRemaining = beaconActive ? m.beaconUntil - this.core.time : 0;
        if (p.upCounts["猎杀信标"])
          statusRows.push(
            [lbl("target", "猎杀信标"), beaconActive ? pickText("已锁定", "Locked") : pickText("无目标", "No target")],
            [
              lbl("hourglass", "信标剩余"),
              beaconActive && beaconRemaining < 0.1 - 1e-9 ? "＜0.1s" : beaconRemaining.toFixed(1) + "s",
            ],
          );
        if (p.upCounts["弱点破译"])
          statusRows.push([
            lbl("search", "破译进度"),
            `${beaconActive ? m.decode : 0}/${MISSILE.decodeThreshold}`,
          ]);
        if (p.upCounts["蜂群回收"])
          statusRows.push(
            [lbl("recycle", "回收库存"), `${m.ammo}/${MISSILE.ammoCap}`],
            [lbl("missile", "已安排补射"), m.reservedAmmo + pickText(" 枚", "")],
          );
        if (p.upCounts["过载共振"]) {
          const charges = [...m.charges].filter(
            ([enemy, charge]) => !enemy.dead && missileMarkActive(charge.until, this.core.time),
          );
          statusRows.push(
            [lbl("lightning", "带电目标"), charges.length + pickText(" 个", "")],
            [
              lbl("gem", "最高电荷"),
              `${Math.max(0, ...charges.map(([, charge]) => charge.count))}/${MISSILE.chargeThreshold}`,
            ],
          );
        }
        if (p.upCounts["应急装甲"]) {
          const armorActive = m.reload > 0 && this.core.time < m.armorUntil;
          statusRows.push(
            [lbl("shieldBadge", "应急装甲"), armorActive ? pickText("生效中", "Active") : pickText("未生效", "Inactive")],
            [
              lbl("hourglass", "装甲剩余"),
              (armorActive ? m.armorUntil - this.core.time : 0).toFixed(2) + "s",
            ],
          );
        }
        if (statusEl) statusEl.hidden = statusRows.length === 0;
        if (statusList) statusList.innerHTML = renderRows(statusRows);
        if (rulesList)
          rulesList.innerHTML = renderRows([
            ["武器经验", pickText("主弹爆炸让敌人损失生命，每轮最多 +1。双联打中多个目标也只算一轮。小弹、追击弹、电弧和余烬不计。", "Gain 1 XP per volley when a main blast removes HP, even with twin hits or multiple targets. Minis, follow-ups, arcs and embers give none.")],
            ["武器升级", pickText("新局从 4 级起每级一项。自动装填机最晚 9 级获得，10 级固定获得双联挂架。旧局缺件按双联、装填机的顺序逐级补齐。", "One per level from Lv.4. Autoloader by Lv.9, Twin Rack at Lv.10. Legacy runs catch up one per level, Twin Rack first.")],
            ...(this.core.talentRoute.legacyIon
              ? [["旧局离子", pickText("保留每三轮主爆全额转雷，可学过载共振，不再提供雷爆攻坚。", "Every third main blast converts fully to lightning. Overload Resonance remains available. Thunder Breach is excluded.")]] as [string, string][]
              : []),
            ...(p.upCounts["持续追击"]
              ? [["持续追击", pickText("锁定原信标后，途中被拦不抢破译机会。原标仍有效且本轮直击它，才会推进。成功破译后目标仍可受击，才向它补射。", "Interception does not steal a scan. Only a direct hit on the valid original beacon advances it. Follow up after a scan only if the target can still take hits.")]] as [string, string][]
              : []),
            ["强化轮", thirdEffects.length
              ? pickText(`每 ${MISSILE.cycle} 轮触发一次${thirdEffects.join("、")}。换波接着计数，未命中也算一轮。`, `Every ${MISSILE.cycle} volleys: ${thirdEffects.join(", ")}. Misses count. Progress carries across waves.`)
              : pickText(`学会蜂巢弹舱、离子战斗部或重型增压弹后，每 ${MISSILE.cycle} 轮触发一次。换波接着计数。`, `Hive Pod, Ion Warhead or Heavy Payload triggers every ${MISSILE.cycle} volleys. Progress carries across waves.`)],
            ["主弹基准", pickText("按单枚主弹直击计算，不含双联、增压、暴击、信标和敌方防御。爆炸波及的敌人离爆心越远，伤害越低。", "One direct hit before twin, pressure, crits, beacon and defenses. Splash falls off with distance.")],
            ["装填", m.reload > 0
              ? pickText(`本轮发射时需 ${m.reloadTotal.toFixed(2)} 秒。${p.upCounts["惯性装填"] ? m.dashUsed ? "本轮冲刺加速已用。" : "本轮可冲刺一次缩短剩余时间。" : ""}`, `Reload at launch: ${m.reloadTotal.toFixed(2)}s.${p.upCounts["惯性装填"] ? m.dashUsed ? " Dash boost used." : " Dash once to shorten it." : ""}`)
              : pickText("有目标才发射。常规装填按当前属性计算，每轮发射时确定。", "Requires a target. Reload uses current stats at launch.")],
            ["暴击与命中", pickText("同一轮的主弹一起暴击或都不暴击。通用命中特效只在首次直击时触发。", "Main missiles share one crit roll per volley. Only the first direct hit triggers common on-hit effects.")],
            ["吸血", lifestealRule("主弹爆炸（含溅射）", MISSILE_DAMAGE.lifesteal, lifestealLimit(this.core, 1, p.lifesteal, 1), healing, "近 1 秒") +
              pickText("使用齐射时的吸血率，双联和后续齐射共享上限。", "Uses Life Steal at launch. Twins and later volleys share the cap.")],
            ...(p.upCounts["蜂群回收"]
              ? [["回收库存", pickText("已安排补射的弹药仍在库存里。找到目标并发射时才扣除，回收弹击杀不返还。", "Queued ammo stays in stock until fired at a target. Salvaged kills grant no refunds.")]] as [string, string][]
              : []),
          ]);
        const upgrades = MISSILE_UPGRADES.filter((u) =>
          m.upgrades.includes(u.id),
        );
        if (specialUpgradesTitle)
          specialUpgradesTitle.textContent =
            pickText(`当前升级 (${upgrades.length}/${MISSILE_UPGRADES.length})`, `Upgrades (${upgrades.length}/${MISSILE_UPGRADES.length})`);
        if (specialUpgradesList)
          specialUpgradesList.innerHTML = upgrades.length
            ? upgrades
                .map(
                  (u) =>
                    `<div class="special-upgrade"><span class="su-name">${esc(missileUpgradeName(u))}</span><span class="su-desc">${esc(compactSep(missileUpgradeDesc(u)))}</span></div>`,
                )
                .join("")
            : `<div class="special-upgrade-empty">${pickText("Lv.4 起，每级获得一条武器升级", "One upgrade per level from Lv.4.")}</div>`;
      } else if (isMage) {
        const el = mageCurrentElement(this.core);
        const elementName = el ? MAGE_ELEMENTS[el].name : "—";
        const beatKind = mageBeatKind(this.core);
        const beatMul = mageBeatDamageMul(beatKind);
        const grandmaster = mageIsGrandmaster(this.core);
        const base = mageElementDamageBase(p.damage);
        const mainName = this.core.mageMainElement
          ? MAGE_ELEMENTS[this.core.mageMainElement].name
          : "—";
        const subNames = this.core.mageSubOrder
          .map((e) => MAGE_ELEMENTS[e].name)
          .join("→");
        const elements = this.core.mageElements;
        const casts = this.core.mageCastsInPhase;
        const next = elements.length > 1 ? elements[(this.core.mageWheelIndex + 1) % elements.length] : null;
        const wheel = grandmaster
          ? `${subNames}→${mainName}→强化${mainName}`
          : next
            ? `${elementOrderLabel(elements)} · 再施法 ${MAGE_CASTS_PER_ELEMENT - casts} 次换${MAGE_ELEMENTS[next].name}`
            : el ? `本轮已施法 ${casts}/${MAGE_CASTS_PER_ELEMENT} 次` : "开局选择第一元素";
        const wheelLabel = lbl("compass", grandmaster ? "施法顺序" : "元素轮换");
        const grandmasterLabel = lbl("crown", "元素大法师");
        const strongFormLabel = lbl("fire", "主元素强化");
        const beatLabel = lbl("music", "本次施法");
        const reactionLabel = lbl("yinYang", "元素反应");
        const reactionNames = grandmaster
          ? `六种全开 · 专精 ${this.core.mageReactionIds.map((id) => MAGE_REACTIONS[id].name).join("、") || "—"}`
          : this.core.mageReactionIds.length
            ? this.core.mageReactionIds.map(mageReactionLabel).join("、")
            : this.core.mageElementPickPending === "second"
              ? "选定第二元素后学会首个反应"
              : "法杖 Lv.4 选择第二元素时学会";
        specialEl.innerHTML = renderRows(
          [
            [lbl("orb", "当前元素"), elementName],
            ...(grandmaster
              ? ([
                  [grandmasterLabel, `主${mainName} · 副${subNames}`],
                  [
                    strongFormLabel,
                    this.core.mageMainElement
                      ? ELEMENTAL_MAGE.grandmaster.forms[
                          this.core.mageMainElement
                        ].name
                      : "—",
                  ],
                  [
                    beatLabel,
                    `第 ${casts + 1} 次 · ${mageBeatLabel(this.core)} ×${beatMul.toFixed(2)}`,
                  ],
                ] as [string, string][])
              : []),
            [wheelLabel, wheel],
            [lbl("meteor", "法阵基础伤害"), el ? bodyDamage.toFixed(1) : "—"],
            [lbl("starburst", "元素基准"), base.toFixed(1)],
            [lbl("globe", "法阵半径"), mageCircleRadius(this.core).toFixed(0) + " px"],
            [reactionLabel, reactionNames],
          ],
          (label) =>
            label === wheelLabel ||
            label === reactionLabel ||
            label === grandmasterLabel ||
            label === strongFormLabel ||
            label === beatLabel,
        );
        const prismTier = magePrismTier(this.core);
        const prism = this.core.magePrism;
        const prismLabel =
          prismTier === 2 ? "史诗" : prismTier === 1 ? "基础" : "未领悟";
        const splitTier = this.core.mageUpgrades.includes("splitShadowPlus")
          ? 2
          : this.core.mageUpgrades.includes("splitShadow")
            ? 1
            : 0;
        const statusRows: [string, string | number][] = [
          [
            lbl("orb", "棱镜"),
            prismTier > 0
              ? `${prismLabel}${prism ? ` · ${prism.t.toFixed(1)} 秒 · 剩 ${prism.charges} 次` : " · 待生成"}`
              : "法杖 Lv.3 解锁",
          ],
          [
            lbl("puzzle", "棱镜落点"),
            this.core.mageSuit === "A"
              ? "A 套装 · 最多分两处"
              : this.core.mageSuit === "B"
                ? "B 套装 · 集中在主法阵"
                : prismTier > 0 ? "暂时集中在主法阵" : "随第二元素确定",
          ],
          [
            lbl("users", "分影"),
            splitTier === 2
              ? "双影协奏 · 第 2、4 次施法"
              : splitTier === 1
                ? "分影 · 第 2 次施法"
                : "法杖 Lv.10 解锁",
          ],
          [lbl("clock", "每次施法"), "同一敌人 · 本体和折射共 1 次反应"],
          ...((this.core.player.upCounts["护咒壁"] || 0) > 0
            ? ([
                [
                  lbl("lightning", "护咒壁"),
                  `护盾${Math.round(mageWardShieldAmount(this.core))} · ${this.core.mageCharge}/${MAGE_BALANCE.chargeFull}`,
                ],
              ] as [string, string][])
            : []),
          ...((this.core.player.upCounts[MAGE_BUILD.pierce.name] || 0) > 0
            ? ([
                [
                  lbl("star", "破法"),
                  `${Math.round(MAGE_BUILD.pierce.resistancePen * 100)}% 元素抗性穿透`,
                ],
              ] as [string, string][])
            : []),
        ];
        if (statusEl) statusEl.hidden = false;
        if (statusTitle) statusTitle.textContent = "元素与反应";
        if (statusList) {
          statusList.classList.add("mage-status");
          statusList.innerHTML = renderRows(statusRows);
        }
        if (rulesList)
          rulesList.innerHTML = renderRows([
            [
              "法杖经验",
              "锁定目标并完成一次施法，法杖经验 +1。目标提前死亡仍计入。无目标、施法中断或在练习场时不计。",
            ],
            [
              "施法顺序",
              grandmaster
                ? "主元素固定，休整时可交换两个副元素的顺序。第 4 次施法额外释放主元素的强化招式。"
                : `按选择顺序循环，每完成 ${MAGE_CASTS_PER_ELEMENT} 次施法换一种元素。加入新元素时沿用本轮进度。`,
            ],
            ...(grandmaster
              ? ([
                  [
                    "强化招式",
                    "陨火在原地落下，至多等待 0.55 秒，赶上下一拍时先落地。落地冲击命中叠两层灼烧，火地取强。冰在三处引爆并留下减速场。雷同时打击多名敌人，施加雷印和麻痹。",
                  ],
                ] as [string, string][])
              : []),
            [
              "法杖成长",
              "Lv.1、4、7 选元素，Lv.2 加快施法并扩大法阵，Lv.3 解锁棱镜，Lv.6 强化棱镜。Lv.5、8、9 各强化一个反应。Lv.10 解锁分影，Lv.11 升为双影协奏。Lv.12 选择主元素。",
            ],
            [
              "怎样触发",
              grandmaster
                ? "命中同一敌人时优先触发有专精的反应。同等条件下，火先融化再考虑裂焰，冰先急淬再考虑霜缚，雷先超载再考虑超导。每次只选一种。"
                : "按已学反应的箭头顺序命中同一敌人。例如火→冰，先让敌人灼烧，再用冰击中即可急淬。无需叠满或冻结。",
            ],
            [
              "反应来源",
              MAGE_REACTION_SOURCES,
            ],
            [
              "反应之后",
              "反应会消耗前一种状态。冻结或霜牢自然结束时，凝冰仍可用于反应。",
            ],
            [
              "死亡传播",
              `敌人死亡时，将仍保留的最近附着传给 ${ELEMENTAL_MAGE.death.spreadRadius} px 内最多 ${ELEMENTAL_MAGE.death.spreadTargets} 个敌人。各传 1 层，不会直接触发反应。`,
            ],
            [
              "灼烧与火地",
              "灼烧每层 3.25 秒，最多 3 层，满层不刷新。每半秒按当前属性一起结算。火地沿用陨火出手时的属性，能和灼烧同时伤敌。",
            ],
            [
              "双元素增伤",
              "两个元素的增伤相加，同一条加成只算一次。反应只看触发元素的抗性。「轮转」和「满印成势」同时生效时共加 40%。",
            ],
            [
              "伤害计算",
              `法阵基础伤害为元素基准 ×${MAGE_BALANCE.directDamageMul} × 当前元素倍率` +
                (grandmaster ? ` × 本次施法倍率 ${beatMul.toFixed(2)}。反应也计入施法倍率，灼烧不计入。` : "。") +
                (p.upCounts["第四拍"] ? `「第四拍」让第 4 次法阵直接伤害另乘 ${MAGE_BALANCE.fourthBeatDirectMul}，不提高反应伤害。` : ""),
            ],
            ...(prismTier > 0
              ? ([
                  [
                    "棱镜",
                    `每 ${MAGE_CASTS_PER_ELEMENT} 次施法留下棱镜，持续 ${ELEMENTAL_MAGE.prism.life} 秒。${PRISM_TARGETS}折射沿用当前元素，不触发连锁、吸血或额外经验。`,
                  ],
                ] as [string, string][])
              : []),
            ...(this.core.mageUpgrades.includes("splitShadow")
              ? ([
                  [
                    "残影协助",
                    splitTier === 2
                      ? "第 2、4 拍双影协助，范围与本体相同，只施加状态和触发 80% 反应伤害。选主前跳过本拍元素按学习顺序出手。选主后从本拍元素沿 A 火→冰→雷→火或 B 火→雷→冰→火接力。"
                      : "每轮第 2 次施法召来双影。法阵半径为本体的 80%，反应伤害为正常的 60%。残影只施加状态和触发反应。",
                  ],
                ] as [string, string][])
              : []),
          ]);
        const elementHistory = this.core.mageElements.map((id, index) => {
          const def = MAGE_ELEMENTS[id];
          const level = this.core.mageElementPickLevels[index] ?? 0;
          return {
            name: `${renderTalentIcon(def.ico, "1.05em")} ${esc(`元素 · ${def.name}${level > 0 ? `（Lv.${level}）` : ""}`)}`,
            desc: def.desc,
          };
        });
        const reactionHistory = this.core.mageReactionIds.map((id, index) => {
          const def = MAGE_REACTIONS[id];
          const level = this.core.mageReactionUnlockLevels[index] ?? 0;
          return {
            name: `${renderIcon("yinYang", "1.05em")} ${esc(`${mageReactionLabel(id)}${level > 0 ? ` · Lv.${level}` : ""}`)}`,
            desc: def.desc,
          };
        });
        const upgrades = this.core.mageUpgrades.flatMap((id) => {
          const def = mageUpgradeInfo(id);
          if (!def) return [];
          const prismCurrent =
            (id === "prismRare" || id === "prismEpic") && this.core.mageSuit
              ? `；当前套装：${this.core.mageSuit === "A" ? "A · 最多两个落点" : "B · 集火主落点"}`
              : "";
          return [{ ...def, desc: def.desc + prismCurrent }];
        });
        const cardHtml = (u: { name: string; desc: string }, rawName = false) =>
          `<div class="special-upgrade"><span class="su-name">${rawName ? u.name : esc(u.name)}</span><span class="su-desc">${replaceEmojisWithIcons(compactSep(u.desc))}</span></div>`;
        if (specialUpgradesTitle)
          specialUpgradesTitle.textContent = `当前强化 (${upgrades.length}/${Math.max(MAGE_UPGRADE_SLOTS, upgrades.length)})`;
        if (specialUpgradesList) {
          const sections = [
            elementHistory.length
              ? `<div class="special-upgrade-sep">本局元素</div>${elementHistory.map((u) => cardHtml(u, true)).join("")}`
              : "",
            reactionHistory.length
              ? `<div class="special-upgrade-sep">已领悟反应</div>${reactionHistory.map((u) => cardHtml(u, true)).join("")}`
              : "",
            upgrades.length
              ? `<div class="special-upgrade-sep">法杖强化</div>${upgrades.map((u) => cardHtml(u)).join("")}`
              : '<div class="special-upgrade-empty">法杖 Lv.2 起自动领悟强化</div>',
          ];
          specialUpgradesList.innerHTML = sections.join("");
        }
      } else if (charged) {
        const level = this.core.specialLevel;
        const specialStats = getSpecialLevelStats(level);
        const upgrades = this.core.specialUpgrades.flatMap((id) => {
          const found = SPECIAL_UPGRADES.find((item) => item.id === id);
          return found ? [found] : [];
        });
        const untilSpecial = Math.max(1, SPECIAL_SHOT_EVERY - this.core.shotCounter);
        const rows: [string, string][] = [
          [lbl("repeat", "定期强化"), untilSpecial === 1 ? pickText("下次射击", "Next shot") : pickText(`再射 ${untilSpecial} 次`, `In ${untilSpecial} shots`)],
          [lbl("sprout", "武器经验"), this.core.tutorialMode ? pickText("练习不计", "Practice") :
            specialStats.xpToNext === null ? pickText("已满级", "MAX") : pickText("强化弹直击扣血 +1", "+1 per damaging charged hit")],
          [lbl("trident", "穿透后伤害"), pickText(`保留 ${pct(p.pierceFalloff)}`, `Retain ${pct(p.pierceFalloff)}`)],
          [lbl("bird", "强化弹飞行"), specialStats.infiniteFlight ? pickText("可飞出射程", "Beyond range") : pickText("限射程内", "Within range")],
        ];
        if (this.core.specialLoaded) rows.push([lbl("arrowUp", "已装填"), pickText("下次射击强化", "Next shot charged")]);
        if (this.core.dodgeProcT > 0)
          rows.push([lbl("lightning", "赌命"), pickText(`剩余 ${this.core.dodgeProcT.toFixed(1)} 秒 · 新射击全强化且必暴，受伤 +25%`, `${this.core.dodgeProcT.toFixed(1)}s · All new shots charged and guaranteed crits. Take +25% damage.`)]);
        if (this.core.specialUpgrades.includes("overload")) {
          const left = OVERLOAD_EVERY - (this.core.specialShotCount % OVERLOAD_EVERY);
          rows.push([lbl("starburst", `${pickText("过载", "Overload")} ×${OVERLOAD_DAMAGE_MUL}`), left === 1 ? "下次强化" : pickText(`再强化 ${left} 次`, `In ${left} charged shots`)]);
        }
        const effects = [
          this.core.dodgeNextCrit ? pickText("必暴，已有必暴则保留", "Guaranteed crit. Saved if already guaranteed.") : "",
          this.core.dodgeNextDmg > 1 ? pickText(`弹体和附真 +${pct(this.core.dodgeNextDmg - 1)}`, `Projectile & true damage +${pct(this.core.dodgeNextDmg - 1)}`) : "",
        ].filter(Boolean);
        if (effects.length) rows.push([lbl("lightning", "下次强化弹直击"), effects.join(" · ")]);
        specialEl.innerHTML = renderRows(rows);
        if (rulesList) {
          const rules: [string, string][] = [
            ["定期强化", pickText(`每射击 ${SPECIAL_SHOT_EVERY} 次，第 ${SPECIAL_SHOT_EVERY} 次发射强化弹。齐射和连发都只算一次。额外装填不重置计数，碰上定期强化也只触发一次。`, `Every ${SPECIAL_SHOT_EVERY} shots, the last is charged. Volley and burst each count once. Extra loads keep the counter and cannot double-trigger.`)],
            ["武器经验", pickText("每颗强化弹直击时，每让一个目标损失生命就得 1 点经验。穿透后还能再得。普通弹、轨迹和碎片不计。", "Gain 1 XP per target losing HP to a direct charged hit, including after piercing. Normal shots, trails and fragments give none.")],
            ["穿透与射程", pickText("穿透 1 次，可以再打一个目标。Lv.3 起强化弹可飞出射程，索敌距离不变。穿透和弹射用完后命中，或飞出地图，弹丸消失。", "Each pierce hits one extra target. From Lv.3, charged shots fly beyond targeting range. Shots expire off-map or on impact after all pierces and bounces.")],
            ["伤害基准", pickText("按单发计算，不含距离、齐射、连发、过载、命中特效和敌方防御。", "Per shot before distance, volley, burst, overload, on-hit effects and defenses.")],
            ["吸血", pickText(`本波普通弹按吸血属性的 ${difficultyPercent(healing)} 生效，强化弹直击和轨迹按 ${difficultyPercent(SPECIAL_LIFESTEAL_MUL * healing)} 生效。所有命中共享近 1 秒上限。`, `This wave, normal shots use ${difficultyPercent(healing)} of Life Steal. Charged hits and trails use ${difficultyPercent(SPECIAL_LIFESTEAL_MUL * healing)}. All hits share the 1s cap.`)],
          ];
          if (p.distanceDmg > 0) {
            const bullet = charged.enhanced ? pickText("强化弹和普通弹", "charged and normal shots") : pickText("强化弹", "Charged Shot");
            rules.push(["距离即收益", pickText(`开火时目标距离达到射程的 92%，${bullet}额外穿透 ${shooterDistanceBonus(1).pierce} 次。穿透次数栏不含这项加成。`, `At 92% range or farther when fired, ${bullet} gain ${shooterDistanceBonus(1).pierce} extra pierce. Excluded from base pierce.`)]);
          }
          if (p.upCounts["逆矢"]) rules.push(["逆矢", pickText("反击弹直击扣血也给经验，不推进定期强化或过载。", "Damaging counter hits earn XP without advancing periodic shots or overload.")]);
          rulesList.innerHTML = renderRows(rules);
        }
        if (specialUpgradesTitle)
          specialUpgradesTitle.textContent =
            pickText(`当前升级 (${upgrades.length}/${SPECIAL_UPGRADES.length})`, `Upgrades (${upgrades.length}/${SPECIAL_UPGRADES.length})`);
        if (specialUpgradesList)
          specialUpgradesList.innerHTML = upgrades.length
            ? upgrades
                .map(
                  (upgrade) =>
                    `<div class="special-upgrade"><span class="su-name">${esc(specialUpgradeName(upgrade))}</span><span class="su-desc">${esc(compactSep(specialUpgradeDesc(upgrade)))}</span></div>`,
                )
                .join("")
            : `<div class="special-upgrade-empty">${pickText("Lv.4 起，每级随机获得一项不重复的升级", "One random unique upgrade per level from Lv.4.")}</div>`;
      }
    }

    const tl = element("talent-list");
    const learned = UPGRADES.filter((talent) => p.upCounts[talent.n] > 0);
    const talentTitle = document.getElementById("stat-talents-title");
    if (talentTitle) talentTitle.textContent = pickText(`已学天赋 · ${learned.length} 项`, `Learned Talents · ${learned.length}`);
    // 同类天赋相邻。少量时直接显示名称，多时靠图标与详情识别，分类不单独占行。
    const categories = [...new Set(["攻击", "增幅", "技能", "防御", ...learned.map((u) => u.cat)])];
    learned.sort((a, b) =>
      categories.indexOf(a.cat) - categories.indexOf(b.cat) ||
      displayTalentTier(a, UPGRADES) - displayTalentTier(b, UPGRADES) ||
      p.upCounts[b.n] - p.upCounts[a.n],
    );
    tl.innerHTML = learned.length
      ? learned.map((u) => renderTalentBadge(u, p.upCounts[u.n])).join("")
      : `<div class="talent-empty">${pickText("暂未习得任何天赋", "No talents learned yet")}</div>`;

    this.renderHeroBanner(false, wave);
    this.syncDimBadges();
    this.bindTalentGrid();
    this.updateAllScrollHints();
  }

  private renderTalentDetail(name: string): void {
    const slot = this.detailSlotEl;
    if (!slot || slot.dataset.talent === name) return;
    slot.dataset.talent = name;

    const p = this.core.player;
    const u = UPGRADES.find((item) => item.n === name);
    if (!u) {
      slot.className = "talent-detail-slot";
      slot.innerHTML =
        `<div class="td-empty">${pickText("悬停、点击或键盘聚焦任意天赋徽章查看效果", "Hover, click or focus a badge to see its effects.")}</div>`;
      return;
    }
    const lv = p.upCounts[u.n] || 0;
    const desc = talentDetailText(u, this.core);
    const curDesc = isEn() ? desc : u.cur?.(p) ?? desc;
    const catColor = CAT_COLOR[u.cat] || "#57e6ff";
    const chain = talentChain(u, UPGRADES);
    const requirement = talentRequirementText(u);
    const displayTier = displayTalentTier(u, UPGRADES);
    const showLevel = u.max > 1;

    slot.scrollTop = 0;
    slot.className = `talent-detail-slot tt-t${displayTier}`;
    slot.innerHTML = `
      <div class="td-header">
        <span class="td-ico" aria-hidden="true">${renderTalentIcon(u.ico, "22px")}</span>
        <div class="td-title-wrap">
          <div class="td-name t${displayTier}">${esc(talentName(u.n))}</div>
          <div class="td-sub">
            <span class="td-cat" style="color:${catColor}">${esc(talentCategory(u.cat))}${chain ? ` · L${chain.current}/${chain.max}` : ""}</span>
            ${requirement ? `<span class="td-lvl">${esc(requirement)}</span>` : ""}
            ${showLevel ? `<span class="td-lvl">Lv.${lv}/${u.max}</span>` : ""}
          </div>
        </div>
      </div>
      <div class="td-desc">${explainableDescription(compactSep(desc))}</div>
      <div id="td-note" class="td-note" hidden></div>
      ${
        showLevel
          ? `<div class="td-box is-cur"><span class="td-box-k">${pickText("当前 Lv.", "Current Lv.")}${lv}</span><span class="td-box-v">${formatTalentDesc(compactSep(curDesc))}</span></div>`
          : ""
      }
      ${
        lv < u.max
          ? `<div class="td-box is-next"><span class="td-box-k">${pickText("下级", "Next")}</span><span class="td-box-v">${formatTalentDesc(compactSep(talentPreviewText(u, p)))}</span></div>`
          : ""
      }
    `;
    bindTalentTerms(slot);
  }

  private bindTalentGrid(): void {
    const tl = document.getElementById("talent-list");
    const slot = this.detailSlotEl;
    if (!tl || !slot) return;

    // 两条路径（领域与常规）均先重建标题文案，再在这里挂同款像素图标。
    element("stat-talents-title").insertAdjacentHTML("afterbegin", renderIcon("book", 16));
    const weaponTitle = document.getElementById("stat-special-title");
    weaponTitle?.insertAdjacentHTML("afterbegin", renderIcon(this.resolvePortrait().weaponIcon, 16));
    const badges = Array.from(tl.querySelectorAll<HTMLElement>("span[data-n]"));
    // 同名天赋在重新打开面板后等级和实际收益可能已经变化。
    delete slot.dataset.talent;
    tl.classList.toggle("is-packed", badges.length > 4);
    slot.hidden = badges.length === 0;
    element("stat-talents-help").hidden = badges.length === 0;
    const tagOf = (target: EventTarget | null) =>
      target instanceof Element
        ? target.closest<HTMLElement>("span[data-n]")
        : null;

    const setActiveBadge = (target: HTMLElement | null) => {
      for (const b of badges) {
        b.classList.remove("is-active", "active");
        b.setAttribute("aria-pressed", String(b.dataset.n === this.selectedTalent));
      }
      if (target) {
        target.classList.add("is-active", "active");
      }
    };

    const showPinned = () => {
      const target =
        badges.find((b) => b.dataset.n === this.selectedTalent) ??
        badges[0] ??
        null;
      if (target && target.dataset.n) {
        this.selectedTalent = target.dataset.n;
        setActiveBadge(target);
        this.renderTalentDetail(target.dataset.n);
      } else {
        this.selectedTalent = null;
        slot.className = "talent-detail-slot";
        slot.replaceChildren();
      }
    };

    showPinned();

    tl.onmouseover = (e) => {
      const sp = tagOf(e.target);
      if (!sp?.dataset.n) return;
      setActiveBadge(sp);
      this.renderTalentDetail(sp.dataset.n);
    };

    tl.onmouseleave = () => {
      const focused = tagOf(document.activeElement);
      if (focused?.dataset.n && tl.contains(focused) && hasNavigationFocus(focused)) {
        setActiveBadge(focused);
        this.renderTalentDetail(focused.dataset.n);
      } else showPinned();
    };

    if (!this.focusBound) {
      this.focusBound = true;
      const onFocusIn = (e: FocusEvent) => {
        const sp = tagOf(e.target);
        if (!sp?.dataset.n) return;
        for (const el of tl.querySelectorAll<HTMLElement>("span[data-n]"))
          el.classList.remove("is-active", "active");
        sp.classList.add("is-active", "active");
        this.renderTalentDetail(sp.dataset.n);
      };
      const onFocusOut = (e: FocusEvent) => {
        const next = e.relatedTarget;
        if (next instanceof Node && tl.contains(next)) return;
        const currentBadges = Array.from(
          tl.querySelectorAll<HTMLElement>("span[data-n]"),
        );
        const pinned =
          currentBadges.find((b) => b.dataset.n === this.selectedTalent) ??
          currentBadges[0] ??
          null;
        for (const el of currentBadges)
          el.classList.remove("is-active", "active");
        if (pinned?.dataset.n) {
          pinned.classList.add("is-active", "active");
          this.renderTalentDetail(pinned.dataset.n);
        }
      };
      tl.addEventListener("focusin", onFocusIn);
      tl.addEventListener("focusout", onFocusOut);
      this.talentFocusCleanups.push(
        () => tl.removeEventListener("focusin", onFocusIn),
        () => tl.removeEventListener("focusout", onFocusOut),
      );
    }

    const pinBadge = (badge: HTMLElement) => {
      if (!badge.dataset.n) return;
      this.selectedTalent = badge.dataset.n;
      setActiveBadge(badge);
      this.renderTalentDetail(badge.dataset.n);
      // 短屏共用滚动区，点击列表前排的天赋后也要能看到下方说明。
      slot.scrollIntoView({ block: "nearest" });
    };
    tl.onclick = (e) => {
      const badge = tagOf(e.target);
      if (badge) pinBadge(badge);
    };

    tl.onkeydown = (e) => {
      const badge = tagOf(e.target);
      if (badge && !e.repeat && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        pinBadge(badge);
      }
    };

    // Keep floating legacy tooltip hidden so it never covers the badge grid.
    document.getElementById("talent-tooltip")?.classList.add("hidden");
  }
}
