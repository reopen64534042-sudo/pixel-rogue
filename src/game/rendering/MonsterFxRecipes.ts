/** Shared production/preview pixel VFX. Pure geometry: no Core, DOM, textures, RNG or damage. */
export interface MonsterFxPainter {
  fillStyle: string; strokeStyle: string; globalAlpha: number;
  fillRect(x: number, y: number, w: number, h: number): void;
  beam(x: number, y: number, x2: number, y2: number, width: number, color: string, alpha: number): void;
  polygon(points: readonly number[], color: string, alpha: number): void;
  beginPath(): void; moveTo(x: number, y: number): void; lineTo(x: number, y: number): void;
  arc(x: number, y: number, r: number, start: number, end: number): void; stroke(): void;
}
export type MonsterFxKind = "impact" | "muzzle" | "fire" | "frost" | "stone" | "lightning" | "web" | "slime" |
  "pulse" | "rift" | "dash" | "emerge" | "burrow" | "summon" | "guard" | "fire-ground" | "frost-ground" |
  "breath" | "spikes" | "marks" | "beam" | "gaze" | "lob-flight" | "lob-impact" | "lava" |
  "silk" | "web-anchor" | "aura" | "crystal" | "projectile";
export interface MonsterFxGeometry {
  x: number; y: number; radius: number; angle?: number; length?: number; width?: number;
  innerRadius?: number; seed?: number; time?: number; arc?: number; endX?: number; endY?: number; tint?: string;
  laneCue?: "gaze" | "tether" | "channel";
}
type Colors = Readonly<Record<string, string>>;
const TAU = Math.PI * 2;
const sat = (n: number) => Math.max(0, Math.min(1, n));
const phase = (n: number) => n - Math.floor(n);
const noise = (n: number) => phase(Math.sin(n * 127.1 + 31.7) * 4375.13);

function ring(c: MonsterFxPainter, x: number, y: number, r: number, color: string, alpha: number, segments = 28, rotation = 0): void {
  c.globalAlpha = sat(alpha); c.strokeStyle = color; c.beginPath();
  for (let i = 0; i <= segments; i++) {
    const a = rotation + i / segments * TAU;
    const px = Math.round(x + Math.cos(a) * Math.max(1, r)), py = Math.round(y + Math.sin(a) * Math.max(1, r));
    if (i) c.lineTo(px, py); else c.moveTo(px, py);
  }
  c.stroke(); c.globalAlpha = 1;
}
function fleck(c: MonsterFxPainter, x: number, y: number, color: string, alpha: number, size = 2): void {
  c.fillStyle = color; c.globalAlpha = sat(alpha); c.fillRect(Math.round(x), Math.round(y), size, size); c.globalAlpha = 1;
}
function shard(c: MonsterFxPainter, x: number, y: number, length: number, width: number, angle: number, color: string, light: string, alpha: number): void {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  c.polygon([x - dy * width, y + dx * width, x + dx * length, y + dy * length, x + dy * width, y - dx * width, x - dx * 2, y - dy * 2], color, alpha);
  c.beam(x, y, x + dx * length * 0.85, y + dy * length * 0.85, 1, light, alpha * 0.85);
}
function arcBolt(c: MonsterFxPainter, x: number, y: number, x2: number, y2: number, seed: number, width: number, C: Colors, alpha: number): void {
  const dx = x2 - x, dy = y2 - y, d = Math.hypot(dx, dy) || 1;
  let px = x, py = y;
  for (let i = 1; i <= 8; i++) {
    const k = i / 8, bend = i === 8 ? 0 : (noise(i + seed * 17) - 0.5) * width;
    const nx = Math.round(x + dx * k - dy / d * bend), ny = Math.round(y + dy * k + dx / d * bend);
    c.beam(px, py, nx, ny, 3, C.psiViolet, alpha * 0.35);
    c.beam(px, py, nx, ny, 1, C.iceCyan, alpha);
    if (i % 3 === 0) c.beam(nx, ny, nx + dy / d * 5, ny - dx / d * 5, 1, C.bone, alpha * 0.8);
    px = nx; py = ny;
  }
}

