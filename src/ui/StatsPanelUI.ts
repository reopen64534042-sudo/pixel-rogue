import { professionPierce } from "../game/core/AttributeSources";
import {
  boltDamage,
  critMultiplier,
  laserDps,
  laserOutputRate,
  laserPierceRetention,
  mageBeatDamageMul,
} from "../game/core/DamageMath";
import { isDomain } from "../game/core/DomainSystem";
import type { GameCore } from "../game/core/GameCore";
import {
  laserBeamCount,
  laserDuration,
  laserRange,
  laserRecharge,
  laserWidth,
} from "../game/core/LaserSystem";
import {
  mageBeatKind,
  mageBeatLabel,
  mageCastSpeedMul,
  mageCurrentElement,
  mageDirectDamageMul,
  mageIsGrandmaster,
  magePrismTier,
  mageReactionIcd,
} from "../game/core/MageProgressionSystem";
import { mageCircleRadius, mageWardShieldAmount } from "../game/core/MageSystem";
import {
  missileDamage,
  missileRadius,
  missileRange,
  missileReload,
} from "../game/core/MissileSystem";
import { playerMoveSpeed } from "../game/core/PlayerSystem";
import { warriorIaiCap, warriorSwingDamage } from "../game/core/WarriorSystem";
import { BOSS, isBossWave } from "../game/data/boss";
import { COMBAT_BALANCE, MISSILE_DAMAGE } from "../game/data/combatBalance";
import { fmtHp } from "../game/data/constants";
import { DAMAGE_TYPES, RESISTANCE_TYPES } from "../game/data/damageTypes";
import { resolveDifficulty } from "../game/data/difficulty";
import {
  ELEMENTAL_MAGE,
  MAGE_BUILD,
  MAGE_CASTS_PER_ELEMENT,
  MAGE_ELEMENTS,
  MAGE_REACTIONS,
  MAGE_UPGRADE_SLOTS,
  STAFF_LEVELS,
  elementOrderLabel,
  mageUpgradeInfo,
} from "../game/data/elementalMage";
import { waveTheme } from "../game/data/enemies";
import { keyLabel } from "../game/data/keybindings";
import { KNOCK, knockLevel } from "../game/data/knockback";
import { LASER, LASER_UPGRADES, LASER_XP } from "../game/data/laser";
import { levelGrowthSteps, levelGrowthSummary } from "../game/data/levelGrowth";
import { MAGE_BALANCE } from "../game/data/mageBalance";
import { MISSILE, MISSILE_UPGRADES, MISSILE_XP } from "../game/data/missile";
import {
  SPECIAL_LEVELS,
  SPECIAL_UPGRADES,
  getSpecialLevelStats,
} from "../game/data/specialShot";
import { statBase } from "../game/data/stats";
import {
  CAT_COLOR,
  CAT_ICO,
  TIERS,
  UPGRADES,
  chainDisplayLayer,
  displayTalentTier,
} from "../game/data/talents";
import { WARRIOR_BALANCE, warriorTriDashCd } from "../game/data/warriorBalance";
import { buildDomainStats } from "./DomainStats";
import { element } from "./dom";
import {
  esc,
  renderIcon,
  renderTalentIcon,
  replaceEmojisWithIcons,
  type IconId,
} from "./icons";
import { hide, lianShanDesc, show } from "./uiShared";

const lbl = (icon: IconId, text: string) =>
  `${renderIcon(icon, "1.1em")} ${esc(text)}`;

export class StatsPanelUI {
  constructor(private readonly core: GameCore) {}

