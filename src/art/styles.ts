// The scenery styles: palettes, and which shapes grow where.
import type { Theme } from "../contracts.ts";
import type { Vec3 } from "./builder.ts";
import type { Festive } from "./people.ts";
import * as s from "./shapes.ts";
import * as j from "./spring.ts";
import * as a from "./autumn.ts";

/** On the bare mountain, and in the forest. */
export type Zones<T> = readonly [T, T];
type Shapes = Zones<readonly s.Shape[]>;

export interface Scenery {
  readonly name: string;
  readonly theme: Theme;
  readonly gravel: Vec3;
  readonly center: Vec3; // between the wheel tracks of the gravel
  readonly dirt: Vec3;
  readonly verge: Zones<Vec3>;
  readonly ground: Zones<Vec3>;
  readonly patch: Zones<Vec3>; // mixed into the ground
  readonly tree: Shapes;
  readonly bush: Shapes;
  readonly tuft: Shapes;
  readonly rock: Shapes;
  readonly landmarks: Shapes;
  readonly pole: s.Shape;
  readonly festive: Festive;
}

const WHITE: Vec3 = [1, 0.98, 0.92];
const RED: Vec3 = [0.92, 0.16, 0.12];
const BARK: Vec3 = [0.4, 0.26, 0.18];

const fjell = (): Scenery => {
  const GRANITE: Vec3 = [0.5, 0.54, 0.62];
  const PALE: Vec3 = [0.72, 0.76, 0.82];
  const MOSS: Vec3 = [0.4, 0.62, 0.16];
  const SPRUCE: Vec3 = [0.06, 0.38, 0.26];
  const PINE: Vec3 = [0.16, 0.46, 0.2];
  const LEAF: Vec3 = [0.38, 0.68, 0.14];
  const LIME: Vec3 = [0.6, 0.8, 0.2];
  const HEATHER: Vec3 = [0.72, 0.28, 0.62];
  const BLUE: Vec3 = [0.18, 0.26, 0.8];
  const GRASS: Vec3 = [0.36, 0.7, 0.18];
  const spruce = s.spruce([SPRUCE, [0.08, 0.42, 0.2]], MOSS, 3, 0.205);
  const slender = s.spruce([[0.05, 0.34, 0.3]], [0.2, 0.6, 0.4], 3, 0.17);
  const pine = s.pine([0.82, 0.42, 0.2], [PINE, [0.2, 0.52, 0.26]]);
  const birch = s.birch([LEAF, LIME]);
  const rowan = s.round(BARK, [LEAF, [0.26, 0.58, 0.16]], 3);
  const blueberry = s.dome([0.18, 0.46, 0.16], MOSS, BLUE, true);
  const heather = s.dome([0.4, 0.3, 0.3], HEATHER, [0.95, 0.55, 0.85], true);
  const meadow = s.flowers(
    [[1, 0.85, 0.15], WHITE, [0.95, 0.35, 0.6]],
    0.13,
    0.07,
  );
  const bells = s.flowers([[0.4, 0.4, 1], [0.6, 0.35, 0.95]], 0.09, 0.22);
  return {
    name: "Norwegian summer",
    theme: "summer",
    gravel: [0.88, 0.8, 0.67],
    center: [0.68, 0.7, 0.42],
    dirt: [0.52, 0.31, 0.18],
    verge: [[0.56, 0.68, 0.26], [0.36, 0.66, 0.2]],
    ground: [[0.48, 0.64, 0.24], [0.2, 0.48, 0.18]],
    patch: [[0.78, 0.46, 0.6], [0.38, 0.6, 0.16]],
    tree: [[birch, spruce, birch, slender], [
      spruce,
      birch,
      pine,
      slender,
      rowan,
    ]],
    bush: [
      [
        heather,
        s.juniper([0.16, 0.42, 0.3], [0.4, 0.64, 0.4]),
        blueberry,
        s.thicket([[0.5, 0.62, 0.4], LIME], true),
      ],
      [
        blueberry,
        s.fern([0.22, 0.58, 0.16], LIME),
        s.thicket([LEAF, GRASS], true),
      ],
    ],
    tuft: [
      [
        s.cushion([0.5, 0.26, 0.4], HEATHER, [1, 0.6, 0.9]),
        s.grass([0.66, 0.66, 0.25], [0.85, 0.8, 0.4]),
        s.flowers([WHITE], 0.13, 0.13),
        meadow,
      ],
      [
        s.grass(GRASS, LIME),
        meadow,
        s.cushion([0.16, 0.44, 0.16], MOSS, BLUE),
        bells,
      ],
    ],
    rock: [
      [s.boulder(GRANITE, PALE), s.slab(GRANITE, [0.78, 0.8, 0.5])],
      [s.boulder(GRANITE, MOSS), s.slab(GRANITE, MOSS)],
    ],
    landmarks: [
      [
        s.cairn([GRANITE, PALE]),
        s.sheep([WHITE]),
        s.snowfield(GRANITE),
        s.sign([0.95, 0.8, 0.5], RED),
        s.boulders(GRANITE, PALE, true),
        s.waterfall(GRANITE, PALE),
        s.cabin(RED, MOSS, WHITE, [1, 0.85, 0.15]),
      ],
      [
        s.cabin(RED, [0.22, 0.24, 0.3], WHITE, [1, 0.85, 0.15]),
        s.logs([0.82, 0.45, 0.22]),
        s.moose([0.4, 0.24, 0.16], [0.85, 0.68, 0.42]),
        s.stump(BARK, RED),
        s.waterfall(GRANITE, MOSS),
        s.fence([0.66, 0.5, 0.34]),
        s.reeds(GRASS, BARK, [0.15, 0.5, 0.8]),
        s.boulders(GRANITE, MOSS, true),
      ],
    ],
    festive: {
      flag: [[0.86, 0.08, 0.16], WHITE, [0.06, 0.16, 0.5]],
      shirts: [RED, [0.1, 0.5, 0.95], [1, 0.8, 0.1], [0.15, 0.7, 0.35], WHITE],
      fence: [0.66, 0.48, 0.3],
    },
    pole: s.pole(RED, RED, RED, RED, WHITE, RED),
  };
};