export function monsterWarningCircle(c: MonsterFxPainter, x: number, y: number, r: number, progress: number, C: Colors,
  inner = 0, style?: "frost" | "web" | "lob"): void {
  const k = sat(progress), web = style === "web";
  const color = web ? C.steelLight : style === "frost" ? C.iceCyan : C.fireOrange;
  ring(c, x, y, r, web ? C.gold : C.danger, web || style === "lob" ? 0.85 : 0.64, 36);
  if (inner > 0) ring(c, x, y, inner, C.iceDeep, 0.8);
  // 收缩圈与最后一格刻度在 k=1 才收束/点亮，避免预警视觉早于伤害结算结束。
  if (k < 1 || inner > 0) ring(c, x, y, Math.max(inner + 1, r - (r - inner) * k), color, 0.38, 28);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU, dx = Math.cos(a), dy = Math.sin(a);
    if (style === "lob" && i % 2 === 0) {
      // 四枚尖角指向爆心，与收缩圈共用时间，不提前标记落地后的余火。
      const px = x + dx * (r - 3), py = y + dy * (r - 3);
      shard(c, px, py, 4 + k * 3, 3, a + Math.PI, C.fireOrange, C.fireYellow, 0.72 + k * 0.25);
    } else if (!web) {
      c.beam(x + dx * (r - 3), y + dy * (r - 3), x + dx * (r + 3), y + dy * (r + 3), 1, color, 0.7);
    }
    if (i < Math.floor(k * 8)) fleck(c, x + dx * (r + 5), y + dy * (r + 5), color, 0.8, 1);
  }
}

/** 眼魔的三处瞳光同步收束。水母的两股折线对准引导时的三个接点。 */
function drawBeamCue(c: MonsterFxPainter, g: MonsterFxGeometry, length: number, dx: number, dy: number, k: number, C: Colors): void {
  const alpha = 0.65 + 0.35 * k;
  for (let i = 1; i <= 3; i++) {
    const x = g.x + dx * length * i / 4, y = g.y + dy * length * i / 4;
    if (g.laneCue === "gaze") {
      const h = Math.min((g.width ?? 20) / 2 - 1, 6 - 3 * k);
      for (const side of [-1, 1]) {
        const px = x - dy * h * side, py = y + dx * h * side;
        c.beam(x - dx * 10, y - dy * 10, px - dx * 3, py - dy * 3, 1, C.psiPurple, alpha);
        c.beam(px - dx * 3, py - dy * 3, px + dx * 3, py + dy * 3, 1, C.psiPurple, alpha);
        c.beam(px + dx * 3, py + dy * 3, x + dx * 10, y + dy * 10, 1, C.psiPurple, alpha);
      }
      c.beam(x - dy * (h - 1), y + dx * (h - 1), x + dy * (h - 1), y - dx * (h - 1), 3, C.psiLime, alpha);
      fleck(c, x, y, C.ink0, 1, 1);
    } else {
      // 蓄力时两股电流分开，真正引导后才交汇。
      const h = Math.min((g.width ?? 20) / 2 - 3, 5 - 2 * k);
      for (const side of [-1, 1]) {
        const px = x - dy * h * side, py = y + dx * h * side;
        const color = side > 0 ? C.iceCyan : C.psiPurple;
        const ax = px - dx * 2 + dy * 2, ay = py - dy * 2 - dx * 2;
        const bx = px + dx * 2 - dy * 2, by = py + dy * 2 + dx * 2;
        c.beam(px - dx * 14, py - dy * 14, ax, ay, 1, color, alpha);
        c.beam(ax, ay, bx, by, 1, C.bone, alpha);
        c.beam(bx, by, px + dx * 14, py + dy * 14, 1, color, alpha);
      }
    }
  }
}

