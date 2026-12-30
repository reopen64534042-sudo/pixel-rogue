import type { GameCore } from "../game/core/GameCore";
import { COMBAT_ACTIONS, canControlPlayer } from "../game/core/CombatInput";
import { FIXED_MOVEMENT } from "../game/data/keybindings";
import { BATTLE_BUTTONS } from "./controls";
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
  private movePulse = false;
  private padX = 0;
  private padY = 0;

  get activeDevice() { return this.device; }

  constructor(
    private readonly core: GameCore,
    private readonly ui: GameUI,
    private readonly touch: TouchControls,
  ) {
    this.device = touch.active ? "touch" : "keyboard";
    this.stage.dataset.input = this.device;
    this.ui.syncKeyLabels();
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
    this.ui.syncKeyLabels();
  }

  private onPointer = (event: PointerEvent) => {
    this.useLocal(event.pointerType === "mouse" ? "keyboard" : "touch");
  };

  // 属性卷轴等原生控件会拦截冒泡。这里只切来源，具体操作仍交给当前控件和场景。
  private onKey = (event: KeyboardEvent) => {
    if (event.key.startsWith("Arrow") && canControlPlayer(this.core)) return;
    if (!event.repeat && !event.isComposing) this.useKeyboard();
  };

  private useKeyboard = () => this.useLocal("keyboard");

  private useLocal(device: "touch" | "keyboard") {
    if (this.gamepad.current) {
      this.gamepad.release();
      this.ui.releaseController();
    }
    if (device !== this.device) this.clearMotion();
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
    this.core.combatInput.clear();
    this.touch.reset();
    this.clearPadMotion();
  }

  private clearPadMotion() {
    this.padX = this.padY = 0;
    this.movePulse = false;
    this.core.clearTouchInput();
  }

  clear() {
    this.clearMotion();
    this.gamepad.blockHeld();
    this.ui.releaseController();
  }

  handleCombatKey(key: string, code: string): boolean {
    const { core } = this;
    if (!canControlPlayer(core)) return false;
    const action = COMBAT_ACTIONS.find(name => core.keybinds[name] === key);
    if (action) {
      if (action === "guard") this.heldKeys.set(code || key, key);
      core.combatInput.press(core, action);
      return true;
    }
    if (!Object.values(FIXED_MOVEMENT).some(value => value === key)) return false;
    core.keys[key] = true;
    this.unsampledKeys.set(key, true);
    this.heldKeys.set(code || key, key);
    return true;
  }

  releaseKey(event: Pick<KeyboardEvent, "code" | "key">) {
    // 按住期间切换 Shift 或输入布局，keyup 的 key 可能已与按下时不同。
    const id = event.code || event.key.toLowerCase();
    const key = this.heldKeys.get(id);
    if (!key) return;
    this.heldKeys.delete(id);
    if ([...this.heldKeys.values()].includes(key)) return;
    if (key === this.core.keybinds.guard) this.core.combatInput.releaseGuard();
    if (this.unsampledKeys.has(key)) this.unsampledKeys.set(key, false);
    else this.core.keys[key] = false;
  }

  sample(blocked: boolean) {
    const touch = this.touch.sync();
    if (blocked) {
      this.gamepad.blockHeld();
      this.clearMotion();
      return;
    }
    const { core, ui } = this;
    const combat = canControlPlayer(core) && !ui.hasOverlay();
    if (this.inCombat !== combat) {
      // 过场时不能把选卡方向带入战场，或把最后一次冲刺当成翻页。
      this.inCombat = combat;
      if (!combat) this.clearMotion();
      this.gamepad.blockHeld();
    }
    const previous = this.gamepad.current;
    const pad = this.gamepad.poll(combat);
    if (!pad) {
      if (combat && touch && !this.gamepad.current) core.setMoveAxis(touch.x, touch.y);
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
    if (pad.pressed & BATTLE_BUTTONS.pause) {
      if (ui.controllerBack()) return;
      if (core.state === "pause") ui.startResumeCountdown();
      else if (core.state === "stats") core.toggleStats();
      else if (core.state === "play") core.togglePause();
      return;
    }
    if (!ui.hasOverlay() && (pad.pressed & BATTLE_BUTTONS.stats) && (core.state === "play" || core.state === "stats")) {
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

    if (!(pad.held & BATTLE_BUTTONS.guard)) core.combatInput.releaseGuard();
    if (pad.pressed) {
      for (const action of COMBAT_ACTIONS) {
        if (pad.pressed & BATTLE_BUTTONS[action]) core.combatInput.press(core, action);
      }
    }
  }

  /** 一次渲染可能含零个或多个固定步。短按只保留到第一个实际采样点。 */
  afterStep() {
    for (const [key, held] of this.unsampledKeys) if (!held) this.core.keys[key] = false;
    this.unsampledKeys.clear();
    if (this.movePulse) this.core.setMoveAxis(this.padX, this.padY);
    this.movePulse = false;
  }
}
