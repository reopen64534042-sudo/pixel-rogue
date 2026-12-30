import { beforeEach, expect, it, vi } from "vitest";
import { updateAttacks } from "../src/game/core/AttackSystem";
import { spawnBoss } from "../src/game/core/BossSystem";
import { applyDefenseReduction, tickDefenseReductions } from "../src/game/core/CombatStats";
import { domainSnapshot, updateDomain } from "../src/game/core/DomainSystem";
import { GameCore } from "../src/game/core/GameCore";
import { updateMissile } from "../src/game/core/MissileSystem";
import { updateProgression } from "../src/game/core/ProgressionSystem";
import { updateProjectiles } from "../src/game/core/ProjectileSystem";
import { PLAYER_ATTACK_PROFILES as PA } from "../src/game/data/attackProfiles";
import { DOMAIN } from "../src/game/data/domain";
import { earnedAchievements } from "../src/game/meta/achievements";
import { emptyCareer } from "../src/game/meta/career";
import { getSaveBackend, registerSaveBackend } from "../src/services/SaveBackend";
import { damageReport } from "../src/ui/damageReport";
import { enemy } from "./helpers";

const dt = 1 / 60;

beforeEach(() => {
  const previous = getSaveBackend();
  const data = new Map<string, string>();
  registerSaveBackend({
    kind: "memory",
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: key => { data.delete(key); },
  });
  return () => registerSaveBackend(previous);
});

function game(...args: Parameters<GameCore["startGame"]>) {
  const c = new GameCore();
  c.audio.muted = true;
  c.startGame(...args);
  c.pendingLevels = 0;
  c.startTalentPending = false;
  c.bpMode = null;
  c.slots = [];
  c.player.crit = 0;
  return c;
}

it("重斩同时命中斩击与冲击，同一条增伤只加一次", () => {
  const c = game("warrior", "greatsword");
  const e = enemy(c);
  e.hp = e.maxhp = 1000;
  c.player.typeDamageBonus = { physical: 0.6 };
  const swing = () => c.meleeSwing({ weapon: "greatsword", heavy: true, dmg: 100, radius: 60 });
  swing();
  expect(e.hp).toBeCloseTo(840);
  c.player.damageBonusEntries = [{ features: ["slash", "impact"], bonus: 0.2 }];
  swing();
  expect(e.hp).toBeCloseTo(660);
  expect(c.runHighestHit.amount).toBeCloseTo(180);
});

it("先减防后穿透，负甲不被穿透放大，材质择高，异源减抗独立到期", () => {
  const c = game("shooter");
  const e = enemy(c);
  e.hp = e.maxhp = 1000;
  e.defense = 60;
  const heavy = () => c.hurtEnemy(e, 100, 0, 0, { ...PA.greatswordHeavy, src: "melee", armorPen: 0.3 });
  applyDefenseReduction(e, { source: "a", kind: "armorRatio", ratio: 0.4, remaining: 1 });
  expect(heavy()?.settledDamage).toBeCloseTo(100 * 50 / 75.2);
  tickDefenseReductions(e, 1);
  e.defense = 10;
  e.materialBonuses = { slash: 0.15, impact: 0.1 };
  applyDefenseReduction(e, { source: "b", kind: "armor", flat: 20, remaining: 1 });
  expect(heavy()?.settledDamage).toBeCloseTo(100 * (1 + 10 / 60 + 0.15));
  e.resistances = { fire: 0.1 };
  const fire = () => c.hurtEnemy(e, 100, 0, 0, { ...PA.mageBody, src: "element", resistancePen: 0 });
  applyDefenseReduction(e, { source: "c", kind: "resistance", type: "fire", points: 0.2, remaining: 1 });
  applyDefenseReduction(e, { source: "d", kind: "resistance", type: "fire", points: 0.1, remaining: 2 });
  expect(fire()?.settledDamage).toBeCloseTo(110);
  tickDefenseReductions(e, 1);
  expect(fire()?.settledDamage).toBeCloseTo(100);
  tickDefenseReductions(e, 1);
  expect(fire()?.settledDamage).toBeCloseTo(90);
});

