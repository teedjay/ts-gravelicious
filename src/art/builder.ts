import { FLOATS_PER_VERTEX, type Mesh } from "../contracts.ts";

export type Vec3 = readonly [number, number, number];

export interface Builder {
  vertex(position: Vec3, normal: Vec3, color: Vec3): number;
  triangle(a: number, b: number, c: number): void;
  /** Flat-shaded convex polygon, counter-clockwise seen from outside. */
  face(points: readonly Vec3[], color: Vec3): void;
  /** Square bar between two points. */
  beam(from: Vec3, to: Vec3, width: number, color: Vec3): void;
  cone(
    base: Vec3,
    radius: number,
    height: number,
    sides: number,
    color: Vec3,
  ): void;
  build(): Mesh;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const normalize = (a: Vec3): Vec3 =>
  scale(a, 1 / Math.hypot(a[0], a[1], a[2]));

export function createBuilder(): Builder {
  const vertices: number[] = [];
  const indices: number[] = [];

  function vertex(position: Vec3, normal: Vec3, color: Vec3): number {
    vertices.push(...position, ...normal, ...color);
    return vertices.length / FLOATS_PER_VERTEX - 1;
  }

  function face(points: readonly Vec3[], color: Vec3): void {
    const normal = normalize(
      cross(sub(points[1]!, points[0]!), sub(points[2]!, points[0]!)),
    );
    const ids = points.map((point) => vertex(point, normal, color));
    for (let i = 2; i < ids.length; i++) {
      indices.push(ids[0]!, ids[i - 1]!, ids[i]!);
    }
  }

  return {
    vertex,
    triangle: (a, b, c) => void indices.push(a, b, c),
    face,
    beam(from, to, width, color) {
      const along = normalize(sub(to, from));
      const side = normalize(
        cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]),
      );
      const u = scale(side, width / 2);
      const v = cross(u, along);
      const corners = (c: Vec3) =>
        [
          add(add(c, u), v),
          add(sub(c, u), v),
          sub(sub(c, u), v),
          sub(add(c, u), v),
        ] as const;
      const a = corners(from), b = corners(to);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        face([a[i]!, b[i]!, b[j]!, a[j]!], color);
      }
      face([a[0], a[1], a[2], a[3]], color);
      face([b[3], b[2], b[1], b[0]], color);
    },
    cone(base, radius, height, sides, color) {
      const top: Vec3 = [base[0], base[1] + height, base[2]];
      const rim = (i: number): Vec3 => {
        const angle = i / sides * 2 * Math.PI;
        return [
          base[0] + Math.cos(angle) * radius,
          base[1],
          base[2] - Math.sin(angle) * radius,
        ];
      };
      for (let i = 0; i < sides; i++) face([rim(i), rim(i + 1), top], color);
    },
    build: () => ({
      vertices: new Float32Array(vertices),
      indices: new Uint32Array(indices),
    }),
  };
}
