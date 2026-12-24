/** 属性、天赋共用同一套阶梯角饰。图层仅负责显示，点击和键盘焦点由卡片接收。 */
function corners(tier: number): string {
  const shapes =
    '<path fill="var(--rim-shadow)" d="M0 5H5V0H29V3H20V6H13V10H10V13H6V20H3V29H0Z"/>' +
    '<path fill="currentColor" d="M0 6H3V3H6V0H27V2H10V4H6V6H4V10H2V28H0Z"/>' +
    '<path fill="var(--rim-light)" d="M4 4H8V8H4Z M8 0H19V1H8ZM0 8H1V18H0Z"/>' +
    (tier >= 1 ? '<path fill="currentColor" d="M21 4H25V6H21Z M4 21H6V25H4Z"/>' : "") +
    (tier >= 2 ? '<path fill="currentColor" d="M10 6H18V8H12V10H10V12H8V18H6V10H8V8H10Z"/>' : "") +
    (tier === 3 ? '<path fill="var(--rim-light)" d="M15 10H17V12H19V14H17V16H15V14H13V12H15ZM28 0H35V2H28Z M0 28H2V35H0Z"/>' : "");
  return ["tl", "tr", "bl", "br"].map(side =>
    `<svg class="choice-corner ${side}" viewBox="0 0 36 36" shape-rendering="crispEdges">${shapes}</svg>`,
  ).join("");
}

const FRAMES = [0, 1, 2, 3].map(tier =>
  `<span aria-hidden="true" class="choice-frame tier-${tier}">${corners(tier)}</span>`,
);

/** 升档时在原框上揭开最终框。不开动画时直接呈现最后一层。 */
export function choiceFrame(tier: number, from?: number): string {
  if (from === undefined || from === tier) return FRAMES[tier];
  return FRAMES[from] +
    `<span class="choice-reveal" aria-hidden="true">${FRAMES[tier]}</span>` +
    '<span class="choice-glint" aria-hidden="true"></span>';
}

export const CHOICE_SIGIL =
  '<svg aria-hidden="true" class="choice-sigil" viewBox="0 0 120 86" shape-rendering="crispEdges">' +
  '<g stroke="currentColor" fill="none" opacity=".22"><path d="M60 0L107 43L60 85L13 43Z" stroke-width="2"/>' +
  '<path d="M60 7L99 43L60 78L21 43Z"/></g>' +
  '<path fill="currentColor" opacity=".66" d="M3 40h2v3h3v2H5v3H3v-3H0v-2h3ZM115 39h2v3h3v2h-3v3h-2v-3h-3v-2h3ZM15 22h3v3h-3ZM100 63h3v3h-3ZM20 65h2v2h-2ZM103 18h2v2h-2Z"/></svg>';
