# 现有战斗内容覆盖清单

> 由 node scripts/audit-combat-contracts.mjs --write 从当前 TypeScript 源码生成；静态声明与接线检查，不是运行时或平衡验收。

共 87 个攻击声明、43 个明确分类的受击调用点、17 份怪物配置，对应 18 条图鉴；HP 扣除收口为 2 处。

## 1. 攻击声明目录

元素使模板的 type 在实际调用处由当前元素覆盖；离子弹头和真伤升级同样显式覆盖 type，form 与技能身份保持独立。领域生命压缩声明身份但不继承增伤。共享一个结算预算的附属束/脉冲/反应使用对应组的技能键，不额外拆分命中。

| 声明表 | 攻击 | 默认 type | form | 特征 | skillId |
| --- | --- | --- | --- | --- | --- |
| ENEMY_ATTACK_PROFILES | lob | fire | ranged | — | enemy:lob |
| ENEMY_ATTACK_PROFILES | thrust | physical | melee | — | enemy:thrust |
| ENEMY_ATTACK_PROFILES | tether | lightning | ranged | — | enemy:tether |
| ENEMY_ATTACK_PROFILES | stomp | physical | melee | — | enemy:stomp |
| ENEMY_ATTACK_PROFILES | gaze | lightning | ranged | — | enemy:gaze |
| ENEMY_ATTACK_PROFILES | collapse | lightning | ranged | — | enemy:collapse |
| ENEMY_ATTACK_PROFILES | sonic | physical | melee | — | enemy:sonic |
| BOSS_ATTACK_PROFILES | stomp | physical | melee | — | boss:stomp |
| BOSS_ATTACK_PROFILES | charge | physical | melee | — | boss:charge |
| BOSS_ATTACK_PROFILES | breath | fire | other | — | boss:breath |
| BOSS_ATTACK_PROFILES | nova | frost | other | — | boss:nova |
| BOSS_ATTACK_PROFILES | spikes | frost | other | — | boss:spikes |
| BOSS_ATTACK_PROFILES | marks | lightning | other | — | boss:marks |
| BOSS_ATTACK_PROFILES | chain | lightning | other | — | boss:chain |
| PLAYER_ATTACK_PROFILES | bladePlace | physical | melee | — | katana:blade-place |
| PLAYER_ATTACK_PROFILES | bladeRecall | physical | melee | — | katana:blade-recall |
| PLAYER_ATTACK_PROFILES | bladeBurst | physical | melee | — | katana:blade-burst |
| PLAYER_ATTACK_PROFILES | bullet | physical | ranged | — | charged:bullet |
| PLAYER_ATTACK_PROFILES | chargedBullet | physical | ranged | — | charged:special |
| PLAYER_ATTACK_PROFILES | fission | physical | ranged | — | charged:fission |
| PLAYER_ATTACK_PROFILES | counterShot | physical | ranged | — | charged:counter |
| PLAYER_ATTACK_PROFILES | trail | energy | ranged | — | charged:trail |
| PLAYER_ATTACK_PROFILES | legacyLaser | physical | other | — | charged:legacyLaser |
| PLAYER_ATTACK_PROFILES | legacyMissile | physical | other | — | charged:legacyMissile |
| PLAYER_ATTACK_PROFILES | laserMain | energy | ranged | ["beam"] | laser:main |
| PLAYER_ATTACK_PROFILES | laserAux | energy | ranged | ["beam"] | laser:auxiliary |
| PLAYER_ATTACK_PROFILES | laserPulse | energy | ranged | ["beam"] | laser:pulse |
| PLAYER_ATTACK_PROFILES | laserScatter | energy | ranged | ["beam"] | laser:scatter |
| PLAYER_ATTACK_PROFILES | missileMain | physical | ranged | ["explosion"] | missile:main |
| PLAYER_ATTACK_PROFILES | missilePursuit | physical | ranged | ["explosion"] | missile:pursuit |
| PLAYER_ATTACK_PROFILES | missileSwarm | physical | ranged | ["explosion"] | missile:swarm |
| PLAYER_ATTACK_PROFILES | missileArc | lightning | ranged | — | missile:arc |
| PLAYER_ATTACK_PROFILES | missileDecode | true | ranged | — | missile:decode |
| PLAYER_ATTACK_PROFILES | missileResonance | lightning | ranged | — | missile:resonance |
| PLAYER_ATTACK_PROFILES | missileBurn | fire | ranged | — | missile:burn |
| PLAYER_ATTACK_PROFILES | mageBody | fire | spell | — | mage:body |
| PLAYER_ATTACK_PROFILES | mageMeteor | fire | spell | ["impact"] | mage:meteor |
| PLAYER_ATTACK_PROFILES | mageRefract | fire | spell | — | mage:refract |
| PLAYER_ATTACK_PROFILES | mageChain | lightning | spell | — | mage:chain |
| PLAYER_ATTACK_PROFILES | mageReaction | fire | spell | — | mage:reaction |
| PLAYER_ATTACK_PROFILES | mageBurn | fire | spell | — | mage:burn |
| PLAYER_ATTACK_PROFILES | mageGround | fire | spell | — | mage:ground |
| PLAYER_ATTACK_PROFILES | katanaCounter | physical | melee | ["slash"] | katana:counter |
| PLAYER_ATTACK_PROFILES | katanaFollow | physical | melee | ["slash"] | katana:follow |
| PLAYER_ATTACK_PROFILES | katanaGuard | physical | melee | ["slash"] | katana:guard |
| PLAYER_ATTACK_PROFILES | katanaSwing | physical | melee | ["slash"] | katana:swing |
| PLAYER_ATTACK_PROFILES | greatswordSwing | physical | melee | ["slash"] | greatsword:swing |
| PLAYER_ATTACK_PROFILES | greatswordHeavy | physical | melee | ["slash", "impact"] | greatsword:heavy |
| PLAYER_ATTACK_PROFILES | warriorAfterblade | physical | melee | — | warrior:iai-afterblade |
| PLAYER_ATTACK_PROFILES | warriorStar | physical | melee | — | warrior:iai-star |
| PLAYER_ATTACK_PROFILES | warriorFlash | physical | melee | — | warrior:iai-flash |
| PLAYER_ATTACK_PROFILES | katanaShadowReturn | physical | melee | — | katana:shadow-return |
| PLAYER_ATTACK_PROFILES | katanaShadowSever | physical | melee | — | katana:shadow-sever |
| PLAYER_ATTACK_PROFILES | katanaShadow | physical | melee | — | katana:shadow-cut |
| PLAYER_ATTACK_PROFILES | shadowWeave | physical | melee | — | katana:shadow-weave |
| PLAYER_ATTACK_PROFILES | shadowSwapPath | physical | melee | — | katana:swap-path |
| PLAYER_ATTACK_PROFILES | shadowSwapRing | physical | melee | — | katana:swap-ring |
| PLAYER_ATTACK_PROFILES | warriorIai | physical | melee | ["slash"] | warrior:iai |
| PLAYER_ATTACK_PROFILES | warriorTri | physical | melee | ["slash"] | warrior:tri |
| PLAYER_ATTACK_PROFILES | warriorTriLeap | physical | melee | ["impact"] | warrior:tri-leap |
| PLAYER_ATTACK_PROFILES | warriorLeap | physical | melee | ["impact"] | warrior:leap |
| PLAYER_ATTACK_PROFILES | warriorFlurry | physical | melee | ["pierce"] | warrior:flurry |
| PLAYER_ATTACK_PROFILES | warriorGale | physical | melee | — | warrior:gale |
| PLAYER_ATTACK_PROFILES | warriorSpin | physical | melee | — | warrior:spin |
| PLAYER_ATTACK_PROFILES | warriorEcho | physical | melee | — | warrior:echo |
| PLAYER_ATTACK_PROFILES | qi | physical | melee | ["slash"] | warrior:qi |
| PLAYER_ATTACK_PROFILES | fissure | physical | melee | ["slash"] | warrior:fissure |
| PLAYER_ATTACK_PROFILES | domainField | gravity | spell | — | domain:field |
| PLAYER_ATTACK_PROFILES | domainHole | gravity | spell | — | domain:hole |
| PLAYER_ATTACK_PROFILES | domainFieldSlash | gravity | spell | ["slash"] | domain:fieldSlash |
| PLAYER_ATTACK_PROFILES | domainHoleSlash | gravity | spell | ["slash"] | domain:holeSlash |
| PLAYER_ATTACK_PROFILES | domainTerminal | gravity | spell | — | domain:terminal |
| PLAYER_ATTACK_PROFILES | domainBirth | gravity | spell | — | domain:birth |
| PLAYER_ATTACK_PROFILES | domainCompression | true | spell | — | domain:compression |
| PLAYER_ATTACK_PROFILES | burn | fire | other | — | common:burn |
| PLAYER_ATTACK_PROFILES | ground | fire | other | — | common:ground |
| PLAYER_ATTACK_PROFILES | shock | physical | melee | — | warrior:shieldShock |
| PLAYER_ATTACK_PROFILES | thorns | physical | other | — | warrior:thorns |
| ARENA_ATTACK_PROFILES | obeliskPulse | physical | other | — | arena:obeliskPulse |
| HOSTILE_ATTACK_PROFILES | projectile | physical | ranged | — | enemy:projectile |
| HOSTILE_ATTACK_PROFILES | contact | physical | melee | — | enemy:contact |
| HOSTILE_ATTACK_PROFILES | chargeContact | physical | melee | — | enemy:chargeContact |
| HOSTILE_ATTACK_PROFILES | bomber | fire | other | — | enemy:bomber |
| HOSTILE_ATTACK_PROFILES | eliteNova | frost | other | — | enemy:eliteNova |
| HOSTILE_ATTACK_PROFILES | groundFire | fire | other | — | enemy:ground:fire |
| HOSTILE_ATTACK_PROFILES | groundFrost | frost | other | — | enemy:ground:frost |
| HOSTILE_ATTACK_PROFILES | groundLightning | lightning | other | — | enemy:ground:lightning |

