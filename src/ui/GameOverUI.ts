import type { GameCore } from "../game/core/GameCore";
import type { DamageCause, DamageTakenEvent } from "../game/core/types";
import { ENEMY_ENTRIES, enemyId } from "../game/codex/codexData";
import {
  BOSS_ATTACK_PROFILES as BA,
  ENEMY_ATTACK_PROFILES as EA,
  HOSTILE_ATTACK_PROFILES as HA,
} from "../game/data/attackProfiles";
import { BOSS_ATTACKS } from "../game/data/boss";
import { enemyCodexKey } from "../game/data/enemies";
import { CURRENT_VERSION } from "../game/data/changelog";
import { fmtTime } from "../game/data/constants";
import { DAMAGE_TYPES } from "../game/data/damageTypes";
import {
  STANDARD_VICTORY_WAVE,
  difficultyTierConfig,
  normalizeDifficultyTier,
} from "../game/data/difficulty";
import {
  UPGRADES,
  chainDisplayLayer,
  displayTalentTier,
  talentChain,
  talentMatchesBuild,
} from "../game/data/talents";
import { element } from "./dom";
import { achievementIcon } from "./career/achievementArt";
import { esc, renderIcon, renderTalentIcon } from "./icons";
import { DMG_NAMES, hide, renderDamageLabel, show } from "./uiShared";

/** 伤害来源 → 主要解锁它的卡；只用于死亡总结的说明，不反推精确伤害归因。 */
const SOURCE_TALENT: Record<string, string> = {
  melee: "平A / 近战增幅",
  iai: "居合",
  blades: "千刃",
  shadow: "留影斩",
  shadowReturn: "原路回斩",
  shadowCross: "普攻追斩",
  shadowRush: "分身突斩",
  shadowSever: "斩影",
  shadowWeave: "影织",
  shadowSwap: "换影",
  qi: "剑气",
  fissure: "裂地",
  tri: "三段斩",
  orbit: "护刃 / 刃轮",
  reflect: "刃返",
  shock: "碎盾反震",
  thorns: "荆棘重铠",
  laser: "激光武器",
  missileMain: "导弹核心",
  missileSwarm: "蜂群",
  missileArc: "电弧 / 共振",
  missileBurn: "导弹余烬",
  bullet: "普通弹、强化弹及其轨迹",
  chain: "雷霆连锁",
  meteor: "星陨",
  cast: "法阵",
  element: "元素印记",
  reaction: "元素反应",
  domain: "领域、黑洞与连斩",
  burn: "灼烧",
  explode: "爆炸",
};

const CAUSE_LABELS: Record<DamageCause, string> = {
  contact: "接触",
  projectile: "弹幕 / 射线",
  explosion: "招式 / 爆炸",
  dot: "持续伤害",
  unknown: "其他",
};

