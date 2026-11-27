// "Gravel Rush": an original chip tune in E minor, built from SID-style voices.
import type { AudioBus } from "../contracts.ts";

const BARS = 16;
export const STEPS = BARS * 16; // sixteenth notes
const STEP_SECONDS = 60 / 150 / 4;
const LOOKAHEAD_SECONDS = 0.2;
const ARPEGGIO_SECONDS = 1 / 50; // one chord tone per PAL frame
const ECHO_STEPS = 3;

export type Instrument = "lead" | "chord" | "bass" | "kick" | "snare" | "hat";

export interface Note {
  readonly instrument: Instrument;
  readonly midi: number;
  readonly seconds: number;
  readonly gain: number;
  readonly chord?: readonly number[]; // semitones, cycled as an arpeggio
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

const MINOR = [0, 3, 7, 12];
const MAJOR = [0, 4, 7, 12];

/** Bass root and chord for each bar: Em C D B twice, then Am C G D Am C B B. */
const HARMONY: readonly (readonly [number, readonly number[]])[] = [
  [40, MINOR],
  [36, MAJOR],
  [38, MAJOR],
  [35, MAJOR],
  [40, MINOR],
  [36, MAJOR],
  [38, MAJOR],
  [35, MAJOR],
  [45, MINOR],
  [36, MAJOR],
  [43, MAJOR],
  [38, MAJOR],
  [45, MINOR],
  [36, MAJOR],
  [35, MAJOR],
  [35, MAJOR],
];

// The lead, per bar: step, MIDI note and length in steps.
type Phrase = readonly (readonly [number, number, number])[];
const HOOK: readonly Phrase[] = [
  [[0, 76, 3], [3, 71, 3], [6, 76, 2], [8, 78, 2], [10, 79, 3], [13, 78, 1], [
    14,
    76,
    2,
  ]],
  [[0, 79, 3], [3, 76, 3], [6, 72, 2], [8, 74, 2], [10, 76, 4], [14, 79, 2]],
  [[0, 78, 3], [3, 74, 3], [6, 78, 2], [8, 81, 2], [10, 79, 2], [12, 78, 2], [
    14,
    74,
    2,
  ]],
  [[0, 75, 6], [6, 78, 2], [8, 83, 4], [12, 81, 2], [14, 78, 2]],
];
const TURN: Phrase = [[0, 75, 4], [4, 78, 4], [8, 83, 6], [14, 79, 2]];
const CLIMB: readonly Phrase[] = [
  [[0, 81, 4], [4, 79, 2], [6, 76, 2], [8, 72, 4], [12, 76, 2], [14, 79, 2]],
  [[0, 84, 4], [4, 83, 2], [6, 79, 2], [8, 76, 4], [12, 79, 4]],
  [[0, 83, 4], [4, 79, 2], [6, 74, 2], [8, 71, 4], [12, 74, 2], [14, 79, 2]],
  [[0, 81, 6], [6, 78, 2], [8, 74, 4], [12, 78, 4]],
];
const PEAK: Phrase = [[0, 83, 4], [4, 81, 2], [6, 78, 2], [8, 75, 4], [
  12,
  78,
  2,
], [14, 81, 2]];
const RUN: Phrase = [[0, 83, 12], [12, 71, 1], [13, 75, 1], [14, 78, 1], [
  15,
  81,
  1,
]];
const MELODY: readonly Phrase[] = [
  ...HOOK,
  ...HOOK.slice(0, 3),
  TURN,
  ...CLIMB,
  CLIMB[0]!,
  CLIMB[1]!,
  PEAK,
  RUN,
];

// A galloping bass: octave jumps on sixteenths, the fifth for a lift.
const BASS = [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 12, 0, 0, 12, 7, 12];

function leadAt(step: number): Note | undefined {
  const wrapped = (step % STEPS + STEPS) % STEPS;
  const phrase = MELODY[Math.floor(wrapped / 16)]!;
  const found = phrase.find(([at]) => at === wrapped % 16);
  if (!found) return undefined;
  const [, midi, length] = found;
  return {
    instrument: "lead",
    midi,
    seconds: length * STEP_SECONDS * 0.95,
    gain: 0.3,
  };
}

/** The composition: pure data for one step of the loop. */
export function notesAt(step: number): Note[] {
  const bar = Math.floor(step / 16) % BARS;
  const beat = step % 16;
  const [root, chord] = HARMONY[bar]!;
  const climb = bar >= 8;
  const fill = (bar === 7 || bar === 15) && beat >= 12;
  const notes: Note[] = [];

  const lead = leadAt(step);
  if (lead) notes.push(lead);
  // The echo: the same note, quieter, a dotted eighth later.
  const echo = leadAt(step - ECHO_STEPS);
  if (echo) {
    notes.push({ ...echo, gain: 0.1, seconds: Math.min(echo.seconds, 0.25) });
  }

  notes.push({
    instrument: "bass",
    midi: root + BASS[beat]!,
    seconds: STEP_SECONDS * 0.9,
    gain: beat % 4 === 0 ? 0.55 : 0.4,
  });

  if (beat % 4 === 2 || (climb && beat % 4 === 3)) {
    notes.push({
      instrument: "chord",
      midi: root + 24,
      seconds: STEP_SECONDS * 1.6,
      gain: 0.12,
      chord,
    });
  }

  if (beat % 4 === 0 && !fill) {
    notes.push({ instrument: "kick", midi: 36, seconds: 0.16, gain: 0.9 });
  }
  if (beat === 4 || beat === 12 || fill) {
    notes.push({
      instrument: "snare",
      midi: 57,
      seconds: 0.16,
      gain: fill ? 0.35 + 0.1 * (beat - 12) : 0.6,
    });
  }
  if (!fill && (beat % 2 === 1 || (climb && beat % 4 === 2))) {
    notes.push({
      instrument: "hat",
      midi: 96,
      seconds: beat % 4 === 2 ? 0.08 : 0.04,
      gain: 0.22,
    });
  }
  return notes;
}

// Synthesis: SID-style voices from native Web Audio nodes.

let noise: AudioBuffer | undefined;
const pulses = new Map<number, PeriodicWave>();

function noiseOf(context: BaseAudioContext): AudioBuffer {
  if (noise?.sampleRate !== context.sampleRate) {
    noise = new AudioBuffer({
      length: context.sampleRate,
      sampleRate: context.sampleRate,
    });
    const data = noise.getChannelData(0);
    let seed = 0x1234567; // a shift register, like the SID's noise
    for (let i = 0; i < data.length; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      data[i] = (seed >>> 0) / 0x80000000 - 1;
    }
  }
  return noise;
}

/** A pulse wave with the given duty cycle, from its Fourier series. */
function pulseOf(context: BaseAudioContext, duty: number): PeriodicWave {
  let wave = pulses.get(duty);
  if (!wave) {
    const real = new Float32Array(32), imag = new Float32Array(32);
    for (let n = 1; n < 32; n++) {
      real[n] = 2 / (n * Math.PI) * Math.sin(n * Math.PI * duty);
    }
    wave = context.createPeriodicWave(real, imag);
    pulses.set(duty, wave);
  }
  return wave;
}

/** A SID-style ADSR envelope into the music bus; returns its input. */
function envelope(
  { context, music }: AudioBus,
  time: number,
  note: Note,
  attack: number,
  sustain: number,
  release: number,
): GainNode {
  const gain = new GainNode(context, { gain: 0 });
  const end = time + note.seconds;
  // Hard restart: every note starts from silence, so attacks stay crisp.
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(note.gain, time + attack);
  gain.gain.setTargetAtTime(note.gain * sustain, time + attack, 0.05);
  gain.gain.setTargetAtTime(0, end, release / 4);
  gain.connect(music);
  return gain;
}

function oscillator(
  context: BaseAudioContext,
  hz: number,
  time: number,
  stop: number,
  wave: OscillatorType | PeriodicWave,
): OscillatorNode {
  const node = wave instanceof PeriodicWave
    ? new OscillatorNode(context, { periodicWave: wave, frequency: hz })
    : new OscillatorNode(context, { type: wave, frequency: hz });
  node.start(time);
  node.stop(stop);
  return node;
}

function noiseSource(
  context: BaseAudioContext,
  time: number,
  stop: number,
): AudioBufferSourceNode {
  const node = new AudioBufferSourceNode(context, { buffer: noiseOf(context) });
  node.start(time, Math.random() * 0.5);
  node.stop(stop);
  return node;
}

/** Synthesizes one note on the music bus at an audio clock time. */
export function play(bus: AudioBus, note: Note, time: number): void {
  const { context } = bus;
  const hz = midiToHz(note.midi);
  const stop = time + note.seconds + 0.25;
  switch (note.instrument) {
    case "lead": {
      // Pulse width modulation: a saw minus a delayed saw is a pulse whose
      // width is the delay, swept by a slow LFO.
      const out = envelope(bus, time, note, 0.005, 0.8, 0.12);
      const vibrato = oscillator(context, 5.5, time, stop, "sine");
      const depth = new GainNode(context, { gain: 0 });
      // Vibrato fades in on held notes, as SID players did by hand.
      depth.gain.setValueAtTime(0, time + 0.15);
      depth.gain.linearRampToValueAtTime(hz * 0.012, time + 0.4);
      vibrato.connect(depth);
      const width = oscillator(context, 2.5, time, stop, "sine");
      const sweep = new GainNode(context, { gain: 0.15 / hz });
      width.connect(sweep);
      const delay = new DelayNode(context, { delayTime: 0.3 / hz });
      sweep.connect(delay.delayTime);
      const invert = new GainNode(context, { gain: -1 });
      for (const target of [out, delay]) {
        const saw = oscillator(context, hz, time, stop, "sawtooth");
        // A quick slide up into each note.
        saw.frequency.setValueAtTime(hz * 0.94, time);
        saw.frequency.exponentialRampToValueAtTime(hz, time + 0.04);
        depth.connect(saw.frequency);
        saw.connect(target);
      }
      delay.connect(invert).connect(out);
      break;
    }
    case "chord": {
      // A fast arpeggio fakes a chord on one voice.
      const out = envelope(bus, time, note, 0.002, 0.5, 0.06);
      const voice = oscillator(context, hz, time, stop, pulseOf(context, 0.25));
      const chord = note.chord ?? [0];
      for (let t = 0, i = 0; t < note.seconds + 0.25; t += ARPEGGIO_SECONDS) {
        voice.frequency.setValueAtTime(
          hz * 2 ** (chord[i++ % chord.length]! / 12),
          time + t,
        );
      }
      voice.connect(out);
      break;
    }
    case "bass": {
      // A resonant low-pass that snaps shut: the classic filter sweep.
      const out = envelope(bus, time, note, 0.003, 0.7, 0.03);
      const filter = new BiquadFilterNode(context, { type: "lowpass", Q: 9 });
      filter.frequency.setValueAtTime(hz * 14, time);
      filter.frequency.exponentialRampToValueAtTime(hz * 2.5, time + 0.09);
      oscillator(context, hz, time, stop, "sawtooth").connect(filter);
      oscillator(context, hz, time, stop, pulseOf(context, 0.5)).connect(
        filter,
      );
      filter.connect(out);
      break;
    }
    case "kick": {
      // A noise click, then a triangle that drops in pitch.
      const out = envelope(bus, time, note, 0.001, 0.6, 0.08);
      const body = oscillator(context, 180, time, stop, "triangle");
      body.frequency.setValueAtTime(180, time);
      body.frequency.exponentialRampToValueAtTime(42, time + 0.12);
      body.connect(out);
      const click = new GainNode(context, { gain: 0.6 });
      click.gain.setTargetAtTime(0, time + 0.004, 0.003);
      noiseSource(context, time, time + 0.03).connect(click).connect(out);
      break;
    }
    case "snare": {
      const out = envelope(bus, time, note, 0.001, 0.3, 0.12);
      const crack = new BiquadFilterNode(context, {
        type: "highpass",
        frequency: 1200,
      });
      noiseSource(context, time, stop).connect(crack).connect(out);
      const tone = oscillator(context, hz, time, time + 0.08, "triangle");
      tone.frequency.setValueAtTime(hz, time);
      tone.frequency.exponentialRampToValueAtTime(hz * 0.5, time + 0.06);
      tone.connect(out);
      break;
    }
    case "hat": {
      const out = envelope(bus, time, note, 0.001, 0.2, 0.03);
      const hiss = new BiquadFilterNode(context, {
        type: "highpass",
        frequency: 7000,
      });
      noiseSource(context, time, stop).connect(hiss).connect(out);
      break;
    }
  }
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
