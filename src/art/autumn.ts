// Shapes for the Provence autumn: olives, umbrella pines and vineyards, villas
// with terracotta roofs, and a French crowd at the wine-tasting table.
import { CONE, mix, type Vec3 } from "./builder.ts";
import { bunting, drawPerson, type Festive } from "./people.ts";
import {
  BALL,
  BLACK,
  box,
  DOME,
  DOT,
  raise,
  random,
  type Shape,
  type Site,
  spike,
  tint,
  WHITE,
  WOOD,
} from "./shapes.ts";
import { moved, roof } from "./spring.ts";

type Colors = readonly Vec3[];

const SHADOW: Vec3 = [0.2, 0.15, 0.14]; // doors, windows and openings
const CUT: Vec3 = [0.86, 0.62, 0.4];
const WINE: Vec3 = [0.5, 0.05, 0.14];
const GLASS: Vec3 = [0.1, 0.3, 0.18];
const WELL_WATER: Vec3 = [0.12, 0.26, 0.36];
const CROWN = [0, 0, 1, 0.3, 0.8, 0.8, 0, 1]; // flat under, domed over
const BOTTLE = [1, 0, 1, 0.6, 0.35, 0.75, 0.35, 1];
const SUNFLOWER = [0, 0, 1, 0.2, 1.35, 0.35, 0.4, 1];

/** Boxes in quarters of the site's size. */
const parts = (site: Site) => {
  const u = site.size / 4;
  return (
    x: number,
    y: number,
    z: number,
    X: number,
    Y: number,
    Z: number,
    color: Vec3,
  ) => box(site, [x * u, y * u, z * u], [X * u, Y * u, Z * u], color);
};

/** A closed cylinder lying along x from x to X, around (y, z). */
function drum(
  { b, at }: Site,
  x: number,
  X: number,
  y: number,
  z: number,
  r: number,
  side: Vec3,
  end = side,
): void {
  const ring = (along: number) =>
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
      at(
        along,
        y + Math.sin(i * Math.PI / 4) * r,
        z + Math.cos(i * Math.PI / 4) * r,
      )
    );
  const low = ring(x), high = ring(X);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    b.face([low[i]!, high[i]!, high[j]!, low[j]!], side);
  }
  b.face(low, end);
  b.face(high.toReversed(), end);
}

/** A black tyre with a colored hub. */
function wheel(
  site: Site,
  x: number,
  X: number,
  y: number,
  z: number,
  r: number,
  hub: Vec3,
): void {
  drum(site, x, X, y, z, r, BLACK);
  const d = (X - x) * 0.15;
  drum(site, x - d, X + d, y, z, r * 0.55, hub);
}

// Trees: `size` tall.

/** A flat parasol of needles high on a leaning trunk. */
export const umbrellaPine = (bark: Vec3, colors: Colors): Shape => (site) => {
  const { b, size, at } = site;
  const color = tint(site, colors);
  const lean = (random(site, 5) - 0.5) * size * 0.25;
  spike(b, at(0, -0.5, 0), at(lean, size * 0.8, 0), size * 0.04, bark);
  for (const side of [-1, 1]) {
    spike(
      b,
      at(lean * 0.6, size * 0.55, 0),
      at(lean + side * size * 0.18, size * 0.76, side * size * 0.05),
      size * 0.02,
      bark,
    );
  }
  b.lathe(
    at(lean, size * 0.68, 0),
    CROWN,
    size * 0.34,
    size * 0.2,
    7,
    mix(color, BLACK, 0.25),
    mix(color, WHITE, 0.15),
  );
};

/** A gnarled, twisting trunk under a crown in tufts: olive, or a wide oak. */
export const olive =
  (bark: Vec3, colors: Colors, spread = 1): Shape => (site) => {
    const { b, size, at } = site;
    const color = tint(site, colors);
    let from = at(0, -0.4, 0);
    for (let i = 1; i < 4; i++) {
      const a = random(site, i + 3) * 6.3, o = size * 0.07;
      const to = at(Math.cos(a) * o, size * 0.16 * i, Math.sin(a) * o);
      b.beam(from, to, size * (0.13 - 0.025 * i), bark);
      from = to;
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 1.9 + random(site, 2) * 6, o = i ? size * 0.2 * spread : 0;
      b.lathe(
        at(Math.cos(a) * o, size * (0.56 + 0.07 * (i % 2)), Math.sin(a) * o),
        BALL,
        size * (i ? 0.14 : 0.18) * spread,
        size * 0.1,
        6,
        color,
        mix(color, WHITE, 0.3),
      );
    }
  };

