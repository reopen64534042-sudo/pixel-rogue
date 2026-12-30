import { expect, it } from "vitest";
import { bossVulnerability, regularStagger } from "../src/game/core/DamageMath";
import { FIXED_STEP } from "../src/game/core/FixedClock";
import { StaggerAction, bossStaggerWindow, emptyStagger, resolveStagger } from "../src/game/core/Stagger";

const boss = { target: "boss", window: "open" } as const;
const heavy = () => StaggerAction.regular("heavy", 1).claim({});

it("存满等追击主攻，触发击按旧倍率，后续独立命中受益，禁攒截止步可重新积累", () => {
  const full = resolveStagger({ ...emptyStagger(), points: 98 },
    { ...boss, step: 193, window: "protected", credit: heavy() });
  expect(full.points).toBe(100);
  expect(resolveStagger(full, { ...boss, step: 215, credit: StaggerAction.iai(8).claim({}, true) }).points).toBe(100);
  expect(bossVulnerability(false, false, 233 < full.activeUntil)).toBe(1);
  const active = resolveStagger(full, { ...boss, step: 233, credit: heavy() });
  expect(active).toMatchObject({ points: 0, activeUntil: 323, lockedUntil: 443 });
  expect(bossVulnerability(false, false, 233 < active.activeUntil)).toBe(1.15);
  expect(bossVulnerability(true, true, true)).toBe(1.15);
  for (const step of [281, 321, 323, 442])
    expect(resolveStagger(active, { ...boss, step, credit: heavy() })).toEqual(active);
  expect(resolveStagger(active, { ...boss, step: 443, credit: heavy() }).points).toBe(16);
});

it("过线保留当击进度，切断已开启的失衡，致死清空", () => {
  const hit = { ...boss, step: 10, credit: heavy() };
  const full = resolveStagger({ ...emptyStagger(), points: 90 }, { ...hit, window: "phaseChange" });
  expect(full).toMatchObject({ points: 100, activeUntil: 0 });
  expect(resolveStagger(full, { ...hit, window: "immune" })).toEqual(full);
  const active = resolveStagger(full, { ...hit, step: 60 });
  expect(resolveStagger(active, { ...hit, step: 70, window: "phaseChange" }))
    .toMatchObject({ activeUntil: 70, lockedUntil: 190, points: 0 });
  expect(resolveStagger(active, { ...hit, step: 70, window: "lethal" })).toEqual(emptyStagger());
  for (const action of ["intro", "stagger", "windup", "cast", "dash", "recover"] as const)
    expect(bossStaggerWindow({ action, openingT: 0 })).toBe("protected");
  expect(bossStaggerWindow({ action: "chase", openingT: FIXED_STEP })).toBe("protected");
  expect(bossStaggerWindow({ action: "chase", openingT: 0 })).toBe("open");
  expect(bossStaggerWindow({ action: "transition", openingT: 0 })).toBe("immune");
});

it("神速折算普攻，居合按每敌真身或补刀一次，补刀可将未满精英打至失衡", () => {
  expect(regularStagger("katana", 1.5)).toBeCloseTo(10 / 3);
  expect(regularStagger("katana", 3)).toBe(2);
  const iai = StaggerAction.iai(8), near = {}, far = {};
  expect(iai.claim(near)?.points).toBe(8);
  expect(iai.claim(near, true)).toBeUndefined();
  const credit = iai.claim(far, true);
  expect(credit).toEqual({ points: 4, canRedeem: false });
  expect(iai.claim(far, true)).toBeUndefined();
  expect(resolveStagger({ ...emptyStagger(), points: 26 }, { target: "elite", step: 1, window: "open", credit }))
    .toMatchObject({ activeUntil: 73, lockedUntil: 193, points: 0 });
});

it("覆盖按本步最长有效时间，形成独立一次，硬控另按动作和同敌限频", () => {
  let state = emptyStagger();
  for (let step = 1; step <= 60; step++) {
    for (const seconds of [FIXED_STEP / 2, FIXED_STEP, FIXED_STEP * 2])
      state = resolveStagger(state, { ...boss, step, credit: { coverage: "domain", seconds } });
  }
  expect(state.points).toBeCloseTo(9);
  const action = StaggerAction.formation(), enemy = {};
  state = resolveStagger(state, { ...boss, step: 60, credit: action.claim(enemy), immuneControl: action.claimImmuneControl(enemy) });
  expect(state.points).toBeCloseTo(19);
  expect(action.claim(enemy)).toBeUndefined();
  expect(action.claimImmuneControl(enemy)).toBe(false);
  expect(resolveStagger(state, { ...boss, step: 179, immuneControl: true }).points).toBeCloseTo(19);
  expect(resolveStagger(state, { ...boss, step: 180, immuneControl: true }).points).toBeCloseTo(23);
});
