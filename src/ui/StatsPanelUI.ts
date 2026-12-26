import { ATTRIBUTE_CAPS } from "../game/data/attributeBalance";
import { isKatanaRun } from "../game/data/katanaRework";
import { iaiDamageRatio } from "../game/core/DamageMath";
import { chargedFireRate } from "../game/core/AttackSystem";
import { professionPierce } from "../game/core/AttributeSources";
import {
  boltDamage,
  critMultiplier,
  laserDps,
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
  mageReactionIcd,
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
import { KATANA_THRESHOLDS, katanaLevel, katanaProgress } from "../game/data/katanaGrowth";
import { warriorIaiCap, warriorIaiStep, warriorSwingDamage, warriorSwingRate } from "../game/core/WarriorSystem";
import { currentHealingEfficiency } from "../game/core/CombatSystem";
import { COMBAT_BALANCE, LASER_DAMAGE, MISSILE_DAMAGE } from "../game/data/combatBalance";
import { fmtHp } from "../game/data/constants";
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
} from "../game/data/elementalMage";
import { keyForEvent, keyLabel } from "../game/data/keybindings";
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
  talentChain,
  talentRequirement,
  displayTalentTier,
} from "../game/data/talents";
import { WARRIOR_BALANCE, dashRechargeSeconds, warriorTriDashCd } from "../game/data/warriorBalance";
import { buildDomainStats } from "./DomainStats";
import { element } from "./dom";
import {
  WEAPON_ICON_ID,
  esc,
  renderIcon,
  renderTalentIcon,
  replaceEmojisWithIcons,
  type IconId,
} from "./icons";
import { hide, lianShanDesc, renderTalentBadge, show, waveInfo } from "./uiShared";

const compactSep = (value: string | number): string =>
  String(value)
    .replace(/／/g, "/")
    .replace(/\s*\/\s*/g, "/");

const lbl = (icon: IconId, text: string) =>
  `<span class="stat-icon" aria-hidden="true">${renderIcon(icon, "1.05em")}</span><span class="stat-label-text">${esc(compactSep(text))}</span>`;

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

