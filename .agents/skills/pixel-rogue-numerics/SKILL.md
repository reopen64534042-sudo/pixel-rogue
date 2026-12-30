---
name: pixel-rogue-numerics
description: 用 Pixel Rogue 本仓库的正式 TypeScript 实现复算单击、受击、回复、成长、属性卡、休整与七武器静靶。适用于询问多少伤害、少打一击、实际出手轮次、击杀时间、窗口 DPS、升级经验、祝福和命运税等具体数值。纯机制讲解或改规则时按战斗相关技能处理。
---

# 像素秘境数值速算

从仓库根目录运行 [calculate.mjs](scripts/calculate.mjs)，使用仓库已有的 Node 与 Vite。按本树 AGENTS.md 选择开发入口。遵守当前授权，禁止运行时只说明静态依据和未验证项。战斗规则变更先用 [战斗内容接入](../pixel-rogue-combat/SKILL.md)。

将自然语言自行换成参数。先查 `--help`，不让用户写 JSON。用户只给角色时说明武器假设。只缺少非关键条件可明确给出默认值或并列场景。原伤或时序决定结论且无法推导时，先算已知部分。不要用一次受控算例推断真实循环、整波耗时、掉率实测或平衡。

```powershell
$calc = '.agents/skills/pixel-rogue-numerics/scripts/calculate.mjs'
node $calc hit --enemy slime --attack 13 --hp 19 --armor 25 --reverse --trace
node $calc hit --profile greatswordHeavy --enemy bulwark --direction back --feature-bonus 'slash+impact:0.2' --json
node $calc hit --raw 50 --type fire --paired frost --types-bonus 'fire+frost:0.2' --resist 0.2 --reduce 0.1
node $calc incoming --weapon katana --weapon-level 11 --wind-shield 4 --raw 60 --hp 10
node $calc incoming --enemy boss_three --wave 40 --profile boss-charge --json
node $calc incoming --enemy boss_three --wave 50 --profile boss-nova --json
node $calc heal --mode lifesteal --hp 5 --loss 30 --rate 0.1 --used 0.2
node $calc growth --track player --level 1 --to 5 --trace
node $calc growth --track missile --level 2 --xp 3 --to 4 --per-event 1 --every 2
node $calc card --level 12 --blessings 1 --choices 'attack:0,defense:1' --tax --score 2 --json
node $calc card --level 12 --choices 'critChance:0' --draw-rules legacy --draw-level 10 --value-rules legacy --blessings 1 --json
node $calc rest --wave 5 --emblems 2 --json
```

## 口径

- `--json` 返回版本、输入、种子与结果。加 `--trace` 看攻防快照或逐级门槛。批量时由 AI 生成数组，例如 `[{"modeName":"hit","enemy":"slime"},{"modeName":"growth","to":5}]`，通过 `--batch - --json` 从 UTF-8 标准输入读取。每项独立建局或查表，默认种子 1，不继承上一项。工具不接入浏览器或真实存档。
- 默认人物 Lv.1、波次 1、难度 T0、未勾命运税、无卡、满血。武器默认强化弹，部分攻击自动匹配武器。职业由武器确定。`--talents` 按顺序通过常规 canOffer 和 learnTalent，太刀专属选卡及依赖元素进度的卡不在此入口。`--attrs` 取正式属性来源的 stat 和累计值，按原阶段投影，不重演抽卡。命运税偏离独立提供。覆盖参数只用于受控条件。
- `hit` 默认普通弹、首目标、非暴击。自动原伤支持 bullet、chargedBullet、laserMain（指定照射秒数）、missileMain（直击）、mageBody（默认火）、domainField（无卡单场）、katanaSwing、greatswordSwing、greatswordHeavy。只取基本分量，不含附伤、武器升级词条和条件性强化。其余按 [攻击键](../../../src/game/data/attackProfiles.ts) 给 `--profile` 和原伤。仅传原伤默认 physical / other。显式指定类型、形式、技能、特征和暴击作为假设，不推断技能是否真能这样释放。生命压缩跳过增伤。材质按特征取最高，一条增伤的多个匹配用 +，独立增伤用逗号。比例用小数。--reverse 按同一结算值乘次数和正式阈值容差求最少次数及少一击的原伤边界，不含逐击状态、尾差历史或发射周期。
- 明确归属的分量按正式来源选武器，例如 warriorIai 取太刀。共用或未登记分量、自定义近战请传 `--weapon`。单击和静靶的 attack、global 及单击对应键的 type/form/skill 增伤、穿透均覆盖同名快照值。feature-bonus 与 types-bonus 追加独立词条。单击的 defense 区分生成值、覆盖后和实际参与减伤的值。短摘要只作显示，反推边界双侧看 JSON。
- 物种见 [enemies.ts](../../../src/game/data/enemies.ts)。指定 ID 只复用生成逻辑，不判刷怪资格。方向盾默认正面，单击支持背面和同心。单击假定首领可攻击。`incoming` 默认无光环接触，巨兽须传 boss-stomp、boss-charge、boss-breath、boss-nova、boss-spikes、boss-marks 或 boss-chain。按生成攻击及正式招式倍率计算本体一次符合命中条件的直伤，raw 可覆盖，不含连跳和地面持续伤害。其余非接触攻击显式给原伤。普通吸血只传有效损血，不含溢出，领域专用回复另查源码。
- 指定 choices 时 draw-rules、value-rules 独立默认 v5，draw-level 默认人物等级。旧领域卡值表涉及 domainValue 时必须提供抽取时的 `--domain-room`。同一次调用各项共用来源，混合版本分样本。复用 makeOffer 和 resolveOffer，预览单卡，不恢复整组旧档、不执行补位。无效候选不消耗祝福、不改变偏离。税只按开关和新生成时的偏离生效。
- `growth` 用净经验，太刀可传累计经验。离散事件提供相对起点的绝对秒与实得经验，等间隔事件默认首次在一个间隔后。不要把自动升级说成玩家选卡。属性卡预览以原始品质计算偏离，祝福按实际增益消耗。休整按已进入发放阶段处理，含携带的徽记一并传入。

