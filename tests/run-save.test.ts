import { describe, expect, it } from "vitest";
import { GameCore } from "../src/game/core/GameCore";
import { WORLD } from "../src/game/data/constants";
import { AudioService } from "../src/services/AudioService";
import {
  ACTIVE_RUN_KEY,
  ACTIVE_RUN_VERSION,
  RunSaveService,
  formatRunBuildLabel,
} from "../src/services/RunSaveService";
import type { SyncSaveStore } from "../src/services/SaveBackend";
import { StorageService } from "../src/services/StorageService";

function createMemoryStore(initial: string | null = null) {
  const data = new Map<string, string>();
  if (initial !== null) data.set(ACTIVE_RUN_KEY, initial);
  let writes = 0;
  let removes = 0;
  const store: SyncSaveStore = {
    getItem: (key) => (data.has(key) ? data.get(key)! : null),
    setItem: (key, value) => {
      writes++;
      data.set(key, value);
    },
    removeItem: (key) => {
      removes++;
      data.delete(key);
    },
  };
  return {
    store,
    getRaw: (key = ACTIVE_RUN_KEY) => (data.has(key) ? data.get(key)! : null),
    setRaw: (value: string, key = ACTIVE_RUN_KEY) => {
      data.set(key, value);
    },
    writes: () => writes,
    removes: () => removes,
  };
}

function createCore(store: SyncSaveStore) {
  const audio = new AudioService();
  audio.muted = true;
  return new GameCore(
    audio,
    new StorageService({
      getItem: () => null,
      setItem: () => {},
    }),
    {
      getItem: () => null,
      setItem: () => {},
    },
    new RunSaveService(store),
  );
}

