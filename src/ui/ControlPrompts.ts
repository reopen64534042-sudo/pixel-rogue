import { getLocale, pickText } from "../i18n";
import { canControlPlayer, canDash, canUseSkill, weaponSkill } from "../game/core/CombatInput";
import type { GameCore } from "../game/core/GameCore";
import { H, W } from "../game/data/constants";
import { buttonLabel, isPad } from "../input/controls";
import { PAD, type InputDevice } from "../input/GamepadSource";
import { element } from "./dom";
import { esc } from "./icons";
import { keycap, padCap } from "./inputHints";

const dash = "M2 3h3v2h2v2h2v2H7v2H5v2H2v-2h2V9h2V7H4V5H2zM8 3h3v2h2v2h2v2h-2v2h-2v2H8v-2h2V9h2V7h-2V5H8z";
const blade = "M12 1h3v3h-2v2h-2v2H9v2H7V8h1V6h2V4h2zM3 7h2v2h2v2h2v2H6v-1H4v2H2v1H0v-2h2v-2h2v-1H3zM4 1h1v2h2v1H5v2H4V4H2V3h2Z";

function prompt(icon: string, label: string, name: string) {
  return `<span class="action-prompt"><svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges">` +
    `<path d="${icon}"/></svg><b>${esc(label)}</b><span>${esc(name)}</span></span>`;
}

/** 只读提示层。沿用场景更新，不创建第二个帧循环或输入监听。 */
export class ControlPrompts {
  private readonly stage = element("stage");
  private readonly bar = document.createElement("div");
  private readonly marker = document.createElement("div");
  private readonly caps: HTMLElement[] = [];
  private lastFocus: HTMLElement | null = null;
  private lastRect?: DOMRect;
  private readonly resize = new ResizeObserver(() => { this.lastRect = undefined; });
  private lastDevice?: InputDevice;
  private editing = false;
  private signature = "";
  private shownAt = 0;
  private actor?: GameCore["player"];

  constructor() {
    this.bar.className = "action-prompts";
    this.marker.className = "nav-corners";
    this.marker.innerHTML = "<i></i><i></i><i></i><i></i>";
    for (const node of [this.marker, this.bar]) {
      node.hidden = true;
      node.setAttribute("aria-hidden", "true");
      this.stage.appendChild(node);
    }
  }

  invalidate(): void {
    this.signature = "";
    this.lastDevice = undefined;
    this.clearCaps();
  }

  dispose() {
    this.resize.disconnect();
    this.lastFocus?.classList.remove("nav-marked");
    this.clearCaps();
    this.marker.remove();
    this.bar.remove();
    this.stage.classList.remove("pad-mode");
  }

  sync(core: GameCore, device: InputDevice, right: boolean, covered: boolean) {
    const battle = canControlPlayer(core) && !covered && !core.tutorialMode && device !== "touch";
    if (this.lastDevice !== device) this.signature = "";
    if (battle) this.syncBattle(core, device, right);
    else if (!this.bar.hidden) this.bar.hidden = true;
    const active = document.activeElement;
    const focused = !battle && device !== "touch" && active instanceof HTMLElement &&
      this.stage.contains(active) && !active.closest("[inert],.hidden,[hidden],dialog") &&
      (isPad(device) || active.matches(":focus-visible")) ? active : null;
    const editing = !!focused?.matches("[data-editing]");
    if (this.lastFocus !== focused || this.lastDevice !== device || editing !== this.editing) {
      this.lastFocus?.classList.remove("nav-marked");
      this.lastFocus = focused;
      this.lastDevice = device;
      this.editing = editing;
      this.clearCaps();
      this.lastRect = undefined;
      this.resize.disconnect();
      if (focused) {
        this.decorate(focused, device);
        // 版面缩放、内容换行可能改变裁剪范围，即使按钮自身没有位移。
        for (let p = focused.parentElement; p; p = p.parentElement) {
          this.resize.observe(p);
          if (p === this.stage) break;
        }
      }
      this.marker.hidden = true;
    }
    if (focused) this.track(focused.closest<HTMLElement>(".talent-select") ?? focused);
    else if (!this.marker.hidden) this.marker.hidden = true;
  }

  private syncBattle(core: GameCore, device: InputDevice, right: boolean) {
    const skill = weaponSkill(core);
    const keys = core.keybinds;
    const id = getLocale() + ":" + device + ":" + skill + ":" + keys.dash + ":" + keys.skill;
    if (id !== this.signature || this.actor !== core.player) {
      this.signature = id;
      this.actor = core.player;
      this.shownAt = core.time;
      this.bar.innerHTML = prompt(dash, buttonLabel(device, keys, "dash"), pickText("冲刺", "Dash")) +
        (skill ? prompt(blade, buttonLabel(device, keys, "skill"), pickText(skill, { 居合: "Iai", 跃击: "Leap", 旋斩: "Spin", 扇斩: "Sweep" }[skill])) : "");
    }
    if (this.bar.hidden) this.bar.hidden = false;
    this.bar.firstElementChild?.classList.toggle("spent", !canDash(core));
    this.bar.children[1]?.classList.toggle("spent", !canUseSkill(core));
    this.bar.classList.toggle("compact", core.time - this.shownAt >= 2.15);
    this.bar.classList.toggle("right", right);
    const high = !!core.ultimate.art;
    this.bar.classList.toggle("high", high);
    // 成长条在下墙先让位。提示比成长条更高，角色从上方经过时单独隐去。
    const x = core.player.x - core.cam.x, y = core.player.y - core.cam.y;
    const top = H - (high ? 70 : 44);
    this.bar.classList.toggle("dodge", (right ? W - x : x) < 192 && y > top - 42 && y < top + 28);
  }

