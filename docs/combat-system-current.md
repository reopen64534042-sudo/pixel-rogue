# 当前伤害与防御系统

> 2026-12-28 按 v317（`d158f5a`）静态复核了玩家与怪物属性来源、七武器主要攻击、双方受击、伤害统计和下文算例。本文解释此版本源码，不代表实机或平衡验收。原始整理基于 2026-11-01 的 v172（`6c269e2`）和 v173。Combat Foundation v1 保留作设计历史。
>
> 查当前怎么算用[伤害系统解读](../.agents/skills/pixel-rogue-damage-trace/SKILL.md)，讨论未来怎么改用[伤害设计](../.agents/skills/pixel-rogue-damage-design/SKILL.md)。天赋、武器升级技能和属性都可重做。[设计决策](../.agents/skills/pixel-rogue-damage-design/references/decisions.md)单列方向与待定项。
>
> 开发入口有[战斗内容接入](../.agents/skills/pixel-rogue-combat/SKILL.md)、[Agent 接入指南](combat-numerics-agent-guide.md)和[怪物数值表](monster-numerics.md)。[覆盖清单](combat-coverage.md)用于查声明和调用点，实际分类还要看命中时的覆盖及来源能否获得。

**读一击时先问三个问题。** 它由哪些分量组成？每个分量吃哪些增伤和防御？你要核对的是最高一击、战报，还是目标真正失去的生命？第 6 节用一次击杀和一次黑洞形成演算这三者的差别。

## 1. 先区分六个概念

| 概念 | 回答什么问题 | 当前例子 |
|---|---|---|
| 职业 / 武器 / 流派 | 谁在使用哪套玩法 | 射手 + 激光；法师 + 领域；战士 + 大剑 |
| 伤害属性 `type` | 这部分伤害用什么防御公式 | 物理、引力、火焰、冰霜、雷电、真实 |
| 攻击形式 `form` | 哪种形式增伤适用 | `melee / ranged / other`，由攻击明确声明 |
| 统计来源 `src` | 报告把伤害记在哪里 | `laser / missileMain / cast / domain` |
| 结算性质 / 精度 | 是否持续伤害，如何取整 | `hit / dot`；整数命中 / 浮点结算 |
| 状态与控制 | 是否燃烧、冻结、眩晕、牵引 | 各系统显式施加，伤害属性不自动附送 |

因此，“激光”是武器/统计来源，当前实际造成物理远程伤害；“引力”是伤害属性，当前使用护甲策略；“冰霜抗性”只减少冰伤，不自动缩短冻结。

`skillId` 是独立的技能增伤键。比如导弹「弱点破译」的真伤用 `missile:decode` 查技能增伤，却和主弹一起记在 `missileMain`。在[攻击声明](../src/game/data/attackProfiles.ts)中，`AttackProfile` 只有 `type / form / skillId`。当前计算器不读取 `DamageRequest.tags` 来增伤，也没有能量属性、通用爆炸增伤或材质克制表。

## 2. 从属性到扣血的实际分层

1. **找来源**。[职业基础](../src/game/data/stats.ts)与[人物等级](../src/game/data/levelGrowth.ts)决定初始值和每级成长。属性卡查 `AttributeSystem.ATTR_DEFS`，天赋查 `TalentSystem.canOffer`、学习和重算。武器经验另走各武器系统，例如太刀人物升级与太刀武器升级各自生效。
2. **算出实体属性**。`TalentSystem` 学习天赋与重算时都用 [attributeStatSources](../src/game/core/AttributeSources.ts) 将已选属性拆成标量与键控来源，再由 [applyTalentStatProjection](../src/game/core/TalentStatSources.ts) 合并基础、成长、天赋和局内持久来源。标量经 `StatModel` 写入玩家，例如 `attack → damage`、`critMultiplier → critMul`。映射由 `PlayerCombatSources` 和 `StatKeyedMap` 解析。机制型天赋还要找读取 `picks / upCounts` 的系统。怪物生成查第 3 节。
3. **取快照并形成原伤**。武器或怪物动作决定系数、攻击身份和取样时机。[CombatStats](../src/game/core/CombatStats.ts)复制属性映射。例如强化弹保留发射快照，目标生命与防御在命中时取，元素使灼烧按当前玩家属性结算。
4. **检查能否受击**。攻击调用侧与 [CombatSystem](../src/game/core/CombatSystem.ts) 处理无敌、盾、条件修正和暴击判定。送进计算器的每个请求都指定原伤、分类、精度、攻防快照与暴击结果。无普通命中副作用的公共 DoT 入口另见第 5 节。
5. **逐分量算伤害**。[calculateDamage](../src/game/core/DamageSystem.ts) 只做增伤、暴击倍率、防御和精度计算。它不掷骰、不改生命，也不决定是否触发控制。
6. **扣血并记账**。打怪时由 [EnemyDamageApplication](../src/game/core/EnemyDamageApplication.ts) 提供最终承伤和扣血函数，普通命中的留血保护与死亡处理在 `hurtEnemy`。玩家受击走 `damagePlayer`。第 6 节说明结算时点及战报差异。

