import { KATANA_ARTS, KATANA_THRESHOLDS, katanaMoveStep, katanaProgress } from "../game/data/katanaGrowth";
import { esc, renderIcon } from "./icons";

// 武器等级只展示自动获得的能力。流派天赋由玩家选择，仍以右侧已学列表为准。
function reward(level: number) {
  const art = KATANA_ARTS.find(item => item.level === level);
  if (art) return { name: art.name, summary: art.name, effect: art.effect };
  const step = Number(katanaMoveStep(level).toFixed(1));
  return {
    name: "移动积势",
    summary: `积势 ${step}px/层`,
    effect: `每积 1 层势所需移动距离降至 ${step} px。`,
  };
}

export function katanaGrowthMarkup(total: number): string {
  const { level, xp, need, ratio } = katanaProgress(total);
  const percent = (ratio * 100).toFixed(1);
  const progress = need ? `${xp}/${need} 击杀经验` : "已满级";
  const rows = KATANA_THRESHOLDS.map((_, i) => {
    const lv = i + 1;
    const { name, effect } = reward(lv);
    const state = lv < level ? "past" : lv === level ? "current" : lv === level + 1 ? "next" : "future";
    const status = lv < level ? renderIcon("check", "12px") : lv === level ? "本级" : lv === level + 1 ? "下级" : "";
    return `<li class="kg-row is-${state}"${lv === level ? ' aria-current="step"' : ""}>
      <span class="kg-level">Lv.${lv}</span>
      <strong>${esc(name)}</strong>
      <span class="kg-effect">${esc(effect)}</span>
      <span class="kg-state">${status}</span>
    </li>`;
  }).join("");

  return `<details class="katana-growth">
    <summary class="hero-prog">
      <span class="hero-prog-top"><strong class="hero-prog-lv">太刀 Lv.${level}/${KATANA_THRESHOLDS.length}</strong>
        <span class="hero-prog-txt">${progress}</span>
      </span>
      <span class="hero-prog-track" role="progressbar" aria-label="太刀升级进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}" aria-valuetext="${progress}"><span class="hero-prog-fill is-gold" style="width:${percent}%"></span></span>
      <span class="kg-preview">
        <span class="kg-arts">
          <span>本级 <strong>${esc(reward(level).summary)}</strong></span>
          ${need ? `<span>下级 <b>${esc(reward(level + 1).summary)}</b></span>` : ""}
        </span>
        <span class="kg-link">成长表${renderIcon("arrowDown", "11px")}</span>
      </span>
    </summary>
    <section class="kg-sheet px-panel" aria-label="太刀成长表">
      <div class="kg-head">
        <strong>${renderIcon("sword", "16px")} 太刀成长表</strong>
        <span>累计经验 ${total}${need ? ` · 升级还需 ${need - xp} 经验` : " · 已满级"}</span>
        <button type="button" aria-label="收起太刀成长表">${renderIcon("close", "14px")}</button>
      </div>
      <ol tabindex="0" aria-label="各级自动获得的武器能力">${rows}</ol>
    </section>
  </details>`;
}

/** 仅在展开或尺寸变化时定位本级，不改变属性与天赋栏的阅读位置。 */
export function centerKatanaGrowth(details: HTMLDetailsElement): void {
  const list = details.querySelector("ol")!;
  const row = list.querySelector<HTMLElement>('[aria-current="step"]')!;
  list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
}

export function bindKatanaGrowth(details: HTMLDetailsElement): void {
  const list = details.querySelector("ol")!;
  const summary = details.querySelector("summary")!;
  const close = () => {
    details.open = false;
    summary.focus({ preventScroll: true });
  };
  details.querySelector("button")!.onclick = close;
  details.addEventListener("focusout", event => {
    if (event.relatedTarget instanceof Node && !details.contains(event.relatedTarget)) details.open = false;
  });
  details.onkeydown = event => {
    if (event.key === "Escape" && details.open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };
  details.ontoggle = () => {
    if (!details.open || !details.isConnected) return;
    list.focus({ preventScroll: true });
    centerKatanaGrowth(details);
  };
}
