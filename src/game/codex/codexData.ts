import { UPGRADES, displayTalentTier, talentChain, talentRequirement } from "../data/talents";
import { ETYPES, MONSTER_SKILLS as MS, BULWARK_GUARD, CHARGER_CHARGE, DRUMMER_AURA, ELITE_DRUMMER_AURA, EYE_SLOW, WEB_SHOT } from "../data/enemies";
import { KATANA_TALENT_RENAMES } from "../data/katanaRework";
import { BOSS } from "../data/boss";
import { BOSS_DAMAGE, DOMAIN_DAMAGE } from "../data/combatBalance";
import { domainWeaponMultiplier, eliteAttackMultiplier, eliteNovaMultiplier } from "../core/DamageMath";
import { DOMAIN_LEVEL_GROWTH } from "../data/levelGrowth";
import { difficultyTierConfig } from "../data/difficulty";
import { eliteBatches } from "../data/waveBatches";
import type { Talent } from "../core/types";
import { CODEX_WEAPONS, OTHER_WEAPON_ENTRIES, type CodexWeaponId, type WeaponReferenceKind } from "./weaponCodex";
import { DOMAIN, DOMAIN_UPGRADES, DOMAIN_UNLOCK_LEVELS, DOMAIN_XP } from '../data/domain';
import { DOMAIN_VALUE_GAINS } from '../data/attributeBalance';

/**
 * 图鉴条目模型与静态数据。
 *
 * **id 规则（不得改为下标）**
 * - 天赋：`t:<名字>`。名字是与位置解耦的稳定键，`UPGRADES` 任意重排都不影响历史存档。
 *   实测依据：在索引 5 处插入 1 条新天赋，下标键会错位 36/41 条，名字键 41/41 全命中。
 *   名字键的失效模式是「单条丢失且可修」（改名加 `TALENT_RENAMES` 即可恢复），
 *   下标键的失效模式是「全局静默错位且无法反推」。
 * - 敌人：`e:<ETYPES 键>`；精英用 `e:<spr>_elite`，与绘制层 `` `${spr}_elite` `` 命名一致。
 *
 * **条目由 `UPGRADES` 派生，不手工罗列**：新增天赋自动进入图鉴，
 * 不存在「加了卡忘了加条目」的漏配问题，因此也不需要一致性对照表。
 * 隐藏天赋（`Talent.hidden`）在这一层直接过滤：不生成条目、不显示、不计入分母。
 *
 * 本模块不依赖 DOM / Phaser，可被纯逻辑测试直接引用。
 */
export type CodexCategory = "talent" | "enemy" | 'weapon';

export interface CodexEntry {
  id: string;
  cat: CodexCategory;
  /** Weapon ownership is independent of talent slot/category and persisted ids. */
  weapon?: CodexWeaponId;
  referenceKind?: WeaponReferenceKind;
  name: string;
  desc: string;
  /** 展示图标：天赋复用 `Talent.ico`；敌人不设 emoji，走贴图 */
  icon?: string;
  /** 逻辑贴图名（敌人用）：经 `assetRegistry.spriteImageSrc()` 取图，换贴图零改动 */
  spr?: string;
  /** 关联数据键：天赋 = `UPGRADES.n`，敌人 = `ETYPES` 键 */
  link?: string;
  /** 曾用名：改名后旧存档仍能命中同一条目 */
  aliases?: string[];
  /** 天赋稀有度 0-3，复用 `TIERS` */
  tier?: number;
  /** 天赋分类：按职业池（射手 / 法师 / 战士）。 */
  group?: string;
  /** 职业池归属（shooter / mage / warrior / common）。 */
  prof?: string;
  /** 槽位轴名（核心 / 元素 / 循环 …）。 */
  slot?: string;
  /** 链层级 1/2/3。 */
  layer?: number;
  chainLength?: number;
  requirement?: string;
  /** 变体组 id。 */
  variant?: string;
  elite?: boolean;
  boss?: boolean;
  /** Explicit encounter schedule for elite slots; their config is not a normal spawn pool. */
  spawnWave?: number;
  spawnHint?: string;
  status?: "live" | "planned";
}