// Vines

/** A row of vines along x: posts, a trimmed hedge and bunches of grapes. */
function vineRow(
  site: Site,
  z: number,
  half: number,
  leaf: Vec3,
  grapes: Colors,
): void {
  const { b, on } = site;
  for (const x of [-half, 0, half]) {
    b.beam(on(x, -0.3, z), on(x, 1.4, z), 0.09, WOOD);
  }
  b.beam(on(-half, 0.95, z), on(half, 0.95, z), 0.45, leaf);
  const n = Math.round(half * 2.5);
  for (let i = 0; i < n; i++) {
    const x = -half + (i + 0.5) * 2 * half / n;
    b.lathe(
      on(x, 0.62, z + (i % 2 ? 0.24 : -0.24)),
      DOT,
      0.1,
      0.16,
      4,
      grapes[i % grapes.length]!,
    );
  }
}

/** A short row of vines. */
export const vines = (leaves: Colors, grapes: Colors): Shape => (site) =>
  vineRow(site, 0, site.size * 0.8, tint(site, leaves), grapes);

/** Rows of vines in gold and rust, heavy with grapes. */
export const vineyard = (leaves: Colors, grapes: Colors): Shape => (site) => {
  for (let k = 0; k < 4; k++) {
    const leaf = leaves[(k + Math.floor(site.variant * 5)) % leaves.length]!;
    vineRow(site, (k - 1.5) * site.size * 0.4, site.size * 0.85, leaf, grapes);
  }
};

// Landmarks: `size` is 3 to 5 m.

/** A villa with a tower and shutters, cypresses at the corners: the winery. */
export const villa =
  (wall: Vec3, tile: Vec3, shutter: Vec3, tree: Shape): Shape => (site) => {
    const { b, at } = site;
    const u = site.size / 4;
    const part = parts(site);
    part(-2, -0.6, -1.2, 2, 1.7, 1.2, wall);
    roof(b, at, 1.7 * u, 2.3 * u, 1.45 * u, 0.6 * u, tile, 0);
    part(0.8, 1.6, -0.7, 1.8, 2.9, 0.3, wall);
    roof(b, at, 2.9 * u, 0.65 * u, 0.65 * u, 0.45 * u, tile, 0);
    for (const x of [-1.5, -0.8, 0.8, 1.5]) {
      for (const y of [0.2, 1]) {
        part(x - 0.17, y, -1.26, x + 0.17, y + 0.45, -1.2, shutter);
      }
    }
    part(-0.3, -0.1, -1.26, 0.3, 0.9, -1.2, SHADOW);
    part(1.15, 2.1, -0.76, 1.45, 2.6, -0.7, SHADOW);
    for (const x of [-2.6, 2.6]) {
      tree(moved(site, x * u, -0.8 * u, site.size * 1.6));
    }
  };

/** Wine barrels on a rack, and crates of grapes. */
export const cellar = (wood: Vec3, grapes: Colors): Shape => (site) => {
  const { b, at } = site;
  const u = site.size / 4;
  const part = parts(site);
  part(-0.8, -0.4, -1.1, 0.8, 0.12, 1.1, WOOD);
  for (const [y, z] of [[0.57, -0.5], [0.57, 0.5], [1.4, 0]] as const) {
    const r = 0.45 * u;
    drum(site, -0.6 * u, 0.6 * u, y * u, z * u, r, wood, CUT);
    for (const x of [-0.45, 0.35]) {
      drum(site, x * u, (x + 0.1) * u, y * u, z * u, r * 1.06, BLACK);
    }
  }
  for (let i = 0; i < 3; i++) {
    const x = 1.4 + (i % 2) * 0.3, z = (i - 1) * 0.8;
    part(x - 0.4, -0.2, z - 0.3, x + 0.4, 0.5, z + 0.3, CUT);
    b.lathe(
      at(x * u, 0.48 * u, z * u),
      DOME,
      0.33 * u,
      0.22 * u,
      6,
      grapes[i % grapes.length]!,
    );
  }
};

