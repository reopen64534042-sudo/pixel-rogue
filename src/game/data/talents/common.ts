import { COMBAT_BALANCE } from "../combatBalance";
import type { MageWeapon, Profession, ShooterWeapon, Talent, WarriorStyle } from "../../core/types";

/**
 * 天赋池的公共常量与无副作用的派生函数。
 *
 * 这里只放「被多个职业池共享」的内容：稀有度定义、抽取权重曲线、分类颜色，
 * 以及若干被 UI 预览与战斗消费点同时调用的纯函数。
 * 任何一张具体的卡都不应写在本文件里。
 */

/** 击杀狂热叠层上限：随天赋等级提高（Lv1→4 层，Lv2→5 层，Lv3→6 层） */
export function hasteCap(hasteLv: number) {
  return 3 + hasteLv;
}

/** 磐石预览用：护甲对应的物理减伤百分比（K/(K+DEF) 公式与 DamageSystem 一致） */
export function physMitPct(def: number) {
  const k = COMBAT_BALANCE.armorK;
  return Math.round((1 - k / (k + Math.max(0, def))) * 100);
}

export const TIERS = ["普通", "稀有", "史诗", "传奇"];
export const TIER_VAL = [1, 2, 4, 8];
export const TIER_COLOR = ["#e8e8f0", "#4dff88", "#c07bff", "#ffd24a"];

interface TalentBuild {
  prof: Profession;
  warriorStyle: WarriorStyle;
  shooterWeapon: ShooterWeapon;
  mageWeapon: MageWeapon;
}

/** 选卡和结算共用职业、武器归属，不在展示时重跑随角色状态变化的准入判定。 */
export function talentMatchesBuild(u: Talent, build: TalentBuild): boolean {
  if (u.prof && u.prof !== "common" && u.prof !== build.prof) return false;
  if (u.warriorStyle && (build.prof !== "warrior" || u.warriorStyle !== build.warriorStyle)) return false;
  if (u.prof === "shooter") return (u.shooterWeapon ?? "charged") === build.shooterWeapon;
  if (u.prof === "mage") return (u.mageWeapon ?? "arcane") === build.mageWeapon;
  return true;
}

function isNextStep(parent: Talent, child: Talent): boolean {
  if (parent.hidden || parent.retired || child.hidden || child.retired) return false;
  return !!parent.layer && child.layer === parent.layer + 1 &&
    parent.prof === child.prof && parent.warriorStyle === child.warriorStyle &&
    (parent.shooterWeapon ?? "charged") === (child.shooterWeapon ?? "charged") &&
    (parent.mageWeapon ?? "arcane") === (child.mageWeapon ?? "arcane") &&
    (child.requires === parent.n || !!child.chainAlternatives?.includes(parent.n));
}

/** 以第二步为锚，合并同一步的可选分支。独立前置、同槽单卡、同层门槛都不生成链。 */
export function talentChain(u: Talent, all: readonly Talent[]) {
  if (!u.layer || u.hidden || u.retired) return null;
  const middle = u.layer === 2 ? u : all.find((item) =>
    u.layer === 1 ? isNextStep(u, item) : isNextStep(item, u));
  if (!middle || middle.layer !== 2) return null;
  const first = all.filter((item) => isNextStep(item, middle));
  if (!first.length) return null;
  const last = all.filter((item) => isNextStep(middle, item));
  const steps = last.length ? [first, [middle], last] : [first, [middle]];
  return { name: first[0].slot ?? first[0].n, steps, current: u.layer, max: steps.length };
}

export function talentRequirement(u: Talent): string {
  if (u.requires) return `需 ${u.requires}`;
  if (u.chainAlternatives) return `需 ${u.chainAlternatives.join(" 或 ")}`;
  if (u.mageMinElements) return `需掌握 ${u.mageMinElements} 种元素`;
  return u.reqHint ?? "";
}

/** 徽章只标出进阶层级，未形成递进链的卡使用原始展示档。 */
export function chainDisplayLayer(u: Talent, all: readonly Talent[]): 2 | 3 | null {
  return (u.layer === 2 || u.layer === 3) && talentChain(u, all) ? u.layer : null;
}

export function displayTalentTier(u: Talent, all: readonly Talent[]): number {
  const layer = chainDisplayLayer(u, all);
  return layer ? layer - 1 : u.t;
}

/**
 * 稀有度权重曲线。`min` 是**波次**阈值（S2 起）。
 *
 * v40 按 `player.lvl` 分档，S2 把天赋发放从升级改为「每 4 波节点精英」，
 * 若继续按等级分档，就会形成「等级越高天赋越好」的第二条隐性耦合
 * （而等级已不发放天赋）。改按波次后，天赋品质只与推进深度相关。
 *
 * 档位边界取 1 / 8 / 16 / 24，与「节点精英出现在 4/8/12/16/20/24/28/30 波」
 * 搭配后：前两次天赋（4、8 波）以普通为主，中期开始出史诗，20 波后传奇才常见。
 */
export const RAMP = [
  { min: 1, w: [70, 25, 5, 0] },
  { min: 8, w: [45, 35, 15, 5] },
  { min: 16, w: [25, 35, 25, 15] },
  { min: 24, w: [10, 30, 35, 25] },
];

export const CAT_COLOR: Record<string, string> = {
  控制:'#b05cff',输出:'#e8e8f0',破甲:'#a98cff',续航:'#57e6ff',
  猎杀: "#ffd24a", 蜂群: "#ff9a3d", 离子: "#57e6ff", 区域: "#ff9a3d", 防守: "#8b8f9a",
  攻击: "#ff6b9d",
  增幅: "#4dff88",
  技能: "#57e6ff",
  防御: "#ffd24a",
  // S2 射手六个槽位轴。写死映射是必要的：UI 直接读 CAT_COLOR[cat] /
  // CAT_ICO[cat]，缺键会让卡面显示 "undefined"（已踩过）。
  核心: "#ff6b9d",
  标记: "#c07bff",
  距离: "#57e6ff",
  生存: "#4dff88",
  脱离: "#ff9a3d",
  机动: "#ffd24a",
  // S3 法师七个槽位轴。与射手同名的「脱离」共用一个配色（语义相同：
  // 都是「门控破功时的保险」）。
  元素: "#ff9a3d",
  路线A: "#c07bff",
  路线B: "#ffd24a",
  节律: "#57e6ff",
  范围: "#4dff88",
  循环: "#ff6b9d",
};
export const CAT_ICO: Record<string, string> = {
  控制:'✦',输出:'⚔',破甲:'⬇',续航:'💠',
  猎杀: "◎", 蜂群: "➤", 离子: "⚡", 区域: "◉", 防守: "◇",
  攻击: "⚔",
  增幅: "📈",
  技能: "✨",
  防御: "🛡",
  核心: "◎",
  标记: "◈",
  距离: "⟷",
  生存: "◇",
  脱离: "⇄",
  机动: "➤",
  元素: "✹",
  路线A: "☯",
  路线B: "☄",
  节律: "⏩",
  范围: "◉",
  循环: "↻",
};
