---
name: pixel-rogue-damage-trace
description: 只读解读《像素秘境》现行伤害系统，沿源码复算玩家或怪物的一击，核对属性加成、防御、护盾、实际掉血与战报差异。适合解释当前机制与查证说明，不负责修改玩法。
---

# Pixel Rogue 伤害系统解读

先核对当前分支、版本和相关未提交修改。按项目要求应用[战斗内容接入](../pixel-rogue-combat/SKILL.md)的来源与消费者核对方法，已读则沿用。用[系统总览](../../../docs/combat-system-current.md)理解分层，在[覆盖清单](../../../docs/combat-coverage.md)定位攻击与目标，按[接入指南第 2 节](../../../docs/combat-numerics-agent-guide.md)找到负责文件。以当前调用和实际消费为证据。只读解读不运行构建、不刷新清单、不修改存档或工程。

[战斗数值推演](../pixel-rogue-numerics/SKILL.md)复用正式规则。按问题选 `hit` 出伤、`incoming` 受击、`heal` 回复、`growth` 成长、`card` 选卡、`rest` 休整、`target` 目标或 `run` 整局。受控推演不能代替自然试玩。

## 锁定一笔伤害

先确定攻击方、目标、武器或怪物动作、主伤或派生、波次与难度。区分询问单次命中、每跳、每秒、整波或整局。缺少条件时说明假设或给出分支结果。沿问题选择下列入口，文件简称相对于 [src/game/core](../../../src/game/core)，数据位于 [src/game/data](../../../src/game/data)。

| 问题 | 查证路径 |
|---|---|
| 属性能否获得，面板数字从哪来 | 从 `stats.ts`、`levelGrowth.ts`、武器升级和天赋配置查到抽取条件、`TalentSystem.canOffer`、学习与重算。属性卡查 `growth/AttributeOffers`、`growth/AttributeProjection` 和 `attributeStatSources`。用 `StatModel`、`StatKeyedMap`、`applyTalentStatProjection`、`applyPlayerCombatSources` 对照实体和 [StatsPanelUI](../../../src/ui/StatsPanelUI.ts)。区分候选过滤与实际硬顶、人物等级与武器等级、字段存在与有可获得来源。机制型天赋还要追踪系统读取的开关 |
| 怪物实际防御或攻击 | 从 `enemies.ts`、`boss.ts` 追到 `EnemyStatSources`、`EnemySystem.spawnEnemy` 及难度、波次、精英和首领状态。图鉴基础值不能代替战场实体。怪物出招另查行为、接触、弹丸或地面调用 |
| 哪些增伤、防御生效 | 从 [attackProfiles](../../../src/game/data/attackProfiles.ts) 找到具体调用，追踪 `withDamageType` 等动态覆盖。核对 `type`、`form`、`features`、材质弱点、`skillId`、统计来源 `src`。查 `DamageMath` 及武器系统中已计入的原伤倍率，在 `CombatStats` 核对快照时机、破甲、穿甲和穿抗。按 [damageTypes](../../../src/game/data/damageTypes.ts) 与 `DamageSystem.calculateDamage` 复核增伤、暴击、防御、通用减伤和精度 |
| 敌人最终掉多少血 | 查 [CombatSystem](../../../src/game/core/CombatSystem.ts) 的 `hurtEnemy`，分清方向格挡、各分量的 `inheritBonuses`、`shareCritical` 共暴与附加 `trueFraction` 特例。沿 [EnemyDamageApplication](../../../src/game/core/EnemyDamageApplication.ts) 的 `resolveEnemyHitDamage` 查难度和首领倍率，回到 `hurtEnemy` 看反应留血、HP 应用、阶段同步和死亡处理 |
| 玩家为何没有掉血或掉血不同 | 从实际攻击调用侧核对冲刺、受击冷却与命中条件，再查 `CombatSystem.damagePlayer` 的无敌、闪避、次数盾、浮点防御、数值盾、免死和受伤统计。数值盾吸收防御后的伤害。无其他修正时，100 物理经 50 甲减至 50，数值盾 50 全挡，实损 0，保护 0.6 秒。真实伤害绕过护甲、抗性和通用减伤，仍检查盾与无敌 |
| 飘字、战报、吸血为何不同 | 分列原伤、计算器结果、最终应用量、实际生命损失 `effectiveHpLoss`。普通 `hurtEnemy` 路径的 `runHighestHit` 记录在最终倍率和反应留血前，例如 60 乘最终倍率 0.8 结算 48，剩余生命 30 则有效扣血 30、溢出 18。吸血另查武器预算。沿 `GameCore` 到 [damageReport](../../../src/ui/damageReport.ts)，两账各用自己的总量作分母，分母为零不显示占比，旧档缺失有效账时沿用旧结算 |

## 易混的分支

- **照射与灼烧**。在 `LaserSystem` 复核连续 `hit` 的浮点累积和共享暴击窗口。`dot` 保留浮点且禁暴。区分 `applyEnemyDotDamage` 的公共路径与 `MissileCombat` 余烬等通过 `hurtEnemy` 的路径，分别查方向格挡、最高一击和死亡处理。`hurtEnemy` 以非 `dot` 且未设 `noOnHit` 判定命中触发资格。暴击另查 `noCrit`、预设结果和概率，`noChain` 无统一读取。
- **太刀「神速」**。在 `KatanaUltimate.TimeCut` 分开看 `record` 和 `settle`。最高一击取单次候选，收招显示的合计不能充当一次命中。
- **黑洞形成**。在 `DomainSystem` 找 `domainBirth` 及其 `components`，逐项查引力主爆、按当前生命计算的真实压缩的计入基数、增伤继承与防御，再看同次扣血。生命比例只描述基数。牵引免疫另查控制逻辑。
- **名称与分类**。沿 `MissileCombat` 查普通弹和离子弹的运行时属性，余烬另算。检查 `types.ts` 与计算器实际读取的字段，特征由 `features` 声明，同一条匹配多个特征只算一次。`DamageRequest.tags` 元数据本身不触发增伤。若问将来怎样设计，再参考[伤害设计](../pixel-rogue-damage-design/SKILL.md)，明确区分已选方向与当前行为。

先用玩家能理解的话给结论，再给出关键函数和一条可以复算的例子，可对照[系统总览第 6 节](../../../docs/combat-system-current.md)。标明哪些结论来自源码、哪些来自带假设的演算、哪些仍需实机验证。说明与源码不一致时列明差异，保持只读。
