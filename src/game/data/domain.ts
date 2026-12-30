import type {CombatStatsSnapshot,Enemy,Point} from '../core/types';
import type {DomainSoundId} from './domainAudio';
import {ATTRIBUTE_CAPS} from './attributeBalance';

export const DOMAIN={
  // Independent normalization: staff balance changes must not alter domain cadence.
  baseFireRate:1/.55,
  castInterval:.9,deploy:.25,collapse:.35,collapseLock:2.5,
  fieldRadius:50,fieldLife:3,fieldTick:.25,fieldSlow:.30,fieldPull:40,
  holeRadius:55,holeLife:1,holeTick:.2,holeSlow:.50,holePullMul:2.2,
  fieldSlash:.1,holeSlash:.1,slashNumberPeriod:.3,slashSoundPeriod:.12,slashTrailLife:.09,voidTitleGap:1.2,
  infoBuild:.2,infoHold:.9,infoRecovery:.8,infoDecay:.35,
  holeMove:24,holeSeekRange:240,holeRetarget:.2,holeSwitchMargin:16,root:1,
  ccCap:1.2,slowCap:.75,ccReset:3,ccImmunity:2,
  ccDiminishing:[1,.5,.25] as const,
  valueBase:100,valueCap:ATTRIBUTE_CAPS.domainValue,shieldLife:3,shieldCap:.15,
  escapeLife:1.5,escapeBase:.2,refundPerKill:.1,refundCap:.3,
  dashCooldown:4,dashLife:.6,dashRadius:30,
  remnantLife:1.2,echoPerKill:.08,echoCap:.4,
  maxLevel:12,
} as const;
export function domainCastInterval(fireRate: number): number {
  return Math.max(DOMAIN.deploy, DOMAIN.castInterval / (fireRate / DOMAIN.baseFireRate));
}

/** Per-level successful black-hole formation hits, not cumulative totals. */
export const DOMAIN_XP=[8,12,18,24,32,42,54,68,84,102,122] as const;
export const DOMAIN_UNLOCK_LEVELS={slash:4,void:5} as const;
export const DOMAIN_UPGRADE_STATS={
  radius:1.15,pull:1.25,duration:.6,extensionRadius:1.15,extensionSlow:.05,
  horizonRadius:1.1,horizonSlow:.1,confluencePull:1.5,
} as const;
export const DOMAIN_MILESTONES=[
  {id:'slash',name:'斩击领域',minLevel:DOMAIN_UNLOCK_LEVELS.slash,desc:'领域和黑洞每 0.1 秒斩击圈内所有敌人。多个普通领域重叠时，同一轮每个目标只挨一刀。伤害数字每 0.3 秒合并显示一次'},
  {id:'void',name:'无量空处',minLevel:DOMAIN_UNLOCK_LEVELS.void,desc:'敌人在圈内停留一会儿就会过载，短暂停止行动和牵引，恢复后可再次过载。普通领域的持续伤害提高。连续停滞时长递减，首领免疫停滞'},
] as const;
export const DOMAIN_RANDOM_UPGRADES=[
  {id:'radius',name:'奇点半径',minLevel:2,desc:'普通领域与黑洞半径 +15%'},
  {id:'pull',name:'引力增幅',minLevel:2,desc:'普通领域与黑洞牵引 +25%，黑洞追向敌群的速度从每秒 24 像素提高到 30 像素'},
  {id:'duration',name:'视界扩张',minLevel:6,desc:'黑洞多持续 0.6 秒，基础时长从 1 秒提高到 1.6 秒'},
  {id:'projection',name:'质量投射',minLevel:6,desc:'领域、连斩与黑洞伤害 +20%，生命压缩除外'},
  {id:'extension',name:'领域延展',minLevel:3,desc:'普通领域半径 +15%，减速 +5 个百分点'},
  {id:'horizon',name:'事件视界',minLevel:6,desc:'普通领域与黑洞减速 +10 个百分点，黑洞半径 +10%'},
  {id:'ember',name:'奇点余烬',minLevel:7,desc:'黑洞自然消失后，留下持续 1.2 秒的余烬，保留黑洞 40% 的持续伤害与牵引'},
  {id:'confluence',name:'引力汇流',minLevel:9,desc:'三个领域收拢时牵引力 ×1.5。两个普通领域重叠时，第二份持续伤害从 60% 提高到 80%。同一轮连斩仍只命中一次'},
  {id:'terminal',name:'终末奇点',minLevel:11,desc:'黑洞自然消失时，再造成 120% 攻击伤害的引力爆发，不会暴击'},
] as const;
export const DOMAIN_UPGRADES=[...DOMAIN_MILESTONES,...DOMAIN_RANDOM_UPGRADES] as const;
export type DomainUpgradeId=typeof DOMAIN_UPGRADES[number]['id'];
export const DOMAIN_TALENT_NAMES=['引力核心','坍缩理论','静滞增幅','裂界增幅','禁锢','引力护盾','逃逸速度',
  '质量回收','重力碾压','绝对引力','回响奇点','视界共振','质量聚焦','奇点步','质量虹吸'] as const;
