import { ATTR_WAVE_GRANT_CAP } from "../game/core/AttributeSystem";
import type { GameCore } from "../game/core/GameCore";
import { ARENA_CONTROLS, ARENA_OBJECTS } from "../game/data/arenaObjects";
import { OVERFLOW_REWARD_XP } from "../game/data/constants";
import { FATE_TAX_REWARD_BONUS, difficultyPercent } from "../game/data/difficulty";
import type { TechCommand, TechProfile } from "../game/meta/TechStore";
import { SHARD_MILESTONES, TECH_NODES, shardReward, type TechLoadout } from "../game/meta/techTree";
import type { ActiveRunSummary } from "../services/RunSaveService";
import { element } from "./dom";
import { esc, renderIcon, type IconId } from "./icons";
import { hide, show } from "./uiShared";

const OBELISK = ARENA_OBJECTS.obelisk;
const PULSE = ARENA_CONTROLS[OBELISK.pulse.skillId];
const NODE = TECH_NODES[OBELISK.node];

interface Branch {
  key: string;
  name: string;
  previews: readonly [IconId, string, string][];
}

// 预览只有图文，不进入正式节点注册表，不能提供购买命令或写进断点。
const BRANCHES: readonly Branch[] = [
  { key: "A", name: "占点与祭坛", previews: [
    ["shield", "谐振变体塔", "蓄满后展开弹幕屏障，或聚拢敌人并落雷。"],
    ["blood", "血契尖碑", "引来围攻，守住阵地可获得祝福宝箱并恢复冲刺。"],
  ] },
  { key: "B", name: "晶簇连锁", previews: [
    ["gem", "不稳定晶簇", "用攻击或引来的冲锋击碎晶簇，震开并减速敌人。"],
    ["frostVolt", "三元素晶簇", "击碎炎晶、霜晶或雷晶，引发对应的元素反应。"],
    ["explosion", "链式共鸣", "引爆相邻晶簇，让冲击沿着怪群传递。"],
  ] },
  { key: "C", name: "星门与风道", previews: [
    ["swirl", "星门跃迁", "踩入成对的星门，穿越战场并震开落点附近的敌人。"],
    ["users", "跃迁残影", "在起点留下诱敌的虚影，穿门后短暂加速。"],
    ["wind", "秘境风流带", "顺风滑行，逆风移动时不受影响。"],
  ] },
  { key: "D", name: "动态遭遇", previews: [
    ["gift", "虚空盗贼", "在盗贼逃离前追上它，夺回宝箱和残片。"],
    ["target", "悬赏信标", "主动召来额外的精英，完成悬赏换取奖励。"],
    ["meteor", "裂隙空投箱", "赶到预告的落点，从两种临时战术中选一种。"],
  ] },
  { key: "S", name: "策略与情报", previews: [
    ["recycle", "封印术", "把不适合当前流派的卡移出本局抽池。"],
    ["lock", "星界锚定", "保留一张心仪的卡，留到下次选择。"],
    ["swap", "余韵转化", "用多余的属性额度换取天赋刷新或宝箱祝福。"],
    ["dice", "裂隙风险奇物", "接受一项不利条件，换取改变打法的奇物。"],
    ["compass", "战场战术情报", "提前查看并重选精英词缀，获得更多战场情报。"],
  ] },
];

export function techLoadoutLabel(loadout?: TechLoadout): string {
  if (!loadout) return "无机关";
  if (loadout.pure) return "纯净模式";
  return loadout.enabled.map((id) => TECH_NODES[id].name).join("、") || "未启用机关";
}

function branchButton(branch: Branch): string {
  const icons: IconId[] = branch.previews.map(([icon]) => icon);
  if (branch.key === "A") icons.unshift("obelisk");
  const path = icons.map((id) => `<span>${renderIcon(id, "1.35em")}</span>`).join("");
  const status = branch.key === "A" ? '<span id="tech-branch-state"></span>' : "<span>预览</span>";
  return `<button type="button" class="btn px-card tech-branch" id="tech-branch-${branch.key}" role="tab" aria-controls="tech-detail">` +
    `<span class="tech-branch-name"><b>${branch.key}</b> ${esc(branch.name)}</span>${status}` +
    `<span class="tech-path" aria-hidden="true">${path}</span></button>`;
}

function payoutTable(): string {
  const cells = (tax: boolean) => SHARD_MILESTONES.map(({ wave }) =>
    `<td>${shardReward(wave, tax)}</td>`).join("");
  return '<thead><tr><th scope="col">清场</th>' +
    SHARD_MILESTONES.map(({ wave }) => `<th scope="col">W${wave}</th>`).join("") +
    `</tr></thead><tbody><tr><th scope="row">常规</th>${cells(false)}</tr>` +
    `<tr><th scope="row">命运税 +${difficultyPercent(FATE_TAX_REWARD_BONUS)}</th>${cells(true)}</tr></tbody>`;
}

