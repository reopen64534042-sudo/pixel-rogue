import type { PixelPainter } from "./PixelPainter";

// 终极槽和太刀刀刃使用同一对水平锚点。左侧留给徽记与刀柄。
const width = 132, bladeX = 32;
export const KATANA_HUD = { width, bladeX, bladeWidth: width - bladeX } as const;

/** 菜单 SVG 和战斗 HUD 共用 16 像素轮廓。神速为电光表盘，千刃为三刃金镡。 */
export const KATANA_CRESTS = {
  timeCut: [
    "......uGGuc.....",
    "....uCCggCCWu...",
    "...cC....uWCc...",
    "..cG....uWWcGu..",
    ".uC....uWWC..cu.",
    ".C....uWWC...Cc.",
    "uC...uWWC.....cu",
    "Gg..cWWWWWWC..gG",
    "Gg..CWWWWWCc..gG",
    "uc.....CWCu...Cu",
    ".cC...CWCu...Cu.",
    ".uc..CWCu....C..",
    "..uGcWWu....Gc..",
    "...cWWu....Cc...",
    "...uWCCggCCu....",
    "....c.uGGu......",
  ],
  bladeField: [
    ".......WW.......",
    ".......WC.......",
    "......WWCl......",
    ".W....WWCl....W.",
    ".CW...WCCc...WC.",
    ".CWW..WCCc..WWC.",
    "..CWC.WCcc.CWC..",
    "..cWWcWCcccWWc..",
    "...cWCWCccCWc...",
    "W..cWCWCccCWc..W",
    ".WC.cCWccCCc.CW.",
    "..WC.cCGGCc.CW..",
    "...CWgGWWGgWC...",
    "....GgCWGCgG....",
    "......cGGc......",
    ".......gg.......",
  ],
} as const;

export function drawHudBitmap(
  ctx: PixelPainter | CanvasRenderingContext2D,
  rows: readonly string[],
  x: number,
  y: number,
  colors: Readonly<Record<string, string>>,
) {
  for (let ry = 0; ry < rows.length; ry++) {
    const row = rows[ry];
    let rx = 0;
    while (rx < row.length) {
      const ch = row[rx];
      const color = ch === "." ? undefined : colors[ch];
      if (!color) {
        rx++;
        continue;
      }
      let end = rx + 1;
      while (end < row.length && row[end] === ch) end++;
      ctx.fillStyle = color;
      ctx.fillRect(x + rx, y + ry, end - rx, 1);
      rx = end;
    }
  }
}
