import { PAD, type PadFrame } from "../input/GamepadSource";

const ACTION = "button,input,select,summary,[role=button],a[href]";
const READABLE = "#over-details,#rest-details,#stat-grid,#stat-weapon,#talent-detail-slot,#codex-detail,.paper,.achievement-card,.modal-content";
const TABS = "#career-tabs button,#tech-branches [role=tab],#codex-tabs button";
const SELECTED = '[aria-current="page"],[aria-pressed="true"],[aria-selected="true"]';
const FIRST = "#bp-katana-skip,.talent-pick,.attr-card,#bp-next,#btn-resume,#over-details";
const REPEAT_DELAY = 360;
const REPEAT_INTERVAL = 110;

function usable(node: HTMLElement): boolean {
  return !node.matches(':disabled,[aria-disabled="true"]') &&
    !node.closest(".hidden,[hidden],[inert]") && node.getClientRects().length > 0 &&
    getComputedStyle(node).visibility === "visible";
}

function focus(node: HTMLElement) {
  node.focus({ preventScroll: true });
  (node.closest(".talent-card,.diff-fate-toggle") ?? node).scrollIntoView({ block: "nearest", inline: "nearest" });
}

function bounds(node: HTMLElement) {
  // 天赋正文是独立按钮，移动时按整张选卡区域和下方的「换一张」分行。
  return (node.closest(".talent-select,.diff-fate-toggle") ?? node).getBoundingClientRect();
}

/** 右摇杆翻过当前按钮后，第一次确认只把它找回来，不能盲选屏外的卡或退出按钮。 */
function revealIfClipped(node: HTMLElement, root: HTMLElement): boolean {
  const rect = node.getBoundingClientRect();
  for (let panel = node.parentElement; panel && root.contains(panel); panel = panel.parentElement) {
    if (!panel.scrollTop && panel.scrollHeight <= panel.clientHeight) continue;
    if (!/auto|scroll/.test(getComputedStyle(panel).overflowY)) continue;
    const region = panel.getBoundingClientRect();
    const visible = Math.min(rect.bottom, region.bottom) - Math.max(rect.top, region.top);
    if (visible < Math.min(region.height, rect.height) / 2) {
      focus(node);
      return true;
    }
  }
  return false;
}

/** 只在移动焦点时测量当下的排版，支持换行、缩放、禁用项及屏外的可滚动选项。 */
function neighbor(root: HTMLElement, current: HTMLElement, dx: number, dy: number) {
  // 属性面板默认将焦点交给滚动区。向下进入其内部控件，避免越过整栏。
  if (dy > 0 && !current.matches(ACTION)) {
    const first = Array.from(current.querySelectorAll<HTMLElement>(ACTION)).find(usable);
    if (first) return first;
  }
  const origin = bounds(current);
  const cx = origin.left + origin.width / 2, cy = origin.top + origin.height / 2;
  let best: HTMLElement | undefined;
  let score = Infinity;
  for (const node of root.querySelectorAll<HTMLElement>(ACTION + "," + READABLE)) {
    if (node === current || !usable(node)) continue;
    if (!node.matches(ACTION) && (node.tabIndex < 0 || node.querySelector(ACTION))) continue;
    const rect = bounds(node);
    const x = rect.left + rect.width / 2 - cx, y = rect.top + rect.height / 2 - cy;
    const forward = dx * x + dy * y;
    const depth = dx ? Math.min(origin.width, rect.width) : Math.min(origin.height, rect.height);
    const edge = forward - (dx ? origin.width + rect.width : origin.height + rect.height) / 2;
    if (edge < -Math.min(6, depth * 0.2)) continue;
    const offset = Math.abs(dx ? y : x);
    const gap = offset - (dx ? origin.height + rect.height : origin.width + rect.width) / 2;
    // 左右留在同一行，避免大职业卡下方的窄难度按钮抢走横向焦点。
    if (dx && gap >= 0) continue;
    // 上下允许行宽不同，先找有重叠的列，再找最接近的错列项。
    const distance = edge + offset * 0.5 + Math.max(0, gap) * 2;
    if (distance < score) {
      score = distance;
      best = node;
    }
  }
  return best;
}

function switchTab(root: HTMLElement, step: number) {
  const tabs = Array.from(root.querySelectorAll<HTMLElement>(TABS)).filter(usable);
  const i = tabs.findIndex(tab => tab.matches(SELECTED));
  if (i !== -1 && tabs.length > 1) tabs[(i + step + tabs.length) % tabs.length].click();
}