/** 主菜单的独立模态层。所有配置只通过 GameCore 命令修改，不接触当前冒险的快照。 */
export class TechTreeUI {
  private profile: TechProfile | null = null;
  private recoveryIssue = "";
  private current = 0;

  constructor(
    private readonly core: GameCore,
    private readonly refreshMenu: () => void,
    private readonly showMenu: () => void,
  ) {}

  bind(): void {
    const branches = element("tech-branches");
    branches.innerHTML = BRANCHES.map(branchButton).join("");
    BRANCHES.forEach(({ key }, index) => {
      element("tech-branch-" + key).onclick = () => this.select(index, true);
    });
    branches.onkeydown = (event) => this.navigate(event);
    element("tech-payouts").innerHTML = payoutTable();
    element("tech-node-name").textContent = NODE.name;
    element("tech-effect").innerHTML =
      `<p><span>出现</span>普通波刷出一半敌人后，或首领生命降至一半时。</p>` +
      `<p><span>激活</span>站在圈内累计 <strong>${OBELISK.holdSeconds} 秒</strong>，离圈每秒回退 ${OBELISK.decayPerSecond} 秒。脉冲击退附近敌人并眩晕 <strong>${PULSE.stunSeconds} 秒</strong>，首领免疫。</p>` +
      `<p><span>掉落</span><strong>1 枚成长徽记</strong>，踩到即可拾取，清场自动回收。选择额度 +1，可跨波保留。每次选择还需 1 属性点。</p>` +
      `<p><span>上限</span>每波基础额度和徽记合计最多 ${ATTR_WAVE_GRANT_CAP} 次，超出的徽记改给 ${OVERFLOW_REWARD_XP} 经验和血包。</p>`;
    element("btn-tech-enable").setAttribute("aria-label", "选择" + NODE.name);
    element("btn-tech-unlock").setAttribute("aria-label", `花费 ${NODE.cost} 枚残片解锁${NODE.name}`);
    element("btn-tech-unlock").innerHTML = `${renderIcon("shard", "1.4em")} 解锁 · ${NODE.cost} 残片`;
    element("btn-tech-tree").onclick = () => this.open();
    element("btn-tech-back").onclick = () => this.close();
    element("btn-tech-reload").onclick = () => {
      this.refreshMenu();
      this.render();
      if (this.profile && !this.recoveryIssue) {
        element("tech-feedback").textContent = "已重新读取科技进度。如有未保存的选择，请重新设置。";
        element("btn-tech-pure").focus();
      }
    };
    element("btn-tech-pure").onclick = () => {
      if (this.profile) this.configure({ kind: "pure", pure: !this.profile.pure });
    };
    element("btn-tech-unlock").onclick = () => this.configure({ kind: "unlock", id: OBELISK.node });
    element("btn-tech-enable").onclick = () => {
      if (this.profile) this.configure({
        kind: "enable", id: OBELISK.node, enabled: !this.profile.enabled.includes(OBELISK.node),
      });
    };
  }

  /** 主菜单补发后刷新，以到账后的余额和原断点实际快照为准。 */
  syncMenu(summary: ActiveRunSummary | null, recoveryIssue: string): void {
    this.profile = this.core.readTechProfile();
    this.recoveryIssue = recoveryIssue;
    const profile = this.profile;
    const ready = profile && !profile.unlocked.includes(OBELISK.node) && profile.shards >= NODE.cost;
    const entry = element("btn-tech-tree");
    entry.classList.toggle("is-ready", !!ready);
    element("start-tech-balance").textContent = profile
      ? `${profile.shards} 残片${ready ? " · 可解锁" : profile.pure ? " · 纯净" : ""}`
      : "科技档不可读";
    const saved = element("tech-saved");
    saved.hidden = !summary;
    saved.textContent = summary ? `继续 W${summary.waveN} · ${techLoadoutLabel(summary.tech)}` : "";
  }

  get isOpen(): boolean { return !element("ov-tech-tree").classList.contains("hidden"); }

  private open(): void {
    if (this.core.state !== "start") return;
    this.refreshMenu();
    hide("ov-start");
    show("ov-tech-tree");
    this.select(0);
    this.render();
    element("tech-branches").scrollTop = 0;
    element("tech-panel").scrollTop = 0;
    element("tech-body").scrollTop = 0;
    element("btn-tech-back").focus({ preventScroll: true });
  }

  hide(): void { hide("ov-tech-tree"); }

  close(): void {
    this.hide();
    this.showMenu();
    element("btn-tech-tree").focus();
  }

  dispose(): void {
    element("btn-tech-tree").onclick = null;
    element("tech-branches").onkeydown = null;
    element("ov-tech-tree").querySelectorAll("button").forEach((button) => { button.onclick = null; });
  }

