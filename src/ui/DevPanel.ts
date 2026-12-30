import {
  canDevEquipKatana, canDevSetKatanaLevel, devEquipKatanaArt, devFillKatanaIai,
  devSetKatanaLevel, devSetKatanaTrialEnergy, devToggleKatanaDual, devTryKatanaPair,
} from "../game/core/KatanaProgression";
import { canDevEquipShadow, devLearnShadowAdvance } from "../game/core/TalentSystem";
import { SHADOW_ADVANCED, SHADOW_ULTIMATES, SPEED_ULTIMATES } from "../game/data/talents/warrior";
import { WARRIOR_BALANCE } from "../game/data/warriorBalance";
import { actionLabel, currentInput } from "./inputHints";
import { KATANA_THRESHOLDS, katanaLevel } from "../game/data/katanaGrowth";
import { SHADOW_ARTS, isKatanaRun, isShadowPrimary, SHADOW_CORE } from "../game/data/katanaRework";
import { createLaserState } from "../game/data/laser";
import { isDomain } from '../game/core/DomainSystem';
import { DOMAIN_UNLOCK_LEVELS } from '../game/data/domain';
import type { GameCore } from "../game/core/GameCore";
import { mageElementPickSlots } from "../game/core/MageProgressionSystem";
import {
  UPGRADES,
  chainDisplayLayer,
  displayTalentTier,
  TIER_COLOR,
} from "../game/data/talents";
import {
  MAGE_ELEMENTS,
  MAGE_REACTIONS,
  MAGE_STAFF_UPGRADES,
} from "../game/data/elementalMage";
import type {
  MageElement,
  MageReactionId,
  MageUpgradeId,
} from "../game/data/elementalMage";
import type { Talent } from "../game/core/types";
import { esc, renderTalentIcon } from "./icons";

/**
 * 开发者作弊面板（**仅 DEV 构建**）。
 *
 * 用途：测试时随时学习任意天赋、加属性次数、快速重开，不用等波次发放。
 * 边界：
 * - `GameScene` 只在 `import.meta.env.DEV` 下实例化，生产包既没有入口、
 *   也不会加载控制桥（与 AGENTS「生产不得暴露控制接口」一致）。
 * - 残影进阶仅在 DEV 放开选卡时机，与正常学习共用天赋应用及属性投影。
 * - 面板自己的 `prereq` 仍检查职业/战士流派、前置、互斥和变体组，避免点到
 *   另一流派的卡；仅属性次数等数值校验被绕过，用于开发环境组合测试。
 */
const GROUPS: { key: string; label: string }[] = [
  { key: "shooter", label: "射手" },
  { key: "mage", label: "法师" },
  { key: "warrior", label: "战士" },
];

/** 面板控件不应吞掉 WASD；方向键/回车仍由下拉框本地处理。 */
const MOVE_KEYS = new Set(["w", "a", "s", "d", "W", "A", "S", "D"]);
const stopNonMovement = (event: KeyboardEvent) => {
  if (!MOVE_KEYS.has(event.key)) event.stopPropagation();
};

const el = (tag: string, style: string, text = ""): HTMLElement => {
  const e = document.createElement(tag);
  e.style.cssText = style;
  if (text) e.textContent = text;
  return e;
};

export class DevPanel {
  private root: HTMLDivElement | null = null;
  private body: HTMLDivElement | null = null;
  /** 面板打开时轮询「已学数量」的签名，正常游玩选卡也能实时反映 */
  private timer: ReturnType<typeof setInterval> | null = null;
  private sig = "";
  private showingShadowControls = false;
  private currentKatanaLayout = "";
  /** 「起始波次」输入框的保留值（面板重开时还原） */
  private lastWave = 1;
  private readonly onKey = (e: KeyboardEvent) => {
    if (e.key === "F2") {
      e.preventDefault();
      this.toggle();
    }
  };

  constructor(private core: GameCore, private readonly refreshStats?: () => void) {
    window.addEventListener("keydown", this.onKey);
  }

  /** 场景销毁：摘掉快捷键并关闭面板 */
  dispose() {
    window.removeEventListener("keydown", this.onKey);
    this.close();
  }