StatModel **已经用于运行时**的玩家投影和敌人生成；StatSheets 仍是只读 shadow 工具。不能因为文件历史注释写着 S4-A / S4-B，就认为两者都没有运行时消费者。

### 属性怎么合成

```text
有效属性 = (base 按顺序加上各项 flat)
         × (1 + sum(percent))
         × 各项 final（按顺序连乘）
```

`flat +0.04` 可以表达“全局增伤 +4 个百分点”；再由伤害公式乘 `1 + 0.04`。`final=1.2` 表示乘 1.2，并非 +1.2。不能把所有百分号都写成 `percent`，也不能在天赋 f 和来源投影里重复加同一项。

### 伤害怎么算

```text
计算器伤害 = rawAmount
           × (1 + 全局增伤)
           × (1 + 对应伤害属性增伤)
           × (1 + 对应攻击形式增伤)
           × (1 + 对应技能增伤；请求有 skillId 才读取)
           × 暴击倍率
           × 属性防御系数
           × 通用减伤系数
```

原伤由 [DamageMath](../src/game/core/DamageMath.ts) 等按攻击力、目标生命或其他指定基数算出。计算器不会再乘一次快照中的 `attack`。未触发暴击时暴击倍率为 1，缺少对应增伤键时该项增伤为 0。每个分量先独立计算，后续应用另有取整规则。

## 3. 六种伤害属性与防御

注册表：`src/game/data/damageTypes.ts`；参数：`data/combatBalance.ts`；实现：`core/DamageSystem.ts`。

| 属性 | 策略 | 使用的防御 | 是否受 tough 通用减伤 |
|---|---|---|---|
| physical 物理 | armor | 护甲 defense | 是 |
| gravity 引力 | armor | 护甲 defense；不是独立“引力抗性” | 是 |
| fire 火焰 | resistance | resistances.fire | 是 |
| frost 冰霜 | resistance | resistances.frost | 是 |
| lightning 雷电 | resistance | resistances.lightning | 是 |
| true 真实 | none | 绕过上述三种防御 | 否 |

| 防御 | 实际公式 / 含义 | 不能混用的含义 |
|---|---|---|
| 护甲 | 承伤系数 `50 / (50 + max(0, defense))` | 不是直接减固定伤害；不挡三系元素 |
| 元素抗性 | `1 - clamp(res, -0.5, 0.75)` | `0.3` 是 30%；`-0.2` 是对应伤害增加 20% |
| tough 通用减伤 | `1 - clamp(tough, 0, 0.6)`，与属性防御相乘 | 与控制免疫、难度最终减伤分别判定 |
| 护甲穿透 / 破甲 | 敌方快照中的护甲变为 `DEF × (1-破甲比例) × (1-穿透比例)` | 不降低元素抗性；穿透由调用路径提供 |
| 元素抗性穿透 | 敌方快照中的正抗性变为 `max(0, res - pen)`，再走原 floor/cap；负抗性不放大 | 不是护甲穿透；当前来源为元素使「破法」15% |
| 难度承伤倍率 | `Enemy.damageTakenMul`，计算器之外最终乘算 | 真实、百分比生命伤害和 DoT 仍受影响 |
| Boss 状态倍率 | 转阶段无敌；硬直时由 bossDamageTakenMultiplier 提供易伤 | 不应伪装成某一种抗性 |

例如原始伤害 100、无增伤/暴击、目标 DEF=50、火抗=25%、tough=20%：

| 属性 | 属性防御后 | 再乘通用减伤 |
|---|---:|---:|
| 物理 / 引力 | 50 | 40 |
| 火焰 | 75 | 60 |
| 真实 | 100 | 100 |

若额外存在最终承伤倍率 0.8，上表再变为 32 / 48 / 80。此例是公式演算，不是游戏平衡结论；真实伤害也没有绕过最后一层。

### 玩家可以获得哪些属性

当前玩家属性选择有护甲和闪避；战士还有基础护甲及人物等级护甲成长。常规属性候选没有元素抗性、tough、类型/形式/技能增伤条目。Player 和快照“支持字段”，不等于普通玩家“能获得该属性”。

