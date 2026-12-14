import { seeded } from "@/lib/logo/points";

/** 1: one spiral. 2: two tangled cables. 3: hanging from the top. */
export type Style = 1 | 2 | 3;

export interface Cell {
  x: number;
  y: number;
  /** 0 cable, 1 and up a bulb of color `part - 1`. */
  part: number;
  level: number;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const COLORS = 4;
/** A bulb, lit from the upper left like the logo. */
const BULB = [
  [4, 3],
  [3, 2],
];

/**
 * A thin string of lights, one symbol wide, on a grid like the one of the
 * logo. It turns around the frame: brighter in front, darker behind it.
 */
export function buildGarland(style: Style, box: Box, cell: number) {
  const random = seeded();
  const cells = new Map<string, Cell & { z: number }>();
  const bulbs: { x: number; y: number; color: number }[] = [];
  const { left, top, width, height } = box;
  const right = left + width;
  const bottom = top + height;
  const perimeter = 2 * (width + height);

  const put = (
    x: number,
    y: number,
    z: number,
    part: number,
    level: number,
  ) => {
    const key = `${x} ${y}`;
    const before = cells.get(key);
    if (before && before.z >= z) return;
    cells.set(key, { x, y, z, part, level });
  };

  /** `depth` goes from -1, behind the frame, to 1, in front of it. */
  const cable = (x: number, y: number, depth: number) =>
    put(
      Math.floor(x / cell),
      Math.floor(y / cell),
      depth,
      0,
      Math.round(2.2 + depth * 1.8),
    );

  let color = 0;
  const bulb = (x: number, y: number) => {
    color = (color + 1) % COLORS;
    const cx = Math.round(x / cell) - 1;
    const cy = Math.round(y / cell) - 1;
    BULB.forEach((row, j) =>
      row.forEach((level, i) => put(cx + i, cy + j, 2, color + 1, level)),
    );
    bulbs.push({ x: (cx + 1) * cell, y: (cy + 1) * cell, color });
  };

  /** A place at this distance along the frame, `offset` px out of it. */
  const at = (s: number, offset: number): [number, number] => {
    let d = ((s % perimeter) + perimeter) % perimeter;
    if (d < width) return [left + d, top - offset];
    d -= width;
    if (d < height) return [right + offset, top + d];
    d -= height;
    if (d < width) return [right - d, bottom + offset];
    return [left - offset, bottom - (d - width)];
  };

  const loop = (
    waveLength: number,
    phase: number,
    wander: number,
    every: number,
  ) => {
    const waves = Math.round(perimeter / waveLength);
    const turn = (s: number) => (s / perimeter) * Math.PI * 2;
    const offset = (s: number) =>
      cell * 0.9 +
      cell * 0.9 * Math.sin(turn(s) * waves + phase) +
      wander * Math.sin(turn(s) * Math.round(waves * 0.37) + phase * 2);
    for (let s = 0; s < perimeter; s += 1)
      cable(...at(s, offset(s)), Math.cos(turn(s) * waves + phase));
    const count = Math.round(perimeter / every / COLORS) * COLORS;
    for (let i = 0; i < count; i++) {
      const s = ((i + (wander ? random() * 0.6 : 0)) / count) * perimeter;
      bulb(...at(s, offset(s) + cell * 0.8));
    }
  };

  const hanging = () => {
    const swags = Math.max(2, Math.round(width / 150));
    const span = width / swags;
    const high = top - cell * 2.6;
    for (let x = 0; x <= width; x += 1) {
      const u = (x % span) / span;
      cable(
        left + x,
        high + cell * 4 * u * (1 - u),
        0.3 + 0.6 * (2 * u - 1) ** 2,
      );
    }
    for (let i = 0; i < swags * 3; i++) {
      const u = ((i % 3) + 0.5) / 3;
      const x = (Math.floor(i / 3) + u) * span;
      bulb(left + x, high + cell * (4 * u * (1 - u) + 1.5));
    }
    for (const [side, out, length] of [
      [left, -1, 0.6],
      [right, 1, 0.45],
    ]) {
      const end = height * length;
      const x = (y: number) => side + out * cell * (1 + Math.sin(y * 0.06));
      for (let y = -cell * 2.6; y <= end; y += 1)
        cable(x(y), top + y, Math.cos(y * 0.06));
      for (let y = 40; y <= end; y += 58)
        bulb(x(y) + out * cell * 0.6, top + y);
    }
  };

  if (style === 1) loop(84, 0, 0, 58);
  if (style === 2) {
    loop(104, 0, cell * 0.4, 84);
    loop(76, 2.1, cell * 0.4, 92);
  }
  if (style === 3) hanging();
  return { cells: [...cells.values()], bulbs };
}
