import type { Slash } from "../../core/types";
import type { PixelPainter } from "../PixelPainter";

// 像素图集生成器和场景使用同一把刀。常量均为原生像素或弧度。
export const REST_ANGLE = -Math.PI / 12;
export const BLADE_TIP = { forward: 25.95, rise: 1.95 } as const;

// 基础表每格的视线位置，供头部制图与两套分身眼光共用。左右共用一套局部坐标。
export const KATANA_EYES = [
  [2, -16], [2, -16], [2, -15], [2, -16],
  [3, -16], [3, -17], [3, -16], [3, -17],
  [2, -16], [3, -16], [5, -15], [5, -15],
  [5, -15], [6, -14], [6, -14], [4, -15],
] as const;

// 一刀分为六步预备、十步挥砍和四步余势。第一刀从侧后方斜切，
// 衔接刀反向转肩平扫，两种收势都让握点越过身体中线再沿腰带回位。
// 每格依次是握点横纵坐标、相对刀角（度）、目标仰俯权重及手臂抬升量。
const DIAGONAL = [
  [ 3, -6, -15, 0, 0], [ 0, -6, -36, 0, 0], [-6, -7, -96, .1, 0],
  [-7, -8, -132, .28, 0], [-6, -9, -148, .52, 0], [-2, -10, -101, .86, 1],
  [ 8, -10, -36, 1, 2], [12, -8, -10, 1, 3], [13, -5, 22, 1, 4],
  [11, -4, 43, 1, 4], [8, -3, 53, .96, 4], [5, -3, 51, .88, 3],
  [ 1, -3, 44, .74, 2], [-2, -3, 33, .57, 1], [-3, -3, 23, .42, 0],
  [-3, -3, 17, .29, 0], [-2, -4, 13, .18, 0], [0, -5, 4, .08, 0],
  [ 2, -6, -8, .02, 0], [3, -6, -15, 0, 0],
] as const;

const CROSS = [
  [ 3, -6, -15, 0, 0], [ 1, -6, -9, 0, 0], [-3, -6, -3, 0, 0],
  [-6, -6, -2, .04, 0], [-5, -6, -12, .18, 0], [ 1, -7, -39, .94, 0],
  [ 7, -9, -26, 1, 2], [12, -9, -9, 1, 3], [14, -8, 9, 1, 4],
  [13, -7, 22, 1, 4], [10, -6, 29, .96, 4], [6, -5, 33, .88, 3],
  [ 2, -5, 31, .73, 2], [-2, -5, 24, .54, 1], [-4, -5, 17, .38, 1],
  [-4, -5, 13, .25, 0], [-3, -5, 8, .15, 0], [-1, -6, 1, .07, 0],
  [ 1, -6, -9, .02, 0], [3, -6, -15, 0, 0],
] as const;

const LIGHT = [0, 1, 2, 3, 3, 4, 4, 4, 5, 5] as const;
export const GUARD_STEPS = 6;
export const STROKE_STEPS = DIAGONAL.length;
export const RELEASE_STEPS = STROKE_STEPS - GUARD_STEPS - LIGHT.length;
export const BLADE_ANGLES = 96;
export const BLADE_START = STROKE_STEPS * 3 * 2;
export const CUT_SHEET = {
  key: "katana-cut", columns: 12, count: BLADE_START + BLADE_ANGLES * 2, size: 64,
} as const;
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

export function bladeIndex(angle: number) {
  return (Math.round(angle * BLADE_ANGLES / TAU) + BLADE_ANGLES) % BLADE_ANGLES;
}

export function gripAt(frame: number) {
  const step = frame % STROKE_STEPS;
  const bank = Math.floor(frame / STROKE_STEPS);
  const [x, y, , , lift] = (bank >= 3 ? CROSS : DIAGONAL)[step];
  if (bank % 3 === 1) return { x: x - Math.floor(lift / 3), y: y - lift };
  if (bank % 3 === 2) return { x: x - Math.floor(lift / 3), y: y + Math.min(2, lift) };
  return { x, y };
}

// 出刀当步已消耗一个时间步。短追击保留前四拍，压缩后面的随挥。
export function cutStep(slash: Slash, dt: number) {
  const i = Math.max(0, Math.round((slash.max - slash.life) / dt) - 1);
  const visible = Math.ceil(slash.max / dt - 1e-6) - 1;
  if (i <= 3) return i;
  return Math.min(LIGHT.length - 1, 3 + Math.round((i - 3) * (LIGHT.length - 4) / Math.max(1, visible - 4)));
}

export function cutLight(step: number) {
  return LIGHT[step];
}

export interface SwingPose {
  body: number;
  blade: number;
  behind: boolean;
}

export const BLADE_LENGTH = Math.hypot(BLADE_TIP.forward, BLADE_TIP.rise);

/** 实体和残光取同一握点与烘焙角，残光不拉长刀身。 */
export function bladeTransform(cut: SwingPose, x: number, y: number, left: boolean) {
  const grip = gripAt(cut.body);
  const angle = cut.blade * TAU / BLADE_ANGLES;
  return {
    x: Math.round(x) + (left ? -grip.x : grip.x),
    y: Math.round(y) + grip.y,
    angle: left ? Math.PI - angle : angle,
  };
}

// 转身时从身体远侧引刀，手臂越过肩线时才将刀身带至前层。
// 朝向只转动整把钢刃。身体始终直立，由肩、肘与腰带的像素姿势表达扭转。
function pose(step: number, aim: number, cross: boolean): SwingPose {
  const height = aim < -Math.PI / 6 ? 1 : aim > Math.PI / 6 ? 2 : 0;
  const [, , degrees, weight] = (cross ? CROSS : DIAGONAL)[step];
  const angle = degrees * DEG + (aim + 10 * Math.sin(aim) * DEG) * weight;
  const behind = (!cross && step >= 2 && step < GUARD_STEPS) ||
    (Math.cos(angle) < 0 && Math.sin(angle) < 0) ||
    (cross && step === GUARD_STEPS - 1 && angle < -55 * DEG);
  return {
    body: ((cross ? 3 : 0) + height) * STROKE_STEPS + step,
    blade: bladeIndex(angle), behind,
  };
}

export function readyPose(step: number, aim: number, cross: boolean): SwingPose {
  return pose(step, aim, cross);
}

export function swingPose(slash: Slash, step: number, cross: boolean): SwingPose {
  const aim = Math.atan2(Math.sin(slash.a), Math.abs(Math.cos(slash.a)));
  return pose(GUARD_STEPS + step, aim, cross);
}

export function releasePose(step: number, aim: number, cross: boolean): SwingPose {
  return pose(GUARD_STEPS + LIGHT.length + step, aim, cross);
}

export function drawSwingBlade(
  painter: PixelPainter, cut: SwingPose, x: number, y: number, left: boolean, hiltOnly: boolean,
) {
  const side = left ? -1 : 1;
  const grip = bladeTransform(cut, x, y, left);
  const weapon = BLADE_START + cut.blade + (hiltOnly ? BLADE_ANGLES : 0);
  painter.spriteFrame(CUT_SHEET.key, String(weapon), {
    x: grip.x, y: grip.y,
    originX: 0.5, originY: 0.5, angle: 0, scaleX: side, scaleY: 1,
  });
}