## 2. 实际受击调用点

直接入口必须提供非可选的 type / form / skillId；表中的联合类型表示当前路径的合法变体。包装入口的兼容缺省不作为新增攻击的声明。

| 源码 | 入口 | type | form | skillId |
| --- | --- | --- | --- | --- |
| [src/game/core/HostileHazards.ts:27](../src/game/core/HostileHazards.ts) | damagePlayer | "physical" \| "energy" \| "gravity" \| "fire" \| "frost" \| "lightning" \| "true" | AttackForm | string |
| [src/game/core/DomainSystem.ts:225](../src/game/core/DomainSystem.ts) | hurtEnemy | "gravity" | "spell" | "domain:field" \| "domain:hole" \| "domain:fieldSlash" \| "domain:holeSlash" \| "domain:terminal" |
| [src/game/core/DomainSystem.ts:307](../src/game/core/DomainSystem.ts) | hurtEnemy | "gravity" | "spell" | "domain:birth" |
| [src/game/core/BossSystem.ts:207](../src/game/core/BossSystem.ts) | damagePlayer | "physical" \| "fire" \| "frost" \| "lightning" | "melee" \| "other" | "boss:stomp" \| "boss:charge" \| "boss:breath" \| "boss:nova" \| "boss:spikes" \| "boss:marks" \| "boss:chain" |
| [src/game/core/KatanaShadow.ts:135](../src/game/core/KatanaShadow.ts) | hurtEnemy | "physical" | "melee" | "katana:shadow-return" \| "katana:shadow-sever" \| "katana:shadow-cut" |
| [src/game/core/MeleeSystem.ts:113](../src/game/core/MeleeSystem.ts) | hurtEnemy | "physical" \| "energy" \| "gravity" \| "fire" \| "frost" \| "lightning" \| "true" | AttackForm | string |
| [src/game/core/WarriorSystem.ts:354](../src/game/core/WarriorSystem.ts) | hurtEnemy | "physical" | "melee" | "warrior:iai" |
| [src/game/core/WarriorSystem.ts:501](../src/game/core/WarriorSystem.ts) | hurtEnemy | "physical" | "melee" | "warrior:iai-flash" |
| [src/game/core/WarriorSystem.ts:555](../src/game/core/WarriorSystem.ts) | hurtEnemy | "physical" | "melee" | "warrior:iai-afterblade" |
| [src/game/core/WarriorSystem.ts:668](../src/game/core/WarriorSystem.ts) | hurtEnemy | "physical" | "melee" | "warrior:iai-afterblade" |
| [src/game/core/WarriorSystem.ts:702](../src/game/core/WarriorSystem.ts) | hurtEnemy | "physical" | "melee" | "warrior:iai-star" |
| [src/game/core/WarriorSystem.ts:859](../src/game/core/WarriorSystem.ts) | hurtEnemy | "physical" | "melee" | "warrior:gale" |
| [src/game/core/WarriorSystem.ts:1140](../src/game/core/WarriorSystem.ts) | hurtEnemy | "physical" | "melee" | "warrior:qi" \| "warrior:fissure" |
| [src/game/core/WarriorSystem.ts:1488](../src/game/core/WarriorSystem.ts) | hurtEnemy | "physical" | "melee" | "warrior:flurry" |
| [src/game/core/EnemyBehaviors.ts:37](../src/game/core/EnemyBehaviors.ts) | damagePlayer | "physical" \| "fire" \| "lightning" | "ranged" \| "melee" | "enemy:lob" \| "enemy:thrust" \| "enemy:tether" \| "enemy:stomp" \| "enemy:gaze" \| "enemy:collapse" \| "enemy:sonic" |
| [src/game/core/CounterCut.ts:145](../src/game/core/CounterCut.ts) | hurtEnemy | "physical" | "melee" | "katana:counter" \| "katana:follow" \| "katana:guard" |
| [src/game/core/ShadowUltimate.ts:189](../src/game/core/ShadowUltimate.ts) | hurtEnemy | "physical" | "melee" | "katana:shadow-weave" \| "katana:swap-path" \| "katana:swap-ring" |
| [src/game/core/KatanaBlades.ts:23](../src/game/core/KatanaBlades.ts) | hurtEnemy | "physical" | "melee" | "katana:blade-place" \| "katana:blade-recall" \| "katana:blade-burst" |
| [src/game/core/MissileCombat.ts:15](../src/game/core/MissileCombat.ts) | hurtEnemy | "physical" \| "energy" \| "gravity" \| "fire" \| "frost" \| "lightning" \| "true" | AttackForm | string |
| [src/game/core/MissileCombat.ts:134](../src/game/core/MissileCombat.ts) | hurtEnemy | "physical" \| "lightning" | "ranged" | "missile:main" \| "missile:pursuit" \| "missile:swarm" |
| [src/game/core/MissileCombat.ts:247](../src/game/core/MissileCombat.ts) | hurtEnemy | "fire" | "ranged" | "missile:burn" |
| [src/game/core/LaserSystem.ts:164](../src/game/core/LaserSystem.ts) | hurtEnemy | "energy" | "ranged" | "laser:main" |
| [src/game/core/LaserSystem.ts:201](../src/game/core/LaserSystem.ts) | hurtEnemy | "energy" | "ranged" | "laser:auxiliary" |
| [src/game/core/LaserSystem.ts:276](../src/game/core/LaserSystem.ts) | hurtEnemy | "energy" | "ranged" | "laser:pulse" |
| [src/game/core/LaserSystem.ts:296](../src/game/core/LaserSystem.ts) | hurtEnemy | "energy" | "ranged" | "laser:scatter" |
| [src/game/core/ElementSystem.ts:196](../src/game/core/ElementSystem.ts) | hurtEnemy | MageElement | "spell" | "mage:reaction" |
| [src/game/core/ElementSystem.ts:430](../src/game/core/ElementSystem.ts) | hurtEnemy | "lightning" | "spell" | "mage:chain" |
| [src/game/core/ElementSystem.ts:867](../src/game/core/ElementSystem.ts) | applyEnemyDotDamage | "physical" \| "energy" \| "gravity" \| "fire" \| "frost" \| "lightning" \| "true" | "spell" | "mage:burn" \| "mage:ground" |
| [src/game/core/CombatSystem.ts:743](../src/game/core/CombatSystem.ts) | hurtEnemy | "physical" | "melee" | "warrior:shieldShock" |
| [src/game/core/CombatSystem.ts:882](../src/game/core/CombatSystem.ts) | hurtEnemy | "physical" | "other" | "warrior:thorns" |
| [src/game/core/CombatSystem.ts:934](../src/game/core/CombatSystem.ts) | applyEnemyDotDamage | "physical" \| "energy" \| "gravity" \| "fire" \| "frost" \| "lightning" \| "true" | AttackForm | string |
| [src/game/core/SpecialSystem.ts:136](../src/game/core/SpecialSystem.ts) | hurtEnemy | "physical" \| "true" | "other" | "charged:legacyLaser" |
| [src/game/core/SpecialSystem.ts:223](../src/game/core/SpecialSystem.ts) | hurtEnemy | "physical" | "other" | "charged:legacyMissile" |
| [src/game/core/EnemySystem.ts:324](../src/game/core/EnemySystem.ts) | damagePlayer | "frost" | "other" | "enemy:eliteNova" |
| [src/game/core/EnemySystem.ts:430](../src/game/core/EnemySystem.ts) | damagePlayer | "fire" | "other" | "enemy:bomber" |
| [src/game/core/EnemySystem.ts:724](../src/game/core/EnemySystem.ts) | damagePlayer | "physical" | "melee" | "enemy:contact" \| "enemy:chargeContact" |
| [src/game/core/MageSystem.ts:169](../src/game/core/MageSystem.ts) | hurtEnemy | MageElement | "spell" | "mage:body" |
| [src/game/core/MageSystem.ts:305](../src/game/core/MageSystem.ts) | hurtEnemy | MageElement | "spell" | "mage:refract" |
| [src/game/core/MageSystem.ts:460](../src/game/core/MageSystem.ts) | hurtEnemy | MageElement | "spell" | "mage:body" \| "mage:meteor" |
| [src/game/core/MageSystem.ts:588](../src/game/core/MageSystem.ts) | hurtEnemy | "lightning" | "spell" | "mage:body" |
| [src/game/core/ProjectileSystem.ts:104](../src/game/core/ProjectileSystem.ts) | hurtEnemy | "physical" \| "energy" \| "gravity" \| "fire" \| "frost" \| "lightning" \| "true" | AttackForm | string |
| [src/game/core/ProjectileSystem.ts:167](../src/game/core/ProjectileSystem.ts) | hurtEnemy | "energy" | "ranged" | "charged:trail" |
| [src/game/core/ProjectileSystem.ts:200](../src/game/core/ProjectileSystem.ts) | damagePlayer | "physical" \| "energy" \| "gravity" \| "fire" \| "frost" \| "lightning" \| "true" | AttackForm | string |