const autumn = (): Scenery => {
  const SLATE: Vec3 = [0.36, 0.36, 0.48];
  const LICHEN: Vec3 = [0.85, 0.72, 0.25];
  const GOLD: Vec3 = [1, 0.64, 0.06];
  const AMBER: Vec3 = [0.96, 0.46, 0.06];
  const RUST: Vec3 = [0.8, 0.27, 0.1];
  const CRIMSON: Vec3 = [0.74, 0.1, 0.16];
  const PLUM: Vec3 = [0.5, 0.14, 0.34];
  const STRAW: Vec3 = [0.95, 0.76, 0.36];
  const TEAL: Vec3 = [0.06, 0.32, 0.34];
  const birch = s.birch([GOLD, [1, 0.72, 0.16], AMBER]);
  const aspen = s.flame(BARK, [AMBER, RUST, CRIMSON], GOLD);
  const maple = s.round(BARK, [CRIMSON, RUST, AMBER], 2);
  const larch = s.spruce([[0.9, 0.56, 0.1]], [1, 0.8, 0.3], 4, 0.17);
  const spruce = s.spruce([TEAL], [0.2, 0.5, 0.4], 3, 0.2);
  const berries = s.dome(RUST, CRIMSON, [0.15, 0.15, 0.6], true);
  const rose = s.thicket([CRIMSON, AMBER, PLUM], true);
  const bracken = s.fern(RUST, GOLD);
  const ling = s.cushion(PLUM, CRIMSON, [1, 0.55, 0.4]);
  const straw = s.grass(STRAW, [1, 0.88, 0.5]);
  return {
    name: "Norwegian autumn",
    theme: "summer",
    gravel: [0.86, 0.82, 0.8],
    center: [0.74, 0.62, 0.42],
    dirt: [0.34, 0.2, 0.2],
    verge: [[0.78, 0.5, 0.16], [0.78, 0.6, 0.16]],
    ground: [[0.66, 0.26, 0.16], [0.6, 0.42, 0.12]],
    patch: [[0.72, 0.46, 0.14], [0.74, 0.32, 0.1]],
    tree: [[birch, larch, aspen], [birch, spruce, maple, larch, aspen]],
    bush: [
      [
        berries,
        s.dome(PLUM, [0.75, 0.25, 0.4], GOLD, true),
        s.juniper(TEAL, [0.35, 0.55, 0.45]),
        s.thicket([AMBER, RUST], true),
      ],
      [rose, bracken, berries],
    ],
    tuft: [
      [
        ling,
        straw,
        s.flowers([WHITE], 0.14, 0.16),
        s.cushion(RUST, AMBER, GOLD),
      ],
      [
        straw,
        s.toadstools(AMBER),
        s.grass(RUST, GOLD),
        s.flowers([PLUM, [0.75, 0.35, 0.85]], 0.1, 0.2),
        ling,
      ],
    ],
    rock: [
      [s.slab(SLATE, LICHEN), s.boulder(SLATE, [0.6, 0.6, 0.72])],
      [s.boulder(SLATE, GOLD), s.slab(SLATE, [0.6, 0.45, 0.2])],
    ],
    landmarks: [
      [
        s.cairn([SLATE, [0.6, 0.6, 0.72], LICHEN]),
        s.sheep([[0.45, 0.32, 0.26], WHITE]),
        s.boulders(SLATE, LICHEN, true),
        s.sign([0.9, 0.62, 0.25], WHITE),
        s.fence([0.5, 0.42, 0.42]),
        s.cabin([0.3, 0.18, 0.16], GOLD, STRAW, CRIMSON),
        s.waterfall(SLATE, RUST),
      ],
      [
        s.fence(BARK, STRAW),
        s.heaps([[1, 0.45, 0.05], AMBER], 9, 0.16, 0.8),
        s.cabin([0.95, 0.66, 0.16], [0.3, 0.2, 0.26], WHITE, CRIMSON),
        s.logs(WHITE),
        s.heaps([STRAW], 4, 0.36, 1.4),
        s.stump(BARK, AMBER),
        s.moose([0.3, 0.17, 0.14], STRAW),
        s.reeds(STRAW, BARK, [0.16, 0.36, 0.6]),
      ],
    ],
    festive: {
      flag: [[0.2, 0.1, 0.4], [1, 0.8, 0.3], [0.95, 0.42, 0.06]],
      shirts: [[0.1, 0.45, 0.6], [0.95, 0.5, 0.1], WHITE, [0.7, 0.12, 0.3]],
      fence: [0.86, 0.8, 0.7],
    },
    pole: s.pole(BARK, WHITE, BARK, WHITE, RED, RED),
  };
};

