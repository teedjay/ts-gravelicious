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
  /**
   * Turns a profile of [radius, height] pairs, bottom to top, around a vertical
   * axis. Open ends stay open. The color fades to `top`, and the rotation
   * depends on the place, so that neighbors differ.
   */
  lathe(
    at: Vec3,
    profile: readonly number[],
    width: number,
    height: number,
    sides: number,
    color: Vec3,
    top?: Vec3,
    flat?: boolean,
  ): void;
  /** The packed motion of all vertices that follow. */
  move(motion: number): void;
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

export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export const CONE = [1, 0, 0, 1];

export function createBuilder(): Builder {
  // Typed arrays that double when full; a world has a million vertices.
  let vertices = new Float32Array(1 << 14);
  let indices = new Uint32Array(1 << 12);
  let floats = 0;
  let corners = 0;
  let motion = 0;

  function put(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    color: Vec3,
  ): number {
    if (floats + FLOATS_PER_VERTEX > vertices.length) {
      const bigger = new Float32Array(vertices.length * 2);
      bigger.set(vertices);
      vertices = bigger;
    }
    vertices[floats] = x;
    vertices[floats + 1] = y;
    vertices[floats + 2] = z;
    vertices[floats + 3] = nx;
    vertices[floats + 4] = ny;
    vertices[floats + 5] = nz;
    vertices[floats + 6] = color[0];
    vertices[floats + 7] = color[1];
    vertices[floats + 8] = color[2];
    vertices[floats + 9] = motion;
    floats += FLOATS_PER_VERTEX;
    return floats / FLOATS_PER_VERTEX - 1;
  }

  const vertex = (p: Vec3, n: Vec3, color: Vec3) =>
    put(p[0], p[1], p[2], n[0], n[1], n[2], color);

  function triangle(a: number, b: number, c: number): void {
    if (corners + 3 > indices.length) {
      const bigger = new Uint32Array(indices.length * 2);
      bigger.set(indices);
      indices = bigger;
    }
    indices[corners++] = a;
    indices[corners++] = b;
    indices[corners++] = c;
  }

  function face(points: readonly Vec3[], color: Vec3): void {
    const normal = normalize(
      cross(sub(points[1]!, points[0]!), sub(points[2]!, points[0]!)),
    );
    const first = vertex(points[0]!, normal, color);
    for (let i = 1; i < points.length; i++) {
      vertex(points[i]!, normal, color);
      if (i > 1) triangle(first, first + i - 1, first + i);
    }
  }

  function lathe(
    [x, y, z]: Vec3,
    profile: readonly number[],
    width: number,
    height: number,
    sides: number,
    color: Vec3,
    top = color,
    flat = false,
  ): void {
    const last = profile.length / 2 - 1;
    const turn = x * 3 + z * 5;
    const angle = (i: number) => turn + i / sides * 2 * Math.PI;
    const inset = flat ? Math.cos(Math.PI / sides) : 1; // apothem of a face
    const colorAt = (i: number, n: number) =>
      top === color ? color : mix(color, top, n > 0 ? i / n : 0);
    let normalR = 0, normalY = 0; // of the segment below
    let below = 0; // first vertex of the ring below
    for (let k = 0; k <= last; k++) {
      const r = profile[2 * k]! * width;
      const h = y + profile[2 * k + 1]! * height;
      let nextR = 0, nextY = 0;
      if (k < last) {
        const dr = (profile[2 * k + 2]! * width - r) * inset;
        const dh = profile[2 * k + 3]! * height + y - h;
        const length = Math.sqrt(dr * dr + dh * dh);
        nextR = dh / length;
        nextY = -dr / length;
      }
      if (flat) {
        if (k === last) break;
        const r2 = profile[2 * k + 2]! * width;
        const h2 = y + profile[2 * k + 3]! * height;
        const shade = colorAt(k, last - 1);
        for (let i = 0; i < sides; i++) {
          const a = angle(i), c = angle(i + 1), m = angle(i + 0.5);
          const nx = Math.cos(m) * nextR, nz = -Math.sin(m) * nextR;
          const corner = (radius: number, up: number, at: number) =>
            put(
              x + Math.cos(at) * radius,
              up,
              z - Math.sin(at) * radius,
              nx,
              nextY,
              nz,
              shade,
            );
          const p = corner(r, h, a);
          const q = r > 0 ? corner(r, h, c) : p;
          const s = corner(r2, h2, r2 > 0 ? c : m);
          if (r > 0) triangle(p, q, s);
          if (r2 > 0) triangle(p, s, corner(r2, h2, a));
        }
        continue;
      }
      // Smooth: rings share vertices, and a tip is a single one.
      let nr = normalR + nextR, ny = normalY + nextY;
      if (r === 0) nr = 0;
      const length = Math.sqrt(nr * nr + ny * ny);
      nr /= length;
      ny /= length;
      const shade = colorAt(k, last);
      const ring = r > 0 ? sides : 1;
      const start = floats / FLOATS_PER_VERTEX;
      for (let i = 0; i < ring; i++) {
        const c = Math.cos(angle(i)), s = -Math.sin(angle(i));
        put(x + c * r, h, z + s * r, c * nr, ny, s * nr, shade);
      }
      if (k > 0) {
        const wide = profile[2 * k - 2]! > 0;
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          if (wide) triangle(below + i, below + j, start + (r > 0 ? j : 0));
          if (r > 0) triangle(below + (wide ? i : 0), start + j, start + i);
        }
      }
      below = start;
      normalR = nextR;
      normalY = nextY;
    }
  }

  return {
    move: (next) => void (motion = next),
    vertex,
    triangle,
    face,
    lathe,
    beam(from, to, width, color) {
      const along = normalize(sub(to, from));
      const side = normalize(
        cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]),
      );
      const u = scale(side, width / 2);
      const v = cross(u, along);
      const square = (c: Vec3) =>
        [
          add(add(c, u), v),
          add(sub(c, u), v),
          sub(sub(c, u), v),
          sub(add(c, u), v),
        ] as const;
      const a = square(from), b = square(to);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        face([a[i]!, b[i]!, b[j]!, a[j]!], color);
      }
      face([a[0], a[1], a[2], a[3]], color);
      face([b[3], b[2], b[1], b[0]], color);
    },
    cone: (base, radius, height, sides, color) =>
      lathe(base, CONE, radius, height, sides, color, color, true),
    build: () => ({
      vertices: vertices.slice(0, floats),
      indices: indices.slice(0, corners),
    }),
  };
}
