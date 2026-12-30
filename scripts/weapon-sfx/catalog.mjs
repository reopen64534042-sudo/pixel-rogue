// Single source of truth for ALL 7 Pixel Rogue weapons and their audio cues.
// Shared by build-weapon-sfx.mjs, batch-generator.mjs, studio-core.mjs, studio-ui.mjs, and sfx-mcp.mjs.

export const WEAPONS = [
  { id: "missile", name: "导弹", prof: "射手", icon: "🚀", color: "#ff9a3d", hasDomainClips: false },
  { id: "laser", name: "激光", prof: "射手", icon: "🔆", color: "#57e6ff", hasDomainClips: false },
  { id: "charged", name: "强化弹", prof: "射手", icon: "🏹", color: "#ffd24a", hasDomainClips: false },
  { id: "katana", name: "太刀", prof: "战士", icon: "⚔️", color: "#9fe1ff", hasDomainClips: false },
  { id: "greatsword", name: "大剑", prof: "战士", icon: "🗡️", color: "#ffd24a", hasDomainClips: false },
  { id: "arcane", name: "元素使", prof: "法师", icon: "🔮", color: "#c07bff", hasDomainClips: false },
  { id: "domain", name: "坍缩领域", prof: "法师", icon: "✦", color: "#bda0ff", hasDomainClips: true },
];

export const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

