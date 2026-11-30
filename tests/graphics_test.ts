import { createBuilder, type Vec3 } from "../src/art/builder.ts";
import { createLetters, createLogo } from "../src/art/logo.ts";
import { createRunner } from "../src/art/runners.ts";
import {
  createBike,
  createBody,
  createDust,
  createStreak,
  createWheel,
} from "../src/art/bike.ts";
import { createWorld, STYLES, THEME_STYLES } from "../src/art/world.ts";
import {
  CHEER,
  FLOATS_PER_VERTEX,
  LOGO,
  type Mesh,
  MOTION,
  packMotion,
  type Pose,
} from "../src/contracts.ts";
import { createLevel } from "../src/game/level.ts";
import { type Mat4, model, perspective, view } from "../src/gpu/matrix.ts";
import { assert, assertNear } from "./assert.ts";

const matrix = (): Mat4 => new Float32Array(16);

function transform(m: Mat4, [x, y, z]: Vec3): Vec3 {
  const row = (i: number) =>
    m[i]! * x + m[i + 4]! * y + m[i + 8]! * z + m[i + 12]!;
  return [row(0), row(1), row(2)];
}

function assertWinding({ vertices, indices }: Mesh): void {
  for (let i = 0; i < indices.length; i += 3) {
    const at = (corner: number, offset: number) =>
      vertices[indices[i + corner]! * FLOATS_PER_VERTEX + offset]!;
    const edge = (corner: number, axis: number) =>
      at(corner, axis) - at(0, axis);
    let facing = 0;
    for (let axis = 0; axis < 3; axis++) {
      const j = (axis + 1) % 3, k = (axis + 2) % 3;
      const cross = edge(1, j) * edge(2, k) - edge(1, k) * edge(2, j);
      facing += cross * at(0, 3 + axis);
    }
    assert(facing > 0, `Triangle ${i / 3} winds against its normal`);
  }
}

Deno.test("beams and cones face outward", () => {
  const shapes = [
    {
      center: [1, 1, 1] as Vec3,
      add: (
        b = createBuilder(),
      ) => (b.beam([0, 0, 0], [2, 2, 2], 0.3, [1, 1, 1]), b),
    },
    {
      center: [0, 1, 0] as Vec3,
      add: (
        b = createBuilder(),
      ) => (b.beam([0, 0, 0], [0, 2, 0], 0.3, [1, 1, 1]), b),
    },
    {
      center: [0, 0.3, 0] as Vec3,
      add: (b = createBuilder()) => (b.cone([0, 0, 0], 1, 2, 6, [1, 1, 1]), b),
    },
  ];
  for (const { center, add } of shapes) {
    const mesh = add().build();
    assertWinding(mesh);
    for (let v = 0; v < mesh.vertices.length; v += FLOATS_PER_VERTEX) {
      let outward = 0;
      for (let axis = 0; axis < 3; axis++) {
        outward += (mesh.vertices[v + axis]! - center[axis]!) *
          mesh.vertices[v + 3 + axis]!;
      }
      assert(outward > 0, `Vertex ${v / FLOATS_PER_VERTEX} faces inward`);
    }
  }
});

Deno.test("meshes are finite, and the terrain faces up", () => {
  for (
    const mesh of [
      createBike(),
      ...createBody(),
      createWheel(),
      ...STYLES.flatMap((_, style) => createDust(style)),
      ...createLogo(),
      ...createLetters(CHEER),
      ...createLevel(1).runners.slice(0, 12).map((r) => createRunner(r, 0)),
      ...(["rabbit", "owl", "bear", "moose", "fan"] as const).map((kind) =>
        createRunner({ ...createLevel(1).runners[0]!, kind }, 2)
      ),
      createStreak(),
      ...STYLES.map((_, style) => createWorld(createLevel(1), style)),
      // Winter: snow and ice on the road, and the winter animals.
      createWorld(createLevel(1, undefined, 2), THEME_STYLES.winter[0]!),
      ...(["rabbit", "owl", "bear", "moose", "fan", "dog"] as const).map((
        kind,
      ) =>
        createRunner(
          { ...createLevel(1).runners[0]!, kind },
          THEME_STYLES.winter[0]!,
        )
      ),
      // Spring: the level 3 valley with its split forks, and the spring animals.
      createWorld(createLevel(1, undefined, 3), THEME_STYLES.spring[0]!),
      ...(["rabbit", "owl", "bear", "moose", "fan", "dog"] as const).map((
        kind,
      ) =>
        createRunner(
          { ...createLevel(1, undefined, 3).runners[0]!, kind },
          THEME_STYLES.spring[0]!,
        )
      ),
      // Autumn: the level 4 valley with its leaf piles, and the autumn animals.
      createWorld(createLevel(1, undefined, 4), THEME_STYLES.autumn[0]!),
      ...(["rabbit", "owl", "bear", "moose", "fan", "dog"] as const).map((
        kind,
      ) =>
        createRunner(
          { ...createLevel(1, undefined, 4).runners[0]!, kind },
          THEME_STYLES.autumn[0]!,
        )
      ),
    ]
  ) {
    assert(mesh.vertices.every(Number.isFinite));
    assertWinding(mesh);
  }
});