/** A little tractor with big back wheels. */
export const tractor = (paint: Vec3, hub: Vec3): Shape => (site) => {
  const { b, at } = site;
  const u = site.size / 4;
  const part = parts(site);
  part(-0.4, 0.5, -1.6, 0.4, 1.2, 0.2, paint); // the bonnet
  part(-0.42, 0.55, -1.65, 0.42, 1.1, -1.58, BLACK); // the grille
  part(-0.5, 0.4, 0.1, 0.5, 1.4, 0.9, paint);
  part(-0.28, 1.4, 0.35, 0.28, 1.55, 0.85, BLACK); // the seat
  b.beam(
    at(0.2 * u, 1.1 * u, -1.2 * u),
    at(0.2 * u, 1.9 * u, -1.2 * u),
    0.12 * u,
    BLACK,
  );
  b.beam(at(0, 1.2 * u, -0.1 * u), at(0, 1.75 * u, 0.15 * u), 0.06 * u, BLACK);
  b.beam(
    at(-0.2 * u, 1.75 * u, 0.15 * u),
    at(0.2 * u, 1.75 * u, 0.15 * u),
    0.06 * u,
    BLACK,
  );
  for (const side of [-1, 1]) {
    // From the inside out on the left, so that x always grows.
    const pair = (
      inner: number,
      outer: number,
      y: number,
      z: number,
      r: number,
    ) =>
      wheel(
        site,
        Math.min(side * inner, side * outer) * u,
        Math.max(side * inner, side * outer) * u,
        y * u,
        z * u,
        r * u,
        hub,
      );
    pair(0.55, 1.05, 0.9, 0.6, 0.95);
    pair(0.45, 0.75, 0.45, -1.2, 0.5);
  }
};

/** A Vespa on its stand. */
export const vespa = (paint: Vec3): Shape => (site) => {
  const { b, at } = site;
  const u = site.size / 4;
  const part = parts(site);
  for (const z of [-0.95, 0.9]) {
    wheel(site, -0.1 * u, 0.1 * u, 0.35 * u, z * u, 0.35 * u, WHITE);
  }
  part(-0.38, 0.4, 0.1, 0.38, 1, 1.15, paint); // the round back
  part(-0.25, 0.3, -0.6, 0.25, 0.48, 0.2, paint); // the floor
  part(-0.32, 0.3, -0.78, 0.32, 1.35, -0.6, paint); // the leg shield
  part(-0.12, 0.55, -1.1, 0.12, 0.8, -0.78, paint); // the mudguard
  part(-0.22, 1, 0.2, 0.22, 1.14, 0.95, mix(paint, BLACK, 0.7)); // the seat
  b.beam(at(0, 1.3 * u, -0.7 * u), at(0, 1.6 * u, -0.72 * u), 0.12 * u, paint);
  b.beam(
    at(-0.42 * u, 1.6 * u, -0.72 * u),
    at(0.42 * u, 1.6 * u, -0.72 * u),
    0.07 * u,
    BLACK,
  );
  b.lathe(at(0, 1.5 * u, -0.82 * u), DOT, 0.12 * u, 0.12 * u, 6, [
    1.2,
    1.1,
    0.8,
  ]);
};

/** Round bales of hay. */
export const bales = (hay: Vec3): Shape => (site) => {
  const u = site.size / 4;
  for (let i = 0; i < 3; i++) {
    const x = (i % 2) * 0.7 * u, z = (i - 1) * 1.35 * u, y = 0.6 * u;
    drum(
      site,
      x - 0.6 * u,
      x + 0.6 * u,
      y,
      z,
      0.65 * u,
      hay,
      mix(hay, WHITE, 0.25),
    );
    drum(site, x - 0.62 * u, x + 0.62 * u, y, z, 0.3 * u, mix(hay, WOOD, 0.35));
  }
};

/** Dried sunflowers with bowed heads. */
export const sunflowers =
  (stem: Vec3, seeds: Vec3, petal: Vec3): Shape => (site) => {
    const { b, size, on } = site;
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, r = size * 0.55 * Math.sqrt(i / 12);
      const foot = on(Math.cos(a) * r, -0.2, Math.sin(a) * r);
      const h = 1.6 + 0.3 * (i % 3);
      b.lathe(foot, CONE, 0.05, h, 3, stem);
      b.lathe(
        raise(foot, h - 0.1),
        SUNFLOWER,
        0.26,
        0.2,
        7,
        seeds,
        petal,
        true,
      );
    }
  };