战士近战在未指定穿甲时默认忽略 30% 护甲。元素使「破法」削减 15 个百分点的正元素抗性，灼烧也传入该参数。两者都在受击快照中处理，不永久改动目标。破甲则是目标自身的限时状态。

### 怪物图鉴与战场防御为何会不同

图鉴显示基础配置。[spawnEnemy](../src/game/core/EnemySystem.ts) 读取 `ETYPES` 及[当前难度](../src/game/data/difficulty.ts)，由 [EnemyStatSources](../src/game/core/EnemyStatSources.ts) 分别解析生命、攻击与速度，防御，以及攻击增伤。怪物能造成某种属性的伤害，并不会自动获得对应抗性。

- 已声明 `defense` 的配置从第 9 波起每波额外增加 1.2 护甲，最多增加 24。未声明该字段的配置跳过这部分成长。两者都可能获得难度阶层与深渊的 `armorAdd`。
- 抗性可以为负。护甲、元素抗性与 `tough` 之后还有最终承伤倍率，含难度阶层、深渊和启用时的命运税。首领转阶段无敌，冲锋后硬直另有 1.15 倍易伤。
- 岩石兽与精英岩石巨兽复用 `brute`。17 份基础配置对应 18 条图鉴，逐项查[覆盖清单](combat-coverage.md)和[怪物数值表](monster-numerics.md)。

## 4. 盾、无敌和控制独立处理

**怪物方向盾。** `hurtEnemy` 调用 `enemyGuardMultiplier`，按每个分量的类型与来向修正原伤。入射点用 `HitOptions.origin`，未传时用玩家位置。盾未破且来自正面扇区时生效，真实伤害、`dot` 和与目标同心的攻击跳过。激光主束虽持续照射，仍是 `hit`，会被正面盾减伤。

**玩家受击。** 先查接触、弹丸、危险区等各自对 `hurtCd / dashT` 的检查。进入 `CombatSystem.damagePlayer` 后按命中的分支依次处理。

1. 明镜状态可直接免伤。再查武器专属受伤修正、跃击和居合等免伤窗口、闪避及「赌命」受伤增加。
2. 次数盾 `p.shield` 挡整击。之后按太刀引风护体、元素使、领域的顺序检查各自的数值盾，只把剩余原伤送往后续计算。它们都在护甲、抗性和通用减伤之前。返回值 `shieldUsed: "temporary"` 表示数值盾全挡，不另设临时次数盾。
3. 施法打断、相位和镜像等判定之后，玩家受击按浮点计算且不暴击。真实伤害绕过护甲、抗性与通用减伤，仍可能被无敌、闪避、盾或免死挡住。
4. 太刀「明镜止水」触发时可在致命扣血前保留 1 点生命。扣血与受伤记录之后，才检查「不屈战魂」等死亡分支。两种保护对受伤记录的影响不同。

**控制独立判定。**

- 冻结、眩晕、定身、牵引、击退与元素抗性相互独立。当前不存在统一的“控制抗性属性”自动覆盖各系统；Boss、精英、领域递减等规则由各自系统判定。
- A1 方尖碑的 `arena:obeliskPulse` 以 physical / other 登记。进入光环并蓄满后，经 CombatSystem.applyArenaControl 对碑心 104px 内存活的地面非首领敌人施加 1.2 秒眩晕（与已有 stunT 取较长者），打断常规行动及角兽冲锋。免击退或霜牢目标不移动，其余向外击退 18px。首领本体、地下目标和练习木桩跳过。脉冲不走伤害命中，不触发元素、吸血、命中被动、经验或伤害统计。掉落的成长徽记另走原拾取逻辑。
- 领域的共享控制递减是领域路径自己的状态，不应描述为全游戏所有硬控统一递减。

## 5. 七种武器 / 流派现在如何接入

