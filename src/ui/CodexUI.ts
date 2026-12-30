import { UPGRADES } from "../game/data/talents";
import { talentRequirementText } from "../i18n/gameText";
import { IS_DEMO } from "../config/edition";
import { isEn, pickText, t } from "../i18n";
import { weaponName, rarityName, damageTypeName, attackFeatureName } from "../i18n/gameText";
import { entrySlot, entryCopy } from "../i18n/codexText";
import { codexAvailable } from "../game/codex/CodexSystem";
import type { GameCore } from "../game/core/GameCore";
import type { AttackFeature } from "../game/core/types";
import { armorFactor, eliteAttackMultiplier, materialBonus } from "../game/core/DamageMath";
import {
  CODEX_ENTRIES as allEntries,
  ENEMY_ENTRIES,
  WEAPON_ENTRIES as references,
  type CodexEntry,
} from "../game/codex/codexData";
import { ETYPES, enemyWeight } from "../game/data/enemies";
import { BOSS, BOSS_HP_GROWTH } from "../game/data/boss";
import { COMBAT_BALANCE } from "../game/data/combatBalance";
import { DAMAGE_TYPES, RESISTANCE_TYPES } from "../game/data/damageTypes";
import { ELITE_XP_STEP, ELITE_BOX_DROP_RATE } from "../game/data/constants";
import { CODEX_WEAPONS, type CodexWeaponId } from "../game/codex/weaponCodex";
import { TIERS, TIER_COLOR } from "../game/data/talents";
import { spriteImageSrc } from "../game/rendering/assetRegistry";
import { element } from "./dom";
import { esc, renderTalentIcon, replaceEmojisWithIcons } from "./icons";

const CODEX_ENTRIES = allEntries.filter(codexAvailable);
const WEAPON_ENTRIES = references.filter(codexAvailable);
const locked = (group: string) => IS_DEMO && (group === "法师" || group === "战士");
const groupName = (group: string) => isEn() ? new Map([["全部","All"],["射手","Gunner"],["法师","Mage"],["战士","Warrior"],["武器","Weapons"],["敌人","Enemies"]]).get(group) ?? group : group;
const ALL = "全部" as const;
const ENEMY = "敌人" as const;
const WEAPON = '武器' as const;
// v165：旧表已删除，图鉴只保留当前职业池分区。
// 槽位轴不进分区——16 个 tab 会让图鉴变成噪音；槽位在条目详情里显示。
const GROUPS = ["射手", "法师", "战士"] as const;
type Filter = typeof ALL | typeof ENEMY | typeof WEAPON | (typeof GROUPS)[number];
const FILTERS: readonly Filter[] = [ALL, ...GROUPS, WEAPON, ENEMY];

function tierName(entry: CodexEntry): string {
  return isEn() ? rarityName(entry.tier ?? 0) : TIERS[entry.tier ?? 0] ?? "普通";
}

/** 强调色：天赋按稀有度，敌人按是否精英（精英金色，普通怪浅白）。 */
function accentColor(entry: CodexEntry): string {
  if (entry.cat === "weapon" && entry.weapon) return CODEX_WEAPONS[entry.weapon].color;
  if (entry.cat === "enemy") return entry.boss ? "#ff8c3a" : entry.elite ? "#ffd24a" : "#c7cff2";
  return TIER_COLOR[entry.tier ?? 0] ?? TIER_COLOR[0];
}

/**
 * 职业池卡片的「槽位 · 层级」标注（设计文档 §3.4：变体与流派必须可见）。
 * 旧表没有槽位概念 → 返回空串。
 */
