import { isDomain } from "../game/core/DomainSystem";
import type { GameCore } from "../game/core/GameCore";
import { tutorialGemStep, tutorialTotalSteps } from "../game/core/TutorialSystem";
import type {
  MageWeapon,
  ShooterWeapon,
  WarriorStyle,
} from "../game/core/types";
import { CHANGELOG, CURRENT_VERSION } from "../game/data/changelog";
import { DOMAIN_UNLOCK_LEVELS } from "../game/data/domain";
import { DOMAIN_TUTORIAL_STEPS as DS } from "../game/data/domainTutorial";
import { keyLabel } from "../game/data/keybindings";
import { statBase } from "../game/data/stats";
import {
  TUTORIAL_NEXT_KEY,
  TUTORIAL_SKIP_KEY,
  markTutorialSeen,
  tutorialSeen,
} from "../game/data/tutorialState";
import { element } from "./dom";
import { esc, replaceEmojisWithIcons } from "./icons";
import { hide, show } from "./uiShared";

const START_BUTTON_IDS = [
  "btn-start",
  "btn-pick-shooter",
  "btn-pick-mage",
  "btn-pick-warrior",
] as const;

export class StartMenuUI {
  private tutorialPickOpen = false;
  private shooterPickMode: "start" | "tutorial" = "start";
  private magePickMode: "start" | "tutorial" = "start";
  private magePickOpen = false;
  private warriorPickMode: "start" | "tutorial" = "start";
  private tutorialHudEl: HTMLElement | null = null;
  private tutorialSig = "";

  constructor(
    private readonly core: GameCore,
    private readonly onOpenSettings: () => void,
  ) {}

  bind(): void {
    // v99：主界面只保留「开始游戏」，职业在二级界面选择。
    // 职业必须在 startGame 里先定，否则 openLevelPanel 会按上一个职业抽第一批卡。
    element("btn-start").onclick = () => this.openProfessionPick();
    element("btn-pick-shooter").onclick = () =>
      this.startProfession("shooter");
    element("btn-shooter-charged").onclick = () =>
      this.chooseShooterWeapon("charged");
    element("btn-shooter-laser").onclick = () =>
      this.chooseShooterWeapon("laser");
    element("btn-shooter-missile").onclick = () =>
      this.chooseShooterWeapon("missile");
    element("btn-shooter-weapon-back").onclick = () => {
      hide("ov-shooter-weapon");
      show(
        this.shooterPickMode === "start" ? "ov-prof-pick" : "ov-tutorial-pick",
      );
    };
    element("btn-pick-mage").onclick = () => this.startProfession("mage");
    element("btn-mage-arcane").onclick = () => this.chooseMageWeapon("arcane");
    element("btn-mage-domain").onclick = () => this.chooseMageWeapon("domain");
    element("btn-mage-weapon-back").onclick = () => this.closeMageWeapon();
    element("btn-pick-warrior").onclick = () => this.openWarriorStyle("start");
    element("btn-prof-pick-back").onclick = () => this.closeProfessionPick();
    this.renderProfessionStats();
    element("btn-warrior-katana").onclick = () =>
      this.chooseWarriorStyle("katana");
    element("btn-warrior-greatsword").onclick = () =>
      this.chooseWarriorStyle("greatsword");
    element("btn-warrior-style-back").onclick = () =>
      this.backFromWarriorStyle();
    // Issue #55：开始界面版本号 + 更新日志面板
    element("start-version").textContent =
      `Pixel Rogue · ${CURRENT_VERSION} · 试玩版`;
    element("btn-tutorial").onclick = () => this.openTutorialPick();
    element("btn-tutorial-shooter").onclick = () =>
      this.startTutorialFor("shooter");
    element("btn-tutorial-mage").onclick = () => this.startTutorialFor("mage");
    element("btn-tutorial-warrior").onclick = () =>
      this.openWarriorStyle("tutorial");
    element("btn-tutorial-pick-back").onclick = () => this.closeTutorialPick();
    element("btn-tutorial-skip").onclick = () => this.skipTutorial();
    element("btn-tutorial-next").onclick = () => this.core.advanceTutorial();
    element("btn-tutorial-stats").onclick = () => {
      if (
        this.core.tutorialMode &&
        isDomain(this.core) &&
        this.core.tutorialStep === DS.growth &&
        this.core.state === "play"
      )
        this.core.toggleStats();
    };
    element("btn-tutorial-start").onclick = () => this.finishTutorialRun();
    element("btn-changelog").onclick = () => {
      element("changelog-list").innerHTML = CHANGELOG.map(
        (e) =>
          `<div class="cl-entry"><div class="cl-head">${esc(e.version)} · ${esc(e.date)} · ${replaceEmojisWithIcons(e.title)}</div><ul>${e.items
            .map((it) => `<li>${replaceEmojisWithIcons(it)}</li>`)
            .join("")}</ul></div>`,
      ).join("");
      show("ov-changelog");
    };
    element("btn-changelog-close").onclick = () => hide("ov-changelog");
    element("btn-start-settings").onclick = () => this.onOpenSettings();
    this.enableStartButtons();
  }