/** 招式由实际命中事件决定。旧事件只有分类时不猜怪物或技能。 */
const HIT_INFO = new Map<string, readonly [string, string]>([
  [HA.contact.skillId, ["接触", "留出退路，避免被挤到场地边缘。"]],
  [HA.projectile.skillId, ["弹幕", "横向移动，绕开迎面飞来的弹丸。"]],
  [HA.chargeContact.skillId, ["冲锋", "横移离开冲锋线，趁角兽停下时反击。"]],
  [HA.bomber.skillId, ["自爆", "火囊虫停下蓄力时，立即退出爆炸圈。"]],
  [HA.eliteNova.skillId, ["冰霜新星", "离开冰蓝预警圈，或在新星爆发时冲刺。"]],
  [HA.groundFire.skillId, ["燃烧地面", "火地会持续灼烧，绕开残留的火圈。"]],
  [HA.groundFrost.skillId, ["冰霜地面", "尽快走出冰面，避免在减速区停留。"]],
  [HA.groundLightning.skillId, ["带电地面", "离开带电区域。"]],
  [EA.lob.skillId, ["火焰炮击", "绕开落点，爆炸后那里还会留下火地。"]],
  [EA.thrust.skillId, ["突进", "侧移避开突进，趁正面护盾关闭时反击。"]],
  [EA.tether.skillId, ["持续放电", "横移出线，直接攻击水母也能打断放电。"]],
  [EA.stomp.skillId, ["践踏", "岩石巨兽蓄力时退出它脚下的预警圈，等践踏结束再靠近。"]],
  [EA.gaze.skillId, ["凝视射线", "眼魔锁定方向后，横向离开射线。"]],
  [EA.collapse.skillId, ["重力塌缩", "离开锁定的落点，避免被命中后减速。"]],
  [EA.sonic.skillId, ["音爆环", "战鼓祭司蓄力时拉开距离。"]],
  [BA.stomp.skillId, [BOSS_ATTACKS.stomp.name, "远离巨兽脚下的践踏范围。"]],
  [BA.charge.skillId, [BOSS_ATTACKS.charge.name, "向侧面避开冲撞，巨兽停下时会短暂易伤。"]],
  [BA.breath.skillId, [BOSS_ATTACKS.breath.name, "横移出扇形，等最后一次吐息结束再靠近。"]],
  [BA.nova.skillId, [BOSS_ATTACKS.nova.name, "贴近巨兽躲进内圈，等第二道霜环过去。"]],
  [BA.spikes.skillId, [BOSS_ATTACKS.spikes.name, "横移躲开连续冰刺，避开留下的冰面。"]],
  [BA.marks.skillId, [BOSS_ATTACKS.marks.name, "保持移动，连续躲开三轮落雷。"]],
  [BA.chain.skillId, [BOSS_ATTACKS.chain.name, "横移出主线，同时远离线上随从。"]],
]);

function hitInfo(event: DamageTakenEvent) {
  const id = event.sourceType && enemyId(enemyCodexKey(event.sourceType, !!event.sourceElite));
  const enemy = id && ENEMY_ENTRIES.find((entry) => entry.id === id)?.name;
  const relay = event.skillId === BA.chain.skillId && event.viaSummon;
  const info = event.skillId ? HIT_INFO.get(event.skillId) : undefined;
  const name = relay ? "贯雷跳电" : info?.[0] ?? CAUSE_LABELS[event.cause];
  return {
    label: enemy ? `${enemy} · ${name}` : name,
    hint: relay ? "锁链击中随从后会跳电，避开主线也要远离导电的随从。" : info?.[1],
  };
}

/** 保留低血量与小额持续伤害，避免显示为 0 生命时又受到 0 伤害。 */
function hitValue(n: number) {
  return n > 0 && n < 0.01 ? "＜0.01" : String(Number(n.toFixed(2)));
}

export class GameOverUI {
  private shownUnlocks?: GameCore["runUnlocks"];
  private unlockTimer?: number;

  constructor(
    private readonly core: GameCore,
    private readonly onHome: () => void,
  ) {}

  bind(): void {
    element("btn-endless").onclick = () => {
      this.core.continueEndless();
    };
    // 重开保留当前职业与难度/命运税契约选择
    element("btn-retry").onclick = () =>
      this.core.startGame(
        this.core.prof,
        this.core.warriorStyle,
        this.core.shooterWeapon,
        this.core.mageWeapon,
        this.core.difficultyTier,
        this.core.fateTax,
      );
    element("btn-over-home").onclick = () => this.onHome();
  }

