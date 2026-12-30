import { isKatanaRun } from "../data/katanaRework";
/** 现役职业天赋、角色成长与属性点共用一次投影。血瓶成长来自持久状态。 */
import { ATTRIBUTE_CAPS, clampLifesteal } from "../data/attributeBalance";
import { statBase } from "../data/stats";
import { WARRIOR_BALANCE } from "../data/warriorBalance";
import { KEYED_STAT_FAMILIES, resolveStats, type StatModifier } from "./StatModel";
import { levelGrowthFor, levelGrowthSteps, type LevelGrowth } from "../data/levelGrowth";
import type { TypeDamageBonusModifier } from "./StatKeyedMap";
import { applyPlayerCombatSources, type PlayerKeyedStatSource } from "./PlayerCombatSources";
import type { Player, Profession, WarriorStyle, MageWeapon } from "./types";

/** 十三张已迁移卡（C1/C2）+ 两张生命卡（C3-A）的来源贡献：标量区（含 attack 与五字段 final）+ 类型化火雷增伤区 */
export interface TalentStatContribution {
  scalars: StatModifier[];
  typeDamageBonus: TypeDamageBonusModifier[];
}

/**
 * C3-A：GameCore 实例级持久属性来源（契约 v1.2 §5.1/§10.8）。
 * 非 Player 字段（不进实体序列化，先例 GameCore.potionGrow）；
 * resetGame 重置、startNextWave 保留；满血血包成功转化时累计。
 * 作为 maxHp 解析的 **base 增量**（statBase().maxhp + potionMaxHpGrow）参与
 * StatModel——只计入一次，绝不重复作为 flat 修饰符（变异④的咬合点）。
 */
export interface PersistentStatSources {
  readonly potionMaxHpGrow: number;
  /** 显式传入的是当前等级累计值（含节点），缺省沿用旧逐级表。 */
  readonly growthTotal?: LevelGrowth;
}
const ELEMENT_TDB_KEYS = ["fire", "lightning"] as const;

export function talentStatModifiers(
  picks: readonly string[],
  persistent: PersistentStatSources,
  warriorStyle: WarriorStyle = "katana",
): TalentStatContribution {
  if (persistent.potionMaxHpGrow < 0)
    throw new RangeError(
      `potionMaxHpGrow 不能为负，收到 ${persistent.potionMaxHpGrow}`,
    );
  const scalars: StatModifier[] = [];
  const typeDamageBonus: TypeDamageBonusModifier[] = [];
  for (const name of picks) {
    switch (name) {
      case "快速装填": // 穿透 +1，穿透伤害 50% → 80%（不再改变强化弹节奏）
        scalars.push(
          {
            sourceId: "天赋:快速装填",
            stat: "pierce",
            stage: "flat",
            value: 1,
          },
          {
            sourceId: "天赋:快速装填",
            stat: "pierceFalloff",
            stage: "flat",
            value: 0.3,
          },
        );
        break;
      case "超载装填": // 穿透 +1，穿透后伤害最低 30%（不再改变强化弹节奏）
        scalars.push({
          sourceId: "天赋:超载装填",
          stat: "pierce",
          stage: "flat",
          value: 1,
        });
        break;
      case "长弓": // 射程 +15%
        scalars.push({
          sourceId: "天赋:长弓",
          stat: "attackRange",
          stage: "final",
          value: 1.15,
        });
        break;
      case "短弓": // 射程 −10%，攻速 +20%
        scalars.push(
          {
            sourceId: "天赋:短弓",
            stat: "attackRange",
            stage: "final",
            value: 0.9,
          },
          {
            sourceId: "天赋:短弓",
            stat: "fireRate",
            stage: "final",
            value: 1.2,
          },
        );
        break;
      case "距离即收益": // 开关：发射时按目标距离占射程比例追加伤害
        scalars.push({
          sourceId: "天赋:距离即收益",
          stat: "distanceDmg",
          stage: "flat",
          value: 1,
        });
        break;
      // 「双段疾冲」（射手机动槽）的声明在下方 C3-C 段
      case "疾行": // 冲刺距离 +25%；冲刺后的射速窗口是运行时状态
        scalars.push({
          sourceId: "天赋:疾行",
          stat: "dashDistMul",
          stage: "final",
          value: 1.25,
        });
        break;
      case "铁壁": // 大剑护盾链 L1：+1 盾容量
      case "碎盾反震": // 大剑护盾链 L2：+1 盾容量
      case "重壁": // 大剑护盾链 L3：+1 盾容量（满链最多 3）
        scalars.push({
          sourceId: `天赋:${name}`,
          stat: "shieldMax",
          stage: "flat",
          value: 1,
        });
        break;
      case "双段疾冲":
        scalars.push({
          sourceId: "天赋:冲刺充能+1",
          stat: "dashChargeLv",
          stage: "flat",
          value: 1,
        });
        break;
      // 战士「连闪」（共享 t0）：冲刺充能 +1 次、冷却封顶到 1.6s。
      // 大剑基础 1.8s → 减 0.2s；太刀基础已是 1.6s → 不增不减。
      case "连闪": {
        const baseDash = WARRIOR_BALANCE.styles[warriorStyle].dashMax;
        const reduction = Math.min(
          0,
          WARRIOR_BALANCE.lianShan.cdTarget - baseDash,
        );
        scalars.push(
          {
            sourceId: "天赋:连闪",
            stat: "dashChargeLv",
            stage: "flat",
            value: 1,
          },
          {
            sourceId: "天赋:连闪",
            stat: "dashMax",
            stage: "flat",
            value: reduction,
          },
        );
        break;
      }
      case "不屈战魂": // 大剑反击链 L3：nd=1（max 1）
        // 保持数字 0/1 形状；ndUsed 属运行状态不在本表
        scalars.push({
          sourceId: "天赋:不屈战魂",
          stat: "nd",
          stage: "flat",
          value: 1,
        });
        break;
      default: // 未迁移批次的天赋不进属性表（仍由 talent.f 重放，不在此维护张数）
        break;
    }
  }
  return { scalars, typeDamageBonus };
}