  private clearCaps() {
    for (const cap of this.caps) cap.remove();
    this.caps.length = 0;
  }

  private add(target: Element | null, html: string, before = false) {
    if (!target || !html) return;
    const cap = document.createElement("span");
    cap.className = "nav-tip";
    cap.setAttribute("aria-hidden", "true");
    cap.innerHTML = html;
    if (before) target.prepend(cap);
    else target.appendChild(cap);
    this.caps.push(cap);
  }

  private decorate(active: HTMLElement, device: InputDevice) {
    const pick = active.matches(".talent-pick");
    const attr = active.matches(".attr-card");
    if (pick || attr) this.add(document.getElementById(pick ? "level-footer" : "attr-footer"),
      keycap("Enter", PAD.accept) + pickText("选取", "Pick"), true);
    if (pick || active.matches(".refr")) {
      const button = active.closest(".talent-card")?.querySelector(".refr") ?? null;
      this.add(button, pick ? keycap("Y", PAD.refresh) : keycap("Enter", PAD.accept), true);
    }
    if (!isPad(device)) return;
    const cap = (button: number) => padCap(device, button);
    if (active.closest("#ov-career")) {
      const tabs = element("career-tabs");
      this.add(tabs, cap(PAD.leftBumper), true);
      this.add(tabs, cap(PAD.rightBumper));
      this.add(document.querySelector("#career-head .back"), cap(PAD.back), true);
      const hint = this.editing ? cap(PAD.accept) + pickText("应用 ", "Apply ") + cap(PAD.back) + pickText("取消", "Cancel")
        : active.matches("select") ? cap(PAD.accept) + pickText("筛选", "Filter")
        : active.closest(".entries,.subtabs,.award-list,.paper,.achievement-card") ? pickText("右摇杆翻阅", "RS Scroll")
        : active.matches("button:not(.back)") ? cap(PAD.accept) + pickText("确认", "Confirm") : "";
      this.add(element("career-foot"), hint);
    } else if (active.matches("#ov-pause button,#ov-over button,#bp-katana-skip,#bp-boxskip")) {
      this.add(active, cap(PAD.accept));
    } else if (active.closest("#bp-rest")) {
      const report = element("rest-details");
      if (report.scrollHeight > report.clientHeight + 1)
        this.add(document.querySelector("#bp-rest .bp-actions"), pickText("右摇杆翻阅", "RS Scroll"), true);
    }
  }

  /** 按实际可视区域裁剪，滚动后不能把焦点框画到另一张卡或页脚。 */
  private track(node: HTMLElement) {
    const rect = node.getBoundingClientRect();
    const prev = this.lastRect;
    if (prev && rect.x === prev.x && rect.y === prev.y &&
        rect.width === prev.width && rect.height === prev.height) return;
    this.lastRect = rect;
    const stage = this.stage.getBoundingClientRect();
    let { left, right, top, bottom } = stage;
    for (let p = node.parentElement; p && p !== this.stage; p = p.parentElement) {
      const style = getComputedStyle(p);
      if (style.overflowX === "visible" && style.overflowY === "visible") continue;
      const area = p.getBoundingClientRect();
      if (style.overflowX !== "visible") {
        left = Math.max(left, area.left);
        right = Math.min(right, area.right);
      }
      if (style.overflowY !== "visible") {
        top = Math.max(top, area.top);
        bottom = Math.min(bottom, area.bottom);
      }
    }
    const card = node.matches(".talent-select,.attr-card");
    const gap = card ? 4 : 2;
    const x = Math.round(Math.max(left, rect.left - gap));
    const y = Math.round(Math.max(top, rect.top - gap));
    const w = Math.round(Math.min(right, rect.right + gap)) - x;
    const h = Math.round(Math.min(bottom, rect.bottom + gap)) - y;
    if (w < 12 || h < 12 || !rect.width || !rect.height) {
      this.lastFocus?.classList.remove("nav-marked");
      if (!this.marker.hidden) this.marker.hidden = true;
      return;
    }
    this.lastFocus?.classList.add("nav-marked");
    if (this.marker.hidden) this.marker.hidden = false;
    this.marker.classList.toggle("small", !card);
    const style = this.marker.style;
    style.left = Math.round(x - stage.left) + "px";
    style.top = Math.round(y - stage.top) + "px";
    style.width = w + "px";
    style.height = h + "px";
  }
}
