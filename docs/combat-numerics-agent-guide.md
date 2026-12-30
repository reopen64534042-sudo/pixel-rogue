# Pixel Rogue 战斗内容接入指南（Coding Agent）

> v340 · 2026-12-30。[战斗数值推演](../.agents/skills/pixel-rogue-numerics/SKILL.md)复用正式规则。按问题选 `hit` 出伤、`incoming` 受击、`heal` 回复、`growth` 成长、`card` 选卡、`rest` 休整、`target` 目标或 `run` 整局。受控推演不能代替自然试玩。解释当前机制用[伤害系统解读](../.agents/skills/pixel-rogue-damage-trace/SKILL.md)，评审分类、特征与构筑方向用[伤害设计](../.agents/skills/pixel-rogue-damage-design/SKILL.md)。仅讨论或解读时，到方案或证据为止。
>
> 先读 [伤害与防御总览](combat-system-current.md)，再使用仓库 skill [pixel-rogue-combat](../.agents/skills/pixel-rogue-combat/SKILL.md)；新增内容按其 [契约模板](../.agents/skills/pixel-rogue-combat/references/content-contract.md) 明确语义。历史 Foundation / S4 阶段文档不作为当前完整接线表。

> [现有覆盖清单](combat-coverage.md) 从源码生成，包含全部攻击声明/实际受击调用，以及 17 份怪物配置与 18 条图鉴的防御对应。先从该清单定位复用路径，避免全文猜测。

## 1. 新增前必须闭合的链路

```text
来源配置 → 来源适配/StatModel解析 → 实体投影
        → 攻击生成/raw公式 → 战斗快照 → 受击编排/门禁/护盾
        → 纯计算/属性防御 → 最终倍率/HP应用/死亡 → 统计/表现/重置
```

不是每项都需要新增文件；每项都需要说明“复用哪个入口 / 改哪里 / 为什么不适用”。仅加类型、常量或 UI 不能视为完成。