export const TALENT_ID_PREFIX = "t:";

export function talentId(name: string): string {
  return `${TALENT_ID_PREFIX}${name}`;
}

/**
 * 天赋改名登记表：旧名 → 现名。
 * 只在天赋改名时追加一行，平时保持为空；旧存档读到旧名会被 `resolveEntryId` 映射到现条目。
 */
export const TALENT_RENAMES: Readonly<Record<string, string>> = KATANA_TALENT_RENAMES;

function aliasesOf(name: string): string[] | undefined {
  const renamed = Object.keys(TALENT_RENAMES).filter(
    (was) => TALENT_RENAMES[was] === name,
  );
  return renamed.length ? renamed : undefined;
}

/**
 * 图鉴分区名（S3）。
 *
 * v165 旧表已删除，图鉴按**职业池**分（射手 / 法师 / 战士）。
 * 槽位轴不作为分区——分区太多（16 个）会让图鉴的 tab 变成噪音；
 * 槽位改为在条目详情里显示。
 */
const PROF_GROUP: Record<string, string> = {
  shooter: "射手",
  mage: "法师",
  warrior: "战士",
};

function talentWeapon(talent: Talent): CodexWeaponId | undefined {
  if (talent.prof === "shooter") return talent.shooterWeapon ?? "charged";
  if (talent.prof === "mage") return talent.mageWeapon ?? "arcane";
  if (talent.prof === "warrior") return talent.warriorStyle;
  return undefined;
}

function talentSlot(talent: Talent, slot = talent.slot): string | undefined {
  const weapon = talentWeapon(talent);
  return [weapon ? CODEX_WEAPONS[weapon].name : undefined, slot].filter(Boolean).join(" · ") || undefined;
}

export const TALENT_ENTRIES: readonly CodexEntry[] = UPGRADES.filter(
  // v165：旧表与退役卡已从 UPGRADES 删除，图鉴同步不再生成条目。
  // 旧存档里的已解锁键仍由 CodexStore 原样保留，不覆盖、不损坏。
  (u) => !u.hidden && !u.retired,
).map(
  (u): CodexEntry => {
    const chain = talentChain(u, UPGRADES);
    return {
      id: talentId(u.n),
      cat: "talent",
      name: u.n,
      desc: u.d,
      icon: u.ico,
      link: u.n,
      aliases: aliasesOf(u.n),
      tier: displayTalentTier(u, UPGRADES),
      group: (u.prof && PROF_GROUP[u.prof]) || u.cat,
      prof: u.prof,
      weapon: talentWeapon(u),
      slot: talentSlot(u, chain?.name),
      layer: chain?.current,
      chainLength: chain?.max,
      requirement: talentRequirement(u),
      variant: u.variant,
      status: "live",
    };
  },
);

export const ENEMY_ID_PREFIX = "e:";

export function enemyId(key: string): string {
  return `${ENEMY_ID_PREFIX}${key}`;
}

/**
 * 敌人条目。
 *
 * 精英条目显式登记：岩石巨兽是 brute 的精英形态，眼魔/祭司有独立基础配置；
 * 三者共用生命 ×5、攻击 ×1.6、移速 ×0.8、半径 ×1.8，且不进入普通刷新池。
 *
 * 数据来源与配置保持一致：基础怪的名称/描述对应 `data/enemies.ts` 的数值与抗性；
 * `spr` 为逻辑贴图名，与绘制层同一套键（精英沿用 `` `${spr}_elite` `` 命名）。
 * 贴图经 `assetRegistry.spriteImageSrc()` 取得，**换贴图时本文件无需改动**。
 */