Deno.test("motion packs its kind, size and phase", () => {
  const packed = Math.fround(packMotion(MOTION.cheer, 0.5, 0.25));
  assert(Math.floor(packed / 64) === MOTION.cheer);
  assertNear(Math.floor(packed) % 64 / 63, 0.5, 0.01);
  assertNear(packed % 1, 0.25, 0.01);
  assert(packMotion(MOTION.hop, 1, 1) < 128);
});

Deno.test("perspective maps near to 0 and far to 1", () => {
  const m = matrix();
  perspective(m, 1, 1, 0.1, 100);
  const depth = (z: number) => (m[10]! * z + m[14]!) / -z;
  assertNear(depth(-0.1), 0);
  assertNear(depth(-100), 1);
});

Deno.test("portrait windows keep the horizontal view", () => {
  const square = matrix(), portrait = matrix();
  perspective(square, 1, 1, 0.1, 100);
  perspective(portrait, 1, 0.5, 0.1, 100);
  assertNear(portrait[0]!, square[0]!);
});

Deno.test("the view looks down -z at its target, with +x to the right", () => {
  const m = matrix();
  view(m, {
    x: 1,
    y: 2,
    z: 3,
    targetX: 1,
    targetY: 2,
    targetZ: -7,
    roll: 0,
    fovY: 1,
  });
  const target = transform(m, [1, 2, -7]);
  assertNear(target[0], 0);
  assertNear(target[2], -10);
  assertNear(transform(m, [2, 2, 3])[0], 1);
  assertNear(transform(m, [1, 3, 3])[1], 1);
});

Deno.test("poses point, lean and spin the right way", () => {
  const rest: Pose = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    spin: 0,
    turn: 0,
    tilt: 0,
    scale: 1,
  };
  const at = (change: Partial<Pose>, point: Vec3) => {
    const m = matrix();
    model(m, { ...rest, ...change });
    return transform(m, point);
  };
  assert(at({ yaw: -0.5 }, [0, 0, -1])[0] > 0, "negative yaw turns right");
  assert(
    at({ pitch: 0.5 }, [0, 0, -1])[1] > 0,
    "positive pitch lifts the nose",
  );
  assert(at({ roll: -0.5 }, [0, 1, 0])[0] > 0, "negative roll leans right");
  assert(at({ turn: -0.5 }, [0, 0, -1])[0] > 0, "negative turn looks right");
  assert(at({ tilt: 0.5 }, [0, -1, 0])[0] > 0, "tilt moves the end right");
  assert(at({ spin: -0.5 }, [0, 1, 0])[2] < 0, "negative spin rolls forward");
  assertNear(at({ offsetY: 2, spin: 1 }, [0, 0, 0])[1], 2);
});

Deno.test("the logo has a mesh for every letter", () => {
  const letters = createLogo();
  assert(letters.length === LOGO.length);
  assert(letters.every((mesh) => mesh.indices.length > 0));
});

Deno.test("each theme has its own styles: spring Japanese, autumn Provence", () => {
  assert(STYLES[THEME_STYLES.spring[0]!] === "Japanese spring");
  assert(STYLES[THEME_STYLES.autumn[0]!] === "Provence autumn");
  const summer = THEME_STYLES.summer.map((style) => STYLES[style]);
  assert(summer.includes("Norwegian autumn"), `Summer: ${summer}`);
  assert(!summer.includes("Golden autumn"), `Summer: ${summer}`);
  const all = Object.values(THEME_STYLES).flat();
  assert(new Set(all).size === all.length);
  assert(all.every((style) => style >= 0 && style < STYLES.length));
});