const storybook = (): Scenery => {
  const PINK: Vec3 = [1, 0.4, 0.66];
  const LILAC: Vec3 = [0.68, 0.48, 1];
  const MINT: Vec3 = [0.26, 0.88, 0.62];
  const SKY: Vec3 = [0.25, 0.68, 1];
  const LEMON: Vec3 = [1, 0.9, 0.3];
  const PEACH: Vec3 = [1, 0.62, 0.38];
  const LIME: Vec3 = [0.6, 0.92, 0.2];
  const CREAM: Vec3 = [1, 0.94, 0.8];
  const GRAPE: Vec3 = [0.44, 0.26, 0.72];
  const COCOA: Vec3 = [0.5, 0.26, 0.22];
  const lollipop = s.lollipop(PINK, [MINT, LIME, SKY], PINK);
  const sweet = s.lollipop(SKY, [PINK, PEACH, LILAC], LEMON);
  const swirl = s.swirl(COCOA, [[0.1, 0.7, 0.58], MINT], LEMON);
  const icecream = s.swirl(COCOA, [PINK, LILAC], CREAM);
  const gumdrop = s.gumdrop(GRAPE, [LIME, [0.16, 0.74, 0.5], SKY], LEMON);
  const cloud = s.round(GRAPE, [MINT, SKY, LILAC, PINK], 3);
  const berry = s.dome([0.12, 0.62, 0.5], MINT, PINK, false);
  const jelly = s.dome(GRAPE, LILAC, LEMON, false);
  const daisies = s.flowers([WHITE, LEMON, PINK], 0.19, 0.08);
  const tulips = s.flowers([PINK, PEACH, LILAC, SKY], 0.13, 0.2);
  return {
    name: "Candy storybook",
    theme: "summer",
    gravel: [1, 0.88, 0.7],
    center: [1, 0.7, 0.66],
    dirt: [0.56, 0.24, 0.26],
    verge: [[0.8, 0.66, 1], [0.56, 0.9, 0.36]],
    ground: [[0.6, 0.5, 0.94], [0.28, 0.76, 0.4]],
    patch: [[0.36, 0.74, 0.86], [0.18, 0.7, 0.62]],
    tree: [[gumdrop, sweet, icecream], [
      swirl,
      lollipop,
      cloud,
      gumdrop,
      icecream,
      sweet,
    ]],
    bush: [
      [jelly, s.thicket([PINK, LILAC, SKY], false), s.fern(SKY, MINT)],
      [
        berry,
        s.thicket([LIME, MINT, LEMON], false),
        s.fern(LIME, LEMON),
        jelly,
      ],
    ],
    tuft: [
      [daisies, s.cushion(GRAPE, LILAC, LEMON), s.grass(SKY, MINT), tulips],
      [
        tulips,
        s.toadstools([1, 0.22, 0.4]),
        daisies,
        s.grass(LIME, LEMON),
        s.toadstools(LILAC),
      ],
    ],
    rock: [
      [
        s.crystal([0.4, 0.5, 1], [0.6, 0.95, 1]),
        s.pebble([0.5, 0.44, 0.8], [0.9, 0.8, 1]),
      ],
      [
        s.pebble([0.3, 0.5, 0.8], [0.7, 0.9, 1]),
        s.crystal(LILAC, [1, 0.75, 0.95]),
      ],
    ],
    landmarks: [
      [
        s.rainbow([[1, 0.3, 0.35], PEACH, LEMON, MINT, SKY, LILAC]),
        s.sheep([PINK, SKY, LEMON]),
        s.cairn([PINK, LEMON, MINT, SKY, LILAC, CREAM]),
        s.boulders(LILAC, CREAM, false),
        s.sign(PINK, WHITE),
        s.waterfall([0.5, 0.44, 0.85], PINK),
        s.canes([PINK, SKY, LILAC]),
      ],
      [
        s.giantToadstool([[1, 0.25, 0.4], LILAC, PEACH]),
        s.cabin([0.72, 0.4, 0.22], PINK, WHITE, SKY),
        s.canes([[1, 0.25, 0.4], MINT, PEACH]),
        s.heaps([PINK, LEMON, MINT, SKY, LILAC], 10, 0.18, 1.1),
        s.stump(GRAPE, SKY),
        s.fence(WHITE),
        s.rainbow([PINK, LEMON, MINT, SKY]),
        s.moose(LILAC, LEMON),
        s.reeds(MINT, PINK, SKY),
      ],
    ],
    festive: {
      flag: [[0.98, 0.4, 0.7], WHITE, [0.2, 0.75, 0.9]],
      shirts: [[1, 0.4, 0.7], [0.3, 0.8, 1], [1, 0.85, 0.2], [0.6, 0.4, 1]],
      fence: [1, 0.94, 0.96],
    },
    pole: s.pole(RED, WHITE, RED, WHITE, RED, WHITE, RED),
  };
};

