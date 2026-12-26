import { preloadBossArt, registerBossPortrait } from "../rendering/BossArt";
import { MonsterAnimation, preloadMonsterAnimation } from "../rendering/MonsterAnimation";
import { preloadLaserVfx } from "../rendering/vfx/laser/LaserVfxPhaser";
import { preloadMissileVfx } from "../rendering/vfx/missile/MissileVfxPhaser";
import { clearMissileTransient } from "../core/MissileSystem";
import { DomainCharacter, DOMAIN_CHARACTER, registerDomainCharacter } from '../rendering/characters/DomainCharacter';
import { DomainNumbers, preloadDomainArt } from '../rendering/DomainRenderer';
import type { BossPhase, Enemy, FloatingText } from '../core/types';
import type { DomainWeaponState } from "../data/domain";
import { resolveBgmScene } from "../data/audioCatalog";
import { getDisplayPreferences } from "../../services/DisplaySettings";
import { HITSTOP_EVENTS, Hitstop } from "../rendering/Hitstop";
import { LaserV137Bridge } from "../rendering/vfx/laser/LaserV137Bridge";
import { LaserVfxPlayer, type LaserVfxCommand } from "../rendering/vfx/laser/LaserVfxPlayer";
import { drawLaserVfxPainter } from "../rendering/vfx/laser/LaserVfxPainter";
import Phaser from "phaser";
import { GameCore } from "../core/GameCore";
import { FixedClock } from "../core/FixedClock";
import { GameUI } from "../../ui/GameUI";
import { DevPanel } from "../../ui/DevPanel";
import { TouchControls } from "../../ui/TouchControls";
import { OrientationGate } from "../../ui/OrientationGate";
import { PixelPainter } from "../rendering/PixelPainter";
import { draw } from "../rendering/draw";
import { SPR } from "../rendering/sprites";
import { registerSprite } from "../rendering/assetRegistry";
import { IAI_SPIN_SLASH, registerIaiSpinSlash } from "../rendering/vfx/iaiSpinSlash";
import {
  GREATSWORD_SLASH_SHEETS,
  registerGreatswordSlash,
} from "../rendering/vfx/greatswordSlash";
import { KATANA_DASH, registerKatanaDash } from "../rendering/vfx/katanaDash";
import { MageCharacter, MAGE_CHARACTER, registerMageCharacter } from "../rendering/characters/MageCharacter";
import { MageVfx, MAGE_VFX, registerMageVfx } from "../rendering/vfx/MageVfx";
import { KatanaCharacter, KATANA_CHARACTER, registerKatanaCharacter } from "../rendering/characters/KatanaCharacter";
import { GreatswordCharacter, GREATSWORD_CHARACTER, registerGreatswordCharacter } from "../rendering/characters/GreatswordCharacter";
import { ShooterCharacter, SHOOTER_CHARACTER, registerShooterCharacter } from "../rendering/characters/ShooterCharacter";
import { W, H, WORLD, SHAKE_MAX, clamp } from "../data/constants";
import { UPGRADES } from "../data/talents";
import { LEVEL_GROWTH } from "../data/levelGrowth";
import { SPECIAL_LEVELS, SPECIAL_UPGRADES } from "../data/specialShot";
import type { Talent } from "../core/types";

declare global {
  interface Window {
    __PIXEL_ROGUE__?: {
      core: GameCore;
      scene: GameScene;
      talents: readonly Talent[];
      /** e2e：允许压测时把等级成长置零做 A/B，正式构建不暴露。 */
      levelGrowth: typeof LEVEL_GROWTH;
      counts: () => { graphics: number; images: number; text: number };
    };
  }
}

/** 外部贴图清单：由 scripts/pixelize.mjs 在入库时维护，缺失即表示全部使用程序化贴图。 */
const SPRITE_MANIFEST = "assets/sprites/manifest.json";

/** 太刀刀光素材（PR #172）：10 帧 32×32 横向精灵表，透明度已烘焙。 */
const TAIDAO_SLASH_SHEETS = [
  ["taidao-slash-", "assets/vfx/taidao-slash-32x32-10f.png"],
  ["taidao-slash-ccw-", "assets/vfx/taidao-slash-ccw-32x32-10f.png"],
] as const;
const TAIDAO_SLASH_FRAMES = 10;
const TAIDAO_SLASH_SIZE = 32;

function loadImageElement(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`贴图解码失败: ${url}`));
    image.src = url;
  });
}

