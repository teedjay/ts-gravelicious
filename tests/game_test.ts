import { createFpsCounter } from "../src/game/fps.ts";
import { hit, initialState, step } from "../src/game/state.ts";
import { assert, assertNear } from "./assert.ts";

Deno.test("step advances time and rotation without mutating its input", () => {
  const next = step(initialState, 0.1);
  assertNear(next.time, 0.1);
  assert(next.angleY > initialState.angleY);
  assert(initialState.time === 0);
});

Deno.test("hit pulses, then decays to exactly zero", () => {
  let state = hit(initialState);
  assert(state.pulse === 1);
  for (let i = 0; i < 20; i++) state = step(state, 0.1);
  assert(state.pulse === 0);
});

Deno.test("fps counter reports 60 at 60 Hz", () => {
  const fps = createFpsCounter();
  let value: number | undefined;
  for (let i = 0; i <= 60 && value === undefined; i++) {
    value = fps(i * 1000 / 60);
  }
  assert(value === 60, `Got ${value}`);
});
