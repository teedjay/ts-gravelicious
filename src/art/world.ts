import type { Level, Mesh, Patch, Road } from "../contracts.ts";
import {
  type Builder,
  createBuilder,
  mix,
  normalize,
  type Vec3,
} from "./builder.ts";
import { drawFamily, drawFan, drawFence, drawFlag } from "./people.ts";
import { random, type Shape, siteOf, snag } from "./shapes.ts";
import { SCENERY, type Scenery, THEME_STYLES, type Zones } from "./styles.ts";
import { torii } from "./spring.ts";
import { plantVineyards, type Vineyards } from "./vineyard.ts";

const ROW = 2; // meters, matches the level's samples
const VINE: Vec3 = [0.74, 0.5, 0.12]; // autumn vineyards, row by row
const VINE_SOIL: Vec3 = [0.6, 0.38, 0.22];
const BLEND = 6; // meters over which gravel turns into dirt, where they meet
const VERGE = [0, 1.5, 4, 8, 20, 50, 110]; // meters outside the road edge

// The same in every style, as they matter for riding.
const RED: Vec3 = [0.95, 0.16, 0.12];
const YELLOW: Vec3 = [1, 0.84, 0.1];
const DARK: Vec3 = [0.14, 0.13, 0.2];
const OBSTACLE: Vec3 = [0.3, 0.32, 0.38];
const OBSTACLE_TOP: Vec3 = [0.6, 0.63, 0.7];
const BOULDER = [1, 0, 0.92, 0.45, 0.55, 0.95, 0, 1];
// Old bare trees look the same in every style: weathered wood, mossy feet.
const SNAG = snag([0.36, 0.28, 0.22], [0.78, 0.76, 0.72], [0.36, 0.56, 0.2]);
// In winter, frosted silver with its feet in the snow.
const FROSTED_SNAG = snag([0.3, 0.26, 0.24], [0.9, 0.92, 0.96], [
  0.95,
  0.97,
  1,
]);

/** Scenery styles to choose between; the index goes to createWorld. */
export const STYLES: readonly string[] = SCENERY.map((style) => style.name);
export { THEME_STYLES };

export function createWorld(level: Level, style: number): Mesh {
  const b = createBuilder();
  const scenery = SCENERY[style] ?? SCENERY[0]!;
  // In autumn, vineyards cover the hills, and nothing else grows in them.
  const vineyards = scenery.theme === "autumn"
    ? plantVineyards(level)
    : undefined;
  terrain(b, level, scenery, vineyards);
  let landmarks = 0;
  const clear: number[][] = []; // spots the vines keep free: x, p, radius
  for (const prop of level.props) {
    const { kind } = prop;
    if (kind === "tree" || kind === "bush" || kind === "tuft") {
      if (vineyards?.has(prop.x, prop.p)) continue;
    } else if (kind === "landmark") clear.push([prop.x, prop.p, prop.size]);
    else if (kind !== "rock") {
      clear.push([prop.x, prop.p, kind === "fence" ? prop.size / 2 : 0.6]);
    }
    const site = siteOf(b, level, prop);
    const shapes = (zones: Zones<readonly Shape[]>) =>
      zones[random(site, 9) < level.forestAt(prop.p) ? 1 : 0];
    if (kind === "fan") drawFan(b, level, prop, scenery.festive);
    else if (kind === "family") drawFamily(b, level, prop, scenery.festive);
    else if (kind === "flag") drawFlag(b, level, prop, scenery.festive);
    else if (kind === "fence") drawFence(b, level, prop, scenery.festive);
    else if (kind === "snag") {
      (scenery.theme === "winter" ? FROSTED_SNAG : SNAG)(site);
    } else if (kind === "pole") scenery.pole(site);
    else if (kind === "landmark") {
      const list = shapes(scenery.landmarks);
      list[landmarks++ % list.length]!(site); // in turn, so none repeats soon
    } else {
      // Which shape dominates drifts along the way; the others are mixed in.
      const list = shapes(scenery[kind]);
      const t = (prop.variant ** 2 + prop.p / 380) % 1;
      list[Math.floor((t + 1) % 1 * list.length)]!(site);
    }
  }
  vineyards?.draw(b, clear);
  for (const { x, p, radius } of level.obstacles) {
    b.lathe(
      [x, level.groundAt(x, p) - 0.05, -p],
      BOULDER,
      radius,
      radius + 0.15,
      6,
      OBSTACLE,
      OBSTACLE_TOP,
      true,
    );
  }
  const gravel = level.roads[0]!;
  // In spring, petals float on the water, and the start and finish are torii;
  // in autumn, leaves.
  const spring = scenery.theme === "spring";
  const flecks = spring
    ? PETALS
    : scenery.theme === "autumn"
    ? LEAVES
    : undefined;
  for (const patch of level.patches) puddle(b, level, gravel, patch, flecks);
  gate(b, level, gravel, 0, RED, spring);
  gate(b, level, gravel, level.length, RED, spring);
  for (const road of level.roads) {
    if (road.kind === "track") {
      gate(b, level, road, entrance(road, gravel), YELLOW, false);
    }
  }
  return b.build();
}

