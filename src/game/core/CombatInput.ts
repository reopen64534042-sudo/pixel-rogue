import { hasCounter, isKatanaRun } from "../data/katanaRework";
import { WARRIOR_BALANCE, warriorTriDashCd } from "../data/warriorBalance";
import type { GameCore } from "./GameCore";

/** 面板导航和持续移动不占动作位。每个动作只有一种战斗语义。 */
export const COMBAT_ACTIONS = [
  "dash", "skill", "guard", "ultimate", "secondaryUltimate", "finish", "secondaryFinish",
] as const;
export type CombatAction = typeof COMBAT_ACTIONS[number];
type Motion = "dash" | "skill" | undefined;

/** 清场收球仍可走位、冲刺。休整、选卡和弹层不得带着之前的操作继续。 */
export function canControlPlayer(c: GameCore): boolean {
  return c.state === "play" && c.wavePhase !== "rest" && !c.bpMode && !c.startTalentPending;
}

/** 清场后保留原本的手动收招窗口，进入 collect 交由招式自己收尾。 */
export function canFinishArt(c: GameCore): boolean {
  return canControlPlayer(c) && c.wavePhase === "fight";
}

export function fighting(c: GameCore): boolean {
  return c.combatActive && !c.bpMode;
}

export function hasTriDash(c: GameCore): boolean {
  return c.prof === "warrior" && c.warriorStyle === "greatsword" && !!c.player.upCounts["三段斩"];
}

/** 连段记下一招，槽位只记回充。相同进度按格号取第一格。 */
export function nextTriSlot(c: GameCore): number {
  const cells = c.warriorTriSlotRe;
  return cells.indexOf(Math.min(...cells));
}

export function dashCount(c: GameCore): number {
  if (!hasTriDash(c)) return c.player.dashCharges;
  let ready = 0;
  for (const time of c.warriorTriSlotRe) if (time <= 0) ready++;
  return ready;
}

export function spendTriCharge(c: GameCore): boolean {
  const slot = nextTriSlot(c);
  if (c.warriorTriSlotRe[slot] > 0) return false;
  const p = c.player;
  c.warriorTriSlotRe[slot] = warriorTriDashCd(p.dashMax, p.lvl);
  // 兼容基础冲刺的单格字段。三格数量和进度始终直接读取独立计时。
  p.dashCharges = Number(dashCount(c) > 0);
  p.dashRe = 0;
  return true;
}

export function canDash(c: GameCore): boolean {
  return canControlPlayer(c) && !!c.player.dashLv && !c.warriorLeapState && !c.inKatanaMotion &&
    c.player.dashT <= -0.1 && dashCount(c) > 0;
}

export function weaponSkill(c: GameCore) {
  if (isKatanaRun(c)) return "居合";
  if (c.prof !== "warrior" || c.warriorStyle !== "greatsword") return null;
  const leap = !!c.player.upCounts["跃击"];
  if (!hasTriDash(c)) return leap ? "跃击" : null;
  const stage = c.warriorTriDashStage;
  if (leap && stage === 2) return "跃击";
  return stage === 2 || (leap && stage === 1) ? "旋斩" : "扇斩";
}

export function canReleaseIai(c: GameCore): boolean {
  return fighting(c) && isKatanaRun(c) && !c.warriorLeapState && !c.inKatanaMotion &&
    c.player.dashT <= 0 && c.warriorIaiStacks >= WARRIOR_BALANCE.iai.cap;
}

export function canUseSkill(c: GameCore): boolean {
  if (isKatanaRun(c)) return canReleaseIai(c);
  return fighting(c) && !!weaponSkill(c) && canDash(c);
}

/** 一个 GameCore 一份。只保留到下一个固定步，失败、低优先级和重复输入一并丢弃。 */
export class CombatInput {
  private readonly pending = new Set<CombatAction>();

  private guardOwner?: GameCore["counter"];
  private released = false;

  releaseGuard() {
    if (this.guardOwner) this.released = true;
  }

  cancelGuard() {
    this.guardOwner?.cancelGuard();
    this.guardOwner = undefined;
    this.released = false;
    this.pending.delete("guard");
  }

  press(c: GameCore, action: CombatAction) {
    if (action === "guard" && !hasCounter(c)) return;
    if (action === "guard" && fighting(c)) this.guardOwner = c.counter;
    const finish = action === "finish" || action === "secondaryFinish";
    if (action === "dash" ? canControlPlayer(c) : finish ? canFinishArt(c) : fighting(c)) this.pending.add(action);
  }

  clear() { this.pending.clear(); this.cancelGuard(); }

  consume(c: GameCore): Motion {
    if (!this.pending.size && !this.released) return;
    const action = canControlPlayer(c) ? this.resolve(c) : undefined;
    if (this.released) {
      if (fighting(c)) c.counter.release(c);
      else c.counter.cancelGuard();
      if (!c.counter.pounces.armed) this.guardOwner = undefined;
      this.released = false;
    }
    this.pending.clear();
    return action;
  }

  private resolve(c: GameCore): Motion {
    const held = this.pending;
    if (held.has("dash")) {
      // 窗口内冲刺键只尝试见切，不再额外执行普通冲刺。
      if (c.counter.followWindow(c)) {
        if (c.counter.canFollow(c)) { c.counter.follow(c); return; }
      } else if (canDash(c)) {
        c.counter.cancelGuard();
        return "dash";
      }
    }
    if (held.has("guard") && fighting(c)) { c.counter.press(c); return; }
    // 收招先于本步计时，保留换影的最后一步。双修同类指令按主、副顺序各检查一次。
    const primary = held.has("finish") && c.ultimate.finish(c, "primary");
    const secondary = held.has("secondaryFinish") && c.ultimate.finish(c, "secondary");
    if (primary || secondary) return;
    if (held.has("skill") && canUseSkill(c)) {
      if (!isKatanaRun(c)) return "skill";
      if (c.releaseIai()) { c.counter.cancelGuard(); return; }
    }
    if (held.has("ultimate")) c.ultimate.activate(c, "primary");
    if (held.has("secondaryUltimate")) c.ultimate.activate(c, "secondary");
  }
}
