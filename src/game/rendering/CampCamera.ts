import type { GameCore } from "../core/GameCore";
import { BACKDROP_HEIGHT, H, WORLD, clamp } from "../data/constants";

const HEAD_ROOM = 46; // 顶栏和人物头部
const FOOT_ROOM = 20; // 人物下沿及脚下标记
const PANEL_RESERVE = 32; // 属性卡换成更高的天赋卡时预留的空间

/** 选卡只叠加画面偏移。战斗跟随、玩家输入和技能镜头始终由模拟直接驱动。 */
export class CampCamera {
  private player?: GameCore["player"];
  private offset = 0;
  private screenLimit = H;

  viewY(core: GameCore, freeRatio: number, deltaMs: number): number {
    const { player, cam } = core;
    if (this.player !== player) {
      this.player = player;
      this.offset = 0;
      this.screenLimit = H;
    }
    if (core.state !== "play") return cam.y + this.offset;

    const screenY = player.y - cam.y;
    const visible = H * freeRatio;
    let target = 0;
    // 极短屏的选卡只给顶栏留了空间，无处显示整个人物时保持战斗视角。
    if ((core.startTalentPending || core.wavePhase === "rest") && visible < H && visible >= HEAD_ROOM + FOOT_ROOM) {
      const bottom = visible - FOOT_ROOM;
      // 确有遮挡才让位，给后续较高的卡片留些余地。换到矮面板不反复对中。
      if (Math.min(screenY, this.screenLimit) > bottom) {
        const reserve = core.bpMode === "attr" && core.pendingLevels > 0 ? PANEL_RESERVE : 0;
        this.screenLimit = Math.max(HEAD_ROOM, bottom - reserve);
      }
      const anchor = clamp(screenY, HEAD_ROOM, this.screenLimit);
      target = clamp(player.y - anchor, -BACKDROP_HEIGHT, WORLD.h - visible) - cam.y;
    } else {
      this.screenLimit = H;
    }

    if (this.offset === target) return cam.y + target;
    // 以渲染时间过渡，首卡冻结模拟时也能就位。掉帧或切回窗口不补跳。
    const dt = Math.min(deltaMs, 20);
    const gap = target - this.offset;
    const step = clamp(gap * (1 - Math.exp(-dt / 46)), -0.6 * dt, 0.6 * dt);
    this.offset = Math.abs(gap) < 0.5 ? target : this.offset + step;
    // 贴墙离开面板时仍可立刻移动，不能让尚未回正的偏移把玩家带出屏幕。
    this.offset = clamp(this.offset, Math.min(0, screenY - H + FOOT_ROOM), Math.max(0, screenY - FOOT_ROOM));
    return cam.y + this.offset;
  }
}