export const ENEMY_ENTRIES: readonly CodexEntry[] = [
  { id: enemyId("lobber"), cat: "enemy", name: "熔岩投手", spr: "lobber", link: "lobber", status: "live",
    desc: `第${ETYPES.lobber.w0}波解锁。圆形落点预警${MS.lob.windup}秒后造成火焰炮击，爆炸半径${MS.lob.radius}px；留下半径${MS.lob.groundRadius}px、持续${MS.lob.groundLife}秒的火地，每${MS.lob.tick}秒结算。技能冷却${MS.lob.cooldown}秒；保持移动并绕开火地。` },
  { id: enemyId("bulwark"), cat: "enemy", name: "晶甲虫", spr: "bulwark", link: "bulwark", status: "live",
    desc: `第${ETYPES.bulwark.w0}波解锁。正面${Math.round(BULWARK_GUARD.arc*180/Math.PI)}°方向护盾减伤${Math.round((1-BULWARK_GUARD.mul)*100)}%，真实伤害与持续伤害忽略方向护盾；忽略方向护盾不等于忽略护甲。预警${MS.thrust.windup}秒后突进${MS.thrust.distance}px，同一次突进只判一次伤害。结束后护盾关闭${MS.thrust.guardDown}秒。反击流可振断突进，趁落盾反打。` },
  { id: enemyId("tether"), cat: "enemy", name: "缚电水母", spr: "tether", link: "tether", status: "live",
    desc: `第${ETYPES.tether.w0}波解锁。直线预警${MS.tether.windup}秒后，沿锁定方向持续放电${MS.tether.duration}秒；光束长${MS.tether.length}px、宽${MS.tether.width}px，每${MS.tether.tick}秒检查一次。横移出线可躲避，直接受击或硬控制可打断蓄力与持续放电。` },
  { id: enemyId("shooter_elite"), cat: "enemy", name: "飞行眼魔", spr: "shooter_elite", link: "shooter_elite", elite: true, spawnWave: 12, spawnHint: `第 12 波起在普通波第 ${eliteBatches(12)[1]} 批出场`, status: "live",
    desc: `凝视射线预警${MS.gaze.windup}秒，长${MS.gaze.length}px、宽${MS.gaze.width}px；重力塌缩预警${MS.collapse.windup}秒、半径${MS.collapse.radius}px，两者造成雷电伤害，实际受伤后减速${Math.round(EYE_SLOW.factor*100)}%持续${EYE_SLOW.duration}秒。近身时预警${MS.blink.windup}秒后向外闪烁${MS.blink.distance}px。冰霜新星造成攻击×${eliteNovaMultiplier("shooter_elite")}的冰霜伤害。分裂词缀产生普通射手。` },
  { id: enemyId("drummer_elite"), cat: "enemy", name: "战鼓祭司", spr: "drummer_elite", link: "drummer_elite", elite: true, spawnWave: 21, spawnHint: `第 21 波起在普通波第 ${eliteBatches(21)[2]} 批出场`, status: "live",
    desc: `${ELITE_DRUMMER_AURA.radius}px内友军移速+${Math.round((ELITE_DRUMMER_AURA.speedMul-1)*100)}%、伤害+${Math.round((ELITE_DRUMMER_AURA.dmgMul-1)*100)}%，光环同项取最高、不叠加。预警${MS.sonic.windup}秒后释放半径${MS.sonic.radius}px的物理音爆环，经过的友军获得${MS.sonic.rally}秒移速强化。冰霜新星造成攻击×${eliteNovaMultiplier("drummer_elite")}的冰霜伤害。分裂词缀产生普通战鼓手。` },
  {
    id: enemyId("boss_three"), cat: "enemy", name: "三首巨兽", spr: "boss_three", link: "boss_three", boss: true,
    desc: `每 10 波出现。生命降至 ${BOSS.thresholds.map((ratio) => Math.round(ratio * 100) + "%").join(" / ")} 时转阶段，免伤 ${BOSS.transition} 秒并召唤随从。免疫硬控与击退，减速效果减半。反击流可振刀接住冲撞和践踏。冲撞后硬直 ${BOSS.charge.stagger} 秒，承伤 +${Math.round((BOSS_DAMAGE.vulnerability - 1) * 100)}%。吐息结束、第二道霜环或第三轮雷罚落下后露出破绽，${BOSS.openingDuration} 秒内承伤 +${Math.round((BOSS_DAMAGE.openingVulnerability - 1) * 100)}%。贴近可躲霜环。雷罚逐轮锁定，同轮重叠只算一击。贯雷会经随从跳电。随从无经验与掉落，清完才能过波。首领必掉 ${BOSS.reward.chests} 普通宝箱、${BOSS.reward.potions} 血包及 ${BOSS.reward.xpMul} 倍精英经验。`,
    status: "live",
  },
  {
    id: enemyId("slime"),
    cat: "enemy",
    name: "史莱姆",
    desc: "成群直扑而来的近战怪。沿空隙向外移动，避免被夹在墙边。",
    spr: "slime",
    link: "slime",
    status: "live",
  },
  {
    id: enemyId("bat"),
    cat: "enemy",
    name: "蝙蝠",
    desc: "比史莱姆更快，生命较低。留意侧面抢先贴近的蝙蝠，转向前先留好退路。",
    spr: "bat",
    link: "bat",
    status: "live",
  },
  {
    id: enemyId("brute"),
    cat: "enemy",
    name: "岩石兽",
    desc: `皮糙肉厚的近战怪，护甲很高。冰霜与冲击都能打中它的弱点。遇到反击流会蓄力${MS.heavy.windup}秒重击，范围${MS.heavy.radius}px。金色十字出现时可振刀。`,
    spr: "brute",
    link: "brute",
    status: "live",
  },
  {
    id: enemyId("shooter"),
    cat: "enemy",
    name: "射手",
    desc: "保持距离射击的远程怪，能抵抗部分冰霜和雷电伤害，怕穿刺。",
    spr: "shooter",
    link: "shooter",
    status: "live",
  },
  {
    id: enemyId("bomber"),
    cat: "enemy",
    name: "火囊虫",
    desc: "高速逼近后自爆的虫子，火焰抗性高；自毁时不产生掉落。",
    spr: "bomber",
    link: "bomber",
    status: "live",
  },
  {
    id: enemyId("splitter"),
    cat: "enemy",
    name: "裂胶史莱姆",
    desc: "死亡时裂成两只小史莱姆。子体不再分裂，也不掉落经验。留好后续攻击清理子体。",
    spr: "splitter",
    link: "splitter",
    status: "live",
  },
  {
    id: enemyId("splitling"),
    cat: "enemy",
    name: "小史莱姆",
    desc: "裂胶史莱姆死亡后裂出的子体：体型更小、生命更低，不再分裂，也不掉落经验；只由母体生成，不进入随机刷新池。",
    spr: "splitling",
    link: "splitling",
    status: "live",
  },
  {
    id: enemyId("charger"),
    cat: "enemy",
    name: "角兽",
    desc: `沿预警线高速冲锋，一趟只判一次伤害。横移离开路径，反击流也可迎着冲锋振刀。撞墙或冲完后都会硬直 ${CHARGER_CHARGE.stun} 秒，趁机反打。`,
    spr: "charger",
    link: "charger",
    status: "live",
  },
  {
    id: enemyId("drummer"),
    cat: "enemy",
    name: "战鼓手",
    desc: `为 ${DRUMMER_AURA.radius}px 内的友军提供移速 +${Math.round((DRUMMER_AURA.speedMul - 1) * 100)}%、伤害 +${Math.round((DRUMMER_AURA.dmgMul - 1) * 100)}% 的光环。同类光环不叠加，优先击杀能缓解追击压力。`,
    spr: "drummer",
    link: "drummer",
    status: "live",
  },
  {
    id: enemyId("spinner"),
    cat: "enemy",
    name: "织网蛛",
    desc: `锁定位置后蓄力 ${WEB_SHOT.windup} 秒。蓄力时击杀可阻止吐网，网已飞出就得侧移躲开。命中后减速 ${Math.round((1 - WEB_SHOT.slow) * 100)}%，持续 ${WEB_SHOT.duration} 秒。重复命中不叠加、不续时，落空不留网。`,
    spr: "spinner",
    link: "spinner",
    status: "live",
  },
  {
    id: enemyId("burrower"),
    cat: "enemy",
    name: "掘地虫",
    desc: "钻入地下接近玩家，收缩黄圈预告出土位置。反击流可在金色十字亮起时预按振刀，破土时接招。钻地期间不会被自动索敌。",
    spr: "burrower",
    link: "burrower",
    status: "live",
  },
  {
    id: enemyId("brute_elite"),
    cat: "enemy",
    name: "岩石巨兽",
    desc: `近战精英，第4波首次出现。反击流能振刀接住践踏，不能振冰霜新星。${MS.stomp.range}px内触发${MS.stomp.windup}秒践踏预警，半径${MS.stomp.radius}px内造成物理伤害，实际受伤时击退${MS.stomp.knock}px，冷却${MS.stomp.cooldown}秒。生命×5，攻击第4波×${eliteAttackMultiplier(4)}、第8波×${eliteAttackMultiplier(8)}、第12波起×${eliteAttackMultiplier(12)}。冰霜新星造成攻击×${eliteNovaMultiplier("brute")}的冰霜伤害。T0–1 从第${difficultyTierConfig(0).eliteAffixFrom}波起携带词缀，T2–5 提前到第${difficultyTierConfig(2).eliteAffixFrom}波。`,
    spr: "brute_elite",
    link: "brute",
    elite: true,
    spawnWave: 4,
    spawnHint: `第 4 波第 ${eliteBatches(4)[0]} 批，第 8 波第 ${eliteBatches(8)[0]} 批，第 12 波起在普通波第 ${eliteBatches(12)[0]} 批出场`,
    status: "live",
  },
];

