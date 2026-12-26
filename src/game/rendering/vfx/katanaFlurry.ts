import type { PixelPainter } from "../PixelPainter";

export interface KatanaThrustView {
  x: number;
  y: number;
  dx: number;
  dy: number;
  delay: number;
}

/** 乱刃：小型梭刃实体、两侧碎光与空气波纹。全部由固定步状态驱动。 */
const SHARDS = [
  { side: -1, back: 0.26, length: 0.20, offset: 0.9, outward: 2.0, backward: 4.5, born: 0.002, share: 0.68, color: "#a9f0ff", alpha: 0.72 },
  { side: 1, back: 0.34, length: 0.16, offset: 1.2, outward: 2.5, backward: 6.0, born: 0.006, share: 0.82, color: "#54dcff", alpha: 0.62 },
  { side: -1, back: 0.48, length: 0.15, offset: 1.4, outward: 2.8, backward: 6.5, born: 0.012, share: 0.96, color: "#86e7ff", alpha: 0.52 },
  { side: 1, back: 0.55, length: 0.22, offset: 1.0, outward: 2.0, backward: 4.0, born: 0.010, share: 0.60, color: "#c4f6ff", alpha: 0.55 },
  { side: -1, back: 0.68, length: 0.12, offset: 1.7, outward: 3.2, backward: 7.0, born: 0.016, share: 0.86, color: "#55cbe8", alpha: 0.40 },
  { side: 1, back: 0.76, length: 0.14, offset: 1.6, outward: 2.4, backward: 5.5, born: 0.020, share: 0.78, color: "#5ed6f0", alpha: 0.38 },
  { side: -1, back: 0.88, length: 0.11, offset: 1.2, outward: 1.8, backward: 4.0, born: 0.022, share: 0.62, color: "#3eb7d8", alpha: 0.30 },
] as const;

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

export function drawKatanaThrust(
  painter: PixelPainter,
  thrust: KatanaThrustView,
  trail: number,
): boolean {
  const { x, y, dx, dy, delay } = thrust;
  const length = Math.hypot(dx, dy);
  const age = -delay;
  if (!(length > 0.5) || !(trail > 0) || !Number.isFinite(age) || age < 0 || age >= trail) return false;

  const ux = dx / length;
  const uy = dy / length;
  const nx = -uy;
  const ny = ux;
  const endX = x + dx;
  const endY = y + dy;
  const point = (back: number, across: number): [number, number] => [
    Math.round(endX - ux * back + nx * across),
    Math.round(endY - uy * back + ny * across),
  ];
  const polygon = (...positions: [number, number][]) => positions.flatMap(([back, across]) => point(back, across));
  const opacity = clamp01(painter.globalAlpha);
  const bodyLength = Math.min(32, Math.max(22, length * 0.42));
  const halfWidth = Math.min(1.8, Math.max(1.35, length * 0.024));
  const progress = age / trail;
  const wakeFade = clamp01((trail - age) / 0.036);
  const previousAlpha = painter.globalAlpha;

  try {
    // 两侧各两条短弧：靠内的一条更亮，靠外的一条更淡，只做被锥头劈开的尾流。
    const innerWake: number[] = [];
    const outerWake: number[] = [];
    for (const side of [-1, 1]) {
      innerWake.push(
        ...point(bodyLength * (0.20 + 0.10 * progress), side * (halfWidth + 1.0 + progress * 1.5)),
        ...point(bodyLength * (0.49 + 0.10 * progress), side * (halfWidth + 3.2 + progress * 1.5)),
        ...point(bodyLength * (0.79 + 0.10 * progress), side * (halfWidth + 1.3 + progress * 0.8)),
      );
      outerWake.push(
        ...point(bodyLength * (0.25 + 0.12 * progress), side * (halfWidth + 1.9 + progress * 1.2)),
        ...point(bodyLength * (0.44 + 0.11 * progress), side * (halfWidth + 3.8 + progress * 1.4)),
        ...point(bodyLength * (0.92 + 0.08 * progress), side * (halfWidth + 2.0 + progress * 0.8)),
      );
    }
    painter.polyline3(outerWake, "#3fbbe4", opacity * 0.26 * wakeFade);
    painter.polyline3(innerWake, "#a9f0ff", opacity * 0.62 * wakeFade);

    // 碎光从梭身两肩逐片脱离，越往后越短、越淡。同帧形状固定，不消耗随机数。
    const seed = Math.abs(Math.round(x * 0.17 + y * 0.11 + dx * 0.07 + dy * 0.13));
    for (let i = 0; i < SHARDS.length; i++) {
      const shard = SHARDS[i];
      if (age < shard.born) continue;
      const life = Math.max(0.02, (trail - shard.born) * shard.share);
      const lifeProgress = (age - shard.born) / life;
      if (lifeProgress >= 1) continue;
      const appear = clamp01((age - shard.born) / 0.012);
      const jitter = ((seed + i * 3) % 5 - 2) * 0.22;
      const back = bodyLength * shard.back + shard.backward * lifeProgress;
      const across = halfWidth + shard.offset + jitter + shard.outward * lifeProgress;
      const [frontX, frontY] = point(back, shard.side * across);
      const shardLength = Math.max(1.4, bodyLength * shard.length * appear * (1 - 0.6 * lifeProgress));
      const [tailX, tailY] = point(back + shardLength, shard.side * (across + 0.35 * lifeProgress));
      painter.beam(frontX, frontY, tailX, tailY, 1, shard.color,
        opacity * shard.alpha * (1 - lifeProgress) ** 1.35 * wakeFade);
    }

    // 实体只在最前段亮一小段时间：尾端向尖端收短，让下一刺显现时前一刺已无完整亮芯。
    const solidLife = Math.min(0.052, trail * 0.55);
    if (age < solidLife) {
      const remain = 1 - age / solidLife;
      const fade = remain ** 0.72;
      const liveLength = bodyLength * (0.62 + 0.38 * remain ** 0.8);
      const shoulder = Math.max(4, liveLength * 0.34);
      painter.polygon(
        polygon([0, 0], [shoulder, -halfWidth], [liveLength, 0], [shoulder, halfWidth]),
        "#26b7e2",
        opacity * 0.62 * fade,
      );
      painter.polygon(
        polygon([0, 0], [shoulder * 0.94, -halfWidth * 0.62], [liveLength * 0.94, 0], [shoulder * 0.94, halfWidth * 0.62]),
        "#9cefff",
        opacity * 0.94 * fade,
      );
      painter.polygon(
        polygon([0, 0], [shoulder * 0.80, -halfWidth * 0.42], [liveLength * 0.58, 0], [shoulder * 0.80, halfWidth * 0.42]),
        "#ffffff",
        opacity * fade,
      );
    }
  } finally {
    painter.globalAlpha = previousAlpha;
  }
  return true;
}
