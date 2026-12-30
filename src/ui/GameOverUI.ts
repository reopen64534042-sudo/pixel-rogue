import { pickText } from "../i18n";
import { IS_DEMO } from "../config/edition";
import { isEn, t } from "../i18n";
import { achievementName, damageCauseName, damageSourceName, damageSourceTalent, damageTypeName, difficultyShortLabel, difficultySummary, hitInfoText, professionName, talentName, talentCategory, weaponName } from "../i18n/gameText";
import { renderDemoLinks } from "./demoLinks";
import type { GameCore } from "../game/core/GameCore";
import { hitDetails, hpLossLabel } from "./hitInfo";
import { EDITION_VERSION } from "../game/data/editionChangelog";
import { fmtTime, hitAmountText as hitValue } from "../game/data/constants";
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
import { renderSourceIcon, esc, renderIcon, renderTalentIcon } from "./icons";
import { formatHighestHit, hide, renderDamageLabel, show } from "./uiShared";
import { damageReport, reportValue } from "./damageReport";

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

  onLocaleChanged(): void {
    if (element("ov-over").classList.contains("hidden")) return;
    const top = element("over-details").scrollTop;
    this.open();
    element("over-details").scrollTop = top;
    if (!element("over-unlock").hidden) this.renderUnlock();
  }

  open(): void {
    if (IS_DEMO) {
      const bar = element("over-demo-bar");
      bar.classList.remove("hidden");
      bar.innerHTML = `<b class="demo-badge">DEMO</b> ${t("demo.saveNotice")}`;
      const links = document.createElement("div");
      links.className = "demo-links";
      renderDemoLinks(links);
      bar.append(links);
    }
    this.renderDeathSummary();
    show("ov-over");
    const core = this.core;
    const warnings: string[] = [];
    if (core.runSave.conflicted) {
      warnings.push(pickText("另一窗口已更改存档，本窗口已停止保存。请回主菜单查看最新进度。", "Save changed in another window. Saving stopped. Return to the menu for the latest progress."));
    } else {
      const heldVictory = core.victory && !core.endlessMode && core.runSave.hasHeldVictory;
      if (core.pendingDefeat) {
        if (!IS_DEMO && core.pendingShards) warnings.push(`星渊残片 ${core.pendingShards} 枚尚未到账。`);
        warnings.push(core.lastRunSaveError
          ? pickText("结算凭据未能写入，请先返回主菜单重试，关闭窗口可能丢失。","Save failed. Return to the menu to retry before closing.")
          : (core.victory ? pickText("已暂存通关认证及无尽战绩。", "Clear and Endless result held. ") : pickText("已暂存本局结算。", "Run result held. ")) + pickText("返回主菜单时将重试。", "Will retry on return to menu."));
      } else if (!IS_DEMO && core.pendingShards) {
        warnings.push(`星渊残片 ${core.pendingShards} 枚尚未到账。`);
        if (!core.lastRunRecordError) warnings.push(pickText("返回主菜单时将重试。", "Will retry on return to menu."));
        else if (!heldVictory && !(core.hasSavedCheckpoint && core.victoryRecordPending)) {
          warnings.push("未能保留补发凭据，请检查存储权限。");
        }
      }
      if (core.lastRunRecordError) warnings.push(pickText("战绩未保存：", "Could not save results: ") + core.lastRunRecordError);
      if (heldVictory) {
        warnings.push(core.victoryRecordPending
          ? pickText("通关断点仅在本窗口，关闭或刷新可能丢失。返回主菜单时将重试。", "Clear held in this window only. Return to menu to retry before closing.")
          : pickText("通关已登记。无尽入口仅在本窗口，若要挑战请现在继续。", "Clear saved. Continue now to play Endless in this window."));
      } else if (core.victoryRecordPending && core.hasSavedCheckpoint) {
        warnings.push(pickText("已保留通关断点。返回主菜单时将重试登记，也可选择「继续冒险」重试。", "Clear retained. Return to menu or resume to retry."));
      }
      if ((!core.victory || core.endlessMode) && !core.victoryRecordPending && !core.pendingDefeat && core.lastRunSaveError) {
        warnings.push(pickText("未能清理冒险断点。", "Could not clear checkpoint. ") + (core.lastRunRecordError ? pickText("战绩与断点均有异常，请检查存储权限。", "Check storage permissions.") : pickText("本局已结算。", "Run complete.")));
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
    this.renderUnlock();
    this.unlockTimer = window.setTimeout(() => this.clearUnlocks(), 2700);
  }

  private renderUnlock(): void {
    const goals = this.core.runUnlocks;
    // 多项一起获得时优先展示挑战或武器成就，完整列表在生涯中查看。
    const goal = goals[goals.length - 1];
    const box = element("over-unlock");
    const count = goals.length > 1 ? pickText(` 等 ${goals.length} 项`, ` +${goals.length - 1}`) : "";
    box.hidden = false;
    box.innerHTML = renderIcon(achievementIcon(goal), "1.35em") +
      `<small>${pickText("获得成就", "Achievement Unlocked")}</small><b>${esc(achievementName(goal))}${count}</b>`;

  }

  /** v147：把局末快照渲染成死亡总结；不读取已重置的运行数组。 */
  private renderDeathSummary(): void {
    const core = this.core;
    const summary = core.runSummary;
    if (!summary) {
      element("over-stats").textContent =
        isEn() ? `${fmtTime(core.time)} · Kills ${core.kills} · Lv.${core.player.lvl}` : `存活时间 ${fmtTime(core.time)} ｜ 击杀 ${core.kills} ｜ 等级 ${core.player.lvl}`;
      return;
    }
    const report = damageReport(summary.damageBySource, summary.effectiveDamageBySource, summary.totalDamage);
    const num = (value: number) => value > 0 && value < 1 ? "＜1" : Math.round(value).toLocaleString();
    const profLabel = professionName(core.prof ?? "shooter") + " · " + weaponName(
      core.prof === "warrior" ? core.warriorStyle ?? "katana" : core.prof === "mage"
        ? core.mageWeapon ?? "arcane" : core.shooterWeapon ?? "charged");
    const isVictoryScreen = summary.victory === true && summary.endless !== true;
    const isEndlessDeath = summary.victory === true && summary.endless === true;
    const tierCfg = difficultyTierConfig(
      normalizeDifficultyTier(summary.difficulty ?? core.difficultyTier),
    );
    const fateTax = !IS_DEMO && (summary.fateTax ?? core.fateTax);
    const summaryEl = element("over-summary");
    summaryEl.classList.toggle("is-victory", isVictoryScreen);
    summaryEl.classList.toggle("is-endless-clear", isEndlessDeath);
    const canContinue = isVictoryScreen && !core.runSave.conflicted;
    element("btn-endless").classList.toggle("hidden", !canContinue);
    (element("btn-retry") as HTMLButtonElement).disabled = !core.canRetry;
    const homeLabel = !canContinue ? pickText("返回主界面", "Main Menu")
      : core.victoryRecordPending && core.runSave.hasHeldVictory ? pickText("返回并重试保存", "Retry Save & Return")
      : core.victoryRecordPending ? (core.hasSavedCheckpoint ? pickText("保留断点并返回", "Keep Save & Return") : pickText("返回主菜单", "Main Menu"))
      : pickText("结算并返回主菜单", "Finish & Return");
    element("btn-over-home").innerHTML = `${renderIcon("reply", "1em")} ${homeLabel}`;
    element("over-actions").classList.toggle("has-endless", canContinue);
    element("over-title").innerHTML = isVictoryScreen
      ? `${renderIcon("crown", "1.05em")} ${pickText("标准通关！", "Run Cleared!")}`
      : isEndlessDeath
        ? `${renderIcon("skull", "1.05em")} ${pickText("无尽止步", "Endless Over")}`
        : `${renderIcon("skull", "1.05em")} ${pickText("本局结束", "Run Over")}`;
    element("over-cause-title").innerHTML = isVictoryScreen
      ? `${renderIcon("crown", "1em")} ${core.victoryRecordPending ? pickText("通关结果", "Result") : pickText("通关认证", "Clear Confirmed")}`
      : `${renderIcon("warning", "1em")} ${pickText("死亡原因", "Cause of Death")}`;

    const badges: string[] = [
      `<span class="over-badge is-tier">${renderIcon("shield", "1em")} ${esc(difficultyShortLabel(tierCfg))}</span>`,
    ];
    if (fateTax) {
      badges.push(
        `<span class="over-badge is-tax">${renderIcon("diamond", "1em")} 命运税挑战</span>`,
      );
    }
    if (!IS_DEMO && core.earnedShards > 0) {
      badges.push(
        `<span class="over-badge is-gold">${renderIcon("shard", "1em")} 本局累计领取 ${core.earnedShards} 枚残片 · 余额见星渊科技树</span>`,
      );
    }
    if (isVictoryScreen || isEndlessDeath) {
      badges.push(
        `<span class="over-badge is-gold">${renderIcon("crown", "1em")} W${STANDARD_VICTORY_WAVE} ${core.runSave.conflicted ? pickText("已通关", "Cleared") : core.victoryRecordPending ? pickText("认证待登记", "Clear Pending") : pickText("通关认证", "Clear Confirmed")}</span>`,
      );
    }

    element("over-meta").textContent = isEn() ? `${isVictoryScreen ? "Cleared " : isEndlessDeath ? "W30 cleared · Endless " : ""}W${summary.wave} · ${fmtTime(summary.time)} · Lv.${summary.level}` : isVictoryScreen
      ? `第 ${summary.wave} 波通关 · ${fmtTime(summary.time)} · Lv.${summary.level}`
      : isEndlessDeath
        ? `已通关 W${STANDARD_VICTORY_WAVE} · 无尽第 ${summary.wave} 波 · ${fmtTime(summary.time)} · Lv.${summary.level}`
        : `第 ${summary.wave} 波 · ${fmtTime(summary.time)} · Lv.${summary.level}`;
    element("over-weapon").textContent = `${profLabel} · ${EDITION_VERSION}`;
    element("over-badges").innerHTML = badges.join("");

    const cause = summary.death;
    if (isVictoryScreen) {
      element("over-cause").innerHTML =
        (isEn() ? `<div class="over-cause-main">Final boss defeated! All ${STANDARD_VICTORY_WAVE} waves cleared.</div>` : `<div class="over-cause-main">已击败终极首领，完成 ${STANDARD_VICTORY_WAVE} 波标准试炼！</div>`) +
        `<div class="over-cause-detail">${pickText("难度阶层：", "Difficulty: ")}<b>${esc(difficultyShortLabel(tierCfg))}</b>（${esc(difficultySummary(tierCfg))}）` +
        (fateTax
          ? `<br>已完成 <b>命运税挑战</b>。`
          : "") +
        (core.lastRunSaveError && !core.hasSavedCheckpoint && !core.runSave.hasHeldVictory && !core.runSave.conflicted
          ? pickText("<br>通关断点保存失败，请在离开前选择是否继续无尽。", "<br>Checkpoint failed. Choose whether to play Endless before leaving.") : "") +
        (canContinue && core.victoryRecordPending ? pickText("<br>可继续挑战无尽。战绩登记成功前，无尽进度暂不保存。", "<br>Endless progress cannot be saved until the clear is registered.") : "") +
        (canContinue && !core.victoryRecordPending ? isEn() ? "<br>Continue into Endless (W31+). Your Wave 30 clear is kept even if you die." : `<br>可继续挑战无尽模式（W${STANDARD_VICTORY_WAVE + 1}+），后续阵亡仍保留本次 W${STANDARD_VICTORY_WAVE} 通关认证。` : "") +
        "</div>";
    } else if (cause) {
      const fatal = hitInfoText(cause);
      const typeLabel = esc(damageTypeName(cause.type));
      const formLabel =
        cause.form === "melee" ? pickText("近战", "Melee") : cause.form === "ranged" ? pickText("远程", "Ranged") : cause.form === "spell" ? pickText("法术", "Spell") : pickText("其他", "Other");
      element("over-cause").innerHTML =
        `<div class="over-cause-main">${pickText("致命一击", "Fatal Hit")} · ${esc(fatal.label)}</div>` +
        `<div class="over-cause-detail">${typeLabel} · ${formLabel} · ${pickText("击前生命", "HP Before Hit")} ${hitValue(cause.hpBefore)}` +
        `<br>${cause.outcome ? pickText("伤害", "Damage") : pickText("旧版伤害", "Legacy Damage")} ${hitValue(cause.amount)}` +
        (cause.outcome ? ` · ${pickText("实际损血", "HP Lost")} <b>${hitValue(cause.outcome.hpLoss)}</b>` : "") +
        (cause.outcome?.overkill ? ` · ${pickText("溢出", "Overkill")} ${hitValue(cause.outcome.overkill)}` : "") +
        (fatal.hint ? `<br>${esc(fatal.hint)}` : "") +
        (isEndlessDeath && !core.victoryRecordPending && !core.runSave.conflicted
          ? isEn() ? "<br>Wave 30 clear retained." : `<br>本次已保留 <b>W${STANDARD_VICTORY_WAVE} 标准通关</b> 认证`
          : "") +
        `</div>`;
    } else {
      element("over-cause").innerHTML =
        `<div class="over-cause-main">${pickText("未记录到最后一击", "No fatal hit recorded")}</div>`;
    }
    const recent = summary.recentHits.slice(-3).reverse();
    element("over-recent").innerHTML = recent.length
      ? `<div class="over-subtitle">${pickText("最近受击", "Recent Hits")}</div>${recent
          .map((hit) => {
            const outcome = hit.outcome;
            const saved = outcome?.preventedBy === "mirror" ? " · 明镜留 1" :
              outcome?.preventedBy === "unyielding" ? ` · 不屈重设至 ${hitValue(outcome.hpAfter)}` : "";
            const loss = outcome ? `${pickText("损血 ", "HP lost ")}${hitValue(outcome.hpLoss)}` : hitDetails(hit);
            return `<div class="over-hit" title="${esc(hitDetails(hit))}"><span>${hit.wave ? "W" + hit.wave + " · " : ""}${fmtTime(hit.t)}</span><span>${loss}${saved}</span><span>${esc(hitInfoText(hit).label)}</span></div>`;
          })
          .join("")}`
      : "";

    const loss = summary.hpLoss;
    const takenTotal = loss?.total ?? summary.damageTaken;
    const metrics: [Parameters<typeof renderIcon>[0], string, string][] = [
      ["skull", pickText("击杀", "Kills"), num(summary.kills)],
      ["sword", report.label, reportValue(report.total)],
      ["heart", hpLossLabel(loss), hitValue(takenTotal)],
      ["crown", pickText("精英 / 首领", "Elites / Bosses"), `${summary.eliteKills} / ${summary.bossKills}`],
      ["diamond", pickText("属性选择", "Stat Picks"), `${summary.attributePicks.length} ${pickText("次", "picks")}`],
    ];
    element("over-stats").innerHTML = metrics
      .map(
        ([icon, label, value]) =>
          `<div class="over-metric"><span class="over-metric-k">${renderIcon(icon, "1em")} ${esc(label)}</span><b>${esc(value)}</b></div>`,
      )
      .join("");
    const taken = Object.entries(loss?.byCause ?? summary.damageTakenByCause)
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1]);
    const takenMax = taken[0]?.[1] ?? 1;
    const earlier = loss && loss.fromWave > 1
      ? `<div class="over-subtitle">整局承伤（旧）${hitValue(summary.damageTaken)}，此前未记录实际损血。</div>` : "";
    element("over-damage-taken").innerHTML = earlier + (taken.length
      ? `<div class="over-subtitle">${hpLossLabel(loss)}${pickText("构成", " Breakdown")}</div>${taken
          .map(
            ([cause, value]) =>
              `<div class="over-dmg-row"><div class="over-dmg-head"><span>${esc(damageCauseName(cause))}</span><span>${hitValue(value)} <i>${((value / takenTotal) * 100).toFixed(0)}%</i></span></div>` +
              `<div class="over-dmg-track over-dmg-track-taken"><i style="width:${Math.max(2, Math.round((value / takenMax) * 100))}%"></i></div></div>`,
          )
          .join("")}`
      : "");
    element("over-highlights").innerHTML = summary.highestHit.amount > 0 ?
      `<div class="over-subtitle">${pickText("本局亮点", "Highlights")}</div>` +
      `<div class="over-hit"><span title="${pickText('不计难度带来的敌人减伤、首领易伤和为反应保留的生命', 'Excludes tier mitigation, boss vulnerability and HP reserved for reactions')}">${pickText("最高一击（最终修正前）", "Biggest Hit")}</span><span>${formatHighestHit(summary.highestHit.amount)}</span><span>${localizedDamageLabel(summary.highestHit.source)}</span></div>` : "";


    const damageRows = report.rows.map((entry) => {
      const detail = [entry.detail, isEn() ? damageSourceTalent(entry.key) : SOURCE_TALENT[entry.key]].filter(Boolean).join(" · ");
      return `<div class="over-dmg-row"><div class="over-dmg-head"><span>${localizedDamageLabel(entry.key)}</span><span>${reportValue(entry.value)} <i>${entry.percent}</i></span></div>` +
        `<div class="over-dmg-track"><i style="width:${entry.ratio}%"></i></div>` +
        (detail ? `<small>${esc(detail)}</small>` : "") + "</div>";
    }).join("");
    element("over-damage").innerHTML =
      `<div class="over-dmg-row">${report.label} ${reportValue(report.total)}<small>${report.detail}</small></div>` +
      (damageRows || `<div class="over-empty">${pickText("本局没有造成伤害", "No damage dealt")}</div>`);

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
            return `<span class="over-talent t${tier}">${renderTalentIcon(u.ico, "1.05em")} ${esc(talentName(u.n))}${esc(suffix)}</span>`;
          })
          .join("")
      : `<div class="over-empty">${pickText("本局没有获得天赋", "No talents acquired")}</div>`;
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
        ? ` → ${esc(next.map((card) => talentName(card.n)).join(" / "))}`
        : ` ${renderIcon("check", "1em")}`;
      chainItems.push(`${esc(talentCategory(chain.name))} ${progress}/${chain.max}${suffix}`);
    }
    element("over-chains").innerHTML = chainItems.length
      ? `<div class="over-subtitle">${pickText("链进度", "Chain Progress")}</div><div class="over-chain-list">${chainItems.join(" · ")}</div>`
      : "";
  }
}

function localizedDamageLabel(key: string) {
  return isEn() ? `${renderSourceIcon(key, "1.1em")} ${esc(damageSourceName(key))}` : renderDamageLabel(key);
}
