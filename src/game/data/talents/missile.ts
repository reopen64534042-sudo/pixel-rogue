import type { Talent } from "../../core/types";
import { MISSILE_DAMAGE as MD } from "../combatBalance";
import { MISSILE as M, type MissileTalentName } from "../missile";

const percent = (ratio: number) => Math.round(ratio * 100) + "%";

type MissileCard = Omit<Talent, "t" | "max" | "f"> & { n: MissileTalentName };
const cards: MissileCard[] = [
  { n: "猎杀信标", ico: "🎯", cat: "猎杀", slot: "导弹猎杀", layer: 1,
    d: `每轮首次有效直击给存活的敌人标上 ${M.beaconLife} 秒信标。撞上无敌目标或仅波及敌人不占用这次机会。后续主弹优先追踪射程内的信标目标，对它的伤害 +${percent(MD.beacon - 1)}`,
    pv: () => `每轮首次有效直击标记 ${M.beaconLife} 秒。主弹优先追踪，对标记目标增伤 ${percent(MD.beacon - 1)}` },
  { n: "弱点破译", ico: "🔍", cat: "猎杀", slot: "导弹猎杀", layer: 2, requires: "猎杀信标",
    d: `从标上信标算起，直击同一目标 ${M.decodeThreshold} 轮，追加主弹基准伤害 ${percent(MD.decode)} 的真实伤害。触发后保留 ${M.decodeThreshold - M.decodeCost} 次进度。若破译被转场无敌挡下，保留此前进度`,
    pv: () => `标记同一目标 ${M.decodeThreshold} 轮，追加主弹基准 ${percent(MD.decode)} 的真伤，保留 ${M.decodeThreshold - M.decodeCost} 次进度` },
  { n: "终结指令", ico: "🔗", cat: "猎杀", slot: "导弹猎杀", layer: 3, requires: "弱点破译",
    d: `主弹或破译击杀信标目标，转移信标并发射追击弹，伤害为主弹基准的 ${percent(MD.pursuit)}。最多保留 1 次破译。冷却 ${M.pursuitCooldown} 秒，追击弹不连锁`,
    pv: () => `主弹或破译击杀信标目标后，转移信标并补射 ${percent(MD.pursuit)} 伤害的追击弹。冷却 ${M.pursuitCooldown} 秒` },
  { n: "蜂巢弹舱", ico: "🚀", cat: "蜂群", slot: "导弹蜂群", layer: 1,
    d: `每 ${M.cycle} 轮加射 ${M.microCount} 枚小弹，每枚伤害为主弹基准的 ${percent(MD.swarm)}。基础爆炸半径 ${M.microRadius}px，小弹不提供武器经验`,
    pv: () => `每 ${M.cycle} 轮加射 ${M.microCount} 枚小弹，每枚伤害为主弹基准的 ${percent(MD.swarm)}` },
  { n: "分导协同", ico: "🛰️", cat: "蜂群", slot: "导弹蜂群", layer: 2, requires: "蜂巢弹舱",
    d: "小弹优先分头追踪主弹爆炸范围外的敌人。目标不足时仍可集火",
    pv: () => "小弹优先分头追击爆炸范围外的敌人，目标少时可集火" },
  { n: "蜂群回收", ico: "♻️", cat: "蜂群", slot: "导弹蜂群", layer: 3, requires: "分导协同",
    d: `每枚小弹击杀敌人可回收 1 枚弹药，最多存 ${M.ammoCap} 枚。下次蜂群额外发射回收弹，伤害为主弹基准的 ${percent(MD.recovered)}。回收弹不能再回收`,
    pv: () => `小弹击杀回收弹药，最多 ${M.ammoCap} 枚。下次蜂群补射，每枚伤害为主弹基准的 ${percent(MD.recovered)}` },
  { n: "离子战斗部", ico: "⚡", cat: "离子", slot: "导弹离子", layer: 1,
    d: `每 ${M.cycle} 轮主弹改为雷电爆炸。首次伤敌时，电弧再击中爆炸范围外最多 ${M.arcRoots} 个敌人，伤害为主弹基准的 ${percent(MD.arc)}`,
    pv: () => `每 ${M.cycle} 轮雷电爆炸，伤敌后电弧再击中最多 ${M.arcRoots} 个敌人，伤害为主弹基准的 ${percent(MD.arc)}` },
  { n: "电弧接力", ico: "🌩️", cat: "离子", slot: "导弹离子", layer: 2, requires: "离子战斗部",
    d: `每条电弧再跳向 1 个新目标，保留 ${percent(MD.relay)} 伤害。每轮电弧最多击中 ${M.arcRoots * 2} 个不同敌人`,
    pv: () => `电弧各多跳 1 次，保留 ${percent(MD.relay)} 伤害。每轮最多击中 ${M.arcRoots * 2} 个敌人` },
  { n: "过载共振", ico: "💠", cat: "离子", slot: "导弹离子", layer: 3, requires: "电弧接力",
    d: `雷电主弹直击或电弧给敌人加 1 层电荷，每轮限 1 层，刷新至 ${M.chargeLife} 秒。满 ${M.chargeThreshold} 层消耗 ${M.chargeCost} 层，向周围放电，伤害为主弹基准的 ${percent(MD.resonance)}`,
    pv: () => `雷电直击或电弧叠加电荷。满 ${M.chargeThreshold} 层消耗 ${M.chargeCost} 层，向周围造成主弹基准 ${percent(MD.resonance)} 的伤害` },
  { n: "惯性装填", ico: "💨", cat: "机动", slot: "机动", layer: 1,
    d: `装填时冲刺，剩余时间缩短 ${percent(1 - M.dashReload)}。每轮限一次`,
    pv: () => `装填时冲刺，剩余装填时间缩短 ${percent(1 - M.dashReload)}。每轮限一次` },
  { n: "近炸保险", ico: "🔆", cat: "脱离", slot: "脱离", layer: 1,
    d: `敌人靠近到 ${M.escapeRange}px 时，朝最近的敌人释放 120° 冲击，最多推开 ${M.escapeKnock}px，不造成伤害。冷却 ${M.escapeCooldown} 秒`,
    pv: () => `敌人靠近至 ${M.escapeRange}px 时，扇形推开最多 ${M.escapeKnock}px。无伤害，冷却 ${M.escapeCooldown} 秒` },
  { n: "弹幕掩护", ico: "🛡️", cat: "防守", slot: "弹幕", layer: 1,
    d: `主弹爆炸每轮最多清除 ${M.clearedBullets} 枚敌方子弹。已反弹的子弹和地面危险区不受影响`,
    pv: () => `主弹爆炸每轮最多清除 ${M.clearedBullets} 枚敌方子弹。不清除地面危险区` },
  { n: "余烬滞留", ico: "🔥", cat: "区域", slot: "区域", layer: 1,
    d: `主弹落点留下 ${M.groundLife} 秒余烬，每秒造成主弹基准 ${percent(MD.burn)} 的火焰伤害。雷电主弹也能留下余烬，重叠时只取最高伤害`,
    pv: () => `主弹留下 ${M.groundLife} 秒余烬，每秒造成主弹基准 ${percent(MD.burn)} 的火焰伤害。重叠取最高` },
  { n: "应急装甲", ico: "🔰", cat: "生存", slot: "生存", layer: 1,
    d: `每轮装填的前 ${percent(M.armorWindow)} 时间内，受到的直接伤害降低 ${percent(1 - MD.armor)}。装填结束时失效，持续伤害不减免`,
    pv: () => `装填刚开始的 ${percent(M.armorWindow)} 时间内，受到的直接伤害减少 ${percent(1 - MD.armor)}。持续伤害不减免` },
];
export const MISSILE_TALENTS: Talent[] = cards.map(card => ({ ...card, prof: "shooter", shooterWeapon: "missile", t: 0, max: 1, f: () => {} }));
