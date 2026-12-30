import { IS_DEMO, isProfessionAvailable, isWeaponAvailable } from "../../config/edition";
import { newGrowthLedger } from "./growth/GrowthLedger";
import { KATANA_ENTRY_PAUSED, SHADOW_CORE, SHADOW_SEVER, SHADOW_RETURN, SHADOW_PRACTICE_ENABLED, SHADOW_WEAVE, SHADOW_SWAP, hasKatanaShadow, isKatanaRun } from "../data/katanaRework";
import { KATANA_THRESHOLDS } from "../data/katanaGrowth";
import type { MageWeapon, Profession, ShooterWeapon, WarriorStyle } from "./types";
import type { GameCore } from "./GameCore";
import { WORLD, clamp } from "../data/constants";
import { WARRIOR_BALANCE } from "../data/warriorBalance";
import { createLaserState } from "../data/laser";
import { laserRange } from "./LaserSystem";
import { missileRange } from "./MissileSystem";
import { DOMAIN_UNLOCK_LEVELS, createDomainState } from "../data/domain";
import { DOMAIN_TUTORIAL_STEPS as DS, createDomainTutorialProgress } from "../data/domainTutorial";
import { clearDomainTransient, isDomain } from "./DomainSystem";

/** 武器专属课排在拾取经验球之前；不改变其他职业的既有步骤。 */
export function tutorialGemStep(prof: string | null, mageWeapon: MageWeapon = "arcane"): number {
  if (prof === "mage" && mageWeapon === "domain") return DS.gems;
  return prof === "warrior" ? 5 : 4;
}

export function tutorialTotalSteps(prof: string | null, mageWeapon: MageWeapon = "arcane"): number {
  return tutorialGemStep(prof, mageWeapon) + 1;
}

/**
 * 新手教程练习场（v83 / v89）。
 *
 * 不单独做模式切换：复用同一个 GameCore / 战斗画面，只把波次系统冻结、
 * 放几个 0 伤害高血量木桩。完成或跳过后直接 startGame(prof) 正式开局，
 * 练习场的经验/构筑不会带进正式局。
 *
 * 基础步骤：移动 → 冲刺 → 自动攻击命中 → 职业课 → 经验球 → 完成。
 * 领域师：移动 → 冲刺 → 持续伤害 → 黑洞命中 → 连斩 → 无量 → 属性面板 → 经验球。
 * 敌人 0 伤害、无掉落；玩家不会在教程里死亡。
 *
 * 每步条件满足后**不自动推进**：HUD 出现「下一步」按钮，由玩家点击进入下一步。
 * 法师自动施法会让「命中 / 法阵命中多个目标」瞬间达成，自动推进会让文字一闪而过。
 */
export function startTutorial(
  this: GameCore,
  prof: Profession,
  warriorStyle: WarriorStyle = "katana",
  shooterWeapon: ShooterWeapon = "charged",
  mageWeapon: MageWeapon = "arcane",
) {
  if (!isProfessionAvailable(prof)) return;
  if (IS_DEMO && (!isWeaponAvailable(shooterWeapon) || this.difficultyTier !== 0 || this.fateTax)) return;
  if (KATANA_ENTRY_PAUSED && isKatanaRun({ prof, warriorStyle })) return;
  this.resetGame(
    prof,
    warriorStyle,
    shooterWeapon,
    mageWeapon,
    this.difficultyTier,
    this.fateTax,
  );
  this.tutorialMode = true;
  this.tutorialStep = 0;
  this.tutorialStepReady = false;
  this.tutorialProf = prof;
  this.tutorialStartX = this.player.x;
  this.tutorialStartY = this.player.y;
  this.tutorialDashed = false;
  this.tutorialHit = false;
  this.tutorialProfDone = false;
  this.tutorialSpecialHits = 0;
  this.tutorialMoved = false;
  this.tutorialHeavyDone = false;
  this.tutorialGemPicked = false;
  this.tutorialGemSpawned = false;
  // 教程不弹初始天赋/属性面板，使用职业基础形态教学。
  this.pendingLevels = 0;
  this.startTalentPending = false;
  this.bpMode = null;
  this.slots = [];
  this.growth = newGrowthLedger();
  this.attrRefreshUsed = false;
  this.attrPicks = 0;
  this.attributePoints = 0;
  this.attrQualityBoosts = 0;
  this.attrMilestoneWave = 0;
  this.attrGrantedThisWave = 0;
  this.attrChoices = [];
  this.state = "play";
  this.wavePhase = "fight";
  this.quota = 0;
  this.spawnedThisWave = 0;
  this.enemies = [];
  this.gems = [];
  this.boxes = [];
  this.potions = [];
  // 太刀教学直接使用固有的势，不发旧卡。
  if (prof === "warrior" && warriorStyle === "greatsword") {
    this.player.upCounts["破甲"] = 1;
    this.player.picks.push("破甲");
  }
  // 法师教程临时给火元素：正式开局会重置并要求选择第一元素。
  // 否则练习场没有可施放元素，命中/法阵教学步骤永远无法完成。
  if (prof === "mage" && mageWeapon === "arcane") {
    this.mageElements = ["fire"];
    this.mageElementPickPending = null;
    this.mageElementPickQueue = [];
    this.mageSuit = null;
    this.mageMainElement = null;
    this.mageSubOrder = [];
    this.mageReactionIds = [];
    this.mageReactionUnlockLevels = [];
    this.mageElementPickLevels = [];
    this.mageWheelIndex = 0;
    this.mageCastsInPhase = 0;
    this.mageStaffLevel = 1;
    this.mageStaffXp = 0;
  }
  if (isDomain(this)) this.audio.warmDomain();
  this.view.started();
}