// [lengthSec, takeCount, loop] + metadata & mastering defaults for external/candidate WAV overrides.
export const CUE_CATALOG = {
  // 强化弹 (Charged)
  shot: { length: 0.15, count: 3, loop: false, layered: true, group: "charged", label: "基础射击", targetRmsDb: -18, hpHz: 60, maxPeak: 0.62 },
  charged: { length: 0.21, count: 3, loop: false, layered: true, group: "charged", label: "强化弹射击", targetRmsDb: -16.5, hpHz: 50, maxPeak: 0.68 },
  contact: { length: 0.12, count: 2, loop: false, layered: false, group: "charged", label: "普弹命中", targetRmsDb: -19, hpHz: 90, maxPeak: 0.56 },
  pierce: { length: 0.17, count: 2, loop: false, layered: true, group: "charged", label: "穿透命中", targetRmsDb: -17.5, hpHz: 75, maxPeak: 0.62 },

  // 激光 (Laser)
  beam: { length: 1.6, count: 1, loop: true, layered: false, group: "laser", label: "激光持续束（循环）", targetRmsDb: -19, hpHz: 44, maxPeak: 0.56 },
  focused: { length: 1.6, count: 1, loop: true, layered: false, group: "laser", label: "激光聚焦束（循环）", targetRmsDb: -18, hpHz: 44, maxPeak: 0.58 },
  laserStart: { length: 0.22, count: 3, loop: false, layered: false, group: "laser", label: "激光开机", targetRmsDb: -17, hpHz: 44, maxPeak: 0.64 },
  laserStop: { length: 0.21, count: 2, loop: false, layered: false, group: "laser", label: "激光停机", targetRmsDb: -18, hpHz: 44, maxPeak: 0.6 },
  focus: { length: 0.26, count: 2, loop: false, layered: false, group: "laser", label: "锁定聚焦提示", targetRmsDb: -18.5, hpHz: 80, maxPeak: 0.58 },
  laserCollapse: { length: 0.3, count: 2, loop: false, layered: false, group: "laser", label: "激光坍缩脉冲", targetRmsDb: -16.5, hpHz: 44, maxPeak: 0.68 },
  laserMeltdown: { length: 0.44, count: 2, loop: false, layered: false, group: "laser", label: "激光熔毁爆发", targetRmsDb: -15.5, hpHz: 40, maxPeak: 0.72 },
  laserScatter: { length: 0.28, count: 2, loop: false, layered: false, group: "laser", label: "紧急散射", targetRmsDb: -16.5, hpHz: 44, maxPeak: 0.68 },
  laserEcho: { length: 0.26, count: 2, loop: false, layered: false, group: "laser", label: "折光回响", targetRmsDb: -18, hpHz: 90, maxPeak: 0.6 },

  // 导弹 (Missile)
  launch: { length: 0.19, count: 3, loop: false, layered: true, group: "missile", label: "导弹发射", targetRmsDb: -17.5, hpHz: 55, maxPeak: 0.62 },
  ignite: { length: 0.4, count: 2, loop: false, layered: false, group: "missile", label: "助推点火", targetRmsDb: -19.5, hpHz: 70, maxPeak: 0.56 },
  blast: { length: 0.36, count: 3, loop: false, layered: true, group: "missile", label: "主导弹重爆命中", targetRmsDb: -16.0, hpHz: 42, lpHz: 8200, maxPeak: 0.72, maxSec: 0.48 },
  blastMicro: { length: 0.19, count: 3, loop: false, layered: true, group: "missile", label: "蜂群微弹命中", targetRmsDb: -19.8, hpHz: 135, lpHz: 7600, maxPeak: 0.56, maxSec: 0.25 },
  blastIon: { length: 0.24, count: 3, loop: false, layered: true, group: "missile", label: "电弧 / 共振命中附加层", targetRmsDb: -18.2, hpHz: 230, lpHz: 9200, maxPeak: 0.62, maxSec: 0.32 },

  // 元素使 (Arcane)
  fireWind: { length: 0.55, count: 1, loop: false, layered: false, group: "arcane", label: "火系施法前摇", targetRmsDb: -20, hpHz: 80, maxPeak: 0.54 },
  frostWind: { length: 0.55, count: 1, loop: false, layered: false, group: "arcane", label: "冰系施法前摇", targetRmsDb: -20, hpHz: 100, maxPeak: 0.54 },
  lightningWind: { length: 0.55, count: 1, loop: false, layered: false, group: "arcane", label: "雷系施法前摇", targetRmsDb: -20, hpHz: 120, maxPeak: 0.54 },
  fire: { length: 0.56, count: 3, loop: false, layered: true, group: "arcane", label: "火系爆发命中", targetRmsDb: -16.5, hpHz: 45, maxPeak: 0.7 },
  frost: { length: 0.34, count: 3, loop: false, layered: true, group: "arcane", label: "冰系碎裂命中", targetRmsDb: -17, hpHz: 80, maxPeak: 0.66 },
  lightning: { length: 0.26, count: 3, loop: false, layered: true, group: "arcane", label: "雷击轰鸣命中", targetRmsDb: -16.5, hpHz: 70, maxPeak: 0.7 },

  // 坍缩领域 (Domain)
  field: { length: 0.32, count: 2, loop: false, layered: false, group: "domain", label: "领域连接", targetRmsDb: -18, hpHz: 60, maxPeak: 0.6 },
  slash: { length: 0.18, count: 2, loop: false, layered: false, group: "domain", label: "领域连斩", targetRmsDb: -18.5, hpHz: 110, maxPeak: 0.6 },
  converge: { length: 0.38, count: 1, loop: false, layered: false, group: "domain", label: "领域收拢", targetRmsDb: -17, hpHz: 50, maxPeak: 0.65 },
  collapse: { length: 0.48, count: 2, loop: false, layered: false, group: "domain", label: "黑洞坍缩爆发", targetRmsDb: -15.5, hpHz: 38, maxPeak: 0.74 },
  gravity: { length: 1.58, count: 1, loop: true, layered: false, group: "domain", label: "黑洞引力场（循环）", targetRmsDb: -19.5, hpHz: 38, maxPeak: 0.55 },
  release: { length: 0.32, count: 2, loop: false, layered: false, group: "domain", label: "黑洞释放", targetRmsDb: -17.5, hpHz: 55, maxPeak: 0.64 },

  // 大剑 (Greatsword)
  swing: { length: 0.16, count: 2, loop: false, layered: false, group: "greatsword", label: "大剑轻挥", targetRmsDb: -18.5, hpHz: 70, maxPeak: 0.6 },
  heavySwing: { length: 0.23, count: 2, loop: false, layered: false, group: "greatsword", label: "大剑重挥", targetRmsDb: -17.5, hpHz: 55, maxPeak: 0.64 },
  strike: { length: 0.3, count: 3, loop: false, layered: false, group: "greatsword", label: "大剑命中", targetRmsDb: -16.5, hpHz: 50, maxPeak: 0.68 },
  heavyStrike: { length: 0.37, count: 3, loop: false, layered: true, group: "greatsword", label: "大剑重击命中", targetRmsDb: -15.5, hpHz: 40, maxPeak: 0.74 },

  // 太刀 (Katana)
  katanaSwing: { length: 0.15, count: 3, loop: false, layered: true, group: "katana", label: "太刀挥砍", targetRmsDb: -19, hpHz: 110, maxPeak: 0.58 },
  katanaHit: { length: 0.22, count: 3, loop: false, layered: true, group: "katana", label: "太刀斩击命中", targetRmsDb: -16.5, hpHz: 85, maxPeak: 0.68 },
  katanaIai: { length: 0.34, count: 3, loop: false, layered: true, group: "katana", label: "居合拔刀 / 一闪", targetRmsDb: -15.5, hpHz: 65, maxPeak: 0.74 },
  katanaGale: { length: 0.28, count: 2, loop: false, layered: true, group: "katana", label: "引风斩 / 回旋斩", targetRmsDb: -16.5, hpHz: 90, maxPeak: 0.68 },
  katanaShadow: { length: 0.3, count: 2, loop: false, layered: true, group: "katana", label: "残影斩 / 影织", targetRmsDb: -16.5, hpHz: 75, maxPeak: 0.7 },
};