  /** 关闭面板但**保留 F2 监听**（之前误用 dispose，导致只能开一次） */
  private close() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.root?.remove();
    this.root = null;
    this.body = null;
    this.sig = "";
  }

  private toggle() {
    if (this.root) this.close();
    else this.build();
  }

  private katanaLayout() {
    if (!canDevEquipKatana(this.core)) return "";
    if (this.core.startTalentPending) return "opening";
    const primary = isShadowPrimary(this.core.player.picks) ? "shadow" : "speed";
    const { devKatanaUltimate: trial, keybinds: kb, learnedUltimate } = this.core;
    return [primary, canDevEquipShadow(this.core), !!this.core.devKatanaDual, trial?.art, trial?.secondaryArt,
      learnedUltimate.secondaryArt, kb.ultimate, kb.secondaryUltimate, kb.finish, kb.secondaryFinish, currentInput()].join("|");
  }

  /** 双终极使用临时槽，真实选卡和主副顺序仍由本局核心决定。 */
  private buildKatanaTrial(root: HTMLElement) {
    const active = !!this.core.devKatanaDual;
    const trial = this.core.devKatanaUltimate;
    const shadowMain = isShadowPrimary(this.core.player.picks);
    const kb = this.core.keybinds;
    const panel = el("div", "border:1px solid " + (active ? "#8b75e6" : "#435780") +
      ";background:#151c32;border-radius:5px;padding:7px 8px;margin:2px 0 8px");
    const title = el("div", "display:flex;gap:6px;align-items:center;margin-bottom:5px");
    title.append(el("strong", "flex:1;color:#e4e6ff", "双修试装 · 极速 × 残影"),
      el("span", "color:" + (active ? "#67f2ca" : "#a6b6d6"), trial ? "六卡＋双终极" : active ? "六卡生效" : "未试装"));
    panel.appendChild(title);
    if (active) {
      panel.append(el("div", "color:#8eddfb", "雷光一闪　居合·残刃　居合·折返"),
        el("div", "color:#cfb4ff;margin-bottom:5px", "分身突斩　原路回斩　斩影"));
    }
    const row = el("div", "display:flex;gap:6px");
    const base = "padding:5px 3px;border-radius:3px;cursor:pointer;font:inherit;";
    const toggle = el("button", base + "flex:1.6;background:#362959;color:#f0e8ff;border:1px solid #8871d2",
      active ? "撤下试装" : "一键试装六卡");
    toggle.title = "仅本局战斗生效，换波保留，重开或读档后自动撤下";
    const refill = el("button", base + "flex:1;background:#17344b;color:#a6f1ff;border:1px solid #4183a0", "补满势");
    const tip = el("div", "color:#aebddc;margin-top:4px",
      this.core.startTalentPending ? "请先选任一太刀流派" : trial
        ? `试装 ${trial.art} ＋ ${trial.secondaryArt} · 撤下恢复所学和原能量`
        : "点组合试装六卡和双终极，不改所学与存档");
    tip.setAttribute("role", "status");
    const apply = (button: HTMLElement, action: () => string) => {
      button.blur();
      tip.textContent = action();
      if (this.core.state === "stats") this.refreshStats?.();
      this.render();
    };
    toggle.onclick = () => apply(toggle, () => devToggleKatanaDual(this.core));
    refill.onclick = () => apply(refill, () => devFillKatanaIai(this.core));
    row.append(toggle, refill);
    panel.append(row);
    if (!this.core.startTalentPending) {
      const primary = shadowMain ? SHADOW_ULTIMATES : SPEED_ULTIMATES;
      const secondary = shadowMain ? SPEED_ULTIMATES : SHADOW_ULTIMATES;
      panel.append(el("div", "margin:7px 0 4px;color:#c7d5f7",
        `主 [${actionLabel(kb, "ultimate")}] 收 [${actionLabel(kb, "finish")}] ${shadowMain ? "残影" : "极速"}　副 [${actionLabel(kb, "secondaryUltimate")}] 收 [${actionLabel(kb, "secondaryFinish")}] ${shadowMain ? "极速" : "残影"}`));
      const pairs = el("div", "display:grid;grid-template-columns:1fr 1fr;gap:4px");
      for (const main of primary) for (const sub of secondary) {
        const on = trial?.art === main.n && trial.secondaryArt === sub.n;
        const button = el("button", base + (on
          ? "border:1px solid #83ecd8;background:#153c43;color:#afffea"
          : "border:1px solid #536491;background:#212c49;color:#dee6ff"), `${main.n} ＋ ${sub.n}`);
        button.setAttribute("aria-pressed", String(on));
        button.title = `临时试装主终极${main.n}、副终极${sub.n}，补满共享能量`;
        button.onclick = () => apply(button, () => shadowMain
          ? devTryKatanaPair(this.core, sub.n, main.n) : devTryKatanaPair(this.core, main.n, sub.n));
        pairs.appendChild(button);
      }
      panel.appendChild(pairs);
      if (trial) {
        const energy = el("div", "display:flex;gap:4px;align-items:center;margin-top:6px");
        energy.append(el("span", "color:#ffdb84", "试装能量"));
        for (const n of [0, 1, 2] as const) {
          const amount = n * WARRIOR_BALANCE.ultimate.cost;
          const button = el("button", base + "flex:1;border:1px solid #75633c;color:#ffe49b;background:#352d22", String(amount));
          button.setAttribute("aria-label", `试装能量设为 ${amount} 点`);
          button.onclick = () => apply(button, () => devSetKatanaTrialEnergy(this.core, n));
          energy.appendChild(button);
        }
        panel.appendChild(energy);
      }
    }
    panel.append(tip);
    root.appendChild(panel);
  }

  private build() {
    this.currentKatanaLayout = this.katanaLayout();
    this.showingShadowControls = canDevEquipShadow(this.core);
    const root = el(
      "div",
      "position:fixed;right:8px;top:8px;width:270px;max-height:82vh;overflow:auto;" +
        "background:rgba(8,12,24,.94);border:1px solid #3a4a7a;border-radius:4px;" +
        "padding:8px;color:#cfe0ff;font:11px/1.5 ui-monospace,Consolas,monospace;" +
        "z-index:200;box-shadow:0 4px 16px rgba(0,0,0,.5)",
    ) as HTMLDivElement;
    const head = el("div", "display:flex;align-items:center;gap:6px;margin-bottom:6px");
    head.appendChild(
      el("div", "flex:1;color:#7d8ec4;letter-spacing:1px", "DEV · 作弊面板"),
    );
    const close = el(
      "button",
      "background:#1d2440;color:#cfe0ff;border:1px solid #3a4a7a;border-radius:3px;padding:2px 6px;cursor:pointer",
      "关闭",
    );
    close.addEventListener("click", () => this.close());
    head.appendChild(close);
    root.appendChild(head);

    const tools = el("div", "display:flex;gap:6px;margin-bottom:6px");
    const mk = (label: string, fn: () => void) => {
      const b = el(
        "button",
        "flex:1;background:#1d2440;color:#cfe0ff;border:1px solid #3a4a7a;border-radius:3px;padding:3px 4px;cursor:pointer",
        label,
      );
      b.addEventListener("click", () => {
        fn();
        this.render();
      });
      tools.appendChild(b);
    };
    mk("属性 +5", () => {
      const core = this.core;
      if (core.state !== "play" || core.growth.legacy || core.tutorialMode) return;
      core.grantAttrPicks(5);
      if (core.bpMode === "rest") core.advanceRestChoices();
      else if (!core.bpMode) core.openAttrPanel();
      else if (core.bpMode === "attr") {
        if (core.wavePhase === "rest") core.saveRunCheckpoint();
        core.view.attr();
      }
    });
    mk("重开本局", () => {
      this.core.startGame(this.core.prof, this.core.warriorStyle, this.core.shooterWeapon, this.core.mageWeapon);
    });
    // 无敌：只影响 damagePlayer（DEV 门控），跨重开保留
    const god = el(
      "button",
      "flex:1;background:" +
        (this.core.devInvincible ? "#2a4a2a" : "#1d2440") +
        ";color:#cfe0ff;border:1px solid " +
        (this.core.devInvincible ? "#57e86b" : "#3a4a7a") +
        ";border-radius:3px;padding:3px 4px;cursor:pointer",
      "无敌：" + (this.core.devInvincible ? "开" : "关"),
    ) as HTMLButtonElement;
    god.addEventListener("click", () => {
      this.core.devInvincible = !this.core.devInvincible;
      god.textContent = "无敌：" + (this.core.devInvincible ? "开" : "关");
      god.style.background = this.core.devInvincible ? "#2a4a2a" : "#1d2440";
      god.style.borderColor = this.core.devInvincible ? "#57e86b" : "#3a4a7a";
    });
    tools.appendChild(god);
    root.appendChild(tools);

    // 允许复活（仅 DEV）：死亡自动按当前波满血复活，保留构筑。
    const tools2 = el("div", "display:flex;gap:6px;margin-bottom:6px");
    const revive = el(
      "button",
      "flex:1;background:" +
        (this.core.devRevive ? "#2a4a2a" : "#1d2440") +
        ";color:#cfe0ff;border:1px solid " +
        (this.core.devRevive ? "#57e86b" : "#3a4a7a") +
        ";border-radius:3px;padding:3px 4px;cursor:pointer",
      "复活：" + (this.core.devRevive ? "开" : "关"),
    ) as HTMLButtonElement;
    revive.addEventListener("click", () => {
      this.core.devRevive = !this.core.devRevive;
      revive.textContent = "复活：" + (this.core.devRevive ? "开" : "关");
      revive.style.background = this.core.devRevive ? "#2a4a2a" : "#1d2440";
      revive.style.borderColor = this.core.devRevive ? "#57e86b" : "#3a4a7a";
    });
    tools2.appendChild(revive);
    const clearTalents = el(
      "button",
      "flex:1;background:#3a2020;color:#ffb4b4;border:1px solid #7a3a3a;border-radius:3px;padding:3px 4px;cursor:pointer",
      "清空天赋",
    );
    clearTalents.title = "清空已学天赋，保留属性 / 等级 / 强化箭";
    clearTalents.addEventListener("click", () => {
      this.core.devClearTalents();
      this.render();
    });
    tools2.appendChild(clearTalents);
    root.appendChild(tools2);

    const weapon=document.createElement('select');
    weapon.style.cssText='width:100%;margin-bottom:6px;background:#1d2440;color:#cfe0ff';
    const weapons=[['shooter:charged','射手 · 强化弹'],['shooter:laser','射手 · 激光'],['shooter:missile','射手 · 导弹'],
      ['mage:arcane','法师 · 元素使'],['mage:domain','法师 · 坍缩领域'],['warrior:katana','战士 · 太刀'],['warrior:greatsword','战士 · 大剑']] as const;
    for (const [value,label] of weapons) {const option=document.createElement('option');option.value=value;option.textContent=label;weapon.appendChild(option);}
    weapon.value=`${this.core.prof}:${this.core.prof==='mage'?this.core.mageWeapon:this.core.prof==='warrior'?this.core.warriorStyle:this.core.shooterWeapon}`;
    weapon.addEventListener('keydown',stopNonMovement);weapon.addEventListener('keyup',stopNonMovement);
    weapon.addEventListener('change',()=>{
      const choice=weapon.value;
      weapon.blur();
      if (choice==='mage:domain'||choice==='mage:arcane') this.core.startGame('mage',undefined,undefined,choice==='mage:domain'?'domain':'arcane');
      else if (choice==='warrior:katana'||choice==='warrior:greatsword') this.core.startGame('warrior',choice==='warrior:katana'?'katana':'greatsword');
      else this.core.startGame('shooter',undefined,choice==='shooter:laser'?'laser':choice==='shooter:missile'?'missile':'charged');
      this.close();this.build();
    });
    root.appendChild(weapon);

    // 起始波次：直接从第 N 波开打，避免每次都从 1 波刷上去。
    const waveRow = el(
      "div",
      "display:flex;gap:4px;margin-bottom:6px;align-items:center",
    ) as HTMLDivElement;
    waveRow.appendChild(el("span", "color:#7d8ec4", "起始波次"));
    const waveInput = document.createElement("input");
    waveInput.type = "number";
    waveInput.min = "1";
    waveInput.max = "999";
    waveInput.value = String(this.lastWave);
    waveInput.style.cssText =
      "width:56px;background:#0e1430;color:#cfe0ff;border:1px solid #3a4a7a;border-radius:3px;padding:2px 4px;font:11px ui-monospace,Consolas,monospace";
    // 输入数字不能被游戏当成选卡快捷键（GameScene 监听 window keydown）
    waveInput.addEventListener("keydown", (e) => e.stopPropagation());
    waveInput.addEventListener("keyup", (e) => e.stopPropagation());
    waveRow.appendChild(waveInput);
    const waveGo = el(
      "button",
      "flex:1;background:#1d2440;color:#cfe0ff;border:1px solid #3a4a7a;border-radius:3px;padding:3px 4px;cursor:pointer",
      "从该波开始",
    ) as HTMLButtonElement;
    waveGo.addEventListener("click", () => {
      this.lastWave = Math.max(1, Math.min(999, Number(waveInput.value) || 1));
      this.startAtWave(this.lastWave);
      this.render();
    });
    waveRow.appendChild(waveGo);
    root.appendChild(waveRow);

    // 直接跳上一波 / 下一波（保留当前构筑）。
    const waveBtns = el("div", "display:flex;gap:6px;margin-bottom:6px");
    const mkWave = (label: string, delta: number) => {
      const button = el(
        "button",
        "flex:1;background:#1d2440;color:#cfe0ff;border:1px solid #3a4a7a;border-radius:3px;padding:3px 4px;cursor:pointer",
        label,
      );
      button.addEventListener("click", () => this.jumpWave(delta));
      waveBtns.appendChild(button);
    };
    mkWave("← 上一波", -1);
    mkWave("下一波 →", 1);
    root.appendChild(waveBtns);

    // 武器 / 法杖阶段：按当前职业与武器显示对应控制。
    const katana = isKatanaRun(this.core) && !this.core.tutorialMode;
    if (katana || this.core.prof === "shooter" || isDomain(this.core)) {
      const specialRow = el(
        "div",
        "display:flex;gap:4px;margin-bottom:6px;align-items:center",
      ) as HTMLDivElement;
      specialRow.appendChild(el("span", "color:#7d8ec4", katana ? "太刀等级" : isDomain(this.core)?'坍缩领域':this.core.shooterWeapon === "laser" ? "激光" : this.core.shooterWeapon === "missile" ? "导弹" : "强化箭"));
      const specialSel = document.createElement("select");
      specialSel.style.cssText =
        "flex:1;background:#0e1430;color:#cfe0ff;border:1px solid #3a4a7a;border-radius:3px;padding:2px 4px;font:11px ui-monospace,Consolas,monospace";
      const maxLevel = katana ? KATANA_THRESHOLDS.length : 12;
      if (katana) specialSel.setAttribute("aria-label", "太刀等级");
      for (let i = 1; i <= maxLevel; i++) {
        const option = document.createElement("option");
        option.value = String(i);
        option.textContent = `Lv.${i}`;
        if (katana && !canDevSetKatanaLevel(this.core, i)) option.disabled = true;
        specialSel.appendChild(option);
      }
      specialSel.value = String(katana ? katanaLevel(this.core.katanaXp) : isDomain(this.core)?this.core.domain.level:this.core.shooterWeapon === "laser" ? this.core.laserLevel : this.core.shooterWeapon === "missile" ? this.core.missile.level : this.core.specialLevel);
      specialSel.addEventListener("keydown", stopNonMovement);
      specialSel.addEventListener("keyup", stopNonMovement);
      specialSel.addEventListener("change", () => specialSel.blur());
      specialRow.appendChild(specialSel);
      const specialGo = el(
        "button",
        "background:#1d2440;color:#cfe0ff;border:1px solid #3a4a7a;border-radius:3px;padding:2px 6px;cursor:pointer",
        "应用",
      );
      specialGo.title = katana ? '调级不发选卡，同级重播升级效果' : isDomain(this.core)?`Lv.${DOMAIN_UNLOCK_LEVELS.slash}固定斩击、Lv.${DOMAIN_UNLOCK_LEVELS.void}固定无量，其余等级获得基础升级；经验由黑洞落地命中获得`:'按阶段重建升级（L4 起每级 1 条）';
      specialGo.addEventListener("click", () => {
        if (katana) devSetKatanaLevel(this.core, Number(specialSel.value));
        else if (isDomain(this.core)) this.core.devSetDomainLevel(Number(specialSel.value));
        else if (this.core.shooterWeapon === "laser") this.core.devSetLaserLevel(Number(specialSel.value));
        else if (this.core.shooterWeapon === "missile") this.core.devSetMissileLevel(Number(specialSel.value));
        else this.core.devSetSpecialLevel(Number(specialSel.value));
        this.render();
      });
      specialRow.appendChild(specialGo);
      if (katana) {
        const max = el("button", specialGo.style.cssText, "满级");
        max.title = "直达满级，再点可重播扫光";
        max.addEventListener("click", () => {
          specialSel.value = String(maxLevel);
          specialGo.click();
        });
        specialRow.appendChild(max);
      }
      root.appendChild(specialRow);
      if (katana && this.currentKatanaLayout) this.buildKatanaTrial(root);
      if (katana && !this.core.devKatanaUltimate) {
        const row = el("div", "display:flex;gap:4px;align-items:center");
        row.appendChild(el("span", "color:#9fe1ff", `主终极 [${actionLabel(this.core.keybinds, "ultimate")}] 收招 [${actionLabel(this.core.keybinds, "finish")}]`));
        const feedback = el("div", "color:#c8a06a;margin:3px 0 6px", "直接学习主终极会补齐进阶，计入本局所学");
        feedback.setAttribute("role", "status");
        const arts = isShadowPrimary(this.core.player.picks) ? SHADOW_ARTS : ["神速", "千刃"] as const;
        for (const action of [...arts, "充满"] as const) {
          const button = el("button", specialGo.style.cssText + ";flex:1", action);
          button.title = action === "充满" ? "充满当前终极能量" : `补齐本流派前置，换装${action}并充满能量`;
          button.addEventListener("click", () => {
            feedback.textContent = devEquipKatanaArt(this.core, action);
            button.blur();
            if (this.core.state === "stats") this.refreshStats?.();
            this.render();
          });
          row.appendChild(button);
        }
        root.append(row, feedback);
      }
      if (isDomain(this.core)) {
        const valueRow=el('div','display:flex;gap:4px;margin-bottom:6px;align-items:center',`领域值 ${this.core.player.domainValue??100} / 200`);
        const boost=el('button','background:#1d2440;color:#cfe0ff;border:1px solid #3a4a7a','领域值 +10');
        boost.addEventListener('click',()=>{const value=Math.min(10,200-(this.core.player.domainValue??100));if (value<=0) return;
          this.core.attributePicks.push({stat:'domainValue',stage:'flat',value});this.core.recompute();
          valueRow.firstChild!.textContent=`领域值 ${this.core.player.domainValue??100} / 200`;});
        valueRow.appendChild(boost);root.appendChild(valueRow);
      }
    } else if (this.core.prof === "mage") {
      const c = this.core;
      // DEV 直接改元素/等级后，休整面板可能还停在旧的元素卡上：
      // 点击会因元素已持有而永远失败。清掉失效待选并重画当前面板。
      const resyncMagePanel = () => {
        while (c.mageElementPickPending && !mageElementPickSlots(c).length)
          c.mageElementPickPending = c.mageElementPickQueue.shift() ?? null;
        if (c.state !== "play" || c.bpMode !== "level") return;
        c.bpMode = null;
        c.slots = [];
        if (c.mageElementPickPending || c.pendingLevels > 0)
          c.openLevelPanel();
        else c.view.level();
      };
      const staffRow = el(
        "div",
        "display:flex;gap:4px;margin-bottom:6px;align-items:center",
      ) as HTMLDivElement;
      staffRow.appendChild(el("span", "color:#7d8ec4", "法杖"));
      const staffSel = document.createElement("select");
      staffSel.style.cssText =
        "flex:1;background:#0e1430;color:#cfe0ff;border:1px solid #3a4a7a;border-radius:3px;padding:2px 4px;font:11px ui-monospace,Consolas,monospace";
      for (let i = 1; i <= 12; i++) {
        const option = document.createElement("option");
        option.value = String(i);
        option.textContent = `Lv.${i}`;
        staffSel.appendChild(option);
      }
      staffSel.value = String(this.core.mageStaffLevel);
      staffSel.addEventListener("keydown", stopNonMovement);
      staffSel.addEventListener("keyup", stopNonMovement);
      staffSel.addEventListener("change", () => staffSel.blur());
      staffRow.appendChild(staffSel);
      const staffGo = el(
        "button",
        "background:#1d2440;color:#cfe0ff;border:1px solid #3a4a7a;border-radius:3px;padding:2px 6px;cursor:pointer",
        "应用",
      );
      staffGo.title = "按法杖等级预设重建（会覆盖下方自由勾选）";
      staffGo.addEventListener("click", () => {
        this.core.devSetStaffLevel(Number(staffSel.value));
        resyncMagePanel();
        this.close();
        this.build();
      });
      staffRow.appendChild(staffGo);
      root.appendChild(staffRow);

      // 自由配装：元素、当前轮盘、套装、六反应与全部法杖强化逐项开关。
      const devBox = el(
        "div",
        "display:flex;flex-direction:column;gap:4px;margin-bottom:6px",
      );
      devBox.appendChild(
        el(
          "div",
          "color:#7d8ec4;border-bottom:1px solid #23305a;margin:2px 0",
          "元素与强化 · 自由配装",
        ),
      );
      const resetTransient = () => {
        c.magePrism = null;
        c.magePrismBeams = [];
        c.mageShadows = [];
        c.mageCharge = 0;
        c.mageChargeFlashT = 0;
        c.mageShield = 0;
        c.mageShieldT = 0;
        c.mageShieldMaxT = 0;
        c.mageDecoys = [];
        c.mageVisualEvents = [];
        c.castPhase = "idle";
        c.castT = 0;
        c.castCd = 0;
      };
      const elementRow = el(
        "div",
        "display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center",
      );
      elementRow.appendChild(el("span", "color:#7d8ec4", "元素"));
      let syncCurrent = () => {};
      const elementBoxes: { id: MageElement; box: HTMLInputElement }[] = [];
      for (const id of ["fire", "frost", "lightning"] as const) {
        const label = document.createElement("label");
        label.style.cssText =
          "display:inline-flex;align-items:center;gap:2px;color:#cfe0ff;font-size:10px";
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = c.mageElements.includes(id);
        box.addEventListener("change", () => {
          const chosen = elementBoxes
            .filter((item) => item.box.checked)
            .map((item) => item.id);
          if (!chosen.length) {
            box.checked = true;
            return;
          }
          c.mageElements = chosen;
          c.mageWheelIndex = 0;
          c.mageCastsInPhase = 0;
          c.mageElementPickLevels = [];
          resetTransient();
          syncCurrent();
          resyncMagePanel();
        });
        elementBoxes.push({ id, box });
        label.appendChild(box);
        label.appendChild(document.createTextNode(MAGE_ELEMENTS[id].name));
        elementRow.appendChild(label);
      }
      const currentSel = document.createElement("select");
      currentSel.style.cssText =
        "background:#0e1430;color:#cfe0ff;border:1px solid #3a4a7a;border-radius:3px;padding:1px 3px;font:10px ui-monospace,Consolas,monospace";
      currentSel.addEventListener("keydown", stopNonMovement);
      currentSel.addEventListener("keyup", stopNonMovement);
      currentSel.addEventListener("change", () => {
        c.mageWheelIndex = Number(currentSel.value) || 0;
        c.mageCastsInPhase = 0;
      });
      syncCurrent = () => {
        currentSel.replaceChildren(
          ...c.mageElements.map((id, index) => {
            const option = document.createElement("option");
            option.value = String(index);
            option.textContent = MAGE_ELEMENTS[id].name;
            return option;
          }),
        );
        currentSel.value = String(
          Math.min(c.mageWheelIndex, Math.max(0, c.mageElements.length - 1)),
        );
      };
      syncCurrent();
      elementRow.appendChild(el("span", "color:#7d8ec4", "当前"));
      elementRow.appendChild(currentSel);
      devBox.appendChild(elementRow);

      const suitRow = el(
        "div",
        "display:flex;gap:4px;align-items:center;color:#7d8ec4",
      );
      suitRow.appendChild(el("span", "", "套装"));
      const suitSel = document.createElement("select");
      suitSel.style.cssText =
        "flex:1;background:#0e1430;color:#cfe0ff;border:1px solid #3a4a7a;border-radius:3px;padding:1px 3px;font:10px ui-monospace,Consolas,monospace";
      for (const value of ["A", "B", "未定"]) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        suitSel.appendChild(option);
      }
      suitSel.value = c.mageSuit ?? "未定";
      suitSel.addEventListener("keydown", stopNonMovement);
      suitSel.addEventListener("keyup", stopNonMovement);
      suitSel.addEventListener("change", () => {
        c.mageSuit = suitSel.value === "未定" ? null : (suitSel.value as "A" | "B");
        resetTransient();
      });
      suitRow.appendChild(suitSel);
      devBox.appendChild(suitRow);

      const addToggleGrid = (
        title: string,
        entries: readonly { id: string; name: string }[],
        checked: (id: string) => boolean,
        toggle: (id: string, on: boolean) => void,
        color?: (id: string) => string,
      ) => {
        devBox.appendChild(
          el(
            "div",
            "color:#7d8ec4;border-bottom:1px solid #23305a;margin-top:2px",
            title,
          ),
        );
        const grid = el(
          "div",
          "display:grid;grid-template-columns:1fr 1fr;gap:1px 6px",
        );
        for (const entry of entries) {
          const label = document.createElement("label");
          label.style.cssText =
            "display:inline-flex;align-items:center;gap:2px;font-size:10px;color:" +
            (color?.(entry.id) ?? "#cfe0ff");
          const box = document.createElement("input");
          box.type = "checkbox";
          box.checked = checked(entry.id);
          box.addEventListener("change", () => {
            toggle(entry.id, box.checked);
            resetTransient();
          });
          label.appendChild(box);
          label.appendChild(document.createTextNode(entry.name));
          grid.appendChild(label);
        }
        devBox.appendChild(grid);
      };

      addToggleGrid(
        "六反应（仍受套装限制）",
        Object.values(MAGE_REACTIONS),
        (id) => c.mageReactionIds.includes(id as MageReactionId),
        (id, on) => {
          const reaction = id as MageReactionId;
          if (on && !c.mageReactionIds.includes(reaction))
            c.mageReactionIds.push(reaction);
          if (!on) c.mageReactionIds = c.mageReactionIds.filter((r) => r !== reaction);
          // DEV 配装没有真实解锁等级；C 面板历史显示 DEV。
          c.mageReactionUnlockLevels = [];
        },
        (id) => MAGE_REACTIONS[id as MageReactionId].color,
      );

      const upgradeEntries = MAGE_STAFF_UPGRADES;
      addToggleGrid(
        "法杖强化（逐项开关）",
        upgradeEntries,
        (id) => c.mageUpgrades.includes(id as MageUpgradeId),
        (id, on) => {
          const upgrade = id as MageUpgradeId;
          if (on && !c.mageUpgrades.includes(upgrade))
            c.mageUpgrades.push(upgrade);
          if (!on) c.mageUpgrades = c.mageUpgrades.filter((u) => u !== upgrade);
        },
      );

      const bulkRow = el("div", "display:flex;gap:4px;margin-top:2px");
      const all = el(
        "button",
        "flex:1;background:#1d2440;color:#cfe0ff;border:1px solid #3a4a7a;border-radius:3px;padding:2px 4px;cursor:pointer",
        "全开",
      );
      all.addEventListener("click", () => {
        c.mageElements = ["fire", "frost", "lightning"];
        c.mageWheelIndex = 0;
        c.mageCastsInPhase = 0;
        c.mageElementPickLevels = [];
        c.mageSuit = "A";
        c.mageReactionIds = Object.keys(MAGE_REACTIONS) as MageReactionId[];
        c.mageReactionUnlockLevels = [];
        c.mageUpgrades = upgradeEntries.map((u) => u.id);
        c.mageMainElement = "fire";
        c.mageSubOrder = ["frost", "lightning"];
        resetTransient();
        resyncMagePanel();
        this.close();
        this.build();
      });
      const clear = el(
        "button",
        "flex:1;background:#3a2020;color:#ffb4b4;border:1px solid #7a3a3a;border-radius:3px;padding:2px 4px;cursor:pointer",
        "清空强化/反应",
      );
      clear.addEventListener("click", () => {
        c.mageUpgrades = [];
        c.mageReactionIds = [];
        c.mageReactionUnlockLevels = [];
        c.mageMainElement = null;
        c.mageSubOrder = [];
        resetTransient();
        this.close();
        this.build();
      });
      bulkRow.appendChild(all);
      bulkRow.appendChild(clear);
      devBox.appendChild(bulkRow);
      root.appendChild(devBox);
    }

    const body = el("div", "") as HTMLDivElement;
    root.appendChild(body);

    document.body.appendChild(root);
    this.root = root;
    this.body = body;
    this.sig = "";
    this.render();
    // 正常游玩时选卡不会通知本面板：轮询「已学数量」签名，变了才重绘。
    this.timer = setInterval(() => this.render(), 400);
  }

  /**
   * 从第 n 波重新开局（仅开发工具）。
   *
   * 走 `startGame` + `startNextWave` 的正常链路，保证配额、敌人权重、
   * 精英配额、属性额度都按该波生成；只跳过开局天赋面板并把波次拨到 n。
   */
  private startAtWave(n: number) {    const c = this.core;
    // 只有「开始 / 结算」界面没有可保留的局，先正常开局；
    // 游玩中跳波**保留当前构筑**（天赋/属性/等级），只清场并把波次拨到 n。
    if (c.state !== "play" && c.state !== "pause" && c.state !== "stats")
      c.startGame(c.prof, c.warriorStyle, c.shooterWeapon, c.mageWeapon);
    c.clearDomainTransient();
    c.enemies = [];
    c.ebullets = [];
    c.bullets = [];
    c.gems = [];
    c.boxes = [];
    c.potions = [];
    c.meteors = [];
    c.burnZones = [];
    c.trailZones = [];
    c.webs.clear();
    c.mageDecoys = [];
    // 上游 v74 新增：导弹/激光是瞬态对象，跳波时必须清掉，
    // 否则旧目标/旧弹道会带进新波；specialLevel/Upgrades 属于构筑，保留。
    c.missiles = [];
    c.lasers = [];
    c.laser = createLaserState();
    c.clearMissileTransient();
    c.shotCounter = 0;
    c.dashFireBoostT = 0;
    c.parts = [];
    c.texts = [];
    c.slashes = [];
    c.bolts = [];
    // 中断可能正在进行的施法，避免跨波结算
    c.castPhase = "idle";
    c.castT = 0;
    c.castCd = 0;
    // DEV 跳波：保证法师有可用元素，否则 startNextWave 会被待选元素拦住。
    if (c.prof === "mage" && c.mageWeapon === "arcane") {
      if (!c.mageElements.length) c.mageElements = ["fire"];
      c.mageElementPickPending = null;
      c.mageElementPickQueue = [];
    }
    c.pendingLevels = 0;
    c.startTalentPending = false;
    c.bpMode = null;
    c.state = "play";
    c.wavePhase = "rest";
    c.waveN = n - 1;
    c.attrMilestoneWave = 0;
    c.startNextWave();
    for (const id of [
      "bp-level",
      "bp-attr",
      "bp-rest",
      "bottom-bar",
      "ov-pause",
      "ov-stats",
    ])
      document.getElementById(id)?.classList.add("hidden");
  }

  /** 直接跳上一波 / 下一波；保留当前构筑（走 startAtWave 的游玩中分支）。 */
  private jumpWave(delta: number) {
    const target = Math.max(1, this.core.waveN + delta);
    this.lastWave = target;
    this.startAtWave(target);
    this.render();
  }

  private learn(u: Talent) {
    const learned = SHADOW_ADVANCED.includes(u)
      ? devLearnShadowAdvance(this.core, u)
      : this.core.learnTalent(u);
    if (learned) this.render();
  }

  /**
   * 正常游玩的前置判定：职业归属、战士流派、`requires`（链前置）、`req`（自定义条件）、
   * 互斥（双向）与变体组 N 选 1（含 `variantBypass` 豁免）。
   * 职业/流派也必须匹配：法师局不再能点射手卡；大剑局不能点太刀卡（v128 用户要求）。
   */
  private prereq(u: Talent): { ok: boolean; hint: string } {
    if (SHADOW_ADVANCED.includes(u)) {
      return { ok: canDevEquipShadow(this.core), hint: this.core.tutorialMode ? "练习固定" : "需 " + SHADOW_CORE };
    }
    if (isKatanaRun(this.core)) return { ok: false, hint: u.warriorStyle === "katana" ? "上方配装" : "流派不符" };
    if (u.prof && u.prof !== "common" && u.prof !== this.core.prof)
      return { ok: false, hint: "职业不符" };
    if (
      u.warriorStyle &&
      (this.core.prof !== "warrior" ||
        this.core.warriorStyle !== u.warriorStyle)
    )
      return { ok: false, hint: "流派不符" };
    if (u.prof === "shooter" && (u.shooterWeapon ?? "charged") !== this.core.shooterWeapon)
      return { ok: false, hint: "主武器不符" };
    if (u.prof==='mage' && (u.mageWeapon??'arcane')!==this.core.mageWeapon) return {ok:false,hint:'主武器不符'};
    if (u.requiresDomainUpgrade && !this.core.domain.upgrades.includes(u.requiresDomainUpgrade)) {
      const ability=u.requiresDomainUpgrade;
      return {ok:false,hint:`需 Lv.${DOMAIN_UNLOCK_LEVELS[ability]} ${ability==='slash'?'斩击领域':'无量空处'}`};
    }
    const picks = this.core.player.picks;
    if (u.requires && !picks.includes(u.requires))
      return { ok: false, hint: `需 ${u.requires}` };
    if (u.req && !u.req(this.core.player))
      return { ok: false, hint: u.reqHint ?? "前置未满足" };
    if (u.excludes?.some((n) => picks.includes(n)))
      return { ok: false, hint: "与已选卡互斥" };
    if (UPGRADES.some((o) => o.excludes?.includes(u.n) && picks.includes(o.n)))
      return { ok: false, hint: "与已选卡互斥" };
    if (u.variant) {
      const bypass = UPGRADES.some(
        (o) => o.variantBypass === u.variant && picks.includes(o.n),
      );
      if (
        !bypass &&
        UPGRADES.some((o) => o.variant === u.variant && picks.includes(o.n))
      )
        return { ok: false, hint: "同组已选" };
    }
    return { ok: true, hint: "" };
  }

  private render() {
    const body = this.body;
    if (!body) return;
    if (this.currentKatanaLayout !== this.katanaLayout()) {
      const scroll = this.root?.scrollTop ?? 0;
      this.close();
      this.build();
      if (this.root) this.root.scrollTop = scroll;
      return;
    }
    // 只有数量/职业/流派变化才重建 DOM（避免无意义的 74 行重排，也保住滚动位置）
    const sig =
      `${this.core.prof}|${this.core.warriorStyle}|${this.core.shooterWeapon}|${this.core.mageWeapon}|${this.core.domain.level}|${this.core.mageStaffLevel}|` +
      UPGRADES.map((u) => this.core.player.upCounts[u.n] || 0).join(",");
    if (sig === this.sig) return;
    this.sig = sig;
    body.innerHTML = "";
    if (this.showingShadowControls && !this.core.devKatanaDual) {
      const row = el("div", "display:flex;gap:4px;margin:5px 0");
      for (const card of SHADOW_ADVANCED) {
        const owned = !!this.core.player.upCounts[card.n];
        const button = el("button",
          "flex:1;border:1px solid #77619d;border-radius:3px;padding:4px 0;" +
          (owned ? "background:#19253a;color:#8ed9c9" : "background:#35254d;color:#efe4ff;cursor:pointer"),
          (owned ? "✓ " : "学会 ") + card.n) as HTMLButtonElement;
        button.disabled = owned;
        button.title = card.d;
        button.onclick = () => this.learn(card);
        row.appendChild(button);
      }
      body.append(row, el("div", "color:#a59cc2", "直接学习，保留太刀等级和待选次数"));
    }
    // 只列当前职业卡；其它职业在正常游玩中不可选，避免整页「职业不符」。
    const visibleGroups = GROUPS.filter(
      (g) => g.key === this.core.prof,
    );
    for (const g of visibleGroups) {
      const cards = UPGRADES.filter((u) => u.prof === g.key);
      if (!cards.length) continue;
      const sections =
        g.key === "warrior"
          ? [
              {
                label: "太刀",
                cards: cards.filter((u) => u.warriorStyle === "katana"),
              },
              {
                label: "大剑",
                cards: cards.filter((u) => u.warriorStyle === "greatsword"),
              },
              {
                label: "公共",
                cards: cards.filter((u) => !u.warriorStyle),
              },
            ].filter((s) => s.cards.length > 0)
          : g.key === "shooter"
            ? [
                { label: "强化弹", cards: cards.filter(u => !u.shooterWeapon || u.shooterWeapon === "charged") },
                { label: "激光", cards: cards.filter(u => u.shooterWeapon === "laser") },
                { label: "导弹", cards: cards.filter(u => u.shooterWeapon === "missile") },
              ].filter(section => section.cards.length > 0)
            : [{ label: g.label, cards }];
      for (const section of sections) {
        body.appendChild(
          el(
            "div",
            "margin:6px 0 2px;color:#7d8ec4;border-bottom:1px solid #23305a",
            `${g.label} · ${section.label} · ${section.cards.length}`,
          ),
        );
        for (const u of section.cards) {
          const lv = this.core.player.upCounts[u.n] || 0;
          const pair = this.core.devKatanaUltimate;
          const trial = !lv && (this.core.devKatanaDual?.has(u.n) || pair?.art === u.n || pair?.secondaryArt === u.n);
          const maxed = trial || lv >= u.max;
          // 前置未满足：灰显 + 不可点，和正常游玩的链规则一致
          const pre = this.prereq(u);
          const locked = !maxed && !pre.ok;
          const displayTier = displayTalentTier(u, UPGRADES);
          const chainLayer = chainDisplayLayer(u, UPGRADES);
          const frameColor =
            displayTier === 0
              ? "#3d4a7a"
              : TIER_COLOR[displayTier] ?? "#3d4a7a";
          const row = el(
            "div",
            "display:flex;gap:4px;align-items:center;padding:1px 2px;border-radius:2px;" +
              `border:1px solid ${frameColor};` +
              (maxed || locked
                ? "opacity:.4"
                : "cursor:pointer") +
              ";background:" +
              (lv > 0 ? "rgba(87,230,255,.10)" : "transparent"),
          );
          const nameEl = el("span", "flex:1");
          nameEl.innerHTML = `${u.ico ? `${renderTalentIcon(u.ico, "1.05em")} ` : ""}${esc(u.n)}`;
          row.appendChild(nameEl);
          if (locked)
            row.appendChild(el("span", "color:#c8a06a", pre.hint));
          else if (chainLayer)
            row.appendChild(el("span", "color:#6d7fb5", `L${chainLayer}`));
          row.appendChild(
            el(
              "span",
              "color:" +
                (maxed ? "#6d7fb5" : "#9fe1ff") +
                ";min-width:26px;text-align:right",
              trial ? "试装" : `${lv}/${u.max}`,
            ),
          );
          if (!maxed && !locked) row.addEventListener("click", () => this.learn(u));
          body.appendChild(row);
        }
      }
    }
  }
}
