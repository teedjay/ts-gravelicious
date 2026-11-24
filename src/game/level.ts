import type { Level, Obstacle, Prop, Road } from "../contracts.ts";
import { createRandom } from "./random.ts";

const LENGTH = 2500;
const FROM = -80;
const TO = LENGTH + 400;
const STEP = 2; // meters of p between samples
const COUNT = (TO - FROM) / STEP + 1;
const GRAVEL_HALF_WIDTH = 3.5;
const TRACK_HALF_WIDTH = 1.4;
const MAX_HEADING = 0.9; // keeps roads moving forward, so they never turn back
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
    ramps: new Float64Array(COUNT),
    xAt: (p) => sample(xs, p),
    headingAt: (p) => sample(headings, p),
  };
}

// The gravel counts even just outside the terrain, where normals are sampled.
const isActive = (road: Road, p: number) =>
  road.kind === "gravel" || (p >= road.from && p <= road.to);

/** Distance outside the road's edge; negative on the road. */
const outside = (road: Road, x: number, p: number) =>
  Math.abs(x - road.xAt(p)) * Math.cos(road.headingAt(p)) - road.halfWidth;

export function createLevel(seed: number): Level {
  const random = createRandom(seed);
  const between = (lo: number, hi: number) => lo + random() * (hi - lo);
  const ys = new Float64Array(COUNT);
  const grades = new Float64Array(COUNT);

  // The base line: bends between the forks, straight through them.
  const headings = new Float64Array(COUNT);
  const forks: { from: number; to: number }[] = [];
  {
    let value = 0;
    let p = 20;
    const turn = (next: number) => {
      const ease = 18 + Math.abs(next - value) * between(38, 60);
      for (let i = indexOf(p); i < COUNT; i++) {
        const t = clamp((pOf(i) - p) / ease, 0, 1);
        headings[i] = value + (next - value) * smooth(t);
      }
      value = next;
      p += ease;
    };
    while (p < LENGTH - 600) {
      const side = value > 0.1
        ? -1
        : value < -0.1
        ? 1
        : random() < 0.5
        ? -1
        : 1;
      turn(side * between(0.35, MAX_HEADING));
      turn(between(-0.3, 0.3));
      const length = between(250, 320);
      forks.push({ from: p, to: p + length });
      p += length + between(0, 15);
    }
    while (p < LENGTH - 100) {
      turn((value > 0 ? -1 : 1) * between(0.3, MAX_HEADING));
      p += between(0, 12);
    }
    turn(0);
  }
  const base = new Float64Array(COUNT);
  for (let i = 1; i < COUNT; i++) {
    const slope = (Math.tan(headings[i - 1]!) + Math.tan(headings[i]!)) / 2;
    base[i] = base[i - 1]! + slope * STEP;
  }

  /** Moves a line sideways inside a fork, with bends, and back again. */
  function swing(
    out: Float64Array,
    fork: { from: number; to: number },
    offset: number,
    bend: number,
    period: number,
  ): void {
    const length = fork.to - fork.from;
    const phase = random() * 2 * Math.PI;
    for (let i = indexOf(fork.from); i <= indexOf(fork.to); i++) {
      const t = clamp((pOf(i) - fork.from) / length, 0, 1);
      const away = smooth(Math.min(1, Math.min(t, 1 - t) / 0.3));
      const wave = Math.sin(
        phase + (pOf(i) - fork.from) * 2 * Math.PI / period,
      );
      out[i] = out[i]! + offset * away + bend * wave * away * away;
    }
  }

  const gravelXs = base.slice();
  const tracks: BuiltRoad[] = [];
  forks.forEach((fork, index) => {
    const side = random() < 0.5 ? -1 : 1; // where the gravel swings out
    swing(gravelXs, fork, side * between(25, 30), 6, between(105, 120));
    // Every other fork has a third route.
    const offsets = index % 2 === 0 ? [-8] : [0, -24];
    offsets.forEach((offset, i) => {
      const xs = base.slice();
      swing(xs, fork, side * offset, 2.5, between(72, 85));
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
  fill(grades, -0.05, () => {
    if (++sinceClimb > 3 && random() < 0.35) {
      sinceClimb = 0;
      return { value: between(0.04, 0.09), ease: 12, hold: between(8, 24) };
    }
    return random() < 0.2
      ? { value: -0.01, ease: 20, hold: between(20, 45) }
      : {
        value: between(-0.2, -0.06),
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
    let p = track.from + margin;
    for (; p < track.to - margin; p += between(45, 75)) {
      addRamp(track, p, between(0.7, 1.1));
    }
  }

  function nearestRoad(x: number, p: number): Road {
    let best: Road = gravel;
    let distance = outside(gravel, x, p);
    for (const track of tracks) {
      if (!isActive(track, p)) continue;
      const d = outside(track, x, p);
      if (d < distance) {
        best = track;
        distance = d;
      }
    }
    return best;
  }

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
  for (let p = FROM; p < TO; p += 2) {
    const t = p / LENGTH;
    const forest = clamp((t - 0.2) / 0.35, 0, 1);
    for (const side of [-1, 1]) {
      if (random() > 0.4 + 0.5 * forest) continue;
      const tree = random() < forest;
      const x = beside(gravel, p, side * (5 + random() ** 1.5 * 70));
      if (clearance(x, p) < (tree ? 7.5 : 2)) continue;
      const kind = tree ? "tree" : random() < 0.4 ? "rock" : "bush";
      props.push({
        kind,
        x,
        p,
        size: tree ? between(5, 11) : between(0.4, 1.3),
      });
    }
  }
  for (const road of roads) {
    for (let p = road.from; p < road.to; p += 1.5) { // shows speed
      for (const side of [-1, 1]) {
        const x = beside(road, p, side * (road.halfWidth + between(0.2, 2.5)));
        const size = between(0.25, 0.7);
        if (clearance(x, p) > 0.1) props.push({ kind: "tuft", x, p, size });
      }
    }
  }
  for (let p = 0; p < LENGTH; p += 12) {
    for (const side of [-1, 1]) {
      const x = beside(gravel, p, side * (GRAVEL_HALF_WIDTH + 0.7));
      if (clearance(x, p) > 0.4) props.push({ kind: "pole", x, p, size: 1.8 });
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

  return {
    length: LENGTH,
    from: FROM,
    to: TO,
    roads,
    props,
    obstacles,
    nearestRoad,
    groundAt,
  };
}
