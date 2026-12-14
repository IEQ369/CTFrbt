import { seeded } from "@/lib/logo/points";
import { clamp } from "@/lib/logo/scene";

/** 1: one spiral. 2: two tangled cables. 3: hanging from the top. */
export type Style = 1 | 2 | 3;

export interface Cell {
  x: number;
  y: number;
  /** 0 cable, 1 socket, 2 and up a bulb of color `part - 2`. */
  part: number;
  level: number;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

type Point = [x: number, y: number, z: number];

const COLORS = 4;
const LIGHT: Point = [-0.45, -0.62, 0.64]; // from the upper left, to the front

/**
 * The lights as symbols on a grid, like the logo: round shapes whose shade
 * chooses each symbol. The cable turns around the frame, so at times it goes
 * behind it.
 */
export function buildGarland(style: Style, box: Box, cell: number, k: number) {
  const random = seeded();
  const cells = new Map<string, Cell & { z: number }>();
  const bulbs: { x: number; y: number; color: number }[] = [];
  const { left, top, width, height } = box;
  const right = left + width;
  const bottom = top + height;
  const perimeter = 2 * (width + height);

  const put = (p: Point, shade: number, part: number, dark = 0) => {
    const [x, y, z] = p;
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    const key = `${cx} ${cy}`;
    const before = cells.get(key);
    if (before && before.z >= z) return;
    const level = Math.round(clamp(shade - dark) * 4);
    cells.set(key, { x: cx, y: cy, z, part, level });
  };

  /** A round shape: each point is lit by the direction it faces. */
  const ball = (
    [x, y, z]: Point,
    [dx, dy]: [number, number],
    long: number,
    wide: number,
    part: number,
  ) => {
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI;
      for (let j = 0; j < 22; j++) {
        const b = (j / 22) * Math.PI * 2;
        const along = Math.cos(a);
        const side = Math.sin(a) * Math.cos(b);
        const front = Math.sin(a) * Math.sin(b);
        if (front < 0) continue;
        const nx = dx * along - dy * side;
        const ny = dy * along + dx * side;
        const light = nx * LIGHT[0] + ny * LIGHT[1] + front * LIGHT[2];
        put(
          [
            x + dx * along * long - dy * side * wide,
            y + dy * along * long + dx * side * wide,
            z + front * wide,
          ],
          0.3 + light * 0.66,
          part,
        );
      }
    }
  };

  let lastColor = 0;
  const bulb = ([x, y, z]: Point, angle: number, size = 1) => {
    const d: [number, number] = [Math.cos(angle), Math.sin(angle)];
    const s = k * size;
    lastColor = (lastColor + 1) % COLORS;
    ball([x + d[0] * 5 * s, y + d[1] * 5 * s, z + 30], d, 4 * s, 4 * s, 1);
    const [bx, by] = [x + d[0] * 14 * s, y + d[1] * 14 * s];
    ball([bx, by, z + 34], d, 9.5 * s, 6.6 * s, lastColor + 2);
    bulbs.push({ x: bx, y: by, color: lastColor });
  };

  /** A cable through these points; it is drawn darker where it goes behind. */
  const cable = (points: Point[], radius: number) => {
    points.forEach((p, i) => {
      const [ax, ay] = points[Math.max(0, i - 1)];
      const [bx, by] = points[Math.min(points.length - 1, i + 1)];
      const size = Math.hypot(bx - ax, by - ay) || 1;
      const nx = -(by - ay) / size;
      const ny = (bx - ax) / size;
      for (let j = 0; j <= 10; j++) {
        const a = (j / 10) * Math.PI;
        const side = Math.cos(a);
        const front = Math.sin(a);
        // The strands that make it look twisted.
        const strand = Math.sin(i * 0.55 + side * 2.4) * 0.16;
        const light = (nx * LIGHT[0] + ny * LIGHT[1]) * side + front * LIGHT[2];
        put(
          [
            p[0] + nx * side * radius,
            p[1] + ny * side * radius,
            p[2] + front * radius,
          ],
          0.34 + light * 0.6 + strand,
          0,
          p[2] < 0 ? 0.28 : 0,
        );
      }
    });
  };

