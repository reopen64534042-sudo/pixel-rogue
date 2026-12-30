import { pickText } from "../../i18n";
import { entrySlot, upgradeCopy } from "../../i18n/codexText";
import { talentName, talentCodexText, attrStatLabel } from "../../i18n/gameText";
import { isEn } from "../../i18n";
import { TALENT_ENTRIES } from "../../game/codex/codexData";
import { CODEX_WEAPONS } from "../../game/codex/weaponCodex";
import { ATTR_DEFS, formatAttrDelta } from "../../game/core/AttributeSystem";
import { DOMAIN_UPGRADES, DOMAIN_XP } from "../../game/data/domain";
import { MAGE_ELEMENTS, MAGE_REACTIONS, MAGE_STAFF_UPGRADES, STAFF_LEVELS } from "../../game/data/elementalMage";
import { LASER_UPGRADES, LASER_XP } from "../../game/data/laser";
import { MISSILE_UPGRADES, MISSILE_XP } from "../../game/data/missile";
import { SPECIAL_LEVELS, SPECIAL_UPGRADES } from "../../game/data/specialShot";
import type { RunDetails } from "../../game/meta/runDetails";
import type { RunRecord } from "../../services/StorageService";
import { ELEMENT_ICON_ID, esc, iconForEmoji, WEAPON_ICON_ID, type IconId } from "../icons";
import { action, blank, button, chevron, digits, icon, notice, row, section, tag, weaponName } from "./elements";

const talentByName = new Map(TALENT_ENTRIES.map(item => [item.name, item]));
const pointIcons: Readonly<Record<string, IconId>> = {
  attack: "sword", domainValue: "star", fireRate: "fastForward", critChance: "target",
  critMultiplier: "starburst", globalDamageBonus: "arrowUp", maxHp: "heart", defense: "armor",
  dodge: "dash", lifesteal: "blood", regen: "sprout", moveSpeed: "boot", attackRange: "ruler",
  area: "wave", laserRechargeEfficiency: "battery",
};

function pick(id: string, expanded: string, index: string, art: IconId, label: string,
              extra: string, desc?: string, color = "var(--aqua)") {
  const open = expanded === id;
  const content = `<span class="pick-no">${index}</span>${icon(art, 22)}<b>${esc(label)}</b><small>${esc(extra)}</small>${chevron}`;
  return `<div class="pick ${open ? "is-open" : ""}" style="--color:${color}">
    ${button("expand", id, content, "", `aria-expanded="${open}" aria-controls="career-pick-${id}"`)}
    <p id="career-pick-${id}" ${open ? "" : "hidden"}>${esc(desc || "当前图鉴中没有该条目的说明，保留战绩中的原名。")}</p></div>`;
}

export function talents(record: RunRecord, expanded: string): string {
  const ordered = record.details?.talents;
  const names = ordered ?? Object.keys(record.up).filter(k => record.up[k] > 0);
  const title = section("book", ordered ? pickText("天赋选择顺序", "Talent Pick Order") : pickText("已记录的天赋", "Recorded Talents"),
    `<small>${names.length} ${pickText("项 · 说明取自当前图鉴", "entries · Current Codex")}</small>`);
  const list = names.map((name, i) => {
    const item = talentByName.get(name);
    const color = ["#9ad7fc", "#83efc0", "#d9a0ff", "#ffd24a"][item?.tier ?? 0];
    return pick("talent" + i, expanded, ordered ? digits(i + 1) : "·",
      iconForEmoji(item?.icon ?? "") ?? "book", talentName(name), ordered ? item ? entrySlot(item) : pickText("未收录", "Unknown") : "×" + record.up[name],
      talentCodexText(name, item?.desc), color);
  }).join("");
  return title + (ordered ? "" : notice("旧档只保留了名称与次数，未记录学习顺序。")) +
    (list || blank("book", pickText("未记录天赋", "No Talents"), pickText("这局没有可回看的天赋。", "No talents recorded.")));
}

type Point = RunDetails["attributes"][number];
type PointLine = Point & { count?: number };
const decimal = (value: number) => Number(value.toFixed(2)).toString();

function sumPoints(picks: Point[]): PointLine[] {
  const groups = new Map<string, Point & { count: number }>();
  for (const point of picks) {
    const key = JSON.stringify([point.stat, point.key, point.stage]);
    const group = groups.get(key);
    if (!group) groups.set(key, { ...point, count: 1 });
    else {
      group.value = point.stage === "final" ? group.value * point.value : group.value + point.value;
      group.count++;
    }
  }
  return [...groups.values()];
}

function pointRow(record: RunRecord, p: PointLine, order: string): string {
  const { weapon } = record;
  const prof = weapon ? CODEX_WEAPONS[weapon].prof : record.prof;
  const def = ATTR_DEFS.find(d => d.stat === p.stat && d.stage === p.stage &&
    (!d.prof || d.prof === prof) && (!d.shooterWeapon || d.shooterWeapon === weapon) &&
    (!d.mageWeapon || d.mageWeapon === weapon) && (!d.key || d.key === p.key));
  const kind = weapon && weapon !== "katana" && weapon !== "greatsword" ? weapon : prof;
  const name = (kind && def?.labels?.[kind]) ?? (prof && def?.labels?.[prof]) ?? def?.label ?? p.stat;
  const sign = p.value >= 0 ? "+" : "";
  const value = !Number.isFinite(p.value) ? "—" : p.stage === "final" ? "×" + decimal(p.value) :
    def && p.value >= 0 ? formatAttrDelta(def, p.value) :
    sign + (p.stage === "percent" || def?.kind === "pct" ? decimal(100 * p.value) + "%" : decimal(p.value));
  const art = Object.hasOwn(pointIcons, p.stat) ? pointIcons[p.stat] : "arrowUp";
  return `<div class="point"><small>${order}</small>${icon(art)}
    <b>${esc(isEn() ? attrStatLabel(p.stat) : name)}${p.key ? " · " + esc(p.key) : ""}</b><span>${p.count ? "×" + p.count : ""}</span>
    <strong>${value}</strong></div>`;
}