const WATER: Vec3 = [0.2, 0.5, 0.95];
const WATER_EDGE: Vec3 = [0.6, 0.82, 1];
const MUD: Vec3 = [0.28, 0.17, 0.09];
const MUD_EDGE: Vec3 = [0.42, 0.28, 0.16];
const ICE: Vec3 = [0.55, 0.8, 1];
const ICE_EDGE: Vec3 = [0.86, 0.95, 1.1];
const SNOW: Vec3 = [0.97, 0.98, 1.02];
const SNOW_SHADE: Vec3 = [0.74, 0.82, 0.98];
const PETALS: readonly Vec3[] = [[1, 0.86, 0.92], [1, 0.66, 0.8]];
const LEAVES: readonly Vec3[] = [
  [0.95, 0.42, 0.08],
  [0.8, 0.16, 0.08],
  [1, 0.72, 0.12],
  [0.55, 0.28, 0.12],
];
const COLORS: Readonly<Record<Patch["kind"], readonly [Vec3, Vec3]>> = {
  water: [WATER, WATER_EDGE],
  mud: [MUD, MUD_EDGE],
  ice: [ICE, ICE_EDGE],
  snow: [SNOW_SHADE, SNOW],
  leaves: [LEAVES[1]!, LEAVES[2]!],
};

/**
 * A patch lying on the gravel, following the ground, with a lighter rim:
 * water, mud with lumps, glassy ice with scratches, or a pile of loose snow
 * or of leaves. Petals or leaves float on water and lie around a leaf pile.
 */
