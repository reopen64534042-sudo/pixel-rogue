import type { AttackProfile, BossAttackId, EnemyActionKind } from "../core/types";

/** 保留 v172 的分类；新增行动必须同时声明伤害属性、攻击形式和技能键。 */
export const ENEMY_ATTACK_PROFILES = {
  lob: { type: "fire", form: "ranged", skillId: "enemy:lob" },
  thrust: { type: "physical", form: "melee", skillId: "enemy:thrust" },
  tether: { type: "lightning", form: "ranged", skillId: "enemy:tether" },
  stomp: { type: "physical", form: "melee", skillId: "enemy:stomp" },
  gaze: { type: "lightning", form: "ranged", skillId: "enemy:gaze" },
  collapse: { type: "lightning", form: "ranged", skillId: "enemy:collapse" },
  sonic: { type: "physical", form: "melee", skillId: "enemy:sonic" },
} as const satisfies Record<Exclude<EnemyActionKind, "blink">, AttackProfile>;

/** 元素范围技继续为 other；物理招式继续为 melee，分类不再根据 type 推断。 */
export const BOSS_ATTACK_PROFILES = {
  stomp: { type: "physical", form: "melee", skillId: "boss:stomp" },
  charge: { type: "physical", form: "melee", skillId: "boss:charge" },
  breath: { type: "fire", form: "other", skillId: "boss:breath" },
  nova: { type: "frost", form: "other", skillId: "boss:nova" },
  spikes: { type: "frost", form: "other", skillId: "boss:spikes" },
  marks: { type: "lightning", form: "other", skillId: "boss:marks" },
  chain: { type: "lightning", form: "other", skillId: "boss:chain" },
} as const satisfies Record<BossAttackId, AttackProfile>;

