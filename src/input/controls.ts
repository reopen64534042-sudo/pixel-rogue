import type { CombatAction } from "../game/core/CombatInput";
import { keyLabel, type KeyBindings } from "../game/data/keybindings";
import { PAD, type InputDevice, type PadFamily } from "./GamepadSource";

type BattleButton = CombatAction | "stats" | "pause";

/** 按键采样和屏幕提示使用同一张表。A / B / Y 的导航含义只在面板内生效。 */
export const BATTLE_BUTTONS = {
  dash: PAD.rightBumper,
  skill: PAD.leftBumper,
  guard: PAD.accept,
  ultimate: PAD.rightTrigger,
  secondaryUltimate: PAD.leftTrigger,
  finish: PAD.refresh,
  secondaryFinish: PAD.back,
  stats: PAD.stats,
  pause: PAD.menu,
} as const satisfies Record<BattleButton, number>;

const labels = new Map<number, readonly [string, string]>([
  [PAD.accept, ["A", "×"]], [PAD.back, ["B", "○"]],
  [PAD.stats, ["X", "□"]], [PAD.refresh, ["Y", "△"]],
  [PAD.leftBumper, ["LB", "L1"]], [PAD.rightBumper, ["RB", "R1"]],
  [PAD.leftTrigger, ["LT", "L2"]], [PAD.rightTrigger, ["RT", "R2"]],
  [PAD.menu, ["Menu", "Options"]],
]);

export function isPad(device: InputDevice): device is PadFamily {
  return device !== "keyboard" && device !== "touch";
}

export function padLabel(device: PadFamily, bit: number): string {
  return labels.get(bit)?.[device === "playstation" ? 1 : 0] ?? "";
}

export function buttonLabel(device: InputDevice, keys: KeyBindings, action: BattleButton): string {
  if (isPad(device)) return padLabel(device, BATTLE_BUTTONS[action]);
  if (device === "keyboard") return keyLabel(keys[action]);
  return {
    dash: "冲刺", skill: "武器技", guard: "振刀", ultimate: "主终极", secondaryUltimate: "副终极",
    finish: "主收招", secondaryFinish: "副收招", stats: "属性", pause: "暂停",
  }[action];
}
