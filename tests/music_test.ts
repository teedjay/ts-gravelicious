import { midiToHz, notesAt, STEPS } from "../src/audio/music.ts";
import { assert, assertNear } from "./assert.ts";

Deno.test("MIDI 69 is 440 Hz", () => assertNear(midiToHz(69), 440));

Deno.test("every note in the loop is audible and well formed", () => {
  let count = 0;
  for (let step = 0; step < STEPS; step++) {
    for (const note of notesAt(step)) {
      count++;
      const hz = midiToHz(note.midi);
      assert(
        hz > 20 && hz < 4000 && note.seconds > 0 && note.gain > 0 &&
          note.gain <= 1,
      );
    }
  }
  assert(count > 0);
});