  open(): void {
    this.renderDeathSummary();
    show("ov-over");
    const core = this.core;
    const warnings: string[] = [];
    if (core.runSave.conflicted) {
      warnings.push("另一窗口已更改存档，本窗口已停止保存。请回主菜单查看最新进度。");
    } else {
      const heldVictory = core.victory && !core.endlessMode && core.runSave.hasHeldVictory;
      if (core.pendingDefeat) {
        if (core.pendingShards) warnings.push(`星渊残片 ${core.pendingShards} 枚尚未到账。`);
        warnings.push(core.lastRunSaveError
          ? "结算凭据未能写入，请先返回主菜单重试，关闭窗口可能丢失。"
          : (core.victory ? "已暂存通关认证及无尽战绩。" : "已暂存本局结算。") + "返回主菜单时将重试。");
      } else if (core.pendingShards) {
        warnings.push(`星渊残片 ${core.pendingShards} 枚尚未到账。`);
        if (!core.lastRunRecordError) warnings.push("返回主菜单时将重试。");
        else if (!heldVictory && !(core.hasSavedCheckpoint && core.victoryRecordPending)) {
          warnings.push("未能保留补发凭据，请检查存储权限。");
        }
      }
      if (core.lastRunRecordError) warnings.push("战绩未保存：" + core.lastRunRecordError);
      if (heldVictory) {
        warnings.push(core.victoryRecordPending
          ? "通关断点仅在本窗口，关闭或刷新可能丢失。返回主菜单时将重试。"
          : "通关已登记。无尽入口仅在本窗口，若要挑战请现在继续。");
      } else if (core.victoryRecordPending && core.hasSavedCheckpoint) {
        warnings.push("已保留通关断点。返回主菜单时将重试登记，也可选择「继续冒险」重试。");
      }
      if ((!core.victory || core.endlessMode) && !core.victoryRecordPending && !core.pendingDefeat && core.lastRunSaveError) {
        warnings.push("未能清理冒险断点。" + (core.lastRunRecordError ? "战绩与断点均有异常，请检查存储权限。" : "本局已结算。"));
      }
    }
    const warning = element("over-warning");
    warning.textContent = warnings.join(" ");
    warning.hidden = warnings.length === 0;
    this.showUnlocks();
    // 胜利与无尽止步复用同一面板，不沿用上次查看天赋时的滚动位置。
    element("over-details").scrollTop = 0;
  }

  hide(): void {
    this.clearUnlocks();
    hide("ov-over");
  }

  private clearUnlocks(): void {
    window.clearTimeout(this.unlockTimer);
    this.unlockTimer = undefined;
    const box = element("over-unlock");
    box.hidden = true;
    box.replaceChildren();
  }

  private showUnlocks(): void {
    const goals = this.core.runUnlocks;
    if (this.shownUnlocks === goals) return;
    this.shownUnlocks = goals;
    this.clearUnlocks();
    if (!goals.length) return;
    // 多项一起获得时优先展示挑战或武器成就，完整列表在生涯中查看。
    const goal = goals[goals.length - 1];
    const box = element("over-unlock");
    const count = goals.length > 1 ? ` 等 ${goals.length} 项` : "";
    box.hidden = false;
    box.innerHTML = renderIcon(achievementIcon(goal), "2.25em") +
      `<span><small>获得成就</small><b>${esc(goal.name)}${count}</b></span>`;
    this.unlockTimer = window.setTimeout(() => this.clearUnlocks(), 2700);
  }