export const CUE_NAMES = Object.keys(CUE_CATALOG);

export function cuesForWeapon(weaponId) {
  return CUE_NAMES.filter((name) => CUE_CATALOG[name].group === weaponId);
}

// Per-weapon interactive combat scenarios for the Studio webpage.
// Every scenario automatically substitutes whichever candidate the user has selected for each cue!
export const WEAPON_SCENARIOS = {
  missile: [
    {
      id: "missile-single",
      label: "单发重爆",
      steps: [
        { cue: "launch", delay: 0, level: 0.95 },
        { cue: "ignite", delay: 0.08, level: 0.72 },
        { cue: "blast", delay: 0.28, level: 1.05, rate: 0.96 },
      ],
    },
    {
      id: "missile-ion",
      label: "电弧主弹",
      steps: [
        { cue: "launch", delay: 0, level: 0.95 },
        { cue: "blast", delay: 0.24, level: 1.05, rate: 0.96 },
        { cue: "blastIon", delay: 0.245, level: 0.92 },
      ],
    },
    {
      id: "missile-swarm",
      label: "蜂群齐射 + 主弹压轴",
      steps: [
        { cue: "blastMicro", delay: 0.0, level: 0.78, rate: 0.96 },
        { cue: "blastMicro", delay: 0.058, level: 0.78, rate: 1.0 },
        { cue: "blastMicro", delay: 0.116, level: 0.78, rate: 1.04 },
        { cue: "blastMicro", delay: 0.174, level: 0.78, rate: 0.98 },
        { cue: "blastMicro", delay: 0.232, level: 0.78, rate: 1.02 },
        { cue: "blastMicro", delay: 0.29, level: 0.78, rate: 0.97 },
        { cue: "blast", delay: 0.36, level: 1.08, rate: 0.95 },
      ],
    },
    {
      id: "missile-frenzy",
      label: "高压狂暴（12蜂群+电弧+3主弹）",
      steps: [
        ...Array.from({ length: 12 }, (_, i) => ({
          cue: "blastMicro",
          delay: Number((i * 0.052).toFixed(3)),
          level: 0.72,
          rate: Number((0.94 + (i % 4) * 0.04).toFixed(2)),
        })),
        { cue: "blastIon", delay: 0.057, level: 0.58, rate: 1.12 },
        { cue: "blast", delay: 0.16, level: 1.06, rate: 0.97 },
        { cue: "blastIon", delay: 0.213, level: 0.58, rate: 1.12 },
        { cue: "blast", delay: 0.42, level: 1.08, rate: 0.93 },
        { cue: "blastIon", delay: 0.425, level: 0.92 },
        { cue: "blast", delay: 0.68, level: 1.1, rate: 0.95 },
      ],
    },
    {
      id: "missile-endurance",
      label: "持续高频耐久测试（3轮双联+蜂群）",
      steps: [
        // Wave 1 (twin main)
        { cue: "launch", delay: 0.0, level: 0.9 },
        { cue: "blast", delay: 0.22, level: 1.0, rate: 0.98 },
        { cue: "blast", delay: 0.31, level: 0.95, rate: 1.02 },
        // Wave 2 (twin main + 4 micro)
        { cue: "blastMicro", delay: 0.62, level: 0.78, rate: 0.97 },
        { cue: "blastMicro", delay: 0.675, level: 0.78, rate: 1.02 },
        { cue: "blastMicro", delay: 0.73, level: 0.78, rate: 0.99 },
        { cue: "blastMicro", delay: 0.785, level: 0.78, rate: 1.04 },
        { cue: "blast", delay: 0.84, level: 1.02, rate: 0.96 },
        { cue: "blast", delay: 0.93, level: 0.96, rate: 1.01 },
        // Wave 3 (full swarm 6 micro + twin pressure main)
        { cue: "blastMicro", delay: 1.25, level: 0.76, rate: 0.96 },
        { cue: "blastMicro", delay: 1.30, level: 0.76, rate: 1.01 },
        { cue: "blastMicro", delay: 1.35, level: 0.76, rate: 1.05 },
        { cue: "blastMicro", delay: 1.40, level: 0.76, rate: 0.98 },
        { cue: "blastMicro", delay: 1.45, level: 0.76, rate: 1.03 },
        { cue: "blastMicro", delay: 1.50, level: 0.76, rate: 0.97 },
        { cue: "blast", delay: 1.58, level: 1.06, rate: 0.94 },
        { cue: "blast", delay: 1.67, level: 1.0, rate: 0.99 },
      ],
    },
  ],
  laser: [
    {
      id: "laser-cycle",
      label: "开机→聚焦→坍缩",
      steps: [
        { cue: "laserStart", delay: 0, level: 1 },
        { cue: "focus", delay: 0.24, level: 0.9 },
        { cue: "laserCollapse", delay: 0.58, level: 1.02 },
      ],
    },
    {
      id: "laser-meltdown",
      label: "过载熔毁爆发",
      steps: [
        { cue: "laserStart", delay: 0, level: 1.04 },
        { cue: "laserMeltdown", delay: 0.34, level: 1.05 },
        { cue: "laserEcho", delay: 0.52, level: 0.88 },
      ],
    },
    {
      id: "laser-scatter",
      label: "紧急散射 + 停机",
      steps: [
        { cue: "laserScatter", delay: 0, level: 1 },
        { cue: "laserStop", delay: 0.28, level: 0.9 },
      ],
    },
  ],
  charged: [
    {
      id: "charged-volley",
      label: "三连普射→强化弹穿透",
      steps: [
        { cue: "shot", delay: 0, level: 1 },
        { cue: "contact", delay: 0.08, level: 0.85 },
        { cue: "shot", delay: 0.22, level: 1 },
        { cue: "contact", delay: 0.3, level: 0.85 },
        { cue: "charged", delay: 0.46, level: 1.05 },
        { cue: "pierce", delay: 0.54, level: 1 },
        { cue: "pierce", delay: 0.63, level: 0.92 },
      ],
    },
  ],
  katana: [
    {
      id: "katana-combo",
      label: "快节奏三连斩命中",
      steps: [
        { cue: "katanaHit", delay: 0, level: 1 },
        { cue: "katanaHit", delay: 0.16, level: 1.02, rate: 1.04 },
        { cue: "katanaHit", delay: 0.31, level: 1.05, rate: 0.97 },
      ],
    },
    {
      id: "katana-iai",
      label: "拔刀居合→追闪→引风斩",
      steps: [
        { cue: "katanaIai", delay: 0, level: 1.06 },
        { cue: "katanaIai", delay: 0.24, level: 0.98, rate: 1.08 },
        { cue: "katanaGale", delay: 0.46, level: 1.0 },
      ],
    },
    {
      id: "katana-shadow",
      label: "居合派影→残影回斩",
      steps: [
        { cue: "katanaIai", delay: 0, level: 1.05 },
        { cue: "katanaShadow", delay: 0.28, level: 1.0 },
        { cue: "katanaHit", delay: 0.42, level: 0.95 },
      ],
    },
  ],
  greatsword: [
    {
      id: "gs-combo",
      label: "两轻一重命中连斩",
      steps: [
        { cue: "strike", delay: 0, level: 1 },
        { cue: "strike", delay: 0.38, level: 1.02 },
        { cue: "heavyStrike", delay: 0.82, level: 1.08 },
      ],
    },
    {
      id: "gs-miss-hit",
      label: "空挥对比重击命中",
      steps: [
        { cue: "swing", delay: 0, level: 0.95 },
        { cue: "heavySwing", delay: 0.3, level: 1 },
        { cue: "heavyStrike", delay: 0.68, level: 1.06 },
      ],
    },
  ],
  arcane: [
    {
      id: "arcane-quench",
      label: "火→冰急淬爆发",
      steps: [
        { cue: "fireWind", delay: 0, level: 0.85 },
        { cue: "fire", delay: 0.42, level: 1.05 },
        { cue: "frost", delay: 0.86, level: 1.05 },
      ],
    },
    {
      id: "arcane-storm",
      label: "雷→火超载连爆",
      steps: [
        { cue: "lightningWind", delay: 0, level: 0.85 },
        { cue: "lightning", delay: 0.38, level: 1.05 },
        { cue: "fire", delay: 0.66, level: 1.0 },
      ],
    },
  ],
  domain: [
    {
      id: "domain-collapse",
      label: "连接→收拢→黑洞坍缩→连斩→释放",
      steps: [
        { cue: "field", delay: 0, level: 0.95 },
        { cue: "converge", delay: 0.28, level: 1 },
        { cue: "collapse", delay: 0.62, level: 1.08 },
        { cue: "slash", delay: 0.92, level: 0.9 },
        { cue: "slash", delay: 1.08, level: 0.92, rate: 1.06 },
        { cue: "release", delay: 1.32, level: 1 },
      ],
    },
  ],
};
