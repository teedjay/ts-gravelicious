// Shapes for the Japanese spring: cherry blossom, shrines and temples. The
// buildings share one curved roof.
import { type Builder, mix, type Vec3 } from "./builder.ts";
import {
  BALL,
  box,
  DOME,
  DOT,
  pick,
  puddle,
  raise,
  random,
  type Shape,
  type Site,
  spike,
  STONE,
  tint,
  trunk,
  WHITE,
} from "./shapes.ts";

type Colors = readonly Vec3[];
/** Maps (right, up, forward) to the world, without mirroring. */
export type At = (x: number, y: number, z: number) => Vec3;

const INK: Vec3 = [0.12, 0.1, 0.11];
const GRANITE: Vec3 = [0.64, 0.63, 0.6];
const LIGHT: Vec3 = [1.2, 1, 0.6]; // paper glowing in a lantern
const POST = [1, 0, 1, 1, 0, 1]; // a prism with a lid
const CAP = [0, 0, 1, 0, 0.75, 0.6, 0, 1];

/** The same site, moved and resized: for a shape that stands beside another. */
export const moved = (
  site: Site,
  x: number,
  z: number,
  size = site.size,
): Site => {
  const center = site.on(x, 0, z);
  const up = center[1] - site.center[1];
  return {
    ...site,
    size,
    center,
    at: (a, y, c) => site.at(x + a, up + y, z + c),
    on: (a, y, c) => site.on(x + a, y, z + c),
  };
};

/**
 * A hipped roof that sweeps up to the ridge and turns up at the corners, from
 * the eaves at height y (half width w, half depth d) to h higher.
 */
export function roof(
  b: Builder,
  at: At,
  y: number,
  w: number,
  d: number,
  h: number,
  color: Vec3,
  lift = h * 0.3,
): void {
  const ridge = Math.max(0.12, 1 - 0.9 * d / w);
  // Eight points counter-clockwise seen from above; the corners are odd.
  const ring = (s: number, depth: number, up: number, curl: number) =>
    [[1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1]]
      .map(([x, z], i) =>
        at(x! * w * s, y + up + (i % 2) * curl, z! * d * depth)
      );
  const rings = [
    ring(1, 1, 0, lift),
    ring((1 + ridge) / 2, 0.5, h * 0.3, lift * 0.3),
    ring(ridge, 0.06, h, 0),
  ];
  for (let k = 0; k < 2; k++) {
    const o = rings[k]!, n = rings[k + 1]!;
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      b.face([o[i]!, o[j]!, n[j]!, n[i]!], color);
    }
  }
  const top = rings[2]!;
  b.face([top[1]!, top[3]!, top[5]!, top[7]!], color);
  const under = (x: number, z: number) => at(x * w, y, z * d);
  b.face(
    [under(1, 1), under(-1, 1), under(-1, -1), under(1, -1)],
    mix(color, INK, 0.5),
  );
}

/** Two posts, a tie beam, and a lintel under a black curved cap. */
export function torii(
  b: Builder,
  at: At,
  span: number,
  height: number,
  post: number,
  color: Vec3,
): void {
  const half = span / 2;
  for (const side of [-1, 1]) {
    b.beam(
      at(side * half, -1, 0),
      at(side * half * 0.96, height, 0),
      post,
      color,
    );
  }
  const bar = (y: number, reach: number, width: number) =>
    b.beam(at(-half - reach, y, 0), at(half + reach, y, 0), width, color);
  bar(height * 0.8, post * 1.5, post * 0.7);
  bar(height, post * 2, post * 0.8);
  b.beam(at(0, height * 0.8, 0), at(0, height, 0), post * 0.5, color);
  roof(b, at, height + post * 0.4, half + post * 3, post * 0.6, post, INK);
}

// Trees: `size` tall.

/** Pink clouds of blossom on spreading limbs. */
export const sakura = (bark: Vec3, colors: Colors): Shape => (site) => {
  const { b, size, at } = site;
  const color = tint(site, colors);
  trunk(site, 0.45, bark);
  const turn = random(site, 3) * 6;
  for (let i = 0; i < 4; i++) {
    const a = turn + i * 1.9, o = i ? size * 0.24 : 0;
    const end = at(Math.cos(a) * o, size * (i ? 0.58 : 0.72), Math.sin(a) * o);
    if (i) spike(b, at(0, size * 0.3, 0), end, size * 0.03, bark);
    b.lathe(
      end,
      BALL,
      size * (i ? 0.17 : 0.2),
      size * 0.12,
      6,
      mix(color, WHITE, 0.1 * i),
      mix(color, WHITE, 0.45),
    );
  }
};