it.each([false, true])("强化弹两份生命附伤始终走物理，附真只取弹体，转真 %s", convert => {
  const c = game("shooter", "katana", "charged");
  const e = enemy(c);
  e.hp = e.maxhp = 2000;
  e.defense = 50;
  Object.assign(c.player, { damage: 100 / 1.5, boltDmgMul: 1, fireCd: 0 });
  c.specialUpgrades = ["currentHpDamage", "maxHpDamage", "partialTrue"];
  if (convert) c.specialUpgrades.push("trueDamage");
  c.specialLoaded = true;
  updateAttacks.call(c, dt);
  c.specialUpgrades = [];
  for (let i = 0; i < 10; i++) updateProjectiles.call(c, dt);
  expect(e.hp).toBeCloseTo(2000 - (convert ? 174 : 150));
  expect(c.texts.map(t => t.s)).toEqual(convert ? ["70", "+104"] : ["120", "+30"]);
  expect(c.specialXp).toBe(1);
});

it("转场挡住在途强化弹的命中收益，保留衰减和冷读，后排首次有效直击才消耗", () => {
  const c = game("shooter", "katana", "charged");
  spawnBoss(c);
  const boss = c.bossState!;
  const e = boss.enemy;
  Object.assign(e, { x: c.player.x + 40, y: c.player.y - 3, hp: 1, markStacks: 1 });
  const rear = enemy(c, c.player.x + 90, e.y);
  rear.hp = rear.maxhp = 1000;
  Object.assign(c.player, { damage: 100 / 1.5, boltDmgMul: 1, critMul: 1.5, fireCd: 0, pierceFalloff: 0.5 });
  Object.assign(c.player.upCounts, { 贯穿标记: 1, 深痕: 1, 处决: 1 });
  c.specialLoaded = c.dodgeNextCrit = true;
  updateAttacks.call(c, dt);
  boss.action = "transition";
  const first = c.bullets[0];
  for (let i = 0; i < 20 && !first.hitList.includes(e); i++) updateProjectiles.call(c, dt);
  expect(first.dmg).toBeCloseTo(50);
  expect(e.hp).toBe(1);
  expect(e.markStacks).toBe(1);
  expect(c.specialXp).toBe(0);
  expect(c.dodgeNextCrit).toBe(true);
  for (let i = 0; i < 30; i++) updateProjectiles.call(c, dt);
  expect(rear.hp).toBeCloseTo(925);
  expect(c.specialXp).toBe(1);
  expect(c.dodgeNextCrit).toBe(false);
});

it.each([false, true])("双联首枚命中后才挂标，转场不占首击，首枚转场 %s", transition => {
  const c = game("shooter", "katana", "missile");
  c.missile.level = 10;
  c.missile.upgrades = ["twin"];
  c.player.upCounts["猎杀信标"] = 1;
  c.player.damage = 200 / (3.6 * 1.54);
  c.player.boltDmgMul = 1;
  if (transition) spawnBoss(c);
  const e = c.bossState?.enemy ?? enemy(c);
  e.hp = e.maxhp = 1000;
  e.x = c.player.x + 85;
  e.y = c.player.y;
  e.noKnock = true;
  delete e.defense;
  delete e.resistances;
  const hits: number[] = [];
  for (let i = 0; i < 54; i++) {
    const hp = e.hp;
    c.time += dt;
    updateMissile.call(c, dt);
    if (e.hp < hp) hits.push(hp - e.hp);
    const boss = c.bossState;
    if (boss && i === 0) boss.action = "transition";
    if (boss?.action === "transition" && c.missile.impacts.length) {
      expect(c.missile.lastVolley?.contactUsed).toBe(false);
      expect(c.missile.beacon).toBeNull();
      expect(c.missile.xp).toBe(0);
      boss.action = "chase";
    }
  }
  expect(hits).toHaveLength(transition ? 1 : 2);
  expect(hits[0]).toBeCloseTo(130);
  if (!transition) expect(hits[1]).toBeCloseTo(143);
  expect(c.dmgBy.missileMain).toBeCloseTo(transition ? 130 : 273);
  expect(c.runHighestHit.amount).toBeCloseTo(transition ? 130 : 143);
  expect(c.missile.xp).toBe(1);
  expect(c.missile.beacon).toBe(e);
});

