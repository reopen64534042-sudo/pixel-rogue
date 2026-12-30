import { canFinishArt, fighting } from "../../core/CombatInput";
import { FIXED_STEP } from "../../core/FixedClock";
import type { GameCore } from "../../core/GameCore";
import type { UltimateSlot } from "../../core/KatanaUltimate";
import { WARRIOR_BALANCE } from "../../data/warriorBalance";

const { ultimate, shadow: { swap } } = WARRIOR_BALANCE;
const icons = { 神速: "timeCut", 千刃: "bladeField", 影织: "shadowWeave", 换影: "shadowSwap" } as const;

/** 战斗栏、触控和属性面板只读同一固定步。收招与余额无关，余光不占用槽位。 */
export function readUltimateSlot(core: GameCore, slot: UltimateSlot) {
  const { art, active, ready, cut, blades, shadow } = core.ultimate.slotState(slot);
  if (!art) return null;
  const block = shadow?.waiting ? shadow.returnBlock(core) : "";
  const finishName = blades && !blades.requested ? "召回" : shadow?.waiting ? "回身" : null;
  const canStart = fighting(core) && ready;
  const canFinish = canFinishArt(core) && !!finishName && !block;
  const pending = !!blades?.requested && !blades.recall;
  const title = blades ? blades.recall ? "回收" : pending ? "千刃" : "归鞘"
    : shadow?.waiting ? block || "回身"
    : shadow?.motion ? shadow.motion.body ? "回冲" : "影袭" : art;

  let remaining = 0, duration = 0;
  if (shadow) {
    const start = shadow.motion ? (shadow.motion.body ? shadow.motion.start : swap.wait) : 0;
    duration = (shadow.waiting ? swap.wait : shadow.finish - start) * FIXED_STEP;
    remaining = shadow.remainingSteps * FIXED_STEP;
  } else if (blades) {
    duration = blades.recall ? ultimate.recallDuration : ultimate.bladeDuration;
    remaining = blades.recall ? duration * (1 - blades.progress) : blades.remaining;
  } else if (cut) {
    duration = ultimate.speedDuration;
    remaining = cut.remaining;
  }
  const ratio = duration ? Math.min(1, Math.max(0, remaining / duration)) : 0;
  const startAction = slot === "primary" ? "ultimate" as const : "secondaryUltimate" as const;
  const finishAction = slot === "primary" ? "finish" as const : "secondaryFinish" as const;
  return { art, icon: icons[art], startAction, finishAction, finishName, active, ready, canStart, canFinish, title, block, ratio,
    remaining, pending, cut, blades, shadow };
}

export type UltimateView = NonNullable<ReturnType<typeof readUltimateSlot>>;
