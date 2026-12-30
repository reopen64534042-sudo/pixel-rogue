import type { GameCore } from "../GameCore";
import { showReward } from "../ProgressNotices";
import { drawAttributeOffers, resolveOffer } from "./AttributeOffers";

/** 正式休整和开发面板均发完整次数，旧版单边余额只在接续结清时处理。 */
export function grantAttrPicks(this: GameCore, count: number): number {
  if (!Number.isSafeInteger(count) || count <= 0) return 0;
  this.attrPicks += count;
  this.attributePoints += count;
  this.attrGrantedThisWave += count;
  return count;
}

function display(core: GameCore, refresh: boolean) {
  core.attrChoices = drawAttributeOffers(core, Math.random, refresh ? core.attrChoices : []);
  core.bpMode = "attr";
  core.attrRefreshUsed = refresh;
  if (core.wavePhase === "rest") core.saveRunCheckpoint();
  core.view.attr();
}

export function openAttrPanel(this: GameCore) {
  if (this.bpMode || this.attributePoints <= 0 || this.attrPicks <= 0) return;
  display(this, false);
}

export function refreshAttr(this: GameCore) {
  this.ensurePlay();
  if (this.state !== "play" || this.bpMode !== "attr" || this.attrRefreshUsed ||
      this.attrPicks <= 0 || this.attributePoints <= 0 || !this.attrChoices.length) return false;
  display(this, true);
  return true;
}

export function chooseAttr(this: GameCore, index: number) {
  this.ensurePlay();
  if (this.state !== "play" || this.bpMode !== "attr" ||
      this.attrPicks <= 0 || this.attributePoints <= 0) return false;
  const offer = this.attrChoices[index];
  if (!offer) return false;
  const result = resolveOffer(this, offer, this.attrQualityBoosts);
  if (!result.valid) return false;
  if (result.blessed) {
    this.attrQualityBoosts--;
    showReward(this, "已用宝箱祝福");
  }
  this.qualityScore += result.qualityDelta;
  this.attributePicks.push(result.point);
  this.attrPicks--;
  this.attributePoints--;
  this.bpMode = null;
  this.attrChoices = [];
  this.attrRefreshUsed = false;
  this.recompute();
  if (result.point.stat === "maxHp") this.player.hp = result.hp;
  if (this.wavePhase === "rest") this.advanceRestChoices();
  else if (this.attrPicks && this.attributePoints) this.openAttrPanel();
  else this.view.attr();
  return true;
}