it.each([0, 1])("黑洞主爆和压缩同击，只有主爆暴击并吸血，暴击率 %i", crit => {
  const c = game("mage", "katana", "charged", "domain");
  Object.assign(c.player, { damage: 25, domainValue: 100, crit, critMul: 1.5, lifesteal: 0.1, hp: 50, maxhp: 100 });
  const e = enemy(c);
  e.hp = e.maxhp = 300;
  e.defense = 50;
  c.domain.collapse = { x: e.x, y: e.y, age: DOMAIN.collapse - dt, fromAge: 0, target: e, targets: [e], stats: domainSnapshot(c) };
  const hit = vi.spyOn(c, "hurtEnemy");
  updateDomain.call(c, dt);
  expect(hit).toHaveBeenCalledTimes(1);
  expect(300 - e.hp).toBeCloseTo(crit ? 42 : 32);
  expect(c.runHighestHit.amount).toBeCloseTo(crit ? 42 : 32);
  expect(c.domain.xp).toBe(1);
  expect(c.player.hp).toBeCloseTo(crit ? 50.9 : 50.6);
});

it("最高一击取最终修正前，结算含溢出，有效扣血用于报告和战绩", () => {
  const c = game("shooter");
  const e = enemy(c);
  e.hp = e.maxhp = 30;
  e.damageTakenMul = 0.8;
  const hit = c.hurtEnemy(e, 60, 0, 0, { ...PA.bullet, src: "bullet" });
  expect(c.runHighestHit.amount).toBe(60);
  expect(hit).toMatchObject({ settledDamage: 48, effectiveHpLoss: 30 });
  const report = damageReport(c.waveDamage(), c.waveEffectiveDamage());
  expect(report.total).toBe(30);
  expect(report.detail).toContain("溢出 18");
  expect(report.rows[0]).toMatchObject({ key: "bullet", percent: "100%" });
  c.gameOver();
  expect(c.runSummary?.damageBySource.bullet).toBe(48);
  expect(c.runSummary?.effectiveDamageBySource?.bullet).toBe(30);
  expect(c.storage.read()[0].effectiveDmg?.bullet).toBe(30);
});

it("强制留血不计溢出，最高一击成就不按显示值取整", () => {
  const c = game("mage");
  const e = enemy(c);
  e.hp = 30.4;
  const hit = c.hurtEnemy(e, 60, 0, 0, { ...PA.mageBody, src: "element", lethalCap: true });
  expect(e.hp).toBeCloseTo(0.4);
  expect(hit).toMatchObject({ settledDamage: 30, effectiveHpLoss: 30 });
  const earned = (highestHit: number) => earnedAchievements({ ...emptyCareer(), highestHit }).some(a => a.id === "heavy-hit");
  expect(earned(4999.6)).toBe(false);
  expect(earned(5000 - 2 ** -40)).toBe(true);
});

it("陨火火地一跳只击杀和掉落一次，子体不补吃该跳，持续伤害不参评最高一击", () => {
  const c = game("mage");
  const e = c.spawnEnemy("splitter");
  e.x = c.player.x;
  e.y = c.player.y;
  e.hp = 5;
  delete e.resistances;
  c.mageGroundZones.push({ x: e.x, y: e.y, R: 50, t: 1, maxT: 1, tickT: 0, element: "fire", kind: "burn", damage: 50 });
  c.updateMageCasting(dt);
  expect(e.dead).toBe(true);
  expect(c.kills).toBe(1);
  expect(c.killLog.splitter).toBe(1);
  const children = c.enemies.filter(child => child.type === "splitling");
  expect(children).toHaveLength(2);
  for (const child of children) expect(child.hp).toBe(child.maxhp);
  expect(c.gems).toHaveLength(1);
  expect(c.dmgBy.element).toBe(50);
  expect(c.effectiveDmgBy?.element).toBe(5);
  expect(c.runHighestHit.amount).toBe(0);
  updateProgression.call(c, dt);
  updateProgression.call(c, dt);
  expect(c.player.xp).toBe(e.xp * (e.xpMul ?? 1));
  expect(c.gems).toHaveLength(0);
});
