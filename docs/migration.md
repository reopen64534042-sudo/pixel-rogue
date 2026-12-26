# 迁移记录与验收基线

> 2026-12-26 交接提示：WP-09 已同步到上游 `f4e7f0c`（含 #305、#306）。正式版已开放太刀极速流。版本以两份更新日志为准。文末 WP-09 原 v255–279 对应整合后 v262–286（原编号加 7）。历史复现、截图目录及太刀各阶段记录保留当时的版本与入口状态。

## v287 · 太刀属性面板成长表

- 本批验收时暂用 v262，合入前以 #307 的 v286 为基线顺延至 v287。保留主线已学天赋定位、其他武器信息与面板样式。单列短屏优先显示太刀经验条，避免入口被底部操作栏遮挡。
- 仅调整太刀 C 面板顶部经验区。保留角色摘要、四项核心属性、左右栏和天赋详情。经验条下方常显本级与下级能力，点按或键盘展开 15 级成长表。已有等级打勾，本级与下级同时用文字和颜色标识。窄屏可滚动，打开时定位本级。Esc 先收起成长表，属性快捷键仍退出属性面板。
- 以 katanaXp 和 KATANA_THRESHOLDS 计算等级、进度和距下级经验。KATANA_ARTS 与升级提示共用武器解锁等级和名称。Lv.5 同列引风斩与引风护体。Lv.13–15 无新增刀术，展示每层势所需的移动距离。katanaMoveStep 复用原有线性计算，战斗使用原始精度，仅显示时取一位小数。未修改选卡、伤害、存档或其他职业的成长规则。
- 受控检查覆盖 21 种尺寸和全部 15 级。另核六种其他武器的原经验区。对照 v286，0–3400 经验的等级、进度、积势距离及 105 组跨级提示与待选增量均一致。Chrome 隔离生产包验证 C 键、Esc、点击收起、暂停返回、休整待选与窗口缩放后定位本级。类型检查、独立构建、战斗审计和差异检查通过。保留 Vite 包体积提示，未运行 Vitest 或 Playwright。

## v261 · 正式版重新开放太刀极速流

- 统一关闭 katanaRework 的暂停开关。StartMenuUI 恢复选人卡与有效断点的继续按钮，GameCore 放行太刀开局与续玩，TutorialSystem 恢复手动练习及首次引导。正式包和开发环境沿用相同的入口规则。
- 当前仅开放极速流。保留其余四派占位、空白轮跳过、旧断点校验与补选规则。不改存档格式、战斗数值、开发控制接口或其他武器。
- 以已合并的 v260 为对照，Chrome 隔离配置加载未改写的生产包。v260 太刀选人和继续按钮均置灰。v261 通过首次引导跳过转正式局、已看教程直接开局、手动练习返回菜单、雷光一闪与四张只读占位检查。模拟第 19 波末继续冒险，选择千刃后满能量进入下一波，重读休整断点不重复选卡。另核旧版模拟断点补选与损坏数据保留。未读写真实玩家存档。
- 类型检查、生产构建、战斗审计和差异检查通过，保留 Vite 包体积提示。未运行 Vitest / Playwright。

## v260 · 千刃等待已起手的乱刃完成留刃

- 以 v259 主线 07ba58e 为基线。太刀 Lv.12、攻击 100、零暴击，静止零防目标在身前 35 px。触发乱刃后第 0 / 4 / 8 / 12 个固定步召回，原版普攻加三刺均为 190，乱刃只留 0 / 1 / 1 / 2 枚。千刃含普攻碎刃的额外伤害为 35 / 70 / 70 / 105。手动、到期均可复现。
- 首次请求归鞘时，BladeField 记录当时的居合事件 ID。只等这套居合、追击和折返，以及起手时已绑定本轮且尚未刺出的留刃突刺。WarriorSystem 在第一、第三刺实际刺出时按原路径各留一枚。刺痕与残刃复斩不延时。新普攻、乱刃、引风、回旋和新居合照常结算原招，均不追加碎刃或续期。实际开始归鞘时锁定角色位置作为回收终点，重复按键不改位置、不重复扣能量。阵亡清空待发突刺。
- 仍按物理近战结算，乱刃沿用 warrior:flurry。碎刃沿用 katana:blade-place / blade-recall / blade-burst，按命中时攻击力和目标防御计算，计入千刃。碎刃不暴击、不吸血、不触发命中特效或连锁。未改倍率、爆刃门槛、能量、居合时序、存档和正式服开关。
- 60 Hz 隔离内存复核四个时点，手动、到期、同一步重复请求均只回收一次。每组最终留满两枚，原招 190、千刃额外 105。无居合时最多多等 12 步。重叠连闪与折返、后发居合、高频普攻、两轮乱刃、暂停移动、阵亡重开、清场换波均已受控检查。战斗审计 74 / 40 / 2、类型检查与独立构建通过。未发现直接断言旧留刃时序的既有测试，未修改基线或运行 Vitest / Playwright。
- Chrome 临时配置和隔离内存存档下复核 Phaser 场景。两次 Q 后碎刃数由 1 至 2 再至 3，回收完成，另核对通明空槽、8 层与 12 层。关闭无敌和复活后，两种终极均有连续 30 波自动通关记录。另以 14 个第 19 波末断点比较 70 次后半局，作为观察样本，未据此调整数值。自动操作不替代玩家验收。
- 乱刃刺击与引风护体的 v259 美术反馈 #295、#297 已按用户确认关闭。#300 继续评估满势收益和刀心通明辨识度，#303 的刀镡声与刀鞘反光未接入。

## v259 · 太刀居合变速、折返与战斗表现

- 以已合入阶段 4 的主线 b0bba20 为基线。保留神速、千刃、左 Shift / 空格、终极键、等级条、冲刺点和连续长势槽。新增两张独立命名的刀光图集，不覆盖旧图。刀镡轻响和刀鞘闪光另由 #303 跟踪，本批未接入。

- 居合就绪提示统一到脚下连续势槽，移除头顶与终极 HUD 附加的居合键帽和字样。到 8 层时复用 katanaIaiOverchargeAt 触发一次斜扫，战斗中槽面按模拟时间 1.4 秒一个周期呼吸，9–11 层维持原覆金进度，12 层全金。暂停不推进，出刀清槽停止。保留刀心通明外翼、冲刺点、终极技能提示和自定义改键。开局与教程说明呼吸含义。
- 在 v258 基线上接入 IaiMotion。首段前 2 个固定步累计 8%，第 6 步达 90%，末段减速至 105px。雷光追击沿锁定线段逐段提前爆发，每段仍为 0.08 秒。折返 24 个固定步，前 18 步四刀，停 2 步后用 4 步收尾。停顿只影响折返笔序，敌人和残刃计时照常。
- 战斗每步扫过实际位移。画面重用位移曲线及折返笔序，伤害配置、接触保护、免伤时段、残刃延迟、千刃每段留刃与神速延迟结算不变。移动目标的相遇时刻、命中名单和后续选敌可能改变。旧版匀速中间坐标不再适用，未改测试或基线。

- 按用户参考图第二、三行绘制普攻与回旋斩。GameScene.preload 调用 preloadKatanaSlashes，drawKatanaSlash 直接在六帧精灵表中取帧。复用 Slash 的角度、出刀位置、半径、寿命与 spin 标记，左向普攻镜像，月牙两端向前锋收约 16%，原始刀光中心和半径换算不变。贴图不可用时走原同心弧回退。此前 10 帧刀光、旋斩和弧形居合刃头素材保留，场景不再加载。
- 居合及追击按固定像素绘制锐锋，短途裁到起点，已走路径上的刀痕分段消散。折返移除两侧弧线、金叶和常驻星形轮廓，真身原地朝阵心持刀，外围残影按五笔直斩。起收短锋仅作表现。CombatSystem 仅对折返连击和星阵内残刃的原有飘字标记 small，寿命改为 0.38 秒，保留数值和 iaiDmg 显示设置。引风追加外弧碎光和副刃，通明扫光改为错时双金丝，避开冲刺格与满势金扣。
- 折返调整实际命中路径。WarriorSystem.beginStar 在首段有效命中且追击结束时调用 foldbackCenter。以最后落点为搜索原点，沿用一闪 120px 半径与 canAimIaiAt，按首领、精英优先，同级按最大生命值高、距离近择一。无可选强敌时回到自身。起手只快照坐标，不追踪位移或因死亡重选。在一个 72° 周期内比较 24 个方向，优先覆盖首领、精英和密集目标。贴墙保持 60px 半径和阵心，优先从场内顶点起手，允许部分轨迹超出场地。五笔扫掠、残刃复斩、刀影和交锋用同一份顶点。真身沿用 inIaiStep 的移动锁，归位当帧仍锁定，不回拉至整套居合之前的位置。
- 折返仍是 0.4 秒五笔物理近战，每笔首段的 25%，每敌最多三次，实际造成伤害返 1 层势。残刃按原时间复斩。阵心转移只改变覆盖位置，角色与镜头不传送。
- 残刃绘制统一使用 drawIaiAfterblades。普通残刃按自身时钟播放，折返接管的刀痕按归位后 0.09 秒同步复斩。只在显示层合并共线重叠区间，复斩亮起后碎成短光。折返五笔的复斩去除平行副线。原始分段、伤害与结算时机不变。
- #295 乱刃按用户所给图第一行逐像素重绘六帧，按出刀方向反向采样，前四帧起势、拉长和展开，后两帧消散。仍按原队列 delay 取帧，三刺间隔 65 ms。
- #297 引风斩读取 katanaGales 的朝向、寿命和实际位移记录。护体外环按剩余时长缩短，内环按当前盾量占最大盾量的比例显示，零盾或到期隐藏。
- #300 WarriorSystem.sweepWarriorIaiPath 仍按出刀快照、首段首次实际扣血结算。复用 FloatingText 记录金痕的位置、方向与时刻，回复按原结算结果显示。刀心通明双刃仅取决于剩余时间，8 层与 12 层共享一条势槽。所有表现随模拟暂停和清理，不加入存档，不消耗随机数。
- 未改物理近战伤害、聚怪和护盾判定、回复、积势、流派或正式入口。#300 长局收益和平衡另待试玩评估。

## v258 · 太刀阶段 4 极速流（已验收）

- 居合默认键改为左 Shift，冲刺键（默认空格）满势时仍可触发。旧 v1 全量设置无法区分原默认和手动选择的 J，左 Shift 空闲时将旧 J 视为默认并迁移，保留其他自定义及已占用的 Shift。读档不写回，主动保存时增加 iaiDefault 标识，改回 J 后保持。原默认键和按键识别的历史断言可能过期，未改测试或基线。

- 左下太刀等级从刀镡移至刀身上方，蓝白经验条与终极条共用起止位置。千刃使用碎刃图标和数量，二次施放称为召回。角色脚下的势、充能、召回时机和存档字段不变。

- 天赋登记 85 → 89。开局保留雷光一闪。按排队时的武器等级依次发放进阶与终极，空白项继续跳过。其余四派及第二个可玩的终极尚未开放。
- 太刀波间断点新增 warrior.ultimateEnergy，未获终极也写 0。缺少此字段的旧太刀断点沿用退役卡补选，同名的居合·残刃与居合·折返不会直接重获。仅保存余额，战斗中的斩痕、碎刃及计时不跨波。旧伤害统计缺少 blades 时按 0 处理。
- 主副终极默认 Q、E，读取旧设置时保留已有绑定，冲突时为新动作选空闲键。战斗新增敌方计时、神速延迟结算和千刃布刃、回收、爆刃三种物理近战攻击。F2 可在选定雷光一闪后切换试用终极，使用真实局内状态，后续断点会记录该构筑。
- 历史卡池与 parity、按键列表、断点结构、太刀伤害来源与时序等断言可能过期。未改测试或基线，留待授权后统一核对。

## v256 · 天赋清理第 1、2 批（已验收）

- 太刀近战范围按基础的两倍封顶，旧档保留选择记录，重算时限幅。若待选范围已满，原槽保留品质并换成移速，移速也满时按功能池兜底换成攻击。
- 清除历史 41 个通用卡名关联的残留，保留公共属性、导弹燃烧区、大剑反伤及历史图鉴记录。旧通用卡此前已退出卡池。移除 13 张太刀旧卡后，登记数 98 → 85。保留雷光一闪、太刀等级成长与折返、残刃、残心的实现。
- 仅在读取太刀旧档的副本时接受退役名，居合·穿透先归并为居合·残刃。已学且计数一致的每张补选一次，候选不补，连斩计数按现上限截断。新写入不接受退役名。无批量改档。
- 历史 parity、S2 卡池、S4-C/D 属性与伤害、旧太刀及断点用例的旧卡、实体形状和触发断言可能过期。保留编译依赖的空表、字段和独立旧公式，游戏不消费旧卡。未改测试或基线，后续授权后统一核对。

## v255 · 太刀阶段 3D（已验收）

- 仅太刀击杀经验解锁，不发旧卡，不改变待选。WarriorSystem 出刀快照锁定等级资格。Lv.10 恰好 12 层时 DamageMath.iaiDamageRatio 取 6.3 × 1.1。原 physical/melee 居合和追击各自按既有比例、暴击、增伤、护甲、穿透、吸血与击杀统计处理，不另乘第二次强化。仅主动首段首次实际扣血额外回复最大生命的 5%，乘 currentHealingEfficiency 并封顶。多敌、落空和派生不重复结算。
- Lv.11 CombatSystem.damagePlayer 在盾与减伤后检查越过 30% 或致命伤。每波一次，先于不屈战魂，致命保 1 血。保留 lethal 与 preventedDeath，受击统计按实际损失。清除击退、敌人及首领减速，1.5 秒内忽略蛛网与冰地、拒绝新受击和附加控制。EnemySystem、BossSystem 按最后可见点瞄准，已有攻击正常推进。开始下一波恢复次数，调级不刷新。
- Lv.12 主动居合首段首次扣血计一次。第三次起 6 秒战斗时间，移动（包括按原折算的普通冲刺）与普通挥砍积势 ×2，折返返还不加倍。常规挥砍速度与已有增益乘算 ×1.3。通明中的出刀不计数。休整暂停计时，RunSaveService 可选字段 clarityCount 和 clarityT 缺省为 0。新局、复活及降级清理对应状态。
- 按项目要求未调整测试基线。旧的 12 层固定 630% 仅适用 Lv.3–9。阶段 4 终极未实现，本批不含联动验收。

## v254 · 太刀阶段 3C（用户验收通过，PR #299 待合并）

- 开发分支 `feat/katana-growth-3c`，基线 `8cf0713`（v253 合并后的 main）。功能实现提交 `97a4294` 已推送，[PR #299](https://github.com/reopen64534042-sudo/pixel-rogue/pull/299) 开放，等待审批与合并授权；未合并、未部署。
- Lv.7 连斩：`resolveWarriorSwing` 在普通普攻打中至少 1 名敌人后，对太刀 Lv.7+ 使用 `WB.katanaChain` 的 20% 概率使本次攻击间隔立即重置为 0，最多连 2 次；达到上限或未命中后按正常间隔并清空连斩计数。不再读取旧卡 `p.upCounts["连斩"]`，只用太刀经验等级解锁；移除原 3% 卡牌回血，基础吸血与其他回复不变。旧卡参数与存档计数校验（旧上限 3）保留用于历史兼容，新连斩上限 2 只由 `katanaChain` 驱动；Lv.7+ 恢复条件补上等级。
- Lv.8 回旋斩：新增 `tryWarriorSpin`，战斗阶段每固定步检查，身边 `attackRange × 1 = 52px`（按身体口径加敌人半径）内至少 4 名 `canAimIaiAt` 敌人时自动释放一次 360° 环斩。`WB.spin` 为 60% 攻击力、冷却 5 秒；不占普通攻击间隔，不增加势，不改乱刃/引风计数，不额外触发连斩。伤害走 `DamageMath.warriorSpinDamage` → `PA.warriorSpin`（physical/melee/warrior:spin）→ `meleeSwing`/`hurtEnemy`，使用现有居合回旋斩素材；可暴击、吸血、击杀经验与效果链。`katanaSpinCd` 为 GameCore 运行态，重开/DEV 清理，未入存档。
- Lv.9 刃锋：`WB.bladeEdge` 暂按敌人中心距离达到当前攻击半径 70% 时，该次命中原始伤害 ×1.5；纯计算位于 `DamageMath.warriorBladeEdgeDamage` / `isWarriorBladeEdgeOuter`，`MeleeSwingOptions.damageAtDistance` 只负责把距离交给调用方公式。首版仅接入太刀普通挥砍（`resolveWarriorSwing`）与回旋斩（`tryWarriorSpin`）；乱刃、引风斩、居合/追击、残心与其他战士攻击暂不适用。外圈加成在 `hurtEnemy` 的暴击、护甲、吸血等公共管线之前，不重复计入。
- 升级提示、属性页与武器图鉴补 Lv.7–9 新能力；`KatanaProgression.devSetKatanaLevel` 降级清理连斩/回旋斩状态；重置新局、DEV 复活与教程清理 `katanaSpinCd`。版本升 v254，双份更新日志与 `docs/combat-coverage.md` 同步；没有新增 DamageSource 或存档字段。
- 用户已调整试调值：连斩改为 20% 概率、最多连续 2 次；回旋斩改为至少 4 名敌人、60% 攻击力、52px 范围、5 秒冷却。刃锋适用刀术仍为首版暂定“普通挥砍与回旋斩”，待验收反馈；连斩去回血为已定规则。
- 验证：Node 22.22.2，`tsc --noEmit`、独立 Vite 构建 `output/verified-stage3c-v254-20261226`（仅主包 >500kB 提示）、`audit-combat-contracts.mjs --write` 后复查（77 攻击声明 / 44 受击调用 / 2 HP 扣减点 / 0 错误）、`git diff --check` 通过；生产包未检出开发控制桥。受控 e2e 5197（已关闭）：42 项断言全过，按 20%/2 次与 4 敌/60%/5 秒复验，覆盖连斩 2 次上限与 20% 概率边界/无回血/Lv.6 不生效、回旋斩 3 敌不触发/4 敌自动/360° 命中/60% 伤害/冷却 5 秒/不积势/不占计数、刃锋普攻与回旋斩内圈不变与外圈 +50%、Lv.7–9 升级提示；真实更新循环自动触发回旋斩并命中 4 名近身敌人，属性页新行核对通过，截图在 `output/katana-stage3c-*`。未运行 Vitest / Playwright 测试套件，未做自然整局或长期手感验收。

## v253 · 太刀阶段 3B（用户验收通过，PR #298 待合并）

- 开发分支 `feat/katana-growth-3b`，基线 `7a49f76`（v252 合并后的 main）。功能实现提交 `c219e4e` 已推送，[PR #298](https://github.com/reopen64534042-sudo/pixel-rogue/pull/298) 开放，等待审批与合并授权；未合并、未部署。
- Lv.4 疾刃：`finishIai` 在首段 `record.hits` 有实际 `hpLost` 时启动既有 `warriorIaiHasteT`，整套追击/折返结束后只启动一次；Lv.4 门槛由 `WB.iai.hasteLevel` 控制，空刀不启动。`warriorSwingRate` 仍读取同一窗口 ×1.5，收刀时 `warriorIaiLanded` 阻止当帧扣时。
- Lv.6 流·续：`warriorSwingRate` 对太刀 Lv.6+ 添加 `1 + 当前势层 × WB.flow.atkSpeedPerStack`，首版每层 2.5%（8 层 +20%，12 层 +30%），与疾刃等攻速窗口按乘区叠合。势层沿用 `warriorIaiStacks`，没有新增资源或存档字段。
- Lv.5 引风斩：`katanaGaleCount` 独立于乱刃的 `warriorSwingCount`，连续普攻每 4 刀追加一次；无目标、休整与 DEV 降级会清零。首版 `WB.gale`：110 px、160° 前方扇形、70% 攻击力、每个目标一次，向玩家身前 28 px 收拢，单次最多 112 px；先牵引，再让同刀普攻结算。目标筛选沿用 `canAimIaiAt`；实际位移 >0.5 px 才计数，Boss、不可击退、霜牢、钻地或贴墙未移动均不计。命中走 `DamageMath.warriorGaleDamage` → `PA.warriorGale`（physical/melee/warrior:gale）→ `hurtEnemy` 的普通近战管线；不额外积势、不消耗势，可走暴击/吸血/击杀经验与原有效果链，伤害 source 仍为 `melee`，没有新增 `DamageSource` 或存档键。
- 引风护体：`GameCore.katanaWindShield/T` 为值盾，量 = `maxhp × min(9%, 1.5% × min(6, 实际牵引不同敌人数))`，持续 2 秒；再次有实际牵引时以新值覆盖并刷新计时，不累加；零牵引不刷新；到时、破盾、重开、清天赋与 DEV 降级清零。`CombatSystem.damagePlayer` 在层数盾之后、法师值盾之前按值吸收，剩余伤害继续正常防御与扣血。
- 表现/展示：新增 `rendering/vfx/katanaGale.ts`（扇形收拢风弧、实际牵引尾迹、聚拢点回卷）；`draw.ts` 读取 `katanaGales` 固定步衰减并绘制 `katanaWindShield` 风环（外弧标时间、内弧标护盾余量）。属性页列出现有势/居合、疾刃、引风斩、引风护体、流·续与当前攻速；武器图鉴与升级提示同步。`grantKatanaXp` 增列 Lv.4–6 解锁项，选卡次数仍只在原 `KATANA_PICK_LEVELS`。
- 验收确认的首版试调值：引风斩每连续 4 刀、70% 攻击力、110px、160°、收拢至身前 28px；流·续每层势 +2.5% 常规挥砍攻速。后续如需调整仍先同步设计记录。
- 验证：Node 22.22.2，`tsc --noEmit`、独立 Vite 构建 `output/verified-stage3b-v253-20261226`（仅主包 >500kB 提示）、`audit-combat-contracts.mjs --write` 后复查（76 攻击声明 / 44 受击调用 / 2 HP 扣减点 / 0 错误）、`git diff --check` 通过。受控 e2e 5197（已关闭）：53 项断言全过，覆盖 Lv.4 空刀/命中/未解锁、Lv.5 扇选/实际牵引/6 名封顶/刷新不叠加/值盾吸收、Lv.6 0/8/12 层与疾刃乘算、自动第 4/8 刀触发与升级提示；真实更新循环触发引风斩并看到护体值（15/1000）。属性页确认新行无报错。截图与受控脚本在 `output/katana-stage3b-*`。未运行 Vitest / Playwright 测试套件，未做自然整局或长期手感验收。
- 用户试玩前调整首版试调：引风斩范围由 140px 改为 110px，收拢目标由身前 18px 改为 28px；每 4 刀、70% 攻击力、160°、单次最多 112px 与引风护体全部规则不变。用户要求将新风收拢风弧、牵引尾迹与护体双环记为以后美术优化，已创建 [Issue #297](https://github.com/reopen64534042-sudo/pixel-rogue/issues/297)，不影响本批验收。
- 双份更新日志已升 v253；旧太刀选卡与对照基线未改。用户验收通过，PR #298 开放，等待审批与合并授权；未合并、未部署。

## v252 · 太刀阶段 3A（待验收）

- 待验收表现修订（DSH，2026-12-26）：势槽取消 8 层硬拆三段的格缝，改为单条连续主槽平滑填充；超额积势在同一势槽由左向右逐层覆亮，每层约覆盖四分之一，12 层整条高亮、边缘呼吸并显示「居合·极」；颜色与亮度仍可调，不再显示独立金色菱形。乱刃改为小型窄长梭刃、锐角锥头、两侧断开的碎光与两条低压空气弧；实心亮芯约 2–3 帧后只余碎影，不再贯穿全程画双亮线。
- 本次仅改表现和纯表现计时；新增 katanaFlurry 渲染模块，GameCore.katanaIaiOverchargeAt 不存档，暂停/收刀/重开/读档不残留。乱刃的 3 次、每刺 30%、65 ms 间隔、实际扫描长度与半宽、伤害口径及积势规则均未改，战斗覆盖清单不变。
- 用户初步验收通过。乱刃刺击的美术表现仍需继续打磨，后续视觉优化另见 Issue #295；不影响阶段 3A 的数值、流程与验收。
- 势与居合直接读取职业与武器。乱刃、流·初按 katanaXp 解锁，不写 picks、upCounts 或待选，不给教程发旧流卡。Lv.1–15 从 90 到 50px，普通挥砍命中仍只积半层，普通冲刺仍按实际距离的 1/3。
- WarriorSystem 每第三刀锁定位置、方向、攻击力与射程。间隔 65ms 扫三次线段，长度为射程 ×1.35，半宽 6px，每段每敌一次。DamageMath 取攻击力 ×0.30，经 warrior:flurry、physical/melee、src melee 走 hurtEnemy 的普通近战暴击、命中特效、吸血、护甲与穿透、减伤、取整、统计及击杀经验。无独立击退，不回调挥砍、不叠势。就绪找不到目标断计，休整、重开清除连刺，旧计数不带入太刀。
- 8 层可释放，Lv.3 上限 12，快照取 420% 至 630%，每层加 52.5 个百分点。追击按首段比例继承一次。旧流条、补流及开局收刀加速停用。疾刃与流·极不在本批。存档沿用原格式，按等级校验上限，旧迅兼容后按现上限收敛。大剑保留原计数。
- 旧流计时、角色等级积势、居合命中加速或固定 8 层上限的预期不再适用。未新增或运行 Vitest / Playwright。

## v251 · 太刀重做阶段 2（2026-12-26 用户初步验收通过）

- WaveSystem 只为原始配额怪标记 katanaReward。普通 1、精英 5，首领按替换前的整波配额。CombatSystem.killEnemy 在 dead 去重后、掉落判定前结算，配额内自爆计一次，召唤、分裂、教程不计。未改伤害、控制、掉落、角色成长或属性投影。
- KatanaProgression 按 katanaGrowth 门槛推进累计经验，3400 封顶。开局一次，Lv.3/5/7/9/11–15 各入队一次，替代太刀原来的波次选卡。沿用休整属性优先与空位跳过，升级不打断战斗。未发放逐级刀术。
- GameCore 每局重置，断点存 weapons.warrior.katanaXp 和原有 rest.pendingLevels，RunSaveService 校验范围。旧档缺经验从 0 开始，保留已学及未结选择。恢复不重放升级。HUD、属性页共用本级进度。左下角等级数字嵌入刀镡，取消独立 Lv. 标签，升级白闪、扫光和等级跳动使用模拟时间，满级常亮并轻微呼吸。开发版 F2 可选 1–15 级或一键满级，同级重播，调级本身不改待选。正式版入口继续关闭。
- 内存受控核对真实刷怪配额及直接死亡结算，W2 待选恢复为 1、跳过后恢复为 0，W10/20/30 分别 110/150/150，W28 封顶。开发服首波实测角色 Lv.3、太刀 Lv.2（0/30），未做自然整局验收。

## v250 · 太刀重做阶段 1（2026-12-26 用户验收通过）

- 开发版太刀通过 iaiOwned 按职业与武器判定势、居合，移动、挥砍、释放、势条和恢复共用。固有能力不写 picks，不占首选。教程仅另授流·初。正式版入口限制保留。
- TalentSystem.rollPicks 仅开局返回雷光一闪，RestAndLevelUI 另绘四个禁用占位。chooseSlot 沿用一次学习、扣次、解除冻结和图鉴同步。卡表登记供存档与重算，后续空池跳过规则不变。v8 无此核心，parity 记录排除。
- WarriorSystem.shouldFlash 沿用实际扣血判定、击杀必续、每段一次 50% 判定及最多两次续闪。flashRaw → DamageMath.warriorFlashDamage 按首段快照取 50%/35%/35%，旧卡保持原倍率。沿用 warriorFlash 物理近战、护甲、暴击、命中、死亡及统计管线，每段每敌一次。残刃取对应段基准，本批不发放。没有新增属性投影、控制、经验或存档字段。
- 开发服首选、禁用占位与 W1 属性页已核对。未实测完整连招、旧档及后续波末。旧太刀抽卡断言留待集中验证。

## v249 · 太刀重做阶段 0（2026-12-26 用户验收通过）

- 正式构建以 import.meta.env.PROD 关闭太刀选择、教程、新局、重试与继续。在清档前拦截太刀开局。旧太刀断点保留在原单槽，玩家确认另开其他新局仍按原规则替换。开发环境保留入口。
- 太刀局旧 16 卡不再投放。TalentSystem 拦截首抽、刷新、宝箱候选与直接学习，保留天赋定义供旧档重算。战士共享卡仅在太刀局停用，其他职业继续走原有规则。开发服旧教程的临时演示不带入新局。
- GameCore 恢复已学 picks 和 upCounts，沿用旧版退役卡迁移。待选天赋仅保留 pendingLevels，slots 为空。RestAndLevelUI 展示三张不可用的空白卡。跳过本次只结清一次待选，解除首抽冻结或推进休整队列，不发属性点、不写天赋、不计前置。宝箱无强化项仍沿用原宝箱结算。
- 不新增战斗来源、攻击、伤害、属性投影或存档字段。仅调整入口和选择生命周期。旧太刀首抽保底居合、可抽旧卡、可直接学旧卡等预期已失效，集中测试批次再核对。未改测试基线。

## 太刀极速流第一期完结（M1–M8，v229–v248）

v248 试玩初步通过。以下各批次按时间倒序保留当时的参数和验收状态，最终规则以 v248 为准。穿透已并入一闪，原天赋位改为残刃。折返采用五芒星斩，首段扣血即可触发。正式局还需持续比较不同属性构筑的精英战耗时和折返、连闪的清怪效率。

本期验证包含战斗审计、类型检查、生产构建、隔离模拟和玩家试玩。未运行 Vitest 或 Playwright，未更新历史对照基线。后续核对天赋池、太刀升级攻击成长、冲刺距离及旧断点迁移相关断言。

## 太刀 M8.8 折返触发与星痕可见性（v248，初步验收通过）

- 前期首刀清场无法触发追击。改为首段实际扣血即有折返，有追击仍等其结束，空挥不触发。星斩未造成伤害不返势。
- 后期完整星形过快淡出。描星从 0.30 延至 0.40 秒，执行免伤同步延长 0.10 秒。闭合起完整星形高亮 0.25 秒，再淡出 0.14 秒。该余光不锁操作、不延长免伤、不再判伤。加粗至 2px 亮芯和 4px 外光。残刃归位后 0.09 秒统一结算，伤害倍率不变。
- 内存验证首刀秒杀、空挥、单闪及三次追击、暂停、命中上限、返势和残刃合并。60Hz 固定步采样，有无残刃均在闭合后 0 至 0.25 秒内取得 16 个完整高亮采样点。用户试玩反馈折返已恢复正常，触发与星形显示初步验收通过。

## 太刀 M8.7 五芒星折返（v247，试玩反馈已在 v248 跟进）

- 沿用原卡名与一闪前置，替代旧 120° 追击加成和回身优先。追击实际扣血后，整套追击结束时触发一次。以最后落点为起点，按附近敌人覆盖和地图边界挑选朝向。残影走直径 120px 五芒星，本体不随残影位移，0.30 秒内免伤，归位恢复行动。
- warrior:iai-star 走物理近战与护甲管线。按原方案每笔取首段原始伤害的 25%，每敌最多三次，星斩扣血整轮返 1 层势。不额外暴击、吸血或续闪。不增加震屏。
- 有残刃时，同一轮首段、追击和五笔星痕在归位后 0.09 秒到期的首个固定步统一按敌人位置结算。星痕最多计三笔，每敌一次合并伤害。未触发折返时沿用原分段 0.35 秒再斩。
- 受控核对单闪、三次追击、有无残刃、暂停恢复、闭合、每敌上限、返势、空挥及未学折返。试刀场使用内存存储，浏览器实操验证描星和回势。真实波次手感与强度待玩家验收。

## 太刀 M8.6 收尾复核（沿用 v246，待验收）

- 第四波优先看走位。正常生命按 24 个种子分别走优先生命和优先攻击两套选卡策略，共 48 局。自动贴近目标、满势释放，12 局通过第四波。相同开波属性与天赋，第四波在精英进入 82px 内时尝试侧退，31 局通过。21 局由败转胜，2 局由胜转败。自动策略未模拟真人躲弹和主动普通冲刺，不能当作玩家通关率。
- 第八波折返的组合收益更明显。复盘 v245 每组 40 个配对种子，以每对清波时间差取中位数。居合＋一闪加折返快 0.02 秒，已有连闪和残刃再加折返快 2.31 秒。第十波分别快 5.75 和 6.39 秒。这组扩大生命池，只比较输出。v246 的第八波两卡、三卡和五卡中位清波时间与 v245 对应组一致。
- 四组旧断点在内存中复核退役卡补选、势上限、穿透改名、已刷新槽位、再次存读不重复补偿。已核对浏览器受控贴墙渲染。未改数值。

## 太刀 M8.5 残刃贴墙判定与回归（v246，2026-12-24，待验收）

- M8.4 已由用户试玩验收，后续重绘保留刀痕合拢、交叉再斩的节奏。保留 0.35 秒延迟和 30% 倍率。
- 斜向触墙后首段会沿墙滑行。旧残刃只记首尾，可能漏掉墙边目标，也可能误伤内侧。现在合并连续同向位移，刀痕与再斩共用折线路径。每个敌人命中任一子段即结算一次。阵亡、通关清除残留刀痕。
- 内存模拟验证八方向 105px、暂停续放、四面墙双向滑行、拐点去重、内侧避让、顶墙零位移、阵亡、通关和休整清理。复核旧存档映射、延迟再斩和追击。太刀、大剑、射手、法师普通冲刺分别约 46.67、70、46.67、67.67px。
- 第八波沿用 M8.2 放大生命池自动走位，各组 40 种子。居合＋一闪、再加折返、极速五卡的清波中位时间分别为 62.15、62.14、48.84 秒，承伤中位数分别为 472.79、472.12、317.33。与 v245 对应组中位数一致。折返单卡在这组自动走位中收益有限，未据此调整数值。

## 太刀 M8.4 居合·残刃（v245，2026-12-24，用户已试玩验收）

- 一闪和连闪默认沿途群斩，倍率不变。L3 穿透改为残刃，读档映射已学、待选和图鉴旧名。
- 每段真实突进结束 0.35 秒后按此时敌人位置再斩一次。warrior:iai-afterblade 按该段原始伤害的 30% 计算，沿用物理近战、护甲穿透和护甲减免。继承折返倍率，不暴击、不吸血、不续闪、不返势。30% 为试调值，让主斩承担主要伤害，限制交叉路径叠加收益。
- 内存验证覆盖原生群斩、延迟 21 步、进出刀痕、交叉命中、满链四痕、返势上限、重开清理及旧断点映射。独立渲染页核对刀痕形态。
- T0 单波自动模拟共 720 次，六种构筑，W6/8/10 每组 40 个种子。沿用 M8.2 放大生命池方案，五卡清波中位时间由 41.56/51.40/60.00 降至 40.68/48.84/52.03 秒。真人强度待复核。

## 太刀 M8.3 折返强化（v244，2026-12-24，已进入下一阶段）

学会折返后，比较上一段实际位移与本次追击方向。转向至少 120°，仅该段提高 30% 伤害，倍率由首段的 50% 提至 65%。造成实际扣血返 0.5 层势，每段一次，整轮最多 1.5 层。位移本身仍不积势。保留原索敌、落点与无敌时间。转向处新增蓝白交叉刀痕，不额外震屏。
受控验证覆盖 119.99° 和 120° 边界、前段零位移、无折返、目标死亡、穿透多敌、三段返势及断点恢复。

- 每组 40 个种子，W8 清波中位时间三卡 66.74 → 65.43 秒，五卡 56.27 → 51.40 秒。三卡承伤仍高于居合＋一闪，重点复核弹道。

## 太刀 M8.2 配平基线（沿用 v243，已进入下一阶段）

- 【说明】仅使用隔离内存模拟，不改战斗参数。W6、W8、W10 各 6 套构筑，每套 40 个种子。相对居合＋一闪，折返在 W8 的 28 组更快清掉精英，但 30 组承伤升高。W10 有 32 组清场时间一致。下阶段优先对照独立折返收益，暂缓一闪整体增伤。
- 【说明】普通连局、免伤成长、固定等级单波、卡池抽取分别汇总，未用自动操作推断玩家胜率。

## 太刀 M8.1 居合天赋与结算清理（v243，2026-12-24，用户已试玩验收）

- 【清理】移除居合·迅和居合·极的天赋定义、12 层增幅、步长缩减、范围参数、额外击退与破甲分支。满势 8 层，首段 420%，每层 90→50px，原击退 ×3。流·极、裂甲与大剑破甲独立保留。图鉴与选卡取现有天赋表。旧版天赋数量、12 层和专属破甲预期已失效，未调整测试基线。
- 【说明】RunSaveService 仅读取旧太刀断点时接受退役名，核对每张的持有次数与已选记录，只有旧迅允许 12 层。每张已学卡增加一次 pendingLevels，恢复后由正常存档流程写回。满势清零余量，未满保留原层数与距离。GameCore 逐槽替换退役候选并保留刷新状态，排除重复。旧斩浪兼容保留。
- 【修复】首段与追击统一跳过钻地及无敌目标。首段实际扣血才结算流，攻速增益延至最后一段收刀，收刀步不扣时。0–3 闪从原先约 1.48–1.23 秒统一为 1.5 秒。未改一闪倍率、续闪概率、穿透及折返数值。
- 【说明】隔离模拟验证退役卡迁移与补选、重复读档、穿透暴击、吸血、裂甲、流层、普通冲刺及其它职业。未使用真人存档，未运行 Vitest / Playwright。

## 太刀极速流 M7 居合·穿透（v242，2026-12-24，用户已验收）

- 【新增】太刀第三层单次天赋，前置一闪，可与连闪和折返并选。未持有时仍只斩锁定者。天赋池增加一项，未改测试基线。
- 【说明】WarriorSystem 每步扫掠实际追击线段，半宽 12px 加敌人半径，排除死亡、钻地、无敌目标。每段 hits 独立去重，锁定者的结算字段保留。每敌取首段快照 50%，经 PA.warriorFlash、hurtEnemy、暴击、防御、吸血和死亡统计。未命中前锁定者失效则停止，已有命中则走完路径。运行态随原事件清空。
- 【说明】连闪按整段判断一次，任意击杀必续，无击杀且扣血时 50% 续闪，最多三次追击。折返记忆包含所有追加命中。原存档无新增必填字段。
- 【调整】太刀普通挥砍震屏增量 2→1，镜头时间常数 95→120ms，收刀回正窗口 0.2→0.25 秒。收刀接触免伤仍为 0.2 秒。大剑和全局偏好不变。

## 太刀居合镜头稳定（v241，2026-12-24，用户已验收）

- 【调整】CombatSystem 取消 iaiHit 每次命中增加 2 点震屏，直杀精英与首领跳过击杀震屏，保留掉落与命中表现。GameScene 在居合步内暂停随机偏移，不改全局偏好。
- 【调整】Simulation 按固定步跟随，时间常数 95ms，镜头与目标视野最大偏差 72px。收刀后 0.2 秒内恢复，重建时直接对齐。未改战斗位移、伤害、索敌与无敌时间。
- 【说明】同一组三敌折返模拟，60Hz 下 40 步内镜头累计移动约 445→215px，单步峰值约 26.8→12px。路线图使用受控实测落点。未自然跑局，未跑 Vitest / Playwright。

## 太刀极速流 M6 居合·折返（v240，2026-12-24，随 v241 验收）

- 【新增】太刀限定第三层单次天赋，前置一闪，可与居合·连闪同时选取。未学习时沿用 M5。天赋池新增一项，未改测试基线。
- 【说明】WarriorSystem 在每次追击起步时读取本次居合 flashes 已命中的目标。输入方向 ±45° 内首领、精英优先，其余先选尚未被追击的目标。同组按输入方向、上一段前进方向的后半平面、其他方向排序，再优先首段未斩过者和近者。只有旧目标时允许回斩。
- 【说明】不增加攻击或递归索敌。沿用 120px、落点避让、PA.warriorFlash、每段 50% 首段伤害及最多三次追击。状态随原事件结束，无跨局存档字段。未启动 M7。

## 太刀极速流 M5 居合·连闪（v239，2026-12-24，用户已试玩通过）

- 【新增】太刀限定第三层单次天赋，前置一闪。独立命名以兼容战士共享机动天赋「连闪」，不修改旧卡、互斥组或断点结构。天赋池新增一项，未改测试基线。
- 【说明】WarriorSystem 仅在追击结束且实际扣血时按 iai.chain 判断，击杀必续，非击杀概率 50%。一闪外最多追加两次。失效未命中、无目标、概率失败或达上限则收刀。每段重新读取方向和检查落点，沿用 120px、0.08 秒与单体扫掠。
- 【说明】同一事件的 flashes 依次保存追击结果，flash 保留首个引用。每段使用首段快照的 50%，经 PA.warriorFlash（physical / melee）进入 hurtEnemy、暴击、防御、吸血、死亡及统计。只在首段结算耗势、流和攻速，最后收刀后开启接触保护。重开时随居合状态清空。
- 【说明】受控模拟与独立 Phaser 刀光预览通过，实战手感待验收。未运行 Vitest / Playwright。

## 太刀攻击成长（v238，2026-12-24，待试玩）

- 【加强】太刀每升一级增加 0.4 点攻击，1 级仍为 15 点。继续旧存档时按已有等级补足成长。大剑和原有生存成长不变。
- 【说明】按战士武器选择等级成长配置，攻击以固定值进入现有 levelGrowth 属性来源。升级提示与属性面板共用配置，断点按等级重算，无新增存档字段。居合与一闪倍率不变。

## 居合起手自动索敌（v237，2026-12-24，待试玩）

- 【调整】太刀满势时，松开方向按居合键或冲刺键，自动瞄准最近能斩到的敌人。按住方向仍可手动瞄准，无目标时沿原朝向出刀。
- 【说明】首段按中心距离选敌，范围为突进距离加扫掠半宽和目标半径。跳过死亡、钻地、无敌及中心重合目标，重合目标仍走原路径判定。只在释放时定向，不向一闪传入模拟方向。伤害、位移、普通冲刺和一闪排序不变。

## 太刀一闪索敌与收刀保护（v236，2026-12-24，待试玩）

- 【调整】一闪方向锥内首领优先于精英，可回斩。其余沿用新目标优先、同组方向优先、就近兜底。范围、倍率、耗势与追击次数不变。
- 【修复】锁定时按双方半径之和加 5px、最少 16px 穿身。前方或侧方最多试探 32px，仅选路径能斩中目标的落点。无安全点时取候选中最小净距最大的点，移动中的怪仍可能靠近。
- 【调整】单段居合或一闪结束后按战斗时间保护 0.2 秒，仅在 EnemySystem 接触判定生效，重开和读档清空。无需迁移存档。
- 【说明】隔离模拟覆盖混战、回斩、边界、保护到期及弹道。未运行 Vitest / Playwright。

## 太刀普通冲刺距离调整（v235，2026-12-24，待试玩）

- 【削弱】PlayerSystem 把 #180 的 1.5 倍基础冲刺加成限定为大剑专用。太刀普通冲刺恢复通用速度，时长、充能和冷却不变。普通冲刺依旧按实际位移的 1/3 积势，单次获取量随之减少。
- 【说明】居合 105px 和一闪索敌、穿身距离沿用原配置。未改其他职业、残心或 M5。未运行 Vitest / Playwright。

## 太刀 M4 一闪（v234，2026-12-24，用户已试玩验收）

- 【新增】太刀限定，居合前置，第二档单次天赋。首段实际扣血后，从落点 120px 内可攻击目标中先选未命中者，再按移动输入 ±45° 和距离排序。无方向时同组取最近。潜地、死亡、首领转阶段排除。无目标结束。
- 【说明】WarriorSystem 沿用同一事件和冲刺保护，首段后立即进入 0.08 秒追加段。锁定初始目标位置后方 16px，夹紧世界边界，连续扫掠只判定锁定者。目标命中前失效则中止，命中后走完穿身段。释放不再扣势，流、回血和攻速只结算首段一次。末段完成后统一收刀、顿帧。
- 【说明】warriorFlashDamage 取首段攻击快照的 50%（基础 210%），不复制首段暴击或防御结果。PA.warriorFlash 为 physical / melee，走 hurtEnemy、护甲、暴击、吸血、统计及死亡处理，来源归入居合。无额外击退、破甲、独立武器经验或递归触发。
- 【说明】隔离模拟覆盖目标排序、原目标兜底、空挥、边界、失效、暂停、重开、单目标和流层消耗。未跑 Vitest / Playwright。后续连锁、折返和穿透未实现。

## 太刀机动调整（v233，2026-12-24，待试玩）

- 【加强】居合改为 105px / 0.16 秒。沿用 warriorIai 的物理近战路径判定、单目标去重和落地步保护。未增加伤害倍率或延长免伤。
- 【清理】移除斩浪卡、路径攻击、倍率、专属运行时绘制、图鉴介绍及面板条目。保留普通冲刺、连闪、三段斩与历史资产。
- 【调整】残心作为太刀独立机动卡。旧太刀断点仅在读取时识别退役卡，移除已学记录并增加一次待选次数。候选卡按现有构筑补位，沿用槽位刷新状态。
- 【说明】受控验证八向落点、90px 处目标、普通冲刺与残心窗口、旧断点补选后重载及异常计数拒读。未运行 Vitest / Playwright。

## 太刀试玩反馈（v232，2026-12-24）

- 【加强】TalentSystem.rollPicks 在太刀开局首抽缺少居合时替换最后一张。仍走可选池，不锁定刷新，不多抽随机数。
- 【修复】WarriorSystem 释放成功清除精英践踏残余推力。PlayerSystem 排除落地步的步行和连续冲刺。保持原方向归一化、56px / 0.16 秒及边界限制。
- 【修复】GameCore.inIaiStep 延续到落地步末。碰撞入口与普通冲刺共享 dashProtected，damagePlayer 保留独立防护。路径攻击仍用 warriorIai 物理近战，未改伤害、统计及回血。
- 【调整】GameScene 按已结算事件去重触发命中顿帧。路径伤害照常逐段结算，落点触发原 30ms 表现。
- 【说明】受控模拟验证首抽、八向位移和落地伤害。用户已试玩 v232 并确认太刀 M3 完成，未运行 Vitest 或 Playwright。

## 太刀 M1–M3 汇合到 v228 主线（v229–v231，2026-12-24）

- 原太刀分支 v194、v195、v196 在整合分支依次顺延为 v229、v230、v231。以下三批记录保留原开发时序和当时的验证范围，主线历史版本不变。
- 保留主动居合，普通挥砍命中积势。流·极只在一次居合命中后结算一次，接入 currentHealingEfficiency。按键沿用遮罩、暂停及倒数拦截。续玩沿用 iaiStacks、iaiDist，突进过程不写入断点。
- 保留 WP-05 至 WP-09 的跃击穿越、冷却、存档及科技功能。M3 和整合后玩法待试玩。

## 太刀重设计 M3：居合专属动作、蓝白路径月弧、真实残影与命中反馈（v231，2026-12-21）

- 依据任务看板 M3 批次（A 蓝白疾风基础表现），在 `feat/katana-active-iai` 分支实施（未提交）。**只改表现层，M2 机制参数（56px / 0.16s、路径半宽 12、积势、无敌时长、命中判定）零改动**；零新增 PNG，全部程序化绘制 + 复用现有素材。
- **居合专属动作**：`KatanaCharacter` 新增 `iaidash` 动作（不新增精灵表）——只复用 `katana-ronin-64x64.png` 既有帧重编排为独立四帧序列：拔刀亮出(attack2, 帧 10/26) → 突进(dash1, 13/29) → 最前(dash2, 14/30) → 收刀(attack3, 11/27)，左右向各一套。帧选择按 `rush.t` 三等分（前 1/3 拔刀、中段突进、末段压前），方向取本次锁定的冲刺方向；与普通冲刺（dash 行四帧低伏循环）和跑动（run 行摆臂）有可辨认的剪影差异。收刀为 rush 结束后 0.12 秒内的纯表现计时（模拟时间驱动，暂停冻结），不延长无敌、不追加伤害、不加起手等待、不减慢 0.16s 冲刺。
- **蓝白路径月弧**：新文件 `rendering/vfx/iaiRushTrail.ts` 程序化绘制（色板 `#57e6ff / #d8f7ff / #ffffff`）。rush 阶段沿「真实已走段」画狭长弧带（两端贴弦、中段鼓出 2–6px 的回旋月弧，量级随真实路径收敛）+ 五层宽度（辉光 ±9 低 alpha → 亮芯白线），判定主体 ±2~6px 与路径半宽 12px 可读对应；覆盖起步到落点（起步端另有两条加速度短线），贴墙零位移不虚构路径；刃头复用 `katana-dash-32x32-10f.png` 帧 0–4 旋转到释放角（1.25×），纹理缺失回退程序化刃弧。rush 结束后由 `settleWarriorIaiRush` 固化最后一段真实路径到 GameCore 新字段 `warriorIaiTrailRelease`，0.22 秒消散段（alpha 衰减 + 芯线尾端前进 + 刃头换 release 帧 5–9）；不做 360° 圆环、不用原地刀光。
- **真实残影**：rush 期间在玩家下层沿真实路径回退绘制 3 个残影（11px 间距、alpha 0.24/0.16/0.08，沿用斩浪先例），回退距离 clamp 到已走段内——不越过实际起点、不越出世界边界、不出现在未走过的位置；残影复用当前居合人物帧（`character` 回调同帧多位置绘制）。本体 alpha 冲刺中压到 0.6 与残影链构成速度感。普通冲刺不进这套表现（分支条件 `warriorIaiRush`，与斩浪 `dashT>0` 分支互不干扰）。
- **命中反馈**：`hurtEnemy` 的 `iaiHit` 分支新增——6 个白/蓝粒子（角度取 `e.seed` 确定性，不推进随机序列）、专属音 `beep(1250, 0.06, "square")`、震屏 +2（上限 8）；`GameCore.warriorIaiHitFx` 记录命中位置，draw 层画白蓝十字芒 + 12 段扩散环爆点（0.18s 模拟时间消散，`drawIaiHitBurst`）。全路径扫掠每目标只调一次 hurtEnemy → 反馈天然每目标一次，不逐帧重复；保留既有居合大字（`iaiDmg` 冰白四层）与飘字，无全屏白闪。
- **状态管理**：`warriorIaiTrailRelease` / `warriorIaiHitFx` 放 GameCore（不进 Player、不进 parity 实体），`resetGame / devClearTalents / devReviveRun` 三处清零；表现绘制全部由模拟时间/固定步状态驱动，暂停自动冻结。
- **受控验收**（临时 Playwright + e2e 模式，跑完已删）：真实浏览器全流程断言全过——3 只沙包挡路径一次居合 `hits=3`、事件 angle=0 与 `trailRelease` 长度 56 一致、每目标 hitFx 恰 1 条、释放后势槽清零；已贴墙朝墙释放 `endX==startX`（零位移收尾）；rush 中暂停模拟时间与 traveled 冻结；重开后 `warriorIaiRush / warriorIaiTrailRelease / warriorIaiHitFx` 全空；控制台 0 报错。截图：`docs/previews/m3-iai-ready.png`（满势提示+势条+沙包参照）、`m3-iai-rush.png`（冲刺中月弧+残影链+速度线）、`m3-iai-hit.png`（爆点+大字）、`m3-iai-end.png`（消散月弧）、`m3-normal-dash.png`（普通冲刺对比，无居合表现）。
- 验证命令：`node scripts/audit-combat-contracts.mjs`（39 分类受击 / 0 错误，无新受击调用点，未改覆盖清单）、`npm run typecheck`、`npm run build`、`git diff --check` 全通过。
- 未验证项：自然长局试玩观感（刀光宽度/残影密度/爆点大小的最终手感由用户裁定）；触屏真机；八方向仅键盘右向截图，方向性由既有 VFX 旋转机制承担未逐方向截图。
- 状态：M3 完成，任务看板标「待验收」，未提交/推送/PR。

## 太刀重设计 M2.1：普通冲刺按实际位移 1/3 积行势（v230 内修订，2026-12-21）

- 用户指出 M2 把「普通冲刺完全不积势」实现成了删除积势，误解了降低积势频率的意图；按最新裁定只做 M2 内小修订，不新增版本号，不改其他机制（走路/挥砍积势、居合无敌、全路径伤害、冲刺 CD、天赋与美术均未动）。
- **改动**：`WARRIOR_BALANCE.iai` 新增 `dashGainMul: 1 / 3`（初始测试值，唯一配置点）；`PlayerSystem.updatePlayer` 普通冲刺位移段在持「居合」的太刀（`iaiKatana`）时，逐帧按 `clamp(p.x / p.y, 24, 世界边界) − 本帧冲刺前位置` 求 clamp 后实际位移，乘以 `WB.iai.dashGainMul` 后经统一入口 `warriorIaiGainDistance` 积累行势。势满时统一入口自行停攒；`warriorIaiRush` 居合冲刺走独立状态机，不经过该分支，仍不积势。
- **受控验收**（临时 Playwright，跑完已删）：4 组测试全过——
  1. 未满势普通冲刺实际位移 70px，行势 `warriorIaiDist` 增加 70/3 ≈ 23.333px（`stacks=0`），增量恰好为实际位移 × 1/3；冲刺后静置 10 帧无额外增长；第二次冲刺增量同样等于本段实际位移 × 1/3，多帧不重复计算同一段位移。
  2. 距右墙 5px（x=1363）冲刺：clamp 后实际位移 5px、行势 +5/3 ≈ 1.667px，终点 x=1368；已贴墙再冲一次实际位移 0、行势与层数增量均为 0。
  3. 满势只按空格释放居合冲刺：实际位移 56px，结束后 `warriorIaiStacks=0`、`warriorIaiDist=0`、事件 1 条，居合冲刺自身不回馈势能。
  4. 走路 30 帧行势增量等于实际位移；普通挥砍首次命中增加 `hitGain=0.5` 层等值行势（45px）；大剑/射手/法师普通冲刺的位移与充能消耗照常、`warriorIaiStacks/Dist` 恒 0。
- **文档同步**：`CHANGELOG.md` / `changelog.ts` 的 v230 条目与太刀「居合」卡文案由「不积势/不攒势」改为「按实际位移 1/3 积行势」，不新增版本号。
- 验证命令：`node scripts/audit-combat-contracts.mjs`（0 错误）、`npm run typecheck`、`npm run build`、`git diff --check` 全通过。
- 未验证项：自然长局试玩中 1/3 效率的满势节奏与手感（初始测试值，待实机裁定）；触屏真机。
- 状态：M2.1 修订完成，任务看板 M2 回标「待验收」，未提交/推送/PR。

## 太刀重设计 M2：智能冲刺、居合无敌与全路径斩击（v230，2026-12-21）

- 依据 `docs/katana-speed-school-task-board.md`（最新试玩裁定优先）M2 批次，在 `feat/katana-active-iai` 分支继续实施（未提交）。用户试玩反馈：未满势完全不能冲刺太难受、居合无无敌不合理、允许普通冲刺兜底但不许靠频繁冲刺刷居合。
- **智能冲刺**：`PlayerSystem` 对持「居合」太刀的冲刺输入按势能分流——上升沿满势才调 `releaseIai()`，未满势回退普通冲刺（保留机动性）；普通兜底冲刺在 M2 初版**不再积累行势**（删除冲刺位移段的 `warriorIaiGainDistance`），该规则已由上方 M2.1 修订为按 clamp 后实际位移 × 1/3 积累行势；「居合」键（J）仍是满势专用输入（GameScene 即时转发，未满势无效）。
- **居合无敌**：`CombatSystem.damagePlayer` 新增 `if (this.warriorIaiRush)` 完全免伤（dodged 口径，不耗护盾、无受击副作用），置于跃击无敌之后、闪避掷骰之前；**绑定 warriorIaiRush 生命周期**（起步→结束，0.16s），无独立计时器残留；普通冲刺无无敌。
- **全路径斩击**：删除 M1 落点单次 100° 扇形；`updateWarriorIaiRush` 每个固定步对「上一位置 → 新位置」线段做 `sweepWarriorIaiPath`（`pointSegmentDistance ≤ WB.iai.pathHalfWidth(12) + e.r` 即命中，私有命中集 `record.hits` 去重），起点/中段/终点均覆盖、高速不穿漏；伤害/击退/流派状态在释放时固化进 `WarriorIaiRushState`（dmg/knock/greatIai/flowConsume/flowOwned/flowCap）；每目标直接 `hurtEnemy(e, dmg, 0, 0, { src:"iai", ...PA.warriorIai, iaiHit:true })` 一次，无终点补刀；流消耗/补层/破甲/攻速窗口在收尾 `settleWarriorIaiRush` 每事件处理一次。
- **受控验收**（临时 Playwright，跑完已删）：10 组断言全过——未满势空格普通冲刺且不积势（该条已被 M2.1 修订为按实际位移 1/3 积行势）、走路积行势/命中积斩势、满势空格与 J 释放且双输入不双释放、居合冲刺免伤且不耗盾/结束后恢复可受伤、普通冲刺照常受伤、起点/中段/终点三目标路径命中、同目标单次结算无终点补刀、多目标击杀计数不重复、贴墙 clamp 与真实位移一致、大剑与射手冲刺回归。截图：`docs/previews/m2-full-hint.png`（[空格/J] 提示）、`m2-rush-invuln-midflight.png`。
- 契约审计：受击分类调用点 38 → 39（新增全路径直接 hurtEnemy 调用点），已 `--write` 刷新 `docs/combat-coverage.md`。
- 未验证项：自然长局试玩手感（56px/0.16s、路径半宽 12px、无敌体感待实机裁定）；触屏真机。
- 状态：M2 代码与受控验收完成，任务看板标「待验收」，未提交/推送/PR。

## 太刀重设计 M1：居合替换普通冲刺（v229，2026-12-21）

- 依据 `docs/katana-speed-school-task-board.md`（2026-12-21 最新规则优先于旧总纲）M1 批次，在 `feat/katana-active-iai` 分支继续实施（未提交）。
- **输入替换**：持有「居合」的太刀，冲刺键（默认空格）与「居合」键（默认 J）为**同一命令** `warriorIaiRelease` 的两个输入别名——`GameScene` keydown 对两个键即时转发同一命令（非 katana 或未持居合时返回 false 落回原逻辑）；`PlayerSystem` 对触屏冲刺按住态做上升沿触发同一命令。满势才释放，**未满势无普通冲刺兜底**；同一帧双键连按只成功一次（第一次消耗势能并进入冲刺态，第二次被运行态拒绝）。
- **真实位移**：新增 `WarriorIaiRushState`（GameCore 字段 `warriorIaiRush`，resetGame / devClearTalents / devReviveRun 清零），**不复用 p.dashT**。释放时锁定方向（移动输入优先八向、对角归一化、无输入回退最后非零朝向、p.dx/p.dy 同步），`updateWarriorIaiRush` 在 `updatePlayer` 中按 56px/0.16s（`WARRIOR_BALANCE.iai.rushDist/rushDuration`，保守测试值）推进真实位移、每步世界边界 clamp（贴墙即停、traveled 不虚增）；冲刺态独占位置（普通移动/冲刺跳过）、期间暂停自动挥砍、期间不新增无敌/免伤、不消耗冲刺充能、不触发任何 `dashT` 结束钩子（斩浪/残心/连闪/三段斩/装填）。
- **过渡结算**：斩击在冲刺落点结算一次 100° 扇形（沿用 `PA.warriorIai → hurtEnemy` 与 420% 倍率，M2 将替换为全路径判定）；`IaiEventRecord` 新增 `endX/endY` 记录真实终点，命中快照在落点采样。
- **受控验收**（临时 Playwright 脚本，跑完已删，结果记录于此）：11 组断言全过——满势空格真实位移 ≈56px 且事件一次、未满势无位移无兜底、J+空格双输入只生成一次居合、对角归一化（dx≈0.7071、位移 56×0.7071px）、无输入回退朝向、贴墙 clamp（x≤1368、事件终点=实际位置）、冲刺中 damagePlayer 照常掉血（无免伤）、斩浪/连闪/残心钩子零触发且充能不变、暂停冻结/恢复完成、重开/清天赋/DEV 复活无残留、大剑与射手普通冲刺位移与充能消耗回归、无居合太刀普通冲刺保持。证据截图：`docs/previews/m1-rush-before.png`、`m1-rush-midflight.png`、`m1-rush-settled.png`（相机跟随角色，位移以数值断言为准；截图展示满势提示与落点刀光）。
- 未验证项：自然长局试玩手感（56px/0.16s 待实机裁定）、触屏上升沿路径未在真机验证（逻辑与键盘同一命令）。
- 状态：M1 代码与受控验收完成，任务看板标「待验收」，未提交/推送/PR。

## 太刀重设计第一批：主动居合核心（v229，2026-12-20）

- 分支 `feat/katana-active-iai`（基于 `ba469fe`）：在旧版太刀基础上迭代，只改 `warriorStyle === "katana"` 分支，不新建游戏系统、不重构天赋池、不删旧卡、不动大剑。
- **势能槽统一**：`warriorIaiStacks / warriorIaiDist` 数据结构与上限不变；行势沿用 `PlayerSystem` 的移动/冲刺距离累积（原 `addIaiDistance` 迁至 `WarriorSystem.warriorIaiGainDistance` 作为唯一累积入口，避免 PlayerSystem↔WarriorSystem 循环引用）；新增斩势在 `resolveWarriorSwing` 的太刀普通挥砍命中后调用 `warriorIaiGainHit`（配置 `WARRIOR_BALANCE.iai.hitGain = 0.5` 层/次，**保守测试值**，无旧数据依据）。两种来源共用同一槽、满层停攒、释放后整槽清零。
- **主动释放**：删除 `iaiReady` 与 `updateWarriorCombat` 中的满势自动居合分支；新增 `WarriorSystem.warriorIaiRelease`（GameCore 绑定为 `core.releaseIai()`，由 `GameScene` keydown 调起，命令内部校验职业/流派/状态/势能）。伤害 `warriorResolvedDamage(…, iaiCap, flow, flowConsume)`、击退、流消耗/补层、锐势窗口、`dmgBy.iai` 统计全部沿用旧满势居合同一条管线（`PA.warriorIai → hurtEnemy`），空挥同样消耗势能。
- **方向性伤害（定向验收后修复）**：`warriorIaiRelease` 的 `spread` 由 `Math.PI * 2` 改为 `style.spread`（太刀 100° 扇形），`preciseSector: true` 中心口径随八向 `angle` 做扇形判定——伤害判定方向与事件记录方向一致，不再是 360° 整圆；同时取消 `spin: true`（整环旋斩素材 `drawIaiSpinSlash` 及其注册逻辑保留未删，供后续方向居合美术批次复用）。受控 e2e 四方位/八方向实测：朝上释放时上方 30px 敌人受击、下/左/右 30px 敌人不受击；八方向各释放一次，扇形命中集合与 ±50° 半角一致。
- **八向方向**：`iaiReleaseDirection` 读取触控八向向量或键盘 WASD/方向键（与 `PlayerSystem` 同口径），无输入时回退 `player.dx/dy` 朝向（开局默认朝右），归一化后写入事件记录并作为刀光起始角。
- **事件记录**：`types.IaiEventRecord`（id/x/y/angle/dx/dy/stacks/t/hits{enemy,hpLost,killed}/styles/followUps）；`GameCore.warriorIaiEvents / warriorIaiEventSeq` 在 `resetGame` 与 `devClearTalents` 初始化；hpLost 以受击前 HP 封顶，killed 按 `e.dead || hp<=0`。本批 `styles`/`followUps` 恒空/0，追加攻击不得重触发居合、不得重复耗势、不得无限循环的约束由后续五大流派实现自证。
- **键位**：`KeyAction` 新增 `"iai"`（默认 `J`），`KEY_ACTIONS` 自动出现在设置面板；`loadKeyBindings` 仿 `nextWave` 先例为旧存档补默认键并避让冲突（`pixelrogue_keys` 存储键与格式不变，旧存档兼容）。
- **表现**：方向性居合复用普通太刀方向刀光帧（26px 前移、随释放角翻转）与冰白四层大字飘字、震屏；取消整环旋斩素材调用；`draw.ts` 在势满且战斗态时于角色头顶脉冲显示 `[J] 居合` 提示（随自定义键位更新）；未新增/替换任何美术资产。
- **验证**：`npm run typecheck`、`npm run build`、`node scripts/audit-combat-contracts.mjs`（71 攻击声明 / 38 分类受击 / 2 HP 扣除点 / 17 怪物配置 / 18 图鉴，0 错误）全绿；按 2026-10-29 验证标准未运行 Vitest / Playwright，实机试玩待用户验收（方法见交付报告）。
- **留痕与待后续跟进**：
  - `warriorBalance.iai.hitGain = 0.5` 为保守测试值，试玩后按手感再调；
  - 触屏未加「居合」按钮（本批仅键盘键位），留待触控批次；
  - `C 面板`「居合势」行满势文案改为「按 [键] 释放」，与 HUD 提示同源 `keyLabel(core.keybinds.iai)`；
  - 五大流派（残影流/剑气流等）读取 `warriorIaiEvents` 末条记录的接入点已预留，具体效果留待后续批次。

## WP-06：三轨音频架构、领域 OGG 瘦身与音频设置升级（v195，2026-12-20）

- 依据 `docs/steam-release-plan.md` §四、§六（WP-06），在独立分支 `feat/wp-06-audio-system`（基于 `feat/wp-05-readability-display@480cddf`）完成纯音频架构、发布格式与设置 UI 升级，未修改任何 `src/game/core/` 战斗规则或 RNG：
  - **偏好存档兼容升级（`src/services/AudioSettings.ts`）**：保持 `pixelrogue_audio` 键名及 `SaveBackend` 坏档不覆写契约，保留 `masterVolume` / `sfxVolume` / `muted`，新增 `bgmVolume`（默认 `0.7`）与 `muteOnBlur`（默认 `true`）；读取旧 `v: 1` 存档自动补齐默认值且不置 `lastError`，写入格式为 `v: 2`。
  - **三轨总线、BGM 控制器与清单（`src/game/data/audioCatalog.ts`、`src/services/AudioService.ts`、`src/game/scenes/GameScene.ts`）**：建立 `Master → BGM (bgmDuckGain → bgmGain) / SFX` 三轨 `GainNode` 平滑过渡；新增 `setWindowFocused()` 接入 `GameScene.ts` 的 `blur` / `focus` / `visibilitychange` 实现失焦自动静音与切回平滑恢复；新增 `syncBgm(scene, ducked)` 支持 `menu` / `combat` / `abyss`（W21+）/ `boss` / `rest` / `victory` 无缝循环、Crossfade 与暂停/C 面板自动 Ducking（35%）；`audioCatalog.ts` 集中管理 BGM/SFX 外部清单（未放入素材前 `file: null` 不发无效 `fetch`）；内建独立 `xorshift32`（零 `Math.random()` 干扰）实现高频事件冷却节流、并发声部上限、±6% 音高随机及经验球 `0.45s` 连拾五声音阶递增封顶复位（识别现有经验球 `beep` 签名路由，未修改 `ProgressionSystem.ts`）；领域音频加载支持 `.ogg` / `.wav` 互为回退。
  - **56 个领域音效 WAV → OGG 瘦身（`scripts/publish-domain-assets.mjs`、`src/game/data/domainAudio.ts`、`public/assets/audio/domain/`）**：发布脚本改为读取 `process.env.FFMPEG_PATH || 'ffmpeg'`（无硬编码本机路径），以 `libvorbis -q:a 5` 转码发布并更新 `domainAudio.ts` 指向 `.ogg`；保留 `assets/audio/domain/` 全部原始 WAV（58 个 / `6,574,712 B`）；经 `ffmpeg -v error -f null -` 逐一确认 56 个 `.ogg` 可解码后移除发布目录旧 `.wav`。`public/assets/audio/domain/` 总体积由 `3,921,184 B` 降至 `544,870 B`（-86.1%）。
  - **音频设置 UI 升级（`src/ui/AudioSettingsUI.ts`、`index.html`、`src/styles/settings.css`）**：沿用 `.px-panel` / `.px-card` / `.px-keycap` 风格，新增「音乐音量（BGM）」滑条（含百分比与方向键微调）与「切出窗口自动静音」开关，保留全部静音 `[M]`、试听音效、恢复默认与 Esc 逐层返回。
- **验证证据**：`npm run typecheck`、`npm run build`、`git diff --check` 全绿（修复了 `applyBusVolumes` 默认参数字面量类型标注）；本机 Chrome（Playwright 预览服 `http://127.0.0.1:4173/`）实测 56/56 个 `assets/audio/domain/*.ogg` HTTP 200 且 `AudioContext.decodeAudioData` 解码正常（`field-deploy.ogg` 0.247s/2ch/48kHz 播放无报错）、零控制台 error/warning、零 404 及无效 `bgm/*` / `sfx/*` 请求；验证 BGM 滑条方向键 `70%→71%→70%`、失焦静音开关、写入 `v: 2`、Esc 逐层返回、`v: 1` 存档补齐默认及坏档不覆写；`1280×720` 下 `scrollHeight === clientHeight === 544px` 无滚动条。`src/`、`scripts/`、`index.html` 无硬编码本机 ffmpeg 路径。
- **未验证/后续项**：外部 BGM 与全武器/战斗采样 SFX 清单当前均为 `file: null`（待人工置入商用授权素材）；切出系统窗口的物理听感静音尚未人工复核；`scripts/publish-domain-assets.mjs` 运行按 LF 写入 `domainNumberArt.ts`（`git diff --ignore-cr-at-eol` 确认零内容变更）。

## WP-05：战场可读性、打击感升级与画面/辅助设置（v194，2026-12-20）

- 依据 `docs/steam-release-plan.md` §四、§六（WP-05）与 `docs/task-last-enemies-indicator.md`（分支 `feat/wp-05-readability-display`，基于 `ba469fe`），由 `/swarm` 三路独占文件并行实现并经只读核验与浏览器实机验收：
  - **画面与辅助设置及缩放适配（`src/services/DisplaySettings.ts`、`src/ui/DisplaySettingsUI.ts`、`SettingsUI.ts`、`GameUI.ts`、`settings.css`、`main.ts`、`index.html`）**：镜像 `AudioSettings.ts` + `SaveBackend` 契约（键 `pixelrogue_display_v1`，`{ v: 1, ...prefs }` 校验、坏档不覆写并记录 `lastError`，内存快照即时生效并订阅通知）；`main.ts` 按 `scaleMode` 实时更新 `#stage` 尺寸（`"fit"` 默认 16:9 等比填满并保持 `pixelated` 采样，`"integer"` 回退原整数倍缩放）；`#ov-display` 子窗口复用 `.px-panel`/`.px-card`/`.px-keycap` 并支持 6 项设置、恢复默认、错误提示、`trapTabFocus` 与 Esc 逐层返回；`GameUI.syncLowHp()` 读取 `lowHpVignette`。
  - **视野外指示器、受击剪影闪白与渲染过滤（`src/game/rendering/OffscreenIndicators.ts`、`PixelPainter.ts`、`draw.ts`）**：`OffscreenIndicators.ts` 全 `fillRect` 绘制、零 `Math.random`、确定性相位 `Math.sin(core.time * ...)`、仅 `state === "play" && wavePhase === "fight"` 显示（红粗 Boss/精英、金菱宝箱/徽记/精英金球、存活 `1..8` 青脉冲最近敌人箭头及视野内头顶标记，避开顶部 HUD）；`PixelPainter.ts` 新增 `sprite()` 可选 `silhouette`、`silhouetteOverride` 与 `alphaScale`；`draw.ts` 升级敌人受击闪白为纯白精灵剪影（缺图回退原方块逻辑），接入 `damageNumbers`（`"important"` 保留暴击/真伤/反应/居合/三段斩/大字/治疗/系统提示，`"off"` 仅隐藏普通伤害飘字）、`allyFxOpacity`（不波及玩家本体与敌方预警）与 `highContrastTelegraph`（复用真实预警几何与敌弹外框），并确保顶部 HUD 仅在 `state === "play"` 绘制。
  - **表现层顿帧与震屏缩放（`src/game/rendering/Hitstop.ts`、`GameScene.ts`）**：纯表现层 `Hitstop`（不进入 `GameCore`，不改变 `FixedClock`/dt/RNG），钳制 `25–40ms`、单帧 `dtMs` 封顶 `100ms`、按事件冷却；`GameScene.ts` 通过 `WeakSet`/引用水位线只读观测 Boss 换阶段（40ms/400ms）、黑洞落地（34ms/450ms）、三段斩（32ms/280ms）与居合（30ms/280ms），触发渲染帧保持（模拟/输入/音频照常），相机震屏偏移按 `shakeStrength` 缩放而不改写 `core.shake`。
- **验证与返工闭环**：验证轮检出并修复 2 处问题——`GameScene.ts` 中 `DomainState` 误导入（改用 `../data/domain` 的 `DomainWeaponState`）与 `settings.css` 中 `.display-row-inline` 缺 `flex-direction: row` 导致 `1280×720` 下开关卡纵向撑高溢出。最终 `npm run typecheck`、`npm run build`、`git diff --check` 全绿（退出码 0），`src/game/core/`、`src/game/data/`（除本轮文档更新的 `changelog.ts`）零改动、无新增 `any` / `Math.random`。`1280×720` 浏览器验证（0 控制台/页面报错）：`"fit"` `#stage=1280×720`、`"integer"` `#stage=960×540`、6 项设置刷新持久保留、坏档 `{INVALID_JSON!!!` 不覆写且显示错误提示、Esc 逐层返回、C 面板无顶部 HUD 透字、受控 `fight` 夹具下红/青/金指示器清晰且 10 只怪（> 8 阈值）自动隐藏青色箭头。
- **未实机验证项与留痕**：顿帧手感、受击纯白剪影闪白、友方特效透明度、伤害数字过滤与敌方预警高对比度目前完成代码审计与构建通过，尚未在自然战斗长局中实测；按 2026-10-29 验证标准未运行 Vitest / Playwright；用户已在本机启动 `npm run dev` 试用。

## WP-04：五大核心 UI 像素化重塑（v193，2026-12-20）

- 依据 `docs/steam-release-plan.md` §1 与 §6 WP-04（分支 `feat/wp-04-pixel-ui-redesign`，基于 `117609e`，代码提交 `00158d3`），由 `/swarm` 四路独占文件并行实现并经三轮只读核验与浏览器实机验收：
  - **外壳、开始/选人/结算与模态隔离（`index.html`、`GameUI.ts`、`StartMenuUI.ts`、`GameOverUI.ts`、`base.css`、`start-menu.css`、`game-over.css`、`GameScene.ts`）**：`index.html` 从 `101,219 B` 瘦身至 `28,865 B`（-71.5%），21 处内联 `<svg>` 全部替换为 `<span data-icon>` 占位并由 `GameUI.hydrateIcons()` 幂等水合；移除「试玩版」字样，选择卡接入复用 `public/assets/characters/` 7 套真实素材的 `48×44` `pixelated` `<canvas>` 预览与真实配置四维属性条；`MutationObserver` 同步 `#stage.modal-open` 隐藏底层非暂停浮层（含 `ov-start` 防止 `#btn-pause` 穿透），桌面端 `#btn-pause` 悬停/聚焦显形避免与右上 Canvas `[P]` 重复；`GameScene.ts` 补齐 `attr` 态 `R` 键调用 `core.refreshAttr()`。
  - **属性强化、天赋三选一与波次休整结算（`RestAndLevelUI.ts`、`rest-and-level.css`）**：`#bp-attr` 收紧至 `max-height: 43%`（实测 `top=401.47px` 低于 `1280×720` 下画面中心 `360px`），呈现稀有度彩带、`[1]-[4]` 键帽、`32×32` 像素图标、大号增量、基于 `clonePlayer + attributeStatSources + applyTalentStatProjection` 的真实 `当前 → 选后` 对照条与底部 `刷新 [R]` / `查看属性 [C]`；`#bp-level` 补链层级进度点并移除 `.ds` `max-height: 82px` 截断；`#bp-rest` 重构为 3 枚紧凑战果徽章（0 承伤高亮「无伤」）、降序横向伤害柱状占比条、基于真实 `WaveSystem`/`BOSS`/`ELITE_AFFIX_FROM` 的下一波情报栏与 `开始下一波 [F]`；修复 `.hidden` 被 `display: inline-flex` 覆盖导致 `#bp-boxskip` / `#bp-subswap` 误显及属性卡重复 `上限` 文案。
  - **C 面板 RPG 档案化（`StatsPanelUI.ts`、`DomainStats.ts`、`stats-panel.css`）**：顶部新增 `#stats-hero-banner`（包围盒居中 `48×48` 像素小像、`Lv/W`、武器经验条、4 项大字 KPI 卡）；左栏拆为高对比 `.px-card` 分组块、可折叠 0 值次级项、清除宽斜杠 `／`、长值行整行排布消除拆字与孤字，并收紧内边距确保「生存」与「续航」卡完整露出于首屏折叠线上方；右栏重构为紧凑武器卡（移除全部 5 个特殊武器分支与顶栏重复的武器进度条）+ 默认首屏可见的已学天赋像素图标徽章网格与固定详情槽；`open()` / 关闭按钮与顶栏键帽动态同步 `core.keybinds.stats`；`#ov-stats` 遮罩升至 `rgba(7, 8, 15, 0.97)` 并为 `.stats-topbar` 补实底 `var(--px-surface-l1)`。
  - **局内顶部 Canvas HUD（`draw.ts` 仅改 `ctx.screen()` 第 1651 行之后）**：左上紧凑 `Lv.X` 徽章 + 带 `WeakMap<GameCore, HudHpTrailState>` 延迟扣血白条与整数血量的描边像素血条；中上按 `measureText` 自适应宽度的波次胶囊与清场细条（Boss 波让位不重叠）；右上像素骷髅击杀数与 `[P]` 键帽；限定 `if (this.state === "play")` 绘制（涵盖 `play/levelup/report`，排除 `start/stats/pause/over`）杜绝透出模态层。
- **验证与返工闭环**：首轮实机验收检出 7 项缺陷（法师武器页返回按钮裁切、`#bp-boxskip`/`#bp-subswap` 覆盖 `.hidden` 误显、`#bp-attr` 遮挡中央角色、重复 `上限` 与 `连闪` 截断、领域/射手右栏徽章底边截断、左栏拆字与角色小像偏小偏下、`#btn-pause` 开始页穿透与重复）及用户追加的 `#ov-stats` 2 处细节（HUD 透字、重复武器进度条与左栏间距）均已完成修复并经复验；`npm run typecheck`、`npm run build`、`git diff --check` 全绿；`01-start-menu` 取自生产 `vite preview`，其余 `1280×720` 截图取自 DEV `--mode e2e` 受控状态。按 2026-10-29 验证标准未运行 Vitest / Playwright。
- **留痕与待后续跟进**：
  - `index.html` 最终 `28,865 B`（高于早期 `15–20 KB` 粗估），系保留完整模态 DOM 骨架与 13 张带 `<canvas>` 预览舞台的选择卡，重复内联 `<svg>` 已清零。
  - 导弹武器因含 8 项参数（4×2 网格）且 `.weapon-card` 限高 `36%`，`当前升级`（默认折叠）仍位于 `#stat-weapon` 内部滚动折线以下（实测 `weaponScrollOverflow: 181px`），后续如需首屏直视可将其提到参数表上方。
  - `draw.ts` 中 `ctx.screen()` 之前只读段仍保留旧 `"Press Start 2P"` / `16px` 世界文字（不在 WP-04 改写边界内）；自然长局手玩与实际德/俄译文极限宽度待后续批次验证。

## WP-03：统一存档抽象层、战绩 v2 与生产构建剥离预览页（v192，2026-12-20）

- 依据 `docs/steam-release-plan.md` 第零、五、六节 WP-03（在 `feat/wp-02-pixel-ui-foundation` 分支继续推进，基于 `c20aa6b`）：
  - **统一存档抽象层 `SaveBackend`**：新建 `src/services/SaveBackend.ts`（`SyncSaveStore` / `SaveBackend` 同步与异步兼容契约、`createLocalStorageBackend()`、`saveErrorMessage()`、以及预留给 WP-14 Electron 文件 / Steam Cloud 的单一注册入口 `registerSaveBackend()` / `getSaveBackend()` / `resetSaveBackend()`）。
  - **收口 5 个存储模块**（保持原有键名不变，统一「损坏/不兼容数据绝不覆盖、记录 `lastError`」契约）：`StorageService`（`pixelrogue_records`）、`CodexStore`（`pixelrogue_codex`，补 `!Array.isArray` 校验）、`AudioSettings`（`pixelrogue_audio`，补构造注入、`!Array.isArray` 校验与写前 `read()` 保护）、`keybindings`（`pixelrogue_keys`，新增 `getKeyBindingsLastError()`，保留 v128 `nextWave` 回退，写前检查冲突/损坏返回 `false`）、`tutorialState`（`pixelrogue_tutorial_v1`，导出 `TUTORIAL_KEY` 与 `getTutorialStateLastError()`，校验 `seen` 为布尔映射，写前保护损坏数据返回 `false`）。
  - **战绩结构 v2（向下兼容 v1）**：`src/services/StorageService.ts` 导出 `RUN_RECORD_VERSION = 2` 与 `RunRecordWeapon`，在保留必填 `d/t/k/lv/w/up/dmg` 前提下新增可选字段 `v?: 2`、`prof`、`weapon`、`difficulty`、`victory`、`totalDamage`、`eliteKills`、`bossKills` 并做严格类型/枚举校验（拒绝未知版本与数组）；旧 v1 记录原样返回不改写。`GameCore.gameOver()` 写入完整 v2 字段（`difficulty: 0`、`victory: false`，`common` 省略 `weapon`）。
  - **剥离生产预览页**：`vite.config.ts` 新增仅生产构建生效的 `stripDevPreviewDirs()` 插件（`apply: "build"`，`closeBundle`），相对路径越界校验后从 `dist/` 移除 `boss-preview`、`laser-vfx-preview`、`missile-vfx-preview`，不改动 `public/*-preview/`、`scripts/build-*-preview.mjs` 与 `npm run dev`；同步修正 `docs/laser-vfx-assets.md` 过期说明。
- **验证**：`npm run typecheck` 通过（exit 0）；`npm run build` 通过（exit 0）；`git diff --check` 通过；核实 `dist/` 仅含 `assets`、`index.html`、`PHASER-LICENSE.md`、`THIRD_PARTY_NOTICES.md`，三个 preview 目录均不存在，而 `public/` 下三目录完整保留。按 2026-10-29 验证标准未运行 Vitest / Playwright。
- **留痕与待后续跟进**：
  - `src/input/joypadSettings.ts`（`pixelrogue_joypad`）未列入本次 5 模块收口清单，可后续一并接入 `SaveBackend`。
  - 旧字体 `public/assets/fonts/press-start-2p.ttf`（115,280 B）、`public/assets/fonts/OFL.txt` 与 `public/THIRD_PARTY_NOTICES.md` 第 5 行目前仍保留（WP-02 有意暂留）：离线脚本 `assets/characters/domain/export-animation-preview.py:13` 仍直接引用该字体文件，`BossRenderer.ts` / `BossVfx.ts` / `draw.ts` 仍残留无 `@font-face` 的 `"Press Start 2P", monospace` 字符串，`README.md:506` 仍提及 `assets/fonts/OFL.txt`。待确认迁出/替换脚本字体后一并清理。
  - 若 WP-14 注入纯异步后端，需在构造 `GameCore` / `AudioService` / `GameUI` 前完成快照预热，以适配现有同步读写入口。

## WP-02：像素 UI 视觉底座改造（v191，2026-12-20）

- 依据 `docs/steam-release-plan.md` §1 与 §6 WP-02（分支 `feat/wp-02-pixel-ui-foundation`，基于 WP-01 `8d53e9c`），由 `/swarm` 三角色并行完成并验收：
  - **全语种像素字体与 Tokens**：安装官方 OFL 字体 `public/assets/fonts/fusion-pixel-12px-proportional-zh_hans.otf.woff2`（694,824 B，v2026.11.10）及 `OFL-FusionPixel.txt`，于 `public/THIRD_PARTY_NOTICES.md` 登记（保留原 `press-start-2p.ttf` / `OFL.txt`）；`src/main.ts` 预加载 `12px "Fusion Pixel 12px"`（失败仅告警不阻塞）。新建 `src/styles/tokens.css` 并于 `game.css` 首行引入，复用 `palette.ts` 29 色、建立 L0–L3 表面层级、高对比文字色（`#eef1fb` / `#a7b3d6` / `#677399`）及 `.px-mask` / `.px-panel` / `.px-card` / `.px-card-r0..r3` / `.px-keycap` / `.px-icon` / `.px-num`；`base.css`、`rest-and-level.css`、`stats-panel.css` 及 `PixelPainter.ts` 统一字体族并开启 `tabular-nums`，清除所有旧 `"Press Start 2P"` / `"Microsoft YaHei"` / `"Segoe UI Emoji"` / `Consolas` CSS 覆盖。
  - **16×16 像素 SVG 图标与 Emoji 清理**：新建 `src/ui/icons.ts`（96 个 16×16 `shape-rendering="crispEdges"` 图标，水平行程合并+缓存，100% 配色源自 `PALETTE_HEX`，零 `any`），提供 `renderIcon` / `iconForEmoji` / `replaceEmojisWithIcons`（纯文本 `esc()` 转义防 XSS）/ `renderTalentIcon` / `renderSourceIcon` / `renderStatIcon`。替换 `index.html`、`uiShared.ts`、`StartMenuUI.ts`、`RestAndLevelUI.ts`、`StatsPanelUI.ts`、`GameOverUI.ts`、`GameUI.ts`、`CodexUI.ts`、`DomainStats.ts`、`TouchControls.ts`（修复 dispose 覆盖 `#btn-pause` 图标）、`DevPanel.ts` 中全部硬编码系统彩色 Emoji；**不修改** `src/game/data/talents/` 及任何战斗规则。
- **字库覆盖核验**（`fontTools`）：38,213 码点，ASCII 95/95、俄文西里尔 67/67、韩文音节 11,172/11,172、日文假名及采样汉字 100%、简繁 UI 采样 100%、德法西葡拉丁重音 74/75（仅缺 `€`），全仓 UI 中文字符无缺失。
- **验证**：`npm run typecheck` 通过（exit 0）；`npm run build` 通过（exit 0，1.51s，`dist/assets/fonts/` 字体路径解析正确）；`git diff --check` 通过；静态扫描 `index.html` 与 `src/ui/`（除 `icons.ts` 映射表外）零 Emoji 残留。1280×720 系统 Chrome 预览与 E2E 实查 5 张画面（开始页、职业选择页、属性强化卡、波次结算、C 面板）：零控制台报错、零失败请求、字体 HTTP 200 加载、`nonCrisp: 0`、`emojiMatches: []`。
- **未阻塞/待后续跟进**：
  - 波次结算验收截图因测试脚本未写入 `core.waveDamage()` 底层状态显示为空态；`renderDamageLabel` 已静态核对。
  - 预存布局问题（留待 WP-04）：720p 下 `rest-and-level.css:334-340` 的 `#bp-rest` 右沿与 `#btn-pause` 左沿约重叠 9.3px；`#attr-title` 计算字号为 `11.52px`（略低于 12px 原生像素尺寸）。
  - `draw.ts`、`BossRenderer.ts`、`BossVfx.ts` 中传给 `PixelPainter` 的旧 `"Press Start 2P"` 字面量已在渲染时被 `PIXEL_FONT_FAMILY` 覆盖，后续可顺手清理。

## WP-01：拆分 GameUI/CSS 并彻底移除熔炼与置换（v190，2026-12-20）

- 依据 `docs/steam-release-plan.md` 第零、一、六节 WP-01（代码提交 `9d60265`，分支 `refactor/wp-01-ui-split-remove-swap`）：
  - **彻底删除熔炼与置换**：删除 `src/game/core/SwapSystem.ts`；移除 `GameCore`（`openSwap` / `setSwapTarget` / `selectedCount` / `selectMaterial` / `melt`、`swapUsedThisRest` / `swapOpen` / `swTarget` / `swSel`、`legacyAvailTalents` / `cardsOfTier` 绑定）、`TalentSystem.legacyAvailTalents`、`WaveSystem.cardsOfTier` 与重置语句、`types.GameState` 的 `"swap"`；删除 `index.html` 的 `#bp-swap` / `#bp-swapbtn` 及 CSS 中 317 行熔炉/置换规则。
  - **无损拆分前端文件**：`src/ui/GameUI.ts`（2811 行 → 379 行薄门面）拆出 `uiShared.ts`、`StartMenuUI.ts`、`RestAndLevelUI.ts`、`StatsPanelUI.ts`、`GameOverUI.ts`、`SettingsUI.ts`（`StatsPanelUI.ts` 保留全部六武器详情，WP-04 可进一步细分）；`src/styles/game.css`（2209 行 → 6 行 `@import` 入口）按原层叠顺序拆出 `base.css`、`start-menu.css`、`rest-and-level.css`、`stats-panel.css`、`settings.css`、`game-over.css`（保留 1892 行 + 删除 317 行 = 2209 行）。
  - **刻意保留**：法师大法师副元素交换（`#bp-subswap` / `swapMageSubOrder`）、元素反应 `melt`（融化）、`TouchControls` 使用的 `.key`、历史对照 `tests/browser/original.spec.ts` / `tests/parity.test.ts` 与 `src/game/data/talents/legacy.ts`（`LEGACY_UPGRADES`）。
- **测试断言清理留痕**（因 `tsconfig.json` 包含 `tests/`，按策划案决策 5 同步移除已失效的熔炼测试引用）：
  - 删除 `tests/helpers.ts` 的 `meltRollFor`。
  - 清理 `tests/game.test.ts`、`tests/panel-commands.test.ts`、`tests/s4c-c3-baseline.test.ts`、`tests/s4c-c3a-life.test.ts`、`tests/s4c-c3b-shield.test.ts`、`tests/s4c-c3c-runtime.test.ts`、`tests/s4c-damage-talent-sources.test.ts`、`tests/s4c-multiplicative-talent-sources.test.ts`、`tests/s4c-talent-stat-sources.test.ts` 中仅面向熔炼/置换 API 的用例与断言（保留 `recompute`、`learnTalent` 零随机、换波重置等非熔炼断言）。
  - 清理 `tests/browser/game.spec.ts` 中 `#bp-swap` / `#bp-swapbtn` / `#sw-*` 的交互断言。
  - `tests/s4c-c3c-runtime.test.ts` 与 `tests/s4c-recompute-audit.test.ts` 保留历史注释说明，待 WP-16 全量测试清债批次统一整理。
- **验证**：`npm run typecheck` 通过、`npm run build` 通过（155 modules，1.50s）。按 2026-10-29 验证标准未运行 Vitest / Playwright 与浏览器实机视觉验收；`AGENTS.md`、`CHANGELOG.md`、`src/game/data/changelog.ts` 与 `docs/talent-pool-design-rules.md` 已同步。

## 元素使 P2b：三形态与主球连线（v187，2026-11-02）

- 处理 #281（P2b）：火「陨火天降」延迟陨火 + 2 灼烧 + 燃烧地面；冰「极寒新星」3 落点 + 2 凝冰 + 减速场；雷「雷暴」5 目标雷伤 + 雷印。
- 主球：大法师头顶主元素球；副元素拍绘制主色连线与主元素符文盖章，施法前摇有预览。
- 四段条：四拍分色，第 4 段金边并在主强就绪时脉冲；C 面板新增主强形态与效果说明。
- 波次切换清空延迟落点/地面场/连线，避免跨波残留。
- 验证：typecheck/build/audit；P2b 核心/UI e2e；`core.step` 集成验证延迟落点与地面场不被固定步清空；P2a/P1 回归通过。未运行 Vitest/Playwright 测试套件，未做自然长局；P3/P4 待跟进。

## 元素使 P2a：元素大法师核心（v186，2026-11-02）

- 处理 #279（P2a，不含 P2b 三形态演出/主球连线与 P3 棱镜桥接）。
- Lv12 元素大法师：休整期选择主元素；另外两个元素成为副元素；主元素固定，副顺序仅休整期可交换。
- 4 拍：副1 → 副2 → 主基础 → 主强；副 0.8× / 主 1.3× / 主强 1.6×；大法师不再推进原元素轮盘。
- 六反应解锁：不受 A/B 套装限制，按目标附着取第一条成立反应；专精仍只有本局 Lv5/8/9 三条；优先级为专精优先，其次 融化>裂焰、急淬>霜缚、超载>超导。
- UI：C 面板主/副/当前拍/六反应全解锁；四段施法条按拍着色；休整面板新增副顺序交换按钮；Lv12 主元素选择复用元素选择面板。
- 验证：typecheck/build/audit；`output/verify-v186-p2a.mjs` 覆盖真实升级到 Lv12 待选、4 拍/倍率/轮盘不推进、副顺序仅休整、六反应解锁/专精优先、普通 A/B 限制、dev Lv12；`output/verify-v186-p2a-ui.mjs` 覆盖主元素面板、休整交换按钮与 C 面板文案/截图。未运行 Vitest/Playwright 测试套件，未做自然长局；P2b/P3 待跟进。

## 元素使 P1：法杖 1–12 / 六专精 / 分影（v185，2026-11-02）

- 处理 #277（P1，不含天赋池改版与 Lv12 元素大法师）。
- 法杖：Lv1 第一元素、Lv2 咏唱调律、Lv3 基础棱镜、Lv4 第二元素+R1、Lv5 R1 专精、Lv6 棱镜史诗、Lv7 第三元素+R2/R3、Lv8/9 专精、Lv10 分影、Lv11 双影协奏、Lv12 大法师占位（全元素伤害 +5%）。
- 删除：回响法阵/`mageEchoes`、普通/稀有/史诗/终极池、三环共鸣、反应精通、反应终章、棱镜·终极/元素震爆、旧分影齐射；`MAGE_UPGRADE_SLOTS=9`。同步删除 `mageEcho`/`magePrism`/`mageShadow`/`mageReactionEcho` 攻击档案。
- 六专精（等级成长，不进天赋池）：余寒、余炽、雷爆、焰尾扩散、霜雷共振、霜牢碎裂；天赋池删除对应三张卡，剩 8 张。
- 棱镜：6 秒、基础 60%/2 发、史诗 80%/2 发；A 分裂两点、B 集中主落点。
- 分影：第 4 下、80% 法阵、60% 反应伤害、不结算直伤；双影协奏：双影常驻、第 2/4 下、100% 法阵、80% 反应伤害、独立预算、无视 ICD、每怪每拍一次、无链/无吸血/无额外经验。
- 验证：typecheck/build/audit；`output/verify-v185-p1-full.mjs` 覆盖真实 1→12 升级、六专精、分影/双影触发、无直伤/无链/无额外经验、60% 反应缩放、ICD、棱镜 6 秒/2 发；C 面板文本检查与截图 `output/v185-p1-c-panel.png`。未运行 Vitest/Playwright 测试套件，未做自然长局；#273 生存与 P2 待跟进。
- 既有测试基线可能因删除旧池/旧攻击档案而过期，按用户 2026-10-29 裁定留待授权测试批次统一处理。

## 前10波生存补强（v184，2026-11-02）

- 处理 #273：arcane 移速 62→68；基础冲刺距离 ×1.45（约 65px）、CD 2.1→1.8 秒；护咒壁改为 20% 最大生命 + 2 + 2×法杖等级。
- 护盾仍在每 3 次成功施法时触发、持续 3 秒、不可叠层；C 面板护咒壁行显示当前护盾量。domain 移速/冲刺保持原值，其他职业不变。
- 验证：typecheck/build/audit；受控数值确认移速/冲刺距离/CD 与 Lv1/5/12 护盾公式；自然长局待试玩。

## 镜像/踏影假人贴图修复（v183，2026-11-02）

- 处理 #265：`draw.ts` 的 `mageDecoys` 循环优先调用 `character`（魔女图集/当前帧/脚底锚点），失败回退旧 `player` 贴图或紫色方块；镜像与踏影共用该数组。
- 验证：typecheck/build；受控纹理计数 `character-mage-witch` 3、`player` 0（本体 + 两个假人）；未跑测试套件/自然长局。
- 审计补正：`elemental-mage-rework` §19.1 旧卡处理补记 v179 删除速咏/连咏；§19.2 天赋池兜底组成同步为 4 张生存/机动 + 1 张节律 + 1 张穿透 + 5 张构筑卡。

## 冻结冰壳整块填充清理（v182，2026-11-02）

- 用户确认 #267：只删除 `drawFrozenOverlay` 的整块 28% 淡蓝 `#9fe1ff` `fillRect`，保留顶部冷光/底部冰棱/两侧霜点与 MageVfx 冻结素材。
- 前后对比截图（`output/frozen-tight-compare.png`）用红框标出被删填充、青框标出保留的 MageVfx 素材；用户确认“删对了”。
- 冻结与霜牢共用 `drawFrozenOverlay`，因此两者同步生效；不改冻结/霜牢时长、控制规则、`slowT` 减速框、雷印/脆化细线。
- 验证：typecheck/build 通过；受控截图删除后红框位置无淡蓝填充；未跑 Vitest/Playwright 测试套件/自然长局。

## 元素使表现清理与四段条修复（v181，2026-11-02）

- 处理 #250/#256/#257/#259，仅改 `src/game/rendering/draw.ts` 表现层；不改伤害、命中、施法节奏或元素规则。
- #256：施法条改为 4×5px 段 + 3×1px 间隔（总宽 23px），按段索引填充；白色进度只填当前段；法杖经验条同步 23px 并用同一中心算法。受控截图实测内部 5/5/5/5、间隔 1px；经验条与施法条总宽一致。
- #250：分影循环优先调用 `character` 回调（魔女图集/当前帧/朝向/脚底锚点），失败才回退旧 `player` 贴图或色块。受控纹理计数：`character-mage-witch` 3、`player` 0。
- #257：`MageVfx.drawCast` 返回 true 时不再画扩张紫色圆环与中心 4×4 方块；返回 false（缺图/无元素/半径过小）时保留旧预览。受控截图紫色圆环/方块像素为 0，中心素材正常。
- #259：先取 `MageVfx.drawEnemy` 的 `MAGE_STATUS` 位掩码，火/冰/麻痹旧全身方框仅在对应素材未绘制时回退；冻结/霜牢冰壳、雷印/脆化细线、`slowT` 减速框保持原样。受控截图三种状态均只显示局部素材，无整块方框。
- 验证：typecheck/build 通过；受控 Playwright 截图与像素检查；未运行 Vitest/Playwright 测试套件，未做自然长局。

## 元素使法术穿透（v180，2026-11-02）

- 用户确认 #255：先只做天赋卡「破法」15%，不加 C 面板属性或法杖稀有强化。
- 实现：`getEnemyCombatStats(e, armorPen, resistancePen)` 对正抗性 `max(0, res - pen)`，再走原 floor/cap；负抗性原样保留。`hurtEnemy` 默认读取法师破法来源，`HitOptions.resistancePen` 可显式覆盖；灼烧 DoT 经 `EnemyDotOptions.resistancePen` 继承。
- 继承：本体/回响/棱镜/分影/闪电链/六反应/反应回响/灼烧；真实/物理/引力不受影响；每次命中只应用一次，反应 raw 来自元素基准，无二次穿透。
- 卡池 10→11；C 面板显示破法 15%。
- 验证：typecheck/build/audit；受控 e2e 覆盖 55% 正抗性、负抗性不放大、各法师伤害来源继承与敌方→玩家不受影响；未跑 Vitest/Playwright/自然长局。

## 元素使节律重排（v179，2026-11-02）

- 用户确认 #254：删除速咏/连咏；新增第四拍（第 4 发前摇 ×0.6、本体/回响直伤 ×1.2）；咏唱调律保留 +4%/+10%；2.5× 施法速度上限不变。
- `mageWindup` 只在 `mageCastsInPhase + 1 >= 4` 且持有第四拍时乘 0.6；`mageInterval` 只按 castRate 缩放。`detonate` 的第 4 发 directMul 只传给本体/回响，棱镜折射与分影不继承。
- C 面板施法速度行补周期/前摇/间隔；池子 11→10。
- 验证：typecheck/build/audit；受控 e2e 覆盖第 4 发前摇 0.288s（基础）、前三发 0.48s、本体/回响直伤 ×1.2、C 面板周期文本；未跑 Vitest/Playwright；tests 中未发现速咏/连咏引用，若后续断言过期留待授权测试批次。

## 元素使生存与机动重做（v178，2026-11-02）

- 用户确认 #258 方案：护咒壁 20%/3 秒；相位/镜像都规避触发本次伤害；新增踏影；删除广域符印；arcane 冲刺冷却 2.4→2.1 秒。
- 护咒壁沿用 `grantMageShield` 覆盖刷新、不叠层；广域符印与 `wideSealAreaMul` 移除，`mageCircleRadius` 只保留属性范围与法杖扩幅。
- 相位找不到落点时改为原地 0.5 秒无敌并返回 true；镜像 `triggerMirrorDecoy` 返回 true 时由 CombatSystem 立即 `blockedHit`，再进入 1 秒虚影。两者都在脱离判定前打断当前施法，保持“规避伤害但有代价”。
- 踏影在 PlayerSystem 冲刺起手向 `mageDecoys` 推入起点残影，复用 EnemySystem 仇恨转向与现有残影绘制；domain 不继承。
- 验证：typecheck/build/audit 通过；受控 e2e 覆盖护盾数值与持续、相位两种结果免伤、镜像触发免伤+1 秒虚影、踏影拉仇恨、冲刺 CD；未跑 Vitest/Playwright 套件/自然长局。

## 元素使构筑卡与元素选择预览（v177，2026-11-01）

- 用户确认 #253：A 向 3 张（霜雷共振/焰尾扩散/轮转）+ B 霜牢碎裂 + 中性满印成势；三选一池 6→11；元素选择面板显示 A/B/反应/轮盘预览。
- 进池条件：霜雷共振/焰尾扩散/霜牢碎裂需已领悟对应反应；轮转/满印成势需至少 2 元素；第一波不再出现反应卡。
- 数值为初始占位；不改自动强化、轮盘、冻结时长、反应触发权；不新增战斗内常驻图标。
- 受控 e2e 5340：五卡效果/卡池 gating/预览通过；npm run typecheck、npm run build（148 模块）与 audit 0 通过；未跑 Vitest/Playwright 套件/自然长局；5176 已重启同步 v177，开始界面确认 v177。
- 旧 25 波数据不重测；卡牌数值待自然试玩后再配平。

## 元素使反应触发简化与死亡传播（v176，2026-11-01）

- 用户确认最小闭环：急淬删除额外 2 层凝冰；融化/超导在 1 层附着即可触发；反应后留 1 层触发元素附着；超导/霜缚补伤害；死亡传播作为低血量保底；层数保留 3 层、轮盘 4 发/阶段、冻结时长 1.5 秒不变；不改附着图标与轮盘提示。
- 判定从「轮盘上一元素」改为「当前元素 + A/B 套装」唯一反应；目标匹配附着即可触发，`resolveReaction` 不再要求冻结/满层。
- 冻结/霜牢自然结束保留凝冰附着，只清控制；否则急淬只留 1 层后，下一阶段第一发会因冻结清空凝冰而接不上超导/融化。反应仍会清空被消耗的附着。
- 超导 45%/凝冰层、霜缚 40% 初值；六反应统一享受直伤击杀保护（反应 ICD 期间不保护）。死亡传播向 90px 内最多 2 个敌人传播 1 层最近附着，不触发反应。
- Enemy 新增可选 `elemLastAura`，仅在元素使施加状态时物化；射手/战士路径不产生该键。旧 25 波 A/B 数据、可能的测试断言未更新，留待授权测试批次。
- C 面板「成长与触发规则」与元素使图鉴同步附着触发、层数加码、反应后留附着与死亡传播；5176 作弊服已同步 7 个运行时文件并在游戏内 C 面板验证。
- 验证：npm run typecheck、npm run build（148 模块）与 node scripts/audit-combat-contracts.mjs（75 声明/40 调用/17 配置/18 图鉴，0 错误）通过；5176 作弊服游戏内 C 面板确认 v176 与新规则文案；未运行 Vitest/Playwright，未做自然长局试玩。

## 全量现有攻击声明与公式收口（v173 续，2026-11-01）

- AGENTS 在开发约束下单列“战斗相关任务必须使用 skill”，覆盖设计/实现/修复/重构及数值说明，明确武器属性、怪物防御/抗性、静态核对与验证入口。用户已授权本批提交、推送和创建 PR；合并不在本次授权范围。
- 补齐此前公共结算批次未覆盖的现有内容：PLAYER_ATTACK_PROFILES 逐项登记七武器主/派生与旧兼容接口；HOSTILE_ATTACK_PROFILES 登记旧弹丸/接触/冲锋接触/自爆/词缀新星/三系地面。所有实际 hurtEnemy/damagePlayer/applyEnemyDotDamage 调用明确提供 type/form/skillId；时变元素/离子/真伤用 withDamageType 覆盖，统计 src 与触发权限沿原路径保留。
- Bullet/EnemyBullet/敌方地面支持创建时携带只读 attackProfile；裂变、反击、普通/强化弹不混用技能身份。MeleeSwingOptions 同样支持攻击声明，跃击/三段斩/残影/居合/普通挥砍各有稳定键。旧手工构造仍有兼容缺省；现有玩家没有对应技能增伤来源，因此补齐身份不增加任何已获加成。领域真实分量明确自身键，生命压缩仍关闭增伤继承。
- 将系统中的射手距离档位/发射/百分比生命/衰减/反射、旧激光导弹与灼烧地面、元素直伤/棱镜/反应/链/DoT、战士条件挥砍/波/跃击/三段/回响、通用连锁/击杀爆炸/反伤等纯伤害公式归入 DamageMath。既有职业数据继续拥有其参数，旧散落常数归集 LEGACY_DAMAGE；保持 IEEE-754 左结合顺序，不改变 RNG、状态触发、盾顺序、治疗或 XP 预算。
- 新增 scripts/audit-combat-contracts.mjs，使用项目现有 TypeScript AST/类型检查来源元数据，默认只读，不导入游戏模块、不执行模拟。校验 src 中实际受击调用必填且非可选/非空字段、两个 HP 扣除收口、注册属性/形式、技能键唯一性与图鉴引用；--write 只更新 docs/combat-coverage.md。当前为 75 个声明、40 个调用点、17 份怪物配置/18 条图鉴，无未引用配置；brute 普通/精英共享基础配置，未添加中性字段或改抗性。
- skill/AGENTS/指南接入静态命令与全量清单；同步双份 v173 最终日志。旧快照/弹丸与地面对象形状断言可能因新增 attackProfile 过期，后续授权批次核对；未新增/修改测试，不运行 Vitest/Playwright。此轮完成现有代码组织与声明覆盖，不宣称浏览器、自然玩法、性能或平衡验收。
- 验证：npm run typecheck、npm run build（148 模块）、git diff --check 与 skill quick_validate 通过；静态核对/清单生成通过，75 声明、40 调用、17 配置/18 图鉴、2 处 HP 扣除，无缺失声明/非法引用。逐段核对公式搬迁与声明接线；仍有既有大 chunk 提示。未执行任何运行时/自然玩法验收，没有新增或修改测试。

## 伤害防御系统公共应用与来源整理（v173，2026-11-01）

- 用户确认继续整理现有实现。在 codex/combat-system-skill 保留前序文档/skill 改动，fetch 后 upstream/main 仍为 6c269e2；不动两条他人 autostash，不提交/推送/建或合并 PR。
- EnemyDamageApplication 统一敌方 HP 写入、命中最终承伤及无普通命中触发的 DoT；CombatSystem 旧燃烧/焦土和 ElementSystem 元素 DoT 共同委托。主命中的主/真实分组取整与 DoT 左结合浮点乘法分开保留，Boss 转阶段归零、阶段同步、原调用侧死亡时序与来源统计维持；连续激光/导弹余烬/领域仍沿 hurtEnemy 保留各自触发预算。
- HitOptions/PlayerHitOptions 增加 skillId 并透传，trueFraction 继承主键，components 在继承增伤时可覆写技能键，否则不吃增伤；公共 DoT 同样可显式指定技能键。现有未指定玩家攻击继续为中性技能乘区，没有给任何武器额外加成。
- data/attackProfiles 以 Record 对怪物行动/Boss招式完整声明 type/form/skillId，替换按 type 推断 form 的帮助函数；保留原 v172 分类、伤害和命中门禁。血偿/标记/裂甲/赌命条件公式与数值归入 DamageMath/CONDITIONAL_DAMAGE，不改变数值与原先运算顺序。
- PlayerCombatSources 为四类映射提供通用键所有权/解析投影；源内修饰符须属于声明键，伤害/形式键校验，拒绝未被消费的独立护甲类型抗性。ownedKeys 稳定、失效 modifiers 为空时删旧值，多来源同键只解析一次，未接管的外部键保留，所有映射计算成功后才写回。历史火/雷来源复用此入口；StatKeyedMap 拥有通用类型，StatSheets 保留兼容重导出且仍为 shadow。
- AttributePoint/AttrDef 可携带 key，toAttributePoint/attributeStatSources/TalentSystem 学习与重算完整传递标量和映射，局末摘要有键时保留 key，旧摘要/战绩格式不改；当前候选/基础值/怪物抗性不变。RESISTANCE_TYPES 从注册表派生，通用与领域属性面板、敌人图鉴按此展示，护甲说明包含引力，图鉴参数读取 COMBAT_BALANCE。
- 同步总览/接入指南/skill 和双份 v173 更新日志。现有版本号、图鉴抗性名称/顺序或面板文案断言可能需要在授权批次核对；未新增或修改测试，不运行 Vitest/Playwright。保留历史连锁继承已应用伤害、runHighestHit 原记录时点、领域主分量吸血等特例；未进行自然玩法、浏览器、性能或平衡验收。
- 验证：最终 npm run typecheck、npm run build（148 模块）与 git diff --check 通过；skill quick_validate 通过。逐段核对公共应用、来源投影、分类声明和显示差异；敌方 HP 扣除仅余公共应用函数。构建仍有大 chunk 提示；没有运行 Vitest/Playwright 或任何新增规则测试，不能据此宣称运行时/自然玩法已验收。

## 伤害防御系统梳理与仓库 skill（2026-11-01，文档批次）

- 用户要求系统整理新增职业/武器/怪物时的属性、抗性与遗漏入口，并落实为 skill；先按用户补充要求 fetch upstream/origin，从 upstream/main@6c269e2（v172）创建 codex/combat-system-skill。原 Boss 分支与两条已有 autostash 保持原样；未提交、推送或创建/合并 PR。
- 对照 damageTypes、DamageSystem、CombatStats、StatModel/来源投影、CombatSystem、七武器/流派、EnemyStatSources/行为、Boss、难度及 UI 消费者，新增 combat-system-current，重写 combat-numerics-agent-guide，修正 AGENTS 中 StatModel 尚未接运行时的过期说明。旧 Foundation 和文字图解加历史提示，交互 HTML 保留基础教学用途。
- 明确六属性与 armor/resistance/none、负抗性、穿透/破甲、tough、数值/次数盾、最终难度/Boss易伤、控制状态及快照/触发预算；逐项记录 skillId 未透传、玩家键控来源不通用、部分帮助函数按 type 推断 form、条件公式散落及多 DoT 应用路径等边界，没有据此改变战斗行为。
- 新增 .agents/skills/pixel-rogue-combat（SKILL.md、agents/openai.yaml、references/content-contract.md），AGENTS 设置必读入口。按来源→解析→实体→raw/快照→结算→死亡/统计/显示/重置闭合；新增内容逐分量声明，无关项明确不适用，小改动只留差异。
- 本批仅文档与 skill，无生产代码/数值、依赖、测试或素材变更，不递增游戏版本；quick_validate 通过，9 个相关文件与 16 个本地链接核对通过，npm run typecheck、npm run build（146 模块）及 git diff --check 通过。构建保留大 chunk 提示；不运行 Vitest/Playwright，不补既有过期基线，未进行玩法/平衡验收。
- 用户追问后补强 skill 与契约 §0：新武器逐攻击/分量明确伤害属性与形式；新怪物明确基础护甲、所有适用元素抗性/弱点（含明确中性）、tough、控制规则及各攻击属性。不强制物化中性字段，不臆造引力抗性；引力当前使用护甲策略，另受通用减伤与最终应用层修正。本次补充仅文档，未执行运行时系统重构。

## 同步怪物扩展并更新敌人图鉴（v170，2026-11-01）

- 用户指出旧13条敌人图鉴落后于上游，明确要求同步。fetch后upstream/main为4d2d1af（PR #234，v169），本分支从ecb8c15快进到该提交，带入新增物种、精英分工及17套怪物动作/素材；没有改写上游提交。
- 同步前用本会话独立stash保存尚未提交的教程/全职业图鉴（0fb5136），恢复时只出现CHANGELOG、TS日志、migration三处追加冲突。保留双方全部条目，本地版本顺延v170，上游v169/v168历史原样保留。另两条既有素材会话stash保持原样。
- 图鉴收录熔岩投手/晶甲虫/缚电水母、飞行眼魔/战鼓祭司，保留岩石巨兽新版80px践踏。新增技能描述从MONSTER_SKILLS、方向护盾、光环与减速配置读取；18条贴图引用上游素材，未重绘已认可PNG或动画。
- 敌人页分普通怪13、衍生怪1、精英3、首领1；精英第一/二/三槽首次波次4/12/21分别与实际eliteQuotaForWave核对。修正精英沿用普通物种经验/权重和“其他怪物生成”的误导说明，标注精英倍率前的基础属性，经验/宝箱概率读取当前常量。
- 检查所有ETYPES及ELITE_SPECIES对应的击杀图鉴键均有条目，无重复id；前面73条武器资料、94张天赋与教程改动保持。最终npm run typecheck、npm run build（146模块）与git diff HEAD --check通过，18条敌人PNG引用均存在；新上游Core下重新跑通八步教程，结束回到domain/Lv.1/0经验/无升级。未新增/修改测试，不运行Vitest/Playwright；18条计数及新敌人基线仍留待授权批次，未进行浏览器画面、自然对局或性能验收。


## 全职业图鉴整理（v170，2026-11-01）

- 用户确认需要统一调整所有职业。此前只有领域武器资料，职业页只显示天赋；本轮补齐七种可选武器/流派及现有武器升级，并继续保留本工作区尚未提交的领域教程修改。
- 新增codex/weaponCodex，强化弹/激光/导弹升级直接读各自主表，法杖普通/稀有/史诗/终极成长、三元素和六反应直接派生；太刀/大剑明确通过天赋成长，不虚构武器经验等级。领域保留既有w:domain及升级id，新增领域值资料。
- CodexEntry增加武器归属与资料类型；所有职业页同时包含武器资料与所属天赋，按武器分为介绍/升级/机制/天赋，战士共通卡单独成组。武器页仅资料，敌人页保留敌人资料/解锁规则；图标保留。
- 标签与分组计数直接从可见条目计算，资料数不再混入已收集计数。CodexSystem.progress和v1存档格式、天赋/敌人稳定id与解锁方式保持不变；未恢复退役卡。新增选中态、键盘焦点和切换分类回顶。
- 仍按项目约定不新增/修改测试，不运行Vitest/Playwright；旧图鉴数量/文案断言留待授权批次核对。最终npm run typecheck、npm run build（137模块）与git diff --check通过，保留既有大chunk提示。同步怪物扩展前的模块条目核对为七武器73条资料、94张天赋、13类敌人，无重复id/缺失归属；连闪/裂甲/破围三张战士共通卡单独成组。未进行浏览器布局与实际交互验收。

## 领域师独立新手教程（v170，2026-11-01）

- 用户要求补齐领域师教程。读取当前状态后确认PR #232已合并、上游为ecb8c15（v167），从该点建立codex/domain-tutorial，保留现有两条其他素材会话autostash。
- 复用TutorialSystem与现有HUD，领域独立八步：移动/冲刺/普通场持续伤害/黑洞形成命中/Lv.4连斩/Lv.5无量/属性面板/人物经验球。DOMAIN_TUTORIAL_STEPS统一步骤，拾取/快捷键/HUD总数同步传入mageWeapon。
- DomainSystem只在实际HP损失后记录教程命中，同一模拟时刻多人只记一轮；普通场三轮、连斩五轮、形成爆发至少一目标、过载累计观察0.45秒。课程切换清瞬态、重置观察、重放木桩；领域伤害与正式成长系数保持原值。
- 教程不授武器经验；Lv.4/Lv.5是课程内合法固定演示升级。完成/跳过走startGame并传回mageWeapon，领域回到Lv.1/0经验/无升级，重新进行正常初始天赋选择，不触发法杖选元素。
- 首次选择按武器判断，手动教程共用法师武器选择页，返回/Esc与层级同步。沿用v1存储与旧seen.mage；seen["mage:domain"]单独记录领域，保留其他键。成长课可按当前属性键或点击查看属性，关闭面板后推进。
- 按项目要求不新增/修改测试，不运行Vitest/Playwright。已通过类型检查，并用真实Core做一次内存练习流程检查：八步全部可达成，正式局返回domain/Lv.1/0经验/无升级、无元素待选；这不是浏览器画面或自然玩法验收。最终npm run typecheck、npm run build（136模块）与git diff --check通过，保留既有大chunk提示；未进行浏览器画面与实际输入验收。

## PR #234 同步主分支并解决冲突（2026-11-01）

- 怪物扩展dcd7d25与动画/范围调整4747397已推送origin/codex/monster-expansion，PR为https://github.com/reopen64534042-sudo/pixel-rogue/pull/234，目标upstream/main。用户进一步明确允许同步主分支并解决冲突，不包含合并PR到main。
- 常规合入upstream/main的ecb8c15，保留PR #233的Boss独立生命成长、图鉴说明和数值文档。三处冲突为CHANGELOG.md、src/game/data/changelog.ts、docs/monster-numerics.md：按v169动画→v168新怪→v167首领生命→v166历史顺序保留全部日志，数值快照为18条怪物且包含上游首领生命曲线。
- 自动合并后核对EnemySystem同时保留精英物种/词缀/动画事件与Boss生成标记，CodexUI同时保留精英槽位与Boss生命说明；Boss动画/特效模块和素材继续不改。合并后typecheck/build/diff检查通过（144模块，仅既有大chunk提醒），以常规合并提交更新同一PR；不强推、不合并PR，旧测试仍留待授权批次。

## 怪物扩展推送与PR准备（2026-11-01）

- 用户认可最终效果，明确授权提交剩余改动、推送并创建PR，不含合并PR。当前独立分支`codex/monster-expansion`，推送至origin，PR目标为upstream/main（reopen64534042-sudo/pixel-rogue）。
- fetch确认上游新增PR #233的Boss生命成长（v167，ecb8c15）；本次怪物扩展与动画日志顺延为v168/v169，保留dcd7d25原始里程碑提交。素材目录的monsters-v167/monsters-v168是原产物标识，保留路径以免破坏已查看链接。两个既有autostash保持原样。
- 用户认可的是怪物素材/动态预览及80px践踏范围；不将其扩大为自然对局、性能或完整玩法验收。继续只执行typecheck/build/diff检查，旧测试和parity基线留待授权批次，提交信息与PR中留痕。

## 岩石巨兽践踏范围削弱（v168，2026-11-01）

- 用户查看预览后反馈范围偏大，明确要求削弱。仅将岩石巨兽精英的践踏半径从110px降至80px；触发距离120px、伤害、0.7秒预警、6秒冷却与击退不变。三首巨兽Boss的代码与素材不变。
- 命中、预警及释放事件共用`MONSTER_SKILLS.stomp.radius`，正式表现随配置自动缩小；离线素材卡的归一化半径从37调至27，使当前预览同步反映本次削弱。图鉴、设计/数值说明与双端更新日志同步。
- `npm run typecheck`、`npm run build`、`git diff --check`通过（144模块，仅既有Vite大chunk提醒）；23段离线预览与GIF重新导出。未新增/修改测试或基线，相关范围断言留待授权批次。5175服务正常，正式配置已返回80px；Boss三个表现模块与认可提交无差异。

## 普通怪与精英攻击动画特效重做（v168，2026-11-01）

- 已按用户授权将认可的怪物机制和静态素材提交为`dcd7d25`（v167），未推送/创建PR/合并。之后在同一独立任务分支继续动画与VFX，本批保持未提交，供查看动态效果。
- 17套/204帧原生动作独立于认可的静态PNG，帧0锁定检查全部通过；以实际位移/AI阶段/真实攻击尝试和释放事件取帧。用户后续明确原Boss不用改，已将BossAnimation/BossArt/BossVfx恢复到dcd7d25；Boss动画、特效和图集加载沿用原版。
- 新增有界`enemyVisualEvents`（最多192），由实际攻击点写入，不推进RNG、不改战斗规则。重开/换波/返回开始/死亡清理，清场收球保留已释放短效果。控制/暂停沿用模拟状态。
- `MonsterFxRecipes`提供普通/精英像素材质，`MonsterVfx`接入正式绘制。移出draw.ts中的旧攻击块，保留状态染色、血条、玩家技能及UI；敌弹、网、火地、晶盾、通道与词缀走新表现。撤回本轮Boss改动，并移除未使用的新Boss绘制器及预览条目。
- 23段自包含动态素材预览与48帧GIF/PNG总览位于`docs/previews/monsters-v168`。预览共享正式纯绘制配方，布局/范围归一化，仅为素材编排，不是Core/Phaser运行验收。
- 最终`npm run typecheck`、`npm run build`、`git diff --check`通过（排除Boss后复核，144模块），仅有既有Vite大chunk提醒。17套204帧产线锁定检查通过，23段/48帧离线总览导出成功；修正形变像素空隙与逐卡裁切，确认认可的静态PNG/原稿/Boss本体图集无差异。不新增/修改测试、不跑Vitest/Playwright；渲染入口/状态形状相关旧断言留待授权批次。浏览器实机、自然对局、性能与视觉舒适度未验收。
- 用户要求开服务器查看：独立工作区开发服务运行在`http://127.0.0.1:5175/`，独立Vite缓存位于`output/vite-cache-preview`，避开已有5173服务。首页、GameScene模块、普通怪动画条带、原版Boss特效图集和23段预览页HTTP均为200；这些是服务可用性检查，不代替浏览器玩法验收。

## 怪物素材认可与里程碑提交（2026-11-01）

- 用户确认现有怪物素材没有问题，授权先提交v167，并继续重做全部怪物攻击动画与特效。本次授权为本地提交，不含推送、PR或合并。
- v167提交保留已完成的新怪机制、17张静态素材、来源和预览，以及类型检查/构建/差异检查结果；旧测试断言更新仍留待授权批次。动画/VFX作为下一批改动，保留认可的静态本体与战斗规则。

## 新怪物与精英扩展（v167，2026-11-01）

- 用户指定`E:\AllProjects\pixel-rogue-monster-design`为独立工作区，要求按`docs/elite-and-minion-design.md`添加怪物并升级旧怪美术。检查时原`feat/monster-design`干净，fetch发现上游已到v166，包含Boss/元素法杖/领域师；因此从origin/main创建`codex/monster-expansion`，带入设计稿，保留原设计分支。两个现有autostash不动。未提交、推送、创建PR或合并。
- 新增3小怪（投手/晶甲虫/水母）与2精英（眼魔/祭司），旧岩石巨兽加践踏。非Boss波精英槽固定，沿用通用倍率/掉落/seed词缀，分裂子体走baseType。W20为Boss独占，三精英组合首次在W21出现。
- 新行为单独分派，旧十种普通怪AI保持；新增统一方向护盾入口及技能来源坐标，真实与DoT不被护盾减免。新怪硬控打断，水母直接受击打断。眼魔减速与音爆加速为运行态，死亡/重开/换波清理。
- `HostileHazards.ts`共用Boss/投手地面池，`hazards`与`bossHazards`为同一数组别名；共4片、保存来源与快照，在Simulation独立推进。Boss旧地面更新循环已移出，不能在updateBosses中重复更新。既有Boss源图/图集未修改。
- 重绘17张普通/子体/精英像素素材，保留5种新怪的内置生图参考与提示词；原生矩阵使用现有色板，产线经过pixelize导出PNG，比较成品与运行时fallback像素一致。预览在`docs/previews/monsters-v167/index.html`，来源在`assets/monsters`。
- 新怪/精英配置、图鉴18条、说明/双端更新日志同步。旧图鉴数量、精英槽位/词缀、敌人状态/素材尺寸及Boss地面入口相关测试断言可能过期；按2026-10-29裁定不新增/修改测试或parity基线、不运行Vitest/Playwright，留待授权批次。
- 最终`npm run typecheck`、`npm run build`、`git diff --check`均通过，139模块；仅有Vite既有大chunk提醒。复查修正闪烁落点预览与实际位移一致、自身预警跟随受击位移、线段判定圆端与预警轮廓一致，并用本波词缀记录避免先出精英早死后重复抽词缀。17张素材产线校验与成品/备用矩阵像素一致检查通过。自然对局、TTK/平衡、浏览器视觉、实际控制中断与性能未验收。

## 领域师提交与上游同步准备（v166，2026-11-01）

- 用户认可最终界面，明确授权同步上游、提交/推送并创建PR；本轮不包含合并PR到main的授权。目标为当前feat/domain-weapon，推送到origin，向upstream/main提出PR。
- fetch后上游为6d14918（v165），包含元素法杖/魔女人物/VFX与旧天赋清理。本地领域分支基于v156、此前设计提交e3ea358；先保存领域功能及源素材，再常规合并最新上游并核对双方接线。领域双端日志从预留v158顺延为v166。
- 现有两条autostash标记来自codex/elemental-mage-vfx（bbb5c1a、b545dfe），保持原样、不pop。当前新增265文件约75.79MiB，最大单文件7.83MiB，均位于本任务素材/发布资源/说明/实现路径；output、dist、node_modules和本地环境文件不入库。
- 按项目约定仍仅以类型检查/构建/差异检查交付，不新增/更新测试或基线，不运行Vitest/Playwright。领域卡池、属性/伤害类型、图鉴计数及旧领域规则相关断言需在授权测试批次复核；最终同步与检查结果续记于此。

## 领域师同步上游完成（v166，2026-11-01）

- 领域功能与素材先保存为9311f15，再常规合入upstream/main的6d14918（v165）。15个冲突文件逐块合并，保留元素法杖v2、魔女/射手人物、MageVfx、六反应与上游旧卡清理；领域数字与反应数字并存。
- 修复自动合并的语义交叉：领域开局不选择法杖元素，不获得法杖经验；DEV法杖配置/跳波与领域隔离。普通魔女人物、MageVfx和法杖脚下条仅对arcane激活，领域师继续使用三排等间距指示和B人物。
- 上游法杖基础fireRate已从1/0.55改为1/0.75，领域现独立保留1/0.55归一化基准，普通领域基础施放间隔仍为0.9秒；重算、属性攻速封顶过滤及C面板使用同一基准。保留用户认可的伤害、Lv.4斩击/Lv.5无量、黑洞落地实际命中+1经验与快照时序。
- 法师武器选择页及DEV/结算称呼同步为元素法杖，移除已被上游撤掉的站定/星陨旧说明。Markdown与游戏内日志顺延v166，并保留上游v165至v157全部条目；TS日志沿用上游混合换行，避免无关历史行格式变化。
- 合并后npm run typecheck、npm run build通过（135模块）；保留Vite既有大chunk提示。未新增/修改测试、未运行Vitest/Playwright，合并后未重新进行浏览器/自然对局或混音验收；卡池/图鉴等旧断言仍待用户授权测试批次更新。

## 领域师界面同步、指示间距与图标对齐（2026-11-01）

- 用户认可当前机制，要求同步游戏内说明、拉开脚下三条指示、移除右上角领域描述、整理属性面板；过程中进一步明确属性图标必须保留。继续domain专用工作区，未改伤害/经验/控制规则或已认可人物/VFX素材。
- 冲刺格维持y+12，领域格移到y+17，武器经验移到y+22，均2px高、5px行距。删除drawDomainHud及调用，右上角仅保留游戏原有HUD；等级、收拢锁定、黑洞剩余等信息由C面板承接。
- DomainStats将长句从双列数值区移入展开规则，拆分领域值/倍率、暴击/暴伤、半径/持续、跳伤/间隔等；普通领域和当前黑洞分组。保留并补齐属性图标，升级与天赋图标采用原数据，固定图标列、左侧名称、右侧等宽数值。新增样式严格限定data-weapon=domain，通用职业图标与样式沿用原路径。
- 选择页明确目标收拢与黑洞落地命中经验，法师通用副标题兼容两种武器；选择页、天赋卡面/图鉴、DEV应用提示与学习前置均读取DOMAIN_UNLOCK_LEVELS，修复遗留Lv.2/Lv.3文案。C面板生命压缩上限调用纯函数，结束爆发按当前黑洞能力显示，隐藏领域面板不适用的悬停提示。
- CUA在独立本地页面检查Lv.1与受控Lv.12面板、规则展开、11项升级列表；图标分别80/91个，DOM布局检查无横向溢出，页面错误/警告为空。实际战斗画面确认三排指示分开、右上角领域文字消失。截图存于output/domain-ui-20261101，最终图标版本为stats-icons-level1/level12/upgrades.jpg；此前无图标截图仅为过程记录，hud.jpg为间距/右上角证据。
- 本轮只做界面检查与编译交付，不新增/修改测试、不运行Vitest/Playwright测试套件；没有自然玩法/性能验收，没有提交、推送或合并。
- 最终npm run typecheck、npm run build与git diff --check通过；130模块，保留既有大chunk提示。已移除旧drawDomainHud入口，旧Lv.2/Lv.3领域前置提示扫描无残留；最终图标版截图已保存并检查。

## 武器经验改为有效黑洞形成命中（2026-11-01）

- 用户认可当前伤害，要求武器经验改由黑洞落地且命中目标提供。将普通领域落地处的gainXp移除，改为birth完成所有形成伤害后、count>0时仅调用一次gainBlackHoleHitXp；count来自统一管线effectiveHpLoss>0，包含击杀，不以捕获数量或几何相交预判冒充命中。
- 普通领域、黑洞后续跳伤/移动/连斩、终末、余烬均没有发放入口；空落、无敌阻挡或未造成实际HP损失不给经验，同次多人/多分量也仅1点。移除旧0.5s经验限频及nextXpAt字段，由单次形成事件保证去重。
- 经验在本次黑洞所有目标结算和形成表现之后发放，升级不回写本次黑洞快照，新生成实体应用新等级。经验门槛仍8/12/18/24/32/42/54/68/84/102/122，Lv.4斩击/Lv.5无量对应38/62次有效黑洞命中；没有改动认可的伤害参数、目标收拢或表现。
- C面板进度单位、经验规则、图鉴、README、主设计、成长说明、AGENTS及双端日志同步。不新增/修改测试、不运行Vitest/Playwright；依赖普通落地经验、旧限频及落地先升级快照的基线留待授权测试批次复核。未提交/推送/合并，未进行自然升级节奏验收。
- 最终类型检查、构建、git diff --check通过，130模块、保留既有大chunk提示。源码核对经验递增仅有形成爆发末尾的一处调用，旧普通落地入口与限频引用已清除；本轮未修改伤害系数或倍率。

## 领域前期数值收低与解锁/经验后移（2026-11-01）

- 用户认可向目标合成的方向，但反馈前期数值和两项能力太强、武器升级太快；澄清后明确选择武器Lv.4空间斩、Lv.5无量。此前武器经验为每片成功落地+1、0.5s限频，不要求命中、不按伤害/击杀/人物等级；4点到Lv.2、累计11点到Lv.3，因此核心能力过早齐备。
- 保留经验来源，逐级门槛从4/7/11/16/22/29/37/46/56/67/79改为8/12/18/24/32/42/54/68/84/102/122；当前累计38点获斩击、62点获无量、566点满级。Lv.2先从半径/牵引取一项，Lv.3加入领域延展，持续/质量投射移到Lv.6，4/5固定能力，其余等级仍有可选升级，满级全拿11项。
- combatBalance新增前期倍率扣减0.2、Lv.5恢复参数，由DamageMath唯一形成W：Lv.1–4为0.80/0.97/1.14/1.31（原1/1.12/1.24/1.36），Lv.5以后与原曲线一致、满级2.32。作用全部领域攻击力分量及生命压缩攻击上限，不改4%比例、控制时长、连斩频率、人物属性成长或合成锁定规则。
- DOMAIN_UNLOCK_LEVELS统一拥有4/5解锁等级，C面板/图鉴/DEV素材预览读取同一来源；面板补充经验来源与前期倍率，预览不再硬编码Lv.2/Lv.3。README、主设计、成长说明和双端日志同步；既有录制保留为旧参数美术参考。
- 本轮不新增/修改测试、不运行Vitest/Playwright；旧解锁等级、经验门槛与早期W基线留待授权测试批次复核。未提交/推送/合并，未进行自然平衡验收。
- 最终类型检查、构建、git diff --check与预览JS语法检查通过，130模块、保留既有大chunk提示。累计门槛已算术核对为Lv.2/3/4/5/12的8/20/38/62/566；升级池按开放数量检查各级均有候选，Lv.5后的倍率保持原曲线。未把编译和算术对照视为自然玩法验收。

## 三领域向锁定怪物合成（2026-11-01）

- 用户在V2回退后提出黑洞应向怪物身上合成，随后明确要求接入。继续domain专用分支，在原三域/0.35s收拢/2.5s锁/单黑洞基础上修改焦点选择；保留已认可美术、连斩/无量与人物/武器成长，不恢复V2机制。
- 开始收拢时，在当前玩家周围、快照施法距离内按可攻击Boss→本轮捕获目标→其他敌人选取，同优先级取最近；HP归零、死亡、移出列表、钻地、Boss转阶段无敌、出射程视为失效。有效锁定保持，不因新目标出现而切换；失效才重选。
- collapse新增target/fromAge，捕获targets列表仍独立快照，不因锁定场外Boss而增加质量、护盾或控制目标。每步在牵引前更新中心，牵引后再校准位置，然后让领域按剩余收拢时间汇入；换目标从当前领域位置重新插值，结束时刻不延期。无目标保留最后有效落点，从未有目标时才用初始重心。
- 形成函数继续只使用collapse.x/y，同一坐标创建黑洞并结算主爆发/真伤/生命压缩/特效。现有Renderer读取实际领域位置即可表现跟随，无素材重绘；C面板显示锁定状态，图鉴/README/AGENTS/双端日志/设计同步。Boss无敌与伤害规则保持。
- 按项目要求不新增/修改测试、不运行Vitest/Playwright；旧固定重心断言需在授权测试批次复核。本轮没有提交、推送或合并，未进行自然Boss对局验收。
- 最终npm run typecheck、npm run build、git diff --check通过；构建130模块，保留既有大chunk提示。已核对有效锁定不被抢占、死亡/出范围/转阶段等失效路径、无目标落点保留及换目标剩余时间插值；本轮验证为代码检查和编译，不宣称实战命中率或手感验收。

## 撤回V2试验，恢复合成版（2026-11-01）

- 用户认为V2表现不如修改前，明确要求回退。依据本会话V2实施轮的成功补丁，逐项反向撤回11组更新；未使用git restore/reset/clean、未覆盖整个工作区，保留之前的未提交工作。V2设计和录制留作已撤回历史，迁移记录保留原实施过程。
- 恢复0.9s基础施放、0.25s部署、三领域/0.35s收拢/2.5s坍缩锁与单黑洞；恢复逐目标连斩、无量深空/真实停滞、原天赋及触发方式、原HUD/C面板/人物动作/图鉴/预览。移除V2的四次强化、额外首击、Boss解析、信息回响、共鸣及多黑洞运行状态。
- 保留上一轮已认可的成长调整：人物每级攻击+0.4/领域值+0.5，领域值品质+6/+9/+12/+18、上限200，武器每级12%且Lv.12×2.32，以及V2之前的升级奖励增强。正式人物、贴图与WAV均未变动。
- 用户的新想法是合成黑洞时向怪物位置收拢。当前仅讨论Boss优先、收拢中心跟随目标及失效兜底；本次回退没有提前实施该方案，现有合成仍用原重心规则。
- 反向补丁中5处无上下文的纯删除段最初被恢复到文件末尾，已按原类型/快照/牵引位置校正。最终类型检查与构建通过，生产JS恢复为V2前相同的index-Byevh3Aa.js（1,927.27kB）；预览脚本语法与git diff --check通过。临时补丁提取脚本已单文件清理，未新增测试、未运行Vitest/Playwright，未提交/推送/合并。

## 领域V2：独立主场、四次强化与Boss信息解析（2026-11-01）

- 用户实测确认无量停滞与三域收拢冲突，认为禁锢重复、合成机制在Boss战弱，明确要求采用之前讨论的V2。该要求覆盖此前暂留合成的决定。继续domain专用功能分支，保留已有改动与获认可的角色/连斩/无量/纹理/声音，不执行Git写操作。
- 主状态机移除collapse/lock/单blackHole，改为独立fields、0..3刻印和blackHoles数组。0.15s部署、基础0.7s周期、普通场2s完整寿命、0.6DWM展开首击；每第四次落地在原处追加完整黑洞，场不被消耗且持续施放。高攻速奖励可共存，余烬仍只保留最新一份；范围/命中取真实位置，黑洞优先240px内可攻击Boss，其余追密集群体。
- 普通控制维持原过载/递减与停滞期间不牵引；Boss以0.6s/M灌注获得0.8s解析，攻击力分量×1.15、不硬控，Boss无敌阶段清除解析。静滞增幅支持Boss解析，生命压缩排除解析/静滞增幅。禁锢/root状态移除，信息回响在普通过载结束或Boss灌满后追加0.8DWM，每目标至少1.2s，快照来源且不推进刻印/经验。
- 引力核心改统计本轮普通首击/跳伤/连斩实际受伤不同目标，护盾改普通首击触发且2.5s冷却，逃逸改强化展开触发，回收按每次落地限制退款。碾压破甲与绝对引力Boss伤害扩至普通领域；视界扩张也延长领域0.5s，引力汇流触发全场去重共鸣斩并保留第二份跳伤80%。所有新增伤害系数/倍率归combatBalance/DamageMath。
- Renderer、Character、HUD、C面板、图鉴、选择入口、Scene环境声同步；旧姿态用于强化展开，未重生成素材。信息回响获取声复用旧learn-binding，技能声复用binding-lock，旧音频索引保留来源命名。清理覆盖新集合/回响队列/解析状态；多实体攻击在清场或状态切换后停止继续派生。
- 现有DEV预览增加循环/近看模式，固定武器Lv.2/Lv.3、高生命目标和静音，不写战绩；CUA逐帧2.1s为3/4刻印、3领域/0洞，2.35s为0/4、3领域/1洞，2.6s仍3领域/1洞。录制domain-v2-cycle PNG/WebM/GIF/MP4，150采样帧、5秒，MP4 960×440、GIF 720×330；页面错误/警告为空。这是受控普通目标循环观察，不证明Boss自然战斗平衡或满怪性能。
- 新增docs/domain-weapon-v2.md为当前规范，旧主设计/调研标为历史；成长说明、README、AGENTS与双端日志同步。未新增/修改测试、未运行Vitest/Playwright；依赖旧合成状态、单黑洞、禁锢与节拍的基线需在授权测试批次复核。
- 最终npm run typecheck、npm run build、git diff --check与预览脚本语法检查通过；构建130模块，保留既有大chunk提示。GIF读回149编码帧/5000ms（相同帧合并），PNG已读回检查；生产源码中旧collapse/root/单blackHole字段引用已清除。自然Boss对局、混音与高密度性能尚未验收，未提交/推送/合并。

## 领域师人物/武器成长与升级奖励调整（2026-11-01）

- 用户认可当前逐目标连斩与无量表现，要求调整升级后的成长，并明确包含人物升级中的领域值、攻击等。继续domain专用功能分支，保留前述美术/技能接线；没有提交/推送/PR/合并授权。
- 新增domain专属人物成长：每级生命+0.5、攻击+0.4、领域值+0.5、施法速度+0.2%，原每级2属性点保留。LevelGrowth按mageWeapon区分，TalentStatSources在同次权威投影中增加领域值来源；普通法师/其他职业仍走原表。飘字与C面板同步，并标明来源累计在封顶前。
- 领域值属性卡从+4/+6/+8/+12改为+6/+9/+12/+18，与等级成长共用200上限；基础伤害卡仍+2/+3/+4/+6。武器线性成长10%→12%，Lv.12为×2.32。领域值乘区、控制上限与递减保持，旧模拟归档不冒充新曲线验证。
- 奇点半径改为场/洞各+15%（洞原20%→15%）；引力增幅/事件视界覆盖普通场。视界扩张+0.6s，质量投射普通场跳伤/信息/连斩也+20%，洞仍在B中应用一次。引力汇流使第二份重叠跳伤60%→80%，连斩去重保持；终末系数0.8→1.2。系数归combatBalance，伤害公式归DamageMath，几何配置归data/domain，快照边界保持。
- C面板增加人物每级/累计成长、领域值品质梯度、下一武器等级倍率，图鉴/升级描述/双端日志/主设计同步。docs/domain-growth-balance.md给出参数及不含额外属性的算术对照：人物20/武器6的DWM约+30.1%，人物40/武器12约+54.7%；普通场满升级另获得质量投射，不作为整局DPS验收。
- 未新增/修改测试或运行Vitest/Playwright；领域值档位、人物专属成长、升级半径/持续/重叠/终末系数相关旧断言留待授权测试批次更新。本轮未重做美术、音频或自然试玩。
- 最终npm run typecheck、npm run build、git diff --check通过；构建130模块，保留既有大chunk提示。已检查等级来源只进入一次属性投影、质量投射场/洞各乘一次、生命压缩排除投射增幅，当前说明中的旧10%/2.1/领域值档位已更新，历史模拟与迁移记录保留原值。

## 命中目标连续出刀与无量展开/停滞（2026-11-01）

- 用户再次否定散落短线与弱无量表现，明确选择「最初那版：怪物身上连续出现清楚的斩击，领域里所有怪都反复被砍」及「要有明显的领域展开，也要让怪物一眼看出陷入停滞」。继续专用domain工作区，保留已有改动；没有Git集成授权。
- 斩击表现改由每次真实正伤害命中触发，每目标0.09s的紫刃/骨白芯短斜斩，半长随目标体型夹在10–24px，交替两向，先出锋后消退。全域0.1s节拍、重叠去重、0.3s数字聚合、伤害预算保持；删除空处分散的spaceSlash事件。存活目标跟随，死亡刀停留在命中位置；effect只复制坐标，不再展开整个Enemy对象。
- 无量普通场以约0.32s展开的黑蓝深空/星点/偏心透视环/青白边界替换内部普通纹样；信息碎片汇入目标后收为静止轮廓与认知锁，恢复即清除。黑洞保留原暗核纹理，角色、正式纹理、数字字形和56WAV文件没有重生成。
- 过载期间暂停领域系统对目标的全部牵引，恢复后继续吸入；自主行动沿用实际停滞条件，外部击退照旧。只在真实成功控制期间生效，Boss免硬控与免疫目标不假停；信息时间、停滞时长、共享递减、禁锢牵引和伤害公式不变。UI/升级说明/主设计同步新语义。
- CUA实际预览逐帧观察0.6333s→0.9333s：右侧7/7过载目标保持原位并继续受斩，左侧继续向中心移动；1.6333s右侧恢复为0/7、锁消失并向心聚拢。错误/警告日志为空。保存domain-hit-slash-void PNG/WebM/GIF/MP4（新录制90帧/3秒，MP4 960×440、GIF 720×330），旧两版录制保留；来源哈希见同名record.json。这是高生命目标受控视觉观察，不作为自然对局、混音或满怪性能验收。
- 转码默认使用最新domain-hit-slash-void.webm；显式--input/--name仍可处理历史录制。未新增/修改测试、未运行Vitest/Playwright测试命令；控制中暂停牵引及斩击事件形态相关旧断言留待授权测试批次更新。
- 最终类型检查、构建、预览JS/Python语法与git diff --check通过；130模块，保留既有大chunk提示。GIF读回89个编码帧（相同帧合并）、总时长3000ms，PNG已读回目视检查；未提交、推送或合并。

## 空间斩恢复早期短促刀痕（2026-11-01）

- 用户反馈贯穿领域的裁切像激光，认可最初短斩。本轮仅调整表现：复用早期紫色外沿/骨白刀芯与两种短斜向，每轮四道以0/.025/.05/.075s错开，单痕0.08s/最长20px，中心与域内各处交错闪现；端点按真实圆域裁剪，收拢时随半径缩短。
- 保留每0.1s真实命中、全域去重、每秒伤害预算和0.3s数字聚合；未修改Core、伤害公式、无量规则、等级成长或黑洞巡游。原已认可人物、贴图与56个WAV未重新生成。
- 实际Phaser/Core/Renderer对照页逐帧到0.6667s，已目视确认短刀痕及无量锁；页面错误/警告为空。导出新的domain-incision-void.png/WebM/GIF/MP4，旧长线录制保留作历史对照；新录制90帧、3秒，MP4为960×440，GIF为720×330，哈希与来源见domain-incision-void-record.json。属于高生命目标受控视觉证据，不代表自然对局或满怪性能验收。
- 新录制转码命令：`python assets/vfx/domain/export-live-preview.py --input assets/vfx/domain/domain-incision-void.webm --name domain-incision-void`；复用现有PyAV/Pillow，无依赖变更。类型检查、构建与diff检查通过，保留既有大chunk提示；未新增/修改测试或运行Vitest/Playwright测试命令，未提交、推送或合并。

## 连续空间斩与可辨识无量效果（2026-11-01）

- 最终 `npm run typecheck`、`npm run build`、`git diff --check` 与预览脚本语法检查通过，构建仍为130模块且保留既有大chunk提示。正式渲染器对比GIF约2.77s、720×330，MP4为960×440；人物/音频源素材未变。预览页已实际截图/逐帧检查并导出，浏览器无错误/警告；不作为自然对局或满怪性能验收。
- 用户再次反馈需要连续、反复斩击，上一版0.5s一轮、0.22s尾迹存在明显空档，无量表现太弱。本轮将场/黑洞实际命中统一为0.1s，保留原设计每秒基础预算：场1.4DWM/s（每刀0.14DWM）、洞7/6DWB M/s（每刀7/60DWB M）；仍可暴击、全域/去重/无命中派生。数字每目标0.3s合并，击杀即时显示余数，实际扣血不延迟；声部共享0.12s最短间隔。
- 连斩每轮四条不同角度/偏移的弦线，0/.025/.05/.075s错开，刀锋推进、尾迹消退，总寿命0.16s与后轮交叠；收拢阶段也持续裁切，判定与绘制共享真实收缩半径。关闭连斩的全身白块闪烁，避免遮盖敌人/过载染色；没有重新生成角色/贴图/音频素材。
- 无量场增加局部暗星域、青白双环与信息流、展开环/“无量空处”提示；实际过载目标共享正式绘制器的青紫染色/扫描线、持续认知锁角/头部标记，恢复后消失，Boss免硬控不伪装停滞。主HUD显示已解锁能力，方便识别Lv.3是否取得。旧信息灌注/停滞/恢复/递减参数不变。
- 提频核对发现旧百分比取模遇近阈值浮点会重复触发：中间版本1秒出现19轮；改为减法并夹零后真实Core恰好10轮。D=11、Lv.2、M=1、护甲25、无暴击单场受控1秒总损失20.973333，与公式预期20.973333一致，产生3条合并斩击数字、1个待结目标，未保持白闪；清理后待结表归零。
- 新增仅DEV素材对照页 `assets/vfx/domain/live-preview.html` / `.mjs`，两个独立Core复用正式Phaser/PixelPainter/DomainRenderer/DomainCharacter/数字绘制器，保留AI/牵引，用高生命目标观察；不写战绩/不暴露生产控制桥。原速/慢放/逐帧及PNG/WebM导出在本地完成，转换脚本为 export-live-preview.py，使用已有PyAV/Pillow，未安装依赖。
- 通过Cua浏览器实际打开并逐帧到0.6667s，右侧实际过载7/7，深色星域、展开文字与认知锁可见；浏览器错误/警告日志为空。导出正式渲染器受控PNG与约3秒WebM，再转GIF/MP4，来源哈希/帧数/时长见continuous-preview-record.json，已读回检查PNG。属于受控效果录制，不宣称自然玩法、混音或满怪性能验收。
- 未新增/修改测试或执行Vitest/Playwright测试命令；浏览器连接只用于查看和导出受控素材（下载事件观察不运行测试套件）。未提交、推送或合并，保留工作区既有设计/素材/实现改动。

## 保留合成、同域过载/空间斩与成长巡游（2026-11-01）

- 最终 `npm run typecheck`、`npm run build`、`git diff --check` 通过，保留既有大chunk提示；开发入口及优化后的Phaser资源HTTP200。正式人物图集和56WAV哈希与素材记录完全一致，没有重新生成素材。完整受控循环首伤0.2667s、收拢2.0667s、黑洞2.4167s；触发Lv.2的场已记录W=1.1，旧黑洞保留Lv.1快照。暂停后的时间/黑洞位置/信息值不变。未做自然试玩或截图视觉验收。
- 用户修正上一轮建议：允许暂留三领域合成黑洞，必须重做无量与空间斩，武器升级后增强领域/黑洞伤害，黑洞缓慢追向怪堆；随后明确伤害成长要覆盖两边。保留0.9s施放、0.25s部署、三领域/0.35s收拢/2.5s锁，未实施四次施放强化。v2草案标为历史，并加入当前实施修订。
- 新增武器等级倍率W=1+0.1×(Lv−1)，Lv.1/6/12为1/1.5/2.1，与领域M、基础D独立。普通跳伤/空间斩、黑洞主爆发/真伤/DoT/斩击/终末/余烬均应用一次W；生命压缩保持4%基准比例，仅攻击上限随W成长。系数归combatBalance，公式归DamageMath，C面板显示两边倍率及当前快照。
- 普通场基础每跳0.2D→0.3D，落地首跳，后续0.25s。成功落地先授限速XP，再记录该片领域新等级/能力快照；原有场/黑洞仍保留出生快照。移除斩击/无量/禁锢的跳伤代价，无量不再将黑洞攻击分量×0.9。
- 普通空间斩改0.5s共享波次，选择所有域内合法目标，重叠取攻击快照最强一份；取消每域3/总9上限，黑洞0.3s全域斩保留。表现改为真实圆内五条弦线裁切，不按刀线/交点重复伤害，不再只在个别目标身上画短刀痕。
- 无量改为最强来源单份信息灌注：约0.2s/M积满后申请0.9s×M连续停滞，先按1.2s上限/精英半效/共享递减；恢复后0.8s再灌注间隔，第三次结束后的2s免疫保留。普通跳伤额外0.08DWM信息侵蚀，仍经引力伤害管线。新增信息加载/固定认知锁图形，Boss免硬控不画假停滞；黑洞/普通场重叠不多份灌注，清理会删除信息与恢复计时。
- 黑洞按真实固定步以24px/s移动，引力增幅后30；每0.2s评估240px内目标，优先较密集群体、同密度保留旧群并设16px距离换群死区，避免频繁摆动。移动不延寿、不重算形成爆发，不跟随玩家；无目标停留，持续伤害/牵引/空间斩/终末使用实际位置，余烬留在实际结束处。
- 受控真实Core结果：同一领域8目标在一轮产生8个斩击数字与一个全域波，全部受伤；两个重叠领域只给同目标一刀但可画两片裁切。零天赋无量在0.1s加载约50%，0.2s开始连续停滞至1.1s；后续成功时长0.45、0.225s，第三次免疫截止5.775s，重叠未加速。黑洞在0.5s向较密集的右侧群移动12px而不追左侧近怪，未重复形成；原处半径外目标在移动后确实损失0.88HP。清理后信息/恢复计时消失、牵引表归零。
- 单纯验证成长、无其他升级/天赋/M时，D=11、Lv.1/6/12普通跳伤为3.3/4.95/6.93，黑洞主爆发22/33/46.2、真伤4.4/6.6/9.24、每跳1.32/1.98/2.772、生命压缩攻击上限11/16.5/23.1。这些为纯公式与受控运行证据，不代表自然平衡验收。
- 只修改本任务代码/界面/说明，未重新生成或更换已认可角色/贴图/56 WAV；未新增/修改测试或运行Vitest/Playwright，旧伤害/首次跳数/眩晕脉冲/目标上限/固定黑洞位置等断言留待授权测试批次。未提交、推送或合并，保留当前功能分支已有改动。

## 领域武器 v2 调研与输出重构草案（2026-11-01）

- 用户试玩认为除美术外整体不满意，指出三领域合成导致出伤慢、升级/天赋缺少体验变化、无量/斩击偏离预期；提出领域主输出、黑洞类似强化弹作为奖励。随后明确选择同一领域叠加空间斩击与信息过载。
- 检查当前数据/调度：普通领域首击约需部署 0.25s+跳伤 0.25s，黑洞理想基础节拍约 2.4s；原跳伤 0.8D/s，取得两能力后降到 0.612D/s；第三场落地即开始收拢，普通斩击每域仅三目标。确认前一轮改获取方式未解决输出重心与技能概念问题。
- 使用联网搜索并阅读 ABEMA 的第 7 话无量回顾与领域展开介绍，区分来源概念与本游戏适配：信息过载造成行动失效、全域连续斩击。新增 docs/domain-weapon-rework-v2.md，记录来源链接、单域首击+持续全域攻击、四次部署强化奖励候选、同域双机制、主输出/奖励预算示意、升级/天赋候选和体验验收目标。
- 本轮为调研与草案：所有新数值、四次强化频率、具体升级/卡表与控制周期仍待讨论。未改运行时代码或已认可美术/声音，未新增测试或运行 Vitest/Playwright/类型构建，未将算术预算称为实机模拟/配平，未提交或推送。v1 主设计顶部增加最新方向提示，历史实现及模拟保留对照。

## 领域基础能力移入武器成长（2026-11-01）

- 本轮最终 `npm run typecheck`、`npm run build`、`git diff --check` 均通过；构建含 56 个 WAV，仅保留既有大 chunk 提示。受控触发与自然配平证据分开记录如下。
- 用户认为斩击领域/无量空处放在天赋链里太难取得，要求改为武器升级、天赋提供强化或额外机制。利用原本无机制奖励的 Lv.2/Lv.3：分别固定解锁斩击领域（原多重斩击）、无量空处，不抽随机、不消耗天赋、不要求引力核心/坍缩理论。原九项随机升级仍在 Lv.4–12，12 级共 11 项全拿，经验曲线不变。
- 触发与原有代价/控制边界改读 DomainSnapshot.upgrades 的 slash/void，覆盖普通领域/黑洞斩击、入场/形成/周期眩晕、跳伤/黑洞分量代价；不依赖旧天赋名。按原规则在新实体出生时快照，已存在实体不回写。禁锢仍保留为核心链后的可选进阶，其他护盾、退款、虹吸、奇点步等机制保留。
- 15 张卡中的旧能力卡位替换为裂界增幅（斩击攻击力伤害 ×1.25，不追加跳伤代价）与静滞增幅（仅正被领域眩晕的目标，攻击力分量含附带真伤/派生 ×1.2，生命压缩不放大、Boss 不因其解除免疫）。系数在 combatBalance，公式在 DamageMath；新卡只在对应能力解锁后进入正常/DEV 候选，不再要求核心链。原两张能力卡不在新抽取表中，历史战绩/图鉴原数据未删除或迁移为另一张卡。
- C 面板、11 项升级计数、DEV 等级重建/候选提示、武器图鉴、README、主设计、更新日志已同步。原 54 个 WAV 哈希全部一致，原两张能力获得声迁移到固定升级；新增静滞增幅/裂界增幅获得声，当前 56 个互异 WAV，15 天赋/11 升级映射齐全，发布清单重新生成。历史离线 54 声预览保留，新两声给出单独试听链接，未声称用户已认可新提示音。
- 受控真实 Core 检查：Lv.1 无增幅候选；Lv.2 固定 slash、开放裂界；Lv.3 固定 slash+void、开放静滞；Lv.12 唯一升级 11 项全齐。零天赋单领域实际运行，Lv.2 有斩击无眩晕，Lv.3 斩击/眩晕均触发。强化斩击倍率 1.25、静滞倍率 1.2，生命压缩前后同为 11。普通施放经验路径在受控连续目标场景约 2.97s 升 Lv.2、9.27s 升 Lv.3，玩家天赋始终为空；这些时间只是该场景结果，不保证自然对局同速。
- 按当前项目标准不新建/修改测试，不运行 Vitest/Playwright，不补写旧基线。原天赋名/核心链、9 升级/54 音效、Lv.2/3 无机制等奖励断言如存在需在授权测试批次更新；旧模拟的三 L3 构筑/前置和覆盖假设保留历史，不用其代替新成长的平衡验收。未提交、推送、PR 或合并。

## 领域最近目标优先（2026-11-01）

- 用户反馈放置目标不符合预期，明确要求放在最近的敌人。`DomainSystem.selectLanding` 复用 `core.nearestEnemy`，每发独立选择射程内最近的存活、非钻地敌人，保留原 0.25s 部署提前量与世界/射程夹紧；移除密度评分、已有领域局部敌群限制、48px 安全避让与 40px 三角分散参数。落地后仍固定，允许领域重叠，三领域判定按实体数量，收拢/黑洞/锁/伤害不改。
- 真实 Core 的聚焦运行检查：近敌 30px、远处 110px 聚集六敌时，按近敌 8px/s 的 0.25s 提前量落在 32px；已有远处领域时仍落在 32px。死亡的 10px 目标与钻地的 20px 目标被跳过，选择 80px 存活目标；只有射程外目标时不部署。此为受控选点检查，不是自然试玩验收。
- C 面板、武器图鉴、设计正文与风险条目同步最近目标规则。旧密集点/安全距离/强制三角布局的预期已过期；未新建或修改测试，未运行 Vitest/Playwright，未提交或推送。

## 普通领域缓慢吸入与持续伤害反馈（2026-11-01）

- 用户反馈普通领域不像缓慢吸入且看不到伤害，并明确选择「吸入过程中持续伤害，到中心后继续伤害」。实际运行 Core 的单领域受控排查确认已有 0.25s 跳伤，但普通怪无血条、DoT 无飘字且不闪白；无黑洞、D=11、M=1、护甲 25、100 初始 HP 的目标在 1 秒降到 94.1333，画面却没有伤害反馈。另将史莱姆设为正常 55px/s、向外追逐玩家，40px/s 吸力被减速后的 38.5px/s 寻路抵消，1 秒只向内 1.5px。
- 保留原伤害系数、频率、浮点/不暴击/不逐跳飘字和重叠最多两域 100%+60%。普通领域实际 HP 损失刷新受伤时间，普通怪显示 0.65s 紫色血条、0.16s 短脉冲；未命中/无敌无反馈，清理入口删除表现计时。领域流线修正为由外向内，不再向外扩散。
- 每固定步记录实际选中的普通领域牵引中心，在普通 AI 行走完成后约束向外的半径增长，保留切向/向内行走和攻击；不将击退计入约束，已开始的角兽冲锋独立，Boss 不加约束、精英沿用牵引抗性。每步重建中心表，收波/死亡/重开清理，多个场只由实际最强牵引来源约束，不额外重复拉动。
- 修复后同一受控目标距中心 40px：0.5s 距离 20px / HP 97.0667；1s 到中心 / HP 94.1333；1.5s 仍在中心 / HP 91.2；2s 仍在中心 / HP 88.2667，全程没有黑洞，实际受伤反馈有效。清理后中心表为空且受伤计时删除；已开始冲锋的角兽仍可向外移动。上述为直接调用真实 Core 的聚焦运行检查，没有新建测试/断言/夹具，也不代表自然玩法或视觉验收。

## 领域师跑动姿势修订 v2（2026-11-01）

- 用户要求优化跑步。检查源表发现单侧前脚重复、前倾与宽步幅影响跑动可读性；同时修正 DomainCharacter 在纯纵向移动时被部署索敌改朝向的播放问题。
- 使用内置 imagegen / sprite-pipeline 整表编辑右向与左向移动源图，保留全部提示词与第一版源/图集/记录/GIF。统一缩尺后只替换 run / run-deploy / run-collapse 的 24 帧，其余 40 帧和独立牌像素哈希逐项一致；透明度、边界、脚底与帧数检查通过。新版以稳定上半身作为 X 锚点、Y=59 作为脚底，当前全表可见高度 19–26px。
- 三种移动动作共用每 8px 一帧的相位（原 7px），纯纵向保留朝向，冲刺不推进跑步相位；不修改移动速度、碰撞或战斗。正式图集与八动作 GIF 已更新，新增 4 秒新旧对比 GIF。游戏页已加载人物并检查浏览器错误日志；持续跑动未取得可用的实机验收证据，动态评价以离线预览为准，最终观感仍待用户试玩。
- 本轮按项目标准只做素材检查、差异审查、类型检查与构建，不新增测试，不运行 Vitest / Playwright 测试命令，不提交或推送。

## 开发启动依赖扫描修复（2026-11-01）

- 用户反馈 `npm run dev` 报错；在领域专用工作区实际复现 Vite 依赖扫描失败：默认 HTML 扫描包含素材预览模板，`assets/vfx/laser/preview-template.html` 的 `__PLAYER_MODULE__` 导出占位符被当成有效模块路径解析，引发 PARSE_ERROR。此前 typecheck/build 不执行这条开发依赖扫描路径，未能发现此问题。
- `vite.config.ts` 仅增加 `optimizeDeps.entries: ["index.html"]`，限定正式游戏入口，保留离线预览与模板，不关闭预优化、不改依赖或玩法。服务器重启后正常完成 Phaser 优化，首页、main.ts、DomainSystem.ts 和正式人物 PNG 请求均返回 200；这是开发启动/资源请求核验，不代表自然游戏验收。

## 坍缩领域 / B 结界执律者本地首版接入（2026-11-01）

- 在用户指定的 `E:/AllProjects/pixel-rogue-domain`、`feat/domain-weapon` 继续工作，保留前述设计/模拟/特效/音频未提交改动。用户选定 B 半面具与三枚封印牌；本轮授权包含人物完成后的本地游戏接入，无提交、推送、PR 或合并授权。会话已 fetch；本地分支相对 upstream/main ahead 1 / behind 2，上游新增 v157 射手人物尚未合并。本功能日志预留 v158，后续获准同步/PR 时需复核版本与冲突。
- 人物从 B 身体种子整表生成左右基础/技能四张 4×4 源图，导出八类动作、左右两向共 64 帧的 256×1024 身体表和独立 8×10 封印牌。统一源尺度与脚底锚点 (32,59)，三牌独立环绕；Scene 从真实位移、部署/收拢进度、冲刺和实际受伤取姿态，不更改战斗、碰撞或移动。素材非空/未裁断/二值 alpha/色板/脚底检查与哈希记录保留，动作 GIF 为离线素材预览。
- 增加 MageWeapon/domainValue 与单局 DomainWeaponState，领域值通过原 StatModel/属性来源/投影同次解析；品质 +4/+6/+8/+12，近上限只记实际剩余点数，硬顶 200。开局选择、重开/R 保留、传统教程隔离、领域/法阵卡池过滤、15 天赋、12 级 XP 与 9 升级、HUD/C 面板/武器图鉴/DEV 已接入。
- DomainSystem 在固定步调度真实索敌落点、0.25s 不可打断部署、三点重心/0.35s 实际收拢、2.5s 坍缩锁、单黑洞、牵引最强选取、普通域最多两份跳伤、共享斩击和 CC 请求合并。硬控单次上限/精英半时/Boss 免疫与 100/50/25% 后完整 2s 免疫窗口按设计实现，定身允许攻击与外力牵引；角兽冲锋/掘地独立速度也服从领域自主移动限制。
- gravity 走护甲策略。全部领域伤害系数集中 combatBalance、纯计算位于 DamageMath；形成时读取一次伤前 HP，主爆发可暴击、真伤与 HP 压缩不可暴击，组件分别减伤后一次应用总 HP/击杀/掉落/Boss 阶段同步。HP 压缩仅吃 M 与目标减伤/最终承伤；实际 HP 按主爆发份额计算受限吸血。持续伤害保留浮点、无逐跳飘字/命中派生；末跳回响先续时后判断自然结束，余烬/终末不续时。
- 正式渲染采用已认可的三张纹理加程序化结界、三点连线/收拢、旋流、剪切与控制标记，读取实际半径/模拟时间，M 只强化密度。14 组完整逐帧条带仍是计划。数字将主数与冷蓝真伤附字预绘成双帧缓存纹理、随旧文本回收，普通坍缩/暴击/斩击/终末各有样式。54 WAV 与只读映射发布到 public；按真实事件合并、跳伤静音，8 个单次声部、一个环境循环、形成最多两层修饰，循环淡入淡出和异步清理防补响。
- 暂停/属性面板冻结模拟与角色动画，领域音频停播；收波立即清除伤害、牵引、CC、护盾、部署、锁与循环，保留成长，只允许已触发非伤害短余波/单次声音自然播完。死亡/重开/返回开始/DEV 跳波/清天赋清理全部领域瞬态，重开重新成长；字段不复用旧元素残域/充能逻辑。
- `npm run typecheck` 与 `npm run build` 通过，构建保留既有 >500kB chunk 提示；最终差异与素材重建检查另见本节后续记录。按项目当前标准未新增/修改测试，未运行 Vitest/Playwright，未做真实浏览器操作、自然战斗、混音/帧时间验收。新卡池 15 张、domainValue 白名单/属性候选、gravity 类型和武器图鉴 11 条可能使旧计数/枚举/界面断言过期，留待用户授权测试批次同步；没有改断言或宣称测试通过。

> 当前规则已同步上游 v8（27565b4），对照快照为 legacy/upstream-v8.html。下文原迁移阶段的 v7 数值和结果保留为历史记录；当前生效差异及复核结果见文末「上游 v8 同步」。legacy/original.html 始终保持初始 v7 原件。

最终本地复核：人物导出再次通过 64 帧/共同尺度 0.10256410256410256/可见高度 19–27px/牌可见 4×6 检查；发布脚本确认 54 WAV、3 领域纹理、11 字符字形。脚本语法、`git diff --check`、`npm run typecheck`、`npm run build` 均通过；最终构建 130 模块，JS 约 1.91MB（gzip 约 545kB），仅保留已有大 chunk 提示。保留各文件原有 CRLF/LF；无依赖安装、测试改动、提交、推送或合并。上述为文件/编译/构建证据，不是实机验收。

## 输入与阶段

实际输入为仓库 `index.html`（71848 字节），没有 `index(4).html`。原 HEAD 为 `99ae72b`。完整副本 `legacy/original.html` 的 SHA-256：

```text
450A669075DEF19FA7324B6187C4418EB842ACEE4ACBDFB6B0379C8FABEB86B5
```

没有提交、推送或发布云站点。各阶段以可运行成果和验证结果分界，Git 最终保留本地变更。

| 阶段 | 实施与阶段验证 |
|---|---|
| M0 | 创建 AGENTS、计划、npm/Vite/TS；拆分 CSS/JS，保留 Canvas 运行；npm install、typecheck/build、浏览器开始与属性面板通过 |
| M1 | Scene 更新/输入/相机；原像素地图、精灵、粒子、预告、闪电、飘字、HUD 映射为 Phaser 对象；构建与浏览器移动/暂停/画面检查通过 |
| M2 | 规则、数据、UI、音频/存储分离；固定步长、状态命令与熔炉事务；37 项单元/原版对照测试通过 |
| M3 | 自托管字体、小视口、焦点、存储失败提示、生产无测试控制入口；真实浏览器、生产自然第一波、构建与文档核对 |

M0 中间脚本留在 legacy/，不参与生产构建。scripts/ 是此次提取时使用的历史工具，包含当时的中间结构，**不得对最终工程重跑**。日常只使用 package.json 命令。

## 核实后的原版功能

源码共有 **34 种天赋**，头部与天赋表的「24 种」注释已过时。稀有度 4 档；等级 1/5/10/16 对应权重 `[70,25,5,0]` / `[45,35,15,5]` / `[25,35,25,15]` / `[10,30,35,25]`。

| 系统 | 保持的行为/数值 |
|---|---|
| 世界/移动 | 480×270 逻辑视野，1680×1232 世界，玩家边界 24 像素，移速 62，斜向系数 0.7071 |
| 自动攻击 | 230 最近目标范围，初始伤害 11、攻速 2.2、弹速 170、寿命 1.4；多弹道偏角 0.16 |
| 投射物 | 穿透/弹射消耗与 0.85 伤害衰减、命中列表、敌方弹幕、冲刺无敌判断 |
| 机制伤害 | 环绕飞刃、减速、灼烧、链式闪电、陨星预告与范围伤害、击杀爆炸、反伤 |
| 生存 | 暴击/暴伤、吸血、回复、闪避、最高 60% 减伤、临时护盾→常驻护盾→HP、免死每波一次 |
| 冲刺 | 先学疾影步，速度 280、持续 0.16、方向记忆、冷却和二段充能 |
| 敌人 | 史莱姆/蝙蝠/坦克/射手/自爆虫，第 1/3/5/6/8 波解锁；原权重、AI、分离、射击/预警/自爆规则 |
| 生成/精英 | 世界内离玩家约 300 像素生成；第 4 波倍数首敌是精英坦克；HP/伤害/等级缩放不变 |
| 波次 | 第 1 波配额 15，每波 +9，最多 135；spawnCd 与 160 敌人上限保留 |
| 掉落/成长 | 精英 25 XP、药水、幸运双倍与掉药；磁力拾取；初始 XP 阈值 8，升级后 ceil(×1.15) |
| 升级 | 三选一、上限/前置、伤害候选保证、各卡独立刷新 1 次；新 XP 不重抽已展示的卡 |
| 熔炉 | 每次休整最多一次；同档材料 2 等级→高一档 1 等级；先验证库存再整体消耗，按 picks 顺序重算 |
| UI | 开始、属性、暂停、升级、报告、熔炉、死亡与 R 重开；1/2/3、C/P/M/空格/WASD/方向键 |
| 表现 | 原像素纹理/精英缩放、棋盘地面与装饰/砖墙、飘字/粒子、冰冻/命中白闪、护盾/冲刺/闪电/陨星、震屏与受伤边框 |
| 音频 | WebAudio 合成原频率/时长/音型，开始和死亡双音序列，M 静音 |
| 数据 | pixelrogue_records，最多 50 场，旧 `{d,t,k,lv,w,up,dmg}`，整局伤害累计；没有完整局内恢复 |

## 状态与时间契约

原版真正的互斥模式为 start/play/stats/pause/over；level/report/swap 是非打断底部面板。现以 `core.phase` 对外覆盖 start/play/levelup/stats/pause/report/swap/over，但不改变暂停语义：

- P / C：时间、移动、敌人、弹幕、冷却、经验等模拟全部冻结；返回后无暂停时长补算。
- 升级/报告/熔炉：模拟仍运行，保留原版节奏。
- fight→collect→rest：刷满配额且敌人清空→自动收球→经验球和待选等级都清空→休整报告；下一波必须手动开启。
- 用 `FixedClock` 将 Phaser delta 累积为 1/60 秒，保留原版 gem 速度 ×0.9 等按帧规则在 60 Hz 下的手感；30/60/120/144 Hz 同一秒位移一致。超过 100 ms 的卡顿限额处理，后台隐藏自动暂停，恢复需手动操作。
- 键盘忽略连发的模式切换；窗口失焦清除按键。唯一 Scene 更新，无自行 requestAnimationFrame；Scene shutdown/HMR 清理监听和音频。

## 原文件到模块的映射

| 原代码职责 | 当前位置 |
|---|---|
| HTML/CSS | 根 index.html、src/styles/game.css |
| 原始全局状态/reset | GameCore.ts 与 types.ts（每局实例） |
| 主 update 与移动 | Simulation.ts（顺序编排）、PlayerSystem.ts |
| 攻击、飞刃、陨星 | AttackSystem.ts |
| 子弹与敌方弹幕 | ProjectileSystem.ts |
| hurtEnemy/killEnemy/damagePlayer/addText | CombatSystem.ts |
| ETYPES/spawn/nearest/AI/敌人分离 | data/enemies.ts、EnemySystem.ts |
| 配额/清场/收球/休整 | WaveSystem.ts |
| 宝石/药水/升级经验 | ProgressionSystem.ts |
| 粒子/飘字/闪电寿命 | EffectsSystem.ts |
| statBase/UPGRADES/权重 | data/stats.ts、data/talents.ts、TalentSystem.ts |
| 底栏选卡/刷新/置换 | TalentSystem.ts、SwapSystem.ts（规则），GameUI.ts（DOM） |
| 像素工厂/draw | rendering/sprites.ts、draw.ts、PixelPainter.ts |
| requestAnimationFrame/键盘/相机 | GameScene.ts、FixedClock.ts |
| beep/localStorage | AudioService.ts、StorageService.ts |

渲染通过 Phaser Graphics、Image、Text 和实际相机实现；复用对象与相邻图形命令批次，保留绘制先后顺序。没有每帧把旧 Canvas 上传为 Phaser 纹理。生成像素纹理和 Phaser 文本内部仍允许 Canvas；战斗判定仍用原圆形范围与算法，未改成 Arcade Physics 碰撞。

## 独立缺陷修复

### F-01：同名两级不能投入两张材料

- 原版真实浏览器复现：磨刃 Lv2、休整、目标稀有，连续点同一库存，选择数是 **1→0**。
- 期望依据：原注释和界面明确「1级=1张，可拆等级」，应允许两级作为两卡。
- 修复：库存循环 0→1→2→0（不超过当前等级与两卡总数）；熔炉验证同档/数量/整数/计数与 picks 库存一致性后才消耗。
- 验证：原版浏览器测试确认旧缺陷；Vitest 三档输出、同名/异名材料、非法材料、重算、一次限制；浏览器实际点击同名两次并熔炼。

当前输入不存在 `consumeUnits()` / `poolValue()`。`TIER_VAL=[1,2,4,8]` 在原代码只用于库存排序。没有引入混档价值兑换、找零或新经济；三档均满足 `2×低档价值=高档价值`，测试验证不凭空丢失/复制等级。

### F-02：「本波」报告错误显示累计伤害

- 复现：原 `startNextWave()` 不清零 dmgBy，第一波 100、第二波 30，第二波 UI 会显示 130。
- 期望依据：原报告标题「本波伤害统计」，应显示第二波 30；战绩仍需整局 130。
- 修复：保存每波开始的伤害快照，报告显示差值；不清零整局 dmgBy，不改变战绩格式/伤害规则。
- 验证：Vitest 同时断言第一波 100、第二波 30、保存战绩 130。

### 迁移过程发现并修正的问题

- 核心已打开升级面板时，原 UI 的「已打开就返回」残留判断阻止显示卡片；浏览器先失败，修正为 UI 只显示核心已准备好的选项，原验收保持不变。
- Phaser HUD 字体名未加引号，导致 Canvas 使用默认 10px sans-serif；视觉检查及 48 逻辑像素字宽断言先失败，加引号后通过。
- 初始化/重开清理库存选择、卡槽和按键，防止上一局临时状态泄漏。开始/死亡延迟音符受服务生命周期管理。

## 选型与依赖

- 核验日期 2026-10-24：官方 https://phaser.io/download/stable 和 npm latest 均为 **4.2.1**；已安装并验证真实渲染/输入/构建，无 Phaser 3 回退。
- 官方稳定页所链 getting-started-phaser4 返回 404；使用安装包 README、类型声明和实现核对 API。
- Node 24.21.0 / npm 11.17.0；Vite 8.3.5 / Vitest 5.0.5 与本机兼容。
- TypeScript 首选安装 7.0.2，发现其默认入口不再提供传统 AST 编译器 API；为安全机械提取源码，固定 **6.0.3**。最终 TS 严格检查通过，未使用 any/ts-ignore/ts-nocheck。
- Playwright 1.64.1；使用本机 Chrome 155。初次缺少 Playwright 自带 Chromium 导致启动失败，未执行到游戏；下载过慢后停止，改用已安装系统 Chrome。README 提供 Chromium 替代方法。
- 自托管 Press Start 2P（SIL OFL），许可证随 dist 提供；不依赖 Google Fonts/CDN 运行。

## 实际验证记录

原版：Python HTTP 4172 + Chromium，开始、D 移动约 0.6 秒从 x=840 到 877.72，P 暂停；3.4247 秒时生成 2 敌；继续到 21.43 秒时 10 击杀、弹丸伤害 220、10 经验球。控制台仅 favicon 404。file:// 被工具策略阻止，改用 HTTP。保留截图 original.png 与 original-world.png。

最终规则测试 **37 项**：

- 34 个天赋逐个对比原脚本效果/上限/稀有度。
- 基础战斗第 1/4/8/16 波各 1800 步；携带全部天赋第 4/8/16 波各 1200 步，与 `legacy/original.html` 的真实 JS 在 VM 内使用相同随机种子对比。只隔离 DOM/音频与选卡 UI，实际战斗算法、实体、伤害和状态参与比较。
- 边界、最近目标/攻击/死亡/经验、升级与卡槽、暂停/属性冻结、波次转换/精英/重开、四种显示刷新率。
- 天赋上限/前置/权重/伤害保底、独立刷新、暴击/吸血/护盾/免死/冲刺、穿透/弹射及机制伤害。
- 熔炉三档价值守恒、材料一致性、同名/异名、重算和每波限制；本波报告与整局累计分离。
- 旧记录兼容、最近 50 场、损坏/未知格式保护、拒绝读取/配额不足。

浏览器共 **6 项**：受控真实 UI 完整流程、小视口、原版缺陷、相机与字体尺寸、性能测量、生产自然第一波。生产验证无测试桥、无改数值，观察真实自动战斗 15 击杀→收球→升级→报告→下一波→暂停恢复，并检查资源失败/404和未捕获异常。截图在 output/playwright/；实际最终执行结果见下方命令表（最终复核后填写）。

性能：Chrome 155 headless，本机 160 敌人 + 120 子弹，240 次模拟更新，p50=0.2 ms、p95=0.5 ms、单次最大 12.5 ms。每步敌人分离最多 12720 对，投射物遍历最多 19200 对。**这只是纯模拟 CPU 基线，不是完整画面帧率、移动设备性能或最坏构筑保证**；没有根据不足地引入空间分区/ECS。后续以同场景持续测量再决定优化。

## 产物与部署

Vite base='./'；dist 包含 HTML、JS/CSS、字体及许可证。生产无 legacy、tests、迁移脚本或测试控制接口。README 给出 npm ci、构建、预览与 Cloudflare Pages 配置，未连接账号、创建云资源或发布线上。

## 已知限制与后续边界

- 无阻塞性已知迁移缺陷。未做多小时长局、Firefox/Safari、更多显卡、真实低性能设备的完整测试；音效代码/触发与浏览器音频启动已验证，未做人工听感验收。
- 原版飞刃视觉半径 26 与 area 放大的实际判定不完全一致，维持原规则；闪电描述写「概率」但实现按冷却触发，也保留原行为。若要调整应独立做平衡/表现修复。
- 全部浏览器验证在本机，未作公网部署或真实线上端到端；没有完整局内恢复、战绩列表 UI、触屏操作。
- 未知或损坏战绩不覆盖，结算提示失败；跨 Origin 的旧数据不会自动转移。
- Phaser 完整引擎包较大，后续若首屏网络测量确认瓶颈再做定制构建；当前优先完整规则与可维护性。

## 最终复核命令（2026-10-24，本机）

| 实际命令/检查 | 结果 |
|---|---|
| npm install | M0 成功 |
| npm ci | 成功，按锁文件安装 43 包；初次因开发服务锁住 rolldown 原生模块 EPERM，停止本次开发服务后成功，无手动删目录 |
| npm run typecheck | 成功，strict + noUnusedLocals + noUnusedParameters |
| npm test | 3 文件、37 项全部通过，最终约 1.02 秒 |
| npm run build | 成功；最终 HTML 3.41 kB、CSS 6.44 kB、JS 1417.48 kB（gzip 374.80 kB），另有字体 115280 字节与许可证 |
| npm run test:browser | 6 项全部通过，最终 57.1 秒；生产自然流程 31.0 秒；无未捕获游戏异常或生产资源请求失败 |
| npx prettier@3.9.10 --check src tests package.json tsconfig.json vite.config.ts vitest.config.ts playwright.config.ts | 全部匹配文件格式通过；没有把 formatter 添加为项目依赖 |
| git diff --check | 通过；Windows LF/CRLF 提示不属于内容错误 |
| git hash-object legacy/original.html 与 git rev-parse HEAD:index.html | 均为 c98737384e3be80a83c2953620498365a360c537，原文件字节保持一致 |
| 生产包静态检查 | 无 __PIXEL_ROGUE__ 测试接口、无原版源码；字体相对路径与许可齐全 |
| 核心模块静态检查 | 无 any、ts-ignore、ts-nocheck、DOM/Window 或 requestAnimationFrame |

最终性能复采样为 p50=0.2 ms、p95=0.4 ms、最大 9.8 ms；前文首轮数据保留用于说明波动，不据此宣称完整渲染 FPS。

构建保留 Vite 默认的「单 chunk 大于 500 kB」警告，没有提高告警阈值掩盖包体积。Phaser 完整包仍约 1.42 MB（gzip 375 kB），为已知非阻塞限制。

## 迁移验收检查表

- [x] M0：源文件保护、工程入口、依赖锁定、AGENTS、Canvas 阶段运行与构建。
- [x] M1：Phaser 主循环/输入/相机/世界/纹理/粒子/投射物/HUD，边界与清晰字体检查。
- [x] M2：规则模块、全部天赋、真实攻击及状态、熔炉、兼容存储、37 项规则/原版对照测试。
- [x] M3：菜单与底栏、暂停/重开、小视口、生产自然第一波与后续开波、错误处理、资源与部署产物、最终文档。
- [x] 修复与迁移差异分开记录，保留原版输入和独立缺陷证据。
- [ ] 公网部署、Firefox/Safari、不同设备及多小时长局：本次未执行，不作为已通过项目。
- [ ] 人工听感验收：本次未执行。

## 上游 v8 同步（2026-10-24）

本次读取并同步 upstream/main 与 origin/main 的同一提交：`27565b4`，提交说明为 `balance(v8): 前期节奏提速 - 地图缩小30%, 刷怪翻倍, 前期经验曲线放缓`。远端只修改了 index.html（18 行新增、12 行移除）。当前功能分支 feat/phaser-migration 已快进到该提交，没有新增提交或推送，也未直接操作主分支。

根 index.html 已经是迁移后的工程入口，因此先在系统临时目录备份入口，再按 Git 的 Windows 换行过滤输出还原暂时的基线以完成快进，最后恢复入口；其字节与同步前一致。初次尝试因未应用工作区换行过滤被 Git 拒绝，没有覆盖文件，已改用 cat-file --filters 完成。其他未提交与未跟踪文件均保留。

- legacy/original.html：初始 v7，SHA-256 仍为 `450a669075def19fa7324b6187c4418eb842acee4acbdfb6b0379c8fabeb86b5`。
- legacy/upstream-v8.html：新增的完整上游 v8 快照，SHA-256 为 `d4e04dc3405f1ac1a9d8eb7151f48e01ae2f6105f2e4f1a8cc195f195e758e7b`。
- v8 快照 Git blob `9137b0f7406d258f9c1ccfc3526561c1eb98625e`，与 HEAD:index.html 完全一致。

### 已同步的实际差异

| 改动 | v7 | 上游 v8 / 当前工程 | 对应模块 |
|---|---|---|---|
| 世界 | 1680×1232 | 1392×1040，面积约缩小 30% | data/constants.ts |
| 初始经验阈值 | 8 | 6 | GameCore.ts |
| 后续经验阈值 | ceil(×1.15) | ceil(×1.13) | ProgressionSystem.ts |
| 波次配额 | min(135,15+(n-1)×9) | min(150,20+(n-1)×10) | WaveSystem.ts |
| 史莱姆/蝙蝠/坦克/射手/自爆虫速度 | 26/56/17/34/66 | 30/62/20/38/72 | data/enemies.ts |
| 刷怪间隔 | max(0.45,1.6-wave×0.09) | max(0.35,1.2-wave×0.07) | WaveSystem.ts |
| 生成批次 | 每批 1 只 | 第 5 波起普通敌人每批 2 只，受剩余配额限制；精英单独生成 | WaveSystem.ts |

480×270 逻辑视野、玩家数值、天赋/熔炉、精英规则、战绩格式和此前独立缺陷修复保持不变。README 与 AGENTS 中的当前世界/经验/配额基线已更新；原迁移章节的 v7 数据保留为历史，不作为当前数值。

### 验证调整与结果

- 规则对照改用完整的上游 v8 快照，并增加第 5 波边界场景：基础第 1/4/5/8/16 波各 1800 步，全部天赋第 4/8/16 波各 1200 步。
- 初轮对照发现测试夹具不对称：原脚本曾关闭 openLevelPanel，而迁移版仍真实抽卡；v8 提前升级后随机数序列分叉。现仅隔离 DOM 绘制，双方都执行真实升级和抽卡，并比较 pendingLevels、bpMode 与卡槽内容，不屏蔽核心行为。
- 原生产冒烟仅选择一次升级，不适合 v8 首波可能多次升级；改为通过真实卡片持续选择，直到所有待选升级完成并进入休整，不修改经验、血量、计时器或配额。
- 原版浏览器对照改为运行 legacy/upstream-v8.html，截图 upstream-v8-world.png；原 v7 HTML 和历史截图不覆盖。
- 本次未改依赖版本。开始验证时本地依赖命令缺失；npm ci 首次受此前预览进程锁文件影响，停止该进程后按锁文件安装成功。
- npm run typecheck 通过；npm test **38 项通过**；npm run build 通过（JS 1417.60 kB，gzip 374.82 kB，保留默认体积警告）；git diff --check 通过。
- npm run test:browser **6 项全部通过**，总耗时约 1 分钟；新版生产流程约 33.1 秒，自然完成首波 20 击杀、两次真实升级选择至 Lv3、休整、下一波及暂停恢复。截图 production-first-wave.png 已更新为 v8 实际结果。
- 变更文件 Prettier 检查通过；v8 原版、相机/字体、小视口、熔炉/战绩/重开均通过浏览器检查。纯模拟性能复采样 p50=0.2 ms、p95=0.4 ms（不含渲染）。

## 平衡变更 D-01：击杀狂热上限随天赋等级（2026-10-24）

**基线更新依据：Issue #1（用户已批准的平衡变更）。** 这是需求变更驱动的基线升级，不是为通过测试而修改验收目标。

- 变更前（v8 基线）：叠层上限固定 3 层（+30%），升级只延长持续时间，Lv3 后收益衰减明显。
- 变更后（当前工程）：上限 = `3 + hasteLv`，即 Lv1=4 层(+40%)、Lv2=5 层(+50%)、Lv3=6 层(+60%)。持续时间 `2 + hasteLv` 秒、受伤扣除 2 层、每层 +10% 攻速均保持不变。
- 涉及位置：`data/talents.ts` 的 `hasteCap()` 及「击杀狂热」描述/数值预览；`core/CombatSystem.ts` 的 `killEnemy()` 叠层上限。
- 验收基线更新：`tests/parity.test.ts` 的「全天赋战斗对照」把击杀狂热排除在逐字段相等之外——攻速差异会必然扩散到全部弹道字段，无法逐字段对照；该天赋改由新增两条显式断言回归：三个等级分别封顶 4/5/6 层、未学习时不产生叠层。
- 其余 33 个天赋仍与原版 v8 严格逐字段相等，出现任何差异都按 bug 处理；受保护的原版快照 `legacy/upstream-v8.html` 未修改。
- 变异验证：临时把 `hasteCap` 改回常量 3，新断言报 `expected 3 to be 4`，其余对照全绿；恢复后 40 项测试通过。

## 基础设施 D-02：近战攻击模块（2026-10-24）

**基线更新依据：Issue #13（用户已批准的基础设施建设）。** 这是新增能力驱动的基线升级，不是为通过测试而修改验收目标。

### 复现

原工程只有远程自动攻击（子弹）。`orbit`（环绕飞刃）是圆形环绕碰撞，无法表达「扇形斩」「落点砸地」「穿敌直线」三种近战判定形态，因此 #7 跃击 / #8 大剑链 / #9 太刀链 / #10 近战嗜血四条需求都无法落地。

### 变更

新增 `core/MeleeSystem.ts`，提供四项能力：

| 能力 | 实现 |
|---|---|
| 最近目标单体判定 | `meleeSwing` 省略 `angle` 时用 `nearestEnemy` 取方向；无目标直接返回，不空挥 |
| 扇形范围判定 | `spread` 指定张角，按 `atan2(sin,cos)` 归一化角差与半张角比较 |
| 圆形 360° 判定 | `spread >= 2π` 时跳过角度判定 |
| 伤害来源标记 | `DamageSource` 新增 `"melee"`，`hurtEnemy` 记账到 `dmgBy.melee` |
| 击退 | `knock` 以速度 (px/s) 写入 `Enemy.kx/ky`，`EnemySystem` 每帧衰减位移 |
| 刀光绘制 | `rendering/draw.ts` 画三层同心弧，外缘亮、向内渐淡 |

调度位置：`Simulation.update()` 中位于 `updateAttacks` 之后、`updateProjectiles` 之前，即「玩家 → 远程攻击 → 近战 → 弹道 → 波次 → 敌人 → 拾取 → 特效」。

### 为实现零影响做的两项设计选择

1. **`Enemy.kx/ky` 必须是可选字段**，且 `spawnEnemy` 不初始化。若声明为必填字段，敌人对象会多出两个键，JSON 深比较必然失配（首次实现即因此导致 8 项对照失败）。改为可选后，未发生击退时对象结构与 v8 完全一致。
2. **击退位移由 `EnemySystem` 统一结算**，`MeleeSystem` 只写入速度，不直接改坐标——避免近战模块反向依赖敌人 AI 的移动顺序。

### 验收基线更新

`damageBy` 新增 `melee` 键，而 v8 快照没有该项，因此两段对照测试改为：

- 用 `takeMelee()` 把 `melee` 从两侧快照中摘出；
- 显式断言 **v8 快照无此键**、**当前实现的 `dmgBy.melee` 恒为 0**（此阶段没有任何天赋调用近战）；
- 其余分项与其余字段继续逐字段严格相等。

**保留了回归能力**：任何原有分项（bullet/orbit/chain/meteor/explode/thorns/burn）出现偏差，或近战伤害意外渗入对照场景，测试都会失败。未删除任何测试段，未修改 `legacy/upstream-v8.html`。

### 变异验证

| 变异 | 预期 | 实测 |
|---|---|---|
| 把扇形角差阈值放大 100 倍 | 背后敌人被误命中 | `expected [ {slime…}, …(1) ] to have a length of 1 but got 2` |
| 在 `updateMelee` 里累加 `dmgBy.melee` | 对照场景出现近战伤害 | `expected 1800 to be +0`（1800 帧各 +1） |

恢复实现后：`npm run typecheck` 通过；`npm test` **45 项通过**（原 40 + 新增 5）；`npm run build` 通过（JS 1419.41 kB，gzip 375.45 kB）；`npm run test:browser` **6 项通过**，性能基线 p50=0.1 ms、p95=0.3 ms 无回归。

### 已知限制

- 本工单只交付能力，不含任何天赋。游戏内暂无调用方，**行为与画面与改动前完全一致**，只能通过断言与受控调用验证。
- 刀光用程序化弧线绘制，不依赖像素贴图——因为三种判定形态的张角差异极大（90° / 360° / 圆形），单一贴图无法自适应，且 #3 的飞刃贴图仍未定稿。
- 近战命中沿用 `hurtEnemy` 的暴击与闪电链逻辑，不单独开伤害通道。

## 机制变更 D-03：血包满血转化为最大生命（2026-10-24）

**基线更新依据：Issue #12（用户已批准的机制变更）。** 这是需求变更驱动的基线升级，不是为通过测试而修改验收目标。

### 复现

血包此前有三种浪费路径：满血时**完全不吸附**（`canPull = hp < maxhp`），原地堆积只能绕路；不满血时溢出部分直接丢弃；后期有了再生/吸血/护盾，掉血机会本身很少。结果是前期拿不到、后期用不上。

### 变更

| 场景 | 变更前 | 变更后 |
|---|---|---|
| 满血拾取 | **不吸附**，踩上也只加 0 | `maxhp +1`、`hp +1`，飘字「生命上限+1」 |
| 不满血拾取 | +20 HP，溢出丢弃 | 不变 |
| 吸附条件 | 仅 `hp < maxhp` | **满血也吸附**（`canPull` 判断移除） |
| 每波上限 | 无 | 转化点数额外受 `POTION_GROW_CAP = 10` 限制 |
| 总上限 | 无 | **不设**（按用户决定，加成永久累积） |

关键区分：**清零的只是「本波已转化几点」的计数器，`maxhp` 加成本身永久保留**，死亡、换波都不回退。

涉及位置：`data/constants.ts` 新增 `POTION_GROW_CAP`；`core/GameCore.ts` 新增 `potionGrow` 字段（`resetGame` 归零）；`core/WaveSystem.ts` 的 `startNextWave()` 每波归零；`core/ProgressionSystem.ts` 的拾取分支。

### 验收基线更新

该机制改变 `player.maxhp` / `player.hp`，parity 的 wave 1 场景确实受影响：玩家满血（100/100）拾到 1 个血包，`maxhp`/`hp` 同步变成 101，其余字段与 v8 完全一致。

因此两段对照测试改为 `expectParity()`：

- 把 `hp`/`maxhp` 从玩家对象中摘出，其余玩家属性与其余所有字段继续逐字段严格相等；
- 对 `hp`/`maxhp` 显式断言三条规则：增长量落在 `[0, POTION_GROW_CAP]`、当前血与上限**同步增长**（`hp 增量 === maxhp 增量`）。

**保留了回归能力**：任何非 `hp/maxhp` 字段的偏差、增长量越界、或只加上限不加当前血，都会失败。未删除任何测试段，`legacy/upstream-v8.html` 未修改。

### 变异验证

| 变异 | 实测结果 |
|---|---|
| 删掉 `p.hp += 1`（只加上限不加当前血） | parity 报 `expected +0 to be 1`；独立测试报 `expected 100 to be 101` / `expected 107 to be 110` / `expected 102 to be 104` |
| 把每波上限判断改成永真 | `expected 113 to be 110`（13 个血包全被吃下） |

### 验证结果

| 项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm test` | **45 项通过**（原 40 + 新增 5） |
| `npm run build` | 通过（JS 1417.91 kB / gzip 374.91 kB） |
| `npm run test:browser` | **6 项通过**，性能 p50=0.1 ms、p95=0.2 ms 无回归 |

### 边界行为说明

达到每波 +10 上限后，血包**仍会被消耗**并提示「本波已满」，不留在原地。实际每波掉落约 1~4 个（普通怪 2%、精英必掉 1 个），几乎不会触到上限，因此该分支极少走到；这样处理是为了避免地上堆积。

## 机制变更 D-04：宝箱掉落与精英奖励（2026-10-24）

**基线更新依据：Issue #15 / #17（用户已批准的机制变更）。** 需求变更驱动的基线升级，不是为通过测试而修改验收目标。

### 复现

天赋获取渠道只有「升级三选一」一条。熔炉是等价置换（2 张低档换 1 张高档），不增加总量。玩家常常「想要的抽不到」，build 成型依赖运气。

同时精英奖励是硬编码的 25 点经验 + 1 个血包，25 是固定值，而升级阈值每级涨 13%，后期严重贬值。

### 变更一：宝箱（#15 方案 C）

| 项 | 规则 |
|---|---|
| 掉落 | 普通怪 1%（确定性伪随机）；精英必掉 |
| 每波上限 | 普通怪最多 2 个；**精英那一个不占此名额** |
| 落地 | 掉在原地等待玩家踩上去 |
| 波次结束 | 未拾取的像经验球一样自动飞向玩家 |
| 开启时机 | 经验吸收 → 升级选卡 → **开箱** → 休整（天赋置换） |
| 开箱内容 | 只从**已学且未满级**的天赋里抽 3 个各 +1 级 |
| 什么都不升 | 已学不足 3 个按实际数量；无可强化项时转为 +8 经验与 1 个血包 |
| 刷新 | 宝箱卡片**不提供**刷新（与升级面板的区别） |

### 变更二：精英奖励（#17）

- 经验：固定 25 → **`25 + (波次-1) × ELITE_XP_STEP`（=4）**，第 10 波 61、第 20 波 101
- 宝箱：精英 **100% 必掉**，且不占普通怪名额（即精英波最多 3 个：2 普通 + 1 精英）

### 关键实现约束

**所有掉落判定必须用确定性伪随机 `hash01(seed, waveN)`，不能用 `Math.random`。**
`Math.random` 会推进随机序列，让 parity 的确定性模拟在后续**每一个**随机点分叉——这比数值改动的影响面大得多。`rollBoxPicks` 的抽取同理。

### 验收基线更新

本变更改变精英宝石的经验值。parity 实测影响极其干净：wave 4 全天赋场景中，**只有地上那颗精英宝石的 `v` 从 25 变成 37**，其余 20 个字段完全一致（宝石尚未被吸收，未引发连锁）。

因此 `expectParity()` 增加第三条规则并接收 `wave` 参数：

- 先断言每个精英宝石的 `v` 等于 `25 + (wave-1) × ELITE_XP_STEP`；
- 再把这些宝石的 `v` 归一化为 0，然后照旧逐字段严格比较。

**保留了回归能力**：普通宝石经验、宝石数量与位置、其余一切字段仍与 v8 严格相等；精英经验一旦偏离新公式立即失败。未删除任何测试段，`legacy/upstream-v8.html` 未修改。

### 变异验证

| 变异 | 实测结果 |
|---|---|
| 去掉每波宝箱上限 | `expected 37 to be 2`（3000 只怪掉出 37 个） |
| 精英经验改回固定 25 | parity 报 `expected 25 to be 37`；独立测试报 `expected 25 to be 61`（wave 10） |

### 验证结果

| 项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm test` | **60 项通过**（原 51 + 新增 9） |
| `npm run build` | 通过（JS 1428.69 kB / gzip 378.12 kB） |
| `npm run test:browser` | **6 项通过** |

### 新增文件与字段

- `core/types.ts`：`Box` 接口；`Panel` 增加 `"box"`
- `data/constants.ts`：`BOX_DROP_CAP`、`BOX_DROP_RATE`、`ELITE_XP_STEP`、`hash01()`
- `core/GameCore.ts`：`boxes`、`boxDropsThisWave`、`boxPicks`
- `core/TalentSystem.ts`：`rollBoxPicks()`、`openBoxPanel()`；`chooseSlot()` 支持双模式
- `game/rendering/sprites.ts`：`SPR.box`（12×10 木箱）
- `tests/chest.test.ts`：9 条

## 基础设施 D-05：Combat Foundation S1 统一伤害纯计算器（2026-10-24）

**基线更新依据：docs/pixel-rogue-combat-foundation-v1.md（设计已确认的 P0 基础设施，本次实施 S1）。** S1 契约明确「游戏运行入口暂不接新结果」，未修改任何既有战斗调用方，对运行时行为零影响，parity 对照全部保持。

### 交付物

| 文件 | 内容 |
|---|---|
| `src/game/data/damageTypes.ts` | 减伤策略 `MitigationStrategy`、`DamageTypeInfo`、注册表约束 `DamageTypeRegistry`、正式注册表 `DAMAGE_TYPES`（physical/fire/lightning/true） |
| `src/game/data/combatBalance.ts` | `CombatBalance`（armorK=50、resistanceCap=0.75、toughCap=0.6），v1 试验基准集中存放 |
| `src/game/core/types.ts` | `AttackForm`/`DamageKind`/`ResistanceMap`/`CombatStatsSnapshot`/`DamageRequest`/`DamageCalculation`/`DamageResult` 契约 |
| `src/game/core/DamageSystem.ts` | `calculateDamage` 纯函数与 `typeMitigationFactor`/`generalMitigationFactor` |
| `tests/damage.test.ts` | 13 项 S1 验收测试 |

### 关键实施选择（规范文本之外的具体化）

1. **注册表是 `calculateDamage` 的显式首参**：泛型 `R` 把请求的 `type` 绑定到该注册表的键上，frost 之类的扩展类型只需在测试里新建一个 `as const satisfies DamageTypeRegistry` 常量，计算器本身没有任何具体属性分支——减伤差异只体现在注册表条目的策略上（armor/resistance/none 三分支）。
2. **快照与请求以泛型 `T` 默认 `DamageTypeId`**：游戏代码按规范草案原样使用默认形；扩展注册表天然获得编译期键约束，运行时仍校验成员关系，未注册属性显式抛错。
3. **取整与保底对齐既有规则**：`kind=hit` 末尾一次 `Math.round` 并对正伤害保底 1 点，与 `hurtEnemy` 现行 `Math.max(1, Math.round(dmg))` 语义一致；`rawAmount=0` 是合法零伤害保持 0；NaN/负数/Infinity 及「增伤低于 -100% 使结算为负」一律抛 `RangeError`，不会静默复活成 1 点。
4. **暴击归编排层**：`isCritical` 由调用方判定（契约上 dot 不置位），计算器只在减伤前机械应用 `critMultiplier`；`DamageResult`（闪避/护盾/免死等应用结果）只声明类型，S2 由 CombatSystem 产生。

### S1 验收对照

| 验收项 | 结果 |
|---|---|
| frost 扩展类型不改计算器分支即可注册并计算；未知类型显式处理 | 通过（扩展注册表计算 + 未注册属性运行时报错两用例） |
| 同乘区加算、跨乘区乘算 `100×1.2×1.3×1.4=218.4` | 通过（beforeMitigation 218.4，hit 取整 218） |
| 物理防御 20（K=50）减伤系数 50/70；元素抗性 0/上限；真实伤害绕过减伤 | 三组系数断言与端到端用例通过 |
| 纯计算不读 GameCore、不调 Math.random、不执行扣血/掉落/UI | 静态检查无相关引用（仅注释文字提及）；模块无运行时调用方 |
| 默认零增伤/零护甲/零抗性不改变现有离散命中结果；不修改既有调用方 | `max(1, round(raw))` 等价断言通过；除 types.ts 追加契约外未触碰任何既有系统文件 |

### 变异验证

| 变异 | 实测 |
|---|---|
| 跨乘区乘算改为加算 | FAIL「跨乘区相乘 218.4」用例 |
| 去掉正伤害保底 1 点（`Math.max` 移除） | FAIL「与既有离散结算一致」用例（0.4 取整为 0 ≠ 1） |
| 真实伤害也应用通用减伤（去掉策略短路） | FAIL「真实伤害绕过减伤」用例 |

### 验证结果

| 项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm test` | **85 项通过**（原 72 + 新增 13），parity 20 项全绿 |
| `npm run build` | 通过（JS 1431.59 kB / gzip 379.80 kB；DamageSystem 无运行时引用，未进入构建产物） |
| `npx prettier@3.9.10 --check`（变更文件） | 通过 |
| 核心模块静态检查 | 无 any、无 Math.random/DOM/Window 引用 |

### 已知边界

- S1 只交付契约与纯计算，游戏内无任何调用方，行为与画面与改动前完全一致；只能通过单测验证，玩法接入在 S2。
- armorK=50 与抗性 75% 上限是试验基准，S3 启用真实数值前须平衡复核。
- `DamageRequest.tags`、快照的 `attack`/`critChance` 字段为 S2+ 预留，S1 计算不消费。

### PR #1 评审修订（2026-10-24）

评审结论 Request Changes（1×P1、3×P2、1×P3），全部于本分支第二轮修复：

| 级别 | 问题 | 修复 |
|---|---|---|
| P1 | hit 统一取整破坏玩家受伤浮点语义：`damagePlayer` 不取整，第二波史莱姆 8×1.05=8.4 会被算成 8 | 结算精度与 kind 解耦：`DamageRequest` 新增**必填** `precision`（`round-min-one` 对齐 hurtEnemy 敌方命中 / `preserve-float` 对齐 damagePlayer 玩家受击）。必填且无默认正是为防 S2 接入时静默选错 |
| P2 | 两个低于 -100% 的乘区相乘互相抵消为正值，绕过终值校验 | `requireZone` 逐乘区校验「有限数字且 ≥ -1」；恰为 -100% 合法（倍率 0 → 结算 0 不保底）。暴击倍率同样校验非负 |
| P2 | `registry["__proto__"]` 等原型链成员为真值，未注册类型可混过检查 | 改用 `Object.hasOwn` 校验自有键（tsconfig lib ES2022 支持），`__proto__`/`toString`/`constructor` 显式拒绝 |
| P2 | dot + `isCritical` 组合未约束，为 S2 留下易误用接口 | 运行时显式拒绝两类非法组合：dot 暴击、dot 使用非 preserve-float 精度 |
| P3 | 设计文档指向其他仓库（`reopen64534042-sudo`）与旧建议路径 | 改指本仓库与实际入库路径；§3.3/§4 草案同步 precision 契约与 dot 组合约束 |

测试由 13 项增至 **16 项**：新增玩家浮点受伤（8×1.05 保留浮点、tough 减伤浮点、小数不保底）、双负乘区抵消（含 -100% 边界）、原型链非法键三组，并把负暴击倍率并入非法输入用例、原型链键并入未注册用例。

新守卫变异验证（4 组均被咬住后恢复）：

| 变异 | 实测 |
|---|---|
| `Object.hasOwn` 回退真值判断 | FAIL「未注册的伤害属性（含原型链成员）」 |
| `requireZone` 置为空操作 | FAIL「单个乘区低于 -100% 即非法」 |
| 去掉 dot 禁暴击守卫 | FAIL「dot 禁止暴击与取整精度」 |
| 忽略 precision 恒按 round-min-one 取整 | FAIL 3 项（含 P1 回归「preserve-float 保留玩家受伤浮点语义」） |

修复后整体验证：`npm run typecheck` 通过；`npm test` **88 项通过**；`npm run build` 通过；Prettier 通过。

## 基础设施 D-06：Combat Foundation S2 全伤害路径接入统一管线（2026-10-24）

**基线更新依据：docs/pixel-rogue-combat-foundation-v1.md S2（设计已确认的 P0）。** S1 交付的 DamageSystem 纯计算器接入全部 11 条现有伤害路径；「默认零增伤/零护甲/零抗性时与原状态完全一致」由 parity 逐字段对照保证（20 项全绿，未删任何既有测试）。

### 交付物与路径映射（§5）

| 路径 | type / form / kind / precision | 调用位置 |
|---|---|---|
| 普通弹（保留发射快照与 0.85 衰减） | physical / ranged / hit / round-min-one | ProjectileSystem |
| 环绕飞刃 | physical / other / hit / round-min-one | AttackSystem |
| 陨星 | fire / other / hit / round-min-one | AttackSystem |
| 近战 | physical / melee / hit / round-min-one | MeleeSystem |
| 雷霆连锁 | lightning / other / hit / round-min-one | CombatSystem.hurtEnemy |
| 荆棘反伤 | physical / other / hit / round-min-one | CombatSystem.damagePlayer |
| 击杀爆炸 | fire / other / hit / round-min-one | CombatSystem.killEnemy |
| 敌人接触 | physical / melee / hit / preserve-float | EnemySystem |
| 敌方弹幕 | physical / ranged / hit / preserve-float | ProjectileSystem |
| 自爆虫引爆 | fire / other / hit / preserve-float | EnemySystem |
| 灼烧 DoT | fire / other / dot / preserve-float | CombatSystem.applyBurnDot（EnemySystem 每帧调用） |

### 编排语义保持（§3.4）

- **暴击判定留在编排层**：掷骰条件（!noCrit 才掷）与顺序（先判定、结算后音效）不变；单测断言掷骰次数（普通 2 次 / noCrit 1 次 / dodge=0 全程 0 次），parity 随机序列一致证实。
- **敌方命中走 round-min-one**，与旧 `Math.max(1, Math.round(dmg × critMul))` 逐位一致（零乘区下 ×1 乘法不影响 IEEE754 结果）。
- **玩家受击走 preserve-float**：浮点扣血、UI 取整仅显示；闪避 → 壁垒 → 护盾顺序与 RNG 短路条件保持；反伤仍只发生在真实扣血后并复用管线。
- **雷霆连锁继承上一击结算值** × (0.7 + chainDmg)，noCrit/noChain 防递归不变。
- **applyBurnDot 为无副作用 DoT 入口**：不取整/不保底/不暴击/不触发吸血飘字连锁；燃烧粒子与死亡判定留在 EnemySystem 原位置。
- 非伤害 HP 路径不在管线内（此即其说明）：自爆虫自毁 hp=0 触发死亡、治疗（药水/再生/吸血回血）、不屈保命 hp=1。
- 适配器为 CombatSystem 内 playerCombatStats / enemyCombatStats 只读快照（玩家带 crit/critMul/tough，敌人全 0）；S2 无任何非零增伤/抗性来源，S3 引入。DamageSystem 纯函数零改动。

### 变异验证（3 组均被咬住后恢复）

| 变异 | 实测 |
|---|---|
| hurtEnemy 改 preserve-float | FAIL 2 项（旧公式一致、连锁继承） |
| damagePlayer 改 round-min-one | FAIL 1 项（玩家浮点） |
| applyBurnDot 扣血取整 | FAIL 1 项（DoT 60Hz 累计） |

### 验证结果

| 项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm test` | **96 项通过**（原 88 + 新增 tests/combat.test.ts 8 项），parity 20 项全绿 |
| `npm run build` | 通过 |
| `npm run test:browser` | **6 项通过**；纯模拟性能 p50=0.2ms / p95=0.4ms（160 敌+120 弹，与 S2 前基线一致，逐次快照分配无回归）；生产自然首波+真实升级选择通过 |
| `npx prettier@3.9.10 --check`（变更文件） | 通过 |

环境备注：浏览器测试前 4173 端口被当日 20:08 遗留的本仓库 vite preview 占用（其他会话残留，PID 55784），已终止该进程后按标准命令验证；需要时可用 `npm run preview` 重启。

### PR #2 评审修订（2026-10-24）

评审结论 3×P2（无 P0/P1），全部于本分支第二轮修复：

| 级别 | 问题 | 修复 |
|---|---|---|
| P2 | 零倍率复活成 1 点：-100% 乘区或合法 0 暴击倍率下结算为 0，却被最低伤害恢复成 1 | 保底条件从 `rawAmount>0` 改为 `settled>0`：结算为 0 的命中保持 0；-100% 乘区（round-min-one）与 0 暴击倍率两个边界用例入库 |
| P2 | `DamageResult` 契约已声明但未产出 | `hurtEnemy`/`damagePlayer`/`applyBurnDot` 全路径产出 §3.5 完整结果：`effectiveHpLoss = min(受击前 HP, 结算值)`（溢出封顶）、`dodged`/`shieldUsed`（none/temporary/normal）/`killed`/`preventedDeath`；被闪避/护盾抵挡的命中未进入数值计算，结算与损失记 0；`damagePlayer` 返回值由 boolean 改为 `DamageResult`（两处调用方改读 `.killed`，已核验无外部调用依赖旧返回值；hurtEnemy 早退返回 undefined） |
| P2 | 敌方远程攻击缺少攻击者上下文 | `EnemyBullet` 新增可选 `stats`（**发射时快照**，发射者可能在命中前死亡/移除，不依赖存活引用）；射手发射时经 `enemyCombatStats(e)` 快照，命中时经 `opts.attackerStats` 进入管线；自爆改为引爆时快照；接触伤害保留 `src`（反伤需要引用且即时结算） |

parity 新增**第四条归一化**（D-02 先例）：弹丸 `stats` 从对照两侧摘出，并断言全部对照场景下快照为零值默认、`attack` 与伤害快照同源——证明该字段在 S2 数值零影响；S3 引入非零来源时须同步更新该断言。

新增测试 4 项（combat 8→12 项，damage 边界并入既有用例），全套 **100 项**。变异验证 3 组均被咬住后恢复：保底条件回退 `rawAmount>0`、`damagePlayer` 忽略 `opts.attackerStats`、`effectiveHpLoss` 不封顶。

| 项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm test` | **100 项通过**（parity 20 项全绿，含新归一化） |
| `npm run build` | 通过 |
| `npm run test:browser` | **6 项通过**；性能本次采样 p50=0.3 / p95=0.5ms（160 敌+120 弹，处于历史波动区间 0.2–0.5 内，无阈值违规） |

### PR #2 三审修订：lethal/killed 语义分离与 CHANGELOG 补录（2026-10-24）

三审结论：原 3×P2 全部通过，新发现 1×P2（killed 在灼烧路径表示「尚未执行的死亡」）+ 2×P3，处理如下：

| 项 | 内容 |
|---|---|
| P2 | `DamageResult` 新增 `lethal`（HP ≤ 0 致死阈值）；`killed` 收紧为「死亡结算已执行」——hurtEnemy/damagePlayer 同步完成故两者同真，applyBurnDot 的死亡结算由 EnemySystem 随后按原顺序执行（粒子/击杀/随机数顺序不变），返回时恒为 false。玩家路径的 lethal 在不屈把 HP 拉回 1 **之前**捕获 |
| P3-1 | `effectiveHpLoss` 口径澄清：按伤害封顶的实际损失量，不是不屈/治疗等保命效果结算后的 HP 净变化（例：5 HP 受 20 伤触发不屈最终 HP=1，字段为 5 而非 4）；types 注释与规范 §3.5/§4 同步 |
| P3-2 | 按 Issue #55 约定补录 **v10** 更新日志（`CHANGELOG.md` + `src/game/data/changelog.ts`，主题「战斗基础：统一伤害管线（S1+S2）」，注明无对外数值变化）；PR 描述同步为最新验证数据 |

新增灼烧致死三态测试（阈值 lethal=true → killed=false/e.dead 不存在 → 调侧 killEnemy 完成 e.dead=true/kills=1）。变异验证：applyBurnDot 的 killed 改回 `e.hp <= 0` 被两个灼烧用例同时咬住。验证：typecheck 通过；`npm test` **101 项通过**（parity 20 项全绿）；build 通过。

### PR #2 四审：分支同步上游 main（2026-10-24）

四审代码 Approved，唯一阻塞为合并冲突（上游 #37 更名批次先行合入 main 并占用 v10 版本号）。按评审方案在功能分支内合并 `origin/main`（`de28b75`），未触碰主分支、无强推：

- 保留上游「急速施法」→「疾速扳机」更名（talents/game.test/parity 基线字符串替换）
- 保留本分支 parity 第四条归一化（弹丸 stats 摘出 + S2 零值断言），与基线字符串替换自动共存
- CHANGELOG 双文件：上游 v10「命名修订与流程批次」保留，本分支条目升为 **v11** 置顶，版本顺序唯一

整合后整体验证：typecheck 通过；`npm test` **101 项通过**（含更名后的 parity 20 项全绿）；build 通过；`npm run test:browser` **6 项通过**，性能采样 p50=0.3 / p95=0.5ms（与既有波动区间一致）。

## 上游交付：S1+S2 与上游 v11 平衡批次的整合（2026-10-24）

向上游 `reopen64534042-sudo/pixel-rogue` 提 PR 前，在交付分支 `feat/combat-foundation-s1-s2`（自 fork main `5fa2973` 切出）内合并 `upstream/main`（`2c504b6`，含 #58 更名与 **#60 天赋平衡大重做**）。#60 刻意按 Combat Foundation 精神新增了 `DamageMath.ts`（自述「S1 DamageSystem 的前身适配层」）与 `combatBalance.ts`（天赋平衡系数），与本分支 S1 的同名 `combatBalance.ts` 构成 add/add 冲突。语义整合决策：

| 冲突/接缝 | 整合方式 |
|---|---|
| combatBalance.ts add/add | 合并为单一 `CombatBalance` 接口：Combat Foundation 减伤基准（armorK/resistanceCap/toughCap）+ #38-#45 全部天赋系数；DamageMath 与 DamageSystem 各取所需 |
| 暴击觉醒（#41） | `playerCombatStats` 的 critMultiplier 改用 `DamageMath.critMultiplier`（含满层 +0.4），觉醒随攻击者快照进入管线，暴击乘法位置不变 |
| 灼热易伤（#42） | 条件天赋增伤折叠进 rawAmount（§3.1：D_raw 已含天赋效果）；该天赋属上游 NOT_IN_V8 排除集，乘法顺序变化不影响 parity |
| 冰冻/灼烧叠层/烈焰蔓延/护盾反震/陨星制导 | 上游编排逻辑原位保留（自动合并落入 S2 结构），反震/蔓延的 hurtEnemy 调用点补齐显式 type/form；反震经管线记账 `dmgBy.shock` |
| CHANGELOG v11 撞号 | 上游 v11「天赋平衡大重做」保留原位，本交付升为 **v12** 并补充整合说明条目 |
| 测试 | 「盾序」用例的敌人移出 80px 反震半径以隔离 #43 干扰；新增护盾反震管线整合用例（`dmgBy.shock` = 22 断言） |

验证：typecheck 通过；`npm test` **102 项全绿**（上游重做断言 + parity 20 项 + 我方计算器/管线 31 项共存）；build 通过；`test:browser` 6 项通过，性能 p50=0.2 / p95=0.4ms 回到基线。

## 基础设施 D-07：Combat Foundation S3-A 属性接线（2026-10-25）

**基线更新依据：docs/pixel-rogue-S3-implementation-brief.md（S3-A 为首个独立 PR）。** 基线为上游 `5d85c46`（PR #63 合并）。仅接线、默认数值中性、无正式平衡变更；S3-B 具体数值与来源待批准后另行实施。

### 交付

- 新增 `core/CombatStats.ts` 实体战斗属性适配层：`getPlayerCombatStats` / `getEnemyCombatStats` 作为快照唯一出入口，CombatSystem 结算与 EnemySystem 发射时快照共用；玩家暴击倍率统一经 `DamageMath.critMultiplier`（含 #41 满层觉醒）。
- `Player` / `Enemy` / `EnemyConfig` 增加可选战斗属性（defense / resistances / [tough 仅 Enemy] / globalDamageBonus / typeDamageBonus / formDamageBonus / skillDamageBonus），命名与 `CombatStatsSnapshot` 一致；**默认不写入** → 实体序列化形状与 v8/parity 逐字段对照一致（先例 Enemy.kx），parity 无需新增归一化即全绿。
- `spawnEnemy` 以条件展开拷贝 `EnemyConfig` 可选属性（存在才产生键）；S3-A 按任务书默认 DEF/RES **不随波次/精英缩放**，成长规则待 S3-B 审议。
- 明确不做（任务书边界）：不把 `p.damage` 转为 globalDamageBonus（天赋强化已含在 raw，禁止双加）；不新增天赋/卡池/难度/平衡值；不动 `TalentSystem.recompute()`（S4）。

### 验收对照（任务书 §5/§7）

| 场景 | 结果 |
|---|---|
| DEF=50、K=50 | 物理 100→50（真实 hurtEnemy，mock 非暴击） |
| RES.fire=0.2 | 火 100→80；物理/雷电不受 fire 抗性影响 |
| DEF=50 + tough=0.2 | 100→40（乘算） |
| true | 无视 DEF/RES/tough，仍走普通命中管线 |
| 增伤维度 | 100×1.2×1.3×1.4=218.4 → round 218；fire/ranged 独立乘区 100×1.25×1.2=150 |
| 玩家受击 | preserve-float：护甲减伤 100→50.0 浮点扣血 |
| 弹丸快照 | 发射后修改敌人增伤并标记死亡/移除，原弹丸仍按发射时快照结算（e.dmg×1.5） |
| DoT | 吃火抗且逐帧浮点（DPS40、火抗 25% → 60 帧共 30），无命中副作用 |
| Config 链路 | EnemyConfig 存在时拷贝、恢复后不产生键（形状不变断言） |
| 中性默认 | 实体无新字段时快照全 0/空；S2 零变化 |

### 变异验证

| 变异 | 实测 |
|---|---|
| `getPlayerCombatStats` 忽略 `p.defense` | FAIL「玩家护甲 preserve-float」用例 |
| `getEnemyCombatStats` 忽略 `resistances` | FAIL「火抗」+「DoT 火抗」两用例 |

### 验证结果

- `npm run typecheck` 通过。
- `npm test` **113 项通过**（原 102 + 新增 `tests/combat-stats.test.ts` 11 项），parity 20 项在无新增归一化的情况下直接通过。
- `npm run build` 通过；`npm run test:browser` **6 项通过**，性能采样 p50=0.3 / p95=0.5ms（历史波动区间内）。
- 格式说明：本仓库 Prettier 检查不含 docs/，历史文档保持原格式，本节不做整文件重排。

### PR #3 评审修订（2026-10-25）

评审结论 1×P2 + 1×P3，本轮修复：

| 级别 | 问题 | 修复 |
|---|---|---|
| P2 | 快照嵌套映射（resistances/三个增伤乘区/skill）与实体共享引用：发射后**原地修改**敌人 `typeDamageBonus.physical` 会渗入已飞行弹丸的发射时快照，破坏 S2 契约 | `getPlayerCombatStats`/`getEnemyCombatStats` 对嵌套映射一律**复制一层**（`{ ...map }`）；新增适配器隔离直测 + 扩展弹丸用例（发射后原地改映射 `0.2→0.8`，命中仍按 0.2 结算 `e.dmg×1.5×1.2`） |
| P3 | 任务书顶部状态仍写「尚未修改仓库代码」 | 更新为「S3-A 已实施；S3-B 数值待批准；S3-C 尚未实施」 |

变异验证：`typeDamageBonus` 深拷贝回退浅引用 → 弹丸快照用例失败（其余含隔离直测全过）。修复后 `npm test` **114 项通过**（11→12 项，+适配器隔离直测）。

S3-B 前待明确（评审提出，不阻塞本 PR）：`hurtEnemy()` 尚未传递 `skillId`（skillDamageBonus 已入快照但无调用方）；玩家弹丸（Bullet）新增增伤属性的读取时机（发射时 vs 命中时）需与敌方弹丸的发射时快照原则对齐设计。

## 平衡变更 D-08：Combat Foundation S3-B 方案甲 + S3-C UI（2026-10-25）

**基线更新依据：docs/pixel-rogue-S3-implementation-brief.md §3-B/§3-C + 用户批准「方案甲」（三选一怪物分布方案，含玩家 DEF/增伤来源与两条接口规则定稿）。** 基线为上游 `9d26087`（#59 贴图管线）合并入含 S3-A 的 fork main。这是需求变更驱动的基线升级，不是为通过测试修改验收目标。

### 怪物克制分布（方案甲）

| 怪物 | 属性 | 数值效果（K=50） |
|---|---|---|
| brute（含波 4 首敌精英坦克） | DEF 30 | 物理弹 11→7（-37.5%）；火焰/雷电/真实全额 |
| shooter（波 6 起） | 雷抗 30% | 连锁跳伤 ×0.7 |
| bomber（波 8 起） | 火抗 40% | 灼烧/陨星/爆炸 ×0.6；本体 HP 最低保持易杀 |
| slime / bat | 全中性 | 前 3 波教学期零影响 |
| 精英 | 不额外加成 | 避免与 ×8 HP 双重叠税 |

### 玩家来源与新卡（40 张天赋）

- **磐石**（🪨 防御 t1 max3）：护甲 +15/级——玩家 DEF 来源；与铁布衫（tough 通用减伤）乘算区分
- **元素亲和**（🔮 技能 t2 max3）：火焰/雷电伤害 +10%/级——typeDamageBonus 首个正式来源；不进 DMG_POOL（试点不扩散伤害保底池）
- **接口定稿**：玩家 Bullet 发射时 `stats` 快照（与 EnemyBullet 对称，`HitOptions.attackerStats` 通道，飞行中不回溯）；skillDamageBonus 推迟至近战链（#7-#10）随 skillId 启用；DoT 维持「施加时定值 + 每帧读快照」

### 实现要点

- **recompute 清键**：`TalentSystem.recompute()` 在 `Object.assign(statBase())` 后**删除六个可选战斗属性键**再重放——增量型天赋 f 才能重放安全（首版绝对值写法在逐 pick 重放下会算错，已改增量 + 变异验证）。此为 S3-B 必需的最小 TalentSystem 触碰，非 S4 重构
- S3-C UI（buildStats）：「全局伤害」文案改「基础攻击」（只改文案不动 p.damage）；魔弹读 `DamageMath.boltDamage`、暴伤读有效值 `critMultiplier(p)`（含觉醒）；新增护甲（K/(K+DEF) 同公式百分比）/火焰/雷电抗性/全局/火/雷/近战/远程增伤行（0 值按既有惯例显示 —）

### parity 基线更新

- 新卡入 `NOT_IN_V8`（v8 注入 req 恒假桩，卡池组成对齐）；严格对照波次 [1,4,5,8]→[1,3]、全天赋 [4,8]→[3]——**波 4 首敌是精英坦克**，带甲后伤害/击杀时序分叉无法摘键归一化（#47/#48 先例）；玩家弹丸 stats 归一化（摘出 + 攻击乘区中性断言，attack≥dmg 容 0.85 衰减）
- 新增 D-08 四项显式断言：怪物三属性公式（含 slime/bat 中性与 true 穿透）、磐石含 recompute 不叠加与玩家受击浮点、元素亲和属性隔离、玩家弹丸快照不回溯

### 变异验证（3 组均被咬住后恢复）

| 变异 | 实测 |
|---|---|
| 移除 brute DEF 30 | FAIL D-08 怪物属性用例 |
| recompute 去掉可选键清除 | FAIL D-08 磐石用例（60≠45） |
| 弹丸命中忽略发射时快照 | FAIL D-08 快照用例 |

### 验证结果

- `npm run typecheck` 通过；`npm test` **115 项通过**（parity 21 项：严格波 1/3 逐字段 + D-01~D-08）；`npm run build` 通过
- `npm run test:browser` **6 项通过**；性能 p50=0.3 / p95=0.5ms（波动区间内）；生产自然首波+真实升级选择通过（含 UI 改动的实机验证）
- game.test 天赋数 38→40（两处计数 + 唯一名计数）

### 回退方法

单点回退：清空 `enemies.ts` 三项新键与两张新卡即回 S3-A 中性；UI 行为无依赖。

### PR #4 评审修订（2026-10-25）

评审 1×P1 + 2×P2 + 2×P3，全部处理；其中高波次 parity 恢复引出一次深度排障，产出三项基线加固与一个未决项。

| 级别 | 问题 | 修复 |
|---|---|---|
| P1 | 焦土燃烧（#45）仍直改 `e.hp`，绕过火抗与「元素亲和」 | 抽出共用 `applyFireDot`（fire/dot/preserve-float，无命中副作用），新增导出 `applyBurnGroundDot(e, dps, dt)`；AttackSystem 调用点替换，持续时长/逐帧/死亡掉落顺序原样保留；组合用例：bomber 火抗 40% → 6 DPS、火增伤 +30% → 13、组合 7.8、中性敌人与旧直算逐位一致 + 真实地带集成 |
| P2 | 弹丸暴击率读命中时、倍率读发射时（两时间点混用） | `hurtEnemy` 掷骰改读 `opts.attackerStats?.critChance ?? this.player.crit`——不新增随机调用、不改顺序；用例：发射时 100%→命中前改 0% 仍暴击（22）、反向不暴击（11） |
| P2 | 高波次确定性回归覆盖下降 | 测试内临时中性化（try/finally 恢复，不改生产配置）恢复波 4/5 基础与波 4/8 全天赋严格对照；波 8 基础场景见下方未决项 |
| P3 | UI 抗性未按 75% 上限裁剪、缺物理增伤行 | 显示值 `min(res, resistanceCap)`；补「⚔️ 物理增伤」行 |
| P3 | recompute 重复注释 | 清理 |

**深度排障与三项基线加固**（波 4/5/8 中性化恢复时发现，均为先于本 PR 的既有隐患）：

1. **v8 卡池多出不屈**：我方自 v11 将不屈 `hidden`，v8 原文无该字段，canOffer 补丁拦不住 → v8 可投放 35 张 vs 我方 34。已给基线补 `hidden = 1`。
2. **卡池顺序不一致**：#55 四张桩在 v8 尾部、我方同名真卡在数组中部；新卡把档位池长度 N→N+1 后随机索引平移踩中错位（tick 879 升级抽卡实测：v8 致命一击 / 我方磨刃）。已按我方数组**整体镜像重排** v8 UPGRADES，并把新卡桩改为无 req、展示字段一致的结构克隆（req 恒假会因池大小 38≠40 改变保底触发时机而分叉随机流）。
3. **精英经验基线未对齐公式**（#17 已批准）：两侧精英宝石 53 vs 25 xp，吸收后等级分叉→抽卡权重不同。已按陨星 ×3 先例把 v8 基线对齐到 `25+(waveN-1)×ELITE_XP_STEP`；`expectEliteXp` 断言与归一化保持不变。

**未决项（波 8 基础场景）**：完成上述三项加固后，波 4/5 基础与波 4/8 全天赋均恢复严格对照通过；波 8 基础场景仍在 tick 879 的升级抽卡处分叉（已逐一核对两侧卡池名称/顺序/可投放/档位/DMG_POOL、tierWeights、等级/经验、rollPicks 逐行代码均一致），随后级联为终局 HP ±8.1。作为独立未决项记录，不在本 PR 强行放行；生产数值行为不受影响（波 8 数值本就按方案甲分叉）。

变异验证：焦土绕过管线、暴击率回退当前值，均被新用例咬住。修复后 `npm test` **121 项通过**（parity 22 项：波 1/3 严格 + 中性化恢复波 4/5 与全天赋 4/8 + D-01~D-08）；browser 6/6。

## D-09 Issue #5：波 8 parity 分叉根因——基线补丁静默失配（2026-10-24）

PR #4 遗留未决项（上方「未决项（波 8 基础场景）」）的专项排查结论，分支 `fix/issue-5-wave8-parity`。

**归属：测试基线缺陷，非生产回归**——生产行为零改动，仅修 `tests/parity.test.ts`。

### 排障方法（三轮对拍，插桩均保持种子流原样）

1. **全量有序轨迹对拍**：单例委托包装两侧 `Math.random`（只记录 (tick, value)，不重置、不新建种子），逐索引 diff。结果：两侧 1800 tick 各消耗恰好 1005 次、**值序列逐位相同**——但同一批值被取走的 **tick 位置不同**，首个逐 tick 计数差在 t=878。
2. **调用点栈对比**（v8 帧用「行号→行首偏移」映射回源码片段）：t=878 我方升级抽卡消耗 9 次、v8 消耗 6 次；多出的 3 次是伤害保底（pickTier + 池内选卡 + 替换位各 1）。
3. **rollPicks 忠实克隆取证**（克隆的随机消费点与原版逐点一致，仅加日志）：avail 全表 34=34 diff 仅一处——`烈焰印记#2（v8） vs 烈焰印记#1（我方）`。

### 根因

`original()` 的烈焰印记重做补丁（Issue #42，t2→1、max3→1）模式串写成空格风格（`n: "烈焰印记"`），而 v8 原文是紧凑风格（`n:'烈焰印记'`）——`String.replace` 无匹配时**静默返回原文**，该补丁自写入起从未生效。级联路径：

- 两侧档位池 t1/t2 组成长期不对称（v8 的 t1 少烈焰印记、t2 多烈焰印记）；
- 种子 908 在 t=878 升级抽卡第 2 抽踩中档内索引交叉点：同一随机值 `floor(0.258×11)=2`（v8 抽中致命一击，含伤害卡 → 保底不触发、消耗 6 次）vs `floor(0.258×12)=3`（我方抽中守护之刃，无伤害卡 → 保底触发、消耗 9 次）；
- 此后整条随机流错位级联，终局 HP ±8.1。

波 1/3/4/5 通过纯属种子未踩中交叉点；全天赋场景烈焰印记已满级不可投放，天然免疫。另：PR #4 排障中「随机消耗计数一致」的结论实际只核对了总次数、未核对 tick 内归位——本缺陷正藏在该盲区。

### 修复（仅 tests/parity.test.ts）

1. 烈焰印记补丁模式串逐字对照 v8 原文（紧凑风格），真正生效；
2. 全部补丁改为 `patches` 数组遍历，**失配即抛错**并指名片段——静默失效从此不可能；
3. 删除 Issue #48「精英宝箱 special 标记」死补丁——upstream-v8 快照（27565b4）没有宝箱代码，该补丁从未命中过任何文本；
4. 波 8 基础场景恢复中性化严格对照（`it.each([4, 5, 8])`）。

### 验证

- `npm test` **122 项通过**（parity 26 项 = 波次模拟 8：波 1/3 严格 + 中性化 4/5/8 + 全天赋 3 严格 + 全天赋中性化 4/8；规则断言 18。上文 D-08 记录的「parity 22 项」为当时计数笔误，实测 25）；
- `npm run typecheck` 通过；生产行为与产物零改动（无 src/ 变更），无需 browser/构建复验；
- 变异验证：把模式串改回空格风格 → 5 个调用 original() 的中性化用例立即失败，报错指名失配片段，守卫按设计工作。

## D-10 S3 上游集成与交付（2026-10-25）

S3-A/B/C 全部合入 fork main（PR #3/#4/#6）后，按「同步上游 → 集成验证 → 审查差异 → 上游 PR」流程向上游交付完整 Combat Foundation S3。

### 集成方式

- 分支 `feat/combat-foundation-s3` 基于 **upstream/main（ebb2a92，含 #73 波末统一执行/置换重做、#49 魔刃回旋反弹、#46 面板排序、#3/#51 精灵重绘）**，merge fork main（f1610e6，S3 全栈）。合并方向：上游新功能全部保留，S3 改动在其上叠加。
- 5 个文件冲突，解法：
  - `CHANGELOG.md` / `changelog.ts`：fork 的 S3 条目 v13/v14 与上游新占的 v13/v14 冲突，**fork 条目重编号 v15（S3-A）/ v16（S3-B/C）置顶**，上游 v14（置换）/v13（反弹）/v12（UI 精修）原样保留。上游自身存在重复 v12（UI 精修 vs S1+S2），非本批引入，未擅自改动。
  - `talents.ts`：两侧均在数组尾部追加新卡——并集保留（魔刃回旋 + 磐石/元素亲和，共 41 张）。
  - `game.test.ts`：天赋计数 41（两处）。
  - `parity.test.ts`：NOT_IN_V8 并集 7 项；上游 #67 的 3 个新基线补丁并入 `patches` 数组（同样受失配即抛错守卫保护）；镜像重排/桩注入/不屈 hidden 逻辑不变（自动合并区已核对：resetGame 注入含 bladeReflect/reflect，魔刃回旋桩随上游就位）。

### 自动合并热点语义复核

- `ProjectileSystem`：上游 #49 反弹块完整保留；反弹命中走 `hurtEnemy` 无 attackerStats → 回退读玩家实时 crit（飞刃反弹由存活玩家发射，与近战/环绕同理），我方弹丸命中通道 `attackerStats: b.stats` 原样。
- `TalentSystem`：上游 #67/#71 宝箱与波末流程完整保留；我方 recompute 清键块原样。
- `GameCore`：上游 drainBoxPicks/dmgBy.reflect 完整；parity 基线 resetGame 注入 `reflect: 0` 使 dmgBy 对照两侧同构。
- `AGENTS.md`：架构描述 1 行更新（core/ 行补 CombatStats 与 S3-A/B 状态）——本节初稿「与上游零差异」为复核 grep 过滤误判（变更行以 `- src` 开头被过滤器吞掉），已纠正。

### 上游 PR 评审修订（跨平台 P1 + 计数 P3）

上游评审发现 1 项 P1：parity 基线 `enterRest()` 补丁模式含 `\r\n`，而 `legacy/upstream-v8.html` 的 git blob 为 LF——模式只在 Windows autocrlf 检出下命中，LF 检出（Linux/CI）失配。该模式沿自上游 #67 原写法，集成时并入 patches 数组后由失配守卫显形。处置：

- **复现**：`git -c core.autocrlf=false` 独立检出（工作区 0 个 CR 行）跑 parity，9 个调用 `original()` 的用例全部失败，守卫报错指名片段；
- **修复**：`readFileSync(...)` 后统一 `replace(/\r\n/g, "\n")` 归一化，`enterRest` 模式与替换串全部改用 `\n`（注释警告不得再写 `\r\n`）——检出环境不再影响行为；
- **双向验证**：主工作区（CRLF 检出）与 LF 独立检出均全量 `npm test` 123/123；
- **P3**：AGENTS.md 天赋计数 34→41（项目定位/data 结构/验收三处，标注含暂隐藏的不屈）。上游重复 v12 维持披露、不扩大本批范围。

### 验证

- `npm test` **123 项通过**（parity 26 项不变：波 1/3 严格 + 中性化 4/5/8 + 全天赋 3 严格 + 全天赋中性化 4/8 + D-01~D-08——上游 #67 波末流程在两侧一致实现，严格对照全绿）
- `npm run typecheck`、`npm run build` 通过；`npm run test:browser` 见交付 PR 描述
- 对照 upstream/main 最终 delta：19 文件 +1364/−177，全部为 S3 基建 + 新卡/克制数值 + 配套测试与文档，无上游功能改动

## D-11 Combat Foundation S4-A：纯属性模型 StatModel（2026-10-25）

依据 `docs/pixel-rogue-S4-implementation-brief.md` §4-S4-A/§6，分支 `feat/combat-foundation-s4a`（基线 cd9c8b6，#76 合并后上游无其他新提交）。

### 交付范围（不接入运行时，零行为变化）

- **新模块 `src/game/core/StatModel.ts`**：`effective = (base + Σflat) × (1 + Σpercent) × Πfinal`。同 percent 区加算（Σ 先求和再乘一次，浮点逐位契约 `0.1+0.1 → ×1.2` 而非 ×1.21）；final 连乘（按修饰符数组顺序、IEEE754 左结合）；`final.value` 是倍率本身（1.1），不是「+10%」。
- **契约冻结**：全部数值有限（NaN/±Infinity 抛 TypeError）；base ≥ 0 缺省视为 0；flat 允许任意有限值（负增益合法、模型不裁剪——夹紧属接入点决策）；percent 每项 > -1、区因子允许为 0；final 每项 > 0；sourceId 非空字符串、同一来源可多条；结果只含出现过的属性（Partial 语义）；纯函数不改写输入。
- **历史卡兼容原则（任务书 §3）**：逐次乘算卡（磨刃/狂怒等 `p.damage *= 1.1^n`）必须映射为 n 条 final，测试钉死 `11×1.1² ≠ 13.2`，禁止折叠成 percent +0.2n。
- **来源追踪**：`modifierSources(sheet, stat)` 按首次出现顺序去重返回 sourceId，供 S4-B shadow 对照。
- **S4-B 桥接设计（仅纯投影，未替换任何 CombatStats.ts 调用）**：`resolveCombatStats(sheet)` 投影 CombatStatsSnapshot 标量子集（attack/defense/critChance/critMultiplier/tough），缺失属性省略键；resistances 与三类增伤映射的接入方式是 S4-B 决策项。

### 未触碰（S4-A 边界）

Player/Enemy、41 张天赋、敌人配置、波次/RNG、DamageSystem、CombatStats.ts、UI——零运行时改动；parity 测试内容原样（26 项全绿）。

### 验证

- 新增 `tests/stat-model.test.ts` **21 项**：任务书必测项全覆盖（180 通式 / ×1.5 加算 / ×1.21 连乘 / 零值 / 合法负 percent 与区因子 0 / NaN·Infinity / 非法 final / 缺省属性 / 输入不变性·冻结输入 / 来源追踪 / 桥接投影）
- `npm test` **144 项通过**（原 123 + 21，parity 26 原样）；`npm run build`（含 typecheck）通过
- 变异验证 2 组均被咬住：percent 区改逐项乘算（3 红，含两个加算契约钉子）、移除 final > 0 校验（1 红）
- 浏览器测试未运行：无场景/UI 改动，符合任务书 §4-S4-A「不因新增计算模块要求浏览器测试」

### S4-B 待决策项（提交审查时列出）

1. shadow 对照首批字段（建议 DEF/抗性/增伤来源）与对照场景集。
2. resistances 与 global/type/form/skillDamageBonus 映射进入白名单的方式（独立 StatId 还是结构化来源组）。
3. 模型负值/上限夹紧的接入点选择（须与现有实际生效点一致，不提前统一）。
4. sidecar（若需）生命周期与清理策略；首选无持久缓存的纯函数派生。

### 上游 PR #77 评审修订（P2 溢出守卫 + P3 负区因子政策）

- **P2**：输入逐项有限不代表聚合结果有限——flat/percent 求和、base+flat、各阶段乘积都可能在全合法输入下溢出为 ±Infinity（NaN 同样被守卫覆盖）。修复：`resolveStats` 在 flat 聚合/flat 阶段/percent 聚合/percent 阶段/final 阶段五处校验结果有限性，溢出抛 **RangeError**（区别于输入非法的 TypeError），不静默返回非有限数。新增 4 组回归：两 flat 求和溢出、base+flat 溢出（评审原始样例 MAX_VALUE+MAX_VALUE）、两 percent 求和溢出、base×final 乘积溢出。变异验证：移除溢出守卫 → 4 用例红；还原 26/26。
- **P3（不改变行为）**：多项合法负 percent 合计可 < -1，产生负区因子。任务书仅明确允许因子为 0。按评审建议本批**不裁剪**，在契约 JSDoc 明示「负区因子当前允许，政策须在 S4-B 正式读取前明确」，并新增钉住现状的回归（-0.6×2 → 负因子，与实现同序表达式逐位相等），防止后续被静默更改。
- 测试 26 项（+5）；`npm test` **149/149**（parity 26 原样）；build/typecheck 通过；架构与运行时边界零改动。

## D-12 Issue #78：图鉴体系 M1–M2——天赋图鉴与跨局收集进度（2026-10-25）

### 交付范围

- `src/game/codex/codexData.ts`：条目模型与 id 规则；条目**由 `UPGRADES` 派生**，不手工罗列
- `src/game/codex/CodexStore.ts`：独立存档 `pixelrogue_codex` v1，读写与损坏保护
- `src/game/codex/CodexSystem.ts`：`syncTalents` / `backfill` / `progress`，只增不减、幂等
- `src/ui/CodexUI.ts` + `src/styles/codex.css`：只读面板（分类筛选、剪影、详情、完成度）
- `index.html`：追加 `#ov-codex` 与开始界面「图鉴」按钮（纯追加，未移动既有节点）
- 接线共 11 行：`GameCore` 旁路字段 + 构造注入 + 局末同步；`WaveSystem.enterRest()` 首行同步

### 架构决策

1. **旁路观测**：图鉴状态不进 `Player`，独立 `core.codex`。`tests/parity.test.ts` 的快照是 19 字段显式白名单且不含 codex，故该对照无需改动，也没有新增排除项。
2. **主键用名字而非下标**：实测在 `UPGRADES` 索引 5 处插入一条新卡，下标键错位 36/41，名字键 41/41 命中。名字键失效是「单条丢失且加 alias 可修」，下标键失效是「全局静默错位且不可反推」。
3. **条目派生**：新增天赋自动进入图鉴，不存在条目漏配；因此不设「条目 ↔ 天赋」对照表，只保留名字唯一性与基线数量断言。
4. **批量同步**：波末（`enterRest` 首行，位于两个早退之前）与局末各同步一次，不侵入 `TalentSystem` / `EnemySystem`。代价是解锁非实时，可接受。
5. **补档**：打开图鉴时只读 `records.up` 回填，`first` 记 0 表示来源为战绩；只补不覆盖。
6. **异常隔离**：`CodexStore.update` 吞掉 `mutate` 异常并记 `lastError`——图鉴运行在主循环调用链上，不允许因自身异常打断 `updateWave`。

### 未触碰

`DamageMath` / `CombatStats` / `StatModel` / `DamageSystem` / `CombatSystem` / `combatBalance` / `talents.ts` 数值 / `enemies.ts` 数值 / `tests/parity.test.ts` / `src/styles/game.css`（改为新增 `codex.css` 并在 `main.ts` 引入）。

### 验证

- `npm run typecheck` 0 错误；`npm test` **169/169**（原 149 + 新增 20，parity 26 原样）
- `tests/codex.test.ts` 20 项：条目派生/隐藏过滤/名字唯一/改名解析、解锁幂等与 max 取大、置换后保留、损坏不覆盖、回调抛错中止、键名固定、补档只补不覆盖、进度分区合计、以及 **GameCore 接线真实性**（局末写入、波末写入、早退路径已同步、重开不清空）
- `npm run build` 通过；Playwright **6/6**（含 production 产物完整流程）
- 浏览器实测四态：空档 `0/40`、注入后 `4/40`、详情文案、分类计数（攻击 2/9 · 增幅 1/7 · 技能 1/15 · 防御 0/9）；隐藏天赋在整个面板出现 **0 次**；仅存战绩时打开图鉴得 `2/40`（补档生效）

### 遗留

- M3（#81）：完备暂停界面。届时需引入 `pauseSub` 子面板概念，P/Esc 先关子面板再退暂停；**重新开始不写战绩**（本文件已登记该语义：战绩 = 阵亡记录）。
- M4（#82）：敌人图鉴。需 `assetRegistry.SpriteEntry` 增加图片来源，并重新确认是否接受 `CombatSystem.killEnemy` 的一行接缝。

## D-13 Issue #81：完备暂停界面——图鉴入口与重新开始确认（2026-10-25）

### 交付范围

- `index.html`：`#ov-pause` 追加进度行、按钮组与版本号（纯追加）
- `GameUI`：`renderPause` / `armRestart` / `disarmRestart` / `dismissOverlay` / `hasOverlay` + 按钮绑定
- `GameScene`：P / Esc 键位路由改为「先关覆盖面板，再切暂停」
- `src/styles/game.css` 末尾追加暂停面板样式（`game.css` 本就是 overlay 与按钮样式的归属处）

### 关键决策

1. **不加 `pauseSub` 状态**：issue 原计划给 `GameCore` 增加暂停子面板字段，实际实现中删除。图鉴是独立 overlay，关闭时下层面板天然还在，只需 UI 层的「覆盖层优先」路由即可，**核心状态机零改动**。
2. **重新开始不写战绩**：复用既有 `startGame()`；`storage.append` 仍只在 `state = "over"` 执行。战绩语义 = 阵亡记录，中途放弃不计。
3. **二次确认原地变文案**而非新弹窗：首次点击只改按钮文案与样式，4 秒后自动复原；每次打开暂停面板也会复原，避免"一进来就是确认态"。
4. **设置按钮保持 `disabled` 且不绑 onclick**：杜绝死按钮（#69 的教训）。

### 实现中发现的两个真实冲突

- **z-index**：`#ov-pause` 为 60（Issue #68 置顶所有 UI），图鉴原设 20 会被完全盖住。已改为 70，并用 `elementFromPoint` 实测中心点最上层确为图鉴。
- **`:hover` 压过 `:disabled`**：`.btn:hover` 设青底黑字且特异性低于 `.btn:disabled` 之外无背景覆盖，disabled 按钮悬停时仍显示为可点态。已在 `.pause-actions` 范围内用 `:disabled:hover` 钉死（虚线框 + 灰字），并保留全局既有行为不动。

### 验证

- `typecheck` 0 错误；`npm test` **169/169**（无新增单测：本层为 DOM 交互，vitest 无 DOM 环境）
- Playwright **6/6**（含 production 完整流程）。注意：`test-results/` 累积 728 个 artifacts 后，Playwright 启动清空会触发本机安全删除守卫，须用 `--output=output/pw-run` 指向新目录绕过，属环境限制而非代码问题
- 浏览器实测：暂停摘要与版本号正确、设置 `disabled` 且 idle/hover 计算样式均为 `rgb(20,26,51)`/虚线、图鉴层级 70>60、Esc 关图鉴后仍在暂停、P 才恢复、重开二次确认生效且 `records` 长度不变（0→0）、重开后面板再次暂停时按钮已复原

### 遗留

- M4（#82）同上；另：全局 `.btn:disabled:hover` 仍是既有缺陷（其他面板的禁用按钮悬停也会变青底），本次只在暂停面板内修正。

## D-14 Issue #82：敌人图鉴——分类、贴图与累计击杀（2026-10-25）

### 交付范围

- `codexData.ts`：`ENEMY_ENTRIES` 显式登记 6 条（5 基础怪 + `brute_elite`），条目新增 `spr` 逻辑贴图名
- `assetRegistry.ts`：`SpriteEntry` 增加 `src?`；新增 `spriteImageSrc(key)`（覆盖 PNG 优先，否则导出发程序化 Canvas，带缓存）
- `CombatSystem.killEnemy`：**新增 4 行**（含注释），写入 `killLog[type]` / `killLog[type_elite]`
- `GameCore`：新增 `killLog` 普通字段（`resetGame` 清空）；局末消费
- `WaveSystem.enterRest`：波末消费（首行，早退之前）
- `CodexSystem`：`syncEnemies` / `killCount`；`progress()` 增加 `enemies` 分区；`isUnlocked` 兼容敌人
- `CodexUI` + `codex.css`：敌人分类 tab、贴图渲染、灰阶剪影、击杀数展示

### 关键决策

1. **击杀接缝做成普通计数，不引入图鉴依赖**：`killEnemy` 只写 `this.killLog`，完全不知道 `CodexSystem` 存在。图鉴以后重构、甚至移除，战斗侧无需改动。
2. **消费成功才清空**：`syncEnemies` 返回 false（存储损坏）时调用方保留 `killLog`，下次重试，避免丢数据。
3. **敌人条目必须显式登记**：精英是 `spawnEnemy(type, true)` 的强化标记而非独立配置，无法像天赋那样从 `UPGRADES` 派生。因此加了一条「`ETYPES` 每个键都必须有条目」的测试作为漏配兜底。
4. **贴图走单一入口**：图鉴只存逻辑贴图名，经 `spriteImageSrc()` 取图。改 manifest 或改程序化像素矩阵，图鉴零改动跟随（本轮已用截图验证贴图正常渲染）。

### 用户要求的三项风险备案

| 风险 | 备案方式 |
|---|---|
| 合并冲突（协作者领地） | 改动压缩到 4 行并置于函数最前；PR 前 rebase；`CombatSystem` 在本轮之外零改动 |
| 技术风险（影响战斗） | `parity` 26 项原样通过；新增「击杀只登记计数、不改敌人 HP/掉落」与「重复击杀不重复计数」两条测试 |
| 误删风险（未来重构） | 函数内注释写明用途、豁免原因、删除后果；`tests/codex.test.ts` 的接缝用例会在删除后变红 |

### 实现中发现并修复的问题

1. **敌人单行时卡片被拉伸到整屏**：Grid 默认 `align-content` 会拉伸行；改为 `align-content: start` 并去掉 `flex: 1`，高度随内容、超出 `max-height` 才滚动。
2. **卡片下方出现内容残影**（两次排查）：
   - 第一次怀疑半透明背景：`#ov-codex` 由 `rgba(...,0.97)` 改纯色 `#0a0b14`，消除下层透出；
   - 真正根因是**我给 `.cx-cell` 加的 `contain: paint`**：布局变化（详情条出现）时留下旧绘制层，移除后彻底消失。
   - 结论：`contain: paint` 在 `overflow-y: auto` + 频繁 `innerHTML` 重渲染的面板里不要用。
3. **脚本化正则替换静默失败**：一次多行 `replace` 未命中但 `tsc` 无感知（函数名改成功、分支没加），已改为编辑器精确替换。教训：类型检查不能替代语义验证，批量替换后必须看结果。

### 验证

- `typecheck` 0 错误；`npm test` **181/181**（原 169 + 12 项敌人测试，**parity 26 项原样**）
- Playwright **6/6**（含 production 全流程）
- 浏览器实测：进度 `天赋 1/40 ｜ 敌人 3/6`；tab 合计 `4/46`；敌人 6 格中 3 解锁、**6 张贴图全部渲染**；未解锁显示 `未击杀`；详情显示「累计击杀 37」；「全部」视图 46 条无残影
- 基线更新留痕：`resolveEntryId("e:slime")` 由「解析为空」改为「解析为条目」，注释标注 Issue #82 依据

### 已知限制

- 未登记的新敌人类型击杀会被跳过（不写孤儿条目）——由条目一致性测试兜底，不静默累积
- `killLog` 为局内累计、消费后清空；若一局中途崩溃，本波未同步的击杀会丢失（与战绩同语义）

## D-15 Issue #85：环绕飞刃导致全屏贴图旋转与主角偏移（2026-10-25）

### 现象

解锁「环绕飞刃」（`player.orbit > 0`）后，场上**其他贴图**开始旋转，**主角偏离视觉中心**约半个贴图尺寸。

### 根因

`src/game/rendering/PixelPainter.ts` 是 Phaser `Image` 的**跨帧对象池**：`begin()` 每帧把 `ii` 归零，
同一批 `Image` 对象被不同绘制调用按顺序复用。

- `spriteRot()`（飞刃专用，`draw.ts:304`）设置 `origin(0.5)` 与 `rotation(angle)`
- `sprite()`（玩家、敌人、子弹、宝石、血包、宝箱等**全部普通贴图**）只重置
  `position` / `alpha` / `depth` / `scale`，**不重置 `origin` 与 `rotation`**

于是飞刃用过的池槽位在后续帧被普通贴图复用时：

- 带着上一帧的 `rotation` 绘制 → 表现为「所有贴图都在转」
- `origin` 仍为中心点，但传入坐标是按左上角算的 → 整体偏移半个贴图宽高 → 「主角偏离中心」

玩家槽位会漂移并撞上飞刃槽位，是因为绘制顺序中玩家之前的宝石 / 血包 / 粒子数量每帧都在变。

### 修复

`sprite()` 中显式 `setOrigin(0).setRotation(0)`，并在代码注释里写明「对象池跨帧复用必须复位」。

### 验证（可量化，通过 e2e 调试接口直接读池状态）

`window.__PIXEL_ROGUE__.scene.painter.images`（`MODE=e2e` 下可用）：

| 状态 | 可见精灵 | 带旋转 | 居中原点 | **非飞刃却被旋转** |
|---|---|---|---|---|
| `orbit=0`（基线） | 2 | 0 | 0 | 0 |
| `orbit=2` 修复前 | 5 | **3** | 3 | **1** |
| `orbit=2` 修复后 | 5 | **2** | 2 | **0** |

修复后带旋转的精灵数**严格等于飞刃数量**，非飞刃残留归零。

### 为什么没有新增回归测试

`PixelPainter` 直接操作 Phaser `GameObject`，vitest 无 Phaser 环境；加 e2e 需改
`playwright.config.ts` 的 `testMatch` 或既有 spec，冲突面大于收益。改为：
① `sprite()` 内写明复位原因与后果；② 本节留下可复现的量化验证方法，便于日后回归。

### 影响范围

纯表现层，零模拟改动：`parity` 26 项原样通过，181 项测试全绿。

## D-16 Issue #87：精英宝箱收益下调——单箱 1 点 + 每波上限 2 点（2026-10-25）

### 背景（用户已批准的平衡变更）

特殊宝箱原为固定 2 点，而精英数量随波次增长（波 4–11 每波 1 只、12–19 每波 2 只、20+ 每波 3 只）。
后期每波最多 6 点来自精英宝箱，加上普通宝箱上限 2 点，合计最多 **8 次「已学天赋 +1 级」**，
而正常升级仅 1–2 次/波，玩家反馈中后期数值膨胀明显。

### 变更

| 项 | 变更前 | 变更后 |
|---|---|---|
| 特殊宝箱单箱价值 | 2 点 | **1 点**（`ELITE_BOX_GAIN`） |
| 每波精英宝箱点数 | 无上限 | **上限 2 点**（`ELITE_BOX_POINT_CAP`） |
| 超出上限部分 | — | 转为 8 点经验 + 1 个血包（沿用 #71 兜底口径） |
| 普通宝箱 | 1 点，每波上限 2 个 | **不变**，与精英上限独立计算 |
| 面板文案 | 「剩余 N 个」 | 「剩余 N 次强化」 |

效果：

| 波次段 | 精英数 | 变更前 | 变更后 |
|---|---|---|---|
| 4–11 | 1 | 2 | 1 |
| 12–19 | 2 | 4 | 2 |
| 20+ | 3 | 6 | **2**（第 3 只精英的宝箱转经验 + 血包） |

### 实现

- `constants.ts`：新增 `ELITE_BOX_GAIN = 1`、`ELITE_BOX_POINT_CAP = 2`
- `GameCore`：新增 `eliteBoxPointsThisWave`，`resetGame` 与 `startNextWave` 均清零
- `ProgressionSystem`：拾取分支拆成普通 / 精英两条；精英按
  `room = ELITE_BOX_POINT_CAP - eliteBoxPointsThisWave`、`gain = min(ELITE_BOX_GAIN, room)` 计点
- `GameUI`：开箱面板标题改「剩余 N 次强化」；拾取浮动文字改为按实际收益显示

### 验收基线更新（显式断言新公式，不删除对照）

`tests/parity.test.ts` 的 **D-04** 原断言 `boxPicks === before + 2` 随平衡变更失效，
改为 `before + ELITE_BOX_GAIN`，保留「特殊宝箱标记」等其余断言，并在测试内注释
「基线更新依据：Issue #87（用户已批准的平衡变更）」。

**其余 25 项 parity 对照（与 v8 逐字段相等）完全未动。**

### 新增测试（`tests/chest.test.ts`，5 项）

单精英 1 点 / 双精英达上限 / 第三箱转经验 + 血包 / 普通宝箱不受精英上限影响 / 换波重置上限。

### 验证

- `typecheck` 0 错误；`npm test` **186/186**（原 181 + 5）
- 普通宝箱的掉落名额与价值行为未变（既有 9 项宝箱测试原样通过）

## D-17 Combat Foundation S4-B：只读属性 shadow 基建（2026-10-25）

依据 `docs/pixel-rogue-S4-implementation-brief.md` §4-S4-B 与 PR #77 评审定基线，分支 `feat/combat-foundation-s4b`（基线 232d3e7，含上游 #83–#88 图鉴/渲染/宝箱批次——四个战斗文件零改动，shadow 范围权威实现未受影响）。

### 交付范围（旧快照仍为唯一权威，零运行时改动）

- **新模块 `core/StatSheets.ts`**：shadow 构建器 + 逐 key 映射解析，不被任何结算路径引用；纯函数、无持久缓存、无 sidecar（评审定基线：首选按需纯函数）。
- **双输入来源对照**（防「同值包装两次」假对照）：
  - 来源 A：实体当前值打包（Player/Enemy 字段 → 属性表 → 空修饰符恒等穿过解析管线），证明接口兼容；
  - 来源 B：玩家从 picks 序列按**来源表**翻译修饰符、敌人从 EnemyConfig 复刻 spawnEnemy 条件展开规则——与 talent.f、实体字段、spawner 无引用关系，权威实现漂移由对照测试直接暴露。
- **类型化映射保持类型化**（评审定基线）：StatModel 加性扩展通用映射族 `KEYED_STAT_FAMILIES = ["typeDamageBonus", "resistance"]`，类型/形态名永远只作 key；逐 key 构造以族为槽位的子属性表走 resolveStats，适配层装配回 `Partial<Record<键, 数值>>`——不把火/雷/冰等组合硬编码成 StatId。
- **shadow 首批字段**（评审定基线）：defense、tough、critChance、critMultiplier（含觉醒）、typeDamageBonus（火/雷）、敌人 defense/resistances；attack/maxHp 未迁移。

### shadow 立刻抓到的语义缺口：flat 区浮点分组（S4-A 契约有据修订）

对照铁布衫×4 / 致命一击×7、8 时发现：S4-A 初版 flat 区为「Σ 先求和再加」，而权威 recompute 重放是 **base 起始逐次累加**——两者浮点分组不同，非可精确表示的十进制值相差 1 ulp（0.05+0.1×8：Σ分组 0.85 vs 顺序累加 0.8499999999999999）。任务书要求 S4-C「迁移输出与旧值逐位比对」，故在本批把 resolveStats 的 flat 区改为 **base 起始、按修饰符顺序逐次累加**（溢出守卫随逐次加法下放，语义更precise），stat-model 测试新增顺序钉子（`0.8499999999999999`，并断言 ≠ Σ分组值）。percent 区无既有来源，维持 Σ 先求和再乘一次的冻结语义，首个 percent 来源迁移（S4-C）时同样逐位核对。

### 覆盖与验证

- 新增 `tests/shadow-stats.test.ts` **13 项**：零来源/磐石×3/铁布衫×4/致命一击×8 觉醒（2→2.4）/×7 未觉醒（条件来源独立判定）/元素亲和×3（0.30000000000000004 浮点尾逐位）/混合顺序五字段同时一致/来源 A 恒等+无别名/纯函数不改写输入/敌怪三属性配置与实体双来源/精英不缩放甲抗/中性怪空映射
- `npm test` **200 项通过**（上游基线 + stat-model 27 + shadow 13；parity 26 原样）；`npm run build`（含 typecheck）通过
- 变异验证 3 组均被咬住：来源表磐石 15→14（2 红，漂移检测生效）、元素亲和 flat→percent 误归类（2 红）、觉醒阈值 ≥→>（1 红）
- 浏览器测试未运行：无场景/UI 改动（与 S4-A 同理）

### 负区因子政策提案（S4-B 只出案，S4-C 接入前定稿报批）

按 PR #77 评审倾向起草：**StatModel 保留数学负值输出（现状已钉）**；权威战斗接入时（S4-C）——
1. 减伤向属性（defense/tough/resistances）解析出负值时，适配层**显式拒绝（RangeError，快速失败）**，不静默裁剪：负值只可能来自错误来源，沉默处理会把配置错误变成隐形强度变化；
2. 增伤向映射（typeDamageBonus 等）的负值语义（未来「易伤」类来源）当前不存在，首个负来源落地时单独报批；
3. 旧快照接口不变，拒绝规则只作用于新解析路径。
待用户/上游批准后才在 S4-C 实现。

### S4-C 就绪备注

来源表（磐石/铁布衫/致命一击/元素亲和）已是 S4-C「天赋贡献 → 修饰符」的雏形；迁移时将其从 shadow 专用转为天赋声明的权威形态，并按任务书 §4-S4-C 分组迁移（纯 flat 来源先行）、逐组全链路权威来源唯一。

### 上游 PR #89 评审修订（P2×2 + P3，2026-10-25）

1. **P2 来源表补「会心深渊」**：来源 B 新增 critMultiplier flat +0.5/级（max 4，值逐字对照 talents.ts，不引用 talent.f）；新增单级（2.5）/满级（4.0）/与致命一击×8 觉醒组合（3.4，两种 pick 顺序）的权威 critMultiplier 逐位对照。0.5 可精确表示，与任何乘区分组无浮点歧义。
2. **P2 敌怪对照升级为权威快照比较**：brute/shooter/bomber（普通+精英）与 slime/bat（中性）全部增加 `getEnemyCombatStats(e)` 比较维度；适配器字段漂移变异（defense 兜底 0→1）实测 3 用例红，shadow 对适配器回归有咬合力。
3. **P3 resolveKeyedMap 危险原型键显式拒绝**：普通对象上 `out.__proto__ = v` 会触发原型 setter——键被静默丢弃且下游 `{ ...map }` 展开会再次丢失，故对 `"__proto__"` 键抛 TypeError（拒绝优于安全容器：游戏数据无合法 __proto__ 键）；`"constructor"` 等非魔键作为自有数据属性正常工作（边界用例固定）。base（JSON 解析自有键）与修饰符 key 两个入口都被覆盖。
4. S4-A 语义修订（flat base 起始顺序累加）、percent 加算、final 连乘、平衡/RNG/Player/Enemy 全部未动。

## D-18 工程配置：GitHub Pages 自动部署（2026-10-25）

### 动机

此前只能本地 `npm run dev` 试玩；而 `dist/` 是构建产物、被 `.gitignore` 忽略，`git pull` 不会更新它，
曾导致长时间在玩旧版本（`dist` 停留在 02:40，`main` 已到 13:36）。协作方也面临同一问题。

### 交付

- `.github/workflows/deploy.yml`：push `main` 或手动触发 → `npm ci` → `npm run build`
  （内含 `tsc --noEmit`）→ `upload-pages-artifact` → `deploy-pages`
- 权限：`pages: write` + `id-token: write`；并发组 `pages` 防止多次部署互相覆盖
- `README.md`：第 10 节改为「发布到静态托管」，新增方式 C，并写明两个易踩的坑
  （`dist` 不随 `git pull` 更新、`dist/index.html` 双击会因 ES module 的 CORS 限制而无法运行）

### 路径适配（无需改代码）

`vite.config.ts` 已是 `base: "./"`。实测构建产物：
CSS 中字体被重写为 `url(../assets/fonts/press-start-2p.ttf)`，HTML 引用为 `./assets/...`，
在 `/pixel-rogue/` 子路径下均能正确解析，不存在 404 风险。

### 启用步骤与验证

1. 仓库 Settings → Pages → Source 选择 **GitHub Actions**（或 `POST /repos/{owner}/{repo}/pages`，`build_type=workflow`）
2. 合并后 workflow 自动运行；完成后打开 `https://reopen64534042-sudo.github.io/pixel-rogue/`，
   确认开始界面版本号与 `main` 一致
3. 此后每次合并到 `main` 自动更新，无需手动操作

### 注意

部署配置不改变游戏内容，因此**不占用 changelog 版本号**；本文件记录即可。

## D-19 Combat Foundation S4-C 第一批：C0 属性来源审计 + C1 纯 flat 权威迁移（2026-10-25）

依据 `docs/pixel-rogue-S4-implementation-brief.md` §4-S4-C 与任务书「第一批 C0+C1」，分支 `feat/combat-foundation-s4c`（基线 f35bfd1，PR #89 合并后上游无冲突性新提交）。**只完成 C0+C1，停在校审节点；C2/C3/C4 未开始。**

### C0：41 张天赋属性影响清单（分类矩阵）

全部 41 张天赋逐一审计后的六类划分（`recompute()` 现状 = Object.assign(statBase) → 清六个 S3 可选键 → 按 picks 顺序重放 talent.f → hp 夹紧；当前唯一调用点 SwapSystem.melt）：

- **A 纯 flat 属性贡献、无获得时效果**——本批迁移 5 张：磐石（defense +15/级）、铁布衫（tough +0.1/级）、致命一击（crit +0.1/级 + 条件觉醒来源：upCounts≥8 读时有效暴伤 +0.4）、会心深渊（critMul +0.5/级）、元素亲和（typeDamageBonus 火/雷各 +0.1/级）。同类未迁移：修复微光（regen +0.6）、雷霆连锁（chain 计数 + chainDmg +0.15）、屠戮之欲（explode 计数 + explodeDmg +0.5）、吸血獠牙（lifesteal +0.008）、荆棘护甲（thorns +6）、闪避本能（dodge +0.08）、灼热易伤（scorchVuln +0.1）。
- **B 逐次乘算（final 语义，暂缓）**：磨刃 damage×1.1、狂怒 ×1.2、毁灭本能 ×1.3、疾速扳机 fireRate×1.18、疾风之靴 speed×1.1、磁力护符 magnet×1.4、广域法印 area×1.2、强化弹丸 boltDmgMul×1.25（技能特化倍率，非伤害乘区）。重放顺序=picks 顺序，与逐次学习运算序列一致。
- **C flat 属性 + 获得时即时效果（暂缓）**：生命之泉（maxhp+20 且回满）、巨人血脉（maxhp+30 且 hp+30）、能量护盾（shieldMax+1 且 shield+1）。
- **D 运行状态/层数/计时（暂缓）**：击杀狂热（hasteLv 上限成长 + 首次获取 haste=1/hasteT=3）、战意沸腾（rageLv，rageT 受伤触发）、壁垒（barrierLv → 每波开始 tempShield）、疾影步（dashLv/dashMax + dashT/dashCharges/dashRe）、不屈（nd + ndUsed 每波重置）。
- **E 机制解锁/条件/计数（不涉属性模型）**：分裂射击、穿透之矢、守护之刃、弹射魔符、烈焰印记、冰霜之力、雷霆连锁、星辰坠落、幸运之星、二段冲刺（req 疾影步）、烈焰蔓延（req）、天眼制导、焦土燃烧、魔刃回旋、不屈（hidden）。
- **F 非天赋持久来源**：满血血包 maxhp+1（ProgressionSystem，每波 potionGrow≤10 上限）——属性重算必须为其提供持久来源（现状缺失，见 R-1）。

**关键调用语义确认**：`learnTalent` 先 f 后写 upCounts/picks；`melt` 删材料 → recompute → output.f → 记录输出卡（输出卡即时效果正常生效，不被 hp 夹紧中和）；`recompute` 的 hp 夹紧 min(hpBefore, maxhp) 恰好中和了重放型治疗（生命之泉/巨人血脉重放补血不生效）。

### 新旧模型差异矩阵（recompute 现状缺陷，复现测试已定界、未修复）

| # | 现状行为 | 新模型预期 | 复现 |
|---|---|---|---|
| R-1 | **缺陷**：满血血包 maxhp 成长无来源，recompute 后丢失（statBase 重置） | 血包成长作为持久来源参与解析 | s4c-recompute-audit R-1 |
| R-2 | **缺陷**：能量护盾重放 shield++ → 已耗盾层恢复满值 | 当前护盾属 RuntimeState，不重放 | s4c-recompute-audit R-2 |
| R-3 | **缺陷**：击杀狂热重放 haste=1/hasteT=3 → 休整期 buff 重新触发 | 获得时效果不重放 | s4c-recompute-audit R-3 |
| R-4 | **缺陷**：dashT/dashCharges/dashRe/meteorT/tempShield/ndUsed/orbA/hurtCd 等被 statBase 覆盖重置 | RuntimeState 与属性分离（S4-D 范围） | s4c-recompute-audit R-4 |
| R-5 | **保护语义**（非缺陷）：hp 夹紧中和重放治疗，recompute 不改当前 HP（除上限夹紧） | 保持 | s4c-recompute-audit R-5 |

### C1：单一权威来源接入方式（权威来源切换图）

- **切换图**：`picks 序列 → talentStatModifiers()（core/TalentStatSources.ts 来源表，值逐字声明、不引用 talent.f）→ StatModel.resolveStats → applyTalentStatProjection() → Player 兼容字段（defense/tough/crit/critMul/typeDamageBonus）`。接入点三处：`learnTalent` 记录后、`recompute` 重放后（hp 夹紧前）、`melt` 输出卡应用（改经 learnTalent）。**Talent.f 对五张卡改空操作——旧 f 累加与新 Modifier 不并行，无双算。**
- **melt 执行次序不变证明**：输出卡应用由原三行（f → upCounts++ → picks.push）改为 `this.learnTalent(output)`——f 先执行、记录顺序不变、零随机消耗；max 前置条件由 `availTalents→canOffer` 在抽池时保证，抽池与学习之间无状态变更，校验必然通过。材料删除 → recompute → 输出卡学习 → 收尾的次序与 RNG 消耗数逐位不变（RNG 变异验证：melt 恰好 1 次 Math.random）。
- **五张 f 空操作无损证明**：审计确认五张卡均无获得时即时效果（A 类定义）；学习路径的属性生效改由投影承接，时序上仍发生在 learnTalent 返回前（pv/cur/UI 读数时点不变）。
- **浮点语义**：flat 区 base 起始、按修饰符顺序（=picks 顺序）逐次累加，与旧重放的 IEEE-754 运算序列逐位一致；逐位钉子：tough×4=0.4、crit×8=0.8499999999999999（≠ Σ 分组 0.8500000000000001）、tdb×3=0.30000000000000004。
- **觉醒**：保持 `DamageMath.critMultiplier()` 读时按 upCounts 现值判定，+0.4 不烘焙进 p.critMul 字段——置换移除层级后自动失效（测试覆盖 7/8 边界与两种组合顺序）。
- **可选键存在性**：defense 键仅在磐石来源存在时写入、无来源删键；typeDamageBonus 为键级所有权（第一轮评审 P2 修订，见下）——与旧 f 的序列化形状一致（parity 逐字段对照原样通过）。
- **负区因子**：政策未批准，本表全部来源为正 flat，未实施任何新的拒绝/裁剪（StatModel 保持 S4-B 语义，遵守暂缓项）。

### 测试与验证

- `npm test` **229 项通过**（上游基线 206 + C1 聚焦 18 + C0 审计 5）；parity 26 项原样通过（「every talent effect」裸 f 对照对铁布衫/会心深渊改经真实学习路径 learnTalent 并归一化记录字段——基线更新依据已留痕于 S4C_AUTHORITY_MIGRATED；全天赋模拟场景继续包含两张卡，未缩减对照范围）；`npm run typecheck`、`npm run build` 通过。
- 变异验证 6 组全部被咬住：① 来源表磐石 15→14（7 红，基线钉子+shadow 对照）② learnTalent 移除投影（31 红，含 parity 裸 f 对照）③ recompute 移除投影（4 红，含 D-08）④ melt 退回手动应用无投影（4 红）⑤ StatModel flat 区改回 Σ 分组（2 红，0.8499999999999999 顺序钉子）⑥ 觉醒阈值 ≥→>（6 红）。
- S4-B shadow 双源对照保持独立：playerShadowFromPicks（来源 B 独立重述）与 playerShadowFromEntity（来源 A 实体恒等）仍不被运行时引用，与投影字段逐位互证（resolveKeyedMap/键控修饰符类型自 C1 起被权威路径复用，模块说明已同步）。
- 浏览器测试未运行：无场景/UI/显示改动；伤害行为由「火雷单次乘区」「弹丸发射时快照不回溯」与 parity 逐位钉子覆盖。

### 已知风险与后续批次边界

- R-1～R-4 为既有缺陷 pin，纠正需独立授权（RuntimeState 分离属 S4-D/后续批次范围）。
- tdb 键级所有权兼容边界（第一轮评审 P2 定界，见下「评审修订」）：fire/lightning 为投影所有权键，外部写入者须避开；recompute/melt 路径沿用历史行为，外部键在该路径不保留。
- 铁布衫 0.6 上限、暴击无上限等夹紧仍在消费点（DamageSystem/UI），模型不裁剪，与 S4-B 定基线一致。

### 第一轮评审修订（P2 + P3×2，2026-10-25，未提交状态下修复）

1. **P2 typeDamageBonus 键级来源所有权**：首版投影把映射整体替换/删除，学习无关天赋会清空非迁移增伤键（如手工预置的 physical）——旧测试还把这个清空误钉为预期。修订：投影只拥有 `ELEMENT_TDB_KEYS = [fire, lightning]`（即来源表声明的全部映射键，与 talentStatModifiers 共用单一声明）——有来源时以解析结果**绝对覆写**（每次从 picks 全量解析，不与旧值相加，无重复叠加），无来源时删这两键（映射因此为空才连映射删除）；其余键属未知外部来源，学习任何天赋都保持不动。**兼容边界（明示不猜测）**：外部来源若也写 fire/lightning，与元素亲和贡献无法区分，投影覆写为权威值（当前无此类运行时写入者）；recompute/melt 沿用历史行为——recompute 先整体删键再重放（S3-B 语义），外部键在该路径不保留。测试：新增 4 项边界用例 + 快照用例断言修正（physical 保留且弹丸不回溯）；针对性变异（重新引入整映射替换）4 用例红确认咬合。
2. **P3 Mock 卫生**：`tests/s4c-talent-stat-sources.test.ts` 新增 `afterEach(vi.restoreAllMocks)`（vitest 配置无自动 restore）；单文件单独/重复运行与全量运行均通过，无跨测试污染。
3. **P3 真实升级面板路径**：新增经 `openLevelPanel`（恒定随机 0.92 确定性产出 [磐石, 疾影步, 狂怒]）+ `chooseSlot` 的完整升级路径测试——获得磐石、defense 立即投影为 15、upCounts/picks/pendingLevels/bpMode/slots 全部正确、学习步骤零额外 RNG（抽卡 RNG 只发生在 openLevelPanel）。
4. 本轮验证：`npm test` **234/234**（229 + 5 新增；parity 26 原样）；typecheck/build 通过；浏览器冒烟 `npm run test:browser` **6/6**（真实输入升级选择、熔炉/置换、生产构建首波自然通关）。单一权威来源不变：五张 Talent.f 仍为空操作，StatModel flat/percent/final 语义未动。

## D-20 Combat Foundation S4-C 第二批（C2-A）：全局基础伤害乘法天赋权威迁移（2026-10-25）

依据任务书「S4-C 第二批第一阶段」，分支 `feat/combat-foundation-s4c-c2a`（基线 a333d7f = 上游 PR #91 合并提交）。**只迁移三张伤害卡（磨刃/狂怒/毁灭本能），完成 C2-A 即停止；C2-B（强化弹丸/攻速/移速/拾取/技能范围）、C3/C4、S4-D 未开始。**

### 实施范围与权威来源切换

- **切换图（复用 C1 管线）**：`picks 序列 → talentStatModifiers() 新增三 case（attack final 1.1/1.2/1.3）→ StatModel.resolveStats final 区 → applyTalentStatProjection() → 既有 p.damage 字段`。接入点不变（learnTalent 记录后 / recompute 重放后 / melt 经 learnTalent）；三张卡 `Talent.f` 改空操作，旧乘算与新 Modifier 不并行。
- **来源所有权审计（任务书 §二.1/§二.7）**：全仓 grep `player.damage` 写入点——运行期唯一写入者为三张卡的旧 `f`（本批取消）+ 本投影；基础值 `damage: 11` 唯一来自 `statBase()`（数据层初始值，recompute 经 Object.assign 重置）。**三卡之外无合法攻击力写入者**，投影以 picks 结果覆写不存在覆盖冲突；若未来出现外部写入者，须先在来源表登记为独立来源（模块头注已声明该边界）。
- **语义选择**：使用既有 `attack` StatId 与 `final` 乘区——多级 = ×1.1² 的逐次连乘（IEEE-754 左结合、按修饰符数组顺序=picks 顺序），**不得折叠成 percent**（磨刃×2 = 13.310000000000002 ≠ percent 折叠 13.2 ≠ 预乘 1.21 的 13.309999999999999）。StatModel 公式与固定白名单未修改；未引入第二套 attack 累加缓存或新 Player 可枚举字段（投影写回既有 `p.damage`）。
- **单一乘区纪律**：`p.damage` 经 CombatStats.attack 随 rawAmount 进 DamageSystem 管线（S1 冻结），globalDamageBonus 等乘区不重复乘 attack；本批未改动任何技能伤害公式（boltDamage/meteorDamage/burnStackDps/burnGroundDps/shieldShockDamage 及近战/飞刃/反弹/弹丸入口全部零改动）。

### 新旧计算对照（逐位，Object.is/toBe 级）

| 场景 | 旧实现（f 重放） | 新实现（final 连乘） |
|---|---|---|
| 磨刃×1 | 12.100000000000001 | 12.100000000000001 |
| 磨刃×2 | 13.310000000000002 | 13.310000000000002 |
| 磨刃×99（满级） | 137806.12339822375 | 137806.12339822375 |
| 狂怒×1 / ×5 | 13.2 / 27.37151999999999 | 13.2 / 27.37151999999999 |
| 毁灭本能×1 / ×3 | 14.3 / 24.167 | 14.3 / 24.167 |
| 交错 磨刃→狂怒→磨刃→毁灭本能 | 20.763600000000004 | 20.763600000000004 |
| 交错 毁灭本能→磨刃→狂怒→磨刃 | 20.763600000000004 | 20.763600000000004 |
| **顺序敏感** 磨刃→狂怒 | 14.520000000000001 | 14.520000000000001 |
| **顺序敏感** 狂怒→磨刃 | 14.52 | 14.52 |
| **顺序敏感** 磨刃→毁灭×2 | 20.449000000000005 | 20.449000000000005 |
| **顺序敏感** 毁灭×2→磨刃 | 20.449 | 20.449 |

测试基线为 `legacyDamage()`（迁移前 f 语义的独立重述：statBase().damage 起始、picks 顺序逐次 `*=`），全部场景与投影结果 `toBe` 逐位一致；浮点由 IEEE-754 非结合性证明「同层数不同顺序」的顺序敏感对（磨刃+狂怒、磨刃+毁灭×2）确实不同——顺序被这两个用例咬住。

### 测试与验证

- 新增 `tests/s4c-damage-talent-sources.test.ts` 30 项：单级/满级/多级重复乘算钉子（含满级 99 连乘）、交错学习、顺序敏感对、无关天赋不重复增强、recompute×3 幂等、置换五场景（移除全部/保留部分/获得狂怒/获得毁灭本能/交错移除）、pv/cur 显示口径逐字钉子、全伤害链路（boltDamage 单次乘区、meteorDamage 加法顺序、burn/shock 公式、真实弹丸/陨星/灼烧/飞刃/近战路径）、发射时快照不回溯 + 陨星命中时取值、RuntimeState 与 RNG 纪律（学习零随机消耗）、f 空操作结构钉子。
- parity「every talent effect」裸 f 对照对三卡改经真实学习路径（`S4C_AUTHORITY_MIGRATED` 追加磨刃/狂怒/毁灭本能，基线更新依据已留痕）；全天赋模拟场景继续包含三卡，**parity 26 项原样通过，未缩减对照范围**。
- `npm test` **264/264**（C1 交付基线 234 + 本批 30）；S4-C C1（23）与 S4-B shadow（19）测试原样通过；`npm run typecheck`、`npm run build` 通过。
- `npm run test:browser` **7/7**：原有 6 项 + 新增宝箱强化面板测试（真实 DOM 卡片点击强化磨刃两次 → damage = 14.641000000000004 逐位钉子）。覆盖任务书要求的真实升级、宝箱强化、置换与首波战斗（生产构建自然通关）。

### 变异验证（4 组，全部被咬住后还原）

1. **倍率遗漏**（注释磨刃 final 修饰符）：20 红——聚焦基线钉子 + parity 双暴露。
2a. **旧 f 恢复写入**（talents.ts 恢复 `p.damage *= 1.1` 与投影并行）：**初版 0 红**——投影为绝对覆写语义，learnTalent 内 f 的乘算总在投影前被覆写，行为上不可区分。修订：新增「三卡 f 空操作结构钉子」（直接调用 f 后 Player 全字段 JSON 不变）使该变异可被咬住（1 红）。「f 不写入」本身是单一权威来源交付契约的一部分，不能因投影覆写而放弃。
2b. **投影重复应用**（覆写改累乘 `p.damage *= resolved.attack`）：32 红（含 parity）。
3. **final 顺序错误**（修饰符数组反转）：2 红——恰好是两个顺序敏感对用例（14.520000000000001 vs 14.52、20.449000000000005 vs 20.449），其余浮点钉子对顺序不敏感（multiset 特性，符合预期）。

### 遗留问题与新发现

- **新发现预置缺陷（本批不修复，待独立授权）**：宝箱强化面板提示「键盘 1 / 2 / 3 快捷选取」（GameUI.ts box 分支 hint），但 GameScene 键盘快捷键只对 `bpMode === "level"` 响应——宝箱模式下按 1/2/3 无效，仅卡片点击可用。与 R-1～R-4（recompute 审计）无关，为 C2-A 浏览器验证中发现的 UI 缺陷。
- R-1～R-4（满血血包 maxhp 丢失/能量护盾重放/击杀狂热重放/RuntimeState 重置）维持 C0 审计 pin，纠正需独立授权。
- 铁布衫 0.6 上限等夹紧仍在消费点，模型不裁剪（S4-B 定基线不变）。
- 强化弹丸（boltDmgMul）、疾速扳机（fireRate）、疾风之靴（speed）、磁力护符（magnet）、广域法印（area）留待 C2-B；StatModel final 区已验证可承载逐次乘算语义。

## D-21 Combat Foundation S4-C 第二批（C2-B）：五张乘法属性天赋权威迁移（2026-10-25）

依据任务书「S4-C 第二批第二阶段」，分支 `feat/combat-foundation-s4c-c2b`（基线 43a5690 = 上游 PR #92 合并提交）。**只迁移五张乘法属性卡（强化弹丸/疾速扳机/疾风之靴/磁力护符/广域法印），完成 C2-B 即停止；C3/C4、S4-D 未开始。本批完成后经独立代码复审通过（Approved，P3×2 非阻塞已修），按 PR 流程交付上游。**

### 实施范围与权威来源切换

- **StatModel 扩展**：固定白名单按需追加 `boltDmgMul/magnet/area`（`fireRate/moveSpeed` 已有，S4-A 冻结的解析契约与验证语义未动）。五卡来源贡献（final 逐次连乘）：强化弹丸 boltDmgMul×1.25、疾速扳机 fireRate×1.18、疾风之靴 moveSpeed×1.1（Player 字段 `speed` ↔ StatId `moveSpeed` 仅历史命名差）、磁力护符 magnet×1.4、广域法印 area×1.2；复用 C1/C2-A 管线（`talentStatModifiers → resolveStats → applyTalentStatProjection → 既有 Player 字段`），五张 `Talent.f` 改空操作，无双算。
- **来源所有权审计（任务书 §二）**：五字段运行期写入者**只有** `statBase()` 基础值（recompute 经 Object.assign 重置）+ 对应单卡旧 f（本批取消）+ 本投影；逐字段 grep 确认无其他合法写入者。**五字段各自只有一张天赋来源**（与 attack 三卡不同），投影覆写不存在覆盖冲突；`Enemy.speed` 为敌人实体属性，与 Player.speed 无关、不入模型。
- **动态攻速不进模型**：击杀狂热 `haste` 与战意沸腾 `rageT` 的攻速加成保持原消费点（AttackSystem 开火公式 `1/(fireRate×(1+haste×0.1+(rageT>0?0.2×rageLv:0)))`）实时乘算，不烘焙进 `p.fireRate`（变异 ⑥ 验证）。
- **消费点读写时机逐一确认、未统一**：弹丸 `size = 2×area` 与陨星 `R = 34×area` **生成时固化**（在途对象不回溯）；环绕飞刃位置 `26×area`/命中半径 `e.r+3+3×area` 与爆炸半径 `(26+explode×6)×area` **实时读取**；魔刃回旋反弹检测固定 26 px（不受 area，旧有行为保持）；血瓶吸附 `pullR = magnet×0.4` 与经验球吸附 `s = 160+(magnet-d)×4` 实时读取。冲刺固定 280 px/s 不读 speed；暂停/固定步长语义不变。

### 新旧计算对照（逐位，Object.is/toBe 级）

基准为 `legacyMultiplicative()`（迁移前五卡 f 语义的独立重述：statBase 对应字段起始、picks 顺序逐次 `*=`，不引用来源表/f）。全部场景与投影结果逐位一致：

| 场景 | 旧实现（f 重放）= 新实现（final 连乘） |
|---|---|
| 强化弹丸 ×1 / ×2 / 满级×30 | 1.25 / 1.5625 / 807.793566946316 |
| 疾速扳机 ×1 / ×2 / 满级×8 | 2.596 / 3.06328 / 8.269490245875355 |
| 疾风之靴 ×1 / ×2 / 满级×6 | 68.2 / 75.02000000000001 / 109.83678200000007 |
| 磁力护符 ×1 / ×2 / 满级×5 | 50.4 / 70.55999999999999 / 193.61663999999993 |
| 广域法印 ×1 / ×2 / 满级×4 | 1.2 / 1.44 / 2.0736 |

多级 ≠ percent 折叠钉子：疾速扳机×2 = 3.06328 ≠ 2.992、磁力护符×2 = 70.55999999999999 ≠ 64.8、疾风之靴×2 = 75.02000000000001 ≠ 74.4、广域法印×2 = 1.44 ≠ 1.4、强化弹丸×2 = 1.5625 ≠ 1.5。

**顺序敏感说明（任务书 §六.5）**：五字段各自只有一张天赋来源，重复乘算全部是同一倍率（×1.1 反复），同值连乘对顺序不变——**不存在可构造的同属性顺序敏感对**（与 attack 三卡不同）。final 区按 picks 顺序连乘的契约由 C2-A 的 attack 顺序敏感对钉子继续咬住（变异 ⑤ 佐证）。

### 测试与验证

- 新增 `tests/s4c-multiplicative-talent-sources.test.ts` 47 项：单级/多级/满级逐位钉子、五卡正逆序交错、与 C2-A 伤害卡交错（damage/boltDmgMul 独立解析）、无关卡不重复乘算、recompute×3 幂等、**五卡 f 空操作结构钉子**、获取路径（真实升级面板：random 0.4 → [磁力护符, 强化弹丸, 荆棘护甲]，学习零 RNG；宝箱强化真实面板；置换移除全部/保留层级/获得输出卡/与 C2-A 卡共存五场景）、pv/cur 五卡逐字钉子、五条消费路径判别测试（魔弹单次乘区与非魔弹不受 boltDmgMul、发射时快照不回溯；开火冷却公式镜像与 haste/rage 消费点叠加及 rageT 过期回落、攻速时序 25 tick 两发；移速逐 tick 镜像/冲刺 280 独立/暂停冻结；吸附阈值边界 40↔36→50.4、速度公式镜像、pullR 边界 20↔14.4→20.16、满血血包成长；area 生成固化 vs 实时读取的 6.3px/35px 判别）、RuntimeState 隔离与五字段类型契约。
- parity「every talent effect」裸 f 对照对五卡改经真实学习路径（`S4C_AUTHORITY_MIGRATED` 追加五卡，基线更新依据已留痕）；**parity 26 项原样通过，未缩减对照范围**。
- `npm test` **311/311**（C2-A 交付基线 264 + 本批 47）；`npm run typecheck`、`npm run build` 通过。
- `npm run test:browser` **7/7**（含宝箱强化面板精确投影、生产构建自然首波通关）。

### 变异验证（6 组，按预期咬住后全部还原，无遗留实验改动）

1. **修饰符删除**（磁力护符 final 移除）：16 红（含 parity 4 红）。
2. **旧 f 恢复写入**（磁力护符 `p.magnet *= 1.4` 与投影并行）：1 红——五卡 f 空操作结构钉子（投影绝对覆写在数值上不可区分，「f 不写入」是单一权威来源交付契约，C2-A 先例延续）。
3. **投影改累乘**（`p.magnet *= resolved.magnet`）：15 红。
4. **final 改 percent**（五卡 stage/值改 0.25/0.18/0.1/0.4/0.2）：14 红（多级非折叠钉子逐卡暴露）。
5. **修饰符顺序反转**（`[...scalars].reverse()`）：2 红——恰为 C2-A attack 顺序敏感对；C2-B 五字段零红为**预期**（单来源无顺序敏感对，见上说明），不把无差异结果当成被咬住。
6. **动态攻速烘焙**（haste>0 时投影内 `fireRate ×= 1+haste×0.1`）：2 红——疾速扳机消费路径「不烘焙动态攻速」与「开火冷却公式」两条。
- **变异过程事故记录**：变异 ④ 的还原脚本误用 `String.replace`（只替换首个匹配），把铁布衫 flat 0.1 误改为 1.1、疾风之靴 final 留在 0.1，污染了变异 ⑤ 首跑结果（18 红）。发现后逐处核对修复、重跑全量 311/311 确认基线，再重跑干净的变异 ⑤（2 红）。该事故同时反向验证了基线钉子对来源表数值漂移的敏感度。

### 遗留问题

- R-1～R-4（满血血包 maxhp 丢失/能量护盾重放/击杀狂热重放/RuntimeState 重置）维持 C0 审计 pin；宝箱模式键盘 1/2/3 快捷键缺陷（C2-A 发现）未修。
- 生命/当前护盾/冲刺充能/冷却/狂热等运行状态与属性分离属 S4-D；怪物 StatModel 权威迁移、负区因子政策未动。
- 铁布衫 0.6 上限等夹紧仍在消费点，模型不裁剪（S4-B 定基线不变）。

### 独立复审（2026-10-25，ChatGPT 只读审查）

**Approved（P1:0 / P2:0 / P3:2 非阻塞）**，批准提交、推送并向上游创建独立 PR。复审独立核对了来源表全部数值（含确认变异污染已完全恢复）、消费路径语义（生成固化 vs 实时读取未被统一）、并认可顺序敏感说明与六组变异结论（测试结果采信开发侧报告，本轮未重跑）。P3 修订（均为注释/文档准确性，不影响行为，无需复审轮次）：

1. **P3-1**：`TalentStatSources.ts` default 分支注释「其余 33 张仍由 talent.f 重放」的硬编码张数会随每批迁移过时——改为「未迁移天赋仍由 talent.f 重放，不在此维护张数」。
2. **P3-2**：本节开头「本批处于未提交状态，留待独立复审」的临时状态表述在交付后失真——改为「经独立代码复审通过（Approved，P3×2 非阻塞已修），按 PR 流程交付上游」。

复审指出的下一步边界维持不变：R-1～R-4 与宝箱键盘缺陷待独立授权；C2-B 合并后先制定 S4-C C3（混合天赋属性贡献与获得时效果分离：生命/护盾/狂热/冲刺）的差异审批方案，不直接进入 RuntimeState 大规模重写。

## D-22 Combat Foundation S4-C C3-0：混合天赋行为契约冻结 + 旧行为基线（2026-10-25）

依据任务书「C3-0 实施任务」，分支 `feat/combat-foundation-s4c-c3-contract`（基线 de37d93 = 上游 PR #93 合并提交）。**只交付审计、基线测试与设计文档，零生产行为变更；C3-A/B/C 生产实现未开始。** 六项行为差异（D-C3-01～06）已经用户批准，属「已批准、待分阶段实施」的冻结契约——生产实现尚不存在，当前 CI 全部断言均为旧行为基线。

### 交付物

- **契约文档** `docs/pixel-rogue-S4C-C3-contract-v1.md`（v1.0 交付、v1.1 经第一轮评审修订，见文末）：四类状态分类框架（Base/Modifiers/EffectiveStats / RuntimeState / OnAcquireEffect / PersistentSource）；D-C3-01～06 逐项定义（现状含缺陷编号、新行为、涉及字段）；四入口（learnTalent/recompute/melt/startNextWave）新旧执行顺序对照与六项不变式映射；C3-A/B/C 最小接口设计（`OnAcquireEffects.ts`/`RuntimeStateProtection.ts` 纯模块草案 + `TalentStatSources` 扩展签名 + GameCore 实例级 `potionMaxHpGrow` 持久来源，不新增 Player 可枚举字段）；边界场景逐条标注所属阶段与推荐方案；Given/When/Then 验收规范 23 条（G-1～G-23，仅验收文档、不进 CI）。
- **字段所有权矩阵**（契约 §3）：maxhp/hp/potionGrow、shieldMax/shield/shieldCd/tempShield/barrierLv、hasteLv/haste/hasteT/rageLv/rageT、dashLv/dashMax/dashCharges/dashRe/dashT/dashChargeLv、meteorT/nd/ndUsed/orbA/hurtCd/dx/dy 逐一引用实际调用点（文件:行号）。**边外确认**：`fireCd` 不在 statBase、recompute 天然幸存；`slow` 无玩家侧写入者（恒 0，重置无行为影响）；未发现 C0 之外新的「被 Object.assign 覆盖」运行字段。
- **旧行为基线测试** `tests/s4c-c3-baseline.test.ts` 16 项（B1～B16）：生命卡获得时效果（回满/+30/顺序敏感）、护盾获得赠层与恢复侧（CD 归零恢复、满盾冻结）、狂热首级 Buff 与升级不重触发、击杀叠层上限/受伤扣除/计时衰减、疾影步解锁与 dashMax 逐位序列、二段冲刺前置与充能上限、置换删除生命材料（maxhp 回落 + hp 夹紧 + 恰好 1 次 Math.random）、置换输出卡=能量护盾（一次性效果正常）、换波重置三件套、十三张迁移卡与混合卡交错 recompute 幂等、StatModel 有序 flat 解析等价（B16，v1.1 补充）。R-1～R-5 原样保留未削弱。

### 关键定界与实测发现

- **dashMax 浮点逐位（v1.1/P2-2 修正）**：旧 f 重放序列 2.0 / 1.6 / **1.2000000000000002**（B10 钉住）。三种形态实测：**有序 flat 累加**（base 2.4 + 每级单独 flat −0.4，即 StatModel flat 区语义）**逐位复现旧值**——`2.4−0.4` 按 ties-to-even 恰好舍入为 2.0，此后与旧 f 路径重合（B16 以现有 StatModel 独立验证，StatModel 契约零改动）；折叠式 `2.4−0.4×lv`（先乘后减）不逐位一致（L2 = 1.5999999999999999、L3 = 1.1999999999999997；v1.0 初版把 L3 误记为 1.2，一并更正）。**定案：C3-C 优先有序 flat 来源，查表 `{1: 2.0, 2: 1.6, 3: 1.2000000000000002}` 为备选，禁止折叠式**。v1.0 初版「只能查表、flat 否决」的结论系验证方法错误（只测了折叠式未测逐级累加），已撤回。
- **可达性备注**：击杀狂热/不屈为 t3 天赋，`selectMaterial` 拒绝 `u.t > 2` 材料——**当前游戏机制无法经置换移除 t3 卡**；「移除最后一级狂热清 Buff」契约仍冻结（面向未来降级路径与 recompute 侧协调，可直接构造 picks 验证）。
- **不可达入口的行为分叉（B7）**：击杀狂热 `f` 的首级 Buff 条件在真实升级路径（第二级不触发）与 recompute 重放路径（R-3，重新触发）下行为不同——这正是「获得时效果混入 f」缺陷的形态证据。
- **haste 降级夹紧（v1.1/P2-1 恢复已批准口径）**：hasteLv 降级且仍 >0 时 `haste = min(haste, hasteCap(newHasteLv))`（**不刷新 hasteT**）；从 >0 降为 0 时清除 haste/hasteT。v1.0 初版误推荐「不夹紧」，评审纠正后在契约 §2/§4.2/§5.3/§6/§10 与 G-12 同步恢复。
- **recompute 的 `max(1, …)` 下限语义**：hp ∈ (0,1)（浮点受击可产生）时 recompute 抬升至 1，随 D-C3-05「保持原夹紧规则」一并冻结，不另立缺陷。

### 测试与验证

- `npm test` **327/327**（C2-B 交付基线 311 + 本批 16）；**parity 26 项原样通过**，未削减/重写/放宽；C0 审计 R-1～R-5 原样通过。
- `npm run typecheck`、`npm run build` 通过。浏览器测试未运行：无场景/UI/显示改动（符合 C3-0 范围约定；若实际触及场景/UI 应视为超范围并停止）。
- 零生产改动核对：`git diff --stat` 仅含 `docs/migration.md`、`docs/pixel-rogue-S4C-C3-contract-v1.md`（新增）、`tests/s4c-c3-baseline.test.ts`（新增）。

### 遗留与下一步

- 六项差异（血包成长来源/护盾重放/狂热重放/运行状态保护/HP 夹紧保持/冲刺保留）已批准、**生产实现尚未开始**；C3-A（生命）/C3-B（护盾）/C3-C（狂热+冲刺+其余运行状态）按契约 §9 分批实施，每批停审查节点、由独立复审通过后授权下一批。
- R-1～R-4 缺陷维持 pin 现状；宝箱模式键盘 1/2/3 快捷键缺陷（C2-A 发现）未修。
- parity 快照对新 GameCore 字段（`potionMaxHpGrow`）的兼容性需在 C3-A 实施前实证（`potionGrow` 先例佐证，仍需验证）。

### 第一轮评审修订（P2-1 + P2-2 + P3，2026-10-26，未提交状态下修复）

1. **P2-1 恢复已批准的狂热降级夹紧契约**：hasteLv 降级且仍 >0 → `haste = min(haste, hasteCap(newHasteLv))`、**不刷新 hasteT**；从 >0 降为 0 → 清除 haste/hasteT。v1.0 初版把该场景误写为「推荐不夹紧」（偏离审批口径），已在契约 §2（D-C3-03）/§4.2（recompute ⑧）/§5.3（reconcileRuntimeToCaps，`EffectiveCaps.hasteCapLevel` 更名 `hasteCap` 并承载 `3 + hasteLv`）/§6（狂热②③④）/§10.3/G-12 同步恢复批准口径。
2. **P2-2 纠正 dashMax 计算方案**：验证确认**有序 flat 来源**（base 2.4 + 每级单独 flat −0.4，即 StatModel flat 区「base 起始逐次累加」语义）**逐位复现**旧 f 序列 2.0 / 1.6 / 1.2000000000000002——`2.4−0.4` 按 ties-to-even 恰好舍入为 2.0，此后与旧 f 路径重合。v1.0 初版「flat 解析必须否决、只能查表」的结论系验证方法错误（只测了折叠式 `2.4−0.4×lv` 先乘后减，未测 StatModel 实际的逐级累加），已撤回；折叠式实测 L2 = 1.5999999999999999、L3 = 1.1999999999999997（初版把 L3 误记为 1.2，一并更正），**禁止折叠式**。定案：优先有序 flat 来源（StatModel 契约零改动、负 flat 合法），查表 `{1: 2.0, 2: 1.6, 3: 1.2000000000000002}` 降为备选。B10 旧值基线原样保留；新增 **B16**（tests/s4c-c3-baseline.test.ts）：以白名单内 attack 槽位承载的 StatModel 有序 flat 解析等价验证（1/2/3 级逐位钉子 + 与真实学习路径 `g.player.dashMax` 交叉验证），不接入疾影步生产逻辑、不改动 StatModel。
3. **P3 统一永久成长来源**：命名统一为 `potionMaxHpGrow`（清除 v1.0 残留的 `potionHpGrow` 混用）；`talentStatModifiers` / `applyTalentStatProjection` 的 `persistent: PersistentStatSources` 由可选参数改为**必传参数**（编译期防线——learnTalent/recompute/melt→learnTalent 三个生产接入点均为 GameCore 方法就地取用，杜绝漏传静默按 0 重建 maxHp 的 R-1 复活路径；C3-A 落地时同步更新 C1/C2 既有直调测试）；新增 **G-23**（血包永久成长后学习无关天赋 maxHp 不丢失，获得路径与 recompute 双入口）。
4. 本轮验证：聚焦 `tests/s4c-c3-baseline.test.ts` 16/16；`npm test` **327/327**（parity 26 原样）；`npm run typecheck`、`npm run build` 通过；契约/D-22/B·G 编号一致性复查通过（B1～B16、G-1～G-23、potionHpGrow 零残留、生产代码零改动维持）。

### 第二轮复审定向修订（P2 + P3×2，2026-10-26，未提交状态下修复）

1. **P2 `EffectiveCaps.hasteCap` 零级哨兵明确化**（契约 §5.3）：计算表达式 `hasteCap = hasteLv > 0 ? hasteCap(hasteLv) : 0`——hasteLv=0 → 0（未学哨兵）、hasteLv>0 → `3 + hasteLv`（复用 data/talents 既有导出）。0 哨兵使 reconcile 两分支判定互斥完备，附两示例：2→1（before cap=5、after cap=4 → 夹紧分支 `haste = min(haste, 4)`，hasteT 不刷新）；1→0（before cap=4、after cap=0 → 清除分支 `haste=0, hasteT=0`）。
2. **P3 §3.4 dashLv 行修正**：删除残留的折叠公式 `2.4 − 0.4×dashLv`；明确 dashLv 为 flat +1/级（base 0，整数精确）、dashMax 不由 dashLv 推导，由有序 flat −0.4/级独立解析（base 2.4，折叠公式禁止见 §8.3）。B10/B16 基线不调整。
3. **P3 §9 验收编号归属修正**：C3-A 为 G-1～G-5 **与 G-23**；C3-C 为 **G-10～G-22**；G 用例实际内容不变。D-22 同型表述检查：无折叠公式残留、无 G 批次归属映射，无需正文修订，仅追加本记录。
4. 本轮为纯契约与文档修正：生产代码零改动；B16 所在测试文件未变动；修订后实跑 `npm test` **327/327**（parity 26 原样）、`npm run typecheck`、`npm run build` 全部通过。

## D-23 Issue #95：移动端八向触控输入层（M1，2026-10-26）

### 背景与结论

用户提出「植入八向触控摇杆以适配手机端」。勘察后结论是：**摇杆本体不难，手机端布局才是主要工作量**，故拆为 #95（M1 输入层）/ #96（M2 布局与字号）/ #97（M3 真机调校），本章只记录 M1。

摇杆之所以是低难度项，是因为现有输入本就是离散八向：`PlayerSystem.ts` 由布尔键位合成 `mx / my ∈ {-1,0,1}`，对角再乘 `0.7071`。触控只要产出同一组取值，移动、碰撞、速度规则一行都不用改。

### 设计（三层接缝）

1. **纯逻辑** `src/input/joystick.ts`：扇区吸附（45°）、死区（半径 25%）、扇区迟滞（22.5°+8°，防边界抖动）、`Joypad` 指针状态机（单指持有、固定模式抓取容差、回中）。DOM-free，可 Vitest 覆盖。
2. **设备判定** `src/input/touchDevice.ts`：`pointer: coarse` **且** `hover: none` **且** `maxTouchPoints > 0`，三条件齐全才启用触控层。触屏笔记本主指针是鼠标（fine + hover），因此不会被误判为手机——这是 D5「宁可漏判不可误判」的落地方式。启动时一次性判定，运行期不随事件切换，避免模式抖动。另留 `?touch=1/0` 开发开关（`import.meta.env.DEV` 门控，生产构建摇树消除），供桌面浏览器与 e2e 复用同一条事件链。
3. **UI 层** `src/ui/TouchControls.ts`：只做 DOM 绑定与每帧同步，方向一律经 `core.setMoveAxis()` 写入。

### 关键取舍

- **不与 `keys` 同表**：`GameCore.moveX / moveY / dashHeld` 为独立字段。若复用 `keys["w"]`，物理键盘与摇杆会互相覆盖，症状是「松手后角色仍在走」。测试 `takes priority over the keyboard without overwriting key state` 钉住：触控优先、键盘按下态不被改写、触控归零后键盘立即接管。
- **不引入模拟量**：`setMoveAxis` 只保留 `-1/0/1`（`Math.round` 后夹紧），摇杆是离散八向而非 360° 自由方向，防止上层误改移动规则。
- **不触验收基线**：parity 快照是手写字段白名单，不含 `keys` 与新增字段；`PlayerSystem` 在 `moveX/moveY` 全零时逐字走原键盘分支，26 项对照原样通过。
- **状态门控**：`state !== "play"`、失焦、切后台一律回中并 `clearTouchInput()`。冲刺键按住态每帧**无条件**写入（只置 true 不置 false 会让按钮「一按到底」——e2e 首轮即咬住该缺陷）。
- **D4 冲刺键显隐**：`player.dashLv > 0` 才显示，未解锁「疾影步」时完全不出现，与 `PlayerSystem` 的 `dashLv` 门控天然一致；极短点击保底 80ms 脉冲，避免快于一个 60Hz 帧而被吞。

### 验收

- 新增 `tests/touch-input.test.ts` **24 项**（扇区/死区/迟滞/半径容错、指针状态机 4 项、设备判定 5 项、设置持久化 4 项、核心接缝 6 项）。
- `npm test` **351/351**（合并 main 后的基线 327 + 本批 24）；`parity` 26 项原样；`npm run typecheck`、`npm run build` 通过。
- 新增 `tests/browser/touch.spec.ts` **4 项**（PC 端不出现触控层且键盘不受影响、摇杆八向与松手回中、冲刺键解锁后才显示并可触发、摇杆模式可切换且持久化）；`npm run test:browser` **11/11**。
- 手机视口（844×390，DPR 2）实拍核对：浮动/固定两种摇杆、冲刺键充能数字、操作设置面板、升级面板在触控层之上不被遮挡。
- **尺寸参数（按用户试玩反馈定稿，后续调参只改这几处）**：摇杆半径 `JOYPAD.radiusRatio = 0.125`（舞台短边，夹紧 24–64px，844×390 下直径约 97px）；固定锚点 `(舞台宽 15%, 舞台高 78%)`；浮动模式中心按半径夹紧回舞台内（`clampCenter`），越界时底盘不再被裁掉一半；冲刺键高 `18%`、距底 `22%`、距右 `4%`；触屏暂停键最小点击区 `40px`（与冲刺键保留 ≥30px 垂直间距，两者不再重叠）。

### 已知遗留（转 #96）

- 字号体系仍是 `vmin`：升级卡片在手机横屏下实际字高约 4–6px，可读性不达标；本章只把暂停键提到 40px 最小点击区、冲刺键文字按舞台尺寸定，未动全局单位。
- 天赋详情仍依赖 `onmouseover`（`GameUI.ts:445-472`），触屏无法展开。
- 竖屏未做布局：390×844 下舞台仅 390×219，需横屏引导（D2 已定为强制横屏）。
- 真机未验证（无 iOS/Android 实机），手势边界与多指并发留待 M3。

## D-24 Issue #100：移动端属性面板入口——并入暂停界面（2026-10-26）

### 背景

M1（#95）上线后真机实测发现：属性面板唯一入口是键盘 `C`（`GameScene.ts` 的 keydown 路由），触屏无键盘即无法打开。曾比较「常驻按钮」与「并入暂停界面」两种方案，**采用后者**：

- 属性面板本身就把 `state` 切到 `stats`，此时 `GameScene` 不推进模拟——「边打边看」在机制上不存在，常驻按钮的快捷收益为零；
- 手机横屏舞台高度仅 390px，已有摇杆（左下）、冲刺（右下）、暂停（右下角）三个控件，再放常驻键必然挤压 HUD；
- 暂停界面已并列「图鉴」入口，属性并入属同一类「查看信息」操作，且常驻键还需在升级/宝箱/置换/结算面板弹出时逐一门控隐藏。

### 实现

- `GameCore.statsFrom: "play" | "pause"`（默认 `play`）记录来源；新增 `openStatsFromPause()`，**仅在 `state === "pause"` 时接受**，置来源后切 `stats` 并先 `view.paused(false)` 再 `view.stats(true)`。
- `toggleStats()` 关闭分支按来源分流：`pause` → 回 `pause` 并 `view.paused(true)`；`play` → 原样回 `play`。键盘路径（play↔stats）逐字未变。
- `ensurePlay()`（Issue #34）在关闭属性前先把来源复位为 `play`，保持「面板命令强制回战斗态」的原语义。
- UI：暂停面板新增 `#btn-pause-stats`（角色属性，位于继续/图鉴之间）；`view.stats(true)` 时按来源设置底部按钮文案「返 回」/「返回战斗 (C)」。
- `resetGame()` 复位 `statsFrom`。

### 两处坑（与既有实现冲突的地方）

1. **层级**：`#ov-stats` z-index 30 < `#ov-pause` 60，两者同时可见时属性会被暂停面板盖住 → 必须"先收暂停、再开属性"，而不是把属性提到 70（提到 70 会与图鉴同级，且暂停面板残留在下层的状态更难推理）。
2. **返回目标**：若沿用 `toggleStats()` 的旧行为，从暂停进入后关闭会直接 `state = "play"` 恢复战斗——玩家只看一眼属性就被丢回战场，属明显体验缺陷。来源字段是必要成本。

### 验收

- 新增 `tests/stats-entry.test.ts` **6 项**：暂停进入并回到暂停、属性打开期间模拟冻结（`time`/`player.x` 不变，且摇杆输入不生效）、非暂停态拒绝进入、键盘 play↔stats 不变、`ensurePlay()` 仍强制回 play、新局复位来源。
- 新增浏览器用例 1 项（`tests/browser/touch.spec.ts`）：暂停 → 角色属性 → 属性面板可见 / 暂停面板已收起 / 文案为「返 回」/ `state === "stats"` → 返回 → 暂停面板恢复且 `state === "pause"` → 继续战斗。
- `npm test` **357/357**（上一基线 351 + 6）；`parity` 26 项原样；`npm run test:browser` **12/12**；`npm run typecheck`、`npm run build` 通过。

### 遗留

- 从暂停进入属性后按 `P`（暂停快捷键）无响应——`togglePause()` 只处理 play↔pause，此时可点「返 回」或按 `Esc`。属键鼠边缘路径，未修，记录备查。
- 手机档字号问题（属性面板内的 34 条天赋列表同样偏小）仍归 #96。

## D-25 Issue #96（M2-1）：竖屏引导与触屏手势边界（2026-10-26）

### 背景与决策变更

M1/M2 上线后用户真机试玩，反馈「升级选卡与属性面板文字**很清楚，没问题**」。此前按 `vmin` 绝对值推算（横屏 390 高时 1.2vmin ≈ 4.7 CSS px）判定不可读，实际真机观感可接受。据此在 #96 留痕调整：

- **`vmin` → `--u` 的 313 处全量替换降级为可选**，不再作为必做项；
- 后续若局部仍读不清，改为只对该组件做媒体查询放大，不做全局单位迁移；
- 结论以用户观感为准，不以算术推算为准。

M2 因此重排为：**M2-1 横屏引导 + 手势边界（本章）→ M2-2 hover 改点按 → M2-3 字号（可选）**。

### 实现

- `src/ui/OrientationGate.ts`：`isPortraitSize` 纯谓词（`height > width`，正方形按横屏处理，避免误伤桌面窄窗）+ 闸门类。仅在**触屏设备**启用（与触控层共用 `TouchControls.active` 判定结果，桌面拉窄窗口不会弹提示）。
- 行为：进入竖屏 → 显示遮罩；若 `state === "play"` 则 `togglePause()`。**转回横屏只收起遮罩，不自动恢复战斗**——玩家可能正在看暂停里的信息，自动恢复会突然开打。
- 只在朝向真正翻转时动作（比较 `portrait` 前后值），避免 `resize` 抖动反复触发暂停。
- CSS：遮罩用 `position: fixed; inset: 0`，因为竖屏下 `#stage` 只有 390×219，跟随舞台会变成一条小窄条；标题/副标题另给 `max(20px, 6vmin)` / `max(12px, 3vmin)`，不受全局 `vmin` 字号偏小的影响。
- 开始界面键位提示在触屏档改写为触控说明（原文案备份并在 `dispose` 还原）。

### 手势边界的关键取舍

**不能对 `#stage` 整体用 `touch-action: none`。** `#ov-stats`、`#changelog-list`、`#bp-cards`、置换库存都是纵向滚动容器，`none` 会把面板内滚动一起禁掉——这是最容易踩的坑。采用：

| 目标 | 规则 | 理由 |
|---|---|---|
| `html, body` | `overscroll-behavior: none` | 禁下拉刷新与橡皮筋回弹 |
| `#stage.touch-mode` | `touch-action: manipulation` | 只禁双击缩放，保留滚动与捏合 |
| `#stage.touch-mode` | `user-select: none` + `-webkit-touch-callout: none` | 禁长按选中/弹出菜单 |
| `#game canvas`、`#btn-dash` | `touch-action: none` | 摇杆手势专用禁区（#95 已落地） |

不使用 `user-scalable=no`（牺牲可访问性），缩放控制交给 `touch-action`。

### 验收

- 新增 `tests/orientation.test.ts` **3 项**：竖屏/横屏判定、边长接近时判竖屏、正方形按横屏处理。
- 新增浏览器用例 **2 项**：①触屏 844×390 起手 → 转 390×844 弹遮罩且 `state === "pause"` → 转回横屏遮罩收起但仍为 pause → 点「继续战斗」恢复；②非触屏设备 420×900 窄窗下遮罩不出现。
- 既有触控用例补充断言：PC 档开始界面保留 `WASD` 键位提示，触屏档替换为「左半屏拖拽」。
- `npm test` **360/360**（上一基线 357 + 3）；`parity` 26 项原样；`npm run test:browser` **14/14**；`npm run typecheck`、`npm run build` 通过。
- 实拍（390×844 DPR 2）：遮罩铺满视口、标题与图标居中；横屏开始界面的键位提示已换成触控文案。

### 遗留

- 真机仍未验证（无 iOS/Android 实机）：iOS Safari 的 `orientationchange` 触发时机与 Android 边缘返回手势留待 #97。
- 手机档字号（M2-3）已降级为可选，若后续出现具体读不清的组件再单独处理。
- 天赋详情仍依赖 `onmouseover`（`GameUI.ts:445-472`），归 M2-2。

## D-26 Issue #96（M2-2）：天赋详情点按开关 + hover 规则隔离（2026-10-26）

### 先说一处前期判断的更正

M2 拆分时曾把「天赋详情」记为**触屏上的死功能**。实测（844×390 触屏仿真 + 合成 pointerdown/click）后确认：**点按原本就能展开**——`GameUI` 里早已有 `tl.onclick` 渲染 tooltip。真正的缺陷是另外两条：

1. **展开后关不掉**：触屏没有 `mouseleave`，再点同一条也不会收起，只能靠浏览器补发的 `mouseover` 碰运气；
2. **`:hover` 粘滞**：卡片点过之后一直保持放大/高亮，按钮一直青底，触屏观感错乱。

因此本章的实际交付是「补关闭路径 + 隔离 hover」，不是「新增点按能力」。结论记在此处，避免后来者按错误前提重做一遍。

### 实现

- **点按开关**（`GameUI` 天赋列表块）：
  - 鼠标仍走 `onmouseover / onmousemove / onmouseleave`，PC 手感零变化；
  - 触控/笔走 `pointerdown`：点开、再点同一条收起、点面板空白收起；并置 `skipNextClick` 跳过随后补发的 `click`，避免同一次点按被处理两次；
  - `shownTag` **只在 pointerdown 与 click 里写，hover 不写**——否则 PC 上「鼠标已展开 + 点击」会立刻命中同一条而被误判成收起（这是第一版实现踩到的真实 bug）；
  - `#ov-stats` 的 `pointerdown` 兜底关闭，不依赖浏览器补发的 mouseover。
- **hover 隔离**：19 处交互 `:hover` 规则（game.css 18 + codex.css 1）逐一包裹进 `@media (hover: hover)`，桌面（`hover: hover`）行为不变，触屏不再粘滞。
- **一个必须拆开的例外**：`.pause-actions .btn:disabled` 原来是 `.btn:disabled, .btn:disabled:hover` 的组合选择器。整条塞进媒体查询会让触屏上的禁用按钮丢掉背景/虚线边框（只剩 `.btn` 基础态），所以拆成「基础禁用样式（媒体查询外）+ `:disabled:hover`（媒体查询内）」。

### 验收

- 新增浏览器用例 2 项：①触屏合成 pointerdown/click 序列 → 展开 → 再点收起 → 再展开 → 点面板空白收起；②**CSS 结构断言**：遍历 `document.styleSheets`，要求 `.btn:hover`、`#bp-cards .card:hover`、`.talent-tag:hover` 等必须在 `@media (hover: hover)` 内，且**顶层不得残留任何 `:hover` 规则**（防止以后新增的 hover 规则漏包）。
- `npm test` **360/360**（与上一批同数，本批为 UI 行为，未新增单测）；`parity` 26 项原样；`npm run test:browser` **16/16**（14 + 2）；`npm run typecheck`、`npm run build` 通过。
- 实拍（844×390 DPR 2）：点按「磨刃」标签后详情面板在窄舞台内正常显示、不越界。

### 遗留

- tooltip 位置仍按手指坐标 +16px 偏移，可能与拇指重叠（`pointer-events: none`，不影响点击）。
- 真机仍未验证（无实机），触屏 `pointerdown` 与补发 `click` 的时序依赖浏览器实现；用例已按 Chrome 的实际顺序模拟，iOS Safari 需在 #97 复核。

## D-27 Combat Foundation S4-C 第三批（C3-A）：生命上限权威迁移 + 获得时治疗分离 + 血包永久成长修复（2026-10-26）

依据任务书「C3-A 实施任务」与契约 `docs/pixel-rogue-S4C-C3-contract-v1.md`（v1.2，上游 PR #98 合并），分支 `feat/combat-foundation-s4c-c3a-life`（基线 20e737d = 上游 PR #98 合并提交；已合并 upstream/main b4d9f32 = PR #99 触控输入 + PR #101 属性面板入口 + PR #103 横屏引导 + PR #104 天赋详情点按，文档编号顺延 v31/D-27（v28/D-24、v29/D-25、v30/D-26 已被上游移动端批次占用））。**只实施 C3-A（生命），完成即停止；R-2/R-3/R-4 维持缺陷 pin，C3-B/C3-C 未开始。** 已批准差异：D-C3-01（血包永久成长持久来源）、D-C3-05（HP 夹紧逐字保留）、两张生命卡获得时治疗与属性贡献分离。

### 实施范围与权威来源切换

- **切换图（复用 C1/C2 管线）**：`picks 序列 → talentStatModifiers(picks, persistent) 新增两 case（生命之泉 maxHp flat +20、巨人血脉 maxHp flat +30）→ StatModel.resolveStats（base.maxHp = statBase().maxhp + persistent.potionMaxHpGrow）→ applyTalentStatProjection → 既有 p.maxhp 字段`。接入点：`learnTalent` 记录后（+新增 OnAcquire）、`recompute` 重放后（hp 夹紧前）、`melt` 经 learnTalent 自然复用；两卡 `Talent.f` 改空操作，旧写入与新 Modifier 不并行。
- **PersistentStatSources（新接口，core/TalentStatSources.ts）**：`{ readonly potionMaxHpGrow: number }` 为 `talentStatModifiers` / `applyTalentStatProjection` 的**必传参数**（契约 §10.8 编译期防线，杜绝漏传静默按 0 重建的 R-1 复活路径；非默认参数、负值抛 RangeError）。生产接入点（learnTalent/recompute，均为 GameCore 方法）就地取用 `this.potionMaxHpGrow`。
- **血包永久成长（D-C3-01）**：GameCore 新增实例字段 `potionMaxHpGrow`（初始 0、resetGame 重置、startNextWave 不清零、非 Player 字段——先例 potionGrow，parity 快照不受影响）。满血转化处按「累计权威来源 → 即时双写实体投影」次序：`potionGrow++`（每波上限计数，语义不变）→ `potionMaxHpGrow++`（权威）→ `p.maxhp += 1; p.hp += 1`（兼容投影，保持当帧满血判定/regen/治疗读取行为，契约 §8.2 推荐方案落地）。**有效 maxHp = 100 + 血包永久成长 + 按 picks 顺序叠加的生命天赋贡献；成长仅在 base 计入一次，绝不重复作为 flat 修饰符。**
- **获得时效果分离（新模块 core/OnAcquireEffects.ts）**：`applyOnAcquireEffect(name, p, lvBefore)` 纯函数（无 DOM/Phaser/GameCore 依赖、零随机、不管来源）。生命之泉：`hp = maxhp`（回满至新有效上限）；巨人血脉：`hp += 30`（保持旧实现不主动夹紧）。调用时机 = learnTalent 内投影**之后**（回满依赖新 maxhp）；melt 输出卡经 learnTalent 自动复用；**recompute 绝不调用**。未迁移卡 no-op（不做预测登记）。
- **learnTalent 新时序（未迁移卡旧时序保持）**：max 校验 → `lvBefore` 捕获（递增前）→ `u.f(player)`（未迁移卡先行，两生命卡为空操作）→ upCounts/picks 记录 → 权威投影（带实例持久来源）→ `applyOnAcquireEffect` → 返回。max 校验失败/满级路径在校验处早退，零副作用。**未把旧「f → 记录」调换为「记录 → 所有 f」。**
- **recompute 最小改造**：结构零变动（hpBefore 捕获 / Object.assign / 六键清理 / 未迁移卡 f 重放原样保留），仅投影调用补传持久来源；hp 夹紧公式 `Math.max(1, Math.min(hpBefore, player.maxhp))` **逐字保留**（D-C3-05）。RuntimeStateProtection 空骨架**未引入**——本批无运行状态保存/恢复需求，不为凑架构增加无效抽象（任务书 §四 明示允许）；R-2/R-3/R-4 在 recompute 中仍复现旧缺陷。
- **来源所有权变更**：`p.maxhp` 运行期写入者自本批起 = 两张生命卡旧 f（已取消）+ 权威投影 + 满血转化即时双写（ProgressionSystem，权威为 potionMaxHpGrow，双写仅为当帧行为）；`hp` 写入者新增 OnAcquire 两卡（获得路径），recompute 夹紧不变。

### 修复前后对照（D-C3-01 / R-1）

| 场景 | 修复前（基线 20e737d） | 修复后（本批） |
|---|---|---|
| 满血血包 ×1 → recompute | maxhp 丢失回 100（R-1 缺陷） | maxhp 保留 101（R-1 反转为保留断言） |
| 成长 5 + 生命之泉 1 级 → recompute×3 | maxhp 120（成长丢失） | maxhp 125 恒定（G-1） |
| 成长 3 + 学习磐石/磨刃 | maxhp 103→100 | maxhp 103 恒定（G-23） |
| 置换移除泉+血脉（无成长） | maxhp 100 / hp 夹紧 | 行为一致（G-4/B12） |
| 换波 / 新游戏 | 成长随实体字段幸存/清零（但 recompute 必丢） | 换波保留、resetGame 清零（G-5） |

两张生命卡获得路径数值与旧 f 逐位一致（旧版语义独立重述 `legacyLife` 对照四种顺序 + B1～B3 + parity learnTalent 路径对照）；重放路径自本批起不再治疗（旧行为为「重放后夹紧中和」，可观测结果一致、机制更干净——R-5 断言不变）。

### 测试与验证

- R-1 反转为「永久成长正确保留」（保留旧行为注释与批准编号，含 potionMaxHpGrow 同步累计与重算幂等断言）；R-5 断言不变（注释更新机制说明）；**R-2/R-3/R-4 原样通过，未修改断言**（护盾重放/狂热重放/运行状态重置仍复现，留 C3-B/C）。
- 新增 `tests/s4c-c3a-life.test.ts` 15 项：G-1～G-5、G-23（契约 §7.2 验收落地）+ 旧版生命效果独立对照（legacyLife 四顺序）+ 生命卡与 recompute 交错时序 + 宝箱强化获得生命卡（chooseSlot 全链路）+ 生命之泉 99 级满级与满级失败零副作用 + 多波累计超单波上限（10+10、第 11 瓶触顶、跨波累计 20）+ 生命卡与伤害卡混合熔炼（melt 经实例持久来源）+ **结构钉子两条**（两卡 f 直接调用后 Player JSON 不变；OnAcquire 未登记卡 no-op）。
- P3 收尾新增真实入口回归：满血血包成长 3 + 生命之泉/巨人血脉（maxhp 153）→ 置换移除两卡 → maxhp 103、HP 按 `max(1, min(hpBefore, 103))` 夹紧、`potionMaxHpGrow` 保留 3；后续 recompute 与无关卡学习维持 103，输出卡恰好学习一次（`upCounts=1`）。
- C3-0 基线 B1～B16 原样通过（B1/B2/B3/B12/B15 在新路径下行为逐位一致）；C1/C2-A/C2-B 回归通过；`s4c-damage-talent-sources` 直调测试补传显式测试来源（断言未削减）。
- **parity 26 项原样通过**：生命之泉/巨人血脉加入 `S4C_AUTHORITY_MIGRATED`（基线更新依据已留痕：v8 f 的 maxhp/hp 结果与「投影 + 获得时效果」逐位一致，独立旧版比较由 legacyLife 对照与 B1～B3 咬住，不排除、不归零）；全天赋模拟场景继续包含两卡；wave parity 快照为固定字段清单，`potionMaxHpGrow` 为 GameCore 字段不入 Player 序列化，**无新增 Player 字段**。
- `npm test` **375/375**（C3-0 基线 327 + 上游 #99 触控 24 + #101 属性面板 6 + #103 横屏 3 + 本批 15）；`npm run typecheck`、`npm run build` 通过；`npm run test:browser` **16/16**（本批原有 7 项 + 上游 #99 触控 4 项 + #101 属性面板 1 项 + #103 横屏 2 项 + #104 详情点按 2 项）。

### 变异验证（7 组，全部被咬住后逐组还原；表中红数为新增回归测试前的 C3-A 初版 341 基线测量，合并后最终全量 375/375 通过（#104 未新增单测））

| # | 变异 | 红数 | 检测面 |
|---|---|---|---|
| ① | 删除生命之泉 flat 来源 | 16 | G-1/G-2/G-4、R-5、B1/B3/B12/B15、legacyLife 对照、parity 4 项 |
| ② | 删除巨人血脉 flat 来源 | 11 | R-5、G-4、B2/B3/B12、legacyLife、parity 4 项 |
| ③ | recompute 漏传永久来源（静默按 0） | 3 | R-1（反转）、G-1、G-23——恰为成长重建检测面 |
| ④ | 重复计算永久来源（base 双加） | 3 | R-1、G-1、G-23（125→130 越界即红） |
| ⑤ | 生命之泉回满效果恢复进 f | **1（恰为结构钉子）** | 行为面全绿——印证「旧 f 恢复写入被绝对投影+同值 OnAcquire 掩盖」，结构契约测试为唯一检测面（C2-A 变异②先例复现） |
| ⑥ | 巨人血脉 +30 改回满血恢复进 f | 8 | B2（受伤/满血时序）、B3/B12/G-4、legacyLife + 结构钉子 |
| ⑦ | recompute 夹紧公式改动（去 max(1,·)） | 1 | G-3——下限语义的唯一守卫（hp∈(0,1) 浮点边界） |

### 遗留问题与下一步

- R-2（护盾重放恢复）/R-3（狂热重放触发）/R-4（dash/meteor/tempShield/ndUsed/orbA/hurtCd 等被 statBase 覆盖）维持 C0 审计 pin，属 C3-B/C3-C 范围；RuntimeStateProtection 白名单机制待 C3-B 首次引入（契约 §5.3）。
- 宝箱模式键盘 1/2/3 快捷键缺陷（C2-A 发现）未修（任务书明示不夹带）。
- 运行状态字段（shield/shieldCd/haste/hasteT/dash*/tempShield/ndUsed/meteorT/orbA/hurtCd）在 recompute 中仍被 statBase 覆盖——既有缺陷行为，本批未顺手保护。

## D-28 Combat Foundation S4-C 第三批（C3-B）：护盾容量权威迁移 + 获得时赠层分离 + 运行状态保护（2026-10-26）

依据任务书「C3-B 实施任务」与契约 `docs/pixel-rogue-S4C-C3-contract-v1.md`（v1.2），分支 `feat/combat-foundation-s4c-c3b-shield`（基线 65c6922 = 上游 PR #102 C3-A 合并提交）。**只实施 C3-B（护盾），完成即停止；R-3/R-4 维持缺陷 pin，C3-C 未开始。** 已批准差异：D-C3-02（重算不恢复已消耗护盾、容量降低夹紧）、D-C3-04 护盾部分（仅保护 shield/shieldCd 两个运行状态字段）。

### 实施范围与权威来源切换

- **切换图（复用 C1/C2/C3-A 管线）**：`picks 序列 → talentStatModifiers(picks, persistent) 新增一 case（能量护盾 shieldMax flat +1/级）→ StatModel.resolveStats（STAT_IDS 白名单新增 shieldMax，base = statBase().shieldMax = 0）→ applyTalentStatProjection → 既有 p.shieldMax 字段（必写投影，无来源时写回 base 0）`。接入点与 C3-A 一致：`learnTalent` 记录后（+OnAcquire）、`recompute` 投影后（恢复/夹紧前）、`melt` 经 learnTalent 自然复用；能量护盾 `Talent.f` 改空操作，旧写入与新 Modifier 不并行。
- **来源所有权（C3-B 审计定界）**：`p.shieldMax` 运行期写入者 = 能量护盾旧 f（本批取消）+ 权威投影；基础值唯一来自 `statBase()`。`p.shield`/`p.shieldCd` 为 RuntimeState：写入者 = 破盾消耗（CombatSystem）、恢复逻辑（PlayerSystem）、获得时赠层（OnAcquireEffects，仅 learnTalent 路径）——来源表与投影**不声明、不写回**这两个字段。
- **获得时赠层分离（OnAcquireEffects 登记）**：`case "能量护盾": p.shield += 1`——与旧 f 逐字一致的无条件赠层（不检查当前层数、不回满、不刷新 shieldCd、不修改 shieldMax、零随机消耗）；lvBefore 不参与判定（每级获得都赠 1 层，B4 语义）。生命之泉/巨人血脉已有实现与执行时序未动。
- **RuntimeStateProtection（新纯模块，契约 §5.3 最小落地）**：`RUNTIME_STATE_KEYS = ["shield", "shieldCd"]`（const 字面量白名单 + Partial<Record> 只读快照，无 any）；`captureRuntimeState`/`restoreRuntimeState` 原样保存回写；`EffectiveCaps` **仅含 shieldMax**（C3-B 真正生效的协调字段——契约草案的 dashChargeMax/hasteCap 属 C3-C，狂热/冲刺未迁移前不得纳入，避免被误读为已完成权威属性；本批也不构造更大的 RuntimeState 容器）；`reconcileRuntimeToCaps` 只做「上限降低」方向的向下夹紧（`after.shieldMax < before.shieldMax → shield = min(shield, after.shieldMax)`），升高或不变时无操作。模块不依赖 GameCore/DOM/Phaser、不持全局状态、不掷随机数、不新增 Player 可枚举字段；hp 不入白名单（D-C3-05 夹紧承接），tempShield/C3-C 字段未提前保护。
- **recompute 编排（任务书 §五 10 步）**：① hpBefore 捕获 → ② `effectiveCaps` 捕获重建前 shieldMax → ③ `captureRuntimeState` 快照 → ④ `Object.assign(statBase())`（保留）→ ⑤ S3 六键清理（保留）→ ⑥ picks 重放未迁移卡 f（能量护盾 f 已空操作，不再产生写入）→ ⑦ 权威投影（persistent 必传）→ ⑧ `restoreRuntimeState` 回写 shield/shieldCd → ⑨ `reconcileRuntimeToCaps` 容量下降夹紧 → ⑩ HP 夹紧公式 `Math.max(1, Math.min(hpBefore, maxhp))` 逐字保留（D-C3-05）。learnTalent 未接入 reconcile——学习方向上限只增不减，夹紧结构性无操作（任务书 §三 未要求改动 learnTalent 时序）。SwapSystem.melt 结构零改动（材料删除、恰好 1 次随机、recompute→learnTalent 次序不变）。

### 修复前后对照（D-C3-02 / R-2/B6 反转）

| 场景 | 修复前（基线 65c6922） | 修复后（本批） |
|---|---|---|
| 破盾（shield=0、shieldCd=6.5）→ recompute | 重放 f 回满 shield=1、shieldCd 清 0（未满盾下一帧立即恢复） | shield=0、shieldCd=6.5 原样保留，继续倒计时（B6/R-2 反转） |
| 能量护盾 3 级满盾 → 置换移除 1 级 | 重放重建 shield=2（来源为重放） | shield 保留 3 → 夹紧 2（来源为保护后协调；已消耗时分叉：旧=回满，新=保留）（G-7） |
| shield=1、shieldMax 3→2 置换 | 重放回满至 2 | 保留 1，不凭空回满（G-7 变体） |
| 真实 damagePlayer 破盾 → recompute → 计时推进 | 盾复活 + CD 清零即恢复 | 10s 倒计时持续推进，唯一一次合法到期才 +1 |

获得路径数值与旧 f 逐位一致（legacyShield 独立重述 1~3 级对照 + B4/B13 + parity 单级 learnTalent 对照：shieldMax=1/shield=1）；重放路径自本批起不再赠层（旧行为为重放回满，D-C3-02 批准差异）。

### 测试与验证

- **反转**：R-2（tests/s4c-recompute-audit，保留旧行为注释与 D-C3-02 编号，新增 shieldMax 属性面断言）与 B6（tests/s4c-c3-baseline，shield/shieldCd 双保留断言）。
- **保持通过**：B4（获得赠层）、B5（恢复与满盾冻结）、B13（置换输出卡赠层）、B12/B14、R-1/R-5（C3-A 生命修复与 HP 夹紧）、R-3/R-4（狂热与其余 RuntimeState 缺陷继续复现——断言未动）、B15（交错回归，标题去张数化）；combat.test.ts 消耗顺序/破盾反震不变。
- **新增** `tests/s4c-c3b-shield.test.ts` 14 项：G-6（含 recompute×3 幂等）/G-7（夹紧 + 部分消耗不回满变体）/G-8/G-9 契约验收 + 真实 damagePlayer 破盾→重算→合法到期恢复 + 满盾 shieldCd 冻结保持 + 未学习时不增盾 + 满级失败零副作用 + 与生命卡/血包成长交错（双生命卡 OnAcquire 不回归）+ RNG 消耗数量不变（learnTalent 0 次/melt 1 次）+ legacyShield 旧行为独立对照 + 结构钉子两条（f 空操作 JSON 不变 / OnAcquire 未登记卡 no-op）。C3-A 的 OnAcquire no-op 结构测试样本更新（能量护盾已登记，改用疾影步/壁垒）。
- **Parity 26 项原样通过**：能量护盾加入 `S4C_AUTHORITY_MIGRATED`（基线更新依据已留痕：v8 f 的 shieldMax/shield 单级结果与「投影 + 获得时效果」逐位一致，独立旧版比较由 legacyShield/B4/B13 咬住，不排除、不删减字段、不放宽比较）；全天赋模拟场景继续包含该卡；无新增 Player 字段。
- `npm test` **389/389**（上游基线 375 + 本批 14）；`npm run typecheck`、`npm run build` 通过；`npm run test:browser` **16/16**。护盾层数游戏内显示已验证（一次性 Playwright 手动脚本，用后即删）：学习后世界内护盾环渲染 + 属性面板「🛡️ 护盾 1 / 1」+ 已学天赋能量护盾 Lv.1，真实破盾后显示同步 0 / 1（截图 output/playwright/c3b-shield-ring.png、c3b-stats-panel.png、c3b-shield-consumed.png，output/ 不入库）。

### 变异验证（7 组，全部被咬住后逐组还原；红数为 389 基线下的全量失败数）

| # | 变异 | 红数 | 检测面 |
|---|---|---|---|
| ① | 删除 shieldMax flat 来源 | 19 | R-2/B4/B5/B6/B13、G-6~G-9、damagePlayer、legacyShield、满级失败、交错、RNG、parity 4 项 |
| ② | 删除 OnAcquire 赠盾 | 14 | R-2/B4/B13、G-6~G-9、damagePlayer、满盾冻结、满级失败、legacyShield、parity 3 项 |
| ③ | 恢复旧 f 盾层与上限写入（并行叠加） | 16 | ②的全部面 + B6/parity 4 项 + **结构钉子（f 空操作）**——行为面与结构面双重咬住 |
| ④ | recompute 不恢复 shield | 4 | G-7 两项（夹紧/不回满）、damagePlayer、满盾冻结——恰好为「shield>0 保留」检测面 |
| ⑤ | recompute 不恢复 shieldCd | 5 | B6、G-6、damagePlayer、满盾冻结、交错——恰好为「shieldCd 保留」检测面 |
| ⑥ | 删除容量下降夹紧 | 2 | G-7 夹紧、RNG 用例（含两级全移除 shield 夹紧断言） |
| ⑦ | recompute 错误重新赠盾 + 清零恢复 CD | 11 | R-2/B6/B13/G-6~G-8、damagePlayer、满盾冻结、未学习不增盾、交错、D-08（重算幂等面） |

### 遗留问题与下一步

- R-3（狂热重放触发）/R-4（dash/meteor/tempShield/ndUsed/orbA/hurtCd/dx/dy 等被 statBase 覆盖）维持 C0 审计 pin，属 C3-C 范围；RuntimeStateProtection 白名单与 EffectiveCaps 已为其预留扩充位（契约 §5.3 全量清单）。
- 击杀狂热/疾影步/二段冲刺/壁垒/不屈/战意沸腾的属性迁移（hasteLv/dashLv/dashMax/dashChargeLv/barrierLv/nd/rageLv）未开始；能量护盾旧 f 已空操作，其余混合卡 f 仍按旧语义重放。
- 宝箱模式键盘 1/2/3 快捷键缺陷（C2-A 发现）未修（任务书明示不夹带）。

## D-29 Issue #107：天赋刷新按钮改为卡片下方文字按钮（2026-10-26）

- **需求**：刷新按钮从卡片右上角移到卡片下方居中（对齐《金铲铲之战》选强化布局），PC 与手机同步
- **定位改动**：`.refr` 去掉 `position: absolute` 与 `top/right`，改为流式；`#bp-cards .card .refr` 用
  `width: 33%` + `margin-top: auto` 占内容区三分之一并贴底 —— 卡片本身已是 `flex column + align-items: center`，
  故水平居中无需额外设置。实测桌面 43.8×13.0、手机 21.3×13.0（均占卡宽 28%），水平偏移 **0.00px**
- **三轮尺寸调整**：首版 `width:100%`（撑满整行，视觉像横杠）→ 用户「长宽各减一半」改为 50% →
  再「小三分之一」改为 33% 并压掉 padding。高度没有严格按比例缩，因为字号有可读下限
  （桌面 1.15vmin≈9.2px，与卡片内 `.up` 一致）
- **字体"突兀"的真实原因**：实测 computed style 发现**字体家族本来就一致**
  （都是 `"Press Start 2P", "Microsoft YaHei", monospace`），差异在 **字重**——按钮为 inherit + 400，
  而周围 `.nm`/`.lv` 是 700，细一档的字放在深色块里显飘。改为显式声明字体 + `font-weight: bold` 后与上方文字统一
- **换行坑**：宽度 33% 时，手机按钮仅 21.3px 宽，而「刷 新」三字符 × 8px = 24px 放不下，
  **浏览器自动换行把按钮撑到 22.8px 高**（比一半版本还高）。去掉字间空格改为「刷新」（16px）后恢复正常。
  Press Start 2P 的空格是等宽全角，两字按钮中间的空隙也因此显得过大
- **emoji 隐患**：原按钮用 `🔄`，而「Press Start 2P」不含 emoji，部分环境渲染为方块（历史已知问题）。
  改用文字彻底绕开字体覆盖范围，顺带与站内「继 续 战 斗」等按钮风格统一
- **手机档必须单独放大**：`vmin` 在手机上极小（844×390 时 1vmin≈3.9px），按桌面比例渲染的按钮只有约 10px 高。
  故加 `@media (pointer: coarse)`：字号 `max(8px, 1.7vmin)`、`min-height: 13px`
- **踩坑：文案有两份**。`index.html` 的 `.level-subhint` 与 `GameUI.openLevelPanel()` 里各硬编码一份，
  后者每次开面板都会覆盖前者 —— 只改 HTML 会在运行时被改回旧文案，两处必须同步
- **卡片增高**：手机卡片由 86px 增至约 108px（按钮 13px + 间距），仍在 390 高视口的安全范围内；
  桌面卡片 206.6px。两端面板均不溢出
- **验收**：Vitest **389** 项全绿、浏览器 **16/16**。`game.spec.ts` 新增位置断言：
  按钮须位于卡片下半部、水平偏移 < 1px、文字为「刷 新」，防止将来 CSS 回退成右上角
- 未改变任何规则行为（parity 26 项原样通过）；宝箱面板仍不显示刷新按钮

## D-30 Issue #106：手机端后期掉帧——文字纹理每帧无效重建（2026-10-26）

### 现象与证据链

用户反馈：iPhone 14 Pro + iQOO Z9 Turbo+ **两台机器在第 5 波后都掉帧**。

**假设演进**（记录以免重走）：

| 假设 | 结论 |
|---|---|
| DPR 3 导致像素量 9 倍膨胀 | **排除**：`Scale.NONE` + 固定 px stage，canvas 逻辑尺寸恒为 480×270 |
| ProMotion 120Hz 每帧预算只有 8.3ms | **排除**：用户开「限制帧速率」锁 60Hz 后**依然掉帧**；且安卓机同样掉帧 |
| 规则计算量（敌人分离 O(n²)） | **排除**：`core.update` 实测 0.05ms（1x）/ 0.69ms（10x 降速） |
| 渲染管线 | **确认** |

### 测量方法（可复现）

桌面 Chrome + CDP `Emulation.setCPUThrottlingRate` 模拟移动端算力：

1. 灌满 160 敌人（`player.damage = 0` 保持数量恒定）
2. 规则单帧耗时：直接连调 `core.update(1/60)` 取均值
3. 完整帧耗时：连调 `scene.update(now, 1000/60)` 取 p50/p95
4. CPU profile：`Profiler.start` 采样 4 秒，按 self time 排序

**关键**：不能只看 `requestAnimationFrame` 间隔——headless Chrome 不限帧，
实测 delta 只有 5ms（200fps），完全没有参考价值。必须测 `scene.update` 的 CPU 时长。

### 根因

CPU profile（6x 降速、160 敌人）热点：

```
17.0%  texImage2D          ← 纹理上传 GPU
14.1%  (program)           ← 着色器
 5.0%  batch (phaser)
 4.0%  draw (draw.ts)
 3.4%  syncFont (phaser)   ← 字体同步
 2.3%  measureText
 1.8%  GraphicsWebGLRenderer
 1.6%  updateText (phaser)
 1.5%  fillText
```

`PixelPainter.fillText()` 每帧对每个文字对象调用 **5 个属性写入**：

```ts
label.setText(value)
  .setFontFamily('"Press Start 2P", monospace')   // 恒定值，每帧重设
  .setFontSize(size)
  .setColor(this.fillStyle)
  .setResolution(1);                              // 恒定值，每帧重设
```

Phaser 的 `Text` 是 **canvas 重建型**对象：属性写入 → 标记 dirty → `updateText()` 重绘内部 canvas →
`texImage2D` 重新上传纹理。**HUD 那一行数值没变，也照样每帧重建一整张纹理。**

### 修复

- `fontFamily` / `resolution` 移到对象创建时设置一次（本来就恒定）
- `setText` / `setFontSize` / `setColor` 各加槽位缓存数组，值未变则跳过

### 效果

| 条件 | 优化前 p50 | 优化后 p50 | 降幅 |
|---|---|---|---|
| 6x 降速 + 160 敌人聚集 | 4.90ms | **1.00ms** | **-80%** |
| 1x（桌面原生） | 0.40ms | 0.20ms | -50% |

**遗留**：p95 仍约 9ms，尖峰疑似来自 GC 与纹理批次切换，本次未处理。

### 验收

- parity 26 项原样通过；Vitest **389** 项、浏览器 **16/16**（含 `visual.spec.ts` 的 HUD 字体尺寸断言）
- 截图确认 HUD 与伤害飘字渲染正常（`output/perf-texts.png`）
- **未触碰**敌人上限、配额曲线、生成速率——这是渲染问题，不是平衡问题
- 真机复测待用户确认（本次数据来自桌面降速模拟，非实机）

## D-31 Combat Foundation S4-C 第三批（C3-C）：等级属性权威迁移 + 全量运行状态保护 + 上限协调（2026-10-26）

依据任务书「C3-C 最终批实施任务」与契约 `docs/pixel-rogue-S4C-C3-contract-v1.md`（v1.2），分支 `feat/combat-foundation-s4c-c3c-runtime`（基线 3b0e198 = 上游 PR #105 C3-B 合并提交）。**编号顺延说明**：本批初版在 C3-B（`3b0e198`）上实施时，上游已用 v33/D-29 落地 PR #108（天赋刷新按钮 #107），故顺延为 v34/D-30；交付期间上游 PR #109（性能 #106）合并并以 v34/D-30 落地，本批据此再顺延为 **v35/D-31**，不重复编号。当前同步基线 `6e58c96`（PR #109 合并提交，含 #108/#109）——上游性能优化仅触及 `PixelPainter.ts` 渲染缓存与两份 Changelog/migration 文档，与本批代码文件无重叠，三处文档冲突按「上游 D-29/D-30 在前、本批 D-31 在后」解决。**只实施 C3-C，完成即停止。** 已批准差异：D-C3-03（狂热不因重算重触发/降级夹紧/末级清除）、D-C3-04 完整部分（剩余 RuntimeState 全量保护）、D-C3-06（冲刺充能/剩余冷却/进行中冲刺保留）；D-C3-01/02/05 生命、护盾与 HP 语义保持不变。C3-0 冻结的混合天赋阶段至此实施完毕（S4-D 敌人侧/负区因子政策不在本批范围）。

### 实施范围与权威来源切换

- **七个等级属性字段来源映射（六张卡）**：击杀狂热 → hasteLv flat +1/级；疾影步 → dashLv flat +1/级 **且** dashMax 有序 flat −0.4/级（每级一条独立修饰符，base 2.4 起始逐次累加，逐位复现旧 f 序列 2.0/1.6/**1.2000000000000002**——B10/B16/G-16 三重钉子；**禁止折叠式** 2.4−0.4×lv）；二段冲刺 → dashChargeLv flat +1/级；壁垒 → barrierLv flat +1/级；不屈 → nd flat +1（max=1，保持数字 0/1 与旧 f `p.nd = 1` 形状）；战意沸腾 → rageLv flat +1/级。StatModel 白名单新增 hasteLv/dashLv/dashMax/dashChargeLv/barrierLv/nd/rageLv 七个 StatId；投影必写回七个既有 Player 字段（无来源写回 statBase 基础值：dashMax=2.4 未解锁占位、其余 0）。
- **六卡 Talent.f 改空操作**；两张生命卡、能量护盾已迁移实现不变；「星辰坠落」的 meteor 等未迁移卡保持 f 重放。
- **击杀狂热获得时效果（OnAcquireEffects 登记）**：lvBefore===0（upCounts 递增前捕获的首级判定）→ `haste=1, hasteT=3`（与旧 f 条件分支逐字一致）；lvBefore>0 → 不改变当前 Buff（B7 语义）；max 校验失败在校验处早退零副作用；recompute 绝不调用。
- **RuntimeStateProtection 全量 15 字段**：C3-B 的 shield/shieldCd 基础上追加 haste/hasteT/rageT/dashT/dashCharges/dashRe/meteorT/tempShield/ndUsed/orbA/hurtCd/dx/dy。快照接口**逐字段显式声明真实类型**（ndUsed 为 boolean，其余 number，无 any/统一强转）——C3-B 的 Partial<Record> 联合键循环在混合类型下无法类型安全地回写（写入目标为各属性类型交集），改为显式枚举：新增字段漂移由 typecheck 咬住。快照为模块局部对象、不写 Player、无全局缓存；hp 不入白名单（D-C3-05 夹紧承接）；fireCd 天然幸存不保护。
- **EffectiveCaps 三面**：shieldMax（沿用 C3-B）、dashChargeMax = 1 + dashChargeLv（与 PlayerSystem 消费点同式）、hasteCap = **hasteLv > 0 ? 3 + hasteLv : 0**（零级哨兵——复用 data/talents.ts 既有 hasteCap 导出；不得把 hasteCap(0)=3 当作未学习的有效上限，哨兵 0 使 reconcile 两分支互斥完备）。
- **reconcileRuntimeToCaps 规则**：护盾容量下降 → `shield = min(shield, 新容量)`（升高/不变无操作）；狂热——部分降级（after cap > 0 且 < before）→ `haste = min(haste, 新 cap)`、**hasteT 不刷新**，末级移除（after cap === 0 且 before > 0）→ 清空 haste/hasteT，等级不变/升高原样保持（含已过期 Buff）；冲刺——充能上限下降 → `dashCharges = min(dashCharges, 新上限)`，不补回已消耗、dashRe 不按 dashMax 缩放、dashT 不中断。rageT/meteorT/tempShield/ndUsed/orbA/hurtCd/dx/dy 只快照恢复，无任何清零/刷新/奖励行为。
- **recompute 编排保持 10 步**（C3-B 结构，捕获/快照在 Object.assign 前、恢复/协调在投影后、HP 夹紧逐字保留）；learnTalent 时序不变；melt 材料删除/抽池/恰好 1 次随机/recompute→learnTalent 时序不变；startNextWave 显式重置面不变（potionGrow=0、tempShield=barrierLv 重建、ndUsed=false、potionMaxHpGrow 保留、其余运行状态不动）。

### 修复前后对照（D-C3-03/04/06 / R-3/R-4 反转）

| 场景 | 修复前（基线 3b0e198） | 修复后（本批） |
|---|---|---|
| 狂热 Buff 过期 → recompute | 重放 f 首级分支 → Buff 重触发（R-3） | 过期态保持；hasteLv 按 picks 重建（G-10） |
| 狂热 Lv.2→1（防御性构造）→ recompute | 重放 hasteLv=1 且首级分支重放 | haste 5→4 夹紧至新 cap、hasteT 不刷新（G-12）；Lv→0 清空（G-13） |
| dashCharges=0/dashRe=0.8/dashT=-0.3 → recompute | 重置 1/0/-1（补满清零） | 三值原样保留（G-15/R-4） |
| 熔掉二段冲刺（charges=2） | dashCharges 重置 1 | 上限夹紧 min(2,1)=1、dashRe 保留（G-17） |
| dashT=0.1 冲刺中 → recompute | dashT 重置 -1，位移截断 | 原样保留、冲刺自然完成（G-18） |
| ndUsed=true → recompute | 重置 false（同波二次免死） | 保留 true，同波只能免死一次（真实 damagePlayer 验证） |
| meteorT=0.5 / tempShield=1 / orbA/hurtCd/dx/dy 非默认 → recompute | 全部被 statBase 覆盖（R-4） | 逐字段保留；tempShield 仅换波按 barrierLv 重建 |

学习路径数值与旧 f 逐位一致（legacyLevels 三顺序对照含 dashMax 浮点序列 + B7~B11 + parity learnTalent 对照）；重放路径自本批起不再触发狂热 Buff/不再覆盖运行状态（旧行为为重放触发 + statBase 重置，D-C3-03/04/06 批准差异）。

### 测试与验证

- **反转**：R-3（狂热不重触发，含 hasteLv 属性面断言）、R-4（六字段保留，含 dashLv/dashMax 重建对照）——旧行为注释与批准编号留痕；R-1/R-2/R-5 不变。
- **保持通过**：B7~B11/B14/B16 断言不变（B7 注释更新为两入口行为一致、B15 断言值不变注释更新为保留语义）；C3-A/C3-B 全部 29 项通过；C1/C2-A/C2-B 的 RuntimeState 隔离测试继续通过（成为变异⑪ 检测面）。
- **新增** `tests/s4c-c3c-runtime.test.ts` 22 项：G-10~G-22 全部落地（G-12/G-13 防御性路径以 picks/upCounts 一致构造 + 真实 recompute，文件头注明可达性边界；G-18 测试态构造说明；G-17/G-19 真实置换链路）+ 额外重点 7 项（不屈致死单次、tempShield 消耗后重算不补/换波重建、meteorT 在途保留、攻速 Buff 与疾速扳机乘区互不污染、六卡满级失败零副作用、真实宝箱 chooseSlot 链路、未迁移卡 f 重放不变）+ legacyLevels 三顺序对照与六卡 f 空操作结构钉子。
- **Parity 26 项原样通过**：六卡加入 `S4C_AUTHORITY_MIGRATED`（击杀狂热本就在 BASELINE_EXCLUDED——Issue #1 攻速分叉，v8 对照原被跳过、由 D-01 公式断言保护，加入清单仅为登记一致；不屈 nd 数字形状与 v8 f 一致；dashMax 逐位由 B10/B16/G-16 咬住），全部走真实 learnTalent 对照，不排除、不删减、不放宽。
- `npm test` **411/411**（C3-B 合并后上游基线 389 + 本批 22）；`npm run typecheck`、`npm run build` 通过；`npm run test:browser` **16/16**。游戏内显示已验证（一次性 Playwright 手动脚本，用后即删）：学习疾影步/击杀狂热/壁垒/不屈后——属性面板攻速行「2.64/秒（狂热 +20%）」、冲刺行「充能 1/1 · 冷却 2.0s」、壁垒行「每波 1 层临时盾」、不屈行、已学天赋四卡等级；世界内冲刺充能菱形格（Issue #51）随充能恢复显示（截图 output/playwright/c3c-stats-panel.png、c3c-dash-diamond.png，output/ 不入库）。

### 变异验证（12 组，全部被咬住后逐组还原；红数为 411 基线下的全量失败数）

| # | 变异 | 红数 | 检测面 |
|---|---|---|---|
| ① | 删除击杀狂热 hasteLv 来源 | 12 | D-01 公式、B7/B8/B15、G-10~G-13/G-21、攻速污染、legacy、R-3 |
| ② | 恢复击杀狂热旧 f Buff 写入 | **1（恰为结构钉子）** | 行为面被「绝对投影 + 同值 OnAcquire」掩盖（C2-A 变异⑤/C3-A 变异⑤先例复现）；recompute 侧重放由 G-10 咬住 |
| ③ | 去掉 lvBefore===0 判定 | 2 | B7、G-11 |
| ④ | hasteCap 零级哨兵改 3 | 1 | G-13（末级走夹紧分支而非清除） |
| ⑤ | 删除部分降级夹紧 | 1 | G-12 |
| ⑥ | 删除末级 Buff 清零 | 1 | G-13 |
| ⑦ | dashMax 改折叠公式 | 6 | B10/B16/G-16/G-21/宝箱/legacy——逐位浮点钉子 |
| ⑧ | 去掉 dashCharges 夹紧 | 1 | G-17 |
| ⑨ | 去掉 dashT/dashRe 恢复 | 6 | G-15~G-18/G-21/R-4 |
| ⑩ | 去掉 tempShield/ndUsed/meteorT 恢复 | 4 | G-21、不屈单次免死、meteorT、R-4 |
| ⑪ | rageT 误入属性投影 | 6 | C1/C2-A/C2-B RuntimeState 隔离测试 + parity 3 项（recompute 路径被快照恢复掩盖，检测面在学习路径——学习路径无恢复步骤） |
| ⑫ | OnAcquire 时机提前到投影前 | 16 | B1/B3/B12/B15、G-1/G-4、legacyLife、C3-A 交错/宝箱、parity 4 项——泉回满依赖新 maxhp 的时序约束 |

### 遗留问题与下一步

- C3 混合天赋批次（C3-A/B/C）全部完成；契约冻结的六项已批准差异全部落地。未迁移卡（multishot/pierce/orbit/regen/luck/chain/explode/thorns/lifesteal/dodge/burn 等）全部为可由 picks 重建的纯属性，按 C0 审计维持 f 重放，无运行状态混入。
- 宝箱模式键盘 1/2/3 快捷键缺陷（C2-A 发现）未修（历批任务书明示不夹带）。
- S4-D（怪物侧 StatModel 迁移、负区因子政策、RuntimeState 大规模重写）未开始，不在本批授权范围；本批的 RuntimeStateProtection 白名单机制为其提供骨架。

## D-32 Issue #112：路径特效绘制合并（2026-10-27）

### 现象（用户真机第 3 次反馈，描述非常精确）

第 10 波后，**屏幕内本来怪物就多时，攻击触发新特效的那一瞬间会掉帧**；样本是闪电链与陨石；
**后期攻速快、闪电链反复触发时会变成连续卡顿**。

「瞬间掉帧 + 反复触发即连续卡」这个组合排除了两个常见猜测：
**对象池扩容**（只会卡第一次）与 **GC**（周期性且与触发时机无关），指向「每次生成特效都要付的固定开销」。

### 测量方法演进（含一个必须记住的坑）

第一版脚本每帧重建 40 个 bolt 对象（`bolts.push({...})`）来维持数量，结果 max 波动极大（8.9 / 36 / 52ms），
**这是脚本自己在制造 GC**，数据不可信。

**正确做法：预分配对象池，每帧只切片与重置字段，杜绝测量期间的分配。**
同理，`meteors` 的 `t` 会自然衰减，若用 `length = n` 赋值会把元素变成 `undefined`，
而 `t` 衰减到负数会让半径变负、Phaser 的 arc 走向异常路径（实测单帧 3000ms+），**那一组数据整体作废**。

### 实测数据（160 敌人、6x CPU 降速、预分配无污染）

| 场景 | p50 | p95 | 判定 |
|---|---|---|---|
| 无特效 | 2.70 | 4.90 | 基准 |
| 闪电链 ×40（修复前） | 2.80 | **17.20** | 超出 16.7ms 预算 |
| 闪电链 ×120（修复前） | 2.90 | 14.80 | 同上 |
| 闪电链 ×40（修复后） | 1.70 | **9.30** | -46% |
| 闪电链 ×120（修复后） | 1.70 | 10.80 | — |
| 陨石 ×20/×60（修复后） | 1.80/1.60 | 13.90/11.30 | 原数据作废，无对比基线 |

**关键特征：p50 几乎不动，p95 翻倍。** 说明不是平均负载问题，而是少数帧被批次打断。
这也解释了为什么体感是「一瞬间」而不是「整体降速」。

### 根因

`draw.ts` 里每个特效各自走完整的 Path 生命周期：

```ts
ctx.beginPath();   // → lineStyle() + beginPath()
ctx.moveTo(...); ctx.lineTo(...);
ctx.stroke();      // → strokePath()
```

而 Phaser 的 Graphics 与 Image 走不同的渲染路径，**每次 strokePath 都要把此前累积的 Image 批次 flush 掉**。
160 个敌人已在批次里，插一条链就要 flush 一次；40 条链 = 40 次打断。

### 修复

新增两个批量方法（`PixelPainter`）：

- `polyline3(pts, color, alpha)`：所有闪电链合并为一次 `lineStyle` + `beginPath` + 多次 `moveTo/lineTo` + **一次** `strokePath`
- `meteorRing(pts, color, alpha)`：所有陨石的圆环与十字合并，同样只 stroke 一次。
  `arc` 前必须 `moveTo(x + r, y)` 断开子路径，否则会从上一条线的终点连线过来

顺带把闪电链的抖动从 `Math.random()` 改为确定性相位 `sin(time * 37 + seed)`，符合项目「表现层禁用随机」的约定。

**为什么用单批而不是按亮度分 3 档**：实测 3 个桶（对应 3 个 Graphics 对象）时 p95 为 13.3ms，
合并成 1 个桶后降到 8.1ms——**每个额外的 Graphics 对象都是一次独立的渲染 pass**。
链寿命仅 0.15s，统一不透明度与原渐隐在视觉上分辨不出。

### 验收

- parity 26 项原样通过；Vitest **389** 项、浏览器 **16/16**（含 HUD 字体尺寸断言）
- 截图核对闪电链与陨石外观与原实现一致（`output/fx-after.png`）
- **遗留**：max 仍有偶发 12~38ms 尖峰，量级小于修复前，推测与 GC 相关，本次未处理
- 真机复测待用户确认

## D-33 Combat Foundation S4-D 第一批（D1）：敌人防御属性权威迁移（2026-10-27）

依据 D0 冻结契约 `docs/pixel-rogue-S4D-D0-contract-v1.md`（v1.0），基线为上游 PR #111 合并提交 `0470f59618989c701019ff5fb34bdee0f35920ce`，分支 `feat/combat-foundation-s4d-d1-defense`。本批只切换敌人防御来源权威，不调整战斗平衡；D2/D3 尚未开始。

### 实施范围与调用链

- 调用链：`EnemyConfig → EnemyStatSources → StatModel → Enemy → CombatStatsSnapshot`。`enemyDefenseSheet(cfg)` 与 `resolveEnemyDefense(cfg)` 提供纯来源解析接口；`spawnEnemy()` 每次生成只解析一次，快照和伤害路径继续从实体读取。
- 仅迁移 `defense`、`resistances`、`tough`。配置未声明的可选字段仍不写入实体；已声明的抗性映射独立浅拷贝。`getEnemyCombatStats()` 签名、默认值和快照语义不变。
- 五个 D1 文件：新增 `src/game/core/EnemyStatSources.ts` 与 `src/game/core/StatKeyedMap.ts`；修改 `src/game/core/EnemySystem.ts`、`src/game/core/StatSheets.ts`；新增 `tests/s4d-d1-enemy-defense.test.ts`。`StatSheets` 保留原 `resolveKeyedMap` 导出，四类攻击侧映射未迁移。
- `StatKeyedMap` 承载通用逐 key 解析，抗性继续使用 `resistance` 类型化族，不硬编码 fire/lightning。属性解析不进入每帧更新、碰撞或伤害结算。

### Q1/Q2 边界与行为保持

- **Q1**：负 `defense`、`tough` 或任意抗性由 StatModel 路径抛 `RangeError`。第一轮独立复审发现显式 `fire: undefined` 会被通用 `resolveKeyedMap` 的 `?? 0` 变为 `fire: 0`，使 JSON 从 `{}` 变成 `{"fire":0}`；修复在 `EnemyStatSources` 权威边界先检查抗性值，`undefined`、`null`、NaN、Infinity 等非法值抛 `TypeError`，不改变通用映射解析器既有行为。有效 `0` 保留为显式键和值。
- **Q2**：合法 `resistance > 0.75` 与 `tough > 0.6` 在来源层不裁剪；原上限仍只由 `DamageSystem` 消费点应用。
- 验收覆盖五类敌人与精英形态、可选字段键集合、配置/实体/快照映射隔离、普通/物理/火/雷/真实伤害、临时 `tough=0.2` 的物理 100→80 与真实 100→100，以及强制/自然抽取 RNG 次数。精英防御值不变；brute 物理 11→7、shooter 雷伤 10→7、bomber 火伤 10→6。
- 生成 RNG 次数保持强制类型首试/五次重试 4/8 次，自然抽取首试/一次重试/五次重试 5/6/9 次；精英倍率、伤害快照时机、受伤 HP 与原版 Parity 均未改变。

### 独立复审与验证

- 第一轮独立复审发现显式 undefined 抗性归零和真实生成入口负值拒绝覆盖不足；以上已在来源边界和真实 `spawnEnemy()` 测试中修复。第二轮独立复审结论：P1=0、P2=0。
- 新增 D1 测试 21 项；全量 Vitest **432/432**，Parity **26/26**，Typecheck 与 Build 通过，Playwright **16/16**（第一轮独立复审运行）。构建有 Vite chunk 大于 500 KB 提醒，不影响构建成功。
- D1 已完成并等待最终交付复审；**D2 与 D3 尚未开始**。
- 敌人侧无属性重算入口，D1 不引入 RuntimeStateProtection 快照/恢复机制；D3 仅进行运行状态边界与不变项验收，不照搬玩家侧重算保护骨架。

## D-34 Combat Foundation S4-D2-A：敌人生成属性权威迁移（2026-10-27）

依据 `docs/pixel-rogue-S4D-D0-contract-v1.md` FROZEN v1.0，D1 已由 PR #114 合并；本批基线为上游 `2cd1a51572dfbbdebf44b6ea00fdf020da2c17b9`。D2-0 接口审计和设计复审见 `docs/pixel-rogue-S4D-D2-interface-review.md`。

### 权威来源与不变项

- `EnemyConfig → EnemyStatSources.resolveEnemySpawnStats → StatModel.resolveStats → spawnEnemy → Enemy`：每次生成一次解析 `maxHp`、`attack`、`moveSpeed`；当前 HP 只在新实体生成时初始化，不因其他生成或属性解析恢复受伤值，不新增每帧解析。
- 保持 IEEE-754 左结合：HP 的 final 为 `[hpScale, lvlPow, elite?8:1]`；攻击为 `[dmgScale, elite?1.5:1]`；速度为 `[elite?0.8:1, speedJitter]`。不合并倍率、不改 percent，`lvlPow` 只作用于 HP。wave 3、等级 10 精英 brute HP 为 `750.2684799999998`，预组合反例为 `750.26848`。
- `spawnEnemy` 在位置抽样后按原顺序抽取 jitter 并传给纯解析器；自然类型抽取、位置尝试、jitter、seed、shootCd 的 RNG 次数和序列不变。首试强制/自然分别 4/5 次，自然一次重试 6 次，五次位置尝试强制/自然分别 8/9 次。
- D1 防御属性、实体可选键形状、四类攻击增伤的原有条件展开、`r`/`xp` 原式不变；射手发射和自爆引爆快照、接触伤害实时读取的时机不变。

### 验收与批准边界

- D0 §8.3 D2-01～28 及子项验收通过：`tests/s4d-d2a-enemy-spawn.test.ts` 覆盖生成矩阵、浮点关联、RNG、受伤状态、发射快照和燃烧到期；`tests/s4d-d2a-acceptance.test.ts` 补充等级 1 冻结字面量、真实伤害与运行状态、四层燃烧来源到消费及精英血条绘制。`tests/parity.test.ts` 保持原有 26 项和排除范围；相关既有战斗与近战测试保留。
- 已批准 D2-A 非法生成输入快速失败：负基础属性与不合法 final 抛 `RangeError`，传至 StatModel 的非有限值抛 `TypeError`，合法有限输入计算溢出抛 `RangeError`；例如负无穷等级先变成零倍率，再因 final 不大于零抛 `RangeError`。这是生成期行为与旧算术结果/失败时机的已批准差异；不改变 StatModel 校验，不自动修复或夹紧非法值，也不扩大到 D2-B 政策。
- 最终代码验收时 Vitest **478/478**、Parity **26/26**、Playwright **16/16**、Typecheck 与 Build 通过。构建仍提示 chunk 超过 500 KB。既有 G-18 在一次独立复审全量运行中偶发失败，后续全量与多轮聚焦复跑通过；本批全量通过，原因未确认，作为 P3 观察保留，不宣称已修复。
- D2-B 的四类攻击增伤来源权威迁移、公共键控族扩展与特殊键政策尚未实施，也未获得全部独立授权；不修改 `DamageSystem`，不进入 D2-B/D3。

## D-35 Combat Foundation S4-D2-B：敌人攻击增伤权威迁移（2026-10-27）

上游 PR #115 已合并 D2-A；本批基线为 `d2fa35cc43dce6b9c41cf00627dd61c69a24c7c7`，沿用 D1/D2-A，不重新实现。依据 D0 冻结契约、D2 接口审计及 `docs/pixel-rogue-S4D-D2B-B0-design.md`。D-34 保留 D2-A 当时的历史状态，不代表本批当前状态。

- 实际调用链：`EnemyConfig → EnemyStatSources.resolveEnemyAttackBonuses → StatModel / StatKeyedMap → Enemy → CombatStatsSnapshot → DamageSystem`。StatModel 是生成来源解析权威，DamageSystem 仍负责最终乘区消费与校验；四区独立，global 不预乘 attack，不改公式。
- 正数及 ±0 用 base、负数用 base=0 加有序 flat，-0 保号；-1 合法且消费倍率为零，有限 -1.1 来源解析成功、实际消费时才抛 `RangeError`。配置、实体与快照的映射独立单层拷贝；合法可枚举 Symbol 键保留，自有可枚举 `__proto__` 拒绝。
- 用户批准的差异：非有限、非数字、非法映射容器和非法映射项在生成期抛 `TypeError`，异常类型和时机可与旧展开不同；getter/Proxy 不保证完整副作用兼容。公共 `StatKeyedMap` 用自有键判断修复 modifier-only `constructor`/`toString`，保留公共 nullish → 0；敌人来源单独严格校验。
- 正常配置的 RNG 次数和序列、IEEE754 左结合、实体可选字段形状及射手发射/自爆引爆/接触实时读取的时机均保持；不改变 D1、防御公式、r/xp、玩家 S4-C 或 D0 契约。
- 生产文件：`src/game/core/StatModel.ts`、`StatKeyedMap.ts`、`EnemyStatSources.ts`、`EnemySystem.ts`。测试及配置：`tests/s4d-d2b-enemy-attack.test.ts`、`tests/s4d-d2b-b2-shape.test.ts`、`tests/browser/d2b-acceptance.spec.ts`、`playwright.config.ts`。
- B0 最终复审通过并获用户政策批准；B1 首次复审一项 P2 覆盖缺口，补充真实配置到战斗链路测试后复审通过；B2 独立复审通过。B2 Vitest 518/518、Parity 26/26，用户提供的独立复审记录最终配置 Playwright 一次性 17/17（core-ui 16、production 1），含生产自然首波；证据和可核对边界见 `docs/pixel-rogue-S4D-D2B-B2-acceptance.md`。
- 限制：性能采样缺同环境历史版本基线；浏览器普通 `console.error` 未独立收集，其他浏览器、移动实机及高波自然试玩未全部验证。`DamageSystem` 对缺失的原型同名键读取继承属性是独立后续事项，本批未修复；Vite 主 chunk 超过 500 kB 为既有构建警告。

## D-36 DamageSystem 原型键修复与数值系统图解（2026-10-28）

- 基于上游已合并的 S4-D2-B PR #116。`DamageSystem` 的 `resistances`、`typeDamageBonus`、`formDamageBonus` 和 `skillDamageBonus` 改为按 `Object.hasOwn` 读取映射；未配置的 `constructor`、`toString` 等原型链同名键按中性 0 处理，显式 nullish → 0 规则保持；四乘区公式与顺序不变。
- 新增 `docs/combat-numerics-explained.html`：可离线打开的可视化介绍，包括固定/百分比/final 属性计算、四乘区伤害演示、护甲曲线、怪物波次/等级成长、公式库及常见误区；保留旧版 `docs/combat-numerics-explained.md` 参考。
- 新增 `docs/combat-numerics-agent-guide.md` 提供开发者模块/接口速查、扩展伤害类型和新怪物的步骤，`AGENTS.md` 建立阅读指引。
- 按用户要求优先推进底层开发：**本批未新增测试、未执行 Vitest/Parity/Playwright 或完整验收**，后续集中验证；本记录不宣称测试通过。

## D-37 怪物数值强化 v1（2026-10-28）

- 防御补充：五种敌人配置各自护甲与静态抗性；已声明护甲在生成时经 StatModel 叠加 `min(24, max(0, wave - 8) * 1.2)`，精英继承同种护甲，不影响缺省字段和 RNG。
- 前期节奏补充：玩家自动索敌 130、基础弹速 260、弹丸寿命 `130 / projSpeed`；从出生点瞄准，末帧按剩余时间移动并检查碰撞。穿透/弹射仍走原路径。史莱姆速度 55，射手第 4 波解锁；射手追击、后撤、开火范围与弹幕参数不变。16 个方向的索敌边缘命中、穿透/弹射和解锁已做受控测试。

- 按用户授权调整五种怪物基础属性、波次攻击成长、精英生命与攻击倍率；生命成长、等级修正、速度扰动及伤害公式不变。
- 第 8/15/25 波切换普通怪权重，仍先过滤解锁并保持 ETYPES 顺序和原有随机调用；最低生成间隔 0.32，射手射击间隔 2.0，精英仍固定 brute。
- parity 参考脚本按本任务授权同步数值、权重和节奏，不扩大排除范围；本任务没有 Issue 编号。波 8 全天赋、种子 408 的首次分叉位于第 565 tick：双方第 564 tick 随机调用均为 444 次、玩家 HP 150、护盾 1、临时护盾 0、韧性 0.1，敌人和弹丸状态一致。射手弹丸原始攻击 16.62 被护盾抵挡，双方生命损失均为 0；生产侧的 Issue #43 护盾破碎反震击杀残血蝙蝠，旧版参考侧缺少该机制，导致后续随机流分叉。参考侧补齐同一机制后，严格 parity 26/26 通过。
- 更新 game、S4-D2-A、S4-D1 和 S4-D2-B 的旧数值断言，保留左结合、等级修正、状态独立和 RNG 验证，并在真实生成路径覆盖权重阶段边界与解锁。严格 parity 场景对怪物防御临时中性化，使用独立真实管线断言验证新防御和物理、火、雷、真实伤害。节奏调整后全量 Vitest 557/557、TypeScript 检查与生产构建通过。本轮自然试玩及浏览器验证未进行；Vite 主 chunk 超过 500 kB 的提示仍在。
## D-38 属性发放限幅与单次强度下调（#134 方案 B，2026-10-29）

- 问题（Issue #134）：`attrPicks` 有两个直写点（`WaveSystem` 基础额度与 `enterRest` 宝箱折算）互不设限，21 波起单波最多 7 次属性选择；一局约 120 次属性对 8 次天赋（15:1），且攻击单次 +5 对基础 11 是 +45%。用户体感「属性成长压过天赋」。
- 实施（方案 B：压次数 + 降单次强度；未做 C 的天赋数值锚点与单项上限）：
  ① 新增 `grantAttrPicks(n)` 统一发放入口与 `ATTR_WAVE_GRANT_CAP = 3`（单波**新增**合计上限），基础额度、普通/精英宝箱折算全部改走该入口；`attrPicks` 仍累加（未用完留到下次的既有语义不变），换波清零 `attrGrantedThisWave`。
  ② 基础额度改 `attrPicksPerWave`：1-10 波 1 次、11 波起 2 次（故意不给 3，留余量给宝箱），一局基础 60→50 次。
  ③ 单次强度：攻击 +5→+2（+45%→+18%）、生命 +15→+10。稀有度倍率、其余属性、怪物侧数值均未动。
  ④ 宝箱折算被截断时飘字「宝箱 +N 次属性（本波已满）」。
- 量化预期：一局属性选择 ≈120 → ≈75 次（基础 50 + 宝箱补足 ≤25）；全点攻击白档总量 ≈600 → ≈100+ 稀有度浮动，第 3 波 TTK 影响有限（第 3 波前至多 1 次基础发放）。**本条为静态推算，真机体感待用户试玩反馈。**
- 测试：`s1-attribute-dispatch.test.ts` 适配次数表（60→50）与攻击白/金档（2/6）；新增限幅 describe（单波合计封顶、非法输入拒绝、开局发放与换波清零、宝箱折算满额飘字链路）。
- 遗留：③/④ 的叠加上限（issue 建议第 4 条）与天赋数值锚点（第 5 条）留待真机反馈后再裁决。

## D-39 开局冻结与基础冲刺（#136/#137，2026-10-29）

- **#136**：v44 的开局天赋面板沿用了局中升级「非暂停」语义，导致选天赋时怪已在打人。新增 `GameCore.startTalentPending`：`startGame()` 置位，`step()` 在「置位且 bpMode=level」时整体跳过 `update`（模拟全冻结），`chooseSlot` 成功后清除；局中升级/报告/熔炉非暂停不变。resetGame 同步清位。
- **#137**：docs/talent-pool-design-rules.md 前提共识「共享基础动作（冲刺/受伤/拾取）」在 S2 漏落地——dashLv 无任何来源可到 1，机动轴（充能/距离）形同虚设。修复：`statBase()` dashLv 0→1（冷却维持 dashMax 2.4s），疾影步语义变为「在其上每级再 −0.4s」（首级 dashMax 2.0 与旧解锁序列逐位一致）。
- **基线更新依据：Issue #136/#137**（用户实测反馈 + 2026-10-28 已确认的设计前提）。改动面：
  - parity：`stripS2Only` 与逐卡对照两处对 dashLv 双侧归一（v8 为疾影步解锁、开局 0，刻意分叉）；新值由 s2-shooter-pool 新 describe 与 balance-baseline 快照咬住。
  - balance-baseline 夹具经 `UPDATE_BALANCE_BASELINE=1` 再生成，diff 仅 `dashLv: 0→1`。
  - game.test dash 用例改写为「开局即可冲刺，充能/冷却机制照旧咬住（144 帧充能）」；
    s4c-c3-baseline B10/B11、s4c-c3c-runtime G-15/16/17/19/21/宝箱入口、s4c-recompute-audit、
    touch-input：dashLv 期望统一改为「基础 1 + 疾影步级数」；G-19 的「失去疾影步无法触发」
    旧断言作废，改为「基础冲刺仍在、重学降 dashMax」。
  - e2e：新增共享助手 `tests/browser/e2e-helpers.ts#dismissStartTalent`（开局面板冻结后
    所有 spec 必须先消费开局天赋）；touch.spec 冲刺按钮用例改为「开局即出现」；
    tooltip 用例的 `#stat-combat` 点击改 force（模拟运行中数值刷新导致 stable 检查不满足）。
- 验证：tsc ✓；vitest **674/674（35 文件）**；build ✓；core-ui Playwright **16/16**。
- 遗留：真机体感待确认（开局冲刺冷却 2.4s 是否合适；疾影步在 #137 后定位为纯降冷却档）。

## D-40 平衡止血 1/2：移除 lvlPow（2026-10-29）

- 依据：`docs/damage-rework-coordination-v1.md` §4-A 第 1 条「`lvlPow` 移除（已定）」；用户 2026-10-29 批准「先删 `lvlPow` + 精英 HP ×3.5」两批止血方案。分支 `feat/balance-ttk-v1`。
- 改动：`EnemySpawnContext` 删除 `playerLevel`；`resolveEnemySpawnStats` 删除 `lvlPow` 与 `level` final 修饰符，怪物生命成长由 `hpScale` 独占；`spawnEnemy` 不再传 `player.lvl`；`ProgressionSystem` 注释同步（等级只剩属性稀有度档位与 HUD）。
- 影响：采样等级 8/16/32/39 下，第 5/10/20/30 波怪物生命分别下降约 3%/7%/15%/19%；攻击、速度、精英倍率与随机调用次数不变。等级不再通过「拾取效率 → 等级 → 怪物血量」反向提高难度。
- 测试适配（非新增）：`tests/s4d-d2a-enemy-spawn.test.ts` 的浮点顺序用例因 `lvlPow` 移除后波 3 不再产生分组差异，改用波 5 并更新期望 `656.4849199999999` → `782.6`；`playerLevel` 非法输入断言随输入一并移除；`tests/balance-baseline.test.ts` 删除仅供 `lvlPow` 使用的 `SAMPLE_LEVELS`。
- **未重算** `tests/fixtures/balance-baseline.json`：其 `enemyPressure` 数值已过期；按 2026-10-29 验证标准留待授权测试批次统一更新。
- 验证：`npm run typecheck`、`npm run build` 通过（Vite 主 chunk >500 kB 为既有提示）。按同日验证标准**未运行 Vitest / Playwright**；parity 的 v8 对照含 `lvlPow`，预期失效。

## D-41 平衡止血 2/2：精英生命倍率 7 → 3.5（2026-10-29）

- 依据：用户 2026-10-29 批准的止血方案。范围为**只降生命**，攻击保持 ×1.6——降低倍率已缩短输出窗口，同时削攻击会双重削弱精英的存在感（复核意见，已采纳）。
- 改动：`resolveEnemySpawnStats` 的 elite final 修饰符 `7 → 3.5`；波次曲线、护甲、攻击、速度、半径、经验均未动。
- 量化（`output/balance-model.mjs`，单目标理想输出、未计走位与换目标）：第 5/10/20/30 波精英 TTK 由 34.6/32.8/25.0/39.0 秒降到 17.3/16.4/12.5/19.5 秒。该区间是**「已移除 lvlPow、仅变精英倍率」的隔离效果**；若与 v45 现状（含 lvlPow）对比，累计为 36.7/35.8/29.9/49.4 → 17.3/16.4/12.5/19.5。`55a8d68` 的提交信息记的是隔离区间，累计口径以本行为准。
- **未解决**：波次清场时长几乎不受影响（第 30 波约 113 秒 → 仍约 113 秒），因为它由普通怪总有效血量决定。曲线批次（`slope` / `over²` / 护甲成长）与配额 210 均未在本批实施。
- 测试适配：`s4d-d2a` 浮点顺序用例期望 `782.6` → `391.3`（分组反例同步改为 `×3.5`）。
- 验证：`npm run typecheck`、`npm run build` 通过。按 2026-10-29 验证标准未运行 Vitest / Playwright；`tests/fixtures/balance-baseline.json` 的精英相关数值未重算，留待授权批次。

## D-42 法师职业纵切（S3，2026-10-29）

- 背景：设计定稿在 `docs/talent-pool-design-rules.md` 附录 B（18 张卡 + 元素状态/共振/反应/充能条）。交付范围 = 与射手 S2 同规格的完整纵切（施法系统 + 元素 + 充能条 + 18 张卡 + 开局职业选择 + 图鉴分组）。**数值全部为占位，未配平**（用户裁定：等属性系统整体定完再统一配平）。
- 新增文件：`src/game/data/mageBalance.ts`（法师全部系数）、`src/game/data/talents/mage.ts`（18 张卡 + 元素映射 + 3 个变体组）、`src/game/core/MageSystem.ts`（施法状态机/充能/值型护盾/相位/镜像/星陨路线）、`src/game/core/ElementSystem.ts`（印记、共振、三反应、闪电链、元素 DoT）、`src/game/core/ElementMath.ts`（纯计算层）。
- 卡名映射（强制）：烈焰印记→**炽焰印记**、冰霜之力→**霜寒之力**、雷霆连锁→**闪电连锁**、广域法印→**广域符印**。旧表保留且排在 `UPGRADES` 前——`upCounts` / 图鉴 id `t:<名字>` / `UPGRADES.find` 都以卡名为键，同名会让两套机制共用计数器。
- 结构决定：①法师运行态全部放 `GameCore`（`recompute` 会 `Object.assign(player, statBase())` 重建 Player）；②`Enemy` 元素字段为**可选 + 施加时才物化**（射手路径下永不出现，parity 实体形状不变）；③新元素系统与旧 `burn`/`frostLv`/`chain` 完全分离（旧 `frozenT` 与新 `elemFrozenT` 两套并存）；④`CombatSystem` 不 import `MageSystem`，打断/相位/镜像经 `GameCore` 方法引用回调，避免运行时循环；⑤`DamageSource` 新增 `cast`/`element`；⑥`damageTypes` 新增 `frost`（resistance 策略）。
- 充能条语义：调和附录 B #12（"每 3 次施法第 3 发"）与 §4.5（"满条依次结算"）为——**每第 3 发施法就是满充能发**，循环轴 4 张卡全部作用于第 3、6、9… 发。
- 本批接手后的修复（交接报告未覆盖或未运行时验证的缺陷）：
  1. `AttackSystem.updateAttacks` 未按职业门控 → 法师同时发射魔弹（实测 8 秒 `dmgBy.bullet=112`、`cast/meteor=0`）。改为 `prof !== "mage"` 才进入发射段；环绕飞刃等共享机制不受影响。
  2. 星陨落点没有提前量 → 敌人 0.8 秒预警内走开必打空（实测 `dmgBy.meteor=0`）。新增 `mageBalance.meteorFall=0.8`，落点按「敌人在落地时长内朝玩家移动」估算；绘图预警圈同步读同一系数。
  3. `GameUI.DMG_NAMES` 未登记 `cast`/`element` → 波末报告按标签键遍历，法师主要伤害整行消失（合计仍包含）。补「🔮法阵」「✹元素」。
  4. 元素 DoT 不走 `hurtEnemy`，漏掉「冻结目标受任意伤害 +10%」。`applyElementDot` 显式乘 `elementDamageMultiplier(e, "fire")`。
  5. 法阵预览圈固定按非满充能半径绘制，三连聚爆时与实际落点半径不符。预览改按「下一发是否满充能」取半径。
- 基线影响（按 2026-10-29 裁定：**不跑测试、不补基线**，留痕待授权批次）：
  1. `tests/codex.test.ts` 的 `TALENT_TOTAL` / `UPGRADES.length` 由 55/56 → **73/74**；
  2. `tests/balance-baseline.test.ts` 快照键集合新增 18 张卡，需 `UPDATE_BALANCE_BASELINE=1` 重建；
  3. `tests/parity.test.ts` 的 `dmgBy` 逐字段对照新增 `cast`/`element`，需照 `takeMelee` 先例摘除并单独断言。
- 验证：`npm run typecheck` ✓、`npm run build` ✓（chunk >500KB 为既有告警）。e2e 模式受控验证（**未跑 Playwright**）：法师开局选卡与施法（`cast=264`、`element=9.8`、无魔弹）、星陨（`meteor=144`）、受击打断（windup→idle）、相位（传送 80px、10s CD、本次伤害规避）、镜像（残影 + 1s 虚影、虚影免伤）、值型护盾（20 打 50 盾全额吸收；40 打 30 盾剩 10 掉血）、充能条第 3 发授予 12% 生命护盾；射手路径无回归（仅 `bullet`、无元素字段、HP 100）；图鉴「射手 0/18、法师 2/18」；控制台零报错。
- 未做（延后）：数值配平；熔炉仍走旧表（新池三档恒空，`melt()` 返回 null）；战士池；通用池 4-6 张；图鉴「已退役」文案；移动端法师 UI；自然长局试玩。
- 解释性决定（可推翻）：相位找不到落点时本次伤害照常结算、只给 0.5s 无敌；镜像为受击时触发；回响可叠层但总量 ≤25% 最大生命；雷共振=本次连锁多跳 1 + 跳跃距离 ×1.5；凝冰持续 5s；多重陨星固定 2 颗；`castDamageMul=1.2`、`castRange=260px` 为三职业总量对齐用的占位。

## D-43 法师属性口径与施法手感（2026-10-29）

- 来源：用户试玩星陨路线后的两条反馈——①属性升级显示「攻击」，但法师伤害是元素口径；②前摇在移动/不移动时都不明显，而「这游戏不可能不移动」。用户裁定：**职业化属性池**（选项一）+ **站定加成**（选项一）。
- 根系诊断：属性池仍是射手形状——「攻速」(fireRate) 只被魔弹读取、「射程」(attackRange) 法师用固定 `MB.castRange`，两者对法师都是**白给卡**；真正影响法师的「范围」(area) 在 #135 被移出面板。前摇的移速惩罚只作用在抬手 0.15s（占周期 27%），而玩家真正的移动是冲刺，冲刺直接取消施法——前摇既不可感也无决策价值。
- 实施：
  1. `data/stats.ts#statBase(prof)`：法师 `fireRate = 1 / castCycle ≈ 1.82`、`attackRange = MB.castRange = 260px`；其余字段三职业共用。`GameCore.resetGame(prof)` 先定职业再重建 Player；`applyTalentStatProjection` 新增 `prof` 参数（默认射手），两处调用（recompute / learnTalent）传 `this.prof`。
  2. `MageSystem`：`mageWindup` / `mageInterval` 按 `fireRate` 同比缩放（下限保护 0.05）；`findDensest` 改读 `p.attackRange`；站定判定二版（用户第三轮反馈「临近完成急停」）：放弃「起手锚点 + 全程位移」判定，改为 `mageLastMoveAt` 时间戳——前摇**最后 `steadyHoldRatio=0.4`** 保持静止即算站定（基础 0.35s → 0.14s），伤害 ×`steadyDamageMul=1.5`、半径 ×`steadyRadiusMul=1.25`；过载的额外一发同享站定加成。删除 `mageBalance.windupMovePenalty` 与 `PlayerSystem` 的移速惩罚。
  3. 表现：角色脚下「吟唱读条」= **横条**（18×3px，位于冲刺充能格 y+10 上方 y+6），站定青 `#57e6ff` / 移动橙 `#ff9a3d`。首版是环，实机反馈与法阵圈/护盾圈/冲刺格堆叠太花，改为横条，不再叠加任何环形；法阵落点圈在站定态变青并按 ×1.25 预览，与 detonate 实际半径同源。
  4. 属性池：`AttrDef` 新增 `prof?`（职业专属候选）与 `labels?`（职业显示名）；法师「攻击→元素伤害」「攻速→施法速度」「射程→施法距离」，新增法师专属「范围」(area, +5%)。`AttrChoice` 增加解析后的 `label`，UI 不再直接读 `def.label`。
  5. 属性统计页按职业切换：法师显示元素伤害 / 法阵伤害 / 施法速度 / 施法距离，隐藏魔弹、穿透、弹射条目。
  6. 顺带（用户第二轮试玩）：冲刺充能指示由菱形小点改为**无边框小格条**（5×3 实心格、间距 2px：亮青=可用、暗色=冷却、下一格按 `1 - dashRe/dashMax` 从左填充），位置下移到 `y+12`，与吟唱读条（`y+6..10`）共用角色脚下这一列。设计迭代：初版菱形 → 带边框小格 → 无上下边框实心格（用户明确要求去掉边框；边框版会读成一条独立短线）→ 宽度 7→5（用户反馈「比原来肥」）。
  7. 顺带（同轮）：修复飘字重叠——伤害数字在 `e.y-e.r-2`、机制标签在 `-6`，8px 字体下必然叠死。`addText` 生成时按现有飘字错位（同列 x 差 <18px 时上移 9px，最多 4 层）；并删除每 0.55 秒在落点刷新的「法阵」飘字（命中反馈由圈/音效/震屏承担）。错位只读 `texts` 位置，不消耗随机数、不影响战斗数值。
  8. 修复「镜像残影不吸引仇恨」（用户实机反馈）：旧实现残影生成在玩家坐标且 `hp=1`，而触发条件正是被贴脸打中——生成当帧即被同一敌人打碎，仇恨转移从未发生。现改为：残影生成在「垂直于玩家→最近敌人」方向 36px 处（`mirrorDecoyOffset`），存活 `mirrorDecoyDuration=3s`，**不再因接触破碎**（删除 `mirrorDecoyHp` 与 EnemySystem 的接触扣血块）；半透明玩家贴图绘制，读作「假体」。射手的风筝距离与自爆者的引爆判定改用当前目标（无残影时即玩家，行为逐位不变）。受控实测：敌人从 46.9px 外追到残影脚下（0.2px），到期后才回头（0.1px 贴身）；虚影免伤/免碰撞不变。
  9. 吟唱读条标记的四轮迭代（用户逐轮反馈）：①两条常驻竖线（43% 打断 + 60% 急停）→ 担心新玩家看不懂；②轮流显示 → **实测不可用**：43%→60% 只有 0.06s，第二条线出现时已经停不下来；③急停线常驻 + 锁定外框闪 0.12s → **实机反馈闪光晃眼、看不清急停线过没过**；④最终：**只保留 60% 常驻急停线**（暖色 `#c8a06a` @0.7、内槽 3px），**删除一切闪烁/高亮**，打断窗口不做视觉提示、靠操作手感掌握。开局职业副标题由「范围 · 时间门控」改为「范围 · 站定增伤」。
  10. 站定判定重构（用户第三轮）：旧「起手锚点 + 全程位移 ≤10px」不可能在移动中达成，改为 `mageLastMoveAt` 时间戳 + `steadyHoldRatio=0.4`——前摇最后 40%（基础 0.14s）保持静止即站定，支持「边跑边施法、临近完成急停」。读条变青的时刻 = 判定生效的时刻。受控实测：静止 0.15/0.2s→180，0.05s→120；自然流程（前 0.2s 移动 + 后 0.18s 静止）第 23 帧引爆得 180。
- 基线/测试影响（按 2026-10-29 裁定不跑测试、留痕）：`tests/s1-attribute-dispatch.test.ts` 中「范围不在 ATTR_DEFS」的断言会过期；`rollAttrChoices` 新增可选 `prof` 参数（默认射手，既有调用与断言不变）。留待授权测试批次处理。
- 数值：`steadyDamageMul=1.5`、`steadyRadiusMul=1.25`、`steadyHoldRatio=0.4` 均为占位（首版 1.2/1.2 因「前期不明显」上调），随配平批次统一调整。
- 验证：`typecheck` ✓、`build` ✓。受控运行（e2e 模式，未跑 Playwright）：法师 `fireRate=1.818`、`attackRange=260`；40 次属性掷骰同时出现「元素伤害 / 施法速度 / 施法距离 / 范围」，且不再出现「攻击 / 攻速 / 射程」；射手池仍为「攻击 / 攻速 / 射程」且无「范围」；站定与移动的同一发伤害为 180 vs 120（玩家伤害置 100、敌人防御/抗性清零，1.5 倍）；施法速度 +50% 使间隔 0.2→0.133s；射手运行仅 `bullet` 伤害、无元素字段；控制台零报错；截图确认横条读条与落点圈可见。
- 遗留：站定加成的实机手感（0.35s 是否站得住、+20% 是否有吸引力）待真机体感；属性系统整体结构仍后置。

## D-44 法师配平 v1：星陨路线（2026-10-29）

- 背景：v47 提交（`066bf2e`）后用户选择「配平」。机制已齐，数值仍为占位；本轮只处理最明确的量级错误——**星陨路线比不选它还弱**。
- 量化（玩家 base damage 11、无属性点）：
  - 基础法阵：`11 × castDamageMul 1.2 / castCycle 0.55 ≈ 24 DPS`（对单目标，实际为 AoE）。
  - 旧星陨（L1）：`11 × 2.5 / 3.0 ≈ 9.2 DPS`——星陨整体替换主施法，等于选卡后 DPS 掉到 38%。
  - 旧多重陨星（L2）：两颗都砸同一落点，同目标双倍，约 18.3 DPS，仍低于基础路线。
- 改动（数据值 / 应用范围 / 前后对照）：
  1. `meteorInterval 3 → 2.0`、`meteorDamageMul 2.5 → 4.0`。L1 单目标 `11 × 4 / 2 = 22 DPS`，与基础 24 DPS 同量级；陨星有 0.8s 预警且会被走位躲开，单体略低是合理的交换。
  2. 多重陨星改为**分群落点**：`findDensestPoints` 按局部密度降序、并要求与已选点相距 ≥ `meteorMinSep=70`；场内只有一个敌群时只落 1 颗，**不再对同一目标双倍**。L2 的收益是覆盖更多敌群，而不是单体翻倍。
  3. 星陨路线的节奏反馈（用户实机「为什么看不到读条」）：该路线没有前摇，`castPhase` 恒为 idle；在角色脚下同一条位置新增**紫色冷却条**（`1 - meteorT/meteorInterval`），填满即落星。同时修复「选卡时正在读条 → 切到星陨后 castPhase 卡在 windup」的残留状态（进入路线B 时清零）。
- 预期体验：星陨前期不再「打不动」；单目标与基础路线持平，群体时靠分群覆盖取胜；L3 元素残域仍是区域控制。
- 回退：两项系数都在 `data/mageBalance.ts`，改回 3 / 2.5 即恢复旧行为；分群逻辑在 `MageSystem.findDensestPoints`，可退回单点 + 固定角度偏移。
- 验证：`typecheck` ✓、`build` ✓。受控运行（e2e 模式，未跑 Playwright）：L1 单陨星命中 44 伤害（= 11 × 4.0）、周期 2s；L2 对两组敌人（相隔 200px）落点为 2 颗、相距 185px；数组落点与伤害均符合预期。
- 未做：施法周期 0.55s、法阵系数 1.2、站定 1.5、元素层数/反应、充能轴、护盾与脱离数值均未调，等真机反馈再动；本轮未改怪物侧数值。

## D-45 开发者作弊面板（仅 DEV，2026-10-29）

- 需求：用户需要随时学习任意天赋做测试，不想等波次发放；要求「若风险大/工作量大则放弃」。
- 实现：`src/ui/DevPanel.ts`，`GameScene` 仅在 `import.meta.env.DEV` 下实例化；F2 开关。功能：按职业分组列出全部 74 张卡并显示 `已学/上限`，点击即学；「属性 +5」直接加 `attrPicks`；「重开本局」走 `startGame(core.prof)`。
- 边界（有意为之）：面板走 `core.learnTalent()`（属性投影/图鉴/upCounts 都是正常路径），但**绕过 `canOffer`**——职业、前置、互斥、变体组都可被绕过，可组合出正常流程拿不到的状态；不校验属性次数上限。这是测试工具的用途，不是玩法缺陷。
- 生产安全：`import.meta.env.DEV` 为 false 时既不实例化也不加载入口；生产包不含面板与 F2 监听，符合 AGENTS「生产不得暴露控制接口」。
- 验证：`typecheck` ✓、`build` ✓；dev 构建（5174）实测 F2 打开、点击「星陨」计数 0/1 → 1/1。
- 修复（同轮反馈）：①关闭面板时误调 `dispose()`，把 F2 监听一起摘掉导致只能开一次——拆成 `close()`（只关 DOM、保留监听）与 `dispose()`（场景销毁）；②正常游玩选卡不会刷新列表——面板打开期间每 400ms 比对「已学数量签名」，变化才重绘（保留滚动位置）。重复选择不会出问题：`learnTalent` 按 `upCounts >= max` 拒绝，满级卡在面板里置灰、点击无效；旧表卡 `max>1` 可继续升级，属既有设计。
## D-46 镜像残影改回受击位置生成（2026-10-29）

- 用户反馈：假体应该在**受击的地方**生成，而不是在周围挑一个偏移点，更符合逻辑。
- 改动：`triggerMirrorDecoy` 直接使用玩家当前坐标（受击点），删除 `mirrorDecoyOffset` 与 `decoyAngle`（垂直侧方 36px 的取点逻辑）。残影仍是 3 秒限时仇恨源、不因接触破碎；虚影 1 秒免伤/免碰撞不变。
- 因果：v47 之前「仇恨不转移」的真正原因是 `hp=1`（生成当帧即碎），不是位置；v47 把耐久问题修掉后，位置可以回到最直观的受击点。
- 受控实测：残影坐标与受击点完全一致；玩家后撤 40px 后，敌人从距残影 30px 追到 0.7px，与玩家保持 39.3px；残影存活满 3 秒。
- 边界：假体与玩家同点时（无敌帧内玩家未移动）视觉上会重叠——这是预期表现，1 秒内脱离即可看到假体留在原地。

## D-47 冲刺格横向抖动修复（2026-10-29）

- 现象（用户长期观察）：左右或斜向移动时，角色脚下的冲刺格左右摆动；正上/正下移动不抖。
- 根因：居中用的是 `Math.round(player.x - pw / 2)`。冲刺格 1 格时 `pw = 5`（奇数），`pw/2 = 2.5` 是半像素——相邻帧 `round(x − 2.5)` 的偏移在 −2/−3 之间跳变，产生 1px 横向抖动。角色贴图宽为偶数，`round(x − w/2)` 等价于 `round(x) − w/2`，偏移恒定，所以角色本身不抖；纵向偏移是整数（`+6` / `+12`），所以纵向不抖。
- 修复：统一为「先取整玩家坐标，再减**整数**偏移」——`Math.round(player.x) - Math.floor(width / 2)`；施法读条、陨星冷却条、冲刺格三处同步改用该模式（偶数宽度时与旧写法逐像素一致）。
- 验证：`round(x − 2.5) − round(x)` 在 x 的小数部分跨越 0.5 时由 −2 跳到 −3；新写法恒为 −2。`typecheck` ✓、`build` ✓。

## D-48 多重陨星单目标补齐（2026-10-29）

- 用户反馈：选了「多重陨星」后，面对单个敌人仍只落 1 颗，多个敌人时正常 2 颗，逻辑不一致。
- 原因：D-42 为避免同一目标吃双份伤害，让 `findDensestPoints` 只返回真实敌群数，颗数不足时不补——违背了卡面「同时落下 2 颗」的承诺。
- 修复：**始终生成 `meteorCount` 颗**；优先覆盖不同敌群，不足时以 `meteorSpread=26px` 围绕已有落点按固定角度铺开（确定性，不引入随机数）。`data/mageBalance.ts` 新增 `meteorSpread`。
- 平衡影响：L2 面对单目标会双份命中，`11 × 4.0 × 2 / 2s ≈ 44 DPS`（L1 22 DPS、基础法阵 24 DPS）；若体感过强，把 `meteorDamageMul` 下调到约 3.2 即可回到 35 DPS。
- 验证：单个敌人 → 2 颗、相距 26px、合计 88 伤害；两组敌人（相隔 200px）→ 2 颗、相距 185px；`typecheck` ✓、`build` ✓。

## D-49 属性池新增闪避（2026-10-29）

- 起因：用户问「属性成长界面有没有加闪避的词条」。核查发现：属性池刻意不含闪避（`AttributeSystem` 注释），唯一来源是退役旧卡「闪避本能」（`retired:1` + 旧表整体 `hidden`），**正常游玩闪避率恒为 0%**。连带后果：射手的 4 张「闪避窗口」卡（冷读 / 滞空 / 余韵 / 赌命）永远无法触发，抽到等于白拿。
- 用户裁定：**加入属性池**（推荐方案）。
- 改动：
  1. `StatModel.STAT_IDS` 新增 `dodge`（属性白名单）。
  2. `AttributeSystem.ATTR_DEFS` 防御组新增「闪避」：白档 +3%、`stage: flat`、`kind: pct`、上限 60%（附录 E 的成长预算）。
  3. `TalentStatSources`：新增 `case "闪避本能"`（dodge flat 0.08/级）、base 增加 `dodge`、写回 `p.dodge`；旧卡 `f` 改为空操作（否则 recompute 的 base 写回会抹掉它的直接写入）。
  4. 属性统计页原本就有「🌀 闪避」行，无需改。
- 验证：`typecheck` ✓、`build` ✓。受控运行：40 次属性掷骰出现「闪避 +3% / +4.5%」；旧卡学满 4 级 `dodge=0.32`、叠加一条属性 `0.03` 后 `0.35`；把 `dodge` 置 1 触发闪避后，冷读（下一击必暴）、滞空（0.5s 无敌）、余韵（下一击 ×1.3）、赌命（窗口 2s）四个标记全部点亮。
- 基线影响（按 2026-10-29 裁定不跑测试、留痕待授权批次）：
  1. `tests/parity.test.ts`：旧卡「闪避本能」的 `f` 已空操作、数值改由投影提供；全天赋对照场景若直接重放 `u.f` 会与 v8 分叉，需把该卡加入 `BASELINE_EXCLUDED` 并单独断言（先例：致命一击）。
  2. `tests/s1-attribute-dispatch.test.ts`：防御组候选从 3 项变 4 项，依赖固定候选集合/数量的断言需复核。
- 平衡：闪避是「完全免伤」，白档 3% 与暴击同档、金色 8.7%，集中投入约 7 次到 60% 上限；数值为占位，等实机反馈再调。

## D-50 元素残域满屏「1」修复（2026-10-29）

- 现象（用户实机）：星陨 + 灼烧 + 元素残域后，怪物踩进燃烧区域会瞬间刷出大量「1」的伤害数字，场面失控，像无 CD 的 DoT。
- 根因：元素残域每帧调用 `hurtEnemy(dps × dt)`。`hurtEnemy` 是**命中管线**：
  1. 敌侧精度 `round-min-one` 把每帧 `11 × 0.4 × 1/60 ≈ 0.073` 取整成 **1**（膨胀约 13.6 倍，等效 60 DPS）；
  2. 每次命中生成一条伤害飘字 → 每秒 60 条「1」。
  灼烧 DoT 走的是纯 DoT 路径（preserve-float、无飘字），所以没有这个问题——领域是漏网的那条。
- 修复：
  1. `ElementSystem` 抽出并导出 `applyDotDamage(core, e, rawAmount, type)`：`calculateDamage` + `preserve-float`、不暴击、不产生飘字，受击方加成（冻结 +10% 等）在内部乘上；`applyElementDot`（灼烧）复用同一函数。
  2. 元素残域改为**按 `domainTick = 0.25s` 一跳**结算（`MageDomain.tick`），伤害 `dps × 0.25 = 1.1` 保留浮点；结算后 `killEnemy` 判死，掉落/击杀链路不变。
- 平衡影响：领域从「bug 等效 60 DPS」回到设计值 **4.4 DPS**（11 × 0.4）。若实机觉得太弱，调 `domainDpsMul`（0.4）或 `domainDuration`，不要恢复逐帧命中。
- 验证：受控运行（未跑 Playwright）：领域内停留 1 秒 → `dmgBy.element` +3.3（3 跳，第 4 跳在第 60 帧边界后）、**飘字数 0**；1 血怪在一跳内死亡、击杀 +1、掉落经验球；`typecheck` ✓、`build` ✓。
- 基线：无新增过期断言；`hurtEnemy` 语义与射击/近战路径未动。

## D-51 元素残域元素前置（2026-10-29）

- 用户反馈：只选「星陨 + 多重陨星」就能拿到「元素残域」，但残域继承施法者的元素，没有元素卡时会变成「物理领域」，与卡面不符。
- 改动：「元素残域」增加 `req: hasAnyElement`（`hasAnyElement` 从 mage.ts 导出）。正常 `canOffer` 本就检查 `req`，所以该卡在没有元素卡时不再进入卡池。`Talent` 新增可选 `reqHint`，供 UI 显示「需 元素卡」；元素共振/双修/元素蓄能同步补了 `reqHint`。
- 验证：`typecheck` ✓、`build` ✓；受控运行：无元素卡时该卡不进池，学到「炽焰印记」后出现。

## D-52 陨星落点提前量与冷却条显示（2026-10-29）

- 现象（用户实机）：①与射手怪保持距离时，陨石总砸在玩家与敌人之间、零伤害；②星陨冷却条在休整环节持续充能。
- 根因：①落点提前量用「敌人朝玩家移动」的假设（`方向 = 玩家−敌人，距离 = speed × 0.8s`）。射手 AI 会按距离后撤/横移，实际速度方向与假设相反或垂直，0.8 秒的误差足以把陨石推出 42px 半径。②冷却条只判「法师 + 已学星陨」，没判 wavePhase。
- 改动：
  1. `Enemy` 新增可选 `vx/vy`；`updateEnemies` 在 **prof === "mage"** 时每帧物化实际位移速度（先归零，冻结/死亡保持 0），射手路径的敌人对象形状不变（parity 逐字段对照不受影响）。
  2. `resolveCastPoint`（法阵）与陨星落点改用 `vx/vy × 提前时长`，不再用「朝玩家」的启发式。
  3. 星陨冷却条增加 `state === "play" && wavePhase === "fight"`，休整/收球/暂停/结算时隐藏。
- 验证：受控运行（未跑 Playwright）：射手在 80px 处后撤（vx=40）时，落点 = 敌人 + 40×0.8，50 帧后命中（伤害 44、落距 32.6 < 半径 42）；休整阶段截图无紫色冷却条，战斗阶段恢复显示。
- 基线：`Enemy.vx/vy` 为可选字段且仅法师路径物化，射手 parity 形状不变。

## D-53 开发者面板增强：波次跳转 / 前置提示 / 无敌（2026-10-29）

- 需求（用户实机反馈）：想直接测高波次、不想从 1 波刷；选了天赋再跳波不应被重置；列表要标注前置；再加一个无敌开关。
- 改动：
  1. 「起始波次」：输入 N + 「从该波开始」。仅在开始/结算界面才 `startGame`；游玩中**保留当前构筑**（天赋/属性/等级），清场 + 中断施法计时 + `wavePhase="rest"` + `waveN=N-1`，再走 `startNextWave`（配额/权重/精英配额按该波）。实测第 12 波 `quota=130`、picks 保留。
  2. 前置灰显：`requires`（链前置）与 `req`（自定义条件）未满足时置灰不可点；提示优先用新增的 `Talent.reqHint`（「需 星陨」/「需 元素卡」/「需 循环卡」），否则「前置未满足」；400ms 轮询自动解锁。职业/互斥/变体仍绕过。
  3. 无敌：`GameCore.devInvincible` + `damagePlayer` 首行拦截，条件 `import.meta.env.DEV && this.devInvincible`，生产恒假并整段 tree-shake；跨重开保留。
  4. 输入框 keydown/keyup `stopPropagation`，避免数字被当成选卡快捷键。
  5. 「属性 +5」改为**立即弹出**属性选择面板（`openAttrPanel`），不再等休整；若当前已有面板则按原逻辑排队。
  6. 前置判定补齐**互斥（双向）与变体组 N 选 1**（含 `variantBypass` 豁免）：法师三元素只能三选一、双修与星陨路线互斥；职业仍不限制（作弊面板允许跨职业测试）。
- 验证：`typecheck` ✓、`build` ✓；跳波后 picks 保留；星陨 → 多重陨星 → 元素残域链式解锁；无敌开启时 9999 伤害被拦截、关闭后正常扣血。
- 生产安全：面板仍只在 `import.meta.env.DEV` 实例化；线上 bundle 搜不到「天赋作弊 / 无敌：」字样。

## D-54 陨星充能 / 充能 HUD / 属性面板整理（2026-10-29）

- 背景（P0 讨论，用户逐项裁定）：
  - P0-1 选 **B**：陨星也吃充能（不采用「过滤循环轴」的方案，避免池子变窄与路线锁）。
  - P0-2 选 **A**：三点充能 HUD，仅持有充能相关卡时显示。
  - P0-3 选 **B2**：法术伤害以「元素伤害」为统一基数，元素卡决定伤害类型与状态；类型仍吃对应抗性——**零平衡变化，本轮无代码改动**，只把口径写清。
- P0-1 实现：`updateMeteorRoute` 每波陨星推进一次 `mageCharge`；满充能波次应用元素蓄能 ×1.4、三连聚爆 ×1.15 与半径 ×1.5、咏唱护壁给盾、过载额外落一颗；回响在陨星命中时给盾。陨星伤害改为**生成时固化**（`MageMeteor.dmg`），落地不再读玩家当前属性（与弹丸发射快照一致）。实测：普通波 44 伤害 / 半径 42；满充能波 70.84（44×1.4×1.15）/ 半径 63 / 护盾 12 / 过载多一颗；充能 0→1→2→0。
- P0-2 实现：冲刺格（y+12..15）下方 y+17 三点，仅 `prof === "mage" && state === "play" && wavePhase === "fight"` 且持有咏唱护壁/回响/元素蓄能/过载/三连聚爆任一；下一发为满充能时第三格空心高亮。截图确认。
- C 面板整理：删除旧表死行（冰冻/灼烧/闪电链/陨星/爆炸/幸运/弹射/护盾/壁垒/荆棘/冲刺/战意/不屈/物理·近战·远程增伤）；射手的「弹道/穿透」合并行拆为「穿透」（含职业被动 +1）；「施法范围」只给法师；补冰霜增伤/冰霜抗性；新增「当前元素」。**字段与实现全部保留**——护盾/壁垒/荆棘/战意/不屈是战士池要复用的机制。
- 验证：`typecheck` ✓、`build` ✓；受控运行：三波陨星充能循环、满充能伤害/半径/护盾/过载、C 面板两职业行集合（法师含当前元素/施法范围，射手只显示穿透）、充能点截图（两格实心 + 第三格空心）。
- 基线：C 面板行集合变化可能影响 browser 测试对 `#stat-combat` 文本的断言（本轮未跑，留待授权测试批次）。

## D-55 站定不再改变法阵半径（2026-10-29）

- 现象（用户实机）：选了「广域符印」后，移动与站定时的法阵生效范围不一致——看起来像范围天赋只在站定时生效。
- 根因：广域符印本身是**始终生效**的（`mageCircleRadius` 无条件乘 `wideSealAreaMul`），变化来自站定自带的范围加成 `steadyRadiusMul=1.25`；+20% 与 +25% 量级接近，视觉上被误读成「天赋时灵时不灵」。
- 改动：移除 `mageBalance.steadyRadiusMul`；`mageCircleRadius(core, isCharge)` 不再接收站定参数（半径只由 `p.area`、广域符印、三连聚爆决定）；绘制预览与 `detonate` 同步；设计文档附录 B 同步。站定的伤害 ×1.5 保持不变。
- 影响：站定只影响伤害，范围成为纯构筑属性；移动/站定半径完全一致。若将来想要「站定扩大范围」，应作为独立天赋而不是基础规则。
- 验证：`typecheck` ✓、`build` ✓；受控运行：持有广域符印时移动与站定半径均为 40.8（34×1.2），伤害仍为站定 1.5 倍。
- 基线：无新增过期断言；半径公式的既有断言（若有）不涉及站定。

## D-56 充能点改为实心计数 + 陨星落地时推进（2026-10-29）

- 用户反馈两条：①第三次充能时「空心提示」看起来就是 3 个点，计数不直观；②陨星的充能点应在**出伤**时加，而不是发射/读条完成时加（发射到落地有 0.8 秒错位）。
- 改动：
  1. 点数改为 1→2→3 的实心计数：`mageCharge` 0..2 时按数量点亮；满充能触发时 `mageChargeFlashT = 0.35s`，期间三格全亮，随后清零。删除「第三格空心」分支。
  2. 陨星的充能推进从**发射**移到**落地**：每个陨星带 `chargeMarker`（每波第一颗为 true），落地时推进一次 `mageCharge` 并在满充能波次触发三格闪烁。发射时不再推进，`mageCharge` 只用上一波落地后的值计算本波是否满充能。
  3. `MageMeteor` 新增 `chargeMarker`；`mageBalance` 新增 `chargeFlash=0.35`；`GameCore.mageChargeFlashT` 在 `updateMageCasting` 递减。
- 验证：基础施法三连 → 点数 1 → 2 → 重置并闪 0.35s；陨星三波 → 发射时点数分别 0/1/2（不提前加），落地后 1/2/0+闪 0.22（测试窗口内剩余时长），满充能波伤害 61.6（44×1.4）。
- 未动：咏唱护壁的护盾仍在**发射时**授予（属于施法效果，不是点数反馈）；如需也改到落地，另说。

## D-57 护盾吸收飘字去掉「护盾」前缀（2026-10-29）

- 用户反馈：法师护盾吸收伤害时的飘字「护盾 -5」多余，只需要显示被抵消的数值。
- 改动：`CombatSystem.damagePlayer` 的值型护盾分支改为 `addText(..., String(Math.round(absorbed)), "#57e6ff")`。层数制旧护盾的「护盾抵挡!」与「壁垒抵挡!」保持不变（不同模型，且当前旧卡不可达）。
- 验证：给玩家设值型护盾后受击，飘字为青色数字（如 20），不再出现「护盾」字样；部分吸收时仍显示剩余伤害的红色数字。

## D-58 施法读条减薄（2026-10-29）

- 用户反馈：高施法速度下读条反复充能太抢注意力，希望**长度不变、减小厚度**。
- 改动：施法读条与星陨冷却条的外框 5px → 3px、内槽/填充 3px → 1px；急停线从内槽高度改为画满整条 3px 高（否则 1px 内槽里的竖线几乎看不见）。长度仍是 22px，位置不变（y+6）。
- 验证：`typecheck` ✓、`build` ✓；10 倍放大截图确认细条与急停线可见。
- 未动：充能点（3×3）与冲刺格（5×3）尺寸不变。

## D-59 关闭置换（熔炉）入口（2026-10-30）

- 背景：法师池 18 张全部为 `t: 0` / `max: 1`，新职业池没有稀有度分层；而 `melt()` 的产出池仍是 `legacyAvailTalents`，它只排除 `hidden`，放行 37 张退役旧卡。法师局凑够 2 张 t0 卡后，休整面板会显示「打开置换」，投入 2 张**法师卡**熔出的却是随机**旧表 t1 卡**（烈焰印记 / 冰霜之力 / 狂怒等）——等于把已退役机制塞回新池。
- 决策：用户 2026-10-30 选择「关闭入口」；沿用 2026-10-28「熔炉暂时删除、先关入口、保留实现」的裁定。
- 改动：`GameUI` 新增模块级开关 `SWAP_ENTRY_ENABLED: boolean = false`，`showRestBar()` 的显示条件前置该开关；按钮隐藏。`core/SwapSystem`、`melt`、`legacyAvailTalents`、面板 DOM 与全部单元测试原样保留；重新开放时只改开关并同步池规则。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`，未跑 Playwright）：`core.showRestBar()` 后 `#bp-swapbtn` 的 `style.display` 与 computed 均为 `none`，`#bp-rest` 正常显示，`bp-swap` 保持隐藏。
- 基线影响（按 2026-10-29 裁定不跑测试，留痕待授权批次）：
  1. `tests/browser/game.spec.ts:158` 断言 `#bp-swapbtn` 隐藏——当前仍通过；将来重新开放入口时需恢复可见性断言。
  2. `tests/game.test.ts`、`tests/panel-commands.test.ts`、`tests/s4c-c3-baseline.test.ts` 直接调 `core.openSwap()/melt()`，core 未动，保持通过。
  3. AGENTS.md 的熔炉验收口径同步为「入口关闭、实现保留」，不再作为可玩验收项。

## D-60 敌人冰霜抗性（2026-10-30）

- 背景：`DAMAGE_TYPES.frost` 已注册且走 resistance 减伤，但 5 种敌人均无 `frost` 抗性（火 4 种、雷 2 种）。冰霜对全部敌人全额伤害，还自带减速/冻结，成为无条件最优元素。用户 2026-10-30 选择「部分敌人」：只补蛮牛/射手/自爆虫，史莱姆/蝙蝠保持无冰抗。
- 改动（`data/enemies.ts`）：
  - `brute`：`resistances: { frost: 0.2 }`
  - `shooter`：`{ fire: 0.1, frost: 0.15, lightning: 0.45 }`
  - `bomber`：`{ fire: 0.55, frost: 0.25 }`
- 效果：冰霜从「全敌人无抗」变为 3/5 敌人有 15–25% 抗性；史莱姆/蝙蝠仍是冰霜优势场景。火仍被 4/5 敌人抗（自爆 55%），雷仍被史莱姆/射手抗（射手 45%），三元素各有劣场。
- 文档：`docs/monster-numerics.md` 基础配置表新增「冰霜抗性」列；「未列出的属性即无抗性」规则不变。
- 基线影响（不跑，留待授权批次）：`tests/monster-defense-v1.test.ts` 用固定 resistance 表逐项断言，需给三种敌人补 frost；`tests/balance-baseline.test.ts` 若快照含敌人抗性需重建。

## D-61 法师配平 v2：多重陨星与元素残域（2026-10-30）

- 背景：D-48 起多重陨星始终落 2 颗，对单目标双份命中 44 DPS（L1 22）。D-48 记录「若过强可下调 `meteorDamageMul` 至 ~3.2」，但该系数同时作用于 L1——直接下调会把 L1 压到 17.6 DPS（低于基础法阵 24），故不改共享系数，改为只给多重陨星加独立倍率。
- 改动：
  1. `mageBalance` 新增 `meteorMultiDamageMul = 0.8`，仅多重陨星路径乘；L1 保持 `meteorDamageMul = 4.0`。L2 单体 = 2 × 22 × 0.8 ≈ 35 DPS（L1 的 1.6 倍）；群怪时每个敌群只吃 0.8 倍，但覆盖两个敌群，总收益仍高于 L1。`MageSystem.updateMeteorRoute` 增加 `multi` 判定并乘该系数。
  2. `domainDpsMul 0.4 → 0.5`：单领域 4.4 → 5.5 DPS。多重陨星每 2 秒落 2 颗、领域持续 4 秒，单体木桩下最多 4 个领域重叠（约 22 DPS），这是 L3 的主要收益，仍建议实机确认是否过强/过弱。
- 未动：满充能爆发（元素蓄能 1.4 × 三连聚爆 1.15 = 1.61、半径 1.5）、灼烧、充能频率、护盾与脱离数值——缺少实机反馈，留待下一轮。
- 回退：`meteorMultiDamageMul` 改回 1、`domainDpsMul` 改回 0.4 即恢复原行为。
- 基线影响（不跑，留待授权批次）：`tests/balance-baseline.test.ts` 快照系数变化需重建；卡面文字未变（多重陨星只承诺落 2 颗，未承诺每颗倍率）。

## D-62 法师索敌按实际半径统计 + 距离平手（2026-10-30）

- 用户反馈：法师经常不打离自己最近的目标。
- 根因：`findDensest` 用固定 90px 统计「邻居数」，但基础法阵半径只有 34px（广域符印 40.8）——两个相距 80px 的敌人会被当成密集，法阵却覆盖不到第二个；同等密度时又只保留先遍历到的敌人（数组顺序），不比较距离。陨星版 `findDensestPoints` 同样用 90px，而陨星半径 42（三连聚爆 63）。
- 改动：
  1. `findDensest(core, range, radius)`：密度按本次法阵实际半径统计（`mageCircleRadius`，满充能发已含三连聚爆 ×1.5），同等密度取离玩家更近的目标。
  2. `findDensestPoints(core, range, count, radius)`：密度按本波陨星实际半径统计（提前计算 `R`，含满充能三连聚爆半径）；排序仍为密度降序、距离升序。
- 效果：孤立敌人按距离取最近；只有真正能被同一次法阵/陨星覆盖的敌群才会压过更近的单敌；不再因远处「假集群」忽略近处目标。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`，未跑 Playwright）：玩家 (400,300)、射程 260、法阵 R=34。
  - 孤立双敌（远敌先入数组）：旧逻辑按数组顺序会选 600，现选 480（近敌）。
  - 远处双敌相距 80px（>R）冒充集群：现选 480（近敌），不再被假集群带偏。
  - 远处双敌相距 20px（真集群）：仍选 600，密度优先保留。
  - 星陨路线同三组场景：落点分别为 480 / 480 / 600，与法阵一致。
- 基线：仅法师路径；射手 `nearestEnemy` 与近战目标选择不受影响。现有测试未直接断言 `findDensest`；如授权测试批次有法师索敌用例，需按新口径更新。

## D-63 双修补选第二个元素（2026-10-30）

- 用户反馈：选到「双修」后直接结束，玩家根本没有第二个元素，「同时施加两种元素」的新反应无法触发。
- 根因：`双修` 只提供 `variantBypass`（元素组不再 N 选 1 排他），第二个元素仍要等后续升级随机抽到；而选卡流程在学完卡后立刻关面板/重抽，玩家看不到也无法立即补第二个。
- 改动：
  1. `GameCore` 新增 `mageSecondElementPending`（`resetGame` 清零）。
  2. `TalentSystem.openMageSecondElement`：当学到的卡是「双修」且当前恰好持有 1 个元素时进入补选期；`slots` 只放两个未持有元素，`used: true` 隐藏刷新。
  3. `chooseSlot` 新增补选分支：补选不消耗 `pendingLevels`；学完第二个元素后，若仍有升级次数则继续抽 3 张，否则关闭面板按原顺序进入宝箱/休整。
  4. `GameUI.openLevelPanel` 在补选期把标题改为「☯️ 双修 · 选择第二个元素」，提示「只显示尚未持有的元素 · 键盘 1 / 2 快捷选取」。
- 边界：当前持有 0 个或 ≥2 个元素时不触发补选（0 只能靠作弊面板出现；≥2 已满足双修条件）。作弊面板直接 `learnTalent` 不经过 `chooseSlot`，不触发补选。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`）：
  - 持有火、`pendingLevels=1`，选双修 → 面板标题/提示正确，只列霜寒之力/闪电连锁，刷新按钮 0，`pendingLevels=0`；选冰后双修+火+冰，面板关闭。
  - `pendingLevels=2` → 选双修先补元素，补完 `pendingLevels=1`，恢复普通三选一面板。
  - 已持有火+冰再选双修 → 不弹补选，正常结束。
- 基线：新增一个共用 level 面板的补选期；UI 文本/流程断言可能受影响（本批未跑，留待授权测试批次）。

## D-64 精英特殊宝箱改为 50% 概率（2026-10-30）

- 用户反馈：不要每个精英都掉特殊宝箱，早前已要求改概率，后来变回必掉；本轮调成 50%（或更低）。
- 根因：`CombatSystem.killEnemy` 的精英分支硬编码 `this.boxes.push({ special: true })`，没有概率判定；注释仍写着「#17 精英必掉」。
- 改动：
  1. `data/constants.ts` 新增 `ELITE_BOX_DROP_RATE = 0.5`。
  2. 精英（含 BOSS）掉落改为 `hash01(e.seed, waveN + 0.5) < ELITE_BOX_DROP_RATE`；用确定性伪随机，避免 `Math.random` 推进 parity 随机序列。
  3. `docs/monster-numerics.md` 同步「必掉血包、50% 特殊宝箱」。
- 效果：单只精英期望特殊宝箱 0.5 个；多精英波次的期望点数同步减半，单人精英波仍可能空手（血包/经验不变）。
- 验证：`typecheck` ✓、`build` ✓。受控运行：100 只精英（seed 1000–1099）掉落 48 个特殊宝箱（48%）；同 seed 连测两次结果一致（false/false）。
- 基线：`tests/parity.test.ts` 的「D-04 BOSS 掉落特殊宝箱」目前无条件断言 `box.special === true`，需在授权测试批次改为按确定性 seed 取值或注入必掉；`tests/chest.test.ts` 手动 push 宝箱，不受影响。

## D-65 双修元素上限收紧到 2（2026-10-30）

- 用户裁定：双修就是只能两种元素；三元素混合形态还没设计，现在放开以后会乱。
- 根因：`双修.variantBypass` 让元素组完全跳过 N 选 1 排他，持有双修+两种元素后仍可能抽到第三张元素卡；`applyMageHit` 会遍历 `mageElements` 施加全部印记/反应。
- 改动：`TalentSystem.canOffer` 在变体组判定前增加元素组上限——`u.variant === MAGE_VARIANT_ELEMENT && mageElements(player).length >= 2` 直接不进池。双修+1 元素仍可拿第二张（补选/正常抽取），双修+2 元素后第三张不再出现。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`）：双修+火+冰时 `canOffer(闪电连锁)` 为 false；双修+火时 `canOffer(霜寒之力/闪电连锁)` 均为 true；无火+冰（未学双修）时第二张元素仍为 false（原有 N 选 1 不变）。
- 基线：卡池投放规则变化；如授权测试批次有元素组枚举/候选数量断言，需按新口径更新（本批未跑）。

## D-66 元素共振卡面只列已持有元素（2026-10-30）

- 用户反馈：获得「元素共振」时卡面把火/冰/雷三种效果都写出来，但另外两个元素并没有选，没有意义。
- 改动：
  1. `Talent` 新增可选 `dyn(p) => string`：需要按当前构筑变化的卡面文字。显示处优先 `dyn`，图鉴等全局列表仍用 `d`。
  2. `mage.ts` 的「元素共振」改为 `dyn: resonanceDesc`：`mageElements(p)` 按火→冰→雷固定顺序，只拼接已持有元素的效果；无元素时回退通用句。
  3. `GameUI` 的升级卡面、悬停说明、置换结果统一读 `dyn`；`cur` 的兜底也改用 `dyn`。
- 未动：图鉴 `CodexData.desc` 仍是通用说明（不依赖某一局的持有状态）；其他卡牌的 `d` 不变。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`）：仅持有火 → 只显示「火：继承灼烧层数」；火+冰 → 两条；火+冰+雷 → 三条；实际升级卡 DOM 在仅持有火时也只显示火。
- 基线：卡面文本变化可能影响 UI 文本断言（本批未跑，留待授权测试批次）。

## D-67 HUD 小格减薄与轴对称（2026-10-30）

- 用户反馈：施法条变薄后，下方冲刺格/充能点显得臃肿；且两组小格没有沿角色中轴线对称。
- 根因：角色贴图宽 8（偶数，中心在 `round(x)`）；旧冲刺格 5px 宽、充能格 3px 宽，格数为奇数时总宽为奇数（3 格充能 = 3×3 + 2×2 = 13），`floor(pw/2)` 居中必然偏 0.5px。
- 改动（`rendering/draw.ts`）：冲刺格 5×3 → **4×2**（总宽 `6n−2` 恒偶）；充能格 3×3 → **2×2**、间距 2→3（总宽 12 偶）；高度均 2px，位置不变。施法读条保持 v59 的 22×3 / 1px 填充。
- 验证：`typecheck` ✓、`build` ✓。受控运行检查宽度：冲刺 1–4 格总宽分别 4/10/16/22（全偶，中心 0）；充能总宽 12（偶）。截图因 in-app 浏览器无可见视口未生成。
- 基线：纯绘制。

## D-68 护盾剩余时间弧（2026-10-30）

- 用户反馈：法师护盾是呼吸灯，但看不出还剩多久；不要新增下方状态条，直接从护盾自身美术改。
- 改动：
  1. `GameCore` 新增 `mageShieldMaxT`，记录本次护盾计时的总时长；`resetGame` 清零。
  2. `grantMageShield`：新时长 ≥ 当前剩余时，`mageShieldT`/`mageShieldMaxT` 一起重置为新时长；否则保留原计时（短护盾不缩短长护盾剩余时间）。
  3. 到期时 `mageShieldT`/`mageShieldMaxT` 与盾值一起清零。
  4. `rendering/draw.ts`：底环压低为呼吸底色（alpha 0.16±0.05），叠加亮色弧（`#d9a6ff`，从 12 点顺时针，长度 = `mageShieldT / mageShieldMaxT`）。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`）：回响命中授予 4 点护盾，T=3/MaxT=3；1 秒后 T=2、比例 0.667；继续超时后 T/MaxT/盾值全部归零。截图因 in-app 浏览器无可见视口未生成。
- 基线：新增 GameCore 运行时字段，仅计时/表现；不影响伤害与掉落。

## D-69 冻结改为冰壳表现（2026-10-30）

- 用户反馈：元素共振的冰元素会给每个怪头上刷「冻结」，怪多时文字非常杂乱；删掉文字，但要保留能看出触发了冻结的表现。建议直接给冻结状态新增一种表现形式。
- 根因：`ElementSystem.applyElementStack` 在凝冰满层时调用 `core.addText(..., "冻结", ...)`；旧表 `frozenT` 与法师 `isFrozen` 都只有一层与凝冰染色相近的蓝色覆盖，群怪时既看不清状态、又叠一堆文字。
- 改动：
  1. 删除冻结飘字，保留冻结音效。
  2. `rendering/draw.ts` 新增 `drawFrozenOverlay`：半透明冰面（`#bfeaff` @0.42）+ 1px 外扩冰壳边（`#e8f7ff`）+ 固定冰裂折线（白 @0.85）。
  3. 旧表 `frozenT` 与法师 `isFrozen` 合并为同一判定/同一绘制，避免双状态重复叠画。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`）：3 发冰霜命中同一敌人 → `elemFrozenT=1`、凝冰层数清零、`texts` 中「冻结」0 条（只剩伤害数字）。视觉截图因 in-app 浏览器无可见视口未生成，待冻结站确认冰壳观感。
- 基线：纯表现；冻结判定/伤害/计时未动。现有测试没有断言「冻结」飘字。

## D-70 图鉴怪物属性说明（2026-10-30）

- 用户反馈：图鉴的怪物界面只有描述，希望补上各项属性的说明。
- 改动：
  1. `CodexUI` 新增 `enemyStatsHtml`：直接读 `ETYPES`，展示生命 / 攻击 / 移速 / 半径 / 经验 / 护甲 / 火冰雷抗性 / 解锁波次 / 初始权重，每行带一句玩家可读的说明。
  2. 精英条目复用基础怪配置，额外列出「精英强化」：生命 ×3.5 / 攻击 ×1.6 / 移速 ×0.8 / 半径 ×1.8，特殊宝箱 50%、经验 25+(波次-1)×4。
  3. 修正 `codexData` 精英描述里过期的「生命 8 倍 / 伤害 1.5 倍 / 必掉宝箱」；新增 `.cx-d-stats` 样式。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`）：解锁史莱姆/岩石巨兽后，详情出现「怪物属性」表；精英条目出现「精英强化」与「特殊宝箱」。
- 基线：图鉴文本/描述断言可能受影响（本批未跑，留待授权测试批次）。

## D-71 冻结表现优化（2026-10-30）

- 用户反馈：冻结状态的冰壳美术有点丑。
- 改动（`rendering/draw.ts` 的 `drawFrozenOverlay`）：去掉整圈 1px 矩形描边与折线裂纹——小怪看起来像套了一个 UI 选中框；改为低透明度冰面染色（0.28）+ 顶部冷光 + 左上小霜点 + 底部三根冰棱 + 两侧霜点，保留贴图轮廓。
- 验证：`typecheck` ✓、`build` ✓。截图因 in-app 浏览器无可见视口未生成，待冻结站实机确认；如果仍不理想，再往冰晶/冰壳方向迭代。
- 基线：纯绘制，无规则影响。

## D-72 法师初始射程与双修前置（2026-10-30）

- 用户反馈：①法师第一波就能在屏幕外击杀；②双修应在元素共振解锁后才出现，第一波直接刷到了。
- 根因：
  1. `MAGE_BALANCE.castRange = 260`（占位值）超过 480×270 视野纵向半高 135，第一波敌人在进屏前就被锁定。
  2. `双修` 只有 `req: hasAnyElement`，没有 `requires` 链前置；元素 L1 一拿就能在池里看到双修。
- 改动：
  1. `castRange 260 → 150`；基础移速 55px/s 下，0.35s 前摇结束时敌人约前进 19px，已进入屏幕。属性「施法距离」仍可成长；射手 base 130 不变。
  2. `双修` 增加 `requires: "元素共振"`；链变为 元素 L1 → 元素共振 → 双修，`canOffer` 会先检查链前置。
- 文档：设计文档附录 B 双修前置、附录 F 法师 base 射程 150。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`）：fresh 法师 `attackRange=150`；只持有火元素时 `canOffer(双修)=false`，持有元素共振后为 true。
- 基线：法师射程/开池条件变化；如授权测试批次有射程或双修候选断言需更新（本批未跑）。

## D-73 三法印反应与秘传三修（2026-10-30）

- 用户需求：①把「双修」改名为更自然的「双修」；②新增一张位于双修之后的秘传「三修」，允许第三种元素；③三元素同时存在时，所有满足条件的反应都触发；④第三个元素强制补选。
- 卡牌/开池改动：
  1. `双修` 保持原名；新增秘传 `三修`（`requires: "双修"`、`slot: "秘传"`，不占普通 3 层链）。
  2. 新增秘传 `三修`：`requires: "双修"`，`slot: "秘传"`（不占普通 3 层链），持有后元素上限从 2 升到 3。
  3. `TalentSystem` 元素组上限改为 `picks.includes("三修") ? 3 : 2`；补选逻辑泛化为 `mageElementPickPending: "second" | "third"`；双修补第二元素、三修补第三元素，均不消耗升级次数、不可刷新。GameUI 面板标题/提示按 second/third 切换。
- 反应重做：
  1. 命中前快照（冻结/灼烧层/凝冰层）→ 先结算反应 → 再施加本发印记/共振/连锁。
  2. 融化：火+冰，命中冻结 → 消耗冻结，伤害 `hitDamage × 2.5` 火伤；ICD 0.8s。
  3. 超载：火+雷，命中前 ≥2 层灼烧 → 消耗全部灼烧，伤害 `层数 × p.damage × 15% × 3s` 火伤；主目标与链上次级都算；ICD 0.8s。
  4. 超导：冰+雷，命中冻结或有凝冰 → 不消耗，直接雷伤 `hitDamage × 1.0` + 必定链 +2 + 雷易伤 15%·3s；ICD 1.0s。直接雷伤先结算、再设易伤，避免自乘。
  5. 三修下一次命中可全部触发；每个反应独立 CD（`elemMeltCd`/`elemOverloadCd`/`elemSuperCd`），链上次级只允许超载，超导不递归。
  6. 删除「融化/超载/超导」飘字，改用固定角度粒子（不消耗 RNG）+ 震屏 + 电弧；新增 `DamageSource "reaction"` 与报告「☯反应」。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`）：
  - 融化：反应伤害 28、冻结清零、`elemMeltCd=0.8`、无文字、8 粒子。
  - 超载：3 层灼烧反应伤害 13、灼烧重置为 1、`elemOverloadCd=0.8`、10 粒子。
  - 超导（冻结/凝冰各测）：反应伤害 14、`elemSuperT=3`、`elemSuperCd=1`、冻结不被消耗。
  - 三修全触发：融化+超载+超导合计反应伤害 54，三个 CD 同时置位，26 粒子、无文字。
- 基线：法师池 18→19 张（含秘传三修），codex/总数断言需更新；`dmgBy` 新增 `reaction`，parity 逐字段对照需摘除；反应行为测试需按新口径补（本批未跑，留待授权测试批次）。

## D-74 怪物冰弱与负抗性（2026-10-30）

- 用户反馈：熔岩巨兽/蛮牛应该是火抗 + 冰弱；火囊虫也应是冰弱，而不是冰霜抗性。
- 根因：敌人抗性此前只允许非负，`DamageSystem.typeMitigationFactor` 把负值夹成 0，无法表达“弱点”。
- 改动：
  1. `combatBalance` 新增 `resistanceFloor = -0.5`；`typeMitigationFactor` 改为 `1 - clamp(res, floor, cap)`，负抗性按 1-res 放大伤害。
  2. `EnemyStatSources` 把负抗性转成 `flat` 负修饰符（StatModel 的 base≥0 契约不变），移除 resistance 的非负校验。
  3. `enemies.ts`：brute `{ fire: 0.3, frost: -0.2 }`；bomber `{ fire: 0.55, frost: -0.2 }`（不再有冰霜抗性）。
  4. 图鉴抗性说明、`docs/monster-numerics.md`、`combat-numerics-agent-guide.md`、`combat-numerics-explained.md` 同步“正值减伤 / 负值弱点”。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`）：100 点冰伤对 brute/bomber 均结算 120（-20% 弱点），对 slime 结算 100；100 点火伤对 brute 70（30% 火抗）、bomber 45（55% 火抗）。
- 基线：`tests/damage.test.ts` 的负抗性用例原期望夹成 1，现在应为 1.5（floor -0.5）；敌人固定抗性表/图鉴文本断言需在授权测试批次更新（本批未跑）。

## D-75 暂停重新开始回到主界面（2026-10-30）

- 用户反馈：暂停界面的「重新开始」直接用本局职业重开；现在有两个职业，想换职业却回不到主界面。
- 改动（`GameUI`）：
  1. 新增 `returnToStart()`：`core.state = "start"` 冻结模拟、`core.view.reset()` 收底部面板、关闭图鉴、隐藏暂停/死亡/属性/日志层、显示 `ov-start`，并重新启用射手/法师按钮。
  2. 暂停的「重新开始」二次确认后调用 `returnToStart()`，不再 `startGame(this.prof)`；职业按钮仍走正常 `startGame` 重建新局。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`）：暂停后连点两次「重新开始」→ `state="start"`、`ov-start` 可见、`ov-pause` 隐藏、射手/法师按钮可用；点击法师进入新法师局。
- 基线：浏览器测试若断言「重新开始直接开同职业新局」，需按新流程更新（本批未跑，留待授权测试批次）。

## D-76 DEV 复活与跳波（2026-10-30）

- 用户需求：作弊模式允许复活并保留死亡前的天赋/属性；再加两个按钮直接开启下一波或上一波。
- 改动：
  1. `GameCore.devRevive`（仅 DEV，跨重开保留）：`gameOver()` 在 `import.meta.env.DEV && devRevive` 时拦截死亡，调用 `devReviveRun()`——清场、满血、`hurtCd` 至少 1.5s、从当前波重新 `startNextWave`；**不调用 resetGame/startGame**，因此 `player.upCounts`/`picks`/属性/等级全部保留，也不写战绩。
  2. `DevPanel` 新增「复活：开/关」开关；「← 上一波 / 下一波 →」按钮调用 `jumpWave(±1)`，走现有 `startAtWave` 的游玩中分支，保留当前构筑。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`）：devRevive 开启后 9999 伤害致死 → `state=play`、`waveN=5`、HP 回满、天赋/等级原样、死亡页未出现；`jumpWave(+1/-1)` 后波次 6/5 切换，构筑保持。
- 基线：DEV-only，生产构建不实例化面板且 `import.meta.env.DEV` 分支被 tree-shake；不影响正常玩法/验收。

## D-77 测试基线清理：本轮相关（2026-10-30）

- 用户授权「只清本轮直接相关的过期基线」，不重写更早的 balance/parity/s4d-d2a 历史快照。
- 更新：
  1. `damage.test`：负抗性按弱点放大（-50% → ×1.5）；「未注册属性」用例改用真正未注册的 `holy`（frost 早已注册）。
  2. `monster-defense-v1` / `s4d-d1` / `shadow-stats`：蛮牛 `{fire:.3,frost:-.2}`、射手补 frost .15、自爆虫 `{fire:.55,frost:-.2}`；D1-Q1 负抗性改为可解析（弱点），负 defense/tough 仍抛错；精英 HP 期望按现行 ×3.5；蛮牛火伤按 30% 抗性结算。
  3. `StatSheets` 影子构建器：负抗性改用 flat 负修饰符，修复「配置推导 shadow 遇 -0.2 直接 RangeError」的真实缺陷。
  4. `codex` / `game`：卡数 75、可见 74（38 旧 + 18 射手 + 19 法师含秘传三修）。
  5. `parity`：`dmgBy` 对照前统一摘除 `melee/cast/element/reaction` 新分项，其余分项仍严格对照。
- 结果：目标 6 个测试文件 **127/127** 通过；全量 `656/693`，剩余 37 项失败均集中在 `balance-baseline`、`parity`、`s1-attribute-dispatch`、`s4d-d2a-acceptance`、`s4d-d2a-enemy-spawn` 的更早历史快照，按「只清本轮」保留并留痕。
- 验证：`typecheck` ✓、`build` ✓；未运行 Playwright。

## D-78 上游同步与射手强化弹批次（2026-10-30）

- 同步上游 `6d67cf3`（v73，含法师/元素/DevPanel/UI/测试基线清理）。本地 21 个文件改动用唯一 stash 暂存后快进分支，再 apply 回工作区；冲突集中在 `stats.ts`、`enemies.ts`、`draw.ts`、`monster-numerics.md` 四个文件。
- 冲突处理：`statBase` 改为按职业分叉——射手 50 HP / 70 移速 / 13 攻击，法师沿用 100 HP / 62 移速 / 11 攻击与既有施法距离/射速；敌人保留 v71 冰弱与负抗性，同时保留射手敌人 10 攻击 / 15 护甲 / 8 前期权重；绘制层同时保留法师表现和强化弹 HUD/导弹/激光；怪物文档合并 v71 冰弱信息与本次 HP/护甲/精英 ×5 回调。
- 本批内容：射手强化弹 12 级/9 条升级、独立导弹与激光、30% 吸血、燃烧地带每 0.5 秒聚合飘字；疾行改为冲刺后射速窗口；怪物 HP/护甲恢复完整值、精英生命倍率恢复 ×5；反弹改为撞世界边界、三次后消失，导弹始终追踪并在目标死亡后重新索敌。
- 验证：`npm run typecheck`、`npm run build` 通过；按 2026-10-29 标准未运行 Vitest / Playwright。上游既有测试基线（base stats、balance/parity、精英 ×3.5 等）已过期，留待授权测试批次统一处理。
- 当前唯一 stash `balance-wip-20261030-upstream-sync` 待提交确认并完成复核后删除。

## D-79 法师基础生命、卡面与 C 面板修正（v76）

- 用户需求：
  1. C 属性面板的「吸血 / 闪避」归入「核心战斗」，不再放在「生存防御」。
  2. 双修选中两个元素后，机制说明只显示已持有元素的反应（与元素共振同口径）。
  3. 法师开局生命值设为 40。
- 改动：
  1. `GameUI.buildStats`：`🌀 闪避`、`🦷 吸血` 两行从 `defenseRows` 移到 `combatRows`（暴击行之后）；其余守势行不变。
  2. `data/talents/mage.ts`：新增 `ELEMENT_NAME` / `REACTIONS` / `ownedReactions` / `ownedElementNames` / `ownedReactionNames` / `ownedReactionLines`；双修、三修增加 `dyn`，并把 `pv`/`cur` 改为按持有元素动态生成；静态 `d` 改为不列具体反应的通用文案（图鉴仍可读）。说明文本直接读 `MAGE_BALANCE`（融化 2.5、超载 ≥2 层/15%×3s、超导 ×1/+2 跳/15%），避免与结算漂移。
  3. `data/stats.ts`：在上游 v74 的射手 50 HP / 70 移速 / 13 攻击基础上，把法师 `maxhp` 设为 40（法师其余保持 62 移速 / 11 攻击 / 150 施法距离）；文件头同步两个职业的基础值。
  4. `core/GameCore.resetGame`：上游 v74 已在重建 Player 后执行 `this.player.hp = this.player.maxhp;`，本批不再重复改；法师 40 血新局即 40/40。
- 验证：`typecheck` ✓、`build` ✓。受控运行（`--mode e2e`，端口 5920）：
  - 法师 `startGame("mage")` → `maxhp=40, hp=40, prof=mage`。
  - C 面板 `#stat-combat` 含「🌀 闪避 / 🦷 吸血」；`#stat-defense` 不再含这两行。
  - 双修：火+冰 → 只显示「融化」；火+雷 → 只显示「超载」；火+冰+雷 → 三种全列；三修三元素 → 三种全列。
- 影响/待试玩：
  - 法师最大生命 40 会让护盾/回复的百分比数值同步变小（咏唱护壁 12% = 4.8、回响 4% = 1.6、上限 25% = 10）；这是用户裁定的直接结果，需实机确认法师前期容错。
  - C 面板行集合变化会让 browser 测试对 `#stat-combat` / `#stat-defense` 的文本断言过期；法师 maxhp=100 的旧断言也可能过期。按 2026-10-29 验证标准，本批不跑/不改测试，留待授权测试批次。

## D-80 法师法阵直伤下调与反应保护（v76）

- 用户反馈：15 波后法师基础元素伤害起来，小怪在元素反应前就被法阵直伤打死，违背法师玩法；希望在不影响反应伤害爽感的前提下降低法阵本体伤害。用户选择 B（平削 + 反应优先）。
- 根因（代码层）：`explodeCircle` 先 `hurtEnemy` 再 `applyMageHit`；`applyMageHit` 开头 `if (e.dead) return`，所以击杀那一下永远不会结算反应。只降直伤只能延后，不能消除。
- 改动：
  1. `mageBalance.castDamageMul` 1.2 → 0.9（-25%）；新增 `reactionBaseMul = 1.2`，作为融化/超导/闪电链的反应基数；灼烧/超载/残域继续用 `p.damage`。
  2. `MageSystem.mageReactionBase()`：按与直伤相同的站定/充能/三连倍率生成反应基数，保证反应数字与 v73 一致。
  3. `MageSystem.explodeCircle` 增加 `reactionBase` 参数；法阵与过载额外爆裂均分别传入直伤与反应基数；`applyMageHit` 改用反应基数。陨星直接命中同样传 `lethalCap`，反应基数仍为陨星自身直伤（陨星未下调）。
  4. `ElementSystem.reactionState()` 抽出纯查询，`mageReactionAvailable()` 供击杀保护使用；`resolveMageReactions` 按同一快照结算。
  5. `HitOptions.lethalCap` + `hurtEnemy`：目标满足反应条件且直伤会击杀时，直伤最多留 1 HP（`e.hp - 1`），随后反应完成击杀；只应用于法阵/陨星直伤，反应/连锁不传。上游 v74 的 `trueFraction` 先结算，lethalCap 只压低最终应用值。
- 验证：`typecheck` ✓、`build` ✓；合并上游 v74/v75 后复验（`--mode e2e`）：
  - 火焰+雷电、2 层灼烧、100 HP：直伤 15、超载反应 10、灼烧清空、CD 0.8；反应数字与 v73 相同。
  - 火焰+冰霜、冻结、10 HP：直伤被压到 9（留 1 HP），融化反应 49 完成击杀；100 HP 时直伤 16（冻结 +10%）、融化 49，反应数字不变。
  - C 面板「法阵伤害」9.9（11 × 0.9）；生命 40/40。
- 影响/待试玩：
  - 精英/单体直伤下降 25%，TTK 变长；反应数字不变，反应占比提高。
  - 陨星路线未下调（4.0× ≈22 DPS），相对法阵（≈18 DPS）变强；是否下调到 ~3.0 待试玩。
  - 第一下仍可能秒杀没有状态的小怪（B 方案是平削，不是起手减伤）；若高攻击下仍看不到反应，下一步可加起手 ×0.7 或继续下调到 0.85/0.8。
  - 基线：反应伤害口径未变；但直伤系数变化会让 mage/parity/browser 的旧数值断言过期；按 2026-10-29 验证标准未跑/未改测试，留待授权批次。

## D-81 低血量屏幕边缘提示（v77）

- 用户反馈：有时注意不到自己残血，建议低血量时屏幕四周变红。
- 改动：
  1. `index.html` 在 `#stage` 内新增 `#low-hp-vignette`（`aria-hidden`，z-index 4，位于画布之上、暂停/属性/选卡面板之下）。
  2. `styles/game.css` 新增红色径向渐变 + `pointer-events:none` + `opacity` 0.2s 过渡；不循环闪烁。
  3. `GameUI.syncLowHp()`：仅在 `state === "play"` 且 `0 < hp/maxhp < 0.3` 时显示；阈值与 HUD 血条变红一致（`draw.ts` 的 `<0.3`）；强度 `min(0.9, 0.28 + (0.3-ratio)*2.8)`；缓存 DOM，仅变化时写 opacity。
  4. `GameScene.update()` 每帧调用 `this.ui.syncLowHp()`；非战斗/满血/死亡自动归零。
  5. 修复 `draw.ts`：强化弹经验条只在 `prof === "shooter"` 绘制。此前法师也会画一条 18×2 的空暗条（`player.y+16`），正好压在充能点（`y+17`）上；用户截图里「三个点上面淡淡的一条」就是它。
- 验证：`typecheck` ✓、`build` ✓；e2e 5925：25% → 目标 opacity 0.42；100% → 0；start → 0；1 HP → 0.9；元素 z-index 4、pointer-events none、径向渐变。0.29 版本的 25% 截图已确认红边可见；0.42 因 in-app 浏览器隐藏未重截图。
- 说明：DOM 覆盖层只覆盖游戏画面（`#stage`），不覆盖浏览器留黑边；不进入生产控制接口。
- 未来设想：法师更多元素/反应已登记 **Issue #161**，本批未实现。

## D-82 属性强化面板与 C 面板重新分组（v78）

- 用户反馈：属性强化分类非常乱；讨论后选择「按玩家想解决什么问题」分 4 组：输出 / 生存 / 续航 / 功能。随后要求 C 面板按同一逻辑整顿。
- 旧分组：攻势 / 守势 / 功能 / 特殊；暴击在攻势、暴伤/增伤在特殊；吸血在攻势、生命回复在守势；范围在功能。C 面板旧分区为核心战斗 / 生存防御。
- 改动：
  1. `AttributeSystem.ATTR_GROUPS`：label 改为 输出 / 生存 / 续航 / 功能；顺序 output→survival→sustain→utility（内部 key 仍为 offense/defense/special/utility；`special` 语义改为续航）。
  2. `ATTR_DEFS`：
     - 输出：攻击 / 元素伤害、攻速 / 施法速度、暴击、暴击伤害、全局增伤（暴伤/增伤从 special 移入）。
     - 生存：生命、护甲、闪避。
     - 续航：吸血（生命汲取改名）、生命回复（从 defense 移入）。
     - 功能：移速、拾取范围、射程 / 施法距离、法阵范围（法师；范围改名）。
  3. `GameUI` 属性面板 hint 显示 1/2/3/4 对应四组；`index.html` 默认文案同步；`GameCore.attrChoices` 注释更新。
  4. `docs/damage-rework-coordination-v1.md` 的四格口径同步为输出/生存/续航/功能。
  5. C 面板（`index.html` + `GameUI.buildStats`）：左栏改为五块——
     - 输出：基础攻击/元素伤害、魔弹/法阵伤害、攻速/施法速度、暴击、暴击伤害、当前元素（法师）/穿透（射手）、全局增伤、三系增伤。
     - 生存：生命、减伤、护甲、三系抗性、闪避。
     - 续航：吸血、生命回复。
     - 功能：移速、拾取范围、射程（射手）/施法距离（法师）、法阵范围（法师）。
     - 局内信息：等级、下级所需经验、当前波次。
     - 为兼容既有 browser 断言，`#stat-combat` 保留为输出块、`#stat-defense` 保留为生存块；新增 `#stat-sustain` / `#stat-utility` / `#stat-info`。
- 验证：`typecheck` ✓、`build` ✓；e2e 5927：属性四组组数 5/3/2/4；法师四格显示 输出/生存/续航/功能，功能格出现法阵范围；射手四格显示攻击/射程，不含法阵范围；hint 文案正确。e2e 5928：C 面板标题为 输出/生存/续航/功能/局内信息；法师输出/生存/续航/功能/信息行落位正确；射手输出含穿透、功能含射程，不含法师专属行。
- 说明：本次只改分类与显示，不动任何数值；C 面板的「生命/闪避」归生存、「吸血/回复」归续航，取代此前「闪避/吸血放核心战斗」的临时展示。
- 基线：`tests/s1-attribute-dispatch` 仍按旧标签「生命汲取 / 生命回复 / 攻势 / 守势 / 范围」断言，且「范围不进属性池」用例早已过期；browser 测试若断言 `#stat-combat` / `#stat-defense` 的旧行集合也会过期。按 2026-10-29 标准未跑/未改测试，留待授权测试批次。

## D-83 属性随机顺序、宝箱回血与改键位（v79）

- 用户需求（按顺序）：
  1. 属性强化四格随机排列，不要每次伤害类在第一张。
  2. 普通/精英宝箱拾取回血，两者回血相同；宝箱与血瓶在满血时绝不触发吸附。
  3. 设置里新增改键位，玩家可以自定义键位。
  4. 最后再删除 C 面板天赋详情的「已达最高等级」文案（天赋均为一次性获得）。
- 改动：
  1. 属性顺序：`AttributeSystem.rollAttrChoices` 在四组各出一张后做 Fisher-Yates 洗牌；hint 改为「四格顺序随机 · 键盘 1-4 快捷选取」。洗牌会额外消耗 3 次 `Math.random`，只影响打开属性面板时的随机序列。
  2. 宝箱回血：`constants.CHEST_HEAL = 10`；普通/精英宝箱拾取时 `healed = min(10, maxhp - hp)`，两者同值，飘字附带「生命 +X」；满血拾取回 0，但属性/经验照常。
  3. 满血不吸附：血瓶的 `pullR` 吸引增加 `p.hp < p.maxhp` 条件；宝箱的波末 `auto` 飞行同样增加满血条件。手动走到血瓶/宝箱上仍可拾取（血瓶满血仍转最大生命 +1）。代价：波末若满血，宝箱不会自动飞来，收球阶段会等玩家走过去；这是用户要求的「绝对不要触发吸附」的直接结果。
  4. 改键位：新增 `data/keybindings.ts`——7 个动作（上/下/左/右/冲刺/暂停/角色属性），默认 WASD/空格/P/C；方向键、Esc、1-4、M/R/F1/F2/Tab 为保留键；`pixelrogue_keys` v1 存储，损坏/重复回退默认，保存时才写回。
  5. 接线：`GameCore.keybinds`（UI 启动时 load，不随重开重置）；`PlayerSystem` 移动/冲刺读 keybinds；`GameScene` 暂停/属性面板读 keybinds，并先调用 `GameUI.handleSettingsKey` 拦截捕获；`GameUI` 新增暂停→设置 overlay（z70）、改键/冲突提示/恢复默认/本地保存。
  6. 天赋详情：删除 tooltip 的「★ 已达最高等级 ★」分支与 `.tt-maxed` CSS；`lv < max` 时仍显示下级预览。
- 验证：`typecheck` ✓、`build` ✓；e2e 5929：
  - 属性洗牌：20 次首格覆盖四组，每次四组不重复。
  - 宝箱回血：差 5 血普通箱 → 回满 50/50 且 +1 点；满血精英箱回 0。
  - 吸附：满血宝箱 50px 不动、掉血后前移；满血血瓶 10px 不动、掉血后前移。
  - 改键：冲刺改 Q 保存到 localStorage；改暂停时输入冲突键提示「已被冲刺使用」；恢复默认回空格/P；关闭后按 Q 写入 `core.keys.q`；角色属性改 X 后按 X 打开 stats。
  - 天赋 tooltip 不再包含「已达最高等级」，机制/当前效果正常。
- 基线：`tests/s1-attribute-dispatch` 的「四格各出一个」按 `ATTR_GROUPS` 顺序断言，现因洗牌过期；旧标签断言也过期。browser 测试对 C 面板/按键的断言可能过期。按 2026-10-29 标准未跑/未改测试，留待授权测试批次。

## D-84 作弊面板职业锁定与法阵展开（v80）

- 用户反馈：
  1. 作弊模式里选法师时，射手相关天赋应不可选择。
  2. 法师法阵凭空出现在地面上很突兀，改成从中心点慢慢扩大。
- 改动：
  1. `DevPanel.prereq` 增加职业归属判定：`u.prof` 为具体职业且不等于 `core.prof` 时返回「职业不符」；法师局射手池 18 张全部灰显不可点，射手局法师池同理。旧表（无 prof）仍保留供测试。
  2. `draw.ts` 法阵预览：把原本在下面读条用的 `prog` 计算提前，半径改为 `R * (1 - (1-prog)^2)`（缓动），透明度改为 `0.2 + 0.3*prog`；起手时从 1px 圆点开始，结束时正好等于实际伤害半径，windup→cast 不再跳变。伤害半径/数值不变。
- 验证：`typecheck` ✓、`build` ✓；e2e 5930：法师局面板中射手 18 张全部「职业不符」，法师池正常；射手局面板中法师 19 张全部「职业不符」，射手池正常。法阵为绘制变化，受 in-app 浏览器隐藏视口限制未截图；代码路径已编译，冻结站实机可看展开过程。
- 说明：作弊面板仍允许旧表卡与同职业卡；跨职业测试需回到主界面换职业。

## D-85 强化弹穿透上限与属性面板（v81）

- 版本说明：本批原编号 v77–v79，与上游已合入的 v77–v80 冲突，合并后顺延为 v81–v83。
- 用户反馈：强化弹的追踪升级配合无限穿透会导致弹体不消失、可持续造成伤害；要求取消无限穿透、保留无限飞行，穿透最高 6，并保持 12 级结构（L1-L6 累计到 6，L7-L12 不再增加）。同时把强化弹信息移入 C 属性面板，并移除升级飘字。
- 改动：
  1. `data/specialShot.ts`：删除 `infinitePierce` 字段，新增独立的 `infiniteFlight` 字段（L3-L12 为 true）；`pierceBonus` 改为当前等级的累计额外穿透数：L1-L6 = 1/2/3/4/5/6，L7-L12 = 6。12 级 / 9 条升级规则不变。
  2. `core/AttackSystem.ts`：强化弹 `life` 在 `infiniteFlight` 时仍为 `Number.POSITIVE_INFINITY`，其余等级为 `attackRange / projSpeed`；不再向 Bullet 写 `infinitePierce`。
  3. `core/ProjectileSystem.ts`：删除 `b.infinitePierce` 不消耗穿透的分支；强化弹与其他弹丸一样按穿透次数递减，耗尽后消失。
  4. `core/types.ts`：删除 `Bullet.infinitePierce` 可选字段。
  5. `core/SpecialSystem.ts`：删除升级/升级获得的世界飘字，保留升级音效与震屏；升级结果改由属性面板显示。
  6. `index.html` + `ui/GameUI.ts` + `styles/game.css`：C 属性面板右栏「已学天赋」上方新增「强化弹」组（仅射手显示），展示等级 `Lv.x / 12`、强化穿透 `+n`、飞行状态（有限/无限）、下一级经验 `current / required`、当前升级列表；上游 v78 的左栏输出/生存/续航/功能/局内信息分组保持不变。
- 验证：`npm run typecheck`、`npm run build` 通过；按 2026-10-29 标准未运行 Vitest / Playwright。现有测试无 `infinitePierce` 直接断言，历史 balance/parity 基线仍按更早数值保留。受控运行（普通 dev + e2e `?test=special-max`）：射手 C 面板显示 Lv.1/12、强化穿透 +1、飞行有限、经验 0/8、当前升级「暂无」；法师面板整组隐藏；满级显示 Lv.12/12 · MAX、+6、飞行无限、MAX 与 9 条升级；调用 `gainSpecialXp` 升级前后 `core.texts.length` 均为 8，确认升级不再产生飘字。

## D-86 真实伤害飘字颜色（v82）

- 用户需求：真实伤害的数字需要与其他伤害区分，使用银亮的白色；首版颜色差异不明显，后续加强为银白字 + 冷蓝实心外圈，真实伤害暴击再叠金色外圈。
- 改动：`core/CombatSystem.ts` 新增 `TRUE_DAMAGE_COLOR = "#eaf7ff"` 与 `TRUE_DAMAGE_OUTLINE = "#38bdf8"`；`hurtEnemy` 在 `opts.type === "true"` 或 `trueFraction` 结算出额外真实伤害时给 `FloatingText.trueDmg` 打标，优先级高于「强化弹/暴击」的金色。`rendering/draw.ts` 对真实伤害飘字使用 12px 冷蓝字号铺底形成实心外圈，再叠 10px 银白主体；真实伤害暴击（`trueDmg && big`）改用 16px 金色外圈 + 14px 冷蓝内圈 + 12px 纯白主体；普通飘字仍为 8px。因 `PixelPainter` 不暴露 canvas 阴影 API，采用大字号铺底而不是 shadowBlur。
- 验证：`npm run typecheck`、`npm run build` 通过；受控调用 `hurtEnemy` 对比 true / physical+specialHit / physical+trueFraction 三种飘字的颜色与 `trueDmg` 标记。按 2026-10-29 标准未运行 Vitest / Playwright。

## D-87 冲刺强射替换反弹（v83）

- 用户裁定：反弹原本是为了打更多目标，但强化弹已有追踪，覆盖足够；把「反弹」升级重做为「冲刺强射」——冲刺结束后 0.8 秒内发射的都是强化弹（初版 0.5 秒偏短，试玩后上调）。
- 改动：
  1. `data/specialShot.ts`：`bounce` 升级替换为 `dashSpecial`（名称「冲刺强射」）；删除 `BOUNCE_COUNT` / `BOUNCE_DAMAGE_MUL`，新增 `DASH_SPECIAL_WINDOW = 0.8`。
  2. `core/GameCore.ts`：新增 `dashSpecialT` 计时并在 `resetGame` 清零。
  3. `core/PlayerSystem.ts`：冲刺结束帧若已获得 `dashSpecial`，将 `dashSpecialT` 置为 0.8，并在每帧递减；与「疾行」的射速窗口共用同一冲刺结束时机。
  4. `core/AttackSystem.ts`：`special = shotCounter === 0 || dashSpecialT > 0`，窗口内每次射击都走强化弹流程（含连发/激光/导弹等升级）。
  5. `core/ProjectileSystem.ts` / `core/types.ts`：删除世界边界反弹分支与 `Bullet.bounces` 字段。
- 验证：`npm run typecheck`、`npm run build` 通过；受控运行确认冲刺结束开启 0.8 秒窗口、窗口内射击均为特殊弹，且无 `bounce`/`bounces` 残留引用。按 2026-10-29 标准未运行 Vitest / Playwright。
- E2E 沙盒：新增仅 DEV/E2E 生效的 `?test=dash-special`（只带「冲刺强射」，满级强化弹 + 10000 HP 精英），避免 `special-max` 的全升级干扰窗口手感测试。

## D-88 设置菜单与键位子窗口（v84）

- 用户反馈：设置里应该有一个「键位」子窗口，点进去才直接改键；以后还会在设置里塞别的东西。
- 改动：
  1. `index.html`：`#ov-settings` 改为菜单层（「键位」按钮 + 返回）；新增 `#ov-keybinds` 子窗口（提示、键位列表、恢复默认、返回设置）。
  2. `game.css`：`#ov-keybinds` z80，位于设置菜单 z70 之上；新增 `.settings-menu` / `.settings-menu-btn`。
  3. `GameUI`：新增 `keybindsOpen` 状态；`openSettings` 只开菜单，`openKeybinds` 打开子窗口，`closeKeybinds` 返回菜单，`closeSettings` 关闭两层；`handleSettingsKey` 支持 Esc 逐层返回；`dismissOverlay`/`hasOverlay`/生命周期隐藏列表同步。
  4. 后续设置项直接加在设置菜单层；键位子窗口保持独立。
- 验证：`typecheck` ✓、`build` ✓；e2e 5931：设置菜单时键位窗口隐藏；点「键位」后显示 7 行；改冲刺 Q 成功；「返回设置」回到菜单；Esc 从键位回菜单、再 Esc 回暂停；关闭两层后 state=pause。
- 说明：只改设置 UI 结构，不改键位数据/默认值/持久化格式；旧 `pixelrogue_keys` v1 直接沿用。

## D-89 开始界面清理（v85）

- 用户需求：把开始界面的按键提示全删；再删掉「动作割草肉鸽」这几个字。
- 改动：`index.html` 开始界面移除 `.keys` 六个按键提示、敌潮提示和「动作割草肉鸽」前缀（保留「活下去，变强，再活下去」）；职业按钮下改为 `start-actions`（教程 / 更新日志 / 图鉴）。
- 说明：本批最初的 4 页文字教程已被 D-87 的练习场教程替代；v85 只保留开始界面清理。

## D-90 新手教程练习场（v86）

- 用户反馈：4 页文字教程太简陋，且形式不对；希望在打怪界面里做指引，顺便教选定职业的特殊玩法；同时保留教学入口，方便以后重看。
- 改动：
  1. 新增 `core/TutorialSystem.ts`：`startTutorial/updateTutorial/finishTutorial`。复用同一 GameCore/战斗画面，`tutorialMode` 冻结波次（`WaveSystem.updateWave` 直接返回），放 0 伤害、9999 血、无掉落的木桩；玩家不会在教程里死亡。
  2. 步骤：0 移动 → 1 冲刺 → 2 自动攻击命中 → 3 职业课 → 4 捡经验球 → 5 完成。射手：目标保持在 60% 射程外；法师：站定法阵一次命中 ≥2 个木桩。经验球在步骤 4 生成，拾取后完成。
  3. 钩子：`PlayerSystem` 记录冲刺、`CombatSystem` 记录命中、`MageSystem.detonate` 记录法师站定多目标、`ProgressionSystem` 记录教学经验球拾取；`Simulation` 末尾推进教程。
  4. `GameUI`：开始界面保留「新手教程」入口（先选射手/法师，随时可重看）；首次选择职业自动进入练习场；顶部 `#tutorial-hud` 非阻塞步骤条（当前键位动态显示、跳过教程、完成后「开始正式战斗」）。
  5. `data/tutorialState.ts`：`pixelrogue_tutorial_v1` v1 按职业记录已看；完成/跳过后写回，之后选择该职业直接正式开局。教程完成/跳过均 `startGame(prof)` 正式开局，练习场经验/构筑不保留，初始天赋面板照常。
- 验证：`typecheck` ✓、`build` ✓；e2e 5933：
  - 首次点射手自动进入教程（1 个 0 伤害木桩），HUD 1/5；移动/冲刺/命中/远距离/经验球逐步推进到 5/5，点击开始后 tutorialMode=false、pendingLevels=1、seen.shooter=true。
  - 开始界面教程入口 → 选法师：3 个木桩、0/5；实际站定法阵命中 3 个后从 3/5 进到 4/5；跳过写 seen.mage=true 并正式开局。
  - 教学经验球真实生成并被磁吸拾取后进入 5/5。
- 说明：入口永远可用；首次自动仅按职业各一次；教程不弹初始天赋，正式开局后照常。旧 `pixelrogue_tutorial_v1` 未知/损坏时视为未看。

## D-91 飘字固定槽位性能优化（v87）

- 用户反馈：后期强化弹满级后仍有轻微卡顿；要求不改变数字内容/样式，只优化渲染。
- 根因定位：
  1. 静态对照：160 个固定真实伤害 label 同时渲染，帧间隔约 4ms；
  2. 动态高压（80 怪、161 条飘字、266 个 label、手动提高攻速/多重）：帧间隔约 150ms；
  3. `PixelPainter.fillText` 按绘制顺序分配 label，飘字过期后后续文字整体前移，导致大部分 label 每帧 `setText`/颜色/字号变化，Phaser Text 重建 canvas 并上传纹理。贵的不是 label 数量，而是每帧重建。
- 改动：
  1. `rendering/PixelPainter.ts`：拆出 `TextLabelPool`；HUD 使用顺序池，浮动文字使用独立固定槽位池；公开 `fillTextSlot(slot, ...)`；`counts.text` 合计两个池。
  2. `rendering/draw.ts`：用按 GameCore 隔离的 `WeakMap` 维护每条 `FloatingText` 的固定槽位组（普通 2 层、真实 3 层、真实暴击 4 层）；文字过期时回收槽位，新文字只在首次绘制时建纹理，之后只更新坐标/透明度/深度。
  3. HUD 文字保持原顺序池与缓存逻辑，不受影响。
- 验证：`npm run typecheck`、`npm run build` 通过；同一高压沙盒（80 怪、136 条飘字、497 label、34 弹，已恢复真实伤害分层样式）帧间隔约 **150ms → 5.4ms**（p95 8.5ms、max 16.7ms）；截图确认数字逐条显示、颜色/字号不变。按 2026-10-29 标准未运行 Vitest / Playwright。
- 沙盒：新增 `?test=special-swarm`（满级强化弹 + 全部升级 + 80 只 5000 HP、0 伤害、0 经验的沙包，死亡自动补充），用于复现后期多目标真实伤害飘字压力；与 `?test=special-max`、`?test=dash-special` 一样仅在 DEV/E2E 生效。

## D-92 法师构筑与星陨路线（v88）

- 用户裁定（2026-10-30）：法师体系优化先做「构筑与星陨路线」；星陨死卡转为陨星收益；残域走「引力残域」；双修/三修不再依赖抽卡。
- 改动：
  1. `TalentSystem.rollPicks` 新增秘传保底：`双修`/`三修` 在 `canOffer` 为真且未出现在候选时，替换最后一个槽位（不额外消耗 `Math.random`）；刷新仍可放弃。
  2. `MageSystem` 新增 `mageMeteorFall`（速咏 −30%）、`mageMeteorInterval`（连咏 −20%）、`mageMeteorRadius`（属性范围 × 广域符印 × 三连聚爆）、`mageDomainRadius`（属性范围 × 广域符印）、`mageDomainSlowFactor`（引力残域）。
  3. `updateMeteorRoute` 的落点提前量、落地时间、间隔、陨星/残域半径全部改走上述函数。
  4. `EnemySystem` 法师路径移速乘 `mageDomainSlowFactor`（射手路径不调用，保持逐位不变）。
  5. `mageBalance.domainSlow = 0.25`、`domainStatusInterval = 1`；速咏/连咏/广域符印/元素残域的卡面动态文案在星陨路线下切换口径；元素残域的当前效果写明「引力残域：领域内敌人移速 −25%」，机制说明按当前持有元素特化为燃烧领域 / 霜冻领域 / 电场（伤害类型随元素）。
  6. 元素残域每秒给领域内敌人补一次对应元素状态（火 +1 层灼烧 / 冰 +1 层凝冰 / 雷刷新麻痹），与 DoT tick 独立；只走 `applyElementStack`，不触发闪电链、反应与冻结音效。
- 验证：`npm run typecheck` ✓、`npm run build` ✓（74 modules）。按 2026-10-29 标准未运行 Vitest / Playwright。
- 基线：法师满足前置后的三选一序列会变化；若测试断言法师抽卡序列/星陨半径/间隔，会过期，留待授权测试批次。
- 环境：本机 Git Bash 的 PATH 无 node/npm，本次使用 `C:\Users\Administrator\.workbuddy\binaries\node\versions\24.22.1\node-v24.22.1-win-x64`（先 export PATH）。

## D-93 新手教程节奏修复（v89）

- 用户反馈（2026-10-30）：法师的新手教程中间几步一下就跳过去，没看清。
- 原因：教程步骤按条件即时推进。法师开局自动施法，步骤 2「自动攻击命中」与步骤 3「站定法阵命中至少 2 个」都会瞬间达成；步骤 4 的教学经验球生成在 24px 外、磁吸范围 36px，生成即被吸走。三步几乎连跳。
- 改动：
  1. `GameCore` 新增 `tutorialStepReady`；`TutorialSystem.updateTutorial` 只判定条件，满足后 HUD 出现「下一步」按钮，由玩家点击 `advanceTutorial` 推进（不再自动跳步）。
  2. 教学经验球改为在玩家身后 64px（磁吸范围外）生成，玩家需要走过去；步骤 4 文案同步为「走过去拾取」。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。按 2026-10-29 标准未运行 Vitest / Playwright。
- 兼容：只影响教程模式；正式局不变。射手教程同样受 2.5s 最短停留（原先也可能被自动攻击瞬间推过步骤 2）。

## D-94 C 面板一次性天赋文案精简（v90）

- 用户反馈（2026-10-30）：C 面板一次性天赋显示「Lv.1 / 1」与「当前等级生效效果」，和机制说明重复。
- 改动：`GameUI.renderTooltip` 仅对 `u.max > 1` 的卡显示等级行与「当前等级生效效果」区块；一次性天赋只保留机制说明（`dyn`/`d`）。`cur` 数据保留，置换结果等其它路径继续使用。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。按 2026-10-29 标准未运行 Vitest / Playwright。

## D-95 波末宝箱自动飞行修复（v91）

- 用户反馈（2026-10-30，作弊服）：有时宝箱不在每波结束后自动飞向角色，属性选择界面迟迟不开。
- 原因：v79 的「满血不吸附」同时作用于宝箱波末自动飞行（`b.auto && p.hp < p.maxhp`）；收球阶段 `WaveSystem` 要等 `gems.length === 0 && boxes.length === 0` 才 `enterRest()` / 开面板，满血时宝箱留在原地，流程被卡住。
- 改动：`ProgressionSystem` 的宝箱波末自动飞行去掉 `p.hp < p.maxhp` 条件；血瓶的满血不吸附保留（不阻塞面板）。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。按 2026-10-29 标准未运行 Vitest / Playwright。
- 口径：v79 的「宝箱满血不吸附」撤销——波末清场属于流程收尾，优先保证属性面板能开；满血拾取仍回 0 血、属性照常。

## D-96 射手教程修复与强化箭教学（v92）

- 用户反馈（2026-10-30，作弊服）：射手教程的木桩会被击退越推越远；教程没有说明射手最核心的「攻击叠条解锁新形态」。
- 原因：
  1. 木桩 `speed = 0` 只停 AI 移动；子弹命中写入的 `kx/ky` 仍由 `applyKnockback` 每帧位移。
  2. 射手教程第 3 步只讲「保持距离」，未提强化箭、黄条与升级。
- 改动：
  1. `Enemy.noKnock?`（可选字段，仅教程木桩设为 true）；`applyKnockback` 遇 noKnock 清零 `kx/ky`。
  2. `GameCore.tutorialSpecialHits` 计数；`ProjectileSystem` 在 tutorialMode 下每次强化箭命中 +1；进入第 3 步时清零。
  3. 射手第 3 步条件 = 目标保持在 60% 射程外 + 命中 3 发强化箭；文案改为「强化箭：每 3 发自动变成强化箭；命中填充角色下方黄条；升级解锁导弹 / 激光 / 追踪等新形态」。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。按 2026-10-29 标准未运行 Vitest / Playwright。
- 说明：`noKnock` 为可选字段，普通敌人不设置，parity 实体形状不变。

## D-97 作弊面板清空天赋（v93）

- 用户需求（2026-10-30）：作弊服增加「清空身上所有天赋」。
- 实现：`GameCore.devClearTalents()` 清空 `player.picks/upCounts`，并重置依赖天赋的运行态（护盾/狂热/冷却、冲刺窗口、法阵读条、充能/陨星/残域/护盾/残影、元素补选待办），随后 `recompute()` 重算属性；保留属性加点、等级/经验、强化箭等级与升级、血包永久成长。
- `DevPanel` 新增「清空天赋」按钮（仅 `import.meta.env.DEV` 实例化），生产包不暴露。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。按 2026-10-29 标准未运行 Vitest / Playwright。
- 说明：C 面板重新打开即可看到清空后的列表；若在选卡面板打开时清空，当前面板不自动关闭（DEV 工具，保持简单）。

## D-98 教程首步响应与强化箭阶段调试（v94）

- 用户反馈（2026-10-30，作弊服）：教程第一步按 WASD 后半天不出现「下一步」；作弊服需要能把强化箭回退到指定阶段。
- 教程：步骤 0 原先只判定与起点距离 ≥40px（基础移速下约 0.6s），短按不明显。新增 `tutorialMoved`：`PlayerSystem` 检测到任意移动输入即置位，步骤 0 条件改为 `tutorialMoved || 距离 ≥40`。
- 作弊服：`SpecialSystem.devSetSpecialLevel(level)` 设置 `specialLevel`（1–12）、`specialXp = 0`，并按等级重建升级（L4 起每级 1 条，确定性取 `SPECIAL_UPGRADES` 前 N 条）；DevPanel 新增「强化箭」下拉 + 应用按钮。
- 保留：属性、等级、血包成长；强化箭升级按阶段重建（非随机）。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。按 2026-10-29 标准未运行 Vitest / Playwright。

## D-99 教程木桩免击退补全（v95）

- 用户反馈（2026-10-30，作弊服）：射手教程的防击退并没有解决，木桩仍会被推远。
- 原因：`Enemy.noKnock` 只挡住了 `applyKnockback` 的持续击退速度；`CombatSystem.hurtEnemy` 命中瞬间还有 `e.x += kx / e.y += ky` 的直接位移，敌人分离也会推动木桩。
- 改动：
  1. `CombatSystem.hurtEnemy` 的直接位移增加 `!e.noKnock`。
  2. `EnemySystem` 的敌人分离对 `noKnock` 敌人不产生位移。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。按 2026-10-29 标准未运行 Vitest / Playwright。
- 说明：仅教程木桩设置 `noKnock`，普通敌人无该字段，行为逐位不变。

## D-100 教程按钮快捷键（v96）

- 用户需求（2026-10-30）：给新手教程的「下一步」和「跳过教程」加默认快捷键，并用括号字母形式附在中文后面。
- 实现：
  1. `data/tutorialState.ts` 新增 `TUTORIAL_NEXT_KEY = "f"`、`TUTORIAL_SKIP_KEY = "x"`。
  2. `GameUI.handleTutorialKey`：仅在 `state === "play"`、`tutorialStep < 5` 时生效；F 需要当前步骤已就绪，X 直接跳过；与自定义动作键（移动/冲刺/暂停/属性）冲突时返回 false，让动作键优先。
  3. `GameScene` 的 keydown 在 `event.repeat` 之后、其它游戏输入之前调用；消费后 `preventDefault`。
  4. `index.html`：按钮文字改为「下一步（F）」「跳过教程（X）」。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。按 2026-10-29 标准未运行 Vitest / Playwright。
- 说明：F/X 不进入可改键列表；若玩家把 F/X 改成动作键，动作键优先，教程按钮仍可点击。

## D-101 天赋卡固定高度（v97）

- 用户反馈（2026-10-30）：天赋选择刷新后，如果新卡文本量少于旧卡，卡片框高度会变化，整排跳动。
- 原因：`#bp-cards .card` 只有 `min-height: 22vmin`，长描述会把卡片撑高；刷新成短描述卡后缩回。
- 改动：
  1. `#bp-cards .card` 改为固定 `height: 26vmin`（保留原宽度与内边距）。
  2. `.ds` 说明区改为可内部滚动（`overflow-y: auto` + `min-height: 0`），新增 `.ds-inner` 保持短文本垂直居中；`drawCards` 包一层 `.ds-inner`。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。按 2026-10-29 标准未运行 Vitest / Playwright。
- 说明：只改天赋三选一卡片；属性四选一卡片未动。

## D-102 属性生命保持血量百分比（v98）

- 用户反馈（2026-10-30）：属性选择「生命」时，如果当前不是满血，只加最大生命、当前生命不变，血量百分比反而下降。
- 改动：`AttributeSystem.chooseAttr` 在应用属性前记录 `hp / maxhp`；`recompute` 后若选择的是 `maxHp` 且上限确实提高，则按 `round(newMax × ratio)` 回填当前血量（夹在 1..newMax）。满血选择后仍为满血。
- 范围：只影响属性面板的「生命」选择；天赋、血包与其它回血逻辑不变。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。按 2026-10-29 标准未运行 Vitest / Playwright。

## D-103 属性面板整理与强化弹说明（v99）

- 背景：本批原在 `feat/special-text-perf-v87` 上编号 v88 / D-92；PR #166 只合并了 v87，随后上游进入 v88–v98 / D-92–D-102。本批从最新 `upstream/main` 新建 `feat/special-panel-pacing`，顺延为 v99 / D-103。
- 用户反馈：C 面板「当前升级」把所有名称挤在一行，长列表换行后很难读，也看不到具体效果；射手面板还有火焰/雷电/冰霜增伤这类无用行，旧「魔弹伤害」「全局伤害」需要调整，暴伤应显示百分比；术语统一为「强化弹」；当前没有来源的「减伤」行可以移除。
- 改动：
  1. `index.html`：强化弹组在摘要 `#stat-special` 下方新增默认折叠的 `<details>`「当前升级」，内部为 `#stat-special-upgrades-list` 列表容器。
  2. `ui/GameUI.ts`：摘要只保留等级、强化穿透、飞行、下一级经验；满级时等级行直接显示 `MAX`，不再显示 `Lv.12 / 12 · MAX`；当前升级按获取顺序逐条渲染名称与 `SPECIAL_UPGRADES.desc`，标题显示 `当前升级 (n/9)`；法师隐藏摘要/标题/列表。射手输出行移除火焰/雷电/冰霜增伤，原「魔弹伤害」拆为「普通魔弹」与「强化弹伤害」，全局增伤仅在非零时显示；暴击伤害由 `×2.0` 改为百分比 `200%`；生存面板移除「减伤」行，射手隐藏当前无来源的三系抗性（法师保留）。
  3. `styles/game.css`：升级列表独立纵向滚动，最大高度 30vmin；每项名称独占一行、说明在其下方，避免右栏窄宽度下说明被挤压；`<summary>` 增加展开/收起箭头并隐藏浏览器默认 marker。
  4. 术语：全项目玩家可见文本与相关注释将「强化箭」统一为「强化弹」；内部标识（specialShot/SpecialSystem）不变。
- 验证：`npm run typecheck`、`npm run build` 通过；受控 C 面板（满级 9 条升级）标题为「当前升级 (9/9)」，列表 9 项、含完整说明且可滚动，默认折叠、点击标题可展开/收起；射手输出不再出现三系增伤行与减伤行，生存不再出现三系抗性，暴伤显示 `200%`；法师整组隐藏。按 2026-10-29 标准未运行 Vitest / Playwright。

## D-104 强化弹升级档位加权（v100）

- 用户反馈（2026-10-30）：强化弹升级纯随机，完全追踪、完全真实伤害可能第一抽就出，激光也不适合第一抽；希望改成权重或固定顺序。
- 方案：固定档位 + 档内加权随机。9 条升级最终仍全部获得（L4-L12 每级 1 条），随机只决定顺序，因此硬门槛保证曲线、权重只负责同档偏好。
- 改动：
  1. `data/specialShot.ts`：`SpecialUpgrade` 新增 `weight` / `minPick`；表按档位排序——第 1 档连发两颗(3)/导弹(3)/冲刺强射(2)/附带真实伤害(2)，第 2 档激光(2)/当前生命伤害(2)/最大生命伤害(2)，第 3 档完全追踪(1)/完全真实伤害(1)。
  2. `core/SpecialSystem.ts`：`gainSpecialXp` 以「已获得条数 + 1」作为抽次，过滤未获得且 `minPick <= 抽次` 的升级后按权重抽取；池抽空后自然从剩余升级继续。
  3. DEV `devSetSpecialLevel` 仍按表序取前 N 条：表改为档位排序后，前 N 条天然符合解锁顺序，逻辑未改。
- 受控模拟（临时脚本经 Vite SSR 驱动真实 `gainSpecialXp`，确定性 LCG，20000 局，每级只投刚好升级所需的 1 点经验）：
  - 0 违例（第 1 抽全部落在第 1 档；完全追踪/完全真实伤害从未出现在前 2 抽），0 局缺件（9 条齐全且不重复）。
  - 首抽分布：连发两颗 29.7% / 导弹 30.2% / 冲刺强射 19.9% / 附带真实伤害 20.2%。
  - 平均抽次：连发两颗与导弹 3.41、冲刺强射与附带真实伤害 4.36、激光 5.20、当前/最大生命伤害 5.21/5.23、完全追踪与完全真实伤害 6.92；后两者 7.8% 在第 3 抽提前出现，62.9% 落在第 7 抽及以后。
- 验证：`npm run typecheck`、`npm run build` 通过；按 2026-10-29 标准未运行 Vitest / Playwright。
- 说明：升级内容、数值、L4-L12 发放次数与 C 面板展示均不变；现有测试未断言随机升级顺序，若后续补测需固定 `Math.random`。

## D-105 射手天赋围绕强化弹重构（v101）

- 背景（2026-10-30）：强化弹加入后，射手原有 6 条天赋轴仍围绕普通弹穿透/单体标记，玩家感知不到与强化弹的联动；用户要求以强化弹为核心重做「完全没有联系」的路线。
- 用户裁定：
  1. 改造范围：核心 4 + 标记 3 + 生存/脱离/机动 8（共 15/18 张），距离 3 张保留为门控身份。
  2. 成长预算：强化弹基础触发 3→4 发；核心 L1 回到 3 发、L2 到 2 发，避免与现有 12 级/9 升级成长 double dip。
  3. 结构：单核心链 + L3 分叉（贯穿轨迹/齐射），标记为副路线。
  4. 四个待定项按建议定稿：冲刺强射移出升级池→机动线，新增第 9 升级「裂变」；核心 L1 首抽保底；标记只服务强化弹；先实现后按模型/试玩配平。
- 实现：
  1. `data/constants.ts`：`SPECIAL_SHOT_EVERY` 3→4。
  2. `core/AttackSystem.ts`：按 `快速装填`/`超载装填` 计算触发间隔（4/3/2）；`齐射` 只给强化弹 3 发×50%，普通射击保持原弹道数；`贯穿轨迹` 只给强化弹留轨迹；满距离档给强化弹 +1 穿透。
  3. `core/TalentSystem.ts`：射手首抽保底「快速装填」（替换最后一个槽位，不额外消耗随机数）。
  4. `data/talents/shooter.ts`：核心链改为快速装填/超载装填/贯穿轨迹/齐射；标记链改为贯穿标记/深痕/处决；生存/脱离/机动文案与触发改为强化弹装填；距离即收益补满档强化弹穿透。
  5. `core/TalentStatSources.ts`：核心链穿透/衰减来源随卡名迁移；移除三重射击的 `boltDmgMul` 投影。
  6. `core/CombatSystem.ts`：标记只由 `specialHit` 叠层、只放大强化弹伤害；处决只作用于强化弹；新增「裂变」击杀碎片。
  7. `core/EnemySystem.ts`：惊弓装填下一发；逆矢改发 150% 强化弹；旧标记 5 秒维持逻辑移除（标记常驻）。
  8. `core/PlayerSystem.ts` / `core/GameCore.ts`：新增 `specialLoaded` 装填标记；疾行冲刺后装填，双段疾冲推进计数；移除 `dashSpecialT`。
  9. `data/specialShot.ts`：移除 `dashSpecial` 与 0.8 秒窗口，新增 `fission`（击杀最多 2 枚 50% 碎片，碎片为普通弹，不再触发裂变）。
  10. `src/game/scenes/GameScene.ts`：`?test=dash-special` 改为授予 L12 + 疾行，用于验证「冲刺→下一发强化弹」。
- 受控验证（Vite SSR 驱动真实 GameCore）：
  - 触发节奏：无核心链 `nnnS`、仅 L1 `nnS`、L1+L2 `nS`。
  - 齐射：普通 1 发；强化弹 3 发，单发 50%，`multishot` 保持 1；贯穿轨迹普通弹 `trail=0`、强化弹 `trail=0.6`。
  - 首抽保底：射手 500/500 次三选一含快速装填；法师 0/200。
  - 标记：普通命中不叠层也不吃增伤；强化弹第 1 发落标记、第 2 发 +15%；深痕后第 3 发 +30%；处决强化弹 276 vs 普通 100（暴伤 2.0+0.4）。
  - 支线：疾行冲刺后 `specialLoaded=true`、射速窗口 0.48s；双段疾冲 2→3 后下一发强化；冷读/滞空/赌命闪避后均装填/全强化，滞空 `hurtCd=0.5`；逆矢 1 发强化弹 dmg 29.25 / pierce 2（L1）；惊弓装填；裂变强化弹击杀生成 2 碎片，普通击杀 0；升级池 9 条、无 dashSpecial、有 fission。
  - 距离：95% 射程下普通弹 pierce 1、强化弹 pierce 3（职业 1 + 等级 1 + 满档 1）。
  - 升级池：9 条、无 dashSpecial、含 fission；20000 局真实 `gainSpecialXp` 加权抽取 0 违例 / 0 缺件，首抽导弹 37.2% / 连发两颗 37.4% / 附带真实伤害 25.4%，裂变 min 2 / avg 5.19，完全追踪与完全真实伤害 min 3 / avg 6.90。
- E2E（5186，MODE=e2e）：
  - `?test=dash-special`：L12、仅疾行、无升级；冲刺结束 `specialLoaded=true`，下一发 special、pierce 7、dmg 33.8。
  - `?test=special-max`：9 条升级、fission 存在、dashSpecial 不存在；强化弹 2 发（连发两颗）+ 1 激光 + 1 导弹，pierce 7。
  - `?test=special-swarm`：80 只沙包、9 升级、fission 存在，无崩溃；counts 约 text 15 / images 81。
  - 天赋联动：学快速装填+超载装填+齐射后，普通 1 发 pierce 3，强化弹 3 发 pierce 9、单发 16.9；齐射后贯穿轨迹不再可抽。
  - 备注：浏览器失焦会自动暂停（state=pause）；受控检查前先恢复 state=play，不是本次改动引入的问题。e2e 服务已停止，5186 无 LISTENING。
- 验证：`npm run typecheck`、`npm run build` 通过。
- 测试基线：`tests/game.test.ts`、`tests/s2-shooter-pool.test.ts`、`tests/parity.test.ts` 与 `tests/fixtures/balance-baseline.json` 仍引用破甲箭/弹道贯穿/三重射击等旧卡；按 2026-10-29 标准未运行 Vitest、未改基线，留待授权测试批次统一处理。
- 未验证/风险：L2 每 2 发 + 齐射 3 发 + 连发两颗 = 每 2 发 6 颗强化弹，XP 与伤害可能 double dip；裂变在 80 怪沙盒的长期压力未做帧采样；自然试玩手感待用户确认。数值（+15%/层、150% 逆矢、裂变 50%）均为首版占位。

## D-106 战士疾冲路径表现（v102）

- 用户反馈：战士「疾冲」的可造成伤害路径不明显，需要更帅一点。
- 背景：战士原型来自 `upstream/feat/warrior-base`（13 张卡），本分支 `feat/warrior-tuning-v1` 已合并 `upstream/main`（v99–v101）为 `ae132c7`；本次只改疾冲路径表现，不动伤害数值与其他战士卡。
- 改动：
  1. `core/GameCore.ts`：`warriorQi` 增加 `kind: "dash" | "qi"`。
  2. `core/WarriorSystem.ts`：疾冲表现寿命 0.12→0.42 秒；`kind:"dash"`；沿路径生成 12 颗确定性火花（无 Math.random）；剑气保持 `kind:"qi"` 的细线。
  3. `rendering/draw.ts`：疾冲绘制 11px 外辉 + 5px 中层 + 白热芯线，末端 17/13/9px 三层前向斩击弧；剑气仍走原细线分支。
- 验证：`npm run typecheck`、`npm run build` 通过。e2e 受控（太刀、9 只 5000 HP 沙包、冲刺穿过）：生成 1 条 dash 轨迹（t≈0.37）、25 个粒子，前 3 只敌人掉血，路径判定正常；用 Phaser canvas snapshot 保存到 `output/warrior-dash-preview.png`（gitignored），80/80 血量版本已在会话可视化中展示。
- 说明：截图工具因 in-app browser 可见性限制失败两次，改用页面内 `canvas.toDataURL` + 本地接收器保存；视觉最终配色/宽度待用户试玩确认。按 2026-10-29 标准未运行 Vitest / Playwright，未改测试基线。

## D-107 教程文案与开始战斗快捷键（v103）

- 用户需求（2026-10-30）：教学关卡最后的「开始正式战斗」也配 F 快捷键，并顺便更新射手教程文案——强化弹现在不是每 3 发。
- 背景：PR #173 已合并，上游 main 为 `5ffb68f`（v102）；本批从最新 main 新建 `feat/tutorial-start-hotkey`。
- 改动：
  1. `ui/GameUI.ts`：`handleTutorialKey` 在 `tutorialStep >= tutorialTotalSteps(prof)` 时，F 直接调用 `finishTutorialRun()`；动作键冲突检查仍在最前（F 被改绑为动作键时动作键优先）。「下一步」仍需 `tutorialStepReady`，X 跳过不变。
  2. `index.html`：最终按钮文字改为「开始正式战斗（F）」。
  3. `ui/GameUI.ts` 完成页文案：「准备好了，按 F 或点击按钮开始正式战斗。」
  4. `ui/GameUI.ts` 射手教程第 3 步：标题改为「强化弹」，正文改为「默认每 4 发自动变成强化弹；拿到快速装填后回到 3 发」，经验条不再写「黄条」。
  5. `data/tutorialState.ts` / `scenes/GameScene.ts` / `core/TutorialSystem.ts` / `core/GameCore.ts`：快捷键与强化弹注释同步。
- 验证：`npm run typecheck`、`npm run build` 通过。e2e 受控（5186，已停止）：
  - 教程最终步：`btn-tutorial-start` 可见且文字为「开始正式战斗（F）」；调用 `handleTutorialKey("f")` 返回 true，`tutorialMode=false`、`state=play`、`prof=shooter`、`pendingLevels=1`（正式开局）。
  - 回归：步骤未就绪时 F 返回 false；就绪后 F 推进到下一步；X 跳过仍生效。
- 说明：未运行 Vitest / Playwright，未改测试基线；F 被玩家改绑为动作键时仍按既有规则让动作键优先，按钮点击始终可用。


## D-108 太刀素材刀光、战士手感与二级职业选择（v104）

- 用户反馈（2026-10-30）：太刀刀光改用现成素材；初始 5% 吸血偏多；太刀不应出重斩；连斩触发不要跳字；被攻击时贴身的怪也不出刀；主界面只留一个开始入口，二级再选职业。
- 分支：`feat/warrior-base`（7b619c3 已在 main 中），合并 `origin/main`（v99–v103）后交付；合并冲突仅 `ui/GameUI.ts` 的 C 面板输出行，保留大剑重斩行 + main 的射手普通/强化弹两行。
- 改动：
  1. 太刀索敌/命中 30→34（`warriorBalance`）；素材刀光中心固定角色前方 22px、外缘与 34 对齐；实测 31/33px 木桩出刀并掉血，35px 外不出刀。
  2. 初始吸血 `lifesteal 0.05→0.04`，C 面板显示 4.0%。
  3. 重斩仅大剑：`WarriorSystem` 的 heavy 判断加流派限制；C 面板太刀不再显示重斩行；大剑第 3 下仍为 250%（17→42.5）。
  4. 连斩移除 `addText("连斩")`；回血与重置间隔不变。
  5. 太刀素材（PR #172）：10 帧 32×32 顺/逆时针精灵表；`GameScene` 启动时分帧为独立纹理，`draw.ts` 按 slash 进度取帧；右半圆用顺时针表、左半圆用逆时针表，中心 = 玩家 + 22×方向；刀光寿命 0.167s，淡入淡出已烘焙在帧里。
  6. 开始界面：主界面只保留「开始游戏」；新增 `ov-prof-pick` 二级职业选择，职业卡数值由 `statBase` 渲染生命/移速/基础攻击/护甲（战士 9/17，标注太刀/大剑）。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。e2e 受控四方向截图：左右镜像、上下半圆映射正确；职业选择 → 战士流派 → 返回链路无控制台报错。
- 测试影响：browser e2e 仍点击 `#btn-start` 期望直接开射手局，现改为打开职业选择；按 2026-10-29 标准未改测试，留待授权测试批次统一处理。
- 说明：程序化月牙与动画版已移除；刀光只使用 PR #172 的素材，后续调整走素材 PR。

## D-109 怪物多样性：波次主题与三种新怪（v105）

- 用户需求（2026-10-30）：丰富怪物，要求有想象力和多样性；批准第一批方案「波次主题 + 战鼓手 + 角兽 + 裂胶史莱姆」，按项实现。
- 设计约束：
  1. 游戏开火是自动的，反制只能落在走位、先杀谁、清群方式上；不做反伤、弹反、长时间无敌这类「不能打」的惩罚。
  2. 480×270 视野 + 160 同屏上限，预警和地面效果必须一眼可读，新 AI 保持每敌 O(1)，光环用每帧鼓手列表做 O(n×鼓手数) 检查。
  3. 新怪会稀释权重，因此用主题表而不是继续往同一个池里加类型；主题首次出现时用一次保底刷新保证可感知。
- 实现：
  1. `data/enemies.ts`：新增 splitter（30 HP / 50 速 / 9 攻 / r5 / 2 XP / 护甲 20 / 火抗 0.2 / 冰弱 0.1）、隐藏子体 splitling（w0 999、不进入主题表）、charger（44 / 34 / 14 / r6 / 2 XP / 护甲 30 / 冰弱 0.15）、drummer（28 / 36 / 6 / r4 / 2 XP / 护甲 10 / 雷抗 0.2）；新增 `CHARGER_CHARGE` 与 `DRUMMER_AURA`，判定、预警线和文案共用同一组参数。
  2. `data/enemies.ts`：`WAVE_THEMES` 取代 `WAVE_WEIGHTS`——1–3 潮涌、4 前哨、5–6 冲锋、7–8 鼓阵、9–10 巢穴、11–12 兽群、13–16 仪式、17–20 混合、21+ 狂潮；`enemyWeight` 只读主题表，未列入主题的类型返回 0；5 波/7 波/9 波分别以 charger/drummer/splitter 作为 signature。
  3. `core/WaveSystem.ts` / `core/GameCore.ts`：每波开始写入 `themeGuarantee`；第一个非精英刷新强制为主题怪，消费后回到权重；波次提示改为「WAVE n · 主题」。
  4. `ui/GameUI.ts`：暂停 C 面板的当前波次追加主题名。
  5. `core/CombatSystem.ts`：裂胶死亡先分裂、再结算击杀爆炸；2 只 splitling 继承 45% maxHP、50% 攻击、1.15× 移速，xp 0、noDrop、r3，受 160 同屏上限；子体不再分裂，爆炸可以连子体一起清。
  6. `core/EnemySystem.ts`：角兽 windup 0.6s → dash 0.5s / 430 速（215px）→ stun 1.2s；方向在预警时锁定，撞墙或时间结束进入硬直；硬直免接触伤害，冲锋接触 ×1.3。战鼓手保持 90–150px 中后距离，120px 光环 +30% 移速 / +15% 伤害；多鼓手不叠加，冻结时不提供光环；光环作用于接触、射手子弹、自爆和角兽接触。
  7. `rendering/sprites.ts` / `rendering/draw.ts`：新增双核裂胶、裂胶子体、独角角兽、紫袍战鼓手贴图；角兽红线预警 + 金色速度线 + 头顶转星，战鼓手 120px 细光环 + 近身脉冲。
  8. `codex/codexData.ts`：图鉴新增裂胶史莱姆、角兽、战鼓手；splitling 不登记，击杀日志对未知类型安全忽略。
- 数值预算：主题期望 XP/刷怪约 1.00（1–3）、1.41（4）、1.54（5–6）、1.74（7–8）、1.77（9–10）、1.52（11–12）、1.74（13–16）、1.77（17–20）、1.78（21+）；相对旧权重带约 −5%～+10.6%，配额、等级阈值与精英规则未改。
- 受控验证（临时 Vitest 脚本，跑完删除）：
  - splitter：死亡生成 2 只 splitling，`hp=max(1,round(maxhp×0.45))`、`maxhp` 同步、`noDrop=true`、`xp=0`；杀子体不再分裂。
  - charger：110 帧内实际出现 windup → dash → stun 三种状态。
  - drummer：10 帧内使 50 速史莱姆的位移大于无鼓手时的 1.2 倍；射手子弹伤害 10 → 11.5。
  - 主题：1/4/5/7/9/11/13/17/21 映射正确，`enemyWeight` 的新怪权重正确；5 波第一个非精英刷新为角兽，`themeGuarantee` 消费后清空。
- 构建：`npm run typecheck`、`npm run build` 通过。
- e2e 受控（5186，MODE=e2e）：同屏显示裂胶子体、战鼓手 120px 光环、角兽红色预警线；`WAVE 5 · 冲锋` 文字与 `themeGuarantee=charger` 已验证。另新增仅 DEV+E2E 的 `?test=enemy-demo`：自动开局、玩家 9999 HP、强化弹 L12 + 9 条升级、6 只移动混合怪并持续补充；敌人伤害暂置 0，便于手动操控观察玩家输出。5186 当前保持运行供试玩。
- 测试基线：新增 ETYPES、图鉴条目和主题权重会影响 codex、parity、enemy-spawn、early-pace 等旧断言；按 2026-10-29 标准未运行 Vitest、未改基线，留待授权测试批次统一处理。
- 未验证/风险：角兽 5 波冲锋接触约 22 伤害（14×1.22×1.3），叠加战鼓手约 25；0.6s 预警是否足够反应需自然试玩。裂胶在 9–10 波权重约 21%，清场时间可能上升。多只战鼓手的光环圈可能造成视觉噪音；主题 XP 为模型估算，真实等级节奏待试玩。

## D-110 第二批怪物：蛛网、伏击与精英词缀（v106）

- 用户需求（2026-10-30）：继续第二批怪物扩展，在本地 v104 提交 `9ff5355` 之后实现（该提交在最终版本中顺延为 v105）织网蛛、掘地虫和精英词缀，并保留可操控的 e2e 演示。
- 实现：
  1. `data/enemies.ts`：新增 spinner（26 HP / 34 速 / 8 攻 / r4 / 2 XP / 护甲 12 / 火抗 0.2 / 冰弱 0.1）与 burrower（40 / 46 / 16 / r5 / 3 XP / 护甲 20 / 火抗 0.1 / 冰抗 0.15）；新增 `WEB_ZONE`、`BURROWER`、`ELITE_AFFIX_FROM`、`ELITE_AFFIXES`、`ELITE_AFFIX_INFO`。
  2. `core/GameCore.ts` / `core/PlayerSystem.ts` / `core/EnemySystem.ts`：新增 `webZones`；织网蛛每 2.8 秒在目标脚下放网，先 0.45 秒金圈预警，再持续 2.8 秒；玩家在网内普通移动 ×0.6，冲刺不受影响；同屏最多 12 张，网到期自动清理。
  3. `core/EnemySystem.ts`：掘地虫状态机 dive 0.35s → under 0.8s（150px/s 朝目标突进）→ surface 0.5s 黄圈收缩预警 → 恢复追逐；钻地状态不进入 `nearestEnemy` 的自动索敌，也不结算接触伤害；地下只画土丘与扬尘。
  4. `core/EnemySystem.ts` / `core/CombatSystem.ts`：精英从第 8 波起用生成 seed 确定性抽 1 条词缀——split（死亡生成 2 只 25% maxHP、45% 攻击、noDrop 的同类型非精英）、summon（每 5 秒召唤 2 只 70% HP/noDrop 蝙蝠，存活蝙蝠上限 12）、nova（0.55 秒预警后 95px 冰霜伤害 ×1.2，冷却 4.5 秒）。
  5. `rendering/sprites.ts` / `rendering/draw.ts`：织网蛛八足紫青贴图、掘地虫棕甲金眼贴图；蛛网预警/网纹、掘地土丘/收缩圈、精英词缀彩色标记与冰霜新星预警圈。
  6. `codex/codexData.ts`：新增织网蛛、掘地虫；精英说明补上「生命 ×5」与三种词缀。
  7. `scenes/GameScene.ts`：`?test=enemy-demo` 增加 spinner/burrower 与一只随机词缀精英；同时允许 levelup 阶段启动 demo 初始化。
  8. 强化弹飘字：`CombatSystem.hurtEnemy` 把主伤害与 `trueFraction` 真伤层分开显示；主数字保持原样式，真伤层用 9/8px 银白 `+N` 紧跟右侧（`FloatingText.small`），完全真实伤害的主数字仍走原真实样式；`addText` 返回创建项并允许补充数字跳过纵向叠字，保证紧跟主数字。
  9. 强化弹主伤害飘字独立样式：`FloatingText.specialDmg` + `addText` 第 8 参数；金色主体 + 青色外圈，普通命中 8px 主体 + 9px 青圈；普通暴击保持 8px 金色，真实伤害样式优先于强化弹样式。
  10. 暴击独立样式：`FloatingText.critDmg` + `addText` 第 9 参数；普通暴击为 8px 金色主体 + 9px 橙红外圈，强化弹暴击为 9px 金色主体 + 10px 青色内圈 + 11px 橙红外圈，并新增四向金色/白色短火花（按敌人 seed，不消耗随机数）。普通大字提示不设置 `critDmg`，不受影响。
- 主题与经验预算：11–12「蛛巢」权重 18/24/8/8/8/8/16/6/4（spinner 16，首刷保底），期望 XP/刷怪 1.66；13–16「伏击」权重 14/12/6/8/6/6/6/6/6/8（burrower 8，首刷保底），期望 1.846；17–20 期望 1.865；21+ 期望 1.879。旧主题名「兽群/仪式」在 v106 分别改为「蛛巢/伏击」。
- 受控验证（临时 Vitest，跑完删除）：
  - spinner：吐网落在玩家位置，R=40、arm>0；网内 10 帧位移 < 无网位移 ×0.7；已有 12 张网时不再新增。
  - burrower：130 帧内出现 dive→under→surface；钻地时 `nearestEnemy` 返回 null、30 帧接触 0 伤害；清除状态后重新可索敌。
  - 精英词缀：第 7 波无 affix、第 8 波有；split 死亡生成 2 只非精英 noDrop 子体；summon 一帧后生成 2 只 noDrop 蝙蝠；nova 先进入 warning，45 帧内对 9999 HP 玩家造成伤害。
  - 飘字：100 原始伤害 + 30% 附带真伤生成两条 text——主条 `100` 保持普通样式，补充条 `+30`、`trueDmg=true`、`small=true` 且 x 在主条右侧；主伤害为完全真实类型时主条仍为 `trueDmg=true`，补充条依旧为小号。强化弹物理直击主条带 `specialDmg=true`；普通暴击不带该标记；完全真实主条优先 true 样式、不带 special 标记。
- 构建：`npm run typecheck`、`npm run build` 通过。
- e2e：5186 MODE=e2e 运行中（`?test=enemy-demo`），场上包含 8 只常规移动怪 + 1 只随机词缀精英 + 持续补充；玩家 9999 HP、强化弹 L12/9 升级。另提供 `?test=partial-true`：只保留「附带真实伤害」、玩家 9999 HP、单只 10000 HP 精英、50% 暴击，用于明确验证主伤害与小号 `+N` 的分离显示和强化弹暴击样式；按 T 可在战斗中切换「完全真实伤害」对比主数字样式。注意浏览器标签失焦会触发游戏自动暂停，点击画面或按 P 恢复；此环境后台标签不保证持续渲染，实际操控请在可见浏览器中打开。
- 测试基线：新增类型/图鉴/主题/精英字段会进一步使 codex、parity、enemy-spawn、early-pace 等基线过期；按 2026-10-29 标准未运行 Vitest、未改基线，留待授权测试批次统一处理。
- 未验证/风险：蛛网与掘地虫的实际手感、蛛网在 480×270 下的视觉密度、精英三词缀的随机强度都待自然试玩；掘地期间只跳过自动索敌与接触，飞行中的弹丸和范围伤害仍可能命中（刻意保留的可反制空间）；精英词缀仅在精英生成时确定，不随波次变化。

## D-111 击退数值统一口径与 C 面板击退分区（v107）

- 用户反馈（2026-10-30）：击退数值散落在各系统里、口径不一（有的写初速、有的写位移），C 面板看不到各招式的击退强度。
- 分支：`feat/knockback-panel`（自 v104 / `b42a677` 起）。
- 改动：
  1. 新增 `data/knockback.ts`：`KNOCK` 表按「实际位移 px」登记 shooter（bolt 4 / charged 6 / missile 10 / laser 0 / reflect 4）、mage（cast 0 / meteor 4）、warrior（leap 12 / dash 0 / qi 14）、orbit 3、shock 6、thorns 4；`KNOCK_DAMP = 12` 与 `knockLevel()` 分级（— / 弱 <5 / 中 5–10 / 强 >10）同在此处。
  2. `MeleeSystem`：`KNOCK_DAMP` 从模块内部常量改为从 `data/knockback.ts` 导入，**`meleeSwing` 的 `knock` 入参语义不变（仍是初速）**，只是把「位移 → 初速」的换算收口到调用方。
  3. `WarriorSystem`：挥砍 `knock = style.knock × (heavy?1.2:1) × (breakout?…:1)` 后统一 `× KNOCK_DAMP`；跃击改为固定 `KNOCK.warrior.leap`。重斩倍率抽出 `WARRIOR_BALANCE.heavyKnockMul = 1.2`（原为硬编码 1.2）。
  4. `warriorBalance`：`knock` 字段语义改为「位移 px」，注释写明；太刀 40→4、大剑 120→10（对应位移约 3.3 / 10 px，大剑等价、太刀略增）。`swordQiKnock` 字段**移除**，剑气击退改由 `KNOCK.warrior.qi`（14px）承担，避免伤害表与击退表两套口径各自漂移。
  5. `ProjectileSystem`：普通魔弹维持 4px，强化弹 4→6px，反弹弹从写死 4 改为 `KNOCK.shooter.reflect`。
  6. `SpecialSystem` 导弹、`MageSystem` 陨星：原先 `hurtEnemy(..., 0, 0, ...)` 不击退，现按径向补上 10px / 4px。
  7. `CombatSystem`：护盾破碎反震的硬编码 `*6` → `KNOCK.shock`，荆棘受击反伤的 `*4` → `KNOCK.thorns`。这两处此前不在任何配置表里，是「击退共 18 处伤害入口」排查中发现的最后两个漏项；排查结论：其余 0 值入口（元素 DoT、地面灼烧、连锁闪电、法阵直伤、疾冲、激光）均属设计上的不击退，无需登记。
  8. `index.html` + `ui/GameUI.ts`：C 面板「输出」与「生存」之间新增「击退（弱 / 中 / 强）」分区，按 `prof` 与 `upCounts` / `specialUpgrades` 动态列出（法师按星陨路线切换法阵/陨星，战士按流派与破围·剑气·跃击·疾冲解锁，射手按特殊弹升级）；护盾反震与荆棘反伤在 `p.shield > 0` / `p.thorns > 0` 时追加显示。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。e2e 受控（5299，已停止）三职业实测渲染：
  - 射手 `普通魔弹 弱 / 强化弹 中 / 导弹 中 / 激光 —`
  - 法师 `法阵 —`（未走星陨路线）
  - 战士（大剑 + 破围/剑气/跃击/疾冲）`挥砍 中 / 重斩 强 / 破围挥砍（3 敌+）强 / 剑气 强 / 跃击 强 / 疾冲 —`
  - 无控制台报错，分区两列对齐，未与上下的「输出」「生存」重叠。
- 测试影响：按 2026-10-29 标准未运行 Vitest / Playwright、未改基线。已核对 `tests/melee.test.ts` 与 `tests/s4d-d2a-acceptance.test.ts` 直接向 `meleeSwing` 传初速（`knock: 240 / 100`），不经过 WarriorSystem 换算，故不受影响；战士/法师/特殊弹目前无位移断言，暂无预期过期项。
- 已知待讨论：「强」档阈值过宽（>10px 一律强），重斩 12 / 破围 12 / 剑气 14 / 跃击 12 全落在同一档，面板上无法区分强弱；若要拉开需重划阈值或调整数值分布。

## D-112 战士 C 面板基准值与键位文案跟随（v108）

- 用户反馈（2026-10-30，两条）：①战士 C 面板第一个应该是「近战伤害」，所有天赋伤害都基于此；
  ②改了暂停键位后，右下角暂停按钮后面依然括号写着 P。
- 分支：`feat/warrior-ui-panel`（自 v107 / `a2de6de` 起）。Closes #178 #182。
- 改动：
  1. `core/WarriorSystem.ts` 新增导出 `warriorSwingDamage(core)` = 攻击基线 × 流叠层倍率，
     作为战士伤害的统一基准；`updateWarriorCombat` 的实战伤害改为
     `warriorSwingDamage() × heavy × breakout × resolve`，**条件倍率外提**，
     使「面板显示」与「实战结算」共用同一个基准函数，不再各写一份公式。
  2. `ui/GameUI.ts` 输出区首行：战士改用「⚔️ 近战伤害」，流生效时追加层数标注
     （`9.7（流 4 层）`）；射手 / 法师仍为「基础攻击 / 元素伤害」。
  3. `ui/GameUI.ts` 新增 `syncKeyLabels()`：从 `core.keybinds` 回写
     `#btn-pause` 与 `#btn-statclose` 的文案，格式化复用 `keyLabel()`
     （空格 / Esc / 方向键 / 大写规则与键位设置面板一致）。调用点为构造末尾、
     「恢复默认」、单个键位保存后。
- 口径说明：`warriorSwingDamage` **不含** heavy / breakout / resolve 三个条件倍率——它们随
  敌群状态逐帧跳动，放进面板会让数值无解释地变化；这些条件由各自的行标注
  （大剑已有「重斩 每 3 下 · 250%」）。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。受控实测（5303，已停止）：
  - 太刀 `⚔️ 近战伤害 9.7（流 4 层）`；设 3 层时为 `9.5`
  - 大剑 `⚔️ 近战伤害 17.0` + `🪓 重斩 每 3 下 · 250%`
  - 改键：暂停按钮 `⏸ 暂停 (P)` → `⏸ 暂停 (E)`（真实走设置面板点选 + 按 E 保存），
    `core.keybinds.pause === "e"`；`返回战斗 (C)` 不变
  - 无控制台报错
- 测试影响：按 2026-10-29 标准未运行 Vitest / Playwright、未改基线。`warriorSwingDamage`
  的引入不改变实战数值（乘法结合律等价：`p.damage × flow × heavy × …` 与
  `(p.damage × flow) × heavy × …` 相同），因此不应有过期断言；战士侧目前无 C 面板数值断言。
- 未做（后续批次）：#180 太刀加强（伤害 12 + 射程 42）、#181 暴击倍率 2.0→1.5、#179 连斩反馈区分。

## D-113 战士平衡：太刀加强、冲刺特化、连斩限三连（v109）

- 用户反馈（2026-10-30）：「太刀现在是最弱的职业，正常玩连第四波都过不了，全面加强」；另两条
  「初始暴击伤害统一 50%」「连斩有时一下打出超过 2 次伤害」。Closes #179 #180 #181。
- 分支：`feat/warrior-balance-v109`（自 v108 / `d503e60` 起）。
- 裁决：太刀走「伤害 12 + 射程 42」；暴伤为**基础值** 1.5（天赋可叠加）；连斩改**最多连 3 次**。

### 配平过程（新增模拟夹具，跑完已删）

玩家自动贴向最近敌人、目标超出攻击距离 1.6 倍时按冲刺、血量每帧锁满（分离生存变量），
逐波记录清场耗时。1–5 波实测（多次运行，取趋势）：

| 配置 | 波3 | 波4 |
|---|---|---|
| 改前 9/34/2.0/速60 | 51–53s | **超时（>120s）** |
| 12/42/1.5/速68 | 48–52s | 92–106s |
| 15/48/1.5/速68 | 47s | 88s |

**关键发现（推翻最初假设）**：第 4 波卡住的不是伤害，而是远程怪 `shooter` 在
`EnemySystem` 的 **90–150px 环带横向游走**，太刀射程 42px 结构上够不到。
实测把伤害提到 15、射程提到 60、移速提到 80 **都清不完**——加数值对这个环带无效。

### 改动

1. `data/stats.ts`：`critMul 2 → 1.5`。这是 base 值，`TalentStatSources` 以 `base.critMul` 作
   critMultiplier 的基底，「暴击伤害」属性（flat +15%）与「致命一击」满层觉醒（读时 +0.4）
   仍在其上叠加，符合「初始 50%、可成长」的口径。
2. `data/warriorBalance.ts`：太刀 `damage 9 → 12`、`range 34 → 42`、`speed 60 → 68`；
   新增 `baseDashMul: 1.5`。
3. `core/PlayerSystem.ts`：冲刺速度计算加 `prof === "warrior" ? WB.baseDashMul : 1`，
   与「疾冲」卡的 `dashDistMul 1.3` **独立相乘**（45px → 约 67px → 疾冲时 87px）。
4. `core/WarriorSystem.ts` + `core/GameCore.ts` + `data/warriorBalance.ts`：连斩链上限。
   新增 `warriorChainCount`（放 GameCore，`recompute` 不会抹掉），触发 `++`、
   未触发或达上限时归零，`lianZhanMaxChain = 3`；卡面 `d` / `pv` 文案同步。
5. `core/EnemySystem.ts`：**残局收拢**——存活敌人 ≤ 5 时 `shooter` 不再走三档环带逻辑，
   改为 `d > 60` 时主动靠近。原因：清场末尾剩 3–6 只射击怪分散在世界各处，
   实测单波 115s 里大部分是跑图时间，近战职业尤其受害。
6. `rendering/draw.ts`：太刀刀光素材中心 22 → 26px，跟上 42px 的判定半径。

### 验证

- `npm run typecheck` ✓、`npm run build` ✓
- 连斩上限：真实帧循环 240 帧、`Math.random` 恒 0 → `warriorChainCount` 峰值 **3**（1 用例通过，临时文件已删）
- 清场耗时对比见上表：第 4 波从「超时」变为「92–106s 可过」

### 未解决 / 后续

- **第 4 波仍偏慢**（92–106s，改前超时）。已排除纯数值路径：15 伤害 + 48 射程也只到 88s。
  结构原因是太刀 2 刀/秒、单刀 1–2 目标，而第 4 波配额 50 只（含分裂），
  物理下限就在 75s 左右。若还要压缩，只有两条路：降低该波怪物配额，或提升太刀覆盖
  （攻速 / 扇形 / 横扫多目标），需另批决策。
- 冲刺特化的收益在噪声范围内不明显（C 与 B 相差 10s 但多次运行有波动），
  保留是因为它满足「近战需要有接近手段」，且不产生负作用。
- 按 2026-10-29 标准未运行 Vitest / Playwright、未改基线。**已知会过期**：
  parity（太刀伤害/射程/暴伤与 v8 对照）、balance-baseline 快照、critMul 相关断言，
  留待授权测试批次统一处理。

## D-114 残局收拢阈值 5 → 12（v110）

- 用户提问（2026-10-30）：「我不想改波次配额，增加太刀每次攻击覆盖范围会有用吗」
- 分支：`feat/cleanup-radius-v110`（自 v109 / `5a3ab06` 起）。Refs #180。
- **回答：没用，已用数据否定**。同条件模拟（自动贴脸 + 目标超距 1.6 倍按冲刺 + 锁血）：

  | 手段 | 波 4 |
  |---|---|
  | 扇形 100°（现状） | 92–106s |
  | 扇形 130° | 90.3 / 91.5s（两次） |
  | 扇形 150° | 95.8s |
  | 扇形 180° | 86.6s（单次，且「背后也打」不合理） |

  无单调趋势，差异落在噪声内。原因：`MeleeSystem.meleeSwing` 的判定是
  「扇形内全部命中，无目标数上限」，玩家贴脸时敌人基本在前方 ±50°，
  **100° 已覆盖实际会命中的范围**；加大角度只是把身后够不到的敌人算进来。

  同期测的攻速：2.0 → 2.4 **无效**（102.8–104.9s），2.8 才降到 78s（单次，疑似噪声）。

- **真正的杠杆是「收尾固定成本」**：第 4 波杀到剩 6–12 只射击怪时，它们分散在
  1392×1040 的世界里，而相机视野只有 480×270，玩家几乎全程在跑图。这段耗时与
  DPS 无关，所以任何平滑的伤害/攻速提升都会被淹没。
- 改动：`core/EnemySystem.ts` 的残局收拢阈值 `<= 5` → `<= 12`。
- 效果（同条件）：波 4 **102s → 85.8s（−16s）**；波 1–3 各快 1–3s。
- 未做：攻速保持 2.0（用户决定）。扇形不改。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；模拟夹具为临时文件，跑完已删。
- 测试影响：按 2026-10-29 标准未运行 Vitest / Playwright。`fewLeft` 阈值变化会让
  依赖「远程怪保持 90–150px 环带」的断言（若有）过期，留待授权测试批次处理。

## D-115 「流」数值与容错加强（v111）

- 用户反馈（2026-10-30）：「着手战士本身的优化，天赋方面……首先觉得『流』这几个天赋的数值给得太保守了」
- 分支：`feat/warrior-flow-buff`（自 v110 / `57c99ee` 起）。
- 诊断出两层原因，本批同时处理：

  **①数值低**：原 `dmgPerStack 0.02` → 流·初满 5 层只有 +10% 伤害。
  对照射手 L1「破甲箭」把穿透 1→2 目标、衰减 0.5→0.8，对双目标就是 +80%，量级差一档。
  而且战士这条线**还要预热**（5 刀）且**会掉层**，射手是立刻生效的乘区。

  **②容错差**：原 `duration1/2 = 3/4` 秒，未命中即清空归零。
  实战躲弹、走位、追风筝的 `shooter` 很容易超过 3 秒，一断流就要从 0 重叠到 15 层。
  叠加 v109 把「连斩」限制成 3 连之后，维持手段更少，问题被放大。

- 改动（`data/warriorBalance.ts` 的 `flow`）：
  - `dmgPerStack` 0.02 → **0.03**（L1 满层 +15%、L3 满层 +45%）
  - `atkSpeedPerStack` 0.015 → **0.025**（流·续满 10 层 +25%）
  - `duration1` 3 → **4**、`duration2` 4 → **6**（流·极 也用 duration2）
- 卡面同步（`data/talents/warrior.ts`）：流·初 的 `d`/`pv` 改为 3%/4 秒；
  流·续 改为 2.5%/6 秒，`cur` 同步。流·极 文案本就不含每层数值，未改。
- 实测（临时夹具，跑完已删）：学满流·初/续/极、自动贴脸、锁血，1–4 波清场耗时

  | 配置 | 波1 | 波2 | 波3 | 波4 | 平均层数 |
  |---|---|---|---|---|---|
  | 改前 2%/1.5%/3s/4s | 27.1s | 37.9s | 45.8s | 68.9s | 8.0 |
  | 改后 3%/2.5%/4s/6s | 27.7s | 36.6s | 45.5s | **63.6s** | 8.1 |

  波 4 −7.7%，前三波在噪声内。平均层数基本不变 → 说明改善来自**每层数值**，
  而不是维持窗口（该夹具玩家全程贴脸、从不断流，所以容错收益测不出来）。
  真实收益应高于此：真人断流后能更快恢复。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。
- 测试影响：按 2026-10-29 标准未运行 Vitest / Playwright。若存在断言流数值
  （2%/1.5%/3s）的用例会过期，留待授权测试批次处理。
- 后续可选（未做）：把断流改为「逐层衰减」而非清空；流·极 的爆发窗口加伤害；
  给流层数在 C 面板加可视化进度。

## D-116 残心与强袭加强（战士入场 L2，v112）

- 用户反馈（2026-10-30）：「战士天赋……生存与机动这块」「先改原有的」。
- 分支自 v111 / `9d3fda3`。**不新增卡**，只调现有的四张（疾冲/残心/跃击/强袭）。

### 诊断

四张卡全部挂在「冲刺」上，收益按冲刺冷却 2.4 秒折算：

| 卡 | 效果 | 等效 DPS |
|---|---|---|
| 疾冲（L1） | 冲刺距离 +30%、路径 80% 伤害 | 命中 1 只 ≈ +17%，3 只 ≈ +50% |
| 残心（L2） | 冲刺后 1 秒内**下一刀** +40% | **≈ +8%** |
| 跃击（L1） | 冲刺→跃向敌群，落地 120% AOE | 命中 3 只 ≈ +125% |
| 强袭（L2） | 跃击范围 +30%、落地 1 秒攻速 +25% | **≈ +10%** |

结论：**L1 不弱，L2 太弱**（+8% / +10%）。
原因有二：窗口只有 1 秒太窄（玩家常常来不及用掉），幅度也小。

> 注：L2 是叠加在 L1 之上的追加收益，不是替代关系，所以不需要强于 L1 的单卡——
> 但 8% 的量级仍明显偏低，且 1 秒窗口让玩家「拿到用不出来」。

另发现一个实现遗漏：`warriorBalance.resolveWindow` 存在但**从未被读取**，
`PlayerSystem` 里写死 `this.warriorResolveT = 1`。本批一并修正。

### 改动

| 项 | 改前 | 改后 |
|---|---|---|
| `resolveWindow` | 1 秒 | **2 秒** |
| `resolveDamageMul` | 0.4（下一刀 +40%） | **1.0（+100%）** |
| `leapHasteWindow` | 1 秒 | **2 秒** |
| `leapHasteMul` | 0.25（攻速 +25%） | **0.4（+40%）** |
| `PlayerSystem` | 写死 `= 1` | 读 `WB.resolveWindow` |

等效收益：残心 ≈ **+8% → +21%**；强袭 ≈ **+10% → +33%**。
窗口翻倍同时降低「冲刺后没来得及砍就过期」的浪费。

卡面 `d` / `pv` 同步（残心、强袭）。

### 未做 / 后续

- **战士池仍然没有任何真正的生存卡**（护盾 / 减伤 / 吸血 / 反击），13 张里 0 张。
  用户选择「先改原有的」，所以本批不新增。这是结构性缺口，建议后续单独一批。
- 四张卡都依赖冲刺，把保命手段当输出用存在设计冲突，本轮未处理。
- 按用户要求**未跑模拟实测**（「直接改，靠试玩」），数值依据为理论折算：
  冲刺冷却 2.4 秒、太刀 2 刀/秒、大剑 1.2 刀/秒。
- 验证：`npm run typecheck` ✓、`npm run build` ✓。

## D-117 修复「裂甲」导致伤害爆小数点（v113）

- 用户反馈（2026-10-30）：「发现一个 bug，在学习了裂甲天赋的时候，对敌人造成的伤害会爆出小数点」
- 分支：`fix/melee-vuln-decimal`（自 v111 / main）。

### 根因

`core/CombatSystem.ts` 的裂甲易伤加成**发生在 DamageSystem 取整之后**：

```ts
dmg = settled;                                    // 已按 round-min-one 取整（整数）
if (opts.form === "melee" && e.meleeVulnStacks > 0) {
  dmg *= 1 + 0.02 * e.meleeVulnStacks;            // ← 又乘一次，12 → 12.24
}
```

飘字 `addText(..., mainDamage, ...)` 直接吃 `dmg`，所以学习了裂甲之后，
只要目标身上有易伤层数，伤害数字就会带小数（12.24、14.4…）。

### 修复

乘法后重新取整，口径与 `DamageSystem` 的 `round-min-one` 一致：

```ts
const scaled = dmg * (1 + 0.02 * vulnStacks);
dmg = dmg > 0 ? Math.max(1, Math.round(scaled)) : 0;
```

注意 **0 伤害必须保持 0**：不能用无条件 `Math.max(1, ...)`，否则免疫/零伤目标会被抬成 1。

### 验证

临时用例（跑完已删）：
- 学裂甲后连续命中 14 刀，每刀结算后 `e.hp` 均为整数
- 满 10 层时 12 × 1.2 = 14.4 → 实际扣血 **14**（取整正确）
- 传入 0 伤害时 HP 不变（未被抬成 1）

`npm run typecheck` ✓、`npm run build` ✓。

## D-118 强化弹穿透曲线调整（v114）

- 用户反馈（2026-10-30）：测试发现强化弹穿透过多，要求最高只能到 3，并按每 3 级提升：L1=0、L3=1、L6=2、L9=3。
- 改动：`data/specialShot.ts` 的 `SPECIAL_LEVELS[].pierceBonus` 从 L1-L6 累计 1/2/3/4/5/6 改为 L1-L2=0、L3-L5=1、L6-L8=2、L9-L12=3；C 面板「强化穿透」读取同一字段自动同步；`AttackSystem` / `EnemySystem` 的弹丸穿透计算不变。
- 说明：穿透仍由职业基础 +1、天赋「快速装填」+1、「超载装填」+1、「距离即收益」满档 +1 与强化弹自身叠加；本次只调整强化弹等级表，不改其他来源。
- 验证：`npm run typecheck`、`npm run build` 通过；受控检查确认 L1/L2=0、L3=1、L6=2、L9/L12=3，L3 起无限飞行与伤害倍率未变。
- 测试影响：未发现直接断言 `pierceBonus` 的测试；按 2026-10-29 标准未运行 Vitest / Playwright。

## D-119 属性强化硬上限（v115）

- 用户确认（2026-10-30）：采纳默认方案，给吸血、生命回复、攻速、移速加硬顶；暴击率与闪避维持现状。
- 实现：
  1. `data/attributeBalance.ts` 新增 `ATTRIBUTE_CAPS`：`lifesteal 0.3`、`regen 10`、`fireRateMul 2.5`、`moveSpeedMul 2`。
  2. `core/AttributeSystem.ts`：`AttrDef.capped` 增加 `prof` / `warriorStyle` 参数；吸血、回复按绝对值判断，攻速、移速按 `statBase(prof, warriorStyle)` 的对应倍率判断；`rollAttrChoices` 及三个调用点传入当前职业与流派。
  3. `core/TalentStatSources.ts`：属性投影写回后夹紧四项；旧表直接写 `f` 的吸血/回复也在投影末尾夹紧，避免绕过投影超限。
- 说明：上限作用于最终角色属性（含天赋与属性来源），不是只限属性点；临时 Buff（狂热、战意、流、冲刺等）在消费点实时乘算，不进投影，因此不受硬顶限制。暴击率 100% / 闪避 60% 维持原行为，未新增夹紧。
- 验证：`npm run typecheck`、`npm run build` 通过；e2e 受控注入超量属性点后 `recompute`，确认 `lifesteal=0.3`、`regen=10`、`fireRate=基础×2.5`、`speed=基础×2`；达到上限后四选一不再出现对应属性（续航两项都满时按既有兜底出攻击）。
- 测试影响：`tests/s1-attribute-dispatch.test.ts` 中「吸血 +0.5 → 期望 0.5」会被夹紧到 0.3；`tests/s4c-multiplicative-talent-sources.test.ts` 中 8 级疾速扳机的 8.269 攻速会被 5.5 夹紧；按 2026-10-29 标准未运行 Vitest、未改基线，留待授权测试批次统一处理。

## D-120 战士机动批：冲刺 CD / 射程 / 攻速 / 冲刺后移速爆发（v116）

- 用户需求（2026-10-30，一次性五条）：减少冲刺 CD、增加攻击距离、增加基础攻速、
  增强破围与裂甲、给「机动」链全面升级并让**每次冲刺后获得衰减的爆发移速**。
  档位选定「激进」（预估总输出 +50%）。
- 分支：`feat/warrior-mobility-v114`（自 v113 / `bc40092` 起）。

### 改动

| 项 | 改前 | 改后 | 位置 |
|---|---|---|---|
| 战士冲刺冷却 | 2.4s | **1.6s** | `warriorBalance.dashMax` + `stats.ts` 按 prof 分支 |
| 太刀 射程 / 攻速 | 42 / 2.0 | **52 / 2.5** | `warriorBalance.styles.katana` |
| 大剑 射程 / 攻速 | 36 / 1.2 | **45 / 1.55** | `warriorBalance.styles.greatsword` |
| 疾冲 路径伤害 | 80% | **100%** | `dashDamageMul` |
| 跃击 落地伤害 | 120% | **140%** | `leapDamageMul` |
| 裂甲 每层易伤 | 2% | **4%**（满 10 层 +40%） | `CombatSystem` 的 `MELEE_VULN_PER_STACK` |
| 破围 伤害 / 击退 | +15% / ×2 | **+35% / ×3** | `breakoutDamageMul` / `breakoutKnockMul` |

### 新增机制：冲刺后移速爆发（不占卡位）

用户原话「给每次冲刺后都要获得衰减的爆发性移速」，做成**战士基础机制**而非卡：

- `GameCore.warriorDashBoostT`（放 GameCore，`recompute` 不会抹掉）
- 冲刺结束帧设 `= WB.dashBoostWindow`（2 秒）
- `PlayerSystem` 移动时叠进已有的 `boost` 乘区：
  `1 + 0.45 × (剩余 / 窗口)`，随剩余时间**线性衰减**到 0
- 该乘区原本只有「滞空」的闪避加成，两者相乘而非覆盖

### 顺带的实现整理

- `stats.ts` 的 `dashMax` 从硬编码 2.4 改为按职业分支（`warrior ? WB.dashMax : 2.4`），
  避免为了战士改冷却而影响射手/法师。
- 裂甲的 2%/层 与 10 层上限原来以字面量散落在两处（加成与叠层），
  现抽为 `MELEE_VULN_PER_STACK` / `MELEE_VULN_MAX_STACKS` 常量，避免再出现
  「改了加成、忘了上限」。
- 卡面 8 处文案同步（裂甲、破围、疾冲、跃击的 `d` 与 `pv`）。

### 验证

- `npm run typecheck` ✓、`npm run build` ✓
- 临时用例（跑完已删）：`dashMax === 1.6`、`attackRange === 52`、`fireRate === 2.5`；
  按住冲刺触发后 `warriorDashBoostT` 剩余 1.98 秒；2 秒后归零
- 按 2026-10-29 标准未运行 Vitest / Playwright、未改基线

### 风险

激进档把太刀 DPS 从约 24（12 × 2.0）提到 30（12 × 2.5），叠加射程 +10px、
冲刺 CD −33%、破围 +20%、裂甲 +20%，**总输出预估 +50%**，太刀可能从最弱直接跳到最强。
若试玩后偏强，优先回调攻速（2.5 → 2.2）与破围（+35% → +25%）。

### 补充（同批用户反馈）

**① 宝箱回血飘字出现长小数**

根因：`ProgressionSystem` 里 `healed = min(CHEST_HEAL, maxhp - hp)`，而 `hp` 是浮点
（生命汲取、生命回复都走浮点），差额会得到 `4.37`、乃至 `4.63000000000001` 这类值，
并被原样拼进飘字 `生命 +${healed}`。

修复：`healed` 取整后再加血，飘字与实扣一致（4.37 → 4）。
验证：临时用例（跑完已删）设 hp = maxhp - 4.37，拾取宝箱后实际回血 = 4。

**② C 面板看不到冲刺后的爆发移速**

新机制本身生效，但 `GameUI` 没有对应行。已在「功能」组补一行：
未激活显示 `+45% · 2s 衰减`，衰减中显示当前实际加成与剩余秒数
（实测 1.2s 剩余时显示 `+27%（剩 1.2s）`，即 1.2/2 × 45%）。

## D-121 太刀「居合」链：走路积势、满层爆发（v117）

- 用户需求（2026-10-30）：「完善深化一下太刀天赋链」，方向选定「太刀专属新轴」+「一条链一批」。
- 分支：`feat/warrior-iai`（自 v116 / `0e1177f` 起）。

### 先诊断，问题不在数值

实测各职业一局实际能拿到多少张天赋（贪心遍历 canOffer）：

| 职业 | 可选池 | 一局天赋次数 | 固化率 |
|---|---|---|---|
| **太刀** | **8** | 8 | **100%** |
| 大剑 | 8 | 8 | 100% |
| 射手 | 13 | 8 | 62% |
| 法师 | 14 | 8 | 57% |

太刀 8 张 = 流×3 + 疾冲/残心 + 裂甲/破围/连斩，一局 8 次天赋**必然全部拿完**。
所以「天赋没成长感」的根因不是每张卡弱，而是**每局终局形态完全一样，没有构筑**。
（设计文档 `talent-pool-design-rules.md` 附录 C 定稿 22 张，实际只落 13 张，
缺反击/护盾/反远程三链共 9 张；本次先补太刀专属的一条，池 8 → 11。）

### 设计：为什么资源是「移动距离」

首次方案是「停手 ≥1 秒触发」（收刀蓄力）。被用户质疑「这个波次节奏怎么可能攒到 1 层以上」，
实测后确认质疑成立，且推翻方式与预想不同：

1. **每波移动距离充足**：自动贴脸夹具实测 1322 / 1786 / 2185 / 2707 / 2608 / 2852 px，
   平均 **2243px**——战士其实一直在跑（追怪、击退后追、走位）。
2. **但挥砍间隔内移动太少**：2.5 刀/秒 × 68px/s × 0.4s ≈ **27px**，
   而一层需要 100px。若做成「挥砍时倾泻」，势会永远停在 0–1 层、
   **5 层上限形同虚设**（玩家永远看不到设计里写的东西）。

→ 改为**势只增不减、满层才触发**：零碎积累不会被单次挥砍浪费。
按 2243px/波换算理论 4.5 次/波，实测 2–6 次（波次越长越多）。

### 与「流」的分工（负协同的处理）

设计文档明令消除「同决策轴反向暗示」的负协同。流要求连续命中、居合要求走位，
表面上互相抵消。处理方式：

- 「流」奖励**打**：命中叠层、断档 4/6 秒清零；
- 「势」奖励**走**：移动积层、满层自动倾泻；
- 桥接：居合斩命中后**补 2 层流** → 「走位 → 居合 → 连打」形成循环，停手不再纯亏。

贴脸连打时流在涨、势不动；走位追怪时势在涨、流会掉。两条同场跑，不互相抵消。

### 改动

| 层 | 卡名 | 效果 |
|---|---|---|
| L1 | 居合 | 移动每 100px +1 层势（上限 5）。满层后下一刀变居合斩：伤害 ×3.0、扇形 ×1.5、击退 ×2，命中补 2 层流 |
| L2 | 居合·迅 | 上限 8 层、每层 60px（满 480px）、每层 +40% 伤害（×4.2）；命中后 1.5 秒攻速 +50% |
| L3 | 居合·极 | 居合斩变 360° 全向旋斩、击退 ×3 |

实现：
- `data/warriorBalance.ts` 新增 `iai` 配置块（含设计推导注释）
- `core/GameCore.ts`：`warriorIaiStacks` / `warriorIaiDist` / `warriorIaiHasteT`
  （放 GameCore，`recompute` 会重建 Player 字段），两处 reset 同步
- `core/PlayerSystem.ts`：移动后按实际位移积势（`Math.hypot(mx,my) × speed × boost × webSlow × dt`）
- `core/WarriorSystem.ts`：`iaiOwned` / `warriorIaiCap` / `warriorIaiStep` / `iaiReady`；
  挥砍处叠伤害、扇形、击退；命中后清零 + 补流 + L2 攻速窗口；攻速计算改为与强袭**相乘**
- `ui/GameUI.ts`：C 面板输出区显示 `⚔️ 居合势 5/8`，满层附「下一刀居合」
- `rendering/draw.ts`：角色脚下 y+24 画势层条（流条在 y+16，两条间隔 8px 不混淆），满层亮白 `#e8ffff`

### L2 初版被实测打回（值得记）

L2 最初写 `distPerStack2 = 70px`（8 层 = 560px），比 L1 的 500px 更慢。
实测每波触发次数：**L1 21 次 vs L1+L2+L3 18 次**——升了 L2 反而爆发更少，
与「放大」的定位相反。改为 `60px`（8 层 = 480px，略快于 L1）后持平 **21 vs 21**，
但单次从 ×3.0 提到 ×4.2，仍是纯增益。

### 验证

- `npm run typecheck` ✓、`npm run build` ✓
- 临时用例（跑完已删）：
  - 池子 8 → **11**（流×3 + 居合×3 + 疾冲/残心 + 裂甲/破围/连斩）
  - 移动 501px 攒满 5 层
  - 居合斩伤害 12 → **36**（×3.00）
  - 真实帧循环：势能攒满并自动触发
  - **L1 只打前方**（前 36 / 后 0）；**L3 前后都命中**（50 / 50）
- 视觉：canvas 截图实测，势 2/8 时暗蓝灰、8/8 时整条亮白，与流条明确分开
- 全量测试对比：改动前 **268 failed / 438 passed**，改动后 **271 failed / 438 passed**。
  多出的 3 条是新增卡的 `balance-baseline` 单卡增量条目缺失，**原有通过的 438 个一个没少**。
  按 2026-10-29 标准未补基线、未改测试，留待授权测试批次统一处理

### 未做 / 后续

- 反击链（荆棘护甲/血偿/不屈）、护盾链（铁壁/碎盾反震/重壁）、
  反远程链（护刃/刃返/刃轮）共 9 张仍缺，补齐后太刀池 17 张、固化率 47%
- 大剑池仍是 8 张（100% 固化），同样需要补

### D-121 补充：脚下充能条改为三段式（同日）

- 用户提供手绘参考并要求：流与势各改成 **3 段小横条**，每段代表 5 层；
  只解锁 L1（上限 5）时**仍显示 3 段**、未解锁的两段压暗；段内按「每层一小格」推进；
  势按移动距离**平滑增长**；两条的上下间距收紧。
- 实现（`rendering/draw.ts` 新增 `drawChargeBar`）：
  - 固定 `SEG_COUNT = 3`、`PER_SEG = 5`、段宽 10px / 高 3px / 间距 2px（总宽 34px）
  - `unlocked = cap > segFloor`：cap 5 → 只亮第 1 段；cap 10 → 前 2 段；cap 15 → 3 段
  - 段内填充 `filled / 5`，满段用 `fillFull` 色（流爆发期整条转亮白、势满层转 `#e8ffff`）
  - 势的 value 传 `stacks + iaiDist / step`，把未满一层的移动余量也画进去 → 平滑增长
  - 位置：流 `y+16`、势 `y+20`（原间距 8px → 1px）
- 踩坑：
  1. 未解锁段初版用 `#0e1220`，与背景几乎融为一体、「还有几段没解锁」看不出来；
     改 `#171d30`（暗但保留轮廓），已解锁空槽 `#2b3a66`。
  2. **`page.screenshot({clip})` 截不到 WebGL canvas 内容**（始终返回纯色，
     与坐标是否正确无关）；`locator("canvas").screenshot()` 才有效。
     另外 `canvas.getContext("2d")` 返回 null、`drawImage(webglCanvas, ...)` 读回全黑，
     两者都不能用来做像素级验证。
     最终可行的放大验证方式：元素截图 → base64 内联进临时 HTML → `image-rendering: pixelated`
     放大 12 倍 → 截该容器。
- 验证：三种状态实测放大截图确认——cap5 满层（1 段绿 + 2 段暗）、
  cap15/12 层（2 段满 + 第 3 段 40%）、cap10/7 层（1 段满 + 第 2 段 40% + 第 3 段暗）、
  势 cap8 满层（1 段白 + 第 2 段 60% + 第 3 段暗）。
- 沿用 v117，不单独占版本号。

## D-122 战士反馈批：破甲底座、势条、移速面板与手感（v118）

- 用户反馈（2026-10-30）：势再加强、居合数字要显眼、流·极爆发震屏糊屏、基础近战伤害加强、精英砍不动、C 面板要看实际移速、势条满层要三条全亮。
- 分支 `feat/warrior-iai`（PR #192，v117 起）；本批并入同一 PR，版本 v118。

### 精英砍不动：不改怪，补战士护甲对策

- 诊断：精英固定为 `brute`，生命 ×5、基础防御 60（波次再 +1.2/波，上限 +24）。射手强化弹有「无视护甲」升级；法师元素走抗性、不走护甲；战士全部伤害是物理近战，且太刀没有任何破甲/穿透，60 甲会把 15 伤害压到约 6.8/刀。
- 原有破甲盘点：只有大剑 L2「破甲」重斩命中 -40%/4s；「裂甲」是结算后的近战易伤，不减防御；未落地的 9 张（反击/护盾/反远程）也都不含破甲。
- 用户裁定：不改怪物数值，从战士身上补；且不把破甲挂到居合/裂甲上，避免形成必选天赋。
- 实现：`WARRIOR_BALANCE.armorPen = 0.3` 职业底座；`CombatStats.getEnemyCombatStats(e, armorPen)` 将防御按 `×(1-armorBreak)×(1-armorPen)` 投影后交给既有护甲公式；`CombatSystem.hurtEnemy` 仅在 `prof === "warrior" && form === "melee"` 时传入。C 面板输出区新增「🪓 护甲穿透 30%」。
- 口径：只影响战士近战（挥砍/居合/重斩/剑气/疾冲/跃击），不改护甲公式、不改怪、不影响其他职业；与大剑「破甲」叠乘（60 甲 → 60×0.7×0.6 = 25.2）。
- 验证：e2e 对 60 防精英，15 基础 + 5 层流（17.25）单刀 9；不计破甲时为 8。C 面板显示 30%。

### 基础伤害与势

- 太刀 12 → 15、大剑 17 → 20（用户选定档位）；职业卡与 C 面板自动同步。
- 居合·迅每层势 60 → 50px（8 层满 400px，L1 满 500px），卡面文案同步。
- 势条：`drawChargeBar` 新增 `perSeg` / `dimLocked` 参数；势按 `cap / 3` 均分三条、满层三条全亮（修正 D-121 的 8/8 只亮 1.6 条）；流仍按每段 5 层、未解锁压暗。

### C 面板移速

- 删除「💨 冲刺后移速」行；「👟 移动速度」改为 `playerMoveSpeed(core)` 的实际值：基础移速 × 冲刺/闪避加成 × 蛛网减速。
- 抽共享函数 `PlayerSystem.playerMoveSpeed` 供移动与面板共用，避免面板显示基础值、实战按加成跑。

### 居合数字与震屏

- 居合斩伤害数字：16px 深青外圈 + 14px 亮青细边 + 12px 冰白主体（普通 8px 白字）；`HitOptions.iaiHit` / `FloatingText.iaiDmg` 贯穿 `meleeSwing → hurtEnemy → addText → draw`。
- 流·极爆发期每刀震屏 2 → 1；`GameScene` 相机偏移 `Math.round` 取整，避免 5 刀/秒时整屏亚像素发糊。e2e 采样 23 帧相机 scroll 全为整数。

### 验证

- `npm run typecheck` ✓、`npm run build` ✓。
- e2e 受控截图：普通 6 / 居合 26 大字、势 8/8 三条全白、爆发期画面清晰、冲刺后 C 面板移动速度 99（68×1.45）、无「冲刺后移速」行。
- 按 2026-10-29 标准未运行 Vitest / Playwright、未新增/修改测试基线。

## 居合回旋斩素材（2026-10-30）

- 用户要求：新分支制作 360° 三月牙冰蓝回旋斩，透明底、5×2 共 10 帧、固定中心锚点与指定四色，参考现有太刀刀光。
- 隔离：主目录位于 `feat/shooter-dynamic-difficulty` 且含其他任务未提交改动，因此从 `origin/main`（a2de6de）创建 `codex/iai-spin-vfx` 与独立 worktree `E:\AllProjects\pixel-rogue-iai-spin-vfx`，保留原目录状态。
- 新增：`public/assets/vfx/iai-spin-slash-64x64-10f.png` 及 JSON；`assets/vfx/iai-spin-slash-*` 保存生成原图、完整提示词、4× 检查图和慢放 GIF；规格见 `docs/iai-spin-slash-vfx.md`。
- 处理：内置 image_gen 整表生成后统一最近邻采样、alpha 128 二值化与指定四色量化；64×64 单帧保留细尾与末帧火星，32×32 检查版会丢失末帧火星，未选用。整表映射保持共用画布与锚点，不逐帧按包围盒重缩放。
- 素材验证：320×128 / 5×2 / 10 帧；不透明像素仅 #1a5f9e / #57e6ff / #d8f7ff / #ffffff；无半透明像素与触边像素；第 5 帧白色像素最多，末帧保留 2 个像素。
- 范围：独立素材交付，尚未接入游戏；未改原太刀资源、公共色板、玩法或测试断言。按 2026-10-29 标准仅执行类型检查和构建，不运行 Vitest / Playwright。
- 编译结果：npm run typecheck 与 npm run build 均通过；构建保留超过 500 kB 的分包警告。GIF 解码确认 10 帧、256×256、60 ms、循环播放。

## 居合回旋斩直接接入整理（v119，2026-10-30）

- 用户确认满意素材，授权整理为可直接接入的资源、留下说明，并提交、推送和创建 PR。
- 分支同步：先提交素材里程碑 3a34196，再合并 upstream/main 的 v116（0e1177f）；仅 migration 尾部追加发生冲突，保留上游全部记录并追加本素材记录，合并提交 0062ee3。
- 接入：新增 src/game/rendering/vfx/iaiSpinSlash.ts，集中登记 64×64、5×2、10 帧几何；registerIaiSpinSlash 按行切片并幂等注册；drawIaiSpinSlash(ctx, x, y, progress) 复用 PixelPainter 图片池，保持中心锚点、固定比例与二值透明效果，恢复调用前 alpha；进度无效、播放结束或资源未就绪返回 false。
- 加载：GameScene 启动时异步预载素材，沿用已有图像解码流程，完成时检查场景仍活动；无额外定时器、RAF 或监听。播放由调用方模拟进度驱动，暂停与重开无需维护独立动画时钟。
- 标准格式：新增 iai-spin-slash-64x64-10f.atlas.json，可直接交给 Phaser load.atlas；原 JSON 保留来源与接入参数。docs/iai-spin-slash-vfx.md 写明本项目一行绘制调用、坐标/寿命/回退约定及通用 Phaser 图集用法。
- 范围：已接入加载并提供绘制接口，未自动绑定技能触发，未替换普通太刀单向刀光、未改变伤害/命中/冷却；CHANGELOG.md 与 src/game/data/changelog.ts 同步追加 v119。
- 验证：npm run typecheck 与 npm run build；PNG 与图集坐标/尺寸/色板/alpha/哈希检查。未新增测试，未运行 Vitest / Playwright，既有测试断言无本次行为变更；游戏内招式体验留待招式接入后确认。
- PR 最终同步：上游新增居合链与反馈批（PR #192，b927f02，v117/v118），本分支更新记录顺延 v119。CHANGELOG.md、src/game/data/changelog.ts 与 migration 均保留双方新增记录，场景加载改动自动合并；未改上游居合规则。

## 居合·极 360° 旋斩接入（v121，2026-10-30）

- 用户要求：把 L3「居合·极」的 360° 旋斩接到 PR #193 的 `iai-spin-slash` 素材上；普通太刀与居合 L1/L2 保持原单向刀光。
- 分支 `feat/iai-spin-wire`（自 main `bdf9a55` / v119）。
- 实现：`WarriorSystem` 的 L3 旋斩给 `meleeSwing` 传 `spin`；`MeleeSwingOptions` / `Slash` 新增可选 `spin`；`draw.ts` 在太刀分支优先调用 `drawIaiSpinSlash(ctx, s.x, s.y, prog, 2)`，素材未就绪返回 false 时回退原单向刀光。
- 表现：以玩家中心、2× 整数放大；素材原环外半径约 29px，2× 后约 58px，外缘对齐 52px 命中半径。寿命沿用 `meleeSwing` 的 0.167s；暂停/重开仍由模拟状态控制。
- 范围：仅改变 L3 视觉；伤害、击退、命中范围、普通太刀与 L1/L2 表现均不变。`drawIaiSpinSlash` 新增可选 `scale`（默认 1），文档同步。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；e2e 受控截取前段/峰值/末段，环中心在玩家、2× 大小与命中半径对齐；5176 已同步 playtest 快照。
- 按 2026-10-29 标准未运行 Vitest / Playwright、未新增/修改测试基线。

## 大剑金白横扫与重斩动画（v120，2026-10-30）

- 用户授权：创建新分支、同步上游，并自行阅读技能制作适合大剑的动画。已阅读 Phaser 2D Game、Sprite Pipeline、imagegen 技能及工程美术/数值接口资料。
- 隔离：原目录 `E:\AllProjects\pixel-rogue` 位于 `feat/shooter-dynamic-difficulty`，有射手/难度系统等其他任务未提交改动；保持原样。拉取 origin / upstream 后，从最新 `upstream/main`（bdf9a55，v119 / PR #193）建立 `codex/greatsword-vfx`，独立 worktree 为 `E:\AllProjects\pixel-rogue-greatsword-vfx`，以 Junction 复用现有 node_modules。
- 素材：内置 image_gen 分别整表生成普通横扫与重斩，保存原图与完整提示词。运行资源统一为琥珀/金/浅金/白共五色、二值 alpha、5×2 共 10 帧；普通斩每帧 96×96、重斩 144×144，默认半径 45 / 67.5px；另存逐帧水平镜像、标准 Phaser 图集、元数据、放大检查图和慢放 GIF。
- 产线：`scripts/build-greatsword-vfx.mjs` 复用现有 PNG 编解码，按整组共用 64×64 逻辑画布、中心和径向包络归一化；不按单帧包围盒缩放/重新居中。核对时发现重斩碎屑覆盖玩家锚点，统一预留 4 逻辑像素半径中心透明区后重新导出。保留源图/成品哈希、处理参数和工具未返回的 model/seed = null；未修改公共色板或新增依赖。
- 接入：`GameScene` 异步预载 4 张表；`rendering/vfx/greatswordSlash.ts` 幂等注册 40 帧并按模拟进度、方向、半径与本次 `Slash.heavy` 快照选图。`WarriorSystem → MeleeSystem → Slash` 仅透传重斩表现标记，第三下触发与数值计算保持原样；`draw.ts` 将普通斩/重斩接入，左右半平面镜像旋转。
- 范围：沿用 0.16 秒刀光寿命、既有伤害/扇形/击退/冷却/震屏；不创建额外时钟或监听，暂停与重开沿用模拟生命周期。标准扇形以外的跃击 360° 保留原同心弧，资源未就绪也回退同心弧；太刀、居合、剑气和疾冲路径不改。双端更新日志同步追加 v120；详见 `docs/greatsword-slash-vfx.md`。
- 验证：`npm run typecheck` 与 `npm run build`；素材尺寸/色板/alpha/镜像/边界/图集/哈希检查及逐帧目视检查。按 2026-10-29 裁定，不运行 Vitest / Playwright，不新增或修改测试；现有测试断言无须因本次纯表现变化更新。GIF 是素材慢放，非游戏录像；实际遮挡、速度和高攻速观感未做实机验收。
- 用户确认满意并授权整理、提交、推送与创建 PR。接入说明补齐本项目即合即用入口、输入/返回值表、标准 Phaser 四图集加载与模拟驱动切帧示例，发布前按项目约定复核编译与素材；GitHub 发布使用 gh，不执行合并。

## 冲刺计入势、连闪与震屏上限（v124，2026-10-31）

- 版本：原预留 v122；main 先合入 #197 的 v123 冲刺动画，本批同步 main 后顺延为 v124。
- 用户反馈：① 新增一个让战士冲刺 +1 次的天赋；② 冲刺经过的位移不计入「势」；③ C 面板要显示锐势；④ 后期震屏过强。
- 修复：`PlayerSystem` 新增 `addIaiDistance`，走路与冲刺共用；冲刺按实际位移积势（用起止坐标差），满层余量归零逻辑保持一致。跃击仍是传送，不计入；未改冲刺距离/冷却/伤害。
- 天赋：`data/talents/warrior.ts` 新增共享稀有（t1）「连闪」：冲刺充能 +1 次（上限 2）、冲刺冷却 1.6→1.2s（`dashMax` flat −0.4）；破空——冲刺穿过敌人每个返还 10% 冷却（每次最多 30%）并减速 30%/1.5s（`Enemy.slowT/slowF`，不造成伤害）；锐势——冲刺后 2s 战士近战暴击率/暴击伤害 +30%（`warriorLianShanT`，`CombatSystem` 内按近战加算，不新增随机调用）。只提升上限，当前充能走既有回复逻辑，不立即补满。共享池 16 → 17 张（太刀可见 11 → 12、大剑 8 → 9）。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；e2e 受控：L2 一次冲刺位移 63px → 1 层势 +13px 余量；走路仍正常积层；「连闪」可出现在池中，学习后 `dashChargeLv=1`、`dashMax=1.2`；真实冲刺触发破空（敌人 `slowT≈1.4`、`slowF=0.3`，`dashRe` 额外返还 0.12）与锐势（`warriorLianShanT≈1.9`）；固定随机数 0.2、基础暴击 0 时，有锐势单刀 18 vs 无锐势 10，确认暴击率 +30%/暴伤 +30% 生效；连闪本身不造成路径伤害。
- 按 2026-10-29 标准未运行 Vitest / Playwright；新增卡未补 parity 基线，留待授权测试批次统一处理。

### 补充：C 面板锐势显示与全局震屏上限（v122）

- C 面板暴击率/暴击伤害按 `warriorLianShanT` 实时加上锐势 +30%，并在暴击行标注剩余时间；与 `CombatSystem` 的加算口径一致。
- `constants.SHAKE_MAX = 4`：`GameScene` 相机偏移与 `EffectsSystem` 衰减统一夹紧到 4px；后期怪物受击/死亡、招式与精英多来源叠加不再超过该上限，避免画面看不清。相机取整保留。

## 太刀疾冲动画（v123，2026-10-31）

- 用户要求：新建分支、同步上游并制作疾冲动画；随后明确纠正为太刀，不是大剑。
- 隔离与同步：原目录位于 `feat/shooter-dynamic-difficulty`，含射手/难度系统未提交改动，保持原样；上游 SSH 超时后通过本次命令的 HTTPS 地址替换完成 fetch，没有修改全局 Git 配置。从 `upstream/main`（bdf9a55）创建独立 worktree，最终分支 `codex/katana-dash-animation`、路径 `E:\AllProjects\pixel-rogue-katana-dash`；通过 Junction 复用原目录 node_modules。
- 技能依据：`talents/warrior.ts` 将疾冲列为太刀入场 L1，大剑入场为跃击；`PlayerSystem` 在冲刺结束帧调用 `warriorDashDamage`，按实际起终点线段一次结算当前配置的 100% 挥砍伤害。仅阅读规则，未更改数值、命中、距离、冷却、RNG 或天赋归属。
- 素材：内置 image_gen 生成前向青白月牙及碎裂帧，统一采样为 160×64、5×2 共 10 帧、单帧 32×32、四色与二值 alpha；原图、完整提示词、图集、元数据、放大图和慢放 GIF 均保留。重建脚本为 `scripts/build-katana-dash-vfx.mjs`，无新增依赖。
- 接线：新增 `rendering/vfx/katanaDash.ts`；`GameScene` 异步注册 10 张帧纹理；`draw.ts` 在实际疾冲中增加三段淡角色残影、前向刀光及真实长度的窄路径。结束效果复用 `warriorQi` 的 0.42 秒寿命，由起点向终点收缩，刃头在前约 0.176 秒碎裂。效果位于角色下层；未加载时回退程序化前向弧。
- 生命周期：全部进度来自已有模拟状态，暂停/属性面板同步冻结，重开沿用已有状态清理；零位移不画刀光，短距离不虚构完整走廊；不增加 RAF、定时器或 tween。
- 预览：`scripts/preview-katana-dash-vfx.mjs` 通过现有 TypeScript 编译器导入实际绘制函数，离线输出横向与斜向 GIF（32 帧、768×448、每帧 50ms，非实机录像），附峰值静帧。GIF 所有帧可解码，逐帧图已目视检查。
- 文档：新增 `docs/katana-dash-vfx.md`，说明合入后的触发方式、发布路径、完整加载与绘制接线、参数/返回值、暂停与回收约定，以及标准 Phaser 图集接入。用户已认可本次动画预览并授权整理、提交、推送及创建 PR。
- 版本衔接：整理时上游已合入大剑 v120（PR #194）和居合旋斩 v121（PR #195），另有冲刺机制 PR #196 使用 v122；本次双端更新日志顺延 v123，保留其他动画与规则更新。
- 验证：`npm run typecheck`、`npm run build`；按 2026-10-29 标准不新增/修改测试，不运行 Vitest / Playwright。本次为表现变更，未发现需要更新的规则断言；离线预览与编译不代表实机手感或玩法验收。提交和功能分支推送通过 `gh api` 的 Git Data API 完成，PR 使用 `gh pr create` 创建；未授权合并。

## 太刀核心三件套与流链改增幅（v125，2026-10-31）

- 用户反馈：20 多波体感显示核心爽感需要居合·极 + 疾冲 + 连闪共 5 次天赋，成型约 15 波；希望压缩核心、把其他卡改为点缀，并把「疾冲」改名、把冲刺贴图接入天赋表现、流链改为核心增幅。
- 结构：居合 L1–L3 合并为 1 张核心卡（势 8/50px、420%、360° 旋斩、击退 ×3、补 2 流、命中 1.5s 攻速）；居合·迅/极改为可选 t1 增幅（需居合）；疾冲改名**斩浪**；连闪改 t0。核心 3 选 = 居合 + 斩浪 + 连闪。
- 增幅：迅使势上限 +4、每层 40px；极使居合范围 +30%、击退 ×4、命中破甲 −30%/3s。均通过 `WarriorSystem` 的 `warriorIaiCap/Step`、`greatIai` 分支实现，不改 `iaiReady` 的满层触发。
- 流链：`flow.dmgPerStack` 只作用于居合；普通挥砍/斩浪路径不再吃流。流·极满 15 层时下一次居合消耗 10 层，伤害 +80%、回复 5% 最大生命；取消原 3 秒爆发（`warriorFlowBurstT` 不再被设置）。
- 冲刺贴图：`PlayerSystem` 的 `warriorDashFromX/Y` 在斩浪或连闪时设置，`draw.ts` 的冲刺残影/月牙/路径照常绘制；斩浪额外结算路径伤害与 release 刃痕，连闪只有冲刺残影（无路径伤害）。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；e2e 受控：核心居合 8/8 旋斩；迅 11 层不触发、12 层触发；极范围 67.6 + 破甲 0.3/3s；流 15 层居合 164（15×4.2×1.45×1.8）、回血 10.56（含吸血）、层数余 8；普通挥砍流层 15 时仍 15；斩浪路径伤害 15 且有 dash 表现；核心三卡 `canOffer` 均为 true。
- 按 2026-10-29 标准未运行 Vitest / Playwright；卡池/parity 基线留待授权测试批次统一处理。

## 残心残影追击、裂甲引爆与破围口径（v126，2026-10-31）

- 用户反馈：残心 +100% 与居合/锐势数值重叠，想要新派生；裂甲 +4%/层不可见且 10 层太慢，考虑重做；破围“同时接触”表述不清；连斩成型后左脚踩右脚，要求保持现状。
- 残心：`warriorEchoes` 延迟队列——冲刺后 2 秒内下一次挥砍命中后 0.25 秒追加 50% 伤害的残影斩；由 `updateWarriorCombat` 在 fireCd 前结算，独立命中、不叠流、不触发重斩/连斩；移除 `resolveDamageMul`。空挥不消耗窗口，命中才触发。
- 裂甲：`Enemy.lieJiaStacks`（原 `meleeVulnStacks`）改为 3 层引爆；每次近战命中叠 1 层，第 3 层本次伤害 ×1.8，随后护甲 −20%/3s 并清空；移除旧「结算后 +4%/层」易伤。引爆时飘出小字「裂甲」。
- 破围：行为不变（以玩家为圆心、`attackRange+e.r` 内敌人 ≥3，不看朝向）；仅改卡面文案，明确不是身体接触。
- 连斩：保持 30% 重置 / 最多 3 连 / 回 3% 生命，不做改动。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；e2e 受控：裂甲三刀 15 → 15 → 27，层数 1→2→0，第三刀后 `armorBreakPct=0.2`、`armorBreakT=3`，飘字含「裂甲」；残心主刀 15、队列伤害 7.5（结算 8），总损失 23，0.25s 后队列清空。
- 按 2026-10-29 标准未运行 Vitest / Playwright；新机制未补 parity 基线，留待授权测试批次统一处理。

## 天赋刷新与冲刺贴图归属（v127，2026-10-31）

- 用户反馈：① 开局三张天赋卡点刷新后不变；② 新冲刺素材只应在解锁「斩浪」后显示，只学「连闪」时不要显示。
- 刷新原因：`refreshSlot` 的 `rollOne` 只排除了另外两个槽位，没有排除当前卡；起手可抽池 7 张时约 1/5 概率抽回原卡。
- 刷新修复：排除列表加入 `slot.u.n`，刷新一定换一张；若可抽池耗尽仍保持原卡（返回 false 的既有语义不变）。
- 冲刺贴图：`draw.ts` 的斩浪素材绘制块追加 `upCounts["斩浪"] > 0` 条件；连闪仍保留冲刺充能/破空/锐势，但不再绘制月牙/残影/刃痕。`warriorDashFromX/Y` 仍为连闪结算提供起终点，不影响机制。
- 验证：e2e 连续 30 次开局 3 选 1 刷新，`unchanged=0`；`npm run typecheck` ✓、`npm run build` ✓。
- 按 2026-10-29 标准未运行 Vitest / Playwright。

## D-123 射手动态难度（v128）

- 用户决策（2026-10-31）：选 B——射手 20 波后给敌人全局 DR，HP / 护甲 / 攻击辅助；只对射手生效，法师 / 战士 neutral；品质威胁永久、低品质不返利。
- 模型（`output/difficulty-model.mjs`，临时）：满配射手 L12 + 9 升级、8 张天赋、每波最多 3 次属性、期望品质；24 只小怪场校准。HP +50% 时当前/最大生命伤害使单体 DPS 也约 +49%，清场基本不变；DR 是主杠杆。攻击 +50% 后普通约 5.1～6.3 下、精英 2.1～2.6 下。
- 实现：
  1. `data/difficulty.ts`：射手 B 档案；W21-25 DR 0→32%，W20-30 HP +35% / 护甲 +14 / 攻击 +50%，XP +15%，品质 DR 上限 5%；非射手 neutral。
  2. `core/AttributeSystem.ts`：`chooseAttr` 记录品质偏离（稀有度倍率 − 同级期望）；功能属性权重 0；`GameCore.qualityScore` 永久累计（可为负，最终只取正偏离）。
  3. `core/EnemyStatSources.ts`：生成时接受 `hpMul` / `attackMul` / `extraDefense`；`EnemySystem` 按职业、波次、品质写入；`Enemy` 新增可选 `damageTakenMul` / `xpMul`。
  4. `core/CombatSystem.ts` / `core/ElementSystem.ts`：在所有伤害修正之后、`lethalCap` 前应用 `damageTakenMul`，主伤害与 +真实伤害分别取整；覆盖弹丸、近战、爆炸等 `hurtEnemy` 路径，以及灼烧 / 元素残域等直扣 DoT 路径。
  5. `ui/GameUI.ts` + `WaveSystem`：C 面板「动态难度」行与波次提示显示减伤 / HP / 护甲 / 攻击。
- 验证：`npm run typecheck`、`npm run build` 通过；e2e 受控：
  - mage20 与 shooter20 生成属性完全一致（neutral）。
  - shooter25：HP ×1.175、护甲 +7、攻击 ×1.25、DR 32%；shooter30：HP ×1.35、护甲 +14、攻击 ×1.5、DR 32%、XP ×1.15。
  - `qualityScore=7` 时 shooter30 总 DR 35.4%（`damageTakenMul=0.646`）；true 100 伤害实际 65，无品质时 68，法师 100。
  - `chooseAttr` 在 Lv30 选一张金色攻击，`qualityScore` 从 0 变 0.768（=2.9−同级期望）。
  - W30 波次提示：射手「WAVE 30 · 狂潮 · 难度减伤 32%」，法师无后缀。
  - C 面板行：射手 W30 显示「减伤 32% · 生命 ×1.35 · 护甲 +14 · 攻击 ×1.50」。
  - DoT：同样 100 点火焰 DPS，射手实扣 68，法师 100。
- 后续压力诊断（v129 升级池 + 本 B）：期望品质 W25/W30 清场约 43.6/38.8s，全金品质约 26.4/23.7s；金品质 DPS 是期望的 1.45～1.85 倍，而品质 DR 只有 5%；防御吸血+回复仍是 3 下/秒敌方输出的 1.3～4.1 倍。说明 B 对幸运满配 build 仍偏轻；用户暂决定保留 v128，不整套加压，后续按单杠杆试。
- 测试影响：新增可选 `Enemy` 字段与高波次生成数值，可能影响 parity / 高波次伤害断言；按 2026-10-29 标准未运行 Vitest、未改基线。

## D-124 射手强化弹平衡与补位升级（v129）

- 用户实测（2026-10-31）：第一把在强化弹 L9 拿到完全真伤 + 完全追踪，配合核心流派后 7 波起无压力；快速/超载同时选后（再叠双段疾冲的冲刺 +1）计数过快。决定先削武器本身：
  1. 快速/超载不再减少计数，基础固定每 4 发；它们只保留穿透 +1、快速 80% 衰减、超载 30% 穿透地板。
  2. 射手吸血上限单独 10%，法师/战士维持 30%。
  3. 完全真实伤害直伤 ×0.8；分裂/穿透继续衰减；超载不再回到 100%，改为 30% 地板；真伤/追踪只从 L11/L12 出现，允许同时拿。
  4. 移除激光/导弹升级，补「强化普通弹」「过载」，保持 9 条升级 / 12 级。
- 实现：
  1. `data/attributeBalance.ts`：新增 `shooterLifesteal=0.1` 与 `lifestealCap(prof)`；射手 10%，其他 30%。`AttributeSystem` 候选过滤与 `TalentStatSources` 投影都按职业夹紧。
  2. `core/AttackSystem.ts`：`specialEvery` 固定为 `SPECIAL_SHOT_EVERY=4`；快速/超载不再参与计数。
  3. `data/specialShot.ts`：`TRUE_DAMAGE_MUL=0.8`、`PIERCE_FLOOR_OVERLOAD=0.3`、`ENHANCED_NORMAL_DAMAGE_FRACTION=0.05`、`OVERLOAD_EVERY=4`、`OVERLOAD_DAMAGE_MUL=1.8`；真伤/追踪 `minPick=8`；池改为双发/强化普通弹/附带真伤、过载/两系生命/裂变、真伤/追踪。
  4. `core/AttackSystem.ts`：普通弹在 `enhancedNormal` 下伤害 = 普通伤害 + 强化弹直伤 ×5%，继承强化弹穿透；发射时固化 `inheritTrue/inheritHoming`；不计入 `gainSpecialXp`，但仍照常 `shotCounter++`（4 发节奏）。过载按强化弹触发次数累计，第 4 次整发 ×1.8。
  5. `core/ProjectileSystem.ts`：`isTrue` 包含 `b.inheritTrue`；真伤直伤 ×0.8；homing 条件包含 `b.inheritHoming`；穿透时按 `launchDmg × pierceFloor` 夹紧。
  6. `data/talents/shooter.ts` / `TalentStatSources`：快速/超载卡面改为穿透/衰减/30% 地板，不再写节奏；教程文案同步。
- 验证：`npm run typecheck`、`npm run build` 通过；e2e 受控：
  - 快速+超载：普通/强化弹序列 `N,N,N,S`，不再每 2 发；双段疾冲只推进计数，不会每发强化弹。
  - 吸血注入 50%：射手 0.1、法师/战士 0.3。
  - 真伤打靶：普通 26 → 真伤 21（≈80%）。
  - 强化普通弹：普通 13 → 强化普通 14.69（+5%×强化弹 33.8）；继承真伤后 15→12（×0.8）；`specialXp` 不增加。
  - 过载：连续 4 发强化弹 33.8/33.8/33.8/60.84（第 4 发 ×1.8）。
  - 升级池 9 条；强化普通弹/过载进入 L4/L5 池，真伤/追踪 minPick=8。
- 测试影响：旧测试中 4→3→2 节奏、激光/导弹、9 条旧名称、真伤全额、超载 100% falloff 的断言会过期；按 2026-10-29 标准未运行 Vitest、未改基线。
- 未验证/风险：强化普通弹 5% 与继承真伤/追踪的实际手感；过载第 4 发在齐射/双发下的爆发；固定 4 发节奏是否让核心 build 过弱；自然试玩待确认。激光/导弹代码保留但不在升级池，后续独立武器复用。

## D-125 修复法师直伤飘字小数（v130）

- 用户反馈（2026-10-31）：「法师有时候造成伤害会出现小数点，好像是出现在雷霆连锁的时候」。
- 分支：`fix/mage-decimal-damage`（自 upstream/main 8926ede / v129）。

### 根因

`CombatSystem.hurtEnemy` 的 v76 反应保护在「目标会被这一发击杀且满足反应条件」时执行：

```ts
if (opts.lethalCap && e.hp > 1 && dmg >= e.hp) {
  dmg = e.hp - 1;   // ← e.hp 带小数时，伤害与飘字都带小数
}
```

法师的灼烧（`applyFireDot`）与元素残域（`applyDotDamage`）按 `preserve-float` 扣血，敌人 HP 常为小数；保护后的直伤因此是 `2.734` 这类小数，并被 `addText` 原样显示。闪电连锁在 `applyMageHit` 中与直伤同一帧结算，所以小数常和链电一起出现；链上目标自身仍走 `round-min-one`，是整数。

### 修复

```ts
dmg = Math.ceil(e.hp - 1);
```

- 整数伤害，飘字恢复整数。
- `ceil(e.hp - 1) < e.hp` 恒成立：仍然不会抢掉反应击杀。
- 整数 HP 时与原行为完全一致（留 1 HP）；小数 HP 时留 <1 HP，反应照常收尾。

### 验证

受控脚本（`output/mage-decimal-check.mjs`，本地临时、未提交）：

- 修复前：`e.hp=3.734` + `lethalCap` → 飘字 `2.734`。
- 修复后：同一用例飘字 `3`，剩余 HP `0.734`；陨星路径 `7.318 → 7`；强制触发的超载 + 闪电链飘字 `8` / `5`，全部整数。
- `npm run typecheck` ✓、`npm run build` ✓。

### 测试影响

无既有测试引用 `lethalCap`；按 2026-10-29 标准未运行 Vitest、未改基线。

## 大剑跃击落地冲击（v130，2026-10-31）

- 用户授权：创建新分支、同步上游并阅读所给跃击 VFX 简报，制作适合大剑的动画。起始工作区干净、无 stash；fetch origin / upstream 后，从最新 upstream/main（8926ede，v129 / PR #201）创建并切换至 codex/greatsword-leap-impact-vfx。未提交、推送或创建 PR。
- 当前代码与简报差异：上游 warriorLeap 是立即位移后结算全向伤害，没有简报所称 0.24s 起手、落点预警、玩家坠击状态或三段斩第三段跃击；基础跃击半径为 45×1.2=54px，而非 58.5px。本轮接已有跃击并提供可复用落地接口，没有新增战斗状态或更改第三下重斩规则。
- 素材：使用内置 image_gen 整表生成，再调亮金橙尘环与碎屑层级；保存最终源图和两次完整提示词。最终为 720×288、5×2、10 帧、每帧 144×144，五色、二值 alpha、中心 (72,72)、原生 4px 透明区、共同 67.5px 径向包络。为保留 1px 裂纹使用 144×144 逻辑画布；不按单帧裁剪/缩放/重居中。原图/成品哈希与未知 model/seed=null 写入元数据；提供 Phaser 图集、2× 检查图、1×/2× 并排静帧和三倍慢放 GIF。
- 接线：GameScene 的现有大剑加载列表追加第 5 张表（共 50 帧纹理）；WarriorSystem 的大剑跃击传 impact:true / life:0.32，经 MeleeSystem 保存至 Slash。draw.ts 在敌人与玩家下层绘制，普通刀光循环跳过此快照；新 drawGreatswordLeapImpact 按 life/max 非匀速选帧，固定本次落点，按实际半径缩放，不旋转/镜像。资源未加载时回退原扩散环。
- 范围：只延长大剑落地表现到 0.32s，命中仍即时结算；伤害、位移、半径、冷却、击退、RNG、音效和既有粒子保持原逻辑。无额外 RAF/计时器/tween；暂停、重开与对象回收沿用原生命周期。双端更新日志追加 v130，新增 docs/greatsword-leap-vfx.md 并修正旧刀光文档的跃击接管说明。
- 验证：npm run typecheck 与 npm run build 通过；既有 >500kB Vite 分包提示仍在。完成 PNG 尺寸/五色/alpha/中心透明/径向边界、元数据/图集/哈希检查和 1×/2× 目视检查，GIF 全 21 帧可解码。离线预览右侧使用实际落地绘制函数，左/中为原横扫/重斩；不是实机录像。
- 测试影响：新增可选 Slash.impact 与跃击刀光 0.32s 寿命，直接断言旧快照/0.16s 生命周期的测试可能过期；按 2026-10-29 标准不运行 Vitest / Playwright，不新增或修改测试与 parity 基线，留待授权批次统一处理。自然战斗遮挡、射程叠加和真实播放速度仍待试玩。

## 大剑起手预警与第三段坠击（v131，2026-10-31）

- 用户认可 v130 落地素材后，明确要求继续实现简报中的 0.24 秒起手、落点预警和第三段坠击；异步澄清确认第三段跳向当前近战目标，主动跃击仍找最密集敌群。沿用 codex/greatsword-leap-impact-vfx，起始未提交改动均为本聊天 v130 产物，完整保留；fetch 后上游未前移。
- 状态：GameCore.warriorLeapState 保存 windup / fall、累计模拟时间、起点/锁定落点、半径和攻击快照；数值配置新增 leapWindup=0.24 / leapFall=0.12 / leapImpactLife=0.32。PlayerSystem 先推进专用运动，暂停走路/普通冲刺，随后战斗系统到点清空状态并只结算一次。普通攻击、充能回复与回血的原计时继续，动作进行中不追加自动出刀。
- 主动跃击：起手扣一次充能，原搜索/140% 伤害/54px 基础半径/击退保留，落地再生效；强袭从落地起计时。无目标仍退回普通冲刺，禁止动作重入。
- 第三段：每第 3 次自动挥砍锁当前近战目标位置，0.24s 起手后坠落；360°、250% 伤害、1.5 倍半径（基础 67.5px），不消耗充能/不要求先学习跃击。将原命中后半段收为 resolveWarriorSwing 共用结算，保留破甲/剑气/连斩等原系数与联动；第三段已花的动作时间从原攻击间隔扣除，避免额外等整段 CD。普通冲刺未结束时先等其完成，保留冲刺结束联动。
- 受击与清理：起手可受击，坠落段免伤；弹丸在离地时不被角色吸收，落地即恢复正常规则。死亡/重开/DEV 复活/清天赋/教程核心步骤切换清除待落地状态。末敌在起手中死亡时，波次等本次动作落地再收球，防止跨入休整结算。
- 表现：新增 greatswordLeapMotion.ts，固定半径预警外圈 + 进度弧 + 落点十字，起手轻微上升渐隐、坠落高度/显现/竖直速度线。表现高度不参与命中，实际地面位置与相机共用，落地复用已认可的金白尘环；未新增 RAF/定时器/tween。同步重斩/跃击卡面、C 面板、教程、接入文档与双端 v131 更新日志。
- 预览：新增 preview-greatsword-leap-sequence.mjs，调用实际运动和绘制函数，现有 Python/Pillow 仅做 GIF 导出；不新增项目依赖。输出完整起手/坠落/余波的三倍慢放与分段静帧，左为主动跃击距离，右为第三段近战距离与半径；不运行真实战斗，不代表命中联动或实机验收。
- 验证：npm run typecheck、npm run build；最终差异与动作预览检查。按 2026-10-29 标准不运行 Vitest / Playwright，不新增/修改测试与 parity 基线。旧即时位移/伤害、第三段 130° 当步命中、0.16s 重斩刀光及原 RNG/联动时序断言会过期，留待授权批次处理。实际移动目标命中率、后期攻速节奏、免伤与锁移动的手感仍待自然试玩。

## 大剑 v131 交付整理与直接接入（2026-10-31）

- 用户认可素材与完整动作，明确授权整理、提交、推送并创建 PR，要求这些发布操作使用 gh。
- 整理时上游已合入 PR #202 / ca1ef61（法师飘字修复 v130）。保留其代码与完整记录，把本聊天开发时暂记 v130 的素材和 v131 动作统一作为正式 v131 交付，双端更新日志只保留一条大剑 v131，避免覆盖上游 v130。
- 本项目合入即用：GameScene 默认预载、Player/Warrior 状态推进、落地 MeleeSwing 快照与 draw 全部接通，正式 PNG/图集/元数据入库；无需重新生成素材、手动绑定事件或增加依赖。接入说明补充操作入口、文件职责、绘制参数与标准 Phaser 图集示例，README 增加入口。
- 发布前复核 typecheck / build、差异、素材哈希与生产产物资源；按当前裁定不运行 Vitest / Playwright、不改测试基线。旧即时跃击/扇形重斩/生命周期与 RNG 时序断言的过期影响写入提交信息与 PR。
- 使用 gh api Git Data API 创建提交及功能分支远端引用，gh pr create 向 upstream/main 提交；不合并主分支。

## 大剑三段斩、重斩链与连闪特化（v132，2026-10-31）

- 版本：主分支已合入 v128 射手动态难度、v129 强化弹、v130 法师飘字、v131 大剑跃击与第三段坠击；本分支原暂记 v128 的大剑开发顺延为 v132，双端更新日志保留上游 v128–v131。
- 合并：先把本分支未提交改动提交为 WIP `0ebac0f`，再合并 `origin/main`（`5af4766`，含 PR #203 v131 与 PR #204 提示词包）；`PlayerSystem` 改用 v131 的 `updateWarriorLeapMotion` / `warriorLeapState`，删除自建 `warriorLeapFx`，避免两套跃击状态机并存。
- 三段斩：3 个独立冲刺槽 `warriorTriSlotRe`，每槽按 `dashMax` 单独倒计时；当前段槽可用才能消费，白色 2px 亮点标出下一个消费槽。不持跃击：扇斩→扇斩（只加距离）→360° 旋斩；持跃击：扇斩→旋斩→第三段 `warriorLeap({ triStage3: true })`，复用 v131 的 0.24s 起手 + 0.12s 坠落 + 落地冲击素材。第三段落地眩晕 0.6s、推进三段循环，并开启 0.8s 落地无敌；起手/坠落/落地无敌期间 `damagePlayer`、接触/弹幕入口全部拦截，角色以半隐身表示，无额外光环。
- 重斩链：平A第三段恢复为普通重斩（130° 扇形、范围 +50%），不再采用 v131 的「第三段自动坠击」替换；只有主动跃击与三段斩第三段使用 v131 的跃击状态机/落地素材。合并时曾误把 v131 的平A第三段坠击一起带入，已按用户反馈回退。原「重斩」卡移除；链顺次前移为 破甲（L1）→ 剑气（L2）→ 裂地（L3）。破甲/剑气/裂地在重斩命中当步走 `resolveWarriorSwing` 结算；裂地取最近命中目标位置生成 `warriorFissures`，0.22s 后 55px 爆裂、120% 伤害、强击退、眩晕 0.45s，对破甲目标 +30%。
- 连闪：大剑流派 `warriorLianShanDash` 设置 `warriorHeavyReadyT`（2s），下一刀视为重斩但不推进自然重斩计数；太刀保留 `warriorLianShanT` 锐势。三段斩与连闪双向 `excludes`。
- 表现：冲刺扇斩回退为后退 5px、97% 大小、30% alpha 的淡残影；专用冲刺斩刀光提示词已随 PR #204 合入 main（`assets/vfx/greatsword-dash-slash-prompt.txt`），素材生成后再接入新表。360° 回旋斩用三把金白刀光；裂地有橙金预警圈/爆裂环/眩晕转星；脚底 3 格显示独立槽进度。
- 快捷键/作弊面板：`nextWave` 默认 F，设置可改；旧键位存档补 F，冲突时选空闲键。作弊面板 `prereq` 增加 `warriorStyle` 过滤，太刀局锁定大剑卡、大剑局锁定太刀卡。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；受控 e2e：
  - 三段斩：独立槽三次消费后段数 0→1→2→0；第三段 v131 leap state `kind=leap/tri=true`，起手 4 帧伤害被拦（HP 80→80），落地 `warriorLeapInvulnT≈0.733`、三敌眩晕 0.516s、`impact` 刀光存在；0.8s 后同类伤害生效（80→71.67）。
  - 重斩链：平A第三段 `warriorLeapState=null`，重斩 Slash 为 `heavy=true / arc=2.27 / r=67.5`；命中当步三敌 `armorBreakT≈3.98`、`warriorFissures=1`、`qi` 出现；0.22s 后裂地爆裂，三敌 9909→9878、眩晕 0.433s、`slam` 环出现。
  - F 下一波：休整面板 `waveN 5→6`、`bp-rest` 隐藏；三槽独立进度保持。
  - 截图：`output/vfx-merged-tri-leap-windup.png`、`vfx-merged-tri-leap-landing.png`、`vfx-heavy-normal-fissure.png`；脚底三槽仍用 `output/vfx-foot-ui-slot-progress.png`。
- 待办：剑气→平推移动剑气、裂地→四方强化剑气、冲刺斩专用刀光已列入 v132 提示词包（main PR #204）；当前版本仍为旧剑气直线、旧裂地延迟爆裂、冲刺斩残影，待素材生成后另开接入 PR。
- 按 2026-10-29 标准未运行 Vitest / Playwright 测试套件，仅做受控 e2e/无头截图自检；新卡 parity 基线留待授权测试批次统一处理。

## 大剑剑气 / 裂地 / 冲刺斩素材（PR #204，2026-10-31）

- 用户授权开新分支并按 docs(vfx) #204 提示词包完成素材。初始主工作区 codex/shooter-laser-draft 干净、无 stash；fetch origin / upstream 后，从已包含 #204 的 upstream/main（5af4766）创建 codex/greatsword-qi-fissure-dash-vfx，工作区 E:/AllProjects/pixel-rogue-greatsword-qi-vfx。使用 Junction 复用主目录 node_modules，主目录分支和文件保留原样。
- 使用内置 image_gen 分别整表生成三套十帧素材；定向修正裂地中空与尘尾层级、冲刺斩薄刃与分离风痕，以及裂地末帧消散。原始提示词保持 #204 不变，全部额外提示词与生成选择记录在 assets/vfx/greatsword-energy-generation.json；最终三张源图入库，工具未返回的 model / seed 记为 null。
- 正式表共五张、50 帧：剑气 64x64（含左右向），裂地 96x96 单道可旋转波面，冲刺斩 96x96（含左右向，64x64 逻辑网格）。全部为 5x2、五色、二值 alpha，配固定中心、帧矩形、SHA-256 与标准 Phaser JSON Hash 图集。新增两个脚本分别确定性重建与生成离线预览；无新增依赖。
- 后处理按固定网格取样、RGB 平方距离量化、全十帧共同缩放 / 径向包络；剑气与裂地下半部反射为上下对称，中心保留逻辑 4px 透明区，冲刺斩过滤反向噪点。镜像在各帧内进行，帧序不变；不按单帧裁剪、重新居中或烘焙位移。
- 交付 assets/vfx 下的源图、生成记录、五张透明 2x 检查表、480x270 / 960x540 静态比较图和十帧 GIF。中列固定示例位置展示四斜向旋转，预览只做慢速素材检查，不代表实际飞行速度、伤害判定、动画寿命或实机录像。
- 运行时加载和玩法接入按 #204 约定另行实施；本批不修改 src、平衡 / 机制 / 测试 / 版本号，没有既有测试断言因本批过期。docs/greatsword-vfx-prompts.md 补齐产物、重建、方向、锚点和接入边界说明。
- 验证：npm run typecheck、npm run build 通过；既有 >500kB Vite 分包提示仍在。检查尺寸、五色 / 二值 alpha、中心透明、十帧唯一性、逐帧镜像、上下对称、图集矩形与源图 / 成品哈希；GIF 十帧可解码且峰值帧与 PNG 一致，1x / 2x 为严格最近邻关系。重建后所有交付文件哈希不变，dist 中正式素材与源公共资源一致。按 2026-10-29 裁定未运行 Vitest / Playwright，未新增或修改测试 / 基线。
- 当前素材保存在独立工作区，尚未提交、推送、创建 PR 或合并。后续真实战斗中的密集遮挡、移动观感和动作时机仍需在接入后试玩。
- 并行状态说明：收尾只读检查发现主目录 codex/shooter-laser-draft 出现射手激光相关未提交改动（含 LaserSystem / LaserRenderer 等）；本次未操作这些文件，素材批次始终在独立 worktree 中，未混入其变更。

## 大剑素材默认加载与可直接调用接口（v133，2026-10-31）

- 用户认可已生成的素材，明确授权整理、提交、推送与创建 PR，并要求提交 / 推送 / PR 使用 gh。澄清后确认本批范围为「默认素材加载、稳定绘制接口和精确接入说明，供玩法分支直接调用」；不把另一分支的三段斩 / 移动剑气 / 四方裂地规则并入本批。
- 起始 worktree 中的两个文档改动及素材 / 脚本均为本聊天上一阶段产物，完整保留；无 stash。fetch origin / upstream 后 main 仍为 5af4766。只读核对 upstream/feat/greatsword-triple-dash@cc7d8f5：已有 dashSlash 快照，但剑气仍是即时直线、裂地仍是脚下延迟爆裂，与 #204 的移动波面设计不同。
- 新增 rendering/vfx/greatswordEnergy.ts：五张表的统一描述与只读清单、统一非匀速选帧、drawGreatswordWave 和 drawGreatswordDashSlash。前者读取实际波面坐标 / 朝向 / progress，后者读取 Slash 的 x/y/a/r/life/max；自动按半平面选左右表、按视觉参考半径缩放，恢复调用前 alpha，资源未就绪返回 false 供原表现回退。spin / impact / 非 130° 扇形不使用冲刺斩接口。
- GREATSWORD_SLASH_SHEETS 追加五张表，现有 GameScene 默认加载链复用尺寸校验和注册逻辑，总计十张表、100 帧纹理；不新增加载器、时钟、监听或依赖。Core、伤害、位移、充能、RNG 和规则触发均未修改。
- 离线预览改为调用实际生产绘制接口，直接读取运行时素材描述，并检查元数据与接口的帧尺寸 / 参考半径 / 前缀 / 时间表一致。该预览验证接口选帧、朝向与缩放，不代表 Phaser 实机或完整战斗验收。
- docs/greatsword-vfx-prompts.md 提供导出 / 参数 / 返回值清单、可复制的移动波面适配、四方向独立快照约定，以及 cc7d8f5 的冲刺扇斩残影替换位置；明确当前即时路径与地裂圈不能直接当作移动弹体。README 增加入口。双端更新日志使用 v133，为另一玩法分支及主目录射手激光工作保留已使用的 v132。
- 验证：npm run typecheck、npm run build、git diff --check 通过；既有 Vite >500kB 分包提示保留。五色 / 二值 alpha / 锚点 / 图集 / 哈希核对与实际接口离线预览通过，GIF 可解码、确定性重建一致、dist 资源与 public 一致。本批不改变既有规则断言；按项目裁定未运行 Vitest / Playwright，未新增、修改测试或 parity 基线。
- 发布方式：使用 gh api Git Data API 创建本分支提交及远端引用，使用 gh pr create 向 upstream/main 提交；本地引用与索引对齐已创建的同一提交。只提交本 worktree 的明确文件清单，不改主目录的并行工作，不合并主分支。最终提交与 PR 链接见本聊天交付。
- 发布前上游 #205 刚合入 main（f08e338，v132）。本会话创建自有临时 stash 保护本批文件，快进同步上游后恢复，解决双端更新日志与 migration.md 的追加位置冲突；完整保留 v132，v133 排在其前。三段斩的 dashSlash 已成为 main 的真实快照，因此在 draw.ts 直接调用专用刀光并保留普通刀光加载回退；全向旋斩、跃击、剑气即时直线和裂地脚下爆裂规则均保留。说明文档已按最终 f08e338 基线重写；同步后重新执行 typecheck / build 和素材接口检查。

## 大剑护盾链：铁壁 / 碎盾反震 / 重壁（v134，2026-10-31）

- 版本：main v133（PR #206 素材接口）之后新增的大剑可选池批次；分支 feat/greatsword-shield-chain-v133。因 main 已占用 v133，本批顺延为 v134；护盾链本身的实现与素材接口互不冲突。
- 卡池：大剑可见 10 → 13（总 21 张）。护盾链 铁壁（t0 L1）→ 碎盾反震（t1 L2）→ 重壁（t2 L3），requires 依次串联；与未来的反击链保持互斥定位，本批尚未加入反击链。
- 铁壁：`TalentStatSources` 给 shieldMax +1；`OnAcquireEffects` 获得时补 1 层当前护盾；`WaveSystem.startNextWave` 在持有铁壁时至少补到 1 层；`PlayerSystem` 与 `CombatSystem` 的护盾重建时间在铁壁下改为 15 秒（其他护盾仍为 10 秒）。
- 碎盾反震：`CombatSystem` 破盾震波（80px、`shieldShockDamage` 200%、KNOCK.shock）改为该卡解锁；旧 `能量护盾` 仍保留兼容触发。无碎盾时护盾只挡伤，不反震。
- 重壁：`TalentStatSources` 再给 shieldMax +1（最多 2 层），`OnAcquireEffects` 补 1 层；层数制护盾本身挡整伤，原设计「护盾存在期间 15% 减伤」按当前模型实现为「护盾存在时 15% 概率不消耗护盾层」，效果等同 15% 免伤；卡片文案已同步。
- C 面板：大剑分支增加「护盾 x/2 · n s」行；其余 C 面板行不变。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；受控 e2e（5337）：
  - 铁壁可抽取，碎盾/重壁在链前置前不可抽取；学习铁壁后 shieldMax=1、shield=1，碎盾变为可抽取，学习后重壁变为可抽取。
  - 无碎盾破盾：shield 1→0、shieldCd=15、`dmgBy.shock=0`、HP 80 不变。
  - 有碎盾破盾：shield 2→1、shieldCd=15、`dmgBy.shock=120`、80px 内三敌 9999→9959、HP 80。
  - 重壁：shieldMax=2；强制 random 0 时护盾 2→2、无震波（保全）；random 0.99 时护盾 2→1、触发震波；每波开始 shield 0→1、max2、cd15。
- 后续：v135 太刀反远程链（护刃/刃返/刃轮），v136 大剑反击链（荆棘重铠/血偿/不屈战魂）；本批未运行 Vitest / Playwright 测试套件，parity 留待授权批次。

## 大剑剑气 / 裂地移动波面接入（v135，2026-10-31）

- 版本：main v133 素材接口（PR #206）之后、v134 护盾链同分支接入；本批消费已交付的 `greatsword-sword-qi` / `greatsword-fissure` / `greatsword-dash-slash` 表与 `greatswordEnergy` 适配器，不改素材、不新增加载器。
- 剑气：`GameCore.warriorWaves` 新增移动波面状态；重斩命中时在角色前方生成 1 道 `kind:"qi"`，以 `energyWaves.qi` 的 230px/s、0.8s 寿命前进，视觉中心每帧更新。碰撞使用「飞行方向半宽 8px / 垂直半高 21px + 敌人半径」的定向矩形；每个波面每个敌人只命中一次，80% 伤害 + `KNOCK.warrior.qi` 强击退，可穿透。
- 裂地：持裂地时不再生成单道剑气，改为同时生成 4 道 `kind:"fissure"`，方向 -135°/-45°/45°/135°；速度 200、寿命 0.85s、碰撞盒 12/32，120% 伤害、眩晕 0.45s、对 `armorBreakT >0` 目标 +30%。四道共享同一个 `hit` 数组，同一敌人整次只结算一次。
- 表现：`draw.ts` 在敌人层之后的 `warriorWaves` 循环调用 `drawGreatswordWave`，pass 实际中心/朝向/模拟进度/scale；冲刺斩由 v133 的 `drawGreatswordDashSlash` 接管，不再绘制旧残影。旧 `warriorQi` 即时直线、`warriorFissures` 延迟地裂与预警圈均已移除。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；受控 e2e（5338）：
  - 剑气：重斩命中后 `warriorWaves=1`、kind=qi、中心从 x718 前进到 x749（0.667s）、命中 1 次、敌人 HP 9999→9933；波面寿命结束后清空。
  - 裂地：`warriorWaves=4`，四道角度 -135/-45/45/135，`sharedHit=true`，无额外 qi；四斜向敌人各被命中一次，HP 9999→9975、眩晕 0.283s；中心近敌由重斩单独结算。
  - 冲刺斩截图使用 v133 专用薄刃表；素材未就绪时回退普通大剑刀光。
  - 截图：`output/vfx-energy-qi.png`、`vfx-energy-fissure.png`、`vfx-dash-slash.png`。
- 当前分支 `feat/greatsword-shield-chain-v133` 同时包含 v134 护盾链与 v135 波面接入；v135 已提交 `5009533` 并推送。后续按既定顺序进入太刀反远程链（护刃/刃返/刃轮）。按 2026-10-29 标准未运行 Vitest / Playwright 测试套件，parity 留待授权批次。

## 大剑反馈批：剑气索敌、护盾链与护盾 UI（v136，2026-10-31）

- 版本：v135 `5009533` 之后的新反馈批次；当时计划太刀反远程链 v137、大剑反击链 v138；实际 v137 先插入平衡反馈批，后续顺延为 v138/v139。
- 剑气索敌：`energyWaves.qi.targetRangeMul = 2`，`WarriorSystem.updateWarriorCombat` 只在自动索敌半径上乘此倍率；挥砍 `radius`、扇形、破围计数仍用 `attackRange`，近战命中范围不变。`resolveWarriorSwing` 的重斩波面改为不再要求 `hits.length`：第三段近战空挥也会朝锁定目标方向生成剑气/裂地，这是「远距离点杀」能成立的前提。
- 碎盾反震：`TalentStatSources` 增加 shieldMax +1，`OnAcquireEffects` 获得时补 1 层；破盾震波由 `shieldShockDamage(p, 2.5)` 结算，命中 80px 内敌人 250% 近战伤害并写入 1s 眩晕；碎盾分支不再击退，旧的「能量护盾」仍保持 200% + 击退兼容。
- 重壁：再 +1 盾上限（满链 3 层）；受击保全概率 15% → 25%；`shieldRebuildSeconds` 统一计算重建时间——铁壁 15s、重壁 12s、旧护盾 10s，`CombatSystem` / `PlayerSystem` / `WaveSystem` 共用，避免三处漂移。
- 护盾 UI：移除左上角 Lv 右侧的护盾小格；改为角色护盾环分段显示层数（每层一段圆弧、暗蓝=空层），环右侧显示 `x/y` 层数，下一层按恢复进度从段首填亮，充能中在层数下方显示剩余秒数。C 面板同步改为「护盾 x/y · 下层 Ns」。
- 强袭文案：图鉴「搜索距离 +30%」改为「可锁定敌人的距离从攻击距离 +80px 提高到 +104px」，并同步落地 2 秒 +40% 攻速；`docs/greatsword-leap-vfx.md` 的「搜索范围」一并改为「跃击可锁定范围」。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；受控 e2e（5339，port 临时）：
  - 80px 外敌人：无剑气时不索敌（`slashes=0`、`fireCd=0.06`）；有剑气时普通挥砍半径 45（`radius=45`、无波面、敌人 HP 不变），第三段重斩半径 67.5 但空挥仍生成剑气（`waves=1`），剑气命中后敌人 HP 9999→9983（80% × 20）。
  - 护盾链：三卡依次获得后 `shieldMax=3`、`shield=3`；强制 random 0 时 25% 保全触发（护盾 3→3、无震波）；random 0.99 时破盾 3→2、`shieldCd=12`、80px 内两敌各吃 50 伤害（250% × 20）且 `stunT=1`；无铁壁旧护盾仍为 10s。
  - 截图：`output/v136-shield-ring-charging.png`、`v136-shield-ring-full.png`、`v136-shield-ring-charging-zoom.png`。
  - 按 2026-10-29 标准未运行 Vitest / Playwright 测试套件，未新增或修改测试/parity 基线。

## 大剑平衡批：剑气 3 倍索敌、护盾 UI、三段斩成长与职业基础值（v137，2026-10-31）

- 版本：v136 之后按试玩反馈插入的平衡批；原计划太刀反远程链顺延 v138、大剑反击链 v139。
- 剑气：`energyWaves.qi.targetRangeMul` 2 → 3（基础 45px → 135px），仍只放大自动索敌；重斩 `radius` 继续用 `attackRange × 1.5`，近战命中范围不变。卡面同步为「索敌 ×3」。
- 护盾表现：删除环旁 x/y 与恢复倒计时文字；恢复中的那一段改用 `#b9f7ff` 浅青填充。重壁受击保全时不再弹「重壁」文字，只保留音效与 `hurtCd`，概率 25% → 20%。
- 冲刺与连闪：大剑新增流派字段 `dashMax = 1.8`（太刀 1.6）；`statBase` 改读 `wstyle.dashMax`。连闪不再用固定 −0.4，而是按流派把 `dashMax` 降到 1.6s 封顶（大剑 1.8→1.6、太刀 1.6→1.6）；`talentStatModifiers` 增加 warriorStyle 参数以声明该来源。连闪的卡面/C 面板说明按当前流派二选一，不再同时显示锐势与重斩就绪。
- 三段斩冷却：`warriorTriDashCd(dashMax, level)` 改为 1 级固定 5s，20 级线性降到基础冲刺冷却（大剑 1.8s），30 级仍为 1.8s。普通冲刺段与跃击第三段消费槽、脚底三格进度、C 面板「冲刺段」CD 全部共用该函数。
- 职业基础值：战士 HP 80 → 60；大剑移速 68 → 62（太刀 68）；大剑攻速 1.55 → 1.5。
- 属性/卡池：从 `ATTR_DEFS` 移除「拾取范围」（magnet 字段与旧卡吸附逻辑保留），C 面板移除该行；连斩加 `warriorStyle: "katana"`，大剑池不再出现，单流派可见变为太刀 13 / 大剑 12。
- C 面板：已学天赋里 `max > 1` 才显示 `Lv.x`，max 1 不再显示 Lv.1；`chainTagOf` 按 `requires` 连线或同槽 L1→L2 的 `req` 承接判断链，显示 L1/L2/L3（连闪、三段斩等孤立 L1 不标）；射手强化弹独立的 `Lv.x / 12` 行保留。
- 删除旧天赋「能量护盾」：移除 `legacy.ts` 卡牌、`TalentStatSources` 的 shieldMax 来源、`OnAcquireEffects` 的赠层 case、`CombatSystem` 的 200% + 击退兼容分支；破盾反震现在只由「碎盾反震」提供。`legacy.ts`/`talents/index.ts` 的 41 张注释同步为 40 张。
- 测试影响：`tests/parity.test.ts` 的 41 张基线、`tests/s4c-c3-baseline.test.ts` / `s4c-c3b-shield.test.ts` 的能量护盾用例、`tests/fixtures/balance-baseline.json` 中的条目，以及旧的战士 80 HP / 68 移速 / 1.6 冲刺断言会过期；按项目裁定未修改测试与基线，留待授权测试批次统一处理。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；受控 e2e（5339）：
  - 基础值：大剑 60 HP / 62 移速 / 1.5 攻速 / 1.8 冲刺；太刀 60 HP / 68 移速 / 2.5 攻速 / 1.6 冲刺。
  - 连闪：大剑学后 `dashMax=1.6`、太刀学后仍 1.6；大剑「连斩」不可抽取、太刀可抽取。
  - 三段斩：`warriorTriDashCd(1.8, 1)=5`、`(1.8,10)=3.4842`、`(1.8,20)=1.8`；实际首槽 1 级 5s、20 级 1.8s。
  - 剑气：120px 外自动锁定并生成波面（`slashes=1`、`waves=1`、半径 67.5、敌人 HP 9999→9983）；140px 外不索敌（`fireCd=0.06`、无挥砍/波面）。
  - 护盾：三卡满 3 层；random 0.19 触发保全（护盾 3→3、无震波、无「重壁」文字）；random 0.21 破盾（3→2、CD 12s、80px 内两敌各 50 伤害、眩晕 1s）；`talents` 中已无「能量护盾」。
  - C 面板：`破甲 L1 / 剑气 L2 / 铁壁 L1 / 碎盾反震 L2`，`三段斩` 无 Lv.1 也无 L1；连闪 tooltip 大剑局只含大剑描述、太刀局只含太刀描述；射手强化弹 `Lv.1 / 12` 保留。
  - 截图：`output/v137-shield-ring.png`、`output/v137-cpanel-chain.png`、`output/v137-cpanel-shooter.png`。
  - 按 2026-10-29 标准未运行 Vitest / Playwright 测试套件。


## 射手激光主武器（v132，2026-10-31）

- 用户先要求独立草案分支，再认可连续切割束、聚焦核心链与棱镜支流方向，明确同意有效照射经验上限和高频命中收益时间控制，并授权开始制作。沿用 codex/shooter-laser-draft（基于 upstream/main a1901a9），起始工作区干净，无 stash；无提交、推送或 PR 授权。
- 入口：新增射手强化弹 / 激光二选一；通过 startGame / resetGame / startTutorial 的可选第三参确定武器，缺省维持强化弹。两者分别过滤职业卡；激光首抽保底锁相。重开按钮、R 键、教程完成、DEV 重开保留选择。
- 模拟：LaserSystem 独立管理锁定、有限转向、1 秒照射 / 0.3 秒回充、几何相交排序与贯穿衰减。主束按真实照射 dt 积分、0.1 秒统一结算，尾段结清；每轮开始固化攻击快照和 DPS。物理 / ranged / laser 经 CombatSystem 与 DamageSystem；continuous 用 preserve-float，动态难度最终乘区也保留浮点。伤害纯函数在 DamageMath，系数在 combatBalance.LASER_DAMAGE。
- 时间预算：主束有效照射每秒最多 1 经验、每周期最多 1，多目标不放大；所有附属来源不计经验。每目标 0.4 秒复用暴击与命中特效窗口；主束吸血使用实际 HP 损失、30% 效率，所有目标共享滚动一秒 2% 最大生命上限。附属束不暴击 / 吸血 / 上命中特效 / 触发击杀爆炸，同帧重叠只取单目标最高伤害；棱镜最多两支、不递归、排除起点敌人。
- 成长：12 级、Lv.4–12 每级从已开放升级里随机取一条，共 9 条；棱镜 Lv.10 起、坍缩 Lv.11 起。新增 14 张 max=1 的激光卡，核心锁相 / 热穿 / 熔断，另有接力、冲刺残像、冷却滑行、远距聚焦、紧急散射等；未实现草案中的反射镜组、双联或独立脉冲炮模式。
- 表现与清理：PixelPainter 最小新增可变宽束线接口，LaserRenderer 读取同一几何线段，绘制发射器、束身、焦点、照射 / 回充 / 经验条；没有额外 RAF / tween / 定时器。所有运行态属于单个 GameCore，重算保留，暂停 / stats 冻结，死亡 / 新局 / DEV 跳波与清天赋清空瞬态。C 面板、独立 laser 伤害报告、图鉴武器标签、两秒照射教程和 DEV 等级联动同步接通。
- 文档：新增 docs/shooter-laser.md，同步双端 v132 更新日志、README 入口与 Agent 模块说明。依赖、锁文件、legacy 原件与既有记录格式均未修改。
- 验证：npm run typecheck 与 npm run build 均通过，git diff --check 无空白错误；Vite 原有 >500 kB 分包提示仍在。不运行 Vitest / Playwright，不新增或修改测试 / parity 基线。新增 laser 伤害键、14 张卡和射手武器选择流程会使完整 dmgBy / 全局卡表 / 图鉴总数 / 首次射手入口 / 严格 parity 快照断言过期，留待用户授权的测试批次统一处理。
- 尚待自然试玩：有限转向的跟随感、聚焦与回充节奏、后期动态难度下的清场强度、棱镜 / 余辉遮挡与性能；编译构建不代表玩法验收。


## 激光特效与升级光路重做（v133，2026-10-31）

- 用户明确早期不新增伤害类型，要求整体调整基础激光与后续升级特效；异步偏好确认“整体调整，基础束和升级效果统一重做”。沿用 codex/shooter-laser-draft，开始时工作区所有 v132 未提交改动均来自本聊天，原样保留，无 stash；未提交 / 推送 / 创建 PR。
- 诊断：旧效果共用三层直线，棱镜只换紫色，余辉反复叠白芯，普通脉冲与重脉冲无区分，聚焦圆环 / 公转粒子与持续切割的视觉语义不一致。
- 表现：LaserRenderer 按主束 / 棱镜 / 余辉 / 残像 / 坍缩 / 熔断 / 散射分别绘制。主束收尖、白芯连续、微小能量流；细支流与单个折射节点建立主次。余辉去白芯并隐藏静止重合层，残像留下旧位置人物与发射口。聚焦改为收紧刻度、真实命中处切割火花，热穿提亮后段。青白 / 金白脉冲有移动亮头和消退尾迹；三条散射表现线合画为外推扇面。
- 数据边界：LaserState 新增只读表现 contacts，LaserLine 新增 pulse 形态标记；LaserSystem 只采集真实主束相交点并标记既有脉冲，不更改伤害、碰撞、索敌、排序、随机数、经验、吸血或触发窗口。PixelPainter 只增加对象池内实心多边形接口；全局色板未改，无新素材或依赖，动画只读模拟时间。
- 预览：scripts/preview-laser-vfx.mjs 调用实际新 / 旧绘制函数，输出八种姿态的前后对照与四种姿态的 52 帧 / 20fps 原速 GIF。使用现有 Python/Pillow 导出，未安装环境；输出在被忽略的 output 中，旧 Renderer 的本地副本仅用作本轮对照。已目视检查对照 PNG；离线效果演示不代表真实战斗录像或自然玩法验收。
- 文档：双端更新日志递增 v133，激光说明与 AGENTS 的可选美术预览命令同步。未修改伤害飘字与 v132 物理远程属性。
- 验证：npm run typecheck、npm run build、git diff --check；不运行 Vitest / Playwright，不新增或修改测试与 parity 基线。新表现字段及形态标记可能影响完整运行态快照，留待授权的测试批次处理；真实跟随、后期叠加遮挡和性能仍待试玩。


## 三联激光替换棱镜分叉（v134，2026-10-31）

- 用户指出分叉视觉与强度均不满意，要求改成三个激光束。沿用 codex/shooter-laser-draft，保留此前 v132/v133 全部未提交工作；未提交 / 推送 / 创建 PR。
- 升级替换：prism / 棱镜支流改为 triple / 三联激光，最早仍 Lv.10、总升级数仍 9。原先从敌人处发出的两条 35% DPS / 55% 射程 / 不暴击支流移除；改为从角色发射口向中央、左右各 12° 直接发射三条主束，各 100% DPS、完整射程 / 宽度，可叠加命中同一个目标。角度在 LASER.tripleSpread，侧束系数在 combatBalance.LASER_DAMAGE.tripleSideMul，数值通过 DamageMath.laserLaneDamage 消费。
- 结算：每束独立排序贯穿、计算衰减与热穿；同目标原始伤害进入一个 pendingMain 项，再按同一个暴击 / 命中特效时间窗结算，不因三束而重复掷骰 / 上状态。任意主束实际命中只为当前 dt 记一次焦点 / XP，经验每秒 / 每周期上限和全局吸血滚动预算保留。
- 联动：余辉与折光残像各按当前束数创建，附属束同目标重叠仍取最高伤害；坍缩 / 熔断生成三条原有寿命的脉冲，同目标原始伤害先合并后结算。auxCap 8→24，为三束瞬态保留原寿命，避免挤掉其他束的余辉 / 残像。三个主束的命中点记录来源束号，火花沿实际束线散开；锁定刻度与残像人物只画一次。
- 显示：移除棱镜的细支流画法与敌人折射节点，三束直接共用完整主束渲染。C 面板显示光束数量 / 单束 DPS，开局与升级文案同步；双端日志递增 v134，激光说明与数值维护指南更新。
- 离线效果预览同步为三束、三条残像与三条收束脉冲；本轮旧 Renderer 副本仅存于被忽略的 output，前后图对比旧命中点分叉和新角色齐射，仍不是实机录像或玩法验收。
- 验证按当前交付线执行 npm run typecheck、npm run build、git diff --check；不运行 Vitest / Playwright，不新增 / 修改测试或 parity 基线。旧 prism id / 分支伤害、光路数、瞬态数量与 RNG 顺序断言需要在授权测试批次更新。近身多束叠加、后期清场强度和叠加画面仍待自然试玩；换掉升级 id 不涉及持久存档，开发热更新后可重开或在 F2 重新应用等级。


## 三束激光独立多向索敌（v135，2026-10-31）

- 用户澄清需要激光能向不同方向发射。将 v134 的同向 ±12° 扇射改为三束独立锁定与转向，仍在 codex/shooter-laser-draft 保留本聊天全部未提交工作；没有提交 / 推送 / PR 操作。
- 状态：LaserAim 持有 angle / aimReady / target / focus / focusMiss；LaserState 自身仍是主束瞄准态，两副束通过 sideAims 独立持有，无同步副本。getLaserAim 作为统一读取入口，重开 / 死亡 / DEV 等原 createLaserState 清理路径自动覆盖新状态。
- 索敌：候选按玩家距离稳定排序，第一遍保留有效且不同的锁定，第二遍给失效或重复锁定分配未占用目标；目标不足时维持或选取现有目标集火。新敌人进入射程后可拆开重复锁定，原来有效的不同目标不因距离变化而被抢走。每束初次直接指向自己的目标，其后按原转向速度平滑追踪；不新增 RNG。
- 光路与天赋：每束按自身方向取角色周围发射点，射程 / 伤害 / 宽度沿用 v134。各束只为自身命中的锁定目标积累焦点，热穿按本束目标定位后排；猎手接力处理所有锁定被主束击杀敌人的束。熔断按各束焦点分别触发与清空；坍缩仍共用周期。同目标的主束 / 脉冲伤害继续先合并，暴击 / 命中特效窗、吸血预算、每帧一次经验均保留。
- 表现：独立方向的发射口、切割火花、余辉 / 残像、收束脉冲；聚焦标记按目标去重，重复锁定显示最高焦点，三小段焦点条和 C 面板显示各束进度。升级与入口文案、README、激光说明及双端日志更新到 v135。
- 离线预览：同一组前方 / 左后 / 右后目标，比较旧前方扇射与新多向光路；GIF 调用实际绘制函数展示独立朝向与各束不同的熔断状态。属于姿态和特效演示，不是自动索敌或战斗验收。
- 验证：npm run typecheck / npm run build / git diff --check；只读代码评审未发现高置信度问题。按项目标准未运行 Vitest / Playwright，未新增或修改测试与 parity 基线；sideAims 状态、独立焦点与旧固定角度光路断言留待授权批次更新。实际索敌切换、目标不足集火与自然玩法手感仍待试玩。


## 激光偏弱排查与全局增伤修复（v136，2026-10-31）

- 用户反馈激光偏弱，询问是否缺少对应属性强化。只读核对确认攻击 / 攻速 / 暴击 / 暴伤 / 射程已消费；光束宽度对应 area，但普通属性池的 area 只向法师开放，转向 / 回充 / 聚焦速度则来自激光升级或天赋。
- 发现确定缺陷：ATTR_DEFS.globalDamageBonus 以 percent +0.05 对缺省 0 值求解，结果为 0；applyTalentStatProjection 也未将该标量投影回 Player，CombatStats 因而读不到属性卡增伤。这是所有职业共用的失效项。
- 最小修复：全局增伤卡 stage 改 flat，保持 5% 等卡面数值不变；attributeModifiers 兼容旧 globalDamageBonus/percent 点数，将其按 flat 百分点解释，不改动存储的原记录；投影只在有来源时写 p.globalDamageBonus，recompute 继续使用原先清键 / 重建流程。不存在来源时不新增默认字段，DamageSystem 的公式、减伤与其他属性乘区不改。
- 其余诊断：基础单束照射 DPS 为 13×2.2×1.35=38.61，按 1s 照射 / 0.3s 回充计算理想周期均值 29.70（未计聚焦 / 暴击 / 护甲 / 走位）；同条件基础强化弹含每四发 1.5 倍强化弹，理想均值 32.175。基础转向 3.5rad/s，转过 180° 约 0.898s；激光升到 Lv.10 累计需 273 秒有效照射经验，三联此时才开始入池。以上为配置算术，未作自然战斗强度验收。
- 本批只修复已有属性失效，不直接修改激光平衡或新增属性项。后续可优先讨论基础输出 / 换目标效率 / 三联出现时机，再考虑激光专属的光束宽度等成长选项。
- 验证：按项目要求执行 typecheck / build / 差异检查，不运行 Vitest / Playwright，不新增或改写测试 / 基线。旧全局增伤 percent 阶段或无收益断言会过期；全局增伤从无效变为有效会改变对应构筑的伤害，应在授权测试批次统一更新。


## 激光基础输出、转向与宽度属性（v137，2026-10-31）

- 用户认可上一轮诊断与建议并授权按此更改。本批范围为加强单束基本盘、降低换目标损失、加入光束宽度属性和明确攻速文案；沿用 codex/shooter-laser-draft，保留此前全部未提交工作，无提交 / 推送 / PR。
- 数值：combatBalance.LASER_DAMAGE.dpsPerAttack 1.35→1.8（+33.33%），基础单束照射 DPS 38.61→51.48，按 1s 照射 / 0.3s 回充的理想周期均值 29.70→39.60；LASER.turnRate 3.5→8rad/s，180° 约 0.898→0.393s。以上是初始 13 攻击 / 2.2 速率、无暴击 / 聚焦 / 防御下的配置算术。经验、三联等级、武器等级成长、回充与触发预算沿用原配置。
- 属性：AttrDef 增加可选 shooterWeapon 过滤；光束宽度为 shooter/laser 专属功能项，area/percent 白值 0.1，四档按现有稀有度倍率为 10/15/21/29%。rollAttrChoices 新增缺省 charged 的第四参，开面板、刷新、连续选卡三条生产路径均传当前主武器；其他职业 / 强化弹候选池保持原样。area 复用 AttributeSources→StatModel→TalentStatSources→player.area→laserWidth，实际碰撞与绘制同源，无新增 StatId。
- 显示：属性名 / 说明支持武器口径。激光 fireRate 卡显示光束输出＋提高光束每秒伤害，宽度卡说明扫中范围；提示以 textContent 添加并同步可访问名称。C 面板输出速率改为相对初始值的倍率，复用 DamageMath.laserOutputRate，计入狂热 / 战意；原始光束数值标为单束基础 DPS，新增实际宽度行。
- 文档：双端日志 v137，激光说明与数值维护入口同步。无新增依赖、无旧数据迁移、无测试或基线改写。
- 验证按项目当前交付线执行 npm run typecheck / npm run build / git diff --check，并进行只读代码评审。未运行 Vitest / Playwright；旧激光 DPS / 角速度、全局属性目录数量和仅法师拥有 area 候选等断言可能过期，留待授权测试批次处理。基础手感、宽度成长和满配三束强度仍待自然试玩。

## 激光动画素材包与独立播放器（2026-10-31）

- 用户明确要求正式透明动画素材、Phaser 图集、元数据、完整周期预览和表现适配器；战斗规则接线留待后续任务。使用独立 worktree E:\AllProjects\pixel-rogue-laser-animation / codex/laser-animation-remake；基于原目录当前未提交 v137 激光草案快照，不从缺失激光的旧 HEAD 独立臆造。原目录全部修改完整保留，无 stash、提交、推送或恢复操作。
- 新增 public/assets/vfx/laser/：9 组 / 72 帧透明 PNG、544×324 Phaser JSON Hash 图集、含固定锚点 / 帧时长 / 循环 / 可见范围 / 色板 / SHA-256 的元数据。assets/vfx/laser/ 保留内置 image_gen 原始生成表、实际完整提示词、来源（未知 model / seed 为 null）、检查图、原速 / 慢放 GIF 和可离线打开的完整交互预览。
- 新增 rendering/vfx/laser/ 纯表现播放器、当前 v137 只读采集桥、Phaser 池化视图和 Canvas 后端。按 u=elapsed/T 驱动点亮、持续流动、聚能和收束；末段姿态与释放前 45ms 交叉过渡，脉冲表现独立存活 0.24 秒、短回充可与下一轮叠加，不改变原 0.12 秒伤害对象或任何结算。逐束读取真实几何 / 焦点，圆环按目标最高焦点去重；实际正式游戏仍使用原草案绘制，接线说明见 docs/laser-vfx-assets.md。
- 演示覆盖 1.0 / 1.3 秒、普通结束 / 坍缩 / 熔断、三束独立多向、4 / 6 / 10px、不同射程、移动中释放 / 换目标 / 焦点失效、0.05 秒回充重叠、暂停 / 慢放 / 逐帧与圆环。未运行真实战斗或浏览器验收；内置浏览器拒绝 file:// 导航，未绕过策略，HTML 交互待本机打开确认。
- 本次没有修改正式伤害、索敌、经验、回充、宽度成长、旧 LaserRenderer、测试或 parity 基线，没有新增依赖。交付检查为素材 alpha / 色板 / 固定帧与哈希、离线逐帧观感、typecheck 和 build；未运行 Vitest / Playwright。后续接线需在每个固定步采集，清主束前提供逐束释放快照，明确重置和层级，并保留原余辉 / 折光步 / 紧急散射的辅助绘制。

## 激光素材第二稿：真实聚焦反馈与连续细束（2026-10-31）

- 用户要求仅局部修改素材播放器、后端、派生束身与预览，继续使用 codex/laser-animation-remake / E:\AllProjects\pixel-rogue-laser-animation；保留此前全部未提交工作，无提交、推送、stash 或战斗接线。开始时记录 70 个修改 / 新增文件的哈希，并在 output/laser-focus-refinement-baseline/ 保存本轮前快照。
- LaserVfxPlayer 明确区分周期 u 与逐束真实 focus：白芯 max(1,width×0.12)、alpha 0.60→1.00；主要青色束身从实际宽度的 48% 轻微收紧至 44%；发射口随 focus 增亮凝聚。仅 contacts.target=true 的锁定目标命中点强化热点与火花（比例 0.45→0.85、alpha 0.55→1.00），普通贯穿点保持低强度。三束独立，原聚焦圆环和完整周期保留。
- beam-flow 派生图去掉白芯 / 亮截面，保留 32×16 固定画布、锚点及 8 个兼容帧名；播放器只读取静态 frame 0，以 -floor(time×80) mod32 的全束共用相位滚动，材质 alpha 0.10→0.22，纵向基础 width/4×0.28，首尾段按统一整数约定裁切。原始生成表、提示词和其他八组条带保持原样，图集 / metadata / SHA-256 随束身更新。
- sprite 新增 cropX，Canvas / Phaser / Pillow 都采用 floor / clamp 的相同源范围及目标起点语义；Phaser 将 Image 沿旋转束轴反向补偿 cropX×scaleX，依据当前 Phaser 的 Crop / TransformerImage 实现核对，避免实际接入时错位。没有新增 RAF / 定时器 / 表现随机数。
- v137 兼容桥保留释放前目标 / contacts / focus，真实熔断事件将视觉 focus 确认为 1，几何 / 时间 / 种类仍来自真实脉冲；不改战斗侧清零。旧余波在下一轮前 80ms 平滑从权重 1 降至 0.4，替换 age=0.05 时硬切，保留原 45ms 交叉过渡和 0.24 秒表现寿命。
- 预览新增同 u / 同束宽 / 同方向的 focus=0 / 0.5 / 1 对照、4 / 6 / 10px 横向长束、斜向长束、固定 u 的聚焦升满后回落、未命中锁定目标与三束不同焦点；输出 focus-feedback-1x.gif、focus-width-comparison.png、short-recharge-inspection.png，并更新完整周期 GIF、慢放、检查图与自包含 HTML。
- 验证范围为离线素材 / 指令与裁切核对、typecheck、build 和文件哈希；未运行 Vitest / Playwright，未新增或改写测试 / parity 基线，未做真实战斗或 Phaser 浏览器渲染验收。实际伤害、索敌、照射 / 回充、碰撞宽度和成长规则不变。

## 激光素材第三稿：坍缩与熔断保持细束（2026-10-31）

- 用户确认第二稿方向，要求坍缩 / 熔断时的激光主体与普通照射一样细。沿用独立 codex/laser-animation-remake 工作区，保留全部此前修改，无提交 / 推送 / stash。
- 仅调整 LaserVfxPlayer.drawRelease 的整条光路宽度：移除原实际宽度加 2 / 5px 的彩色束身扩张，以及白芯在释放展开时继续变粗的逻辑。统一为普通照射的 44%—48% 彩色主体、max(1,width×0.12) 连续白芯和低亮实际宽度包络；强度通过青白 / 金白、局部能量头及尾迹区分。
- 保留真实焦点快照、45ms 过渡、0.24 秒余波、80ms 重叠权重、聚焦圆环和全部战斗参数。更新原速 / 慢放 GIF、逐帧检查图和自包含 HTML；正式 PNG、图集、源图与提示词不变。
- 按项目交付线执行 typecheck / build / 差异检查；未运行 Vitest / Playwright，未新增或修改测试 / 基线，未接入正式战斗。

## 激光素材包独立提交整理（2026-10-31）

- 用户认可最终细束效果并授权本地提交；提交范围仅为本任务的正式资源、源图 / 提示词、完整周期与聚焦对照预览、制作脚本、表现适配器、接入文档和本任务 migration 记录，不包含继承的 v137 战斗草案。
- 兼容桥与 Phaser 视图改用最小只读 LaserV137CoreSnapshot 结构，不再导入未提交的 data/laser.ts 或要求当前 HEAD 的 GameCore 先增加激光字段。该类型边界不改变逐束采集、焦点、释放快照或绘制行为。
- 提交前从实际暂存索引导出独立检查副本，运行 typecheck / build，避免仅在混有草案的工作区通过编译。未运行 Vitest / Playwright，未修改测试 / 基线；继承修改在工作区保留，不推送、不创建 PR、不合并。


## 激光正式动画接入与 PR 整理（v138，2026-10-31）

- 用户认可独立工作区最终动画，明确授权替换当前素材、提交推送并创建 PR。先将原目录全部已完成激光草案保存为 a8480fc（codex/shooter-laser-draft），再从最新 upstream/main 60703fb 创建 codex/shooter-laser；按功能重放为 5401c24，并引入独立素材提交 a12f9b6（本分支为 379c2e6）。原素材工作树的未提交继承草案保留，不修改该目录。
- 上游同步：保留 v132–v137 大剑、护盾、属性池和旧卡移除等改动；冲突只手工合并 AGENTS、更新日志、migration 与 UI 导入/职业门控。激光草案中的 v132–v137 是本聊天迭代编号，正式发布合并为 v138；双端日志保留上游版本完整条目。
- 游戏接线：GameScene.preload 默认加载用户确认的图集；Scene 自有桥接器/播放器，每个 core.step 后捕获真实光束与释放，绘制前再观察暂停/UI/DEV重置。新 LaserVfxPainter 在原光束位置消费动画指令，复用 PixelPainter 的图像/Graphics池、世界相机和深度，避免固定深度穿过 HUD。新增 spriteFrame 支持 atlas/裁切/非等比缩放，sprite 与 spriteRot 复用前清 crop，防止污染普通精灵。
- 替换范围：主束、发射口、聚焦圆环、命中热点和坍缩/熔断余波使用已认可播放器；旧主束、脉冲和四角框不再叠画。原余辉轨迹、冲刺残像、紧急散射和资源条继续保留，图集未就绪时可回退。未改动画素材字节、伤害/索敌/节奏/经验/吸血参数。
- 生命周期：普通结束/脉冲每固定步采集，表现余波独立存活0.24s；暂停与属性面板冻结模拟时动画同停。返回开始、死亡、重开、DEV清理由桥接器状态身份/时间/模式检测重置，Scene shutdown显式清空采集与播放状态。
- 验证：typecheck/build、diff空白/冲突检查、批准素材SHA-256与dist资源核对、只读代码评审。按当前项目标准不运行Vitest/Playwright，不新增或修改tests/parity；旧卡表/图鉴数量、laser伤害键、属性池/光路/对象数量快照的过期影响在提交与PR中说明。真实自然战斗与性能仍由后续试玩确认。

## 战士基础值、血瓶/吸血与剩余两条天赋链（v138，2026-10-31）

- 版本：v137 / PR #207 之后的新一批；继续补完战士池，PR #207 会随本批更新。
- 基础值：射手/法师 `maxhp=20`；战士按流派 `katana=25`、`greatsword=28`；大剑移速 62 → 60；战士基础吸血 4% → 1%。`statBase` 改为读 `WarriorStyle.maxhp`。
- 血瓶：移除满血拾取转生命上限的行为；满血接触不消耗、血瓶留在地上。新增 `potionHealAmount(wave)`：1 级 10，每 4 波 +4，封顶 30；`ProgressionSystem` 只在 `hp < maxhp` 时结算并显示实际回复量。`potionGrow/potionMaxHpGrow` 字段保留为 0 以兼容旧投影/测试接口，运行时不再增长。
- 属性吸血：`ATTR_DEFS` 吸血 base 0.0275，量化后白/绿/紫/金 = 2.8%/4.1%/5.8%/8.0%（最高品质 +8%）。
- 反远程链：护刃/刃返/刃轮为太刀 t0/t1/t2。`Talent.f` 写 `p.orbit`/`p.bladeReflect`（属性投影不写这两个字段，recompute 重放 f 保持幂等）；`AttackSystem` 对战士飞刃使用 30px 轨道、4.8 rad/s、60% 近战伤害、命中回 0.8% 最大生命；`ProjectileSystem` 反弹伤害增加 50% 近战伤害，刃轮判定半径 +4；`draw.ts` 同步轨道半径与 1.25× 刀身。
- 反击链：荆棘重铠不再写固定 `p.thorns`，`CombatSystem` 受近战接触时按 `p.damage × 0.75` 反伤并随近战伤害成长；血偿在 `damagePlayer` 实际掉血后叠层（最多 2、3 秒），在 `hurtEnemy` 对 `form:"melee"` 统一乘 +15%/层（挥砍、剑气、飞刃都吃）；不屈战魂在 `TalentStatSources` 声明 `nd+1`，致命时回到 20% 最大生命；旧表「不屈」已删除。铁壁与荆棘重铠双向 `excludes`。
- 其他：无目标跃击改为原地起跳（普通跃击与三段斩第三段共用）；强袭落地攻速窗口 2→4 秒；链卡视觉稀有度由 `displayTalentTier` 导出（L2 稀有、L3 史诗、无后续 L1 普通），L1 文字取消；作弊面板战士池拆为太刀/大剑/公共。太刀脚下势条/流条上下互换；居合每层距离改为 1 级 90px → 20 级 50px 线性（居合·迅 -10px）；三段斩命中带 `triHit`，伤害数字用暗金/暖白四层大字。
- 卡池：战士 21 → 27 张（太刀 16、大剑 15）；新卡 C 面板链标签由既有 `requires` 推导。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；受控 e2e（5339）：
  - 基础值：射手/法师 20 HP；太刀 25 HP/68 移速/1.6 冲刺；大剑 28 HP/60 移速/1.5 攻速/1.8 冲刺；战士吸血 1%。
  - 属性吸血：base 0.0275，白/绿/紫/金显示 2.8/4.1/5.8/8.0%；拾取范围候选仍不存在。
  - 血瓶：波 1 回复 10、波 20 回复 26；满血时血瓶不消耗、maxhp 不变。
  - 新卡门控：太刀 L1 可抽、L2/L3 未解锁不可抽；大剑反击 L1 可抽、护盾 L1 可抽、血偿/不屈未解锁不可抽；铁壁→荆棘重铠与荆棘重铠→铁壁双向不可抽。
  - 反远程：三卡后 orbit=5、bladeReflect=1；飞刃命中掉血且刃轮回血；反弹后弹幕 `reflected=true`，dmg 10→17.5（+50% × 15 近战）。
  - 反击：p.damage=100 时反伤 75（不是固定 15）；血偿 1→2 层、3 秒归零；不屈战魂致命后 HP=6/28、`ndUsed=true`；旧「不屈」不在卡表。
  - 跃击：无目标 `warriorLeap()` 返回 true，落点=玩家当前坐标；强袭卡面与配置均为 4 秒。
  - 链框：C 面板 护刃=t0(普通)、刃返=t1(稀有)、刃轮=t2(史诗)，无 L1 文字；作弊面板出现「战士 · 太刀 / 大剑 / 公共」三组。
  - 居合：`warriorIaiStep` 1 级 90、10 级 71.05、20 级 50；居合势条移到 y+16、流条移到 y+20。
  - 三段斩伤害数字：命中生成 `triDmg=true`、主色 `#fff1c4` 的暗金四层大字（截图临时受升级面板遮挡，样式仍可见）。
  - 截图：`output/v138-cpanel-katana-ranged.png`、`output/v138-cpanel-greatsword-counter.png`、`output/v138-chain-frames.png`、`output/v138-cheat-groups.png`、`output/v138-tri-damage-number.png`。
  - 测试影响：`tests/potion.test.ts` 的满血转上限、`s4c-c3a-life` / `s4c-c3c-runtime` 的 potionGrow 断言、旧 parity / balance 基线与新增卡条目、旧职业 HP/吸血/血瓶/不屈断言会过期；按项目裁定未修改测试，留待授权批次。
  - 按 2026-10-29 标准未运行 Vitest / Playwright 测试套件。

## 属性点与掉落重构（v139，2026-10-31）

- 版本：v138 / PR #207 之后；本批实装已确认的属性方案，PR #207 随本批更新。
- 属性来源：`GameCore.attributePoints` 为等级点池，Lv2 起每升 1 级 +2；`attrPicks` 保留为本次休整消费额度（波次 1/2 + 成长徽记，单波封顶 3）。升级只累加点数，不打开面板。
- 面板：`openAttrPanel` 需要 `attributePoints>0 && attrPicks>0`；`chooseAttr` 同时扣点和额度；任一项耗尽即关闭。标题显示「升级点 / 本次可分配」。`enterRest` 在精英波（4/8/12/16/20/24/28）额外 +1 次消费额度（`attrMilestoneWave` 防重入，与 `eliteQuotaForWave` 共用判定），让前期升级点有出口；跃击充能额外冷却 0.8→1.2s。
- 普通宝箱品质祝福：`attrQualityBoosts` 最多 2 层；`chooseAttr` 对非传奇选择提升一档并重算数值，消耗 1 层。
- 白档：攻速 3.5%、暴击 2.5%、爆伤 10%、全局 4%、生命 9、护甲 5、闪避 4%、吸血 2.5%、生命回复 0.2/s、移速 3.5%、射程/法阵 4.5%；攻击保持 2。
- 掉落：普通怪改为 `kind:"token"` 成长徽记，拾取 `grantAttrPicks(1)`；精英改为 `kind:"chest"` 普通宝箱，去皇冠，拾取 `attrQualityBoosts+1` 并保留 10 点回血；特殊宝箱/精英点数不再投放，`boxPicks` 旧强化面板保留给未来 Boss 强化宝箱。
- 表现：`SPR.sigil` 成长徽记程序化贴图；宝箱不再绘制皇冠；图鉴精英说明改为普通宝箱 50%。法师星陨只有可锁定目标时才推进/出手；暂停按钮改为「返回主界面」；低血红边阈值 45% 并加强边缘辉光。
- 30 波测量（无敌+高伤 harness，3 局）：均 Lv42；属性消费 82/82/82（旧版 74/75/76），升级点全部用完，剩余容量 15/9/7；等级节点与旧版一致。数据：`output/v139-30wave-measure.json`。测量只验证数量/节奏，不代表自然战斗手感。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；受控 e2e：大经验球 Lv23→属性点 44；成长徽记 +1 容量且不增加 boxPicks；普通宝箱不加容量、品质祝福 1 层；面板消费同时扣升级点/额度并消耗品质祝福。截图：`output/v139-attribute-panel.png`。
- 测试影响：属性/宝箱/图鉴/parity/balance 旧断言会过期（含 `attributePicks` 发放语义、特殊宝箱、旧白档值），按裁定未修改测试，留待授权批次。
- 按 2026-10-29 标准未运行 Vitest / Playwright 测试套件。


## 发布前再次同步上游 v139（2026-10-31）

- 用户在推送后、PR 创建前明确要求先同步最新上游。重新 fetch 后 upstream/main 已从 60703fb 前进至 5c1c808（PR #208），在 codex/shooter-laser 合并该版本；未创建或合并 PR，未强推、未 rebase。
- 保留新增升级属性点 / 成长徽记 / 品质祝福、精英波额度、法师星陨锁定规则、战士反击 / 反远程链、三段斩飘字与 UI 等所有上游变更。属性池使用最新白档（光束输出随攻速为 3.5%，全局增伤为 4%，法阵范围为 4.5%）；激光武器筛选、光束宽度 +10% 和全局增伤 flat / 投影修复保留。
- 连续属性选择同时检查升级点和分配额度，并继续传当前主武器；品质祝福沿用上游 boostAttrChoice，标签与 hint 随候选保留。伤害飘字把上游 triHit 参数与色彩完整放入原 silent 门控中，避免激光高频飘字重复显示。
- 双端更新日志保留上游 v138/v139，激光发布版本顺延 v140，条目按新的分类前缀规范整理。旧草案及首次整理的 v138 编号仅作为本聊天开发记录保留。
- 合并后重新进行 typecheck / build / 差异检查和只读评审；按项目规则不运行 Vitest / Playwright，不修改测试基线。推送与 PR 以同步后的版本为准。

## 射手导弹重制启动与完整动画素材（2026-10-31）

- 用户要求新建分支，完整重制导弹的动画素材、武器与专属天赋；确认初始重型制导爆破，蜂群齐射和能量连锁作为后续成长。第一稿造型改为更厚重、更军事化，第二稿获认可后用户要求制作完整动画。
- 从最新 origin/main 的 c3dee30（v140）建立 codex/shooter-missile-remake，独立工作树 E:/AllProjects/pixel-rogue-missile-remake；主目录保持原激光分支。依赖通过 Junction 复用，无安装、提交、推送或 PR。
- 本批交付动画素材阶段：内置 Imagegen 的两张完整源表，12 组／96 帧槽位（刚性硬件复用首帧）、透明条带、544×816 Phaser 图集、锚点／可变帧时长／来源记录与 SHA-256。物理重导弹、微型弹、离子命中、电弧及出舱／点火／巡航／消散都可独立播放。
- 新增只读 MissileVfxPlayer、Canvas／池化 Phaser 后端与独立素材 Demo；新增可重建导出脚本、离线 HTML、1×／2× 原速和慢放 GIF。未接入 GameScene、武器规则、成长、伤害、教程、UI 或实际专属卡池；docs/shooter-missile-remake.md 中的 12 级／9 升级／14 天赋仍为提案。
- 统一色板新增三档钢灰，26→29 色，原色不变；同步导出 assets/palette.gpl 与资产说明。正式图集使用已登记的 14 种 RGB、二值透明 alpha；固定组内变换，禁止逐帧裁切、缩放或居中；点火固定喷口，硬件不变形。
- 素材检查：全部 96 帧非空；四份 GIF 可逐帧解码，各 84 帧、2800ms；检查透明帧总览、飞行 2× 与六场景静态图。浏览器拒绝本地 file://，HTML 交互与 Phaser 实机播放未验收，没有绕过协议限制。
- 验证：npm run typecheck、npm run build 通过；构建仅有现有大 chunk 提示。素材脚本检查内嵌 HTML 模块语法与占位符。不运行 Vitest／Playwright、不新增测试、不修改 parity 基线。玩法强度、自然战斗遮挡和性能待后续接线及试玩。
- 用户随后认可本批完整素材并授权本地提交；后续进入武器规则、升级与专属天赋设计，素材认可不等于正式战斗或平衡验收。

## 导弹素材提交与武器规则细化（2026-10-31）

- 按用户授权完成本地提交 8104856（feat(vfx): add approved missile animation asset pack），含 51 个文件；提交后工作树干净，未推送、未创建 PR。随后继续设计，未把新规则直接写入运行时代码。
- 用户本轮确认：重型为基础，蜂群与离子可组合。设计不设三选一专精互斥，也不在开局随机隐藏另外两条链。
- docs/shooter-missile-remake.md 细化基础自动发射、有限制导、扫掠命中、单次主爆破与边缘衰减；建议 1.10 秒初始装填、3.6 倍攻击、28px 半径。统一三轮齐射计数；每第 3 轮按已持有能力合并蜂群／离子／增压，双联不倍增经验或派生数量。
- 成长提案：12 级、Lv.4—12 自动随机获得 9 条硬件，明确开放等级；经验每轮主爆炸有效命中至多 1 点，累计 374 点到满级。天赋提案 14 张（猎杀／蜂群／离子各 3 层，5 张独立机制），沿用前 30 波 8 次选择；开局初始候选建议为三条链的起点。
- 细化信标、破译、电荷与回收弹药的时长、消耗与可达性，以及双联／蜂群／电弧／余烬的来源权限、实际损失吸血预算、发射快照、波末清理、HUD／C 面板／报告／教程接线位置。离子主弹保留余烬，避免混搭负协同。
- 本轮为文档设计，具体数值、卡名和发放细则尚待用户评审与后续实现；不新增测试、不运行 Vitest／Playwright，未重复执行无生产变更的编译。素材提交沿用上一阶段 typecheck／build 通过记录，不能当作新玩法验证。

## 射手导弹正式接入（v141，2026-10-31）

- 用户认可整套规则并明确授权正式接入；继续在 codex/shooter-missile-remake 的独立工作树开发，保留已提交素材 8104856。本批生产代码尚未提交、推送或创建 PR。
- 新增 data/missile.ts、talents/missile.ts、MissileSystem／MissileCombat：1.10 秒基础装填、0.12 秒出舱／0.18 秒加速、有限制导、真实弹头扫掠、28px 基础范围爆破；所有伤害系数归 combatBalance.MISSILE_DAMAGE，公式归 DamageMath。Core 不依赖 Phaser。
- 12 级成长／9 条硬件／14 张一次性天赋正式入池；开局三起点、requires 门控与刷新沿用现有命令。每第 3 轮按持有能力合并蜂群／离子／增压；双联共用经验、暴击、首次直击、连锁、清弹与电荷预算。基础小弹可回收，回收弹与追击不递归；未离架回收弹取消不扣库存。
- 实际损失吸血按 30% 效率、全武器滚动 1 秒最多 2% 最大生命；余烬比较攻击方输出选择最高地带，浮点积分并结清尾段。HitOptions 支持可选 kind，余烬明确走 dot；其他来源默认仍为 hit。应急装甲只覆盖发射后装填前段，直接受击 −25%。
- 正式 Scene preload 加载已认可图集；MissileRenderer／MissileVfxBridge／Painter 只读真实姿态和事件，复用 PixelPainter 深度与对象池。固定可见包围盒生成纯数据弹头偏移，正式 PNG 哈希保持不变。波末清玩法瞬态、保留短爆破余波播完；暂停／属性冻结使用模拟时间，重开与返回开始清理状态。
- 新增射手导弹入口、半径属性和装填速率说明；C 面板显示真实范围／节奏／信标／弹药／每轮记账，图鉴／DEV 按武器分组，报告新增 missileMain／missileSwarm／missileArc／missileBurn。伤害记录仍兼容原 v1 数值映射；双端更新日志、README、Agent Guide 与素材说明同步到 v141。
- 验证：npm run typecheck、npm run build、git diff --check 通过；构建有原有的大 chunk 提示。真实 GameCore 木桩受控运行 30 秒（14 卡＋DEV Lv.12／9 硬件）：32 轮、最多 5 飞行物／4 地带，主弹 5279、蜂群 900、电弧分组内共振 140、余烬 307.4953；教程 XP 维持 0，暂停冻结，重开为 Lv.1 且飞行物／队列／库存清空，开局三起点正确。
- 受控运行复用实际 Core 与现有教程木桩，没有新增测试、fixtures 或 mocks，也没有执行 Vitest／Playwright。单木桩未覆盖多目标电弧、自然击杀回收、追击手感、Phaser 视觉和自然强度／性能；不把编译或受控运行当作自然验收。
- 基线影响：新增 4 个伤害键、14 张卡、导弹属性候选、射手第三武器与开局候选会影响旧严格快照／卡表与图鉴计数／入口断言；按当前裁定不修改 parity 或其他测试，留待用户授权测试批次。后续提交信息应继续注明此边界。

## 导弹提交前同步上游（2026-10-31）

- 用户明确授权使用 gh 同步上游、推送并创建 PR。已 fetch origin／upstream，最新两端 main 均为 c3dee30；该提交已是导弹分支祖先，本轮没有额外上游提交需要合并，也无冲突。其余工作树保持原样。
- 重新通过 typecheck／build／差异检查；构建保留现有大 chunk 提示。继续按当前裁定不运行 Vitest／Playwright、不修改测试基线；自然战斗和 Phaser 实机验收边界不变。
## D-126 图鉴补录分裂子体与蛛网视觉减弱（v142）

- 复现：裂胶史莱姆死亡生成 `splitling`，`CombatSystem.killEnemy` 已按裸类型键累计 `killLog`，但 `ENEMY_ENTRIES` 未登记该类型，`CodexSystem.syncEnemies` 的「未登记不写盘」过滤会静默丢弃；图鉴敌人总数、击杀数与详情都缺子体。
- 修复：`src/game/codex/codexData.ts` 登记 `e:splitling`（贴图 `splitling`，`link` 指向同键配置），击杀累计 / 解锁 / 详情自动生效；`CodexUI.enemyStatsHtml` 对 `w0=999`、`wt=0` 的条目显示「特殊生成 / —」，不再把内部占位值当成正常刷新数据。
- 蛛网：生效网纹从 `#d9e7ff` / alpha 0.30 的双环 + 8 条 4px→0.95R 辐条，改为 `#8ea6cc` / 外环 alpha 0.16、内环 0.10、辐条 0.11（0.3R→0.92R）；预警金圈、半径、持续时间与 40% 减速等玩法数值不变。
- 验证：`npm run typecheck` / `npm run build`；e2e 受控脚本（`?test=enemy-demo`）确认子体击杀写入图鉴（0→1，敌人分母 12），截图 `output/v142-web-visual.png` 显示四网叠加时角色与飘字仍清晰。按 2026-10-29 标准未运行 Vitest / Playwright；`tests/codex.test.ts` 的 `ENEMY_TOTAL` / `ETYPES` 数量旧断言在本次改动前就已过期（登记 6 vs 实际 11），本次敌人分母变为 12，留待授权测试批次统一处理。蛛网明暗属视觉手感，仍需自然试玩确认是否继续压暗或调整预警圈。


## 激光回充效率与属性右栏优化（v143，2026-10-31）

- 用户认可将激光属性强化的光束宽度替换为回充效率，并要求一并优化属性界面右侧。先 fetch 两端、确认主目录在其他修复分支且干净，无 stash；以最新 upstream/main 1666d32 新建独立工作树 E:\AllProjects\pixel-rogue-laser-recharge-stats 与 codex/laser-recharge-stats 分支。node_modules 用 Junction 复用，未安装依赖、未改其他工作树。
- 回充效率为独立可选 Player / StatId 字段，属性来源 flat 累加、经同一 resolveStats 投影；白 / 绿 / 紫 / 金 +15% / +22.5% / +31.5% / +43.5%，投影与候选共用 ATTRIBUTE_CAPS 的 +300% 上限。无来源时删除可选字段，重算不残留，其他职业不投放。
- 回充按 max(0.05, (基础回充 - 本轮击杀回收) / (1 + 效率)) 计算；基础 0.3 秒，快速回充后 0.2 秒。冷却滑行继续对进入阶段后的剩余时间减半，因此可以短于 0.05 秒，不改变旧冲刺语义。照射、聚焦、经验、触发预算与宽度硬件保持既有规则；area 不重命名或复用，旧范围来源仍生效。
- 属性右栏统一为一个滚动区域，武器概览使用标签在上、数值在下的双列布局；经验 / 等级用只读进度条，激光分别显示照射、计效率的常规回充与真实阶段余时。激光与导弹的长说明移入原生 details，升级保留折叠与完整描述；天赋组显示总数、保留分类与悬停 / 点按说明。非射手整段武器隐藏，小屏沿用纵向整体滚动。
- 审查发现并修复武器专属 CSS 被后置通用规则覆盖、游戏键盘拦截 Space / 方向键的问题，保留自定义暂停 / 属性关闭键。实际页面检查发现固定 vmin 正文在较矮 stage 会挤出标题与返回按钮，属性覆盖层改为标题 / 可收缩正文 / 按钮三行布局。所有编辑保留原 CRLF；无依赖或素材变更。
- 测试基线影响：激光 utility 候选、StatId 白名单、属性上限字段、右栏 DOM / 文案 / 武器经验展示的旧严格断言可能过期。本批按 2026-10-29 裁定不新增或修改测试 / parity 基线，不运行 Vitest / Playwright，待用户授权测试批次统一处理；后续提交信息需保留该说明。
- 验证：npm run typecheck、npm run build、git diff --check 通过，保留原有 >500 kB chunk 提示。只读审查发现的样式覆盖、键盘冒泡和小屏纵向居中溢出均已修正。
- 通过 CUA 的原生 AX / 截图界面做有限页面检查，未使用 Vitest 或 Playwright：从实际射手激光入口进入，通过现有 DEV「属性 +5」抽选普通回充效率 +15%，C 面板显示 +15.0%、常规回充 0.26 秒（此前 0.30），宽度仍为 4.0px。Space 可展开规则，右栏可滚到天赋，C 可关闭；桌面 1280×800 与默认窄窗口 455×900 的标题 / 返回按钮可见，窄窗口能滚回输出组顶部。
- 截图保存在 output/laser-stats-desktop.jpg、output/laser-stats-rules.jpg、output/laser-stats-narrow.jpg；这是使用现有 DEV 的受控属性与布局证据，不代表自然战斗强度、完整天赋组合、性能或其他职业的实机验收。
- 本地 Vite 默认扫描素材源模板时遇到既有 __PLAYER_MODULE__ 占位符；页面检查使用仅扫描 index.html 的临时本地配置，未修改正式 Vite 配置或素材。正式生产构建通过。

- 后续视觉反馈：用户要求右栏与左栏保持接近的大小。武器数值取消 1.6vmin 放大和上下堆叠，直接复用左栏 1.35vmin 字号、0.45vmin 行内边距、横向键值布局及网格间距；保留进度、折叠、整体滚动和长值自身换行。此项仅改展示样式，回充规则与数值不变。

## 导弹属性面板紧凑整理（v143，2026-10-31）

- 用户要求导弹属性页面一并优化，继续在本任务独立工作树开发。保留前轮激光与紧凑布局修改；本轮仅改 UI / 标记与说明文档，不改伤害或武器系统。
- 原先的「本轮装填 / 剩余」「射程 / 半径」「信标 / 破译」组合长行拆开。主弹基准伤害不再暴露 D 变量名，常规单枚倍率与单轮数量分开；整数有效齐射经验不再带 .0。常规装填与实际剩余区分，本轮发射快照间隔留在折叠规则内。
- 信标、破译、回收弹药、过载电荷和装甲按已获得天赋显示独立机制区；失效 / 死亡信标和过期电荷不算活动状态。无机制时整区隐藏，切换武器时清理旧机制内容。保留全部已有规则与库存信息，新增最高单目标电荷 / 阈值，避免误把全场电荷合计当触发进度。
- UI 第 3 轮强化提示由已获得蜂群 / 离子 / 增压能力决定，未获得时仅显示轮次数；规则列出实际组合。已学天赋、升级折叠和左右等大布局沿用前轮，不新增测试 / parity 基线，不运行 Vitest / Playwright；严格 DOM / 文案断言的差异留待授权测试批次。
- 页面检查同时移除导弹不消费的穿透属性展示，微型弹击退仅在获得蜂巢弹舱后显示；装填标签缩短，避免左栏长标题挤压数值。
- 验证：typecheck / build / git diff --check 通过，保留既有大 chunk 提示；只读代码复核未发现阻断问题。实际生产预览通过 CUA 检查导弹开局、整数经验、无天赋时机制区隐藏、获得猎杀信标后只显示对应状态、Space 展开规则，以及左栏无穿透 / 未获得的小弹击退行；页面错误日志为空。桌面截图 output/missile-stats-compact.jpg。未执行 Vitest / Playwright，未实机验证所有天赋组合或自然战斗强度。

## 激光回充与武器面板提交前同步（2026-10-31）

- 用户确认页面并授权提交、推送与创建 PR。最新 upstream/main 为 3f7f691，包含已合并的 PR #211 图鉴与蛛网修复 v142；本批版本顺延 v143，保留两边更新日志与迁移记录，通过普通 merge 同步，不改写已有提交。
- 本批继续遵守不新增 / 修改测试、不运行 Vitest / Playwright 的裁定；属性候选、StatId 和界面旧严格断言的影响已记录，后续授权测试批次再处理。PR 不包含合并授权。
- 同步冲突仅涉及双端更新日志和迁移记录，均保留 v143 与上游 v142；图鉴数据、蛛网绘制及 CodexUI 与最新 upstream/main 完全一致。同步后重新通过 typecheck / build / git diff --check，保留既有大 chunk 提示。最终 PR 对上游差异仅为本任务 15 个文件。

## 导弹资源条与冲刺格重叠修复（v144，2026-10-31）

- 复现：用户截图中，射手冲刺格位于 `round(player.y)+12..13`，导弹装填条却从 `round(player.y+13)` 开始，遮住冲刺格的下一行。
- 修复：`MissileRenderer.drawMissileResources` 改为以 `round(player.y)+16` 为导弹组起点，整体下移 3 个游戏像素；与冲刺格之间保留第 14、15 两行空隙，三轮刻度／经验／弹药沿用组内相对间距。位置计算与冲刺共用先取整后加偏移的方式。
- 基线：PR #210 已合并，从最新上游 3f7f691（v142）创建独立分支 codex/fix-missile-hud-spacing；改动限于资源提示位置与双端更新日志，保留已有图鉴／蛛网修复。
- 验证按当前交付线运行 typecheck／build 并检查差异；未新增或修改测试，未运行 Vitest／Playwright。本轮未做新的实机截图验收。
- 提交前上游合入 PR #212（22ed713，v143 激光回充／武器面板），本修复顺延为 v144，并同步保留该批更新；冲突仅在双端日志与迁移记录，均保留两边内容。

## 导弹余烬小数飘字修复（v145，2026-10-31）

- 原因：余烬每 0.2 秒经 `kind:dot / continuous:true` 保留浮点结算，CombatSystem 把该值直接传入 `addText`，后者 String 转换后展示出长小数。
- 修复：仅对 `missileBurn` 的可见主伤害标签四舍五入，正伤害沿用激光飘字至少显示 1 的约定，零伤害仍显示 0；文本宽度也使用可见标签。原始 dmg、敌人 HP、DamageResult 与伤害统计保持浮点，不更改 DoT 系数、结算频率或伤害管线。
- 基线：PR #213 已合并，从最新 upstream/main c8a9592（v144）创建 codex/fix-missile-burn-damage-text；保留导弹 HUD 间距、激光回充和面板更新。
- 验证按 typecheck／build／差异检查交付；不新增或修改测试、不运行 Vitest／Playwright，未做新的实机画面验收。
## D-127 精英冰霜新星预警强化（v146）

- 复现：精英岩石巨兽的「冰霜新星」只有 0.55 秒细青色双圈（alpha 0.45±0.2、1px 线），在混战与同类蓝色特效中辨识度低；外圈绘制 90px、实际命中判定 95px，站在圈边会误判为安全。
- 修复：`data/enemies.ts` 新增 `ELITE_NOVA`（triggerRange 140 / windup 0.55 / radius 95 / cooldown 4.5 / damageMul 1.2），`EnemySystem` 与绘制共用同一常量；`draw.ts` 改为低饱和蓝灰双环（外圈 94/95px 双层、内圈随蓄力扩张），最后 0.18 秒轻微提亮，不填充、不使用白色高亮，避免过度抢眼。
- 数值不变：触发范围、0.55 秒蓄力、95px 命中半径、1.2 倍伤害与 4.5 秒冷却全部保持；本批只修正预警绘制半径并增强可读性。
- 验证：typecheck/build；e2e 受控截图为精英指定 nova 词缀与蓄力态。按 2026-10-29 标准未运行 Vitest / Playwright，没有测试断言依赖预警绘制半径；0.55 秒蓄力是否足够反应仍需自然试玩确认。

## 死亡总结与恢复倒数（v147，2026-10-31）

- 用户确认方案后实现：死亡后展示死因、最后一击/溢出、最近受击、本局数据、伤害构成、本局天赋与链进度；结算界面增加返回主界面。用户复看后去掉 DPS 与「保命资源」，死亡总结只保留击杀、总伤害、承受伤害、精英/首领击杀与属性选择。
- 数据层：`GameCore` 新增本次局统计（承伤总量/分类、最近 5 次受击、最高一击、精英/Boss 击杀）；`gameOver` 生成只读 `runSummary` 快照，不改战绩 v1 字段。保命资源计数随展示项一并从快照与记录点移除，避免留下无消费者的状态。
- 死因：`damagePlayer` 只记录实际掉血；`contact/projectile/explosion/dot/unknown` 由调用点标注，角兽/火囊虫等用敌人名与精英标记展示；伤害类型改用 `DAMAGE_TYPES` 的中文展示名（物理/火焰/冰霜/雷电/真实），「当时 HP」改为「当时生命」，BOSS 写作首领。
- 伤害来源：新增 `iai/qi/fissure/tri` 分项；近战命中、居合、剑气/裂地、三段斩分别记账，死亡总结和本波伤害报告可区分。源→天赋采用静态说明映射，不把增幅卡的伤害强行拆分到单卡。
- UI：`#ov-over` 改为可滚动总结面板；死亡时收起 `bp-level/bp-attr/bp-rest/bottom-bar`；召唤师/法师/射手/太刀/大剑职业与流派标题由当前局生成。
- 恢复倒数：暂停点「继续战斗」只隐藏暂停层并显示游戏画面中央的 3-2-1，core 仍是 `pause`，模拟与输入保持冻结；倒数结束才调用 `togglePause` 恢复。倒数中按暂停/Esc 图标或暂停键会取消倒数并回到暂停，切后台也取消；`#resume-countdown` 的 ID 样式会压过 `.hidden`，已补显式覆盖。
- 提交前同步：创建 PR 前最新 origin/main 已到 v146（精英冰霜新星预警），本批通过普通 merge 同步，死亡总结版本由原 v142 顺延为 v147；冲突仅涉及双端更新日志与迁移记录，main 的 v142–v146 条目全部保留。
- 验证：`npm run typecheck` ✓、`npm run build` ✓；受控 e2e 构造暂停→点击继续→倒数期间 `state=pause` 且显示 3→3 秒后 `state=play`，再构造精英角兽接触 + 剑气命中 + 火爆炸致死，确认死因为 explosion、类型显示「火焰」、总结中无 DPS/BOSS/保命资源/physical/fire/HP，截图 `output/v147-resume-countdown.png` 与 `output/v147-death-summary.png`。
- 未运行 Vitest / Playwright 测试套件；新增 DamageSource 键会使旧 `dmgBy` 严格快照与部分报告断言过期，留待授权测试批次处理。

## 导弹离子路线视觉层次强化（v148，2026-10-31）

- 用户试玩反馈：只能感到离子爆炸换色和音效差异，电弧、加层与共振不易辨认。从最新 upstream/main de73978（v146）创建 codex/ion-missile-vfx-readability，保留此前资源条／余烬飘字和新星预警修复。
- 原因：电弧事件只保留 0.15 秒，材质纵向缩为 0.65 且线性淡出；电荷只画两颗小点，共振沿用离子主爆炸贴图，没有独立表现种类。
- 新增纯表现 IonVfx：带电弹体的紧凑电流轮廓、离子命中的放射电痕／分段扩散环、电弧深青外沿／白芯／移动亮点／目标火花、电荷三段环与实际刷新脉冲；共振采用独立三向收束闪电和双环，中心留空，减少灰烟与暖色碎火叠加。
- data/missileVfx.ts 管理表现时间：电弧 0.34 秒、接力亮层延后 0.025 秒显现、离子命中电痕 0.30 秒、共振 0.46 秒、电荷提亮 0.16 秒。命中火花立即出现，伤害仍在原时刻生效。Core 只新增共振／接力的表现标记并延长可见事件寿命，没有改变伤害、范围、索敌、目标数、叠层、经验或冷却。
- 只读 Bridge 提供实际敌人位置／层数／刷新年龄；原两颗电荷小点移为共用采样器中的三段环。Canvas／PixelPainter／可选 Phaser 后端共用指令；无额外 RAF、计时器、表现 RNG、全屏闪白或镜头震动，暂停继续读取冻结的模拟时间。
- 预览更新六场景编排，离子首跳／接力使用不同目标且保持合理局部距离；新增三份离子原速／慢放 GIF（各 84 帧、2.8 秒）和整数 4× 细节图。预存电荷是素材示意，不能作为自然叠层或战斗证据；已检查原尺寸场景总览与放大细节，GIF 可逐帧解码。
- 原始源图、正式 PNG／条带／图集保持不变，21 项已认可素材哈希全部匹配。正式试玩服务的 IonVfx 模块和离线预览入口均返回 200，v148 已热更新；未做新的 Phaser 实机截图验收，实战高密度可读性与性能仍待试玩反馈。
- 验证按 typecheck／build／差异检查；双端更新日志与素材维护说明同步。未新增或修改测试、fixtures 或 mocks，未运行 Vitest／Playwright。
- 用户认可本轮离子表现并授权提交／推送／创建 PR。提交前 upstream/main 已到 b83443d，包含 v147 死亡总结与暂停恢复倒数；本批顺延为 v148，通过普通 merge 同步，保留上游改动后重新编译检查。
## D-128 怪物基线审计与图鉴/文档修正（v149）

- 审计范围：v147 的 12 条敌人图鉴、`EnemySystem` / `WaveSystem` / `CombatSystem` / `EnemyStatSources`、绘制与图鉴 UI；本批不改任何战斗数值。
- 修复：`CodexUI` 精英生命倍率 ×3.5 → ×5（与 `EnemyStatSources` 一致）；`codexData` 精英描述「特殊宝箱」→「普通宝箱（品质祝福）50%」；`assets/plan.json` 与 `docs/art-assets.md` 的 `elite_brute` / `elite_shooter` → `brute_elite` / `shooter_elite`，与 `draw.ts` 的 `` `${spr}_elite` `` 约定一致。manifest 当前为空，属出图前的潜伏问题。
- 文档：重写 `docs/monster-numerics.md` 到当前实现（10 种普通/特殊 + 子体 + 精英、主题权重、精英规则、掉落、行为、修改入口、已知缺口）；README / AGENTS 同步敌人数量、解锁波次与精英规则。
- 验证：`npm run typecheck` / `npm run build`。按 2026-10-29 标准未运行 Vitest / Playwright；`tests/codex.test.ts` 的 `ENEMY_TOTAL=6` 旧断言仍过期（当前 12），留待授权测试批次。
- 审计中记录的 P2/P3（批次可将同屏上限顶到 161、`ETYPES.wt` 无消费点、掘地虫 surface 索敌、自爆计击杀、分离包含死敌、每射手 alive 过滤）本批未修，留待后续批次。

## 激光提示精简与折光步延长（v150，2026-10-31）

- 用户要求删除角色脚下锁相进度、保留敌人提示，并让冲刺激光残影更快消失。PR #212 已合并；fetch 后以最新 upstream/main de73978（v146）在现有独立工作树创建 codex/laser-vfx-comfort，保留上游导弹资源条、余烬飘字与新星预警修复。
- 仅改 LaserRenderer 的表现：移除单束与三联脚下焦点条；照射 / 回充与经验条保持原位置，正式 PNG 聚焦圆环和回退敌人标记不改。
- 折光人物、旧束与旧发射口共用 0.12 秒二次衰减，峰值透明度降低，可见时长结束后直接跳过绘制；正式 PNG 路径和素材缺失回退都复用同一残像绘制入口。afterglow 分支的寿命 / 样式不变，主束与脉冲动画不改。
- 模拟只读，无额外计时器 / RNG；LaserSystem、LASER.echoLife=0.3、35% DPS、命中与共享预算不变，避免视觉舒适度调整造成削弱。暂停仍由模拟余时冻结。
- 双端更新日志与激光说明同步 v147。遵守当前交付标准，不新增或修改测试、不运行 Vitest / Playwright；若有依赖旧 HUD 像素 / 快照的断言，留待授权测试批次更新。
- 验证：typecheck / build / git diff --check 通过；仅保留既有大 chunk 提示。只读审查确认正式 PNG 与回退均复用新残像淡出、敌人标记未改、透明度不泄漏、余时依赖模拟因而暂停冻结。
- 导出并检查生产 LaserRenderer 的离线前后图与 52 帧原速 GIF；本轮比较临时复用现有预览脚本并让两侧使用完全相同的当前多向姿态，避免脚本历史 legacy 选项引入无关几何差异，正式脚本未改。对比输出 output/laser-vfx-comparison.png、output/laser-vfx-preview.gif，原 renderer 参考为 output/laser-v147-before.ts。该预览使用程序化主束回退，能检查共用的残像与资源条，不代表正式 PNG 主束或自然战斗实机验收。

- 后续用户反馈折光步看不清：0.12 秒可见时间短于 PlayerSystem 的 0.16 秒冲刺，且低 alpha 叠加二次衰减使残影在冲刺结束前几乎不可见。调整为总计 0.22 秒，前 0.04 秒保持再线性淡出；人物改为低亮青色以区别地面与本体，旧束仍保持较低峰值且不添加白芯。触发条件仍为「获得折光步 + 照射中成功冲刺」，回充或无照射时不生成残像；0.3 秒判定与伤害保持不变。
- 可见性修正后重新通过 typecheck / build / 差异检查和只读代码复核。通过 CUA 实际从射手激光入口获得折光步，再用已有 DEV 无敌 / 第 7 波入口确认照射中冲刺会留下固定旧方向的暗青残像；截图 output/laser-echo-runtime.jpg。未新增控制桥或测试，页面错误日志为空。此为受控实机触发 / 显示证据，不代表完整自然战斗强度或所有升级组合验收。此前离线对比已重新导出为 0.12 秒过淡版与 0.22 秒修正版的同姿态对比，前者参考文件 output/laser-v147-faint.ts。

- 用户继续要求残影停留更久：可见寿命延长为 LASER.echoLife 的完整 0.3 秒，清晰保持段从 0.04 延至 0.1 秒，再用 0.2 秒线性淡出；仍保持低亮峰值、不加白芯。冲刺 0.16 秒结束时淡出权重约 70%，便于辨认原地残影；触发与伤害不改。当前更新日志和说明同步最终参数，先前 0.12 / 0.22 秒记录保留为迭代历史。

- 用户最终明确折光步「持续一秒，伤害也是一样」：LASER.echoLife 从 0.3 改为 1，LaserSystem 原有创建 / 余时积分 / 到期清理直接消费该值，LaserRenderer 同样读取该配置，显示与实际伤害统一为 1 秒；DPS 系数仍为主束 35%，视觉低亮度保持 0.1 秒后用 0.9 秒淡出，伤害不随视觉透明度衰减。天赋卡 / 预览文案与既有离线预览读取同一寿命，避免留下 0.3 秒硬编码。
- 此为用户授权的持续时间加强，非仅视觉余影。暴击 / 吸血 / 命中特效 / 经验权限、重叠残像取最强、触发条件和波末清理沿用原规则；旧 0.12 / 0.22 / 0.3 秒记录为迭代历史。按项目裁定不修改测试 / parity 基线，若存在旧持续时间断言，留待授权测试批次；后续提交说明应注明持续时间变更。
- 一秒版本重新通过 typecheck / build / git diff --check，既有离线绘制预览已同步配置并导出。未重新执行自然战斗或一秒伤害实机验收，也未运行 Vitest / Playwright；此前 0.22 秒受控截图只证明原触发链路，不能当作本次一秒持续时间的实机证据。

## 折光步提交前同步（2026-10-31）

- 用户明确授权提交并创建 PR。fetch 后最新 upstream/main 为 2fe7bb8（已合并 PR #218，v149）；本批从开发标签 v147 顺延为 v150，通过普通 merge 同步上游，保留 v147–v149 的规则 / 表现 / 图鉴审计改动及文档。origin 首次 SSH fetch 被重置，正常重试成功，未改 Git 配置。
- 最终范围为移除脚下锁相条、折光步显示与伤害共用 1 秒寿命、35% DPS 与低亮淡出；不是仅视觉延长。已记录旧持续时间 / HUD 断言可能过期，按裁定不新增或修改测试 / parity 基线、不运行 Vitest / Playwright。创建 PR 不包含合并授权。
- 提交前同步完成：冲突仅涉及双端更新日志与迁移记录，已完整保留上游 v147–v149；相对上游仅本任务 9 文件。同步后重新通过 typecheck / build / git diff --check，并经只读复核确认 1 秒寿命、35% DPS、0.1 秒保持 + 0.9 秒淡出及上游内容完整。保留既有大 chunk 提示；未新增最终一秒版本的实机伤害验收，未执行 Vitest / Playwright。

## 人物美术升级：太刀造型候选（2026-10-31）

- 用户认可人物升级方向并要求新建分支开展工作。从最新 upstream/main 5e34277（PR #219 已合并，v150）创建 codex/character-art-upgrade，使用独立工作树 E:\AllProjects\pixel-rogue-character-art，保留原目录与原分支；node_modules 通过 Junction 复用，不安装依赖。
- 使用内置 imagegen 分别生成 A 蓝围巾轻装、B 短甲剑士、C 布衣浪人三张透明概念参考，保存于 assets/characters/katana/concepts。完整提示词、PNG 尺寸、alpha 统计与 SHA-256 已留档；工具没有提供模型版本 / seed，不宣称可逐像素复现。
- 三张原图都含半透明像素且非正式 16×20 网格，仅供服装、比例与剪影选择。没有缩小后冒充正式像素帧，没有改 public/assets/sprites/manifest.json、运行时渲染、战斗规则、已有特效或更新日志版本。
- 新增 docs/character-art-upgrade.md，记录造型差异、正式种子帧要求、动画 / 职业推广顺序与脚底锚点 / 判定分离约束；docs/art-assets.md 增加人物专项入口。后续从选定造型完成正式小尺寸种子帧，再开展整条动画制作和游戏接入。
- 已目视检查三张完整造型，并通过现有 PNG 解码器检查透明背景与非空内容；npm run typecheck、npm run build 与 git diff --check 通过，仅保留既有的大 chunk 提示。未新增或修改测试、未运行 Vitest / Playwright、未做实机人物动画验收，尚未提交 / 推送 / 创建 PR。

## 人物美术升级：C 布衣浪人接入（v151，2026-10-31）

- 用户明确选择 C。继续在 codex/character-art-upgrade 独立工作树制作太刀样板，保留 A/B/C 概念与前轮记录，不修改其他会话目录。
- 内置 imagegen 从 C 重制小尺寸参考，并修正缩小后丢失的眼睛；左右朝向分别整表生成待机 / 跑动 / 出刀 / 冲刺，每种 4 帧，共 32 帧。源图、完整提示词、编辑画布与 SHA-256 均保留。正式种子帧取处理后同表的 right-idle-0，不把不同画法的参考帧强行插入待机循环。
- scripts/build-katana-character-assets.mjs 按透明间隔分帧，采用同一尺度的预乘 alpha 面积采样、现有色板 Lab 最近色、二值 alpha 与棕靴脚底锚点平移，拒绝空帧和裁断。源表并非严格等分网格，最初等分会混入相邻行；32 / 40 透明帧不足以保留前伸刀尖，因此最终使用 64×64 透明帧，可见主体约 24px 高，未放大模拟坐标或碰撞。
- 正式图 public/assets/characters/katana-ronin-64x64.png 为 256×512，统一锚点 (32,59) 对应逻辑 (x,y+5)。新 KatanaCharacter 由 Scene 按固定步只读实际位移 / 模拟时间 / 冲刺余时 / 本体附近的真实 Slash 事件取帧，本体和斩浪残影共用姿态；无新增 RAF / 计时器 / RNG / Core 字段。
- 太刀实际命中为即时结算，出刀帧顺序采用 [2,2,3,0]，从切斩开始，避免伤害后才抬手；暂停 / 属性页冻结帧与朝向，换局重置。只作用于太刀，其他职业与图片加载失败时沿用旧人物；未改生命、碰撞、伤害、索敌、冷却、位移、刀光素材或天赋规则。
- 已导出透明接触表、48 帧离线 GIF 与 PNG（scripts/export-katana-character-preview.py），GIF 仅是正式素材 / 时序展示。AGENTS / 美术规格 / 专项说明 / 双端更新日志同步，暂记 v151。
- 聚焦 CUA 画面检查：从开始游戏 → 战士 → 太刀正常进入教程，新角色纹理为 256×512，32 帧加 Phaser base 帧共 33；实际渲染 scaleX/scaleY 均为 1。左移与 Space 冲刺完成原有教程目标。暂停前后模拟时间同为 84.61666666666315、人物帧同为 17；页面 error / warn 日志为空。截图 output/katana-character-runtime.png 与记录 output/katana-character-runtime-check.json 留档。这是受控开发模式显示证据，不代表自然战斗、伤害或所有天赋组合验收；斩浪残影接线已静态复核，未单独实机触发。
- DEV 启动的旧激光 preview-template 占位符会触发依赖预扫描警告，Vite 随后正常优化 Phaser 并运行游戏，未改旧模板。临时 5186 服务和浏览器已关闭，端口已释放。
- npm run typecheck、npm run build 与 git diff --check 均通过，保留既有的大 chunk 提示。正式 PNG 尺寸 256×512、32 帧、半透明像素 0，SHA-256 与生成记录一致。不新增或修改测试，不运行 Vitest / Playwright；依赖旧玩家像素 / 截图的断言留待授权测试批次核查，未补写基线。尚未提交 / 推送 / 创建 PR。

- 用户随后要求启动构建预览试玩，主页 / 构建脚本 / 新人物 PNG 均返回 200，脚本包含 v151。用户反馈「可以」并授权关闭服务、推送和创建 PR；已关闭该 5186 服务并确认无监听。用户最后取消文档分支合并要求，因此本批仅提交人物升级及其素材 / 文档，不合入 docs/boss-three-headed-beast 或 feat/monster-design，也不处理原目录未提交的 Boss 实现。提交前 fetch 确认 upstream/main 仍为 5e34277（v150），无需同步其他提交。

## 吸血、血瓶与等级自动成长（v152–v153，2026-10-31）

- 吸血：`CombatSystem.hurtEnemy` 原先使用扣血前的结算伤害 `dmg` 吸血，目标只剩 10 HP 时打出 1,000 伤害会按 1,000 回血。现改为 `dealtHpLoss = max(0, min(hpBefore, dmg))`，吸血与返回的 `effectiveHpLoss` 都按实际损失生命；溢出伤害仍显示和计入伤害统计，但不再转化治疗。激光与导弹原本已按实际损失结算。
- 血瓶：满血时不再自动吸附，但踩上去仍会拾取并消耗、回复 0 且不显示飘字；不满血拾取与回血不变。受控 e2e 确认真实 GameCore：玩家 14/28、10% 吸血，对 10 HP 敌人打出 1,000，`settledDamage=1000`、`effectiveHpLoss=10`、实际回复 1；满血踩瓶后 potions=0、HP 28/28、无飘字；满血血瓶在 10px 内 12 帧不被吸走；半血踩瓶回复 +5。
- 等级成长：新增 `data/levelGrowth.ts`，每升 1 级自动成长：生命 +0.5（当前生命同步 +0.5）；射手攻击 +0.3、暴击 +0.2%；法师元素伤害 +0.3、施法速度 +0.2%；战士护甲 +0.3、吸血 +0.15%。成长按 `player.lvl - 1` 转为 `StatModifier`，与天赋、属性在同一次 `applyTalentStatProjection` 解析，recompute/学习天赋不会抹掉；升级飘字与 C 面板显示每级/累计成长。
- 星陨：`mageMeteorInterval` 除以 `castRate`，施法速度 +50% 时间隔 2→1.333 秒；`mageMeteorFall` 保持 0.8 秒，速咏/连咏仍乘算。射手的旧星陨不变。
- 标定与验证：用户要求「25 波强度约等于改动前 30 波」。旧 30 波为 Lv42/82 次选择，25 波约 Lv40/76 次，差 6 次选择。初版满值成长经受控基准明显超标（射手清波 -44.7%、DPS +79.7%；战士物理有效生命约 3 倍），最终下调到上述值。`npm run typecheck`/`npm run build` 和快速 e2e（三职业升级成长、当前生命同步、C 面板、星陨间隔/预警）通过；按交付时间要求未再跑完整 25 波长测，未运行 Vitest / Playwright。

## 元素法师重做 v2 · 批次 1–3（v158，2026-11-01）

- 分支 `feat/elemental-mage`，从 main `7305711`（v153）创建；设计文档 `docs/elemental-mage-rework.md` 为未跟踪文件，随分支保留，未提交。用户确认：等级载体为**法杖武器等级 1–12**；保留法师旧卡三选一；批次 1 **不做稀有池**（回响法阵/咏唱调律/元素棱镜整体顺延）。
- 数据层：新增 `data/elementalMage.ts`（元素 60/100/80%、灼烧/凝冰/冻结/麻痹/雷印/脆化/霜牢、六反应、A/B 套装、法杖经验表、普通池、元素选择伪卡）；`data/mageBalance.ts` 精简为施法节奏/站定/护咒壁/保留旧卡系数，删除星陨、残域、共振、旧三法印与充能增伤字段。
- 成长：新增 `core/MageProgressionSystem.ts`。每次本体法阵实际命中 ≥1 敌 +1 法杖经验；Lv2 自动随机普通池 1 项；Lv3/6 设待选元素，战斗继续但法杖经验暂停，休整面板优先于普通三选一；Lv3 领悟 A+B 反应并确定套装，Lv6 随机 B+C / C+A 之一。开局 `resetGame(mage)` 设 `mageElementPickPending="first"`，先选元素再选普通天赋。法师教程临时给火元素，避免教学木桩阶段无法施法。
- 战斗：`core/ElementSystem.ts` 重写为「命中前快照 → 每怪每发最多一条已领悟反应 → 本发元素状态 → 闪电链」；反应派生/链/DoT 不递归。`ElementMath` 改为新状态纯读层并新增 `extendFrostLock`；`CombatSystem` 移除旧冻结/凝冰/超导易伤，新增霜牢受击延长与击退锚定；`EnemySystem` 冻结/霜牢停 AI、凝冰减速、麻痹移速与行动冷却 +30%、分离不推动霜牢；`MeleeSystem.applyKnockback` 锚定霜牢。
- 施法：`core/MageSystem.ts` 删除星陨路线、残域、充能增伤、回响/过载/三连聚爆；轮盘每 3 次成功施法切换；满充能护盾仅服务改名后的「护咒壁」。旧卡池移除炽焰印记/霜寒之力/闪电连锁/元素共振/双修/三修/星陨/多重陨星/元素残域/三连聚爆/元素蓄能/过载/回响；保留速咏/连咏/广域符印/护咒壁/相位/镜像。法师池耗尽时剩余天赋次数转属性点（每次 +2）作为临时兜底。
- UI/表现：`GameUI` 元素选择面板标题/提示、C 面板当前元素/套装/法杖等级/普通池强化；`draw.ts` 脚下 3 格元素轮盘（颜色=当前元素、实心=本阶段施法数）、护咒壁充能格、雷印/脆化/霜牢提示；反应飘字只显示两字名称并放大字号；删除陨星/残域绘制。`DevPanel` 跳波时为法师补火元素并清待选，避免 `startNextWave` 被拦。
- 占位数值：元素基准 = 玩家伤害 ×0.9（站定 ×1.5）；灼烧 3 层×3 秒/0.5 秒 tick/每层 20%；凝冰 3 层/5% 减速/1 层 3 秒、2 层 6 秒/冻结 1.5 秒；麻痹 3 秒 +30% 攻速间隔/−10% 移速；雷印 4 秒；脆化 +15%/4 秒；霜牢 2 秒、受击 +0.4 秒、至多 4.5 秒、0.2 秒 ICD；急淬 80%/层、融化 75%/层、超载 100%/层、裂焰 120%主 + 3×60%、超导无直伤且链 4 目标、霜缚无直伤；法杖经验 6/12/20/28/38/50/64/80/98/118/140。反应伤害暂按当前触发元素类型结算，「同时享受两种元素加成」留批次 2。
- 受控验证（真实 GameCore，`npm run dev -- --mode e2e`）：开局元素选择 → 普通天赋；Lv2 普通池；Lv3 第二元素 + 套装 A + 急淬；Lv6 第三元素 + 随机超导；轮盘每 3 次成功施法切换；六反应分别验证（急淬反应 27/脆化+冻结、裂焰 15/雷印消耗、超导链 12/冻结清空、超载 42/灼烧清空、融化 28/冻结清空、霜缚 0/霜牢+雷印清空）；移除超载领悟后同样状态不触发；冻结 0.2 秒结束后凝冰清空；霜牢首次受击 +0.4 秒、0.2 秒内第二次不延长、0.25 秒后再次 +0.4 秒、位置与击退保持 0；法师教程可施法命中；法师天赋池耗尽 → 属性点 +2。
- 测试影响：`tests/codex.test.ts` 的 75 条图鉴计数（当前图鉴保留 14 张退役法师卡，分母已变化）、parity 的法师卡数量/字段与旧元素倍率断言会过期；按 2026-10-29 交付标准未运行 Vitest / Playwright、未新增或修改测试/基线，留待授权测试批次统一处理。
- 试玩反馈（2026-11-01）：法杖升级过快（第 2 波新元素、第 5 波三元素）；六反应不明显；战斗内「元素→元素」无用且两字名称太小；基础施法太快；纯法阵直伤过高、前期体会不到元素效果；索敌不打最近敌人。
- 第一轮调整：`STAFF_LEVELS` Lv1–6 的 xpToNext 改为 12/24/32/40/48/56（Lv12 总经验 612），施法周期 0.55 → 0.75 秒（前摇 0.45 + 间隔 0.30），新增 `MAGE_BALANCE.directDamageMul=0.65` 只压低法阵直伤（状态 DoT/闪电链/反应仍用 0.9 基准），`MageSystem.findNearest` 改为射程内最近可见敌人（排除钻地），反应飘字改为只显示两字名称、12px + 深色描边、寿命 0.9 秒；卡面/图鉴/升级提示仍保留方向。 另修复 Phaser Text 纹理高度等于 font-size 时中文下半截被裁切：`PixelPainter` 增加按需底部 padding，反应名使用 4px。受控验证：施法周期 0.75；近处单敌与远处双敌同场时 castX/Y 落在近敌、远处双敌未掉血；反应飘字仅「急淬」且 `reactionName` 样式生效；急淬仍触发。
- 未验证/风险：25 波 A/B 套装群怪/精英强度未测量；反应文字与元素轮盘 HUD 只做受控截图检查，未自然长局试玩；法师旧卡池只剩 6 张，后期兜底转属性点的手感待确认。
- 命名口径（用户 2026-11-01 确认）：近似名本次不处理，只要不完全同名即可；新反应「超载」与射手「过载」/「超载装填」保留。

### 元素法师批次 2（同日）

- 数据：`elementalMage.ts` 新增稀有池（回响法阵/咏唱调律/元素棱镜）、史诗池（缺失反应/棱镜·史诗/反应精通）、棱镜 50%/1 发与 80%/2 发、回响 37.5%/0.3 秒、调律 +4% 施法速度/+1 秒状态、反应精通 +15%。`MageUpgradeId` 统一普通/稀有/史诗。
- 成长：Lv4–5 稀有抽取——无棱镜时先给棱镜，否则在回响/调律中随机；Lv7–8 史诗随机未拥有项，Lv9 优先补缺失反应并补齐剩余项。C 面板列出全部强化名。
- 棱镜：`GameCore.magePrism` 保存位置/剩余时间/记录元素/储量/预算；第 3 次成功施法生成，下一次本体法阵折射。A 套装在棱镜 140px 内找两个相隔 ≥50px 的目标点平分预算；B 套装集中在主落点。折射使用当前法阵元素与当前基准，与本体共享 `Set<Enemy>` 反应预算，不触发闪电链、不吸血、不给武器经验。记录元素仅保留给终极震爆。
- 回响/调律/精通：`mageEchoes` 延迟 0.3 秒在落点结算 37.5% 直伤，不施加状态/不触发反应/不给经验；`mageCastSpeedMul` 让前摇与间隔同比 −4%，`mageStatusDurationBonus` 与元素凝聚叠加 +1 秒；反应伤害再乘 1.15。反应精通 ICD 条款因无基础 ICD 未接入。
- 表现：`draw.ts` 新增地面棱镜（元素色水晶/剩余时间弧/储量点）与回响淡环；无新增 RAF/计时器/RNG 循环。
- 受控验证：Lv4 得棱镜、Lv5 得调律；Lv7 得棱镜·史诗、Lv8 补缺失反应（裂焰）、Lv9 得反应精通；棱镜 2 发后碎裂；A 套装两目标点均掉血、B 套装按主落点折射；本体+棱镜只触发一次急淬（41）；回响延迟出伤；调律后灼烧 5 秒（3+元素凝聚+调律）；反应精通急淬 41→47。
- 测试影响与交付线同批次 1：不运行 Vitest/Playwright、不改基线；未自然长局测量 25 波 A/B 强度。

### 元素法师批次 3（同日）

- 数据：`elementalMage.ts` 增加终极池（棱镜·终极/分影齐射/反应终章）、终极常量（碎裂 120%/半径 90、分影 55%/6 秒/状态 60%、终章 +25%/A 回响 40%/B 控制增伤 20%）；`MageUpgradeId` 覆盖普通–终极。
- 成长：Lv10–11 随机获得未拥有终极项，Lv12 补齐剩余项；C 面板名称表自动包含终极。
- 棱镜·终极：保留 80%/2 发；碎裂时对 90px 内敌人追加 120% 元素伤害，并按「记录元素 → 当前元素」直接结算一次反应。标记类反应按 3 层上限计算，不读取/不消耗目标标记、不施加控制、不递归；超导/霜缚仅吃 120% 冲击。
- 分影齐射：本体触发配对反应后，若 6 秒冷却可用，生成左右两影并各释放一次 55% 法阵；使用轮盘中除当前元素外另外两种元素。A 套装围绕主落点找两个相隔 ≥50px 的目标点，B 套装两次都打主落点。残影状态持续 60%、DoT 正常伤害；不触发反应/闪电链、不给武器经验/吸血；击杀掉落保留。
- 反应终章：反应伤害倍率在精通之上再 +25%；A 套装向主目标 80px 内最近 1 个敌人传播 40% 反应回响；B 套装对冻结/霜牢目标的反应伤害再 +20%（选择增伤而非延长控制）。
- 表现：`draw.ts` 新增左右半透明残影与元素色环；终极棱镜碎裂复用扩散粒子。无新增 RAF/计时器循环，冷却与残影寿命都由现有 `updateMageCasting` 固定步推进。
- 受控验证（`core.step(1/60)` 固定步，避免浏览器失焦暂停）：Lv10–12 依次获得反应终章/棱镜·终极/分影齐射；棱镜·终极第二发折射后碎裂，反应伤害 14→55；分影齐射在急淬后生成火/雷两影，冷却 5.83 秒，目标获得灼烧/雷印/麻痹且反应仍只结算一次；反应终章 A 让急淬 41→71，附近第二目标掉血且不带状态。
- 未完成：25 波 A/B 套装群怪/精英测量与最终系数配平；融化/超载/裂焰双元素加成、反应精通 ICD 基准；元素震爆是否对超导/霜缚补控制待试玩。按交付线未运行 Vitest/Playwright。

## 三首巨兽首领战（v151，2026-10-31）

- 用户授权依 docs/boss-three-headed-beast.md 完整制作，从干净设计分支 27c89ae 新建 codex/boss-three-headed-beast；保留原设计提交，未提交 / 推送 / 创建 PR。
- 新增 data/boss.ts、core/BossSystem.ts、rendering/BossRenderer.ts、rendering/bossSprite.ts；波次、固定步、受击/持续伤害、硬控写入点、Core 生命周期、图鉴与 UI 接线。每 10 波只刷 1 Boss，70% / 35% 三阶段、7 种预警招式、火地面/冰面/雷击、阶段随从、反风筝与冲锋硬直易伤；随从无经验/物品，清完才收球。
- 奖励为 8 倍精英经验 + 2 普通宝箱 + 1 血包；Boss 波末额外 1 属性额度。修复精英蛮牛误计 runBossKills；只由真实 e.boss 统计首领，保持现有击杀类效果与品质祝福处理。
- 用户确认雷电链通过随从导向 100px 内玩家，跳跃伤害 60% 并画范围；初稿冲锋距离/时长/速度不一致，取 360px/s ×0.5s =180px 并与预警共用。冰环 45/130 按安全区半径；冰面只减速，不添加未定义伤害。
- 48×32 程序化静态图与头部光环保证素材缺失可运行，已有 manifest 链路可覆盖基础图与可选阶段变体；没有新增外部位图或帧动画。README / AGENTS / 怪物数值 / 数值开发指南 / Boss 文档及双端更新日志同步。
- 基线影响：ENEMY_TOTAL=13；W10/20/30… 配额变 1、精英数量变 0、波末增加首领属性额度；普通精英不再计首领。旧 tests/codex.test.ts / parity / 波次和击杀统计断言可能过期，后续提交信息也须注明；按 2026-10-29 裁定不改测试与基线、不运行 Vitest / Playwright。目标 TTK、三职业手感、自然战斗视觉与暂停恢复实机验收留待用户授权批次。
- 验证结果：最终代码通过 npm run typecheck、npm run build、git diff --check；构建 113 模块，保留 Vite 大 chunk 提示。只读复核覆盖阶段切换、DoT 无敌、硬控写入点、伤害中反震触发死亡/转阶段、冲锋步长及清理路径；这是代码/编译证据，不替代实机验收。未新增依赖、测试、e2e 桥或全局环境配置。

## 三首巨兽重绘与加强（v151 同批修订，2026-10-31）

- 用户不认可首版动画 / 特效 / 强度，并明确问题是「压迫感不足，招式太弱或太容易躲」。同一未提交功能分支继续制作，保留此前接线；未提交、推送、创建 PR 或运行完整验收。
- 图像工具整表生成三首巨兽 8 姿态，并整表编辑修正第 5 格尾巴方向。生产 72×56 图集共享比例、脚底锚点、现有色板与二值透明；源表/最终提示词/哈希入 assets/boss-three。GameScene preload、图鉴 PNG / manifest、plan 同步；旧 48×32 图仅在正式素材缺失时回退。
- BossAnimation / BossArt / BossVfx 使用固定步时间与状态绘制咆哮、蓄力、迈步、扑击、落地、硬直；喷火 / 火地、碎晶双冰环 / 破土冰柱、雷柱 / 电弧、碎石冲击和冲锋残像。表现事件 bossImpacts 不参与结算，限制 24 条并随死亡 / 转阶段 / 重开 / 波末清理，不新增游戏 RAF。
- 用户授权加强：HP 1300→1600，ATK 21.6→24，速度 26→38，半径 20→24；行动等待 1.2→0.68s、P3 ×0.78，反风筝触发 2.5→1.6s 且加速 25%→45%；冲锋从 180→286px，仍保留 1s 易伤窗口。
- 攻击重做：吐息 65°/210px、持续 0.9s / 3 原始脉冲；双冰环 45–155 / 58–185，间隔 0.65s；3 冰刺间距 65 / 半径 36，错开 0.18s；雷罚共 3 轮，每轮重锁玩家位置、各有 0.6s 预警。伤害系数仅在 combatBalance 修改，由 DamageMath 消费，玩家 hurtCd / 护盾 / 闪避 / 冲刺无敌仍有效，视觉不承诺每个脉冲都实际掉血。
- 离线素材预览共用正式 BossVfx 与 PNG；导出 240 帧 480×270 GIF、8 场景 PNG 和可暂停 / 慢放 HTML。GIF 逐帧解码通过；该证据不等于 Phaser 运行、自然战斗 TTK / 平衡或用户验收。未新增测试 / fixtures / mocks，不运行 Vitest / Playwright；旧 Boss 数值 / 波次 / 图鉴基线统一留待授权测试批次。双端 v151 更新日志改写为本批最终行为。
- 最终检查：修正整表尾巴方向后重新生成生产图集、图鉴 PNG 与预览；npm run typecheck、npm run build、git diff --check 通过（116 模块，保留 Vite 大 chunk 提示）。无依赖或环境配置变更；临时编辑脚本已逐一清理，正式重建命令保留在 scripts/。

## 三首巨兽画风对齐（v151 同批修订，2026-10-31）

- 用户反馈「这个和我们的风格差异过大，重新绘制」。当前任务分支和上一批未提交改动保留；本次只改美术来源、fallback、头部光效位置及资产文档，不改 Boss 逻辑 / 数值 / 伤害 / 碰撞，不提交或推送。
- 新增 BossPixelArt.ts：36×28 原生手绘网格、固定 2× 输出 72×56；仅使用现有色板的 6 色，采用角兽同色身体、大色块、小眼睛与简化角 / 冰冠 / 雷角。8 姿态共用身体、尾巴和头部，避免密集鳞片、骨甲和纹理。旧图像模型源表保留为用户否定方案历史，构建入口改为 TypeScript 像素源。
- build-boss-assets 导出正式图集 / 图鉴 PNG，并从实际 sprites.ts 读取玩家、史莱姆、角兽与岩石巨兽生成 1× / 4× 同尺度对照；8 姿态表同步。fallback 与正式 PNG 同源，BossVfx 的头部特效读取实际姿态锚点。动画状态和上轮招式 / 强度保持。
- 现有离线素材预览同步新图集；不新增或修改测试 / fixtures / mocks，不运行 Vitest / Playwright，不把素材编排和编译结果当作 Phaser 或自然战斗验收。当前图集来源、旧方案状态和 v151 双端日志已同步。
- 检查结果：原尺寸 / 4× 参照图和 8 姿态表已目视检查；240 帧 GIF 全部解码通过；typecheck / build / git diff --check 通过（117 模块，保留 Vite 大 chunk 提示）。正式素材与 fallback 同源，临时编辑脚本逐一清理；未启动额外服务、安装依赖或修改环境配置。

## 三首巨兽生图升级与上游太刀参照（2026-10-31）

- 用户进一步明确不必完全沿用现有低细节风格，要用生图重绘 Boss 和技能，并选择「精致像素、偏卡通奇幻」；追加指定参考上游最新合并的太刀人物。
- 显式 fetch upstream 后确认：PR #220 合并提交 80b6df4，素材提交 28d1779，选用 C 方案布衣浪人；最新 upstream/main 还包含 PR #221 / v152 战斗成长。本轮只提取美术参照至 assets/boss-three/reference，不合入上游人物逻辑或 v152 玩法，不改本分支战斗参数。当前开发版本标签须在以后获准提交 / PR 前与上游同步并顺延，不能占用已发布的 v151 / v152。
- 内置 image_gen.imagegen 使用太刀实际源图作风格参照，生成整张 8 姿态 Boss（并整表修正第 5 格尾巴方向）以及火焰、踏地、冰环、冰刺、落雷、电链 6 套、共 36 技能帧。全部源图、完整提示词、哈希、参考提交与处理参数保存在 upgrade，模型版本和 seed 未返回，记录为 null。
- 构建入口改为 generated-assets 脚本，身体共用缩放 / 脚底，特效固定单元及逐帧原点平移；使用现有色板，去除整格低透明雾光，保留有效源 alpha。正式输出 Boss 72×56、技能 128×128。六色代码素材仅保留资源缺失 fallback，早期方案不删除。
- BossArt 增加技能图集预载，BossGeneratedVfx 用固定模拟时钟选帧、按真实招式方向 / 半径绘制；正常路径替换几何喷流 / 冰柱 / 电弧，预警与 Core 判定保持。未增加游戏 RAF、动画规则定时器、依赖或全局可变战斗状态。
- 素材预览更新为两图集，软件与 HTML 预览均支持旋转、缩放和源 alpha，导出对照图 / 8 场景 PNG / 240 帧 GIF。离线素材编排不是 Phaser 或自然战斗验收；本轮不新增测试、不运行 Vitest / Playwright，不提交 / 推送 / 创建 PR。
- 最终检查：typecheck / build / git diff --check 通过（119 模块，保留 Vite 大 chunk 提示）；240 帧 GIF 全帧解码通过，正式尺寸对照 / 技能总览 / 图集已目视检查。生产新增 Boss PNG 6.5KB、技能 PNG 128KB，无依赖或测试变更；临时编辑脚本逐一清理。

## 三首巨兽提交与 PR 准备（v154，2026-11-01）

- 用户本地试玩后认可当前版本，并明确授权「跟 Boss 设计文档分支合并后提交、推送并提 PR」。设计分支 docs/boss-three-headed-beast 与实现分支原 HEAD 同为 27c89ae，已确认设计提交为祖先，执行合并返回 Already up to date；设计文档随实现共同交付。
- 上游 latest main 为 7305711，包含 v151 太刀人物及 v152 / v153 战斗成长。本批从未发布的开发标签 v151 顺延为 v154（2026-11-01）；双端更新日志按最终实现重写，避免把未发布草稿的参数变化当作已发布加强。先保留本任务提交，再通过正常 merge 同步上游，冲突处理和最终检查另行记录。
- 基线影响须随提交信息保留：W10/20/30… 的配额和精英数、Boss 波末属性额度、ENEMY_TOTAL=13、真实 Boss 击杀统计、新 Boss 数值和多段招式。按 2026-10-29 裁定不新增或修改测试 / 基线，不运行 Vitest / Playwright。用户对本地试玩表现的认可不等于代理已完成全部职业 TTK / 平衡验收。
- 同步结果：已合并 upstream/main 7305711，冲突仅在 AGENTS / CHANGELOG / TS 更新日志 / migration 四处，保留双方内容并将 v154 放在 v153 / v152 / v151 之前。自动合并的 CombatSystem 同时保留 dealtHpLoss 吸血口径与 Boss 转阶段保护；人物绘制和 Scene 生命周期同时保留太刀与 Boss 接线。
- 合并后 typecheck / build 通过（121 模块，保留既有大 chunk 提示）；检查上游成长、星陨、血瓶、太刀人物文件无额外差异。测试文件和依赖未改，完整 Vitest / Playwright / 三职业平衡验收仍留待授权批次。

## D-129 生命值小数显示修正（v155）

- 复现：Lv4 射手生命上限为 `20 + 3 × 0.5 = 21.5`，满血 `hp = 21.5`；HUD 与 C 面板用 `Math.ceil(hp)` 显示当前值 22，而上限保留 21.5，看起来当前生命超过上限。受控 e2e 读取 `hp=21.5 / maxhp=21.5 / hpExceeds=false`，内部没有真实越界。
- 根因：v153 等级自动成长每级 +0.5 生命上限；HUD 只对当前 HP 向上取整，C 面板同样处理，上限却保留原始小数。
- 修复：`src/game/data/constants.ts` 新增 `fmtHp()`：上限为整数时保持旧的 `Math.ceil(hp)/maxhp`；上限含小数时两侧统一 `toFixed(1)`。`draw.ts` HUD 与 `ui/GameUI.ts` C 面板共用，实际 HP、上限、伤害、治疗与等级成长逻辑不变。
- 验证：`npm run typecheck` / `npm run build`；e2e Lv4 满血 HUD 与 C 面板均显示 `21.5/21.5`，截图 `output/v155-hp-hud.png`、`output/v155-hp-panel.png`。按 2026-10-29 标准未运行 Vitest / Playwright；无测试断言依赖该显示字符串。

## 大剑人物造型候选（2026-11-01）

- 用户认可下一批先制作大剑，并要求创建新分支开始。从最新 upstream/main 7305711（PR #221 已合并，v153）创建 codex/greatsword-character-art，独立工作树 E:\AllProjects\pixel-rogue-greatsword-character；保留其他工作树和分支，node_modules 以 Junction 复用，不安装依赖。
- 以内置 imagegen 分别生成 A 露面铁卫、B 覆面重甲骑士、C 肩扛大剑佣兵。共用钢灰护甲、暗红短披风与宽刃大剑，参考已认可太刀的像素块、体型高度和镜头；造型尚未选定。
- 源图与完整提示词存于 assets/characters/greatsword/concepts，generation.json 记录 1254×1254 尺寸、alpha 统计与 SHA-256。工具未返回模型版本 / seed，不宣称可逐像素复现。原图包含半透明像素，属于高分辨率造型参考，不作为正式游戏帧。
- 新增 docs/greatsword-character-art.md，记录三版取舍、正式种子帧要求、待机 / 移动 / 普攻 / 重斩 / 冲刺 / 跃击的后续制作要求，以及握持、脚底锚点、统一尺度、现有时刻与表现分离的约束；美术规格增加专项入口。
- 本轮没有修改人物运行时、太刀素材、大剑刀光、游戏规则或版本号，未合入其他功能 / 文档分支。尚未提交、推送或创建 PR。
- 已目视检查三张完整造型，并用现有 PNG 解码器检查尺寸、透明背景与非空内容；npm run typecheck、npm run build 与 git diff --check 均通过，仅保留既有的大 chunk 提示。不新增 / 修改测试，不运行 Vitest / Playwright，未进行实机人物动画或完整玩法验收。

## 大剑 C 佣兵人物与动作接入（v156，2026-11-01）

- 用户明确选择 C。保留短发胡茬、非对称钢甲、暗红短披风和双手肩扛宽刃大剑；从 C 重制小尺寸参考并加强眼睛，左右分别整表生成基础 / 技能动作：待机、跑动、普攻、冲刺、重斩、起跳、空中、落地，每组 4 帧，共 64 帧。
- scripts/build-greatsword-character-assets.mjs 复用既有 PNG / 色板库和人物后处理方案。原表有横向范围重叠，单纯列投影会把两个姿态连为一组；改用行间隔 + 每行 8 邻域独立轮廓隔离，按同一尺度采样、Lab 最近色、二值 alpha 与包含钢靴尖 / 描边的靴底定位。曾被源画布截断的右向收刀帧通过内置 imagegen 修正；拒绝空帧、裁断和大块断开的肢体，不用逐帧缩放或剑尖包围盒居中。
- 正式图 public/assets/characters/greatsword-mercenary-96x96.png 为 384×1536、4 列 × 16 行，96×96 为透明留白，可见主体约 24px 高。统一锚点 (48,83) 对应逻辑 (x,y+5)，记录中 64 帧的靴底基线均为 83；正式 alpha 仅 0 / 255、10 色、SHA-256 与记录一致。原图 / 中间修正 / 完整提示词 / 接触表均保留，工具未返回模型版本 / seed。
- 新增 GreatswordCharacter，由 Scene 固定步后只读实际位移、模拟时间、大剑 Slash 的 heavy / impact 标记、冲刺和跃击状态。沿用太刀回调与 PixelPainter 对象池；失败回退原图，无新增 Core 字段、RAF、计时器、RNG。保持现有跃击高度、透明度、刀光和落地特效；普通 / 重斩从切斩帧起播，不改命中时刻。
- 修正只读表现事件顺序：新普攻结束后不能重新播放仍存活的旧落地恢复帧。按从 life/max 推导的事件开始时间单调取最新事件，不影响旧事件寿命、伤害或后续攻击。
- 脚本导出 64 帧动作 GIF 与 54 帧跃击 GIF；跃击预览读取 WB 的 0.24 秒起跳、0.12 秒下落和 0.32 秒落地窗口。离线 GIF 不是实战证据。
- 聚焦 CUA 检查通过正常职业入口进入大剑；纹理 384×1536，64 帧加 Phaser base 帧共 65，实际绘制 scaleX/scaleY=1。左右移动、重斩画面和人物加载正常。经现有 DEV 面板学习跃击，再通过已有 core.warriorLeap 命令受控触发，记录 takeoff(20/22/23) → air(26) → land(28/30/31) → idle(0)，未新增控制接口或改模拟状态字段；相关截图及 output/greatsword-character-leap-check.json 留档。这不代表自然按键链、整局战斗或全部天赋组合验收。
- npm run typecheck、npm run build、git diff --check 均通过；最后的事件顺序修正后重新构建成功，仅保留既有大 chunk 提示。热重载后通过正常职业入口重新进入并暂停，前后读到 state=pause、time=0、frame=0 一致，记录 output/greatsword-character-pause-check.json；页面 error / warn 日志为空。临时浏览器已关闭并恢复原显示状态，5187 服务已关闭、确认无监听。DEV 仍出现既有激光 preview-template 占位符的依赖预扫描提示，游戏实际加载正常，未修改旧模板。没有新增 / 修改测试或基线，没有运行 Vitest / Playwright。
- 开发基线为 7305711（v153），制作期间 upstream/main 另合入 78e0f50（v154 首领）；本批双端日志预留 v155，正式提交 PR 前需同步当时主分支。本轮没有自动合并、提交、推送或创建 PR。

- 用户认可本轮成果并明确授权提交、推送和创建 PR。提交前 fetch 确认上游最新为 6a46305，包含 v154 首领与 v155 生命值小数显示修正；本批最终顺延为 v156，先保存大剑功能里程碑，再同步最新 main，保留上游内容后重新编译检查。该授权不包含合并 PR 到 main。

- 已常规合并 upstream/main 6a46305，冲突仅在 AGENTS / CHANGELOG / TS 更新日志 / migration 四处；完整保留 Boss / 生命值显示修正以及本批人物说明，版本顺序为 v156 → v155 → v154 → v153。Scene 自动合并保留 Boss 预载 / 图鉴注册及太刀 / 大剑人物生命周期；相对最新主分支仅本任务 44 文件，没有额外修改上游 Core、Boss、HP、依赖或测试。同步后 npm run typecheck、npm run build、git diff --cached --check 均通过（122 模块，保留既有大 chunk 提示）；正式 64 帧、10 色、二值 alpha、靴底基线 83 与哈希检查通过。未追加新的合并后实机 / 整局战斗验收，未运行 Vitest / Playwright。

## 坍缩领域值参数离线模拟（2026-11-01，未接入运行时）

- 在用户指定的 E:\AllProjects\pixel-rogue-domain、feat/domain-weapon 中继续设计。根据用户确认的基础领域值 100 与独立倍率规则，计算品质梯度、累计上限、减速与控制上限；保留既有未提交设计修改。
- 复用现有 Python / NumPy / Matplotlib，新增 docs/simulations/domain-value-20261101 下的可复算脚本、JSON、报告和两张图；读取现有品质概率、取整倍率、护甲系数与 Boss 减速倍率，没有安装依赖或更改游戏配置。
- 每个 40/60/80 次属性选择预算使用 10 万条轨迹，控制以 60 Hz 扫描 945 组参数，另比较脉冲、递减候选与新目标短接触相位。建议 +4/+6/+8/+12、领域值上限 200、最终减速 75%、普通怪单次硬控 1.2 秒，作为待确认建议写入设计第 7.4 节。
- 模型发现眩晕可能抢占共享递减次数、使基础节奏下的禁锢无定身收益；记录第三次 25% 后留足 2 秒免疫的候选及短接触变强的取舍，没有直接覆盖原递减设计。
- 本轮仅分析脚本、文档与输出图表；未修改运行时代码、正式数值、依赖或测试，未运行 Vitest / Playwright / 游戏验收，未提交或推送。抽取预算、持续覆盖、满额续时等均为显式假设，不作为实际构筑分布或最终平衡结论。
- 用户随后明确同意并要求「先记下」：将 +4/+6/+8/+12、领域值上限 200、减速上限 75%、普通怪单次硬控 1.2 秒，以及 100%/50%/25% 后从领域硬控结束起留足 2 秒免疫记录为首版确认设计。主设计、报告与持久记忆已同步；原模拟保留对照，仅记录，不接入运行时，不新增 Git 操作授权。

## 坍缩领域特效造型与动效草案 v1（2026-11-01）

- 用户授权开始设计动画特效相关素材，要求整体炫酷，可参考《咒术回战》等领域表现。继续使用指定 E:\AllProjects\pixel-rogue-domain / feat/domain-weapon，保留前述设计与模拟修改。
- 使用内置 imagegen 生成普通领域与黑洞两张透明种子，以黑洞源图编辑形成爆发；三张源图均为 1254×1254。保存 PNG、完整提示词、参考关系与 SHA-256；工具未返回模型版本/随机 seed，记录 null。造型以中空墨紫结界、三股向心旋流与局部 X 形空间剪切为主，不使用满屏白色爆闪。
- assets/vfx/domain 下按统一画布/中心将三张源图规范为 128×128、二值 alpha 与当前色板八个既有键的像素候选；普通领域中心透明，黑洞/爆发中心不透明，留白与内容检查通过，没有改色板或角色数据。
- 新增独立素材编排脚本、可断网打开的 preview.html、六镜分镜图与 1×/2× GIF。源采样 186 帧、30fps；GIF 以 30/30/40ms 保留时长，编码合并相同尾帧后均为 175 帧、6200ms。0.25/1.15/2.05 秒依次落地，2.05–2.40 秒收拢，之后展示最长 2.2 秒黑洞、L3 造型、终末与余烬示意；没有运行伤害、控制、索敌或击杀逻辑，飘字仅为样式示意。
- docs/domain-vfx-art-direction.md 记录造型、图层、来源、可播放产物和 14 组后续条带规格；主设计视觉章节同步新方向。当前只有三张造型关键帧与变换编排草案，不是 14 组正式逐帧动画；用户选稿后才以相同种子整条生成并统一锚点，不修改预载/素材索引或 Core。
- 复用主工作区 node_modules Junction，无安装。素材构建与 GIF 时长/尺寸检查、HTML 内嵌脚本语法、npm run typecheck、npm run build、git diff --check 通过；保留既有大 chunk 提示。已目视检查像素候选及六个关键时刻，未运行 Vitest / Playwright 或正式游戏验收，未提交、推送或合并。
- 用户随后明确回复「可以，我非常满意」，认可本轮视觉方向、三张关键帧与离线动效草案；已同步美术说明、主设计、来源记录及生成器的确认状态，后续正式条带沿用此基准。仅更新认可记录，没有把概念编排标为正式动画完成，也未改玩法、提交或推送。

## 坍缩领域专属数字与全技能音效 v1（2026-11-01）

- 用户要求制作特殊数字，并为每个技能制作特殊音效。沿用已认可的基础特效，新增代码原生“裂界数字”：0–9/+ 的 5×7 字形、透明 mask/元数据、普通坍缩/暴击/斩击/终末四种样式，包含紫黑描边、骨白字芯、短促错位与独立冷蓝真伤附字。真伤色从 CombatSystem 读取，未改原色板或伤害/暴击结算。
- assets/audio/domain 以既有 Python / NumPy / SciPy 原创合成 30 个技能/循环声、15 个天赋获得提示、9 个武器升级提示，共 54 个独立 48kHz/16-bit/立体声 WAV；无外部采样或人声。逐项映射全部 15 张天赋与 9 条武器升级，主动技能只按真实成功事件合并，持续跳伤不逐跳鸣响，被动卡有独立获得声与条件音色层。
- 新增 preview-feedback.html，内嵌全套单音与组合音轨，提供音画同步/静音/音量/速度/拖轴与分类逐个试听；保留原已认可 preview.html、domain-concept GIF。另导出 6.2 秒 H.264/AAC 声画 MP4、反馈版 GIF、3.6 秒数字动作 GIF，以及 7.62 秒主要技能串听 WAV；没有声称完整逐帧动画已制作完成。
- 音频文件格式/峰值/DC/唯一哈希与映射覆盖检查通过；独立文件最大采样峰值约 -6.46dBFS，循环接缝步长低于正常相邻样本的 99.9% 分位差值，最差单声道折叠 RMS 幅度比约 0.664（能量比约 0.441）。MP4 音视频时长均 6.2 秒，数字 GIF 3.6 秒；这些是信号与文件检查，不是人耳听感或游戏内混音验收。
- docs/domain-feedback-assets.md 记录素材、触发、并发/优先级、暂停/清理与重建命令，主设计和美术说明增加入口。类型检查、构建、脚本语法与 git diff --check 通过，保留既有大 chunk 提示。仅数字/音效素材与离线预览，未改正式 AudioService/FloatingText/Core，未新增或修改测试、未运行 Vitest/Playwright 或正式游戏验收，未提交/推送。

## 射手人物造型候选（2026-11-01）

- 用户要求继续制作其他人物，按既定顺序先推进射手。只读确认 PR #224 已合并，从最新 upstream/main 4fdeb49（v156）创建 codex/shooter-character-art，独立工作树 E:\AllProjects\pixel-rogue-shooter-character；node_modules 以 Junction 复用，不安装依赖，不修改其他工作树。
- 内置 imagegen 以太刀 C 的画风 / 头身比 / 镜头为参考，分别生成 A 兜帽游侠、B 护目镜炼金枪手、C 轻装机械斥候；共用便携能量发射器概念，后续魔弹 / 激光 / 导弹共用身体，通过部件与持握姿态区分。尚未选定造型。
- 三张 1122×1402 高分辨率源图、完整提示词、alpha 统计与 SHA-256 存于 assets/characters/shooter/concepts。工具未返回模型版本 / seed，不宣称可逐像素复现。图中包含半透明像素，属于造型参考，未作为正式游戏帧。
- 新增 docs/shooter-character-art.md，记录三版取舍、正式种子帧、身体 / 武器配合、实际枪口 / 瞄准方向与资源条适配要求；检查发现激光折光人物仍为 LaserRenderer.drawResidual 中的程序化轮廓，后续需随射手接入同步，不改旧光路、寿命或伤害。
- 本轮仅新增概念素材与文档入口，没有修改运行时、武器规则、既有角色、版本或依赖，也没有提交、推送、创建 PR 或合入其他分支。
- 已目视检查三张造型，使用既有 PNG 解码器检查尺寸、透明背景与非空内容；npm run typecheck、npm run build、git diff --check 均通过（122 模块，保留既有大 chunk 提示）。不新增 / 修改测试，不运行 Vitest / Playwright，没有实机人物动画或完整玩法验收。

## 射手 C 机械斥候与三武器分层（v157，2026-11-01）

- 用户明确选择 C，保留银发、侧镜、轻钢背心、能源包和棕靴。从 C 重制无手持枪械的身体种子，左右各整表生成待机 / 跑动 / 支撑开火 / 冲刺，共 32 帧；三种武器分别生成准备 / 活动 / 回充装填 / 回收四态，共 12 帧。
- scripts/build-shooter-character-assets.mjs 复用既有 PNG / 色板与人物处理方案，按行间隔和 8 邻域轮廓分帧，使用共享尺度、预乘 alpha 面积采样、Lab 最近色和二值 alpha。身体统一靴底，武器统一前端中心线；不逐帧缩放，未增加色板颜色。源图、完整提示词、编辑画布、接触表和哈希均留档，模型版本 / seed 未由内置工具返回。
- 正式身体图 shooter-scout-body-64x64.png 为 256×512（64×64 帧、锚点 32/59），武器图 shooter-scout-weapons-32x24.png 为 128×72（32×24 帧、握持轴 17/12、前端 24/12）；两表均加载正确后才替换人物，否则完整回退。脚底仍对应逻辑 (x,y+5)。
- 新 ShooterCharacter 由 Scene 固定步只读实际位移、计数 / 冷却、主束瞄准 / 阶段、导弹轮次 / 发射 / 装填取帧，武器独立旋转、左向保持正立。排除双段疾冲单纯推进计数的情况，不写 Core 字段，不添加游戏计时器 / RAF / RNG。
- 保留魔弹出生点、激光前移 7px 的口与导弹两侧 5px 弹射坐标，枪械图层在弹丸后、飘字前绘制；暂停冻结、换局重置、冲刺时身体 / 武器透明度一致。未改伤害、索敌、路径、制导、冷却、经验或天赋。
- 折光人物改用实际旧光路位置 / 方向的 C 版青色剪影，固定支撑姿态，仅主 lane 一次；原淡出 / 寿命 / 旧发射口与伤害不变。PixelPainter 增加可选 silhouette，使用 Phaser 4 setTint / setTintMode(FILL)，三个精灵入口 clearTint，防止对象池串色。
- 导出 60 帧三武器合成 GIF、静态 PNG 和八个武器瞄准方向示例；身体仅两向，不把示例称为八向身体。离线合成不是实战证据。AGENTS / 美术说明 / 人物路线 / 双端更新日志同步，暂记 v157。
- npm run typecheck、npm run build、git diff --check 均通过（123 模块，保留既有大 chunk 提示）。正式身体为 10 色、武器 9 色，半透明像素 0；靴底基线全 59、武器前端全 (24,12)，哈希一致。Core、激光 / 导弹配置、色板和既有太刀 / 大剑素材无额外差异。没有新增 / 修改测试或基线，未运行 Vitest / Playwright。
- CUA 正常职业入口确认新人物显示；随后使用已有 startTutorial 命令受控核对三模式。魔弹 time=0.1333、counter=1 时 body=10 / device=1；导弹在 0.1333 / 0.2000 / 0.6167 秒显示部件 1 → 2 → 3，装填余时分别约 0.9833 / 0.9167 / 0.5000。激光 channel 显示部件 1，recharge 中显示 2 → 3。身体表 32 帧 + base 共 33，武器 12 帧 + base 共 13，正常图像 tint=0xffffff / mode=0。
- 经现有 DEV 面板学习折光步，再调用已有 laserDash / setMoveAxis 受控触发；记录旧位置 x=731、新本体 x=713，唯一残像身体 / 武器 tint=0x57e6ff / mode=1，本体两层仍为 0xffffff / mode=0。切回导弹后部件仍正常，未发生池复用串色。截图 output/shooter-character-echo.png 及各模式 JSON 留档；这些控制命令只用于开发检查，没有新增控制接口或修改 Core 字段。
- 暂停前后 time=1.0000000000000013、body=2、device=3、angle=-0.26121124254199835 均一致，页面 error / warn 日志为空。临时检查窗口已关闭、恢复隐藏，5188 服务已关闭并确认无监听。DEV 保留既有激光 preview-template 占位符的依赖预扫描提示，正式构建及游戏实际加载正常，未修改旧模板。
- 本批未进行自然按键链、整局战斗、全部升级组合或伤害验收；依赖旧人物像素 / 截图的断言留待授权测试批次。尚未提交、推送、创建 PR 或合入其他分支。

## 射手跑步可读性修订（v157 同批，2026-11-01）

- 用户反馈跑步动作不明显。在当前射手功能分支继续修订，左右跑步分别重制为 8 帧，强化前后脚分离、屈膝过渡与蹬地姿态；银发、侧镜、轻甲和能源包延续 C 造型。原身体表归档为 assets/characters/shooter/shooter-c-body-before-run.png，两条新源表及完整提示词留档。
- 正式身体表改为 256×640、共 40 帧；每方向 20 帧，idle / run / brace / dash 起始为 0 / 4 / 12 / 16，左向加 20。24 个非跑步帧逐像素保持，武器 PNG 不变。折光剪影的固定支撑帧同步为右 12 / 左 32。
- ShooterCharacter 按实际位移累计相位，每移动 28px 完成一个八帧步态，后退时反向推进；跑动身体按相位抬高 0 / 1px，枪械与枪口仍按原逻辑基准绘制。没有修改移动速度、碰撞、伤害、索敌、武器配置或 Core 状态，也未增加 RAF / 计时器。
- 导出 shooter-c-run-comparison.gif：修订前后均为 70px/s、0.4 秒周期，上方 2× 移动、下方 5× 姿态；这是同速度素材对比，不代表自然战斗验收。
- npm run typecheck、npm run build 均通过（123 模块，仅既有大 chunk 提示）。身体 40 帧、武器 12 帧均非空，正式 alpha 仅 0 / 255，靴底基线 59、武器前端 (24,12)，文件哈希与 asset-record.json 一致。未新增 / 修改测试或基线，未运行 Vitest / Playwright。
- 聚焦 CUA 使用已有 startTutorial / setMoveAxis 命令受控核对，纹理为身体 40 + base 共 41、武器 12 + base 共 13；右跑索引 4–11、左跑索引 24–31，实际向右移动且向左瞄准时相位反向推进。身体 Y 在 524 / 525 切换，武器 Y 固定 517（逻辑 Y=520），两层保持正常染色。
- 暂停连续采样 time=1.1333333333333342、frame=10、distance=22.166666666664128、lift=1、angle=0.14888994760948057 均一致。经已有 DEV 面板学习折光步后触发 laserDash，实际残像使用支撑帧 12，青色填充 tint=0x57e6ff / mode=1，本体正常；页面 error / warn 日志为空。截图 output/shooter-run-runtime.png、采样 output/shooter-run-check.json 留档；仅为受控开发检查，未扩展自然按键链、整局战斗或全部组合验收。
- 临时检查页与 5189 服务已关闭。版本仍为 v157，沿用当前未提交的射手批次；未提交、推送、创建 PR 或合入其他分支。
- 用户随后在 5173 开发服务器试玩，反馈「我觉得可以了」并授权本地提交本批射手人物与跑步修订。按要求关闭试玩服务，确认 5173 无监听；本次授权不含推送、创建 PR 或合并。沿用已通过的类型检查、构建与局部检查，提交前再次检查差异；没有追加测试或扩大验收范围。

## 元素法师 A/B 配平（v159，2026-11-01）

- 分支 `feat/mage-balance-ab`，从 main `089515e`（v158）创建。目标：先做 25 波 A/B 测量，再补双元素增伤与反应 ICD，最后按数据配平。
- 测量工具（未入库，供复核）：`output/measure-v158-mage-ab.mjs`（25 波环形木桩，3 seed，跳过旧三选一隔离套装）、`output/measure-v158-mage-ab-kit.mjs`（相同满配的单体/8 怪/16 怪 60s DPS）、`output/measure-v158-mage-ab-boss.mjs`（50k HP Boss 90s DPS）。JSON 为 `output/v158-mage-ab-*.json`。
- 25 波环形木桩 3 seed 平均：A 1203.7s / DPS 444.9 / 反应 190.3k；B 1709.8s / DPS 326.9 / 反应 107.9k。A 在极限群怪领先；环形固定 100px 会放大 A 的 AoE，不代表自然分布。
- 满配受控：单体 A 56.9 / B 67.4（B +18.6%）；8 怪 A 186.3 / B 235.9（B +26.6%）；16 怪 A 53.4 / B 45.8（A +16.6%）；50k HP Boss 90s A 49.6 / B 56.4 DPS（B +13.7%，未击杀）。B 的单点/小群/精英定位成立，A 的极限大群定位成立。
- 配平：融化 75%→95%/层、超载 100%→125%/层、B 反应终章对冻结/霜牢 20%→30%；A 系数与群怪反应不动。B 在 8 怪与 Boss 的单点优势已从约 5% 提升到 14–27%。
- 双元素增伤：反应伤害仍按触发元素走 `hurtEnemy`（抗性/类型由触发元素决定），配对另一元素的 `typeDamageBonus` 由 `DamageMath.typeBonusMultiplier` 额外计入；受击方双抗性拆分不做。受控验证：+50% 火增伤下急淬 41→61（≈1.5×）。
- 反应 ICD：基础 0.5 秒、反应精通 0.4 秒；每怪每发一次与标记消耗仍是主门控，ICD 只防极高速连发；元素震爆为独立事件，不读/不设 ICD。受控验证：目标 ICD=0.5 时急淬反应 0，清零后恢复 41。
- 验证：`npm run typecheck` / `npm run build` 通过；未运行 Vitest / Playwright、未改测试基线。自然无固定刷怪 harness 因站桩法师面对远程织网蛛停在 W11，不能作为 A/B 结论；目前数据是环形极限群怪 + 满配受控，仍需自然长局与手机端试玩。

## 魔女帽法师人物交付（v160，2026-11-01）

- 用户明确授权人物接入并提交；技能相关只交付素材 / 文档，留给协作者接入，随后一起推送提 PR。提交前已同步 upstream/main 9a3d860，完整保留 v159 配平、双元素增伤和 ICD；没有混入未合并的 staff-panel 分支。
- 本提交只接法师本体：48 帧魔女帽 / 银发 / 水晶法杖人物，包含修订后的左右八帧接地行走。其余 32 帧逐像素保持，正式贴图 256×768、12 色、二值 alpha，靴底边界全 59；哈希 42413b4d8e0cca2738a0965bdea51a4dfa816819e3f3368d83755ce068b11e53。
- 人物只读现有位移和 castPhase / castT，完成施法后显示释放，不增加 Core 事件字段或技能桥接。GameScene 只加载 / 采集 / 绘制人物；draw、PixelPainter 与所有战斗 Core 文件保持上游原样。技能、状态、镜像、分影、棱镜继续使用上游程序化表现。
- 源图、完整内置 imagegen 提示词、旧步态归档、处理脚本与预览均保留。模型 / seed 未提供；旧技能接线尝试已按用户要求撤出，不计为当前交付能力。同步前完整补丁在 output/mage-before-delivery-split.patch，自动备份 bbb5c1a / b545dfe 仅本会话所有，保持不动。
- 交付按 typecheck / build / diff 与聚焦人物检查；不新增 / 修改测试，不运行 Vitest / Playwright 测试套件。旧人物 / 版本截图断言可能过期，留待授权批次；自然长局、四 / 八向人物和独立受伤 / 死亡动作未制作。本次授权包含提交、推送与创建 PR，不包含合并。

- 本体最终检查：typecheck / build / diff 通过（126 模块，保留既有大 chunk 提示）；受控观察吟唱 12–15、释放 16–19、行走 4–11，48 帧人物纹理加载。skillTextureLoaded / skillBridgePresent / skillEventFieldPresent 均为 false，技能图集网络请求 0；页面 error / warn 为空，临时页面与 5190 服务关闭。记录 output/mage-delivery-scope-check.json 与人物截图。

## 元素法师技能素材交接（v161，2026-11-01）

- 按用户要求独立于人物提交交付：29 帧技能图集、源处理 / 色板 / 锚点记录、重建脚本和离线 HTML / GIF；未接入正式技能运行时。人物提交为 0b4a788（v160）。
- MageVfx 只保留为未启用采样器，使用模块自有 MageVisualEvent / MageVfxView 契约；没有在 Core 增加事件字段，也没有 Scene 加载 / 注册 / 调用或 draw / PixelPainter 改动。交接文档列明真实落点记录、轮盘颜色、雷印 / 麻痹、霜牢 / 冻结、残影和生命周期的后续责任。
- 正式图 288×240、29 帧、13 色、二值 alpha，哈希 7dedc4979f68c8ff22c2cfc9f95b18b06e63e240aecc4d2c58da7a23f7755adb；源概念 / 提示词保持上游原样。离线图为编排展示，不作为技能接入证据。
- 两次提交完成后共同推送 origin 并向上游 main 创建一个 PR；授权不包含合并。检查与最终 PR 状态以实际 Git / GitHub 记录为准，不新增 / 修改测试，不运行 Vitest / Playwright 测试套件。

- 技能交接最终检查：重建 / 90 帧离线预览成功，typecheck / build / diff 通过（126 模块，仅既有大 chunk 提示）。正式入口未导入技能采样器，所有 Core / draw / PixelPainter 相对最新上游无差异；人物单独提交已确认技能纹理未加载、网络请求 0。没有扩大技能接入或测试范围。

## 元素法师法杖面板与脚底经验条（v162，2026-11-01）

- 分支 `feat/mage-staff-panel`，从 main `9a3d860`（v159）创建。用户要求参考射手的导弹武器面板，为元素法师做对应面板，并在角色脚底增加经验条。
- C 面板：复用 `stat-weapon` / `weapon-progress` / `weapon-stats` 结构，右侧新增「元素法杖」区；显示法杖 Lv/经验、当前元素、套装、轮盘、法阵直伤、状态/反应基准、法阵半径、已掌握反应、棱镜/回响/分影/反应 ICD/护咒壁充能，以及折叠的成长规则与当前强化列表。左栏删除重复的法杖等级/轮盘/套装/强化行。
- 排版：法阵轮盘与已掌握反应用通栏行；状态区加 `mage-status` 单列网格，长值不再挤压标签。新增少量 CSS（`.row.wide`、`#stat-special-status-list.mage-status`）。
- 脚底 HUD：按激光资源条样式自上而下重排为「冲刺点（y+12）→ 常驻施法条（y+16，18px 与经验条等长、3px 厚度沿用原读条）→ 法杖经验条（y+20，18×1）→ 三格元素轮盘（y+22）」；删除护咒壁脚底充能格，改为面板内 `mageCharge/3`。经验条由 18×2 减薄为 1px，后续按激光顺序重排、施法条常驻。
- 法杖经验：Lv3/Lv6 待选元素期间不再暂停法杖经验；一波内连续触发时把后续元素选择放入 `mageElementPickQueue`，休整依次处理。
- 元素棱镜：卡面与 C 面板补全 A/B 特化数值；表现改为悬浮水晶 + 短刻线 + 折射光束（A 两条、B 一条）；光束外晕用记录元素、核心用当前元素，C 面板显示「冰→火」。
- 咏唱调律：移除「状态持续时间 +1 秒」，先改为站定伤害 +15%，v163 再改为法阵直伤 +10%；施法速度 +4% 保留。
- 验证：typecheck / build 通过；受控截图与经验续涨、元素排队、棱镜 A/B 光束、调律直伤检查见下；未运行 Vitest/Playwright 套件。

## 移除法师站定施法（v163，2026-11-01）

- 本版覆盖 v162 记录中的站定倍率与咏唱调律口径；v162 的 UI/棱镜/经验队列内容保留。
- 用户裁定删除「前摇最后 40% 静止 → 本发 ×1.5」的站定设定。移除 `mageIsSteady`、`mageLastMoveAt`/`magePrevX`/`magePrevY` 追踪、`steadyDamageMul`/`steadyHoldRatio`，`detonate` 不再接收 steady；法阵圆环固定紫色，脚下施法条保留常驻但只显示施法进度，不再画急停线或青色站定反馈。
- 补偿（用户选「折入并控节奏」）：`elementBaseMul` 0.9 → 1.35，原站定 1.5× 折入基准；施法周期 0.75 → 0.80 秒（前摇 0.45→0.48、间隔 0.30→0.32，`castCycle` 归一化值仍为 0.75）。站桩约 −6%，移动约 +40%。C 面板「施法速度」改为显示实际次数（默认 1.25 次/秒，带调律 1.30），移除「站定倍率」行与规则中的站定描述。
- 咏唱调律：站定伤害 +15% 失效，第二段改为法阵直伤 +10%（覆盖本体/回响/分影/折射直伤，`mageDirectDamageMul`）；施法速度 +4% 保留。
- 教程/入口：法师教程第 3 步由「站定施法」改为「元素法阵（一次命中至少 2 个目标）」，`detonate` 的教学条件去掉 steady；主界面副标题「范围 · 站定增伤」→「范围 · 元素反应」，教程按钮「站定施法」→「法阵命中」。
- 验证：typecheck / build 通过；受控 e2e 法师教程第 3 步 0.5 秒完成；C 面板无站定字样、调律文案含「法阵直伤 +10%」；调律前后同条件直伤 45→49；两次施法间隔约 0.833 秒。未运行 Vitest/Playwright 套件；v159 A/B 数据基于旧站定/旧调律，未重跑；移除字段若被 parity/快照引用，留待授权测试批次统一更新。

## 元素法师素材接入与反应表现（v164，2026-11-01）

- 合并 origin/main 的 PR #230（1ad2db8）：保留 v160 魔女人物与 v161 VFX 素材条目；本分支原 v160/v161 顺延为 v162/v163，解决 CHANGELOG / migration / changelog.ts 冲突。
- 人物：GameScene 的 MageCharacter 加载 48 帧魔女帽人物；技能 VFX：MageVfx 加载 29 帧图集，Scene 在固定步后 capture（含每渲染观察暂停 / 重置），draw 分层调用 drawCast / drawImpacts / drawEnemy / drawPrism；缺图回退程序化表现。
- Core 新增只读 mageVisualEvents（body / echo / refract / shadow / burst），每个固定步换新数组；事件只记录实际元素、落点与半径，不改变伤害、索敌、经验、随机数或反应预算。法阵贴图只垫在精确范围圈下方。
- 六反应数字：FloatingText / HitOptions 增加 reactionId；reactionDamage 按配对元素写入；draw 使用 16/14/12/12 四层配色（前元素外圈、反应强调色、落影、后元素主体）。反应名使用同一套 from/top 配色，字号 12/11（旧 13/12）。
- 裂焰：主目标与溅射各推 burst 表现事件；MageVfx 火焰爆发 + 粒子 / 震屏，主目标 burst 半径 34、溅射 18。
- 休整统计：GameCore 新增 mageDmgBy 与波次快照，记录本体 / 回响 / 折射 / 分影 / 碎裂与六反应的实际 effectiveHpLoss；showRestBar 追加两行细分，不并入通用 dmgBy，避免总分翻倍。
- 验证：typecheck / build 通过；受控截图 output/mage-vfx-integration.png（魔女 + 技能 VFX）、output/reaction-styles.png（六反应数字 / 字标 + 棱镜素材）、output/blaze-reaction.png、output/mage-rest-stats.png；人物与技能图集纹理均加载。未运行 Vitest/Playwright；v159 A/B 数据未重跑；新增 Core 字段可能使 parity 快照过期，留待授权测试批次。

## 旧天赋清理、作弊面板与 UI 修正（v165，2026-11-01）

- 用户要求删除老版本天赋及对应图鉴：`src/game/data/talents/legacy.ts` 的 39 张旧表通用卡全部清空，`mage.ts` 的 14 张退役法师卡删除；`UPGRADES` 不再包含它们，图鉴派生条目与 DevPanel 旧表分组同步消失。保留空 `LEGACY_UPGRADES` / `DMG_POOL` 导出，供历史 parity 与熔炉调用链编译；`CodexStore` 不删除、不覆盖旧存档中的已解锁键。
- 作弊面板：原先无论职业都显示射手武器阶段。现按职业显示：射手保留强化弹/激光/导弹阶段选择，法师新增法杖 Lv1–12 选择并调用 `devSetStaffLevel` 重建元素与普通池；`mageStaffLevel` 纳入面板刷新签名。移除旧表分组。
- 表现与命名：普通元素伤害数字按元素色染色（火/冰/雷）；元素棱镜素材放大到 2×（底边贴地，折射光束起点同步）；法师史诗卡「缺失反应」显示名改为「三环共鸣」，描述改为补全所选三元素之间最后一条配对反应。
- 施法条：去掉 3px 半透明外框与内槽，只保留 18×1 底槽和进度线（v165 用户要求）。
- 死亡总结：底部按钮从居中 flex 改为与上方 `.over-grid` 同宽的两列 grid，左右按钮分别对齐两列卡片中轴；窄屏改为单列。
- 前摇/打断口径：站定删除后仍有 0.48 秒前摇；前 0.15 秒抬手可被受击或冲刺打断，后 0.33 秒收束不可打断。本次删除的是站定伤害加成，不是前摇或打断。
- 验证：typecheck / build 通过；受控截图检查作弊面板法师法杖行、死亡总结按钮对齐、1px 施法条与图鉴无旧卡。旧表/退役卡的 parity 与图鉴计数断言会过期，未运行 Vitest/Playwright，留待授权测试批次。

## 后期首领生命翻倍成长（v167，2026-11-01）

- 用户要求修改前同步上游，并使用 gh 提 PR。已 fetch origin / upstream，确认旧 PR #222 已合并；从最新 upstream/main 9fb7bd8（v166，PR #232）新建 codex/boss-hp-doubling。工作区干净；两个已有 autostash 不属于本轮，保留原样。
- 最终要求为第 10 波保持不变，只增强后两次：W10 仍 4,192，W20 改为 32,000，W30 为 64,000，W40 起每 10 波继续翻倍。此前提高 W10 的选项已被用户后续指令覆盖。
- data/boss.ts 的 BOSS_HP_GROWTH 集中配置起点 / 基准 / 间隔 / 倍率；EnemySystem 仅为 boss_three 传入可选 boss 生成标记，EnemyStatSources 在同一 StatModel 管线内选择 W20+ 独立 HP，并跳过普通波次及射手额外生命乘区，避免破坏实际两倍关系。普通敌人 / 精英 / W10 路径的乘法次序与 RNG 不变；攻击 / 护甲 / DR / 技能 / 掉落均保持。
- 图鉴提示、Boss 数值表、怪物数值和接口指南同步，双端日志 v167。既有 W20+ Boss 生命 / 生成上下文断言可能过期，提交信息同步留痕；按 2026-10-29 裁定不新增 / 修改测试或基线，不运行 Vitest / Playwright。
- 验证：typecheck / build 通过（135 模块，保留既有 Vite 大 chunk 提示）。通过 Vite SSR 调用实际 resolveEnemySpawnStats 与 resolveDifficulty，核对射手 / 法师 / 战士 W10 / 20 / 30 / 40 的生命均为 4,192 / 32,000 / 64,000 / 128,000，攻击和速度沿原路径。临时 SSR 服务已关闭；这是生成数值核对，不是自然战斗 TTK / 平衡验收。差异检查通过，更新日志保留仓库既有混合换行，仅新增段落使用匹配的 LF。

## 元素使更名、4 段轮盘与法杖作弊配装（v171，2026-11-01）

- 展示层：法师 `arcane` 分支的「元素法杖」统一改为「元素使」，覆盖武器选择、C 面板标题、结算称呼、图鉴武器资料与 DevPanel 标签；内部 `mageWeapon === "arcane"`、法杖等级/轮盘/六反应机制不变。父职业仍显示「法师」，因为同职业还有「坍缩领域」分支。
- 作弊面板：用户反馈切换法杖等级时无法获得对应能力/元素。`devSetStaffLevel` 现在按目标等级重建默认火→冰→雷元素、套装与全部反应，并按等级补齐普通/稀有/史诗/终极强化（Lv2 normal、Lv4 prism、Lv5 echo+tempo、Lv7–9 epic、Lv10–12 ultimate）；切换时清空棱镜/回响/分影/护盾/施法瞬态。该路径仅 DEV 使用，正式随机抽取不变。
- C 面板「当前强化」计数分母改为 `max(9, 当前条目数)`，DEV 全开会显示 11/11，正式流程仍是 9/9。
- C 面板行：删除「元素套装 / 元素轮盘」两行，合并为「本局元素反应路径：火→冰→雷 · 0/4」，不再显示「元素套装」四字；套装仍由前两个元素按正式规则决定。
- 轮盘节奏：用户选定「4 段条 + 棱镜跟 4 下」。`MAGE_CASTS_PER_ELEMENT` 3→4，元素与棱镜统一跟随第 4 次成功施法；六反应触发条件、伤害、ICD 与随机池不变。脚底删除三点轮盘，`draw.ts` 改为 18×1 的 4 段相位条：已完成段用当前元素色，正在施法段用白色，段间 1px 深色分隔；法杖经验条仍在下方 y+20。C 面板轮盘规则、棱镜卡面/规则、图鉴动态文案与注释同步为 4 次。
- 作弊面板输入：下拉框不再对 WASD 调用 stopPropagation，选择后自动 blur；聚焦 select 或点击应用后实测角色都能移动，修复“切等级后无法移动”的焦点问题。
- 自由配装：元素使分支新增元素 3 选 N、当前轮盘、A/B 套装、六反应与 11 项法杖强化的逐项复选框，另有「全开」「清空强化/反应」；元素变更后同步当前元素下拉并清理瞬态；等级预设仍保留。
- 棱镜：生成位置从角色位置改为本次法阵落点；`createPrism` 使用 `core.castX/castY`。绘制加入 0.32 秒淡入 + 从上方约 10px 下落到地面（ease-out cubic），asset 与程序化回退共用；测试态 `t>maxT` 视为已落地。
- C 面板「当前强化」：新增「本局元素」（选择等级）、「已领悟反应」（解锁等级 + 关系 + 完整说明）与「法杖强化」三段；新增 `mageElementPickLevels` / `mageReactionUnlockLevels` 记录正常玩法选择/解锁时机（DEV 配装显示 DEV）。棱镜状态新增「棱镜特化」行，棱镜卡面追加当前套装说明；A/B 目标数已受控验证为 A=2、B=1。
- 验证：typecheck / build 通过；受控 e2e 依次切换 Lv1/3/6/9/12，确认元素从火→火冰→火冰雷、套装/三反应建立、强化数量与等级对应；自由配装 UI 可勾选冰元素/急淬/咏唱调律、切换 B 套装并「全开」；选中态与点击应用后按 W 均能移动；棱镜生成时 `prism.x/y === castX/castY`；开始页按钮、教程入口、图鉴与 C 面板标题均显示「元素使」。4 段条受控截图确认 1/4–3/4 分段与元素色填充、第 4 次后切元素并生成棱镜。未运行 Vitest/Playwright；既有按 3 次轮盘编写的测试断言会过期，留待授权测试批次统一更新。

## 休整面板与作弊配装同步修复（v172，2026-11-01）

- 现象：休整的元素选择/天赋面板打开时，用作弊面板提前勾选元素或切换法杖等级，旧面板不会刷新。例如面板仍显示「元素·雷」，点击时 `chooseMageElement` 因雷已在 `mageElements` 中返回 false；`mageElementPickPending` 一直保留，元素卡与后续天赋卡都点不动，下一波也被拦住。
- 根因：`devSetStaffLevel` 会清空待选、自由配装会直接改 `mageElements`，但都没有同步已经打开的 `bpMode='level'` / `slots`；`chooseSlot` 的元素待选分支失败时静默返回 false。
- 修复：`DevPanel` 在法杖等级应用、元素勾选与「全开」后调用 `resyncMagePanel`：清理没有候选的元素待选与队列；若升级面板已打开则重开，有待选显示元素卡，否则显示普通天赋卡，两者都没有则收起并回休整栏。
- 验证：先用受控 e2e 复现原死锁（`pending='third'` + 已持有雷，点击连续返回 false）；再通过真实 DevPanel 勾选雷元素，面板从「元素·雷」刷新为「速咏 / 广域符印 / 镜像」，点击「速咏」成功消耗天赋次数并收起面板。typecheck / build 通过；未运行 Vitest/Playwright 测试套件。

## 元素使四段施法条等宽（v174，2026-11-01）

- 现象：脚底 4 段施法条各段宽度不一致。原因是条宽 18px 无法被 4 整除，刻度取整落在 5/9/14px，实际段宽为 5/4/5/4px。
- 修复：施法条与法杖经验条同步从 18px 改为 20px，每段固定 5px；仍保持两条等长，y+16 / y+20 位置不变。
- 验证：受控截图检查 1/4、2/4、3/4 段宽一致；typecheck / build 通过。未运行 Vitest/Playwright 测试套件。

## 灼烧提前击杀仍计入施法进度（v175，2026-11-01）

- 现象：火元素选择开局时，目标被灼烧在本次施法前摇/收束期间提前击杀，法阵落到空点；`detonate` 因 `hits <= 0` 提前返回，`advanceWheel`、法杖经验、护咒壁充能和棱镜生成都不执行。
- 修复：删除该提前返回。只有锁定目标才会起手；完成施法即视为成功，目标被 DoT 提前击杀也推进 4 段进度、轮盘、棱镜、法杖经验与护咒壁充能。无目标、空放和打断仍不推进。
- 同步 C 面板「法杖经验」与规则文档：从“实际命中至少 1 个敌人”改为“锁定目标并完成施法”。
- 验证：受控 e2e 复现目标在前摇中死亡，修复后 `mageCastsInPhase` 0→1、`mageStaffXp` 0→1；无敌人时不产生施法。typecheck / build 通过；未运行 Vitest/Playwright 测试套件，旧命中口径断言需在授权批次更新。

## 音频设置与音量保存（v188，2026-11-04）

- 从已更新的 `upstream/main`（`f7baf8c`，v187）创建 `codex/audio-settings`，使用独立 worktree `E:/AllProjects/pixel-rogue-audio-settings`，通过 Junction 复用现有依赖。原工作区分支与两个 autostash 保留原样。
- 设置：开始界面和暂停菜单共用设置入口，新增独立音频面板，提供 0–100% 总音量 / 音效音量、静音、试听与恢复默认；默认均为 100%，保留原有素材及各声音的相对响度。触屏操作入口移到设置菜单，避免覆盖音频入口。
- 音频：`AudioService` 的合成提示音、领域采样及领域环境声均经过音效 → 总音量总线，修改实时影响正在播放的声音；静音或任一音量归零停止领域声音并取消待播提示。既有 `M` 通过同一 setter 更新并保存静音状态，取消静音不重置音量。
- 保存：`AudioSettings` 使用独立 `pixelrogue_audio` v1 记录，刷新、重开局保留；校验版本、类型和有限范围，读取失败回退默认且不自动覆盖原值，存储不可用时面板提示并保持本次调整有效。音频面板独立管理 DOM，支持方向键滑条、Tab 焦点循环与 Esc 逐层返回，关闭/重置/销毁时清理面板。
- 验证：`npm run typecheck`、`npm run build` 与 `git diff --check` 通过；保留 Vite 大 chunk 提示。通过浏览器 UI 受控检查入口、65% / 41% + 静音刷新后保留、方向键 40→41、恢复默认、零音量禁用试听、M 静音状态与 Esc 返回；试听操作后未捕获浏览器 warning/error。桌面与窄窗口检查面板显示和滚动，截图在忽略目录 `output/audio-settings-desktop.png`。
- 按项目裁定未新增/修改测试、未运行 Vitest / Playwright 套件。`tests/browser/touch.spec.ts` 仍假定点击暂停设置直接打开摇杆面板，现需先经通用菜单；旧入口/文案断言留待授权测试批次更新。未进行真实触屏设备操作、自然战斗试听或设备扬声器/耳机听感验收。

## 精英践踏击退平滑化（v189，2026-12-19，Issue #246）

- 现象：太刀贴身打岩石巨兽精英时，践踏命中的瞬间角色像被"传送"约 80px，方向还显得随机。排查报告（`output/issue-246-investigation-2026-12-19.md`）确认根因是 `EnemyBehaviors.hit()` 的 knock 分支对玩家坐标做单帧硬写入（`p.x/p.y` 直接加 80px），不是震屏或相机错觉；贴身时方向由亚像素偏移主导。
- 方案：按调研方案 2（平滑击退）+ 方案 3（贴身方向稳定）实现，不改 0.7s 前摇、R80 判定半径、6s 冷却与伤害结算；击退总位移保持 80px。
- 实现：
  - `data/knockback.ts` 新增 `PLAYER_KNOCK_TIME = 0.15`（0.12–0.18s 区间中值）与 `PLAYER_KNOCK_MIN_DIR_DIST = 16`。
  - `EnemyBehaviors.hit()` 不再写坐标：距离 ≥ 阈值时按玩家相对方向登记击退；贴身（< 16px）时回退用施法瞬间锁定的角度（stomp 调用点传入 `a.angle`），消除方向随机。仅 stomp 传 knock>0，其余技能路径不受影响。
  - `PlayerSystem.applyPlayerKnock` 登记初速（2 × 距离 ÷ 时长），`updatePlayer` 在移动后、世界边界 clamp 前按剩余时间线性衰减推进（梯形中点采样，60Hz 下 9 帧积分总位移恰为 80px）；击退位移不计入居合「势」。
  - `GameCore` 新增 `playerKnockT / playerKnockVx / playerKnockVy` 运行状态，按 dodgeBoostT / contactKnockCd 先例放 GameCore 并在 `resetGame` 显式清零：不进 Player 实体，parity JSON 形状与 `RuntimeStateProtection` 白名单均无需变动。
  - Boss 三首巨兽的践踏本就无击退（`hitPlayer` 无 knock 参数），不在本次范围。
- 测试影响评估：parity 严格对照仅波次 1/3（slime/bat 全中性；brute 精英波 4 起出现，践踏路径不在对照内），上游 v8 无 stomp/knock 代码；本次改动无既有断言过期，未改任何测试基线。`node scripts/audit-combat-contracts.mjs` 无错误，`docs/combat-coverage.md` 无需刷新（damagePlayer 调用的 type/form/skillId 未变）。
- 验证：便携 Node 22.22.2 下 `npm run typecheck`、`npm run build` 通过（保留既有 Vite 大 chunk 提示）；combat 契约审计通过。未运行 Vitest / Playwright（按 2026-10-29 验证标准）；未做实机试玩，击退手感（0.15s 时长、贴身方向回退）需自然玩法验收，必要时在 #246 回帖调整数值。

## WP-07 30 波标准通关 + 无尽模式 + A+C 透明平衡架构（v196，2026-12-21）

- 分支：`feat/wp-07-victory-balance`（自 `feat/wp-06-audio-system@6a7cf19` 切出；保留工作区既有未提交改动 `src/game/data/domainNumberArt.ts` 与未跟踪文档 `docs/steam-release-plan.md`）。`openspec/` 未初始化，按 `spec-workflow` 路线 A 复用用户需求与 `docs/steam-release-plan.md` WP-07 作为 Brief，单 Agent 实施。
- 战斗契约核对（`pixel-rogue-combat`）：
  1. **来源与解析**：移除 `src/game/data/difficulty.ts` 中默认启用的 5% 隐蔽属性品质 DR 与 `prof === "shooter"` 职业双标黑箱；`resolveDifficulty(wave, qualityScore, { tier, fateTax })` 全职业 7 武器统一。`EnemySystem` / `EnemyStatSources` 新增 `eliteHpMul`、`speedMul` 与按阶层覆盖的 `eliteAffixFrom`；W20+ 首领继续绕过 `hpMul`，保持 `BOSS_HP_GROWTH` 独立翻倍。
  2. **方案 A（深渊狂潮 W21–W30，W31+ 封顶维持）**：`ABYSS_RULES` 线性斜坡（`ramp(wave, 20, 30)`）：基础韧性 `0→15%`（取代原射手专属 32% DR）、生命 `0→+25%`、攻击 `0→+25%`、护甲 `0→+10`、经验补偿 `0→+15%`、深渊腐化（`healingDecay`）`0→30%`（治疗/吸血效率 `1.0→0.70`）。
  3. **方案 C（Tier 0–5 + 命运税）**：`DIFFICULTY_TIERS` 定义 T0 标准 ~ T5 绝境（攻血甲速、精英生命与词缀起始波次 T2+ 提前至 W4、固有韧性 T3–T5 为 4%/8%/12%、深渊腐化加深至最低 50% 效率）。`fateTax === false` 时 `qualityScore` 完全不生效；勾选后正向偏离按 `FATE_TAX_RULES` 转化为透明的 DR（≤12%）/ HP（≤+35%）/ ATK（≤+20%），预留 `FATE_TAX_REWARD_BONUS = 0.35`（供 WP-09 局外残片消费）。
  4. **百分比伤害上限对齐**：复核 `src/game/data/specialShot.ts` 的 `HP_DAMAGE_CAP_MUL`（原 `2`）与 `src/game/data/combatBalance.ts` 的 `DOMAIN_DAMAGE.currentHpCap`（`1`），将 `HP_DAMAGE_CAP_MUL` 调整为 `1` 并同步 `SPECIAL_UPGRADES` 两条说明文案（动态插值）；双升级叠加仍上限 `2×` 强化弹伤害，公式零内联。
  5. **治疗/吸血效率衰减接线（不改 `p.lifesteal` / `p.regen` 原值、零 RNG 变更）**：`CombatSystem.currentHealingEfficiency(core)` 复用 `resolveHealingEfficiency(wave, difficultyTier)`；已接入 `CombatSystem.hurtEnemy` 吸血、`PlayerSystem` 生命回复、`ProgressionSystem` 血瓶与宝箱回血、`LaserSystem`（含 `healBudget` 每秒上限）、`MissileCombat`（含 `budget` 每秒上限）、`DomainSystem`（主爆发吸血 / 质量虹吸 / `domainHealingCap`）、`AttackSystem` 刃轮与 `WarriorSystem` 流/连斩回血。升级 `maxHp` 同步、`AttributeSystem` 选生命保比例及 `OnAcquireEffects` 一次性获得效果不属于持续续航，明确不衰减。
  6. **30 波通关与无尽闭环**：`WaveSystem.enterRest()` 在同步图鉴后、W30 且 `!endlessMode && !victory` 时调用 `GameCore.triggerVictory()`；胜利界面复用 `#ov-over` 扩展 `.is-victory` 金色通关态与 `victoryCue()` / `victory` BGM 场景，提供「继续无尽模式 (W31+)」「再来一局 [R]」「返回主界面」。点击无尽后经 `continueEndless()` → `view.endless()` → `enterRest()` 平滑进入 W30 休整/W31；无尽阵亡保留 `victory: true` 并通过 `StorageService.replaceByTimestamp()` 原地更新该局 v2 战绩（真实 `difficulty` + 最终波次），避免重复记录。`GameCore.resetGame()` 默认清理 `difficultyTier / fateTax / victory / endlessMode / qualityScore / runRecordTimestamp`；`startGame()` / `R` 键 / `再来一局` 默认沿用当前难度与命运税选择。
  7. **开局与局内透明展示**：`#ov-prof-pick` 新增紧凑难度阶层 T0–T5 与命运税开关，`[data-diff-badge]` 在武器选择页只读回显；波次开场飘字与 `RestAndLevelUI` 预告强化 W21 深渊开启与 W30 终极首领战并随阶层显示 `带词缀`；`StatsPanelUI` 英雄顶栏、续航区与局内信息区透明展示阶层、命运税、深渊韧性与腐化/治疗效率，标准局 W1–20 不再出现「减伤 1%」负反馈徽章。
- 验证：
  - `node scripts/audit-combat-contracts.mjs` 通过（`attackProfiles: 71`, `classifiedCalls: 38`, `hpSubtractionSites: 2`, `monsterConfigs: 17`, `enemyCodexEntries: 18`, `configsWithoutCodex: []`, `errors: []`）。受击调用点 `type/form/skillId` 与扣血位置未变，`docs/combat-coverage.md` 无需刷新。
  - `npm run typecheck` 通过。
  - `npm run build` 通过（162 modules，保留既有 >500 kB chunk 提醒）。
  - `git diff --check` 通过（exit 0；`difficulty.ts` / `AudioService.ts` / `domainNumberArt.ts` 有 Git LF→CRLF 提示）。
- 测试基线影响：
  - `resolveDifficulty` 签名由 `(prof, wave, qualityScore)` 改为 `(wave, qualityScore, { tier, fateTax })`；移除 `difficultyProfile` 与射手专属 32% / 5% 品质 DR。
  - `HP_DAMAGE_CAP_MUL` 由 `2` 改为 `1`；W21+ 全职业应用深渊韧性、攻血甲与治疗/吸血衰减。
  - `WaveSystem.enterRest()` 在 W30 默认触发胜利结算而非直接进 W31；`RunRecord` v2 写入真实 `difficulty` 与 `victory`。
  - 按 2026-10-29 验证标准未运行 Vitest / Playwright、未新增或修改测试基线；上述旧签名/旧数值断言留待用户授权的测试批次统一处理。未进行实机自然试玩、W30 通关→无尽切换视觉截图验收与 7 武器数值压测；暂未提交或推送。
- 后续用户授权 Playwright / 浏览器核验与修复（2026-12-21）：
  - **修复 1（新手教程吞难度选择）**：`TutorialSystem.startTutorial()` 原先无参调用 `resetGame(...)` 会把首次游玩玩家已选的 `difficultyTier / fateTax` 重置为 `0 / false`；现改为在 `startTutorial()` 与 `finishTutorial()` 显式透传 `this.difficultyTier, this.fateTax`（全仓共 3 处 `resetGame` 调用点均已核对）。
  - **修复 2（`#btn-endless.hidden` 特异性）**：`base.css` 的 `.btn { display: inline-flex }` 压过了通用 `.hidden`，导致普通/无尽阵亡结算时「继续无尽模式」按钮仍然可见；已在 `src/styles/game-over.css` 补 `#btn-endless.hidden { display: none !important; }`（与 `#bp-next.hidden` 同模式）。
  - **Playwright（Chrome headless，1280×720，`http://127.0.0.1:5173` `e2e` 模式）**：脚本 `verify-wp07.mjs` 全项断言通过且零 console error/warning：职业页 `T2 苦难 + 命运税 +35%` 无滚动溢出（`407/407`, `1076/1076`）、武器页徽章回显、首次教程跳过后保留 `T2/fateTax`、W21 深渊开启预告（`韧性 4% / 腐化 4%`）、W30 终极首领预告（`韧性 17% / 腐化 38% / 标准通关战`）、`enterRest()` 触发 W30 金色胜利结算（三按钮可见、记录 `v:2, w:30, difficulty:2, victory:true`）、点击「继续无尽模式」进入 W30 休整/W31 预告（`attrPicks=1`、`endlessMode=true`）、模拟 W34 无尽阵亡（`#btn-endless` 隐藏、显示 `已通关 W30 · 无尽第 34 波`、战绩条数保持 `1` 且原地更新为 `w:34, victory:true, difficulty:2`）、`R` 键重开保留 `T2/fateTax` 且清理 `victory/endlessMode/qualityScore`、`resetGame()` 无参彻底归零；并已逐张目视复核 6 张截图。
  - **未验证项**：完整 30 波自然战斗流程、7 武器 W21–30 实战平衡与治疗衰减体感，以及 Vitest 单元测试批次仍待后续安排。

### 2026-12-22 · WP-08 断点续玩现状核验与 Steam 蓝图跨 AI 交接快照

- 交接总文档：详见 [`docs/steam-release-plan.md`](steam-release-plan.md) 顶部「当前开发进度与跨 AI 交接清单（2026-12-22 快照）」与第六、七节。
- 当前分支与工作区状态：
  - `main` 位于 `ba469fe`（PR #286 已合入 `WP-01` ~ `WP-04`，v190–v193）；`WP-05`（v194，`480cddf`）与 `WP-06`（v195，`6a7cf19`）已在本地提交、暂未合入 `main`。
  - 当前工作分支为 `feat/wp-08-run-checkpoint`（HEAD 位于 `6a7cf19`），工作区同时包含**未提交的 `WP-07`（v196）与 `WP-08`（断点续玩）全部改动**，以及 3 个未跟踪文件（`docs/steam-release-plan.md`、`src/services/RunSaveService.ts`、`tests/run-save.test.ts`）。
- `WP-08` 已落地实现范围：
  - 新增 `src/services/RunSaveService.ts`（`pixelrogue_active_run_v1`，`v: 1`，经由 `SaveBackend` 持久化）。读写校验失败时保留原数据并记录 `lastError`，自动清理的例外见下文。快照包含 7 把武器的成长进度和休整面板待选内容。
  - `GameCore` / `WaveSystem` / `AttributeSystem` / `TalentSystem` 接入 `buildActiveRunSnapshot()` / `saveRunCheckpoint()` / `resumeSavedRun()` / `clearSavedRun()`。
  - `StartMenuUI` 接入 `#btn-continue`（「继续冒险」信息徽章 + 有存档时点「开始新游戏」二次确认防误删）；`RestAndLevelUI` 接入 `#rest-autosave-badge`（「已自动存档」/「存档失败」提示）。
  - 新增 `tests/run-save.test.ts` 覆盖读写时的坏档保护、存储失败回退、7 把武器的摘要格式化与其中 6 把的断点往返。
- 2026-12-22 前次交接记录的验证结果：
  - `node scripts/audit-combat-contracts.mjs` 通过（`attackProfiles: 71`, `classifiedCalls: 38`, `hpSubtractionSites: 2`, `monsterConfigs: 17`, `enemyCodexEntries: 18`, `configsWithoutCodex: []`, `errors: []`）。
  - `npm run typecheck` 通过。
  - `npm run build` 通过（163 modules）。
  - `git diff --check` 通过（exit 0）。
  - `npx vitest run tests/run-save.test.ts` 通过（**7/7 passed**）。

### 2026-12-22 · WP-08 策划交接与 v197 文档草案

- 本轮按用户要求仅更新文档。`CHANGELOG.md` 顶部已写 v197 草案，`src/game/data/changelog.ts` 仍为 v196。未提交、推送、切换分支或启动 WP-09。
- 从源码核对的玩家体验，尚未实机验收：
  - 正式新局在首次休整成功保存前没有本局断点。战斗中途退出，再次进入时从最近一次成功保存的休整点继续，需要重打中断的那一波。教程不写入断点。
  - 休整时选卡、刷新会更新快照。续玩应恢复当前候选、已用刷新次数和待选队列，避免重抽或重复发放获得时效果。第 30 波通关后选择无尽，在第 30 波休整时保存无尽状态。
  - 有有效断点时，主菜单提供「继续冒险」。点击「开始新游戏」后需在 4 秒内再次点击才能进入选人页，正式开局时才清理旧断点。
- **待处理的旧档丢失风险**：损坏或版本不兼容时，`getSummary()` 返回空，主菜单跳过覆盖确认。`GameCore.clearSavedRun()` 直接调用 `RunSaveService.clear()`，开新局、阵亡、胜利后返回主菜单都可能移除原档。建议验收标准为无法读取时保留原文并明确提示，正常有效断点仍按本局生命周期清理。本轮未改代码，未用真实存档复现。
- 本轮复核通过 `node scripts/audit-combat-contracts.mjs`（71 个声明、38 个受击调用、2 处扣血、零错误）、`npm run typecheck`、`npm run build`（163 个模块，保留既有大于 500 kB 的分块提醒）和 `git diff --check`。
- 前次 7/7 指用例数。按测试源码，摘要包含 7 把武器，独立存取往返覆盖其中 6 把，太刀仅验证了摘要及开新局清档。本轮未运行 Vitest、Playwright 或自然试玩。仍待核验首波休整提示、刷新续玩、待选卡保留和新局确认。

### 2026-12-22 · WP-08 v197 断点保护与选卡体验打磨

用户随后授权分工打磨，实际游玩由用户负责。三个专项分别核对存档、休整和首局流程，主会话统一修改工作区。已同步两份 v197 日志。下面是代码行为和验收预期，未做实机验收。

- **主菜单与暂停**。此前读档失败时自动清档仍可能删除原数据。现在 `clearSavedRun` 经 `clearIfValid` 先读取并校验，无档跳过，损坏或不兼容时保留数据并显示提示。仍保留显式 `clear` API，当前没有自助修复入口。暂停页提示首次存档时机、已保存的休整波次或异常风险。
- **教程**。此前手动练习跳过或完成会直接开启新局并清掉旧断点。主菜单练习现回主菜单，首次选人触发的引导仍按原职业、难度与命运税进入正式局。修复教程隐藏按钮被通用按钮样式覆盖的问题。
- **战报**。此前界面重新初始化会丢失基准，选卡等待也会计入本波用时。现在 `beginWaveReport` 记录开波基准，`enterRest` 首次调用 `finishWaveReport` 固定用时、击杀、承伤。v1 断点可选字段 `stats.waveResult` 持久化这三项，旧档缺字段时明确展示累计值。整局时钟、伤害统计和刷新规则不变。
- **通关**。此前 W30 已写战绩但退出结算页后可能恢复到 W29。现在通关后保存 `victory && !endlessMode` 及战绩时间戳，恢复时直接重建胜利页，跳过重复记账。选择无尽才处理 W30 休整奖励，选择结算返回则清理有效断点。若写入失败会给出提示，战绩和断点依然是两个独立存储键。
- **命运税**。`resolveAttrChoice` 供预览和选取共用，含祝福与领域值上限。开启挑战才显示税负变化，按下一波、实际品质偏离与 `resolveDifficulty` 预览生命、攻击和减伤，W20 起首领生命遵循 `BOSS_HP_GROWTH`。未调整掉率、伤害或敌人成长。此前选人及结算的「+35%」提示暂时撤下，保留 WP-09 奖励常量。依赖旧提示、手动教程自动开局或 W30 回退行为的断言需在授权测试批次复核。
- **交付检查**。战斗静态审计通过（71 个声明、38 个调用、2 处扣血、17 份配置、18 条图鉴，零错误）。`npm run typecheck`、`npm run build`（163 个模块，保留大分块提醒）、`git diff --check` 通过。未新增或运行 Vitest / Playwright，未切换分支、提交或推送。

### 2026-12-22 · v198 休整选卡与续玩一致性

- v196/v197 已整合到本地提交 `e3fba0a`。本阶段继续在同一工作分支处理 WP-08 的休整边界。
- 无候选时，原刷新命令会扣次数、写档并播放成功音。当前整组卡均从候选中排除，界面只读查询不耗随机数。抽不到卡或处于元素选择时命令返回 false。已有候选与已用刷新标记照旧恢复。
- 当天赋耗尽、属性点用光但仍有额度时，折算后原流程会跳过分配，读档却重新发卡。现在 `advanceRestChoices` 统一决定属性、元素、天赋、旧宝箱和报告的顺序，结清后不依赖 DOM 回调推进。新发候选在显示前保存，旧断点缺卡时同样处理。待选面板开启时不能开下一波。存档结构与每次折算 2 点的规则未改。
- 静态战斗审计零错误，类型检查与构建通过（163 模块，保留大分块提醒）。未运行 Vitest、Playwright 或实机试玩。依赖旧视图回调顺序、面板未关即强制开波或无候选仍刷新成功的断言留待授权批次复核。

### 2026-12-22 · v199 七武器成长、天赋前置与休整构筑

- **抽卡**。原本闪避率为零也能抽到「冷读」「滞空」，未学居合也能抽到只加成居合的「流·初」。现在通过 `req` 和 `requires` 约束新抽与刷新。改变候选范围及实际抽中概率，保留各档权重。旧档已拥有的天赋和已展示的候选不回收、不重抽。
- **强化弹**。属性闪避后，在途普通弹曾可抢走冷读的必暴。现在只有 `specialHit` 直击可消费冷读和余韵，各生效一次，穿透或齐射也只算下一次直击。赌命计时不变。余韵原有 1.3 倍移到 `CONDITIONAL_DAMAGE` 共用，去掉卡面无依据的 1.5 秒限制。v1 断点新增可选布尔值 `weapons.special.coldReadReady` 和 `aftertoneReady`，只在强化弹且已学对应天赋时恢复。旧档无字段时按未就绪处理，临时无敌与计时状态不保存。
- **战士**。太刀教程同时提供居合和流，正式局仍从空构筑开始。大剑跃击曾绕开连闪，第二格回充与进度条也漏算额外 1.2 秒。普通跃击落地前按实际路径触发连闪，原地只准备重斩，无穿敌返还。首次与后续回充、每敌 10% 返还（最多 30%）、脚下进度和属性面板共用 `dashRechargeSeconds`。两卡共存时均为每格 2.8 秒，第二格此前为 1.6 秒。三段斩独立计时，重斩准备不消耗自然计数。
- **说明与教学**。射手练习进度和完成条件共用同一判断，战士展示叠流或挥刀进度。激光聚焦、回充减免标明天赋要求，导弹按主爆炸有效轮数成长。元素使按锁定后完成施法获得经验，领域按形成爆发的实际生命损失判定。棱镜说明读取 6 秒、2 次与 60% / 80% 配置，明确本体和棱镜共用每目标一次反应机会，分影独立。未改法师伤害或经验规则。
- **复核**。已刷新 `docs/combat-coverage.md`。战斗审计 71 项声明、38 处受击调用、2 处扣血、零错误，类型检查、构建和 diff 检查通过。保留 Vite 大分块提醒。未跑 Vitest、Playwright 或实际游玩，抽卡与随机序列、冷读消费、跃击回充、旧版练习及断点字段相关断言留待授权测试批次复核。下一步体验观察见 Steam 计划顶部。

### 2026-12-22 · v200 清场结算与武器进度续玩

- **清场**。末只敌人在元素使前摇时倒下，过去可能先出报告再升杖，留下无法开启的元素选择。现在开始收球时清除敌弹与蛛网，等已锁定的施法、冲刺和跃击落地后再结算。通关后本帧不再推进拾取。数字键选卡一次即返回，避免天赋折算后同键又选属性。
- **经验**。成长徽记或普通宝箱溢出的 8 点经验、旧宝箱兜底和经验球共用升级结算。旧档若已满经验，在现有选择之后补结。战斗中的补偿血瓶仍落在脚下，收球和休整期间按原血瓶回复规则即时使用，避免断点早于拾取。
- **续玩**。v1 新增可选的 `weapons.mage.charge` 和 `weapons.warrior`，记录法杖充能、太刀积势与余量、连斩、大剑重斩计数、三段斩段位、护盾及其回充。恢复时按职业、前置和重算后的上限限制，保留正数的小数生命值。原地暂停和开波前仅在休整时追加保存。非胜利断点不得引用战绩时间戳。站位、地面道具、临时增益和在途动作仍不还原。战绩和断点仍为独立存储键。
- **复核**。战斗静态审计 71 项声明、38 处受击调用、2 处扣血、无错误。类型检查、构建（163 模块）与 diff 检查通过，保留 Vite 大分块提醒。未运行 Vitest、Playwright 或实机。溢出经验与血瓶、战后敌弹、休整存档次数和 v1 新字段涉及的旧断言待授权后统一复核。

### 2026-12-22 · v201 属性卡实得、武器单位与当前战斗状态

- **选卡**。沿用 `resolveAttrChoice` 和选择前后两份属性投影，卡面与读屏共用有效增量。例：射手吸血已有 7.3%，白卡祝福升绿标称 +3.8%，受 10% 上限限制，实得 +2.7%。比例类显示档位和选前选后数字。领域值、护甲保留小数。闪避达到 60% 仅停止出卡，暴击率按实际判定封顶 100%。领域师移速已达 124 时不再按法杖的 136 判定可选，旧断点已抽卡照常保留。
- **武器**。共用激光单束 DPS、回充与射程，导弹装填、半径与射程，法阵半径、前摇与间隔，领域布场间隔。卡面比较永久变化，属性面板按当前状态显示射手加速、战士常规挥砍及第四拍本体伤害与前摇。第四拍判断仍只用于本体，棱镜、分影和反应未改。激光吸血系数 0.3 移到 `LASER_DAMAGE`，各武器吸血和回复卡按下波腐化提示，属性页按当前波治疗效率显示。
- **文案**。补清普通弹与强化弹穿透、逆矢反击的例外、轮转首拍不顺延、不屈战魂免死后生命比例、真伤仍受最终难度韧性影响。未修改伤害、计时、属性上限、品质概率或命运税算法。
- **复核**。刷新覆盖清单，审计 71 项声明、38 处受击调用、2 处扣血、无错误。类型检查、构建（163 模块）、diff 检查通过。保留 Vite 大分块提醒。未跑 Vitest、Playwright 或试玩。领域满移速的候选集与随机序列、预览单位和旧天赋文案断言留待授权测试批次。

### 2026-12-22 · v202 精英保护判定与阵亡复盘

- **精英新星**。此前只按距离判定，冲刺中或刚受伤仍会被命中。现沿用其他招式的 `dashT` 与 `hurtCd` 保护，不改预警、半径、伤害、冷却和闪避规则。新星或自爆造成死亡后停止当帧敌人调度，避免结算后继续处理。
- **受击归因**。沿用 `attackProfiles`、首领招式名和图鉴键，命中时记波次、技能身份与贯雷跳电。敌弹只携带发射者种类和精英标识，原攻击快照不变，不给反伤增加活实体。死亡详情给出相应的躲避方法，最近三次改为中性受击来源，精英不再误标为同类普通怪。
- **续玩与统计**。v1 的可选 `stats.runRecentHits` 最多保留 5 次，校验时间、波次、伤害、怪物和技能身份。旧档缺失时不补造。DEV 回跳时过滤来自后续波次的受击。保留原承伤分类键与最高一击的最终修正前口径，标明总伤含溢出、法阵与反应分项为实际扣血。小额正伤害不再被当作未受击或无输出。
- **复核**。覆盖清单已刷新，战斗静态审计 71 项声明、38 处受击调用、2 处扣血、无错误，类型检查、构建（163 模块）与 diff 检查通过。保留 Vite 大分块提醒。未运行 Vitest、Playwright 或实机，精英无敌帧、敌弹字段、死亡页文本及 v1 受击记录相关断言留待授权批次。

### 2026-12-22 · v203 三首巨兽的危险预警与清场目标

- **招式与落点**。原吐息首发后撤掉扇形，后续两次判定仍会命中。现在普通和高对比模式都保留至最后一次判定，燃烧区独立计时。随从的生成与落点圈共用阶段、朝向、偏移、边界裁剪，贯雷跳电预警与命中共用导电随从筛选。未改随机序列、伤害和节奏。
- **首领血条**。固定位置补充施放中的招式、转阶段免伤和随从、硬直易伤与加速追击。首领先阵亡后按活随从数量提示清场，避免用名额 1 计算剩余进度。离线预览脚本补入吐息剩余次数，未重导素材。
- **复核**。覆盖清单已刷新，战斗静态审计 71 项声明、38 处受击调用、2 处扣血、无错误。类型检查、构建（163 模块）与 diff 检查通过，保留 Vite 大分块提醒。未运行 Vitest、Playwright 或试玩。旧 HUD 截图及文字相关断言留待授权批次。

### 2026-12-22 · v204 通关断点与输入保护

- **重开、选卡与开波**。原胜利结算页按 Ctrl+R 可能先触发 R 重开并清掉断点。现排除系统组合键、输入法合成与重复激活，保留单独修饰键改键和正常 R 重开。Phaser 在同帧可能重放队列，场景按原生事件对象去重，避免 F 在后一个事件打开报告后又被执行。按物理键记录首次按下时的键值，避免按住期间切换 Shift 后无法松开。
- **暂停**。窗口失焦和页面隐藏统一清理移动、冲刺与恢复倒数。暂停和属性页不接收预输入。3 秒倒数保留暂停按钮，底层卡片、休整、教程、触屏冲刺不可操作，转竖屏取消倒数。键盘暂停键直接恢复的既有语义保留。
- **焦点**。原生按钮与卡片消费自己的 Enter / 空格，长按不连过两次确认。图鉴、更新日志、选人选武器等弹层限制 Tab 并按 Esc 逐层返回，图鉴重绘后保留选中键盘焦点。
- **复核**。按本地 Phaser 4.2.1 源码复核队列和默认事件，战斗静态审计无错误，类型检查、构建（163 模块）和 diff 检查通过。保留 Vite 大分块提醒，未运行 Vitest、Playwright 或实机。失焦暂停、组合键、焦点、按键状态和倒数相关断言留待授权测试批次。

### 2026-12-22 · v205 普通怪与精英的危险边界

- **起手**。晶甲虫的 110px 是发起突进的距离门槛，原画线也用了 110px。移除重复的 length，按实际 80px 行程预告。眼魔凝视、水母放电与晶甲虫的圆头通道都把玩家半径计入半宽。掘地虫钻出恢复接触判定，改画双方半径之和，保留破土碎屑。
- **持续动作**。普通和高对比渲染共用圆头轮廓，水母放电维持固定方向和位置，音爆在仍可命中玩家时标出波前，蛛网生效后保留白色外缘。角兽冲锋中按当前位置、剩余时间、当前领域减速和墙距估算余程，硬直撤掉。践踏余波改为瞬时外缘和碎石。未改碰撞、伤害、控制或技能时长。
- **复核**。战斗静态审计 71 项声明、38 处受击调用、2 处扣血、无错误。类型检查、构建（163 模块）和 diff 检查通过，保留 Vite 大分块提醒。未运行 Vitest、Playwright、素材导出或实机。旧预警图像、晶甲虫配置字段的相关断言留待授权测试批次。

### 2026-12-22 · v206 难度、命运税与属性页波次

- **总韧性**。W21 开波原先只报深渊分量，W1–20 将合并值叫作契约韧性。现在开波与休整均用 resolveDifficulty 的 totalDr，在属性选择时另报命运税本身的额外减伤，保留两位百分比小数。以 T3、无命运税为例，W21 总韧性为 5.44%，并非深渊单独的 1.5%。
- **区分现在与下一波**。通用与领域属性页复用同一波次信息，战斗看本波，休整看下波，续航仍取玩家当前的治疗效率。首领本体生命按 resolveEnemySpawnStats 读取，起始移速按 spawnBoss 的覆盖值。W20 起生命税只影响随从，仍纳入选卡对比。未改难度和成长公式。
- **复核**。战斗静态审计无错误，类型检查、构建（163 模块）和 diff 检查通过。保留 Vite 大分块提醒。未运行 Vitest、Playwright 或试玩。旧提示文案、波次标题和属性行相关断言留待授权测试批次。

### 2026-12-22 · v207 多窗口断点、战绩与图鉴保护

- 复现条件来自源码复核。同一站点的 A 窗口停在 W4，B 窗口保存 W6 后，A 仍可在开波或阵亡时覆盖或删掉 W6。只比较时间戳也无法识别同毫秒换档。现在只在主菜单重新展示摘要时接受外部变化，开局、续玩、休整保存、战绩、图鉴、清档及无尽入口核对已读原文。写入失败不更新基准，坏档原样保留。
- 已检测到冲突时，旧窗口不会再保存战绩或累计图鉴。开波前首次遇到保存失败会留在报告，冲突状态下可明确选择「不存档继续」。暂停恢复后同步更新徽章。正式局选择天赋成功时即时登记，旧断点恢复也补登记所学天赋，不提前消费待记击杀。教程及直接授予不走选卡登记。
- Web 仍是单槽同步存储，读后写没有跨进程原子性，不能保证真正同时写入的顺序。未更改存档格式、抽取或战斗规则。README 同步续玩说明并移除旧熔炉描述。
- 已执行战斗契约审计（71 项声明、38 处受击调用、2 处扣血、17 项配置、18 条图鉴，零错误）、类型检查、生产构建（163 modules）和差异检查。构建仍有既有大分块提示。未运行 Vitest、浏览器、模拟或玩家验收。未修改基线，跨窗口、首次保存失败及即时图鉴同步的行为断言留待授权测试批次。

### 2026-12-22 · v208 通关战绩幂等登记与异常清档

- 旧表现。W30 战绩登记失败但断点保存成功时，刷新会丢失警告，直接退出会清掉唯一通关凭证。反过来，只有战绩成功时，重打旧休整点可能再次登记。死亡清档失败后还可重复续玩。
- v1 断点和 v2 战绩增加可选 runId，终局战绩另有可选 settled。新局使用独立标识，不消耗战斗随机数。旧档按已有战绩时间或存档时间生成兼容标识，只有引用、职业、武器、难度唯一匹配的旧通关战绩允许原位更新。旧数组格式和最近 50 条上限不变。
- 新行为。未登记成功的 W30 断点可恢复后重试，不提前发放 W30 休整奖励。继续无尽会重试原始成绩，仍失败可继续战斗，保留已写入的通关断点，不以无尽进度覆盖。退出时先补存再复位武器。条件清档失败后核对原文再尝试写空值，读取战绩能核实已结算时不再提供旧断点。战绩不可读时会明确提示无法核验，不擅自删档。存储完全不可用时无法保证落盘，两个键的写入并非原子事务。
- 已执行战斗静态审计（零错误）、类型检查、生产构建（163 modules）和差异检查。既有大分块警告仍在。未运行 Vitest、Playwright、模拟或实机验收。旧断点序列化、重试登记与异常清档提示相关断言留待授权测试批次，未改测试。
- 用户已确认开新分支 codex/wp-09-arena-tech 实施 WP-09。当前仍在 WP-08 分支收尾，授权限本地分阶段提交。

### 2026-12-22 · v209 休整情报与敌人图鉴

- 原情报只在主题首波提示保底，首领只写配额，图鉴仍取静态 wt。现在普通怪抽取和预告共用 ordinaryEnemyPool，沿用原顺序与权重。每个主题波按首个普通槽位展示必出怪，普通池新增敌人写「可能出现」并给走位提示。首领提示转阶段免伤与清随从。
- 图鉴入池权重取对应波次的 enemyWeight，不含保底。修正史莱姆、蝙蝠、角兽、词缀起始阶层、雷罚重新锁位与贯雷跳电说明。天赋发放与预告共用 isTalentWave，候选耗尽补偿共用 TALENT_FALLBACK_POINTS。未改概率、生成配额、节奏、属性点数量或战斗数值。
- 战斗契约审计零错误，刷新覆盖行号，类型检查、构建（163 modules）与差异检查通过。未运行 Vitest、浏览器或玩家验收。涉及下一波文案、图鉴数据和飘字的旧断言留待授权测试批次。

### 2026-12-22 · v210 七武器天赋链与构筑提示

- 原先按同槽最高层显示进度，激光的生存单卡会混入强化弹的闪避链，领域的禁锢又因跨槽被拆开。现在只将同职业、同武器、前置相连的相邻层级组成路线。按 15 个有效第二层入口归组，逐层核对已学卡，不凭最高层打勾。卡面与战报列出下一步，读屏同步前置与分支。
- 冷读与滞空共用一份任选前置名单。居合·迅与居合·极保留需居合的判定和原稀有度，去掉误导的顺序层级。射手、法师与战士使用相同的武器归属检查。图鉴、领域与其他武器的属性页共用展示档位与徽章。未改天赋效果、互斥、概率、存档键或学习门槛。
- 已通过契约静态审计、类型检查、生产构建（163 modules）和 diff 检查。未运行 Vitest、浏览器或实机验收。天赋层级元数据、图鉴颜色和结算显示的旧断言留待授权测试批次。

### 2026-12-22 · v211 七武器新手练习

- 冲刺后木桩可能偏离射程，贴墙时经验球可能立即吸附。现在按课次和当前位置朝场内摆放，木桩每步恢复生命且不触发接触受击。拾取仍走实际磁吸。强化弹练习只记命中，不再因阅读时自动攻击而随机升级。射手完成判定增加实际射程上界，保留六成下限及命中目标。太刀显示流与势，过关仍只要求叠流。
- 教程 v1 保留原键，新增按武器区分的射手、战士记录。旧职业完成标记仍有效。动作改键与 F/X 冲突时同步隐藏对应键帽。未改正式攻击、伤害、成长和存档清理规则。
- 战斗静态审计零错误，类型检查、生产构建（163 modules）与差异核对通过。教程初始摆位、射程、练习经验、旧提示相关断言留待授权测试批次，未运行 Vitest、浏览器或实机验收。

### 2026-12-22 · v212 WP-09 星渊残片、开局选择与失败补发

- 在用户批准的 codex/wp-09-arena-tech 分支从 bc51a58 继续。WaveSystem 只在实际收球完成后产生本波凭据，进入无尽、死亡和恢复界面不据波数补算。W3/10/20/30 发放 20/40/60/80 枚，命运税分别加 7/14/21/28。预告、休整与结算显示阶段奖励或已领总额。
- 通过 SaveBackend 新增独立科技档。TechStore 每次临写重读，单键同步保存余额与同局同波凭据，不改角色属性。断点 v1 可选 tech 快照区分已领和待发，续玩沿用原开局，旧档无机关。科技暂不可写时按同一 runId 重试，结算可将凭据存于 v2 战绩。回主菜单再发，到账后才清除战绩凭据。旧档无追溯奖励。
- 独立只读审查指出 W30 二次进入休整、故障后清档和多窗口覆盖风险。已按实际完成波次记账，避免误发开发跳过的阶段。局外领用记录保留最近 64 局。无比较写入原语时无法保证同时写入的原子性。若三处存储均不可写，不能保证关闭后补发，结算会提示。余额、价格与手感待实际游玩。
- 战斗契约静态审计 71/38/2 零错误，类型检查、生产构建（165 modules）与差异核对通过。未执行测试、模拟或浏览器验收。涉及断点摘要、命运税说明、战绩可选字段与结算提示的旧断言留待授权批次。

### 2026-12-22 · v213 WP-09 机关底座与秘境方尖碑

- 新增每局独立的 ArenaObjectSystem、A1 插件和只读绘制。玩家移动后按固定步更新。战斗中按普通波生成数或首领半血出现，暂停冻结，收球、死亡、胜利、回菜单和重置清理。占点与避险可自行取舍，不占怪物名额，无视时无惩罚。解锁入口待下阶段接入。
- 光环半径 48px，累计 3 秒，离圈每秒回退 0.5 秒。青金刻度与屏外符文显示状态。脉冲由 CombatSystem 施加纯控制，104px 内眩晕 1.2 秒和击退 18px，跳过首领、地下目标和木桩，不改 HP 与武器触发。发放 1 枚原有成长徽记。参数与边界见 Steam 计划第三节。
- 可受击插件已有玩家子弹和两类敌人冲锋接线，按同一弹体或同一次冲锋去重。A1 不可破坏，不拦截攻击。其他武器交互随 WP-10 可破坏节点补足。
- 刷新覆盖清单，战斗契约审计 72/38/2 零错误，类型检查、生产构建（169 modules）与差异核对通过。若存在攻击声明数量或画面相关旧断言，留待授权测试批次。未运行 Vitest、浏览器、模拟或实机试玩。

### 2026-12-22 · v214 WP-09 主菜单星渊科技树

- 新增主菜单残片余额、科技树、星渊残片及方尖碑像素图标。五个分支可用方向键或鼠标查看。A1 可消费 20 枚残片解锁，默认勾选。其余 16 个节点仅预览，未进入存档白名单、消费命令或战斗调度。价格、收益与已开放机关说明读取实际配置。
- 主菜单命令通过 GameCore 写入 TechStore，重复解锁不会重复扣款，纯净模式保留各项偏好。新冒险预览与续玩断点分别显示。科技档不可读时禁止购买，战绩不可核对时保留重试提示。Tab 走原模态路由，Esc 关闭并恢复入口焦点。
- 只读复核另发现普通阵亡时科技档与战绩都不可写可能删除唯一补发凭据，以及错误的阵亡当波凭据可能被接纳，下一阶段单独处理。
- 战斗契约审计 72/38/2 零错误，类型检查、生产构建（170 modules）与差异核对通过。未运行测试、浏览器或实机验收。主菜单节点、图标数量和续玩摘要相关断言留待授权测试批次，长文本与小尺寸只做源码核对。

### 2026-12-22 · v215 WP-09 阵亡凭据与无尽结算恢复

- 独立静态审查确认，W3 已清场但科技不可写，W4 阵亡且战绩也不可写时，原本会清除唯一的补发凭据。另一条路径是 W30 战绩未登记，继续无尽后阵亡仍可重进 W30。现保留 v208 的挑战期间保护，阵亡之后改为不可继续的终局记录。
- 借用原断点槽的 pending-defeat 类型暂存已验证的 v2 终局战绩。保留通关标志、原始登记时间和实际待发波次。主菜单分开重试，允许战绩先接收凭据，或残片先入账。已入账后仅重试战绩。累计幂等仍由科技档同局同波记录保证。战绩临写核对原文。空串战绩、错误版本、阵亡当波或无通关记录的 W30 凭据不能发奖或覆盖。
- 重开键和按钮不能直接替换临时结算。主菜单在替换前分别提示战绩与残片。全写失败时仅在原窗口且断点原文未变时保留可重试的临时状态，关闭窗口或同时写入的持久性没有保证。现有存储没有跨键事务。
- 战斗契约静态审计 72/38/2 零错误，类型检查、生产构建（170 modules）与差异核对通过。未运行测试、模拟或浏览器。旧清档、战绩错误、断点类型、无尽终局和新局提示断言留待授权批次。

### 2026-12-22 · v216 WP-09 残片指引与方尖碑进度

- 首个领奖波在已到账、未启用机关且非纯净时提示用途与新局生效时机。休整、预告和结算共用残片图标，结算区分本局领取与局外余额。主动选择纯净模式仍可领残片。
- 暂停复用本局开局快照和未激活方尖碑的实时蓄能，练习场不显示。科技树将操作结果移到配置旁，说明重新读取不会代办上次未保存的操作。徽记增加一次属性选择额度，仍要花属性点，满额按原规则补经验和血包。未更改机关参数、存档结构、角色数值和战斗逻辑。
- WP-09 开发到此完成。按 Steam 计划第七节保留玩家验收环节，A1 之外的 16 项仍为预览。战斗契约静态审计 72/38/2 零错误，类型检查、生产构建（170 modules）和差异检查通过。Vite 仍提示大分块。未运行 Vitest、Playwright、模拟或实机试玩。暂停摘要、科技树文案、休整与结算徽章的旧断言留待授权测试批次。

### 2026-12-22 · v217 WP-09 隔离试玩与镜头、首领提示修正

- 用户授权安排低成本子代理走生产版键鼠流程。另用独立浏览器上下文检查开发版，临时操作脚本和截图在本地忽略目录中，不接触日常浏览器和玩家存档。未跑 Vitest、原有 Playwright 套件或改基线。
- 七武器在空档跳过教程后，首卡冻结期间玩家在 (696,520)，相机却停在 (0,0)，画面看不到角色。让 resetGame 和固定步更新共用现有跟随及边界限制。复查七武器初始镜头均在 (456,385)，时间 0、敌人 0。首领阶段特效遮挡固定血条文字，现为标题与阶段点加深底，转阶段文字常亮。没有改动招式、数值或出手时序。
- 开发版按固定步加速，依据场面选择移动、冲刺与卡片，未跳波或改动角色、敌人和奖励。v216 坍缩领域先在 W12 阵亡，调整自动走位和选卡后新局从 W1 连续过 W30 与 W31，入账 200 枚。v217 从 W29 断点再次到 W31，余额 200。命运税新局 W1 至 W31 余额依次 27、81、162、270，无尽不再增加。自动决策能读取模拟状态，不能据此判断真人难度或平衡。
- 生产构建七武器首卡均已截图，未暴露开发桥，未记录页面错误。战斗契约审计 72/38/2 零错误，类型检查、构建（170 modules）和差异核对通过。旧初始镜头与截图断言留待用户授权的测试批次，真人体验与短屏可读性仍需分别核对。

### 2026-12-22 · v218 WP-09 短屏科技树、选人与键盘导航

- 在 844×390、480×270 用 End 从占点与祭坛切到策略与情报，原先 S1、S2 会滚出视野，最短窗口连返回键也会消失。现保留固定标题，压缩分支行，选中后带回详情起点。支持触屏分支独立滚动。保持五个分支、单项选择、纯净模式和解锁时机。
- 此前横屏职业页被强制排成单列，主菜单和选人说明低至约 3–5 像素。改用实际舞台尺寸设字号下限，横屏并排比较三种职业和对应武器。短屏仍可向下滚动查看额外说明和全部难度规则。射手、战士定位改用保持距离和切入挥斩。
- 每次重绘难度区都会让焦点退回页面。重新聚焦刚切换的难度或命运税，职业、武器和手动教程每次打开回到开头，返回时保留原职业。
- 开发版和生产构建分别用独立 W3 断点走键鼠与模拟触屏的解锁、开关、二次确认、T5 命运税、三职业与教程入口。各自五组视口与输入组合的 100 个界面状态未记录页面错误或控件横向溢出。额外核对 480×270 至 1920×1080 六组尺寸，生产版未暴露开发桥。短屏武器词组增加防拆行处理。战斗契约审计 72/38/2 零错误，类型、构建（170 modules）和差异核对通过。默认保留原测试和基线，文案、初始焦点和界面截图旧断言留待授权测试批次。

### 2026-12-22 · v219 WP-09 战报、暂停与故障恢复实测

- 生产版 W30 通关断点在 480×270 的最小战报字号约 2.9px，三个操作都在首屏外。现将战报放进可用键盘浏览的独立滚动区，底部保留结算选择。正文以 12px 为下限。暂停页保留存档位置及重打提醒，短屏压缩按钮排布。再次结算回到战报开头。
- 此前存储提示会占用一个窄小的数据格，且战绩未登记时仍显示「通关认证」。现将提示提升至战报标题下方，区分通关与登记状态。未改变存档格式、判定、战斗或奖励。
- 在 v218 开发版的独立上下文分别载入正常 W2、W29 休整断点，仅拦截指定存储键的写入，按固定步推进并在指定战斗调用 gameOver。覆盖 11 组路径，包括科技和战绩同时失败、三键全拒、仅一方先恢复、科技单独失败、W30 未登记继续无尽后 W31 阵亡，以及 W3 当波阵亡。W4 阵亡最终 20 枚，W31 阵亡最终 200 枚且保留通关标记，W3 当波阵亡 0 枚。各场景恢复后均为一条终局记录，刷新两次未重复领取，也未提供已阵亡断点。
- 全拒写仅验证原窗口存活且槽位原文未变化时恢复。无法保证关窗、设备崩溃或跨窗口同时写入后的结果。受控阵亡只用于走结算分支，最后受击内容不能用来认定实际死因。未运行 Vitest、既有浏览器套件或修改基线。结算文案、滚动和焦点旧断言留待授权测试批次。
- v219 复核了两组关键拒写路径。生产版按真实按钮从预置 W30 胜利断点进入无尽，检查胜利页、W30 休整暂停与 W31 战斗暂停。首次操作只按一次返回，按设计停留在二次确认。按两次后正常返回。键鼠与模拟触屏共 24 个视图，所有结算及暂停操作位于舞台内，未记录横向溢出或页面报错。战斗契约审计 72/38/2 零错误，类型、构建（170 modules）和差异核对通过。

### 2026-12-22 · v220 WP-09 选卡存档提示、键盘换卡与休整操作

- 同一 W3 断点在两窗口打开。后一窗口刷新候选后，先前的窗口选卡会被正确拒写，但直到报告或暂停才会告知玩家。现在休整选卡时在 HUD 下方提示存档冲突、写入失败或通关战绩待登记，随暂停重试结果更新。开波按钮在保存异常时显示风险。未修改写档、重试或开波规则。
- 在 Chrome 用「继续冒险」打开属性、天赋或报告，直接按 Tab 会跳出游戏并触发失焦暂停。让 Tab 从当前面板开始，保留暂停键和窗口失焦保护。键盘换卡重新聚焦新卡，触屏换卡不强制聚焦。新一轮候选从顶部显示，休整战报和下波情报共用一个可聚焦的滚动区，保留下方操作。
- 独立生产构建用 W3 断点检查 4 种键鼠尺寸和 2 种模拟触屏尺寸，覆盖属性刷新、第二张天赋替换、命运税属性第三格按 R，以及 4 组可恢复的断点拒写，共 22 条路径。键盘刷新后焦点分别在第一、第二、第三格，触屏未抢焦点。拒写时有提示，恢复存储后暂停可重试并保留已用次数。22 次报告的开波按钮均在舞台内，键盘 End 能滚到情报末尾，Enter、F 或触屏操作正常离开报告。短屏仍需滚动看完所有卡片与战报。
- 另复查 10 组续玩与保护流程。属性四张、天赋三张刷新后重载保留候选和已用槽，重复 R 不会重抽。两窗口先后买 A1 仅扣一次，旧窗口未覆盖更新的选项和断点。损坏科技 JSON、过高版本、未知节点、损坏冒险 JSON、空战绩字符串的原文均保留。v219 开发版另做受控阵亡返回检查。这里验证的是先后操作，无法保证多窗口同一时刻写入的原子性。
- 生产页面未记录错误或暴露开发桥。战斗契约审计 72/38/2 零错误，类型、构建（170 modules）和差异核对通过。未跑 Vitest 或既有浏览器套件，未改测试与基线。旧焦点、文案和滚动结构断言留待授权测试批次。

### 2026-12-22 · v221 WP-09 方尖碑奖励与可选次数

- 后期会出现 2 属性点、5 次选择额度的情况，原面板显示「可分配 5」。现并列两种资源和实际可选 2 次。每选一张各消耗 1，额度可跨波保留。首波提示移至碑旁，暂停按实际进度说明生碑、蓄能、待取和实收。科技树补充共享上限，终局注明本局累计领取。
- A1 的成长徽记增加来源标记，复用原有拾取和满额补偿，按实际结果显示额度 +1 或 8 经验和血包。只在启用 A1 时允许 v1 断点的可选 `stats.waveResult.obeliskReward`。重载只恢复展示，下一波清空。未更改掉落、控制、属性消耗和战斗数值。
- 隔离开发版按固定步输入走位。W1–3 在 10/20、15/30、20/40 出现方尖碑，暂停蓄能不变，离圈每步进度减 1/360，回圈可充满。实测提前拾取、清场回收、W12 绕过、W14/17/23/24 满额。W10 首领 1939.99/4192 时生碑，激活瞬间首领距碑约 77px，免疫脉冲，两个随从被控。分别试过只关 A1 和纯净模式，W3 均得 20 枚且无机关。旧局续玩不受主菜单切换影响。
- 生产版用隔离断点检查 11 组报告及重载，包括 W30 转无尽、旧版 W29 和短屏模拟触摸。两次重载后，选择额度、点数、已选数、经验、等级、余额与本波奖励稳定。W30 休整仍按原规则回血，暂停会保存新的生命值。另 3 组非法奖励值或不匹配的机关配置均保留原文且无继续入口。复核 5 组菜单与科技树共 100 个状态，短屏需滚动，未记录页面错误、控件横向溢出或生产调试桥。
- 战斗契约审计 72/38/2 零错误，类型、构建（170 modules）和差异核对通过。未运行 Vitest 或既有浏览器套件，未改基线。界面文案和可选断点字段旧断言留待授权测试批次。

### 2026-12-22 · v222 WP-09 代玩复核与短按输入

- v216 隔离生产版代玩完成射手五课。空档开局最远 W2，坍缩领域 W1 用时 0:31、击杀 20、承伤 20，刷新可继续。另从预置 W3 解锁 A1，余额 20→0，旧局仍无机关。W9、W29 断点续战均阵亡于焚野吐息，W30 阵亡时累计 120 枚。独立通关断点余额 200，进入无尽后 W31 清场 0:43、击杀 192、承伤 225，分次接力到 W37。验证了 W36 重载和从胜利页返回再开。未从零自然通关，未据此调整难度或武器。
- 代玩发现冲刺课单按空格未通过，按住方向和空格后通过。对照发现方向并非必需。v221 生产版即时短按带方向和不带方向各有 3/5 漏读。开发版记录到按下与抬起发生在同一模拟时刻，跨步按住则沿上次方向冲刺。现由 GameScene 为移动和冲刺保留至下一次固定步采样，读后即释放短按。首卡冻结时不保留短按，暂停、属性、失焦和局重置均清空。未修改 60 Hz、充能、冷却、无敌与武器机制。
- 隔离开发和生产版分别通过 16 次输入，包括瞬按、带方向、按住、自定义 F 冲刺和触屏点击。另用开发版键盘事件复核暂停、属性、失焦、重开、首卡、Ctrl 组合键、按钮焦点、冷却中松开和持续按住，未出现恢复后补发。键盘短按仅移动一个固定步，正常长按可在下次充能时冲刺。
- 教程提示移到画面顶栏下，正文下限 12px。移动、冲刺、属性课跟随按键或触控。生产版完成七武器手动课和触屏、首局引导共 11 条路线、66 步，手动练习前后的 W3 冒险、科技、战绩原文未变，首次引导完成后进入首张卡。缩短文字后在 480×270 再走 4 条路线共 26 步，领域课三个目标可见。另发现短屏属性页的明细与返回键被挤出画面，单独处理。
- 战斗契约审计 72/38/2 零错误，类型、构建（170 modules）与差异核对通过。未跑 Vitest 或既有浏览器套件，未改基线。教学文案、焦点和键盘输入的旧断言留待授权测试批次。

### 2026-12-22 · v223 WP-09 短屏查看属性与返回

- 复现于生产版 480×270 的 W29 休整。角色总览占满可用高度，明细区高度为 0，关闭键在屏幕下方（y 327–359）。844×390 横屏和 900×600 整数缩放也受影响。触屏时休整、选卡面板还会盖住暂停键。960×540 的长天赋说明会被裁切。
- 短屏按实际舞台高度合并总览、明细、武器和天赋的滚动区，标题和返回键常驻。桌面保留分列，给武器和天赋说明留出最小空间。打开时焦点落到可滚动区，点击或用键盘选定天赋时说明滚入视野。暂停键在有面板时移至面板上方。战斗、属性和存档规则未改。
- 生产版复查 11 组 W29 坍缩领域和 9 组其他六武器练习视图，覆盖 480×270 至 1920×1080 与整数缩放。480×270 下触屏可读区 185px、键鼠 189px。检查滚动、展开规则、首尾天赋、坐标点击返回和重新打开。已选天赋与说明对应，未发现被裁掉的控件、页面错误或生产调试桥。
- 在 480×270 与 844×390 模拟触屏，分别从首卡、属性、天赋和休整实点暂停、角色属性、返回、继续，共 32 次坐标命中。倒数后恢复原面板和原候选。首次触屏领域引导 8 步通过。以上为隔离浏览器操作，未在玩家实体触屏设备上验收。
- 另以开发版固定步加速，每把武器从空档各打一局，均清完 W3、累计击杀 90、到账 20 枚并进入休整，未记录脚本或页面错误。这是流程覆盖，不能据每种武器一次模拟的耗时推断强弱。
- 战斗契约审计 72/38/2 零错误，类型、构建（170 modules）与差异核对通过。未运行 Vitest 或既有浏览器套件，未改基线。旧面板布局、焦点和文字断言留待授权测试批次。

### 2026-12-22 · v224 WP-09 首次解锁路线与连续升级提示

- 隔离生产版 v223，480×270、空档、标准难度、坍缩领域。脚本从截图识别敌人与碑体，模拟键盘走位、冲刺、选卡和开波。不读 Core，不预填存档，不加速。首局 W1 / W2 / W3 战报用时 0:28 / 0:39 / 0:45，20 / 30 / 40 击杀，均无伤。W3 累计 90 击杀、Lv.8、20 枚残片。刷新回主菜单解锁 A1，余额 20→0，续玩旧 W3 暂停显示未启用机关。
- 同一隔离窗口二次确认新冒险。W1 约 11 秒在角色右侧看见方尖碑，入圈后暂停显示 76%，恢复后激活并在波末拿到 1 次额外选择额度。清场报告 0:28、20 击杀、无伤、选择额度 +1。实选吸血和生命回复，未重复领奖。没有页面或控制台错误。另两局原速尝试分别在 W4 死于岩石巨兽践踏，W8 死于射手弹幕。后者到 W7 清场累计 350 击杀，阵亡 427 击杀。不同选卡与走位会影响结果，不能据此推断真人难度。
- W1 连续升级时，每颗球各自产生的成长行相互重叠，方尖碑徽记又会和属性点提示叠在一起。新增 ProgressNotices，复用同波仍存活的飘字，连续升级合计级数、点数和成长，同文奖励另标次数。渲染层按实测宽度排版，战斗中避开角色与首领血条，收球和选卡时避开下半屏。新波清理提示，暂停冻结。未更改逐颗升级、重算、掉落、血包、选择额度或断点。
- 同时修复血条对上限额外取整的问题。实测 Lv.4 上限 21.5 先前显示 22/22，现与属性页共用 fmtHp 显示 21.5/21.5。W3 报告不再暗示必须结束冒险才能配置机关。
- 隔离开发版用定点经验球和箱子复核 12 组视图。七武器分别从 Lv.1 连升三级后均有 6 属性点。混合拾取两次宝箱祝福、两次徽记额度，第三枚徽记满额后补 8 经验和血包。复核了暂停、过期、开下一波清理、世界边缘、首领标题和法杖元素提示。生产版另核对 W1 至 W3 的自然收球与首份奖励提示。开发版投放道具只用于检查显示与结算，不计自然游玩。
- 重新生成并核对战斗清单，72/38/2 零错误、清单内容无变化。类型检查、构建（171 modules）与差异核对通过。未运行 Vitest 或既有浏览器套件，未改基线。原飘字、生命值及提示文案断言留待授权测试批次。

### 2026-12-22 · v225 WP-09 双重霜环与原速首领接力

- v224 生产版，坍缩领域、T0、空档、未启用机关。引力护盾起手，W1–6 的战报均无伤，W7 / W8 / W9 承伤 4 / 28 / 5。W9 自动存档为 Lv.22、594 击杀、20 枚残片。W10 的双重霜环连续两次命中，7:27 阵亡，596 击杀、38,557 总伤害（含溢出）。返回主菜单没有续玩入口，仍有 20 枚，未提前发 W10 奖励。
- 从上面留存的 W9 休整断点在隔离浏览器复战，脚本按首领栏的可见招式调整走位。默认画面一次清场，用时 1:01，承伤 264，击杀 5，余额 60。高对比并将友方特效降至 30% 的一次在雷霆阶段死于三轮雷罚，仍有 20 枚。两局走位与受击不同，不能由此判断设置或数值强弱。随后从清场的 W10 休整续玩，连续清完 W11–20。W20 用时 1:57，承伤 179，累计 2,160 击杀，科技档同一局的凭据为 [3, 10, 20]，余额 120。断点接力与空档连续成绩分开。
- 复战画面中，双重霜环的内缘与坍缩领域同色光圈叠在一起。现由 BossRenderer 在友方特效之后、敌方弹体之前突出内缘，白色箭头指向内圈，靠近人物的箭头让开。首领血条标题区分 1/2 与 2/2。第一道取首领位置和 BOSS.nova.innerRadius，第二道直接读取尚未命中的 bossStrikes 落点和 innerR。转阶段清除后不再显示。未改变攻击、控制、伤害、防御、掉落或断点结构。
- 开发版用该局 W9 断点，让首领提前进入冰霜阶段，在默认、高对比、贴近和转阶段四种场景各取五帧。距首领约 49px 时首环命中、二环避开，36px 时两道均避开。第二道已锁定时转阶段，预警与伤害落点同步撤去。首次取帧使用零时差，画面停在打击停顿，已废弃并按 60Hz 重取。受控取帧只作呈现核对。
- 战斗契约审计 72/38/2 零错误，类型检查、构建（171 modules）与差异核对通过。生产版另从空档确认加载 v225。未跑 Vitest 或既有浏览器套件，未改基线。旧招式标题和预警截图断言留待授权测试批次。

### 2026-12-22 · v226 WP-09 剩余额度与原速无尽接力

- 延续 v225 记录的生产版 v224 隔离接力。空档 W1–9、复制该局 W9 休整重打 W10，再从成功的 W10 休整连续清完 W11–31。逐波核对同一局标识、战报与断点。W30 标准通关用时 30:03、Lv.43、3,823 击杀、1,154,182 伤害、3,988 承伤、45 精英、3 首领、84 次属性选择。选择继续无尽后，W30 战报用时 1:15、承伤 766。W31 用时 0:54、178 击杀、承伤 397，累计 4,001 击杀、86 次属性选择。W30、W31 凭据均为 [3, 10, 20, 30]，余额 200，战绩只有一条 W30 胜利。该路线含断点复战。
- v225 生产版另从空档原速开局，质量虹吸起手，前四波无伤。W10 两道霜环可见编号和向内箭头，7:05 死于三轮雷罚，608 击杀、43,577 伤害，余额仍为 20。另用该局 W3 自然断点，分别在 480×270 和 1280×720 用全键盘从暂停确认返回主菜单、购买及启停 A1、切换纯净模式、续玩旧局、确认新冒险。旧局无机关，新局按开关启用。
- 接力的 W27–31 每波选完后属性点均为零，仍有 1 / 5 / 7 / 10 / 12 次选择额度。W28 因没有属性点直接进入战报，此前看不出额度去向。战报现单列保留次数，方尖碑另列本波实收。徽记补偿文案明确本波新增额度已满。未改升级、发放、消耗、存档与战斗规则。
- v226 隔离生产版复查 12 组画面，含 W3、W26–31、480×270、844×390 模拟触屏、1280×720 及方尖碑满额补偿与保留次数共存。另 4 组暂停保存、重载与开波检查未见重复发放或丢失。开发版定点复查混合拾取及地图上沿首领画面。以上为隔离浏览器操作，玩家本人尚未验收。
- 战斗契约审计 72/38/2 零错误，类型检查、构建（171 modules）和差异核对通过。未运行 Vitest 或既有浏览器套件，未改基线。旧额度文案和战报布局断言留待授权测试批次。

### 2026-12-22 · v227 WP-09 方尖碑折返与徽记来源

- 隔离生产版 v226，沿用先前正常购买 A1 的科技档，经二次确认替换该隔离窗口的旧 W3 休整。坍缩领域 T0，按截图走位、可见界面选卡，未读取开发桥或加速。连续清完 W1–7，共 350 击杀、Lv.18、15 次属性选择。前五波无伤，W6、W7 分别承伤 16、31。七份休整断点均启用 A1，只有 W1、W3、W4 记录方尖碑选择额度 +1。
- W2 绕过不影响清场。W3 蓄能条过半时主动向右冲刺出圈，约 1.5 秒后折返，仍亮约三成，约 2 秒后触发脉冲。该波 40 击杀、无伤，另领 20 枚残片。W5–7 在怪群中未充满，战报没有方尖碑收益。样本不足以判断难度、收益强弱或真人意愿。
- W7 实战中方尖碑还在蓄能，普通怪的成长徽记先被拾取。此前两种来源共用同一提示，同批回收时会合并。开发版在 W3 定点复现三枚徽记调换拾取顺序，方尖碑实收分别为选择额度和满额补偿，旧提示却相同。现在按已有 source 区分方尖碑和普通成长徽记，只有相同来源、相同奖励合并次数。未改授予、上限、拾取顺序、属性、伤害或存档。
- 开发版前后各六组，含方尖碑单领、混合、两种满额先后顺序、战中同帧拾取和方尖碑蓄能时拾普通徽记。逐组核对经验、等级、点数、额度、方尖碑实收和暂停摘要一致。v227 生产版另开新局，W1 原速无伤清场 0:28。两枚普通徽记各得 1 次额度，方尖碑满额补 8 经验与血包，实际选了 3 次属性，剩 3 点、0 次额度。战报和断点均为满额补偿。未记录页面错误。
- 战斗契约审计 72/38/2 零错误，类型检查、构建（171 modules）与差异核对通过。未运行 Vitest 或既有浏览器套件，未改基线。旧拾取提示与合并次数的文字、截图断言留待授权测试批次。

### 2026-12-23 · v228 WP-09 无尽阵亡接力与短屏科技树

- 生产版 v227 载入 v224 原速接力的 W31 休整，战报保留 12 次选择额度。开始 W32 后有意停止走位，仅保留自动攻击，以复核无尽阵亡处理。31:47 死于缚电水母的持续放电，Lv.44、4,156 击杀、1,480,879 伤害、5,748 承伤、50 精英、3 首领。界面显示无尽止步与 W30 认证，无继续无尽按钮。原战绩的局标识和首次登记时间不变，只有一条，更新为 W32、victory 和 settled 均为 true。科技档内容未变，余额 200。返回、重载、再开新局与再次刷新均无已结束断点。新局暂停显示 W1、Lv.1、0 击杀。此路线用于核对结算，不能作为主动走位的难度样本。
- WP-09 科技树长文本布局复查。生产版 v227 隔离页面临时替换部分标题、余额、开关、首尾分支及状态文字。十种语言、五组视口与输入组合共 50 组，7 组切到最后一个分支后出现裁切，844×390 模拟触屏的德语样例被挡住 21px。标题换行后实际可用空间缩小，分支高度仍按固定值扣除，长状态还会挤窄分支名。
- 短屏样式现按弹窗判断断点，分支列表以标题下方可滚动区的实际高度为上限，焦点边缘留白。状态放不下时换行，极短窗口收紧顶部间距并保留按钮点击范围。未改游戏文案语言、节点、价格、解锁逻辑或存档。
- v228 生产构建，320×180 到 1920×1080 共 14 组视口与输入组合，主流十种语言的局部标签共 140 组。键盘 Home 和 End 切到首尾，另用中、德、俄标签模拟触屏点选五个分支共 90 次。370 次观测中选中按钮均可见、中心命中，未发现横向溢出或返回键被遮挡。480×270 和 1280×720 又走完中文全键盘购买、开关、纯净模式、续玩与开始新冒险。临时标签仅用于布局复查，未验证整套翻译、实体触屏或玩家体验。
- 战斗契约审计 72/38/2 零错误，类型检查、构建（171 modules）与差异核对通过，Vite 仍有单块超过 500 kB 提示。未运行 Vitest 或既有浏览器套件，未改基线。短屏科技树布局与截图断言留待授权测试批次。WP-09 等待玩家本人体验，WP-10 未启动。

### 2026-12-25 · v255 WP-09 玩家反馈与全界面打磨（合并前 v229，`f174b9b`）

- 合并 Steam 计划中已确认的反馈。主菜单使用月下浮城、星渊徽记和像素角饰，职业、武器、图鉴、科技树、设置、暂停、休整和结算共用标题、按钮与焦点样式。角色预览按整数倍显示，设置入口的标题、说明和箭头分列。难度、锁相和方尖碑补充生效条件。未更改武器机制、战斗数值、掉落、存档格式或科技树解锁规则。
- 属性竖卡依次呈现名称、图标、实际收益与选前选后值。隐藏卡面品质文字与数字键帽，保留数字键和无障碍名称。`resolveAttrChoice` 决定祝福和品质，`attributeStatSources` 与 `applyTalentStatProjection` 分别推算选择前后属性，再按武器转换成每秒次数、秒伤或用时。消耗与结算仍走 `chooseAttr`。内框播一次升档，宝箱徽记指示受益卡，外侧白角独立提示悬停或键盘焦点。开启命运税可看下一波变化，触屏直接列出变动后的数值。
- `grantPlayerXp` 仍按实际级数发放成长和属性点。`showLevelGain` 合并为单条「升级」，由顶栏等级徽章显示，角色头顶不再列成长。顶栏和首领文字单独使用 3 倍纹理，伤害飘字保持原分辨率。开局首选和休整时，`GameUI` 观察底板高度，`GameScene` 据此调整镜头。实测上下墙 y=24、1016，进入下一波恢复原边界。未写回模拟坐标。
- 开发版受控核对。连续升级从 Lv.1 到 Lv.4，发放 6 属性点，只有一次提示，约 1.5 秒后消退。原生金卡保留 1 次祝福，选带徽记的生命回复卡消耗 1 次并得 +0.6/秒。减少动态效果时直接显示最终品质，同一组经 C 面板返回不重播。移速 139.3→140 显示 +0.7，射手吸血 9.1%→10%，闪避 58%→69.6% 后停止出卡。七把武器分别核对临界攻速预览与实选，导弹和两把法师武器用时缩短时按装填用时、施法周期和布场间隔显示。
- C 面板复查空列表、太刀「居合」「连闪」和 15 项样例。无天赋时给武器说明留空间，少量天赋的详情紧跟图标，多项可分别滚动徽章和详情。1280×720 缩至 960×540 后仍能看到选中项。模拟触屏 844×390 验证四项设置均能进入、返回，默认职业选择页可直接点返回。科技树在 320×180 至 1280×720 复查首尾分支。未做实体触屏、读屏器或多显示器验收。
- 隔离生产版 Chrome 从空档选射手激光，跳过教程，换一张候选后按 3 学习锁相，暂停恢复并原速走位。W1 用时 0:27，20 击杀、无伤。选属性前重载再续玩，四张候选文字相同，仍有 4 点、1 次额度。按 3 选生命回复，战报激光伤害 435，C 面板显示 0.6/秒，返回时焦点回到查看属性按钮。F 进入 W2 后阵亡，累计 41 击杀，结算可查看致命来源，回主菜单不再显示继续。未用开发桥、预填断点或加速。W9 休整和 W30 胜利画面仅为开发版受控复查。本次不据此判断难度或通关体验。
- 战斗契约审计 72/38/2、17 种怪物配置和 18 条图鉴，零错误。类型检查、生产构建（172 modules）和差异检查通过，Vite 仍提示单块超过 500 kB。未运行 Vitest 或 Playwright，未改基线。`tests/browser/game.spec.ts:70` 仍期待「刷新」（本轮前按钮已为「换一张」），`tests/browser/release.spec.ts:23` 仍期待战报「合计」。旧文本、升级提示、卡面与截图断言留待授权测试批次核对。
- 待玩家体验祝福辨识、术语和 WP-09 方尖碑，WP-10 未启动。角色翻新、首领与小怪风格统一、部分敌方攻击特效及战斗场景美术另行推进。

### 2026-12-26 · v256 WP-09 天赋与属性选卡界面统一（合并前 v230，`20a3bb9`）

- 复玩反馈并入 Steam 计划原「全界面视觉打磨」与 §1.3 第 2 项。1280×720 同组激光开局，天赋由 304×185 横卡调整为 244×300 竖卡，普通属性卡为 224×232。两者共用居中名称、像素图标、星纹、品质内框和焦点白角。天赋保留类别、关键数字、条件与路线，首选不再逐张重复标「新」。候选减少时收窄底板，长说明可向上扩展。
- 标题栏右侧统一来源、资源和可选次数。属性沿用 `min(attributePoints, attrPicks)`，普通天赋读 `pendingLevels`，元素选择独立提示。换卡和选卡使用两个独立按钮，换过的位置留在原地并禁用。键盘换卡后回到同一张。选卡与休整时，暂停按钮对齐右上角键帽，击杀数用金色，暂停操作用冰蓝色。
- 天赋仍从 `slots` 读取并走 `refreshSlot` / `chooseSlot`。属性仍从 `attrChoices` 和 `resolveAttrChoice` 预览，走 `refreshAttr` / `chooseAttr`。内框升档、宝箱徽记与外侧焦点各自独立。未修改候选池、抽取、学习、祝福消耗、战斗数值、存档格式或既有快捷键。
- 开发版受控复查 320×180 至 1920×1080 的普通天赋、长说明、少量候选、元素选择、属性及命运税等画面。1366×768 通过设置切换严格整数倍后，舞台为 960×540，恢复铺满后按窗口排版。短屏并排天赋可滑动或用 Page Up / Page Down 单独翻阅正文，改绑 Page Down 查看属性后优先执行改绑动作。极窄屏需滚动整板，320×180 模拟触屏能滑到两个面板的末尾并打开属性。改绑长暂停键名后复核键帽命中范围。
- 受控复查 Tab、Enter、空格、数字键、鼠标和模拟触屏。点击天赋名称、图标、类别或正文只选择一次。滑动、拖动滚动条和点击已更换按钮均未触发选卡。属性 1–4 对应四格，原生金卡保留祝福，选择带宝箱的生命回复卡消耗一次。减少动态效果时直接显示最终品质。Chrome 无障碍树包含品质、效果、天赋链、祝福消耗和禁用状态，未做读屏器实测。
- 隔离生产版 Chrome，射手激光 T0，空档起步，跳过教程。第一局固定路线走位，0:07 连续两次接触史莱姆后阵亡。再来一局后按画面中史莱姆和蝙蝠位置发送移动按键，未使用开发桥、加速或预填断点。W1–3 分别用时 0:26、0:37、0:43，战报均无伤，累计 90 击杀。样本只用于核对界面和续玩。
- W1 按 R 刷新后再次按 R，候选不变。重载续玩保留四张候选、4 点、2 次额度和本轮已刷新。选攻击 +2 后 C 面板显示 15.6，再选 +3 后为 18.6。W2 用数字键 4 选射程。W3 用 Enter 选回充效率后转天赋，第三格「折光步」换出「热穿」。重载后候选和已更换位置均保留。844×390 模拟触屏从右上角暂停并恢复，点禁用键不误选，点图标学会「热穿」。再次续玩时战报显示已领 20 枚残片，C 面板保留「锁相」「热穿」。
- 战斗契约审计 72/38/2、17 种怪物配置和 18 条图鉴，零错误。类型检查、生产构建（172 modules）与差异检查通过，Vite 保留单块超过 500 kB 提示。未运行 Vitest 或 Playwright，未改基线。`tests/browser/game.spec.ts:70` 仍期待旧文案「刷新」，按钮在合并前的 UI v229 已为「换一张」。旧文案、按钮结构与布局截图断言留待授权批次。实体触屏、多显示器与玩家体验待复核，WP-10 未启动。

### 2026-12-26 · WP-09 同步上游太刀 v254 与本地 UI v255–256

- 上游 #287（`1d51e9c`）已合入 v194–228，#289、#291、#292、#294、#296、#298、#299 推进太刀至 `b44dece`。按授权在 `codex/wp-09-arena-tech` 本地合入该提交，保留原有两次界面提交。双日志保留上游 v229–254，两版界面顺延至 v255、v256。上两节的生产试玩与截图均来自合并前。
- 解决七处文件冲突，保留同伴的太刀入口限制、刀术、左下角武器经验、按流派区分的人物成长和断点兼容。人物连升仅续期左上角「升级」，武器解锁提示独立。编译发现绘制模块重复导入 `keyLabel`，已去重。改造期首选沿用竖卡，四个占位不可操作，按改键显示居合与冲刺键。空白波末选项单独显示剩余次数和跳过按钮。
- 本机 Chrome 隔离生产预览，常规开局和练习均禁用太刀、默认聚焦大剑。受控移入开发版生成的休整断点和一份省略 `katanaXp` 的旧格式样本，均显示暂停续玩和断点保留。点击禁用续玩、重载后存档原文不变。新格式另查新局二次提示、选人返回未覆盖。空档激光开局、换一张、选取、查看属性与暂停正常，生产页无开发控制接口。
- 开发版受控复查 1920×1080、1280×720、960×540、844×390、480×270、320×180。修复 480×270 首选标题换行引起的多余滚动，320×180 仍按整页滚动。占位点击和数字 2 不触发选择，数字 1 选「雷光一闪」。分两次给人物共 22 经验，从 1 级升到 4 级，攻击 15→16.2、生命上限 25→26.5、属性点 0→6，只有一条人物升级提示。太刀另给 180 经验到 Lv.5，先刷新并消耗一次属性选择，再用鼠标及模拟触屏跳过两次，次数 2→1→0 后进入报告，天赋和余点未变。
- 战斗审计 77 个攻击档案、44 处分类调用、2 处扣血、17 项怪物配置和 18 条敌人图鉴，零错误。类型与生产构建通过（178 modules，仍有大分块提示）。未运行 Vitest 或 Playwright，`tests/parity.test.ts` 沿用上游原文。`game.spec.ts:70` 的「刷新」、`release.spec.ts:23` 的「合计」及相关太刀、截图断言待授权批次复核。未做太刀平衡或玩家体验验收。仅本地合并，未推送，WP-10 仍待 WP-09 玩家验收。

### 2026-12-26 · WP-09 战士选人预览与练习返回（v257）

- 同步 `b95a949` 后，生产包一级战士卡仍用太刀预览和两套属性，二级仅大剑可选。选人和练习共用 `KATANA_ENTRY_PAUSED`，暂停期展示大剑，基础值沿用 `statBase`。二级太刀仍显示「升级改造中」，未改职业、存档或解锁条件。
- 隔离 Chrome 复查开发与生产两种入口。生产一级与大剑卡依次显示生命 28、移速 60、基础攻击 20、护甲 10，四条进度一致。开发版仍显示两套属性，默认聚焦太刀。检查 1280×720、844×390、480×270、320×180，四帧大剑待机都在 48×44 预览内，极窄屏用 Tab 滚到战士卡。
- 复现手动练习按 X 后焦点落到页面，再按 Tab 会移出游戏。退出前保留入口来源。生产版用 X、结束练习按钮和暂停页二次确认三条路径返回，焦点均回「新手教程」，下一次 Tab 进入「更新日志」。保留的太刀旧格式样本原文不变。另用新隔离空档首次选大剑，跳过引导后选首张天赋并进入 W1。未做完整教程或平衡验收。
- 战斗契约审计 77/44/2、17 项怪物配置和 18 条敌人图鉴，零错误。类型检查和生产构建通过（178 modules，仍有大分块提示）。未运行 Vitest、Playwright 或更新基线。旧版战士职业卡截图如有比对，需按太刀开放状态区分。

### 2026-12-26 · WP-09 射手战场轮廓（v258）

- 沿用原人物清晰度反馈。[射手美术记录](shooter-character-art.md)补充图集、选人预览、战斗帧与轮廓对照。仅 `ShooterCharacter` 增加局部受光，复用现有色板与精灵池，无新增贴图。战斗规则、判定、相机、存档和升级路径不变。
- 隔离 Chrome 开发版受控对照 16 组实际渲染帧。关闭受光再开启，16 组均还原相同画面，前后武器实体像素均未变，两组冲刺全画面无差异。另走激光照射、折光步、暂停与恢复、残像消失，换局检查导弹、大剑铁壁与魔弹，未见着色和裁切残留。对照图在本机 `output/sync-256/258-shooter-compare.png`。
- 复查 1280×720 铺满及严格整数倍、1366×768 和 1920×1080 铺满。1366 的部分像素边界与理论取整位置有偏差，人物邻域未见额外混色。隔离生产预览从空档用魔弹射手跳过教程、选择天赋、移动和暂停恢复，未暴露开发桥。未做自然混战、性能或主观美术验收，其他职业未套用。
- `node scripts/audit-combat-contracts.mjs` 为 77/44/2、17 项怪物配置和 18 条敌人图鉴，零错误。`npm run typecheck` 与 `npm run build` 通过，178 modules，保留大分块提示。未运行 Vitest、Playwright 或更新基线。战场射手截图需按新增局部受光复核。

### 2026-12-26 · WP-09 大剑冲刺天赋说明（v259）

- 对照「首次做选择时看懂术语」原条目。已学三段斩再选跃击时，旧卡仍先写普通跃击 140% 和额外 1.2 秒，容易误读为第三段的代价。选卡、读屏标签和 C 面板共用当前构筑说明，图鉴保留两条路线。数值取自 `warriorBalance`、`dashRechargeSeconds`、`warriorTriDashCd`，不改抽取、学习、战斗或存档。
- 隔离 Chrome 开发版受控设置合法候选和波次。1280×720 同排三段斩、跃击、连闪由 13、8、8 行缩为 5、5、6 行，保留字号。开局及两种组合复查 1920×1080、1366×768、960×540、844×390、480×270、320×180。小窗口沿用卡内或整页滚动。两种学习顺序在 8 级均为第二段旋斩 100%、第三段跃击 160%、每段独立回充 3.8 秒。另查 23 级、强袭和连闪，分别显示 1.8 秒、锁定距离 +104px 和普通跃击每格 2.8 秒。
- 隔离生产预览空档从大剑开局跳过教程，实抽跃击。480×270 用 PageDown / PageUp 读到末尾再回顶部，选取后 C 面板与卡面一致，进入 W1 后可暂停，生产无开发桥。未做整局自然试玩。隔离档位于忽略目录，开发服务器监听浏览器锁定文件时有 EBUSY 提示，预览已正常关闭。
- 战斗契约审计 77/44/2、17 项怪物和 18 条敌人图鉴，零错误。类型检查与构建通过（178 modules，仍有大分块提示）。未运行 Vitest、Playwright 或改基线。四张天赋的旧文案与截图若有比对，需按组合复核。当前阶段结束后按用户要求暂停，WP-09 待玩家验收，未进入 WP-10。

### 2026-12-26 · WP-09 宝箱祝福与方尖碑奖励（v260）

- 恢复 WP-09，沿用「宝箱祝福辨识」和「首次做选择时看懂术语」两条反馈。选卡复用永久属性投影。升档后触顶再核对原卡，原卡也能触顶时提示仍扣一次祝福。闪避仅停止出卡。C 面板列经验、点数、额度和祝福，战报只列实际结余。暂停页按方尖碑蓄能、待拾取、实收分段显示，剩余新增额度与发放共用计算。未改变奖励、命运税、上限、存档格式或战斗规则。
- 隔离开发版同帧依次加入成长徽记和方尖碑提示，立即暂停或打开属性页，下一帧 `TextLabelPool.begin` 读取空位报错，两组 260 毫秒内渲染帧增量均为 0。奖励仅在 HUD 绘制，遮罩下不再为它预留新槽，文字池只隐藏已创建的对象。复查两组增量分别为 66 和 58，恢复均能显示两条提示。互换顺序、仅奖励和持续战斗三组也正常。此为受控时序复现，不据此估计发生频率。
- 隔离生产版空档从激光射手跳过教程，W1 清场升级至 Lv.3，经验 7/8，4 点、1 次额度。重载续玩四卡与余额不变，选回充效率后剩 3 点，进入 W2。另一次从空档原速清完 W1–3，每波选完分别剩 3、8、11 点。用 20 枚解锁 A1，旧局继续无机关，新局 W1 实际进圈，53% 暂停显示还需 1.4 秒，恢复后激活、清场自动回收，选两次，战报显示方尖碑 +1 和结余 2 点。生产未暴露开发桥，截图见本机 `output/wp09-260/`。
- 另用隔离预设断点验证生产版。吸血 7.5% → 10% 显示 +2.5%，确认后祝福 2 → 1，战报重载余额一致。原生金卡保留两次，全金组刷新不扣祝福，减少动态效果时保留宝箱标记。模拟触屏选卡后结余 2 次额度和 1 次祝福。开发版另查领域值触顶、闪避越过出卡阈值、普通徽记抢先占满后方尖碑补 8 经验与血包、反向领取后实收不变。320×180 至 1920×1080 复核，极短屏仍需滚动读完候选。
- 战斗契约审计 77/44/2、17 项怪物和 18 条敌人图鉴，零错误。类型检查、生产构建和差异检查通过，178 modules，保留大分块提示。未跑 Vitest、Playwright 或改基线。涉及战报、暂停、C 面板和选卡的旧截图、文案断言需按新布局复核。未做实体触屏、玩家主观体验或平衡验收。WP-10 仍待玩家确认。

### 2026-12-26 · WP-09 战场提示清晰度（v261）

- 沿用「局部字体发糊」反馈。方尖碑与奖励提示使用独立的 3 倍文字纹理池，先排奖励，再为机关提示就近错行，避开同列奖励、人物和武器资源条。保留字号、时长、伤害飘字的原分辨率与固定槽。升级仍只在左上角显示。未改变战斗、奖励或存档规则。
- 隔离 Chrome 开发版固定模拟帧，对照铺满、严格整数倍、480×270 至 1920×1080、贴边、脉冲和多条奖励共 9 组。逐像素比较，提示区域外差异均为 0。铺满样例中，方尖碑、成长徽记和宝箱祝福纹理在逻辑像素中心的半透明采样点分别由 595、666、324 降到 0。上沿重叠样例中，两行基准位置由 y=41/44 调整为 41/56。W10 受控半血首领场景复核角色贴上墙、徽记实收与脉冲同屏。奖励与机关先后出现、单独奖励、立即暂停和打开 C 面板共 5 组均能继续绘制。截图和采样记录见本机 `output/wp09-261/`。
- 隔离生产预览从 v260 断点恢复 W1 战报，结余 2 点、方尖碑 +1。另开激光射手新局，原速进入方尖碑范围，55% 暂停显示还需 1.4 秒，恢复后激活，清场自动回收。W1 用时 27 秒、击杀 20，实选回充效率、生命和攻击，结余 1 点。3 次选择中方尖碑贡献 1 次额度。未暴露开发桥，未观察到页面异常或 HTTP 错误。
- 战斗契约审计 77/44/2、17 项怪物和 18 条敌人图鉴，零错误。类型检查、生产构建和差异检查通过，178 modules，保留大分块提示。未跑 Vitest、Playwright 或改基线。含战场提示的旧截图需按新文字位置和清晰度复核。不同实体显示器、玩家体验和平衡尚未验收，WP-10 待玩家确认。

### 2026-12-26 · WP-09 熔岩投手与织网蛛（v262）

- 沿用「部分小怪攻击特效的美术质量」反馈。熔弹沿既有抛物线回采火星，修正反向拖尾。炮击半径 50 的外缘在结算时短闪，随后只保留半径 24 的真实余火圈。织网蛛出手时朝目标吐短丝，取代射手枪口火花。网内不再向右喷火，预警后立即画完整边界，固定经线与下垂纬线在 0.2 秒内展开。普通预警、高对比覆层、火囊虫、首领、战斗参数和存档均未修改。
- 隔离 Chrome 开发版受控对照 87 对 480×270 画面，覆盖正反方向、普通与高对比、双投手与蛛网重叠方尖碑。同帧生命、动作与计时记录一致，3 张火囊虫等参照帧及效果结束帧逐像素一致。另用完整固定步更新复核暂停、从暂停进属性再恢复、眩晕打断、自然结束、清场与重开。已吐出的网不因施放者眩晕失效，落地前打断投手不会生成火地，已落地的火地仍按原计时撤掉。本机证据见 `output/wp09-262/`。
- 临时目录生成离线 23 段、48 帧编排，历史 v168 素材未覆盖。战斗契约审计 77/44/2、17 项怪物与 18 条敌人图鉴，零错误。类型检查、构建与差异检查通过，178 modules，保留大分块提示。未运行 Vitest、Playwright 或改基线。旧截图涉及炮击或蛛网的画面需复核。自然混战、玩家辨识与性能待验收，未进入 WP-10。

### 2026-12-26 · WP-09 飞行眼魔与缚电水母（v263）

- 两种攻击过去都画成持续的蓝色电弧。现在凝视按释放事件闪过一道绿光，约 0.18 秒消退。电束仅在水母引导期间绘制，按剩余放电时间收拢双弧。继续使用原有圆头预警、朝向、宽度、雷属性远程判定与受击保护。只读表现，无新增攻击、状态、存档或随机数调用。
- 隔离开发版 80 对定帧中，记录的动作和数值一致，3 张参照帧无像素变化。另按 60 Hz 推进完整模拟。W21 单怪站定样例中，凝视在第 48 步命中一次。水母在第 66、84、102、120 步判定，射手在第 66、102 步扣血。提前移动两招都能躲开，首次放电后离开只受一次伤。蓄力和引导中暂停、打开属性再返回，动作和画面均未跳变。另复核眩晕打断、清场和重开。
- 本机 `output/wp09-262-263.html` 并排播放两版受控画面，覆盖两组攻击各五种场景。标准场景逐步采样，其余每两步加关键帧。共 1,146 对采样的状态记录一致，左右画面解码后各自与原始像素摘要相符，另反向跳转抽查 50 对画布。深浅外观各 6 种窗口宽度（320–1440），无横向溢出。首领页为原图集的实战比例对照，未替换贴图。过程证据见本机 `output/wp09-263/`。
- 战斗契约审计 77/44/2、17 项怪物与 18 条敌人图鉴，零错误。类型检查和生产构建通过，178 modules，仍有大分块提示。生产预览显示 v263 与两版日志，进入射手选武器，未暴露开发桥。未跑 Vitest、Playwright 或改基线。凝视和电束旧截图需复核。自然混战与玩家辨识待验收，未进入 WP-10。

### 2026-12-26 · WP-09 三首巨兽的招式与易伤提示（v264）

- 冲撞后，独立飘字与首领绘制器各写一次硬直。若此时跨过血量阈值，头顶仍写易伤，顶部已显示免伤。现在入场、换首、蓄力、硬直共用 `bossNotice`，读取实际动作和易伤倍率。前两种最多 0.7 秒，其余随动作结束撤掉。空间不足时优先看顶部血条。复用 12px 像素字和 3 倍纹理，不改正式图集、规则、奖励或存档。
- 隔离 Chrome 开发版同帧对照 44 组，覆盖七招、缺图回退、贴边、暂停、属性页和伤害数字开关。记录的状态和固定顶栏相同，7 组参照画面无像素变化。20 组头顶字在逻辑像素中心的半透明采样均为 0。另对照 7 组共 1,579 个固定步，逐步核对生命、位置、动作、倍率、召唤、危险区、统计和顶栏。冲撞后保持整秒硬直时持续 60 步。受控切阶段或击杀时，旧提示分别多留 22、23 步，新版当步撤掉。
- 固定步对照仅在准备场景与模拟时固定随机种子，记录的状态和随机调用数一致。Phaser 新建文字对象时也使用全局随机数，首次画四向描边会多调用 124 次。未改随机系统，也未据此认定自然游玩的随机轨迹相同。离线首领预览复查 8 个场景与 23 个取样，拖动进度后按钮和播放状态一致。九组对照见本机 `output/wp09-264.html`，原图、时序与两次生产记录见 `output/wp09-264/`。
- 隔离生产版仅复制 v224 的 W9 休整断点，以坍缩领域原速重打 W10。第一局 7:28、594 击杀，阵亡于蛮荒冲撞。第二局 7:42、596 击杀，阵亡于双重霜环。未见开发桥或页面报错。开波红字发糊、重复首领名，列入原字体反馈。两次读档复战不作从零通关或平衡验收。
- 战斗契约审计 77/44/2、17 项怪物和 18 条敌人图鉴，零错误。类型检查、构建与差异检查通过，178 modules，保留大分块提示。未运行 Vitest、Playwright 或改基线。旧首领提示截图需复核。待机贴图仅有本机对照试稿，待玩家确认。未进入 WP-10。

### 2026-12-26 · WP-09 开波提示与深渊规则（v265）

- 隔离生产复战和贴墙定帧确认，原开波红字会被上沿和左右边界截断，也会与首领血条、角色重叠。现在 `showWaveStart` 分行列出主题、难度与实际生效的敌人减伤、治疗及吸血降幅。标准难度未启用命运税时，W10 / W20 沿用首领提示。W1 不额外弹字。沿用 `resolveDifficulty`，不改刷怪、成长、奖励或存档。
- 复用 12px 像素字和 3 倍纹理。提示优先居中，遇到角色、首领本体或血条才避让，空间不足时优先保留战场和奖励。末段淡出，最多 1.2 秒，刷怪、结束入场或进入收球时隐藏。暂停、属性页冻结计时。连升只在左上角提示 1.5 秒。
- 隔离开发版复查 93 组同帧画面，记录的状态与固定顶栏一致。56 帧共 98 行新提示的逻辑像素中心半透明采样为 0。7 组共 693 个固定步，仅在准备场景及模拟时使用相同种子，所查状态和随机调用数一致。另在 W30 检查 24 条走位路线共 1,728 帧。初稿有 52 次文字侵入首领本体留白，调整后未见侵入或漏行，单条路线最多移动一次。扩散光圈的外沿不计入本体留白。
- 本机 `output/wp09-265.html` 可切换九组画面，其中四组可查看开波后 0 至 1.6 秒的五个时间点。25 对定帧、三个倍率共 150 张画布与原图对应区域逐像素相符。隔离生产版只复制 v224 代玩留下的 W9、W20、W29 休整断点，分别进入 W10、W21、W30，按 C 查看属性。无开发桥或页面报错。发现属性页仍将减伤和治疗降幅缩为「韧」「腐」，沿用原术语反馈。证据在本机 `output/wp09-265/`。
- 战斗契约审计 77/44/2、17 项怪物与 18 条敌人图鉴，零错误。类型检查与生产构建通过，178 modules，保留大分块提示。未运行 Vitest、Playwright 或改基线。旧开波截图需复核。受控对照和读档复战不替代自然通关或玩家验收，未进入 WP-10。

### 2026-12-26 · WP-09 属性面板难度与回复说明（v266）

- 旧版休整时属性页的「韧」「腐」既难懂，又容易把下波降幅当成本波扣减。选人时按所选阶层预览第 30 波，命运税另计。开波、休整和属性面板共用 `difficultyEffects`，直接列出生效的敌人减伤与治疗、吸血降幅。休整上方预告下波，续航栏和吸血说明取 `currentHealingEfficiency()` 的本波值。激光主束、导弹主爆炸与领域主爆发显示折算后的比例和上限，质量虹吸列合计上限。未改伤害、治疗、阶层系数、提示时长或存档。
- 11 种尺寸（480×270 至 1920×1080）下检查七武器 214 组受控属性面板，含 69 组休整、11 组暂停返回、11 组练习和 11 组微小命运税。太刀只在开发版检查。109 组吸血说明与本波效率相符。与 v265 同条件的 184 组中，所查角色、波次、难度、减伤、治疗效率、最大生命与退出状态一致。另查六阶难度和命运税开关共 132 组选人页。初稿的首领名末字和降幅孤行已调整，终稿所查项目未见横向溢出、数字拆行或页面报错。
- 隔离生产版从先前 v224 代玩留下的三份标准难度领域休整断点分别进入 W10、W21、W30。按 C 查看、返回，按 F 开战后再按 C。治疗和吸血效率依次为 100% → 100%、100% → 97%、73% → 70%。W30 主爆发按吸血属性的 21% 生效，单次上限为最大生命的 1.4%，与质量虹吸合计 3.5%。休整返回文字与原页面相同，源断点哈希未变，无开发桥和页面报错。
- 本机 `output/wp09-266.html` 可切换休整、开战、旧版与吸血说明。修正窄屏查看整图时弹窗溢出后，27 组布局、54 张画布逐像素核对及 108 次弹窗开关通过。证据见本机 `output/wp09-266/`。战斗契约审计 77/44/2、17 项怪物与 18 条敌人图鉴，零错误。类型检查与生产构建通过，178 modules，保留大分块提示。未运行 Vitest、Playwright 或改基线，旧难度文案与属性面板截图待授权批次复核。受控检查与旧档复战不替代自然通关或玩家验收。

### 2026-12-26 · WP-09 首章遗迹地面对照（离线试稿）

- 复用场景质感反馈，在 v266 隔离开发版中给同一帧换上冷青石砖、残缺翼纹和微尘。把翼纹移出出生点，避免看起来像角色的翅膀。第四稿减淡砖缝与微尘。游戏源码、正式地面、碰撞、首领贴图和发布包均未变，WP-15 尚未开工。
- 本机 `output/wp09-ruins.html` 有七组对照，可拖动分屏、隐藏顶栏及逐帧看两段移动。七对定帧和两段移动共 81 对画面。另查 20 处相机位置，排除微尘后 2,592,000 个地面像素均与世界坐标对齐。黑白底对照中 710,306 个不透明前景采样未变，122,525 个半透明采样的变化均在背景混合允许范围内。
- 近身混战中抽取鼓手淡金增益圈 235 个点，与环外的亮度差中位数由原地面的 20.98 变为 21.26，亮度差的第 10 百分位数（P10）由原地面的 20.98 降到 18.40，较第三稿的 16.61 有改善。这处金圈是否容易看清仍需玩家判断，不能据此认定全部场景的预警均清楚。
- 16 种视口共 48 组布局、16 次全图弹窗及 243 张画布对照通过。试稿、生成脚本、画面和核对记录保留在本机 `output/wp09-ruins/`。尚未确认美术方向，不计入正式版本或玩家验收。

### 2026-12-26 · WP-09 元素选择与反应说明（v267）

- 按「首次做选择时看懂术语」反馈，元素卡从既有 DamageMath 读取法阵基础伤害和状态数值。第二元素按实际起手列出反应效果、套装与棱镜落点，第三元素列出两个新反应，选择主元素时显示强化招式和施法顺序。卡面与读屏共用分段正文。练习、C 面板和图鉴说明法杖成长、反应间隔和首领免疫。未改出卡、领悟、战斗计算或存档。断点仍按名字匹配重建的候选。
- **暂缓机制修复，2026-12-26 用户决定保留当前实战行为**。v266 隔离开发版对不同存活目标分别施加火、冰、双层冰、三层冰和雷，不再刷新。调用 `updateMageElements(1/60)` 共 540 步，9 秒后火、冰的剩余时间仍为 `[3]`、`[3]`、`[6,6]`、`[6,6,3]`，灼烧目标生命从 10000 降至约 9957.08，冻结、雷印正常消退。`ElementSystem` 对 `elemFire`、`elemFrost` 逐帧过滤时仅比较 `t - dt`，没有把减少后的时间写回。当前移除不符合实战的「每层持续 3 秒」，保留叠加、反应消耗与控制的说明。恢复计时会改变持续伤害和反应窗口，须另行确认。复现脚本和记录在本机 `output/wp09-267/expiry.mjs` 与 `expiry-v266.json`。
- 隔离开发版在 11 种尺寸下检查 176 组选卡与 66 组属性页，覆盖六种元素顺序、主元素选择、读屏标签和展开规则。定稿未发现所查文字越界或需要卡内滚动。另查 6 种尺寸下 23 条图鉴资料，共 138 次，详情均能读到末尾。
- 正式版用隔离空档完成五步教程和前三波。W2 选第二元素前重载，续玩后卡名、顺序和正文相同。火后选雷，属性页显示还需施法 1 次换雷，W3 结算领取 20 枚残片。此前一版排版另打到 W4 并阵亡。无开发桥或页面报错。未据此判定通关、平衡或玩家验收。
- 本机 `output/wp09-267.html` 可查看五组画面和完整截图。45 组布局、90 张画布逐像素比对和 90 次完整截图开关通过。战斗契约审计 77/44/2、17 项怪物和 18 条敌人图鉴，零错误。类型检查与生产构建通过，178 modules，保留大分块提示。未运行 Vitest、Playwright 或改基线，旧选卡和属性页截图待授权批次复核。未进入 WP-10。

### 2026-12-26 · WP-09 射手强化时机与武器经验（v268）

- 沿用首次选择时的术语反馈。强化弹用已有 DamageMath 分别计算两种子弹的基准，区分穿透次数、定期强化、额外装填、赌命代价与过载。导弹的最近一轮在休整时清空，旧面板误报「尚未发射」。现按跨波累计的发射轮数及持有能力预告蜂群、离子和增压，最近一轮仍在时再列主弹伤敌状态。选人、练习、战报与图鉴同步说明。未改射击、命中、伤害、经验、抽取或存档。
- 46 张射手专属天赋的选卡和读屏共用短说明，完整描述保留在已学天赋与图鉴。按行配对「距离即收益」的三个门槛和增伤。开发版在 11 种尺寸下复查 176 组选卡、132 组属性页和 132 次图鉴。元素使另查 176 组选卡、66 组属性页和 138 次图鉴。所查布局未发现越界或卡内滚动。
- 620×349 下存档警告与选卡面板重叠约 18.6px，会盖住祝福数。短屏按顶栏位置和警告高度单独留位。隔离开发版在 16 种尺寸下用重试、通关待补记、多窗口冲突三种提示复查天赋、属性和命运税，共 144 组，另查 12 次翻页往返和 4 次键盘换卡，焦点及按钮可用性符合预期。仅验证提示布局，未向玩家存档注入错误。
- 定稿生产版用两个独立空档，各自走完强化弹或导弹的五步教程及前三波。两局均在 W2 属性选择前重载，续玩后保留卡名、顺序、正文和武器栏读数。W1 导弹累计 20 轮，下一轮离子。W3 强化弹面板显示普通弹穿透 2 次、强化弹穿透 3 次，再射 3 次定期强化。无开发桥或页面报错。更高等级组合另用开发版预设。未据此判定平衡、通关或玩家验收。
- 本机 `output/wp09-268.html` 有六组对照，54 组布局、108 张画布逐像素核对与 108 次原图开关通过，证据在 `output/wp09-268/`。战斗契约审计 77/44/2、17 项怪物和 18 条敌人图鉴，零错误。类型检查与构建通过，178 modules，保留大分块提示。未运行 Vitest、Playwright 或改基线，旧射手文案和截图断言待授权批次复核。灼烧与凝冰计时仍暂缓，未进入 WP-10。

### 2026-12-26 · WP-09 激光照射与回充说明（v269）

- 沿用首次选择时的术语反馈。选人、练习、属性卡和图鉴区分光束输出与回充效率。按 C 可看本轮经验、常规回充、击杀回收和冲刺减时。未学锁相时标明条件，学会后每束分列焦点与增伤。照射中升级时保留开火时的单束基准。仅调整界面和说明，未改计时、伤害、经验、抽取与存档。
- 在隔离开发版连续照射 24 个固定步，焦点实际约为 0.5。直接向下取整会误显示为 49%，现显示 50% 和增伤 25%。临近热穿、满焦点和升级门槛时避免四舍五入提前显示达标。三束各照一个目标 24 步共得 0.4 点，三束集火 65 步仍封顶 1 点。主光束击杀一次后预计回充 0.27 秒，回充时冲刺后显示剩 0.14 秒。另用预设检查 74.9%、99.9%、满级和熔断。
- 11 种尺寸检查 55 组天赋选择、176 组属性页、22 组属性强化和 66 次图鉴。14 张天赋卡的正文与读屏一致，未出现卡内滚动。640×360、844×390、800×600 的有无祝福共 6 组属性选择出现 DOM 行框相交警报。逐行隐藏和恢复后，直接按像素相等比较仍报 18 处异常。恢复图与基准的最大通道差为 1，交叉背景最大差为 2。排除不超过 2/255 的底色波动后，24 张卡的增量与前后值之间至少 5px，前后值与说明之间至少 3px。保留原始警报、截图及复核记录，未改样式。
- 定稿生产版空档走完五步激光教程和前三波。W2 属性选择前重载，续玩后的卡名、顺序、正文和武器栏读数一致。W3 照射剩 0.65 秒，本轮经验 0.35/1，常规回充 0.228 秒，焦点 43.7%，增伤 21.9%。休整时武器 Lv.4，14.8/20 点。无开发桥或页面报错。未据此判定通关、平衡或玩家验收。
- 本机 `output/wp09-269.html` 六组对照，54 组布局、108 张画布逐像素核对与 108 次原图开关通过，原始记录和复核结果见 `output/wp09-269/`。战斗契约审计 77/44/2、17 项怪物和 18 条敌人图鉴，零错误。类型检查与生产构建通过，178 modules，保留大分块提示。未运行 Vitest、Playwright 或改基线，旧激光文案和截图断言待授权批次复核。灼烧与凝冰计时仍暂缓，未进入 WP-10。

### 2026-12-26 · WP-09 坍缩领域的捕获、伤敌与升级说明（v270）

- 复用「首次做选择时看懂术语」待办。选人、八步练习、15 张天赋短句、属性强化、C 面板及图鉴区分人物经验、领域值与武器经验。已学天赋保留完整说明，新增的领域成长资料不计入收藏。没有更改天赋准入、抽取、升级、伤害、收拢、存档或战场文字。灼烧和凝冰维持 v267 记录的现状。
- 修正显示偏差。旧面板按零捕获预览收拢中的黑洞。现从收拢时的捕获名单读取人数，黑洞形成后直接读该黑洞保留的数值。C 面板仅在对应状态下显示落地、目标、冷却、回收等读数。领域值 100.5 显示 ×1.005。
- 生产预览独立空档用键鼠走完八步教程、前三波和 W2 选择属性前的刷新续玩。重载前后候选与武器读数相同（Lv.3，2/18），W3 休整时为 Lv.3，17/18。生产未暴露开发桥，未见页面报错。旧对照是 v268 独立空档，各局随机结果不同。
- 开发版受控预设在 11 种窗口核对 55 组选卡、176 组属性面板、22 组属性强化，另在 6 种窗口查 90 次图鉴。480×270 下原有 7 张天赋卡需在卡内滚动，新版 15 张都能完整显示。6 组属性强化的文字行框预警另查 24 张卡，逐通道精确差分有 14 条告警。经还原图和交叉底色核对，背景变化至多 2/255，字形之间至少 4 像素，原图与测量结果均保留。
- 受控场景仅学引力核心、Lv.1 捕获 3 个敌人时，主爆发预览由 19.0 修正到 20.1。收拢后失去目标保留最后落点，爆发落空后再伤敌不计经验，同一次爆发伤到 3 个只得 1 点。升级到 Lv.4 的当次黑洞仍按 Lv.3 计算，主爆发 28.6。满级全卡预设三目标预览为 174.6。没有把这些样例当作随机实玩或平衡结论。
- 战斗契约审计 77/44/2、17 项怪物与 18 条图鉴，零错误。类型检查、构建（178 modules，已有大分块提醒）和差异检查通过。未运行 Vitest 或 Playwright，旧领域文案、图鉴资料数和截图断言留待授权批次。六组本机对照见 `output/wp09-270.html`，9 种窗口检查 54 组布局、108 张画面和 108 次原图弹窗，逐像素一致。WP-09 仍待玩家验收。

### 2026-12-26 · WP-09 大剑的挥砍、重斩与冲刺衔接（v271）

- 复用「首次做选择时看懂术语」待办，完成六把开放武器的首轮说明。大剑 15 张天赋选卡优先显示收益、条件和冲突，详情留在已学天赋与图鉴。练习和 C 面板提示下一次重斩，区分挥砍计数与每个目标的裂甲次数。冲刺、跃击和三段斩按实际状态显示回充与保护。未修改战斗、抽取、存档、太刀入口或战场文字。
- 两局独立的生产版空档都走完六步教程，W2 属性选择前重载，四张候选和大剑面板读数一致。首局选三段斩，W3 累计 89 杀后代玩与一只史莱姆保持在近战范围外，单波 180 秒超时，保留现场。只调整代玩遇单只史莱姆时的走位，另一局从破甲起步，W3 选连闪后休整，人物 Lv.8，经验 17/19，已领 20 枚残片。两局均无开发桥和页面错误。键鼠代玩未替代玩家验收。
- 开发版在 11 种窗口核对 154 组选卡（462 张）、407 组属性面板和 770 次已学详情。480×270 同条件的 11 组中，旧版 9 组需在卡内滚动，定稿无卡内滚动、文字裁切或可访问名称偏差。另在 6 种窗口核对大剑总览和重斩两条图鉴。经验 3.3000000000000003 显示 3.3，5.9997/6 显示 5.99/6，未提前显示已满。
- 受控场景中普通挥砍积到 2/3，连闪重斩后仍为 2/3，下一刀重斩才清零。两种学习顺序下，同一刀触发破甲与裂甲均保留 40% 减甲 4 秒。三段斩第三段跃击落地后，保护还剩 0.8 秒，强袭还剩 4 秒。实际效果保持不变。
- 本机 `output/wp09-271.html` 提供七组对照。9 种窗口下 63 组布局、126 张画布逐像素核对和 126 次原图开关均通过。战斗契约审计 77/44/2、17 项怪物和 18 条图鉴，零错误。类型检查、构建（178 modules，已有大分块提醒）与差异检查通过。未运行 Vitest 或 Playwright，旧文案和截图断言留待授权批次。灼烧和凝冰计时按 v267 暂缓，未进入 WP-10。

### 2026-12-26 · WP-09 六把开放武器的练习目标与进度（v272）

- 继续处理「首次做选择时看懂术语」。练习框指明绿色史莱姆与蓝色经验球，区分人物经验、武器经验和休整强化。射手沿用实际距离与命中记录，领域师沿用持续伤害次数与连斩轮数。达成后撤下动态提示，保留「下一步」等待读完，离开练习后整个教程框消失。未给人物添加文字，未改战斗、过关条件、存档或太刀入口。
- 生产预览用独立浏览器空档和键鼠逐一走完六把武器的首次教程。元素法师进入首次元素选择，其余五把进入开局天赋。480×270 从主菜单主动练习，六条路线完成后都回到菜单，另各用 X 提前结束一次也均返回。三把射手武器另走贴近、离开射程、回到合适距离和达成。强化弹退出射程和返回时均显示 1/3。未暴露开发桥，未见页面错误。
- 开发版在 11 种窗口分别核对键鼠与触控样式。等菜单退场后，v271 和定稿各 1782 组，未见裁切或按钮命中异常。正文末行不足四字从 80 组降到 0 组。按角色、目标和球初始位置估算的教程框遮挡从 16 组降到 0 组，最小间距由 −6.2 变为 8.8 游戏像素。480×270 同场景截图确认上方史莱姆露全。未做真机触屏或真人验收。
- 本机 `output/wp09-272.html` 提供八组对照，9 种窗口下 72 组布局、144 张画布逐像素核对和 144 次原图开关均通过。战斗契约审计 77/44/2、17 项怪物和 18 条图鉴，零错误。类型检查、构建（178 modules，已有大分块提醒）与差异检查通过。未运行 Vitest 或 Playwright，旧文案和截图断言留待授权批次。按 v267 保留当前灼烧与凝冰计时行为，WP-09 待玩家验收。

### 2026-12-26 · WP-09 灼烧与凝冰独立到期（v273）

- 玩家在 v267 暂缓后明确同意修复。v272 用一次本体命中给高生命史莱姆挂火或冰，停手 540 个固定步。灼烧仍记录 3 秒，扣血 17 次。单层凝冰仍为 3 秒，两层为 6/6 秒。原过滤只判断剩余时间，没有写回，跳伤还因浮点误差迟了一步。
- `applyBurn` / `applyFrost` 继续用原有配置和残影倍率。`updateMageElements` 写回各层余量。灼烧按共用跳点的有效层数经原 `mageBurnDamage` → `applyEnemyDotDamage` 结算火系浮点伤害，沿用防御、统计、死亡和传播，最后一层到期清掉节拍。凝冰只扣本步未受冻结或霜牢控制的时长。减速、反应和表现仍读现存层数。属性页和图鉴补回时长，无新增存档字段。
- 同条件下，定稿第 30/60/90/120/150/180 步各跳一次，9 秒时剩余 HP 9984.853（旧版 9957.0835），60% 时长残影 3 跳。另核对错开叠层、跳点前到期、重挂后节拍重置。单层、双层分别在第 180、360 步清零。满层冻结 90 步后，第 270 步剩两层，第 450 步清零。首领不冻结，第 360 步清零。霜牢与延长 0.4 秒后的一层凝冰分别在第 300、324 步清零。
- 第 179 步仍能急淬、融化，180 步结束后都不能。最后一跳击杀触发一次传播，到期后击杀不传播。证据见本机 `output/wp09-273/`。这是隔离内存存档下的 GameCore 观测，未验证自然对局平衡。战斗契约审计 77/44/2、17 项怪物和 18 条图鉴，零错误。覆盖清单重生成无内容差异，类型、构建（178 modules，已有大分块提示）、差异检查通过。未运行 Vitest、Playwright 或修改基线，涉及元素时序和详情文字的旧断言留待授权批次。

### 2026-12-26 · WP-09 怪群追击、让行与墙边刷新（v274）

- 针对玩家反馈的寻路问题，在同一开阔场地做固定步对照。没有新增地形阻挡。v273 贴身史莱姆和潜地掘地虫在 30 步中各反向 29 次，同点的 12 只史莱姆走 90 步后仍有 66 对完全重叠。蓄力角兽可被同伴挤走 4 像素。裂地斜向击退后接眩晕，怪物中心可停在 (10.10, 10.10)。左墙正对玩家的射手（场上 13 只）和投手会原地退 180 步。
- `ENEMY_WALK` 与 `EnemyMovement` 管理一步内收步、追击让行、固定同伴绕行、后撤沿墙和软分离。前排挡路且距离仍在缩短时，普通追击按重叠程度让行。直接击退、衰减击退、机关和近炸保险即时限制普通怪中心边距。控制、技能位移、残影仇恨、领域约束及射手残局收拢保留。没有调整基础属性、伤害、冷却或接触半径。
- 五次随机出生点都被墙截短时，第五次只翻转越界分量。固定七处各 8,000 次，距玩家不超过 150 的次数从 501 降至 0（其中左上角附近原有 81 次重合），两版各耗 253,595 次随机调用。特殊指定位置仍独立处理。
- 99 组移动、39 组队列与绕行场景使用隔离内存存档和实际 `updateEnemies`。贴身反向归零，同点群最小间距 7.52。31 组固定阻挡中，180 步内没接触玩家的从 7 组降至 0。直接与衰减击退未越界，角兽、引信、施法和硬控未被同伴挤走。单只射手距玩家 50 时仍不后撤。开阔地七类远程、直追与跟随的抽样轨迹一致。
- 150 只史莱姆围住静止墙角玩家，六个种子，取第 270–360 步每 6 步一帧。中心距离小于半径和一半的怪物对数平均从 99.68 降至 15.90，同期平均贴身只数 13.63 → 7.47。继续移动 2 秒再停 9 秒的单独五组样例中，最远一只距玩家约 60.34 像素。仍有软重叠，密度变化可能影响范围攻击收益，不能据此推断大剑清场耗时或实战难度。
- 本机证据 `output/wp09-274/`。战斗契约审计 77/44/2、17 项怪物与 18 条图鉴，零错误，覆盖清单仅更新源码行号。类型检查、构建（179 modules，已有大分块提示）及差异检查通过。未运行 Vitest / Playwright，移动轨迹、刷怪和碰撞的历史断言留待授权批次，未改基线。

### 2026-12-26 · WP-09 冲锋预警、实际行程和撞墙（v275）

- v274 贴墙平行冲锋的三首巨兽标出 286 像素，四个方向均只走了 7.33 像素。角兽冲锋时间有浮点余量，空地上实际走了 31 步共 222.17 像素。斜撞单独夹取两个坐标，晶甲虫会偏离预警轴线 7.02 像素。
- 三种突进共用 `distanceToWall`，按锁定方向截到首个交点。首领普通与高对比预警、逐步矩形判定共用 `bossChargeLane`。晶甲虫按实际步长做圆头扫掠，保留动作时长与破盾。角兽按余时限步，冲出后按当前领域减速、定身和原 60 Hz 步长估计余程。冻结、外力、领域持续变化仍按实际状态更新。命中沿用原伤害类型、系数、受击与机关去重管线。
- 本机 `output/wp09-275/` 用同一脚本调用真实选招和移动，记录普通预警几何、机关探针和玩家受击。42 组中起手行程与最大可达距离不符 12→0，偏离轴线 12→0，终点外探针被扫到 18→0。贴墙平行的首领均走满 286 像素，角兽空地 30 步共 215 像素，35% 减速时 139.75 像素。角兽末步命中，侧移或站在终点外未受伤，硬直后再次贴身 8 步无追加伤害。晶甲虫斜撞时预警与实走均为 64.36 像素。属受控观测，未作实玩或平衡结论。
- 另复现掘地虫钻地各阶段和硬直角兽仍触发「惊弓」「逆矢」。玩家已同意单独排除这两类接触，保留冲锋末步，下阶段处理。
- 战斗契约审计 77/44/2、17 项怪物、18 条图鉴，零错误。已刷新受击行号。类型检查、构建（179 modules，已有大分块提醒）和差异检查通过。未运行 Vitest / Playwright，旧轨迹、接触时序与预警截图断言留待授权批次。

### 2026-12-26 · WP-09 射手脱离天赋的接触条件（v276）

- v275 近身时先触发射手「惊弓」「逆矢」，随后才排除掘地虫下沉、潜地、钻出预警和角兽硬直的接触伤害。结果是玩家没受到接触攻击，却被弹开 40 像素或射出反击弹，天赋进入 3 秒冷却。
- 按玩家确认将这两类接触排除提前至 `EnemySystem` 的天赋分支前。角兽本步真实冲出时仍按冲锋接触处理。冷却、装填、反击弹公式与攻击类型、角色受击保护、伤害和死亡结算沿用原路径。
- 本机 `output/wp09-276/` 隔离对照 16 种状态 × 两种天赋与无天赋共 48 组。四种排除状态均无位移、装填、反击和天赋冷却。空地和撞墙的末步仍以 `enemy:chargeContact` 命中，钻出和硬直结束后恢复普通接触。同帧与地下虫、地面史莱姆重叠，两种处理顺序下都只响应史莱姆。玩家受击保护期间仍可触发有效接触的天赋。
- 战斗契约审计 77/44/2、17 项怪物、18 条图鉴，零错误，刷新受击行号。类型检查、构建（179 modules，已有大分块提醒）与差异检查通过。未运行 Vitest / Playwright，旧脱离触发与接触基线留待授权批次。未作自然实玩结论。

### 2026-12-26 · WP-09 暗地面上的人物和怪物轮廓（v277）

- 隔离开发版固定位置复现三处画面误导。减速染到贴图透明区域，掘地虫在土流上留下附身效果和领域标记，三首巨兽的两条受击白线能悬在头上。现在减速、超载与缺图元素染色跟着同一动画或静态帧，霜牢改为两侧冰棱。潜地保留土流和残局指引，出土预警与仍有效的状态正常恢复。首领复用当前姿态做短暂亮光，保留原图集。
- 在射手已有的受光处理基础上，分别给元素法师和领域师补一像素冷色、紫色侧光。原帧、脚底锚点、封印牌层次与冲刺透明度保留。大剑原有的剑刃反光已清楚，试加亮边会使刃口显厚，未采用。未修改碰撞、攻击、计时、搜索目标或存档。
- 本机 `output/wp09-277/` 保存 25 组同状态前后帧、另 17 组场景与选稿样本。首领八姿态的受击层均与本体同帧同位置，试稿仅在隔离预览中替换待机。领域师半透明冲刺前后相同。六组潜地状态与清空标记后图像一致，150 只怪物打开、关闭、再打开减速两次结果一致。另核对缺动画/元素贴图回退、两向动作与受击。均为受控画布，未作玩家手感或帧率结论。
- 战斗契约审计 77/44/2、17 项怪物、18 条图鉴，零错误。类型检查、构建（180 modules，已有大分块提醒）和差异检查通过。未运行 Vitest / Playwright，旧版染色与角色像素截图如有断言，留待授权批次复核。

### 2026-12-26 · WP-09 远程蓄力和地面陷阱（v278）

- 眼魔、水母和冲锋原先共用方向箭头，水母放电时仍有箭头。现在凝视用三道同时收束的瞳光，两股电流在蓄力时分开、引导时交汇，冲锋和突刺仍用箭头。炮击用四枚内指尖角，蛛网在金圈内先挂四段丝。持续火地最高的火尖和火星限制在火圈内，落地碎渣仍按爆炸范围绘制。同步离线编排，未覆盖历史预览，未改战斗与存档。
- 本机 `output/wp09-278/` 保存 37 组隔离 Phaser 同状态前后帧，普通和高对比均重复稳定，结束后画面一致。另用固定步推进三组高生命场景，留 23 帧。以起手为第 0 步，眼魔与水母第 48 步同时出手，水母第 120 步结束，另一次在第 72 步打断即撤边。蛛网、炮击、余火观察到预警、生效、撤掉三个阶段。实际扣血仍受受击保护影响。
- 192 组通道边界与冲锋绘制对照一致。半径 24 的余火取 256 个种子 × 60 帧，越界填色矩形由 10,835 个降到 0，半径 18 的离线预览也未见越界。复用离线脚本记录 23 段各 48 帧。战斗契约审计 77/44/2、17 项怪物、18 条图鉴，零错误。类型检查、构建（180 modules，已有大分块提醒）和差异检查通过。未运行 Vitest / Playwright，旧画面断言如有差异留待授权批次，实际混战辨识待玩家确认。

### 2026-12-26 · WP-09 混战飘字、生命变化和敌弹（v279）

- 原先白字、领域大数字和武器粒子会压住角色或敌弹，掉血和药水恢复也会和输出数字读成一串。受伤和药水拾取现在给原有飘字加 `playerHealth` 标记，使用 12px 描边字随角色短暂上浮，遇到顶栏和同列奖励时让位。普通输出和暴击主体从 8px 调到 9px，接近角色、资源条和生命提示时减淡。敌弹加暗边并提到战斗飘字前，高对比白边和反射弹原层级保留。未改数值、判定、模拟计时和存档。
- 本机 `output/wp09-279/` 保存 v278 与本轮隔离画布。验证脚本曾让 Phaser 纹理编号复用固定种子，已隔离渲染随机数再采样。56 组排版与 23 个固定步战斗采样的选定模拟字段、角色与怪物动作前后一致，排除新增的显示标记。混战三档各可见 17、6、3 条，关闭仍保留受伤、回血和反应名。150 条普通数字清空后复用 300 个槽，重绘与首帧相同。
- 另取 35 组实际受击、药水、暂停与受控边界画面。生命 50→39→50，暂停 180 步未消耗显示时间，复玩第 42 步生命提示消失，约 1.5 秒后左上角「升级」撤下。1280×720 铺满与整数模式分别显示 1280×720 和 960×540。隔离生产版键鼠代玩完成元素使五步教程和首波，火元素开局，波次用时 29 秒、20 击杀、无伤，进入休整和属性页，未见页面错误或开发桥。未据此判断后期压力、平衡或真人体验。
- 战斗契约审计 77/44/2、17 项怪物、18 条图鉴，零错误。类型检查、构建（180 modules，已有大分块提醒）和差异检查通过。未运行 Vitest / Playwright。若有旧飘字截图或完整对象断言，留待授权测试批次复核。

### 2026-12-26 · WP-09 本地同步太刀极速流（上游 v260，整合后 v285）

- 在 `codex/wp-09-arena-tech` 的 `67aefa4` 上合入 `upstream/main@e91c11f`。保留上游 v255、v256、v258–260 和 v257 空号，分支原 v255–279 在两份更新日志中统一加 6。文末历史标题、复现版本和证据目录不改。尚未推送或合入远程主线。
- 太刀等级、极速流和退役卡兼容沿用上游。开发版核心和第二次进阶各显示四个不可选占位，终极二选一。保留本地竖卡、真实按键、练习目标与顶部升级徽章。流·极、刀心通明和机关短提示共用避让与清晰字形，敌弹仍在伤害数字前，反射弹留在友方层。生产版太刀开局、练习与续玩继续关闭。
- 明镜最后可见点接入追击、退让和瞄准，接触与已发攻击按真实位置结算。神速按敌方时钟减慢移动与分离，已累计致命的目标退出推挤，首领与怪物沿用当前姿态。保留法师元素到期、掘地与硬直免接触、角兽冲锋末步命中、复活后旧敌群停止结算。千刃归鞘等待已起手乱刃的留刃，沿用上游 #305。
- 隔离开发环境按真实选卡和 Q 键进入神速与千刃。神速 72 步内角色经过 1.2 秒，敌方经过 0.12 秒。千刃在 12 枚时请求归鞘，完成已起手乱刃后收回 14 枚。三档视口检查进阶与终极选卡，960×540 时底部会挡住部分刀形经验条，留作短屏适配。战斗契约审计 74/40/2、17 种怪物、18 条图鉴，零错误。类型检查、生产构建和差异检查通过，保留既有大分块提示。未运行 Vitest / Playwright，旧卡池、时序、断点与界面断言留待授权批次复核。受控画面不能替代自然流程和真人手感验收。

### 2026-12-26 · WP-09 同步太刀正式开放（#306，整合后 v286）

- 在 `67caf35` 基础上合入 `f4e7f0c`。上游 v261 保持原样。WP-09 原 v255–279 最终对应 v262–286，双份更新日志核对 v255 至 v286 共 31 组、101 条，沿用 v257 空号。同步战士预览、居合与 Q 键操作说明。正式版和开发版均可选择太刀极速流。
- 用独立 Chrome 配置打开 v286 生产包。新档首次引导可跳到「雷光一闪」和四个禁用占位，手动练习可以回主菜单，已看教程后可直接选卡并进场。用开发环境生成的模拟第 19 波休整断点继续，选千刃后重载，直接回休整，进入第 20 波时千刃显示 100%。未见开发桥或页面错误，未接触真实玩家档。
- 隔离场景中，掘地虫下潜、地下、出土及角兽硬直均未造成接触伤害或触发惊弓、逆矢。角兽冲锋末步发生位移并转入硬直时，仍结算伤害与两项天赋。底部选卡面板可遮住部分太刀经验条，后续复核小屏布局。
- 战斗契约审计 74/40/2、17 种怪物、18 条图鉴，零错误。类型检查、生产构建（189 模块）及差异检查通过，沿用 Vite 大分块提示。未运行 Vitest / Playwright，旧卡池、时序、断点和界面断言待授权批次复核。以上为局部与受控验证，未评价完整流程平衡。
