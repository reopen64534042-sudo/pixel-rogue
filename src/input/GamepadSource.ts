import { snapAxis } from "./joystick";

/** 浏览器 standard 映射的位置。提示图形随设备变，按键语义只取决于所在位置。 */
export const PAD = {
  accept: 1 << 0, back: 1 << 1, stats: 1 << 2, refresh: 1 << 3,
  leftBumper: 1 << 4, rightBumper: 1 << 5, leftTrigger: 1 << 6, rightTrigger: 1 << 7,
  menu: 1 << 9,
  up: 1 << 12, down: 1 << 13, left: 1 << 14, right: 1 << 15,
} as const;
const BUTTONS = Object.values(PAD).reduce((mask, bit) => mask | bit, 0);
const DPAD = PAD.up | PAD.down | PAD.left | PAD.right;

export type PadFamily = "xbox" | "playstation" | "deck" | "standard";
export type InputDevice = "keyboard" | "touch" | PadFamily;

export interface PadFrame {
  readonly family: PadFamily;
  readonly held: number;
  readonly pressed: number;
  readonly x: number;
  readonly y: number;
  readonly scroll: number;
}

function family(id: string): PadFamily {
  if (/steam[ -]?deck/i.test(id)) return "deck";
  if (/dualsense|dualshock|playstation|054c\b|sony.*controller/i.test(id)) return "playstation";
  if (/xbox|xinput/i.test(id)) return "xbox";
  return "standard";
}

function axis(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
}

/** 不保留浏览器可能原地更新的 Gamepad 对象。每只手柄独立记按下沿与回中状态。 */
class PadState implements PadFrame {
  readonly family: PadFamily;
  held = 0;
  pressed = 0;
  x = 0;
  y = 0;
  scroll = 0;
  ready = false;
  engaged = false;
  private octant: number | null = null;

  constructor(readonly index: number, readonly id: string) {
    this.family = family(id);
  }

  update(pad: Gamepad, combat: boolean) {
    // 战斗从采样源排除十字键与右杆，不能覆盖左杆方向或抢走键盘。
    const mask = combat ? BUTTONS & ~DPAD : BUTTONS;
    let held = 0;
    for (let i = 0; i < 16; i++) {
      if ((mask & (1 << i)) && pad.buttons[i]?.pressed) held |= 1 << i;
    }
    // 启动死区大于回中死区。沿用触屏的八向分区与角度迟滞。
    const stick = snapAxis(axis(pad.axes[0]), axis(pad.axes[1]), 1, this.octant, this.octant === null ? 0.32 : 0.23);
    this.octant = stick.octant;
    const rightY = combat ? 0 : axis(pad.axes[3]);
    const scroll = Math.abs(rightY) >= 0.45 ? Math.sign(rightY) : 0;
    const neutral = held === 0 && !stick.axis && !scroll;
    const wasIdle = !this.held && !this.x && !this.y && !this.scroll;
    this.pressed = this.ready ? held & ~this.held : 0;
    this.engaged = this.ready && (!!this.pressed || (wasIdle && !neutral));
    this.held = held;
    this.x = held & DPAD ? Number(!!(held & PAD.right)) - Number(!!(held & PAD.left)) : stick.axis?.x ?? 0;
    this.y = held & DPAD ? Number(!!(held & PAD.down)) - Number(!!(held & PAD.up)) : stick.axis?.y ?? 0;
    this.scroll = scroll;
    // 初次被浏览器发现、恢复焦点或切来源后，先松键回中，不补发之前的输入。
    if (neutral) this.ready = true;
  }
}

/** 由场景每帧轮询。第一只真正操作的标准手柄接管，使用中不混入另一只的按键。 */
export class GamepadSource {
  private readonly pads = new Map<number, PadState>();
  private active?: PadState;
  private denied = false;

  constructor(private readonly onLost: () => void) {}

  /** 同型号也可能有多只。连接期间复用同一份状态，以对象身份识别接管。 */
  get current(): PadFrame | undefined { return this.active; }

  /** 暂停 / 失焦期间仍记得当前设备，以便在倒数中途拔线时取消恢复。 */
  blockHeld() {
    for (const pad of this.pads.values()) pad.ready = false;
  }

  release() {
    this.active = undefined;
    this.blockHeld();
  }

  disconnect(index: number) {
    this.pads.delete(index);
    if (this.active?.index !== index) return;
    this.release();
    this.onLost();
  }

  poll(combat: boolean): PadFrame | null {
    if (this.denied || !navigator.getGamepads) return null;
    let devices: (Gamepad | null)[];
    try {
      devices = navigator.getGamepads();
    } catch (error) {
      // 非安全上下文或嵌入页权限策略可能禁用 Gamepad API，键鼠和触屏仍可用。
      this.denied = true;
      console.warn("手柄不可用，已停用本场景的手柄轮询", error);
      if (this.active) this.disconnect(this.active.index);
      return null;
    }
    for (const [index, previous] of this.pads) {
      const current = devices[index];
      if (!current?.connected || current.mapping !== "standard" || current.id !== previous.id)
        this.disconnect(index);
    }
    let candidate: PadState | undefined;
    for (const device of devices) {
      if (!device?.connected || device.mapping !== "standard") continue;
      let pad = this.pads.get(device.index);
      if (!pad) {
        pad = new PadState(device.index, device.id);
        this.pads.set(device.index, pad);
      }
      pad.update(device, combat);
      if (pad.engaged && !candidate) candidate = pad;
    }
    const current = this.active;
    if (candidate && (!current || (current.ready && !current.held && !current.x && !current.y && !current.scroll)))
      this.active = candidate;
    return this.active?.ready ? this.active : null;
  }
}
