// Original chip tunes built from SID- and Amiga-style voices: five songs.
import type { AudioBus } from "../contracts.ts";

const LOOKAHEAD_SECONDS = 0.2;
const ARPEGGIO_SECONDS = 1 / 50; // one chord tone per PAL frame
const ECHO_STEPS = 3;

export type Instrument =
  | "lead" // pulse width modulated lead
  | "hero" // two detuned pulses that slide and sing
  | "chord" // fast arpeggio
  | "bass" // filter-swept bass
  | "drive" // pumping square bass with a sub octave
  | "kick"
  | "boom" // deep, long kick
  | "snare"
  | "clap"
  | "hat"
  // Amiga tracker style: everything through a bit crusher and a soft filter.
  | "tracker" // crushed, sliding lead
  | "choir" // an "aah" choir, held
  | "slam" // crushed, punchy bass
  | "thud" // crushed kick
  | "crack" // crushed snare
  | "orchestra" // an orchestra hit
  | "flute" // a breathy flute: no glide, a gentle late vibrato
  | "koto"; // plucked strings, strummed through the chord

/** Which instrument plays each part of a song. */
export interface Voices {
  readonly lead: Instrument;
  readonly chord: Instrument;
  readonly bass: Instrument;
  readonly kick: Instrument;
  readonly snare: Instrument;
}

const CHIP: Voices = {
  lead: "lead",
  chord: "chord",
  bass: "bass",
  kick: "kick",
  snare: "snare",
};