| 玩法 | 主要伤害属性 / 形式 | 入口与需要保留的边界 |
|---|---|---|
| 强化弹射手 | 物理 / ranged，可转真实 | [ProjectileSystem](../src/game/core/ProjectileSystem.ts) 读取发射快照。当前生命与最大生命附伤分别封顶后并入直击，完全真伤会将合计乘 0.8 再转真实。部分真伤走额外的 `trueFraction` |
| 激光射手 | 物理 / ranged | [LaserSystem](../src/game/core/LaserSystem.ts) 的主束按目标共享暴击窗口，附属束禁暴，武器共享吸血预算。「锁相」提高对锁定目标的伤害，「热穿」减少其后方的贯穿衰减，均未降低护甲 |
| 导弹射手 | 主爆炸物理或离子雷电 / ranged | [MissileCombat](../src/game/core/MissileCombat.ts) 复用齐射快照和主弹暴击。离子转雷只作用于主弹，追击和微型弹仍为物理。余烬为火焰，弱点破译为真实 |
| 元素使 | 火、冰、雷 / other | [MageSystem](../src/game/core/MageSystem.ts) 与 [ElementSystem](../src/game/core/ElementSystem.ts) 分开处理直伤、反应和灼烧。元素大法师的四拍为两个副元素各 ×0.8，再主元素 ×1.3、强化主元素 ×1.6。灼烧用当前攻击基准，不套四拍倍率 |
| 领域师 | 引力 / other，形成时另附真实 | [DomainSystem](../src/game/core/DomainSystem.ts) 给场和洞各取快照。形成时的三份伤害同次扣血，见第 6 节 |
| 太刀战士 | 核心挥砍、居合为物理 / melee | [MeleeSystem](../src/game/core/MeleeSystem.ts) 和 `WarriorSystem` 处理主攻。残影另查 `KatanaShadow` 等模块，三条影路对同一目标共享一次伤害，真身独立。「神速」有延迟结算 |
| 大剑战士 | 核心挥砍、三段斩为物理 / melee | [WarriorSystem.updateWarriorWaves](../src/game/core/WarriorSystem.ts) 处理飞行的剑气和裂地，二者仍按物理近战结算。盾反和反伤各查独立声明 |

### 连续命中和持续伤害走哪条路

- **激光主束**走 `hurtEnemy`，`hit + continuous` 表示保留浮点的命中，仍允许暴击。
- **导弹余烬与领域持续伤害**也走 `hurtEnemy`，但指定 `dot + continuous`，禁暴且无逐跳保底。会经过最高一击比较，由 `hurtEnemy` 处理死亡。领域连斩和形成爆发则是浮点命中。
- **元素使灼烧**走 `applyEnemyDotDamage`，按浮点扣血、同步首领阶段、计入 `dmgBy`，不更新最高一击，死亡由调用侧处理。旧焦土入口也委托该函数。旧 `applyBurnDot` 只为兼容保留，不能凭它仍在覆盖清单里就推断现役武器在用。

## 6. 从一击复算到战报

以下两个例子使用假设输入，复算 v317 源码。它们没有假定某套构筑在某一波一定能出现。

### 例一 · 最高一击 60，战报增加 48，敌人只掉 30

假设普通物理命中原伤 100，全局增伤 20%，敌人有效护甲 50，最终承伤倍率 0.8，剩余生命 30。无暴击、方向盾、其他增减伤或留血保护。

| 步骤 | 本例 | 数字用途 |
|---|---|---|
| 增伤后、防御前 | `100 × 1.2 = 120` | 计算器的 `beforeMitigation` |
| 属性防御后 | `120 × 50 / (50 + 50) = 60` | 计算器的 `settledDamage`。本次只有主伤，60 参与最高一击比较 |
| 最终应用 | `60 × 0.8 = 48` | `hurtEnemy` 返回的 `settledDamage`。对应来源的 `dmgBy` 增加 48，含溢出 |
| 有效生命损失 | `min(30, 48) = 30` | `effectiveHpLoss`。普通吸血以此为基数，再看吸血倍率和治疗效率 |

离散主伤仅对正值四舍五入并保底 1。多分量合计后先比较 `runHighestHit`，再由 `resolveEnemyHitDamage` 乘难度与首领状态倍率。合并倍率不为 1 时，离散命中对主组和附加真实组分别取整。连续路径保留浮点。回到 `hurtEnemy` 后，若启用 `lethalCap` 且目标生命大于 1，本可致命的直伤会限制到 `ceil(当前生命 - 1)`，给元素反应留下结算机会。

### 例二 · 黑洞形成一次扣 34

假设攻击力 25，领域武器 Lv.1，`domainWeaponMultiplier` 给出武器倍率 `W = 0.8`，领域值 100 对应 `M = 1`。目标当前生命 300，护甲 50。无额外升级、天赋、暴击、穿透、方向盾或其他增减伤。三份原伤都取自这一次形成，压缩按扣血前的生命计算。

| 分量 | 原伤 | 防御后 | 继承规则 |
|---|---|---|---|
| 主爆发 `domain:birth` | `25 × 0.8 × 1 × 2 = 40` | 引力吃护甲，20 | 适用增伤，可暴击 |
| 附加真实 `domain:true` | `25 × 0.8 × 1 × 0.4 = 8` | 绕过护甲与通用减伤，8 | 继承增伤，按真实属性和自身技能键匹配，禁暴 |
| 生命压缩 `domain:compression` | `min(300 × 4%, 25 × 0.8 × 1) × 1 = 12` | 引力吃护甲，6 | 不继承四个增伤区，禁暴，仍受武器倍率上限及领域值影响 |

