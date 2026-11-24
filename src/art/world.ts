import type { Level, Mesh, Road } from "../contracts.ts";
import {
  type Builder,
  createBuilder,
  normalize,
  type Vec3,
} from "./builder.ts";

const ROW = 2; // meters, matches the level's samples
const VERGE = [0, 1.5, 4, 8, 20, 50, 110]; // meters outside the road edge

const GRAVEL: Vec3 = [0.72, 0.66, 0.56];
const CENTER: Vec3 = [0.6, 0.57, 0.46];
const DIRT: Vec3 = [0.5, 0.38, 0.27];
const HEATH: Vec3 = [0.52, 0.5, 0.36];
const MOSS: Vec3 = [0.26, 0.46, 0.22];
const ROCK: Vec3 = [0.5, 0.51, 0.54];
const BUSH: Vec3 = [0.42, 0.5, 0.2];
const SPRUCE: Vec3 = [0.1, 0.33, 0.24];
const TRUNK: Vec3 = [0.36, 0.25, 0.18];
const RED: Vec3 = [0.9, 0.2, 0.15];
const YELLOW: Vec3 = [0.98, 0.78, 0.12];

const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export function createWorld(level: Level): Mesh {
  const b = createBuilder();
  terrain(b, level);
  for (const prop of level.props) {
    const { x, p, size } = prop;
    const y = level.groundAt(x, p);
    const at = (up: number): Vec3 => [x, y + up, -p];
    if (prop.kind === "tree") {
      b.beam(at(-0.5), at(size * 0.3), 0.35, TRUNK);
      b.cone(at(size * 0.15), size * 0.24, size * 0.55, 6, SPRUCE);
      b.cone(at(size * 0.45), size * 0.17, size * 0.55, 6, SPRUCE);
    } else if (prop.kind === "tuft") {
      b.cone(at(-0.1), size * 0.4, size + 0.1, 3, BUSH);
    } else if (prop.kind === "pole") {
      b.beam(at(-0.2), at(size), 0.09, RED);
    } else {
      const color = prop.kind === "rock" ? ROCK : BUSH;
      b.cone(at(-0.3), size, size * 0.9 + 0.3, 5, color);
    }
  }
  for (const { x, p, radius } of level.obstacles) {
    b.cone(
      [x, level.groundAt(x, p) - 0.05, -p],
      radius,
      radius + 0.15,
      6,
      ROCK,
    );
  }
  const gravel = level.roads[0]!;
  gate(b, level, gravel, 0, RED);
  gate(b, level, gravel, level.length, RED);
  for (const road of level.roads) {
    if (road.kind === "track") {
      gate(b, level, road, entrance(road, gravel), YELLOW);
    }
  }
  return b.build();
}

/** Where a track has clearly parted from the gravel. */
function entrance(track: Road, gravel: Road): number {
  let p = track.from;
  const gap = track.halfWidth + gravel.halfWidth + 2;
  while (p < track.to && Math.abs(track.xAt(p) - gravel.xAt(p)) < gap) p += ROW;
  return p;
}

const SLOTS = [-2, -1, 0, 1, 2];
const GAP = [0, 0.15, 0.5, 0.85, 1]; // where vertices sit between two roads

/**
 * The road surface in each slot as [left, right]. Where roads overlap, the one
 * closer to the gravel wins, and an absent road has no width.
 */
function surfaces(level: Level, p: number): [number, number][] {
  const edges = SLOTS.map((slot): [number, number] | undefined => {
    const road = level.roads.find((r) =>
      r.slot === slot && p >= r.from && p <= r.to
    );
    if (!road) return undefined;
    const x = road.xAt(p), half = road.halfWidth / Math.cos(road.headingAt(p));
    return [x - half, x + half];
  });
  const [left, right] = edges[2]!;
  let limit = left;
  for (const i of [1, 0]) {
    const [l, r] = edges[i] ?? [limit, limit];
    edges[i] = [Math.min(l, limit), Math.min(r, limit)];
    limit = edges[i]![0];
  }
  limit = right;
  for (const i of [3, 4]) {
    const [l, r] = edges[i] ?? [limit, limit];
    edges[i] = [Math.max(l, limit), Math.max(r, limit)];
    limit = edges[i]![1];
  }
  return edges.map((edge) => edge!);
}

/**
 * Rows across the valley at constant p, so the surface never folds in a bend.
 * Every row has the same columns; those of absent roads collapse.
 */
function terrain(b: Builder, level: Level): void {
  let previous: { id: number; x: number }[] = [];
  for (let p = level.from; p <= level.to; p += ROW) {
    const ground = mix(
      HEATH,
      MOSS,
      Math.max(0, Math.min(1, (p / level.length - 0.15) / 0.4)),
    );
    const row: { id: number; x: number }[] = [];
    const put = (x: number, color: Vec3) => {
      const y = level.groundAt(x, p);
      const slopeX = level.groundAt(x + 0.5, p) - level.groundAt(x - 0.5, p);
      const slopeP = (level.groundAt(x, p + 1) - level.groundAt(x, p - 1)) / 2;
      const normal = normalize([-slopeX, 1, slopeP]);
      row.push({ id: b.vertex([x, y, -p], normal, color), x });
    };
    // Road edges appear twice, once per color, for a crisp border.
    const roads = surfaces(level, p);
    for (let i = VERGE.length - 1; i >= 0; i--) {
      put(roads[0]![0] - VERGE[i]!, ground);
    }
    roads.forEach(([left, right], i) => {
      const gravel = SLOTS[i] === 0;
      if (i > 0) {
        const from = roads[i - 1]![1];
        for (const t of GAP) put(from + (left - from) * t, ground);
      }
      const middle = (left + right) / 2;
      put(left, gravel ? GRAVEL : DIRT);
      if (gravel) put(middle - 0.5, GRAVEL);
      put(middle, gravel ? CENTER : DIRT);
      if (gravel) put(middle + 0.5, GRAVEL);
      put(right, gravel ? GRAVEL : DIRT);
    });
    for (const d of VERGE) put(roads[roads.length - 1]![1] + d, ground);

    for (let i = 1; i < row.length && previous.length > 0; i++) {
      const a = previous[i - 1]!, c = previous[i]!;
      const d = row[i - 1]!, e = row[i]!;
      if (c.x - a.x > 1e-6) b.triangle(a.id, c.id, e.id);
      if (e.x - d.x > 1e-6) b.triangle(a.id, e.id, d.id);
    }
    previous = row;
  }
}

function gate(
  b: Builder,
  level: Level,
  road: Road,
  p: number,
  color: Vec3,
): void {
  const reach = (road.halfWidth + 0.5) / Math.cos(road.headingAt(p));
  const height = road.kind === "gravel" ? 5 : 3.6;
  const tops = [-1, 1].map((side): Vec3 => {
    const x = road.xAt(p) + side * reach;
    const y = level.groundAt(x, p);
    b.beam([x, y - 0.5, -p], [x, y + height, -p], 0.3, color);
    return [x, y + height, -p];
  });
  b.beam(tops[0]!, tops[1]!, 0.6, color);
}
