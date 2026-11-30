// Vineyards for the Provence autumn: fields of long rows running up the hills
// on either side of the road, trimmed hedges in autumn colors on posts, heavy
// with purple or golden grapes.
import type { Level } from "../contracts.ts";
import { type Builder, mix, type Vec3 } from "./builder.ts";

const CELL = 140; // meters of p in which a field may lie, on each side
const SPACING = 3.2; // meters between rows
const PIECE = 4; // meters of hedge between two vine stocks
const MARGIN = 3; // meters left free beyond a road's rideable strip
const NEAR = 12; // meters into a field where grapes and stocks show
const LOW = 0.5, HIGH = 1.3; // hedge bottom and top above the ground
const THIN = 0.2, WIDE = 0.3; // half widths of the hedge there

const STAKE: Vec3 = [0.5, 0.36, 0.22];
const STOCK: Vec3 = [0.3, 0.2, 0.14];
/** Red varieties turn rust and crimson, white ones gold. */
const LEAVES: readonly (readonly Vec3[])[] = [
  [[0.78, 0.28, 0.1], [0.72, 0.16, 0.1], [0.96, 0.48, 0.08], [
    0.46,
    0.5,
    0.16,
  ]],
  [[1, 0.7, 0.12], [0.9, 0.6, 0.1], [0.96, 0.48, 0.08], [0.5, 0.56, 0.18]],
];
const GRAPES: readonly Vec3[] = [[0.34, 0.1, 0.34], [0.86, 0.76, 0.28]];

interface Field {
  readonly side: number; // -1 left of the gravel, 1 right
  readonly from: number;
  readonly to: number;
  readonly reach: number; // meters from the gravel's center
  readonly white: number; // 0 red grapes, 1 white
}

export interface Vineyards {
  /** Meters from the gravel's center that vines reach at (x, p), or 0. */
  reachAt(x: number, p: number): number;
  /** Whether vines grow at (x, p), so nothing else should. */
  has(x: number, p: number): boolean;
  /** Adds the rows, keeping clear of the given spots (x, p, radius). */
  draw(b: Builder, clear: readonly (readonly number[])[]): void;
}

/** Reproducible value 0..1. */
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return s - Math.floor(s);
};

/** The level's vineyards: more of them in the open than in the forest. */
export function plantVineyards(level: Level): Vineyards {
  const gravel = level.roads[0]!;
  const seed = Math.round(gravel.xAt(level.length / 2) * 100) % 997;
  const fields: Field[] = [];
  for (let k = 0; k * CELL < level.to; k++) {
    for (const side of [-1, 1]) {
      const n = seed + k * 7.3 + side * 2.9;
      const start = k * CELL + hash(n) * 40;
      const open = level.forestAt(start) < 0.5;
      if (hash(n + 1) > (open ? 0.7 : 0.25)) continue;
      fields.push({
        side,
        from: Math.max(start, level.from + 4),
        to: Math.min(start + 60 + hash(n + 2) * 40, level.to - 4),
        reach: (open ? 50 : 32) + hash(n + 3) * 12,
        white: hash(n + 4) < 0.4 ? 1 : 0,
      });
    }
  }

  const fieldAt = (x: number, p: number) => {
    const side = x < gravel.xAt(p) ? -1 : 1;
    return fields.find((f) => f.side === side && p >= f.from && p <= f.to);
  };
  /** Meters outside the closest rideable strip. */
  const clearance = (x: number, p: number) => {
    const road = level.boundingRoad(x, p);
    return Math.abs(x - road.xAt(p)) * Math.cos(road.headingAt(p)) -
      road.halfWidth - road.verge;
  };
  const reachAt = (x: number, p: number) => fieldAt(x, p)?.reach ?? 0;

  return {
    reachAt,
    has(x, p) {
      const reach = reachAt(x, p);
      return reach > 0 && clearance(x, p) > MARGIN - 1.5 &&
        Math.abs(x - gravel.xAt(p)) < reach + 3;
    },
    draw(b, clear) {
      const free = (x: number, p: number) =>
        clearance(x, p) > MARGIN &&
        clear.every(([cx, cp, r]) =>
          (x - cx!) ** 2 + (p - cp!) ** 2 > (r! + 1) ** 2
        );
      for (const field of fields) {
        const leaves = LEAVES[field.white]!;
        const grapes = GRAPES[field.white]!;
        const first = Math.ceil(field.from / SPACING) * SPACING;
        for (let p = first; p <= field.to; p += SPACING) {
          const center = gravel.xAt(p);
          // March out from the road, piece by piece; a run of free pieces is a
          // row, broken wherever a track or a landmark is in the way.
          let run = 0; // pieces in the current row
          let into = 0; // meters into the field
          let end = 0; // x where the current row ends
          let last = leaves[0]!;
          for (let t = 0; t + PIECE <= field.reach; t += PIECE) {
            const x0 = center + field.side * t;
            const x1 = center + field.side * (t + PIECE);
            if (!(free(x0, p) && free(x1, p) && free((x0 + x1) / 2, p))) {
              if (run > 0) cap(b, level, end, p, last, field.side);
              run = 0;
              continue;
            }
            const tone = Math.sin(p * 0.07 + x0 * 0.05) +
              Math.sin(p * 0.19 - x0 * 0.11) + hash(p + x0) * 1.2;
            last = leaves[Math.floor(Math.abs(tone) * 1.6) % 4]!;
            const [a, c] = field.side > 0 ? [x0, x1] : [x1, x0];
            hedge(b, level, a, c, p, last);
            const near = into < NEAR;
            if (run === 0) {
              cap(b, level, x0, p, last, -field.side);
              stake(b, level, x0, p);
            } else if (near && run % 2) stock(b, level, x0, p);
            if (near) {
              for (const s of [-1, 1]) {
                for (const u of [0.5]) {
                  bunch(b, level, a + (c - a) * (u + s * 0.08), p, s, grapes);
                }
              }
            }
            run++;
            into += PIECE;
            end = x1;
          }
          if (run > 0) {
            cap(b, level, end, p, last, field.side);
            stake(b, level, end, p);
          }
        }
      }
    },
  };
}