/** A dome of blossom with strands hanging to the ground. */
export const weeping = (bark: Vec3, colors: Colors): Shape => (site) => {
  const { b, size, at } = site;
  const color = tint(site, colors);
  trunk(site, 0.8, bark);
  b.lathe(
    at(0, size * 0.7, 0),
    DOME,
    size * 0.2,
    size * 0.22,
    6,
    color,
    mix(color, WHITE, 0.4),
  );
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + random(site, 4) * 6;
    const x = Math.cos(a) * size * 0.18, z = Math.sin(a) * size * 0.18;
    spike(
      b,
      at(x, size * 0.76, z),
      at(x * 1.35, size * (0.2 + 0.12 * (i % 3)), z * 1.35),
      size * 0.06,
      mix(color, WHITE, 0.15 * (i % 3)),
      true,
    );
  }
};

/** A crooked trunk with flat clouds of needles, pruned as in a garden. */
export const cloudPine = (bark: Vec3, colors: Colors): Shape => (site) => {
  const { b, size, at } = site;
  const color = tint(site, colors);
  const lean = (random(site, 5) - 0.5) * size * 0.3;
  spike(b, at(0, -0.5, 0), at(lean, size * 0.85, 0), size * 0.045, bark);
  for (let i = 0; i < 4; i++) {
    const a = i * 2.2 + random(site, 6) * 6;
    const t = (i + 1) / 5, o = i === 3 ? 0 : size * 0.2 * (1 - t * 0.5);
    const pad = at(
      lean * t + Math.cos(a) * o,
      size * (0.35 + 0.15 * i),
      Math.sin(a) * o,
    );
    if (o) {
      spike(
        b,
        at(lean * t, size * (0.3 + 0.15 * i), 0),
        pad,
        size * 0.02,
        bark,
      );
    }
    b.lathe(
      pad,
      BALL,
      size * (0.15 - 0.02 * i),
      size * 0.045,
      6,
      color,
      mix(color, WHITE, 0.2),
    );
  }
};

/** A low, wide crown: fresh green, or red. */
export const maple = (bark: Vec3, colors: Colors): Shape => (site) => {
  const { b, size, at } = site;
  const color = pick(site, colors, 1);
  trunk(site, 0.5, bark);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + random(site, 3) * 6, o = i ? size * 0.13 : 0;
    b.lathe(
      at(Math.cos(a) * o, size * (0.5 + 0.1 * (i % 2)), Math.sin(a) * o),
      BALL,
      size * (i ? 0.15 : 0.2),
      size * 0.1,
      6,
      mix(color, WHITE, 0.08 * i),
      mix(color, WHITE, 0.3),
    );
  }
};

/** A clump of culms, each with a feathery top. */
export const bamboo = (colors: Colors): Shape => (site) => {
  const { b, size, at } = site;
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + site.variant * 9, o = size * 0.05 * Math.sqrt(i + 1);
    const color = colors[i % colors.length]!;
    const h = size * (0.75 + 0.25 * random(site, i + 2));
    const top = at(Math.cos(a) * o * 2, h, Math.sin(a) * o * 2);
    spike(
      b,
      at(Math.cos(a) * o, -0.3, Math.sin(a) * o),
      top,
      size * 0.012,
      color,
    );
    b.lathe(
      raise(top, -size * 0.1),
      DOT,
      size * 0.07,
      size * 0.14,
      5,
      mix(color, [0.3, 0.6, 0.2], 0.6),
    );
  }
};

// Landmarks: `size` is 3 to 5 m.