function chainMeta(entry: CodexEntry): string {
  const step = entry.layer && entry.chainLength ? `L${entry.layer}/${entry.chainLength}` : "";
  const card = isEn() && entry.requirement ? UPGRADES.find(u => u.n === entry.name) : undefined;
  return [entrySlot(entry), step, card ? talentRequirementText(card) : entry.requirement].filter(Boolean).join(" · ");
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const FEATURE_LABELS: Record<AttackFeature, string> = {
  slash: "斩击", pierce: "穿刺", impact: "冲击", beam: "光束", explosion: "爆炸",
};
const ARMOR_TYPES = Object.values(DAMAGE_TYPES)
  .filter((type) => type.mitigation === "armor").map((type) => type.label).join("、");

/**
 * 敌人详情里的属性表。
 *
 * 数值直接读 `ETYPES`，与真实刷新/战斗同源；精英条目复用基础怪配置，
 * 再单列一行精英修正，避免把加成后的数字误当成基础值。
 */
function enemyStatsHtml(entry: CodexEntry): string {
  if (!entry.link) return "";
  const cfg = ETYPES[entry.link];
  if (!cfg) return "";
  const def = cfg.defense ?? 0;
  const taken = armorFactor(def, COMBAT_BALANCE.armorK, 0);
  const armorNote = `${ARMOR_TYPES}按基础护甲承伤 ${pct(taken)}（减伤 ${pct(1 - taken)}）。元素与真实伤害无视护甲。`;
  const resText = RESISTANCE_TYPES
    .map((k) => `${damageTypeName(k)} ${pct(cfg.resistances?.[k] ?? 0)}`)
    .join(" · ");
  const weaknesses = (Object.keys(FEATURE_LABELS) as AttackFeature[])
    .filter((feature) => cfg.materialBonuses?.[feature])
    .map((feature) => `${attackFeatureName(feature)} +${pct(materialBonus(cfg.materialBonuses, [feature]))}`)
    .join(" · ");
  const rows: [string, string, string][] = [
    ["生命", String(cfg.hp), entry.boss
      ? `第 10 波按波次成长，另乘首领专属难度与命运税倍率。第 ${BOSS_HP_GROWTH.fromWave} 波 ${BOSS_HP_GROWTH.baseHp.toLocaleString()} HP，之后每 ${BOSS_HP_GROWTH.everyWaves} 波 ×${BOSS_HP_GROWTH.multiplier}`
      : entry.elite ? "按波次成长，再乘 5、普通难度生命倍率与精英额外倍率" : "基础生命；生成时按波次成长"],
    ["攻击", String(cfg.dmg), entry.elite
      ? `按波次与难度成长。精英第 4 波 ×${eliteAttackMultiplier(4)}、第 8 波 ×${eliteAttackMultiplier(8)}、第 12 波起 ×${eliteAttackMultiplier(12)}`
      : "基础攻击，生成时按波次与难度成长"],
    ["移速", String(cfg.speed), "像素/秒，越大移动越快"],
    ["半径", String(cfg.r), "碰撞与受击体积"],
    ["经验", entry.boss ? `精英 ×${BOSS.reward.xpMul}` : entry.elite ? `25 + (波次−1) ×${ELITE_XP_STEP}` : String(cfg.xp), entry.boss ? `按当波精英经验×${BOSS.reward.xpMul}，乘难度与深渊经验倍率后取整` : entry.elite ? "乘难度与深渊经验倍率后取整" : "乘难度与深渊经验倍率，无掉落子体除外"],
    ["护甲", def > 0 ? String(def) : "—", armorNote],
    ["抗性", resText, `0% 为中性，正值减伤，负值为弱点。范围 ${pct(COMBAT_BALANCE.resistanceFloor)} 至 ${pct(COMBAT_BALANCE.resistanceCap)}。`],
    ["材质弱点", weaknesses || "无", "攻击特征匹配时增加伤害，多项只取最高。真实伤害不享受此加成。"],
    [
      "解锁波次",
      entry.boss ? "10 / 20 / 30…" : entry.spawnWave !== undefined ? String(entry.spawnWave) : cfg.w0 < 999 ? String(cfg.w0) : "特殊生成",
      entry.boss ? "每 10 波替代普通怪与精英，不进入随机池" : entry.spawnHint ?? (cfg.w0 < 999 ? "首次进入普通刷新池的波次" : "由其他敌人的机制生成，不进入随机刷新池"),
    ],
    [
      "入池权重",
      entry.elite || entry.boss || cfg.w0 >= 999 ? "不进入普通池" : String(enemyWeight(entry.link, cfg.w0)),
      entry.elite ? "按指定批次出场，首领波不出现" : entry.boss || cfg.w0 >= 999 ? "特殊生成" : "解锁时的主题权重，仅用于随机抽取。固定阵容和主题保底另计",
    ],
  ];
  if (entry.elite)
    rows.push([
      "精英强化",
      "生命 ×5 · 移速 ×0.8 · 半径 ×1.8",
      `普通宝箱 ${Math.round(ELITE_BOX_DROP_RATE*100)}% 概率（宝箱祝福），血包与经验必掉；分裂词缀产生非精英基础物种且无掉落`,
    ]);
  if (isEn()) {
    const labels = ["HP", "Attack", "Move Speed", "Radius", "XP", "Armor", "Resistance", "Material Weakness", "First Wave", "Weight", "Elite Bonuses"];
    const hints = [
      entry.boss ? `Wave scaling. W${BOSS_HP_GROWTH.fromWave}: ${BOSS_HP_GROWTH.baseHp} HP, then ×${BOSS_HP_GROWTH.multiplier} every ${BOSS_HP_GROWTH.everyWaves} waves.` : entry.elite ? "Wave scaling ×5, then normal and elite difficulty modifiers." : "Base HP scales with wave.",
      entry.elite ? `Wave and tier scaling. W4 ×${eliteAttackMultiplier(4)}, W8 ×${eliteAttackMultiplier(8)}, W12+ ×${eliteAttackMultiplier(12)}.` : "Scales with wave and difficulty.",
      "Pixels per second.", "Collision and hit radius.", "Adjusted for difficulty and Abyss. Summons without drops grant none.",
      `Takes ${pct(taken)} after base armor. Elemental and true damage bypass armor.`,
      `Positive reduces damage, negative increases it. Range: ${pct(COMBAT_BALANCE.resistanceFloor)} to ${pct(COMBAT_BALANCE.resistanceCap)}.`,
      "Only the strongest matching bonus applies. Excludes true damage.",
      entry.boss ? "Replaces regular and elite spawns every 10 waves." : entry.elite ? "Fixed batches outside boss waves." : cfg.w0 >= 999 ? "Spawned by other enemies." : "First wave in the regular pool.",
      "Random selection only. Excludes fixed lineups and guaranteed spawns.",
      `${Math.round(ELITE_BOX_DROP_RATE*100)}% normal chest chance. Always drops HP and XP. Split copies are normal and drop nothing.`,
    ];
    rows.forEach((row, i) => {
      row[0] = labels[i];
      row[1] = row[1].replace("无", "None").replace("精英", "Elite").replace("波次", "Wave").replace("特殊生成", "Special").replace("不进入普通池", "Excluded").replace("生命 ×5 · 移速 ×0.8 · 半径 ×1.8", "HP ×5 · Speed ×0.8 · Radius ×1.8");
      row[2] = hints[i];
    });
  }
  return `<div class="cx-d-stats">
    <div class="cx-d-stats-title">${pickText("怪物属性", "Enemy Stats")}</div>
    ${rows
      .map(
        ([k, v, n]) =>
          `<div class="cx-stat-row"><span class="cx-stat-k">${k}</span><span class="cx-stat-v">${v}</span><span class="cx-stat-note">${n}</span></div>`,
      )
      .join("")}
  </div>`;
}

/**
 * 条目图标：天赋/武器用像素 SVG，敌人用贴图。
 * 贴图经 `assetRegistry.spriteImageSrc()` 取得 —— 换贴图（manifest 或像素矩阵）时这里零改动。
 */
function iconHtml(entry: CodexEntry): string {
  if (entry.spr) {
    const src = spriteImageSrc(entry.spr);
    if (src) return `<img class="cx-spr" src="${src}" alt="" />`;
  }
  return `<span class="cx-ico">${entry.icon ? renderTalentIcon(entry.icon, "1em") : "?"}</span>`;
}

/**
 * 图鉴面板（只读）。
 *
 * - **只读语义**：本类不修改存档，唯一写入是打开时的 `backfill`（只补不覆盖，幂等）。
 * - 供开始界面与暂停界面共用：关闭时只隐藏自身，不改变下层 overlay 的显示状态。
 * - 隐藏天赋不在此出现：它在 `codexData` 构建期已被过滤，分母与列表同源。
 * - 敌人条目使用游戏内同一套逻辑贴图名，未解锁时以灰度剪影呈现。
 */
export class CodexUI {
  private filter: Filter = ALL;
  private selected: string | null = null;
  private origin: HTMLElement | null = null;

  constructor(private readonly core: GameCore) {
    element("btn-codex").onclick = () => this.open();
    element("btn-codex-close").onclick = () => this.close();
    element("codex-tabs").onclick = (event) => this.pickFilter(event);
    element("codex-grid").onclick = (event) => this.pickEntry(event);
  }

  get isOpen(): boolean {
    return !element("ov-codex").classList.contains("hidden");
  }

  open(): void {
    if (this.isOpen) return;
    this.origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // 老玩家的战绩应体现在图鉴里；backfill 只补不覆盖，重复调用幂等。
    this.core.codex.load();
    this.core.codex.backfill(this.core.storage.read());
    this.selected = null;
    element("ov-codex").classList.remove("hidden");
    this.render();
    element("codex-grid").scrollTop = 0;
    element("btn-codex-close").focus({ preventScroll: true });
  }

  close(): void {
    element("ov-codex").classList.add("hidden");
    this.hideDetail();
    this.origin?.focus({ preventScroll: true });
    this.origin = null;
  }

  onLocaleChanged(): void { if (this.isOpen) this.render(); }

  private pickFilter(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLElement>("[data-group]");
    const group = button?.dataset.group;
    if (!group || locked(group) || !FILTERS.includes(group as Filter)) return;
    this.filter = group as Filter;
    this.selected = null;
    this.render();
    element("codex-grid").scrollTop = 0;
    element("codex-tabs").querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  private pickEntry(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const cell = target.closest<HTMLElement>("[data-id]");
    const id = cell?.dataset.id;
    if (!id || !cell || !this.visibleEntries().some(entry => entry.id === id)) return;
    // 切换选择时保留网格节点和滚动位置，详情可能会压缩下方的可视区。
    const previous = element("codex-grid").querySelector<HTMLElement>(".selected");
    previous?.classList.remove("selected");
    previous?.setAttribute("aria-pressed", "false");
    previous?.removeAttribute("aria-describedby");
    this.selected = id;
    cell.classList.add("selected");
    cell.setAttribute("aria-pressed", "true");
    cell.setAttribute("aria-describedby", "codex-detail");
    this.renderDetail();
    cell.focus({ preventScroll: true });
    cell.scrollIntoView({ block: "nearest" });
  }

  private visibleEntries(filter: Filter = this.filter): readonly CodexEntry[] {
    if (filter === ALL) return CODEX_ENTRIES;
    if (filter === ENEMY) return ENEMY_ENTRIES;
    if (filter === WEAPON) return WEAPON_ENTRIES;
    return CODEX_ENTRIES.filter(entry => entry.group === filter);
  }

  /** Reference pages are always readable, separate from earned collection progress. */
  private countLabel(entries: readonly CodexEntry[]): string {
    if (IS_DEMO && entries === CODEX_ENTRIES) {
      const p = this.core.codex.progress();
      return `${p.unlocked}/${p.total} · ${p.enemies.unlocked}/${p.enemies.total}`;
    }
    const references = entries.filter(entry => entry.cat === "weapon").length;
    const collection = entries.filter(entry => entry.cat !== "weapon");
    const unlocked = collection.filter(entry => this.core.codex.isUnlocked(entry.id)).length;
    return [references ? `${pickText("资料 ", "Guides ")}${references}` : "", collection.length ? `${pickText("已收集 ", "Collected ")}${unlocked}/${collection.length}` : ""].filter(Boolean).join(" · ");
  }

  private sectionHtml(title: string, entries: readonly CodexEntry[]): string {
    if (!entries.length) return "";
    const categories: readonly [string, (entry: CodexEntry) => boolean][] = [
      [pickText("武器介绍", "Overview"), entry => entry.cat === "weapon" && entry.referenceKind === "overview"],
      [pickText("武器升级", "Upgrades"), entry => entry.cat === "weapon" && entry.referenceKind === "upgrade"],
      [pickText("机制说明", "Mechanics"), entry => entry.cat === "weapon" && entry.referenceKind === "mechanic"],
      [pickText("天赋", "Talents"), entry => entry.cat === "talent"],
      [pickText("敌人", "Enemies"), entry => entry.cat === "enemy"],
    ];
    return `<section class="cx-section"><h3 class="cx-section-title"><span class="cx-section-label">${title}</span><span>${this.countLabel(entries)}</span></h3>${categories.map(([label, matches]) => {
      const items = entries.filter(matches);
      if (!items.length) return "";
      return `<div class="cx-group${items.length === 1 ? " single" : ""}">` +
        `<h4 class="cx-section-kind">${label} · ${items.length}</h4>` +
        `<div class="cx-section-grid">${items.map(entry => this.cellHtml(entry)).join("")}</div></div>`;
    }).join("")}</section>`;
  }

  private groupedEntriesHtml(): string {
    const entries = this.visibleEntries();
    const weapons = (Object.keys(CODEX_WEAPONS) as CodexWeaponId[]).map(id => {
      const weapon = CODEX_WEAPONS[id];
      if (locked(weapon.group) && (this.filter === ALL || this.filter === WEAPON)) return `<button disabled class="cx-section is-demo-locked">${weaponName(id)} · ${t("codex.lockedGroupHint")}</button>`;
      return this.sectionHtml(`${renderTalentIcon(weapon.icon, "1.1em")} ${esc(groupName(weapon.group))} · ${esc(weaponName(id))}`, entries.filter(entry => entry.weapon === id));
    }).join("");
    const shared = [...new Set(entries.filter(entry => entry.cat === "talent" && !entry.weapon).map(entry => entry.group ?? "通用"))]
      .map(group => this.sectionHtml(`${group} · 共通天赋`, entries.filter(entry => entry.cat === "talent" && !entry.weapon && (entry.group ?? "通用") === group))).join("");
    const enemies = entries.filter(entry => entry.cat === "enemy");
    return weapons + shared +
      this.sectionHtml(pickText("普通怪", "Regular"), enemies.filter(entry => !entry.elite && !entry.boss && (ETYPES[entry.link ?? ""]?.w0 ?? 999) < 999)) +
      this.sectionHtml(pickText("衍生怪", "Summons"), enemies.filter(entry => !entry.elite && !entry.boss && (ETYPES[entry.link ?? ""]?.w0 ?? 999) >= 999)) +
      this.sectionHtml(pickText("精英", "Elite"), enemies.filter(entry => entry.elite)) +
      this.sectionHtml(pickText("首领", "Boss"), enemies.filter(entry => entry.boss));
  }

  private cellHtml(entry: CodexEntry): string {
    const codex = this.core.codex;
    if (!codex.isUnlocked(entry.id)) {
      // 未解锁：灰度剪影 + ???，不暴露描述与数值
      const meta = entry.cat === "enemy" ? pickText("未击杀", "Not Slain") : tierName(entry);
      return `<button class="cx-cell locked" data-id="${esc(entry.id)}" aria-pressed="false">
        ${iconHtml(entry)}
        <span class="cx-name">???</span>
        <span class="cx-meta">${meta}</span>
      </button>`;
    }
    const meta =
      entry.cat==='weapon' ? entrySlot(entry) : entry.cat === "enemy"
        ? `${pickText("击杀 ", "Kills ")}${codex.killCount(entry.id)}`
        : `${tierName(entry)} · Lv.${codex.maxLevel(entry.id)}`;
    return `<button class="cx-cell" data-id="${esc(entry.id)}" aria-pressed="false" style="--entry-ink:${accentColor(entry)}">
      ${iconHtml(entry)}
      <span class="cx-name">${esc(entryCopy(entry)[0])}</span>
      <span class="cx-meta">${meta}</span>
    </button>`;
  }

  private render(): void {
    const codex = this.core.codex;
    const progress = codex.progress();
    element("codex-progress").innerHTML =
      `${pickText("天赋 ", "Talents ")}${progress.unlocked}/${progress.total}${pickText(" · 敌人 ", " · Enemies ")}${progress.enemies.unlocked}/${progress.enemies.total} · ${pickText("武器资料 ", "Guides ")}${WEAPON_ENTRIES.length}` +
      `<span class="cx-progress-help">${pickText("（直接查看）", " (Open)")}</span>`;

    element("codex-tabs").innerHTML = FILTERS.map((group) => {
      const label = groupName(group);
      if (locked(group)) return `<button class="cx-tab is-demo-locked" disabled data-group="${group}">${label}<span>${t("demo.fullGameShort")}</span></button>`;
      const count = this.countLabel(this.visibleEntries(group));
      const active = group === this.filter ? " active" : "";
      return `<button class="cx-tab${active}" data-group="${group}" aria-label="${label} · ${count}" aria-pressed="${group === this.filter}">${label}<span>${count}</span></button>`;
    }).join("");

    element("codex-grid").innerHTML = this.groupedEntriesHtml();

    this.renderDetail();
  }

  private renderDetail(): void {
    const entry = this.selected
      ? this.visibleEntries().find((item) => item.id === this.selected)
      : undefined;
    if (!entry) {
      this.selected = null;
      this.hideDetail();
      return;
    }
    const codex = this.core.codex;
    const detail = element("codex-detail");
    const unlocked = codex.isUnlocked(entry.id);
    detail.classList.remove("hidden");
    detail.scrollTop = 0;

    if (!unlocked) {
      const meta =
        entry.cat === "enemy"
          ? `${entry.boss ? pickText("首领", "Boss") : pickText("敌人", "Enemies")}${pickText(" · 未击杀", " · Not defeated")}`
          : `${tierName(entry)} · ${groupName(entry.group ?? "")}${chainMeta(entry) ? ` · ${chainMeta(entry)}` : ""}${pickText(" · 未解锁", " · Locked")}`;
      const hint =
        entry.cat === "enemy" ? pickText("击杀该敌人后解锁。", "Defeat this enemy to unlock.") : pickText("在冒险中获得该天赋后解锁。", "Pick this talent during a run to unlock it.");
      detail.innerHTML = `
        <div class="cx-d-name">???</div>
        <div class="cx-d-meta">${meta}</div>
        <div class="cx-d-desc">${hint}</div>`;
      return;
    }

    const meta =
      entry.cat==='weapon' ? `${entry.weapon ? weaponName(entry.weapon) : entry.group} · ${entrySlot(entry)}${pickText(" · 直接查看", " · Open")}` : entry.cat === "enemy"
        ? `${entry.boss ? pickText("首领", "Boss") : pickText("敌人", "Enemies")} · ${pickText("累计击杀 ", "Total Kills ")}${codex.killCount(entry.id)}`
        : `${tierName(entry)} · ${groupName(entry.group ?? "")}${chainMeta(entry) ? ` · ${chainMeta(entry)}` : ""}${pickText(" · 历史最高 Lv.", " · Best Lv.")}${codex.maxLevel(entry.id)}`;
    detail.innerHTML = `
      <div class="cx-d-name" style="color:${accentColor(entry)}">${entry.icon ? `${renderTalentIcon(entry.icon, "1.1em")} ` : ""}${esc(entryCopy(entry)[0])}</div>
      <div class="cx-d-meta">${esc(meta)}</div>
      <div class="cx-d-desc">${replaceEmojisWithIcons(entryCopy(entry)[1])}</div>
      ${entry.cat === "enemy" ? enemyStatsHtml(entry) : ""}`;
  }

  private hideDetail(): void {
    const detail = element("codex-detail");
    detail.classList.add("hidden");
    detail.innerHTML = "";
  }
}
