import { isEn } from "../i18n";
import { esc, renderIcon, replaceEmojisWithIcons } from "./icons";

const SVG_SPLIT_RE = /(<svg\b[\s\S]*?<\/svg>)/gi;
const NUM_HIGHLIGHT_RE =
  /(?:&[a-zA-Z0-9#]+;)|(?<![A-Za-z_])([+\-−×]?\d+(?:\.\d+)?(?:\s*(?:%|px|s\b|×|秒|次|层|发|把|道|格|段|只|点|倍))?)/g;

export function formatTalentDesc(text: string): string {
  const iconHtml = replaceEmojisWithIcons(text, "1.05em");
  return iconHtml
    .split(SVG_SPLIT_RE)
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      return part.replace(NUM_HIGHLIGHT_RE, (full, num: string | undefined) => {
        if (!num) return full;
        return `<strong class="num-hi">${num}</strong>`;
      });
    })
    .join("");
}

// 只给已学天赋的正文加释义，避免在选卡按钮内嵌套交互元素。
const TERMS = new Map<string, string>([
  ["焦点", "每束激光照中自己的锁定目标时逐渐无视部分护甲。学会锁相后还会增伤。换目标通常要重新积累。"],
  ["回充", "消耗后恢复可用次数或能量的过程。冲刺按格恢复，激光在一轮照射后恢复。"],
  ["信标", "每轮首次有效直击标记存活目标，主弹优先追踪射程内的标记。学会「持续追击」后，拦截者不会抢走仍有效的原标。"],
  ["主弹", "每轮装填后发射的主导弹。分裂的小弹和追击弹另算。"],
  ["强化弹", "按射击次数或天赋条件触发的特殊子弹。正式战斗中直击让敌人损失生命时获得武器经验。"],
  ["黑洞", "三个领域收拢后形成。先爆发一次，再持续牵引、伤害附近敌人。"],
  ["生命压缩", "黑洞形成时，按敌人受击前的当前生命造成有上限的真实伤害，不能暴击。"],
  ["过载停滞", "敌人在无量空处中积累过载后会短暂停住。首领免疫停滞。"],
  ["轮盘", "元素使每成功施法四次轮换元素。觉醒为大法师后，四拍改为两个副元素、主元素和强化主元素。"],
  ["积势", "太刀通过移动或普攻命中积累势。势攒够后可以发动居合。"],
  ["重斩", "大剑每三刀触发一次，左下角剑身显示进度。「连闪」带来的额外重斩保留原计数。"],
]);
const englishTerms = new Map(Object.entries({
  "focus charge": "Time spent hitting the locked target builds focus for that beam.",
  focus: "Each beam pierces more armor while hitting its locked target. Phase Lock also boosts damage.",
  recharge: "Restores dash charges or prepares the laser for its next cycle.",
  "hunt beacon": "The first valid direct hit per volley marks a surviving foe. Main missiles prefer that foe in range.",
  beacon: "A marked target takes priority for main missiles while in range.",
  "main missile": "Fired after reloading. Minis and follow-up missiles count separately.",
  "charged shot": "A periodic or talent-triggered shot. Direct hits that remove HP earn weapon XP outside practice.",
}));
const EN_TERM_PATTERN = /\b(focus charge|focus|recharge|hunt beacon|beacon|main missiles?|charged shots?)\b/gi;
const TERM_PATTERN = new RegExp(`(${[...TERMS.keys()].join("|")})`, "g");

export function explainableDescription(text: string): string {
  const linked = new Set<string>();
  return text
    .split(isEn() ? EN_TERM_PATTERN : TERM_PATTERN)
    .map((part, index) => {
      if (index % 2 === 0 || linked.has(part)) return formatTalentDesc(part);
      linked.add(part);
      return `<button type="button" class="td-term" data-term="${esc(part)}" aria-expanded="false" aria-controls="td-note">${esc(part)}${renderIcon("arrowDown", 12)}</button>`;
    })
    .join("");
}

export function bindTalentTerms(slot: HTMLElement): void {
  const note = slot.querySelector<HTMLElement>("#td-note");
  if (!note) return;
  const terms = slot.querySelectorAll<HTMLButtonElement>(".td-term");
  for (const term of terms) {
    term.onclick = () => {
      const word = term.dataset.term ?? "";
      const definition = TERMS.get(word) ?? englishTerms.get(word.toLowerCase().replace(/(missile|shot)s$/, "$1"));
      const expand = !!definition && term.getAttribute("aria-expanded") !== "true";
      for (const other of terms) other.setAttribute("aria-expanded", String(expand && other === term));
      note.hidden = !expand;
      if (expand) {
        note.innerHTML = renderIcon("book", 16) + `<span><b>${esc(word)}</b>　${esc(definition)}</span>`;
        note.scrollIntoView({ block: "nearest" });
      } else note.replaceChildren();
    };
  }
}
