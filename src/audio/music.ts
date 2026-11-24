import type { AudioBus } from "../contracts.ts";

export const STEPS = 64; // four bars of sixteenth notes
const STEP_SECONDS = 60 / 112 / 4;
const LOOKAHEAD_SECONDS = 0.2;
const ROOTS = [45, 41, 48, 43]; // MIDI: A, F, C, G
const ARPEGGIO = [0, 7, 12, 16, 19, 16, 12, 7];

export interface Note {
  readonly midi: number;
  readonly type: OscillatorType;
  readonly seconds: number;
  readonly gain: number;
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** The composition: pure data for one step of the loop. */
export function notesAt(step: number): Note[] {
  const bar = Math.floor(step / 16) % ROOTS.length;
  const root = ROOTS[bar]!;
  const notes: Note[] = [];
  if (step % 4 === 0) {
    notes.push({ midi: root - 12, type: "triangle", seconds: 0.35, gain: 0.7 });
  }
  if (step % 2 === 0) {
    let interval = ARPEGGIO[(step / 2) % ARPEGGIO.length]!;
    if (bar === 0 && interval === 16) interval = 15; // A minor
    notes.push({
      midi: root + 12 + interval,
      type: "square",
      seconds: 0.18,
      gain: 0.15,
    });
  }
  return notes;
}

function play({ context, music }: AudioBus, note: Note, time: number): void {
  const oscillator = new OscillatorNode(context, {
    type: note.type,
    frequency: midiToHz(note.midi),
  });
  const envelope = new GainNode(context, { gain: 0 });
  envelope.gain.setValueAtTime(0, time);
  envelope.gain.linearRampToValueAtTime(note.gain, time + 0.01);
  envelope.gain.exponentialRampToValueAtTime(0.001, time + note.seconds);
  oscillator.connect(envelope).connect(music);
  oscillator.start(time);
  oscillator.stop(time + note.seconds);
}

/** Schedules notes slightly ahead on the audio clock, which timers alone cannot match. */
export function startMusic(bus: AudioBus): void {
  let step = 0;
  let nextTime = bus.context.currentTime + 0.05;
  setInterval(() => {
    while (nextTime < bus.context.currentTime + LOOKAHEAD_SECONDS) {
      // After a main-thread stall, drop missed notes instead of bunching them up.
      if (nextTime >= bus.context.currentTime) {
        for (const note of notesAt(step)) play(bus, note, nextTime);
      }
      step = (step + 1) % STEPS;
      nextTime += STEP_SECONDS;
    }
  }, 50);
}
