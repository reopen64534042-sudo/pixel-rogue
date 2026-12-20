import { describe, expect, it } from "vitest";
import { fresh } from "./helpers";

describe("Issue #34 属性面板开着时底部面板命令仍可用", () => {
  it("rest + 属性面板开着：startNextWave 自动关闭面板并开波", () => {
    const g = fresh();
    g.state = "play";
    g.wavePhase = "rest";
    g.bpMode = "rest";
    g.pendingLevels = 0;
    g.toggleStats(); // 属性面板打开
    expect(g.state).toBe("stats");
    expect(g.startNextWave()).toBe(true); // 自动关闭并开波
    expect(g.state).toBe("play");
    expect(g.waveN).toBe(2);
  });

  it("关闭属性面板后 startNextWave 正常（回归保护）", () => {
    const g = fresh();
    g.state = "play";
    g.wavePhase = "rest";
    g.bpMode = "rest";
    g.toggleStats();
    g.toggleStats();
    expect(g.state).toBe("play");
    expect(g.startNextWave()).toBe(true);
  });
});