export function monsterWarningLane(c: MonsterFxPainter, g: MonsterFxGeometry, progress: number, C: Colors,
  rounded = true, highContrast = false): void {
  const a = g.angle ?? 0, dx = Math.cos(a), dy = Math.sin(a), length = g.length ?? g.radius, width = g.width ?? 20;
  const x2 = g.x + dx * length, y2 = g.y + dy * length, nx = -dy * width / 2, ny = dx * width / 2;
  if (length < 1) {
    if (highContrast) ring(c, g.x, g.y, width / 2 + 1, C.ink0, 0.95);
    ring(c, g.x, g.y, width / 2, C.danger, highContrast ? 1 : 0.85);
    return;
  }
  c.polygon([g.x + nx, g.y + ny, x2 + nx, y2 + ny, x2 - nx, y2 - ny, g.x - nx, g.y - ny], C.danger, 0.045);

  // 普通与高对比共用圆头线段；深色衬线只画在实际边界外侧。
  const border = (half: number, color: string, alpha: number) => {
    const x = -dy * half, y = dx * half;
    c.beam(g.x + x, g.y + y, x2 + x, y2 + y, 1, color, alpha);
    c.beam(g.x - x, g.y - y, x2 - x, y2 - y, 1, color, alpha);
    if (rounded) {
      c.strokeStyle = color; c.globalAlpha = alpha;
      c.beginPath(); c.arc(g.x, g.y, half, a + Math.PI / 2, a + Math.PI * 1.5); c.stroke();
      c.beginPath(); c.arc(x2, y2, half, a - Math.PI / 2, a + Math.PI / 2); c.stroke(); c.globalAlpha = 1;
    } else c.beam(x2 + x, y2 + y, x2 - x, y2 - y, 1, color, alpha);
  };
  if (highContrast) border(width / 2 + 1, C.ink0, 0.95);
  border(width / 2, C.danger, highContrast ? 1 : 0.65 + 0.2 * sat(progress));
  // 持续引导只保留判定边界，束心交给真正的放电效果。冲锋和突刺仍用方向箭头。
  if (g.laneCue === "channel") return;
  if (g.laneCue) {
    drawBeamCue(c, g, length, dx, dy, sat(progress), C);
    return;
  }
  for (let d = 18; d < length; d += 28) {
    const x = g.x + dx * d, y = g.y + dy * d;
    c.beam(x - dx * 5 - dy * 3, y - dy * 5 + dx * 3, x, y, 1, C.fireOrange, 0.25 + sat(progress) * 0.45);
    c.beam(x - dx * 5 + dy * 3, y - dy * 5 - dx * 3, x, y, 1, C.fireOrange, 0.25 + sat(progress) * 0.45);
  }
}

/** 沿同一条抛物线往回采样，左右投掷、过顶和下坠都让火星落在弹体后面。 */
function drawLob(c: MonsterFxPainter, x: number, y: number, tx: number, ty: number, k: number, C: Colors): void {
  const dx = tx - x, dy = ty - y;
  const height = Math.min(45, Math.hypot(dx, dy) * 0.25);
  const step = Math.min(0.035, 3 / Math.max(1, Math.hypot(dx, dy - Math.PI * height * Math.cos(k * Math.PI))));
  for (let i = 6; i >= 0; i--) {
    const t = k - i * step;
    if (t < 0) continue;
    const px = Math.round(x + dx * t), py = Math.round(y + dy * t - Math.sin(t * Math.PI) * height);
    if (i) {
      const size = Math.max(1, 6 - i), pad = Math.floor(size / 2);
      fleck(c, px - pad, py - pad, i > 2 ? C.fireDeep : C.fireOrange, 1 - i * 0.12, size);
      if (i % 2 === 0) fleck(c, px, py - 3, C.fireYellow, 0.7 - i * 0.08, 1);
    } else {
      // 与投手背囊共用阶梯形橙壳和亮黄内核。
      c.fillStyle = C.ink2;
      c.fillRect(px - 4, py - 2, 9, 5); c.fillRect(px - 2, py - 4, 5, 9);
      fleck(c, px - 3, py - 3, C.fireDeep, 1, 7);
      c.fillStyle = C.fireOrange;
      c.fillRect(px - 3, py - 1, 7, 3); c.fillRect(px - 1, py - 3, 3, 7);
      fleck(c, px - 2, py - 2, C.fireOrange, 1, 5);
      fleck(c, px - 1, py - 2, C.fireYellow, 1, 3);
      fleck(c, px - 1, py - 1, C.bone, 1, 1);
    }
  }
  ring(c, tx, ty, 3 + k * 3, C.fireDeep, 0.25);
}

