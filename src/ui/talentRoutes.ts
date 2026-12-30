import { pickText } from "../i18n";
import type { GameCore } from "../game/core/GameCore";
import { findTalentRoute, learnedFinals, TALENT_FINAL_LIMIT } from "../game/core/TalentRoutes";
import { eligibleRoutes } from "../game/core/TalentSystem";
import { PAD } from "../input/GamepadSource";
import { element } from "./dom";
import { esc, renderIcon } from "./icons";
import { keycap } from "./inputHints";

const routesEn = new Map(Object.entries({
  猎杀: "Hunt", 离子: "Ion", 装填: "Reload", 标记: "Mark", 蜂群: "Swarm", 闪避: "Dodge",
  锁相: "Phase Lock", 重斩: "Heavy Slash", 护盾: "Shield", 反击: "Counter", 引力: "Gravity",
}));
const routeName = (key: string) => pickText(key, routesEn.get(key) ?? key);

const finals: Readonly<Record<string, { icon: string; desc: string; en: string }>> = {
  猎杀: { icon: "🎯", desc: "击杀转火，或继续追击信标目标", en: "Switch targets on kill or keep hunting the marked foe." },
  离子: { icon: "⚡", desc: "主爆转雷，或让电弧持续叠电", en: "Convert blasts to lightning or build charge with arcs." },
  装填: { icon: "🏹", desc: "留下贯穿轨迹，或把强化弹分成三路", en: "Leave a piercing trail or split charged shots three ways." },
};
export const branchLabel: Readonly<Record<string, string>> = {
  get 终结指令() { return pickText("转火清群", "Retarget"); }, get 持续追击() { return pickText("单体追击", "Pursuit"); },
  get 雷爆攻坚() { return pickText("高甲攻坚", "Armor Break"); }, get 过载共振() { return pickText("持续放电", "Discharge"); },
  get 贯穿轨迹() { return pickText("沿途留痕", "Trail"); }, get 齐射() { return pickText("三路散射", "Spread"); },
};

export function finalOffer(name: string) {
  const route = findTalentRoute(name);
  if (route && finals[route.name]) {
    const { icon, desc, en } = finals[route.name];
    return { name: routeName(route.name) + pickText("终阶", " Capstone"), icon, desc: pickText(desc, en) };
  }
}

export function finalCount(core: GameCore) {
  if (!core.talentRoute.round || (core.prof === "mage" && core.mageWeapon === "arcane")) return "";
  const count = learnedFinals(core.player.picks).length;
  const label = count > TALENT_FINAL_LIMIT ? count + pickText(" · 已满", " · MAX") : count + "/" + TALENT_FINAL_LIMIT;
  return `<span class="choice-resource route-count" title="${pickText(`本局最多完成 ${TALENT_FINAL_LIMIT} 条主路线，旧局已学保留`, `Up to ${TALENT_FINAL_LIMIT} capstones per run. Legacy picks stay.`)}">` +
    `${renderIcon("crown", 16)}${pickText(" 终阶 ", " Capstone ")}<b>${label}</b></span>`;
}

function focus(node: HTMLElement | undefined | null) {
  if (!node) return;
  node.focus({ preventScroll: true });
  (node.closest(".talent-card") ?? node).scrollIntoView({ block: "nearest" });
}

export function focusTalent(index: number) {
  focus(element("bp-cards").querySelectorAll<HTMLButtonElement>(".talent-pick")[index]);
}

/** 关闭只结束临时比较或暂选。候选和已用换卡次数都取自上一次开组。 */
export function closeTalentPanelDetail(core: GameCore): boolean {
  const index = core.branchIndex;
  if (!core.closeTalentDetail()) return false;
  if (index === null) focus(document.getElementById("route-priority"));
  else focusTalent(index);
  return true;
}

export function syncRouteBack(core: GameCore) {
  const back = document.getElementById("route-back");
  if (back) back.innerHTML = keycap("Esc", PAD.back) + (core.branchIndex === null ? pickText(" 返回", " Back") : pickText(" 返回原格", " Back to Slot"));
}

/** 沿用原有底栏和按键导航。展开、改选与确认均走 GameCore 命令。 */
export function drawRouteFooter(core: GameCore) {
  const footer = element("level-footer"), stats = element("bp-level-stats");
  footer.querySelectorAll(".route-action").forEach(node => node.remove());
  const editing = core.priorityDraft !== null;
  element("bp-cards").inert = editing;
  stats.classList.toggle("hidden", editing);
  if (!core.talentRoute.round) return;
  function action(html: string, select: () => void) {
    const button = document.createElement("button");
    button.className = "btn bp-sub-btn choice-action route-action";
    button.type = "button";
    button.innerHTML = html;
    button.onclick = select;
    footer.insertBefore(button, stats);
    return button;
  }
  function back() {
    action("", () => closeTalentPanelDetail(core)).id = "route-back";
    syncRouteBack(core);
  }
  if (core.branchIndex !== null) return back();
  const routes = eligibleRoutes(core);
  const current = routes.find(route => route.first[0] === core.talentRoute.priority);
  if (!current) return;
  function edit(name: string) {
    if (core.editTalentPriority(name)) focus(footer.querySelector<HTMLButtonElement>('.route-action[aria-pressed="true"]'));
  }
  if (editing) {
    for (const route of routes) {
      const name = route.first[0];
      const pick = action(esc(routeName(route.name)), () => edit(name));
      pick.setAttribute("aria-pressed", String(name === core.priorityDraft));
    }
    action(pickText("确认优先", "Set Priority"), () => {
      if (core.confirmTalentPriority()) focus(document.getElementById("route-priority"));
    });
    return back();
  }
  const label = `<span>${pickText("下轮优先", "Prioritize")} · ${esc(routeName(current.name))}</span>`;
  const hint = core.talentRoute.round.complete
    ? pickText("本轮候选与刷新保留。整轮未出现合格进阶，下轮为这条路线留一格。", "Keep current cards and rerolls. If no eligible upgrade appears this round, reserve a slot next round.")
    : pickText("保留旧局候选和换卡次数。下一完整轮起记录优先路线是否出现。", "Keep saved cards and rerolls. Priority tracking starts next full round.");
  if (routes.length === 1) {
    const tag = document.createElement("span");
    tag.className = "choice-resource route-action";
    tag.title = hint;
    tag.innerHTML = label;
    footer.insertBefore(tag, stats);
    return;
  }
  const priority = action(renderIcon("star", 16) + label + `<span class="route-label">${pickText("改选", "Change")}</span>`, () => edit(current.first[0]));
  priority.id = "route-priority";
  priority.title = hint;
}