function puddle(
  b: Builder,
  level: Level,
  gravel: Road,
  patch: Patch,
  flecks: readonly Vec3[] | undefined,
): void {
  const water = patch.kind === "water" || patch.kind === "ice";
  const leaves = patch.kind === "leaves";
  const point = (angle: number, size: number): Vec3 => {
    // A wobbly rim, so that no two look alike.
    const wobble = 1 + 0.12 * Math.sin(angle * 3 + patch.p) +
      0.08 * Math.sin(angle * 5 + patch.lateral);
    const p = patch.p + Math.cos(angle) * patch.halfLength * size * wobble;
    const lateral = patch.lateral +
      Math.sin(angle) * patch.halfWidth * size * wobble;
    const x = gravel.xAt(p) + lateral / Math.cos(gravel.headingAt(p));
    return [x, level.groundAt(x, p) + (water ? 0.06 : 0.1), -p];
  };
  const sides = 20;
  const center = point(0, 0);
  for (let i = 0; i < sides; i++) {
    const a = i / sides * 2 * Math.PI, c = (i + 1) / sides * 2 * Math.PI;
    // Angles run from +p toward +x, which is clockwise seen from above.
    const inner = [point(a, 0.75), point(c, 0.75)] as const;
    const outer = [point(a, 1), point(c, 1)] as const;
    const [body, edge] = COLORS[patch.kind];
    b.face([center, inner[1], inner[0]], body);
    b.face([inner[1], outer[1], outer[0], inner[0]], edge);
  }
  if (flecks && (patch.kind === "water" || leaves)) {
    for (let i = 0; i < (leaves ? 12 : 6); i++) {
      const spread = (leaves ? 0.8 : 0.2) + (i % 3) * 0.2;
      const [x, y, z] = point(i * 2.4 + patch.p, spread);
      const r = 0.2;
      b.face(
        [[x + r, y + 0.02, z], [x, y + 0.02, z - r], [x - r, y + 0.02, z], [
          x,
          y + 0.02,
          z + r,
        ]],
        flecks[i % flecks.length]!,
      );
    }
  }
  if (patch.kind === "ice") {
    // Scratches from skates and studs catch the light.
    for (let i = 0; i < 6; i++) {
      const a = point(i * 1.9 + patch.p, 0.15 + (i % 3) * 0.22);
      const c = point(i * 1.9 + patch.p + 0.5, 0.25 + (i % 2) * 0.3);
      b.beam([a[0], a[1] + 0.01, a[2]], [c[0], c[1] + 0.01, c[2]], 0.04, [
        1.2,
        1.25,
        1.3,
      ]);
    }
  } else if (patch.kind === "snow" || leaves) {
    // A loose pile: soft heaps, highest in the middle; leaves in all colors.
    for (let i = 0; i < 7; i++) {
      const [x, y, z] = point(i * 2.4 + patch.p, i ? 0.25 + (i % 3) * 0.2 : 0);
      const size = (i ? 0.9 : 1.4) * Math.min(patch.halfWidth, 1.4);
      b.lathe(
        [x, y - 0.1, z],
        [1, 0, 0.8, 0.55, 0, 1],
        size,
        size * (leaves ? 0.5 : 0.7),
        6,
        leaves ? LEAVES[i % 4]! : SNOW_SHADE,
        leaves ? LEAVES[(i + 2) % 4]! : SNOW,
        true,
      );
    }
  } else if (!water) {
    // Lumps of mud.
    for (let i = 0; i < 5; i++) {
      const [x, y, z] = point(i * 2.4 + patch.p, 0.2 + (i % 3) * 0.2);
      b.lathe(
        [x, y - 0.05, z],
        [1, 0, 0.6, 0.6, 0, 1],
        0.3,
        0.15,
        5,
        MUD,
        MUD_EDGE,
        true,
      );
    }
  }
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

/** Smooth step from 0 to 1. */
function ease(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Rows across the valley at constant p, so the surface never folds in a bend.
 * Every row has the same columns; those of absent roads collapse.
 */
function terrain(
  b: Builder,
  level: Level,
  style: Scenery,
  vineyards: Vineyards | undefined,
): void {
  let previous: { id: number; x: number }[] = [];
  for (let p = level.from; p <= level.to; p += ROW) {
    const zone = (colors: Zones<Vec3>) =>
      mix(colors[0], colors[1], level.forestAt(p));
    const ground = zone(style.ground);
    const patch = zone(style.patch);
    const verge = zone(style.verge);
    const row: { id: number; x: number }[] = [];
    let lastX = NaN;
    let y = 0;
    let normal: Vec3 = [0, 1, 0];
    const put = (x: number, color: Vec3) => {
      if (x !== lastX) { // absent roads repeat a point
        lastX = x;
        y = level.groundAt(x, p);
        const slopeX = level.groundAt(x + 0.5, p) - level.groundAt(x - 0.5, p);
        const slopeP = (level.groundAt(x, p + 1) - level.groundAt(x, p - 1)) /
          2;
        normal = normalize([-slopeX, 1, slopeP]);
      }
      row.push({ id: b.vertex([x, y, -p], normal, color), x });
    };
    const wild = (x: number) => {
      const wave = Math.sin(p * 0.045 + x * 0.02) *
        Math.sin(x * 0.17 - p * 0.03);
      return mix(ground, patch, 0.5 + 0.5 * wave);
    };
    // In autumn, vineyards: bare soil under the rows, and beyond them blocks
    // of rows stripe the far hills, every other sample a row of vines.
    const stripe = Math.round(p / ROW) & 1 ? VINE : VINE_SOIL;
    const center = level.roads[0]!.xAt(p);
    const outside = (x: number, d: number) => {
      if (!vineyards || d <= 2) return d > 2 ? wild(x) : verge;
      const reach = vineyards.reachAt(x, p);
      const far = Math.abs(x - center);
      if (reach > 0 && d > 6 && far < reach) {
        return mix(wild(x), VINE_SOIL, 0.6);
      }
      return d > 40 && (reach > 0 || Math.sin(p * 0.012 + (x > 0 ? 2 : 0)) > 0)
        ? mix(wild(x), stripe, 0.7)
        : wild(x);
    };
    const roads = surfaces(level, p);
    const [gravelLeft, gravelRight] = roads[SLOTS.indexOf(0)]!;
    // Dirt fades in with the distance from the gravel, along a ragged line.
    const ragged = 0.7 * Math.sin(p * 0.9) + 0.4 * Math.sin(p * 2.3);
    const dirtAt = (x: number) => {
      const d = Math.max(gravelLeft - x, x - gravelRight, 0);
      return mix(style.gravel, style.dirt, ease((d + ragged - 0.7) / BLEND));
    };
    // Road edges appear twice, once per color, for a crisp border.
    for (let i = VERGE.length - 1; i >= 0; i--) {
      const x = roads[0]![0] - VERGE[i]!;
      put(x, outside(x, VERGE[i]!));
    }
    roads.forEach(([left, right], i) => {
      const gravel = SLOTS[i] === 0;
      if (i > 0) {
        // The ground between two roads appears gradually as they part.
        const from = roads[i - 1]![1];
        const gap = left - from;
        const apart = ease(gap / BLEND);
        for (const t of GAP) {
          const x = from + gap * t;
          const d = Math.min(t, 1 - t) * gap;
          put(x, mix(dirtAt(x), outside(x, d), apart));
        }
      }
      const colorAt = (x: number) => gravel ? style.gravel : dirtAt(x);
      const middle = (left + right) / 2;
      put(left, colorAt(left));
      if (gravel) put(middle - 0.5, style.gravel);
      put(middle, gravel ? style.center : colorAt(middle));
      if (gravel) put(middle + 0.5, style.gravel);
      put(right, colorAt(right));
    });
    for (const d of VERGE) {
      const x = roads[roads.length - 1]![1] + d;
      put(x, outside(x, d));
    }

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
  shrine: boolean, // a torii at the start and finish
): void {
  const reach = (road.halfWidth + 0.5) / Math.cos(road.headingAt(p));
  const height = road.kind === "gravel" ? 5 : 3.6;
  if (shrine) {
    const x = road.xAt(p), y = level.groundAt(x, p);
    torii(
      b,
      (a, up, c) => [x + a, y + up, c - p],
      reach * 2,
      height,
      0.4,
      color,
    );
    return;
  }
  const tops = [-1, 1].map((side): Vec3 => {
    const x = road.xAt(p) + side * reach;
    const y = level.groundAt(x, p);
    b.beam([x, y - 0.5, -p], [x, y + height, -p], 0.3, color);
    return [x, y + height, -p];
  });
  b.beam(tops[0]!, tops[1]!, 0.6, color);
  // Dark trim, so that gates stand out from colorful trees too.
  const lower = ([x, y, z]: Vec3): Vec3 => [x, y - 0.45, z];
  b.beam(lower(tops[0]!), lower(tops[1]!), 0.25, DARK);
}
