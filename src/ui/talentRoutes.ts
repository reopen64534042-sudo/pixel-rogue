import type { GameCore } from "../game/core/GameCore";
import { findTalentRoute, learnedFinals, TALENT_FINAL_LIMIT } from "../game/core/TalentRoutes";
import { eligibleRoutes } from "../game/core/TalentSystem";
import { PAD } from "../input/GamepadSource";
import { element } from "./dom";
import { esc, renderIcon } from "./icons";
import { keycap } from "./inputHints";

const finals: Readonly<Record<string, { icon: string; desc: string }>> = {
  猎杀: { icon: "🎯", desc: "击杀转火，或继续追击信标目标" },
  离子: { icon: "⚡", desc: "主爆转雷，或让电弧持续叠电" },
  装填: { icon: "🏹", desc: "留下贯穿轨迹，或把强化弹分成三路" },
};
export const branchLabel: Readonly<Record<string, string>> = {
  终结指令: "转火清群", 持续追击: "单体追击",
  雷爆攻坚: "高甲攻坚", 过载共振: "持续放电",
  贯穿轨迹: "沿途留痕", 齐射: "三路散射",
};

export function finalOffer(name: string) {
  const route = findTalentRoute(name);
  if (route && finals[route.name]) return { name: route.name + "终阶", ...finals[route.name] };
}

export function finalCount(core: GameCore) {
  if (!core.talentRoute.round || (core.prof === "mage" && core.mageWeapon === "arcane")) return "";
  const count = learnedFinals(core.player.picks).length;
  const label = count > TALENT_FINAL_LIMIT ? count + " · 已满" : count + "/" + TALENT_FINAL_LIMIT;
  return `<span class="choice-resource route-count" title="本局最多完成 ${TALENT_FINAL_LIMIT} 条主路线，旧局已学保留">` +
    `${renderIcon("crown", 16)} 终阶 <b>${label}</b></span>`;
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
  if (back) back.innerHTML = keycap("Esc", PAD.back) + (core.branchIndex === null ? " 返回" : " 返回原格");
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
      const pick = action(esc(route.name), () => edit(name));
      pick.setAttribute("aria-pressed", String(name === core.priorityDraft));
    }
    action("确认优先", () => {
      if (core.confirmTalentPriority()) focus(document.getElementById("route-priority"));
    });
    return back();
  }
  const label = `<span>下轮优先 · ${esc(current.name)}</span>`;
  const hint = core.talentRoute.round.complete
    ? "本轮候选与刷新保留。整轮未出现合格进阶，下轮为这条路线留一格。"
    : "保留旧局候选和换卡次数。下一完整轮起记录优先路线是否出现。";
  if (routes.length === 1) {
    const tag = document.createElement("span");
    tag.className = "choice-resource route-action";
    tag.title = hint;
    tag.innerHTML = label;
    footer.insertBefore(tag, stats);
    return;
  }
  const priority = action(renderIcon("star", 16) + label + '<span class="route-label">改选</span>', () => edit(current.first[0]));
  priority.id = "route-priority";
  priority.title = hint;
}
