import type { GameCore } from "../game/core/GameCore";
import { keyForEvent } from "../game/data/keybindings";
import type { GameUI } from "../ui/GameUI";
import type { TouchControls } from "../ui/TouchControls";
import { element } from "../ui/dom";
import { GamepadSource, PAD, type InputDevice, type PadFrame } from "./GamepadSource";

/** 每个场景一份。键盘按物理键记账，手柄和触屏只在模拟前合成一次八向量。 */
export class InputRouter {
  private readonly heldKeys = new Map<string, string>();
  private readonly unsampledKeys = new Map<string, boolean>();
  private readonly gamepad = new GamepadSource(() => this.onPadLost());
  private readonly stage = element("stage");
  private device: InputDevice;
  private inCombat = false;
  private dashConsumed = false;
  private dashPulse = false;
  private movePulse = false;
  private padX = 0;
  private padY = 0;
  private padDash = false;

  constructor(
    private readonly core: GameCore,
    private readonly ui: GameUI,
    private readonly touch: TouchControls,
  ) {
    this.device = touch.active ? "touch" : "keyboard";
    this.stage.dataset.input = this.device;
    window.addEventListener("keydown", this.onKey, true);
    window.addEventListener("pointerdown", this.onPointer, true);
    window.addEventListener("wheel", this.useKeyboard, { capture: true, passive: true });
    window.addEventListener("gamepaddisconnected", this.onDisconnect);
  }

  dispose() {
    window.removeEventListener("keydown", this.onKey, true);
    window.removeEventListener("pointerdown", this.onPointer, true);
    window.removeEventListener("wheel", this.useKeyboard, true);
    window.removeEventListener("gamepaddisconnected", this.onDisconnect);
    this.clear();
    delete this.stage.dataset.input;
  }

  private setDevice(device: InputDevice) {
    if (this.device === device) return;
    this.device = device;
    this.stage.dataset.input = device;
  }

  private onPointer = (event: PointerEvent) => {
    this.useLocal(event.pointerType === "mouse" ? "keyboard" : "touch");
  };

  // 属性卷轴等原生控件会拦截冒泡。这里只切来源，具体操作仍交给当前控件和场景。
  private onKey = (event: KeyboardEvent) => {
    if (!event.repeat && !event.isComposing) this.useKeyboard();
  };

  private useKeyboard = () => this.useLocal("keyboard");

  private useLocal(device: "touch" | "keyboard") {
    if (this.gamepad.current) {
      this.gamepad.release();
      this.ui.releaseController();
      this.clearMotion();
    }
    this.setDevice(device);
  }

  private onDisconnect = (event: GamepadEvent) => this.gamepad.disconnect(event.gamepad.index);

  private onPadLost() {
    this.clear();
    this.setDevice(this.touch.active ? "touch" : "keyboard");
    if (this.ui.cancelResumeCountdown()) return;
    if (this.core.state === "play") this.core.togglePause();
  }

  private clearMotion() {
    this.heldKeys.clear();
    this.unsampledKeys.clear();
    this.core.keys = {};
    this.core.ultimate.clearInput();
    this.touch.reset();
    this.clearPadMotion();
  }

  private clearPadMotion() {
    this.padX = this.padY = 0;
    this.padDash = this.dashConsumed = this.dashPulse = this.movePulse = false;
    this.core.clearTouchInput();
  }

  clear() {
    this.clearMotion();
    this.gamepad.blockHeld();
    this.ui.releaseController();
  }

  holdKey(key: string, code: string) {
    this.core.keys[key] = true;
    // 首张天赋确认前冻结模拟，期间松开的键不能带到战斗。
    if (!this.core.startTalentPending) this.unsampledKeys.set(key, true);
    if (code) this.heldKeys.set(code, key);
  }

  releaseKey(event: KeyboardEvent) {
    // 按住期间切换 Shift 或输入布局，keyup 的 key 可能已与按下时不同。
    const key = this.heldKeys.get(event.code) ?? keyForEvent(event, this.core.keybinds);
    this.heldKeys.delete(event.code);
    if ([...this.heldKeys.values()].includes(key)) return;
    if (this.unsampledKeys.has(key)) this.unsampledKeys.set(key, false);
    else this.core.keys[key] = false;
  }