const PORTRAIT_ASSETS = {
  katana: "assets/characters/katana-ronin-64x64.png",
  greatsword: "assets/characters/greatsword-mercenary-96x96.png",
  shooterBody: "assets/characters/shooter-scout-body-64x64.png",
  shooterWeapons: "assets/characters/shooter-scout-weapons-32x24.png",
  mage: "assets/characters/mage-witch-64x64.png",
  domain: "assets/characters/domain-warden-64x64.png",
  domainSeal: "assets/characters/domain-seal-8x10.png",
} as const;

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
  private readonly onWindowResize = () => this.updateAllScrollHints();
  private readonly onScroll = () => this.updateAllScrollHints();

  constructor(private readonly core: GameCore) {}

  bind(): void {
    // 属性面板保留原生方向键滚动与 Space 展开，避免传给游戏后被取消。
    element("ov-stats").onkeydown = (event) => {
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

  syncKeyLabel(): void {
    this.syncCloseButton();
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
    if (overlay) overlay.onpointerdown = null;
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

  private syncCloseButton(): void {
    const statClose = document.getElementById("btn-statclose");
    const fromPause = this.core.statsFrom === "pause";
    const keyText = keyLabel(this.core.keybinds.stats);
    const touch = element("stage").classList.contains("touch-mode");
    const back = this.core.tutorialMode ? "返回练习"
      : this.core.wavePhase === "rest" ? "返回休整" : "返回战斗";
    if (statClose) {
      if (fromPause) {
        statClose.textContent = "返 回";
      } else if (touch) {
        statClose.textContent = back;
      } else {
        statClose.innerHTML =
          `${back} <span class="px-keycap">${esc(keyText)}</span>`;
      }
    }
    if (this.keyBadgeEl) {
      if (fromPause) {
        this.keyBadgeEl.hidden = true;
      } else {
        this.keyBadgeEl.hidden = touch;
        this.keyBadgeEl.innerHTML =
          `<span class="stats-key-hint">开关</span><span class="px-keycap">${esc(keyText)}</span>`;
      }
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
        `${renderIcon("scroll", "1.1em")} <span>角色属性与天赋</span>`;
      const keyBadge = document.createElement("div");
      keyBadge.id = "stats-key-badge";
      keyBadge.className = "stats-key-badge";
      this.keyBadgeEl = keyBadge;
      overlay.insertBefore(topbar, titleEl);
      topbar.append(titleEl, keyBadge);
    }

    if (containerEl) {
      const banner = document.createElement("section");
      banner.id = "stats-hero-banner";
      banner.className = "px-panel stats-hero";
      banner.setAttribute("aria-label", "角色总览");
      containerEl.setAttribute("role", "region");
      containerEl.setAttribute("aria-label", "角色总览、属性与天赋");
      containerEl.prepend(banner);
      this.heroBannerEl = banner;
    }

    // Wrap left column inside a scroll-fade pane and convert flat groups into .px-card blocks.
    const leftCol = document.getElementById("stat-grid");
    if (leftCol && leftCol.parentElement) {
      this.leftPaneEl = this.wrapScrollPane(leftCol, "stats-pane-left");
      leftCol.tabIndex = 0;
      leftCol.setAttribute("aria-label", "属性明细");
      leftCol.classList.toggle("fold-dim", this.foldDim);

      const toolbar = document.createElement("div");
      toolbar.className = "stats-left-toolbar";
      const labelEl = document.createElement("span");
      labelEl.className = "stats-toolbar-title";
      labelEl.innerHTML = `${renderIcon("chart", "1.05em")} <span>属性明细</span>`;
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
        emptyNote.textContent = "暂无已激活属性（点击展开空值项）";
        emptyNote.onclick = () => countBtn.click();

        card.append(header, gridEl, emptyNote);
      }

      this.registerScrollTarget(leftCol);
    }

    // Upgrade right column: top compact weapon card + always-visible talent badge grid & fixed detail slot.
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
          slot.setAttribute("aria-label", "天赋效果");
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
      this.resizeObserver = new ResizeObserver(() =>
        this.updateAllScrollHints(),
      );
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
          profName: "法师",
          weaponName: "坍缩领域",
        };
      }
      return {
        id: "mage",
        weaponIcon: WEAPON_ICON_ID.arcane,
        profName: "法师",
        weaponName: "元素使",
      };
    }
    if (this.core.prof === "warrior") {
      if (this.core.warriorStyle === "greatsword") {
        return {
          id: "greatsword",
          weaponIcon: WEAPON_ICON_ID.greatsword,
          profName: "战士",
          weaponName: "大剑",
        };
      }
      return {
        id: "katana",
        weaponIcon: WEAPON_ICON_ID.katana,
        profName: "战士",
        weaponName: "太刀",
      };
    }
    if (this.core.shooterWeapon === "laser") {
      return {
        id: "shooter-laser",
        weaponIcon: WEAPON_ICON_ID.laser,
        profName: "射手",
        weaponName: "激光",
      };
    }
    if (this.core.shooterWeapon === "missile") {
      return {
        id: "shooter-missile",
        weaponIcon: WEAPON_ICON_ID.missile,
        profName: "射手",
        weaponName: "导弹",
      };
    }
    return {
      id: "shooter-charged",
      weaponIcon: WEAPON_ICON_ID.charged,
      profName: "射手",
      weaponName: "强化弹",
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
    img: HTMLImageElement,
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
      if (img) this.drawPortraitCrop(ctx, img, 25, 35, 20, 24);
      return;
    }
    if (id === "greatsword") {
      const img = this.loadPortraitImg(PORTRAIT_ASSETS.greatsword, redraw);
      if (img) this.drawPortraitCrop(ctx, img, 32, 49, 30, 34);
      return;
    }
    if (id === "mage") {
      const img = this.loadPortraitImg(PORTRAIT_ASSETS.mage, redraw);
      if (img) this.drawPortraitCrop(ctx, img, 20, 24, 30, 35);
      return;
    }
    if (id === "domain") {
      const body = this.loadPortraitImg(PORTRAIT_ASSETS.domain, redraw);
      const seal = this.loadPortraitImg(PORTRAIT_ASSETS.domainSeal, redraw);
      if (seal) ctx.drawImage(seal, 3, 19, 8, 10);
      if (body) this.drawPortraitCrop(ctx, body, 25, 35, 15, 24);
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
    const scale = Math.min(PORTRAIT_INNER / 18, PORTRAIT_INNER / 28);
    const dw = Math.round(18 * scale);
    const dh = Math.round(28 * scale);
    const dx = Math.round((PORTRAIT_SIZE - dw) / 2);
    const dy = Math.round((PORTRAIT_SIZE - dh) / 2);
    ctx.drawImage(off, 23, 32, 18, 28, dx, dy, dw, dh);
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
      const pct = need ? Math.max(0, Math.min(100, (this.core.domain.xp / need) * 100)) : 100;
      const txt = need ? `${this.core.domain.xp}/${need} 有效黑洞` : "已满级";
      progressHtml = this.heroProgressBar(`武器 Lv.${lv}/${maxLv}`, txt, pct, "domain");
    } else if (isMage) {
      const lv = this.core.mageStaffLevel;
      const maxLv = STAFF_LEVELS.length;
      const need = STAFF_LEVELS[lv - 1]?.xpToNext ?? null;
      const pct = need === null ? 100 : Math.max(0, Math.min(100, (this.core.mageStaffXp / need) * 100));
      const txt = need === null ? "已满级" : `${this.core.mageStaffXp}/${need} 有效施法`;
      progressHtml = this.heroProgressBar(`法杖 Lv.${lv}/${maxLv}`, txt, pct, "mage");
    } else if (isLaser) {
      const lv = this.core.laserLevel;
      const maxLv = LASER_XP.length;
      const need = LASER_XP[lv - 1];
      const pct = need == null ? 100 : Math.max(0, Math.min(100, (this.core.laserXp / need) * 100));
      const txt = need == null ? "已满级" : `${this.core.laserXp.toFixed(1)}/${need} 秒照射`;
      progressHtml = this.heroProgressBar(`武器 Lv.${lv}/${maxLv}`, txt, pct, "cyan");
    } else if (isMissile) {
      const lv = this.core.missile.level;
      const maxLv = MISSILE_XP.length;
      const need = MISSILE_XP[lv - 1];
      const pct = need == null ? 100 : Math.max(0, Math.min(100, (this.core.missile.xp / need) * 100));
      const txt = need == null ? "已满级" : `${this.core.missile.xp}/${need} 有效齐射`;
      progressHtml = this.heroProgressBar(`武器 Lv.${lv}/${maxLv}`, txt, pct, "gold");
    } else if (isWarrior && this.core.warriorStyle === "katana") {
      const { level, xp, need, ratio } = katanaProgress(this.core.katanaXp);
      const txt = need ? `${xp}/${need} 击杀经验` : "已满级";
      progressHtml = this.heroProgressBar(`太刀 Lv.${level}/${KATANA_THRESHOLDS.length}`, txt, ratio * 100, "gold");
    } else if (isWarrior) {
      const learnedCount = Object.values(p.upCounts).filter((v) => v > 0).length;
      progressHtml =
        `<div class="hero-prog">` +
        `<div class="hero-prog-top"><strong class="hero-prog-lv">流派成长</strong><span class="hero-prog-txt">由天赋驱动 · 已学 ${learnedCount} 项</span></div>` +
        `<div class="hero-prog-meta"><span>经验</span><strong>${Math.round(p.xp)}/${p.xpNext}</strong></div>` +
        `<div class="hero-prog-track"><div class="hero-prog-fill is-warrior" style="width:${Math.max(0, Math.min(100, p.xpNext > 0 ? (p.xp / p.xpNext) * 100 : 0)).toFixed(1)}%"></div></div>` +
        `</div>`;
    } else {
      const lv = this.core.specialLevel;
      const maxLv = SPECIAL_LEVELS.length;
      const st = getSpecialLevelStats(lv);
      const maxed = lv >= maxLv || st.xpToNext === null;
      const pct = maxed ? 100 : Math.max(0, Math.min(100, (this.core.specialXp / st.xpToNext!) * 100));
      const txt = maxed ? "已满级" : `${this.core.specialXp.toFixed(1)}/${st.xpToNext} 经验`;
      progressHtml = this.heroProgressBar(`武器 Lv.${lv}/${maxLv}`, txt, pct, "gold");
    }

    // 4 Core KPI metrics — strictly derived from live game state / DamageMath / COMBAT_BALANCE
    const atkLabel = domain
      ? "基础伤害"
      : isMage
        ? "元素伤害"
        : isWarrior
          ? "近战伤害"
          : "基础攻击";
    const atkVal = isWarrior
      ? warriorSwingDamage(this.core).toFixed(1)
      : p.damage.toFixed(1);
    const atkSub = domain
      ? `领域值 ${p.domainValue ?? DOMAIN.valueBase}`
      : isMage
        ? `法阵基准 ${(p.damage * MAGE_BALANCE.elementBaseMul).toFixed(1)}`
        : isWarrior
          ? `穿甲 ${Math.round(WARRIOR_BALANCE.armorPen * 100)}%`
          : isLaser
            ? `DPS ${laserDps(p, this.core.laserLevel).toFixed(1)}`
            : isMissile
              ? `主弹 ${missileDamage(this.core).toFixed(1)}`
              : `魔弹 ${boltDamage(p).toFixed(1)}`;

    const hpRatio = p.maxhp > 0 ? Math.max(0, Math.min(100, (p.hp / p.maxhp) * 100)) : 0;
    const hpLow = hpRatio > 0 && hpRatio < 45;

    const defVal = p.defense ?? 0;
    const physMit = Math.round(
      (1 - COMBAT_BALANCE.armorK / (COMBAT_BALANCE.armorK + Math.max(0, defVal))) *
        100,
    );
    const armorText = `护甲 ${Number(defVal.toFixed(1))}`;
    const armorSub = p.tough > 0
      ? `${armorText}·减伤 ${Math.round(p.tough * 100)}%`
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

    const tierPill = `<span class="hero-pill${diff.tier > 0 ? " is-diff" : ""}">${renderIcon("shield", "1em")} T${diff.tier} ${esc(diff.tierName)}</span>`;
    const taxPill = diff.fateTax
      ? `<span class="hero-pill is-diff">${renderIcon("diamond", "1em")} 命运税</span>`
      : "";
    const endlessPill = this.core.endlessMode
      ? `<span class="hero-pill is-endless">${renderIcon("crown", "1em")} 无尽</span>`
      : "";
    const abyssPill = diff.inAbyss
      ? `<span class="hero-pill is-abyss">${renderIcon("tornado", "1em")} ${wave.preview ? "下波" : "深渊"} 韧${esc(difficultyPercent(diff.totalDr))} · 腐${esc(difficultyPercent(diff.healingDecay))}</span>`
      : "";

    banner.innerHTML = `
      <div class="stats-hero-id">
        <div class="stats-portrait px-card" aria-hidden="true">
          <canvas class="stats-portrait-canvas" width="${PORTRAIT_SIZE}" height="${PORTRAIT_SIZE}"></canvas>
          <span class="stats-portrait-badge">${renderIcon(portrait.weaponIcon, "13px")}</span>
        </div>
        <div class="stats-hero-meta">
          <div class="stats-hero-name-row">
            <span class="stats-hero-name">${esc(portrait.profName)} · ${esc(portrait.weaponName)}</span>
            <span class="hero-pill is-lv">${isWarrior && this.core.warriorStyle === "katana" ? "角色 " : ""}Lv.${p.lvl}</span>
          </div>
          <div class="stats-hero-chips">
            <span class="hero-pill${isBoss ? " is-boss" : " is-wave"}">${isBoss ? renderIcon("warning", "1em") + " " : ""}${esc(waveLabel)}</span>
            ${tierPill}${taxPill}${endlessPill}${abyssPill}
          </div>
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
          <div class="kpi-k">${renderIcon("heart", "1em")} <span>生命</span></div>
          <div class="kpi-v px-num">${esc(fmtHp(p.hp, p.maxhp))}</div>
          <div class="kpi-hp-track" aria-hidden="true"><div class="kpi-hp-fill" style="width:${hpRatio.toFixed(1)}%"></div></div>
        </div>
        <div class="px-card stats-kpi kpi-def">
          <div class="kpi-k">${renderIcon("armor", "1em")} <span>护甲减伤</span></div>
          <div class="kpi-v px-num">${physMit > 0 ? `-${physMit}%` : "0%"}</div>
          <div class="kpi-sub">${esc(armorSub)}</div>
        </div>
        <div class="px-card stats-kpi kpi-crit">
          <div class="kpi-k">${renderIcon("explosion", "1em")} <span>暴击</span></div>
          <div class="kpi-v px-num">${Math.round(critEff * 100)}%</div>
          <div class="kpi-sub">暴伤 ${Math.round(critMulEff * 100)}%${lianShanActive ? "·锐势" : ""}</div>
        </div>
      </div>
    `;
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
      `<div class="hero-prog-track" role="progressbar" aria-label="武器升级进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent.toFixed(1)}" aria-valuetext="${esc(xpText)}"><div class="hero-prog-fill is-${tone}" style="width:${percent.toFixed(1)}%"></div></div>` +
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
          chip.textContent = `隐藏空值 ${dimCount}`;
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
          ? `${renderIcon("arrowDown", "0.95em")} <span>显示空值 (${totalDim})</span>`
          : `${renderIcon("arrowUp", "0.95em")} <span>收起空值 (${totalDim})</span>`;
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
      controlTitle.textContent = domain ? "牵引与控制" : "击退 (弱/中/强)";
    const talentHelp = document.getElementById("stat-talents-help");
    if (talentHelp) {
      talentHelp.hidden = false;
      talentHelp.textContent = "悬停/点击/聚焦查看详情";
    }
    const domainStatusTitle = document.getElementById(
      "stat-special-status-title",
    );
    if (domainStatusTitle) domainStatusTitle.textContent = "专属机制";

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
    const physMit = (def: number) =>
      Math.round(
        (1 -
          COMBAT_BALANCE.armorK / (COMBAT_BALANCE.armorK + Math.max(0, def))) *
          100,
      );
    const isMage = this.core.prof === "mage";
    const isLaser =
      this.core.prof === "shooter" && this.core.shooterWeapon === "laser";
    const isMissile =
      this.core.prof === "shooter" && this.core.shooterWeapon === "missile";
    const isWarrior = this.core.prof === "warrior";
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
    const katanaLv =
      isWarrior && this.core.warriorStyle === "katana" ? bladeLevel : 0;
    const gale = WARRIOR_BALANCE.gale;
    const { art, slot, charge, cut, blades } = this.core.ultimate;
    const ultimateKey = keyLabel(slot === "primary" ? this.core.keybinds.ultimate : this.core.keybinds.secondaryUltimate);
    const ultimateState = cut
      ? `已标记 ${cut.marks.size} 个目标 · ${cut.remaining.toFixed(1)} 秒`
      : blades
        ? `碎刃 ${blades.pieces.length} 枚 · ${blades.recall ? "正在召回" : blades.requested ? "连招结束后召回" : `${blades.remaining.toFixed(1)} 秒 · 再按召回`}`
        : charge.energy + 1e-8 >= WARRIOR_BALANCE.ultimate.cost ? "可释放" : "充能中";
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
              lbl("meteor", "法阵直伤"),
              currentElement ? bodyDamage.toFixed(1) : "—",
            ],
            [
              lbl("starburst", "状态/反应基准"),
              (p.damage * MAGE_BALANCE.elementBaseMul).toFixed(1),
            ],
          ] as [string, string | number][])
        : isWarrior
          ? this.core.warriorStyle === "greatsword"
            ? ([
                [lbl("axe", "重斩"), "每3下 · 250% · 范围+50%"],
                ...(triLeapOwned && !p.upCounts["三段斩"]
                  ? [[lbl("leap", "跃击回充"), `${dashRechargeSeconds(p).toFixed(1)} 秒 / 格`] as [string, string]]
                  : []),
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
                    lbl("sword", "势 · 固有被动"),
                    `${iaiProgress}/${iaiCap} · 移动或挥砍积累`,
                  ],
                  [
                    lbl("sword", "居合 · 主动"),
                    `${+(iaiDamageRatio(iaiStacks, katanaLv >= extreme.level) * 100).toFixed(1)}% · ${iaiStacks >= iai.cap ? "可释放" : iai.cap + " 层可用"} [${keyLabel(this.core.keybinds.iai)} / ${keyLabel(this.core.keybinds.dash)}]`,
                  ],
                  ...(art ? [
                    [lbl(art === "神速" ? "timeCut" : "bladeField", `${art} [${ultimateKey}]`), ultimateState],
                    [lbl("wave", "终极能量"), `${Math.floor(charge.energy + 1e-8)}/${charge.cap} · ${charge.active
                      ? "暂停恢复"
                      : `每秒 +${WARRIOR_BALANCE.ultimate.passive} · 普攻 +${WARRIOR_BALANCE.ultimate.swing} · 居合 +${WARRIOR_BALANCE.ultimate.iai}`}`],
                  ] : []),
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
                  lbl("laser", "单束基础 DPS"),
                  laserDps(p, this.core.laserLevel).toFixed(1),
                ],
              ] as [string, string | number][])
            : isMissile
              ? ([
                  [lbl("missile", "主弹基准伤害"), missileDamage(this.core).toFixed(1)],
                  [lbl("clock", "常规装填"), missileReload(this.core).toFixed(2) + "s"],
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
              const windup = mageWindup(this.core);
              const interval = mageInterval(this.core);
              const rate = 1 / (windup + interval);
              return `${rate.toFixed(2)}/秒 · 周期 ${(1 / rate).toFixed(2)}s（前摇${windup.toFixed(2)}/间隔${interval.toFixed(2)}）`;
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
                lbl("lightning", isWarrior ? "常规挥砍" : "当前攻速"),
                (isWarrior ? warriorSwingRate(this.core) : chargedFireRate(this.core)).toFixed(2) +
                    "/秒",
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
            ? ([[lbl("laser", "贯穿"), "整条束线 · 逐目标衰减"]] as [
                string,
                string | number,
              ][])
            : isMissile
              ? []
              : ([
                  [lbl("trident", "穿透"), p.pierce + professionPierce(this.core.prof)],
                ] as [string, string | number][])),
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
      if ((p.upCounts["剑气"] || 0) > 0)
        knockRows.push([lbl("dagger", "剑气"), knockLevel(KNOCK.warrior.qi)]);
      if ((p.upCounts["跃击"] || 0) > 0)
        knockRows.push([lbl("leap", "跃击"), knockLevel(KNOCK.warrior.leap)]);
    } else if (isLaser) {
      knockRows.push([
        lbl("laser", "激光"),
        p.upCounts["光压退敌"] ? "弱（每0.4秒）" : "无",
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
    if (p.shield > 0) knockRows.push([lbl("shield", "护盾反震"), knockLevel(KNOCK.shock)]);
    if (p.upCounts["荆棘重铠"]) knockRows.push([lbl("cactus", "荆棘反伤"), knockLevel(KNOCK.thorns)]);

    const survivalRows: [string, string | number][] = [
      [lbl("heart", "生命"), fmtHp(p.hp, p.maxhp)],
      [
        lbl("armor", "护甲"),
        p.defense ? `${Number(p.defense.toFixed(1))}（物理/引力 -${physMit(p.defense)}%）` : "—",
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
      [lbl("swirl", "闪避"), p.dodge ? (p.dodge * 100).toFixed(1) + "%" : "—"],
    ];

    const healing = currentHealingEfficiency(this.core);
    const sustainRows: [string, string | number][] = [
      [lbl("fang", "吸血"), p.lifesteal ? Number((p.lifesteal * 100).toFixed(2)) + "%" : "—"],
      [lbl("sparkle", "生命回复"), p.regen ? (p.regen * healing).toFixed(2) + "/秒" : "—"],
    ];
    if (healing < 1 || wave.preview) {
      sustainRows.push([lbl("tornado", "当前治疗效率"), difficultyPercent(healing)]);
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
      [lbl("chart", "等级"), p.lvl],
      [lbl("book", "下级所需经验"), p.xpNext],
      [
        lbl("sprout", "等级成长/级"),
        levelGrowthSummary(this.core.prof, 1, this.core.mageWeapon, this.core.warriorStyle),
      ],
      [
        lbl("leaf", "等级成长累计"),
        levelGrowthSteps(p.lvl) > 0
          ? levelGrowthSummary(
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
      for (const key of DIMMABLE_ZERO_LABELS) {
        if (rawLabel.includes(`>${key}<`) && /^0(?:\.0+)?(?:%|\/s|\/秒)?$/.test(s))
          return true;
      }
      return false;
    };

    const renderRows = (
      items: [string, string | number][],
      isWide: (label: string) => boolean = () => false,
    ) =>
      items
        .map(([k, v]) => {
          const isDim = isDimRow(k, v);
          const formatted = compactSep(v);
          const wide = isWide(k) || formatted.length >= 10;
          return `<div class="row${isDim ? " dim" : ""}${wide ? " wide" : ""}"><span class="k">${k}</span><span class="v${isDim ? " dim" : ""}">${esc(formatted)}</span></div>`;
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
    if (statusTitle) statusTitle.textContent = "专属机制";
    if (weaponEl) weaponEl.hidden = !isShooter && !isMage;
    if (rulesEl) rulesEl.hidden = !isLaser && !isMissile && !isMage;
    if (rulesList) rulesList.innerHTML = "";

    // Compact style summary card for Warrior so right-top matches Shooter/Mage structure.
    if (this.warriorStyleCard) {
      if (isWarrior) {
        const isGreatsword = this.core.warriorStyle === "greatsword";
        this.warriorStyleCard.hidden = false;
        this.warriorStyleCard.innerHTML = isGreatsword
          ? `<div class="weapon-card-head"><h3 class="stats-group-title">${renderIcon("dagger", "1.05em")} <span>大剑流核心</span></h3><span class="hero-pill is-lv">重斩周期 3</span></div>` +
            `<div class="stat-group-grid weapon-stats">` +
            `<div class="row"><span class="k">${lbl("axe", "重斩倍率")}</span><span class="v">250% · 范围+50%</span></div>` +
            `<div class="row"><span class="k">${lbl("axe", "护甲穿透")}</span><span class="v">${pct(WARRIOR_BALANCE.armorPen)}</span></div>` +
            `</div>`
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
        const l = this.core.laser;
        specialEl.innerHTML = renderRows([
          [lbl("laser", "光束数量"), `${laserBeamCount(this.core)} 束`],
          [lbl("lightning", "单束基础 DPS"), laserDps(p, level).toFixed(1)],
          [lbl("clock", "每轮照射"), laserDuration(this.core).toFixed(2) + "s"],
          [lbl("battery", "常规回充"), laserRecharge(this.core).toFixed(2) + "s"],
          [
            lbl("recycle", "回充效率"),
            "+" + ((p.laserRechargeEfficiency ?? 0) * 100).toFixed(1) + "%",
          ],
          [
            lbl("repeat", "当前阶段"),
            l.phase === "channel"
              ? `照射 · 剩${l.remaining.toFixed(2)}s`
              : l.phase === "recharge"
                ? `回充 · 剩${l.remaining.toFixed(2)}s`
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
            ).toFixed(0) + "%/目标",
          ],
          [
            laserBeamCount(this.core) === 3
              ? lbl("target", "主/副束焦点")
              : lbl("target", "当前焦点"),
            (laserBeamCount(this.core) === 3
              ? [l, l.sideAims[-1], l.sideAims[1]]
              : [l]
            )
              .map((aim) => (aim.focus * 100).toFixed(0) + "%")
              .join("/"),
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
              "「余能回收」按主束击杀缩短回充，再计算回充效率，最低 0.05 秒。「冷却滑行」使回充期间首次冲刺将剩余时间减半。",
            ],
            ["聚焦", "学会「锁相」后持续照射同一目标积累焦点，回充期间保留焦点。"],
            ["成长", "主束最多 1 经验/秒，每轮最多 1；多束共享，附属束不计"],
            [
              "吸血",
              `主束按吸血属性的 ${pct(LASER_DAMAGE.lifesteal)} 效率和实际生命损失计算，每秒最多回复 ${pct(LASER.lifeStealHpPerSecond)} 最大生命，受腐化影响`,
            ],
            ["暴击与命中", "每个目标每 0.4 秒最多一次判定，多束共享时间窗"],
          ]);
        const upgrades = LASER_UPGRADES.filter((u) =>
          this.core.laserUpgrades.includes(u.id),
        );
        if (specialUpgradesTitle)
          specialUpgradesTitle.textContent =
            `当前升级 (${upgrades.length}/${LASER_UPGRADES.length})`;
        if (specialUpgradesList)
          specialUpgradesList.innerHTML = upgrades.length
            ? upgrades
                .map(
                  (u) =>
                    `<div class="special-upgrade"><span class="su-name">${esc(u.name)}</span><span class="su-desc">${esc(compactSep(u.desc))}</span></div>`,
                )
                .join("")
            : '<div class="special-upgrade-empty">Lv.4 起，每级获得一条武器升级</div>';
      } else if (isShooter && isMissile) {
        const m = this.core.missile;
        const twin = m.upgrades.includes("twin");
        const next = (m.rounds % MISSILE.cycle) + 1;
        const thirdEffects = [
          ...(m.upgrades.includes("pressure") ? ["增压"] : []),
          ...(p.upCounts["蜂巢弹舱"] ? ["蜂群"] : []),
          ...(p.upCounts["离子战斗部"] ? ["离子"] : []),
        ];
        specialEl.innerHTML = renderRows([
          [lbl("target", "主弹基准伤害"), missileDamage(this.core).toFixed(1)],
          [lbl("missile", "每轮主弹"), twin ? "2 枚" : "1 枚"],
          [
            lbl("sword", "常规单枚"),
            (twin ? MISSILE_DAMAGE.twin * 100 : 100).toFixed(0) + "% 基准",
          ],
          [
            lbl("repeat", "下一轮"),
            `${next}/${MISSILE.cycle}${
              next === MISSILE.cycle && thirdEffects.length ? " · 强化" : ""
            }`,
          ],
          [lbl("clock", "常规装填"), missileReload(this.core).toFixed(2) + "s"],
          [lbl("hourglass", "装填剩余"), m.reload.toFixed(2) + "s"],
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
              (beaconActive ? m.beaconUntil - this.core.time : 0).toFixed(1) + "s",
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
              `${Math.max(0, ...charges.map(([, charge]) => charge.count))}/${MISSILE.chargeThreshold}`,
            ],
          );
        }
        if (p.upCounts["应急装甲"]) {
          const armorActive = m.reload > 0 && this.core.time < m.armorUntil;
          statusRows.push(
            [lbl("shieldBadge", "应急装甲"), armorActive ? "生效中" : "未生效"],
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
                ? `${thirdEffects.join(" · ")}，每第 ${MISSILE.cycle} 轮共同触发`
                : "尚未获得蜂群、离子或重型增压能力",
            ],
            [
              "本轮装填",
              `${(m.reload > 0 ? m.reloadTotal : missileReload(this.core)).toFixed(2)} 秒；按发射时的属性确定`,
            ],
            [
              "吸血",
              `主爆炸按吸血属性的 ${pct(MISSILE_DAMAGE.lifesteal)} 效率和实际生命损失计算，每秒最多回复 ${pct(MISSILE.healHpPerSecond)} 最大生命，受腐化影响`,
            ],
            [
              "成长与派生",
              `${this.core.tutorialMode ? "教程命中不授经验；" : ""}主爆炸每轮最多 1 经验，小弹、电弧与余烬不计`,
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
            `当前升级 (${upgrades.length}/${MISSILE_UPGRADES.length})`;
        if (specialUpgradesList)
          specialUpgradesList.innerHTML = upgrades.length
            ? upgrades
                .map(
                  (u) =>
                    `<div class="special-upgrade"><span class="su-name">${esc(u.name)}</span><span class="su-desc">${esc(compactSep(u.desc))}</span></div>`,
                )
                .join("")
            : '<div class="special-upgrade-empty">Lv.4 起，每级获得一条武器升级</div>';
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
        const wheel = grandmaster
          ? `第${this.core.mageCastsInPhase + 1}/${MAGE_CASTS_PER_ELEMENT}拍 · ${mageBeatLabel(this.core)} · 主${mainName} · 副${subNames}`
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
          ? `六反应全解锁 · 专精 ${this.core.mageReactionIds.map((id) => MAGE_REACTIONS[id].name).join("/") || "—"}`
          : this.core.mageReactionIds.length
            ? this.core.mageReactionIds
                .map((id) => MAGE_REACTIONS[id].name)
                .join("/")
            : "未领悟";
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
                    `${mageBeatLabel(this.core)} · ×${beatMul.toFixed(2)}`,
                  ],
                ] as [string, string][])
              : []),
            [wheelLabel, wheel],
            [lbl("meteor", "法阵直伤"), el ? bodyDamage.toFixed(1) : "—"],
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
              ? `${prismLabel}${prism ? ` · ${MAGE_ELEMENTS[prism.element].name}→${elementName} · ${prism.t.toFixed(1)}s · ${prism.charges}发` : " · 待生成"}`
              : "未领悟",
          ],
          [
            lbl("puzzle", "棱镜特化"),
            prismTier > 0
              ? this.core.mageSuit === "A"
                ? "A · 最多两处"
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
          [lbl("clock", "ICD"), `${mageReactionIcd(this.core).toFixed(1)}s`],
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
                ? "六反应全解锁，按目标附着取第一条成立反应；已拥有专精优先，其次 融化>裂焰、急淬>霜缚、超载>超导"
                : "目标带匹配元素附着即可触发，不要求冻结/叠满；层数只提高反应强度；A/B 套装按当前元素唯一决定",
            ],
            [
              "反应来源",
              MAGE_REACTION_SOURCES,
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
              `法阵直伤 = 基准 ×${MAGE_BALANCE.directDamageMul} × 元素倍率` +
                (grandmaster ? ` × 当前拍倍率 ${beatMul.toFixed(2)}` : "") +
                (p.upCounts["第四拍"] ? `。第四拍本体另 ×${MAGE_BALANCE.fourthBeatDirectMul}，反应不受该天赋加成` : "") +
                (grandmaster ? "。反应使用拍后基准，灼烧按完整基准。" : "。咏唱调律只加施法速度与法阵范围。"),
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
                    "分影/双影协奏",
                    "分影：第 4 下召唤左右残影，法阵 80%，只挂附着/触发反应，反应伤害 60%；双影协奏：双影常驻，第 2/4 下协同，法阵 100%，反应伤害 80%；独立反应预算、无视本体 ICD、不结算直伤",
                  ],
                ] as [string, string][])
              : []),
          ]);
        const elementHistory = this.core.mageElements.map((id, index) => {
          const def = MAGE_ELEMENTS[id];
          const level = this.core.mageElementPickLevels[index] ?? 0;
          return {
            name: `${renderTalentIcon(def.ico, "1.05em")} ${esc(`元素 · ${def.name}（${level > 0 ? `Lv${level}` : "DEV"}）`)}`,
            desc: `本局第 ${index + 1} 元素 · 状态 ${def.statusName}`,
          };
        });
        const reactionHistory = this.core.mageReactionIds.map((id, index) => {
          const def = MAGE_REACTIONS[id];
          const level = this.core.mageReactionUnlockLevels[index] ?? 0;
          return {
            name: `${renderIcon("yinYang", "1.05em")} ${esc(`${def.name}（${level > 0 ? `Lv${level}` : "DEV"}）`)}`,
            desc: `${MAGE_ELEMENTS[def.from].name}→${MAGE_ELEMENTS[def.to].name} · ${def.desc}`,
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
      } else if (isShooter) {
        const level = this.core.specialLevel;
        const specialStats = getSpecialLevelStats(level);
        const upgrades = this.core.specialUpgrades.flatMap((id) => {
          const found = SPECIAL_UPGRADES.find((item) => item.id === id);
          return found ? [found] : [];
        });
        const rows: [string, string][] = [
          [lbl("sprout", "武器成长"), "强化弹每次直击 +1 经验"],
          [lbl("trident", "强化穿透"), `+${specialStats.pierceBonus}`],
          [lbl("bird", "飞行"), specialStats.infiniteFlight ? "无限" : "有限"],
        ];
        if (this.core.specialLoaded) rows.push([lbl("arrowUp", "下一发"), "已装填强化弹"]);
        const effects = [
          this.core.dodgeNextCrit ? "必暴" : "",
          this.core.dodgeNextDmg > 1 ? `伤害 +${pct(this.core.dodgeNextDmg - 1)}` : "",
        ].filter(Boolean);
        if (effects.length) rows.push([lbl("lightning", "下次强化弹直击"), effects.join(" · ")]);
        specialEl.innerHTML = renderRows(rows);
        if (specialUpgradesTitle)
          specialUpgradesTitle.textContent =
            `当前升级 (${upgrades.length}/${SPECIAL_UPGRADES.length})`;
        if (specialUpgradesList)
          specialUpgradesList.innerHTML = upgrades.length
            ? upgrades
                .map(
                  (upgrade) =>
                    `<div class="special-upgrade"><span class="su-name">${esc(upgrade.name)}</span><span class="su-desc">${esc(compactSep(upgrade.desc))}</span></div>`,
                )
                .join("")
            : '<div class="special-upgrade-empty">尚未获得强化弹升级</div>';
      }
    }

    const tl = element("talent-list");
    const learned = Object.entries(p.upCounts).filter(([, lv]) => lv > 0);
    const talentTitle = document.getElementById("stat-talents-title");
    if (talentTitle)
      talentTitle.textContent = `已学天赋 · ${learned.length} 项`;
    if (!learned.length) {
      tl.innerHTML = '<div class="talent-empty">暂未习得任何天赋</div>';
    } else {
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
        const tierOf = (n: string) => {
          const u = UPGRADES.find((item) => item.n === n);
          return u ? displayTalentTier(u, UPGRADES) : 0;
        };
        inCat.sort((x, y) => tierOf(x[0]) - tierOf(y[0]) || y[1] - x[1]);
        if (!inCat.length) continue;
        const catIco = CAT_ICO[cat] ? renderTalentIcon(CAT_ICO[cat], "1.05em") : "";
        const catColor = CAT_COLOR[cat] || "#e8fbff";
        html += `<div class="talent-cat-group">`;
        html += `<div class="talent-cat-header" style="color:${catColor}">${catIco ? `${catIco} ` : ""}${esc(cat)} <span class="talent-cat-count">${inCat.length}</span></div>`;
        html += `<div class="talent-badge-grid">`;
        for (const [n, lv] of inCat) {
          const u = UPGRADES.find((item) => item.n === n)!;
          html += renderTalentBadge(u, lv);
        }
        html += `</div></div>`;
      }
      tl.innerHTML = html;
    }

    this.renderHeroBanner(false, wave);
    this.syncDimBadges();
    this.bindTalentGrid();
    this.updateAllScrollHints();
  }

  private renderTalentDetail(name: string): void {
    const slot = this.detailSlotEl;
    if (!slot) return;

    const p = this.core.player;
    const u = UPGRADES.find((item) => item.n === name);
    if (!u) {
      slot.className = "talent-detail-slot";
      slot.innerHTML =
        '<div class="td-empty">悬停、点击或键盘聚焦任意天赋徽章查看效果</div>';
      return;
    }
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
    const chain = talentChain(u, UPGRADES);
    const requirement = talentRequirement(u);
    const displayTier = displayTalentTier(u, UPGRADES);
    const showLevel = u.max > 1;

    slot.scrollTop = 0;
    slot.className = `talent-detail-slot tt-t${displayTier}`;
    slot.innerHTML = `
      <div class="td-header">
        <span class="td-ico" aria-hidden="true">${renderTalentIcon(u.ico, "22px")}</span>
        <div class="td-title-wrap">
          <div class="td-name t${displayTier}">${esc(u.n)}</div>
          <div class="td-sub">
            <span class="td-tier t${displayTier}">${esc(TIERS[displayTier])}</span>
            <span class="td-cat" style="color:${catColor}">[${esc(u.cat)}${chain ? `·L${chain.current}/${chain.max}` : ""}]</span>
            ${requirement ? `<span class="td-lvl">${esc(requirement)}</span>` : ""}
            ${showLevel ? `<span class="td-lvl">Lv.${lv}/${u.max}</span>` : ""}
          </div>
        </div>
      </div>
      <div class="td-desc">${replaceEmojisWithIcons(compactSep(desc))}</div>
      ${
        showLevel
          ? `<div class="td-box is-cur"><span class="td-box-k">当前 Lv.${lv}</span><span class="td-box-v">${replaceEmojisWithIcons(compactSep(curDesc))}</span></div>`
          : ""
      }
      ${
        lv < u.max
          ? `<div class="td-box is-next"><span class="td-box-k">下级</span><span class="td-box-v">${replaceEmojisWithIcons(compactSep(u.pv(p)))}</span></div>`
          : ""
      }
    `;
  }

  private bindTalentGrid(): void {
    const tl = document.getElementById("talent-list");
    const slot = this.detailSlotEl;
    if (!tl || !slot) return;

    const badges = Array.from(tl.querySelectorAll<HTMLElement>("span[data-n]"));
    const tagOf = (target: EventTarget | null) =>
      target instanceof Element
        ? target.closest<HTMLElement>("span[data-n]")
        : null;

    const setActiveBadge = (target: HTMLElement | null) => {
      for (const b of badges) b.classList.remove("is-active", "active");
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
        slot.innerHTML =
          '<div class="td-empty">习得天赋后，悬停/点击/聚焦徽章可在此查看完整效果</div>';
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
      showPinned();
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
      if (badge && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        pinBadge(badge);
      }
    };

    // Keep floating legacy tooltip hidden so it never covers the badge grid.
    document.getElementById("talent-tooltip")?.classList.add("hidden");
  }
}