/** 炮击落地即结算。外缘只闪一次，碎渣抛起落下，不画向外推进的火墙。 */
function lobImpact(c: MonsterFxPainter, x: number, y: number, r: number, k: number, seed: number, C: Colors): void {
  const flash = sat(1 - k * 5);
  if (flash > 0) {
    ring(c, x, y, r, C.fireOrange, flash * 0.68, 36);
    fleck(c, x - 5, y - 5, C.fireOrange, flash, 11);
    fleck(c, x - 3, y - 3, C.fireYellow, flash, 7);
    fleck(c, x - 2, y - 2, C.bone, flash, 4);
  }
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12 + noise(seed + i) * 0.28;
    const dx = Math.cos(a), dy = Math.sin(a);
    if (flash > 0) {
      const base = r * (0.18 + noise(seed + i * 2) * 0.35);
      const length = r * (0.12 + noise(seed - i) * 0.27);
      shard(c, x + dx * base, y + dy * base, length, i % 3 ? 2 : 3, a, C.fireOrange, C.fireYellow, flash);
    }
    const t = sat(k * (1 + noise(seed - i) * 0.8));
    if (t >= 1) continue;
    const d = r * (0.12 + 0.7 * t) * (0.65 + noise(i) * 0.35);
    const px = x + dx * d, py = y + dy * d - 4 * t * (1 - t) * (6 + noise(i) * 11);
    fleck(c, px - 1, py, C.fireDeep, 1 - t, 3);
    fleck(c, px, py - 1, t < 0.35 ? C.fireYellow : C.fireOrange, sat(2 - 2 * t), t < 0.6 ? 2 : 1);
  }
}

/** 余火的边缘跟随真实危险区，熔纹位置固定，火苗随模拟时间起伏。 */
function moltenGround(c: MonsterFxPainter, x: number, y: number, r: number, time: number, seed: number, fade: number, C: Colors): void {
  const glow = 0.35 + fade * 0.65;
  for (let i = 0; i < 8; i++) {
    const a = TAU * i / 8 + noise(seed + i) * 0.4;
    const d = r * (0.4 + noise(i - seed) * 0.34);
    const px = Math.round(x + Math.cos(a) * d);
    // 将最高火尖和火星也留在火圈内，尤其是圆的上缘。
    const top = y - Math.sqrt(Math.max(0, (r - 1) ** 2 - (Math.abs(px - x) + 2) ** 2));
    const py = Math.max(Math.ceil(top + 11), Math.round(y + Math.sin(a) * d));
    const q = phase(time * 1.6 + noise(i + seed));
    const h = Math.round(2 + (3 + noise(i) * 4) * Math.sin(q * Math.PI));
    const mx = Math.round((x + px) / 2 + Math.sin(a) * 4), my = Math.round((y + py) / 2 - Math.cos(a) * 4);
    c.beam(x, y, mx, my, 2, C.fireDeep, 0.55 * glow);
    c.beam(mx, my, px, py, 1, C.fireOrange, 0.65 * glow);
    const tip = Math.round(Math.sin(q * TAU) * 2), mid = Math.ceil(h * 0.55);
    c.globalAlpha = glow;
    c.fillStyle = C.fireDeep; c.fillRect(px - 3, py - mid + 1, 7, mid + 1);
    c.fillRect(px - 2, py - h + 2, 5, h);
    c.fillStyle = C.fireOrange; c.fillRect(px - 2, py - mid, 5, mid + 1);
    c.fillRect(px + Math.sign(tip) - 1, py - h + 1, 3, h - 1);
    c.fillRect(px + tip, py - h - 1, 1, 3);
    c.fillStyle = C.fireYellow; c.fillRect(px - 1, py - mid + 2, 3, mid - 1);
    c.fillRect(px, py - mid, 1, mid);
    fleck(c, px + Math.sin(a) * 2, py - 4 - q * 7, C.gold, (1 - q) * glow, 1);
  }
  ring(c, x, y, r, C.fireOrange, 0.74, 36);
}