export type DomainTalentName=typeof DOMAIN_TALENT_NAMES[number];

/** Per-entity immutable combat/art snapshot; never reads live upgrades after birth. */
export interface DomainSnapshot {
  damage:number;level:number;power:number;M:number;range:number;
  fieldR:number;fieldLife:number;fieldSlow:number;fieldPull:number;
  holeR:number;holeLife:number;holeSlow:number;holePull:number;holeMove:number;collapsePull:number;
  armorPen:number;cards:readonly DomainTalentName[];upgrades:readonly DomainUpgradeId[];
  attacker:Readonly<CombatStatsSnapshot>;
  bossAttacker:Readonly<CombatStatsSnapshot>;
  stunnedAttacker:Readonly<CombatStatsSnapshot>;
}
export interface GravityField extends Point {
  id:number;age:number;life:number;tick:number;stats:DomainSnapshot;
  fromX:number;fromY:number;
}
export interface DomainHole extends Point {
  id:number;age:number;life:number;tick:number;slash:number;pulse:number;
  extension:number;stats:DomainSnapshot;
  seek?:Point&{target:Enemy;nextAt:number};
}
export interface DomainResidual extends Point {
  id:number;age:number;life:number;tick:number;stats:DomainSnapshot;
}
export interface DomainVortex extends Point {
  age:number;life:number;M:number;
}
export interface DomainEffect extends Point {
  id:number;kind:'birth'|'terminal'|'slash'|'voidExpansion'|'stun'|'overload'|'bind'|'shield'|'siphon';
  age:number;life:number;radius:number;target?:Enemy;angle?:number;
}
export interface DomainWeaponState {
  level:number;xp:number;upgrades:DomainUpgradeId[];
  nextId:number;castCd:number;
  deployment:(Point&{age:number})|null;
  fields:GravityField[];
  /** 本步牵引名单。普通场记录约束行走的中心，其余牵引仅保留聚怪间距。 */
  fieldPullCenters:Map<Enemy,Point|null>;
  /** Focus is independent of the captured list used for control, shields and mass. */
  collapse:(Point&{age:number;fromAge:number;target:Enemy|null;targets:Enemy[];stats:DomainSnapshot})|null;
  collapseLockedUntil:number;blackHole:DomainHole|null;remnant:DomainResidual|null;vortex:DomainVortex|null;
  fieldSlash:number;slashSequence:number;refundUsed:number;
  slashNumbers:Map<Enemy,{amount:number;x:number;y:number;until:number}>;
  voidTitleAt:number;
  shield:number;shieldUntil:number;escapeUntil:number;escapeBonus:number;dashReadyAt:number;hurtUntil:number;
  effects:DomainEffect[];soundAt:Map<DomainSoundId,number>;
}
export function createDomainState():DomainWeaponState {
  return {level:1,xp:0,upgrades:[],nextId:1,castCd:0,deployment:null,fields:[],fieldPullCenters:new Map(),collapse:null,
    collapseLockedUntil:0,blackHole:null,remnant:null,vortex:null,fieldSlash:0,slashSequence:0,refundUsed:0,
    slashNumbers:new Map(),voidTitleAt:-1000,
    shield:0,shieldUntil:0,escapeUntil:0,escapeBonus:0,dashReadyAt:0,hurtUntil:0,effects:[],soundAt:new Map()};
}
export const domainHas=(s:DomainSnapshot,name:DomainTalentName)=>s.cards.includes(name);
export const domainUpgrade=(s:DomainSnapshot,id:DomainUpgradeId)=>s.upgrades.includes(id);
export const domainXpNext=(level:number)=>level>=DOMAIN.maxLevel?0:DOMAIN_XP[Math.max(0,level-1)];
