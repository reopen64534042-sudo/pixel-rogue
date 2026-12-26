import { bossNotice, breathPulsesPending, drawAnimatedBoss, forEachSummonWarning } from "./BossVfx";
import { bossChainRelay, bossChargeLane } from "../core/BossSystem";
import { drawEnemySkills } from "./EnemySkillRenderer";
import { drawMonsterProjectile } from "./MonsterVfx";
import { bossSpriteKey, drawBossGround, drawBossHead, drawBossHud, drawFrostRingGuide } from "./BossRenderer";
import { drawLaser, drawLaserResources } from "./LaserRenderer";
import { drawMissile, drawMissileGround, drawMissileResources } from "./MissileRenderer";
import { drawDomainGround, drawDomainEffects, drawDomainResources } from './DomainRenderer';
import type { GameCore } from "../core/GameCore";
import { drawIaiSpinSlash } from "./vfx/iaiSpinSlash";
import type { Enemy, FloatingText, Point } from "../core/types";
import type { PixelPainter } from "./PixelPainter";
import type { ShooterEchoDrawing } from "./characters/ShooterCharacter";
import { MAGE_STATUS, type MageVfx } from "./vfx/MageVfx";
import { W, H, VIEW, WORLD, clamp, fmtTime, fmtHp } from "../data/constants";
import { PALETTE_HEX as P } from "../data/palette";
import { keyLabel } from "../data/keybindings";
import { isBrittle, isFrostLocked, isFrozen, isParalyzed, isShocked } from "../core/ElementMath";
import { mageCircleRadius, mageWindup } from "../core/MageSystem";
import { mageCurrentElement, mageElementForBeat, mageBeatKind, mageIsGrandmaster } from "../core/MageProgressionSystem";
import { ELEMENTAL_MAGE, MAGE_CASTS_PER_ELEMENT, MAGE_ELEMENTS, STAFF_LEVELS } from "../data/elementalMage";
import type { MageReactionId } from "../data/elementalMage";
import { katanaProgress } from "../data/katanaGrowth";
import { iaiOwned, warriorIaiStep } from "../core/WarriorSystem";
import { MAGE_BALANCE as MB } from "../data/mageBalance";
import {
  WARRIOR_BALANCE as WB,
  shieldRebuildSeconds,
  dashRechargeSeconds,
  warriorTriDashCd,
} from "../data/warriorBalance";
import { getSpecialLevelStats } from "../data/specialShot";
import { TRUE_DAMAGE_OUTLINE } from "../core/CombatSystem";
import { ELITE_AFFIX_INFO, ELITE_NOVA, MONSTER_SKILLS } from "../data/enemies";
import { BOSS, BOSS_STOMP_RADIUS, isBossWave } from "../data/boss";
import { getDisplayPreferences, type DamageNumberMode } from "../../services/DisplaySettings";
import { drawOffscreenIndicators } from "./OffscreenIndicators";
import { drawArenaObjects } from "./ArenaObjectRenderer";
import { spriteEntry } from "./assetRegistry";
import { drawGreatswordSlash } from "./vfx/greatswordSlash";
import {
  drawGreatswordDashSlash,
  drawGreatswordWave,
} from "./vfx/greatswordEnergy";
import { drawGreatswordLeapImpact } from "./vfx/greatswordLeapImpact";
import {
  drawGreatswordLeapDescent,
  drawGreatswordLeapTelegraph,
  greatswordLeapPose,
} from "./vfx/greatswordLeapMotion";
import {
  drawIaiStar,
  drawIaiAfterblade,
  drawIaiRushTrail,
  drawIaiHitBurst,
  IAI_HIT_BURST_LIFE,
  IAI_TRAIL_RELEASE_LIFE,
} from "./vfx/iaiRushTrail";
import { drawKatanaThrust } from "./vfx/katanaFlurry";
import { drawKatanaGale } from "./vfx/katanaGale";
function hash(x: number, y: number) {
  let h = x * 374761393 + y * 668265263;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

/** 四段施法条：4×5px 段 + 3×1px 间隔，共 23px；经验条复用同宽。 */
const MAGE_BAR_SEG_W = 5;
const MAGE_BAR_GAP_W = 1;
const MAGE_BAR_W =
  MAGE_CASTS_PER_ELEMENT * MAGE_BAR_SEG_W +
  (MAGE_CASTS_PER_ELEMENT - 1) * MAGE_BAR_GAP_W;

interface FloatingTextSlotState {
  /** 每条伤害飘字绑定固定的 2–4 层文字槽。 */
  slots: Map<FloatingText, number[]>;
  free: number[];
  next: number;
}
const FLOAT_TEXT_SLOTS = new WeakMap<GameCore, FloatingTextSlotState>();

function floatingTextSlots(core: GameCore): FloatingTextSlotState {
  let state = FLOAT_TEXT_SLOTS.get(core);
  if (!state) {
    state = { slots: new Map(), free: [], next: 0 };
    FLOAT_TEXT_SLOTS.set(core, state);
  }
  return state;
}

/**
 * 以逻辑贴图名取「纹理键 + 居中后的整数坐标 + 绘制尺寸」。
 *
 * 尺寸一律从贴图条目推导，不再硬编码偏移：程序化贴图与外部 PNG 尺寸不同时，
 * 硬编码的 -2 / -4 会直接错位。scale 用于精英的放大需求（有独立贴图时传 1）。
 */
function spriteRect(key: string, cx: number, cy: number, scale = 1) {
  const entry = spriteEntry(key);
  if (!entry) return null;
  const w = Math.round(entry.w * scale);
  const h = Math.round(entry.h * scale);
  return {
    tex: entry.tex,
    x: Math.round(cx - w / 2),
    y: Math.round(cy - h / 2),
    w,
    h,
  };
}

type CharacterDrawing = (x: number, y: number) => boolean;

const SLOW_TINT = Number.parseInt(P.iceCyan.slice(1), 16);
const BURN_TINT = Number.parseInt(P.fireOrange.slice(1), 16);
const SHOCK_TINT = Number.parseInt(P.psiPurple.slice(1), 16);

/** 六反应飘字配色：前元素外圈 → 反应强调色内圈 → 后元素主体。 */
const REACTION_TEXT: Record<
  MageReactionId,
  { outer: string; accent: string; top: string }
> = {
  quench: { outer: "#ff9a3d", accent: "#e8f7ff", top: "#9fe1ff" },
  melt: { outer: "#9fe1ff", accent: "#ffd24a", top: "#ff9a3d" },
  overload: { outer: "#ff9a3d", accent: "#ffd24a", top: "#c07bff" },
  blaze: { outer: "#c07bff", accent: "#ffd24a", top: "#ff6a2b" },
  superconduct: { outer: "#9fe1ff", accent: "#e8f7ff", top: "#c07bff" },
  frostbind: { outer: "#c07bff", accent: "#e8f7ff", top: "#57e6ff" },
};

function drawPlayerSprite(ctx: PixelPainter, character: CharacterDrawing | undefined, x: number, y: number) {
  if (character?.(x, y)) return;
  const rect = spriteRect("player", x, y);
  if (rect) ctx.sprite(rect.tex, rect.x, rect.y, rect.w, rect.h);
}

/**
 * 冻结冰壳边缘：顶部冷光 + 底部冰棱 + 侧面霜点。
 *
 * 不画整块冰面/整圈描边——小怪会被框成一个浅色方框，很像“选中框”。
 * 冻结状态靠 MageVfx 素材与这些边缘细节表达，保留贴图轮廓。
 */
function drawFrozenOverlay(
  ctx: PixelPainter,
  x: number,
  y: number,
  w: number,
  h: number,
  locked: boolean,
) {
  // 顶部冷光：一条细高光 + 左上小霜点
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = "#e8f7ff";
  ctx.fillRect(x + 3, y, Math.max(1, Math.floor(w / 3)), 1);
  ctx.fillRect(x + 2, y + 2, 2, 1);
  // 底部冰棱：三根短刺，中间略高
  const mid = x + Math.floor(w / 2);
  const baseY = y + h;
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = "#bfeaff";
  ctx.fillRect(x + 1, baseY, 1, 2);
  ctx.fillRect(mid, baseY, 1, 3);
  ctx.fillRect(x + w - 2, baseY, 1, 2);
  ctx.fillStyle = "#e8f7ff";
  ctx.fillRect(x + 1, baseY, 1, 1);
  ctx.fillRect(mid, baseY, 1, 1);
  ctx.fillRect(x + w - 2, baseY, 1, 1);
  // 两侧霜点
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = "#e8f7ff";
  ctx.fillRect(x, y + Math.floor(h / 2), 1, 1);
  ctx.fillRect(x + w - 1, y + Math.floor(h / 2) - 1, 1, 1);
  if (locked) {
    // 霜牢在两侧立起冰棱，底端钉在地面，避免四边连成选择框。
    ctx.globalAlpha = 0.9;
    for (const side of [-1, 1]) {
      const edge = side < 0 ? x : x + w - 1;
      ctx.fillStyle = P.iceDeep;
      ctx.fillRect(edge, baseY - 6, 1, 7);
      ctx.fillRect(edge + side, baseY - 4, 1, 5);
      ctx.fillStyle = P.iceCyan;
      ctx.fillRect(edge, baseY - 7, 1, 5);
      ctx.fillRect(edge - side, baseY - 4, 1, 4);
      ctx.fillStyle = P.bone;
      ctx.fillRect(edge, baseY - 7, 1, 2);
    }
  }
  ctx.globalAlpha = 1;
}
/**
 * 太刀「势」：8 层共用一条连续主槽，按实际进度平滑填充，不再硬拆成三段。
 * 8 层满后保留同一条槽，由超额蓄势在其上逐层覆亮；配色与亮度可独立调整。
 */
const IAI_BAR_W = 32;
const IAI_BAR_H = 3;

function drawIaiBaseBar(ctx: PixelPainter, cx: number, y: number, cap: number, value: number) {
  const left = Math.round(cx - IAI_BAR_W / 2);
  ctx.fillStyle = "#2b3a66";
  ctx.fillRect(left, y, IAI_BAR_W, IAI_BAR_H);
  const ratio = clamp(value / cap, 0, 1);
  const width = Math.round(IAI_BAR_W * ratio);
  if (width <= 0) return;
  const full = ratio >= 1 - 1e-9;
  ctx.fillStyle = full ? "#e8ffff" : "#68bdd9";
  ctx.fillRect(left, y, width, IAI_BAR_H);
  ctx.fillStyle = full ? "#ffffff" : "#afeafa";
  ctx.fillRect(left, y, width, 1);
}

/** 超额积势：同一条连续势槽由左向右覆亮，不另画独立图标。 */
function drawIaiOvercharge(
  ctx: PixelPainter,
  cx: number,
  y: number,
  extra: number,
  overflow: number,
  age: number,
  time: number,
) {
  if (extra <= 0 || overflow <= 0) return;
  const ratio = clamp(extra / overflow, 0, 1);
  const full = extra >= overflow;
  const left = Math.round(cx - IAI_BAR_W / 2);
  const previousAlpha = ctx.globalAlpha;
  const fill = full ? "#ffe58a" : ratio >= 0.75 ? "#ffd66e" : ratio >= 0.5 ? "#ffc95c" : "#ffbe4d";
  const shine = full ? "#fffbe0" : "#ffe6a3";
  const warmed = Math.max(1, Math.round(IAI_BAR_W * ratio));
  ctx.fillStyle = fill;
  ctx.fillRect(left, y, warmed, IAI_BAR_H);
  ctx.fillStyle = shine;
  ctx.fillRect(left, y, warmed, 1);
  if (full) {
    ctx.globalAlpha = 0.34 + 0.16 * Math.abs(Math.sin(time * 4.2));
    ctx.fillStyle = "#ffd06a";
    ctx.fillRect(left - 1, y - 1, IAI_BAR_W + 2, 1);
    ctx.fillRect(left - 1, y + IAI_BAR_H, IAI_BAR_W + 2, 1);
    ctx.fillRect(left - 1, y, 1, IAI_BAR_H);
    ctx.fillRect(left + IAI_BAR_W, y, 1, IAI_BAR_H);
  }
  // 每跨入一层蓄势，只在已覆亮的势槽内扫过一道短亮痕；关闭、恢复和暂停状态不重播。
  if (Number.isFinite(age) && age >= 0 && age < 0.16) {
    const sweep = age / 0.16;
    const width = 4;
    const start = left + Math.round((warmed + width) * sweep) - width;
    const x1 = Math.max(left, start);
    const x2 = Math.min(left + warmed, start + width);
    if (x2 > x1) {
      ctx.globalAlpha = (1 - sweep) * (full ? 0.95 : 0.72);
      ctx.fillStyle = "#fffbe8";
      ctx.fillRect(x1, y - 1, x2 - x1, IAI_BAR_H + 2);
    }
  }
  ctx.globalAlpha = previousAlpha;
}

export function draw(this: GameCore, ctx: PixelPainter, laserAnimation?: () => boolean, character?: CharacterDrawing,
  shooterWeapon?: () => void, shooterEcho?: ShooterEchoDrawing, mageVfx?: MageVfx, domainNumber?: (t: FloatingText) => boolean, monsterDrawing?: (e: Enemy) => boolean, viewY = this.cam.y) {
  const displayPrefs = getDisplayPreferences();
  const allyFxAlpha = Math.max(0.3, Math.min(1, displayPrefs.allyFxOpacity));
  const highContrast = displayPrefs.highContrastTelegraph;
  const damageMode = displayPrefs.damageNumbers;
  const TS = 16,
    tw = WORLD.w / TS,
    th = WORLD.h / TS;

  const cx = this.cam.x,
    cy = viewY;

  // 虚空背景 (边界外)
  ctx.fillStyle = "#07080f";
  ctx.fillRect(cx - 8, cy - 8, VIEW.w + 16, VIEW.h + 16);

  // 地面
  const t0x = Math.floor(cx / TS),
    t0y = Math.floor(cy / TS);
  for (
    let ty = Math.max(0, t0y);
    ty <= Math.min(th - 1, t0y + VIEW.h / TS + 1);
    ty++
  ) {
    for (
      let tx = Math.max(0, t0x);
      tx <= Math.min(tw - 1, t0x + VIEW.w / TS + 1);
      tx++
    ) {
      const px = tx * TS,
        py = ty * TS;
      // 边界墙 (最外圈是砖墙)
      if (tx < 1 || ty < 1 || tx >= tw - 1 || ty >= th - 1) {
        ctx.fillStyle = "#232842";
        ctx.fillRect(px, py, TS, TS);
        ctx.fillStyle = "#181c30";
        ctx.fillRect(px, py + 7, TS, 2);
        ctx.fillRect(px + (ty % 2 === 0 ? 7 : 11), py, 2, 7);
        ctx.fillRect(px + (ty % 2 === 0 ? 11 : 7), py + 9, 2, 7);
        ctx.fillStyle = "#343b58";
        ctx.fillRect(px, py, TS, 1);
        continue;
      }
      ctx.fillStyle = (tx + ty) % 2 === 0 ? "#1a1c2c" : "#1d2033";
      ctx.fillRect(px, py, TS, TS);
      const h = hash(tx, ty);
      if (h < 0.05) {
        ctx.fillStyle = "#2a3a52";
        ctx.fillRect(px + 5, py + 11, 1, 3);
        ctx.fillRect(px + 8, py + 10, 1, 4);
        ctx.fillRect(px + 11, py + 12, 1, 2);
      } else if (h > 0.985) {
        ctx.fillStyle = "#343b58";
        ctx.fillRect(px + 6, py + 7, 4, 3);
        ctx.fillStyle = "#3f4768";
        ctx.fillRect(px + 7, py + 7, 2, 1);
      }
    }
  }

  // 机关在掉落、敌人和敌方预警下层，不覆盖真实攻击边界。
  drawArenaObjects(this, ctx, allyFxAlpha, highContrast);

  // 宝石 & 药水
  for (const g of this.gems) {
    const bob = Math.sin(this.time * 5 + g.x) * 1;
    // 精英宝石: 金色大颗
    const rect = spriteRect(g.e ? "gemE" : "gem", g.x, g.y + bob, g.e ? 1.8 : 1);
    if (rect) ctx.sprite(rect.tex, rect.x, rect.y, rect.w, rect.h);
  }
  for (const o of this.potions) {
    const rect = spriteRect("potion", o.x, o.y);
    if (rect) ctx.sprite(rect.tex, rect.x, rect.y, rect.w, rect.h);
  }
  // 成长徽记 / 普通宝箱（波次结束后会自动飞向玩家）
  for (const b of this.boxes) {
    const bob = Math.sin(this.time * 4 + b.x) * 1.2;
    const token = b.kind === "token";
    const rect = spriteRect(token ? "sigil" : "box", b.x, b.y + bob);
    if (rect) ctx.sprite(rect.tex, rect.x, rect.y, rect.w, rect.h);
  }

  ctx.alphaScale = allyFxAlpha;
  drawMissileGround(this, ctx);
  drawDomainGround(this,ctx);
  // Issue #45：焦土燃烧地带
  for (const z of this.burnZones) {
    ctx.globalAlpha = 0.22 + Math.sin(this.time * 6) * 0.08;
    ctx.fillStyle = "#ff6a2b";
    ctx.beginPath();
    ctx.arc(Math.round(z.x), Math.round(z.y), z.R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillRect(Math.round(z.x - 3), Math.round(z.y - 3), 6, 6);
    ctx.globalAlpha = 1;
  }
  // 大法师主强：延迟落点预告与燃烧/寒霜地面
  for (const blast of this.mageDelayedBlasts) {
    const color = MAGE_ELEMENTS[blast.element].color;
    const k = Math.max(0, Math.min(1, 1 - blast.t / blast.maxT));
    ctx.globalAlpha = 0.25 + k * 0.4;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(
      Math.round(blast.x),
      Math.round(blast.y),
      Math.max(2, Math.round(blast.R * (0.35 + 0.65 * k))),
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    if (blast.kind === "meteor") {
      ctx.fillStyle = "#ff9a3d";
      ctx.fillRect(
        Math.round(blast.x + blast.t * 90),
        Math.round(blast.y - blast.t * 260 - 42),
        3,
        7,
      );
    } else {
      ctx.fillStyle = "#e8f7ff";
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + i * 2.1;
        ctx.fillRect(
          Math.round(blast.x + Math.cos(a) * blast.R * 0.5),
          Math.round(blast.y + Math.sin(a) * blast.R * 0.5),
          1,
          3,
        );
      }
    }
    ctx.globalAlpha = 1;
  }
  for (const zone of this.mageGroundZones) {
    const fade = Math.max(0, Math.min(1, zone.t / zone.maxT));
    ctx.globalAlpha = 0.12 + fade * 0.18;
    ctx.strokeStyle = MAGE_ELEMENTS[zone.element].color;
    ctx.beginPath();
    ctx.arc(Math.round(zone.x), Math.round(zone.y), zone.R, 0, Math.PI * 2);
    ctx.stroke();
    if (zone.kind === "burn") {
      ctx.fillStyle = "#ff9a3d";
      for (let i = 0; i < 6; i++) {
        const a = this.time * 0.8 + i * 1.05;
        ctx.fillRect(
          Math.round(zone.x + Math.cos(a) * zone.R * 0.65),
          Math.round(zone.y + Math.sin(a) * zone.R * 0.4),
          1,
          2,
        );
      }
    }
    ctx.globalAlpha = 1;
  }
  ctx.alphaScale = 1;

  // 织网蛛蛛网：预警时金色圈收缩，生效后画白色网纹；网只减速，不造成伤害。
  drawBossGround(this, ctx);
  drawEnemySkills(this, ctx, highContrast);
  if (highContrast) drawHighContrastTelegraphs(this, ctx);
  // 陨星预告（#112）：圆环与十字合并为一次 lineStyle + strokePath。
  // 原先每个陨石要 2 次 beginPath + 2 次 strokePath，多个陨石时反复打断批次。
  ctx.alphaScale = allyFxAlpha;
  if (this.meteors.length) {
    const rings: number[] = [];
    for (const m of this.meteors)
      rings.push(
        Math.round(m.x),
        Math.round(m.y),
        Math.round((m.R * m.t) / 0.8 + 8),
      );
    ctx.meteorRing(rings, "#ff5b5b", 0.5 + Math.sin(this.time * 20) * 0.3);
    // 坠落中的陨星小块
    for (const m of this.meteors) {
      if (m.t >= 0.3) continue;
      ctx.fillStyle = "#ff9a3d";
      ctx.fillRect(m.x + m.t * 120, m.y - m.t * 300 - 40, 3, 6);
    }
  }

  // ---- S3 法师：法阵（施法落点）----
  // 正常加载素材时由 MageVfx 中心图案表现；缺图才回退旧圆环/中心方块。
  if (
    this.prof === "mage" && this.mageWeapon === "arcane" &&
    (this.castPhase === "windup" || this.castPhase === "cast")
  ) {
    // 预览圈与实际半径一致（咏唱调律在 mageCircleRadius 内结算）。
    const R = Math.round(mageCircleRadius(this));
    const total = Math.max(0.001, mageWindup(this));
    const castPart = total * (1 - MB.castWindupInterruptible / MB.castWindup);
    const remain =
      this.castPhase === "windup" ? this.castT + castPart : this.castT;
    const prog = Math.max(0, Math.min(1, 1 - remain / total));
    const castEl = mageCurrentElement(this);
    const atlasDrawn =
      mageVfx?.drawCast(ctx, this.castX, this.castY, R, prog, castEl) ?? false;
    if (!atlasDrawn) {
      // v80：缺图时保留旧预览，从中心缓动扩大；结束时正好等于实际半径。
      const grow = 1 - (1 - prog) * (1 - prog);
      const drawR = Math.max(1, Math.round(R * grow));
      // 透明度随进度缓慢加深，避免 windup→cast 切换时整圈闪一下。
      ctx.globalAlpha = 0.2 + 0.3 * prog;
      ctx.strokeStyle = "#c07bff";
      ctx.beginPath();
      ctx.arc(
        Math.round(this.castX),
        Math.round(this.castY),
        drawR,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.fillStyle = "#7a4fd0";
      ctx.fillRect(
        Math.round(this.castX - 2),
        Math.round(this.castY - 2),
        4,
        4,
      );
      ctx.globalAlpha = 1;
    }
  }
  ctx.alphaScale = 1;
  // 法师：脚下施法条 = 元素相位条（23×1：4×5px 段 + 3×1px 间隔）。
  // 已完成段填对应拍的元素色；当前施法段用白线填充。
  // 大法师四拍：副1/副2/主/主强各有颜色；普通元素使四段同为当前轮盘色。
  // 顺序：冲刺点 → 元素相位/施法条 → 法杖经验条；不再画三点轮盘。
  if (
    this.prof === "mage" && this.mageWeapon === "arcane" &&
    this.state === "play" &&
    this.wavePhase === "fight"
  ) {
    const casting = this.castPhase === "windup" || this.castPhase === "cast";
    let prog = 0;
    if (casting) {
      const total = Math.max(0.001, mageWindup(this));
      const castPart = total * (1 - MB.castWindupInterruptible / MB.castWindup);
      const remain =
        this.castPhase === "windup" ? this.castT + castPart : this.castT;
      prog = Math.max(0, Math.min(1, 1 - remain / total));
    }
    const total = MAGE_CASTS_PER_ELEMENT;
    const beatColors = Array.from({ length: total }, (_, i) => {
      const beatEl = mageElementForBeat(this, i);
      return beatEl ? MAGE_ELEMENTS[beatEl].color : "#57e6ff";
    });
    const completed = Math.max(0, Math.min(total, this.mageCastsInPhase));
    const bw = MAGE_BAR_W;
    const bx = Math.round(this.player.x) - Math.floor(bw / 2);
    const by = Math.round(this.player.y) + 16;
    // 先画底槽；段间 1px 底槽就是分隔，不再覆盖式画线改变可见宽度。
    ctx.fillStyle = "#1d2440";
    ctx.fillRect(bx, by, bw, 1);
    for (let i = 0; i < completed; i++) {
      ctx.fillStyle = beatColors[i];
      ctx.fillRect(
        bx + i * (MAGE_BAR_SEG_W + MAGE_BAR_GAP_W),
        by,
        MAGE_BAR_SEG_W,
        1,
      );
    }
    if (casting && prog > 0 && completed < total) {
      const width = Math.max(
        1,
        Math.min(MAGE_BAR_SEG_W, Math.round(MAGE_BAR_SEG_W * prog)),
      );
      ctx.fillStyle = "#f4fbff";
      ctx.fillRect(
        bx + completed * (MAGE_BAR_SEG_W + MAGE_BAR_GAP_W),
        by,
        width,
        1,
      );
    }
    if (mageIsGrandmaster(this)) {
      const gx = bx + 3 * (MAGE_BAR_SEG_W + MAGE_BAR_GAP_W);
      const pulse = 0.35 + Math.sin(this.time * 9) * 0.25;
      ctx.globalAlpha = this.mageCastsInPhase === 3 ? 0.65 + pulse : 0.35;
      ctx.fillStyle = "#ffd24a";
      ctx.fillRect(gx, by - 1, MAGE_BAR_SEG_W, 1);
      if (this.mageCastsInPhase === 3)
        ctx.fillRect(gx, by + 1, MAGE_BAR_SEG_W, 1);
      ctx.globalAlpha = 1;
    }
  }
  // ---- 法师：镜像/踏影假人（吸引仇恨的诱饵）----
  // 优先复用本体角色绘制（魔女图集/当前帧/脚底锚点）；缺图回退旧 player 或紫色方块。
  ctx.alphaScale = allyFxAlpha;
  for (const d of this.mageDecoys) {
    ctx.globalAlpha = 0.45;
    if (!character?.(d.x, d.y)) {
      const r = spriteRect("player", d.x, d.y);
      if (r) ctx.sprite(r.tex, r.x, r.y, r.w, r.h);
      else {
        ctx.fillStyle = "#c07bff";
        ctx.fillRect(Math.round(d.x - 4), Math.round(d.y - 6), 8, 10);
      }
    }
    ctx.globalAlpha = 1;
  }

  // 大剑落地尘环贴地，置于敌人与玩家下层；缺图时沿用扩散环。
  if (this.warriorLeapState) drawGreatswordLeapTelegraph(ctx, this.warriorLeapState);
  for (const s of this.slashes) {
    if (s.weapon !== "greatsword" || !s.impact) continue;
    if (drawGreatswordLeapImpact(ctx, s)) continue;
    const k = Math.max(0, s.life / s.max);
    const grow = 1 + (1 - k) * 0.18;
    for (let i = 0; i < 3; i++) {
      const r = (s.r - i * 4) * grow;
      if (r <= 2) continue;
      ctx.globalAlpha = k * (i === 0 ? 0.9 : i === 1 ? 0.5 : 0.28);
      ctx.strokeStyle = i === 0 ? "#ffffff" : s.c;
      ctx.beginPath();
      ctx.arc(Math.round(s.x), Math.round(s.y), r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // 法师：棱镜折射的纯表现光束（先画在角色/敌人下层）
  // A 套装两条（分裂到两个目标点），B 套装一条（集中主落点），让特化一眼可辨。
  // 外圈用棱镜记录的旧元素、内芯用本次施法元素：水晶记的是「冰」，
  // 折射结算的是「火」时，冰色外晕 + 火色核心直接读作「冰→火」。
  for (const beam of this.magePrismBeams) {
    const k = Math.max(0, Math.min(1, beam.t / beam.maxT));
    const color = MAGE_ELEMENTS[beam.element].color;
    const storedColor = MAGE_ELEMENTS[beam.stored].color;
    const bx = Math.round(beam.x);
    const by = Math.round(beam.y) - 24;
    for (const point of beam.points) {
      const tx = Math.round(point.x);
      const ty = Math.round(point.y);
      // 外圈旧元素占主导，内芯当前元素较细：冰→火时先读成冰蓝光束、再看到火色核心
      ctx.beam(bx, by, tx, ty, 4, storedColor, 0.3 + k * 0.35);
      ctx.beam(bx, by, tx, ty, 2, color, 0.22 + k * 0.38);
      ctx.beam(bx, by, tx, ty, 1, "#f4fbff", 0.25 + k * 0.55);
      // 棱镜处的记录元素环：说明光束的来源元素
      ctx.globalAlpha = 0.25 + k * 0.35;

      ctx.strokeStyle = storedColor;
      ctx.beginPath();
      ctx.arc(bx, by, Math.round(5 + (1 - k) * 6), 0, Math.PI * 2);
      ctx.stroke();
      // 命中闪光：扩张环 + 十字（按本次结算元素）
      ctx.globalAlpha = 0.35 + k * 0.65;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(tx, ty, Math.round(3 + (1 - k) * 9), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(tx - 2, ty, 4, 1);
      ctx.fillRect(tx, ty - 2, 1, 4);
      ctx.fillRect(tx - 1, ty - 1, 2, 2);
      ctx.globalAlpha = 1;
    }
  }

  // 法师：元素棱镜（新素材垫底；缺图时由下方程序化水晶回退）
  if (this.magePrism) {
    const prism = this.magePrism;
    // 生成动画：短距离下落 + 淡入；不是从屏幕顶部坠落。
    const age =
      prism.t > prism.maxT ? prism.maxT : Math.max(0, prism.maxT - prism.t);
    const spawn = Math.min(1, age / 0.32);
    const ease = 1 - Math.pow(1 - spawn, 3);
    const drop = Math.round((1 - ease) * 10);
    const appear = 0.12 + 0.88 * ease;
    const assetPrism =
      mageVfx?.drawPrism(ctx, prism, -drop, 0.9 * appear) ?? false;
    const color = MAGE_ELEMENTS[prism.element].color;
    const px = Math.round(prism.x);
    const py = Math.round(prism.y);
    const bob = Math.round(Math.sin(this.time * 3 + prism.x * 0.05));
    const pulse = 0.5 + Math.sin(this.time * 5) * 0.5;
    // 地面法环：短刻线随剩余时间缩短，避免整圈圆形读成敌方预警圈
    const life = Math.min(1, Math.max(0, prism.t / prism.maxT));
    ctx.globalAlpha = (0.1 + pulse * 0.05) * appear;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.4 * appear;
    const rot = this.time * 1.8;
    for (let i = 0; i < 3; i++) {
      const a0 = rot + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(px, py, 8, a0, a0 + 0.9 * life);
      ctx.stroke();
    }

    // 悬浮水晶（12×12）：暗轮廓 + 元素色晶面 + 左上高光 + 右下暗面 + 白芯
    const cx = px;
    const cy = py - 16 + bob - drop;
    const rows = [
      [-6, 2],
      [-5, 4],
      [-4, 6],
      [-3, 8],
      [-2, 10],
      [-1, 12],
      [0, 12],
      [1, 10],
      [2, 8],
      [3, 6],
      [4, 4],
      [5, 2],
    ] as const;
    // 地面投影与悬浮光柱
    ctx.globalAlpha = 0.32 * appear;
    ctx.fillStyle = "#10131f";
    ctx.fillRect(px - 2, py + 2, 5, 1);
    ctx.globalAlpha = (0.14 + pulse * 0.06) * appear;
    ctx.fillStyle = color;
    ctx.fillRect(cx, cy + 6, 1, py - cy - 5);
    ctx.globalAlpha = (0.12 + pulse * 0.08) * appear;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.stroke();
    // 新素材已画出水晶时不再叠程序化水晶；缺图才回退。
    if (!assetPrism) {
      // 外轮廓
      ctx.globalAlpha = 0.95 * appear;
      ctx.fillStyle = "#0b0e18";
      for (const [dy, w] of rows)
        ctx.fillRect(cx - Math.floor(w / 2), cy + dy, w, 1);
      // 元素色晶面
      ctx.fillStyle = color;
      for (const [dy, w] of rows)
        if (w > 2) ctx.fillRect(cx - Math.floor(w / 2) + 1, cy + dy, w - 2, 1);
      // 左上高光
      ctx.fillStyle = "#f4fbff";
      ctx.globalAlpha = 0.9 * appear;
      ctx.fillRect(cx - 1, cy - 5, 1, 1);
      ctx.fillRect(cx - 2, cy - 4, 1, 1);
      ctx.fillRect(cx - 3, cy - 3, 1, 1);
      ctx.fillRect(cx - 4, cy - 2, 1, 1);
      ctx.fillRect(cx - 5, cy - 1, 1, 1);
      // 右下暗面
      ctx.fillStyle = "#0b0e18";
      ctx.globalAlpha = 0.32 * appear;
      ctx.fillRect(cx + 2, cy - 1, 4, 2);
      ctx.fillRect(cx + 1, cy + 1, 3, 1);
      // 白芯
      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha = (0.7 + pulse * 0.3) * appear;
      ctx.fillRect(cx - 1, cy, 2, 1);
      // 环绕的星点
      const sparkX = cx + Math.round(Math.cos(this.time * 2.2) * 8);
      const sparkY = cy + Math.round(Math.sin(this.time * 2.2) * 7);
      ctx.fillRect(sparkX, sparkY, 1, 1);
      ctx.globalAlpha = (0.25 + pulse * 0.25) * appear;
      ctx.fillRect(sparkX - 1, sparkY, 3, 1);
      ctx.fillRect(sparkX, sparkY - 1, 1, 3);
    }
    // 剩余折射次数
    const pipX = px - Math.floor((prism.charges * 4 - 2) / 2);
    for (let i = 0; i < prism.charges; i++) {
      ctx.globalAlpha = 0.9 * appear;
      ctx.fillStyle = "#10131f";
      ctx.fillRect(pipX + i * 4 - 1, py + 4, 4, 4);
      ctx.fillStyle = color;
      ctx.fillRect(pipX + i * 4, py + 5, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  mageVfx?.drawImpacts(ctx);

  // 大法师：头顶主元素球 + 副元素拍的主球连线/主元素盖章。
  if (
    this.prof === "mage" &&
    this.mageWeapon === "arcane" &&
    this.state === "play" &&
    mageIsGrandmaster(this) &&
    this.mageMainElement
  ) {
    const mainColor = MAGE_ELEMENTS[this.mageMainElement].color;
    const ox = Math.round(this.player.x);
    const oy = Math.round(this.player.y - 18);
    const pulse = 0.5 + Math.sin(this.time * 5) * 0.5;
    ctx.globalAlpha = 0.2 + pulse * 0.12;
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.arc(ox, oy, 5 + Math.round(pulse * 2), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.95;
    ctx.fillRect(ox - 1, oy - 1, 2, 2);
    ctx.globalAlpha = 0.28;
    ctx.fillRect(ox - 3, oy, 7, 1);
    ctx.fillRect(ox, oy - 3, 1, 7);
    ctx.globalAlpha = 1;

    const stamp = (x: number, y: number, alpha: number) => {
      if (alpha <= 0) return;
      ctx.globalAlpha = alpha;
      ctx.polygon(
        [x, y - 5, x + 5, y, x, y + 5, x - 5, y],
        mainColor,
        0.28,
      );
      ctx.polygon(
        [x, y - 3, x + 3, y, x, y + 3, x - 3, y],
        mainColor,
        alpha * 0.9,
      );
      ctx.fillStyle = mainColor;
      ctx.fillRect(x, y - 1, 1, 3);
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.globalAlpha = 1;
    };

    const bridge = this.mageBridgeFx;
    if (bridge) {
      const a = Math.max(0, bridge.t / bridge.maxT);
      ctx.beam(bridge.x1, bridge.y1, bridge.x2, bridge.y2, 1, mainColor, a);
      stamp(bridge.x2, bridge.y2, a);
    } else if (
      (this.castPhase === "windup" || this.castPhase === "cast") &&
      mageBeatKind(this) === "sub"
    ) {
      const total = Math.max(0.001, mageWindup(this));
      const castPart = total * (1 - MB.castWindupInterruptible / MB.castWindup);
      const remain =
        this.castPhase === "windup" ? this.castT + castPart : this.castT;
      const prog = Math.max(0, Math.min(1, 1 - remain / total));
      ctx.beam(ox, oy, this.castX, this.castY, 1, mainColor, 0.2 + prog * 0.35);
      stamp(this.castX, this.castY, Math.max(0, prog - 0.45) * 1.8);
    }
  }

  // 法师：双影协奏的左右常驻残影（半透明本体 + 副元素色环）
  if (
    this.prof === "mage" &&
    this.mageWeapon === "arcane" &&
    this.state === "play" &&
    this.mageUpgrades.includes("splitShadowPlus") &&
    this.mageElements.length
  ) {
    const current = mageCurrentElement(this);
    const others = this.mageElements.filter((el) => el !== current);
    for (let i = 0; i < 2; i++) {
      const element = others[i % Math.max(1, others.length)];
      if (!element) continue;
      const sx = Math.round(
        this.player.x + (i === 0 ? -1 : 1) * ELEMENTAL_MAGE.shadow.offset,
      );
      const sy = Math.round(this.player.y);
      ctx.globalAlpha = 0.22;
      if (!character?.(sx, sy)) {
        const r = spriteRect("player", sx, sy);
        if (r) ctx.sprite(r.tex, r.x, r.y, r.w, r.h);
        else {
          ctx.fillStyle = MAGE_ELEMENTS[element].color;
          ctx.fillRect(sx - 4, sy - 6, 8, 10);
        }
      }
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = MAGE_ELEMENTS[element].color;
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // 法师：分影的左右残影（半透明本体 + 元素色环，不参与碰撞）
  for (const shadow of this.mageShadows) {
    const sx = Math.round(
      this.player.x + shadow.side * ELEMENTAL_MAGE.shadow.offset,
    );
    const sy = Math.round(this.player.y);
    ctx.globalAlpha = 0.32 + (shadow.t / shadow.maxT) * 0.18;
    // 优先复用本体角色绘制（魔女图集/当前帧/朝向/脚底锚点）；
    // 缺图时回退旧 player 贴图或色块。
    if (!character?.(sx, sy)) {
      const r = spriteRect("player", sx, sy);
      if (r) ctx.sprite(r.tex, r.x, r.y, r.w, r.h);
      else {
        ctx.fillStyle = MAGE_ELEMENTS[shadow.element].color;
        ctx.fillRect(sx - 4, sy - 6, 8, 10);
      }
    }
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = MAGE_ELEMENTS[shadow.element].color;
    ctx.beginPath();
    ctx.arc(sx, sy, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.alphaScale = 1;

  // 敌人
  for (const e of this.enemies) {
    // 地下土流和出土预警由 drawEnemySkills 绘制。潜地时连同附身状态、血条一并隐藏。
    if (e.type === "burrower" && e.burrowState === "under") continue;
    if (e.boss && drawAnimatedBoss(this, ctx)) continue;
    // 精英优先用独立贴图；没有时退回「同系列贴图 ×1.8」。
    // 命名统一为 `${spr}_elite`，与 sprites.ts 的注册键一致（如 brute_elite）。
    const eliteKey = `${e.spr}_elite`;
    const eliteEntry = e.elite ? spriteEntry(eliteKey) : undefined;
    // Animation sheets retain the approved native scale; missing sheets use the static originals.
    const rect = eliteEntry
      ? spriteRect(eliteKey, e.x, e.y)
      : spriteRect(e.boss ? bossSpriteKey(this) : e.spr, e.x, e.y, e.elite ? 1.8 : 1);
    if (!rect) continue;
    const { x, y, w, h } = rect;
    let opacity = 1;
    if (e.action?.kind === "blink" && e.action.phase === "windup") opacity = Math.max(0.15, e.action.t / e.action.max);
    if (e.type === "burrower" && e.burrowState === "dive") opacity = 0.55;
    const hitFlash = e.flash > 0;
    // 重用同一动作帧和锚点做着色，静态回退也沿用贴图的透明边缘。
    const body = (color: number | null, alpha: number) => {
      ctx.globalAlpha = alpha * opacity;
      ctx.silhouetteOverride = color;
      try {
        if (!monsterDrawing?.(e)) ctx.sprite(rect.tex, x, y, w, h);
      } finally {
        ctx.silhouetteOverride = null;
        ctx.globalAlpha = 1;
      }
    };
    body(hitFlash ? 0xffffff : null, 1);
    if (e.boss) drawBossHead(this, ctx);

    const overloaded = (e.domainStunUntil ?? 0) > this.time;
    if (!hitFlash && (e.slowT > 0 || overloaded)) body(SLOW_TINT, e.slowT > 0 ? 0.38 : 0.22);
    // 法师状态优先用独立素材，缺图才叠加剪影。受击白闪优先于染色。
    const mageStatus = mageVfx?.drawEnemy(ctx, e, w, h) ?? 0;
    if (!hitFlash && e.elemFire?.length && !(mageStatus & MAGE_STATUS.fire)) {
      body(BURN_TINT, Math.min(0.55, 0.18 + e.elemFire.length * 0.1));
    }
    if (
      !hitFlash && e.elemFrost?.length &&
      !(mageStatus & (MAGE_STATUS.frost | MAGE_STATUS.freeze)) &&
      !isFrozen(e) &&
      !isFrostLocked(e)
    ) {
      body(SLOW_TINT, Math.min(0.5, 0.16 + e.elemFrost.length * 0.11));
    }
    if (!hitFlash && isParalyzed(e) && !(mageStatus & MAGE_STATUS.shock)) {
      body(SHOCK_TINT, 0.4);
    }
    const locked = isFrostLocked(e);
    if (e.frozenT > 0 || isFrozen(e) || locked) drawFrozenOverlay(ctx, x, y, w, h, locked);
    // 雷印：紫色电弧点；脆化：淡金裂纹色。都只做低强度提示，不遮挡血条。
    if (isShocked(e)) {
      ctx.globalAlpha = 0.35 + Math.sin(this.time * 18 + e.seed) * 0.12;
      ctx.fillStyle = "#d9a6ff";
      ctx.fillRect(x + 1, y - 1, Math.max(1, w - 2), 1);
      ctx.globalAlpha = 1;
    }
    if (isBrittle(e)) {
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = "#ffd24a";
      ctx.fillRect(x, y, w, 1);
      ctx.fillRect(x, y + h - 1, w, 1);
      ctx.globalAlpha = 1;
    }
    // v128 三段斩震地眩晕：与角兽撞墙共用转星读法。
    if ((e.stunT ?? 0) > 0 || e.chargeState === "stun") {
      ctx.fillStyle = "#ffd24a";
      for (let i = 0; i < 3; i++) {
        const a = this.time * 4 + (i * Math.PI * 2) / 3;
        ctx.fillRect(
          Math.round(e.x + Math.cos(a) * 7),
          Math.round(e.y - e.r - 8 + Math.sin(a) * 2),
          2,
          2,
        );
      }
    }
    const fieldHpBar=!e.boss && (e.domainDamageUntil??0)>this.time && e.hp<e.maxhp;
    if (e.elite || fieldHpBar) {
      ctx.fillStyle = "#3a0d0d";
      ctx.fillRect(x, y - 4, w, 2);
      ctx.fillStyle = e.elite ? "#ff5b5b" : '#b05cff';
      ctx.fillRect(x, y - 4, w*Math.max(0,Math.min(1,e.hp/e.maxhp)), 2);
    }
    if (e.elite && e.affix) {
      ctx.fillStyle = ELITE_AFFIX_INFO[e.affix].color;
      const mx = Math.round(e.x);
      const my = Math.round(y - 8);
      ctx.fillRect(mx - 2, my, 5, 2);
      ctx.fillRect(mx, my - 2, 2, 5);
    }
  }

  // 剑气/裂地：脱离角色的移动波面（素材由 GameScene 预载）。
  ctx.alphaScale = allyFxAlpha;
  if (this.warriorWaves.length) {
    for (const w of this.warriorWaves) {
      drawGreatswordWave(ctx, {
        kind: w.kind,
        x: w.x,
        y: w.y,
        angle: w.angle,
        progress: 1 - w.t / w.max,
        scale: w.scale,
      });
    }
  }

  // 太刀居合（M3）：真实残影 + 蓝白路径月弧，置于玩家下层。
  // 只读 warriorIaiRush 运行态与 settle 固化的消散路径；普通冲刺不进这套表现。
  if (this.prof === "warrior" && this.warriorStyle === "katana") {
    for (const path of this.iaiAfterblades) {
      for (const part of path.segments) drawIaiAfterblade(ctx, part, path.age);
    }
    if (this.iaiStar) drawIaiStar(ctx, this.iaiStar);
    const rush = this.warriorIaiRush;
    if (rush && (!this.iaiStar || this.iaiStar.age >= WB.iai.foldback.duration)) {
      const dx = this.player.x - rush.fromX;
      const dy = this.player.y - rush.fromY;
      const walked = Math.hypot(dx, dy);
      // 残影沿真实已走段回退，绝不越过实际起点或出现在未走过的位置。
      const ux = walked > 0.01 ? dx / walked : rush.dx;
      const uy = walked > 0.01 ? dy / walked : rush.dy;
      for (let i = 3; i >= 1; i--) {
        const dist = Math.min(i * 11, walked - 1);
        if (dist <= 2 || !character) continue;
        ctx.globalAlpha = (4 - i) * 0.08;
        character(
          this.player.x - ux * dist,
          this.player.y - uy * dist,
        );
      }
      ctx.globalAlpha = 1;
      drawIaiRushTrail(ctx, {
        x1: rush.fromX,
        y1: rush.fromY,
        x2: this.player.x,
        y2: this.player.y,
        angle: rush.angle,
        phase: "rush",
        flash: !!rush.flash,
        followUps: rush.record.followUps,
        progress: Math.min(0.999, rush.t / (rush.flash ? WB.iai.flash.duration : WB.iai.rushDuration)),
      });
    }
    if ((!rush || rush.flash) && this.warriorIaiTrailRelease) {
      const rel = this.warriorIaiTrailRelease;
      const elapsed = this.time - rel.endT;
      if (elapsed >= 0 && elapsed < IAI_TRAIL_RELEASE_LIFE) {
        drawIaiRushTrail(ctx, {
          x1: rel.x1,
          y1: rel.y1,
          x2: rel.x2,
          y2: rel.y2,
          angle: rel.angle,
          flash: rel.flash,
          followUps: rel.followUps,
          phase: "release",
          progress: elapsed / IAI_TRAIL_RELEASE_LIFE,
        });
      }
    }
  }

  // 玩家 (冲刺时半透明残影感)
  const leapPose = greatswordLeapPose(this.warriorLeapState);
  if (this.warriorLeapState)
    drawGreatswordLeapDescent(ctx, this.warriorLeapState, this.player.x, this.player.y);
  ctx.alphaScale = 1;
  // S3 法师「镜像」虚影：半透明 + 紫色调（不可受击的状态要看得见）
  let playerAlpha =
    this.magePhaseT > 0 ? 0.4 : this.player.dashT > 0 ? 0.6 : 1;
  // 居合冲刺本体同步半透明：与残影链一起构成高速突进感。
  if (this.warriorIaiRush) playerAlpha = Math.min(playerAlpha, 0.6);
  if (this.iaiStar && this.iaiStar.age < WB.iai.foldback.duration) playerAlpha = 0;
  playerAlpha *= leapPose.alpha;
  // v128：三段斩第三段的无敌用半隐身表示，不再额外画光环。
  if (
    this.warriorLeapInvulnT > 0 ||
    this.warriorLeapState?.triStage3
  )
    playerAlpha = Math.min(playerAlpha, 0.5);
  ctx.globalAlpha = playerAlpha;
  if (playerAlpha > 0.02)
    drawPlayerSprite(ctx, character, this.player.x, this.player.y - leapPose.height);
  ctx.globalAlpha = 1;
  // 护盾层数 + 充能环：每层一段圆弧，亮青=可用、暗蓝=空层。
  // 下一层按恢复进度从段首填亮，恢复中的一段用更浅的青色。
  if (this.player.shieldMax > 0) {
    const sx = Math.round(this.player.x);
    const sy = Math.round(this.player.y);
    const max = Math.max(1, Math.round(this.player.shieldMax));
    const filled = Math.max(
      0,
      Math.min(max, Math.round(this.player.shield)),
    );
    const recharging = filled < max && this.player.shieldCd > 0;
    const rebuild = shieldRebuildSeconds(this.player.upCounts);
    const progress = recharging
      ? Math.max(0, Math.min(1, 1 - this.player.shieldCd / rebuild))
      : 0;
    const gap = max > 1 ? 0.45 : 0;
    const span = (Math.PI * 2) / max;
    const radius = 9;
    const pulse = 0.68 + Math.sin(this.time * 6) * 0.12;
    for (let i = 0; i < max; i++) {
      const start = -Math.PI / 2 + i * span + gap / 2;
      const end = -Math.PI / 2 + (i + 1) * span - gap / 2;
      ctx.strokeStyle = i < filled ? "#57e6ff" : "#3f6b93";
      ctx.globalAlpha = i < filled ? pulse : 0.7;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, start, end);
      ctx.stroke();
      if (i === filled && progress > 0) {
        // 正在恢复的那一层用更浅的青色，和已就绪层区分。
        ctx.strokeStyle = "#b9f7ff";
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, start, start + (end - start) * progress);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  // 壁垒临时护盾光环
  if (this.player.tempShield > 0) {
    ctx.globalAlpha = 0.4 + Math.sin(this.time * 8) * 0.2;
    ctx.strokeStyle = "#ff9a3d";
    ctx.beginPath();
    ctx.arc(
      Math.round(this.player.x),
      Math.round(this.player.y),
      11,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // S3 法师：值型限时护盾光环（与上面的层数制护盾是两种表现）
  // 呼吸底环只表示「护盾存在」；亮色弧从 12 点顺时针绘制，长度 = 剩余时间比例。
  // 用户要求「直接从护盾本身看还剩多久」，不新增下方状态条。
  if (this.mageShield > 0) {
    const sx = Math.round(this.player.x);
    const sy = Math.round(this.player.y);
    const pulse = Math.sin(this.time * 7);
    const k =
      this.mageShieldMaxT > 0
        ? Math.max(0, Math.min(1, this.mageShieldT / this.mageShieldMaxT))
        : 1;
    ctx.globalAlpha = 0.16 + pulse * 0.05;
    ctx.strokeStyle = "#c07bff";
    ctx.beginPath();
    ctx.arc(sx, sy, 13, 0, Math.PI * 2);
    ctx.stroke();
    if (k > 0) {
      ctx.globalAlpha = 0.75 + pulse * 0.1;
      ctx.strokeStyle = "#d9a6ff";
      ctx.beginPath();
      ctx.arc(sx, sy, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // 太刀引风护体：外层青绿风环表示护盾存在，亮弧长度标剩余时间，内弧长度标剩余护盾量。
  if (
    this.prof === "warrior" &&
    this.warriorStyle === "katana" &&
    this.katanaWindShield > 0
  ) {
    const sx = Math.round(this.player.x);
    const sy = Math.round(this.player.y);
    const pulse = Math.sin(this.time * 8);
    const timeLeft = Math.max(0, Math.min(1, this.katanaWindShieldT / WB.gale.shieldDuration));
    const cap = Math.max(0.001, this.player.maxhp * WB.gale.shieldMaxRatio);
    const amountLeft = Math.max(0, Math.min(1, this.katanaWindShield / cap));
    ctx.globalAlpha = 0.2 + pulse * 0.05;
    ctx.strokeStyle = "#4fc9c5";
    ctx.beginPath();
    ctx.arc(sx, sy, 15, 0, Math.PI * 2);
    ctx.stroke();
    if (timeLeft > 0) {
      ctx.globalAlpha = 0.74 + pulse * 0.08;
      ctx.strokeStyle = "#c8fff5";
      ctx.beginPath();
      ctx.arc(sx, sy, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * timeLeft);
      ctx.stroke();
    }
    if (amountLeft > 0) {
      ctx.globalAlpha = 0.68;
      ctx.strokeStyle = "#7bf0dd";
      ctx.beginPath();
      ctx.arc(sx, sy, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * amountLeft);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // 冲刺充能格（#51 重做）：小格条替代原来的菱形小点。
  // 每格是**无边框的实心块**：亮青=可用，暗色=冷却中，下一格按充能进度从左填充。
  // 不画上下边框与内凹线——用户明确要求去掉；格子之间靠 2px 间距分隔。
  // v63 减薄到 2px 高；v64 宽度 5→4：格数为奇数时总宽为奇数，无法在整数像素上
  // 沿角色中轴线轴对称，改成偶数宽后 1/2/3/4 格都能精确居中。
  if (this.player.dashLv > 0) {
    const py = Math.round(this.player.y) + 12;
    if ((this.player.upCounts["三段斩"] || 0) > 0) {
      // v128 三段斩专属：3 格 = 3 个独立冲刺槽，每格单独记录充能进度。
      // 亮金=可用，暗金=充能中；白色 2px 亮点标出当前段/下一个被消费的槽。
      const total = 3;
      const cw = 6;
      const chh = 3;
      const gap = 3;
      const pw = total * cw + (total - 1) * gap;
      const px = Math.round(this.player.x) - Math.floor(pw / 2);
      const stage = this.warriorTriDashStage;
      const leapOwned = (this.player.upCounts["跃击"] || 0) > 0;
      const triCd = warriorTriDashCd(this.player.dashMax, this.player.lvl);
      for (let i = 0; i < total; i++) {
        const x = px + i * (cw + gap);
        ctx.fillStyle = "#1d2440";
        ctx.fillRect(x, py, cw, chh);
        const left = this.warriorTriSlotRe[i];
        const progress =
          left <= 0
            ? 1
            : Math.max(0, 1 - left / triCd);
        if (progress <= 0) continue;
        ctx.fillStyle = left <= 0 ? "#ffd24a" : "#7a5a20";
        ctx.fillRect(x, py, Math.max(1, Math.round(cw * progress)), chh);
      }
      // 下一段标记：2×1，紧贴当前段格子上方。
      const tickX = px + stage * (cw + gap) + Math.floor((cw - 2) / 2);
      ctx.fillStyle = stage === 2 && leapOwned ? "#fff3b0" : "#ffffff";
      ctx.fillRect(tickX, py - 2, 2, 1);
    } else {
      const dchMax = 1 + this.player.dashChargeLv;
      const cw = 4;
      const chh = 2;
      const gap = 2;
      const pw = dchMax * cw + (dchMax - 1) * gap;
      // 同读条：整数偏移居中，避免奇数宽度导致横移时左右抖动
      const px = Math.round(this.player.x) - Math.floor(pw / 2);
      const recharge =
        this.player.dashCharges < dchMax && this.player.dashRe > 0
          ? Math.min(
              1,
              Math.max(0, 1 - this.player.dashRe / dashRechargeSeconds(this.player)),
            )
          : 0;
      for (let i = 0; i < dchMax; i++) {
        const x = px + i * (cw + gap);
        ctx.fillStyle = "#1d2440";
        ctx.fillRect(x, py, cw, chh);
        if (i < this.player.dashCharges) {
          ctx.fillStyle = "#57e6ff";
          ctx.fillRect(x, py, cw, chh);
        } else if (i === this.player.dashCharges && recharge > 0) {
          ctx.fillStyle = "#2f8fae";
          ctx.fillRect(x, py, Math.max(1, Math.round(cw * recharge)), chh);
        }
      }
    }
  }
  // 法师：法杖经验条（角色脚下 23×1，与 4 段施法条等长）。
  // 位于常驻施法条下方；成功本体施法 +1，满级或满经验整条金色。
  if (
    this.prof === "mage" && this.mageWeapon === "arcane" &&
    this.state === "play" &&
    this.wavePhase === "fight"
  ) {
    const need = STAFF_LEVELS[this.mageStaffLevel - 1]?.xpToNext ?? null;
    const ratio = need
      ? Math.min(1, this.mageStaffXp / need)
      : 1;
    const sw = MAGE_BAR_W;
    const sx = Math.round(this.player.x) - Math.floor(sw / 2);
    const sy = Math.round(this.player.y) + 20;
    ctx.fillStyle = "#1d2440";
    ctx.fillRect(sx, sy, sw, 1);
    ctx.fillStyle = "#ffd24a";
    ctx.fillRect(sx, sy, Math.round(sw * ratio), 1);
  }
  // 太刀「势」：角色脚下一条连续主槽，8 层满后仍由同一槽面逐层覆上暖亮。
  if (this.prof === "warrior") {
    const cx = Math.round(this.player.x);
    const py = Math.round(this.player.y);
    // 上：势。value 带未满一层的移动余量，因此是**平滑**增长而非跳格；
    // 满层时整条亮白＝可以按「居合」键主动释放居合斩。
    // 未满一层时按实际进度连续填充；到 8 层整条亮白，可以主动释放居合。
    if (iaiOwned(this)) {
      const cap = WB.iai.cap;
      const step = warriorIaiStep(this);
      const value = Math.min(
        cap,
        this.warriorIaiStacks + this.warriorIaiDist / step,
      );
      drawIaiBaseBar(ctx, cx, py + 16, cap, value);
      const extra = this.warriorIaiStacks - cap;
      drawIaiOvercharge(
        ctx,
        cx,
        py + 16,
        extra,
        WB.iai.overflowCap - WB.iai.cap,
        this.time - this.katanaIaiOverchargeAt,
        this.time,
      );
      // M1/M2：势满可释放提示——角色头顶脉冲显示冲刺键/居合键，满层才出现。
      if (
        this.state === "play" &&
        this.wavePhase === "fight" &&
        this.warriorIaiStacks >= cap
      ) {
        const dashKey = keyLabel(this.keybinds.dash);
        const iaiKey = keyLabel(this.keybinds.iai);
        const hint =
          dashKey === iaiKey
            ? `[${iaiKey}] 居合`
            : `[${dashKey}/${iaiKey}] 居合`;
        ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(this.time * 6));
        const overcharged = this.warriorIaiStacks === WB.iai.overflowCap;
        ctx.fillStyle = overcharged ? "#ffd24a" : extra > 0 ? "#ffe2a1" : "#e8ffff";
        ctx.fillText(overcharged ? hint + "·极" : extra > 0 ? hint + "·蓄势" : hint, cx, py - 18);
        ctx.globalAlpha = 1;
      }
    }
  }

  drawLaserResources(this, ctx);
  drawMissileResources(this, ctx);
  drawDomainResources(this,ctx);
  // 强化弹经验条（角色脚下；满级或满经验时整条金色）
  // 强化弹是射手专属系统；法师不显示，否则空条会压在充能点（y+17）上。
  if (this.prof === "shooter" && this.shooterWeapon === "charged") {
    const stats = getSpecialLevelStats(this.specialLevel);
    const ratio = stats.xpToNext
      ? Math.min(1, this.specialXp / stats.xpToNext)
      : 1;
    const sw = 18;
    const sx = Math.round(this.player.x - sw / 2);
    const sy = Math.round(this.player.y + 16);
    ctx.fillStyle = "#1d2440";
    ctx.fillRect(sx, sy, sw, 2);
    ctx.fillStyle = "#ffd24a";
    ctx.fillRect(sx, sy, Math.round(sw * ratio), 2);
  }

  // 近战刀光：太刀碧水扫击、大剑金白宽刃；未加载时大剑回退同心弧。
  ctx.alphaScale = allyFxAlpha;
  for (const gale of this.katanaGales) drawKatanaGale(ctx, gale);
  for (const thrust of this.katanaThrusts) drawKatanaThrust(ctx, thrust, WB.flurry.trail);
  for (const s of this.slashes) {
    if (s.weapon === "greatsword" && s.impact) continue;
    const k = Math.max(0, s.life / s.max);
    const sx = Math.round(s.x),
      sy = Math.round(s.y);
    if (s.weapon === "katana") {
      // 素材 PR #172：10 帧 32×32 刀光。右侧半圆用顺时针表，左侧用逆时针表；
      // 中心固定在角色前方 26px（#180：太刀射程 34 → 42，中心同步 22 → 26，
      // 让素材外缘跟得上判定半径），出现/消失与透明度已烘焙进帧。
      const prog = 1 - Math.max(0, Math.min(1, s.life / s.max));
      // 全向回旋斩素材以玩家为中心，不吃普通刀光的前方 26px 偏移。
      // 2× 整数放大让环外缘对齐 52px 命中半径（素材原环半径约 29px）。
      if (s.spin && drawIaiSpinSlash(ctx, s.x, s.y, prog, 2)) continue;
      const frame = Math.min(9, Math.floor(prog * 10));
      const angle = Math.atan2(Math.sin(s.a), Math.cos(s.a));
      const rightHalf = angle >= -Math.PI / 2 && angle < Math.PI / 2;
      const key = `taidao-slash-${rightHalf ? "" : "ccw-"}${frame}`;
      if (ctx.hasTexture(key)) {
        ctx.globalAlpha = 1;
        ctx.spriteRot(
          key,
          Math.round(sx + Math.cos(angle) * 26),
          Math.round(sy + Math.sin(angle) * 26),
          rightHalf ? angle : angle - Math.PI,
        );
      }
      continue;
    }
    if (s.weapon === "greatsword") {
      if (s.spin) {
        // 大剑 360° 回旋斩：用三把 130° 金白刀光绕中心铺满一圈，
        // 比三层同心圆弧更像「回旋」，同时继续复用已加载的扫击素材。
        let drew = false;
        for (let i = 0; i < 3; i++) {
          drew =
            drawGreatswordSlash(ctx, {
              ...s,
              a: s.a + (i * Math.PI * 2) / 3,
              arc: WB.styles.greatsword.spread,
            }) || drew;
        }
        if (drew) continue;
      } else if (s.dashSlash) {
        // v133：专用薄刃与风痕，按本次冲刺扇斩快照选帧。
        if (drawGreatswordDashSlash(ctx, s)) continue;
        // 素材尚未就绪时沿用普通大剑刀光。
        if (drawGreatswordSlash(ctx, s)) continue;
      } else if (drawGreatswordSlash(ctx, s)) continue;
    }
    const grow = 1 + (1 - k) * 0.18;
    const half = s.arc / 2;
    for (let i = 0; i < 3; i++) {
      const r = (s.r - i * 4) * grow;
      if (r <= 2) continue;
      ctx.globalAlpha = k * (i === 0 ? 0.9 : i === 1 ? 0.5 : 0.28);
      ctx.strokeStyle = i === 0 ? "#ffffff" : s.c;
      ctx.beginPath();
      ctx.arc(sx, sy, r, s.a - half, s.a + half);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // 居合命中爆点（M3）：只画真实命中位置（hurtEnemy 每目标一次写入），
  // 模拟时间驱动 0.18s 消散；过期项留在队列里由下一次命中写入时清理。
  if (this.warriorIaiHitFx.length) {
    for (const fx of this.warriorIaiHitFx) {
      const p = (this.time - fx.born) / IAI_HIT_BURST_LIFE;
      if (p < 0 || p >= 1) continue;
      drawIaiHitBurst(ctx, Math.round(fx.x), Math.round(fx.y), p);
    }
  }

  // 环绕飞刃（Issue #3：刀形精灵，刃尖朝外）
  if (this.player.orbit > 0) {
    const warriorBlades =
      this.prof === "warrior" &&
      (this.player.upCounts["护刃"] || 0) > 0;
    const orbitR = warriorBlades ? WB.antiRanged.orbitRadius : 26;
    const bladeScale =
      warriorBlades && (this.player.upCounts["刃轮"] || 0) > 0
        ? 1.25
        : 1;
    for (let i = 0; i < this.player.orbit; i++) {
      const a = this.player.orbA + (i * Math.PI * 2) / this.player.orbit;
      const bx = this.player.x + Math.cos(a) * orbitR;
      const by = this.player.y + Math.sin(a) * orbitR;
      ctx.spriteRot("blade", bx, by, a + Math.PI / 2, bladeScale);
    }
  }

  // 战士剑气（短寿命表现层）
  if (this.warriorQi.length) {
    for (const q of this.warriorQi) {
      const alpha = Math.max(0, Math.min(1, q.t / q.max));
      const x1 = Math.round(q.x1);
      const y1 = Math.round(q.y1);
      const x2 = Math.round(q.x2);
      const y2 = Math.round(q.y2);
      if (q.kind === "slam") {
        // 跃击落地冲击波：外环扩散 + 内侧白环，读作一次震地。
        const k = 1 - alpha;
        const r = 8 + 48 * k;
        ctx.globalAlpha = alpha * 0.75;
        ctx.strokeStyle = q.c;
        ctx.beginPath();
        ctx.arc(x1, y1, Math.round(r), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.4;
        ctx.strokeStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(x1, y1, Math.max(2, Math.round(r - 6)), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.polyline3(
          [
            x1,
            y1,
            Math.round((x1 + x2) / 2),
            Math.round((y1 + y2) / 2),
            x2,
            y2,
          ],
          q.c,
          alpha,
        );
      }
    }
  }

  // 闪电链（#112）：所有链合并成一次 lineStyle + 一次 strokePath。
  // 原先每条链都走一遍 beginPath/lineStyle/strokePath，每条都会打断 Image 批次；
  // 实测 40 条链时 p95 从 4.9ms 涨到 17.2ms。合并后（含单桶 alpha）降到 8.1ms。
  // 链寿命仅 0.15s，统一不透明度后视觉上分辨不出与原渐隐的差异。
  // 抖动改用确定性相位，不再用 Math.random（表现层约定）。
  if (this.bolts.length) {
    const pts: number[] = [];
    for (const bo of this.bolts) {
      const seed = bo.x1 * 0.7 + bo.y1 * 1.3;
      const mx1 = (bo.x1 + bo.x2) / 2 + Math.sin(this.time * 37 + seed) * 5;
      const my1 = (bo.y1 + bo.y2) / 2 + Math.cos(this.time * 41 + seed) * 5;
      pts.push(
        Math.round(bo.x1),
        Math.round(bo.y1),
        Math.round(mx1),
        Math.round(my1),
        Math.round(bo.x2),
        Math.round(bo.y2),
      );
    }
    ctx.polyline3(pts, "#aef1ff", 0.9);
  }

  drawLaser(this, ctx, laserAnimation, shooterEcho);
  drawMissile(this, ctx);
  drawDomainEffects(this,ctx);

  // 强化弹激光（短寿命表现层；与电弧同为一次折线批量绘制）
  if (this.lasers.length) {
    for (const l of this.lasers) {
      const alpha = Math.max(0, Math.min(1, l.t / 0.12));
      ctx.polyline3(
        [
          l.x1,
          l.y1,
          (l.x1 + l.x2) / 2,
          (l.y1 + l.y2) / 2,
          l.x2,
          l.y2,
        ],
        "#9fe1ff",
        alpha * 0.9,
      );
    }
  }

  // 导弹（独立追踪弹；弹体与尾迹和强化弹分开绘制）
  for (const m of this.missiles) {
    const x = Math.round(m.x);
    const y = Math.round(m.y);
    const tx = Math.round(m.x - m.vx * 0.04);
    const ty = Math.round(m.y - m.vy * 0.04);
    ctx.polyline3(
      [tx, ty, (tx + x) / 2, (ty + y) / 2, x, y],
      "#ff9a3d",
      0.65,
    );
    ctx.fillStyle = "#ffd24a";
    ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.fillStyle = "#fff4c2";
    ctx.fillRect(x - 1, y - 1, 2, 2);
  }

  // 子弹
  for (const b of this.bullets) {
    const x = Math.round(b.x),
      y = Math.round(b.y),
      s = b.size;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = b.special ? "#ffd24a" : "#57e6ff";
    ctx.fillRect(x - s, y - s, s * 2, s * 2);
    ctx.globalAlpha = 1;
    ctx.fillStyle = b.special ? "#fff4c2" : "#e8fbff";
    ctx.fillRect(
      x - s + 1,
      y - s + 1,
      Math.max(1, s * 2 - 2),
      Math.max(1, s * 2 - 2),
    );
  }

  ctx.alphaScale = 1;

  drawFrostRingGuide(this, ctx, highContrast);

  // 已反射的弹丸属于友方，保留在粒子和武器下层。
  for (const b of this.ebullets) if (b.reflected) drawMonsterProjectile(ctx, b, this.time);

  // 粒子
  ctx.alphaScale = allyFxAlpha;
  for (const q of this.parts) {
    ctx.globalAlpha = Math.min(1, q.life * 2.5);
    ctx.fillStyle = q.c;
    ctx.fillRect(Math.round(q.x), Math.round(q.y), 2, 2);
  }
  ctx.globalAlpha = 1;
  ctx.alphaScale = 1;

  shooterWeapon?.();
  // 飘字：每条文字在生命周期内绑定固定 label 槽位，只更新坐标/透明度，
  // 避免文字过期后槽位整体前移导致的每帧纹理重建。
  ctx.textAlign = "center";
  const slotState = floatingTextSlots(this);
  const progress: NoticeLabel[] = [];
  const arena: FloatingText[] = [];
  const health: HealthLabel[] = [];
  let levelNotice: string | undefined;
  const activeTexts = new Set(this.texts);
  for (const [text, slots] of slotState.slots) {
    if (!activeTexts.has(text)) {
      slotState.slots.delete(text);
      slotState.free.push(...slots);
    }
  }
  for (const t of this.texts) {
    // 低频短提示不占用伤害飘字槽。升级只在左上角的等级徽章显示。
    if (t.progressNotice) {
      if (t.progressNotice.kind === "level") levelNotice = t.s;
      else if (this.state === "play") {
        if (t.progressNotice.kind === "wave" && (this.wavePhase !== "fight" ||
          (this.bossState ? this.bossState.action !== "intro" : this.spawnedThisWave > 0))) continue;
        progress.push({ text: t, width: measureHudText(t.s, HUD_FONT_SIZE), x: 0, y: 0 });
      }
      continue;
    }
    if (t.arenaNotice) {
      arena.push(t);
      continue;
    }
    if (t.playerHealth) health.push({ text: t, width: measureHudText(t.s, HUD_FONT_SIZE), x: 0, y: 0 });
  }
  if (progress.length) layoutProgressNotices(this, progress, viewY);
  if (health.length) layoutHealthChanges(this, health, progress, viewY);
  for (const t of this.texts) {
    if (t.progressNotice || t.arenaNotice || t.playerHealth) continue;
    const numeric = DAMAGE_NUMBER.test(t.s);
    if (!shouldDrawFloatingText(t, damageMode, numeric)) continue;
    ctx.alphaScale = numeric ? nearbyNumberAlpha(t, this.player, health, cx, cy) : 1;
    if (t.domainDmg && domainNumber?.(t)) continue;
    const layers = t.reactionName
      ? 3
      : t.reactionId
        ? 4
        : t.iaiDmg || t.triDmg
          ? 4
        : t.trueDmg
          ? t.big
            ? 4
            : 3
          : t.specialDmg
            ? t.critDmg
              ? 4
              : 3
            : t.critDmg
              ? 3
              : 2;
    let slots = slotState.slots.get(t);
    if (!slots || slots.length !== layers) {
      if (slots) slotState.free.push(...slots);
      slots = [];
      for (let i = 0; i < layers; i++)
        slots.push(slotState.free.pop() ?? slotState.next++);
      slotState.slots.set(t, slots);
    }
    ctx.globalAlpha = Math.min(1, t.life * 3);
    const x = Math.round(t.x);
    const y = Math.round(t.y);
    if (t.reactionName) {
      // 反应名与六反应伤害数字同套配色：前元素外圈 → 深色落影 → 后元素主体。
      // 比旧版缩小一号（12/11px），中文回退字形额外留 4px 底部内边距。
      const style = t.reactionId ? REACTION_TEXT[t.reactionId] : null;
      ctx.textPaddingBottom = 4;
      ctx.font = '12px "Press Start 2P", monospace';
      ctx.fillStyle = style?.outer ?? "#10131f";
      ctx.fillTextSlot(slots[0], t.s, x, y);
      ctx.font = '11px "Press Start 2P", monospace';
      ctx.fillStyle = "#10131f";
      ctx.fillTextSlot(slots[1], t.s, x + 1, y + 1);
      ctx.fillStyle = style?.top ?? t.c;
      ctx.fillTextSlot(slots[2], t.s, x, y);
      ctx.textPaddingBottom = 0;
    } else if (t.reactionId) {
      // 六反应伤害数字：16px 前元素外圈 → 14px 反应强调色 → 12px 落影 →
      // 12px 后元素主体，和居合/三段斩同级但配色按反应区分。
      const style = REACTION_TEXT[t.reactionId];
      ctx.font = '16px "Press Start 2P", monospace';
      ctx.fillStyle = style.outer;
      ctx.fillTextSlot(slots[0], t.s, x, y);
      ctx.font = '14px "Press Start 2P", monospace';
      ctx.fillStyle = style.accent;
      ctx.fillTextSlot(slots[1], t.s, x, y);
      ctx.font = '12px "Press Start 2P", monospace';
      ctx.fillStyle = "#10131f";
      ctx.fillTextSlot(slots[2], t.s, x + 1, y + 1);
      ctx.fillStyle = style.top;
      ctx.fillTextSlot(slots[3], t.s, x, y);
    } else if (t.iaiDmg) {
      // 居合斩：全场最大字号 + 冰白主体。四层从外到内：
      // 深青粗外圈（16px）→ 亮青细边（14px）→ 深色落影 → 冰白主体（12px）。
      // 两层描边必须都比主体大一圈，同字号会被主体完全盖住。
      // 居合每波只出 2–6 次，数字必须能从满屏白字里一眼认出来。
      ctx.font = '16px "Press Start 2P", monospace';
      ctx.fillStyle = "#0a3a4a";
      ctx.fillTextSlot(slots[0], t.s, x, y);
      ctx.font = '14px "Press Start 2P", monospace';
      ctx.fillStyle = "#57e6ff";
      ctx.fillTextSlot(slots[1], t.s, x, y);
      ctx.font = '12px "Press Start 2P", monospace';
      ctx.fillStyle = "#10131f";
      ctx.fillTextSlot(slots[2], t.s, x + 1, y + 1);
      ctx.fillStyle = t.c;
      ctx.fillTextSlot(slots[3], t.s, x, y);
    } else if (t.triDmg) {
      // 三段斩：与居合同级四层，但换成大剑的暗金/暖白。
      // 16px 深褐外圈 → 14px 熔金边 → 12px 落影 → 12px 暖白主体。
      ctx.font = '16px "Press Start 2P", monospace';
      ctx.fillStyle = "#3a2108";
      ctx.fillTextSlot(slots[0], t.s, x, y);
      ctx.font = '14px "Press Start 2P", monospace';
      ctx.fillStyle = "#ffb02e";
      ctx.fillTextSlot(slots[1], t.s, x, y);
      ctx.font = '12px "Press Start 2P", monospace';
      ctx.fillStyle = "#10131f";
      ctx.fillTextSlot(slots[2], t.s, x + 1, y + 1);
      ctx.fillStyle = t.c;
      ctx.fillTextSlot(slots[3], t.s, x, y);
    } else if (t.trueDmg) {
      // 真实伤害：冷蓝外圈 + 深色落影 + 银白主体；暴击再叠金色外圈并放大。
      if (t.small) {
        // 附带真实伤害的补充数字：比常规真实伤害小一圈，跟在主伤害右侧。
        ctx.font = '9px "Press Start 2P", monospace';
        ctx.fillStyle = TRUE_DAMAGE_OUTLINE;
        ctx.fillTextSlot(slots[0], t.s, x, y);
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.fillStyle = "#10131f";
        ctx.fillTextSlot(slots[1], t.s, x + 1, y + 1);
        ctx.fillStyle = t.c;
        ctx.fillTextSlot(slots[2], t.s, x, y);
      } else if (t.big) {
        ctx.font = '16px "Press Start 2P", monospace';
        ctx.fillStyle = "#ffd24a";
        ctx.fillTextSlot(slots[0], t.s, x, y);
        ctx.font = '14px "Press Start 2P", monospace';
        ctx.fillStyle = TRUE_DAMAGE_OUTLINE;
        ctx.fillTextSlot(slots[1], t.s, x, y);
        ctx.font = '12px "Press Start 2P", monospace';
        ctx.fillStyle = "#10131f";
        ctx.fillTextSlot(slots[2], t.s, x + 1, y + 1);
        ctx.fillStyle = "#ffffff";
        ctx.fillTextSlot(slots[3], t.s, x, y);
      } else {
        ctx.font = '12px "Press Start 2P", monospace';
        ctx.fillStyle = TRUE_DAMAGE_OUTLINE;
        ctx.fillTextSlot(slots[0], t.s, x, y);
        ctx.font = '10px "Press Start 2P", monospace';
        ctx.fillStyle = "#10131f";
        ctx.fillTextSlot(slots[1], t.s, x + 1, y + 1);
        ctx.fillStyle = t.c;
        ctx.fillTextSlot(slots[2], t.s, x, y);
      }
    } else if (t.specialDmg) {
      // 强化弹：金色主体 + 青色外圈；暴击再叠橙红外圈，和普通暴击区分。
      if (t.critDmg) {
        ctx.font = '11px "Press Start 2P", monospace';
        ctx.fillStyle = "#ff8a3d";
        ctx.fillTextSlot(slots[0], t.s, x, y);
        ctx.font = '10px "Press Start 2P", monospace';
        ctx.fillStyle = "#57e6ff";
        ctx.fillTextSlot(slots[1], t.s, x, y);
        ctx.font = '9px "Press Start 2P", monospace';
        ctx.fillStyle = "#10131f";
        ctx.fillTextSlot(slots[2], t.s, x + 1, y + 1);
        ctx.fillStyle = t.c;
        ctx.fillTextSlot(slots[3], t.s, x, y);
      } else {
        ctx.font = '9px "Press Start 2P", monospace';
        ctx.fillStyle = "#57e6ff";
        ctx.fillTextSlot(slots[0], t.s, x, y);
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.fillStyle = "#10131f";
        ctx.fillTextSlot(slots[1], t.s, x + 1, y + 1);
        ctx.fillStyle = t.c;
        ctx.fillTextSlot(slots[2], t.s, x, y);
      }
    } else if (t.critDmg) {
      // 普通暴击的金色主体与白字等大，保留橙红外圈。
      ctx.font = '10px "Fusion Pixel 12px", monospace';
      ctx.fillStyle = "#ff8a3d";
      ctx.fillTextSlot(slots[0], t.s, x, y);
      ctx.font = '9px "Fusion Pixel 12px", monospace';
      ctx.fillStyle = "#10131f";
      ctx.fillTextSlot(slots[1], t.s, x + 1, y + 1);
      ctx.fillStyle = t.c;
      ctx.fillTextSlot(slots[2], t.s, x, y);
    } else {
      ctx.font = numeric ? '9px "Fusion Pixel 12px", monospace' : '8px "Fusion Pixel 12px", monospace';
      ctx.fillStyle = "#10131f";
      ctx.fillTextSlot(slots[0], t.s, x + 1, y + 1);
      ctx.fillStyle = t.c;
      ctx.fillTextSlot(slots[1], t.s, x, y);
    }
  }
  ctx.globalAlpha = ctx.alphaScale = 1;
  for (const label of health) drawNotice(ctx, label.text, Math.round(label.x + cx), Math.round(label.y + cy), true);
  const labels = health.length ? [...progress, ...health] : progress;
  const boss = drawBossNotice(this, ctx, labels, viewY, damageMode);
  if (arena.length) {
    const occupied = boss ? [...labels, boss] : labels;
    for (const text of arena) drawArenaNotice(this, ctx, text, occupied, viewY);
  }
  ctx.globalAlpha = 1;
  // 保证敌弹弹芯与高对比边缘不会被数字、枪管或粒子抹掉。只绘制一次。
  for (const b of this.ebullets) {
    if (b.reflected) continue;
    drawProjectileRim(ctx, b.x, b.y, b.r, highContrast);
    drawMonsterProjectile(ctx, b, this.time);
  }

  ctx.screen(); // 结束镜头缩放，以下 HUD 用全分辨率绘制

  // ---- HUD (整数坐标保证清晰；辅助函数与纯表现层状态置于文件末尾，不触及 ctx.screen() 之前代码) ----
  // 仅在非全屏模态的局内状态（state === "play"，涵盖 phase 的 play/levelup/report）绘制顶部 HUD 与 Boss 血条，
  // 排除 start / stats / pause / over，避免全屏遮罩边缘透出 Canvas HUD 文字。
  if (this.state === "play") {
    for (const label of progress) drawNotice(ctx, label.text, label.x, label.y);
    drawOffscreenIndicators(this, ctx, Boolean(boss));
    drawTopHud(this, ctx, levelNotice);
    if (iaiOwned(this) && !this.tutorialMode) drawKatanaHud(this, ctx);
    drawBossHud(this, ctx);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "left";
  ctx.textPaddingBottom = 0;

  // 受伤红闪
  if (this.hurtFlash > 0) {
    ctx.globalAlpha = this.hurtFlash * 0.9;
    ctx.fillStyle = "#ff2030";
    ctx.fillRect(0, 0, W, 2);
    ctx.fillRect(0, H - 2, W, 2);
    ctx.fillRect(0, 0, 2, H);
    ctx.fillRect(W - 2, 0, 2, H);
    ctx.globalAlpha = 1;
  }
}

interface NoticeLabel {
  text: Pick<FloatingText, "s" | "c" | "life" | "progressNotice">;
  width: number;
  x: number;
  y: number;
}

const NOTICE_PITCH = 15;

function drawNotice(ctx: PixelPainter, text: NoticeLabel["text"], x: number, y: number, outline = false) {
  ctx.font = HUD_FONT;
  ctx.textPaddingBottom = 3;
  ctx.globalAlpha = Math.min(1, text.life * 3);
  ctx.fillStyle = "#07080f";
  if (outline) {
    // 冲撞落地的亮色碎石和易伤文字同为金色，四向描边隔开笔画与特效。
    ctx.fillNoticeText(text.s, x - 1, y);
    ctx.fillNoticeText(text.s, x + 1, y);
    ctx.fillNoticeText(text.s, x, y - 1);
    ctx.fillNoticeText(text.s, x, y + 1);
  } else ctx.fillNoticeText(text.s, x + 1, y + 1);
  ctx.fillStyle = text.c;
  ctx.fillNoticeText(text.s, x, y);
  ctx.textPaddingBottom = 0;
  ctx.globalAlpha = 1;
}

/** 首领动作另有固定标题。头顶空间不足时让位，不把提示挪向角色或落点。 */
function drawBossNotice(
  core: GameCore, ctx: PixelPainter, rewards: readonly NoticeLabel[], viewY: number, damageMode: DamageNumberMode,
): NoticeLabel | undefined {
  const state = core.bossState;
  if (!state || core.state !== "play" || core.wavePhase !== "fight") return;
  const text = bossNotice(state);
  if (!text) return;
  const width = measureHudText(text.s, HUD_FONT_SIZE), half = Math.ceil(width / 2) + 4;
  const x = text.x - Math.round(core.cam.x), y = text.y - Math.round(viewY);
  if (x < half || x > W - half || state.enemy.y - viewY >= H) return;
  if (y < 44 || (y < 72 && Math.abs(x - W / 2) < 124 + half)) return;
  const dy = text.y - core.player.y;
  if (Math.abs(text.x - core.player.x) < half + 16 && dy > -26 && dy < 46) return;
  if (rewards.some(r => Math.abs(r.x - x) < r.width / 2 + half && Math.abs(r.y - y) < NOTICE_PITCH)) return;
  let nearSummon = false;
  forEachSummonWarning(state, core.player.r, (sx, sy, r) => {
    if (Math.abs(sx - text.x) < half + r && sy + r >= text.y - 14 && sy - r - 12 <= text.y + 3)
      nearSummon = true;
  });
  if (nearSummon) return;
  // 为可见飘字预留完整上浮行程，避免两次激光数字交接时只露出一帧招式。
  for (const t of core.texts) {
    if (t.progressNotice || t.arenaNotice || t.playerHealth || Math.abs(t.y - text.y) >= 2 * HUD_FONT_SIZE) continue;
    if (Math.abs(t.x - text.x) < half + estimateHudTextWidth(t.s, 16) / 2 && shouldDrawFloatingText(t, damageMode)) return;
  }
  drawNotice(ctx, text, text.x, text.y, true);
  return { text, x, y, width };
}

/** 机关提示跟随世界坐标。贴边时沿纵向就近避开角色、武器资源条和同列短提示。 */
function drawArenaNotice(
  core: GameCore, ctx: PixelPainter, text: FloatingText, labels: readonly NoticeLabel[], viewY: number,
) {
  const half = Math.ceil(measureHudText(text.s, HUD_FONT_SIZE) / 2) + 4;
  const x = clamp(Math.round(text.x) - core.cam.x, half, W - half);
  const top = isBossWave(core.waveN) ? 76 : 44;
  const bottom = H - 6;
  let y = clamp(Math.round(text.y) - viewY, top, bottom);
  const occupied: [number, number][] = [];
  if (Math.abs(core.player.x - core.cam.x - x) < half + 16) {
    const playerY = core.player.y - viewY;
    occupied.push([playerY - 26, playerY + 46]);
  }
  for (const r of labels) {
    if (Math.abs(r.x - x) < r.width / 2 + half)
      occupied.push([r.y - NOTICE_PITCH, r.y + NOTICE_PITCH]);
  }
  const fits = (at: number) => at >= top && at <= bottom && occupied.every(([a, b]) => at <= a || at >= b);
  if (!fits(y)) {
    const edges = occupied.flat().filter(fits);
    edges.sort((a, b) => Math.abs(a - y) - Math.abs(b - y));
    y = edges[0] ?? y;
  }
  drawNotice(ctx, text, Math.round(x + core.cam.x), Math.round(y + viewY));
}

// 保留开波提示的屏幕位置，只有角色或首领进入这块区域时才重新避让。
const WAVE_POSITION = new WeakMap<NoticeLabel["text"], Point>();

function wavePosition(core: GameCore, title: NoticeLabel, labels: NoticeLabel[], viewY: number) {
  const half = Math.ceil(Math.max(...labels.map(label => label.width)) / 2);
  const block = (labels.length - 1) * NOTICE_PITCH;
  const boss = core.bossState?.enemy;
  const playerY = core.player.y - viewY;
  const top = boss ? 72 : 41, bottom = H - 32 - block;
  const fits = ({ x, y }: Point, pad = 0) => {
    if (y < top || y > bottom || x < half + 8 || x > W - half - 8) return false;
    if (Math.abs(x - core.player.x + core.cam.x) < half + 20 + pad &&
      y + block > playerY - 26 - pad && y < playerY + 46 + pad) return false;
    return !boss || Math.abs(x - boss.x + core.cam.x) >= half + 42 + pad ||
      y + block <= boss.y - viewY - 42 - pad || y >= boss.y - viewY + 52 + pad;
  };
  const previous = WAVE_POSITION.get(title.text);
  if (previous && fits(previous)) return previous;
  const choices = [{ x: W / 2, y: top }, { x: W / 2, y: bottom }];
  if (boss) {
    // 角色和入场圈各占一端时，先找中间空隙，再试首领对侧。留出离屏箭头的位置。
    const by = boss.y - viewY, below = by > H / 2;
    choices.push(
      { x: W / 2, y: below ? Math.floor(by - 46 - block) : Math.ceil(by + 56) },
      { x: W / 2, y: Math.round((top + bottom) / 2) },
      { x: boss.x - core.cam.x > W / 2 ? half + 24 : W - half - 24, y: below ? bottom : top },
    );
  }
  const pos = choices.find(p => fits(p, 4)) ?? choices.find(p => fits(p));
  if (pos) WAVE_POSITION.set(title.text, pos);
  return pos;
}

function layoutProgressNotices(core: GameCore, labels: NoticeLabel[], viewY: number) {
  const wave = labels.find(label => label.text.progressNotice?.kind === "wave");
  if (wave) {
    const pos = wavePosition(core, wave, labels, viewY);
    if (pos) {
      labels.forEach((label, i) => {
        label.x = pos.x;
        label.y = pos.y + i * NOTICE_PITCH;
      });
      return;
    }
    // 空间不足时让开战场，仍然显示实际获得的奖励。
    for (let i = labels.length - 1; i >= 0; i--) {
      if (labels[i].text.progressNotice?.kind === "wave") labels.splice(i, 1);
    }
  }

  // 清场可能同时收球、开箱和发天赋。奖励短提示在留白足够时并排。
  const gap = 18;
  const rows: { items: NoticeLabel[]; width: number }[] = [];
  for (const label of labels) {
    const row = rows.at(-1);
    if (row && row.width + gap + label.width <= W - 16) {
      row.items.push(label);
      row.width += gap + label.width;
    } else {
      rows.push({ items: [label], width: label.width });
    }
  }
  const left = core.player.x - core.cam.x;
  const playerY = core.player.y - viewY;
  const fight = core.wavePhase === "fight";
  const top = core.bossState && fight ? 72 : 41;
  const block = (rows.length - 1) * NOTICE_PITCH;
  // 战斗时避开角色附近与首领血条。贴近世界上沿时换到下方，收球、选卡时留出下半屏。
  let y = fight
    ? (playerY - 36 >= top + block ? top : H - 26 - block)
    : Math.round(Math.max(top, Math.min(playerY, H / 2) - 44 - block));
  for (const row of rows) {
    let x = clamp(left - row.width / 2, 8, W - 8 - row.width);
    for (const label of row.items) {
      label.x = Math.round(x + label.width / 2);
      label.y = y;
      x += label.width + gap;
    }
    y += NOTICE_PITCH;
  }
}

const DAMAGE_NUMBER = /^\+?\d+(?:\.\d+)?$/;

/** 角色、脚下资源条与生命变化优先。只和少量生命提示比较，不做伤害数字两两碰撞。 */
function nearbyNumberAlpha(t: FloatingText, player: Point, health: readonly NoticeLabel[], cx: number, cy: number): number {
  const half = t.domainDmg ? 14 + t.s.length * 5 : t.s.length * 3;
  const dx = Math.abs(t.x - player.x) - half - 9;
  const dy = Math.abs(t.y - player.y - 6) - 18;
  const large = t.domainDmg === "collapse" || t.domainDmg === "terminal";
  const emphasis = t.critDmg || t.trueDmg || t.iaiDmg || t.triDmg || t.reactionId;
  const floor = large ? 0.2 : emphasis ? 0.48 : 0.32;
  let alpha = floor + (1 - floor) * clamp(Math.max(dx, dy) / 24, 0, 1);
  for (const label of health) {
    const gapX = Math.abs(t.x - cx - label.x) - half - label.width / 2 - 2;
    const gapY = Math.abs(t.y - cy - label.y) - (large ? 17 : 9);
    const fade = clamp(1 - Math.max(gapX, gapY) / 9, 0, 1) * Math.min(1, label.text.life * 3);
    alpha = Math.min(alpha, 1 - 0.86 * fade);
  }
  return alpha;
}

type HealthLabel = NoticeLabel & { text: FloatingText };

// 生命提示随角色移动，以原速上浮。保留已选位置，只有贴边或新出现的奖励行才能挤动它。
const HEALTH_OFFSET = new WeakMap<FloatingText, number>();
function layoutHealthChanges(core: GameCore, health: HealthLabel[], progress: readonly NoticeLabel[], viewY: number) {
  const top = isBossWave(core.waveN) ? 76 : 38;
  const playerY = Math.round(core.player.y - viewY);
  let above = playerY - 22, below = playerY + 46;
  for (const label of health) {
    const { text, width } = label;
    const half = Math.ceil(width / 2) + 3;
    label.x = clamp(Math.round(core.player.x - core.cam.x), half, W - half);
    const rise = Math.ceil(-text.vy * text.life);
    const offset = HEALTH_OFFSET.get(text);
    const previous = offset === undefined ? 0 : text.y + offset;
    let high = Math.min(above, playerY + previous);
    let low = Math.max(below, playerY + 46 + rise, playerY + previous);
    // 奖励可能与受击同时到来，也可能晚一帧。给同列文字留出上浮的空间。
    for (const r of progress) {
      if (Math.abs(r.x - label.x) >= r.width / 2 + half) continue;
      if (r.y > high - rise - NOTICE_PITCH && r.y < high + NOTICE_PITCH) high = r.y - NOTICE_PITCH;
      if (r.y > low - rise - NOTICE_PITCH && r.y < low + NOTICE_PITCH) low = r.y + NOTICE_PITCH + rise;
    }
    const useLow = (previous > 0 || high - rise < top) && low <= H - 6;
    const target = clamp(useLow ? low : high, top, H - 6);
    if (target !== playerY + previous) HEALTH_OFFSET.set(text, target - playerY - text.y);
    label.y = Math.round(target);
    if (useLow) below = target + NOTICE_PITCH;
    else above = target - NOTICE_PITCH;
  }
}

/** 根据 DisplayPreferences.damageNumbers 过滤飘字；系统/波次/升级/状态提示始终保留。 */
function shouldDrawFloatingText(t: FloatingText, mode: DamageNumberMode, isNumeric = DAMAGE_NUMBER.test(t.s)): boolean {
  if (mode === "all") return true;
  const isDamageLike =
    isNumeric ||
    Boolean(
      t.domainDmg ||
        t.iaiDmg ||
        t.triDmg ||
        t.trueDmg ||
        t.specialDmg ||
        t.critDmg ||
        (t.reactionId && !t.reactionName),
    );
  if (mode === "off") return !isDamageLike;
  if (!isDamageLike) return true;
  if (t.trueDmg || t.critDmg || t.big || t.iaiDmg || t.triDmg || t.reactionId) return true;
  if (t.domainDmg === "collapse" || t.domainDmg === "terminal") return true;
  return false;
}

/** 暗底分开弹芯和亮色文字。高对比额外保留白色描边，判定半径不变。 */
function drawProjectileRim(ctx: PixelPainter, x: number, y: number, r: number, highContrast: boolean): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const outer = Math.max(3, Math.round(r) + (highContrast ? 2 : 1));
  ctx.globalAlpha = highContrast ? 0.9 : 0.76;
  ctx.fillStyle = "#07080f";
  ctx.fillRect(rx - outer, ry - outer + 1, outer * 2, outer * 2 - 2);
  ctx.fillRect(rx - outer + 1, ry - outer, outer * 2 - 2, outer * 2);
  if (highContrast) {
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(rx, ry, Math.max(2, Math.round(r) + 1), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawContrastRing(
  ctx: PixelPainter,
  x: number,
  y: number,
  r: number,
  color: string,
  innerRim = true,
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rr = Math.max(2, Math.round(r));
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = "#07080f";
  ctx.beginPath();
  ctx.arc(rx, ry, rr + 1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.98;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(rx, ry, rr, 0, Math.PI * 2);
  ctx.stroke();
  if (innerRim && rr > 4) {
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(rx, ry, rr - 1, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawContrastLane(
  ctx: PixelPainter,
  ox: number,
  oy: number,
  angle: number,
  length: number,
  width: number,
  color: string,
): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const x2 = ox + c * length;
  const y2 = oy + s * length;
  const half = width / 2;
  const nx = -s;
  const ny = c;
  for (const side of [-1, 1]) {
    const bx = nx * (half + 1) * side;
    const by = ny * (half + 1) * side;
    const px = nx * half * side;
    const py = ny * half * side;
    ctx.beam(ox + bx, oy + by, x2 + bx, y2 + by, 1, "#07080f", 0.9);
    ctx.beam(ox + px, oy + py, x2 + px, y2 + py, 1, color, 0.98);
  }
  ctx.beam(
    x2 + nx * half,
    y2 + ny * half,
    x2 - nx * half,
    y2 - ny * half,
    1,
    "#ffffff",
    0.85,
  );
}

/** 高对比敌方预警叠层：复用数据层真实几何，不改变布局或碰撞判定。 */
function drawHighContrastTelegraphs(core: GameCore, ctx: PixelPainter): void {
  const camX = core.cam.x;
  const camY = core.cam.y;
  const onScreen = (x: number, y: number, r: number) =>
    x + r >= camX - 24 && y + r >= camY - 24 && x - r <= camX + VIEW.w + 24 && y - r <= camY + VIEW.h + 24;

  // Boss 地面危险区与打击圈
  for (const h of core.bossHazards) {
    if (!onScreen(h.x, h.y, h.r)) continue;
    const color = h.kind === "fire" ? "#ff8c3a" : h.kind === "frost" ? "#57e6ff" : "#ffd24a";
    drawContrastRing(ctx, h.x, h.y, h.r, color, false);
  }
  for (const z of core.bossStrikes) {
    if (!onScreen(z.x, z.y, z.r)) continue;
    const color = z.type === "lightning" ? "#ffd24a" : "#57e6ff";
    drawContrastRing(ctx, z.x, z.y, z.r, color, true);
    if (z.innerR > 0 && z.attack !== "nova") drawContrastRing(ctx, z.x, z.y, z.innerR, "#57e6ff", false);
  }

  // 首领起手、吐息后续脉冲与转阶段召唤。
  const s = core.bossState;
  if (s && !s.enemy.dead && s.action === "transition") {
    forEachSummonWarning(s, core.player.r, (x, y, r) => drawContrastRing(ctx, x, y, r, "#ff4d6d"));
  }
  if (s && !s.enemy.dead && (s.action === "windup" || breathPulsesPending(s))) {
    const e = s.enemy;
    if (s.attack === "stomp") {
      drawContrastRing(ctx, e.x, e.y, BOSS_STOMP_RADIUS, "#ff4d6d", true);
    } else if (s.attack === "charge") {
      const path = bossChargeLane(s, core.player.r);
      drawContrastLane(ctx, path.x, path.y, s.angle, path.length, path.width, "#ff4d6d");
    } else if (s.attack === "breath") {
      const a0 = s.angle - BOSS.breath.arc / 2;
      const a1 = s.angle + BOSS.breath.arc / 2;
      ctx.globalAlpha = 0.98;
      ctx.strokeStyle = "#ffd24a";
      ctx.beginPath();
      ctx.moveTo(Math.round(e.x), Math.round(e.y));
      ctx.lineTo(
        Math.round(e.x + Math.cos(a0) * BOSS.breath.radius),
        Math.round(e.y + Math.sin(a0) * BOSS.breath.radius),
      );
      ctx.arc(Math.round(e.x), Math.round(e.y), BOSS.breath.radius, a0, a1);
      ctx.lineTo(Math.round(e.x), Math.round(e.y));
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (s.attack === "nova") {
      drawContrastRing(ctx, e.x, e.y, BOSS.nova.radius, "#57e6ff", true);
    } else if (s.attack === "chain") {
      drawContrastLane(ctx, e.x, e.y, s.angle, BOSS.chain.length, BOSS.chain.width, "#57e6ff");
      for (const o of core.enemies) {
        if (bossChainRelay(s, o)) drawContrastRing(ctx, o.x, o.y, BOSS.chain.jumpRange, "#ffd24a", false);
      }
    }
  }

  // 蛛网预警为金色，实际减速期间保留白色边线。
  for (const z of core.webZones) {
    if (!onScreen(z.x, z.y, z.R)) continue;
    drawContrastRing(ctx, z.x, z.y, z.R, z.arm > 0 ? "#ffd24a" : "#e8e8f0", false);
  }

  // 普通/精英的圆头通道由 monsterWarningLane 统一描边。首领直线仍是平端矩形。
  for (const e of core.enemies) {
    if (e.dead || e.boss) continue;
    const a = e.action;
    if (!onScreen(e.x, e.y, 240) && !(a && onScreen(a.x, a.y, 240))) continue;
    if (e.fuse > 0) drawContrastRing(ctx, e.x, e.y, 38 + core.player.r, "#ff4d6d", true);
    if (e.burrowState === "surface") drawContrastRing(ctx, e.x, e.y, e.r + core.player.r, "#ffd24a", true);
    if ((e.novaT ?? 0) > 0) drawContrastRing(ctx, e.x, e.y, ELITE_NOVA.radius, "#57e6ff", true);
    if (!a) continue;
    if (a.kind === "sonic" && a.phase === "active" && !a.hit) {
      drawContrastRing(ctx, a.x, a.y, MONSTER_SKILLS.sonic.radius * (1 - a.t / a.max), "#ff5b5b");
    } else if (a.phase === "windup" &&
        (a.kind === "lob" || a.kind === "stomp" || a.kind === "collapse" || a.kind === "sonic")) {
      drawContrastRing(ctx, a.x, a.y, MONSTER_SKILLS[a.kind].radius, "#ff5b5b", true);
    }
  }
}

/**
 * 顶部 HUD 色板与暗夜表面色（严格对齐 src/game/data/palette.ts 与 src/styles/tokens.css；
 * 为遵守 ctx.screen() 之前只读边界，不新增顶部 import）。
 */
const HUD_COLORS = {
  ink0: "#1a0a2a",
  white: "#ffffff",
  bone: "#e8e8f0",
  steelLight: "#c5c7cf",
  steelMid: "#8b8f9a",
  pGold: "#f4a940",
  slimeLite: "#9dff9d",
  slimeMid: "#4dd44d",
  stoneRed: "#c05050",
  stoneDark: "#3a0d0d",
  gold: "#ffd24a",
  iceCyan: "#57e6ff",
  iceDeep: "#1a9fd4",
  danger: "#ff5b5b",
  hpPink: "#ff4d6d",
  fireOrange: "#ff8c3a",
  voidBg: "#07080f",
  groove: "#10131f",
  surfaceL1: "#121629",
  surfaceL3: "#222a4a",
  surfaceL3Shadow: "#0f1326",
  borderRidge: "#2e3b66",
  borderKeycap: "#4d5f94",
  textPrimary: "#eef1fb",
  textSecondary: "#a7b3d6",
} as const;

const HUD_FONT_SIZE = 12;
const HUD_FONT = `${HUD_FONT_SIZE}px "Fusion Pixel 12px", monospace`;
const HUD_Y = 6;
const HUD_H = 16;
const HUD_TEXT_Y = HUD_Y + 12;
const HUD_EDGE_PAD = 6;
const HUD_GAP = 3;
const LOW_HP_RATIO = 0.45;
const CRITICAL_HP_RATIO = 0.25;

/** 7×6 像素心形（1=主体, 2=高光, 3=暗部） */
const ICON_HEART: readonly string[] = [
  ".11.11.",
  "1211111",
  "1111113",
  ".11113.",
  "..113..",
  "...3...",
];

/** 7×6 像素骷髅（0=空洞, 1=骨白, 2=高光, 3=阴影） */
const ICON_SKULL: readonly string[] = [
  ".11111.",
  "2111113",
  "1001003",
  "1001003",
  ".11013.",
  ".10101.",
];

/** 5×5 像素波次旗帜（1=旗面, 2=旗杆, 3=暗部） */
const ICON_WAVE_FLAG: readonly string[] = [
  "2111.",
  "21111",
  "2333.",
  "2....",
  "2....",
];

/** 5×5 像素首领王冠（1=金冠, 2=底座, 3=宝石） */
const ICON_BOSS_CROWN: readonly string[] = [
  "1.1.1",
  "11111",
  "11311",
  "11111",
  "22222",
];

/** 5×5 像素休整晶石（1=主体, 2=高光） */
const ICON_REST_CRYSTAL: readonly string[] = [
  "..2..",
  ".211.",
  "11111",
  ".111.",
  "..1..",
];

/** 3×3 像素等级菱形（1=鎏金, 2=白芯） */
const ICON_LV_DIAMOND: readonly string[] = [
  ".1.",
  "121",
  ".1.",
];

/** 5×5 像素暂停双竖条（1=主体） */
const ICON_PAUSE_BARS: readonly string[] = [
  "11.11",
  "11.11",
  "11.11",
  "11.11",
  "11.11",
];

interface HudHpTrailState {
  trailHp: number;
  lastHp: number;
  lastMaxHp: number;
  lastTime: number;
  holdT: number;
}

/** 纯表现层延迟扣血白条状态；按 GameCore 实例隔离，不污染玩法状态。 */
const HUD_HP_TRAIL = new WeakMap<GameCore, HudHpTrailState>();

let hudMeasureCtx: CanvasRenderingContext2D | null | undefined;

function getHudMeasureCtx(): CanvasRenderingContext2D | null {
  if (hudMeasureCtx !== undefined) return hudMeasureCtx;
  if (typeof document === "undefined") {
    hudMeasureCtx = null;
    return null;
  }
  const canvas = document.createElement("canvas");
  hudMeasureCtx = canvas.getContext("2d");
  return hudMeasureCtx;
}

function estimateHudTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code > 0xff) {
      width += fontSize;
    } else if (ch === "." || ch === ":" || ch === "!" || ch === "|" || ch === "i" || ch === "l" || ch === " ") {
      width += fontSize * 0.35;
    } else if (ch === "/" || ch === ",") {
      width += fontSize * 0.45;
    } else {
      width += fontSize * 0.6;
    }
  }
  return Math.ceil(width);
}

function measureHudText(text: string, fontSize: number): number {
  if (!text) return 0;
  const mctx = getHudMeasureCtx();
  if (!mctx) return estimateHudTextWidth(text, fontSize);
  const fontSpec = `${fontSize}px "Fusion Pixel 12px", monospace`;
  if (mctx.font !== fontSpec) mctx.font = fontSpec;
  const measured = Math.ceil(mctx.measureText(text).width);
  return measured > 0 ? measured : estimateHudTextWidth(text, fontSize);
}

function updateHudHpTrail(core: GameCore): number {
  const maxHp = Number.isFinite(core.player.maxhp) && core.player.maxhp > 0 ? core.player.maxhp : 1;
  const hp = Number.isFinite(core.player.hp) ? Math.max(0, Math.min(maxHp, core.player.hp)) : 0;
  const now = Number.isFinite(core.time) ? core.time : 0;
  const prev = HUD_HP_TRAIL.get(core);
  if (!prev || now < prev.lastTime || (now === 0 && prev.lastTime > 0)) {
    HUD_HP_TRAIL.set(core, { trailHp: hp, lastHp: hp, lastMaxHp: maxHp, lastTime: now, holdT: 0 });
    return hp;
  }
  const dt = Math.max(0, Math.min(0.1, now - prev.lastTime));
  if (maxHp !== prev.lastMaxHp) {
    if (hp >= prev.lastHp) {
      prev.trailHp = hp;
      prev.holdT = 0;
    } else {
      prev.trailHp = Math.min(maxHp, Math.max(hp, prev.trailHp));
    }
  }
  if (hp >= maxHp - 1e-6 || hp >= prev.trailHp) {
    prev.trailHp = hp;
    prev.holdT = 0;
  } else if (hp < prev.lastHp) {
    prev.holdT = prev.trailHp > prev.lastHp ? 0.16 : 0.22;
  } else if (dt > 0) {
    if (prev.holdT > 0) {
      prev.holdT = Math.max(0, prev.holdT - dt);
    } else {
      const drainRate = Math.max(maxHp * 0.65, (prev.trailHp - hp) * 4.5);
      prev.trailHp = Math.max(hp, prev.trailHp - drainRate * dt);
    }
  }
  prev.lastHp = hp;
  prev.lastMaxHp = maxHp;
  prev.lastTime = now;
  return prev.trailHp;
}

function drawHudBitmap(
  ctx: PixelPainter,
  rows: readonly string[],
  x: number,
  y: number,
  colors: Readonly<Record<string, string>>,
) {
  for (let ry = 0; ry < rows.length; ry++) {
    const row = rows[ry];
    let rx = 0;
    while (rx < row.length) {
      const ch = row[rx];
      const color = ch === "." ? undefined : colors[ch];
      if (!color) {
        rx++;
        continue;
      }
      let end = rx + 1;
      while (end < row.length && row[end] === ch) end++;
      ctx.fillStyle = color;
      ctx.fillRect(x + rx, y + ry, end - rx, 1);
      rx = end;
    }
  }
}

function drawHudCapsule(
  ctx: PixelPainter,
  x: number,
  y: number,
  w: number,
  h: number,
  ridge: string,
  topAccent: string,
) {
  ctx.fillStyle = HUD_COLORS.voidBg;
  ctx.fillRect(x + 1, y, w - 2, h);
  ctx.fillRect(x, y + 1, w, h - 2);
  ctx.fillStyle = ridge;
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = topAccent;
  ctx.fillRect(x + 2, y + 1, w - 4, 1);
  ctx.fillStyle = HUD_COLORS.surfaceL1;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
}

function drawHudKeycap(
  ctx: PixelPainter,
  x: number,
  y: number,
  w: number,
  h: number,
  highlighted: boolean,
) {
  ctx.fillStyle = HUD_COLORS.voidBg;
  ctx.fillRect(x + 1, y, w - 2, h);
  ctx.fillRect(x, y + 1, w, h - 2);
  ctx.fillStyle = highlighted ? HUD_COLORS.iceDeep : HUD_COLORS.borderKeycap;
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = HUD_COLORS.surfaceL3Shadow;
  ctx.fillRect(x + 1, y + h - 3, w - 2, 2);
  ctx.fillStyle = HUD_COLORS.surfaceL3;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 5);
  ctx.globalAlpha = highlighted ? 0.2 : 0.12;
  ctx.fillStyle = HUD_COLORS.white;
  ctx.fillRect(x + 2, y + 2, w - 4, 1);
  ctx.globalAlpha = 1;
}

// 刀镡上的金色刻字。固定 5×7 像素，双位数也不改变刀刃起点。
const GUARD_DIGITS = [
  [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  ["#####", "#....", "#....", "####.", "....#", "....#", "####."],
  [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
] as const;

/** 经验只占刀刃。按水平区段绘制弧度，避免每帧逐像素提交图形。 */
function drawKatanaHud(core: GameCore, ctx: PixelPainter) {
  const { level, ratio, need } = katanaProgress(core.katanaXp);
  const age = core.time - core.katanaLevelUpAt;
  const flash = age < 0.14;
  const sweep = age >= 0.14 && age < 0.64;
  const bounce = age < 0.34 ? Math.round(1.4 * Math.sin(Math.PI * age / 0.34)) : 0;
  const x = HUD_EDGE_PAD, y = H - 16;
  const edge = "#090e20", gold = HUD_COLORS.gold;
  const rect = (dx: number, dy: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + dx, y + dy, w, h);
  };

  // 柄缠、柄头和刀镡。
  rect(0, -1, 30, 7, edge);
  rect(2, 1, 20, 3, "#8f3542");
  for (let i = 4; i < 15; i += 4) {
    rect(i, 1, 2, 1, "#ec9066");
    rect(i + 1, 2, 2, 1, "#ec9066");
    rect(i, 3, 2, 1, "#ec9066");
  }
  rect(1, 0, 3, 5, gold);
  // 八角刀镡与刀柄、鎺相接，等级直接嵌在镡心。
  rect(17, -6, 13, 17, edge);
  rect(15, -4, 17, 13, edge);
  rect(18, -5, 11, 15, "#a9652e");
  rect(16, -3, 15, 11, "#a9652e");
  rect(18, -5, 11, 1, gold);
  rect(16, -3, 15, 1, gold);
  rect(18, -4, 11, 13, "#24172a");
  rect(17, -2, 13, 9, "#24172a");
  rect(31, 0, 3, 5, "#d68f42");
  rect(31, 0, 3, 1, gold);
  const digits = String(level);
  const digitColor = { "#": flash ? HUD_COLORS.white : "#ffdf86" };
  for (let i = 0; i < digits.length; i++) {
    drawHudBitmap(ctx, GUARD_DIGITS[Number(digits[i])],
      x + (digits.length === 1 ? 21 : 18) + i * 6, y - 1 - bounce, digitColor);
  }

  const length = 82;
  const filled = flash ? length : Math.floor(length * ratio);
  const glint = Math.round((age - 0.14) * 184) - 5;
  const pulse = !need ? 0.16 + 0.12 * Math.sin(core.time * 2.8) : 0;
  function section(start: number, end: number, dy: number, height: number) {
    const dx = 34 + start, width = end - start;
    const lit = Math.min(width, filled - start);
    rect(dx, dy - 1, width, height + 2, edge);
    rect(dx, dy, width, height, "#505b77");
    rect(dx, dy, width, 1, "#a6bad5");
    if (lit > 0) {
      rect(dx, dy, lit, height, flash ? "#fffbee" : gold);
      rect(dx, dy, lit, 1, "#fffbe0");
      if (!flash && height > 2) rect(dx, dy + height - 1, lit, 1, "#cd7832");
      if (pulse) {
        ctx.globalAlpha = pulse;
        rect(dx, dy - 2, lit, height + 4, "#ffe896");
        ctx.globalAlpha = 1;
      }
    }
    if (sweep) {
      const left = Math.max(start, glint - 4), right = Math.min(end, glint + 5);
      if (right > left) rect(34 + left, dy, right - left, height, "#fff4c2");
      if (glint >= start && glint < end) rect(34 + glint, dy - 2, 1, height + 4, "#ffffff");
    }
  }
  section(0, 50, 0, 5);
  section(50, 72, -1, 5);
  section(72, 78, -2, 5);
  for (let i = 78; i < length; i++) section(i, i + 1, -2, length - i);
}

function drawTopHud(core: GameCore, ctx: PixelPainter, levelNotice?: string) {
  if (core.state !== "play") return;

  ctx.globalAlpha = 1;
  ctx.font = HUD_FONT;
  ctx.textAlign = "left";
  ctx.textPaddingBottom = 0;

  // 1. 顶部经验细条（3px 高：2px 能量槽 + 1px 底边分隔）
  const xpRatio =
    core.player.xpNext > 0 && Number.isFinite(core.player.xp)
      ? Math.max(0, Math.min(1, core.player.xp / core.player.xpNext))
      : 1;
  const xpFillW = Math.round(W * xpRatio);
  ctx.fillStyle = HUD_COLORS.groove;
  ctx.fillRect(0, 0, W, 2);
  ctx.fillStyle = HUD_COLORS.voidBg;
  ctx.fillRect(0, 2, W, 1);
  if (xpFillW > 0) {
    ctx.fillStyle = xpRatio >= 1 ? HUD_COLORS.gold : HUD_COLORS.iceCyan;
    ctx.fillRect(0, 0, xpFillW, 1);
    ctx.fillStyle = xpRatio >= 1 ? HUD_COLORS.pGold : HUD_COLORS.iceDeep;
    ctx.fillRect(0, 1, xpFillW, 1);
    if (xpFillW < W) {
      ctx.fillStyle = HUD_COLORS.white;
      ctx.fillRect(xpFillW - 1, 0, 1, 2);
    }
  }

  // 2. 先测算中上方波次胶囊，以便左侧血条在超长译文下自适应收窄不撞框
  const bossActive = Boolean(
    core.bossState &&
      !core.bossState.enemy.dead &&
      core.wavePhase === "fight",
  );
  const isRest = core.wavePhase === "rest";
  const isCollect = core.wavePhase === "collect";
  const waveText = "W" + Math.max(1, Math.floor(core.waveN));
  const summonsLeft = !bossActive && !core.tutorialMode && core.wavePhase === "fight" && isBossWave(core.waveN)
    ? core.enemies.reduce((count, e) => count + (e.bossSummon && !e.dead ? 1 : 0), 0) : 0;
  const stateText = summonsLeft ? `随从 ×${summonsLeft}` : isRest ? "休整" : fmtTime(Math.max(0, core.time));
  const waveTextW = measureHudText(waveText, HUD_FONT_SIZE);
  const stateTextW = measureHudText(stateText, HUD_FONT_SIZE);
  const centerPadX = 5;
  const centerIconW = 5;
  const centerIconGap = 3;
  const centerSepW = 5;
  const centerContentW =
    centerIconW + centerIconGap + waveTextW + centerSepW + stateTextW;
  const centerW = Math.max(66, centerPadX * 2 + centerContentW);
  const centerX = Math.round((W - centerW) / 2);

  // 3. 左上角：等级徽章、延迟扣血与生命值。小数上限的精度与属性页一致。
  const lvText = "Lv." + Math.max(1, Math.floor(core.player.lvl));
  const lvTextW = Math.max(measureHudText(lvText, HUD_FONT_SIZE), HUD_FONT_SIZE * 2);
  const lvPadX = 4;
  const lvIconW = 3;
  const lvGap = 2;
  const lvW = Math.max(32, lvPadX * 2 + lvIconW + lvGap + lvTextW);
  const lvX = HUD_EDGE_PAD;

  drawHudCapsule(ctx, lvX, HUD_Y, lvW, HUD_H,
    levelNotice ? HUD_COLORS.gold : HUD_COLORS.borderRidge,
    levelNotice ? HUD_COLORS.white : HUD_COLORS.gold);
  drawHudBitmap(ctx, ICON_LV_DIAMOND, lvX + lvPadX, HUD_Y + 7, {
    "1": HUD_COLORS.gold,
    "2": HUD_COLORS.white,
  });
  ctx.fillStyle = levelNotice ? HUD_COLORS.white : HUD_COLORS.gold;
  ctx.fillText(levelNotice ?? lvText, lvX + lvPadX + lvIconW + lvGap, HUD_TEXT_Y - (levelNotice ? 1 : 0));

  const maxHp = Number.isFinite(core.player.maxhp) && core.player.maxhp > 0 ? core.player.maxhp : 1;
  const curHp = Number.isFinite(core.player.hp) ? Math.max(0, Math.min(maxHp, core.player.hp)) : 0;
  const trailHp = updateHudHpTrail(core);
  const hpRatio = Math.max(0, Math.min(1, curHp / maxHp));
  const trailRatio = Math.max(hpRatio, Math.min(1, trailHp / maxHp));
  const lowHp = hpRatio < LOW_HP_RATIO;
  const criticalHp = hpRatio < CRITICAL_HP_RATIO;
  const pulseOn = criticalHp && Math.floor(Math.max(0, core.time) * 4) % 2 === 0;

  const hpText = fmtHp(curHp, maxHp);
  const hpTextW = measureHudText(hpText, HUD_FONT_SIZE);
  const hpX = lvX + lvW + HUD_GAP;
  const hpPadL = 4;
  const heartW = 7;
  const heartGap = 3;
  const barGap = 4;
  const hpPadR = 4;
  const fixedHpW = hpPadL + heartW + heartGap + 2 + barGap + hpTextW + hpPadR;
  const availBarW = Math.max(24, centerX - HUD_EDGE_PAD - hpX - fixedHpW);
  const barInnerW = Math.max(24, Math.min(54, availBarW));
  const barOuterW = barInnerW + 2;
  const hpW = fixedHpW + barInnerW;

  const hpRidge = lowHp
    ? pulseOn
      ? HUD_COLORS.danger
      : HUD_COLORS.stoneRed
    : HUD_COLORS.borderRidge;
  const hpAccent = lowHp ? HUD_COLORS.danger : HUD_COLORS.hpPink;
  drawHudCapsule(ctx, hpX, HUD_Y, hpW, HUD_H, hpRidge, hpAccent);

  drawHudBitmap(ctx, ICON_HEART, hpX + hpPadL, HUD_Y + 5, {
    "1": lowHp ? HUD_COLORS.danger : HUD_COLORS.hpPink,
    "2": HUD_COLORS.white,
    "3": pulseOn ? HUD_COLORS.danger : HUD_COLORS.stoneRed,
  });

  const barX = hpX + hpPadL + heartW + heartGap;
  const barY = HUD_Y + 4;
  ctx.fillStyle = HUD_COLORS.voidBg;
  ctx.fillRect(barX, barY, barOuterW, 8);
  ctx.fillStyle = HUD_COLORS.stoneDark;
  ctx.fillRect(barX + 1, barY + 1, barInnerW, 6);
  if (trailRatio > hpRatio + 0.002) {
    const trailW = Math.min(barInnerW, Math.max(1, Math.round(barInnerW * trailRatio)));
    ctx.fillStyle = HUD_COLORS.bone;
    ctx.fillRect(barX + 1, barY + 1, trailW, 6);
    ctx.fillStyle = HUD_COLORS.white;
    ctx.fillRect(barX + 1, barY + 1, trailW, 1);
  }
  if (hpRatio > 0) {
    const fillW = Math.min(barInnerW, Math.max(1, Math.round(barInnerW * hpRatio)));
    ctx.fillStyle = lowHp
      ? pulseOn
        ? HUD_COLORS.fireOrange
        : HUD_COLORS.danger
      : HUD_COLORS.hpPink;
    ctx.fillRect(barX + 1, barY + 1, fillW, 6);
    ctx.fillStyle = HUD_COLORS.stoneRed;
    ctx.fillRect(barX + 1, barY + 6, fillW, 1);
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = HUD_COLORS.white;
    ctx.fillRect(barX + 1, barY + 1, fillW, 1);
    ctx.globalAlpha = 1;
  }

  // 四等分刻度只压住血条两侧一像素，保持残血和白色延迟条可读。
  ctx.fillStyle = HUD_COLORS.voidBg;
  for (let step = 1; step < 4; step++) {
    const tickX = barX + Math.round(barInnerW * step / 4);
    ctx.fillRect(tickX, barY + 1, 1, 1);
    ctx.fillRect(tickX, barY + 6, 1, 1);
  }
  ctx.fillStyle = lowHp ? HUD_COLORS.danger : HUD_COLORS.textPrimary;
  ctx.fillText(hpText, barX + barOuterW + barGap, HUD_TEXT_Y);

  // 4. 中上方：波次胶囊 + 计时/休整 + 清场进度细条（Boss 波让位给 Boss 血条）
  const centerRidge = bossActive ? HUD_COLORS.stoneRed : HUD_COLORS.borderRidge;
  const centerAccent = bossActive
    ? HUD_COLORS.gold
    : isRest
      ? HUD_COLORS.slimeMid
      : isCollect
        ? HUD_COLORS.iceCyan
        : HUD_COLORS.gold;
  drawHudCapsule(ctx, centerX, HUD_Y, centerW, HUD_H, centerRidge, centerAccent);

  const centerInnerX = centerX + Math.round((centerW - centerContentW) / 2);
  if (bossActive) {
    drawHudBitmap(ctx, ICON_BOSS_CROWN, centerInnerX, HUD_Y + 6, {
      "1": HUD_COLORS.gold,
      "2": HUD_COLORS.pGold,
      "3": HUD_COLORS.danger,
    });
  } else if (isRest || isCollect) {
    drawHudBitmap(ctx, ICON_REST_CRYSTAL, centerInnerX, HUD_Y + 6, {
      "1": isRest ? HUD_COLORS.slimeMid : HUD_COLORS.iceCyan,
      "2": isRest ? HUD_COLORS.slimeLite : HUD_COLORS.white,
    });
  } else {
    drawHudBitmap(ctx, ICON_WAVE_FLAG, centerInnerX, HUD_Y + 6, {
      "1": HUD_COLORS.gold,
      "2": HUD_COLORS.steelLight,
      "3": HUD_COLORS.pGold,
    });
  }

  const waveTextX = centerInnerX + centerIconW + centerIconGap;
  ctx.fillStyle = HUD_COLORS.gold;
  ctx.fillText(waveText, waveTextX, HUD_TEXT_Y);
  ctx.fillStyle = bossActive ? HUD_COLORS.stoneRed : HUD_COLORS.borderRidge;
  ctx.fillRect(waveTextX + waveTextW + 2, HUD_Y + 4, 1, HUD_H - 8);
  ctx.fillStyle = isRest
    ? HUD_COLORS.slimeLite
    : isCollect
      ? HUD_COLORS.iceCyan
      : bossActive
        ? HUD_COLORS.white
        : HUD_COLORS.textPrimary;
  ctx.fillText(stateText, waveTextX + waveTextW + centerSepW, HUD_TEXT_Y - (isRest || summonsLeft ? 1 : 0));

  if (!bossActive && !summonsLeft && !core.tutorialMode) {
    const totalQuota = Math.max(1, core.quota);
    const unspawned = Math.max(0, totalQuota - core.spawnedThisWave);
    const remaining = unspawned + core.enemies.length;
    const cleared = Math.max(0, totalQuota - remaining);
    const clearRatio =
      isRest || isCollect ? 1 : Math.max(0, Math.min(1, cleared / totalQuota));
    const progOuterX = centerX + 3;
    const progOuterW = centerW - 6;
    const progInnerW = Math.max(4, progOuterW - 2);
    const progY = HUD_Y + HUD_H;
    ctx.fillStyle = HUD_COLORS.voidBg;
    ctx.fillRect(progOuterX, progY, progOuterW, 3);
    ctx.fillStyle = HUD_COLORS.groove;
    ctx.fillRect(progOuterX + 1, progY, progInnerW, 2);
    const progFillW = Math.round(progInnerW * clearRatio);
    if (progFillW > 0) {
      const almostClear = !isRest && !isCollect && remaining > 0 && remaining <= 5;
      ctx.fillStyle =
        isRest || isCollect
          ? HUD_COLORS.slimeMid
          : almostClear
            ? HUD_COLORS.gold
            : HUD_COLORS.iceCyan;
      ctx.fillRect(progOuterX + 1, progY, progFillW, 1);
      ctx.fillStyle =
        isRest || isCollect
          ? HUD_COLORS.slimeMid
          : almostClear
            ? HUD_COLORS.pGold
            : HUD_COLORS.iceDeep;
      ctx.fillRect(progOuterX + 1, progY + 1, progFillW, 1);
    }
  }

  // 5. 底板打开时右上角兼作暂停按钮（命中区见 touch.css），和面板共用金色计数、冰蓝操作色。
  const panelOpen = core.bpMode !== null;
  const pauseKey = keyLabel(core.keybinds?.pause ?? "p");
  const pauseKeyW = measureHudText(pauseKey, HUD_FONT_SIZE);
  const pausePadX = 4;
  const pauseIconW = 5;
  const pauseIconGap = 3;
  const pauseW = Math.max(22, pausePadX * 2 + pauseIconW + pauseIconGap + pauseKeyW);
  const pauseX = W - HUD_EDGE_PAD - pauseW;

  drawHudKeycap(ctx, pauseX, HUD_Y, pauseW, HUD_H, panelOpen);
  drawHudBitmap(ctx, ICON_PAUSE_BARS, pauseX + pausePadX, HUD_Y + 5, {
    "1": panelOpen ? HUD_COLORS.iceCyan : HUD_COLORS.textSecondary,
  });
  ctx.fillStyle = HUD_COLORS.textPrimary;
  ctx.fillText(pauseKey, pauseX + pausePadX + pauseIconW + pauseIconGap, HUD_TEXT_Y - 1);

  const killText = String(Math.max(0, Math.floor(core.kills)));
  const killTextW = measureHudText(killText, HUD_FONT_SIZE);
  const killPadX = 4;
  const skullW = 7;
  const skullGap = 3;
  const killW = Math.max(30, killPadX * 2 + skullW + skullGap + killTextW);
  const killX = pauseX - HUD_GAP - killW;

  drawHudCapsule(ctx, killX, HUD_Y, killW, HUD_H, HUD_COLORS.borderRidge,
    panelOpen ? HUD_COLORS.gold : HUD_COLORS.steelMid);
  drawHudBitmap(ctx, ICON_SKULL, killX + killPadX, HUD_Y + 5, {
    "0": HUD_COLORS.ink0,
    "1": HUD_COLORS.bone,
    "2": HUD_COLORS.white,
    "3": HUD_COLORS.steelLight,
  });
  ctx.fillStyle = panelOpen ? HUD_COLORS.gold : HUD_COLORS.textPrimary;
  ctx.fillText(killText, killX + killPadX + skullW + skullGap, HUD_TEXT_Y);
}