// 挂点和网心共用八条固定经线。每段纬线向内垂，避免随全局时间转动而脱节。
const WEB_SPOKES = Array.from({ length: 8 }, (_, i) => {
  const a = TAU * i / 8;
  return { dx: Math.cos(a), dy: Math.sin(a), mx: Math.cos(a + TAU / 16), my: Math.sin(a + TAU / 16) };
});
function spiderWeb(c: MonsterFxPainter, x: number, y: number, r: number, k: number, armed: boolean, C: Colors): void {
  const open = 1 - (1 - k) ** 3;
  if (armed) {
    ring(c, x, y, r, C.steelLight, 0.62);
    for (const layer of [0.25, 0.54, 0.84]) {
      const d = r * layer * (0.2 + 0.8 * open);
      c.strokeStyle = C.steelLight; c.globalAlpha = 0.27 + (1 - k) * 0.36;
      c.beginPath(); c.moveTo(x + Math.round(d), y);
      for (let i = 0; i < WEB_SPOKES.length; i++) {
        const { mx, my } = WEB_SPOKES[i], next = WEB_SPOKES[(i + 1) % 8];
        c.lineTo(x + Math.round(mx * d * 0.78), y + Math.round(my * d * 0.78));
        c.lineTo(x + Math.round(next.dx * d), y + Math.round(next.dy * d));
      }
      c.stroke(); c.globalAlpha = 1;
    }
  }
  for (let i = 0; i < WEB_SPOKES.length; i++) {
    const { dx, dy, mx, my } = WEB_SPOKES[i];
    const d = r - 4;
    const px = x + dx * d, py = y + dy * d;
    if (armed) {
      c.beam(x, y, px, py, 1, C.steelLight, 0.34);
      fleck(c, x + dx * r * open * 0.84, y + dy * r * open * 0.84, C.bone, 1 - k * 0.45, 1);
    } else if (i % 2 === 0) {
      // 预警只挂四段下垂的丝，不提前封网。
      const sag = d * (0.86 - k * 0.14), next = WEB_SPOKES[i + 1];
      const tx = x + mx * sag, ty = y + my * sag;
      c.beam(px, py, tx, ty, 1, C.psiPurple, 0.65 + k * 0.25);
      c.beam(tx, ty, x + next.dx * d, y + next.dy * d, 1, C.psiPurple, 0.65 + k * 0.25);
      c.beam(tx, ty, tx - mx * 4, ty - my * 4, 1, C.steelLight, 0.8);
    }
    fleck(c, px - 1, py - 1, C.psiViolet, 0.65, 2);
    fleck(c, px, py, C.bone, armed ? 0.95 : 0.7, 1);
  }
}

/** 凝视在出手时整条结算。瞳芯和两端的棱光同时收窄，不能画成沿途移动的弹体。 */
function eyeFlash(c: MonsterFxPainter, x: number, y: number, angle: number, length: number, width: number,
  k: number, seed: number, C: Colors): void {
  // 用释放事件的前 28%（约 0.18 秒），结束后不留持续放电的余像。
  const light = sat(1 - k / 0.28);
  if (!light) return;
  const dx = Math.cos(angle), dy = Math.sin(angle), ex = x + dx * length, ey = y + dy * length;
  c.beam(x, y, ex, ey, width * light * 0.64, C.psiViolet, light * 0.32);
  c.beam(x, y, ex, ey, 1 + width * light * 0.18, C.psiLime, light);
  c.beam(x, y, ex, ey, 1, C.bone, light);
  for (const d of [16, length - 9]) {
    const px = x + dx * d, py = y + dy * d, h = width * 0.44 * light;
    c.polygon([px - dx * 8, py - dy * 8, px + dy * h, py - dx * h, px + dx * 8, py + dy * 8,
      px - dy * h, py + dx * h], C.psiPurple, light * 0.86);
    c.beam(px - dy * h * 0.7, py + dx * h * 0.7, px + dy * h * 0.7, py - dx * h * 0.7, 2, C.psiLime, light);
    fleck(c, px - 1, py - 1, C.bone, light, 3);
  }
  for (let i = 1; i <= 10; i++) {
    const d = length * (i + noise(i + seed) - 0.5) / 11;
    const offset = (i % 2 ? 1 : -1) * width * (0.08 + 0.36 * (1 - light));
    const px = x + dx * d - dy * offset, py = y + dy * d + dx * offset;
    shard(c, px, py, 3 + noise(seed - i) * 6, 1, angle, C.psiPurple, C.psiLime, light);
  }
}

