import { hasCounter } from "../game/data/katanaRework";
import type { GameCore } from "../game/core/GameCore";
import { canDash, canUseSkill, dashCount, canControlPlayer, weaponSkill, type CombatAction } from "../game/core/CombatInput";
import { readUltimateSlot } from "../game/rendering/weaponHud/ultimateState";
import { isShadowArt } from "../game/data/katanaRework";
import { JOYPAD, Joypad, knobOffset, type JoypadMode } from "../input/joystick";
import { JoypadSettings } from "../input/joypadSettings";
import { devTouchOverride, resolveTouchMode } from "../input/touchDevice";
import { renderIcon, type IconId } from "./icons";
import { element } from "./dom";

/**
 * Issue #95：触控操作层（八向摇杆 + 冲刺键 + 摇杆模式设置）。
 *
 * 分层原则：
 * - **纯逻辑**在 `src/input/joystick.ts`（可 Vitest 覆盖）；
 * - 本文件只做 DOM 绑定、坐标换算与每帧同步，不实现任何游戏规则；
 * - 走位由 InputRouter 合成，动作按下沿交给与键盘、手柄相同的固定步队列。
 *
 * 非触屏设备（判定见 `touchDevice.ts`）整个层不启用：不绑事件、不渲染控件。
 */
export class TouchControls {
  private readonly joy = new Joypad();
  private readonly settings = new JoypadSettings();
  private readonly layer: HTMLElement;
  private readonly base: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly dash: HTMLButtonElement;
  private readonly dashLabel: HTMLElement;
  private readonly dashCount: HTMLElement;
  private readonly commands = new Map<CombatAction, HTMLButtonElement>();
  private readonly previewTouch = devTouchOverride(location.search) === true;
  private readonly settingsOverlay: HTMLElement;
  private readonly modeButtons: Record<JoypadMode, HTMLButtonElement>;
  private readonly modeDesc: HTMLElement;
  private enabled = false;
  private dashPointer: number | null = null;
  private radius = 40;
  private bounds: { width: number; height: number } | null = null;
  /** 开始界面键位提示的原文案，dispose 时还原 */
  private hintsBackup: string | null = null;

  constructor(
    private readonly core: GameCore,
    private readonly canvas: HTMLCanvasElement,
  ) {
    this.layer = element("touch-layer");
    this.base = element("joy-base");
    this.knob = element("joy-knob");
    this.dash = element("btn-dash") as HTMLButtonElement;
    this.dashLabel = this.dash.querySelector<HTMLElement>(".dash-label")!;
    this.dashCount = element("dash-count");
    this.settingsOverlay = element("ov-input");
    this.modeDesc = element("joy-mode-desc");
    this.modeButtons = {
      float: element("joy-mode-float") as HTMLButtonElement,
      fixed: element("joy-mode-fixed") as HTMLButtonElement,
    };
    this.enabled = resolveTouchMode(
      {
        matchMedia: (query: string) => window.matchMedia(query),
        maxTouchPoints: navigator.maxTouchPoints,
      },
      location.search,
    );
    if (!this.enabled) return;
    this.joy.mode = this.settings.read();
    this.layer.classList.remove("hidden");
    this.layer.removeAttribute("aria-hidden");
    // 供样式区分触屏档（缩小/放大既有控件用），不影响任何规则
    document.getElementById("stage")?.classList.add("touch-mode");
    this.bind();
    this.layout();
    this.renderMode();
  }

  /** 是否启用触控层（非触屏设备为 false，此时所有方法均为空操作） */
  get active(): boolean {
    return this.enabled;
  }

  private bind() {
    this.canvas.addEventListener("pointerdown", this.onJoystickDown);
    this.canvas.addEventListener("pointermove", this.onJoystickMove);
    this.canvas.addEventListener("pointerup", this.onJoystickUp);
    this.canvas.addEventListener("pointercancel", this.onJoystickCancel);
    this.dash.addEventListener("pointerdown", this.onDashDown);
    this.dash.addEventListener("pointerup", this.onDashUp);
    this.dash.addEventListener("pointercancel", this.onDashUp);
    this.dash.addEventListener("pointerleave", this.onDashUp);
    for (const mode of ["float", "fixed"] as const)
      this.modeButtons[mode].onclick = () => this.setMode(mode);
    element("btn-input-close").onclick = () => {
      this.closeSettings();
      element("btn-settings-input").focus();
    };
    // 触屏操作与音频、键位共用设置菜单，避免覆盖通用设置入口。
    const entry = element("btn-settings-input");
    entry.classList.remove("hidden");
    entry.onclick = () => this.openSettings();
    this.rewriteStartHints();
    window.addEventListener("resize", this.layout);
    window.addEventListener("orientationchange", this.layout);
  }