  bind(): void {
    // 属性面板保留原生方向键滚动与 Space 展开，避免传给游戏后被取消。
    element("ov-stats").onkeydown = (event) => {
      const key = event.key.toLowerCase();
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
    // Issue #100：从暂停进入时是「返回暂停」，文案不能写返回战斗
    element("btn-statclose").textContent =
      this.core.statsFrom === "pause" ? "返 回" : "返回战斗 (C)";
    this.buildStats();
    show("ov-stats");
  }

  close(): void {
    hide("ov-stats");
    document.getElementById("talent-tooltip")?.classList.add("hidden");
  }

  hide(): void {
    hide("ov-stats");
  }

  syncKeyLabel(): void {
    const statClose = document.getElementById("btn-statclose");
    if (statClose)
      statClose.textContent = `返回战斗 (${keyLabel(this.core.keybinds.stats)})`;
  }

  dispose(): void {
    const overlay = document.getElementById("ov-stats");
    if (overlay) overlay.onpointerdown = null;
  }

  buildStats(): void {
    const domain = isDomain(this.core),
      statsPanel = document.getElementById("ov-stats");
    if (statsPanel) statsPanel.dataset.weapon = domain ? "domain" : "other";
    const controlTitle = document.getElementById("stat-control-title");
    if (controlTitle)
      controlTitle.textContent = domain ? "牵引与控制" : "击退（弱 / 中 / 强）";
    const talentHelp = document.getElementById("stat-talents-help");
    if (talentHelp) talentHelp.hidden = domain;
    const domainStatusTitle = document.getElementById(
      "stat-special-status-title",
    );
    if (domainStatusTitle) domainStatusTitle.textContent = "专属机制";
    if (domain) {
      buildDomainStats(this.core);
      return;
    }
    const p = this.core.player;
    // S3-C：UI 与战斗系统同源——魔弹读 DamageMath.boltDamage、暴伤读有效值
    // critMultiplier（含致命觉醒），不再各自复算公式；基础攻击与增伤乘区分展示
    const pct = (v: number) => (v * 100).toFixed(0) + "%";
    const resist = p.resistances ?? {};
    const typeBonus = p.typeDamageBonus ?? {};
    const physMit = (def: number) =>
      Math.round(
        (1 -
          COMBAT_BALANCE.armorK / (COMBAT_BALANCE.armorK + Math.max(0, def))) *
          100,
      );
    // S3：法师的伤害基线与攻速是元素/施法口径——沿用射手的「基础攻击/魔弹/攻速」
    // 会让玩家以为自己在加物理攻击（属性面板已同步改口径）。
    const isMage = this.core.prof === "mage";
    const isLaser =
      this.core.prof === "shooter" && this.core.shooterWeapon === "laser";
    const isMissile =
      this.core.prof === "shooter" && this.core.shooterWeapon === "missile";
    const isWarrior = this.core.prof === "warrior";
    const flowCap = isWarrior
      ? (p.upCounts["流·极"] || 0) > 0
        ? WARRIOR_BALANCE.flow.cap3
        : (p.upCounts["流·续"] || 0) > 0
          ? WARRIOR_BALANCE.flow.cap2
          : (p.upCounts["流·初"] || 0) > 0
            ? WARRIOR_BALANCE.flow.cap1
            : 0
      : 0;
    const currentElement = isMage ? mageCurrentElement(this.core) : null;
    // 「居合」的势：势只增不减，满层后下一刀自动变居合斩（见 warriorBalance.iai）
    const iaiCap =
      isWarrior && this.core.warriorStyle === "katana"
        ? warriorIaiCap(this.core)
        : 0;
    const triStage = this.core.warriorTriDashStage;
    const triLeapOwned = (p.upCounts["跃击"] || 0) > 0;
    const triLabel =
      triStage === 0
        ? "扇斩"
        : triStage === 1
          ? triLeapOwned
            ? "旋斩"
            : "扇斩"
          : triLeapOwned
            ? "跃击"
            : "旋斩";
    const iaiStacks = this.core.warriorIaiStacks;
    const outputRows: [string, string | number][] = [
      // 文案更名（S3-C）：p.damage 是攻击基线（技能系数/raw），非 globalDamageBonus
      // #178：战士首行显示实际普通挥砍伤害（攻击基线）；流只增幅居合，
      // 由下方「流层数」行单独标注；条件倍率（重斩/破围/气势）也各自成行。
      isMage
        ? [lbl("orb", "元素伤害"), p.damage.toFixed(1)]
        : isWarrior
          ? [lbl("sword", "近战伤害"), warriorSwingDamage(this.core).toFixed(1)]
          : [lbl("sword", "基础攻击"), p.damage.toFixed(1)],
      // 战士职业底座：近战无视护甲，面板显式展示，避免伤害变化无解释。
      ...(isWarrior
        ? ([[lbl("axe", "护甲穿透"), pct(WARRIOR_BALANCE.armorPen)]] as [
            string,
            string | number,
          ][])
        : []),
      ...(isMage
        ? ([
            [
              lbl("meteor", "法阵直伤"),
              currentElement
                ? (
                    p.damage *
                    MAGE_BALANCE.elementBaseMul *
                    MAGE_BALANCE.directDamageMul *
                    mageDirectDamageMul(this.core) *
                    MAGE_ELEMENTS[currentElement].damageMul *
                    mageBeatDamageMul(mageBeatKind(this.core))
                  ).toFixed(1)
                : "—",
            ],
            [
              lbl("starburst", "状态/反应基准"),
              (p.damage * MAGE_BALANCE.elementBaseMul).toFixed(1),
            ],
          ] as [string, string | number][])
        : isWarrior
          ? this.core.warriorStyle === "greatsword"
            ? ([
                [lbl("axe", "重斩"), "每 3 下 · 250% · 范围 +50%"],
                ...((p.upCounts["三段斩"] || 0) > 0
                  ? ([
                      [
                        lbl("swirl", "冲刺段"),
                        `${triStage + 1}/3 · ${triLabel} · CD ${warriorTriDashCd(p.dashMax, p.lvl).toFixed(1)}s`,
                      ],
                    ] as [string, string][])
                  : []),
                ...(this.core.warriorHeavyReadyT > 0
                  ? ([
                      [
                        lbl("dagger", "下一刀"),
                        `重斩就绪 · 剩 ${this.core.warriorHeavyReadyT.toFixed(1)}s`,
                      ],
                    ] as [string, string][])
                  : []),
                ...(this.core.warriorLeapInvulnT > 0
                  ? ([
                      [
                        lbl("shield", "跃击无敌"),
                        `剩 ${this.core.warriorLeapInvulnT.toFixed(1)}s`,
                      ],
                    ] as [string, string][])
                  : []),
                ...(p.shieldMax > 0
                  ? ([
                      [
                        lbl("shield", "护盾"),
                        `${p.shield}/${p.shieldMax}${
                          p.shield < p.shieldMax
                            ? ` · 下层 ${Math.ceil(p.shieldCd)}s`
                            : ""
                        }`,
                      ],
                    ] as [string, string][])
                  : []),
                ...(this.core.warriorBloodDebtStacks > 0
                  ? ([
                      [
                        lbl("blood", "血偿"),
                        `${this.core.warriorBloodDebtStacks}/${WARRIOR_BALANCE.counterChain.bloodDebtMaxStacks} · 剩 ${this.core.warriorBloodDebtT.toFixed(1)}s`,
                      ],
                    ] as [string, string][])
                  : []),
              ] as [string, string | number][])
            : iaiCap > 0
              ? ([
                  [
                    lbl("sword", "居合势"),
                    iaiStacks >= iaiCap
                      ? `${iaiStacks}/${iaiCap} · 下一刀居合`
                      : `${iaiStacks}/${iaiCap}`,
                  ],
                ] as [string, string | number][])
              : []
          : isLaser
            ? ([
                [
                  lbl("laser", "单束基础 DPS"),
                  laserDps(p, this.core.laserLevel).toFixed(1),
                ],
              ] as [string, string | number][])
            : isMissile
              ? ([
                  [lbl("missile", "主弹基准伤害"), missileDamage(this.core).toFixed(1)],
                  [lbl("clock", "常规装填"), missileReload(this.core).toFixed(2) + " 秒"],
                ] as [string, string | number][])
              : ([
                  [
                    lbl("bow", "普通魔弹"),
                    boltDamage(p).toFixed(1) +
                      (p.boltDmgMul > 1 ? ` ×${p.boltDmgMul.toFixed(2)}` : ""),
                  ],
                  [
                    lbl("sparkle", "强化弹伤害"),
                    (
                      boltDamage(p) *
                      getSpecialLevelStats(this.core.specialLevel).mul
                    ).toFixed(1),
                  ],
                ] as [string, string | number][])),
      isMage
        ? [
            lbl("lightning", "施法速度"),
            (() => {
              const castRate =
                p.fireRate *
                mageCastSpeedMul(this.core) *
                MAGE_BALANCE.castCycle;
              const rate =
                castRate /
                (MAGE_BALANCE.castWindup + MAGE_BALANCE.castInterval);
              const windup = MAGE_BALANCE.castWindup / castRate;
              const interval = MAGE_BALANCE.castInterval / castRate;
              return `${rate.toFixed(2)} 次/秒 · 周期 ${(1 / rate).toFixed(2)}s（前摇 ${windup.toFixed(2)} / 间隔 ${interval.toFixed(2)}）`;
            })(),
          ]
        : isLaser
          ? [
              lbl("lightning", "光束输出速率"),
              "×" + (laserOutputRate(p) / statBase("shooter").fireRate).toFixed(2),
            ]
          : isMissile
            ? [
                lbl("lightning", "装填速率"),
                "×" + (laserOutputRate(p) / statBase("shooter").fireRate).toFixed(2),
              ]
            : [
                lbl("lightning", "攻速"),
                (p.fireRate * (1 + p.haste * 0.1)).toFixed(2) +
                  " /秒" +
                  (p.haste ? ` (狂热 +${p.haste * 10}%)` : ""),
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
            ? `（锐势 +${(WARRIOR_BALANCE.lianShan.critBonus * 100).toFixed(0)}% · 剩 ${this.core.warriorLianShanT.toFixed(1)}s）`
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
            ? `（锐势 +${(WARRIOR_BALANCE.lianShan.critBonus * 100).toFixed(0)}%）`
            : ""),
      ],
      // 职业专属输出行：射手穿透，战士流层数；法师的轮盘/套装/强化在右侧法杖面板。
      ...(isMage
        ? []
        : isWarrior
          ? flowCap > 0
            ? ([
                [
                  lbl("wave", "流层数"),
                  `${this.core.warriorFlowStacks} / ${flowCap}${
                    this.core.warriorFlowStacks > 0
                      ? ` · 居合 +${Math.round(
                          WARRIOR_BALANCE.flow.dmgPerStack *
                            this.core.warriorFlowStacks *
                            100,
                        )}%`
                      : ""
                  }${
                    (p.upCounts["流·极"] || 0) > 0 &&
                    this.core.warriorFlowStacks >= flowCap
                      ? " · 下一刀居合强化"
                      : ""
                  }`,
                ],
              ] as [string, string | number][])
            : []
          : isLaser
            ? ([[lbl("laser", "贯穿"), "整条束线 · 逐目标衰减"]] as [
                string,
                string | number,
              ][])
            : isMissile
              ? []
              : ([
                  [lbl("trident", "穿透"), p.pierce + professionPierce(this.core.prof)],
                ] as [string, string | number][])),
      // 全局增伤：法师保留完整行；射手/战士只在非零时显示。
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
          lbl("axe", "破围挥砍（3 敌+）"),
          knockLevel(style.knock * WARRIOR_BALANCE.breakoutKnockMul),
        ]);
      if ((p.upCounts["剑气"] || 0) > 0)
        knockRows.push([lbl("dagger", "剑气"), knockLevel(KNOCK.warrior.qi)]);
      if ((p.upCounts["跃击"] || 0) > 0)
        knockRows.push([lbl("leap", "跃击"), knockLevel(KNOCK.warrior.leap)]);
      if ((p.upCounts["斩浪"] || 0) > 0)
        knockRows.push([lbl("dash", "斩浪"), knockLevel(KNOCK.warrior.dash)]);
    } else if (isLaser) {
      knockRows.push([
        lbl("laser", "激光"),
        p.upCounts["光压退敌"] ? "弱（每 0.4 秒）" : "无",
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
      knockRows.push([lbl("bow", "普通魔弹"), knockLevel(KNOCK.shooter.bolt)]);
      knockRows.push([lbl("sparkle", "强化弹"), knockLevel(KNOCK.shooter.charged)]);
      if (this.core.specialUpgrades.includes("missile"))
        knockRows.push([lbl("missile", "导弹"), knockLevel(KNOCK.shooter.missile)]);
      if (this.core.specialUpgrades.includes("laser"))
        knockRows.push([lbl("laser", "激光"), knockLevel(KNOCK.shooter.laser)]);
    }
    if (p.orbit > 0) knockRows.push([lbl("swirl", "环绕飞刃"), knockLevel(KNOCK.orbit)]);
    // 被动反击也占击退预算（护盾破碎反震 / 荆棘受击反伤），
    // 有对应构筑时才列出来，避免空行干扰。
    if (p.shield > 0) knockRows.push([lbl("shield", "护盾反震"), knockLevel(KNOCK.shock)]);
    if (p.thorns > 0) knockRows.push([lbl("cactus", "荆棘反伤"), knockLevel(KNOCK.thorns)]);

    const survivalRows: [string, string | number][] = [
      [lbl("heart", "生命"), fmtHp(p.hp, p.maxhp)],
      // S3-C：护甲/元素抗性与战斗计算同公式（K/(K+DEF)，与减伤乘算）
      [
        lbl("armor", "护甲"),
        p.defense ? `${p.defense}（物理/引力 -${physMit(p.defense)}%）` : "—",
      ],
      // 从注册表派生；非元素使也在真正获得抗性/弱点后显示。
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
              value
                ? pct(
                    Math.max(
                      COMBAT_BALANCE.resistanceFloor,
                      Math.min(value, COMBAT_BALANCE.resistanceCap),
                    ),
                  )
                : "—",
            ];
          })
        : []),
      [lbl("swirl", "闪避"), p.dodge ? (p.dodge * 100).toFixed(0) + "%" : "—"],
    ];
    const sustainRows: [string, string | number][] = [
      [lbl("fang", "吸血"), p.lifesteal ? (p.lifesteal * 100).toFixed(1) + "%" : "—"],
      [lbl("sparkle", "生命回复"), p.regen ? p.regen.toFixed(1) + " /秒" : "—"],
    ];
    const utilityRows: [string, string | number][] = [
      // 显示当前实际移速（含冲刺/闪避加成与蛛网减速），不再单独列冲刺加成行。
      [lbl("boot", "移动速度"), Math.round(playerMoveSpeed(this.core))],
      [
        isMage ? lbl("target", "施法距离") : isWarrior ? lbl("target", "近战范围") : lbl("target", "射程"),
        Math.round(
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
    const dynamicDifficulty = resolveDifficulty(
      this.core.prof,
      this.core.waveN,
      this.core.qualityScore,
    );
    const infoRows: [string, string | number][] = [
      [lbl("chart", "等级"), p.lvl],
      [lbl("book", "下级所需经验"), p.xpNext],
      [
        lbl("sprout", "等级成长/级"),
        levelGrowthSummary(this.core.prof, 1, this.core.mageWeapon),
      ],
      [
        lbl("leaf", "等级成长累计"),
        levelGrowthSteps(p.lvl) > 0
          ? levelGrowthSummary(
              this.core.prof,
              levelGrowthSteps(p.lvl),
              this.core.mageWeapon,
            )
          : "—",
      ],
      [
        lbl("wave", "当前波次"),
        `${this.core.waveN} · ${isBossWave(this.core.waveN) ? `首领 · ${BOSS.name}` : waveTheme(this.core.waveN).name}（配额 ${this.core.quota}）`,
      ],
      ...(dynamicDifficulty.hpMul === 1 &&
      dynamicDifficulty.attackMul === 1 &&
      dynamicDifficulty.armorAdd === 0 &&
      dynamicDifficulty.totalDr <= 0.0001
        ? []
        : ([
            [
              lbl("tornado", "动态难度"),
              `减伤 ${(dynamicDifficulty.totalDr * 100).toFixed(0)}% · 生命 ×${dynamicDifficulty.hpMul.toFixed(2)} · 护甲 +${Math.round(dynamicDifficulty.armorAdd)} · 攻击 ×${dynamicDifficulty.attackMul.toFixed(2)}`,
            ],
          ] as [string, string | number][])),
    ];

    const renderRows = (
      items: [string, string | number][],
      isWide: (label: string) => boolean = () => false,
    ) =>
      items
        .map(([k, v]) => {
          const isDim = v === "—" || v === "未学习";
          return `<div class="row${isDim ? " dim" : ""}${isWide(k) ? " wide" : ""}"><span class="k">${k}</span><span class="v${isDim ? " dim" : ""}">${v}</span></div>`;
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

    // 强化弹：射手专属成长信息，法师隐藏整组。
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
    if (statusTitle) statusTitle.textContent = "专属机制";
    if (weaponEl) weaponEl.hidden = !isShooter && !isMage;
    if (rulesEl) rulesEl.hidden = !isLaser && !isMissile && !isMage;
    if (rulesList) rulesList.innerHTML = "";
    const renderProgress = (
      level: number,
      maxLevel: number,
      xp: number,
      need: number | null,
      unit: string,
      digits: 0 | 1 = 1,
    ) => {
      if (!progressEl) return;
      const maxed = need === null;
      const percent = maxed ? 100 : Math.max(0, Math.min(100, (xp / need) * 100));
      const value = maxed
        ? "已满级"
        : xp.toFixed(digits) + " / " + need + " " + unit;
      progressEl.innerHTML =
        '<div class="weapon-progress-label"><strong>Lv.' +
        level +
        " / " +
        maxLevel +
        "</strong><span>" +
        value +
        "</span></div>" +
        '<div class="weapon-progress-track" role="progressbar" aria-label="武器升级进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
        percent.toFixed(1) +
        '" aria-valuetext="' +
        value +
        '"><div class="weapon-progress-fill" style="width:' +
        percent +
        '%"></div></div>';
    };
    if (specialTitle) {
      specialTitle.style.display = isShooter || isMage ? "" : "none";
      specialTitle.textContent = isMage
        ? "元素使"
        : isLaser
          ? "激光武器"
          : isMissile
            ? "导弹武器"
            : "强化弹";
    }
    if (specialUpgradesEl)
      specialUpgradesEl.style.display = isShooter || isMage ? "" : "none";
    if (specialEl) {
      specialEl.style.display = isShooter || isMage ? "" : "none";
      if (isShooter && isLaser) {
        const level = this.core.laserLevel;
        const need = LASER_XP[level - 1];
        const l = this.core.laser;
        renderProgress(
          level,
          LASER_XP.length,
          this.core.laserXp,
          need,
          "秒有效照射",
        );
        specialEl.innerHTML = renderRows([
          [lbl("laser", "光束数量"), String(laserBeamCount(this.core)) + " 束"],
          [lbl("lightning", "单束基础 DPS"), laserDps(p, level).toFixed(1)],
          [lbl("clock", "每轮照射"), laserDuration(this.core).toFixed(2) + " 秒"],
          [lbl("battery", "常规回充"), laserRecharge(this.core).toFixed(2) + " 秒"],
          [
            lbl("recycle", "回充效率"),
            "+" + ((p.laserRechargeEfficiency ?? 0) * 100).toFixed(1) + "%",
          ],
          [
            lbl("repeat", "当前阶段"),
            l.phase === "channel"
              ? "照射 · 剩 " + l.remaining.toFixed(2) + " 秒"
              : l.phase === "recharge"
                ? "回充 · 剩 " + l.remaining.toFixed(2) + " 秒"
                : "等待目标",
          ],
          [lbl("ruler", "光束射程"), laserRange(this.core).toFixed(0) + " px"],
          [lbl("globe", "光束宽度"), laserWidth(this.core).toFixed(1) + " px"],
          [
            lbl("arrowRight", "贯穿保留"),
            (
              laserPierceRetention(
                this.core.laserUpgrades.includes("pierce"),
                !!p.upCounts["偏振穿透"],
              ) * 100
            ).toFixed(0) + "% / 目标",
          ],
          [
            laserBeamCount(this.core) === 3 ? lbl("target", "主 / 副束焦点") : lbl("target", "当前焦点"),
            (laserBeamCount(this.core) === 3
              ? [l, l.sideAims[-1], l.sideAims[1]]
              : [l]
            )
              .map((aim) => (aim.focus * 100).toFixed(0) + "%")
              .join(" / "),
          ],
        ]);
        if (rulesList)
          rulesList.innerHTML = renderRows([
            [
              "输出",
              "基础 DPS 不含聚焦、暴击、增伤与敌方防御；光束输出只提高每秒伤害",
            ],
            [
              "回充",
              "常规回充已计效率；击杀回收先扣时间再按效率缩短，进入回充最低 0.05 秒；冲刺可再将当轮剩余时间减半",
            ],
            ["成长", "主束最多 1 经验/秒，每轮最多 1；多束共享，附属束不计"],
            [
              "吸血",
              "主束按吸血属性的 30% 效率、实际生命损失计算，全武器每秒最多回复 2% 最大生命",
            ],
            ["暴击与命中", "每个目标每 0.4 秒最多一次判定，多束共享时间窗"],
          ]);
        const upgrades = LASER_UPGRADES.filter((u) =>
          this.core.laserUpgrades.includes(u.id),
        );
        if (specialUpgradesTitle)
          specialUpgradesTitle.textContent =
            "当前升级 (" + upgrades.length + "/" + LASER_UPGRADES.length + ")";
        if (specialUpgradesList)
          specialUpgradesList.innerHTML = upgrades.length
            ? upgrades
                .map(
                  (u) =>
                    '<div class="special-upgrade"><span class="su-name">' +
                    u.name +
                    '</span><span class="su-desc">' +
                    u.desc +
                    "</span></div>",
                )
                .join("")
            : '<div class="special-upgrade-empty">Lv.4 起，每级获得一条武器升级</div>';
      } else if (isShooter && isMissile) {
        const m = this.core.missile,
          need = MISSILE_XP[m.level - 1];
        const twin = m.upgrades.includes("twin"),
          next = (m.rounds % MISSILE.cycle) + 1;
        const thirdEffects = [
          ...(m.upgrades.includes("pressure") ? ["增压"] : []),
          ...(p.upCounts["蜂巢弹舱"] ? ["蜂群"] : []),
          ...(p.upCounts["离子战斗部"] ? ["离子"] : []),
        ];
        renderProgress(m.level, MISSILE_XP.length, m.xp, need, "次有效齐射", 0);
        specialEl.innerHTML = renderRows([
          [lbl("target", "主弹基准伤害"), missileDamage(this.core).toFixed(1)],
          [lbl("missile", "每轮主弹"), twin ? "2 枚" : "1 枚"],
          [
            lbl("sword", "常规单枚"),
            (twin ? MISSILE_DAMAGE.twin * 100 : 100).toFixed(0) + "% 基准",
          ],
          [
            lbl("repeat", "下一轮"),
            next +
              " / " +
              MISSILE.cycle +
              (next === MISSILE.cycle && thirdEffects.length ? " · 强化" : ""),
          ],
          [lbl("clock", "常规装填"), missileReload(this.core).toFixed(2) + " 秒"],
          [lbl("hourglass", "装填剩余"), m.reload.toFixed(2) + " 秒"],
          [lbl("ruler", "索敌射程"), missileRange(this.core).toFixed(0) + " px"],
          [lbl("explosion", "爆炸半径"), missileRadius(this.core).toFixed(1) + " px"],
          [
            lbl("battery", "最近一轮"),
            m.lastVolley
              ? m.lastVolley.xpGiven
                ? "有效命中"
                : "尚未命中"
              : "尚未发射",
          ],
          [
            lbl("settings", "当前状态"),
            m.reload > 0 ? "装填中" : m.pending.length ? "发射中" : "待发",
          ],
        ]);
        const statusRows: [string, string | number][] = [];
        const beaconActive =
          !!m.beacon && !m.beacon.dead && m.beaconUntil > this.core.time;
        if (p.upCounts["猎杀信标"])
          statusRows.push(
            [lbl("target", "猎杀信标"), beaconActive ? "已锁定" : "无目标"],
            [
              lbl("hourglass", "信标剩余"),
              (beaconActive ? m.beaconUntil - this.core.time : 0).toFixed(1) +
                " 秒",
            ],
          );
        if (p.upCounts["弱点破译"])
          statusRows.push([
            lbl("search", "破译进度"),
            (beaconActive ? m.decode : 0) + " / " + MISSILE.decodeThreshold,
          ]);
        if (p.upCounts["蜂群回收"])
          statusRows.push(
            [lbl("recycle", "回收库存"), m.ammo + " / " + MISSILE.ammoCap],
            [lbl("missile", "已安排补射"), m.reservedAmmo + " 枚"],
          );
        if (p.upCounts["过载共振"]) {
          const charges = [...m.charges].filter(
            ([enemy, charge]) => !enemy.dead && charge.until > this.core.time,
          );
          statusRows.push(
            [lbl("lightning", "带电目标"), charges.length + " 个"],
            [
              lbl("gem", "最高电荷"),
              Math.max(0, ...charges.map(([, charge]) => charge.count)) +
                " / " +
                MISSILE.chargeThreshold,
            ],
          );
        }
        if (p.upCounts["应急装甲"]) {
          const armorActive = m.reload > 0 && this.core.time < m.armorUntil;
          statusRows.push(
            [lbl("shieldBadge", "应急装甲"), armorActive ? "生效中" : "未生效"],
            [
              lbl("hourglass", "装甲剩余"),
              (armorActive ? m.armorUntil - this.core.time : 0).toFixed(2) +
                " 秒",
            ],
          );
        }
        if (statusEl) statusEl.hidden = statusRows.length === 0;
        if (statusList) statusList.innerHTML = renderRows(statusRows);
        if (rulesList)
          rulesList.innerHTML = renderRows([
            [
              "伤害口径",
              "基准伤害不含双联分摊、增压、暴击、信标、爆心距离与敌方防御，不代表每秒伤害",
            ],
            [
              "装填",
              "常规装填按当前属性计算；剩余装填显示本轮倒计时，惯性装填可在冲刺时缩短剩余时间",
            ],
            [
              "强化轮效果",
              thirdEffects.length
                ? thirdEffects.join(" · ") +
                  "，每第 " +
                  MISSILE.cycle +
                  " 轮共同触发"
                : "尚未获得蜂群、离子或重型增压能力",
            ],
            [
              "本轮装填",
              (m.reload > 0 ? m.reloadTotal : missileReload(this.core)).toFixed(
                2,
              ) + " 秒；按发射时的属性确定",
            ],
            [
              "吸血",
              "主爆炸按吸血属性的 30% 效率、实际生命损失计算，全武器每秒最多回复 2% 最大生命",
            ],
            [
              "成长与派生",
              (this.core.tutorialMode ? "教程命中不授经验；" : "") +
                "主爆炸每轮最多 1 经验，小弹、电弧与余烬不计",
            ],
            [
              "暴击与触发",
              "主弹每轮共用暴击；通用命中特效每轮首次直击一次",
            ],
            ...(p.upCounts["蜂群回收"]
              ? ([
                  [
                    "回收库存",
                    "库存包含已安排补射的弹药；出舱时才消耗，回收弹不再返还",
                  ],
                ] as [string, string][])
              : []),
          ]);
        const upgrades = MISSILE_UPGRADES.filter((u) =>
          m.upgrades.includes(u.id),
        );
        if (specialUpgradesTitle)
          specialUpgradesTitle.textContent =
            "当前升级 (" +
            upgrades.length +
            "/" +
            MISSILE_UPGRADES.length +
            ")";
        if (specialUpgradesList)
          specialUpgradesList.innerHTML = upgrades.length
            ? upgrades
                .map(
                  (u) =>
                    '<div class="special-upgrade"><span class="su-name">' +
                    u.name +
                    '</span><span class="su-desc">' +
                    u.desc +
                    "</span></div>",
                )
                .join("")
            : '<div class="special-upgrade-empty">Lv.4 起，每级获得一条武器升级</div>';
      } else if (isMage) {
        const level = this.core.mageStaffLevel;
        const need = STAFF_LEVELS[level - 1]?.xpToNext ?? null;
        const el = mageCurrentElement(this.core);
        const elementName = el ? MAGE_ELEMENTS[el].name : "—";
        const beatKind = mageBeatKind(this.core);
        const beatMul = mageBeatDamageMul(beatKind);
        const grandmaster = mageIsGrandmaster(this.core);
        const direct = el
          ? p.damage *
            MAGE_BALANCE.elementBaseMul *
            MAGE_BALANCE.directDamageMul *
            mageDirectDamageMul(this.core) *
            MAGE_ELEMENTS[el].damageMul *
            beatMul
          : 0;
        const base = p.damage * MAGE_BALANCE.elementBaseMul;
        const mainName = this.core.mageMainElement
          ? MAGE_ELEMENTS[this.core.mageMainElement].name
          : "—";
        const subNames = this.core.mageSubOrder
          .map((e) => MAGE_ELEMENTS[e].name)
          .join(" → ");
        const wheel = grandmaster
          ? `第 ${this.core.mageCastsInPhase + 1}/${MAGE_CASTS_PER_ELEMENT} 拍 · ${mageBeatLabel(this.core)} · 主 ${mainName} · 副 ${subNames}`
          : this.core.mageElements.length
            ? `${elementOrderLabel(this.core.mageElements)} · ${this.core.mageCastsInPhase}/${MAGE_CASTS_PER_ELEMENT}`
            : "未选元素";
        const wheelLabel = grandmaster
          ? lbl("compass", "当前节奏")
          : lbl("compass", "本局元素反应路径");
        const grandmasterLabel = lbl("crown", "元素大法师");
        const strongFormLabel = lbl("fire", "主强形态");
        const beatLabel = lbl("music", "当前拍");
        const reactionLabel = lbl("yinYang", "已掌握反应");
        const reactionNames = grandmaster
          ? `六反应全解锁 · 专精 ${this.core.mageReactionIds.map((id) => MAGE_REACTIONS[id].name).join(" / ") || "—"}`
          : this.core.mageReactionIds.length
            ? this.core.mageReactionIds
                .map((id) => MAGE_REACTIONS[id].name)
                .join(" / ")
            : "未领悟";
        renderProgress(
          level,
          STAFF_LEVELS.length,
          this.core.mageStaffXp,
          need,
          "次有效施法",
          0,
        );
        specialEl.innerHTML = renderRows(
          [
            [lbl("orb", "当前元素"), elementName],
            ...(grandmaster
              ? ([
                  [grandmasterLabel, `主 ${mainName} · 副 ${subNames}`],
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
                    `${mageBeatLabel(this.core)} · ×${beatMul.toFixed(2)}`,
                  ],
                ] as [string, string][])
              : []),
            [wheelLabel, wheel],
            [lbl("meteor", "法阵直伤"), direct.toFixed(1)],
            [lbl("starburst", "状态/反应基准"), base.toFixed(1)],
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
              ? `${prismLabel}${prism ? ` · ${MAGE_ELEMENTS[prism.element].name}→${elementName} · ${prism.t.toFixed(1)}s · ${prism.charges} 发` : " · 待生成"}`
              : "未领悟",
          ],
          [
            lbl("puzzle", "棱镜特化"),
            prismTier > 0
              ? this.core.mageSuit === "A"
                ? "A · 分裂 2 点"
                : this.core.mageSuit === "B"
                  ? "B · 集火主点"
                  : "套装未定"
              : "未领悟",
          ],
          [
            lbl("users", "分影"),
            splitTier === 2
              ? "双影协奏 · 第2/4下"
              : splitTier === 1
                ? "分影 · 第4下"
                : "未领悟",
          ],
          [lbl("clock", "ICD"), `${mageReactionIcd(this.core).toFixed(1)} 秒`],
          ...((this.core.player.upCounts["护咒壁"] || 0) > 0
            ? ([
                [
                  lbl("lightning", "护咒壁"),
                  `护盾 ${Math.round(mageWardShieldAmount(this.core))} · ${this.core.mageCharge}/${MAGE_BALANCE.chargeFull}`,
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
              "本体法阵锁定目标并完成施法 +1；目标被灼烧提前击杀仍计入；无目标或被打断不计；玩家等级/属性点独立",
            ],
            [
              "轮盘",
              grandmaster
                ? "4 拍：副1 → 副2 → 主基础 → 主强；副顺序休整期可交换，主元素固定"
                : "每 4 次成功施法切换；获得新元素不重置当前阶段；Lv1/4/7 选择元素",
            ],
            ...(grandmaster
              ? ([
                  [
                    "主强形态",
                    "火 陨火天降：延迟大范围陨火 + 2 灼烧 + 燃烧地面 / 冰 极寒新星：3 落点 + 2 凝冰 + 减速场 / 雷 雷暴：多目标雷印与麻痹",
                  ],
                ] as [string, string][])
              : []),
            [
              "成长",
              "Lv2 调律 / Lv3 基础棱镜 / Lv4 第二元素 / Lv5 专精 / Lv6 棱镜史诗 / Lv7 第三元素 / Lv8–9 专精 / Lv10 分影 / Lv11 双影协奏 / Lv12 元素大法师（选主元素，4拍+六反应）；三选一池 8 张（4 张生存/机动 + 1 张节律 + 1 张穿透 + 2 张构筑卡）",
            ],
            [
              "反应触发",
              grandmaster
                ? "六反应全解锁，按目标附着取第一条成立反应；已拥有专精优先，其次 融化>裂焰、急淬>霜缚、超载>超导；本体与分影可触发，链/DoT/棱镜不触发；每怪每发最多一次"
                : "目标带匹配元素附着即可触发，不要求冻结/叠满；层数只提高反应强度；A/B 套装按当前元素唯一决定；本体与分影可触发，链/DoT/棱镜不触发；每怪每发最多一次",
            ],
            [
              "反应后",
              "留 1 层触发元素附着；冻结/霜牢自然结束保留凝冰，只解除控制",
            ],
            [
              "死亡传播",
              "带附着的敌人死亡时，向 90px 内最多 2 个敌人传播 1 层最近附着；只施加状态，不触发反应",
            ],
            [
              "反应 ICD",
              "每怪基础 0.5 秒；残影反应无视 ICD 且每怪每拍最多一次；元素震爆已移除",
            ],
            [
              "双元素增伤",
              "反应按触发元素结算抗性/类型，配对另一元素的 typeDamageBonus 也计入",
            ],
            [
              "当前数值",
              grandmaster
                ? "法阵直伤 = 基准 ×0.65 × 元素倍率 × 拍倍率（副0.8 / 主1.3 / 主强1.6）；反应使用拍后基准；灼烧 DoT 按完整基准"
                : "法阵直伤 = 基准 ×0.65 × 元素倍率；咏唱调律不再加直伤，只加施法速度与法阵范围；状态/链/反应使用完整基准",
            ],
            ...(prismTier > 0
              ? ([
                  [
                    "棱镜",
                    "第 4 次成功施法留下 6 秒；基础 60%/2 发、史诗 80%/2 发；A 分裂到两个目标点，B 集中主落点；折射按当前法阵元素结算；不触发链/不吸血/不给经验；棱镜终极已移除",
                  ],
                ] as [string, string][])
              : []),
            ...(this.core.mageUpgrades.includes("splitShadow")
              ? ([
                  [
                    "分影 / 双影协奏",
                    "分影：第 4 下召唤左右残影，法阵 80%，只挂附着/触发反应，反应伤害 60%；双影协奏：双影常驻，第 2/4 下协同，法阵 100%，反应伤害 80%；独立反应预算、无视本体 ICD、不结算直伤",
                  ],
                ] as [string, string][])
              : []),
          ]);
        const elementHistory = this.core.mageElements.map((id, index) => {
          const def = MAGE_ELEMENTS[id];
          const level = this.core.mageElementPickLevels[index] ?? 0;
          return {
            name: `${renderTalentIcon(def.ico, "1.1em")} ${esc(`元素 · ${def.name}（${level > 0 ? `Lv${level}` : "DEV"}）`)}`,
            desc: `本局第 ${index + 1} 元素 · 状态 ${def.statusName}`,
          };
        });
        const reactionHistory = this.core.mageReactionIds.map((id, index) => {
          const def = MAGE_REACTIONS[id];
          const level = this.core.mageReactionUnlockLevels[index] ?? 0;
          return {
            name: `${renderIcon("yinYang", "1.1em")} ${esc(`${def.name}（${level > 0 ? `Lv${level}` : "DEV"}）`)}`,
            desc: `${MAGE_ELEMENTS[def.from].name}→${MAGE_ELEMENTS[def.to].name} · ${def.desc}`,
          };
        });
        const upgrades = this.core.mageUpgrades.flatMap((id) => {
          const def = mageUpgradeInfo(id);
          if (!def) return [];
          const prismCurrent =
            (id === "prismRare" || id === "prismEpic") && this.core.mageSuit
              ? `；当前套装：${this.core.mageSuit === "A" ? "A · 分裂两个目标点" : "B · 集火主落点"}`
              : "";
          return [{ ...def, desc: def.desc + prismCurrent }];
        });
        const cardHtml = (u: { name: string; desc: string }, rawName = false) =>
          `<div class="special-upgrade"><span class="su-name">${rawName ? u.name : esc(u.name)}</span><span class="su-desc">${replaceEmojisWithIcons(u.desc)}</span></div>`;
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
      } else if (isShooter) {
        const level = this.core.specialLevel;
        const specialStats = getSpecialLevelStats(level);
        const maxed =
          level >= SPECIAL_LEVELS.length || specialStats.xpToNext === null;
        const upgrades = this.core.specialUpgrades.flatMap((id) => {
          const found = SPECIAL_UPGRADES.find((item) => item.id === id);
          return found ? [found] : [];
        });
        renderProgress(
          level,
          SPECIAL_LEVELS.length,
          this.core.specialXp,
          maxed ? null : specialStats.xpToNext,
          "经验",
        );
        const rows: [string, string][] = [
          [lbl("trident", "强化穿透"), `+${specialStats.pierceBonus}`],
          [lbl("bird", "飞行"), specialStats.infiniteFlight ? "无限" : "有限"],
        ];
        specialEl.innerHTML = renderRows(rows);
        if (specialUpgradesTitle)
          specialUpgradesTitle.textContent =
            `当前升级 (${upgrades.length}/${SPECIAL_UPGRADES.length})`;
        if (specialUpgradesList)
          specialUpgradesList.innerHTML = upgrades.length
            ? upgrades
                .map(
                  (upgrade) =>
                    `<div class="special-upgrade"><span class="su-name">${upgrade.name}</span><span class="su-desc">${upgrade.desc}</span></div>`,
                )
                .join("")
            : '<div class="special-upgrade-empty">尚未获得强化弹升级</div>';
      }
    }

    const tl = element("talent-list");
    const learned = Object.entries(p.upCounts).filter(([, lv]) => lv > 0);
    const talentTitle = document.getElementById("stat-talents-title");
    if (talentTitle)
      talentTitle.textContent = "已学天赋 · " + learned.length + " 项";
    if (!learned.length) {
      tl.innerHTML = '<div class="talent-empty">暂未习得任何天赋</div>';
    } else {
      // S2 修复：分类顺序**从已学卡派生**，不再写死四个旧分类。
      // 之前写死 ["攻击","增幅","技能","防御"]，而射手卡的 cat 是槽位名
      //（核心/标记/距离/生存/脱离/机动），导致 18 张新卡一张都不显示——
      // 数值其实生效，玩家却以为「天赋没用」。
      const KNOWN_CATS = ["攻击", "增幅", "技能", "防御"];
      const usedCats = [
        ...new Set(
          learned
            .map(([n]) => UPGRADES.find((item) => item.n === n)?.cat)
            .filter((c): c is string => !!c),
        ),
      ];
      const CAT_ORDER = [
        ...KNOWN_CATS.filter((c) => usedCats.includes(c)),
        ...usedCats.filter((c) => !KNOWN_CATS.includes(c)),
      ];
      let html = "";
      for (const cat of CAT_ORDER) {
        const inCat = learned.filter(([n]) => {
          const u = UPGRADES.find((item) => item.n === n);
          return u && u.cat === cat;
        });
        // Issue #46：组内按稀有度从低到高，同稀有度按等级从高到低
        const tierOf = (n: string) =>
          UPGRADES.find((item) => item.n === n)?.t ?? 0;
        inCat.sort((x, y) => tierOf(x[0]) - tierOf(y[0]) || y[1] - x[1]);
        if (!inCat.length) continue;
        const catIco = CAT_ICO[cat] ? renderTalentIcon(CAT_ICO[cat], "1.05em") : "";
        const catColor = CAT_COLOR[cat] || "#e8fbff";
        html += `<div class="talent-cat-group">`;
        html += `<div class="talent-cat-header" style="color:${catColor}">${catIco ? `${catIco} ` : ""}${esc(cat)} (${inCat.length})</div>`;
        html += `<div class="talent-cat-tags">`;
        for (const [n, lv] of inCat) {
          const u = UPGRADES.find((item) => item.n === n)!;
          const chainLayer = chainDisplayLayer(u, UPGRADES);
          const displayTier = displayTalentTier(u, UPGRADES);
          const suffix =
            u.max > 1
              ? ` Lv.${lv}`
              : chainLayer
                ? ` L${chainLayer}`
                : "";
          html += `<span class="talent-tag t${displayTier}" data-n="${esc(n)}">${renderTalentIcon(u.ico, "1.05em")} ${esc(n)}${esc(suffix)}</span>`;
        }
        html += `</div></div>`;
      }
      tl.innerHTML = html;
    }

    const tooltip = document.getElementById("talent-tooltip");
    const stage = document.getElementById("stage");
    const statsOverlay = document.getElementById("ov-stats");

    const updateTooltipPosition = (e: MouseEvent) => {
      if (!tooltip || !stage) return;
      const stageRect = stage.getBoundingClientRect();
      const ttWidth = tooltip.offsetWidth || 260;
      const ttHeight = tooltip.offsetHeight || 180;

      let x = e.clientX - stageRect.left + 16;
      let y = e.clientY - stageRect.top + 16;

      if (x + ttWidth > stageRect.width - 8) {
        x = e.clientX - stageRect.left - ttWidth - 16;
      }
      if (y + ttHeight > stageRect.height - 8) {
        y = e.clientY - stageRect.top - ttHeight - 16;
      }
      if (x < 8) x = 8;
      if (y < 8) y = 8;

      tooltip.style.left = `${x}px`;
      tooltip.style.top = `${y}px`;
    };

    const renderTooltip = (tag: HTMLElement) => {
      if (!tooltip) return;
      const u = UPGRADES.find((item) => item.n === tag.dataset.n)!;
      const lv = p.upCounts[u.n] || 0;
      const desc =
        u.n === "连闪"
          ? lianShanDesc(this.core.warriorStyle)
          : u.dyn
            ? u.dyn(p)
            : u.d;
      const curDesc =
        u.n === "连闪"
          ? this.core.warriorStyle === "katana"
            ? "冲刺后 2 秒锐势：暴击率与暴击伤害 +30%"
            : "冲刺后 2 秒内下一刀视为重斩"
          : u.cur
            ? u.cur(p)
            : desc;
      const catColor = CAT_COLOR[u.cat] || "#57e6ff";
      const chainLayer = chainDisplayLayer(u, UPGRADES);
      const displayTier = displayTalentTier(u, UPGRADES);
      // 一次性天赋（max 1）不显示等级与「当前等级生效效果」：
      // 二者对 max 1 的卡是重复信息，机制说明已包含全部内容。
      const showLevel = u.max > 1;

      tooltip.className = `talent-tooltip tt-t${displayTier}`;
      tooltip.innerHTML = `
        <div class="tt-header">
          <span class="tt-ico">${renderTalentIcon(u.ico, "1em")}</span>
          <div class="tt-title-wrap">
            <div class="tt-name t${displayTier}">${esc(u.n)}</div>
            <div class="tt-sub">
              <span class="tt-tier t${displayTier}">${esc(TIERS[displayTier])}</span>
              <span class="tt-cat" style="color:${catColor}">[${esc(u.cat)}${chainLayer ? ` · L${chainLayer}` : ""}]</span>
              ${showLevel ? `<span class="tt-lvl">Lv.${lv} / ${u.max}</span>` : ""}
            </div>
          </div>
        </div>
        <div class="tt-divider"></div>
        <div class="tt-section">
          <div class="tt-label">天赋机制说明</div>
          <div class="tt-desc">${replaceEmojisWithIcons(desc)}</div>
        </div>
        ${
          showLevel
            ? `<div class="tt-cur-box">
                 <div class="tt-label">当前等级生效效果 (Lv.${lv})</div>
                 <div class="tt-cur-val">${replaceEmojisWithIcons(curDesc)}</div>
               </div>`
            : ""
        }
        ${
          lv < u.max
            ? `<div class="tt-next-box">
                 <div class="tt-label">下级提升预览</div>
                 <div class="tt-next-val">${replaceEmojisWithIcons(u.pv(p))}</div>
               </div>`
            : ""
        }
      `;
      tooltip.classList.remove("hidden");
    };

    const hideTooltip = () => {
      if (tooltip) tooltip.classList.add("hidden");
    };

    /**
     * Issue #96（M2-2）：触屏没有 mouseleave，「点开就关不掉」。
     *
     * 分工：
     * - 鼠标：沿用 hover 展开（onmouseover/mousemove/mouseleave），不动 PC 手感；
     * - 触控/笔：pointerdown 切换（点开 / 再点收起 / 点空白收起），并跳过随后的 click。
     * `shownTag` 只在 pointerdown 与 click 里写，hover 不写——否则 PC 上「鼠标已经展开 + 点击」
     * 会立刻命中同一条而被误判成收起。
     */
    let shownTag: HTMLElement | null = null;
    let skipNextClick = false;
    const isVisible = () =>
      tooltip !== null && !tooltip.classList.contains("hidden");
    const tagOf = (target: EventTarget | null) =>
      target instanceof Element
        ? target.closest<HTMLElement>("span[data-n]")
        : null;
    const clearActive = () => {
      tl.querySelectorAll(".talent-tag.active").forEach((el) =>
        el.classList.remove("active"),
      );
    };
    const closeTooltip = () => {
      shownTag = null;
      clearActive();
      hideTooltip();
    };
    const showTag = (sp: HTMLElement, e: MouseEvent) => {
      clearActive();
      sp.classList.add("active");
      renderTooltip(sp);
      updateTooltipPosition(e);
      shownTag = sp;
    };
    /** 触屏的确定性开关：点开、再点收起，都与「当前展示的是不是这一条」比较 */
    const toggleTag = (sp: HTMLElement, e: MouseEvent) => {
      if (shownTag === sp && isVisible()) closeTooltip();
      else showTag(sp, e);
    };

    tl.onmouseover = (e) => {
      const sp = tagOf(e.target);
      if (!sp) {
        hideTooltip();
        return;
      }
      clearActive();
      sp.classList.add("active");
      renderTooltip(sp);
      updateTooltipPosition(e);
    };

    tl.onmousemove = (e) => {
      const sp = tagOf(e.target);
      if (sp && isVisible()) updateTooltipPosition(e);
    };

    tl.onmouseleave = () => {
      clearActive();
      hideTooltip();
      shownTag = null;
    };

    tl.onpointerdown = (e) => {
      // 鼠标交给 hover 逻辑，避免 PC 上点一下就收起
      if (e.pointerType === "mouse") return;
      // 触控本轮由这里决定开关，随后的 click 不再重复处理
      skipNextClick = true;
      const sp = tagOf(e.target);
      if (!sp) {
        closeTooltip();
        return;
      }
      toggleTag(sp, e as unknown as MouseEvent);
    };

    tl.onclick = (e) => {
      if (skipNextClick) {
        skipNextClick = false;
        return;
      }
      const sp = tagOf(e.target);
      if (!sp) {
        closeTooltip();
        return;
      }
      // 鼠标点击同样支持切换（无 hover 能力的设备走不到这里，但有键盘/辅助技术在）
      toggleTag(sp, e);
    };

    /*
     * 点属性面板空白处收起：触屏上浏览器补发的 mouseover 不可靠，
     * 这里用 pointerdown（鼠标/触摸都触发）做确定性关闭。
     */
    if (statsOverlay)
      statsOverlay.onpointerdown = (e) => {
        const inside =
          e.target instanceof Element &&
          e.target.closest("#talent-list span[data-n]") !== null;
        if (!inside) closeTooltip();
      };
  }
}
