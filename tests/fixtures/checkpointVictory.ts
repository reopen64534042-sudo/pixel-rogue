// 用 e830dc9 (v1)、3e977a8 (v2)、f01688e (v3) 的 GameCore 在内存中生成。
// 固定局标识和时间。直接触发 W30 胜利，旧版本没有损血统计或单波战果。
export function checkpointVictory(v: 1 | 2 | 3) {
  const runId = "1234567890abcdef1234567890abcdef";
  const savedAt = 1700000000000;
  const damage = {
    bullet: 0, orbit: 0, chain: 0, meteor: 0, explode: 0, shock: 0, reflect: 0, thorns: 0, burn: 0,
    melee: 0, iai: 0, blades: 0, qi: 0, fissure: 0, tri: 0, cast: 0, element: 0, reaction: 0, laser: 0,
    missileMain: 0, missileSwarm: 0, missileArc: 0, missileBurn: 0,
  };
  const mageDamage = () => ({
    body: 0, refract: 0, reaction: { quench: 0, melt: 0, overload: 0, blaze: 0, superconduct: 0, frostbind: 0 },
  });
  const growth = () => ({ level: 1, xp: 0, upgrades: [] });
  const snapshot = {
    v, ...(v >= 2 && { progressionSource: "v317" }), runId,
    tech: { pure: false, enabled: [], paid: [], pending: [] },
    savedAt, prof: "shooter", warriorStyle: "katana", shooterWeapon: "missile", mageWeapon: "arcane",
    difficultyTier: 1, fateTax: false, victory: true, endlessMode: false, runRecordTimestamp: savedAt,
    waveN: 30, time: 0, kills: 0, killLog: {}, qualityScore: 0, potionMaxHpGrow: 0,
    attrMilestoneWave: 0, attrGrantedThisWave: 1, waveTalentGiven: false,
    player: { hp: 20, lvl: 1, xp: 0, xpNext: 6, picks: [], upCounts: {} },
    attributePicks: [],
    rest: {
      bpMode: null, pendingLevels: 0, attributePoints: 0, attrPicks: 1, attrQualityBoosts: 0,
      boxPicks: 0, attrChoices: [], attrRefreshUsed: false, slots: [],
    },
    weapons: {
      special: {
        ...growth(), shotCounter: 0, specialShotCount: 0, specialLoaded: false,
        coldReadReady: false, aftertoneReady: false,
      },
      laser: growth(), missile: { ...growth(), rounds: 0, ammo: 0 },
      mage: {
        elements: [], staffLevel: 1, staffXp: 0, wheelIndex: 0, castsInPhase: 0, charge: 0,
        suit: null, mainElement: null, subOrder: [], reactionIds: [], reactionUnlockLevels: [],
        elementPickLevels: [], upgrades: [], elementPickPending: null, elementPickQueue: [],
      },
      domain: growth(),
    },
    stats: {
      dmgBy: { ...damage }, waveStartDamage: { ...damage },
      ...(v >= 2 && { effectiveDmgBy: { ...damage }, waveStartEffectiveDamage: { ...damage }, effectiveFromWave: 1 }),
      mageDmgBy: mageDamage(), mageWaveStartDmgBy: mageDamage(),
      runDamageTaken: 0, runDamageTakenByCause: { contact: 0, projectile: 0, explosion: 0, dot: 0, unknown: 0 },
      runRecentHits: [], runHighestHit: { amount: 0, source: "melee" }, runEliteKills: 0, runBossKills: 0,
    },
  };
  const record = {
    v: 2, runId, d: savedAt, t: 0, k: 0, lv: 1, w: 30, up: {},
    dmg: { ...damage }, ...(v >= 2 && { effectiveDmg: { ...damage } }),
    prof: "shooter", weapon: "missile",
    details: {
      v: 1, fateTax: false, endless: false, tech: { pure: false, enabled: [] }, talents: [], attributes: [],
      potionMaxHpGrow: 0, growth: growth(), damageTaken: 0, highestHit: { amount: 0, source: "melee" }, death: null,
    },
    difficulty: 1, victory: true, totalDamage: 0, eliteKills: 0, bossKills: 0,
  };
  return { snapshot, record };
}