/** A stone lantern with a glowing fire box. */
function lantern({ b, on }: Site, x: number, z: number, s: number): void {
  const foot = on(x, 0, z);
  const up = (y: number) => raise(foot, y * s);
  b.lathe(up(-0.3), POST, 0.4 * s, 0.5 * s, 6, GRANITE, undefined, true);
  b.lathe(up(0.2), POST, 0.13 * s, s, 6, GRANITE, undefined, true);
  b.lathe(up(1.2), POST, 0.35 * s, 0.15 * s, 6, GRANITE, undefined, true);
  b.lathe(up(1.35), POST, 0.22 * s, 0.4 * s, 4, LIGHT, undefined, true);
  b.cone(up(1.75), 0.5 * s, 0.4 * s, 6, GRANITE);
  b.lathe(up(2.1), DOT, 0.1 * s, 0.1 * s, 5, GRANITE);
}

export const lanterns: Shape = (site) => {
  for (const x of [-0.3, 0.3]) lantern(site, x * site.size, 0, site.size * 0.4);
};

/** Small stone figures with red bibs and caps. */
export const jizo = (red: Vec3): Shape => (site) => {
  const { b, size, on } = site;
  for (let i = 0; i < 3; i++) {
    const s = size * (0.2 - 0.02 * (i % 2));
    const foot = on((i - 1) * size * 0.3, 0, (i % 2) * size * 0.1);
    b.lathe(raise(foot, -0.2), STONE, s * 0.45, s * 1.1 + 0.2, 7, GRANITE);
    const head = raise(foot, s * 1.25);
    b.lathe(head, BALL, s * 0.3, s * 0.3, 7, mix(GRANITE, WHITE, 0.15));
    b.cone(raise(foot, s * 0.6), s * 0.55, s * 0.55, 7, red);
    b.lathe(raise(head, s * 0.15), DOME, s * 0.31, s * 0.18, 7, red);
  }
};

/** A teahouse, with a red bench under a red parasol out front. */
export const teahouse =
  (wall: Vec3, thatch: Vec3, red: Vec3, curtain: Vec3): Shape => (site) => {
    const { b, at } = site;
    const u = site.size / 4;
    const part = (low: Vec3, high: Vec3, color: Vec3) =>
      box(
        site,
        [low[0] * u, low[1] * u, low[2] * u],
        [high[0] * u, high[1] * u, high[2] * u],
        color,
      );
    part([-1.4, -0.3, -1], [1.4, 0.3, 1], GRANITE);
    part([-1.2, 0.3, -0.8], [1.2, 1.9, 0.8], wall);
    part([-0.6, 0.3, -0.85], [0.6, 1.5, -0.8], INK);
    part([-0.6, 1.1, -0.88], [0.6, 1.5, -0.85], curtain);
    roof(b, at, 1.85 * u, 1.6 * u, 1.2 * u, 1.3 * u, thatch);
    part([-1.3, -0.2, -2.1], [0.3, 0.45, -1.5], red);
    b.beam(
      at(-0.5 * u, -0.5, -1.8 * u),
      at(-0.4 * u, 2.3 * u, -1.8 * u),
      0.07,
      INK,
    );
    b.lathe(
      at(-0.4 * u, 1.9 * u, -1.8 * u),
      CAP,
      1.3 * u,
      0.6 * u,
      10,
      mix(red, INK, 0.3),
      red,
      true,
    );
  };

/** An arched red bridge over a pond. */
export const bridge = (red: Vec3, pond: Vec3): Shape => (site) => {
  const { b, size, at } = site;
  puddle(site, 0, size * 0.6, pond);
  const half = size * 0.75, w = 0.7, rise = size * 0.25;
  const point = (k: number, z: number, up: number): Vec3 => {
    const t = k / 4 - 1;
    return at(t * half, rise * (1 - t * t) + up, z);
  };
  const deck = mix(red, INK, 0.25);
  for (let k = 0; k < 8; k++) {
    const top = (i: number, z: number) => point(i, z, 0);
    const low = (i: number, z: number) => point(i, z, -0.25);
    const l = k + 1;
    b.face([top(k, w), top(l, w), top(l, -w), top(k, -w)], deck);
    b.face([low(k, -w), low(l, -w), low(l, w), low(k, w)], red);
    b.face([top(k, w), low(k, w), low(l, w), top(l, w)], red);
    b.face([top(l, -w), low(l, -w), low(k, -w), top(k, -w)], red);
  }
  for (const z of [-w, w]) {
    for (let k = 0; k <= 8; k += 2) {
      b.beam(point(k, z, -0.2), point(k, z, 0.9), 0.12, red);
      if (k < 8) b.beam(point(k, z, 0.8), point(k + 2, z, 0.8), 0.09, red);
    }
  }
};

