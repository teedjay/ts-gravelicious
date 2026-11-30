import {
  ALL_FEATURES,
  type Features,
  type Level,
  LEVELS,
  type Obstacle,
  type Patch,
  type Prop,
  type Road,
  type Runner,
  RUNNER_COUNT,
} from "../contracts.ts";
import { createRandom } from "./random.ts";

const LENGTH = 2800;
const FROM = -80;
const TO = LENGTH + 400;
const STEP = 2; // meters of p between samples
const COUNT = (TO - FROM) / STEP + 1;
const GRAVEL_HALF_WIDTH = 3.5;
const TRACK_HALF_WIDTH = 1.4;
const MAX_HEADING = 1.05; // keeps roads moving forward, so they never turn back
const TRACK_RADIUS = 50; // meters; full speed turns at about 35 on the ground, 50 in the air
const ALL_FLAGS = 300; // meters before the finish where every flag stays
const RAMP_SIDE = 4; // meters over which a ramp's side falls to the ground

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
const pOf = (i: number) => FROM + i * STEP;
const indexOf = (p: number) => Math.round((p - FROM) / STEP);

function sample(values: Float64Array, p: number): number {
  const f = clamp((p - FROM) / STEP, 0, COUNT - 1.001);
  const i = Math.floor(f);
  return values[i]! + (values[i + 1]! - values[i]!) * (f - i);
}

/** The sharpest curvature, in 1/m, of `line` plus `shape` from index `first` on. */
function sharpest(line: Float64Array, shape: Float64Array, first: number) {
  const x = (k: number) => line[first + k]! + shape[k]!;
  let most = 0;
  for (let k = 1; k < shape.length - 1; k++) {
    const slope = (x(k + 1) - x(k - 1)) / (2 * STEP);
    const change = (x(k + 1) - 2 * x(k) + x(k - 1)) / (STEP * STEP);
    most = Math.max(most, Math.abs(change) / (1 + slope * slope) ** 1.5);
  }
  return most;
}

interface BuiltRoad extends Road {
  readonly ramps: Float64Array; // extra height
}

function buildRoad(
  kind: Road["kind"],
  from: number,
  to: number,
  slot: number,
  xs: Float64Array,
): BuiltRoad {
  const headings = new Float64Array(COUNT);
  for (let i = 1; i < COUNT - 1; i++) {
    headings[i] = Math.atan((xs[i + 1]! - xs[i - 1]!) / (2 * STEP));
  }
  headings[0] = headings[1]!;
  headings[COUNT - 1] = headings[COUNT - 2]!;
  return {
    kind,
    from,
    to,
    slot,
    halfWidth: kind === "gravel" ? GRAVEL_HALF_WIDTH : TRACK_HALF_WIDTH,
    verge: kind === "gravel" ? 4 : 1.2,
    ramps: new Float64Array(COUNT),
    xAt: (p) => sample(xs, p),
    headingAt: (p) => sample(headings, p),
  };
}

/** The sharpest curvature of a road, in 1/m, between `from` and `to`. */
function sharpestBend(road: Road, from: number, to: number): number {
  let most = 0;
  for (let p = from; p < to; p += STEP) {
    const heading = road.headingAt(p);
    const turn = Math.abs(road.headingAt(p + STEP) - heading) / STEP;
    most = Math.max(most, turn * Math.cos(heading));
  }
  return most;
}

// The gravel counts even just outside the terrain, where normals are sampled.
const isActive = (road: Road, p: number) =>
  road.kind === "gravel" || (p >= road.from && p <= road.to);

/** Distance outside the road's edge; negative on the road. */
const outside = (road: Road, x: number, p: number) =>
  Math.abs(x - road.xAt(p)) * Math.cos(road.headingAt(p)) - road.halfWidth;

/**
 * Level `number` (1-based, in LEVELS) from a seed. Every level follows the same
 * rules, so that each seed gives each level its own valley.
 */