  enableStartButtons(): void {
    for (const id of START_BUTTON_IDS) {
      const button = element(id) as HTMLButtonElement;
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  }

  hideOverlays(includeChangelog = false): void {
    const ids = [
      "ov-prof-pick",
      "ov-tutorial-pick",
      "ov-warrior-style",
      "ov-shooter-weapon",
      "ov-mage-weapon",
    ];
    if (includeChangelog) ids.unshift("ov-changelog");
    ids.forEach(hide);
  }

  showStart(): void {
    show("ov-start");
    this.enableStartButtons();
  }

  hideStart(): void {
    hide("ov-start");
  }

  resetState(): void {
    this.tutorialPickOpen = false;
    this.magePickOpen = false;
    this.tutorialHudEl?.classList.add("hidden");
    this.tutorialSig = "";
  }

  isOverlayOpen(): boolean {
    return this.tutorialPickOpen || this.magePickOpen;
  }

  dismissOverlay(): boolean {
    if (this.magePickOpen) {
      this.closeMageWeapon();
      return true;
    }
    if (this.tutorialPickOpen) {
      this.closeTutorialPick();
      return true;
    }
    return false;
  }

  /** v99：主界面「开始游戏」进入二级职业选择。 */
  private openProfessionPick(): void {
    if (this.core.state !== "start") return;
    hide("ov-start");
    show("ov-prof-pick");
  }

  private closeProfessionPick(): void {
    hide("ov-prof-pick");
    show("ov-start");
  }

  /** 职业卡属性与 statBase 同源，数值调整后不会与卡片说明漂移。 */
  private renderProfessionStats(): void {
    const domainUnlocks = document.getElementById("domain-weapon-unlocks");
    if (domainUnlocks)
      domainUnlocks.textContent = `武器Lv.${DOMAIN_UNLOCK_LEVELS.slash}解锁空间斩，Lv.${DOMAIN_UNLOCK_LEVELS.void}解锁无量空处；领域值独立强化伤害、控制与辅助效果。`;
    document
      .querySelectorAll<HTMLElement>("[data-prof][data-stat]")
      .forEach((el) => {
        const prof = el.dataset.prof as "shooter" | "mage" | "warrior";
        const stat = el.dataset.stat;
        const base = statBase(prof, "katana");
        if (prof === "warrior" && stat === "damage") {
          el.textContent = `${base.damage} / ${statBase("warrior", "greatsword").damage}`;
          return;
        }
        const value =
          stat === "maxhp"
            ? base.maxhp
            : stat === "speed"
              ? base.speed
              : stat === "damage"
                ? base.damage
                : stat === "defense"
                  ? ((base as { defense?: number }).defense ?? 0)
                  : 0;
        el.textContent =
          stat === "defense" && !value ? "—" : String(value);
      });
  }

  /** 首次选职业自动进入教程；已看过的职业直接正式开局。 */
  private startProfession(
    prof: "shooter" | "mage" | "warrior",
    warriorStyle?: WarriorStyle,
    shooterWeapon?: ShooterWeapon,
    mageWeapon?: MageWeapon,
  ): void {
    if (prof === "mage" && !mageWeapon) {
      this.openMageWeapon("start");
      return;
    }
    if (prof === "shooter" && !shooterWeapon) {
      this.openShooterWeapon("start");
      return;
    }
    if (prof === "warrior" && !warriorStyle) {
      this.openWarriorStyle("start");
      return;
    }
    if (tutorialSeen(prof, mageWeapon))
      this.core.startGame(prof, warriorStyle, shooterWeapon, mageWeapon);
    else this.core.startTutorial(prof, warriorStyle, shooterWeapon, mageWeapon);
  }

  private openMageWeapon(mode: "start" | "tutorial"): void {
    this.magePickMode = mode;
    this.magePickOpen = true;
    hide(mode === "start" ? "ov-prof-pick" : "ov-tutorial-pick");
    show("ov-mage-weapon");
  }

  private closeMageWeapon(): void {
    this.magePickOpen = false;
    hide("ov-mage-weapon");
    show(this.magePickMode === "start" ? "ov-prof-pick" : "ov-tutorial-pick");
  }

  private chooseMageWeapon(weapon: MageWeapon): void {
    this.magePickOpen = false;
    hide("ov-mage-weapon");
    if (this.magePickMode === "tutorial")
      this.startTutorialFor("mage", undefined, undefined, weapon);
    else this.startProfession("mage", undefined, undefined, weapon);
  }

  private openShooterWeapon(mode: "start" | "tutorial"): void {
    this.shooterPickMode = mode;
    hide(mode === "start" ? "ov-prof-pick" : "ov-tutorial-pick");
    show("ov-shooter-weapon");
  }

  private chooseShooterWeapon(weapon: ShooterWeapon): void {
    hide("ov-shooter-weapon");
    if (this.shooterPickMode === "tutorial")
      this.startTutorialFor("shooter", undefined, weapon);
    else this.startProfession("shooter", undefined, weapon);
  }

  private openWarriorStyle(mode: "start" | "tutorial"): void {
    this.warriorPickMode = mode;
    hide(mode === "start" ? "ov-prof-pick" : "ov-tutorial-pick");
    show("ov-warrior-style");
  }

  private closeWarriorStyle(): void {
    hide("ov-warrior-style");
  }

  /** 流派返回：回到打开它的上一层，而不是透出两层按钮。 */
  private backFromWarriorStyle(): void {
    this.closeWarriorStyle();
    show(
      this.warriorPickMode === "start" ? "ov-prof-pick" : "ov-tutorial-pick",
    );
  }

  private chooseWarriorStyle(style: WarriorStyle): void {
    this.closeWarriorStyle();
    hide("ov-tutorial-pick");
    this.tutorialPickOpen = false;
    if (this.warriorPickMode === "tutorial")
      this.startTutorialFor("warrior", style);
    else this.startProfession("warrior", style);
  }

  /** 开始界面的教程入口：选择要练习的职业，可重看。 */
  private openTutorialPick(): void {
    if (this.core.state !== "start") return;
    this.tutorialPickOpen = true;
    show("ov-tutorial-pick");
  }

  private closeTutorialPick(): void {
    this.tutorialPickOpen = false;
    hide("ov-tutorial-pick");
  }

  private startTutorialFor(
    prof: "shooter" | "mage" | "warrior",
    warriorStyle?: WarriorStyle,
    shooterWeapon?: ShooterWeapon,
    mageWeapon?: MageWeapon,
  ): void {
    if (prof === "mage" && !mageWeapon) {
      this.openMageWeapon("tutorial");
      return;
    }
    if (prof === "shooter" && !shooterWeapon) {
      this.openShooterWeapon("tutorial");
      return;
    }
    this.closeTutorialPick();
    this.core.startTutorial(prof, warriorStyle, shooterWeapon, mageWeapon);
  }

  /** 教程内跳过 / 完成后开始正式战斗；两者都记该职业已看。 */
  private skipTutorial(): void {
    this.completeTutorial();
  }

  private finishTutorialRun(): void {
    this.completeTutorial();
  }

  /** 教程快捷键：F 下一步 / 完成后开始正式战斗，X 跳过；返回 true 表示已消费该按键。 */
  handleTutorialKey(key: string): boolean {
    if (!this.core.tutorialMode || this.core.state !== "play") return false;
    const prof = this.core.tutorialProf ?? this.core.prof;
    const total = tutorialTotalSteps(prof, this.core.mageWeapon);
    const kb = this.core.keybinds;
    if (
      [kb.up, kb.down, kb.left, kb.right, kb.dash, kb.pause, kb.stats].includes(
        key,
      )
    )
      return false;
    // 教程已完成、等待「开始正式战斗」：F 直接正式开局。
    if (this.core.tutorialStep >= total) {
      if (key === TUTORIAL_NEXT_KEY) {
        this.finishTutorialRun();
        return true;
      }
      return false;
    }
    if (key === TUTORIAL_NEXT_KEY) {
      if (!this.core.tutorialStepReady) return false;
      return this.core.advanceTutorial();
    }
    if (key === TUTORIAL_SKIP_KEY) {
      this.skipTutorial();
      return true;
    }
    return false;
  }

  private completeTutorial(): void {
    if (!this.core.tutorialMode) return;
    const prof = this.core.tutorialProf ?? this.core.prof;
    if (prof !== "common") markTutorialSeen(prof, this.core.mageWeapon);
    this.tutorialSig = "";
    this.core.finishTutorial();
  }

  /** 每帧同步练习场顶部的教程 HUD（不挡操作）。 */
  syncTutorial(): void {
    const hud =
      this.tutorialHudEl ??
      (this.tutorialHudEl = document.getElementById("tutorial-hud"));
    if (!hud) return;
    if (!this.core.tutorialMode) {
      if (!hud.classList.contains("hidden")) hud.classList.add("hidden");
      this.tutorialSig = "";
      return;
    }
    const prof = this.core.tutorialProf ?? this.core.prof;
    const step = this.core.tutorialStep;
    const total = tutorialTotalSteps(prof, this.core.mageWeapon);
    const kb = this.core.keybinds;
    const sig = `${prof}:${this.core.mageWeapon}:${step}:${this.core.tutorialStepReady ? 1 : 0}:${kb.up}:${kb.down}:${kb.left}:${kb.right}:${kb.dash}:${kb.stats}`;
    if (sig === this.tutorialSig) return;
    this.tutorialSig = sig;
    hud.classList.remove("hidden");
    const content = this.tutorialContent(prof, step);
    const course = isDomain(this.core) ? "领域师教程" : "新手教程";
    element("tutorial-step").textContent =
      step >= total
        ? course
        : `${course} · ${step + 1} / ${total}${this.core.tutorialStepReady ? " · 已达成" : ""}`;
    element("tutorial-title").textContent = content.title;
    element("tutorial-body").textContent = content.body;
    element("btn-tutorial-next").classList.toggle(
      "hidden",
      !(this.core.tutorialStepReady && step < total),
    );
    element("btn-tutorial-stats").classList.toggle(
      "hidden",
      !(isDomain(this.core) && step === DS.growth),
    );
    element("btn-tutorial-skip").classList.toggle("hidden", step >= total);
    element("btn-tutorial-start").classList.toggle("hidden", step < total);
  }

  private tutorialContent(
    prof: string,
    step: number,
  ): { title: string; body: string } {
    const kb = this.core.keybinds;
    if (step === 0)
      return {
        title: "移动",
        body: `用 ${keyLabel(kb.up)} / ${keyLabel(kb.left)} / ${keyLabel(kb.down)} / ${keyLabel(kb.right)} 移动（方向键始终可用）。`,
      };
    if (step === 1)
      return {
        title: "冲刺",
        body: `按 ${keyLabel(kb.dash)} 冲刺。冲刺期间短暂无敌，被围住时用来脱身。`,
      };
    if (isDomain(this.core)) {
      if (step === DS.field)
        return {
          title: "领域 · 持续吸入与伤害",
          body: "靠近木桩，领域会自动落在最近目标附近。观察至少三次持续伤害：吸入途中和中心都会受伤，紫色血条闪动表示实际命中。",
        };
      if (step === DS.collapse)
        return {
          title: "三域收拢 · 黑洞命中",
          body: "等三片领域向目标收拢，观察黑洞形成爆发命中木桩。正式对局中，每次形成爆发实际命中才得 1 点武器经验；空落和后续伤害不计。本练习不授经验。",
        };
      if (step === DS.slash)
        return {
          title: `空间斩 · 临时演示 Lv.${DOMAIN_UNLOCK_LEVELS.slash}`,
          body: `已临时解锁空间斩。靠近木桩，观察领域内每个目标身上反复出现刀光；实际连续命中五轮后可继续。正式对局从武器 Lv.${DOMAIN_UNLOCK_LEVELS.slash} 解锁。`,
        };
      if (step === DS.void)
        return {
          title: `无量空处 · 临时演示 Lv.${DOMAIN_UNLOCK_LEVELS.void}`,
          body: "观察深空领域展开：信息灌满后，木桩会出现青白停滞标记，行动与牵引暂停，恢复后继续吸入。精英停滞更短，Boss 免疫硬控。",
        };
      if (step === DS.growth)
        return {
          title: "领域值与两种成长",
          body: `按 ${keyLabel(kb.stats)} 或点“查看属性”，再关闭面板继续。领域值从 100 起，上限 200，独立增强伤害、牵引与控制。脚下从上到下是冲刺、领域数量、武器经验；人物经验来自经验球。`,
        };
      if (step === DS.gems)
        return {
          title: "人物经验 · 拾取经验球",
          body: "走近地上的经验球。正式对局中它提升人物等级和属性点；黑洞命中积累的是另一条武器经验。领域师每升人物等级，基础伤害 +0.4、领域值 +0.5。",
        };
      return {
        title: "领域师教程完成",
        body: "三域收拢、黑洞命中、空间斩与无量已练习完毕。点击开始正式战斗，将以领域武器 Lv.1 开局；教程的临时升级和练习数据不会带入。",
      };
    }
    if (step === 2)
      return {
        title: "自动攻击",
        body: "靠近敌人就会自动出手，不需要按键。",
      };
    if (step === 3) {
      if (prof === "mage")
        return {
          title: "元素法阵",
          body: "法阵会自动落在最近的可见敌人身上，移动也可以正常施法；试着让一次法阵命中至少 2 个木桩。",
        };
      if (prof === "warrior")
        return {
          title: "贴身挥砍",
          body: "贴近敌人自动挥砍，扇形内所有敌人一起受伤；离得越近越容易打满。试着一次命中至少 2 个木桩。",
        };
      if (this.core.shooterWeapon === "missile")
        return {
          title: "重型制导导弹",
          body: "导弹自动制导并范围爆破，可以边移动边发射。每第 3 轮按已学天赋加入蜂群与离子；成长按主弹有效命中计算。试着保持远距，完成 3 轮主弹有效命中；教程不获得武器经验。",
        };
      if (this.core.shooterWeapon === "laser")
        return {
          title: "连续切割束",
          body: "激光自动锁定目标，可以边移动边照射；横向走位把敌人串成一线。每轮照射后短暂回充，主光束有效照射让武器成长。试着保持远距，照射木桩累计 2 秒。",
        };
      return {
        title: "强化弹",
        body: "保持距离输出。默认每 4 发自动变成强化弹；命中会填充角色下方的强化弹经验条，升级解锁新形态。快速装填 / 超载装填提升穿透与穿透伤害，不改变发射节奏。试着打出 3 发强化弹。",
      };
    }
    if (prof === "warrior" && step === 4) {
      return this.core.warriorStyle === "katana"
        ? {
            title: "流",
            body: "你的核心是「流」：连续命中叠层，提升居合伤害；练习场先给 L1，试着叠满 5 层。",
          }
        : {
            title: "重斩",
            body: "大剑自带重斩：每第 3 次挥砍重击，范围 +50%。破甲→剑气→裂地会依次强化它；试着打出一次重斩。",
          };
    }
    if (step === tutorialGemStep(prof, this.core.mageWeapon))
      return {
        title: "经验球",
        body: "地上有一颗经验球，走过去即可拾取。正式战斗中清完怪也会掉落，升级和波末会给你属性 / 天赋选择。",
      };
    return {
      title: "教程完成",
      body: "准备好了，按 F 或点击按钮开始正式战斗。",
    };
  }
}