## 3. 全部怪物基础防御

值来自 ETYPES 及其引用配置，尚未乘生成波次/精英/难度。缺省明确按 0 展示，工具不向配置写入中性字段。物理、能量和引力共用护甲。抗性只列注册表中 resistance 策略类型。控制免疫和递减由独立系统拥有，不能由抗性数值推导。

材质按攻击特征匹配，只取最高一项，最多 +15%。真实伤害不参与匹配。

| 类型 | 基础HP | 基础攻击 | 护甲 | 通用减伤 | fire | frost | lightning | 材质弱点 | 来源 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| lobber | 30 | 14 | 18 | 0（缺省） | 0.35 | -0.15 | 0（缺省） | 无 | [src/game/data/enemies.ts:10](../src/game/data/enemies.ts) |
| bulwark | 55 | 12 | 45 | 0（缺省） | -0.1 | 0.2 | 0（缺省） | impact +0.15 | [src/game/data/enemies.ts:12](../src/game/data/enemies.ts) |
| tether | 24 | 10 | 10 | 0（缺省） | 0（缺省） | -0.1 | 0.35 | 无 | [src/game/data/enemies.ts:14](../src/game/data/enemies.ts) |
| shooter_elite | 32 | 12 | 12 | 0（缺省） | 0（缺省） | 0.15 | 0.25 | pierce +0.15 | [src/game/data/enemies.ts:16](../src/game/data/enemies.ts) |
| drummer_elite | 40 | 8 | 12 | 0（缺省） | 0（缺省） | 0（缺省） | 0（缺省） | pierce +0.15 | [src/game/data/enemies.ts:19](../src/game/data/enemies.ts) |
| boss_three | 1600 | 24 | 60 | 0（缺省） | 0.1 | 0.1 | 0.1 | 无 | [src/game/data/boss.ts:4](../src/game/data/boss.ts) |
| slime | 19 | 10 | 25 | 0（缺省） | 0.05 | 0（缺省） | 0（缺省） | 无 | [src/game/data/enemies.ts:23](../src/game/data/enemies.ts) |
| bat | 13 | 8 | 10 | 0（缺省） | 0（缺省） | 0（缺省） | 0（缺省） | slash +0.15 | [src/game/data/enemies.ts:35](../src/game/data/enemies.ts) |
| brute | 65 | 18 | 60 | 0（缺省） | 0.2 | -0.15 | 0（缺省） | impact +0.15 | [src/game/data/enemies.ts:36](../src/game/data/enemies.ts) |
| shooter | 22 | 10 | 15 | 0（缺省） | 0（缺省） | 0.15 | 0.2 | pierce +0.15 | [src/game/data/enemies.ts:50](../src/game/data/enemies.ts) |
| bomber | 16 | 20 | 18 | 0（缺省） | 0.35 | -0.15 | 0（缺省） | pierce +0.15 | [src/game/data/enemies.ts:63](../src/game/data/enemies.ts) |
| splitter | 30 | 9 | 20 | 0（缺省） | 0（缺省） | 0（缺省） | -0.15 | slash +0.15 | [src/game/data/enemies.ts:76](../src/game/data/enemies.ts) |
| splitling | 12 | 5 | 10 | 0（缺省） | 0（缺省） | 0（缺省） | -0.15 | slash +0.15 | [src/game/data/enemies.ts:90](../src/game/data/enemies.ts) |
| charger | 44 | 14 | 30 | 0（缺省） | 0（缺省） | 0（缺省） | 0（缺省） | 无 | [src/game/data/enemies.ts:103](../src/game/data/enemies.ts) |
| drummer | 28 | 6 | 10 | 0（缺省） | 0（缺省） | 0（缺省） | 0（缺省） | pierce +0.15 | [src/game/data/enemies.ts:114](../src/game/data/enemies.ts) |
| spinner | 26 | 8 | 12 | 0（缺省） | -0.15 | 0（缺省） | 0（缺省） | slash +0.15 | [src/game/data/enemies.ts:126](../src/game/data/enemies.ts) |
| burrower | 40 | 16 | 20 | 0（缺省） | 0（缺省） | 0.15 | 0（缺省） | impact +0.15 | [src/game/data/enemies.ts:139](../src/game/data/enemies.ts) |