export function createLevel(
  seed: number,
  features: Features = ALL_FEATURES,
  number = 1,
): Level {
  const theme = LEVELS[number - 1]?.theme ?? "summer";
  const winter = theme === "winter";
  // What lies in the mud slot: loose snow in winter, leaf piles in autumn.
  const mud = winter ? "snow" : theme === "autumn" ? "leaves" : "mud";
  // Every fork sends a track off on each side of the gravel.
  const split = LEVELS[number - 1]?.split ?? false;
  // Level 1 keeps its classic, even rhythm; later levels vary theirs.
  const varied = number > 1;
  seed += (number - 1) * 100_003;
  const random = createRandom(seed);
  const between = (lo: number, hi: number) => lo + random() * (hi - lo);
  const ys = new Float64Array(COUNT);
  const grades = new Float64Array(COUNT);

  // The base line: bends between the forks, straight through them.
  const headings = new Float64Array(COUNT);
  const sweepers: { from: number; to: number }[] = [];
  const forks: { from: number; to: number }[] = [];
  {
    let value = 0;
    let p = 20;
    const ease = (next: number, length: number, at: (t: number) => number) => {
      for (let i = indexOf(p); i < COUNT; i++) {
        headings[i] = at(clamp((pOf(i) - p) / length, 0, 1));
      }
      value = next;
      p += length;
    };
    const turn = (next: number) => {
      const from = value;
      const length = 18 + Math.abs(next - from) * between(38, 60);
      ease(next, length, (t) => from + (next - from) * smooth(t));
    };
    // A long turn with an almost constant radius: along a circle, the sine of
    // the heading changes evenly with p.
    const sweep = (next: number) => {
      const from = Math.sin(value), to = Math.sin(next);
      const length = Math.abs(to - from) * between(29, 34);
      ease(
        next,
        length,
        (t) => Math.asin(from + (to - from) * (0.75 * t + 0.25 * smooth(t))),
      );
    };
    // Sweeps of random number and depth, sometimes with a straight
    // between them, so that every valley has its own rhythm.
    const sweeps = (count: number) => {
      const from = p;
      let side = value > 0.1 ? -1 : value < -0.1 ? 1 : random() < 0.5 ? -1 : 1;
      for (let i = 0; i < count; i++) {
        sweep(side * between(varied ? 0.55 : 0.85, MAX_HEADING));
        side = -side;
        if (varied && i < count - 1 && random() < 0.25) {
          const held = value;
          ease(held, between(25, 60), () => held);
        }
      }
      sweep(varied ? between(-0.25, 0.25) : between(-0.2, 0.2));
      sweepers.push({ from, to: p });
    };
    turn(between(-0.3, 0.3));
    while (p < LENGTH - 600) {
      if (varied) {
        const pick = random();
        sweeps(pick < 0.2 ? 1 : pick < 0.65 ? 2 : 3);
      } else sweeps(random() < 0.5 ? 2 : 3);
      const length = varied ? between(220, 340) : between(250, 320);
      forks.push({ from: p, to: p + length });
      p += length + between(0, varied ? 40 : 15);
    }
    while (p < LENGTH - 250) sweeps(2);
    turn(0);
  }
  const base = new Float64Array(COUNT);
  for (let i = 1; i < COUNT; i++) {
    const slope = (Math.tan(headings[i - 1]!) + Math.tan(headings[i]!)) / 2;
    base[i] = base[i - 1]! + slope * STEP;
  }

  /**
   * Moves a line sideways inside a fork, with bends, and back again. Wide
   * swings take longer, and the bends flatten until no turn is tighter than
   * `radius`, so that a bike at full speed can follow it.
   */
  function swing(
    out: Float64Array,
    fork: { from: number; to: number },
    offset: number,
    bend: number,
    period: number,
    radius: number,
    ease = Math.abs(offset) > 12 ? 0.42 : 0.36, // share of the fork at each end
    locked?: number, // the phase of the bends, kept as it is
  ): number {
    const length = fork.to - fork.from;
    const phase = locked ?? random() * 2 * Math.PI;
    let used = phase;
    const first = indexOf(fork.from), last = indexOf(fork.to);
    const shape = new Float64Array(last - first + 1);
    // Shifts the bends away from the sharpest part of the swing before
    // flattening them.
    let scale = 1;
    search: for (let tenths = 10; tenths >= 0; tenths--) {
      scale = tenths / 10;
      for (let shift = 0; shift < (locked === undefined ? 8 : 1); shift++) {
        used = phase + shift * Math.PI / 4;
        for (let i = first; i <= last; i++) {
          const t = clamp((pOf(i) - fork.from) / length, 0, 1);
          const away = smooth(Math.min(1, Math.min(t, 1 - t) / ease));
          const wave = Math.sin(
            used +
              (pOf(i) - fork.from) * 2 * Math.PI / period,
          );
          shape[i - first] = offset * away + bend * scale * wave * away * away;
        }
        if (sharpest(out, shape, first) * radius <= 1) break search;
      }
    }
    for (let i = first; i <= last; i++) out[i] = out[i]! + shape[i - first]!;
    return used;
  }

  const gravelXs = base.slice();
  const tracks: BuiltRoad[] = [];
  forks.forEach((fork, index) => {
    if (split) {
      // The gravel meanders down the middle, wide and tight, and a track
      // swings out on each side, bending in step with it but more gently:
      // shorter and smoother than the gravel, and never too close to it.
      const period = between(100, 115);
      const phase = swing(gravelXs, fork, 0, between(13, 15), period, 20, 0.42);
      for (const s of [-1, 1]) {
        const xs = base.slice();
        swing(
          xs,
          fork,
          s * between(25, 28),
          7,
          period,
          TRACK_RADIUS,
          0.42,
          phase,
        );
        tracks.push(buildRoad("track", fork.from, fork.to, s, xs));
      }
      return;
    }
    const side = random() < 0.5 ? -1 : 1; // where the gravel swings out
    swing(
      gravelXs,
      fork,
      side * (varied ? between(24, 31) : between(25, 30)),
      varied ? between(4, 8) : 6,
      varied ? between(110, 150) : between(120, 140),
      0,
    );
    // A third route: at every other fork on level 1, at random later on.
    const third = varied ? random() >= 0.5 : index % 2 === 1;
    const offsets = third ? [0, -24] : [-8];
    offsets.forEach((offset, i) => {
      const xs = base.slice();
      swing(xs, fork, side * offset, 2.5, between(72, 85), TRACK_RADIUS);
      const slot = -side * (i + 1);
      tracks.push(buildRoad("track", fork.from, fork.to, slot, xs));
    });
  });
  const gravel = buildRoad("gravel", FROM, TO, 0, gravelXs);
  const roads = [gravel, ...tracks];

  /** Fills an array with eased transitions between random values, flat at both ends. */
  function fill(
    out: Float64Array,
    initial: number,
    next: (previous: number) => { value: number; ease: number; hold: number },
  ): void {
    let value = initial;
    let p = 30;
    out.fill(initial);
    while (p < LENGTH - 60) {
      const segment = next(value);
      for (let i = indexOf(p); i < COUNT; i++) {
        const t = clamp((pOf(i) - p) / segment.ease, 0, 1);
        out[i] = value + (segment.value - value) * smooth(t);
      }
      value = segment.value;
      p += segment.ease + segment.hold;
    }
  }

  let sinceClimb = 0;
  fill(grades, -0.12, () => {
    if (++sinceClimb > 3 && random() < 0.1) {
      sinceClimb = 0;
      return { value: between(0.04, 0.09), ease: 12, hold: between(8, 24) };
    }
    return random() < 0.2 ? { value: -0.2, ease: 15, hold: between(10, 25) } : {
      value: between(-0.34, -0.26),
      ease: between(10, 24),
      hold: between(20, 60),
    };
  });

  for (let i = 1; i < COUNT; i++) {
    ys[i] = ys[i - 1]! + (grades[i - 1]! + grades[i]!) / 2 * STEP;
  }

  // Ramps steepen toward the lip and throw a fast bike into the air.
  const lips: { road: Road; p: number }[] = [];
  function addRamp(road: BuiltRoad, p: number, height: number): void {
    const lip = indexOf(p);
    for (let k = -6; k <= 2; k++) {
      const t = k <= 0 ? ((k + 6) / 6) ** 2 : 1 - smooth(k / 2);
      road.ramps[lip + k] = height * t;
    }
    lips.push({ road, p: pOf(lip) });
  }
  for (let p = 120; p < LENGTH - 100; p += between(60, 130)) {
    // A bike cannot turn in the air.
    if (sweepers.some((s) => p > s.from - 25 && p < s.to)) continue;
    addRamp(gravel, p, between(0.9, 1.5));
    if (random() < 0.35) { // the whole valley steps down behind the lip
      const drop = between(1.2, 2.2);
      const lip = indexOf(p);
      for (let i = lip + 1; i < COUNT; i++) {
        ys[i] = ys[i]! - drop * Math.min(1, (i - lip) / 3);
      }
    }
  }
  for (const track of tracks) {
    const margin = (track.to - track.from) * 0.25;
    for (let p = track.from + margin; p < track.to - margin;) {
      // The bike turns less in the air, so a lip goes where the track bends
      // gently from just before it to well after the landing.
      let lip = p, gentlest = Infinity;
      for (let q = p; q < Math.min(p + 25, track.to - margin); q += 4) {
        const bend = sharpestBend(track, q - 10, q + 30);
        if (bend < gentlest - 0.002) [lip, gentlest] = [q, bend];
      }
      addRamp(track, lip, between(0.7, 1.1));
      p = lip + between(45, 75);
    }
  }

  function closest(x: number, p: number, verges: 0 | 1): Road {
    let best: Road = gravel;
    let distance = Infinity;
    for (const road of roads) {
      if (!isActive(road, p)) continue;
      const d = outside(road, x, p) - road.verge * verges;
      if (d < distance) {
        best = road;
        distance = d;
      }
    }
    return best;
  }
  const nearestRoad = (x: number, p: number) => closest(x, p, 0);
  const boundingRoad = (x: number, p: number) => closest(x, p, 1);

  // Continuous everywhere, so that roads can meet and part smoothly.
  function groundAt(x: number, p: number): number {
    let nearest = Infinity;
    let ramp = 0;
    for (const road of roads) {
      if (!isActive(road, p)) continue;
      const d = outside(road, x, p);
      nearest = Math.min(nearest, d);
      const height = sample(road.ramps, p) * clamp(1 - d / RAMP_SIDE, 0, 1);
      ramp = Math.max(ramp, height);
    }
    const d = Math.max(0, nearest);
    const bank = d < 8 ? 0.02 * d * d : 1.28 + 0.32 * (d - 8);
    // One side of the valley rises while the other falls away.
    const side = Math.tanh((x - sample(base, p)) / 20);
    const tilt = 0.35 + 0.65 * side * Math.sin(p * 0.004);
    const bumps = 0.3 * Math.sin(x * 0.9 + p * 0.35) *
      Math.sin(p * 0.5 - x * 0.3);
    return sample(ys, p) + ramp + bank * tilt + bumps * Math.min(d / 4, 1);
  }

  const beside = (road: Road, p: number, lateral: number) =>
    road.xAt(p) + lateral / Math.cos(road.headingAt(p));
  const clearance = (x: number, p: number) => outside(nearestRoad(x, p), x, p);

  const props: Prop[] = [];
  const forestAt = (p: number) => clamp((p / LENGTH - 0.12) / 0.2, 0, 1);

  // Inside a split fork the forest walls of both tracks come close to the
  // gravel.
  const splitAt = (p: number) =>
    split && tracks.some((t) => p > t.from && p < t.to);

  /** Plants something unless it would stand too close to a road. */
  function plant(x: number, p: number, kind: Prop["kind"], size: number): void {
    const tree = kind === "tree";
    if (
      !tree && outside(gravel, x, p) < 8 &&
      crowds.some((c) => p > c.from && p < c.to)
    ) return;
    for (const l of landmarks) {
      if (Math.hypot(l.x - x, l.p - p) < l.size + (tree ? 2 : 0.5)) return;
    }
    for (const road of roads) {
      if (!isActive(road, p)) continue;
      const gap = road.kind === "gravel"
        ? tree ? splitAt(p) ? 4.8 : 7.5 : 2
        : tree
        ? 1.4 + size * 0.12
        : 0.6 + size * 0.5;
      if (outside(road, x, p) < gap) return;
    }
    props.push({ kind, x, p, size, variant: random(), facing: 0 });
  }

  const crowds = [
    { from: -8, to: 35 },
    { from: LENGTH - 70, to: LENGTH + 75 },
    ...lips.filter((lip, i) => lip.road === gravel && i % 5 === 2)
      .map((lip) => ({ from: lip.p - 8, to: lip.p + 22 })),
    ...forks.filter((_, i) => i % 2 === 1)
      .map((fork) => ({ from: fork.from - 22, to: fork.from + 8 })),
  ];

  // Landmarks come first, and keep the trees away.
  const landmarks: Prop[] = [];
  for (let p = 40; p < LENGTH + 100; p += between(35, 70)) {
    const size = between(3, 5);
    const side = random() < 0.5 ? -1 : 1;
    const x = beside(gravel, p, side * (GRAVEL_HALF_WIDTH + 6.5 + size));
    if (roads.some((r) => isActive(r, p) && outside(r, x, p) < size + 1.5)) {
      continue;
    }
    // Between split roads, the forest walls need all the room.
    if (split && tracks.some((t) => p > t.from - 10 && p < t.to + 10)) {
      continue;
    }
    landmarks.push({
      kind: "landmark",
      x,
      p,
      size,
      variant: random(),
      facing: 0,
    });
  }
  props.push(...landmarks);

  // Open country, or forest around everything.
  for (let p = FROM; p < TO; p += 2) {
    const forest = forestAt(p);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 1 + 3 * forest; i++) {
        const tree = random() < forest;
        if (!tree && random() < 0.5) continue;
        const x = beside(gravel, p, side * (5 + random() ** 1.5 * 65));
        const kind = tree ? "tree" : random() < 0.4 ? "rock" : "bush";
        plant(x, p, kind, tree ? between(7, 13) : between(0.4, 1.3));
      }
    }
  }
  // Walls along the tracks, so that only the path ahead is visible.
  for (const track of tracks) {
    for (let p = track.from; p < track.to; p += 1.4) {
      const tree = random() < forestAt(p);
      for (const side of [-1, 1]) {
        for (let row = 0; row < 3; row++) {
          const size = tree ? between(6.5, 11) : between(0.9, 1.7);
          const gap = tree ? 1.5 + size * 0.12 : 0.7 + size * 0.5;
          const d = track.halfWidth + gap + row * 2.6 + between(0, 1.2);
          const q = p + between(-0.6, 0.6);
          const x = beside(track, q, side * d);
          plant(x, q, tree ? "tree" : random() < 0.25 ? "rock" : "bush", size);
        }
      }
    }
  }
  for (const road of roads) {
    for (let p = road.from; p < road.to; p += 1.5) { // shows speed
      for (const side of [-1, 1]) {
        const x = beside(road, p, side * (road.halfWidth + between(0.2, 2.5)));
        const size = between(0.25, 0.7);
        if (clearance(x, p) > 0.1) {
          props.push({
            kind: "tuft",
            x,
            p,
            size,
            variant: random(),
            facing: 0,
          });
        }
      }
    }
  }
  for (let p = 0; p < LENGTH; p += 12) {
    for (const side of [-1, 1]) {
      const x = beside(gravel, p, side * (GRAVEL_HALF_WIDTH + 0.7));
      if (clearance(x, p) > 0.4) {
        props.push({
          kind: "pole",
          x,
          p,
          size: 1.8,
          variant: random(),
          facing: 0,
        });
      }
    }
  }

  const obstacles: Obstacle[] = [];
  const nearRamp = (road: Road, p: number) =>
    lips.some((lip) => lip.road === road && p > lip.p - 8 && p < lip.p + 30);
  for (let p = 90; p < LENGTH - 60; p += between(14, 34)) {
    if (nearRamp(gravel, p)) continue; // never punish a jump
    // Some rocks come as a row that blocks one side of the road.
    const lateral = between(-0.8, 0.8) * GRAVEL_HALF_WIDTH;
    const rocks = random() < 0.3 ? 3 : 1;
    for (let i = 0; i < rocks; i++) {
      const at = lateral - Math.sign(lateral) * i * 1.1;
      obstacles.push({
        x: beside(gravel, p, at),
        p,
        radius: between(0.3, 0.5),
      });
    }
  }
  for (const track of tracks) {
    const margin = (track.to - track.from) * 0.2; // clear until the roads part
    for (
      let p = track.from + margin;
      p < track.to - margin;
      p += between(13, 26)
    ) {
      if (nearRamp(track, p)) continue;
      const row = random() < 0.25; // blocks the track: jump
      const laterals = row ? [-1.1, -0.35, 0.35, 1.1] : [between(-1, 1)];
      for (const lateral of laterals) {
        obstacles.push({
          x: beside(track, p, lateral),
          p,
          radius: row ? 0.3 : between(0.25, 0.4),
        });
      }
    }
  }

  // Spectators have their own generator, so that they never change the ride.
  const fun = createRandom(seed + 1000);
  function stand(
    kind: Prop["kind"],
    p: number,
    side: number,
    d: number,
    size: number,
  ): void {
    const x = beside(gravel, p, side * (GRAVEL_HALF_WIDTH + d));
    for (const road of roads) {
      if (!isActive(road, p)) continue;
      if (outside(road, x, p) < road.verge + 0.4) return;
    }
    const along = gravel.headingAt(p);
    const facing = kind === "fence" ? along : along - side * Math.PI / 2;
    props.push({ kind, x, p, size, variant: fun(), facing });
  }
  for (const { from, to } of crowds) {
    for (const side of [-1, 1]) {
      for (let p = from; p < to; p += 2.5) stand("fence", p, side, 4.6, 2.5);
      for (let p = from; p < to; p += 1.1) {
        for (const d of [5.2, 6.3]) {
          const size = 0.95 + fun() * 0.9; // children and adults
          const q = p + fun() * 0.5;
          if (fun() < 0.5) stand("fan", q, side, d + fun() * 0.4, size);
        }
      }
      for (let p = from; p <= to; p += 14) stand("flag", p, side, 4.9, 6);
    }
  }
  const quiet = (p: number) =>
    crowds.every((c) => p < c.from - 10 || p > c.to + 10);
  for (let p = 60; p < LENGTH - 90; p += 30 + fun() * 40) {
    const side = fun() < 0.5 ? -1 : 1;
    if (!quiet(p)) continue;
    const pick = fun();
    if (pick < 0.4) stand("family", p, side, 5 + fun() * 1.2, 1.7);
    else if (pick < 0.6) stand("flag", p, side, 4.8, 5 + fun() * 2);
    else {
      const length = 15 + fun() * 25;
      for (let q = p; q < p + length && quiet(q); q += 2.5) {
        stand("fence", q, side, 4.7, 2.5);
      }
    }
  }

  // Optional content. Each has its own generator, so that switching one on or
  // off leaves the rest of the level as it was.
  const wet = createRandom(seed + 2000);
  const wetBetween = (lo: number, hi: number) => lo + wet() * (hi - lo);
  const allPatches: Patch[] = [];
  for (let p = 220, i = 0; p < LENGTH - 150; p += wetBetween(110, 190), i++) {
    if (nearRamp(gravel, p) || !quiet(p)) continue;
    // In the middle, or against one edge: there is always room to pass.
    const middle = wet() < 0.3;
    const halfWidth = middle ? wetBetween(1, 1.3) : wetBetween(1.2, 2);
    const lateral = middle
      ? 0
      : (wet() < 0.5 ? -1 : 1) * (GRAVEL_HALF_WIDTH - halfWidth + 0.4);
    allPatches.push({
      kind: i % 2 === 0 ? winter ? "ice" : "water" : mud,
      p,
      lateral,
      halfLength: wetBetween(3, 5),
      halfWidth,
    });
  }
  // Ice takes the place of water; loose snow or leaf piles, which drag, that
  // of mud.
  const patches = allPatches.filter((patch) =>
    patch.kind === "water" || patch.kind === "ice"
      ? features.water
      : features.mud
  );
  const inPatch = (x: number, p: number, margin: number) =>
    patches.some((patch) => {
      const along = (p - patch.p) / (patch.halfLength + margin);
      const lateral = (x - gravel.xAt(p)) * Math.cos(gravel.headingAt(p));
      const across = (lateral - patch.lateral) / (patch.halfWidth + margin);
      return along * along + across * across < 1;
    });

  // Flags are sparse early and gather toward the finish; the last stretch
  // keeps them all. The others become old bare trees in the same spots.
  const keepsFlag = (prop: Prop) =>
    prop.p >= LENGTH - ALL_FLAGS ||
    prop.variant < 0.2 + 0.8 * clamp(prop.p / (LENGTH - ALL_FLAGS), 0, 1) ** 2;

  const runners: Runner[] = [];
  const wild = createRandom(seed + 3000);
  const wildBetween = (lo: number, hi: number) => lo + wild() * (hi - lo);
  for (const track of tracks) {
    const length = track.to - track.from;
    for (
      let p = track.from + length * wildBetween(0.25, 0.35);
      p < track.to - length * 0.2;
      p += wildBetween(45, 80)
    ) {
      const pick = wild();
      const kind = pick < 0.35
        ? "rabbit"
        : pick < 0.55
        ? "owl"
        : pick < 0.75
        ? "bear"
        : "moose";
      const side = wild() < 0.5 ? -1 : 1;
      // Slow enough to be seen coming for a while.
      const span = wildBetween(90, 140);
      // Partly across the track as the rider arrives: pass on the other side.
      const arrival = wildBetween(0.45, 0.62);
      const reach = kind === "owl" ? 10 : 8;
      // Some change their minds halfway and turn back.
      const turns = wild() < 0.35;
      const deepest = wildBetween(-0.3, 0.9);
      // In a split fork the end toward the gravel stays off its rideable
      // strip.
      let near = reach, far = reach;
      if (split) {
        const toward = Math.sign(gravel.xAt(p) - track.xAt(p));
        const room = outside(gravel, track.xAt(p), p) - gravel.verge - 2;
        if (room < 3) continue;
        if (toward === side) near = Math.min(reach, room);
        else far = Math.min(reach, room);
      }
      if (features.animals) {
        runners.push({
          kind,
          p,
          from: beside(track, p, -side * far),
          to: beside(track, p, side * (turns ? deepest : near)),
          back: turns,
          circle: 0,
          height: kind === "owl" ? 1.3 : 0,
          radius: { rabbit: 0.35, owl: 0.7, bear: 0.9, moose: 1 }[kind],
          start: p - arrival * span,
          span,
          variant: wild(),
        });
      }
    }
  }
  const crazy = createRandom(seed + 4000);
  const crazyBetween = (lo: number, hi: number) => lo + crazy() * (hi - lo);
  // Fans with a BlueCow wait on long straights, and step a little onto the
  // road as the rider comes; they never cross it.
  // Fans wait on the side of the gravel away from any track, so that they are
  // never by a single track.
  // In a split fork there is a track on both sides.
  const fanSide = (p: number, side: number) => {
    if (split && tracks.some((t) => p > t.from - 20 && p < t.to + 20)) {
      return 0;
    }
    for (const s of [side, -side]) {
      const from = beside(gravel, p, -s * (GRAVEL_HALF_WIDTH + 8));
      if (nearestRoad(from, p).kind === "gravel") return s;
    }
    return 0;
  };
  const straight = (p: number) =>
    // About the straightest third of the gravel.
    Math.abs(gravel.headingAt(p + 50) - gravel.headingAt(p - 50)) < 0.28 &&
    Math.abs(gravel.headingAt(p + 15) - gravel.headingAt(p - 15)) < 0.17;
  // Not before a quarter of the way down.
  for (let p = LENGTH * 0.25; p < LENGTH - 120; p += crazyBetween(25, 45)) {
    if (runners.some((r) => r.kind === "fan" && p - r.p < 150)) continue;
    const side = fanSide(p, crazy() < 0.5 ? -1 : 1);
    // Walking pace: they set off early and are long in view.
    const span = crazyBetween(200, 300);
    const variant = crazy();
    if (!features.fans || !quiet(p) || nearRamp(gravel, p)) continue;
    if (!straight(p) || side === 0) continue;
    if (allPatches.some((patch) => Math.abs(patch.p - p) < 15)) continue;
    runners.push({
      kind: "fan",
      p,
      from: beside(gravel, p, -side * (GRAVEL_HALF_WIDTH + 8)),
      to: beside(gravel, p, -side * (GRAVEL_HALF_WIDTH - 1.2)),
      back: true,
      circle: 0,
      height: 0,
      radius: 0.45,
      start: p - 0.5 * span, // furthest out as the rider arrives
      span,
      variant,
    });
  }
  // A bonus fan on the first straight after the first shortcut.
  const first = tracks.reduce((a, b) => a.from < b.from ? a : b, tracks[0]!);
  for (let p = first.to + 15; features.fans && p < first.to + 300; p += 5) {
    if (!straight(p) || !quiet(p) || nearRamp(gravel, p)) continue;
    if (allPatches.some((patch) => Math.abs(patch.p - p) < 15)) continue;
    const side = fanSide(p, crazy() < 0.5 ? -1 : 1);
    if (side === 0) continue;
    const span = crazyBetween(200, 300);
    runners.push({
      kind: "fan",
      p,
      from: beside(gravel, p, -side * (GRAVEL_HALF_WIDTH + 8)),
      to: beside(gravel, p, -side * (GRAVEL_HALF_WIDTH - 1.2)),
      back: true,
      circle: 0,
      height: 0,
      radius: 0.45,
      start: p - 0.5 * span,
      span,
      variant: crazy(),
    });
    break;
  }
  // Some families lose their dog, which runs big circles on the road.
  const loose = createRandom(seed + 5000);
  const looseBetween = (lo: number, hi: number) => lo + loose() * (hi - lo);
  for (const family of props) {
    if (family.kind !== "family") continue;
    const escapes = loose() < 0.55;
    const radius = looseBetween(2.5, 5);
    const lateral = looseBetween(-1.5, 1.5);
    const variant = loose();
    if (!features.dogs || !escapes) continue;
    // Circles right in front of its family, which is also where it runs home.
    const p = family.p;
    if (allPatches.some((patch) => Math.abs(patch.p - p) < 12)) continue;
    if (nearRamp(gravel, p)) continue;
    const side = Math.sign(family.x - gravel.xAt(family.p)) || 1;
    runners.push({
      kind: "dog",
      p,
      from: beside(gravel, p, side * (GRAVEL_HALF_WIDTH + 3.5)),
      to: beside(gravel, p, lateral),
      back: false,
      circle: radius,
      height: 0,
      radius: 0.3 + 0.25 * variant, // bigger dogs are wider
      start: p - 90,
      span: 25,
      variant,
    });
  }
  runners.sort((a, b) => a.p - b.p);

  return {
    number,
    theme,
    length: LENGTH,
    from: FROM,
    to: TO,
    roads,
    forestAt,
    props: props.map((prop) =>
      prop.kind === "flag" && !keepsFlag(prop)
        ? { ...prop, kind: "snag" }
        : prop
    ),
    // No rocks in the water or mud, nor by a fan: a BlueCow should not be
    // spilled the moment it is grabbed.
    obstacles: obstacles.filter(({ x, p }) =>
      !inPatch(x, p, 1.5) &&
      !runners.some((fan) =>
        fan.kind === "fan" && Math.abs(fan.p - p) < 20 &&
        nearestRoad(x, p).kind === "gravel"
      )
    ),
    patches,
    runners: runners.slice(0, RUNNER_COUNT),
    nearestRoad,
    boundingRoad,
    groundAt,
  };
}