describe("RunSaveService & GameCore checkpoint roundtrip (WP-08)", () => {
  it("rejects corrupted/incompatible payloads without overwriting raw data", () => {
    const validMem = createMemoryStore();
    const seedCore = createCore(validMem.store);
    seedCore.startGame("shooter", "katana", "missile", "arcane", 1, false);
    seedCore.wavePhase = "rest";
    seedCore.waveN = 14;
    seedCore.player.lvl = 24;
    seedCore.bpMode = "rest";
    seedCore.pendingLevels = 0;
    seedCore.startTalentPending = false;
    expect(seedCore.saveRunCheckpoint()).toBe(true);
    const valid = JSON.parse(validMem.getRaw()!) as Record<string, unknown>;

    const badCases: string[] = [
      "{broken",
      JSON.stringify({ ...valid, v: ACTIVE_RUN_VERSION + 1 }),
      JSON.stringify({ ...valid, prof: "common" }),
      JSON.stringify({ ...valid, shooterWeapon: "railgun" }),
      JSON.stringify({ ...valid, difficultyTier: 6 }),
      JSON.stringify({ ...valid, waveN: 0 }),
      JSON.stringify({ ...valid, time: -1 }),
      JSON.stringify({
        ...valid,
        player: { ...(valid.player as Record<string, unknown>), picks: ["不存在的天赋"] },
      }),
      JSON.stringify({
        ...valid,
        weapons: {
          ...(valid.weapons as Record<string, unknown>),
          missile: { level: 5, xp: 10, upgrades: ["unknownUpgrade"], rounds: 3 },
        },
      }),
      JSON.stringify({
        ...valid,
        rest: {
          ...(valid.rest as Record<string, unknown>),
          bpMode: "invalid",
        },
      }),
    ];

    for (const raw of badCases) {
      const mem = createMemoryStore(raw);
      const svc = new RunSaveService(mem.store);
      expect(svc.getSummary()).toBeNull();
      expect(svc.lastError).toBeTruthy();
      expect(svc.load()).toBeNull();
      expect(svc.lastError).toBeTruthy();
      expect(svc.save(valid as unknown as Parameters<RunSaveService["save"]>[0])).toBe(false);
      expect(svc.lastError).toBeTruthy();
      expect(mem.writes()).toBe(0);
      expect(mem.removes()).toBe(0);
      expect(mem.getRaw()).toBe(raw);
    }
  });

  it("handles storage errors gracefully and clears with or without removeItem", () => {
    const throwing: SyncSaveStore = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    const svc = new RunSaveService(throwing);
    expect(svc.getSummary()).toBeNull();
    expect(svc.lastError).toBe("denied");
    expect(svc.clear()).toBe(false);
    expect(svc.lastError).toBe("quota");

    let stored: string | null = "old";
    const noRemove = new RunSaveService({
      getItem: () => stored,
      setItem: (_k, v) => {
        stored = v;
      },
    });
    expect(noRemove.clear()).toBe(true);
    expect(noRemove.getSummary()).toBeNull();
  });

  it("formats summaries for all 7 weapons cleanly", () => {
    const base = {
      savedAt: 1,
      waveN: 14,
      lvl: 24,
      difficultyTier: 1 as const,
      fateTax: false,
      endlessMode: false,
      victory: false,
    };
    expect(formatRunBuildLabel({ ...base, prof: "shooter", warriorStyle: "katana", shooterWeapon: "charged", mageWeapon: "arcane" })).toBe("射手·强化弹");
    expect(formatRunBuildLabel({ ...base, prof: "shooter", warriorStyle: "katana", shooterWeapon: "laser", mageWeapon: "arcane" })).toBe("射手·激光");
    expect(formatRunBuildLabel({ ...base, prof: "shooter", warriorStyle: "katana", shooterWeapon: "missile", mageWeapon: "arcane" })).toBe("射手·导弹");
    expect(formatRunBuildLabel({ ...base, prof: "mage", warriorStyle: "katana", shooterWeapon: "charged", mageWeapon: "arcane" })).toBe("法师·元素使");
    expect(formatRunBuildLabel({ ...base, prof: "mage", warriorStyle: "katana", shooterWeapon: "charged", mageWeapon: "domain" })).toBe("法师·坍缩领域");
    expect(formatRunBuildLabel({ ...base, prof: "warrior", warriorStyle: "katana", shooterWeapon: "charged", mageWeapon: "arcane" })).toBe("战士·太刀");
    expect(formatRunBuildLabel({ ...base, prof: "warrior", warriorStyle: "greatsword", shooterWeapon: "charged", mageWeapon: "arcane" })).toBe("战士·大剑");
  });

  it("roundtrips shooter charged / laser / missile, including keyed stats and negative qualityScore", () => {
    // 1. Charged shooter
    const chargedMem = createMemoryStore();
    const c1 = createCore(chargedMem.store);
    c1.startGame("shooter", "katana", "charged", "arcane", 2, true);
    c1.wavePhase = "rest";
    c1.bpMode = "rest";
    c1.pendingLevels = 0;
    c1.startTalentPending = false;
    c1.waveN = 14;
    c1.time = 412.5;
    c1.kills = 620;
    c1.killLog = { slime: 12, brute_elite: 1 };
    c1.qualityScore = -0.45;
    c1.potionMaxHpGrow = 8;
    c1.attrMilestoneWave = 12;
    c1.attrGrantedThisWave = 3;
    c1.waveTalentGiven = true;
    c1.player.lvl = 18;
    c1.player.xp = 15;
    c1.player.xpNext = 48;
    c1.player.picks = ["快速装填", "长弓"];
    c1.player.upCounts = { 快速装填: 1, 长弓: 1 };
    c1.attributePicks = [
      { stat: "attack", stage: "flat", value: 6 },
      { stat: "typeDamageBonus", key: "fire", stage: "flat", value: 0.15 },
    ];
    c1.specialLevel = 6;
    c1.specialXp = 42;
    c1.specialUpgrades = ["doubleShot", "overload", "partialTrue"];
    c1.shotCounter = 2;
    c1.specialShotCount = 39;
    c1.specialLoaded = true;
    c1.dmgBy.bullet = 1000;
    c1.beginWaveReport();
    c1.dmgBy.bullet = 1450;
    c1.dmgBy.explode = 200;
    c1.runDamageTaken = 34;
    c1.runDamageTakenByCause.contact = 20;
    c1.runDamageTakenByCause.projectile = 14;
    c1.runHighestHit = { amount: 222, source: "bullet" };
    c1.runEliteKills = 5;
    c1.runBossKills = 1;
    c1.recompute();
    c1.player.hp = Math.max(1, c1.player.maxhp - 9);
    const expectedHp = c1.player.hp;
    const expectedDmg = c1.player.damage;
    const expectedRange = c1.player.attackRange;
    const expectedFireBonus = c1.player.typeDamageBonus?.fire;
    expect(c1.saveRunCheckpoint()).toBe(true);

    const c2 = createCore(chargedMem.store);
    c2.player.x = 12;
    c2.player.y = 12;
    c2.enemies.push({} as never);
    expect(c2.resumeSavedRun()).toBe(true);
    expect(c2.phase).toBe("report");
    expect(c2.wavePhase).toBe("rest");
    expect(c2.startTalentPending).toBe(false);
    expect(c2.enemies).toHaveLength(0);
    expect(c2.player.x).toBe(WORLD.w / 2);
    expect(c2.player.y).toBe(WORLD.h / 2);
    expect(c2.player.hp).toBe(expectedHp);
    expect(c2.player.damage).toBe(expectedDmg);
    expect(c2.player.attackRange).toBe(expectedRange);
    expect(c2.player.typeDamageBonus?.fire).toBe(expectedFireBonus);
    expect(c2.qualityScore).toBe(-0.45);
    expect(c2.potionMaxHpGrow).toBe(8);
    expect(c2.difficultyTier).toBe(2);
    expect(c2.fateTax).toBe(true);
    expect(c2.specialLevel).toBe(6);
    expect(c2.specialXp).toBe(42);
    expect(c2.specialUpgrades).toEqual(["doubleShot", "overload", "partialTrue"]);
    expect(c2.shotCounter).toBe(2);
    expect(c2.specialShotCount).toBe(39);
    expect(c2.specialLoaded).toBe(true);
    expect(c2.waveDamage().bullet).toBe(450);
    expect(c2.waveDamage().explode).toBe(200);
    expect(c2.runDamageTaken).toBe(34);
    expect(c2.runHighestHit).toEqual({ amount: 222, source: "bullet" });
    expect(c2.runEliteKills).toBe(5);
    expect(c2.runBossKills).toBe(1);
    expect(c2.killLog).toEqual({ slime: 12, brute_elite: 1 });

    // 2. Laser shooter
    const laserMem = createMemoryStore();
    const l1 = createCore(laserMem.store);
    l1.startGame("shooter", "katana", "laser", "arcane", 0, false);
    l1.wavePhase = "rest";
    l1.bpMode = "rest";
    l1.pendingLevels = 0;
    l1.startTalentPending = false;
    l1.player.picks = ["锁相"];
    l1.player.upCounts = { 锁相: 1 };
    l1.attributePicks = [{ stat: "laserRechargeEfficiency", stage: "flat", value: 0.3 }];
    l1.laserLevel = 5;
    l1.laserXp = 12.5;
    l1.laserUpgrades = ["wide", "cooling"];
    l1.recompute();
    expect(l1.saveRunCheckpoint()).toBe(true);

    const l2 = createCore(laserMem.store);
    expect(l2.resumeSavedRun()).toBe(true);
    expect(l2.shooterWeapon).toBe("laser");
    expect(l2.laserLevel).toBe(5);
    expect(l2.laserXp).toBe(12.5);
    expect(l2.laserUpgrades).toEqual(["wide", "cooling"]);
    expect(l2.player.laserRechargeEfficiency).toBeCloseTo(0.3, 6);

    // 3. Missile shooter
    const missileMem = createMemoryStore();
    const m1 = createCore(missileMem.store);
    m1.startGame("shooter", "katana", "missile", "arcane", 1, false);
    m1.wavePhase = "rest";
    m1.bpMode = "rest";
    m1.pendingLevels = 0;
    m1.startTalentPending = false;
    m1.missile.level = 7;
    m1.missile.xp = 9;
    m1.missile.upgrades = ["radius", "motor", "liner"];
    m1.missile.rounds = 42;
    m1.missile.ammo = 2;
    expect(m1.saveRunCheckpoint()).toBe(true);

    const m2 = createCore(missileMem.store);
    expect(m2.resumeSavedRun()).toBe(true);
    expect(m2.shooterWeapon).toBe("missile");
    expect(m2.missile.level).toBe(7);
    expect(m2.missile.xp).toBe(9);
    expect(m2.missile.upgrades).toEqual(["radius", "motor", "liner"]);
    expect(m2.missile.rounds).toBe(42);
    expect(m2.missile.ammo).toBe(2);
  });

  it("roundtrips mage arcane (with element pick / subOrder / mageDmgBy) and domain", () => {
    const arcaneMem = createMemoryStore();
    const a1 = createCore(arcaneMem.store);
    a1.startGame("mage", "katana", "charged", "arcane", 3, false);
    a1.wavePhase = "rest";
    a1.bpMode = "rest";
    a1.pendingLevels = 0;
    a1.startTalentPending = false;
    a1.mageElements = ["fire", "frost", "lightning"];
    a1.mageStaffLevel = 12;
    a1.mageStaffXp = 0;
    a1.mageWheelIndex = 2;
    a1.mageCastsInPhase = 3;
    a1.mageSuit = "A";
    a1.mageMainElement = "fire";
    a1.mageSubOrder = ["frost", "lightning"];
    a1.mageReactionIds = ["quench", "superconduct", "blaze"];
    a1.mageReactionUnlockLevels = [4, 7, 7];
    a1.mageElementPickLevels = [1, 4, 7];
    a1.mageUpgrades = ["tempo", "prismRare", "prismEpic", "specQuench", "splitShadow", "splitShadowPlus", "grandmaster"];
    a1.mageElementPickPending = null;
    a1.mageElementPickQueue = [];
    a1.mageDmgBy.body = 100;
    a1.beginWaveReport();
    a1.mageDmgBy.body = 180;
    a1.mageDmgBy.refract = 60;
    a1.mageDmgBy.reaction.quench = 95;
    expect(a1.saveRunCheckpoint()).toBe(true);
    expect(a1.swapMageSubOrder()).toBe(true);

    const a2 = createCore(arcaneMem.store);
    expect(a2.resumeSavedRun()).toBe(true);
    expect(a2.mageElements).toEqual(["fire", "frost", "lightning"]);
    expect(a2.mageStaffLevel).toBe(12);
    expect(a2.mageWheelIndex).toBe(2);
    expect(a2.mageCastsInPhase).toBe(3);
    expect(a2.mageSuit).toBe("A");
    expect(a2.mageMainElement).toBe("fire");
    expect(a2.mageSubOrder).toEqual(["lightning", "frost"]);
    expect(a2.mageReactionIds).toEqual(["quench", "superconduct", "blaze"]);
    expect(a2.mageReactionUnlockLevels).toEqual([4, 7, 7]);
    expect(a2.mageElementPickLevels).toEqual([1, 4, 7]);
    expect(a2.mageUpgrades).toContain("grandmaster");
    expect(a2.waveMageDamage().body).toBe(80);
    expect(a2.waveMageDamage().refract).toBe(60);
    expect(a2.waveMageDamage().reaction.quench).toBe(95);

    // Domain mage
    const domainMem = createMemoryStore();
    const d1 = createCore(domainMem.store);
    d1.startGame("mage", "katana", "charged", "domain", 0, false);
    d1.wavePhase = "rest";
    d1.bpMode = "rest";
    d1.pendingLevels = 0;
    d1.startTalentPending = false;
    d1.player.lvl = 9;
    d1.attributePicks = [{ stat: "domainValue", stage: "flat", value: 18 }];
    d1.domain.level = 5;
    d1.domain.xp = 11;
    d1.domain.upgrades = ["radius", "slash", "void"];
    d1.recompute();
    const expectedDomainValue = d1.player.domainValue;
    expect(d1.saveRunCheckpoint()).toBe(true);

    const d2 = createCore(domainMem.store);
    expect(d2.resumeSavedRun()).toBe(true);
    expect(d2.mageWeapon).toBe("domain");
    expect(d2.domain.level).toBe(5);
    expect(d2.domain.xp).toBe(11);
    expect(d2.domain.upgrades).toEqual(["radius", "slash", "void"]);
    expect(d2.player.domainValue).toBe(expectedDomainValue);
  });

  it("roundtrips warrior greatsword without replaying OnAcquireEffects shields", () => {
    const mem = createMemoryStore();
    const w1 = createCore(mem.store);
    w1.startGame("warrior", "greatsword", "charged", "arcane", 4, false);
    w1.wavePhase = "rest";
    w1.bpMode = "rest";
    w1.pendingLevels = 0;
    w1.startTalentPending = false;
    w1.player.picks = ["铁壁"];
    w1.player.upCounts = { 铁壁: 1 };
    w1.warriorFlowStacks = 4;
    w1.warriorBloodDebtStacks = 2;
    w1.recompute();
    w1.player.shield = 0;
    w1.player.hp = 12;
    expect(w1.saveRunCheckpoint()).toBe(true);

    const w2 = createCore(mem.store);
    expect(w2.resumeSavedRun()).toBe(true);
    expect(w2.prof).toBe("warrior");
    expect(w2.warriorStyle).toBe("greatsword");
    expect(w2.player.shieldMax).toBe(1);
    expect(w2.player.shield).toBe(0);
    expect(w2.player.hp).toBe(12);
    expect(w2.warriorFlowStacks).toBe(0);
    expect(w2.warriorBloodDebtStacks).toBe(0);
  });

  it("persists rolled attr/talent offers & used refresh flags (anti-reroll) and honors clear/endless lifecycle", () => {
    const mem = createMemoryStore();
    const c1 = createCore(mem.store);
    c1.startGame("shooter", "katana", "charged", "arcane", 1, false);
    c1.wavePhase = "rest";
    c1.pendingLevels = 0;
    c1.startTalentPending = false;
    c1.attributePoints = 4;
    c1.attrPicks = 2;
    c1.openAttrPanel();
    expect(c1.refreshAttr()).toBe(true);
    const savedAttrLabels = c1.attrChoices.map((c) => `${c.def.stat}:${c.rarity}:${c.value}`);

    const c2 = createCore(mem.store);
    expect(c2.resumeSavedRun()).toBe(true);
    expect(c2.bpMode).toBe("attr");
    expect(c2.attrRefreshUsed).toBe(true);
    expect(c2.attrChoices.map((c) => `${c.def.stat}:${c.rarity}:${c.value}`)).toEqual(savedAttrLabels);
    expect(c2.refreshAttr()).toBe(false);

    // Talent slot refresh persistence
    c2.attrPicks = 0;
    c2.bpMode = null;
    c2.pendingLevels = 1;
    c2.openLevelPanel();
    expect(c2.refreshSlot(0)).toBe(true);
    const savedSlots = c2.slots.map((s) => ({ n: s.u.n, used: s.used }));

    const c3 = createCore(mem.store);
    expect(c3.resumeSavedRun()).toBe(true);
    expect(c3.bpMode).toBe("level");
    expect(c3.slots.map((s) => ({ n: s.u.n, used: s.used }))).toEqual(savedSlots);
    expect(c3.refreshSlot(0)).toBe(false);

    // Victory -> continueEndless saves endless rest snapshot
    c3.waveN = 30;
    c3.wavePhase = "fight";
    c3.bpMode = null;
    c3.pendingLevels = 0;
    c3.triggerVictory();
    expect(c3.continueEndless()).toBe(true);
    const endlessSummary = new RunSaveService(mem.store).getSummary();
    expect(endlessSummary?.waveN).toBe(30);
    expect(endlessSummary?.victory).toBe(true);
    expect(endlessSummary?.endlessMode).toBe(true);

    // Tutorial never saves
    c3.tutorialMode = true;
    c3.wavePhase = "rest";
    c3.waveN = 99;
    expect(c3.saveRunCheckpoint()).toBe(false);
    expect(new RunSaveService(mem.store).getSummary()?.waveN).toBe(30);

    // gameOver clears active run
    c3.tutorialMode = false;
    c3.state = "play";
    c3.gameOver();
    expect(new RunSaveService(mem.store).getSummary()).toBeNull();

    // startGame clears active run
    c3.startGame("shooter", "katana", "charged", "arcane", 0, false);
    c3.wavePhase = "rest";
    c3.bpMode = "rest";
    c3.pendingLevels = 0;
    c3.startTalentPending = false;
    expect(c3.saveRunCheckpoint()).toBe(true);
    expect(new RunSaveService(mem.store).getSummary()).not.toBeNull();
    c3.startGame("warrior", "katana", "charged", "arcane", 0, false);
    expect(new RunSaveService(mem.store).getSummary()).toBeNull();
  });
});