/** A blue picnic tarp under a cherry tree, set with lunch boxes. */
export const hanami = (tarp: Vec3, tree: Shape): Shape => (site) => {
  const { b, size, at, on } = site;
  const corner = (x: number, z: number) =>
    on(x * size * 0.4, 0.06, z * size * 0.3 - size * 0.2);
  b.face([corner(1, -1), corner(-1, -1), corner(-1, 1), corner(1, 1)], tarp);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * size * 0.2, z = -size * 0.2 + (i % 2) * 0.4;
    box(
      site,
      [x - 0.25, 0, z - 0.2],
      [x + 0.25, 0.16, z + 0.2],
      i % 2 ? INK : [0.8, 0.12, 0.1],
    );
  }
  b.lathe(
    at(size * 0.25, 0, -size * 0.35),
    [1, 0, 1, 0.7, 0.4, 0.85, 0.4, 1],
    0.09,
    0.4,
    5,
    [0.3, 0.6, 0.4],
  );
  tree(moved(site, 0, size * 0.45, size * 2.2));
};

/** A five-storied pagoda. */
export const pagoda =
  (wall: Vec3, tile: Vec3, spire: Vec3): Shape => (site) => {
    const { b, at } = site;
    const u = site.size / 4;
    box(
      site,
      [-1.1 * u, -0.6, -1.1 * u],
      [1.1 * u, 0.25 * u, 1.1 * u],
      GRANITE,
    );
    let y = 0.25 * u;
    for (let i = 0; i < 5; i++) {
      const w = u * (0.75 - 0.08 * i), h = u * (i ? 0.75 : 1.1);
      box(site, [-w, y, -w], [w, y + h, w], wall);
      roof(b, at, y + h * 0.85, w + 0.55 * u, w + 0.55 * u, 0.45 * u, tile);
      y += h;
    }
    b.beam(at(0, y - 0.2 * u, 0), at(0, y + 1.6 * u, 0), 0.1 * u, spire);
    for (let i = 0; i < 5; i++) {
      b.lathe(
        at(0, y + (0.3 + 0.2 * i) * u, 0),
        DOT,
        0.18 * u,
        0.05 * u,
        6,
        spire,
      );
    }
  };

/** A temple hall on a stone base, with red pillars along the front. */
export const temple =
  (wall: Vec3, pillar: Vec3, tile: Vec3): Shape => (site) => {
    const u = site.size / 4;
    const part = (
      x: number,
      y: number,
      z: number,
      X: number,
      Y: number,
      Z: number,
      color: Vec3,
    ) => box(site, [x * u, y * u, z * u], [X * u, Y * u, Z * u], color);
    part(-1.9, -0.3, -1.3, 1.9, 0.35, 1.3, GRANITE);
    part(-0.6, -0.3, -1.7, 0.6, 0.18, -1.3, GRANITE); // the steps
    part(-1.5, 0.35, -0.9, 1.5, 1.6, 0.9, wall);
    part(-0.5, 0.35, -0.93, 0.5, 1.3, -0.9, INK);
    for (let i = 0; i < 6; i++) {
      const x = -1.5 + i * 0.6;
      part(x - 0.07, 0.35, -1.05, x + 0.07, 1.6, -0.95, pillar);
    }
    part(-1.6, 1.45, -1.07, 1.6, 1.65, -0.9, pillar);
    roof(site.b, site.at, 1.6 * u, 2.2 * u, 1.5 * u, 1.3 * u, tile);
  };