/** Readable reference entries; do not add weapon references to saved talent progress. */
export const WEAPON_ENTRIES:readonly CodexEntry[]=[
  ...OTHER_WEAPON_ENTRIES,
  {id:'w:domain',cat:'weapon',weapon:'domain',referenceKind:'overview',prof:'mage',name:'坍缩领域',icon:'✦',group:'法师',slot:'领域武器',status:'live',
    desc:`预判最近可攻击敌人的位置布场。落地时造成伤害，随后每 ${DOMAIN.fieldTick} 秒伤害一次。三个领域收拢成黑洞，开始收拢时圈内敌人算作捕获。收拢持续 ${DOMAIN.collapse} 秒，优先跟随射程内可攻击的首领，其次是捕获的敌人。两次收拢至少间隔 ${DOMAIN.collapseLock} 秒，称为坍缩锁。收拢结束即可布场。已有三场时，第四场赶不及在解锁前落地就优先收拢。黑洞形成时伤敌才加武器经验。`},
  {id:'w:domain-growth',cat:'weapon',weapon:'domain',referenceKind:'mechanic',prof:'mage',name:'领域武器成长',icon:'✦',group:'法师',slot:'武器经验',status:'live',
    desc:`黑洞形成时，爆发让敌人损失生命就得 1 点武器经验。击杀也算，打中多个只计一次。普通领域、后续持续伤害和斩击不计。升级从之后新建的领域和黑洞开始生效。武器 Lv.${DOMAIN_UNLOCK_LEVELS.slash} 解锁斩击领域，Lv.${DOMAIN_UNLOCK_LEVELS.void} 解锁无量空处，其他等级随机获得一项不重复的升级。满级伤害倍率 ×${domainWeaponMultiplier(DOMAIN.maxLevel).toFixed(2)}。每级所需经验为 ${DOMAIN_XP.join(" / ")}。`},
  {id:'w:domain-hole',cat:'weapon',weapon:'domain',referenceKind:'mechanic',prof:'mage',name:'黑洞',icon:'🌀',group:'法师',slot:'领域技能',status:'live',
    desc:`黑洞形成时，引力主爆发和生命压缩同时命中一次，只有主爆发能暴击。用基础伤害乘武器伤害倍率作为基准，主爆发为基准的 ${DOMAIN_DAMAGE.birth} 倍。生命压缩取敌人受击前生命的 ${DOMAIN_DAMAGE.currentHp * 100}%，上限为基准的 ${DOMAIN_DAMAGE.currentHpCap} 倍，造成无视护甲和普通减伤的真实伤害。黑洞初始持续 ${DOMAIN.holeLife} 秒，每 ${DOMAIN.holeTick} 秒造成基准的 ${DOMAIN_DAMAGE.holeTick * 100}% 伤害。以上各项再乘领域效果倍率。黑洞会移向 ${DOMAIN.holeSeekRange} 像素内较密集的敌群，移动不重复触发爆发。`},
  {id:'w:domain-value',cat:'weapon',weapon:'domain',referenceKind:'mechanic',prof:'mage',name:'领域值',icon:'🔮',group:'法师',slot:'独立属性',status:'live',
    desc:`领域值从 ${DOMAIN.valueBase} 起，除以 ${DOMAIN.valueBase} 就是领域效果倍率。人物每升一级，基础伤害 +${DOMAIN_LEVEL_GROWTH.attack}，领域值 +${DOMAIN_LEVEL_GROWTH.domainValue}。白、绿、紫、金属性卡依次增加 ${DOMAIN_VALUE_GAINS.join("、")} 点，合计最高 ${DOMAIN.valueCap} 点。领域值增强伤害、牵引、控制和辅助效果，不增加武器经验，不改变范围、布场间隔、持续时间或收拢冷却。减速、停滞、护盾和回复仍有各自的上限。`},
  ...DOMAIN_UPGRADES.map(u=>({id:`w:domain-${u.id}`,cat:'weapon' as const,weapon:'domain' as const,referenceKind:'upgrade' as const,prof:'mage',name:u.name,icon:'🔮',group:'法师',
    slot:`武器 Lv.${u.minLevel} ${u.id==='slash'||u.id==='void' ? "解锁" : "起可能获得"}`,desc:u.desc,status:'live' as const})),
];
export const CODEX_ENTRIES: readonly CodexEntry[] = [
  ...TALENT_ENTRIES,
  ...ENEMY_ENTRIES,
  ...WEAPON_ENTRIES,
];

