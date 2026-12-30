import { pickText } from "../../i18n";
import { weaponName as localizedWeapon, difficultyShortLabel } from "../../i18n/gameText";
import { CODEX_WEAPONS } from "../../game/codex/weaponCodex";
import { DIFFICULTY_TIERS } from "../../game/data/difficulty";
import { isRecordedVictory } from "../../game/meta/career";
import type { RunRecord, RunRecordWeapon as Weapon } from "../../services/StorageService";
import { esc, renderIcon, WEAPON_ICON_ID, type IconId } from "../icons";

export const weapons = Object.keys(CODEX_WEAPONS) as Weapon[];
export const weaponName = (w?: Weapon) => w ? localizedWeapon(w) : pickText("未记武器", "Unknown Weapon");
export const tone = (w?: Weapon) => "--hue:" + (w ? CODEX_WEAPONS[w].color : "#a7b3d6");
export const icon = (id: IconId, n = 20) => renderIcon(id, n, "ico");
export const weaponIcon = (w?: Weapon, n = 20) => icon(w ? WEAPON_ICON_ID[w] : "scroll", n);
export const tier = (v?: number | null) => v == null ? pickText("未记难度", "Unknown Tier") : DIFFICULTY_TIERS[v] ? difficultyShortLabel(DIFFICULTY_TIERS[v]) : pickText("未记难度", "Unknown Tier");
export const number = (n: number) => Math.round(n).toLocaleString("en-US");
export const digits = (n: number) => String(n).padStart(2, "0");

export function duration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  return (h ? h + ":" : "") + digits(Math.floor(seconds / 60) % 60) + ":" + digits(Math.floor(seconds) % 60);
}

/** 使用玩家本地时间，只有首次登记时间的旧局也能稳定回看。 */
export function date(timestamp: number, year = false): string {
  const d = new Date(timestamp);
  if (!Number.isFinite(d.getTime())) return pickText("时间未记", "Unknown Date");
  return (year ? d.getFullYear() + "/" : "") + digits(d.getMonth() + 1) + "/" + digits(d.getDate()) +
    " " + digits(d.getHours()) + ":" + digits(d.getMinutes());
}

export function result(record: RunRecord) {
  if (isRecordedVictory(record)) return "win";
  return record.victory === false ? "loss" : "unknown";
}

export function avatar(w?: Weapon): string {
  if (!w) return icon("scroll", 40);
  return `<canvas width="48" height="48" data-preview="${CODEX_WEAPONS[w].prof}-${w}" class="actor" aria-hidden="true"></canvas>`;
}

export function picture(wave: number, hero?: Weapon): string {
  const chapter = wave > 20 ? 3 : wave > 10 ? 2 : 1;
  return `<canvas aria-hidden="true" class="scene" width="306" height="136" data-field="${chapter}" data-hero="${hero ?? ""}"></canvas>`;
}

// 按钮与区块接收已排版的内容。所有来自存档的自由文本均由调用者先转义。
export function button(act: string, value: string | number, label: string, cls = "", attrs = "") {
  return `<button type="button" data-do="${act}" data-v="${esc(String(value))}" class="${cls}" ${attrs}>${label}</button>`;
}
export const pressed = (on: boolean) => `aria-pressed="${on}"`;
export const chevron = '<i class="next" aria-hidden="true"></i>';
export const action = (act: string, v: string, label: string, cls = "") =>
  button(act, v, esc(label) + chevron, "action " + cls);
export const help = (v: string, label: string) => button("help", v, icon("info", 16) + " " + label, "help");
export const row = (label: string, value: string, cls = "") =>
  `<div class="kv ${cls}"><span>${label}</span><b>${value}</b></div>`;
export const tag = (i: IconId, text: string, cls = "") =>
  `<span class="tag ${cls}">${icon(i, 16)}${text}</span>`;
export const notice = (text: string) => `<p class="notice">${icon("info", 18)}<span>${text}</span></p>`;
export const section = (i: IconId, title: string, right = "") =>
  `<div class="section-name"><h2>${icon(i, 22)} ${title}</h2><i></i>${right}</div>`;
export const metric = (i: IconId, title: string, value: string | number, color = "") =>
  `<div class="metric">${icon(i, 23)}<div><span>${title}</span><strong class="${color}">${value}</strong></div></div>`;
export const blank = (i: IconId, title: string, desc: string, cta = "") =>
  `<div class="blank">${icon(i, 52)}<h2>${title}</h2><p>${desc}</p>${cta}</div>`;

export function bar(value: number, max: number, segments = 0) {
  const current = Math.min(max, Math.max(0, value));
  return `<span class="track${segments ? " segmented" : ""}" role="progressbar" aria-label="${pickText("完成进度", "Progress")}"
    aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${current}"
    style="--num:${segments};--pct:${100 * (current / max)}%"><i></i></span>`;
}

export function select(id: string, label: string, options: readonly [string, string][], choice: string) {
  const list = options.map(([v, title]) =>
    `<option value="${v}" ${v === choice ? "selected" : ""}>${esc(title)}</option>`).join("");
  return `<select aria-label="${label}" id="career-${id}">${list}</select>`;
}