/** 重算只恢复常驻数值。获得时的加盾由 OnAcquireEffects 单独处理。 */
export function applyTalentStatProjection(
  p: Player,
  persistent: PersistentStatSources,
  /**
   * S1：非天赋来源的修饰符（目前是属性强化，见 `core/AttributeSources.ts`）。
   * **必须在下述同一次 resolveStats 里合并**，不能另起一次投影——否则后写的
   * 一方会覆盖前一方算出的字段（recompute 先重置再投影，两次投影等于互相抹）。
   * 顺序上排在天赋修饰符之后：不同 stage 之间顺序无关（flat 求和、percent
   * 求和、final 连乘是分区计算），只有同 stage 的 final 连乘顺序会影响浮点
   * 末位，而属性设计上以 flat/percent 为主，不受影响。
   */
  externalModifiers: readonly StatModifier[] = [],
  /**
   * S3：职业基础形态。base 由 `statBase(prof)` 给出——法师的
   * fireRate（施法速度）与 attackRange（施法距离）与射手不同。
   * 省略时按射手，保持既有调用与测试的默认行为。
   */
  prof: Profession = "shooter",
  warriorStyle: WarriorStyle = "katana",
  mageWeapon: MageWeapon = "arcane",
  /** 键控来源与标量在同次重建中投影；失效时保留 ownedKeys 并清空 modifiers。 */
  keyedSources: readonly PlayerKeyedStatSource[] = [],
): void {
  if (externalModifiers.some((modifier) => KEYED_STAT_FAMILIES.some((family) => family === modifier.stat)))
    throw new TypeError("键控属性必须通过 keyedSources 声明 key 和所有权");
  const base = statBase(prof, warriorStyle, mageWeapon);
  const { scalars, typeDamageBonus } = talentStatModifiers(
    p.picks,
    persistent,
    warriorStyle,
  );
  // v149：等级自动成长与属性点同一次解析，避免 recompute 覆盖或双写。
  const growth = persistent.growthTotal ?? levelGrowthFor(prof, mageWeapon, warriorStyle);
  const growthSteps = persistent.growthTotal ? 1 : levelGrowthSteps(p.lvl);
  const growthModifiers: StatModifier[] = [];
  if (growth && growthSteps > 0) {
    growthModifiers.push({
      sourceId: "levelGrowth",
      stat: "maxHp",
      stage: "flat",
      value: growth.maxHp * growthSteps,
    });
    if (growth.attack !== undefined)
      growthModifiers.push({
        sourceId: "levelGrowth",
        stat: "attack",
        stage: "flat",
        value: growth.attack * growthSteps,
      });
    if (growth.critChance !== undefined)
      growthModifiers.push({
        sourceId: "levelGrowth",
        stat: "critChance",
        stage: "flat",
        value: growth.critChance * growthSteps,
      });
    if (growth.domainValue !== undefined)
      growthModifiers.push({
        sourceId: "levelGrowth",
        stat: "domainValue",
        stage: "flat",
        value: growth.domainValue * growthSteps,
      });
    if (growth.fireRate !== undefined)
      growthModifiers.push({
        sourceId: "levelGrowth",
        stat: "fireRate",
        stage: "percent",
        value: growth.fireRate * growthSteps,
      });
    if (growth.defense !== undefined)
      growthModifiers.push({
        sourceId: "levelGrowth",
        stat: "defense",
        stage: "flat",
        value: growth.defense * growthSteps,
      });
    if (growth.lifesteal !== undefined)
      growthModifiers.push({
        sourceId: "levelGrowth",
        stat: "lifesteal",
        stage: "flat",
        value: growth.lifesteal * growthSteps,
      });
  }
  const resolved = resolveStats({
    base: {
      attack: base.damage,
      ...(prof === "mage" && mageWeapon === "domain" ? {domainValue: 100} : {}),
      tough: base.tough,
      // S5：闪避 base = 0；来源为属性池「闪避」
      dodge: base.dodge,
      critChance: base.crit,
      critMultiplier: base.critMul,
      // S1：射程 base = 数据层 130（此前是 AttackSystem 硬编码；无来源时
      // 写回 130，与硬编码行为等价）
      attackRange: base.attackRange,
      ...(prof === "warrior"
        ? { defense: base.defense ?? 0, lifesteal: base.lifesteal }
        : {}),
      // C3-A：maxHp base = 数据层初始值 + 实例级血包永久成长（持久来源仅在此
      // 计入一次；生命卡贡献为 flat 修饰符，非 base）
      maxHp: base.maxhp + persistent.potionMaxHpGrow,
      // C3-B：护盾容量 base = 数据层初始值 0，recompute 经 Object.assign
      // 重置后由本投影全量解析，无来源时写回 base 值
      shieldMax: base.shieldMax,
      dashLv: base.dashLv,
      dashMax: base.dashMax,
      dashChargeLv: base.dashChargeLv,
      nd: base.nd,
      // C2-B：五字段 base = statBase 数据层初始值（fireRate 2.2 / speed 62 /
      // magnet 36 / boltDmgMul 1 / area 1），recompute 经 Object.assign 重置
      // 后由本投影全量解析，无来源时写回 base 值
      boltDmgMul: base.boltDmgMul,
      fireRate: base.fireRate,
      moveSpeed: base.speed,
      magnet: base.magnet,
      area: base.area,
      // S2：射手基础穿透衰减（0.5）与冲刺距离倍率（1）必须进 base，
      // 否则 final/flat 修饰符从 0 起算（0.5 被算成 0.3、1.25 被算成 0）。
      // 这两键没有任何旧卡写入，因此进 base 不会覆盖 f 的结果。
      pierceFalloff: base.pierceFalloff,
      dashDistMul: base.dashDistMul,
    },
    // S1：天赋修饰符在前、外部（属性）修饰符在后，同一次解析完成
    modifiers: externalModifiers.length
      ? [...scalars, ...externalModifiers, ...growthModifiers]
      : [...scalars, ...growthModifiers],
  });
  p.tough = resolved.tough ?? 0;
  p.dodge = resolved.dodge ?? base.dodge;
  p.crit = resolved.critChance ?? base.crit;
  p.critMul = resolved.critMultiplier ?? base.critMul;
  p.maxhp = resolved.maxHp ?? base.maxhp + persistent.potionMaxHpGrow;
  // C3-B：shieldMax 解析结果写回既有字段（每级 flat +1，整数精确）；shield/
  // shieldCd 不在此写回（RuntimeState，见函数说明与 RuntimeStateProtection）
  p.shieldMax = resolved.shieldMax ?? base.shieldMax;
  p.dashLv = resolved.dashLv ?? base.dashLv;
  p.dashMax = resolved.dashMax ?? base.dashMax;
  p.dashChargeLv = resolved.dashChargeLv ?? base.dashChargeLv;
  p.nd = resolved.nd ?? base.nd;
  // C2-A：attack 解析结果写回既有 damage 字段（base=statBase().damage，
  // final 区按 picks 顺序连乘——与旧 f 重放运算序列逐位一致）
  p.damage = resolved.attack ?? base.damage;
  if (prof === "mage" && mageWeapon === "domain")
    p.domainValue = Math.min(ATTRIBUTE_CAPS.domainValue, Math.max(100, resolved.domainValue ?? 100));
  else delete p.domainValue;
  // C2-B：五字段解析结果写回既有 Player 字段（speed 字段 = moveSpeed StatId）
  p.boltDmgMul = resolved.boltDmgMul ?? base.boltDmgMul;
  // 属性硬顶：攻速/移速按本职业基础值封顶；临时 Buff 在消费点乘算，不在此投影内
  p.fireRate = Math.min(
    resolved.fireRate ?? base.fireRate,
    base.fireRate * ATTRIBUTE_CAPS.fireRateMul,
  );
  p.speed = Math.min(
    resolved.moveSpeed ?? base.speed,
    base.speed * ATTRIBUTE_CAPS.moveSpeedMul,
  );
  p.magnet = resolved.magnet ?? base.magnet;
  p.area = resolved.area ?? base.area;
  // 回充效率无来源时保持缺省；重算与移除来源时不能残留上一轮投影。
  if (resolved.laserRechargeEfficiency !== undefined)
    p.laserRechargeEfficiency = Math.min(
      Math.max(0, resolved.laserRechargeEfficiency),
      ATTRIBUTE_CAPS.laserRechargeEfficiency,
    );
  else delete p.laserRechargeEfficiency;
  const range = resolved.attackRange ?? base.attackRange;
  // 百分比连续相加可能在上限前留下浮点尾差，避免再次抽到零收益卡。
  p.attackRange = isKatanaRun({ prof, warriorStyle }) && range >= ATTRIBUTE_CAPS.katanaRange - 1e-9
    ? ATTRIBUTE_CAPS.katanaRange : range;
  // S2 射手池：核心/距离/机动三个槽位的标量。
  if (resolved.pierce !== undefined) p.pierce = resolved.pierce;
  if (resolved.pierceFalloff !== undefined)
    p.pierceFalloff = resolved.pierceFalloff;
  if (resolved.multishot !== undefined) p.multishot = resolved.multishot;
  if (resolved.distanceDmg !== undefined)
    p.distanceDmg = resolved.distanceDmg;
  if (resolved.dashDistMul !== undefined)
    p.dashDistMul = resolved.dashDistMul;
  if (resolved.lifesteal !== undefined) p.lifesteal = resolved.lifesteal;
  if (resolved.regen !== undefined) p.regen = resolved.regen;
  // 全局增伤进入战斗快照前必须投影；只写已有来源，保留缺省字段形状。
  if (resolved.globalDamageBonus !== undefined)
    p.globalDamageBonus = resolved.globalDamageBonus;
  p.lifesteal = clampLifesteal(p.lifesteal);
  p.regen = Math.min(p.regen, ATTRIBUTE_CAPS.regen);
  // defense 无 base（键缺席 = 0），有来源才出现——与旧 f 的键存在性一致
  if (resolved.defense !== undefined) p.defense = resolved.defense;
  else delete p.defense;
  // 保留历史火/雷键所有权；新增抗性/类型/形式/技能来源通过同一映射投影接入。
  applyPlayerCombatSources(p, [
    { stat: "typeDamageBonus", ownedKeys: ELEMENT_TDB_KEYS, modifiers: typeDamageBonus },
    ...keyedSources,
  ]);
}