岩石兽（普通/特殊/子体）、岩石巨兽（精英） 共用 brute 基础配置；生成修正单独应用，因此配置数与图鉴条目数不同。

| 图鉴 | 角色 | 配置 |
| --- | --- | --- |
| 熔岩投手 | 普通/特殊/子体 | lobber |
| 晶甲虫 | 普通/特殊/子体 | bulwark |
| 缚电水母 | 普通/特殊/子体 | tether |
| 飞行眼魔 | 精英 | shooter_elite |
| 战鼓祭司 | 精英 | drummer_elite |
| 三首巨兽 | 首领 | boss_three |
| 史莱姆 | 普通/特殊/子体 | slime |
| 蝙蝠 | 普通/特殊/子体 | bat |
| 岩石兽 | 普通/特殊/子体 | brute |
| 射手 | 普通/特殊/子体 | shooter |
| 火囊虫 | 普通/特殊/子体 | bomber |
| 裂胶史莱姆 | 普通/特殊/子体 | splitter |
| 小史莱姆 | 普通/特殊/子体 | splitling |
| 角兽 | 普通/特殊/子体 | charger |
| 战鼓手 | 普通/特殊/子体 | drummer |
| 织网蛛 | 普通/特殊/子体 | spinner |
| 掘地虫 | 普通/特殊/子体 | burrower |
| 岩石巨兽 | 精英 | brute |