/** 所有现有玩家伤害路径；技能身份与统计 src、伤害属性分别声明。 */
export const PLAYER_ATTACK_PROFILES = {
  bladePlace: { type: "physical", form: "melee", skillId: "katana:blade-place" },
  bladeRecall: { type: "physical", form: "melee", skillId: "katana:blade-recall" },
  bladeBurst: { type: "physical", form: "melee", skillId: "katana:blade-burst" },
  bullet: { type: "physical", form: "ranged", skillId: "charged:bullet" },
  chargedBullet: { type: "physical", form: "ranged", skillId: "charged:special" },
  fission: { type: "physical", form: "ranged", skillId: "charged:fission" },
  counterShot: { type: "physical", form: "ranged", skillId: "charged:counter" },
  trail: { type: "energy", form: "ranged", skillId: "charged:trail" },
  legacyLaser: { type: "physical", form: "other", skillId: "charged:legacyLaser" },
  legacyMissile: { type: "physical", form: "other", skillId: "charged:legacyMissile" },
  laserMain: { type: "energy", form: "ranged", features: ["beam"], skillId: "laser:main" },
  laserAux: { type: "energy", form: "ranged", features: ["beam"], skillId: "laser:auxiliary" },
  laserPulse: { type: "energy", form: "ranged", features: ["beam"], skillId: "laser:pulse" },
  laserScatter: { type: "energy", form: "ranged", features: ["beam"], skillId: "laser:scatter" },
  missileMain: { type: "physical", form: "ranged", features: ["explosion"], skillId: "missile:main" },
  missilePursuit: { type: "physical", form: "ranged", features: ["explosion"], skillId: "missile:pursuit" },
  missileSwarm: { type: "physical", form: "ranged", features: ["explosion"], skillId: "missile:swarm" },
  missileArc: { type: "lightning", form: "ranged", skillId: "missile:arc" },
  missileDecode: { type: "true", form: "ranged", skillId: "missile:decode" },
  missileResonance: { type: "lightning", form: "ranged", skillId: "missile:resonance" },
  missileBurn: { type: "fire", form: "ranged", skillId: "missile:burn" },
  mageBody: { type: "fire", form: "spell", skillId: "mage:body" },
  mageMeteor: { type: "fire", form: "spell", features: ["impact"], skillId: "mage:meteor" },
  mageRefract: { type: "fire", form: "spell", skillId: "mage:refract" },
  mageChain: { type: "lightning", form: "spell", skillId: "mage:chain" },
  mageReaction: { type: "fire", form: "spell", skillId: "mage:reaction" },
  mageBurn: { type: "fire", form: "spell", skillId: "mage:burn" },
  mageGround: { type: "fire", form: "spell", skillId: "mage:ground" },
  katanaCounter: { type: "physical", form: "melee", features: ["slash"], skillId: "katana:counter" },
  katanaFollow: { type: "physical", form: "melee", features: ["slash"], skillId: "katana:follow" },
  katanaGuard: { type: "physical", form: "melee", features: ["slash"], skillId: "katana:guard" },
  katanaSwing: { type: "physical", form: "melee", features: ["slash"], skillId: "katana:swing" },
  greatswordSwing: { type: "physical", form: "melee", features: ["slash"], skillId: "greatsword:swing" },
  greatswordHeavy: { type: "physical", form: "melee", features: ["slash", "impact"], skillId: "greatsword:heavy" },
  warriorAfterblade: { type: "physical", form: "melee", skillId: "warrior:iai-afterblade" },
  warriorStar: { type: "physical", form: "melee", skillId: "warrior:iai-star" },
  warriorFlash: { type: "physical", form: "melee", skillId: "warrior:iai-flash" },
  katanaShadowReturn: { type: "physical", form: "melee", skillId: "katana:shadow-return" },
  katanaShadowSever: { type: "physical", form: "melee", skillId: "katana:shadow-sever" },
  katanaShadow: { type: "physical", form: "melee", skillId: "katana:shadow-cut" },
  shadowWeave: { type: "physical", form: "melee", skillId: "katana:shadow-weave" },
  shadowSwapPath: { type: "physical", form: "melee", skillId: "katana:swap-path" },
  shadowSwapRing: { type: "physical", form: "melee", skillId: "katana:swap-ring" },
  warriorIai: { type: "physical", form: "melee", features: ["slash"], skillId: "warrior:iai" },
  warriorTri: { type: "physical", form: "melee", features: ["slash"], skillId: "warrior:tri" },
  warriorTriLeap: { type: "physical", form: "melee", features: ["impact"], skillId: "warrior:tri-leap" },
  warriorLeap: { type: "physical", form: "melee", features: ["impact"], skillId: "warrior:leap" },
  warriorFlurry: { type: "physical", form: "melee", features: ["pierce"], skillId: "warrior:flurry" },
  warriorGale: { type: "physical", form: "melee", skillId: "warrior:gale" },
  warriorSpin: { type: "physical", form: "melee", skillId: "warrior:spin" },
  warriorEcho: { type: "physical", form: "melee", skillId: "warrior:echo" },
  qi: { type: "physical", form: "melee", features: ["slash"], skillId: "warrior:qi" },
  fissure: { type: "physical", form: "melee", features: ["slash"], skillId: "warrior:fissure" },
  domainField: { type: "gravity", form: "spell", skillId: "domain:field" },
  domainHole: { type: "gravity", form: "spell", skillId: "domain:hole" },
  domainFieldSlash: { type: "gravity", form: "spell", features: ["slash"], skillId: "domain:fieldSlash" },
  domainHoleSlash: { type: "gravity", form: "spell", features: ["slash"], skillId: "domain:holeSlash" },
  domainTerminal: { type: "gravity", form: "spell", skillId: "domain:terminal" },
  domainBirth: { type: "gravity", form: "spell", skillId: "domain:birth" },
  domainCompression: { type: "true", form: "spell", skillId: "domain:compression" },
  burn: { type: "fire", form: "other", skillId: "common:burn" },
  ground: { type: "fire", form: "other", skillId: "common:ground" },
  shock: { type: "physical", form: "melee", skillId: "warrior:shieldShock" },
  thorns: { type: "physical", form: "other", skillId: "warrior:thorns" },
} as const satisfies Record<string, AttackProfile>;

/** 场景机关独立登记。方尖碑只有物理冲击与眩晕，不产生伤害命中。 */
export const ARENA_ATTACK_PROFILES = {
  obeliskPulse: { type: "physical", form: "other", skillId: "arena:obeliskPulse" },
} as const satisfies Record<string, AttackProfile>;

export const HOSTILE_ATTACK_PROFILES = {
  projectile: { type: "physical", form: "ranged", skillId: "enemy:projectile" },
  contact: { type: "physical", form: "melee", skillId: "enemy:contact" },
  chargeContact: { type: "physical", form: "melee", skillId: "enemy:chargeContact" },
  bomber: { type: "fire", form: "other", skillId: "enemy:bomber" },
  eliteNova: { type: "frost", form: "other", skillId: "enemy:eliteNova" },
  groundFire: { type: "fire", form: "other", skillId: "enemy:ground:fire" },
  groundFrost: { type: "frost", form: "other", skillId: "enemy:ground:frost" },
  groundLightning: { type: "lightning", form: "other", skillId: "enemy:ground:lightning" },
} as const satisfies Record<string, AttackProfile>;

/** 元素轮盘/离子弹头/真伤升级只改变明确的 type，不推断 form 或技能身份。 */
export function withDamageType<P extends Readonly<AttackProfile>, T extends AttackProfile["type"]>(
  profile: P,
  type: T,
): Omit<P, "type"> & { readonly type: T } {
  return { ...profile, type };
}