export class GameScene extends Phaser.Scene {
  readonly core = new GameCore();
  private painter!: PixelPainter;
  private ui!: GameUI;
  /** Issue #95：触控操作层，非触屏设备下内部不启用（所有方法为空操作） */
  private touch?: TouchControls;
  /** Issue #96：竖屏引导闸门，与触控层共用同一套设备判定 */
  private orient?: OrientationGate;
  /** 开发者作弊面板：仅 DEV 构建存在（生产包无入口、无控制桥） */
  private dev?: DevPanel;
  private clock = new FixedClock();
  /** 尚未经过固定步采样的按键。值记录采样后还应不应保持按下。 */
  private readonly unsampledKeys = new Map<string, boolean>();
  private readonly laserBridge = new LaserV137Bridge();
  private readonly laserPlayer = new LaserVfxPlayer();
  private readonly katanaCharacter = new KatanaCharacter();
  private readonly greatswordCharacter = new GreatswordCharacter();
  private readonly domainCharacter = new DomainCharacter();
  private domainNumbers = new DomainNumbers(this);
  private readonly drawDomainNumber=(t:FloatingText)=>this.domainNumbers.draw(this.painter,t);
  private readonly shooterCharacter = new ShooterCharacter();
  private readonly mageCharacter = new MageCharacter();
  private readonly mageVfx = new MageVfx();
  private readonly monsterAnimation = new MonsterAnimation();
  private readonly hitstop = new Hitstop();
  private seenTexts = new WeakSet<FloatingText>();
  private lastSettledIaiId = 0;
  private lastDomainRef: DomainWeaponState | null = null;
  private lastBlackHoleId: number | null = null;
  private lastBossEnemy: Enemy | null = null;
  private lastBossPhase: BossPhase | null = null;
  private hasRenderedPlayFrame = false;
  private readonly drawMonster = (e: Enemy) => this.monsterAnimation.draw(this.painter, e);
  private readonly drawCharacter = (x: number, y: number) =>
    this.domainCharacter.draw(this.painter, x, y) || this.katanaCharacter.draw(this.painter, x, y) || this.greatswordCharacter.draw(this.painter, x, y) || this.shooterCharacter.drawBody(this.painter, x, y) || this.mageCharacter.draw(this.painter, x, y);
  private readonly drawShooterWeapon = () => this.shooterCharacter.drawWeapon(this.painter);
  private readonly drawShooterEcho = (x: number, y: number, angle: number, alpha: number) =>
    this.shooterCharacter.drawEcho(this.painter, x, y, angle, alpha);
  private laserCommands: readonly LaserVfxCommand[] = [];
  private readonly drawLaserAnimation = () => drawLaserVfxPainter(this.painter, this.laserCommands);
  private specialTest:
    | "special-max"
    | "dash-special"
    | "special-swarm"
    | "enemy-demo"
    | "partial-true"
    | null = null;
  private testReady = false;
  private testAnchors: { x: number; y: number }[] = [];
  /** special-swarm 沙盒的目标怪数量 */
  private readonly swarmTarget = 80;
  private stars = Array.from({ length: 60 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    v: Math.random() * 6 + 2,
    s: Math.random() * 2 + 0.5,
  }));
  constructor() {
    super("Game");
  }
  preload() {
    preloadMonsterAnimation(this);
    preloadDomainArt(this);
    preloadBossArt(this);
    preloadLaserVfx(this);
    preloadMissileVfx(this);
  }
  create() {
    for (const [key, canvas] of Object.entries(SPR))
      this.textures.addCanvas(key, canvas);
    registerBossPortrait(this);
    this.painter = new PixelPainter(this);
    // Phaser 在 POST_STEP 才清空键盘队列，同一帧后续事件可能再次分发前一个对象。
    const handled = new WeakSet<KeyboardEvent>();
    const heldKeys = new Map<string, string>();
    const clearInput = () => {
      heldKeys.clear();
      this.unsampledKeys.clear();
      this.core.keys = {};
      this.touch?.reset();
      this.clock.reset();
    };
    this.ui = new GameUI(this.core, clearInput);
    if (import.meta.env.DEV) this.dev = new DevPanel(this.core);
    this.touch = new TouchControls(this.core, this.game.canvas);
    // 与触控层共用判定结果：桌面拖窄窗口不该弹横屏提示
    this.orient = new OrientationGate(this.core, this.touch.active, () => this.ui.cancelResumeCountdown());
    this.cameras.main.setBounds(0, 0, WORLD.w, WORLD.h).setRoundPixels(true);
    const down = (event: KeyboardEvent) => {
      if (handled.has(event) || event.defaultPrevented || event.isComposing) return;
      handled.add(event);
      const key = event.key.toLowerCase();
      const activate = key === "enter" || key === " ";
      const control = activate && event.target instanceof Element &&
        event.target.closest("button, input, select, textarea, summary, [role=button]");
      // Ctrl+R 等系统组合键不能重开胜利断点或改选卡。保留单独按修饰键时的自定义绑定。
      if ((event.ctrlKey && key !== "control") || (event.altKey && key !== "alt") ||
          (event.metaKey && key !== "meta")) {
        if (control && control.matches("button, summary, [role=button]")) event.preventDefault();
        return;
      }
      if (this.orient?.blocked || (event.repeat && (activate || key === "escape"))) {
        if (activate || key === "tab" || key === "escape") event.preventDefault();
        return;
      }
      if (this.ui.handleMenuKey(event)) return;
      // 聚焦按钮时优先让浏览器激活它，不能同时冲刺、推进教程或开波。
      if (control) return;
      if (this.core.state === "play" && [" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key))
        event.preventDefault();
      if (event.repeat) return;
      // 教程快捷键优先于普通输入；F 下一步 / 开始正式战斗，X 跳过。
      if (this.ui.handleTutorialKey(key)) {
        event.preventDefault();
        return;
      }
      // e2e 真伤对比：T 切换「完全真实伤害」，无需刷新页面。
      if (this.specialTest === "partial-true" && key === "t") {
        const fullTrue = this.core.specialUpgrades.includes("trueDamage");
        this.core.specialUpgrades = fullTrue
          ? ["partialTrue"]
          : ["partialTrue", "trueDamage"];
        this.core.specialLoaded = true;
        this.core.addText(
          this.core.player.x,
          this.core.player.y - 20,
          fullTrue ? "完全真实伤害：关" : "完全真实伤害：开",
          "#57e6ff",
          true,
          true,
        );
        event.preventDefault();
        return;
      }
      // 覆盖层优先：图鉴打开时暂停键 / Esc 只关闭图鉴，不恢复游戏（Issue #78 / #81）
      if (key === this.core.keybinds.pause || key === "escape") {
        event.preventDefault();
        if (this.ui.dismissOverlay()) return;
        // 恢复倒数期间再按暂停：取消倒数并回到暂停界面，不直接开打
        if (this.ui.cancelResumeCountdown()) return;
        if (key === this.core.keybinds.pause) this.core.togglePause();
        else if (this.core.state === "stats") this.core.toggleStats();
        else if (this.core.state === "pause") this.core.togglePause();
        return;
      }
      // 倒数期间只接受暂停键，避免 C / 下一波等快捷键绕过倒数
      if (this.ui.isResumeCounting()) return;
      if (key !== "m" && this.ui.hasOverlay()) return;
      // 先处理弹窗与恢复倒数。未满势时冲刺键继续走原有短按与按住逻辑。
      if (
        !this.core.startTalentPending &&
        (key === this.core.keybinds.iai || key === this.core.keybinds.dash) &&
        this.core.releaseIai()
      ) {
        event.preventDefault();
        return;
      }
      if (key === this.core.keybinds.stats) {
        event.preventDefault();
        this.core.toggleStats();
        return;
      }
      // 只在可操控时记录按住状态。恢复时不补发暂停期间按下的移动与冲刺。
      const kb = this.core.keybinds;
      if (this.core.state === "play" && [kb.up, kb.down, kb.left, kb.right, kb.dash,
          "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        this.core.keys[key] = true;
        // 首张天赋确认前冻结模拟，期间已经松开的键不能带到战斗。
        if (!this.core.startTalentPending) this.unsampledKeys.set(key, true);
        if (event.code) heldKeys.set(event.code, key);
      }
      // v128：休整面板「下一波」快捷键（默认 F，可在设置中改）。
      if (
        key === this.core.keybinds.nextWave &&
        this.ui.canUseNextWaveShortcut()
      ) {
        event.preventDefault();
        this.ui.nextWave();
        return;
      }
      if (key === "m") {
        this.core.audio.muted = !this.core.audio.muted;
        this.core.addText(
          this.core.player.x,
          this.core.player.y - 14,
          this.core.audio.muted ? "静音" : "声音开",
          "#9aa3c7",
        );
      }
      // 一次按键只选择当前面板。天赋耗尽后可能立即切到属性面板。
      if (this.core.state === "play") {
        if (this.core.bpMode === "level" && ["1", "2", "3"].includes(key)) {
          event.preventDefault();
          this.ui.choose(Number(key) - 1);
          return;
        }
        if (this.core.bpMode === "attr" && ["1", "2", "3", "4"].includes(key)) {
          event.preventDefault();
          this.core.chooseAttr(Number(key) - 1);
          return;
        }
      }
      if (
        this.core.state === "play" &&
        this.core.bpMode === "attr" &&
        key === "r"
      ) {
        event.preventDefault();
        this.core.refreshAttr();
        return;
      }
      if (this.core.state === "over" && key === "r" && this.core.canRetry)
        this.core.startGame(
          this.core.prof,
          this.core.warriorStyle,
          this.core.shooterWeapon,
          this.core.mageWeapon,
          this.core.difficultyTier,
          this.core.fateTax,
        );
    };
    const up = (event: KeyboardEvent) => {
      if (handled.has(event)) return;
      handled.add(event);
      // 按住期间切换 Shift 或输入布局，keyup 的 key 可能已与按下时不同。
      const key = heldKeys.get(event.code) ?? event.key.toLowerCase();
      heldKeys.delete(event.code);
      if ([...heldKeys.values()].includes(key)) return;
      // 极短的按下和抬起可在同一个 1/60 秒间隙中发生，移动和冲刺要一起采样。
      if (this.unsampledKeys.has(key)) this.unsampledKeys.set(key, false);
      else this.core.keys[key] = false;
    };
    const onBlur = () => {
      clearInput();
      this.core.audio.setWindowFocused(false);
      // 并排窗口失焦不一定触发 visibilitychange，两个事件都要能中断倒数。
      if (this.ui.cancelResumeCountdown()) return;
      if (this.core.state === "play") this.core.togglePause();
    };
    const onFocus = () => {
      if (!document.hidden && document.hasFocus()) this.core.audio.setWindowFocused(true);
    };
    const hidden = () => {
      if (document.hidden) onBlur();
      else onFocus();
    };
    this.input.keyboard?.on("keydown", down).on("keyup", up);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", hidden);
    this.core.audio.setWindowFocused(!document.hidden && document.hasFocus());
    this.events.once("shutdown", () => {
      this.input.keyboard?.off("keydown", down).off("keyup", up);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", hidden);
      this.touch?.dispose();
      this.orient?.dispose();
      this.dev?.dispose();
      this.ui.dispose();
      this.core.audio.dispose();
      this.laserBridge.reset();
      this.laserPlayer.reset();
      this.laserCommands = [];
      this.katanaCharacter.reset();
      this.greatswordCharacter.reset();
      this.domainCharacter.reset();this.domainNumbers.dispose();
      this.shooterCharacter.reset();
      this.mageCharacter.reset();
      this.mageVfx.reset();
      this.monsterAnimation.reset();
      this.resetHitstopTracking();
      if (import.meta.env.DEV) delete window.__PIXEL_ROGUE__;
    });
    // Explicit test mode only; production bundles contain no control bridge.
    if (import.meta.env.DEV && import.meta.env.MODE === "e2e")
      window.__PIXEL_ROGUE__ = {
        core: this.core,
        scene: this,
        talents: UPGRADES,
        levelGrowth: LEVEL_GROWTH,
        counts: () => this.painter.counts,
      };
    void this.loadSpriteOverrides();
    void this.loadTaidaoSlash();
    void this.loadIaiSpinSlash();
    void this.loadGreatswordSlashes();
    void this.loadKatanaDash();
    void this.loadDomainCharacter();
    void this.loadKatanaCharacter();
    void this.loadGreatswordCharacter();
    void this.loadShooterCharacter();
    void this.loadMageCharacter();
    void this.loadMageVfx();
    const testName = new URLSearchParams(window.location.search).get("test");
    this.specialTest =
      import.meta.env.DEV && import.meta.env.MODE === "e2e"
        ? testName === "dash-special"
          ? "dash-special"
          : testName === "special-swarm"
            ? "special-swarm"
            : testName === "special-max"
              ? "special-max"
              : testName === "enemy-demo"
                ? "enemy-demo"
                : testName === "partial-true"
                  ? "partial-true"
                  : null
        : null;
    if (this.specialTest) this.core.startGame();
  }

  private tickSpecialTest() {
    const core = this.core;
    if (!this.testReady) {
      if (
        core.state !== "play" ||
        (core.phase !== "play" &&
          this.specialTest !== "enemy-demo" &&
          this.specialTest !== "partial-true")
      )
        return;
      core.specialLevel = SPECIAL_LEVELS.length;
      core.specialXp = 0;
      core.specialUpgrades =
        this.specialTest === "dash-special"
          ? []
          : this.specialTest === "partial-true"
            ? SPECIAL_UPGRADES.filter((u) => u.id === "partialTrue").map(
                (u) => u.id,
              )
            : SPECIAL_UPGRADES.map((upgrade) => upgrade.id);
      if (this.specialTest === "dash-special") {
        const dash = UPGRADES.find((u) => u.n === "疾行");
        if (dash) core.learnTalent(dash);
      }
      core.quota = 0;
      core.spawnedThisWave = 0;
      core.wavePhase = "fight";
      core.enemies = [];
      core.bullets = [];
      core.ebullets = [];
      core.gems = [];
      core.potions = [];
      core.boxes = [];
      core.burnZones = [];
      core.trailZones = [];
      core.webZones = [];
      core.missiles = [];
      core.lasers = [];
      clearMissileTransient(core, true);
      core.texts = [];
      if (this.specialTest === "special-swarm") {
        for (let i = 0; i < this.swarmTarget; i++) this.spawnSwarmEnemy(i);
        core.addText(
          core.player.x,
          core.player.y - 30,
          `测试：满级强化弹 · ${this.swarmTarget} 只高血量沙包 · 伤害 0`,
          "#ffd24a",
          true,
        );
      } else if (this.specialTest === "enemy-demo") {
        this.setupEnemyDemo();
      } else if (this.specialTest === "partial-true") {
        core.player.maxhp = 9999;
        core.player.hp = 9999;
        core.player.crit = 0.5;
        core.specialLoaded = true;
        core.pendingLevels = 0;
        core.startTalentPending = false;
        core.bpMode = null;
        core.slots = [];
        for (const id of [
          "bp-level",
          "bp-attr",
          "bp-rest",
          "bottom-bar",
          "start-screen",
        ])
          document.getElementById(id)?.classList.add("hidden");
        this.testAnchors = [{ x: core.player.x + 110, y: core.player.y }];
        for (const anchor of this.testAnchors) this.spawnTestElite(anchor);
        core.addText(
          core.player.x,
          core.player.y - 30,
          "测试：附带真实伤害 · 50% 暴击 · 按 T 切换完全真实伤害",
          "#ffd24a",
          true,
        );
      } else {
        this.testAnchors = [{ x: core.player.x + 110, y: core.player.y }];
        for (const anchor of this.testAnchors) this.spawnTestElite(anchor);
        core.addText(
          core.player.x,
          core.player.y - 30,
          this.specialTest === "dash-special"
            ? "测试：疾行 · 冲刺后下一发强化弹 · 10000 HP 精英"
            : `测试：强化弹 Lv.${SPECIAL_LEVELS.length} · 全升级 · 10000 HP 精英`,
          "#ffd24a",
          true,
        );
      }
      this.testReady = true;
      return;
    }
    core.quota = 0;
    core.spawnedThisWave = 0;
    core.wavePhase = "fight";
    if (core.bpMode) core.bpMode = null;
    core.gems = [];
    core.boxes = [];
    core.potions = [];
    if (this.specialTest === "special-swarm") {
      const living = core.enemies.filter((e) => !e.dead).length;
      for (let i = living; i < this.swarmTarget; i++) this.spawnSwarmEnemy(i);
      return;
    }
    if (this.specialTest === "enemy-demo") {
      const living = core.enemies.filter((e) => !e.dead).length;
      for (let i = living; i < 6; i++) this.spawnDemoEnemy();
      if (core.player.maxhp < 9999) {
        core.player.maxhp = 9999;
        core.player.hp = 9999;
      }
      return;
    }
    const living = core.enemies.filter((e) => e.elite && !e.dead);
    this.testAnchors.forEach((anchor, index) => {
      const e = living[index];
      if (e) {
        e.x = anchor.x;
        e.y = anchor.y;
        e.kx = 0;
        e.ky = 0;
      } else {
        this.spawnTestElite(anchor);
      }
    });
  }

  private setupEnemyDemo() {
    const core = this.core;
    core.player.x = 700;
    core.player.y = 520;
    core.player.maxhp = 9999;
    core.player.hp = 9999;
    core.specialLoaded = true;
    core.pendingLevels = 0;
    core.startTalentPending = false;
    core.bpMode = null;
    core.slots = [];
    core.webZones = [];
    for (let i = 0; i < 8; i++) this.spawnDemoEnemy(i);
    // 一只带随机词缀的精英，方便直接看第 8 波后的新机制。
    core.waveN = 8;
    core.spawnEnemy("brute", true);
    const elite = core.enemies[core.enemies.length - 1];
    core.waveN = 1;
    elite.x = core.player.x - 120;
    elite.y = core.player.y - 80;
    elite.maxhp = 12000;
    elite.hp = elite.maxhp;
    for (const id of [
      "bp-level",
      "bp-attr",
      "bp-rest",
      "bottom-bar",
      "start-screen",
    ])
      document.getElementById(id)?.classList.add("hidden");
    core.addText(
      core.player.x,
      core.player.y - 38,
      "演示：怪物会移动 · 玩家 9999 HP · 满级强化弹",
      "#ffd24a",
      true,
    );
  }

  /** 持续补充的混合怪；血量按类型分档，保证演示里既有沙包也有会被打死的裂胶/自爆虫。 */
  private spawnDemoEnemy(index = -1) {
    const core = this.core;
    const types = [
      "slime",
      "spinner",
      "burrower",
      "charger",
      "splitter",
      "drummer",
      "shooter",
      "brute",
      "bomber",
      "bat",
    ];
    const type =
      index >= 0
        ? types[index % types.length]
        : types[Math.floor(Math.random() * types.length)];
    core.spawnEnemy(type);
    const enemy = core.enemies[core.enemies.length - 1];
    const angle =
      index >= 0
        ? (index / 8) * Math.PI * 2
        : Math.random() * Math.PI * 2;
    const radius = index >= 0 ? 100 : 95 + Math.random() * 35;
    enemy.x = clamp(core.player.x + Math.cos(angle) * radius, 32, WORLD.w - 32);
    enemy.y = clamp(core.player.y + Math.sin(angle) * radius, 32, WORLD.h - 32);
    const hp: Record<string, number> = {
      slime: 800,
      bat: 600,
      brute: 6000,
      shooter: 1500,
      bomber: 400,
      splitter: 600,
      charger: 2500,
      drummer: 1200,
      spinner: 900,
      burrower: 1800,
    };
    enemy.maxhp = hp[type] ?? 1500;
    enemy.hp = enemy.maxhp;
    // 演示只展示玩家输出，不让敌人反伤数字淹没画面；玩家仍保持 9999 HP 的真实数值。
    enemy.dmg = 0;
  }

  private spawnTestElite(anchor: { x: number; y: number }) {
    const core = this.core;
    core.spawnEnemy("brute", true);
    const e = core.enemies[core.enemies.length - 1];
    e.maxhp = 10000;
    e.hp = 10000;
    e.speed = 0;
    e.dmg = 0;
    e.x = anchor.x;
    e.y = anchor.y;
    e.kx = 0;
    e.ky = 0;
  }

  private spawnSwarmEnemy(index: number) {
    const core = this.core;
    core.spawnEnemy("slime");
    const e = core.enemies[core.enemies.length - 1];
    const angle = index * 2.399963;
    const ring = 50 + (index % 8) * 14;
    e.x = Math.max(
      20,
      Math.min(WORLD.w - 20, core.player.x + Math.cos(angle) * ring),
    );
    e.y = Math.max(
      20,
      Math.min(WORLD.h - 20, core.player.y + Math.sin(angle) * ring),
    );
    e.maxhp = 5000;
    e.hp = 5000;
    e.speed = 0;
    e.dmg = 0;
    e.xp = 0;
    e.kx = 0;
    e.ky = 0;
  }

  /**
   * 加载外部像素贴图，覆盖程序化 Canvas 贴图。
   *
   * 设计取舍：
   * - 用 fetch + Image 而不是 Phaser Loader：清单本身决定要加载哪些文件，走 Loader 需要两阶段加载；
   * - 异步且失败不影响启动：清单缺失（当前常态）或单张失败时保持程序化贴图；
   * - 换纹理只影响绘制，不影响任何规则状态。
   */
  private async loadSpriteOverrides() {
    let files: Record<string, string>;
    try {
      const response = await fetch(SPRITE_MANIFEST, { cache: "no-cache" });
      if (!response.ok) return;
      const data = (await response.json()) as { sprites?: Record<string, string> };
      files = data.sprites ?? {};
    } catch {
      // 清单不存在是正常状态（尚未产出任何位图贴图），静默回退到程序化贴图。
      return;
    }
    await Promise.all(
      Object.entries(files).map(async ([key, file]) => {
        try {
          const image = await loadImageElement(`assets/sprites/${file}`);
          const tex = registerSprite(key, image);
          if (this.textures.exists(tex)) this.textures.remove(tex);
          this.textures.addImage(tex, image);
        } catch (error) {
          if (import.meta.env.DEV)
            console.warn(`[assets] 贴图覆盖失败，保留程序化版本: ${key}`, error);
        }
      }),
    );
  }
  /** 太刀精灵表按帧切为独立纹理，draw 按 slash 进度取帧，无需逐次创建动画。 */
  private async loadTaidaoSlash() {
    for (const [prefix, url] of TAIDAO_SLASH_SHEETS) {
      try {
        const image = await loadImageElement(url);
        for (let i = 0; i < TAIDAO_SLASH_FRAMES; i++) {
          const key = `${prefix}${i}`;
          if (this.textures.exists(key)) continue;
          const canvas = document.createElement("canvas");
          canvas.width = TAIDAO_SLASH_SIZE;
          canvas.height = TAIDAO_SLASH_SIZE;
          const g = canvas.getContext("2d");
          if (!g) continue;
          g.imageSmoothingEnabled = false;
          g.drawImage(
            image,
            i * TAIDAO_SLASH_SIZE,
            0,
            TAIDAO_SLASH_SIZE,
            TAIDAO_SLASH_SIZE,
            0,
            0,
            TAIDAO_SLASH_SIZE,
            TAIDAO_SLASH_SIZE,
          );
          this.textures.addCanvas(key, canvas);
        }
      } catch (error) {
        if (import.meta.env.DEV)
          console.warn(`[assets] 太刀刀光加载失败: ${url}`, error);
      }
    }
  }

  /** Load the ready-to-use spin VFX without binding it to a combat trigger. */
  private async loadIaiSpinSlash() {
    try {
      const image = await loadImageElement(IAI_SPIN_SLASH.image);
      if (!this.sys.isActive()) return;
      registerIaiSpinSlash(this.textures, image);
    } catch (error) {
      if (import.meta.env.DEV)
        console.warn("[assets] Iai spin slash loading failed", error);
    }
  }

  /** Preload all greatsword sheets, including the ready-to-call wave/dash-cut views. */
  private async loadGreatswordSlashes() {
    await Promise.all(GREATSWORD_SLASH_SHEETS.map(async (sheet) => {
      try {
        const image = await loadImageElement(sheet.image);
        if (!this.sys.isActive()) return;
        registerGreatswordSlash(this.textures, image, sheet);
      } catch (error) {
        if (import.meta.env.DEV)
          console.warn(`[assets] Greatsword slash loading failed: ${sheet.image}`, error);
      }
    }));
  }

  /** Preload once; both dash phases are driven by the existing simulation state. */
  private async loadKatanaDash() {
    try {
      const image = await loadImageElement(KATANA_DASH.image);
      if (!this.sys.isActive()) return;
      registerKatanaDash(this.textures, image);
    } catch (error) {
      if (import.meta.env.DEV)
        console.warn("[assets] Katana dash loading failed; using procedural blade", error);
    }
  }

  private captureLaserAnimation() {
    const packet = this.laserBridge.capture(this.core);
    if (packet.reset) this.laserPlayer.reset();
    this.laserCommands = this.laserPlayer.update(packet.frame, packet.releases);
  }

  private async loadKatanaCharacter() {
    try {
      const image = await loadImageElement(KATANA_CHARACTER.image);
      if (!this.sys.isActive()) return;
      registerKatanaCharacter(this.textures, image);
    } catch (error) {
      if (import.meta.env.DEV)
        console.warn("[assets] Katana character loading failed; using original sprite", error);
    }
  }

  private async loadGreatswordCharacter() {
    try {
      const image = await loadImageElement(GREATSWORD_CHARACTER.image);
      if (!this.sys.isActive()) return;
      registerGreatswordCharacter(this.textures, image);
    } catch (error) {
      if (import.meta.env.DEV)
        console.warn("[assets] Greatsword character loading failed; using original sprite", error);
    }
  }

  private async loadDomainCharacter() {
    try {
      const [body,seal]=await Promise.all([loadImageElement(`${import.meta.env.BASE_URL}${DOMAIN_CHARACTER.image}`),loadImageElement(`${import.meta.env.BASE_URL}${DOMAIN_CHARACTER.sealImage}`)]);
      if (this.sys.isActive()) registerDomainCharacter(this.textures,body,seal);
    } catch (error) { console.warn('[assets] Domain character loading failed; using original sprite',error); }
  }

  private async loadMageCharacter() {
    try {
      const image = await loadImageElement(MAGE_CHARACTER.image);
      if (!this.sys.isActive()) return;
      registerMageCharacter(this.textures, image);
    } catch (error) {
      console.warn("[assets] Mage character loading failed; using original sprite", error);
    }
  }

  private async loadMageVfx() {
    try {
      const image = await loadImageElement(MAGE_VFX.image);
      if (!this.sys.isActive()) return;
      registerMageVfx(this.textures, image);
    } catch (error) {
      console.warn("[assets] Mage VFX loading failed; using procedural mage effects", error);
    }
  }

  private async loadShooterCharacter() {
    try {
      const [body, weapons] = await Promise.all([
        loadImageElement(SHOOTER_CHARACTER.bodyImage), loadImageElement(SHOOTER_CHARACTER.weaponImage),
      ]);
      if (!this.sys.isActive()) return;
      registerShooterCharacter(this.textures, body, weapons);
    } catch (error) {
      if (import.meta.env.DEV) console.warn("[assets] Shooter character loading failed; using original sprite", error);
    }
  }

  private resetHitstopTracking() {
    this.hitstop.reset();
    this.seenTexts = new WeakSet<FloatingText>();
    this.lastSettledIaiId = 0;
    this.lastDomainRef = null;
    this.lastBlackHoleId = null;
    this.lastBossEnemy = null;
    this.lastBossPhase = null;
    this.hasRenderedPlayFrame = false;
  }

  /**
   * 只读观测本帧高光事件并同步水位线（不修改 GameCore 任何数组或状态字段）。
   * 仅在 play 状态下调用；allowTrigger 为 false 时仅同步水位线，不触发顿帧。
   */
  private observeHitstopEvents(allowTrigger: boolean): boolean {
    const core = this.core;
    if (core.domain !== this.lastDomainRef) {
      this.hitstop.reset();
      this.seenTexts = new WeakSet<FloatingText>();
      this.lastSettledIaiId = core.warriorIaiEvents.at(-1)?.id ?? 0;
      this.lastDomainRef = core.domain;
      this.lastBlackHoleId = core.domain.blackHole?.id ?? null;
      this.lastBossEnemy = core.bossState?.enemy ?? null;
      this.lastBossPhase = core.bossState?.phase ?? null;
      this.hasRenderedPlayFrame = false;
      for (const text of core.texts) this.seenTexts.add(text);
      return false;
    }

    let bossPhaseUp = false;
    const bossState = core.bossState;
    if (bossState) {
      if (
        bossState.enemy === this.lastBossEnemy &&
        this.lastBossPhase !== null &&
        bossState.phase > this.lastBossPhase
      ) {
        bossPhaseUp = true;
      }
      this.lastBossEnemy = bossState.enemy;
      this.lastBossPhase = bossState.phase;
    } else {
      this.lastBossEnemy = null;
      this.lastBossPhase = null;
    }

    const holeId = core.domain.blackHole?.id ?? null;
    const blackHoleLanded = holeId !== null && holeId !== this.lastBlackHoleId;
    this.lastBlackHoleId = holeId;

    // 途中伤害与飘字照常显示。只在整段位移结束后读取一次命中，避免冻结半途画面。
    const settled = core.warriorIaiEvents.at(-1);
    const iaiHit = settled && settled.id !== this.lastSettledIaiId &&
      settled.hits.some(hit => hit.hpLost > 0);
    this.lastSettledIaiId = settled?.id ?? 0;
    let triHit = false;
    for (const text of core.texts) {
      if (this.seenTexts.has(text)) continue;
      this.seenTexts.add(text);
      if (text.triDmg) triHit = true;
    }

    if (!allowTrigger) return false;
    if (bossPhaseUp) {
      const cfg = HITSTOP_EVENTS.bossPhase;
      return this.hitstop.trigger(cfg.durationMs, cfg.cooldownMs, "bossPhase");
    }
    if (blackHoleLanded) {
      const cfg = HITSTOP_EVENTS.domainBlackHole;
      return this.hitstop.trigger(
        cfg.durationMs,
        cfg.cooldownMs,
        "domainBlackHole",
      );
    }
    if (triHit) {
      const cfg = HITSTOP_EVENTS.triSlash;
      return this.hitstop.trigger(cfg.durationMs, cfg.cooldownMs, "triSlash");
    }
    if (iaiHit) {
      const cfg = HITSTOP_EVENTS.iaiSlash;
      return this.hitstop.trigger(cfg.durationMs, cfg.cooldownMs, "iaiSlash");
    }
    return false;
  }

  update(_now: number, delta: number) {
    if (!this.painter) return;
    // Issue #95：输入在模拟推进前落盘，否则摇杆方向会晚一帧生效
    this.touch?.sync();
    if (this.core.state === "play")
      this.clock.advance(delta / 1000, (dt) => {
        this.core.step(dt);
        // 每次短按只保留至下一步，冷却中按下不会等到充能后补发。
        if (this.unsampledKeys.size) {
          for (const [key, held] of this.unsampledKeys)
            if (!held) this.core.keys[key] = false;
          this.unsampledKeys.clear();
        }
        this.katanaCharacter.capture(this.core);
        this.greatswordCharacter.capture(this.core);
        this.domainCharacter.capture(this.core);
        this.shooterCharacter.capture(this.core);
        this.mageCharacter.capture(this.core);
        this.mageVfx.capture(this.core);
        this.monsterAnimation.capture(this.core);
        this.captureLaserAnimation();
      });
    else this.clock.reset();
    if (this.specialTest) this.tickSpecialTest();
    // Also observe UI/DEV resets and paused states on frames without a fixed step.
    this.captureLaserAnimation();
    this.katanaCharacter.capture(this.core);
    this.greatswordCharacter.capture(this.core);
    this.domainCharacter.capture(this.core);
    const d=this.core.domain;
    this.core.audio.syncDomainAudio(this.core.state==='play' && !this.core.audio.muted,
      this.core.prof==='mage' && this.core.mageWeapon==='domain' ? d.blackHole?'blackhole-loop':d.remnant?'remnant-loop':null : null);
    const bgmScene = resolveBgmScene({
      state: this.core.state,
      wavePhase: this.core.wavePhase,
      waveN: this.core.waveN,
      hasBoss: this.core.bossState !== null,
      victory: this.core.victory && !this.core.endlessMode,
    });
    const bgmDucked = this.core.state === "pause" || this.core.state === "stats";
    this.core.audio.syncBgm(bgmScene, bgmDucked);
    this.shooterCharacter.capture(this.core);
    this.mageCharacter.capture(this.core);
    this.mageVfx.capture(this.core);
    this.monsterAnimation.capture(this.core);
    let holdFrame = false;
    if (this.core.state === "play") {
      const triggered = this.observeHitstopEvents(true);
      holdFrame = triggered
        ? false
        : this.hitstop.update(delta) && this.hasRenderedPlayFrame && !this.core.warriorIaiRush;
    } else {
      this.hitstop.reset();
      this.observeHitstopEvents(false);
      this.hasRenderedPlayFrame = false;
    }
    if (!holdFrame) {
      this.painter.begin();
      this.domainNumbers.begin(this.core.texts);
      if (this.core.state === "start") {
        this.cameras.main.useBounds = true;
        this.cameras.main.setScroll(0, 0);
        this.painter.fillStyle = "#0b0c14";
        this.painter.fillRect(0, 0, W, H);
        for (const s of this.stars) {
          s.y += s.v * Math.min(delta / 1000, 0.033);
          if (s.y > H) {
            s.y = -2;
            s.x = Math.random() * W;
          }
          this.painter.fillStyle = s.s > 2 ? "#57e6ff" : "#3d4a7a";
          this.painter.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
        }
      } else {
        const shakeScale = getDisplayPreferences().shakeStrength;
        // 穿梭期间暂时屏蔽其它来源的随机偏移，不改玩家的全局震屏偏好。
        const shake = this.core.inIaiStep ? 0 : Math.min(this.core.shake, SHAKE_MAX) * shakeScale;
        // 震屏偏移必须取整：小数滚动会让画布做亚像素采样，整屏的字和精灵一起发糊。
        // 高攻速时多次命中叠加震屏，不取整会糊成「屏幕全花、看不清怪」（用户实机反馈）。
        // 安全选卡与战报让角色站在 HUD 和面板之间。战中沿用原镜头，绝不写回模拟坐标。
        const free = this.ui.freeStageRatio;
        const inCamp = this.core.startTalentPending || this.core.wavePhase === "rest";
        const offsetCamp = inCamp && free < 1;
        // 靠上墙时让出 HUD 与角色头部的空间。靠下墙时仅按面板上方可见高度限位。
        // 休整期间沿用绘制器的虚空背景，离开面板即恢复完整世界边界。
        const visibleH = H * free;
        const viewY = offsetCamp
          ? clamp(this.core.player.y - Math.max(46, (visibleH + 24) / 2), -36, WORLD.h - visibleH)
          : this.core.cam.y;
        this.cameras.main.useBounds = !offsetCamp;
        this.cameras.main.setScroll(
          Math.round(this.core.cam.x + (shake ? (Math.random() - 0.5) * shake : 0)),
          Math.round(viewY + (shake ? (Math.random() - 0.5) * shake : 0)),
        );
        draw.call(this.core, this.painter, this.drawLaserAnimation, this.drawCharacter, this.drawShooterWeapon, this.drawShooterEcho, this.mageVfx, this.drawDomainNumber, this.drawMonster, viewY);
        if (this.core.state === "play") this.hasRenderedPlayFrame = true;
      }
    }
    // v77：低血量屏幕边缘提示（DOM 覆盖层；只改 opacity，不碰画布）
    this.ui.syncLowHp();
    // v83：新手教程 HUD（练习场内分步指引）
    this.ui.syncTutorial();
  }
}