无图鉴引用的配置：无。未来若为隐藏子体等故意省略，需在内容契约记录原因。

## 4. HP 应用收口

| 源码 | 函数 |
| --- | --- |
| [src/game/core/EnemyDamageApplication.ts:77](../src/game/core/EnemyDamageApplication.ts) | applyEnemyHpDamage |
| [src/game/core/CombatSystem.ts:832](../src/game/core/CombatSystem.ts) | damagePlayer |

## 5. 保留的机制语义

- 快照：弹丸按发射时，旧燃烧 DPS 按施加时而增伤按跳取，元素 DoT 按跳实时，导弹按齐射，领域按场/洞快照；不重排 RNG。

- 触发：普通命中、连续 hit 与 dot 分开；各武器继续拥有暴击、吸血、XP 和派生共享预算，纯 DoT 不获得普通命中特效。

- 防守：护甲/元素抗性/tough 在纯计算层；盾/闪避/无敌、最终难度与 Boss 状态在编排/应用层；控制规则独立。

- 精度与计量：同击分量分别过防御后相加，实扣保留小数。最高一击在最终修正前取同击总量，纯持续不参评。领域形成时只有引力主爆的实际扣血参与普通吸血。

- 本工具只检查实际入口的显式字段与 HP 扣除位置，不证明每项机制的运行时结果；编译与构建另行执行。