  sample(blocked: boolean) {
    const touch = this.touch.sync();
    if (blocked) {
      this.gamepad.blockHeld();
      this.clearPadMotion();
      return;
    }
    const { core, ui } = this;
    const combat = core.state === "play" && !core.bpMode && !core.startTalentPending && !ui.hasOverlay();
    if (this.inCombat !== combat) {
      // 过场时不能把选卡方向带入战场，或把最后一次冲刺当成翻页。
      this.inCombat = combat;
      this.clearPadMotion();
      this.gamepad.blockHeld();
    }
    const previous = this.gamepad.current;
    const pad = this.gamepad.poll();
    if (!pad) {
      if (touch && !this.gamepad.current) {
        core.setMoveAxis(touch.x, touch.y);
        core.setDashHeld(touch.dash);
      }
      return;
    }
    if (previous !== pad) {
      this.clearMotion();
      this.setDevice(pad.family);
      const disarmed = ui.releaseController();
      // 换手柄或撤销上一来源的二次确认时，首按只定位。战斗走位和倒数取消仍立即响应。
      if ((previous || disarmed) && !combat && !ui.isResumeCounting()) {
        ui.handleController(pad);
        return;
      }
    }
    if (ui.isResumeCounting()) {
      if (pad.pressed & (PAD.menu | PAD.back)) ui.cancelResumeCountdown();
      return;
    }
    if (pad.pressed & PAD.menu) {
      if (ui.controllerBack()) return;
      if (core.state === "pause") ui.startResumeCountdown();
      else if (core.state === "stats") core.toggleStats();
      else if (core.state === "play") core.togglePause();
      return;
    }
    if (!ui.hasOverlay() && (pad.pressed & PAD.stats) && (core.state === "play" || core.state === "stats")) {
      core.toggleStats();
      return;
    }
    if (combat && core.tutorialMode && (pad.pressed & (PAD.accept | PAD.back))) {
      if (ui.tutorialCommand(pad.pressed & PAD.back ? "skip" : "advance")) return;
    }
    if (combat) this.play(pad);
    else if (pad.pressed & PAD.back) {
      if (ui.controllerBack()) return;
      if (core.state === "stats") core.toggleStats();
      else if (core.state === "pause") ui.startResumeCountdown();
    } else ui.handleController(pad);
  }

  private play(pad: PadFrame) {
    const { core } = this;
    this.padX = pad.x;
    this.padY = pad.y;
    if (pad.x || pad.y) this.movePulse = true;
    if (pad.x || pad.y || !this.movePulse) core.setMoveAxis(pad.x, pad.y);

    // 居合在按下瞬间锁定方向。满势消耗本次冲刺按压，未满势沿用普通长按。
    if (!(pad.held & PAD.rightBumper)) this.dashConsumed = false;
    if (pad.pressed & (PAD.leftBumper | PAD.rightBumper)) {
      const released = core.releaseIai();
      if (released && (pad.pressed & PAD.rightBumper)) this.dashConsumed = true;
    }
    this.padDash = !!(pad.held & PAD.rightBumper) && !this.dashConsumed;
    if (this.padDash && (pad.pressed & PAD.rightBumper)) this.dashPulse = true;
    core.setDashHeld(this.padDash || this.dashPulse);
    if (pad.pressed & PAD.rightTrigger) core.ultimate.press(core, "primary");
    if (pad.pressed & PAD.leftTrigger) core.ultimate.press(core, "secondary");
  }

  /** 一次渲染可能含零个或多个固定步。短按只保留到第一个实际采样点。 */
  afterStep() {
    for (const [key, held] of this.unsampledKeys) if (!held) this.core.keys[key] = false;
    this.unsampledKeys.clear();
    if (this.movePulse) this.core.setMoveAxis(this.padX, this.padY);
    if (this.dashPulse) this.core.setDashHeld(this.padDash);
    this.movePulse = this.dashPulse = false;
  }
}