export interface Note {
  readonly instrument: Instrument;
  readonly midi: number;
  readonly seconds: number;
  readonly gain: number;
  readonly chord?: readonly number[]; // semitones, cycled as an arpeggio
  readonly from?: number; // MIDI note a sliding lead starts from
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

// The lead, per bar: step, MIDI note and length in sixteenths.
type Phrase = readonly (readonly [number, number, number])[];
type Chord = readonly number[];

/** A song: tempo, one chord and one melody phrase per bar, and its groove. */
export interface Song {
  readonly name: string;
  readonly bpm: number;
  readonly voices: Voices;
  readonly harmony: readonly (readonly [number, Chord])[]; // bass root, chord
  readonly melody: readonly Phrase[];
  /** Semitones above the root for each sixteenth; null rests. */
  readonly bass: readonly (number | null)[];
  /** Where the arpeggio chords stab, and the drums, per sixteenth of a bar. */
  readonly groove: (bar: number, beat: number) => {
    chord: boolean;
    kick: boolean;
    snare: number; // gain, 0 for none
    hat: number; // seconds, 0 for none
    stab?: boolean; // an orchestra hit
  };
}

const MINOR = [0, 3, 7, 12];
const MAJOR = [0, 4, 7, 12];
const MINOR7 = [0, 3, 7, 10];
const DOMINANT7 = [0, 4, 7, 10];
const MAJOR7 = [0, 4, 7, 11];
const SUS4 = [0, 5, 7, 12];
const FIFTH = [0, 7, 12, 19];

const bars = <T>(...list: T[]): readonly T[] => list;

/** The first tune: bright, galloping E minor at 150 BPM. */
const SUMMER_BREEZE: Song = (() => {
  const hook: readonly Phrase[] = [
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
  const turn: Phrase = [[0, 75, 4], [4, 78, 4], [8, 83, 6], [14, 79, 2]];
  const climb: readonly Phrase[] = [
    [[0, 81, 4], [4, 79, 2], [6, 76, 2], [8, 72, 4], [12, 76, 2], [14, 79, 2]],
    [[0, 84, 4], [4, 83, 2], [6, 79, 2], [8, 76, 4], [12, 79, 4]],
    [[0, 83, 4], [4, 79, 2], [6, 74, 2], [8, 71, 4], [12, 74, 2], [14, 79, 2]],
    [[0, 81, 6], [6, 78, 2], [8, 74, 4], [12, 78, 4]],
  ];
  const peak: Phrase = [[0, 83, 4], [4, 81, 2], [6, 78, 2], [8, 75, 4], [
    12,
    78,
    2,
  ], [14, 81, 2]];
  const run: Phrase = [[0, 83, 12], [12, 71, 1], [13, 75, 1], [14, 78, 1], [
    15,
    81,
    1,
  ]];
  return {
    name: "Summer Breeze",
    bpm: 150,
    voices: CHIP,
    // Em C D B twice, then Am C G D Am C B B.
    harmony: bars<readonly [number, Chord]>(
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
    ),
    melody: [
      ...hook,
      ...hook.slice(0, 3),
      turn,
      ...climb,
      climb[0]!,
      climb[1]!,
      peak,
      run,
    ],
    // Galloping: octave jumps on sixteenths, the fifth for a lift.
    bass: [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 12, 0, 0, 12, 7, 12],
    groove: (bar, beat) => {
      const climbing = bar >= 8;
      const fill = (bar === 7 || bar === 15) && beat >= 12;
      return {
        chord: beat % 4 === 2 || (climbing && beat % 4 === 3),
        kick: beat % 4 === 0 && !fill,
        snare: fill
          ? 0.35 + 0.1 * (beat - 12)
          : beat === 4 || beat === 12
          ? 0.6
          : 0,
        hat: fill
          ? 0
          : beat % 2 === 1
          ? 0.04
          : climbing && beat % 4 === 2
          ? 0.08
          : 0,
      };
    },
  };
})();

/**
 * Epic and driving, in the spirit of modern chiptune and the classic Amiga
 * scores: a heroic C# minor anthem at 138 BPM, with a soaring, sliding lead,
 * a pumping bass, arpeggios running all the way and four-on-the-floor drums.
 */
const FJORD_ROCKET: Song = (() => {
  const call: readonly Phrase[] = [
    [[0, 80, 4], [4, 78, 2], [6, 76, 2], [8, 73, 4], [12, 76, 2], [14, 78, 2]],
    [[0, 80, 6], [6, 81, 2], [8, 80, 4], [12, 76, 4]],
    [[0, 83, 4], [4, 80, 2], [6, 76, 2], [8, 80, 2], [10, 83, 2], [12, 88, 4]],
    [[0, 87, 8], [8, 85, 2], [10, 83, 2], [12, 80, 2], [14, 78, 2]],
  ];
  const answer: readonly Phrase[] = [
    [[0, 80, 4], [4, 78, 2], [6, 76, 2], [8, 73, 4], [12, 76, 2], [14, 80, 2]],
    [[0, 81, 4], [4, 80, 2], [6, 81, 2], [8, 85, 6], [14, 83, 2]],
    [[0, 83, 4], [4, 85, 2], [6, 87, 2], [8, 90, 6], [14, 87, 2]],
    [[0, 84, 12], [12, 80, 1], [13, 84, 1], [14, 87, 1], [15, 92, 1]],
  ];
  const flight: readonly Phrase[] = [
    [[0, 85, 6], [6, 83, 2], [8, 81, 4], [12, 80, 4]],
    [[0, 83, 6], [6, 81, 2], [8, 80, 4], [12, 78, 4]],
    [[0, 80, 2], [2, 81, 2], [4, 83, 2], [6, 85, 2], [8, 88, 8]],
    [[0, 87, 4], [4, 83, 4], [8, 80, 4], [12, 75, 4]],
  ];
  const homecoming: readonly Phrase[] = [
    [[0, 81, 6], [6, 80, 2], [8, 78, 4], [12, 73, 4]],
    [[0, 76, 4], [4, 81, 4], [8, 85, 4], [12, 88, 4]],
    [[0, 90, 6], [6, 88, 2], [8, 87, 4], [12, 85, 2], [14, 83, 2]],
    [[0, 84, 8], [8, 87, 4], [12, 84, 2], [14, 80, 2]],
  ];
  return {
    name: "Fjord Rocket",
    bpm: 138,
    voices: {
      lead: "hero",
      chord: "chord",
      bass: "drive",
      kick: "boom",
      snare: "clap",
    },
    // C#m A E B, C#m A B G#, A B C#m G#m, F#m A B G#.
    harmony: bars<readonly [number, Chord]>(
      [37, MINOR],
      [33, MAJOR],
      [40, MAJOR],
      [35, MAJOR],
      [37, MINOR],
      [33, MAJOR],
      [35, MAJOR],
      [44, MAJOR],
      [33, MAJOR],
      [35, MAJOR],
      [37, MINOR],
      [44, MINOR],
      [42, MINOR],
      [33, MAJOR],
      [35, MAJOR],
      [44, MAJOR],
    ),
    melody: [...call, ...answer, ...flight, ...homecoming],
    // Pumping eighths on the root, with octave pops on the off-beats.
    bass: [0, null, 0, 12, 0, null, 0, 12, 0, null, 0, 12, 0, 12, 7, 12],
    groove: (bar, beat) => {
      const second = bar >= 8;
      const fill = (bar === 7 || bar === 15) && beat >= 12;
      return {
        chord: beat % 2 === 0, // arpeggios running all the way
        kick: !fill && (beat % 4 === 0 || (second && beat === 14)),
        snare: fill
          ? 0.3 + 0.12 * (beat - 12)
          : beat === 4 || beat === 12
          ? 0.7
          : 0,
        hat: fill
          ? 0
          : beat % 4 === 2
          ? 0.07
          : second && beat % 2 === 1
          ? 0.025
          : 0,
      };
    },
  };
})();

/**
 * A golden-hour funk groove in D dorian at 112 BPM for a Provence autumn ride:
 * slap bass with ghost notes, off-beat seventh chords and a lazy, bluesy lead.
 */
const AUTUMN_BLISS: Song = (() => {
  const verse: readonly Phrase[] = [
    [[2, 74, 2], [4, 77, 1], [5, 79, 1], [6, 81, 3], [10, 79, 1], [11, 77, 1], [
      12,
      74,
      4,
    ]],
    [[2, 71, 2], [4, 74, 2], [6, 77, 2], [8, 79, 3], [12, 77, 2], [14, 74, 2]],
    [[0, 81, 2], [3, 81, 1], [4, 84, 3], [8, 81, 2], [10, 79, 2], [12, 77, 4]],
    [[0, 79, 6], [6, 77, 1], [7, 74, 1], [8, 71, 4], [12, 74, 4]],
    [[0, 81, 4], [4, 77, 2], [6, 74, 2], [8, 81, 2], [10, 82, 2], [12, 81, 4]],
    [[0, 79, 4], [4, 76, 2], [6, 72, 2], [8, 79, 2], [10, 82, 2], [12, 79, 4]],
  ];
  const home: Phrase = [[0, 77, 3], [3, 76, 1], [4, 74, 4], [8, 69, 2], [
    10,
    72,
    2,
  ], [12, 74, 4]];
  const tumble: Phrase = [
    [0, 86, 2],
    [2, 84, 2],
    [4, 81, 2],
    [6, 79, 2],
    [8, 77, 2],
    [10, 76, 2],
    [12, 74, 4],
  ];
  const rise: Phrase = [[0, 74, 2], [2, 77, 2], [4, 81, 2], [6, 84, 2], [
    8,
    86,
    8,
  ]];
  const glow: Phrase = [
    [0, 89, 4],
    [4, 86, 2],
    [6, 84, 2],
    [8, 81, 2],
    [10, 79, 2],
    [12, 77, 2],
    [14, 74, 2],
  ];
  return {
    name: "Autumn Bliss",
    bpm: 112,
    voices: CHIP,
    // Dm7 G7 Dm7 G7, Bbmaj7 C7 Dm7 Dm7, twice; the second time it glows.
    harmony: bars<readonly [number, Chord]>(
      [38, MINOR7],
      [43, DOMINANT7],
      [38, MINOR7],
      [43, DOMINANT7],
      [46, MAJOR7],
      [36, DOMINANT7],
      [38, MINOR7],
      [38, MINOR7],
      [38, MINOR7],
      [43, DOMINANT7],
      [38, MINOR7],
      [43, DOMINANT7],
      [46, MAJOR7],
      [36, DOMINANT7],
      [38, MINOR7],
      [38, MINOR7],
    ),
    melody: [...verse, home, tumble, ...verse, rise, glow],
    // Slap and pop: the root, octave pops, the seventh and fifth for funk.
    bass: [
      0,
      null,
      12,
      0,
      null,
      0,
      12,
      null,
      0,
      null,
      10,
      12,
      null,
      7,
      12,
      null,
    ],
    groove: (bar, beat) => {
      const fill = bar % 8 === 7 && beat >= 12;
      return {
        chord: beat % 4 === 2 || beat === 7 || beat === 15,
        kick: !fill && (beat === 0 || beat === 3 || beat === 8 || beat === 11),
        // Backbeat, with quiet ghost notes in between.
        snare: fill
          ? 0.3 + 0.1 * (beat - 12)
          : beat === 4 || beat === 12
          ? 0.6
          : beat === 7 || beat === 14
          ? 0.15
          : 0,
        hat: fill ? 0 : beat === 14 ? 0.18 : beat % 2 === 0 ? 0.04 : 0.025,
      };
    },
  };
})();

/**
 * Dark and relentless, with the gritty 8-bit sound of Amiga tracker music:
 * an F minor chase at 146 BPM with a crushed sliding lead, an "aah" choir,
 * orchestra hits, a slamming bass and crunchy drums.
 */
const BLACK_ICE: Song = (() => {
  const chase: readonly Phrase[] = [
    [[0, 77, 3], [3, 80, 3], [6, 84, 2], [8, 82, 2], [10, 80, 2], [12, 77, 4]],
    [[0, 80, 3], [3, 77, 3], [6, 73, 2], [8, 75, 2], [10, 77, 2], [12, 80, 4]],
    [[0, 82, 3], [3, 79, 3], [6, 75, 2], [8, 79, 2], [10, 82, 2], [12, 87, 4]],
    [[0, 84, 6], [6, 83, 1], [7, 84, 1], [8, 88, 4], [12, 84, 2], [14, 79, 2]],
  ];
  const climb: readonly Phrase[] = [
    [[0, 77, 3], [3, 80, 3], [6, 84, 2], [8, 85, 2], [10, 84, 2], [12, 89, 4]],
    [[0, 89, 4], [4, 87, 2], [6, 85, 2], [8, 84, 4], [12, 80, 4]],
    [[0, 82, 3], [3, 85, 3], [6, 89, 2], [8, 87, 2], [10, 85, 2], [12, 82, 4]],
    [[0, 84, 8], [8, 88, 2], [10, 91, 2], [12, 88, 2], [14, 84, 2]],
  ];
  const storm: readonly Phrase[] = [
    [[0, 89, 6], [6, 87, 2], [8, 85, 4], [12, 84, 4]],
    [[0, 87, 6], [6, 85, 2], [8, 84, 4], [12, 82, 4]],
    [[0, 80, 2], [2, 82, 2], [4, 84, 2], [6, 85, 2], [8, 89, 8]],
    [[0, 87, 4], [4, 84, 4], [8, 79, 4], [12, 75, 4]],
  ];
  const abyss: readonly Phrase[] = [
    [[0, 77, 2], [2, 80, 2], [4, 85, 4], [8, 89, 4], [12, 92, 4]],
    [[0, 94, 4], [4, 92, 2], [6, 89, 2], [8, 85, 4], [12, 82, 4]],
    [[0, 88, 6], [6, 84, 2], [8, 79, 4], [12, 76, 4]],
    [[0, 72, 1], [1, 76, 1], [2, 79, 1], [3, 84, 1], [4, 88, 8], [12, 84, 2], [
      14,
      79,
      2,
    ]],
  ];
  return {
    name: "Black Ice",
    bpm: 146,
    voices: {
      lead: "tracker",
      chord: "choir",
      bass: "slam",
      kick: "thud",
      snare: "crack",
    },
    // Fm Db Eb C, Fm Db Bbm C, Db Eb Fm Cm, Db Bbm C C.
    harmony: bars<readonly [number, Chord]>(
      [41, MINOR],
      [37, MAJOR],
      [39, MAJOR],
      [36, MAJOR],
      [41, MINOR],
      [37, MAJOR],
      [46, MINOR],
      [36, MAJOR],
      [37, MAJOR],
      [39, MAJOR],
      [41, MINOR],
      [36, MINOR],
      [37, MAJOR],
      [46, MINOR],
      [36, MAJOR],
      [36, MAJOR],
    ),
    melody: [...chase, ...climb, ...storm, ...abyss],
    // A chugging gallop that breaks into the octave and the minor seventh.
    bass: [0, 0, 0, null, 0, 0, 0, null, 0, 0, 12, null, 0, 0, 10, 12],
    groove: (bar, beat) => {
      const second = bar >= 8;
      const fill = (bar === 7 || bar === 15) && beat >= 12;
      return {
        chord: beat === 0, // the choir holds through the bar
        // Orchestra hits start each phrase and punch the end of it.
        stab: (bar % 4 === 0 && beat === 0) || (bar % 4 === 3 && beat === 10),
        kick: !fill &&
          (beat % 4 === 0 || (second && (beat === 7 || beat === 15))),
        snare: fill
          ? 0.35 + 0.1 * (beat - 12)
          : beat === 4 || beat === 12
          ? 0.7
          : 0,
        hat: fill
          ? 0
          : second
          ? (beat % 2 === 0 ? 0.04 : 0.025)
          : beat % 2 === 0
          ? 0.04
          : 0,
      };
    },
  };
})();

/**
 * A Japanese spring sprint in the in-sen scale on E (E F A B D) at 152 BPM:
 * a breathy, shakuhachi-like flute sings over strummed koto chords, a pumping
 * bass, taiko-like booms on syncopated beats and shime-like snare taps. The
 * hook leans on the 3+3+2 rhythm of the booms and sighs from F down to E.
 */
const SAKURA_RUSH: Song = (() => {
  // The hook, a call that sighs down to E, and one that rises to a half close.
  const call: Phrase = [[0, 76, 3], [3, 81, 3], [6, 83, 2], [8, 86, 6], [
    14,
    83,
    2,
  ]];
  const sigh: Phrase = [[0, 77, 3], [3, 81, 3], [6, 77, 2], [8, 76, 8]];
  const hook: readonly Phrase[] = [
    call,
    sigh,
    [[0, 74, 3], [3, 77, 3], [6, 81, 2], [8, 83, 2], [10, 81, 2], [12, 77, 4]],
    [[0, 81, 6], [6, 77, 2], [8, 76, 8]],
  ];
  // The answer: the same call, but it climbs to the high E and steps up.
  const answer: readonly Phrase[] = [
    call,
    [[0, 77, 3], [3, 81, 3], [6, 83, 2], [8, 88, 8]],
    [[0, 86, 3], [3, 83, 3], [6, 81, 2], [8, 83, 2], [10, 81, 2], [12, 77, 4]],
    [[0, 76, 12], [12, 81, 2], [14, 83, 2]],
  ];
  // The lift: long, high notes in a falling sequence, up to the top A.
  const bloom: Phrase = [[0, 88, 6], [6, 86, 2], [8, 88, 4], [12, 81, 4]];
  const lift: readonly Phrase[] = [
    bloom,
    [[0, 89, 6], [6, 88, 2], [8, 86, 4], [12, 81, 4]],
    [[0, 77, 3], [3, 81, 3], [6, 86, 2], [8, 89, 6], [14, 88, 2]],
    [[0, 88, 10], [10, 86, 2], [12, 83, 2], [14, 81, 2]],
  ];
  const peak: readonly Phrase[] = [
    bloom,
    [[0, 89, 6], [6, 88, 2], [8, 86, 2], [10, 88, 2], [12, 89, 4]],
    [[0, 93, 6], [6, 89, 2], [8, 88, 4], [12, 86, 4]],
    // Home with the hook's rhythm, and a low B back into the call.
    [[0, 83, 3], [3, 81, 3], [6, 77, 2], [8, 76, 6], [14, 71, 2]],
  ];
  return {
    name: "Sakura Rush",
    bpm: 152,
    voices: {
      lead: "flute",
      chord: "koto",
      bass: "drive",
      kick: "boom",
      snare: "snare",
    },
    // E5 F Dm Esus4, E5 F Am Esus4, Am Dm F E5, Am Dm F Esus4.
    harmony: bars<readonly [number, Chord]>(
      [40, FIFTH],
      [41, MAJOR],
      [38, MINOR],
      [40, SUS4],
      [40, FIFTH],
      [41, MAJOR],
      [45, MINOR],
      [40, SUS4],
      [45, MINOR],
      [38, MINOR],
      [41, MAJOR],
      [40, FIFTH],
      [45, MINOR],
      [38, MINOR],
      [41, MAJOR],
      [40, SUS4],
    ),
    melody: [...hook, ...answer, ...lift, ...peak],
    // Driving roots with octave and fifth kicks, like a festival drum line.
    bass: [0, null, 0, 12, 0, null, 7, null, 0, null, 0, 12, 0, 7, 12, 7],
    groove: (bar, beat) => {
      const second = bar >= 8;
      const fill = (bar === 7 || bar === 15) && beat >= 12;
      return {
        chord: beat % 4 === 2 || (second && beat % 4 === 0),
        // Taiko: a boom on the one, a syncopated "don-don", more later.
        kick: !fill &&
          (beat === 0 || beat === 6 || beat === 8 || (second && beat === 14)),
        snare: fill
          ? 0.3 + 0.12 * (beat - 12)
          : beat === 4 || beat === 12
          ? 0.65
          : beat === 10
          ? 0.2
          : 0,
        hat: fill ? 0 : beat % 2 === 0 ? 0.04 : second ? 0.025 : 0,
      };
    },
  };
})();

export const SONGS: readonly Song[] = [
  SUMMER_BREEZE,
  BLACK_ICE,
  SAKURA_RUSH,
  AUTUMN_BLISS,
  FJORD_ROCKET,
];

/** Sixteenths in one loop of a song. */
export const stepsOf = (song: Song) => song.melody.length * 16;
const stepSeconds = (song: Song) => 60 / song.bpm / 4;

function leadAt(song: Song, step: number): Note | undefined {
  const steps = stepsOf(song);
  const wrapped = (step % steps + steps) % steps;
  const phrase = song.melody[Math.floor(wrapped / 16)]!;
  const found = phrase.find(([at]) => at === wrapped % 16);
  if (!found) return undefined;
  const [, midi, length] = found;
  return {
    instrument: "lead",
    midi,
    seconds: length * stepSeconds(song) * 0.95,
    gain: 0.3,
  };
}

/** The lead note before the one at a step, for slides. */
function previousLead(song: Song, step: number): number | undefined {
  for (let back = 1; back <= 32; back++) {
    const before = leadAt(song, step - back);
    if (before) return before.midi;
  }
  return undefined;
}

/** The composition: pure data for one step of a song's loop. */
export function notesAt(song: Song, step: number): Note[] {
  const bar = Math.floor(step / 16) % song.melody.length;
  const beat = step % 16;
  const [root, chord] = song.harmony[bar]!;
  const sixteenth = stepSeconds(song);
  const groove = song.groove(bar, beat);
  const notes: Note[] = [];

  const voices = song.voices;
  const lead = leadAt(song, step);
  if (lead) {
    notes.push({
      ...lead,
      instrument: voices.lead,
      from: previousLead(song, step),
    });
  }
  // The echo: the same note, quieter, a dotted eighth later.
  const echo = leadAt(song, step - ECHO_STEPS);
  if (echo) {
    notes.push({
      ...echo,
      instrument: voices.lead,
      gain: 0.1,
      seconds: Math.min(echo.seconds, 0.25),
    });
  }
  const bass = song.bass[beat];
  if (bass !== null && bass !== undefined) {
    notes.push({
      instrument: voices.bass,
      midi: root + bass,
      seconds: sixteenth * 0.9,
      gain: beat % 4 === 0 ? 0.55 : 0.4,
    });
  }
  if (groove.chord) {
    notes.push({
      instrument: voices.chord,
      midi: root + 24,
      // A choir holds through the bar; a koto rings; an arpeggio stabs.
      seconds: voices.chord === "choir"
        ? sixteenth * 16
        : voices.chord === "koto"
        ? sixteenth * 3
        : sixteenth * 1.6,
      gain: voices.chord === "choir"
        ? 0.2
        : voices.chord === "koto"
        ? 0.16
        : 0.12,
      chord,
    });
  }
  if (groove.stab) {
    notes.push({
      instrument: "orchestra",
      midi: root + 12,
      seconds: 0.45,
      gain: 0.45,
      chord,
    });
  }
  if (groove.kick) {
    notes.push({ instrument: voices.kick, midi: 36, seconds: 0.16, gain: 0.9 });
  }
  if (groove.snare > 0) {
    notes.push({
      instrument: voices.snare,
      midi: 57,
      seconds: 0.16,
      gain: groove.snare,
    });
  }
  if (groove.hat > 0) {
    notes.push({
      instrument: "hat",
      midi: 96,
      seconds: groove.hat,
      gain: 0.22,
    });
  }
  return notes;
}

// Synthesis: SID-style voices from native Web Audio nodes.

let noise: AudioBuffer | undefined;
const pulses = new Map<number, PeriodicWave>();

// Amiga samples were 8 bits: a stepped curve crushes a voice to that grain.
const CRUSH = new Float32Array(1024).map((_, i) =>
  Math.round((i / 511.5 - 1) * 24) / 24
);

/** A bit crusher and the Amiga's soft low-pass, in front of `out`. */
function crushed(context: BaseAudioContext, out: AudioNode): AudioNode {
  const crusher = new WaveShaperNode(context, { curve: CRUSH });
  const filter = new BiquadFilterNode(context, {
    type: "lowpass",
    frequency: 4400,
  });
  crusher.connect(filter).connect(out);
  return crusher;
}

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
    case "hero": {
      // Two detuned pulses slide in from the last note, then sing with a
      // deep vibrato that comes in late, like the classic Amiga leads.
      const out = envelope(bus, time, note, 0.01, 0.85, 0.18);
      const vibrato = oscillator(context, 5.8, time, stop, "sine");
      const depth = new GainNode(context, { gain: 0 });
      depth.gain.setValueAtTime(0, time + 0.22);
      depth.gain.linearRampToValueAtTime(hz * 0.022, time + 0.55);
      vibrato.connect(depth);
      const from = midiToHz(note.from ?? note.midi);
      const glide = note.from === undefined ? 0.001 : 0.07;
      for (const [duty, detune] of [[0.3, -7], [0.45, 7]] as const) {
        const voice = oscillator(
          context,
          from,
          time,
          stop,
          pulseOf(context, duty),
        );
        voice.frequency.setValueAtTime(from, time);
        voice.frequency.exponentialRampToValueAtTime(hz, time + glide);
        voice.detune.value = detune;
        depth.connect(voice.frequency);
        const level = new GainNode(context, { gain: 0.5 });
        voice.connect(level).connect(out);
      }
      break;
    }
    case "drive": {
      // A square with a triangle an octave below, plucked by a quick filter.
      const out = envelope(bus, time, note, 0.002, 0.65, 0.05);
      const filter = new BiquadFilterNode(context, { type: "lowpass", Q: 4 });
      filter.frequency.setValueAtTime(hz * 12, time);
      filter.frequency.exponentialRampToValueAtTime(hz * 3, time + 0.09);
      oscillator(context, hz, time, stop, pulseOf(context, 0.5)).connect(
        filter,
      );
      const sub = new GainNode(context, { gain: 0.8 });
      oscillator(context, hz / 2, time, stop, "triangle").connect(sub)
        .connect(filter);
      filter.connect(out);
      break;
    }
    case "tracker": {
      // A square and a saw, crushed, sliding in, with a late vibrato.
      const out = crushed(context, envelope(bus, time, note, 0.006, 0.8, 0.15));
      const vibrato = oscillator(context, 5.5, time, stop, "sine");
      const depth = new GainNode(context, { gain: 0 });
      depth.gain.setValueAtTime(0, time + 0.2);
      depth.gain.linearRampToValueAtTime(hz * 0.018, time + 0.5);
      vibrato.connect(depth);
      const from = midiToHz(note.from ?? note.midi);
      const glide = note.from === undefined ? 0.001 : 0.05;
      for (const wave of ["square", "sawtooth"] as const) {
        const voice = oscillator(context, from, time, stop, wave);
        voice.frequency.setValueAtTime(from, time);
        voice.frequency.exponentialRampToValueAtTime(hz, time + glide);
        depth.connect(voice.frequency);
        const level = new GainNode(context, { gain: 0.45 });
        voice.connect(level).connect(out);
      }
      break;
    }
    case "choir": {
      // Detuned saws through the resonances of an "aah": the Amiga choir.
      const out = crushed(context, envelope(bus, time, note, 0.25, 0.85, 0.5));
      const vowel = [700, 1150, 2600].map((frequency) => {
        const formant = new BiquadFilterNode(context, {
          type: "bandpass",
          frequency,
          Q: 7,
        });
        formant.connect(out);
        return formant;
      });
      for (const semitones of (note.chord ?? [0]).slice(0, 3)) {
        for (const detune of [-12, 12]) {
          const saw = oscillator(
            context,
            hz * 2 ** (semitones / 12),
            time,
            stop,
            "sawtooth",
          );
          saw.detune.value = detune;
          for (const formant of vowel) saw.connect(formant);
        }
      }
      break;
    }
    case "slam": {
      // A crushed saw bass plucked by a fast filter.
      const out = crushed(context, envelope(bus, time, note, 0.002, 0.6, 0.04));
      const filter = new BiquadFilterNode(context, { type: "lowpass", Q: 3 });
      filter.frequency.setValueAtTime(hz * 16, time);
      filter.frequency.exponentialRampToValueAtTime(hz * 2.5, time + 0.07);
      oscillator(context, hz, time, stop, "sawtooth").connect(filter)
        .connect(out);
      break;
    }
    case "orchestra": {
      // Many saws on the chord at once, a burst of noise, and a falling
      // filter: the orchestra hit every tracker had.
      const out = crushed(context, envelope(bus, time, note, 0.003, 0.5, 0.3));
      const filter = new BiquadFilterNode(context, { type: "lowpass", Q: 1 });
      filter.frequency.setValueAtTime(7000, time);
      filter.frequency.exponentialRampToValueAtTime(900, time + 0.4);
      filter.connect(out);
      for (const octave of [0, 12, 24]) {
        for (const semitones of (note.chord ?? [0]).slice(0, 3)) {
          const saw = oscillator(
            context,
            hz * 2 ** ((octave + semitones) / 12),
            time,
            stop,
            "sawtooth",
          );
          saw.detune.value = (octave - 12) * 0.6;
          const quiet = new GainNode(context, { gain: 0.25 });
          saw.connect(quiet).connect(filter);
        }
      }
      const burst = new GainNode(context, { gain: 0.5 });
      burst.gain.setTargetAtTime(0, time + 0.02, 0.03);
      noiseSource(context, time, time + 0.2).connect(burst).connect(filter);
      break;
    }
    case "thud": {
      // A crushed kick that drops deep.
      const out = crushed(context, envelope(bus, time, note, 0.001, 0.8, 0.18));
      const body = oscillator(context, 140, time, stop, "sine");
      body.frequency.setValueAtTime(140, time);
      body.frequency.exponentialRampToValueAtTime(42, time + 0.22);
      body.connect(out);
      const click = new GainNode(context, { gain: 0.6 });
      click.gain.setTargetAtTime(0, time + 0.003, 0.003);
      noiseSource(context, time, time + 0.02).connect(click).connect(out);
      break;
    }
    case "crack": {
      // A crushed snare: a snap of noise over a short, low tone.
      const out = crushed(
        context,
        envelope(bus, time, note, 0.001, 0.35, 0.14),
      );
      const snap = new BiquadFilterNode(context, {
        type: "bandpass",
        frequency: 1800,
        Q: 0.8,
      });
      noiseSource(context, time, stop).connect(snap).connect(out);
      const tone = oscillator(context, 190, time, time + 0.1, "triangle");
      tone.frequency.setValueAtTime(190, time);
      tone.frequency.exponentialRampToValueAtTime(120, time + 0.08);
      tone.connect(out);
      break;
    }
    case "flute": {
      // A crushed triangle with a quiet sine an octave up, a chiff of breath
      // on the attack and a little air under it. It never glides; a gentle
      // vibrato comes in late on held notes.
      const out = crushed(context, envelope(bus, time, note, 0.02, 0.75, 0.12));
      const vibrato = oscillator(context, 5, time, stop, "sine");
      const cents = new GainNode(context, { gain: 0 });
      cents.gain.setValueAtTime(0, time + 0.18);
      cents.gain.linearRampToValueAtTime(18, time + 0.45);
      vibrato.connect(cents);
      for (
        const [wave, octave, level] of [["triangle", 1, 0.7], [
          "sine",
          2,
          0.2,
        ]] as const
      ) {
        const voice = oscillator(context, hz * octave, time, stop, wave);
        cents.connect(voice.detune);
        voice.connect(new GainNode(context, { gain: level })).connect(out);
      }
      const air = new BiquadFilterNode(context, {
        type: "bandpass",
        frequency: Math.min(hz * 3, 9000),
        Q: 2,
      });
      const breath = new GainNode(context, { gain: 0.6 });
      breath.gain.setTargetAtTime(0.08, time + 0.02, 0.03);
      noiseSource(context, time, stop).connect(air).connect(breath)
        .connect(out);
      break;
    }
    case "koto": {
      // Each chord tone a plucked string, a moment after the last: a strum.
      // A thin pulse and a triangle, darkening as they ring out.
      const out = crushed(context, envelope(bus, time, note, 0.001, 1, 0.15));
      const tone = new BiquadFilterNode(context, { type: "lowpass", Q: 2 });
      tone.frequency.setValueAtTime(Math.min(hz * 10, 12000), time);
      tone.frequency.exponentialRampToValueAtTime(hz * 2, time + 0.35);
      tone.connect(out);
      (note.chord ?? [0]).forEach((semitones, i) => {
        const at = time + i * 0.014;
        const string = new GainNode(context, { gain: 0 });
        string.gain.setValueAtTime(0.3, at);
        string.gain.setTargetAtTime(0, at + 0.003, 0.15);
        const pitch = hz * 2 ** (semitones / 12);
        for (const wave of [pulseOf(context, 0.2), "triangle" as const]) {
          oscillator(context, pitch, at, stop, wave).connect(string);
        }
        string.connect(tone);
      });
      break;
    }
    case "boom": {
      // A deep kick that drops a long way, with a sharp click on top.
      const out = envelope(bus, time, note, 0.001, 0.9, 0.25);
      const body = oscillator(context, 160, time, stop, "sine");
      body.frequency.setValueAtTime(160, time);
      body.frequency.exponentialRampToValueAtTime(38, time + 0.3);
      body.connect(out);
      const click = new GainNode(context, { gain: 0.5 });
      click.gain.setTargetAtTime(0, time + 0.003, 0.002);
      noiseSource(context, time, time + 0.02).connect(click).connect(out);
      break;
    }
    case "clap": {
      // Three quick bursts of band-passed noise, then a short tail.
      const band = new BiquadFilterNode(context, {
        type: "bandpass",
        frequency: 1300,
        Q: 1.2,
      });
      const level = new GainNode(context, { gain: 0 });
      for (const at of [0, 0.011, 0.022]) {
        level.gain.setValueAtTime(note.gain, time + at);
        level.gain.setTargetAtTime(0, time + at + 0.002, 0.004);
      }
      level.gain.setValueAtTime(note.gain * 0.7, time + 0.033);
      level.gain.setTargetAtTime(0, time + 0.035, 0.05);
      noiseSource(context, time, stop).connect(band).connect(level)
        .connect(bus.music);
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

/** Plays one song at a time, switches between them, and stops and starts. */
export interface MusicPlayer {
  select(song: number): void;
  /** Fades out and falls silent. */
  stop(): void;
  /** The song again, from the top. */
  start(): void;
}

/**
 * Schedules notes slightly ahead on the audio clock, which timers alone cannot
 * match. Silent until started.
 */
export function startMusic(bus: AudioBus, first = 0): MusicPlayer {
  let song = SONGS[first] ?? SONGS[0]!;
  let step = 0;
  let playing = false; // until start()
  // Its own fader, so that stopping fades out without touching the mute.
  const fader = new GainNode(bus.context, { gain: 1 });
  fader.connect(bus.music);
  const out: AudioBus = { ...bus, music: fader };
  let nextTime = bus.context.currentTime + 0.05;
  setInterval(() => {
    if (!playing) {
      nextTime = bus.context.currentTime + 0.05;
      return;
    }
    while (nextTime < bus.context.currentTime + LOOKAHEAD_SECONDS) {
      // After a main-thread stall, drop missed notes instead of bunching them up.
      if (nextTime >= bus.context.currentTime) {
        for (const note of notesAt(song, step)) play(out, note, nextTime);
      }
      step = (step + 1) % stepsOf(song);
      nextTime += stepSeconds(song);
    }
  }, 50);
  return {
    select(index) {
      const next = SONGS[index];
      if (!next || next === song) return;
      // From the top, just after what is already scheduled.
      song = next;
      step = 0;
    },
    stop() {
      if (!playing) return;
      playing = false;
      fader.gain.cancelScheduledValues(bus.context.currentTime);
      fader.gain.setTargetAtTime(0, bus.context.currentTime, 0.3);
    },
    start() {
      fader.gain.cancelScheduledValues(bus.context.currentTime);
      fader.gain.setValueAtTime(1, bus.context.currentTime);
      playing = true;
      step = 0;
    },
  };
}

// The finish fanfare: a short, triumphant flourish in C major at 160 BPM,
// in sixteenths: step, instrument, MIDI note, length in steps, gain, chord.
const FANFARE: readonly (readonly [
  number,
  Instrument,
  number,
  number,
  number,
  Chord?,
])[] = [
  // A rising call: G C E, a held G, then up to a ringing high C.
  [0, "hero", 67, 1, 0.32],
  [1, "hero", 72, 1, 0.32],
  [2, "hero", 76, 1, 0.32],
  [3, "hero", 79, 3, 0.34],
  [6, "hero", 76, 1, 0.32],
  [7, "hero", 79, 1, 0.32],
  [8, "hero", 84, 10, 0.36],
  // Chords under it: C, F, G, and a big C to land on.
  [0, "chord", 60, 3, 0.14, MAJOR],
  [4, "chord", 65, 2, 0.14, MAJOR],
  [6, "chord", 67, 2, 0.14, MAJOR],
  [8, "orchestra", 60, 6, 0.5, MAJOR],
  [16, "orchestra", 60, 8, 0.55, MAJOR],
  [0, "bass", 36, 3, 0.55],
  [4, "bass", 41, 2, 0.5],
  [6, "bass", 43, 2, 0.5],
  [8, "bass", 48, 6, 0.55],
  [16, "bass", 36, 6, 0.6],
  // Drums: hits on the chords, a snare roll into the last one.
  [0, "boom", 36, 2, 0.9],
  [8, "boom", 36, 2, 0.9],
  [16, "boom", 36, 2, 0.95],
  [12, "snare", 57, 1, 0.35],
  [13, "snare", 57, 1, 0.45],
  [14, "snare", 57, 1, 0.55],
  [15, "snare", 57, 1, 0.65],
  [16, "hat", 96, 6, 0.3],
];

/** Plays the finish fanfare once, on the music bus. */
export function playFanfare(bus: AudioBus): void {
  const sixteenth = 60 / 160 / 4;
  const start = bus.context.currentTime + 0.05;
  let previous: number | undefined;
  for (const [at, instrument, midi, length, gain, chord] of FANFARE) {
    const note: Note = {
      instrument,
      midi,
      seconds: length * sixteenth,
      gain,
      ...(chord ? { chord } : {}),
      ...(instrument === "hero" && previous !== undefined
        ? { from: previous }
        : {}),
    };
    if (instrument === "hero") previous = midi;
    play(bus, note, start + at * sixteenth);
  }
}