const winter = (): Scenery => {
  const SNOW: Vec3 = [0.97, 0.98, 1];
  const DRIFT: Vec3 = [0.72, 0.8, 0.96]; // snow in its own shade
  const GRANITE: Vec3 = [0.44, 0.48, 0.58];
  const SPRUCE: Vec3 = [0.05, 0.3, 0.24];
  const PINE: Vec3 = [0.12, 0.36, 0.22];
  const FROST: Vec3 = [0.86, 0.9, 0.98];
  const ICE: Vec3 = [0.62, 0.84, 1];
  const STRAW: Vec3 = [0.78, 0.66, 0.42];
  const BERRY: Vec3 = [0.9, 0.12, 0.16];
  const spruce = s.snowySpruce([SPRUCE, [0.06, 0.34, 0.2]], SNOW, 3, 0.21);
  const slender = s.snowySpruce([[0.04, 0.28, 0.28]], SNOW, 4, 0.17);
  const pine = s.snowyPine([0.62, 0.36, 0.2], [PINE, [0.16, 0.4, 0.26]], SNOW);
  const birch = s.birch([FROST, [0.92, 0.95, 1], [0.8, 0.86, 0.96]]);
  const juniper = s.juniper([0.1, 0.32, 0.26], SNOW);
  const shrub = s.dome([0.16, 0.36, 0.22], SNOW, SNOW, true);
  const rowan = s.dome([0.4, 0.3, 0.28], SNOW, BERRY, true);
  return {
    name: "Norwegian winter",
    theme: "winter",
    // Packed snow with a little sand in the wheel tracks: whiter than the
    // gravel of summer, but greyer than the snowy single tracks.
    gravel: [0.81, 0.79, 0.8],
    center: [0.94, 0.95, 0.99],
    dirt: [0.66, 0.72, 0.86],
    verge: [[0.9, 0.93, 1], [0.86, 0.9, 0.98]],
    ground: [[0.97, 0.98, 1], [0.9, 0.93, 0.99]],
    patch: [[0.82, 0.88, 1], [0.8, 0.86, 0.96]],
    tree: [[spruce, birch, slender], [spruce, slender, pine, spruce, birch]],
    bush: [
      [s.drift(DRIFT, SNOW), juniper, shrub],
      [shrub, s.drift(DRIFT, SNOW), juniper, rowan],
    ],
    tuft: [
      [
        s.grass(STRAW, [0.92, 0.86, 0.66]),
        s.cushion(DRIFT, SNOW, SNOW),
        s.crystal(ICE, SNOW),
      ],
      [
        s.grass(STRAW, [0.92, 0.86, 0.66]),
        s.cushion(DRIFT, SNOW, BERRY),
        s.drift(DRIFT, SNOW),
      ],
    ],
    rock: [
      [s.boulder(GRANITE, SNOW), s.slab(GRANITE, SNOW)],
      [s.boulder(GRANITE, SNOW), s.slab(GRANITE, FROST)],
    ],
    landmarks: [
      [
        s.igloo(SNOW, DRIFT, RED),
        s.snowman(SNOW, RED, [0.12, 0.12, 0.16]),
        s.cairn([GRANITE, SNOW]),
        s.igloo(SNOW, DRIFT, [1, 0.8, 0.1]),
        s.snowfield(GRANITE),
        s.waterfall(GRANITE, SNOW, ICE),
        s.kicksled(RED),
        s.boulders(GRANITE, SNOW, true),
      ],
      [
        s.igloo(SNOW, DRIFT, [0.1, 0.5, 0.95]),
        s.cabin(RED, SNOW, WHITE, SNOW),
        s.snowman(SNOW, [0.1, 0.5, 0.95], RED),
        s.logs([0.5, 0.34, 0.24]),
        s.moose([0.5, 0.42, 0.36], [0.9, 0.84, 0.72]), // a reindeer
        s.kicksled([0.2, 0.5, 0.3]),
        s.igloo(SNOW, DRIFT, RED),
        s.waterfall(GRANITE, SNOW, ICE),
      ],
    ],
    festive: {
      flag: [[0.86, 0.08, 0.16], WHITE, [0.06, 0.16, 0.5]],
      // Bright puffy jackets.
      shirts: [RED, [0.1, 0.5, 0.95], [1, 0.8, 0.1], [0.15, 0.7, 0.35], [
        0.95,
        0.4,
        0.7,
      ]],
      fence: [0.5, 0.34, 0.24],
      dress: "cold",
    },
    pole: s.pole(RED, WHITE, RED, WHITE, RED, WHITE),
  };
};

