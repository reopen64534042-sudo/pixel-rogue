import { groupLabel, rarityLabel } from "../game/core/AttributeSystem";
import type { GameCore } from "../game/core/GameCore";
import { mageIsGrandmaster } from "../game/core/MageProgressionSystem";
import { MAGE_ELEMENTS, MAGE_REACTIONS } from "../game/data/elementalMage";
import { keyLabel } from "../game/data/keybindings";
import {
  CAT_COLOR,
  CAT_ICO,
  TIERS,
  UPGRADES,
  chainDisplayLayer,
  displayTalentTier,
} from "../game/data/talents";
import { element } from "./dom";
import {
  esc,
  renderIcon,
  renderTalentIcon,
  replaceEmojisWithIcons,
} from "./icons";
import { DMG_NAMES, hide, lianShanDesc, renderDamageLabel } from "./uiShared";

export class RestAndLevelUI {
  constructor(
    private readonly core: GameCore,
    private readonly hasOverlay: () => boolean,
  ) {}

  bind(): void {
    element("attr-refresh").onclick = () => {
      // 失败（本轮已用过）时不重绘，按钮由 openAttrPanel 置灰
      this.core.refreshAttr();
    };
    element("bp-boxskip").onclick = () => {
      this.core.drainBoxPicks();
      this.core.bpMode = null;
      this.core.slots = [];
      if (this.core.wavePhase === "rest") this.showRestBar();
      else this.openLevelPanel();
    };
    element("bp-next").onclick = () => {
      this.nextWave();
    };
    element("bp-subswap").onclick = () => {
      if (!this.core.swapMageSubOrder()) return;
      this.showRestBar();
    };
  }

  hideAll(): void {
    ["bp-level", "bp-attr", "bp-rest", "bottom-bar"].forEach(hide);
  }

