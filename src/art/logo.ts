// The Gravelicious logo in 3D: chunky block letters with a dark outline layer
// behind, and a bike wheel for the O. Each letter is centered on its origin
// and faces +z, so that the framer can turn it on its own.
import { LOGO, type Mesh } from "../contracts.ts";
import { type Builder, createBuilder, mix, type Vec3 } from "./builder.ts";

const UNIT = 0.2; // meters per grid step; letters are 4 by 6 steps
const STROKE = 0.32; // thickness of the letters
const OUTLINE = 0.5; // of the dark layer behind them
const NAVY: Vec3 = [0.1, 0.13, 0.27];
// Above 1, so that the letters stay clear and bright through the cool shade
// the light bands put on faces turned from the sun.
const BOTTOM: Vec3 = [1.35, 0.42, 0.1];
const TOP: Vec3 = [1.35, 1.2, 0.36];

type Stroke = readonly [number, number, number, number];

/** Strokes on a 4 by 6 grid, from (x1, y1) to (x2, y2). */
const STROKES: Readonly<Record<string, readonly Stroke[]>> = {
  G: [[0, 6, 4, 6], [0, 0, 0, 6], [0, 0, 4, 0], [4, 0, 4, 3], [2, 3, 4, 3]],
  R: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [0, 3, 4, 3], [2, 3, 4, 0]],
  A: [[0, 0, 2, 6], [2, 6, 4, 0], [1, 2, 3, 2]],
  V: [[0, 6, 2, 0], [2, 0, 4, 6]],
  E: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3, 3], [0, 0, 4, 0]],
  L: [[0, 0, 0, 6], [0, 0, 4, 0]],
  I: [[2, 0, 2, 6], [1, 6, 3, 6], [1, 0, 3, 0]],
  C: [[0, 6, 4, 6], [0, 0, 0, 6], [0, 0, 4, 0]],
  U: [[0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 6]],
  S: [[0, 6, 4, 6], [0, 6, 0, 3], [0, 3, 4, 3], [4, 3, 4, 0], [0, 0, 4, 0]],
  T: [[0, 6, 4, 6], [2, 6, 2, 0]],
  D: [[0, 0, 0, 6], [0, 6, 3, 6], [3, 6, 4, 5], [4, 5, 4, 1], [4, 1, 3, 0], [
    3,
    0,
    0,
    0,
  ]],
};

/** A bar between two grid points, stretched to close the corners. */
function bar(
  b: Builder,
  [x1, y1, x2, y2]: Stroke,
  width: number,
  z: number,
  color: Vec3,
): void {
  const ax = (x1 - 2) * UNIT, ay = (y1 - 3) * UNIT;
  const bx = (x2 - 2) * UNIT, by = (y2 - 3) * UNIT;
  const length = Math.hypot(bx - ax, by - ay);
  const ux = (bx - ax) / length * width / 2,
    uy = (by - ay) / length * width / 2;
  b.beam([ax - ux, ay - uy, z], [bx + ux, by + uy, z], width, color);
}

function letter(b: Builder, strokes: readonly Stroke[]): void {
  for (const stroke of strokes) bar(b, stroke, OUTLINE, -0.12, NAVY);
  for (const stroke of strokes) {
    // Warm at the bottom, bright at the top.
    const height = (stroke[1] + stroke[3]) / 12;
    bar(b, stroke, STROKE, 0, mix(BOTTOM, TOP, height));
  }
}

/** The O: a gravel tire with a rim, spokes and a hub, spun by the framer. */
function wheel(b: Builder): void {
  const ring = (radius: number, width: number, z: number, color: Vec3) => {
    const sides = 18;
    for (let i = 0; i < sides; i++) {
      const a = i / sides * 2 * Math.PI, c = (i + 1.15) / sides * 2 * Math.PI;
      b.beam(
        [Math.cos(a) * radius, Math.sin(a) * radius, z],
        [Math.cos(c) * radius, Math.sin(c) * radius, z],
        width,
        color,
      );
    }
  };
  ring(0.62, OUTLINE, -0.12, NAVY);
  ring(0.62, STROKE, 0, [0.22, 0.2, 0.24]); // the tire
  ring(0.47, 0.08, 0.04, [1.35, 0.8, 0.2]); // the rim
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI;
    const x = Math.cos(a) * 0.45, y = Math.sin(a) * 0.45;
    b.beam([-x, -y, 0.02], [x, y, 0.02], 0.05, [1.2, 1.2, 1.25]);
  }
  b.beam([0, 0, -0.08], [0, 0, 0.12], 0.16, [1.35, 0.45, 0.12]); // the hub
}

/** One mesh per letter of a word; a space gets a speck that never shows. */
export function createLetters(word: string): Mesh[] {
  return [...word].map((character) => {
    const b = createBuilder();
    if (character === "O") wheel(b);
    else if (STROKES[character]) letter(b, STROKES[character]);
    else b.face([[0, 0, 0], [0.001, 0, 0], [0, 0.001, 0]], NAVY);
    return b.build();
  });
}

/** One mesh per letter of LOGO. */
export const createLogo = () => createLetters(LOGO);