const spring = (): Scenery => {
  const BLOSSOM: Vec3 = [1, 0.72, 0.84];
  const PETAL: Vec3 = [1, 0.84, 0.9];
  const VERMILION: Vec3 = [0.92, 0.22, 0.1];
  const INDIGO: Vec3 = [0.16, 0.2, 0.48];
  const MATCHA: Vec3 = [0.5, 0.64, 0.26];
  const CEDAR: Vec3 = [0.08, 0.3, 0.2];
  const PINE: Vec3 = [0.1, 0.34, 0.2];
  const LEAF: Vec3 = [0.4, 0.7, 0.2];
  const MOSS: Vec3 = [0.36, 0.56, 0.16];
  const STONE: Vec3 = [0.6, 0.6, 0.58];
  const TILE: Vec3 = [0.3, 0.32, 0.36];
  const DARK_BARK: Vec3 = [0.3, 0.22, 0.2];
  const sakura = j.sakura(DARK_BARK, [BLOSSOM, PETAL, [0.98, 0.62, 0.78]]);
  const weeping = j.weeping(DARK_BARK, [BLOSSOM, [0.96, 0.6, 0.76]]);
  const pine = j.cloudPine(DARK_BARK, [PINE, [0.14, 0.4, 0.22]]);
  const maple = j.maple(DARK_BARK, [LEAF, [0.5, 0.76, 0.24], LEAF, RED]);
  const sugi = s.spruce([CEDAR, [0.1, 0.34, 0.22]], [0.2, 0.46, 0.26], 5, 0.11);
  const bamboo = j.bamboo([[0.46, 0.66, 0.26], [0.36, 0.58, 0.22]]);
  const azalea = s.dome(
    [0.3, 0.46, 0.18],
    [0.94, 0.3, 0.58],
    [1, 0.6, 0.8],
    false,
  );
  const clipped = s.thicket([[0.2, 0.46, 0.18], [0.28, 0.54, 0.2]], false);
  const kerria = s.dome(
    [0.3, 0.55, 0.2],
    [0.5, 0.7, 0.2],
    [1, 0.8, 0.1],
    false,
  );
  const fern = s.fern([0.22, 0.56, 0.18], [0.5, 0.74, 0.2]);
  const moss = s.cushion([0.24, 0.46, 0.14], MOSS, [0.5, 0.7, 0.2]);
  const violets = s.flowers([[0.5, 0.3, 0.85], [0.62, 0.4, 0.95]], 0.1, 0.1);
  const petals = s.cushion(BLOSSOM, PETAL, WHITE);
  return {
    name: "Japanese spring",
    theme: "spring",
    // Pale granite sand on the gravel; dark earth on the single tracks.
    gravel: [0.9, 0.87, 0.8],
    center: [0.74, 0.76, 0.58],
    dirt: [0.44, 0.28, 0.2],
    verge: [[0.54, 0.8, 0.3], [0.44, 0.72, 0.26]],
    ground: [[0.48, 0.74, 0.28], [0.26, 0.52, 0.2]],
    patch: [[1, 0.76, 0.86], [0.86, 0.64, 0.74]], // fallen petals
    tree: [[sakura, maple, pine, weeping, sakura], [
      sugi,
      bamboo,
      sakura,
      sugi,
      maple,
      bamboo,
    ]],
    bush: [[azalea, clipped, kerria], [fern, azalea, clipped, kerria]],
    tuft: [
      [s.grass(LEAF, [0.6, 0.82, 0.3]), violets, petals],
      [moss, fern, petals, violets],
    ],
    rock: [
      [s.boulder(STONE, [0.8, 0.8, 0.76]), s.slab(STONE, MOSS)],
      [s.boulder(STONE, MOSS), s.pebble(STONE, MOSS)],
    ],
    landmarks: [
      [
        j.shrineGate(VERMILION),
        j.lanterns,
        j.jizo(RED),
        j.teahouse([0.9, 0.84, 0.7], [0.5, 0.42, 0.3], RED, INDIGO),
        j.bridge(VERMILION, [0.2, 0.55, 0.7]),
        j.hanami([0.2, 0.45, 0.9], sakura),
      ],
      [
        j.pagoda(VERMILION, TILE, [0.85, 0.7, 0.3]),
        j.temple(WHITE, VERMILION, TILE),
        j.shrine([0.62, 0.44, 0.28], TILE, VERMILION),
        j.toriiRow(VERMILION),
        j.statues(RED, [0.5, 0.36, 0.24], [0.82, 0.7, 0.42]),
        s.waterfall(STONE, MOSS),
        j.lanterns,
      ],
    ],
    festive: {
      flag: [WHITE, WHITE, RED],
      shirts: [INDIGO, [1, 0.66, 0.78], VERMILION, MATCHA, WHITE],
      fence: [0.74, 0.7, 0.38], // bamboo
      dress: "yukata",
    },
    pole: s.pole(RED, WHITE, RED, WHITE, RED, WHITE),
  };
};