export function points(record: RunRecord, ordered: boolean): string {
  if (!record.details) return blank("scroll", pickText("这局没有属性记录", "No Stats"), pickText("旧版没有保存每次选择的属性，无法还原。", "Legacy run without stat choices."));
  const { attributes, potionMaxHpGrow } = record.details;
  const lines = ordered ? attributes : sumPoints(attributes);
  const toggle = button("mode", "", icon("swap", 17) + (ordered ? pickText("合计查看", "Totals") : pickText("按顺序看", "In Order")), "subtle");
  const title = (ordered ? pickText("强化顺序", "Upgrade Order") : pickText("属性卡合计", "Stat Totals")) + " · " + attributes.length + pickText(" 次", " picks");
  const rows = lines.map((p, i) => pointRow(record, p, ordered ? digits(i + 1) : "")).join("");
  return section("arrowUp", title, toggle) +
    (ordered || !rows ? "" : notice(pickText("最终属性另受天赋、武器与上限影响。", "Talents, weapons and caps also affect final stats."))) +
    `<div class="points ${ordered ? "sequential" : ""}">${rows || pickText("<p>未选择属性卡。</p>", "<p>No stat picks.</p>")}</div>` +
    (potionMaxHpGrow ? row(pickText("血包带来的生命上限", "Max HP from health packs"), "+" + decimal(potionMaxHpGrow)) : "");
}

const paths = {
  charged: { levels: SPECIAL_LEVELS.length, upgrades: SPECIAL_UPGRADES },
  laser: { levels: LASER_XP.length, upgrades: LASER_UPGRADES },
  missile: { levels: MISSILE_XP.length, upgrades: MISSILE_UPGRADES },
  arcane: { levels: STAFF_LEVELS.length, upgrades: MAGE_STAFF_UPGRADES },
  domain: { levels: DOMAIN_XP.length + 1, upgrades: DOMAIN_UPGRADES },
};

const elements = new Map(Object.entries(MAGE_ELEMENTS));
const reactions = new Map(Object.entries(MAGE_REACTIONS));
const elementName = (key: string) => esc(elements.get(key)?.name ?? key);
const pickedAt = (level?: number) => level ? " · Lv." + level : "";

function magePath(g: NonNullable<RunDetails["growth"]>): string {
  const m = g.mage;
  if (!m) return "";
  const chosen = m.elements.map((k, i) => tag(Object.hasOwn(ELEMENT_ICON_ID, k) ? ELEMENT_ICON_ID[k] : "sparkle",
    elementName(k) + pickedAt(m.elementPickLevels[i]))).join(chevron);
  const main = g.upgrades.includes("grandmaster") && m.mainElement;
  const spells = m.reactionIds.map((k, i) => esc(reactions.get(k)?.name ?? k) +
    pickedAt(m.reactionUnlockLevels[i])).join("、");
  return `<div class="element-row">${chosen}${m.suit ? `<b>套装 ${m.suit}</b>` : ""}</div>` +
    (main ? row("元素大法师", "主" + elementName(main) + " · 副" + m.subOrder.map(elementName).join(" → ")) : "") +
    (spells ? row(main ? "六种反应全开 · 已专精" : "已领悟反应", spells) : "");
}

export function growth(record: RunRecord, expanded: string): string {
  const { details, weapon } = record;
  if (!details || !weapon) return blank("scroll", pickText("这局没有成长记录", "No Growth"), pickText("旧版没有保存武器等级与升级选择。", "No weapon level or upgrade data."));
  const g = details.growth;
  if (!g || weapon === "greatsword") return blank("sword", "大剑没有独立武器等级",
    "这局选择的招式保存在天赋里。", action("detail", "talents", "查看天赋"));
  const xp = weapon === "katana" ? "累计经验 " + decimal(g.xp) :
    g.level >= paths[weapon].levels ? `<span class="gold">${pickText("已满级", "MAX")}</span>` : pickText("本级经验 ", "XP ") + decimal(g.xp);
  const head = section(WEAPON_ICON_ID[weapon], weaponName(weapon) + " · Lv." + g.level, `<span>${xp}</span>`);
  if (weapon === "katana") return head + notice("太刀按累计经验成长。流派与刀术按实际学习顺序保存在天赋里。") +
    action("detail", "talents", "查看刀术");
  const upgrades = g.upgrades.map((key, i) => {
    const up = paths[weapon].upgrades.find(item => item.id === key);
    const [name, desc] = upgradeCopy(weapon, up?.name ?? key, up?.desc);
    return pick("up" + i, expanded, digits(i + 1), WEAPON_ICON_ID[weapon], name, "", desc);
  }).join("");
  return head + magePath(g) + section("sparkle", pickText("武器升级", "Weapon Upgrades"), pickText("<small>说明取自当前图鉴</small>", "<small>Current Codex</small>")) +
    (upgrades || pickText("<p>本局尚未获得武器升级。</p>", "<p>No upgrades yet.</p>"));
}