  /** v147：把局末快照渲染成死亡总结；不读取已重置的运行数组。 */
  private renderDeathSummary(): void {
    const core = this.core;
    const summary = core.runSummary;
    if (!summary) {
      element("over-stats").textContent =
        `存活时间 ${fmtTime(core.time)} ｜ 击杀 ${core.kills} ｜ 等级 ${core.player.lvl}`;
      return;
    }
    const pct = (value: number) =>
      summary.totalDamage > 0
        ? ((value / summary.totalDamage) * 100).toFixed(0) + "%"
        : "0%";
    const num = (value: number) => value > 0 && value < 1 ? "＜1" : Math.round(value).toLocaleString();
    const profLabel =
      core.prof === "warrior"
        ? core.warriorStyle === "greatsword"
          ? "战士 · 大剑"
          : "战士 · 太刀"
        : core.prof === "mage"
          ? core.mageWeapon === "domain"
            ? "法师 · 坍缩领域"
            : "法师 · 元素使"
          : core.shooterWeapon === "laser"
            ? "射手 · 激光"
            : core.shooterWeapon === "missile"
              ? "射手 · 导弹"
              : "射手 · 强化弹";
    const isVictoryScreen = summary.victory === true && summary.endless !== true;
    const isEndlessDeath = summary.victory === true && summary.endless === true;
    const tierCfg = difficultyTierConfig(
      normalizeDifficultyTier(summary.difficulty ?? core.difficultyTier),
    );
    const fateTax = summary.fateTax ?? core.fateTax;
    const summaryEl = element("over-summary");
    summaryEl.classList.toggle("is-victory", isVictoryScreen);
    summaryEl.classList.toggle("is-endless-clear", isEndlessDeath);
    const canContinue = isVictoryScreen && !core.runSave.conflicted;
    element("btn-endless").classList.toggle("hidden", !canContinue);
    (element("btn-retry") as HTMLButtonElement).disabled = !core.canRetry;
    const homeLabel = !canContinue ? "返回主界面"
      : core.victoryRecordPending && core.runSave.hasHeldVictory ? "返回并重试保存"
      : core.victoryRecordPending ? (core.hasSavedCheckpoint ? "保留断点并返回" : "返回主菜单")
      : "结算并返回主菜单";
    element("btn-over-home").innerHTML = `${renderIcon("reply", "1em")} ${homeLabel}`;
    element("over-actions").classList.toggle("has-endless", canContinue);
    element("over-title").innerHTML = isVictoryScreen
      ? `${renderIcon("crown", "1.05em")} 标准通关！`
      : isEndlessDeath
        ? `${renderIcon("skull", "1.05em")} 无尽止步`
        : `${renderIcon("skull", "1.05em")} 本局结束`;
    element("over-cause-title").innerHTML = isVictoryScreen
      ? `${renderIcon("crown", "1em")} ${core.victoryRecordPending ? "通关结果" : "通关认证"}`
      : `${renderIcon("warning", "1em")} 死亡原因`;

    const badges: string[] = [
      `<span class="over-badge is-tier">${renderIcon("shield", "1em")} ${esc(tierCfg.shortLabel)}</span>`,
    ];
    if (fateTax) {
      badges.push(
        `<span class="over-badge is-tax">${renderIcon("diamond", "1em")} 命运税挑战</span>`,
      );
    }
    if (core.earnedShards > 0) {
      badges.push(
        `<span class="over-badge is-gold">${renderIcon("shard", "1em")} 本局累计领取 ${core.earnedShards} 枚残片 · 余额见星渊科技树</span>`,
      );
    }
    if (isVictoryScreen || isEndlessDeath) {
      badges.push(
        `<span class="over-badge is-gold">${renderIcon("crown", "1em")} W${STANDARD_VICTORY_WAVE} ${core.runSave.conflicted ? "已通关" : core.victoryRecordPending ? "认证待登记" : "通关认证"}</span>`,
      );
    }

    element("over-meta").textContent = isVictoryScreen
      ? `第 ${summary.wave} 波通关 · ${fmtTime(summary.time)} · Lv.${summary.level}`
      : isEndlessDeath
        ? `已通关 W${STANDARD_VICTORY_WAVE} · 无尽第 ${summary.wave} 波 · ${fmtTime(summary.time)} · Lv.${summary.level}`
        : `第 ${summary.wave} 波 · ${fmtTime(summary.time)} · Lv.${summary.level}`;
    element("over-class").innerHTML =
      `<div>${esc(`${profLabel} · ${CURRENT_VERSION}`)}</div>` +
      `<div class="over-badges">${badges.join("")}</div>`;

    const cause = summary.death;
    if (isVictoryScreen) {
      element("over-cause").innerHTML =
        `<div class="over-cause-main">已击败终极首领，完成 ${STANDARD_VICTORY_WAVE} 波标准试炼！</div>` +
        `<div class="over-cause-detail">难度阶层：<b>${esc(tierCfg.shortLabel)}</b>（${esc(tierCfg.summary)}）` +
        (fateTax
          ? `<br>已完成 <b>命运税挑战</b>。`
          : "") +
        (core.lastRunSaveError && !core.hasSavedCheckpoint && !core.runSave.hasHeldVictory && !core.runSave.conflicted
          ? "<br>通关断点保存失败，请在离开前选择是否继续无尽。" : "") +
        (canContinue && core.victoryRecordPending ? "<br>可继续挑战无尽。战绩登记成功前，无尽进度暂不保存。" : "") +
        (canContinue && !core.victoryRecordPending ? `<br>可继续挑战无尽模式（W${STANDARD_VICTORY_WAVE + 1}+），后续阵亡仍保留本次 W${STANDARD_VICTORY_WAVE} 通关认证。` : "") +
        "</div>";
    } else if (cause) {
      const overkill = Math.max(0, cause.amount - cause.hpBefore);
      const fatal = hitInfo(cause);
      const typeLabel = esc(DAMAGE_TYPES[cause.type]?.label ?? "未知");
      const formLabel =
        cause.form === "melee" ? "近战" : cause.form === "ranged" ? "远程" : "其他";
      element("over-cause").innerHTML =
        `<div class="over-cause-main">致命一击 · ${esc(fatal.label)}</div>` +
        `<div class="over-cause-detail">受到 <b>${hitValue(cause.amount)}</b> 伤害 · ${typeLabel} · ${formLabel}` +
        (overkill > 0.005 ? ` · 溢出 ${hitValue(overkill)}` : "") +
        `<br>当时生命 ${hitValue(cause.hpBefore)}` +
        (fatal.hint ? `<br>${esc(fatal.hint)}` : "") +
        (isEndlessDeath && !core.victoryRecordPending && !core.runSave.conflicted
          ? `<br>本次已保留 <b>W${STANDARD_VICTORY_WAVE} 标准通关</b> 认证`
          : "") +
        `</div>`;
    } else {
      element("over-cause").innerHTML =
        '<div class="over-cause-main">未记录到最后一击</div>';
    }
    const recent = summary.recentHits.slice(-3).reverse();
    element("over-recent").innerHTML = recent.length
      ? `<div class="over-subtitle">最近受击</div>${recent
          .map(
            (hit) =>
              `<div class="over-hit"><span>${hit.wave ? "W" + hit.wave + " · " : ""}${fmtTime(hit.t)}</span><span>${hitValue(hit.amount)} 伤害</span><span>${esc(hitInfo(hit).label)}</span></div>`,
          )
          .join("")}`
      : "";

    const metrics: [Parameters<typeof renderIcon>[0], string, string][] = [
      ["skull", "击杀", num(summary.kills)],
      ["sword", "总伤害（含溢出）", num(summary.totalDamage)],
      ["heart", "承受伤害", num(summary.damageTaken)],
      ["crown", "精英 / 首领", `${summary.eliteKills} / ${summary.bossKills}`],
      ["diamond", "属性选择", `${summary.attributePicks.length} 次`],
    ];
    element("over-stats").innerHTML = metrics
      .map(
        ([icon, label, value]) =>
          `<div class="over-metric"><span class="over-metric-k">${renderIcon(icon, "1em")} ${esc(label)}</span><b>${esc(value)}</b></div>`,
      )
      .join("");
    const taken = Object.entries(summary.damageTakenByCause)
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1]);
    const takenMax = taken[0]?.[1] ?? 1;
    element("over-damage-taken").innerHTML = taken.length
      ? `<div class="over-subtitle">承伤构成</div>${taken
          .map(
            ([cause, value]) =>
              `<div class="over-dmg-row"><div class="over-dmg-head"><span>${esc(CAUSE_LABELS[cause as DamageCause] ?? cause)}</span><span>${num(value)} <i>${((value / summary.damageTaken) * 100).toFixed(0)}%</i></span></div>` +
              `<div class="over-dmg-track over-dmg-track-taken"><i style="width:${Math.max(2, Math.round((value / takenMax) * 100))}%"></i></div></div>`,
          )
          .join("")}`
      : "";
    element("over-highlights").innerHTML = summary.highestHit.amount > 0 ?
      `<div class="over-subtitle">本局亮点</div>` +
      `<div class="over-hit"><span title="不计难度带来的敌人减伤、首领易伤和为反应保留的生命">最高一击（最终修正前）</span><span>${num(summary.highestHit.amount)}</span><span>${renderDamageLabel(summary.highestHit.source)}</span></div>` : "";


    const dmgEntries = Object.keys(DMG_NAMES)
      .map((key) => ({
        key,
        value: summary.damageBySource[key as keyof typeof summary.damageBySource] ?? 0,
      }))
      .filter((entry) => entry.value > 0)
      .sort((a, b) => b.value - a.value);
    const maxDamage = dmgEntries[0]?.value ?? 1;
    element("over-damage").innerHTML = dmgEntries.length
      ? dmgEntries
          .map(
            (entry) =>
              `<div class="over-dmg-row"><div class="over-dmg-head"><span>${renderDamageLabel(entry.key)}</span><span>${num(entry.value)} <i>${pct(entry.value)}</i></span></div>` +
              `<div class="over-dmg-track"><i style="width:${Math.max(2, Math.round((entry.value / maxDamage) * 100))}%"></i></div>` +
              `<small>${esc(SOURCE_TALENT[entry.key] ?? "")}</small></div>`,
          )
          .join("")
      : '<div class="over-empty">本局没有造成伤害</div>';

    const owned: { u: (typeof UPGRADES)[number]; lv: number }[] = [];
    for (const [name, lv] of Object.entries(summary.upCounts)) {
      if (lv <= 0) continue;
      const u = UPGRADES.find((item) => item.n === name);
      if (u) owned.push({ u, lv });
    }
    owned.sort((a, b) => (a.u.layer ?? 9) - (b.u.layer ?? 9));
    element("over-talents").innerHTML = owned.length
      ? owned
          .map(({ u, lv }) => {
            const tier = displayTalentTier(u, UPGRADES);
            const chain = chainDisplayLayer(u, UPGRADES);
            const suffix = u.max > 1 ? ` Lv.${lv}` : chain ? ` L${chain}` : "";
            return `<span class="over-talent t${tier}">${renderTalentIcon(u.ico, "1.05em")} ${esc(u.n)}${esc(suffix)}</span>`;
          })
          .join("")
      : '<div class="over-empty">本局没有获得天赋</div>';
    const chainItems: string[] = [];
    for (const u of UPGRADES) {
      if (u.layer !== 2 || !talentMatchesBuild(u, core)) continue;
      const chain = talentChain(u, UPGRADES);
      if (!chain) continue;
      let progress = 0;
      for (const step of chain.steps) {
        if (!step.some((card) => (summary.upCounts[card.n] ?? 0) > 0)) break;
        progress++;
      }
      if (!progress) continue;
      const next = chain.steps[progress];
      const suffix = next
        ? ` → ${esc(next.map((card) => card.n).join(" / "))}`
        : ` ${renderIcon("check", "1em")}`;
      chainItems.push(`${esc(chain.name)} ${progress}/${chain.max}${suffix}`);
    }
    element("over-chains").innerHTML = chainItems.length
      ? `<div class="over-subtitle">链进度</div><div class="over-chain-list">${chainItems.join(" · ")}</div>`
      : "";
  }
}