/** A stone well with a tiled roof and a bucket. */
export const well = (stone: Vec3, tile: Vec3): Shape => (site) => {
  const { b, at } = site;
  const u = site.size / 4;
  const p = (x: number, y: number) => at(x * u, y * u, 0);
  b.lathe(
    at(0, -0.4, 0),
    [1, 0, 1, 1, 0.75, 1, 0.75, 0.6, 0, 0.6],
    0.75 * u,
    0.9 * u + 0.4,
    8,
    stone,
    mix(stone, WHITE, 0.3),
    true,
  );
  b.lathe(
    at(0, 0.52 * u, 0),
    [0.75, 0, 0, 0],
    0.75 * u,
    1,
    8,
    WELL_WATER,
    undefined,
    true,
  );
  for (const x of [-0.8, 0.8]) b.beam(p(x, 0.5), p(x, 2), 0.12 * u, WOOD);
  b.beam(p(-0.85, 1.75), p(0.85, 1.75), 0.08 * u, WOOD);
  roof(b, at, 1.95 * u, 1.05 * u, 0.6 * u, 0.45 * u, tile, 0);
  b.beam(p(0.2, 1.75), p(0.2, 1.3), 0.02 * u, CUT);
  b.lathe(p(0.2, 1.1), [0.8, 0, 1, 1], 0.15 * u, 0.22 * u, 6, WOOD);
};

/** A vine pergola over a wine-tasting table, with bunting and a crowd. */
export const pergola =
  (leaves: Colors, grape: Vec3, festive: Festive): Shape => (site) => {
    const { b, at } = site;
    const u = site.size / 4;
    const p = (x: number, y: number, z: number) => at(x * u, y * u, z * u);
    for (const x of [-1.6, 1.6]) {
      for (const z of [-1, 1]) {
        b.beam(p(x, -0.3, z), p(x, 2.2, z), 0.12 * u, WOOD);
      }
    }
    for (const z of [-1, 1]) {
      b.beam(p(-1.8, 2.2, z), p(1.8, 2.2, z), 0.12 * u, WOOD);
    }
    for (let i = 0; i < 6; i++) {
      const x = -1.5 + i * 0.6;
      b.beam(
        p(x, 2.32, -1.2),
        p(x, 2.32, 1.2),
        0.3 * u,
        leaves[i % leaves.length]!,
      );
      b.lathe(
        p(x + 0.3, 2.05, (i % 3 - 1) * 0.6),
        DOT,
        0.1 * u,
        0.18 * u,
        4,
        grape,
      );
    }
    parts(site)(-1.1, -0.2, -0.35, 1.1, 0.75, 0.35, WHITE); // the tablecloth
    for (const x of [-0.7, 0, 0.6]) {
      b.lathe(p(x, 0.75, 0), BOTTLE, 0.07 * u, 0.4 * u, 5, x ? GLASS : WINE);
      b.lathe(
        p(x + 0.25, 0.75, -0.15),
        [0.3, 0, 1, 0.5, 1, 1],
        0.05 * u,
        0.12 * u,
        5,
        WINE,
      );
    }
    bunting(b, p(-1.6, 2.05, -1), p(1.6, 2.05, -1), festive.flag);
    for (let i = 0; i < 3; i++) {
      drawPerson(
        b,
        (x, y, z) => at((i - 1) * 0.9 * u + x, y, 0.75 * u + z),
        1.6 + 0.1 * i,
        (site.variant * 7 + i * 0.37) % 1,
        festive,
        i !== 1,
      );
    }
  };

/** A hilltop village of tiled houses round a bell tower. */
export const village =
  (hill: Vec3, walls: Colors, tile: Vec3): Shape => (site) => {
    const { b, at } = site;
    const u = site.size / 4;
    const part = parts(site);
    const H = 1.2; // the hilltop
    b.lathe(
      at(0, -0.6, 0),
      [1, 0, 0.8, 0.6, 0.55, 1, 0, 1],
      2.2 * u,
      H * u + 0.6,
      8,
      hill,
      mix(hill, WHITE, 0.2),
      true,
    );
    for (
      const [x, z, w, h] of [
        [-0.85, -0.2, 0.42, 0.7],
        [0.85, -0.3, 0.38, 0.9],
        [0.4, 0.75, 0.45, 0.6],
        [-0.55, 0.7, 0.35, 0.8],
      ] as const
    ) {
      const wall = walls[Math.floor((x + z + 2) * 3) % walls.length]!;
      part(x - w, H - 0.6, z - w * 0.8, x + w, H + h, z + w * 0.8, wall);
      roof(
        b,
        (a, y, c) => at(a + x * u, y, c + z * u),
        (H + h) * u,
        (w + 0.08) * u,
        (w * 0.8 + 0.08) * u,
        0.3 * u,
        tile,
        0,
      );
      part(
        x - 0.1,
        H + h * 0.4,
        z - w * 0.8 - 0.03,
        x + 0.1,
        H + h * 0.75,
        z - w * 0.8,
        SHADOW,
      );
    }
    const top = H + 2.4;
    part(-0.25, H - 0.6, -0.25, 0.25, top, 0.25, walls[0]!);
    part(-0.12, top - 0.6, -0.27, 0.12, top - 0.15, 0.27, SHADOW);
    part(-0.27, top - 0.6, -0.12, 0.27, top - 0.15, 0.12, SHADOW);
    roof(b, at, top * u, 0.33 * u, 0.33 * u, 0.5 * u, tile, 0);
  };

