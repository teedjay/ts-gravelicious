import { FLOATS_PER_VERTEX, type Mesh } from "../contracts.ts";

/** Unit-radius cube (-1..1), counter-clockwise faces, color derived from position. */
export function createCube(): Mesh {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [-1, 1]) {
      const first = vertices.length / FLOATS_PER_VERTEX;
      const normal = [0, 0, 0];
      normal[axis] = sign;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const position = [0, 0, 0];
        position[axis] = sign;
        position[(axis + 1) % 3] = u;
        position[(axis + 2) % 3] = v * sign; // keeps the winding outward
        vertices.push(
          ...position,
          ...normal,
          ...position.map((p) => 0.5 + 0.5 * p * 0.6),
        );
      }
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint16Array(indices),
  };
}
