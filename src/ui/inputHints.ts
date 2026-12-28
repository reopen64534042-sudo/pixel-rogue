import type { KeyBindings } from "../game/data/keybindings";
import { buttonLabel, isPad, padLabel } from "../input/controls";
import { PAD, type InputDevice, type PadFamily } from "../input/GamepadSource";
import { element } from "./dom";
import { esc } from "./icons";

/** 动态文案只读当前场景已接管的输入源。连接但未操作的手柄不切提示。 */
export function currentInput(): InputDevice {
  const value = element("stage").dataset.input;
  switch (value) {
    case "xbox": case "playstation": case "deck": case "standard": case "touch": return value;
    default: return "keyboard";
  }
}

export function actionLabel(keys: KeyBindings, action: Parameters<typeof buttonLabel>[2]) {
  return buttonLabel(currentInput(), keys, action);
}

// 像素键帽沿用评审稿的 20 × 20 图形。符号随手柄布局变化，不依赖系统字体。
const cross = 'M5 5h3v2h1v1h2V7h1V5h3v3h-2v1h-1v2h1v1h2v3h-3v-2h-1v-1H9v1H8v2H5v-3h2v-1h1V9H7V8H5Z';
const shapes = [
  cross,
  'M7 4h6v1h2v2h1v6h-1v2h-2v1H7v-1H5v-2H4V7h1V5h2zM8 6v1H7v1H6v4h1v1h1v1h4v-1h1v-1h1V8h-1V7h-1V6Z',
  'M5 5h10v10H5z M7 7v6h6V7z',
  'M9 4h2v2h1v2h1v2h1v2h1v1h1v2H4v-2h1v-1h1v-2h1V8h1V6h1ZM9 9v2H8v2h4v-2h-1V9Z'
];
const letters = [
  'M8 4h4v1h2v2h1v9h-3v-4H8v4H5V7h1V5h2zM9 6v1H8v3h4V7h-1V6Z',
  'M6 4h7v2H8v3h5v2H8v3h5v2H6zM13 6h2v3h-2zm0 5h2v3h-2z',
  cross,
  'M5 4h3v4h1v1h2V8h1V4h3v5h-2v1h-1v1h-1v5H9v-5H8v-1H7V9H5Z'
];

const faces = [PAD.accept, PAD.back, PAD.stats, PAD.refresh] as const;
export function padCap(device: PadFamily, bit: number): string {
  const label = padLabel(device, bit);
  const i = faces.findIndex(button => button === bit);
  if (i < 0) return `<span class="px-keycap pad-cap shoulder">${label}</span>`;
  const outline = device === 'standard'
    ? 'M4 1h12v2h2v2h1v10h-1v2h-2v2H4v-2H2v-2H1V5h1V3h2Z'
    : 'M6 0h8v1h2v2h2v2h1v2h1v6h-1v2h-1v2h-2v2h-2v1H6v-1H4v-2H2v-2H1v-2H0V7h1V5h1V3h2V1h2Z';
  const face = device === "playstation" ? shapes[i] : letters[i];
  return '<span class="px-keycap pad-cap face" data-face="' + i + '" aria-label="' + label + '">' +
    '<svg viewBox="0 0 20 20" aria-hidden="true" shape-rendering="crispEdges" fill="currentColor" fill-rule="evenodd">' +
    '<path d="' + outline + '"/><path fill="#10172a" d="M6 2h8v1h2v2h1v2h1v6h-1v2h-1v2h-2v1H6v-1H4v-2H3v-2H2V7h1V5h1V3h2Z"/><path d="' + face + '"/></svg></span>';
}

export function keycap(key: string, bit: number, primary = false): string {
  const device = currentInput();
  if (device === "touch") return "";
  if (isPad(device)) return padCap(device, bit);
  return `<span class="px-keycap${primary ? " keycap-on-primary" : ""}">${esc(key)}</span>`;
}