/** 移动与冲刺结束后再布置练习目标，每课从玩家当前位置开始。 */
function prepareWeaponLesson(core: GameCore): void {
  const step = core.tutorialStep;
  if (step < 2) return;
  const p = core.player;
  core.enemies = [];
  core.bullets = [];
  core.texts = [];
  p.dashT = -1;
  if (core.prof === "shooter") {
    if (core.shooterWeapon === "missile") core.clearMissileTransient();
    if (core.shooterWeapon === "laser") core.laser = createLaserState();
  } else if (core.prof === "mage") {
    core.castPhase = "idle";
    core.castT = core.castCd = 0;
  }
  if (step >= tutorialGemStep(core.prof, core.mageWeapon)) return;
  const direction = p.x < WORLD.w / 2 ? 1 : -1;
  if (core.prof === "shooter") {
    spawnDummy.call(core, p.x + direction * lessonRange(core) * 0.7, p.y);
    return;
  }
  const warrior = core.prof === "warrior";
  const x = p.x + direction * (warrior ? 26 : 55);
  const dy = warrior ? 14 : 16;
  const y = clamp(p.y, 20 + dy, WORLD.h - 20 - dy);
  for (const offset of [0, -dy, dy]) spawnDummy.call(core, x, y + offset);
}

function spawnDummy(this: GameCore, x: number, y: number) {
  this.spawnEnemy("slime");
  const e = this.enemies[this.enemies.length - 1];
  e.x = x;
  e.y = y;
  e.hp = e.maxhp = 9999;
  e.speed = 0;
  e.dmg = 0;
  e.r = 5;
  e.xp = 0;
  e.noDrop = true;
  e.noKnock = true;
  e.tutorialDummy = true;
  e.defense = 0;
  e.resistances = {};
}

export const SHADOW_LESSONS = {
  core: SHADOW_CORE,
  return: SHADOW_RETURN,
  sever: SHADOW_SEVER,
  both: "两项齐备",
  weave: SHADOW_WEAVE,
  swap: SHADOW_SWAP,
} as const;
export type ShadowLesson = keyof typeof SHADOW_LESSONS;