/** 缚电水母的两条电弧共用三个接点。每次判定前电弧向束心收拢，只跟随实际通道。 */
function tetherBeam(c: MonsterFxPainter, x: number, y: number, angle: number, length: number, width: number,
  tick: number, time: number, seed: number, C: Colors): void {
  const dx = Math.cos(angle), dy = Math.sin(angle), ex = x + dx * length, ey = y + dy * length;
  const surge = tick * tick, frame = Math.floor(time * 12);
  c.beam(x, y, ex, ey, width * 0.6, C.iceDeep, 0.16 + surge * 0.1);
  c.beam(x, y, ex, ey, 1 + surge * 2, C.iceCyan, 0.26 + surge * 0.55);
  for (const side of [-1, 1]) {
    c.strokeStyle = side > 0 ? C.iceCyan : C.psiPurple;
    c.beginPath(); c.moveTo(x, y);
    for (let i = 1; i <= 24; i++) {
      const d = length * i / 24;
      const span = Math.sin(i * Math.PI / 6);
      const offset = width * span * side * (0.12 + noise(i * side + seed + frame) * 0.3) * (1 - surge * 0.63);
      c.lineTo(Math.round(x + dx * d - dy * offset), Math.round(y + dy * d + dx * offset));
    }
    c.stroke();
  }
  for (let i = 1; i <= 3; i++) {
    const px = x + dx * length * i / 4, py = y + dy * length * i / 4;
    // 在接点冒出短促的折线火花，留出预警边缘。
    const side = i % 2 ? 1 : -1;
    const h = width * side * (0.24 + noise(seed + i + frame) * 0.18);
    const mx = px + dx * 4 - dy * h * 0.4, my = py + dy * 4 + dx * h * 0.4;
    c.beam(px, py, mx, my, 1, C.bone, 0.72);
    c.beam(mx, my, px + dx * 2 - dy * h, py + dy * 2 + dx * h, 1, C.iceCyan, 0.72);
    fleck(c, px - 1, py - 1, C.iceDeep, 1, 3);
    fleck(c, px, py, C.bone, 1, surge > 0.5 ? 2 : 1);
  }
}