/** A small shrine on a stone, with its own torii. */
export const shrine = (wood: Vec3, tile: Vec3, red: Vec3): Shape => (site) => {
  const { b, at } = site;
  const u = site.size / 4;
  box(site, [-0.6 * u, -0.6, -0.5 * u], [0.6 * u, 0.5 * u, 0.5 * u], GRANITE);
  box(site, [-0.45 * u, 0.5 * u, -0.4 * u], [0.45 * u, 1.3 * u, 0.4 * u], wood);
  box(site, [-0.3 * u, 0.6 * u, -0.43 * u], [0.3 * u, 1.1 * u, -0.4 * u], INK);
  roof(b, at, 1.25 * u, 0.75 * u, 0.7 * u, 0.6 * u, tile);
  torii(b, (x, y, z) => at(x, y, z - 1.6 * u), 1.4 * u, 1.6 * u, 0.12 * u, red);
};

/** A tunnel of torii. */
export const toriiRow = (red: Vec3): Shape => (site) => {
  const u = site.size / 4;
  for (let i = 0; i < 5; i++) {
    const z = (i - 2) * 0.55 * u;
    torii(
      site.b,
      (x, y, c) => site.at(x, y, z + c),
      1.3 * u,
      2.2 * u,
      0.12 * u,
      red,
    );
  }
};

/** A white fox with a red bib, sitting on a stone. */
function fox(site: Site, x: number, s: number, red: Vec3): void {
  const { b, at } = site;
  box(
    site,
    [x - 0.35 * s, -0.6, -0.35 * s],
    [x + 0.35 * s, 0.6 * s, 0.35 * s],
    GRANITE,
  );
  const y = 0.6 * s;
  b.lathe(at(x, y, 0), STONE, 0.25 * s, 0.75 * s, 7, WHITE);
  b.beam(
    at(x, y + 0.75 * s, 0.05 * s),
    at(x, y + 0.8 * s, -0.22 * s),
    0.2 * s,
    WHITE,
  );
  b.beam(
    at(x, y + 0.77 * s, -0.22 * s),
    at(x, y + 0.74 * s, -0.4 * s),
    0.1 * s,
    WHITE,
  );
  for (const side of [-1, 1]) {
    spike(
      b,
      at(x + side * 0.07 * s, y + 0.88 * s, 0),
      at(x + side * 0.1 * s, y + 1.1 * s, 0.02 * s),
      0.04 * s,
      WHITE,
    );
  }
  b.beam(
    at(x, y + 0.05 * s, 0.25 * s),
    at(x, y + 0.6 * s, 0.35 * s),
    0.14 * s,
    WHITE,
  );
  b.cone(at(x, y + 0.4 * s, 0), 0.25 * s, 0.32 * s, 6, red);
}

/** Two shrine foxes and a jolly tanuki in a straw hat. */
export const statues = (red: Vec3, fur: Vec3, straw: Vec3): Shape => (site) => {
  const { b, size, at } = site;
  const s = size * 0.3;
  fox(site, -size * 0.4, s, red);
  fox(site, size * 0.4, s, red);
  const y = -0.1;
  b.lathe(at(0, y + 0.4 * s, 0.1 * s), BALL, 0.4 * s, 0.4 * s, 8, fur);
  b.lathe(
    at(0, y + 0.35 * s, -0.12 * s),
    BALL,
    0.3 * s,
    0.3 * s,
    7,
    mix(fur, WHITE, 0.6),
  );
  b.lathe(at(0, y + 0.95 * s, 0.05 * s), BALL, 0.22 * s, 0.22 * s, 7, fur);
  for (const side of [-1, 1]) {
    b.beam(
      at(side * 0.08 * s, y + 0.98 * s, -0.15 * s),
      at(side * 0.08 * s, y + 0.98 * s, -0.18 * s),
      0.07 * s,
      INK,
    );
  }
  b.lathe(
    at(0, y + 1.08 * s, 0.05 * s),
    CAP,
    0.36 * s,
    0.2 * s,
    8,
    straw,
    straw,
    true,
  );
  b.lathe(
    at(0.42 * s, y, -0.1 * s),
    [1, 0, 1, 0.7, 0.4, 0.85, 0.4, 1],
    0.1 * s,
    0.45 * s,
    5,
    straw,
  );
};

/** A torii on its own, with a lantern on either side. */
export const shrineGate = (red: Vec3): Shape => (site) => {
  const { size } = site;
  torii(site.b, site.at, size * 0.55, size * 0.8, size * 0.05, red);
  for (const x of [-0.45, 0.45]) {
    lantern(site, x * size, -size * 0.3, size * 0.22);
  }
};