function refresh(root: HTMLElement, current: HTMLElement) {
  const button = root.id === "bp-attr" ? root.querySelector<HTMLButtonElement>("#attr-refresh")
    : root.id === "bp-level" ? current.closest(".talent-card")?.querySelector<HTMLButtonElement>(".refr") : null;
  if (button && usable(button)) button.click();
}

/** 复用已有菜单的原生点击和输入事件，不合成键盘事件，也不直接调用战斗命令。 */
export class ControllerNavigation {
  private root: HTMLElement | null = null;
  private x = 0;
  private y = 0;
  private repeatAt = 0;
  private scrollAt = 0;

  reset() {
    this.root = null;
    this.x = this.y = this.repeatAt = this.scrollAt = 0;
  }

  update(root: HTMLElement, pad: PadFrame) {
    const now = performance.now();
    const changed = this.root !== root;
    const active = document.activeElement;
    if (changed) {
      this.reset();
      this.root = root;
    }
    const inPanel = active instanceof HTMLElement && root.contains(active) &&
      !active.matches(":disabled") && !active.closest(".hidden,[inert],[hidden]");
    if (!inPanel || changed) {
      if (!inPanel) {
        const first = Array.from(root.querySelectorAll<HTMLElement>(FIRST)).find(usable)
          ?? Array.from(root.querySelectorAll<HTMLElement>(ACTION)).find(usable);
        if (first) focus(first);
      }
      // 新面板和移除后重建的控件只接收焦点。长按方向、确认或刷新不会跨页连用。
      this.waitForCenter(pad);
      return;
    }

    const { pressed } = pad;
    if (pressed & (PAD.accept | PAD.refresh | PAD.leftBumper | PAD.rightBumper)) {
      this.waitForCenter(pad);
      if (!usable(active)) return;
      if ((pressed & (PAD.accept | PAD.refresh)) && revealIfClipped(active, root)) return;
      if (pressed & PAD.accept) {
        if (active.matches(ACTION)) active.click();
      } else if (pressed & PAD.refresh) refresh(root, active);
      else switchTab(root, pressed & PAD.leftBumper ? -1 : 1);
      return;
    }

    if (pad.scroll) this.scroll(root, active, pad.scroll, now);
    else this.scrollAt = 0;
    if (!pad.x && !pad.y) {
      this.x = this.y = this.repeatAt = 0;
      return;
    }
    if (this.repeatAt === Infinity) return;
    // 斜推时保持先进入的轴，避免一次操作同时跨越两行两列。
    const dx = pad.x && !(this.y && pad.y) ? pad.x : 0;
    const dy = dx ? 0 : pad.y;
    const initial = dx !== this.x || dy !== this.y;
    if (!initial && now < this.repeatAt) return;
    this.x = dx;
    this.y = dy;
    this.repeatAt = now + (initial ? REPEAT_DELAY : REPEAT_INTERVAL);
    if (dx && active instanceof HTMLInputElement && active.type === "range") {
      const previous = active.value;
      active.stepUp(dx * 5);
      if (active.value !== previous) active.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    const next = neighbor(root, active, dx, dy);
    if (next) focus(next);
  }

  private waitForCenter(pad: PadFrame) {
    this.x = this.y = 0;
    this.repeatAt = pad.x || pad.y ? Infinity : 0;
    this.scrollAt = 0;
  }

  private scroll(root: HTMLElement, active: HTMLElement, direction: number, now: number) {
    const dt = this.scrollAt ? Math.min(50, now - this.scrollAt) : 16;
    this.scrollAt = now;
    const canScroll = (node: HTMLElement) => node.scrollHeight > node.clientHeight + 1 &&
      /auto|scroll/.test(getComputedStyle(node).overflowY);
    let target: HTMLElement | null = active;
    while (target && target !== root && !canScroll(target)) target = target.parentElement;
    if (!target || (target === root && !canScroll(root))) {
      target = Array.from(root.querySelectorAll<HTMLElement>(
        "#rest-details,#over-details,#changelog-list,#codex-detail,.paper,.modal-content,.pick-panel,#tech-body,.stats-container,.stats-col",
      )).find(node => usable(node) && canScroll(node)) ?? null;
    }
    if (target) target.scrollTop += direction * dt * Math.max(0.2, Math.min(0.7, target.clientHeight / 800));
  }
}