合计 `20 + 8 + 6 = 34`，目标从 300 降至 266。主爆发与两个 `components` 合成一次浮点命中，记入 `domain`。形成爆发的主伤吸血只取有效损失中主伤所占的份额，本例为 20。这里的生命压缩使用当前生命作基数，没有降低生命上限。

**另一个附伤入口。** 强化弹的 `trueFraction` 用主伤进入方向盾前的数值乘比例，复用主伤暴击结果和技能键，再按真实属性独立计算。它与上表禁暴的 `components` 规则不同。

### 统计与延迟结算

- [GameCore.waveDamage()](../src/game/core/GameCore.ts) 从整局 `dmgBy` 扣除波初快照，供[休整报告](../src/ui/RestAndLevelUI.ts)使用。[整局结算](../src/ui/GameOverUI.ts)显示含溢出的总伤害。激光汇总飘字和元素使部分明细按有效损失统计，不要将明细重复加入总伤害。
- 太刀「神速」期间，`hurtEnemy` 将已算好的命中交给 [TimeCut.record](../src/game/core/KatanaUltimate.ts)。`settle` 再按来源入账、更新单次最高一击、按目标集中扣血并处理死亡或首领阶段。合计飘字可以高于最高一击，结算不会重发攻击。
- 玩家受伤另看 `runDamageTaken` 和 `runRecentHits`。无敌、闪避或完全挡下时提前返回。进入扣血分支后记录的是应用量，致命溢出可能超过 `effectiveHpLoss`。

## 7. 开发时需要保留的边界

| 事项 | 当前实现 | 后续新增时怎么处理 |
|---|---|---|
| 技能增伤 | HitOptions / PlayerHitOptions / components / 公共 DoT 已透传 skillId；怪物行动有稳定键 | 主/派生逐项声明键与继承权限；只配置映射仍不会自动选择技能 |
| 玩家映射来源 | AttributePoint/AttrDef 携带 key；PlayerCombatSources 支持 resistance/type/form/skill 四族 | 同次重建、稳定键所有权；来源失效清旧值，不向标量解析塞缺 key 的族名 |
| 全部攻击分类 | attackProfiles 覆盖七武器主/派生与全部敌方技能/弹丸/接触/地面；所有实际受击调用有明确 type/form/skillId | 新路径登记声明并执行静态核对；时变属性不改变技能身份 |
| 纯伤害公式 | 射手距离/发射/百分比生命/衰减、旧兼容武器、战士挥砍/居合/跃击/波、元素直伤/反应/链/DoT 均由 DamageMath 形成 raw；条件触发与状态仍在系统层 | 保留原运算顺序；已有职业数据仍拥有其参数，不复制一套系数；新增/改公式按统一入口处理 |
| DoT 与触发 | 两类 DoT 见第 5 节。`hurtEnemy` 读取 `noCrit`、`noLifesteal`，当前未读取 `noOnHit`、`noChain` | 从实际触发处核对副作用，不凭调用侧传参推断。最终倍率只算一次 |
| 派生基数 | 强化弹裂变碎片用 `fissionDamage(dmg)`，取上次应用量而非有效损失，再以新快照命中 | 逐项说明继承原伤、结算值或实际生命损失，防止无意重复增伤 |
| 抗性展示 | RESISTANCE_TYPES 从注册表派生；通用/领域面板和敌人图鉴复用，图鉴护甲参数读取 combatBalance | 新伤害类型仍核对专属飘字/状态；抗性清单无需维护第二份固定三元素表 |

发射、引爆、接触或每跳读取属性的时机各有含义。重算属性还需保护当前生命、盾层、冷却和运行状态。公共 DoT 最终倍率使用左结合浮点乘法，改为预乘倍率可能影响末位。

## 8. 历史与核对范围

v173 收拢公共伤害应用、玩家映射来源和技能键。v176 起超导按每层凝冰 45%、霜缚按 40% 造成反应伤害，仍保留各自的闪电链与控制。旧版强化弹的激光和导弹接口仍在清单内，需和现役独立武器分开追踪。

运行 `node scripts/audit-combat-contracts.mjs` 可静态核对声明、调用点、扣血位置和图鉴引用。战斗路径有变时才用 `--write` 刷新清单。它不能证明卡池可达、增伤确实被消费或实战平衡。
