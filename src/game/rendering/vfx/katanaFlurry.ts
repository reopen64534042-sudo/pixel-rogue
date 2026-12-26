import { PALETTE_HEX as P } from "../../data/palette";
import type { PixelPainter } from "../PixelPainter";

export interface KatanaThrustView {
  x: number;
  y: number;
  dx: number;
  dy: number;
  delay: number;
}

// 刃尾从左向右，最右列为刃尖。淡蓝风丝和深蓝拖影分开配色，白色只聚在前锋。
const INK: Readonly<Record<string, readonly [string, number]>> = {
  W: [P.white, 1], H: [P.bone, 1], C: [P.iceCyan, 1], B: [P.iceDeep, 1],
  D: [P.iceDeep, 0.58], d: [P.pBlue, 0.48], o: [P.iceCyan, 0.5],
};

const FRAMES = [
  { back: 12, alpha: 1, rows: [
    ".........D",
    "....o.....C",
    ".......DD.BC",
    "....ddDBBCCWC",
    "dDDDDDBBCWWWWW",
    ".....DDCCBCWC",
    ".......DD.BC",
    "....o.....C",
    ".........D",
  ] },
  { back: 8, alpha: 1, rows: [
    "......CC....d",
    "........C....DD.C",
    "..............DB.BC",
    ".....d..DDDDDDDBCBCB",
    "............DBBCCWWWC",
    "....ddDDDDDCCCCCHHCWWC",
    "dddDDDDDBCCCHHHHWWWWWWW",
    "....dddDDDDDCCCCHHCWWC",
    "..........DDBBBCCWWWC",
    ".........DD...DBCBCB",
    ".....o.......DDB.CC",
    "........C...d...B",
    "......CC",
  ] },
  { back: 0, alpha: 1, rows: [
    "...........dDD",
    "..............BCCCHC",
    ".....ddd............C.CC",
    "........DD.....dddDD....B",
    "...........ddd..DDDBBBCCCCC",
    "..............DDDDDDDDDBBCCCHHHHH",
    ".....DDDDDDBBBBBBBBBBCCCCCCCCHWWWWWC",
    "ddddDDDDDDBBBCCCCHHHHCCCHHHWWWWWWWWWWWHC",
    "....dDDDDDDDDDDDDBBBBBCCCCCCCHWWWWWC",
    "..........dd..DDDDBBBCCCCCCCHHHHH",
    "..........DD.....DDBBBCCCCC",
    "........D......dd.......C",
    ".....ddd............C.HC",
    "..............BCCCHC",
    "...........dDD",
  ] },
  { back: 0, alpha: 1, rows: [
    ".................DD",
    "...................BCC..d",
    "......................C..DD...D",
    "................o.........DB...C",
    ".................DD..dDDDDDDBB",
    ".......................DDDDDBBCC.C",
    "..........BCCCCCCHHBBBBBBBBBCCCCHBC",
    ".................DDDDBBBCCCCCHHWWWBC",
    "......DDDDDDDDDBBBBBBBCCCCHHHHCWWWWC",
    "ddDDBBCCCCCCHHHHHHCCCCCHHHHHWWWWWWWWW",
    "....ddDDDDDDDBBBBBBBCCCCCCHHHHCWWWWC",
    "..........DDDDBBBBBBBCCCCCCCCHHWWWBC",
    "..........CCCCCHHHDDDDDDDBBBCCCCHBC",
    "......................ddDDDBBBC..C",
    "..................DD....DDDBB...C",
    ".................o........DB...D",
    "......................C..DD",
    "...................BCC..d",
    ".................DD",
  ] },
  { back: 1, alpha: 0.56, rows: [
    "...............dD",
    ".................D....o",
    ".......................C",
    ".............dD...D.....o..H",
    "...............D...D.C......C",
    "..........d..........oo.C",
    "..............dddDD....o.....CH",
    ".......d..ddDDDBB..oHD......CWH",
    "d..d....dDDDDDBBDDD..d..C..CHWWW",
    "......d...ddDDDD..D.H......CHW",
    ".............dd......o..C...C",
    ".............D........CC",
    ".............dD....D.C......H",
    "..................d....C...o",
    "......................C",
    ".................D",
    "...............dD",
  ] },
  { back: 2, alpha: 0.37, rows: [
    ".............d",
    "...................C",
    "",
    "....................H",
    "......................C",
    "...........C",
    "........o................H",
    "H.............H............C",
    "..........o..............H",
    ".....................C",
    "...................H",
    "..................C",
    "",
    "............o",
    "...........d",
  ] },
].map(frame => ({ ...frame, width: Math.max(...frame.rows.map(row => row.length)) }));

/** 在目标像素网格反采样，斜刺不会因正向旋转取整而漏画。同行同色合为一笔。 */
function stamp(
  painter: PixelPainter, frame: typeof FRAMES[number], x: number, y: number,
  ux: number, uy: number, alpha: number,
) {
  const { rows, width } = frame;
  const half = (rows.length - 1) / 2;
  const padX = Math.ceil(Math.abs(uy) * half) + 1;
  const padY = Math.ceil(Math.abs(ux) * half) + 1;
  const x0 = Math.min(0, Math.floor(-width * ux)) - padX;
  const x1 = Math.max(0, Math.ceil(-width * ux)) + padX;
  const y0 = Math.min(0, Math.floor(-width * uy)) - padY;
  const y1 = Math.max(0, Math.ceil(-width * uy)) + padY;
  for (let j = y0; j <= y1; j++) {
    let prev: readonly [string, number] | undefined;
    let start = x0;
    for (let i = x0; i <= x1; i++) {
      const row = rows[half + Math.round(j * ux - i * uy)];
      const color = row && row.length ? INK[row[width - 1 + Math.round(i * ux + j * uy)]] : undefined;
      if (color === prev) continue;
      if (prev) {
        painter.fillStyle = prev[0];
        painter.globalAlpha = alpha * prev[1];
        painter.fillRect(x + start, y + j, i - start, 1);
      }
      start = i;
      prev = color;
    }
  }
}

export function drawKatanaThrust(
  painter: PixelPainter,
  thrust: KatanaThrustView,
  trail: number,
): boolean {
  const { x, y, dx, dy, delay } = thrust;
  const length = Math.hypot(dx, dy);
  const age = -delay;
  if (!(length > 0.5) || !(trail > 0) || !Number.isFinite(age) || age < 0 || age >= trail) return false;

  const ux = dx / length;
  const uy = dy / length;
  const alpha = painter.globalAlpha;
  const fill = painter.fillStyle;
  const frame = FRAMES[Math.min(FRAMES.length - 1, Math.floor(age * 60))];
  try {
    // 四帧亮体在下一刺接续时散开，最后两帧只有碎光。
    stamp(painter, frame, Math.round(x + dx - ux * frame.back), Math.round(y + dy - uy * frame.back),
      ux, uy, alpha * frame.alpha);
  } finally {
    painter.globalAlpha = alpha;
    painter.fillStyle = fill;
  }
  return true;
}
