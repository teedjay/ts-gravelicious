import { createCube } from "../src/art/cube.ts";
import { FLOATS_PER_VERTEX } from "../src/contracts.ts";
import {
  multiply,
  perspective,
  rotationX,
  rotationY,
  translation,
} from "../src/gpu/matrix.ts";
import { assert, assertNear } from "./assert.ts";

Deno.test("cube triangles wind counter-clockwise seen from outside", () => {
  const { vertices, indices } = createCube();
  assert(vertices.length === 24 * FLOATS_PER_VERTEX && indices.length === 36);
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
    assert(facing > 0, `Triangle ${i / 3} faces inward`);
  }
});

Deno.test("perspective maps near to 0 and far to 1", () => {
  const m = perspective(1, 1, 0.1, 100);
  const depth = (z: number) => (m[10]! * z + m[14]!) / -z;
  assertNear(depth(-0.1), 0);
  assertNear(depth(-100), 1);
});

Deno.test("multiply applies the right-hand matrix first", () => {
  const m = multiply(translation(1, 2, 3), rotationY(Math.PI / 2));
  assertNear(m[2]!, -1); // the x axis rotates to -z
  assertNear(m[12]!, 1);
  assertNear(multiply(rotationX(1), rotationX(-1))[5]!, 1);
});