const provence = (): Scenery => {
  const GOLD: Vec3 = [1, 0.7, 0.12];
  const AMBER: Vec3 = [0.96, 0.48, 0.08];
  const RUST: Vec3 = [0.78, 0.28, 0.1];
  const CRIMSON: Vec3 = [0.8, 0.12, 0.1];
  const CYPRESS: Vec3 = [0.1, 0.28, 0.14];
  const OLIVE: Vec3 = [0.5, 0.58, 0.36];
  const SAGE: Vec3 = [0.62, 0.68, 0.5];
  const STRAW: Vec3 = [0.92, 0.76, 0.4];
  const LIMESTONE: Vec3 = [0.88, 0.82, 0.68];
  const STUCCO: Vec3 = [0.96, 0.82, 0.56];
  const OCHRE: Vec3 = [0.86, 0.6, 0.3];
  const TERRACOTTA: Vec3 = [0.8, 0.36, 0.2];
  const BLUE: Vec3 = [0.08, 0.22, 0.62];
  const NAVY: Vec3 = [0.1, 0.14, 0.36];
  const GRAPES: readonly Vec3[] = [[0.36, 0.12, 0.36], [0.9, 0.78, 0.3]];
  const VINES: readonly Vec3[] = [GOLD, AMBER, RUST, [0.6, 0.6, 0.2]];
  const DARK_BARK: Vec3 = [0.34, 0.26, 0.2];
  const cypress = s.cypress(DARK_BARK, [CYPRESS, [0.14, 0.32, 0.16]], [
    0.2,
    0.42,
    0.2,
  ]);
  const pine = a.umbrellaPine(BARK, [[0.18, 0.4, 0.2], [0.24, 0.44, 0.18]]);
  const olive = a.olive(DARK_BARK, [OLIVE, SAGE]);
  const maple = j.maple(BARK, [CRIMSON, GOLD, AMBER]);
  const chestnut = s.round(BARK, [GOLD, RUST, AMBER], 3);
  const oak = a.olive(BARK, [RUST, GOLD, [0.7, 0.5, 0.15]], 1.25);
  const vines = a.vines(VINES, GRAPES);
  const rosemary = s.dome(SAGE, OLIVE, [0.6, 0.5, 0.9], true);
  const straw = s.grass(STRAW, [1, 0.88, 0.55]);
  const leaves = s.cushion(RUST, AMBER, GOLD);
  const festive: Festive = {
    flag: [BLUE, WHITE, RED], // the tricolore, in vertical stripes
    shirts: [WHITE, NAVY, RED, [1, 0.8, 0.2], [0.2, 0.6, 0.3], BLUE],
    fence: [0.62, 0.44, 0.28],
    dress: "beret",
  };
  return {
    name: "Provence autumn",
    theme: "autumn",
    // White limestone strade bianche; ochre and terracotta single tracks.
    gravel: [0.92, 0.88, 0.78],
    center: [0.84, 0.78, 0.58],
    dirt: [0.72, 0.42, 0.22],
    verge: [[0.86, 0.72, 0.36], [0.78, 0.6, 0.28]],
    ground: [[0.76, 0.62, 0.32], [0.52, 0.48, 0.22]],
    patch: [[0.8, 0.42, 0.18], [0.72, 0.32, 0.12]], // fallen leaves
    tree: [[cypress, olive, pine, cypress, maple], [
      chestnut,
      oak,
      cypress,
      maple,
      chestnut,
      pine,
    ]],
    bush: [
      [vines, rosemary, s.thicket([GOLD, AMBER], true), vines],
      [s.fern(RUST, GOLD), s.thicket([RUST, CRIMSON, GOLD], true), rosemary],
    ],
    tuft: [
      [straw, s.flowers([[0.6, 0.5, 0.9]], 0.08, 0.22), leaves],
      [leaves, s.toadstools([0.55, 0.32, 0.16]), straw, s.grass(RUST, GOLD)],
    ],
    rock: [
      [s.boulder(LIMESTONE, WHITE), s.slab(LIMESTONE, [0.8, 0.72, 0.5])],
      [s.boulder(LIMESTONE, OLIVE), s.slab(LIMESTONE, GOLD)],
    ],
    landmarks: [
      [
        a.vineyard(VINES, GRAPES),
        a.villa(STUCCO, TERRACOTTA, [0.24, 0.4, 0.26], cypress),
        a.bales(STRAW),
        a.pergola(VINES, GRAPES[0]!, festive),
        a.tractor(RED, [1, 0.82, 0.2]),
        s.cabin(LIMESTONE, TERRACOTTA, STUCCO, GOLD), // a stone farmhouse
        a.sunflowers([0.5, 0.42, 0.2], [0.3, 0.2, 0.12], [0.8, 0.56, 0.16]),
        a.cellar([0.6, 0.36, 0.2], GRAPES),
        a.vespa([0.56, 0.84, 0.76]),
        a.well(LIMESTONE, TERRACOTTA),
      ],
      [
        a.village(OCHRE, [STUCCO, LIMESTONE, OCHRE], TERRACOTTA),
        a.avenue(cypress, [0.92, 0.88, 0.78]),
        a.chapel(STUCCO, TERRACOTTA, [0.8, 0.62, 0.2], cypress),
        a.snail(LIMESTONE, [0.7, 0.42, 0.2], [0.72, 0.66, 0.5]),
        s.stump(BARK, [0.55, 0.32, 0.16]), // porcini
        a.cellar([0.5, 0.3, 0.18], GRAPES),
      ],
    ],
    festive,
    pole: s.pole(RED, WHITE, RED, WHITE, RED, WHITE),
  };
};

export const SCENERY: readonly Scenery[] = [
  fjell(),
  autumn(),
  storybook(),
  winter(),
  spring(),
  provence(),
];

/** Which styles (indices in SCENERY) belong to each theme; the first is default. */
export const THEME_STYLES: Readonly<Record<Theme, readonly number[]>> = {
  summer: [0, 1, 2],
  winter: [3],
  spring: [4],
  autumn: [5],
};