新增武器必须逐攻击/分量明确伤害属性、攻击形式与特征；新增怪物必须明确护甲、各适用元素的抗性/弱点（含明确中性）、材质弱点、通用减伤与独立控制规则。填写项见 [契约 §0](../.agents/skills/pixel-rogue-combat/references/content-contract.md#0-新武器--新怪物的必填声明)。设计中明确中性不等于要求实体新增全部 0 值键。

## 2. 所有权与阅读入口

路径以仓库根目录为准：表中的 core / data 简写位于 src/game/ 下，ui / game/codex 简写位于 src/ 下。按任务读相关行/函数，无需每次全文搜索整个项目。

| 责任 | 权威文件 / 函数 | 消费与联动 |
|---|---|---|
| 公共接口与归属 | core/types.ts：Profession、各武器/流派、Player、Enemy、HitOptions、PlayerHitOptions | 新 ID 接启动、池过滤、重置、UI；DamageSource 独立于 DamageTypeId |
| 玩家基础 | data/stats.ts：statBase(prof, warriorStyle, mageWeapon)；warriorBalance / mageBalance / domain | GameCore.resetGame 与重算投影都要保留正确职业/武器上下文 |
| 人物等级成长 | data/levelGrowth.ts、data/growthRules.ts 的 growthAt / xpRequired | 15、30、40 级节点与逐级成长合并。ProgressionSystem 仅在真实升级时补生命差，读档与重算不补发 |
| 属性卡与休整 | core/growth/AttributeRuntime、AttributeOffers、GrowthLedger；data/growthRules.planRest | 正式休整发完整次数，核对徽记留存、天赋待补、原品质计税、祝福实际收益和 v5 断点。AttributeSystem 保留历史入口与共用目录 |
| 玩家键控来源 | core/AttributeSources.ts：attributeStatSources；core/PlayerCombatSources.ts：applyPlayerCombatSources | 属性选择携带 stat+key；标量/映射同次重建；独立来源声明 ownedKeys，失效时清空 modifiers |
| 属性上限 | data/attributeBalance.ts、core/growth/AttributeProjection.ts | permanentCap 统一常驻上限与停发线，暴击 100%、闪避 65%。仅防护卡护甲给等量三系抗性点 |
| 属性求值 | core/StatModel.ts / StatKeyedMap.ts | base / flat / percent / final；标量白名单与键控映射族；不自动投影实体 |
| 玩家来源/投影 | core/TalentStatSources.ts：talentStatModifiers / applyTalentStatProjection | 合并天赋、属性点、人物成长与实例持久来源，同一次解析；映射键需所有权 |
| 天赋配置与抽取 | data/talents/index.ts 及职业子表；core/TalentSystem.ts | 外部从 data/talents 导入；UPGRADES 总表、canOffer、learnTalent、recompute |
| 获得时效果 / 运行状态 | core/OnAcquireEffects.ts / RuntimeStateProtection.ts | 永久属性、一次性效果、冷却/当前盾层分开；重算不可重播治疗/Buff |
| 伤害属性 | data/damageTypes.ts：DAMAGE_TYPES | DamageTypeId 自动推导；只有策略/标签，不自动赋予状态、来源或 UI |
| 数值公式 | data/combatBalance.ts；core/DamageMath.ts | 新增/修改伤害系数与纯公式在此；各系统负责何时调用、打谁、应用状态 |
| 技能分类声明 | data/attackProfiles.ts：PLAYER / ENEMY / BOSS / HOSTILE_ATTACK_PROFILES | 七武器/派生、怪物技能、旧弹丸/接触/地面全部登记；逐分量明确 type/form/skillId 与可选 features，时变 type 用 withDamageType |
| 静态覆盖核对 | scripts/audit-combat-contracts.mjs；docs/combat-coverage.md | TypeScript AST/类型核对实际入口必填字段、HP扣除和图鉴引用；--write 刷新清单，不执行战斗 |
| 战斗快照 | core/CombatStats.ts：getPlayerCombatStats / getEnemyCombatStats | 发射/引爆/接触/每跳时机；映射复制；破甲/armorPen 与元素抗性穿透在敌方防守快照生效 |
| 纯伤害计算 | core/DamageSystem.ts：calculateDamage | 全局独乘、同组加算、暴击、armor/resistance/none、材质弱点、tough、精度；不碰 HP/RNG/Phaser |
| 通用受击/死亡 | core/CombatSystem.ts：hurtEnemy / damagePlayer / killEnemy / applyFireDot | 盾/闪避/无敌、最终倍率、Boss 同步、击杀掉落、实际损失、统计 |
| 敌方伤害应用 | core/EnemyDamageApplication.ts：resolveEnemyHitDamage / applyEnemyDotDamage / applyEnemyHpDamage | 公共最终承伤与 HP 写入。命中在返回 hurtEnemy 后才做 lethalCap。公共 DoT 包含 Boss 门禁、同步与记账，死亡仍由调用侧处理 |
| 元素状态与反应 | core/ElementSystem.ts / ElementMath.ts；data/elementalMage.ts | 配对元素增伤、冻结/麻痹/DoT；状态不由伤害 type 自动触发 |
| 怪物基础与生成 | data/enemies.ts：ETYPES；core/EnemyStatSources.ts / EnemySystem.spawnEnemy | HP/攻击/速度、防御和攻击增伤三类解析；波次与难度；保留 RNG 顺序 |
| 怪物刷新与精英 | data/enemies.ts、data/waveBatches.ts、core/WaveBatches.ts、core/WaveSystem.ts | w0、主题权重、signature、固定阵容、接批条件、精英批次、词缀、Boss 波次替代 |
| 怪物行为与危险区 | core/EnemyBehaviors.ts / EnemySystem.ts / HostileHazards.ts | behavior、发弹、接触、自爆、行动门禁、危险区所有者与快照；仅配置 dmg 不会创造技能 |
| 难度与 Boss | data/difficulty.ts / boss.ts / combatBalance.ts、core/BossSystem.ts / Simulation.ts | 生成时的 armorAdd 和 damageTakenMul，首领转阶段无敌、冲撞硬直、[收招破绽](boss-three-headed-beast.md#boss-opening)与独立生命曲线。原收招按敌方时间，新增破绽在固定步末按玩家时间更新 |
| 统计与存储 | core/GameCore.ts、ui/damageReport.ts | 本波、整局分别记录结算量和有效扣血。两账各按自己的总量算占比，分母为零留空。旧档缺有效账时保留旧结算，不补造 |
| 显示与图鉴 | ui/GameUI.ts / DomainStats.ts / CodexUI.ts；game/codex/weaponCodex.ts / codexData.ts / CodexSystem.ts | 伤害/防御/成长/技能说明；稳定 ID、记录与解锁；不让 UI 成为战斗来源 |
| 模拟与清理 | core/Simulation.ts / GameCore.resetGame；对应系统清理函数 | 新状态更新、暂停、换波/重开清理；Scene/Renderer 只读表现 |
| 对照工具 | core/StatSheets.ts | shadow 对照，不作为运行时属性权威来源 |

## 3. 根据任务缩小修改范围

### A. 新职业 / 新武器 / 新流派

1. 在 types 和启动/重置路径声明归属；先决定复用职业还是增加 Profession，不根据外观创建伤害类型。
2. 明确人物基础、人物成长、属性点与武器等级成长分别归谁。基础值进入 statBase；持久数值进入来源投影；技能系数进入 combatBalance / DamageMath。
3. 在相关武器系统形成 rawAmount，逐项声明主攻击、附伤、地面效果、反击/召唤等派生攻击的 type / form / features / kind / 精度。
4. 明确快照、暴击/命中/吸血/XP 共享预算；复用 CombatSystem 的 HP 应用，避免新建扣血旁路。
5. 接入 Simulation、GameCore 实例状态与重置；武器私有状态不要偷偷放进 Player 永久属性表。
6. 接池过滤、属性候选上下文、面板/报告、weaponCodex、教程与表现生命周期；只更改此次能力需要的部分。

已有系统入口：

| 玩法 | 数据 / 系统 |
|---|---|
| 强化弹 | data/specialShot.ts；AttackSystem / ProjectileSystem / SpecialSystem。后者保留的旧激光与导弹接口已退役，不计作现役接线遗漏 |
| 激光 | data/laser.ts、talents/laser.ts；LaserSystem；公式 LASER_DAMAGE / DamageMath |
| 导弹 | data/missile.ts、talents/missile.ts；MissileSystem / MissileCombat |
| 元素使 | data/elementalMage.ts、mageBalance.ts、talents/mage.ts；MageSystem / MageProgressionSystem / ElementSystem |
| 领域 | data/domain.ts、talents/domain.ts；DomainSystem；DomainSnapshot 与 DOMAIN_DAMAGE |
| 太刀 | data/warriorBalance.ts、katanaGrowth.ts、katanaRework.ts、talents/warrior.ts，MeleeSystem / WarriorSystem / KatanaShadow / KatanaReturn / KatanaUltimate / KatanaBlades / ShadowUltimate |
| 大剑 | data/warriorBalance.ts、talents/warrior.ts，MeleeSystem / WarriorSystem，剑气与裂地查 updateWarriorWaves |

优先复用对应生命周期和消费者；不要为“统一”把七套玩法全部改写。

### B. 新怪物 / 精英 / Boss

1. ETYPES 明确 hp / dmg / speed / r / xp / spr / w0 / wt，以及护甲、三元素抗性/弱点、tough。缺省可保持中性，但契约中应写明“未配置=0”而不是遗漏设计。
2. 通过 resolveEnemySpawnStats / resolveEnemyDefense / resolveEnemyAttackBonuses 生成实体；映射要复制。基础 dmg 不等于技能最终伤害；每个技能仍需形成 rawAmount。
3. 普通怪加入 WAVE_THEMES 的 weights，检查 w0 / signature。主题权重用于随机批次和图鉴的入池说明，旧字段 wt 不参与抽取。固定阵容另查 data/waveBatches.ts 的 ROSTERS，核对每批普通数、精英、主题保底和整波配额。专属子体和精英不进入普通随机池。分裂与召唤计入全场剩敌，不计入接批用的配额击杀。
4. 行为按 EnemySystem 既有类型分支、EnemyBehaviors 的 behavior 或独立系统接入；明确接触、发弹、爆炸、地面 tick 各自的 type / form / cause / 快照。
5. 对应行动在 attackProfiles 显式声明 type / form / skillId；技能、发弹、接触和地面帮助函数都消费该目录，能表达“雷电近战”等组合。新增弹丸/地面携带 attackProfile，防止派生身份丢失；旧手工构造的兼容缺省仍保留。
6. 核对受击门禁、方向格挡 origin、控制免疫/递减、死亡分裂/召唤、XP/掉落/配额、图鉴/击杀键与素材。
7. Boss 复用波次替代、BossState、转阶段无敌、每次扣血后的 syncBossPhase、独立 HP 成长；不在生成后再次覆盖一份冲突公式。

数值成长与完整怪物清单见 [monster-numerics.md](monster-numerics.md)。不在此重复维护随版本变化的基础值。

### C. 新伤害属性 / 新抗性 / 新防御机制

- 新元素：DAMAGE_TYPES 注册既有策略 → 来源配置/键控解析 → 实体/快照 → 实际攻击 type → 防守方对应抗性 → 面板/图鉴/飘字。frost 和 gravity **已经存在**，不可重新按示例重复注册。
- 抗性是键控映射，不是每元素一个 StatId；family 为 `resistance`，实体字段为 `resistances`，勿混淆单复数。
- 元素抗性穿透由来源参数 `resistancePen` 在敌方防守快照削正抗性；不得通过新增 `resistances` 键或修改实体实现；负抗性保持原值。
- 新类型如果仍用 armor/resistance/none，不在 DamageSystem 加具体类型 switch；若确需第四种策略，需先明确公式及适用对象，再扩展纯计算契约。
- 护盾、闪避、无敌、方向格挡和控制抗性属于编排/状态规则；不能只给 resistances 添加一个键。
- AttributePoint 与 AttrDef 现支持 key：键控候选明确 stat / key / stage，toAttributePoint → attributeStatSources → TalentSystem → PlayerCombatSources 完成投影。来源与显示均需核对，本轮没有新增抗性候选或数值。
- 明确上/下限在哪里执行。当前注册表策略为 armor 的物理、能量、引力不读取元素抗性。材质按特征取最高匹配值，最多 +15%，真实伤害跳过。

### D. 新属性 / 天赋 / Buff

- 标量：StatId → base / 来源修饰符 → resolveStats → 实体投影 → CombatStats 或专属消费者 → UI；白名单新增不等于自动生效。
- 映射：family + key → resolveKeyedMap → 适配器投影/键所有权 → 快照 → 消费者；不要把火/冰/雷分别硬编码成标量属性。
- 属性选择用 attributeStatSources 同时返回 scalars / keyed，不能用仅保留标量的历史 attributeModifiers 接新键控来源。其他来源通过 applyTalentStatProjection 的 keyedSources 或来源表内的公共映射投影接入；学习、重算及来源移除路径都要提供同一权威来源。
- PlayerCombatSources 的 ownedKeys 是稳定所有权声明：来源失效时保留声明、传空 modifiers 才会删旧投影；多个来源同键先合并，未接管的外部键保留。不允许为 armor/none 类型声明无消费的独立抗性。
- 永久来源与属性点、等级成长在同一次投影合成。不要另投影一次覆盖已有来源，也不要在 f 与 Modifier 同时修改相同属性。
- 天赋先确认是“来源表投影”“机制开关由 upCounts/picks 读取”还是现有 f 路径；f 为空不意味着天赋缺实现，必须看消费者。
- 已删除的 legacy 卡仅有兼容空导出，不能因为 TalentStatSources 仍有历史分支就恢复入池。
- 只在获得时发生的治疗/赠盾/Buff 放获得时路径；计时/当前盾/充能放实例运行状态。若重算会清除，补 RuntimeStateProtection；若独立系统持有，核对自身重置。
- 暂时无来源的已声明字段不能向玩家描述为当前可获得能力。

### E. 新 skillDamageBonus

当前包装层已经接通，新增技能按以下链路使用：

```text
合法来源产生 skillDamageBonus[key]
→ 玩家/敌人投影与快照复制
→ 攻击点在 HitOptions / PlayerHitOptions 传 skillId
→ CombatSystem 构造 DamageRequest 自动透传
→ calculateDamage 按 key 消费
```

只声明映射不生效。src / request.origin / tags 不会自动变成 skillId。trueFraction 继承主攻击技能键与暴击结果。components 仅在 shareCritical=true 时共享主段暴击，在 inheritBonuses=true 时默认继承主技能键，也可用分量 skillId 覆盖。inheritBonuses=false 时跳过计算器增伤，原伤中已有的倍率仍在。公共 DoT 入口也可明确传入 skillId，不自动按 src 选择技能键。

## 4. 请求与应用必须保留的规则

| 项目 | 当前约束 |
|---|---|
| 属性解析 | base 有限非负；flat 可负；percent 每项 > -1；final 是倍率且 >0；保留有序运算与聚合溢出报错 |
| 原始伤害 | 有限且 ≥0；已含攻击力的 raw 不再次乘 attack |
| 增伤区 | 全局独乘。属性、形式、特征和普通技能同组加算，匹配同条任一特征只算一次。原伤 100 已有 +60%，斩击兼冲击再命中「斩击或冲击 +20%」得 180 |
| 类型与键 | 未注册 type 抛错；读取自有键，拒绝原型链误读；保持缺省映射/可选字段形状 |
| 精度 | 正式命中、持续伤害和玩家受击都保留浮点，continuous 不决定精度。原伤 1 的物理命中 100 有效护甲，无其他修正时扣 1/3 |
| DoT | dot 禁暴。hurtEnemy 以非 dot 且未设 noOnHit 判定命中触发资格。暴击另查非 dot、noCrit 和预设结果或掷骰，吸血另查 noLifesteal。noChain 无统一读取 |
| 多分量 | 主伤/真实/生命压缩声明 raw 来源、继承区、暴击、穿透；同次应用不能递归命中重复触发死亡/掉落 |
| 方向格挡 | 主段取 HitOptions.origin，缺省取玩家位置。附段优先取 DamageComponent.origin，缺省沿用主段。DamageRequest.origin 是来源字符串。真实伤害和 dot 跳过方向盾，连续 hit 仍检查 |
| 最终倍率 | Enemy.damageTakenMul 与 Boss 状态倍率在应用层；真实/百分比生命/DoT 不得漏乘或重复乘 |
| 无敌与死亡 | 玩家部分门禁在调用方；Boss 转阶段门禁及每次 HP 应用后的阶段同步必须覆盖 |
| 统计 | 最高一击候选 60 经最终倍率 0.8 后结算 48，剩余生命 30 则有效扣血 30、溢出 18。「神速」期间查 KatanaUltimate 的 TimeCut.record / settle，避免合计值冒充单击或再次扣血 |
| 重算/重置 | 来源重建幂等；保留运行态；新局清理本局专属状态，不重播获得效果 |
| 随机/取样 | 不无故改变 RNG 次数/顺序，不静默改变发射/引爆/命中/每跳取样时机 |

元素使灼烧和旧焦土用 applyEnemyDotDamage，旧 applyBurnDot 只作兼容。激光主束是连续 hit，导弹余烬和领域持续伤害是经 hurtEnemy 的 dot。两类 DoT 对最高一击和死亡处理的差异，见[总览第 5、6 节](combat-system-current.md)。

玩家受击先查保护与属性闪避，再查次数盾。按来袭增伤、护甲或抗性、普通减伤和「赌命」易伤结算后，数值盾吸收剩余伤害。全挡不打断抬手。仅 `attributeDodged` 表示属性闪避，兼容字段 `dodged` 还包括免伤和脱离。实损读 `effectiveHpLoss`，战报检查 `hpLoss.fromWave`，不要用旧累计或输出统计的 `effectiveFromWave` 补算。详见[总览第 4 节](combat-system-current.md)。

## 5. 完成记录与验证

- 在对应设计文档或 docs/migration.md 留下契约/差异：来源、消费者、攻击分量、防御、快照/触发预算、重算/重置、显示，以及明确不适用项。小改动记录受影响行即可，不要求复制整张模板。
- 生产实现按当前 AGENTS.md 执行 `npm run typecheck`、`npm run build`、`git diff --check`。这证明编译/构建状态，不能当作自然玩法、性能或平衡验收。
- 战斗路径修改先执行 `node scripts/audit-combat-contracts.mjs`；`--write` 刷新覆盖文档。工具不加载 GameCore、不运行模拟、不生成测试数据；检查当前受击调用是否显式提供非可选且非空的 type/form/skillId，以及 HP 扣除和图鉴引用。它不证明所有运行时机制正确。
- 默认不新增/扩展测试，不运行 Vitest / Playwright；若既有断言因规则变更过期，在迁移记录和获授权的提交说明留痕，等待用户授权的测试批次。此规则覆盖旧文档“必须补测试/基线”的要求。
- 更新拥有该数值的文档，避免 UI、图鉴和说明继续引用旧值；skill 保留接入规则，具体数值留在源码及对应数值文档。
- 生产功能合并前同步 CHANGELOG.md 与 data/changelog.ts；仅文档/skill 整理不制造游戏版本号。
- 提交、推送、PR 与合并按用户对应授权；创建任务分支不代表获准这些操作。