/**
 * One piece of hedge along x from a to c (a < c) at p, following the ground,
 * wider at the top like a trimmed canopy.
 */
function hedge(
  b: Builder,
  level: Level,
  a: number,
  c: number,
  p: number,
  color: Vec3,
): void {
  const ga = level.groundAt(a, p), gc = level.groundAt(c, p);
  const shade = mix(color, [0, 0, 0], 0.15);
  b.face([
    corner(a, ga, p, 1, 1),
    corner(c, gc, p, 1, 1),
    corner(c, gc, p, 1, -1),
    corner(a, ga, p, 1, -1),
  ], color);
  for (const s of [1, -1]) {
    const side = [
      corner(a, ga, p, 0, s),
      corner(c, gc, p, 0, s),
      corner(c, gc, p, 1, s),
      corner(a, ga, p, 1, s),
    ];
    b.face(s > 0 ? side : side.reverse(), shade);
  }
}

/** The end of a row at x, facing toward +x when `facing` is 1. */
function cap(
  b: Builder,
  level: Level,
  x: number,
  p: number,
  color: Vec3,
  facing: number,
): void {
  const g = level.groundAt(x, p);
  const end = [
    corner(x, g, p, 0, -1),
    corner(x, g, p, 0, 1),
    corner(x, g, p, 1, 1),
    corner(x, g, p, 1, -1),
  ];
  b.face(facing < 0 ? end : end.reverse(), color);
}

/** A corner of the hedge: at the bottom or top (0 or 1), on side s of p. */
const corner = (
  x: number,
  g: number,
  p: number,
  up: number,
  s: number,
): Vec3 => [x, g + (up ? HIGH : LOW), -p + s * (up ? WIDE : THIN)];

/** The wooden stake at the end of a row, taller than the vines. */
function stake(b: Builder, level: Level, x: number, p: number): void {
  const g = level.groundAt(x, p);
  post(b, x, p, g - 0.3, g + HIGH + 0.3, 0.05, STAKE);
}

/** A gnarled vine stock, from the ground into the hedge. */
function stock(b: Builder, level: Level, x: number, p: number): void {
  const g = level.groundAt(x, p);
  post(b, x, p, g - 0.1, g + LOW + 0.1, 0.06, STOCK);
}

/** An upright square post without ends, which nobody sees. */
function post(
  b: Builder,
  x: number,
  p: number,
  bottom: number,
  top: number,
  w: number,
  color: Vec3,
): void {
  for (const [nx, nz] of [[1, 0], [0, -1], [-1, 0], [0, 1]] as const) {
    // From one corner of this side to the next, counter-clockwise.
    const x0 = x + (nx - nz) * w, z0 = -p + (nz + nx) * w;
    const x1 = x + (nx + nz) * w, z1 = -p + (nz - nx) * w;
    b.face([[x0, bottom, z0], [x1, bottom, z1], [x1, top, z1], [
      x0,
      top,
      z0,
    ]], color);
  }
}

/** A bunch of grapes hanging from the hedge on side s: an upside-down cone. */
function bunch(
  b: Builder,
  level: Level,
  x: number,
  p: number,
  s: number,
  color: Vec3,
): void {
  const y = level.groundAt(x, p) + LOW + 0.08;
  const z = -p + s * (THIN + 0.08);
  const r = 0.12;
  const tip: Vec3 = [x, y - 0.32, z];
  const rim = [0, 1, 2].map((i): Vec3 => {
    const angle = i / 3 * 2 * Math.PI + x;
    return [x + Math.cos(angle) * r, y, z - Math.sin(angle) * r];
  });
  // The rim turns counter-clockwise seen from above, so faces point outward.
  for (let i = 0; i < 3; i++) {
    b.face([rim[i]!, tip, rim[(i + 1) % 3]!], color);
  }
}