/** 独立练习，不改变新手教程的课程、通关条件或已读标记。 */
export function startShadowPractice(core: GameCore, lesson: ShadowLesson = "core") {
  if (!isProfessionAvailable("warrior") || !SHADOW_PRACTICE_ENABLED) return;
  core.startTutorial("warrior", "katana");
  const p = core.player;
  p.picks.push(SHADOW_CORE);
  const ultimate = lesson === "weave" || lesson === "swap" ? SHADOW_LESSONS[lesson] : null;
  if (ultimate || lesson === "return" || lesson === "both") p.picks.push(SHADOW_RETURN);
  if (ultimate || lesson === "sever" || lesson === "both") p.picks.push(SHADOW_SEVER);
  if (ultimate) {
    p.picks.push(ultimate);
    core.katanaXp = KATANA_THRESHOLDS[10];
    core.ultimate.equip(ultimate);
  }
  for (const name of p.picks) p.upCounts[name] = 1;
  // 练习从固定面板出发，保证同一组木桩的飘字能直接比较。
  p.crit = 0;
  p.dx = 1;
  p.dy = 0;
  if (ultimate) {
    // 终极课只观测终极技。初始不满势，允许先走位、冲刺、再按键。
    core.warriorIaiStacks = 0;
    const positions = lesson === "weave"
      ? [[-36,-51],[-24,32],[20,-8],[50,19],[86,-33],[110,42],[142,0]]
      : [[-28,-28],[-6,42],[36,-4],[74,11],[109,-7],[151,18],[176,-19],[195,6]];
    for (const [x,y] of positions) spawnDummy.call(core, p.x + x, p.y + y);
    return;
  }
  core.warriorIaiStacks = WARRIOR_BALANCE.iai.cap;
  const back = !!p.upCounts[SHADOW_RETURN];
  if (back) {
    // 起点侧桩只在钟面落点内。居合后横走可改变回斩起点，之前绕过的侧桩不应被曲线扫中。
    spawnDummy.call(core, p.x, p.y + 27);
    for (const x of [22, 58]) spawnDummy.call(core, p.x + x, p.y);
    for (const y of [-35, 35]) spawnDummy.call(core, p.x + 40, p.y + y);
  }
  // 初始视野宽 480 px。回斩课留出约 86 px 助跑区，最远的侧桩也要完整入镜。
  // 前方近桩可分别受到真身和直线回斩。第三只侧桩放在扩大的索敌区内。
  spawnDummy.call(core, p.x + (back ? 111 : 25), p.y);
  spawnDummy.call(core, p.x + (back ? 222 : 157), p.y);
  // 斩影单项课留一个近侧桩，直观展示开刃到旧 105 px 门槛之间的牵影。
  spawnDummy.call(core, p.x + (back ? 214 : lesson === "sever" ? 72 : 141), p.y - 43);
  spawnDummy.call(core, p.x + (back ? 229 : 170), p.y + 41);
  spawnDummy.call(core, p.x + (back ? 213 : 114), p.y + WARRIOR_BALANCE.shadow.sever.range - 4);
}

/** Each domain lesson starts with fresh targets and snapshots at the player's position. */
function prepareDomainLesson(core: GameCore): void {
  clearDomainTransient(core);
  core.domain = createDomainState();
  core.tutorialDomain = createDomainTutorialProgress();
  core.enemies = [];
  core.texts = [];
  core.player.dashT = -1;
  const step = core.tutorialStep;
  // A legal, fixed demonstration build. These grants never enter the real run.
  if (step >= DS.slash) {
    core.domain.level = DOMAIN_UNLOCK_LEVELS.slash;
    core.domain.upgrades = ["radius", "pull", "slash"];
  }
  if (step >= DS.void) {
    core.domain.level = DOMAIN_UNLOCK_LEVELS.void;
    core.domain.upgrades.push("void");
  }
  if (step < DS.field || step > DS.void) return;
  const p = core.player;
  const direction = p.x < WORLD.w / 2 ? 1 : -1;
  const y = clamp(p.y, 48, WORLD.h - 48);
  for (const [dx, dy] of [[65, 0], [95, -28], [95, 28]])
    spawnDummy.call(core, p.x + direction * dx, y + dy);
}

/** Both keyboard and pause-menu entry count; progression waits until play resumes. */
export function noteTutorialStatsOpened(core: GameCore): void {
  if (core.tutorialMode && isDomain(core) && core.tutorialStep === DS.growth)
    core.tutorialDomain.statsOpened = true;
}

function lessonRange(core: GameCore): number {
  if (core.shooterWeapon === "laser") return laserRange(core);
  if (core.shooterWeapon === "missile") return missileRange(core);
  return core.player.attackRange;
}

/** 练习场仅有一个射手木桩。索敌边界与三把武器各自的判定一致。 */
export function shooterLessonProgress(core: GameCore) {
  const p = core.player;
  const goal = core.shooterWeapon === "laser" ? 2 : 3;
  const current = Math.min(goal, core.tutorialSpecialHits);
  const range = lessonRange(core);
  const target = core.enemies.find((e) => !e.dead && e.tutorialDummy);
  const distance = target ? Math.hypot(target.x - p.x, target.y - p.y) : Infinity;
  const tooFar = core.shooterWeapon === "charged" ? distance >= range : distance > range;
  return { current, goal, tooFar, atRange: !tooFar && distance >= range * 0.6 };
}