  private navigate(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    let index = this.current;
    switch (event.key) {
      case "ArrowUp": case "ArrowLeft": index--; break;
      case "ArrowDown": case "ArrowRight": index++; break;
      case "Home": index = 0; break;
      case "End": index = BRANCHES.length - 1; break;
      default: return;
    }
    event.preventDefault();
    this.select((index + BRANCHES.length) % BRANCHES.length, true);
  }

  private select(index: number, reveal = false): void {
    this.current = index;
    const branch = BRANCHES[index];
    BRANCHES.forEach(({ key }, i) => {
      const tab = element("tech-branch-" + key);
      tab.setAttribute("aria-selected", String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
    });
    element("tech-detail").setAttribute("aria-labelledby", "tech-branch-" + branch.key);
    const primary = branch.key === "A";
    element("tech-feature").hidden = !primary;
    element("tech-preview-title").textContent = (primary ? "后续分支" : branch.name) + " · 仅供预览";
    element("tech-previews").innerHTML = branch.previews.map(([icon, name, effect], i) =>
      `<li>${renderIcon(icon, "1.45em")}<div><strong>${branch.key}${i + (primary ? 2 : 1)} · ${esc(name)}</strong>` +
      `<p>${esc(effect)}</p></div></li>`).join("");
    element("tech-feedback").textContent = "";
    if (reveal) {
      // 先让选中的分支可见，再把被滚出视野的详情开头带回来。
      const tab = element("tech-branch-" + branch.key);
      tab.focus({ preventScroll: true });
      tab.scrollIntoView({ block: "nearest" });
      if (element("tech-body").scrollTop > 0) {
        element("tech-detail").scrollIntoView({ block: "start" });
      }
    }
  }

  private configure(command: TechCommand): void {
    if (!this.isOpen || !this.profile) return;
    const profile = this.core.configureTech(command);
    this.profile = profile ?? this.core.readTechProfile();
    this.render(!profile);
    if (!profile) {
      element("btn-tech-reload").focus();
      return;
    }
    const feedback = command.kind === "unlock" ? `${NODE.name}已解锁，余额 ${profile.shards} 枚。`
      : command.kind === "pure" ? `纯净模式已${profile.pure ? "开启" : "关闭"}。`
      : `${NODE.name}已${command.enabled ? "选中" : "取消选择"}。`;
    element("tech-feedback").textContent = feedback +
      (command.kind !== "pure" && profile.pure ? "当前为纯净模式，机关暂停。" : "");
    if (command.kind === "unlock") element("btn-tech-enable").focus();
  }

  private render(failed = false): void {
    const p = this.profile;
    const unlocked = !!p?.unlocked.includes(OBELISK.node);
    const selected = !!p?.enabled.includes(OBELISK.node);
    const missing = p ? Math.max(0, NODE.cost - p.shards) : 0;
    const state = !p ? "不可读" : !unlocked ? missing ? "未解锁" : "可解锁"
      : !selected ? "已关闭" : p.pure ? "已暂停" : "已启用";
    element("tech-balance").textContent = p ? String(p.shards) : "不可读";
    element("tech-next").textContent = p ? "新冒险 · " + techLoadoutLabel(p) : "新冒险 · 暂用纯净模式";
    const pure = element("btn-tech-pure") as HTMLButtonElement;
    pure.disabled = !p;
    pure.setAttribute("aria-checked", String(!!p?.pure));
    element("tech-pure-value").textContent = !p ? "未知" : p.pure ? "开" : "关";
    element("tech-branch-state").textContent = state;
    element("tech-node-state").textContent = OBELISK.node + " · " + state;
    element("tech-branch-A").classList.toggle("is-enabled", selected && !p?.pure);
    element("tech-feature").classList.toggle("is-enabled", selected && !p?.pure);
    const enable = element("btn-tech-enable");
    enable.hidden = !unlocked;
    enable.setAttribute("aria-checked", String(selected));
    element("tech-enable-value").textContent = selected ? "已选中" : "未选中";
    const unlock = element("btn-tech-unlock") as HTMLButtonElement;
    unlock.hidden = unlocked || !p;
    unlock.disabled = !p || !!missing || unlocked;
    element("tech-node-note").textContent = !p ? "恢复读取后可管理机关。" : !unlocked
      ? missing ? `还差 ${missing} 枚。清完第 ${SHARD_MILESTONES[0].wave} 波可获首笔残片。`
        : p.pure ? "解锁后自动选中，关闭纯净模式后生效。" : "解锁后自动为新冒险启用。"
      : !selected ? "随时可以重新选中，无需再次消耗残片。"
      : p.pure ? "已保留选择，关闭纯净模式后生效。" : "新冒险中会出现。无需额外按键，可自由绕过。";
    const problem = (!p ? "科技档暂不可读，已保留原数据。可在纯净模式下开始新冒险。"
      : failed ? "选择未保存。请核对余额和存储权限，重新读取后再操作。" : "") + this.recoveryIssue;
    element("tech-issue").hidden = !problem;
    element("tech-problem").textContent = problem;
    element("tech-feedback").textContent = "";
  }
}