## target 固定步静靶

从开局到最后一靶死亡或截止，按 [Simulation](../../../src/game/core/Simulation.ts) 的相对顺序调用正式玩家、攻击、施法、领域、元素、近战、投射物和效果更新。每步重建攻击事件数组并推进 combatStep、time 和 enemyTime。静靶默认禁暴、无手动输入、30 秒，3 秒为 180 步。例中使用 PowerShell 数组复用条件。

```powershell
$slime = @('target','--enemy','slime','--hp','19','--armor','25','--distance','85','--seconds','3')
foreach ($attack in 13,14,15) { node $calc @slime --attack $attack }
node $calc @slime --attack 14 --global 0.04
node $calc @slime --attack 13 --shot-counter 3 --trace --json
node $calc target --weapon laser --count 3 --spacing 12 --hp 2000 --seconds 30 --windows '3,10,30' --critical normal --seeds '2,5,7' --json
node $calc target --weapon staff --weapon-level 4 --elements 'fire,frost' --hp 900 --distance 55
node $calc target --weapon domain --hp 5000 --distance 60 --seconds 30
node $calc target --weapon greatsword --enemy bulwark --direction back --distance 20
node $calc target --weapon katana --distance 20 --hp 1000 --skill-steps '180,300' --trace
$launcher = @('target','--weapon','missile','--level','23','--attrs','attack:18,maxHp:69,lifesteal:0.063','--player-hp','1','--weapon-level','8','--enemy','bat','--distance','85','--hp','100000','--armor','0','--resist','0','--tough','0','--no-material','--critical','off','--seconds','20','--trace','--json')
node $calc @launcher --upgrades 'radius,vector,motor,liner,range'
node $calc @launcher --upgrades 'radius,vector,motor,liner,reload'
```

- 直接构造战斗起点，跳过开局选卡和机关。默认射手与法师前方 85 px，战士 20 px。多靶沿纵轴对称排布，distance 是中心横距。生命、甲和抗性按生成后覆盖，resistances 的单项优先于 resist。固定坐标、禁止击退和分裂词缀，不支持裂胶史莱姆。敌方 AI、攻击、常规刷怪、掉落、拾取和自然回复隔离。首领只支持单体，从可攻击追击态开始，保留转场无敌，跳过召唤。战斗吸血与武器内建回复仍生效。
- 六条武器经验继续成长，大剑无经验。weapon-xp 为本级进度。起始升级按获得顺序传完整 ID 表，默认各级取首个合规项，战斗中走原随机选择。法杖初始等级通过正式经验和元素选择推进，默认火冰雷、满级主火，战斗中新元素待选留到休整。太刀击杀按配额靶记经验。shot-counter 是已累计发数，loaded 是额外装填，两者独立。critical off 将基础暴击设为零，若仍触发特殊暴击则拒绝该结果。需要额外暴击时用 normal。
- starts 记起手，rounds 记自动射击、导弹齐射、激光开始照射、法杖成功施法、领域部署或基础挥砍。延迟附伤与次级弹不新增轮次。projectiles 计实际入列的子弹与导弹。skill-steps 仅给有武器主动技的战士，步号从 1 起，通过 CombatInput 按键，未就绪不补发，activeUses 单列。主动技能可能移动玩家。未模拟终极和手动收招。
- contacts 记 hurtEnemy 调用，blocked 是其中未通过受击门禁的次数，guarded 记主分量受方向盾减伤。未索敌、飞空及调用前过滤不占接触。hits 计实际损血的正式记账条数，含持续伤害。多分量合并记在主技能，无法唯一归属的技能为 null。bySkill、bySource 是同一伤害的两种分组，禁止相加。失衡按每步末目标状态采样，staggerTargetSteps 按目标累加。healed 取逐步生命净增，lifesteal 取命中结果中普通吸血实回。
- 窗口从起点累计到指定时刻，死亡之后的窗口标记不可用。有效 DPS 与结算 DPS 共用 dpsSeconds。超时或达到 max-steps 时保留剩余血量，ttk 为 null。多种子击杀时间只汇总成功样本，伤害效率和回血含失败样本。静靶无法替代整波、自然游玩或实机验收。

回复先给答案和单位，列版本、关键输入、假设、实际消费的防御或上限。需要解释伤害来源时结合 [伤害系统解读](../pixel-rogue-damage-trace/SKILL.md) 追到调用处。工具不支持的组合不要改成接近选项后声称已复算。