/** Two rows of cypresses along a white road. */
export const avenue = (tree: Shape, road: Vec3): Shape => (site) => {
  const { b, size, on } = site;
  const corner = (x: number, z: number) => on(x * size * 0.22, 0.05, z * size);
  b.face([corner(1, -1), corner(-1, -1), corner(-1, 1), corner(1, 1)], road);
  for (const x of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      tree(moved(site, x * size * 0.38, (i - 1.5) * size * 0.6, size * 2.2));
    }
  }
};

/** A small chapel with a bell gable, and a cypress beside it. */
export const chapel =
  (wall: Vec3, tile: Vec3, bell: Vec3, tree: Shape): Shape => (site) => {
    const { b, at } = site;
    const u = site.size / 4;
    const part = parts(site);
    part(-1.4, -0.6, -1, 1.4, 1.6, 1, wall);
    roof(b, at, 1.6 * u, 1.6 * u, 1.15 * u, 0.8 * u, tile, 0);
    part(-0.3, -0.1, -1.04, 0.3, 1.1, -1, SHADOW);
    part(-0.15, 1.25, -1.04, 0.15, 1.45, -1, SHADOW);
    part(-0.35, 1.9, -0.15, 0.35, 3, 0.15, wall);
    part(-0.18, 2.3, -0.17, 0.18, 2.75, 0.17, SHADOW);
    b.lathe(
      at(0, 2.35 * u, -0.2 * u),
      [1, 0, 0.6, 0.5, 0.4, 1],
      0.13 * u,
      0.32 * u,
      6,
      bell,
    );
    part(-0.04, 3, -0.04, 0.04, 3.5, 0.04, WOOD);
    part(-0.15, 3.25, -0.04, 0.15, 3.33, 0.04, WOOD);
    tree(moved(site, 2.2 * u, 0.5 * u, site.size * 1.5));
  };

/** A giant snail creeping along a dry stone wall. */
export const snail =
  (stone: Vec3, shell: Vec3, body: Vec3): Shape => (site) => {
    const { b, at } = site;
    const u = site.size / 4;
    const part = parts(site);
    part(-2, -0.6, -0.35, 2, 0.9, 0.35, stone);
    for (let i = 0; i < 5; i++) {
      const x = -2 + i * 0.8;
      part(
        x + 0.03,
        0.9,
        -0.4,
        x + 0.77,
        1.1,
        0.4,
        mix(stone, WHITE, (i % 2) * 0.2),
      );
    }
    const top = 1.1 * u;
    const p = (x: number, y: number, z = 0) => at(x * u, top + y * u, z * u);
    b.beam(p(-1.2, 0.12), p(0.9, 0.12), 0.3 * u, body);
    b.beam(p(0.8, 0.1), p(1.15, 0.6), 0.28 * u, body);
    for (const z of [-0.08, 0.08]) {
      b.beam(p(1.1, 0.65, z), p(1.3, 1.05, z * 2.5), 0.05 * u, body);
      b.lathe(p(1.3, 1.05, z * 2.5), BALL, 0.07 * u, 0.07 * u, 5, BLACK);
    }
    // The shell: a spiral from the foot, round and inward.
    let last = p(-0.2, 0.15);
    for (let k = 1; k <= 16; k++) {
      const t = k / 16, a = -Math.PI / 2 + t * 2.6 * Math.PI;
      const r = 0.8 * (1 - 0.8 * t);
      const next = p(-0.2 + Math.cos(a) * r, 0.95 + Math.sin(a) * r);
      b.beam(
        last,
        next,
        (0.5 - 0.3 * t) * u,
        k % 2 ? shell : mix(shell, WHITE, 0.35),
      );
      last = next;
    }
  };
