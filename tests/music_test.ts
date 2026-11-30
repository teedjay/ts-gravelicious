import { midiToHz, notesAt, SONGS, stepsOf } from "../src/audio/music.ts";
import { assert, assertNear } from "./assert.ts";

Deno.test("MIDI 69 is 440 Hz", () => assertNear(midiToHz(69), 440));

Deno.test("five songs in order, one per theme first, each with its own sound", () => {
  assert(
    SONGS.map((song) => song.name).join() ===
      "Summer Breeze,Black Ice,Sakura Rush,Midnight Moose,Fjord Rocket",
  );
  assert(new Set(SONGS.map((song) => song.name)).size === 5);
  const ice = SONGS.find((song) => song.name === "Black Ice")!;
  const others = SONGS.filter((song) => song !== ice);
  assert(others.every((song) => song.voices.lead !== ice.voices.lead));
  const rocket = SONGS.find((song) => song.name === "Fjord Rocket")!;
  assert(rocket.voices.lead !== SONGS[0]!.voices.lead, "Same lead");
  assert(rocket.voices.bass !== SONGS[0]!.voices.bass, "Same bass");
  assert(rocket.bpm !== SONGS[0]!.bpm);
});

Deno.test("every note in every song is audible and well formed", () => {
  for (const song of SONGS) {
    assert(song.harmony.length === song.melody.length, `${song.name}: bars`);
    assert(song.bass.length === 16, `${song.name}: bass pattern`);
    const counts = new Map<string, number>();
    for (let step = 0; step < stepsOf(song); step++) {
      for (const note of notesAt(song, step)) {
        counts.set(note.instrument, (counts.get(note.instrument) ?? 0) + 1);
        const hz = midiToHz(note.midi);
        assert(
          hz > 20 && hz < 4000 && note.seconds > 0 && note.gain > 0 &&
            note.gain <= 1,
          `${song.name} at step ${step}`,
        );
      }
    }
    // Every voice the song chose plays, and nothing else does.
    const voices = new Set([...Object.values(song.voices), "hat"]);
    const stabs = counts.has("orchestra");
    if (stabs) voices.add("orchestra"); // hits come from the groove
    for (const voice of voices) {
      assert(counts.has(voice), `${song.name} has no ${voice}`);
    }
    for (const played of counts.keys()) {
      assert(voices.has(played), `${song.name} plays a stray ${played}`);
    }
  }
});

Deno.test("every melody phrase fits its bar", () => {
  for (const song of SONGS) {
    song.melody.forEach((phrase, bar) => {
      for (const [at, , length] of phrase) {
        assert(at >= 0 && at + length <= 16, `${song.name} bar ${bar + 1}`);
      }
    });
  }
});