  /** A place on the frame and the direction that leaves the window there. */
  const onFrame = (s: number): { x: number; y: number; out: number } => {
    let d = ((s % perimeter) + perimeter) % perimeter;
    if (d < width) return { x: left + d, y: top, out: -Math.PI / 2 };
    d -= width;
    if (d < height) return { x: right, y: top + d, out: 0 };
    d -= height;
    if (d < width) return { x: right - d, y: bottom, out: Math.PI / 2 };
    return { x: left, y: bottom - (d - width), out: Math.PI };
  };
  // Near a corner the directions of both sides are mixed, to go around it.
  const around = (s: number, offset: number, z: number): Point => {
    const r = 12 * k;
    const a = onFrame(s - r);
    const b = onFrame(s + r);
    const x = Math.cos(a.out) + Math.cos(b.out);
    const y = Math.sin(a.out) + Math.sin(b.out);
    const size = Math.hypot(x, y) || 1;
    return [
      (a.x + b.x) / 2 + (x / size) * offset,
      (a.y + b.y) / 2 + (y / size) * offset,
      z,
    ];
  };

  const loop = (
    waves: number,
    amplitude: number,
    phase: number,
    wander: number,
    radius: number,
    every: number,
  ) => {
    const offset = (s: number) => {
      const t = (s / perimeter) * Math.PI * 2;
      return (
        11 * k + // outside, so it does not cover what is in the window
        amplitude * Math.sin(t * waves + phase) +
        wander * Math.sin(t * Math.round(waves * 0.37) + phase * 2.3) +
        wander * 0.6 * Math.sin(t * Math.round(waves * 1.71) + phase)
      );
    };
    const depth = (s: number) =>
      10 * Math.cos((s / perimeter) * Math.PI * 2 * waves + phase);
    const at = (s: number) => around(s, offset(s), depth(s));
    const points: Point[] = [];
    for (let s = 0; s <= perimeter; s += 2) points.push(at(s));
    cable(points, radius);
    const count = Math.round(perimeter / every / COLORS) * COLORS;
    for (let i = 0; i < count; i++) {
      const s = ((i + (wander ? random() * 0.5 : 0.25)) / count) * perimeter;
      const p = at(s);
      const { out } = onFrame(s);
      // Along the frame rather than across it: there is little room.
      const tilt = wander ? 0.5 + random() * 0.9 : 1.05;
      bulb(p, out + (i % 2 ? tilt : -tilt));
    }
  };

  const hanging = () => {
    const swags = Math.max(2, Math.round(width / (190 * k)));
    const span = width / swags;
    const sag = 15 * k;
    const points: Point[] = [];
    for (let x = 0; x <= width; x += 2) {
      const u = (x % span) / span;
      points.push([
        left + x,
        top - 28 * k + sag * 4 * u * (1 - u) + Math.sin(x * 0.09) * 1.4,
        6,
      ]);
    }
    cable(points, 4 * k);
    const step = span / 4;
    for (let i = 0; i < swags * 4; i++) {
      const p = points[Math.round(((i + 0.5) * step) / 2)];
      if (p) bulb(p, Math.PI / 2 + (random() - 0.5) * 0.5);
    }
    // A longer end falls on each side, turning around the frame.
    for (const [x, length] of [
      [left, 0.62],
      [right, 0.48],
    ]) {
      const end = height * length;
      const fall: Point[] = [];
      for (let y = -28 * k; y <= end; y += 2)
        fall.push([
          x + (x === left ? -1 : 1) * 11 * k + Math.sin(y * 0.052) * 8 * k,
          top + y,
          10 * Math.cos(y * 0.052),
        ]);
      cable(fall, 4 * k);
      for (let y = 34 * k, i = 0; y < end; y += 52 * k, i++)
        bulb(
          fall[Math.min(fall.length - 1, Math.round((y + 28 * k) / 2))],
          Math.PI / 2 + (i % 2 ? 0.6 : -0.6),
        );
    }
  };

  const turns = (length: number) => Math.round(perimeter / (length * k));
  if (style === 1) loop(turns(92), 9 * k, 0, 0, 4 * k, 46 * k);
  if (style === 2) {
    loop(turns(118), 9 * k, 0, 4 * k, 3.7 * k, 62 * k);
    loop(turns(84), 10 * k, 2.1, 5 * k, 3.7 * k, 78 * k);
  }
  if (style === 3) hanging();

  // Where the cable goes behind the frame, the frame stays in front.
  const line = (value: number) => Math.floor(value / cell);
  const list = [...cells.values()].filter(
    ({ x, y, z }) =>
      z >= 0 ||
      !(
        x === line(left) ||
        x === line(right) ||
        y === line(top) ||
        y === line(bottom)
      ),
  );
  return { cells: list, bulbs };
}
