import { WARRIOR_BALANCE as WB } from "../../data/warriorBalance";
import type { PixelPainter } from "../PixelPainter";

export interface KatanaGaleTrail {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface KatanaGaleView {
  x: number;
  y: number;
  angle: number;
  radius: number;
  age: number;
  life: number;
  trails: readonly KatanaGaleTrail[];
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

function point(x: number, y: number, radius: number, angle: number): [number, number] {
  return [Math.round(x + Math.cos(angle) * radius), Math.round(y + Math.sin(angle) * radius)];
}

/**
 * 引风斩：外圈风压向角色身前收拢，真正被牵动的敌人留下短气流尾迹。
 * 纯表现只读取固定步的 effect 寿命与已经发生的位置变化，不消耗随机数。
 */
export function drawKatanaGale(painter: PixelPainter, gale: KatanaGaleView): boolean {
  const progress = gale.age / gale.life;
  if (!Number.isFinite(progress) || progress < 0 || progress >= 1 || painter.globalAlpha <= 0) {
    return false;
  }
  const previousAlpha = painter.globalAlpha;
  const fade = (1 - progress) ** 1.2;
  const half = WB.gale.spread / 2;
  const inner = WB.gale.stopDistance + 4;

  try {
    // 实际牵引尾迹：从敌人原来的位置弯向聚拢后的位置，再留一段随寿命前进的亮丝。
    for (const trail of gale.trails) {
      const dx = trail.x2 - trail.x1;
      const dy = trail.y2 - trail.y1;
      const length = Math.hypot(dx, dy);
      if (!(length > 1)) continue;
      const nx = -dy / length;
      const ny = dx / length;
      const bow = Math.min(9, length * 0.16) * (progress < 0.5 ? 1 : 1 - (progress - 0.5));
      const midX = (trail.x1 + trail.x2) / 2 + nx * bow;
      const midY = (trail.y1 + trail.y2) / 2 + ny * bow;
      painter.polyline3(
        [trail.x1, trail.y1, midX, midY, trail.x2, trail.y2],
        "#67e5d5",
        previousAlpha * 0.34 * fade,
      );
      const head = clamp01(progress * 1.5);
      const tail = clamp01(head - 0.32);
      const sample = (u: number): [number, number] => {
        const v = 1 - u;
        return [
          Math.round(v * v * trail.x1 + 2 * v * u * midX + u * u * trail.x2),
          Math.round(v * v * trail.y1 + 2 * v * u * midY + u * u * trail.y2),
        ];
      };
      const [hx, hy] = sample(head);
      const [tx, ty] = sample(tail);
      painter.beam(hx, hy, tx, ty, 1, "#d8fff6", previousAlpha * 0.78 * fade);
    }

    // 外圈向内收缩的三层风弧：保留扇形方向，不画成回旋斩的整圈。
    for (let layer = 0; layer < 3; layer++) {
      const u = clamp01(progress * 1.35 - layer * 0.08);
      const radius = inner + (gale.radius - inner) * (1 - u) ** 1.55;
      const span = half * (0.94 - layer * 0.1);
      painter.globalAlpha = previousAlpha * fade * (0.46 - layer * 0.1);
      painter.strokeStyle = layer === 0 ? "#c8fff5" : "#4fc9c5";
      painter.beginPath();
      painter.arc(Math.round(gale.x), Math.round(gale.y), Math.max(1, Math.round(radius)),
        gale.angle - span, gale.angle + span);
      painter.stroke();
    }

    // 沿扇面分布的短风丝；每条按固定相位先后抵达，避免随机粒子噪声。
    const streaks = 11;
    for (let i = 0; i < streaks; i++) {
      const a = gale.angle + (-0.86 + (1.72 * i) / (streaks - 1)) * half;
      const delay = (i % 3) * 0.055 + (i % 2) * 0.028;
      const u = clamp01(progress * 1.6 - delay);
      const headR = gale.radius - (gale.radius - inner) * (1 - (1 - u) ** 1.7);
      const tailR = Math.min(gale.radius, headR + (17 + (i % 4) * 4) * (0.6 + 0.4 * (1 - progress)));
      const [hx, hy] = point(gale.x, gale.y, headR, a);
      const [tx, ty] = point(gale.x, gale.y, tailR, a);
      const side = i % 2 === 0 ? 1 : -1;
      const [mx, my] = point(
        gale.x,
        gale.y,
        (headR + tailR) / 2,
        a + side * (0.025 + 0.018 * (i % 3)),
      );
      painter.polyline3(
        [hx, hy, mx, my, tx, ty],
        i % 3 === 0 ? "#aef8ed" : "#4ec6c4",
        previousAlpha * fade * (i % 3 === 0 ? 0.58 : 0.34),
      );
    }

    // 聚拢点附近的一小段回卷，表示风势收束而非爆炸。
    if (progress < 0.7) {
      const wrap = previousAlpha * (0.42 * (1 - progress / 0.7));
      painter.globalAlpha = wrap;
      painter.strokeStyle = "#9ff4e8";
      painter.beginPath();
      painter.arc(Math.round(gale.x), Math.round(gale.y), 11,
        gale.angle - Math.PI / 2, gale.angle - Math.PI / 2 + Math.PI * 1.35);
      painter.stroke();
    }
  } finally {
    painter.globalAlpha = previousAlpha;
  }
  return true;
}