/** Art recipes use supplied collision geometry and never create their own damage zones. */
export function drawMonsterEffect(c: MonsterFxPainter, kind: MonsterFxKind, progress: number, g: MonsterFxGeometry, C: Colors): void {
  const k = sat(progress), fade = sat((1 - k) * 2), angle = g.angle ?? 0, seed = g.seed ?? 1;
  const x = Math.round(g.x), y = Math.round(g.y), r = Math.max(2, g.radius), time = g.time ?? k;
  if (kind === "projectile") {
    const dx = Math.cos(angle), dy = Math.sin(angle), color = g.tint ?? C.danger;
    for (let i = 3; i >= 1; i--) c.beam(x - dx * i * 3, y - dy * i * 3, x - dx * (i - 1) * 3,
      y - dy * (i - 1) * 3, Math.max(1, r * 2 - i), color, 0.12 + (3 - i) * 0.08);
    c.polygon([x + dx * 3, y + dy * 3, x - dy * r, y + dx * r, x - dx * 2, y - dy * 2, x + dy * r, y - dx * r], color, 0.9);
    fleck(c, x, y, C.bone, 0.65 + Math.sin(time * 18) * 0.15, 1);
  } else if (kind === "impact" || kind === "muzzle") {
    const color = kind === "muzzle" ? C.psiPurple : C.sand;
    for (let i = 0; i < 7; i++) {
      const a = angle + (i - 3) * 0.32, d = 2 + k * r;
      shard(c, x + Math.cos(a) * d, y + Math.sin(a) * d, (1 - k) * 5 + 1, 1, a, color, C.bone, fade);
    }
  } else if (kind === "lob-flight") {
    drawLob(c, x, y, g.endX ?? x, g.endY ?? y, k, C);
  } else if (kind === "lob-impact") {
    lobImpact(c, x, y, r, k, seed, C);
  } else if (kind === "lava") {
    moltenGround(c, x, y, r, time, seed, fade, C);
  } else if (kind === "fire" || kind === "fire-ground" || kind === "breath") {
    const ground = kind === "fire-ground", breath = kind === "breath";
    const count = breath ? 22 : ground ? 9 : 16;
    for (let i = 0; i < count; i++) {
      const p = ground || breath ? phase(time * 1.9 + noise(i + seed)) : k;
      const a = breath ? angle + (noise(i + seed) - 0.5) * (g.arc ?? 1) * 0.92 : i / count * TAU + noise(i) * 0.2;
      const d = ground ? Math.sqrt(noise(i + seed)) * r * 0.8 : breath ? 10 + p * (r - 15) : r * (0.1 + k * 0.83);
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      const height = ground ? 3 + (1 - p) * 8 : breath ? 4 + p * 9 : 2 + (1 - k) * 12;
      const opacity = ground || breath ? (1 - p) * 0.7 * fade : fade * 0.8;
      c.polygon([px - 3, py + 2, px - 2, py - height / 2, px + 1, py - height, px + 4, py], C.fireDeep, opacity * 0.8);
      shard(c, px, py, height, 2, -Math.PI / 2, C.fireOrange, C.fireYellow, opacity);
    }
    if (!breath) ring(c, x, y, ground ? r : r * (0.1 + k * 0.9), C.fireDeep, ground ? 0.45 : fade * 0.6);
  } else if (kind === "frost" || kind === "frost-ground" || kind === "spikes") {
    const ground = kind === "frost-ground", spikes = kind === "spikes", inner = g.innerRadius ?? 0;
    const radius = ground ? r : inner + (r - inner) * Math.min(1, k * 2.8);
    ring(c, x, y, radius, C.iceDeep, ground ? 0.4 : fade * 0.7);
    if (spikes) {
      for (let i = -2; i <= 2; i++) {
        const height = (i ? 19 : 38) * Math.min(1, k * 6);
        shard(c, x + i * 7, y + Math.abs(i) * 2, height, i ? 3 : 6, -Math.PI / 2 + i * 0.06, C.iceDeep, C.iceCyan, fade);
      }
    } else for (let i = 0; i < 20; i++) {
      const a = i / 20 * TAU, d = ground ? Math.sqrt(noise(i + seed)) * r * 0.9 : radius;
      shard(c, x + Math.cos(a) * d, y + Math.sin(a) * d,
        ground ? 3 + noise(i) * 4 : 3 + (1 - k) * 7, 1.5, ground ? -Math.PI / 2 : a,
        C.iceDeep, C.iceCyan, ground ? 0.4 * fade : fade * 0.85);
    }
    if (inner > 0) ring(c, x, y, inner, C.iceCyan, fade * 0.5);
  } else if (kind === "stone" || kind === "emerge" || kind === "burrow" || kind === "dash") {
    const underground = kind === "burrow", dash = kind === "dash";
    const spread = underground ? r : r * (0.2 + k * 0.8);
    // 践踏在释放瞬间已结算，之后只有碎石散开；破土与撞墙不再画出扩张伤害圈。
    if (underground) ring(c, x, y, spread, C.pBrown, 0.35);
    else if (kind === "stone") ring(c, x, y, r, C.pBrown, sat(1 - k * 4) * 0.65);
    for (let i = 0; i < (underground ? 6 : 12); i++) {
      const a = dash ? angle + Math.PI + (i % 3 - 1) * 0.4 : i / 12 * TAU + noise(i + seed) * 0.25;
      const d = underground ? noise(i) * r : spread * (0.35 + noise(i + seed) * 0.6);
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d - (underground ? 0 : Math.sin(k * Math.PI) * 8);
      if (kind === "stone") c.beam(x + Math.cos(a) * 6, y + Math.sin(a) * 6, px, py + 2, 1, C.ink2, fade * 0.6);
      shard(c, px, py, underground ? 2 : 3 + noise(i) * 4, 2, a - Math.PI / 2, C.pBrown, C.sand, underground ? 0.6 : fade * 0.7);
    }
  } else if (kind === "silk") {
    const t = sat(k * 2);
    for (let i = -1; i <= 1 && t < 1; i++) {
      const a = angle + i * 0.24, dx = Math.cos(a), dy = Math.sin(a);
      const d = r * (1.25 + 0.78 * t) - Math.abs(i) * 4;
      c.beam(x + dx * d * t, y + dy * d * t, x + dx * d, y + dy * d, 1, C.steelLight, 0.9 * (1 - t));
      fleck(c, x + dx * d, y + dy * d, C.bone, 1 - t, i ? 1 : 2);
    }
  } else if (kind === "web" || kind === "web-anchor") {
    spiderWeb(c, x, y, r, k, kind === "web", C);
  } else if (kind === "slime") {
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU, d = r * k * (0.5 + noise(i + seed) * 0.5);
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d - Math.sin(k * Math.PI) * 9;
      fleck(c, px, py, C.slimeDark, fade, 3); fleck(c, px, py, C.slimeLite, fade, 2);
    }
    ring(c, x, y + 2, r * k, C.slimeMid, fade * 0.4, 16);
  } else if (kind === "gaze") {
    eyeFlash(c, x, y, angle, g.length ?? r, g.width ?? 12, k, seed, C);
  } else if (kind === "beam") {
    tetherBeam(c, x, y, angle, g.length ?? r, g.width ?? 12, k, time, seed, C);
  } else if (kind === "lightning" || kind === "marks") {
    const length = g.length ?? r, dx = Math.cos(angle), dy = Math.sin(angle);
    if (kind === "marks") {
      arcBolt(c, x - 8, y - Math.max(65, r * 2.4), x, y, seed + Math.floor(k * 12), 12, C, fade);
      ring(c, x, y, r * Math.min(1, k * 3), C.iceCyan, fade * 0.6);
      for (let i = 0; i < 10; i++) shard(c, x, y, r * (0.2 + k * 0.8), 1, i / 10 * TAU, C.psiViolet, C.fireYellow, fade * 0.6);
    } else {
      const endX = x + dx * length, endY = y + dy * length, width = g.width ?? 12;
      c.beam(x, y, endX, endY, Math.max(2, width * 0.5), C.iceDeep, fade * 0.18);
      for (const side of [-1, 1]) arcBolt(c, x - dy * side * 2, y + dx * side * 2, endX, endY, seed + Math.floor(time * 22) + side, width * 0.6, C, fade * 0.8);
      for (let i = 0; i < 5; i++) {
        const d = phase(time * 1.8 + i / 5) * length;
        fleck(c, x + dx * d, y + dy * d, C.bone, fade * 0.8, 1);
      }
    }
  } else if (kind === "pulse" || kind === "aura") {
    const aura = kind === "aura", radius = aura ? r * phase(time * 0.7 + seed * 0.01) : r * k;
    // 音爆在最外沿仍能命中。玩家本轮已受判定后回到普通鼓点的消退表现。
    ring(c, x, y, radius, g.tint ?? C.gold, g.tint ? 0.9 : aura ? 0.12 : fade * 0.65, 40);
    if (!aura) ring(c, x, y, Math.max(1, radius - 4), C.pGold, fade * 0.35);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      fleck(c, x + Math.cos(a) * radius, y + Math.sin(a) * radius, C.gold, aura ? 0.2 : fade, 1);
    }
  } else if (kind === "rift" || kind === "summon") {
    const summoning = kind === "summon", radius = r * (summoning ? 0.6 + k * 0.4 : 1 - k * 0.65);
    ring(c, x, y, radius, C.psiViolet, fade * 0.7, summoning ? 6 : 20, k * 1.8);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU + k * 1.5, d = r * (summoning ? k : 1 - k);
      fleck(c, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, i % 3 ? C.psiPurple : C.bone, fade * 0.7, i % 3 ? 2 : 1);
    }
    if (!summoning) {
      c.polygon([x, y - radius * 0.65, x + radius * 0.7, y, x, y + radius * 0.65, x - radius * 0.7, y], C.ink0, fade * 0.65);
      c.beam(x - radius * 0.5, y, x + radius * 0.5, y, 1, C.psiPurple, fade);
    }
  } else if (kind === "guard" || kind === "crystal") {
    const guard = kind === "guard", arc = g.arc ?? Math.PI * 2 / 3;
    for (let i = 0; i < 5; i++) {
      const a = guard ? angle - arc / 2 + i / 4 * arc : angle + (i - 2) * 0.18;
      const d = guard ? r : r * k;
      shard(c, x + Math.cos(a) * d, y + Math.sin(a) * d, guard ? 3 : 6 * (1 - k) + 2,
        guard ? 1.5 : 2, a, C.iceDeep, C.iceCyan, guard ? 0.25 + (1 - k) * 0.6 : fade);
    }
  }
  c.globalAlpha = 1;
}