const ENTRIES_BY_ID = new Map(CODEX_ENTRIES.map((e) => [e.id, e]));

export function codexEntry(id: string): CodexEntry | undefined {
  return ENTRIES_BY_ID.get(id);
}

/**
 * 存档键 → 当前条目 id。
 * 改名后仍可命中；无法解析（条目已删除或被隐藏）返回 `undefined`，由调用方跳过。
 * `renames` 参数只为测试可注入，生产调用一律使用 `TALENT_RENAMES`。
 */
export function resolveEntryId(
  raw: string,
  renames: Readonly<Record<string, string>> = TALENT_RENAMES,
): string | undefined {
  if (ENTRIES_BY_ID.has(raw)) return raw;
  if (!raw.startsWith(TALENT_ID_PREFIX)) return undefined;
  const current = renames[raw.slice(TALENT_ID_PREFIX.length)];
  if (!current) return undefined;
  const id = talentId(current);
  return ENTRIES_BY_ID.has(id) ? id : undefined;
}

/** 天赋图鉴条目总数（已排除隐藏天赋），用作完成度分母。 */
export const TALENT_TOTAL = TALENT_ENTRIES.length;

/** 敌人图鉴条目总数，用作完成度分母。 */
export const ENEMY_TOTAL = ENEMY_ENTRIES.length;