  syncKeyLabel(): void {
    const nextBtn = document.getElementById("bp-next");
    if (nextBtn)
      nextBtn.innerHTML = `${renderIcon("play", "1.05em")} 下一波 (${esc(keyLabel(this.core.keybinds.nextWave))})`;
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

  drawCards(): void {
    const box = element("bp-cards");
    box.innerHTML = "";
    this.core.slots.forEach((s, i) => {
      const u = s.u;
      const lv = this.core.player.upCounts[u.n] || 0;
      const desc =
        u.n === "连闪"
          ? lianShanDesc(this.core.warriorStyle)
          : u.dyn
            ? u.dyn(this.core.player)
            : u.d;
      const el = document.createElement("div");
      const displayTier = displayTalentTier(u, UPGRADES);
      // Issue #35：本局首次选卡时全部标 NEW，之后仅机制型 Lv.0 标记
      const firstPick = this.core.player.picks.length === 0;
      el.className =
        "card r" +
        displayTier +
        (lv === 0 && (u.mech || firstPick) ? " new" : "");
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      el.setAttribute("aria-label", `${u.n}，${TIERS[displayTier]}，${desc}`);
      el.onkeydown = (event) => {
        if (event.target === el && ["Enter", " "].includes(event.key)) {
          event.preventDefault();
          this.choose(i);
        }
      };
      // 卡面只保留「说明」（d）。数值预览（pv）与 Lv.0 → 1 都是 S2 之前
      // 的天赋语言：现在天赋一次性获得、不提供数值，这类预览既无意义也占高度。
      // 稀有度文字只在非普通时显示——S2 的射手池暂定全普通（稀有度待讨论），
      // 全普通时逐卡标「普通」纯属噪声；将来恢复分级后自动生效。
      // S3：补上**链层级与前置**（设计文档 §3.4「变体与流派必须可见」）。
      // 玩家只有能看见「这是 L2、它的前置是哪张卡」，才知道自己在构筑一条链
      // 而不是随手拿一张卡。
      const chainLayer = chainDisplayLayer(u, UPGRADES);
      const chainInfo = chainLayer
        ? `<div class="chain">L${chainLayer}${u.requires ? ` · 需 ${u.requires}` : ""}</div>`
        : u.slot === "秘传"
          ? `<div class="chain">秘传${u.requires ? ` · 需 ${u.requires}` : ""}</div>`
          : "";
      el.innerHTML = `${displayTier > 0 ? `<div class="tier">${esc(TIERS[displayTier])}</div>` : ""}
      <div class="cat" style="color:${CAT_COLOR[u.cat]}">${renderTalentIcon(CAT_ICO[u.cat] ?? "", "1.1em")} ${esc(u.cat)}</div>
      <div class="ico">${renderTalentIcon(u.ico, "1em")}</div><div class="nm">${esc(u.n)}${u.mech && lv === 0 ? ` ${renderIcon("star", "1em")}NEW` : ""}</div>
      ${chainInfo}
      <div class="ds"><span class="ds-inner">${replaceEmojisWithIcons(desc)}</span></div>`;
      if (!s.used && this.core.bpMode === "level") {
        // 每张卡独立刷新 1 次（阻止冒泡，避免误触发"选卡"）；宝箱不提供刷新。
        // 用文字按钮：保持清晰易读，避免无语义符号。
        const rb = document.createElement("button");
        rb.className = "refr";
        rb.textContent = "刷新";
        rb.setAttribute("aria-label", `刷新第 ${i + 1} 张卡片（限一次）`);
        rb.onclick = (e) => {
          e.stopPropagation();
          this.core.refreshSlot(i);
        };
        el.appendChild(rb);
      }
      el.onclick = () => {
        this.choose(i);
      };
      box.appendChild(el);
    });
  }

  openLevelPanel(): void {
    const mode = this.core.bpMode;
    if (mode !== "level" && mode !== "box") {
      this.closeLevelPanelIfDone();
      return;
    }
    // Issue #71：跳过按钮仅宝箱模式显示
    element("bp-boxskip").classList.toggle("hidden", mode !== "box");
    // 升级面板与宝箱面板共用同一套卡片，只换标题文案
    const box = mode === "box";
    const pending = this.core.mageElementPickPending;
    const title = document.querySelector<HTMLElement>("#bp-level .bp-title");
    if (title)
      title.innerHTML = box
        ? `${renderIcon("gift", "1.1em")} 开启宝箱 · 剩余 ${this.core.boxPicks} 次强化 · 强化一项已学天赋`
        : pending === "grandmaster"
          ? `${renderIcon("crown", "1.1em")} 元素大法师觉醒 · 选择主元素`
          : pending
            ? `${renderIcon("orb", "1.1em")} 法杖 Lv.${this.core.mageStaffLevel} · 选择第${pending === "first" ? "一" : pending === "second" ? "二" : "三"}元素`
            : `${renderIcon("arrowUp", "1.1em")} 等级提升！选择一项天赋强化`;
    const hint = document.querySelector<HTMLElement>(
      "#bp-level .level-subhint",
    );
    if (hint)
      hint.textContent = box
        ? "只强化已学天赋 · 键盘 1 / 2 / 3 快捷选取"
        : pending === "grandmaster"
          ? "主元素固定 · 另两元素成为副元素 · 每 4 拍 副1 → 副2 → 主基础 → 主强 · 键盘 1 / 2 / 3"
          : pending
            ? `只显示尚未持有的元素 · 选择后立即加入圆盘 · 键盘 ${
                pending === "first" ? "1 / 2 / 3" : pending === "second" ? "1 / 2" : "1"
              } 快捷选取`
            : "模拟不暂停 · 键盘 1 / 2 / 3 快捷选取 · 点击卡片下方「刷新」换一张";
    this.drawCards();
    element("bp-level").classList.remove("hidden");
    element("bp-rest").classList.add("hidden");
    element("bottom-bar").classList.remove("hidden");
  }

  closeLevelPanelIfDone(): void {
    if (this.core.pendingLevels > 0 || this.core.mageElementPickPending) return;
    element("bp-level").classList.add("hidden");
    // Issue #71：升级选完后若仍有宝箱点数 → 依次开箱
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
   * 属性强化面板（S1）：四方向各一格 + 整体刷新一次。
   *
   * 与升级面板共用 `.level-panel` / `.card r{tier}` 的样式，但**单独一套 DOM**——
   * 卡片内容（属性名 + 数值）、快捷键数量（4 个）、刷新语义（整体重掷而非逐张）
   * 都不同，挤进同一节点会让两边都变复杂。
   */
  openAttrPanel(): void {
    if (this.core.bpMode !== "attr") {
      this.closeAttrPanelIfDone();
      return;
    }
    const g = this.core;
    const title = document.querySelector<HTMLElement>("#attr-title");
    if (title)
      title.innerHTML =
        `${renderIcon("diamond", "1.1em")} 属性强化 · 升级点 ${g.attributePoints} · 本次可分配 ${g.attrPicks}`;
    const hint = document.querySelector<HTMLElement>("#attr-hint");
    if (hint)
      hint.textContent =
        "模拟不暂停 · 四格顺序随机 · 键盘 1 / 2 / 3 / 4 快捷选取 · 刷新会连稀有度一起重掷" +
        (g.attrQualityBoosts > 0
          ? ` · 宝箱祝福 ×${g.attrQualityBoosts}：选中项品质 +1`
          : "");
    const btn = element("attr-refresh") as HTMLButtonElement;
    btn.disabled = g.attrRefreshUsed;
    btn.textContent = g.attrRefreshUsed ? "已刷新" : "刷新（每次一次）";
    this.drawAttrCards();
    element("bp-attr").classList.remove("hidden");
    element("bp-level").classList.add("hidden");
    element("bp-rest").classList.add("hidden");
    element("bottom-bar").classList.remove("hidden");
  }

  drawAttrCards(): void {
    const box = element("attr-cards");
    box.innerHTML = "";
    this.core.attrChoices.forEach((c, i) => {
      const el = document.createElement("div");
      el.className = `card r${c.rarity}`;
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      el.setAttribute(
        "aria-label",
        `第 ${i + 1} 项：${c.label} ${c.text}，${rarityLabel(c.rarity)}`,
      );
      el.onkeydown = (event) => {
        if (event.target === el && ["Enter", " "].includes(event.key)) {
          event.preventDefault();
          this.core.chooseAttr(i);
        }
      };
      el.innerHTML = `<div class="tier">${rarityLabel(c.rarity)}</div>
      <div class="cat">${groupLabel(c.def.group)}</div>
      <div class="nm">${c.label}</div>
      <div class="ds">${c.text}</div>`;
      if (c.hint) {
        const detail = document.createElement("div");
        detail.className = "up";
        detail.textContent = c.hint;
        el.appendChild(detail);
        el.setAttribute("aria-label", el.getAttribute("aria-label") + "，" + c.hint);
      }
      el.onclick = () => this.core.chooseAttr(i);
      box.appendChild(el);
    });
  }

  closeAttrPanelIfDone(): void {
    if (this.core.attrPicks > 0 && this.core.attributePoints > 0) return;
    element("bp-attr").classList.add("hidden");
    // 与升级面板同一条链：属性 → （元素选择）→ 天赋 → 宝箱 → 报告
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

  showRestBar(): void {
    // v128：按钮文案跟随「下一波」键位（默认 F，可在设置中改）。
    element("bp-next").innerHTML =
      `${renderIcon("play", "1.05em")} 下一波 (${esc(keyLabel(this.core.keybinds.nextWave))})`;
    const subSwap = element("bp-subswap");
    const grandmaster = mageIsGrandmaster(this.core);
    subSwap.classList.toggle("hidden", !grandmaster);
    if (grandmaster) {
      const names = this.core.mageSubOrder.map(
        (e) => MAGE_ELEMENTS[e].name,
      );
      subSwap.innerHTML = `${renderIcon("swap", "1.1em")} 副元素 ${esc(names.join(" → "))}`;
    }
    // 伤害统计: 合计突出 + 按占比降序
    const damage = this.core.waveDamage();
    const total = Object.values(damage).reduce((a, b) => a + b, 0);
    const items = Object.keys(DMG_NAMES)
      .map((k) => ({
        k,
        v: damage[k as keyof typeof damage] || 0,
      }))
      .filter((x) => x.v > 0.5);
    items.sort((a, b) => b.v - a.v);
    let html = `<span class="tot">合计 ${Math.round(total)}</span>`;
    for (const it of items)
      html += `<span class="it">${renderDamageLabel(it.k)} <b>${Math.round(it.v)}</b> (${((it.v / total) * 100).toFixed(0)}%)</span>`;
    if (total >= 0.5 && this.core.prof === "mage" && this.core.mageWeapon === "arcane") {
      const detail = this.core.waveMageDamage();
      const direct = (
        [
          ["本体", detail.body],
          ["折射", detail.refract],
        ] as [string, number][]
      ).filter(([, v]) => v > 0.5);
      if (direct.length)
        html += `<div class="it mage-sub">法阵细分 ${direct
          .map(([name, value]) => `${name} <b>${Math.round(value)}</b>`)
          .join(" · ")}</div>`;
      const reactions = Object.entries(detail.reaction)
        .filter(([, value]) => value > 0.5)
        .map(
          ([id, value]) =>
            `${MAGE_REACTIONS[id as keyof typeof MAGE_REACTIONS].name} <b>${Math.round(value)}</b>`,
        );
      if (reactions.length)
        html += `<div class="it mage-sub">反应细分 ${reactions.join(" · ")}</div>`;
    }
    if (total < 0.5) html = '<span class="it">本波没有造成伤害</span>';
    element("bp-report").innerHTML = html;
    element("bp-level").classList.add("hidden");
    element("bp-rest").classList.remove("hidden");
    element("bottom-bar").classList.remove("hidden");
  }
}