  /**
   * 开始界面的键位提示原本全是键鼠说明（WASD / 空格 / C / P / M），
   * 手机上一句都用不上。触屏档换成实际操作方式，退出时还原原文案。
   */
  private rewriteStartHints() {
    const hints = document.querySelector("#ov-start .keys");
    if (!hints) return;
    this.hintsBackup = hints.innerHTML;
    hints.innerHTML = [
      "左半屏拖拽 移动",
      "右侧 冲刺与武器技",
      "攻击全自动",
      "点暂停可查看属性和图鉴",
    ]
      .map((text) => `<span class="key">${text}</span>`)
      .join("");
  }

  /** 指针坐标换算到舞台局部坐标（与 #stage 内绝对定位控件同一坐标系） */
  private toLocal(event: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  /** 按舞台尺寸重算摇杆半径与固定锚点；视口变化后必须重算，否则半径会错位 */
  private layout = () => {
    if (!this.enabled) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.radius = Math.max(24, Math.min(64, rect.height * JOYPAD.radiusRatio));
    this.joy.radius = this.radius;
    this.bounds = { width: rect.width, height: rect.height };
    // 锚点取更偏左下：贴近拇指自然落点，同时给底部面板留出空间
    this.joy.anchor = this.clampCenter({
      x: rect.width * 0.15,
      y: rect.height * 0.78,
    });
    // 冲刺键文字按按钮实际尺寸定，避免沿用 vmin 在手机上缩到不可读
    this.dash.style.fontSize = `${Math.round(Math.max(11, rect.height * 0.042))}px`;
    this.paintBase();
  };

  /**
   * 把摇杆中心压回舞台内，保证整个底盘不越界。
   * 浮动模式下手指可能按在边缘，不夹紧会出现底盘被裁掉一半、帽子贴边到看不见。
   */
  private clampCenter(point: { x: number; y: number }) {
    if (!this.bounds) return point;
    const r = this.radius;
    return {
      x: Math.min(Math.max(point.x, r + 4), this.bounds.width - r - 4),
      y: Math.min(Math.max(point.y, r + 4), this.bounds.height - r - 4),
    };
  }

  private showBase(center: { x: number; y: number }) {
    const size = this.radius * 2;
    this.base.style.width = `${size}px`;
    this.base.style.height = `${size}px`;
    this.base.style.left = `${center.x}px`;
    this.base.style.top = `${center.y}px`;
    this.base.classList.remove("hidden");
    this.knob.style.width = `${this.radius * 0.62}px`;
    this.knob.style.height = `${this.radius * 0.62}px`;
  }

  private hideBase() {
    this.base.classList.add("hidden");
    this.centerKnob();
  }

  /** 固定模式下常显锚点作为位置提示；浮动模式只在按下后出现 */
  private paintBase() {
    if (this.joy.mode === "fixed") {
      this.showBase(this.joy.anchor);
      this.centerKnob();
    } else if (!this.joy.active) {
      this.hideBase();
    }
  }

  /** 帽子回中：用 transform 定位，避免依赖父容器的绝对坐标 */
  private centerKnob() {
    this.knob.style.transform = "translate(-50%, -50%)";
  }

  private paintKnob() {
    // knobOffset 在此兼作方向归一：把 ±1（含对角）压成单位向量，
    // 帽子位置因此与实际生效方向严格一致，不会出现「斜向视觉偏移更远」。
    const dir = knobOffset(this.joy.axis.x, this.joy.axis.y, 1);
    const reach = this.radius * 0.62;
    this.knob.style.transform =
      `translate(calc(-50% + ${dir.x * reach}px), calc(-50% + ${dir.y * reach}px))`;
  }

  private onJoystickDown = (event: PointerEvent) => {
    // 触屏设备上的鼠标（如外接鼠标）不接管，避免误触
    if (event.pointerType === "mouse") return;
    if (!canControlPlayer(this.core)) return;
    const point = this.clampCenter(this.toLocal(event));
    if (!this.joy.press(event.pointerId, point.x, point.y)) return;
    event.preventDefault();
    this.capture(this.canvas, event.pointerId);
    this.showBase(this.joy.center);
    this.centerKnob();
  };

  /**
   * 指针捕获：让手指滑出画布后仍能收到 move/up。
   * 合成事件（自动化测试）的 pointerId 不是活跃指针，捕获会抛错，此处吞掉——
   * 失败只会影响「滑出边界」，不影响正常拖动。
   */
  private capture(target: HTMLElement, pointerId: number) {
    try {
      target.setPointerCapture(pointerId);
    } catch {
      // 非活跃指针：忽略
    }
  }

  private onJoystickMove = (event: PointerEvent) => {
    if (!this.joy.active || this.joy.holdingId !== event.pointerId) return;
    const point = this.toLocal(event);
    this.joy.move(event.pointerId, point.x, point.y);
    if (this.joy.active) this.paintKnob();
  };

  private onJoystickUp = (event: PointerEvent) => {
    if (!this.joy.release(event.pointerId)) return;
    this.releaseJoystickArtifacts();
  };

  private onJoystickCancel = (event: PointerEvent) => {
    if (!this.joy.release(event.pointerId)) return;
    this.releaseJoystickArtifacts();
  };

  private releaseJoystickArtifacts() {
    if (this.joy.mode === "fixed") this.paintBase();
    else this.hideBase();
  }

  private onDashDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && (!this.previewTouch || event.button !== 0)) return;
    if (!canControlPlayer(this.core) || this.dashPointer !== null || this.layer.closest(".modal-open")) return;
    event.preventDefault();
    this.dashPointer = event.pointerId;
    this.capture(this.dash, event.pointerId);
    this.core.setDashHeld(true);
    this.dash.classList.add("pressed");
  };

  private onDashUp = (event: PointerEvent) => {
    if (this.dashPointer !== null && event.pointerId !== this.dashPointer) return;
    this.dashPointer = null;
    this.core.setDashHeld(false);
    this.dash.classList.remove("pressed");
  };

  /** 每个物理位置有固定含义。发动后不会把原来的指针变成收招。 */
  private command(action: CombatAction, name: string, icon: IconId, enabled: boolean) {
    let button = this.commands.get(action);
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "touch-btn touch-command";
      button.dataset.action = action;
      button.id = "btn-" + action;
      button.onpointerdown = event => {
        if (event.pointerType === "mouse" && (!this.previewTouch || event.button !== 0)) return;
        event.preventDefault();
        const target = event.currentTarget as HTMLButtonElement;
        if (target.hidden || target.disabled || this.layer.closest(".modal-open")) return;
        if (action === "guard") this.capture(target, event.pointerId);
        this.core.combatInput.press(this.core, action);
      };
      if (action === "guard") {
        button.onpointerup = () => this.core.combatInput.releaseGuard();
        button.onpointercancel = () => this.core.combatInput.cancelGuard();
      }
      this.layer.appendChild(button);
      this.commands.set(action, button);
    }
    if (button.hidden) button.hidden = false;
    if (button.disabled === enabled) button.disabled = !enabled;
    if (button.dataset.name !== name) {
      button.dataset.name = name;
      button.innerHTML = renderIcon(icon, "1.25em") + "<span></span>";
      button.lastElementChild!.textContent = name;
      const prefix = action === "skill" ? "武器技" : action.startsWith("secondary") ? "副" : "主";
      const title = action === "skill" ? prefix : prefix + (action === "finish" || action === "secondaryFinish" ? "收招" : "终极");
      button.setAttribute("aria-label", action === "guard" ? name : title + " " + name);
    }
    return button;
  }

  private hideCommand(action: CombatAction) {
    const button = this.commands.get(action);
    if (button && !button.hidden) {
      button.hidden = true;
      // 双修切回单修时，同一流派可能出现在另一槽位。
      if (button.classList.contains("touch-ultimate")) button.removeAttribute("id");
    }
  }

  /** 在模拟推进后刷新可用动作，按钮不放大、挪位或挤占原有冲刺键。 */
  syncActions() {
    if (!this.enabled) return;
    const core = this.core;
    const show = canControlPlayer(core) && !this.layer.closest(".modal-open");
    this.dash.classList.toggle("hidden", !show || !core.player.dashLv);
    if (!show) {
      for (const action of this.commands.keys()) this.hideCommand(action);
      return;
    }
    const follow = core.counter.followWindow(core);
    const label = follow ? "见切" : "冲刺";
    if (this.dashLabel.textContent !== label) {
      this.dashLabel.textContent = label;
      this.dash.setAttribute("aria-label", label);
    }
    this.dash.classList.toggle("empty", follow ? !core.counter.canFollow(core) : !canDash(core));
    const count = String(dashCount(core));
    if (this.dashCount.textContent !== count) this.dashCount.textContent = count;
    if (hasCounter(core)) {
      this.command("guard", core.counter.replyReady(core) ? "松开" : "振刀", "sword", core.combatActive);
    } else {
      this.hideCommand("guard");
    }
    const skill = weaponSkill(core);
    if (skill) {
      const icon = skill === "居合" ? "sword" : skill === "跃击" ? "leap" : skill === "旋斩" ? "swirl" : "dagger";
      this.command("skill", skill, icon, canUseSkill(core));
    } else this.hideCommand("skill");

    for (const slot of ["primary", "secondary"] as const) {
      const view = core.ultimate.art && readUltimateSlot(core, slot);
      if (!view) {
        this.hideCommand(slot === "primary" ? "ultimate" : "secondaryUltimate");
        this.hideCommand(slot === "primary" ? "finish" : "secondaryFinish");
        continue;
      }
      const button = this.command(view.startAction, view.art, view.icon, view.canStart);
      if (!button.id || button.dataset.art !== view.art) {
        button.classList.add("touch-ultimate");
        button.dataset.slot = slot;
        button.dataset.art = view.art;
        button.id = isShadowArt(view.art) ? "btn-shadow-art" : "btn-speed-art";
      }
      button.classList.toggle("running", view.active);
      if (view.finishName) {
        const finish = this.command(view.finishAction, view.finishName, "refresh", view.canFinish);
        if (finish.dataset.art !== view.art) {
          finish.classList.add("touch-finish");
          finish.dataset.art = view.art;
          finish.dataset.slot = slot;
        }
      } else this.hideCommand(view.finishAction);
    }
  }

  /** 只采样持续走位。短按在 pointerdown 时登记，无须定时模拟长按。 */
  sync(): { x: number; y: number } | null {
    if (!this.enabled) return null;
    if (!canControlPlayer(this.core)) {
      if (this.joy.active || this.dashPointer !== null) this.reset();
      return null;
    }
    if (this.joy.active) this.paintKnob();
    return this.joy.axis;
  }

  /** 失焦 / 切后台 / 场景关闭时强制回中，避免「回来还在走」 */
  reset() {
    if (!this.enabled) return;
    this.joy.reset();
    this.core.setDashHeld(false);
    this.dashPointer = null;
    this.dash.classList.remove("pressed");
    if (this.joy.mode === "fixed") this.paintBase();
    else this.hideBase();
  }

  private setMode(mode: JoypadMode) {
    this.joy.mode = mode;
    this.settings.write(mode);
    this.reset();
    this.renderMode();
  }

  private renderMode() {
    for (const mode of ["float", "fixed"] as const) {
      const button = this.modeButtons[mode];
      const on = this.joy.mode === mode;
      button.classList.toggle("on", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    }
    const description =
      this.joy.mode === "float"
        ? "浮动：左半屏任意位置按下即在该处生成摇杆中心（推荐）"
        : "固定：摇杆固定显示在左下角，按住该区域拖动";
    this.modeDesc.textContent = this.settings.lastError === null
      ? description
      : `摇杆设置未保存，仅本次有效。${description}`;
  }

  private openSettings() {
    this.reset();
    this.settingsOverlay.classList.remove("hidden");
    this.modeButtons[this.joy.mode].focus();
  }

  private closeSettings() {
    this.settingsOverlay.classList.add("hidden");
  }

  dispose() {
    if (!this.enabled) return;
    this.canvas.removeEventListener("pointerdown", this.onJoystickDown);
    this.canvas.removeEventListener("pointermove", this.onJoystickMove);
    this.canvas.removeEventListener("pointerup", this.onJoystickUp);
    this.canvas.removeEventListener("pointercancel", this.onJoystickCancel);
    this.dash.removeEventListener("pointerdown", this.onDashDown);
    this.dash.removeEventListener("pointerup", this.onDashUp);
    this.dash.removeEventListener("pointercancel", this.onDashUp);
    this.dash.removeEventListener("pointerleave", this.onDashUp);
    for (const button of this.commands.values()) button.remove();
    this.commands.clear();
    this.layer.setAttribute("aria-hidden", "true");
    for (const mode of ["float", "fixed"] as const)
      this.modeButtons[mode].onclick = null;
    element("btn-input-close").onclick = null;
    element("btn-settings-input").onclick = null;
    element("btn-settings-input").classList.add("hidden");
    this.closeSettings();
    window.removeEventListener("resize", this.layout);
    window.removeEventListener("orientationchange", this.layout);
    document.getElementById("stage")?.classList.remove("touch-mode");
    const hints = document.querySelector("#ov-start .keys");
    if (hints && this.hintsBackup !== null) hints.innerHTML = this.hintsBackup;
  }
}