/** 每帧检查教程条件；满足后置 ready，等玩家点「下一步」。 */
export function updateTutorial(this: GameCore, dt: number) {
  if (!this.tutorialMode) return;
  // 等待阅读和「下一步」期间仍有自动攻击，木桩只承受本步真实命中，不会被耗尽。
  for (const e of this.enemies) if (e.tutorialDummy && !e.dead) e.hp = e.maxhp;
  if (hasKatanaShadow(this)) return;
  const prof = this.tutorialProf ?? this.prof;
  const total = tutorialTotalSteps(prof, this.mageWeapon);
  if (this.tutorialStep >= total || this.tutorialStepReady) return;
  const p = this.player;
  const step = this.tutorialStep;
  const gemStep = tutorialGemStep(prof, this.mageWeapon);
  let done = false;

  if (step === 0) {
    done =
      this.tutorialMoved ||
      Math.hypot(p.x - this.tutorialStartX, p.y - this.tutorialStartY) >= 40;
  } else if (step === 1) {
    done = this.tutorialDashed;
  } else if (isDomain(this) && step < gemStep) {
    const progress = this.tutorialDomain;
    if (step === DS.field) done = progress.fieldTicks >= 3;
    else if (step === DS.collapse) done = progress.collapseHit;
    else if (step === DS.slash) done = progress.slashTicks >= 5;
    else if (step === DS.void) {
      if (this.enemies.some(e => !e.dead && (e.domainStunUntil ?? 0) > this.time))
        progress.overloadTime += dt;
      done = progress.overloadTime >= 0.45;
    } else if (step === DS.growth) done = progress.statsOpened;
  } else if (step === 2) {
    done = this.tutorialHit;
  } else if (step === 3) {
    if (this.tutorialProf === "shooter") {
      const progress = shooterLessonProgress(this);
      done = progress.atRange && progress.current >= progress.goal;
    } else {
      done = this.tutorialProfDone;
    }
  } else if (prof === "warrior" && step === 4) {
    // 核心演示：太刀积到 8 层势；大剑打出一次重斩。
    done =
      this.warriorStyle === "katana"
        ? this.warriorIaiStacks >= WARRIOR_BALANCE.iai.cap || this.warriorIaiEventSeq > 0
        : this.tutorialHeavyDone;
  } else if (step === gemStep) {
    if (!this.tutorialGemSpawned) {
      this.tutorialGemSpawned = true;
      // 朝场内放，贴墙时仍需主动靠近。
      const direction = p.x < WORLD.w / 2 ? 1 : -1;
      this.gems.push({
        x: p.x + direction * Math.max(64, p.magnet + 16),
        y: clamp(p.y, 16, WORLD.h - 16),
        vx: 0,
        vy: 0,
        v: 0,
      });
    }
    done = this.tutorialGemPicked;
  }
  this.tutorialStepReady = done;
}

/** 玩家点击「下一步」：当前步骤就绪时推进，并重置下一步的判定标记。 */
export function advanceTutorial(this: GameCore) {
  if (!this.tutorialMode || !this.tutorialStepReady) return false;
  const prof = this.tutorialProf ?? this.prof;
  const total = tutorialTotalSteps(prof, this.mageWeapon);
  if (this.tutorialStep >= total) return false;
  this.tutorialStep += 1;
  this.tutorialStepReady = false;
  const step = this.tutorialStep;
  if (step === 2) this.tutorialHit = false;
  if (step === 3) {
    this.tutorialProfDone = false;
    this.tutorialSpecialHits = 0;
  }
  if (prof === "warrior" && step === 4) {
    this.warriorLeapState = null;
    this.tutorialHeavyDone = false;
    this.warriorFlowStacks = 0;
    this.katanaThrusts.length = 0;
    this.katanaGaleCount = 0;
    this.katanaWindShield = 0;
    this.katanaWindShieldT = 0;
    this.katanaSpinCd = 0;
    this.katanaGales.length = 0;
    this.warriorSwingCount = 0;
  }
  if (isDomain(this)) prepareDomainLesson(this);
  else prepareWeaponLesson(this);
  if (step === tutorialGemStep(prof, this.mageWeapon)) this.tutorialGemPicked = false;
  return true;
}

/** 完成/跳过教程：直接正式开局（同一职业），练习场状态全部重建。 */
export function finishTutorial(this: GameCore) {
  if (!this.tutorialMode) return;
  const prof = this.tutorialProf ?? this.prof;
  this.startGame(
    prof,
    this.warriorStyle,
    this.shooterWeapon,
    this.mageWeapon,
    this.difficultyTier,
    this.fateTax,
  );
}
