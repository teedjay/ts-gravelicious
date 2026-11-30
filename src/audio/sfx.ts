import type { AudioBus, Theme } from "../contracts.ts";

const DURATION = 0.3;

/** Falling tone plus a short noise burst. */
export function playHit({ context, sfx }: AudioBus): void {
  const now = context.currentTime;

  const tone = new OscillatorNode(context, { type: "triangle" });
  const toneGain = new GainNode(context);
  tone.frequency.setValueAtTime(660, now);
  tone.frequency.exponentialRampToValueAtTime(80, now + DURATION);
  toneGain.gain.setValueAtTime(0.8, now);
  toneGain.gain.exponentialRampToValueAtTime(0.001, now + DURATION);
  tone.connect(toneGain).connect(sfx);
  tone.start(now);
  tone.stop(now + DURATION);

  const buffer = context.createBuffer(
    1,
    context.sampleRate * 0.1,
    context.sampleRate,
  );
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;
  }
  const noise = new AudioBufferSourceNode(context, { buffer });
  const noiseGain = new GainNode(context, { gain: 0.4 });
  noise.connect(noiseGain).connect(sfx);
  noise.start(now);
}

/** A quick rising tone. */
export function playJump({ context, sfx }: AudioBus): void {
  sweep(context, sfx, "triangle", 220, 620, 0.16, 0.35);
}

/** A low thump; strength is 0..1. */
export function playLand({ context, sfx }: AudioBus, strength: number): void {
  sweep(context, sfx, "sine", 150, 38, 0.22, 0.4 + 0.6 * strength);
}

function sweep(
  context: AudioContext,
  output: AudioNode,
  type: OscillatorType,
  from: number,
  to: number,
  seconds: number,
  gain: number,
): void {
  const now = context.currentTime;
  const tone = new OscillatorNode(context, { type });
  const envelope = new GainNode(context, { gain: 0 });
  tone.frequency.setValueAtTime(from, now);
  tone.frequency.exponentialRampToValueAtTime(to, now + seconds);
  envelope.gain.setValueAtTime(0, now);
  envelope.gain.linearRampToValueAtTime(gain, now + 0.005);
  envelope.gain.exponentialRampToValueAtTime(0.001, now + seconds);
  tone.connect(envelope).connect(output);
  tone.start(now);
  tone.stop(now + seconds);
}

// Creatures, splashes and mud: synthesized from oscillators, filtered noise
// and formants (resonances of a voice), with no recorded samples.

/** Who makes a sound; matches Runner.kind. */
export type Creature = "rabbit" | "owl" | "bear" | "moose" | "fan" | "dog";

let noise: AudioBuffer | undefined;

/** One second of white noise, made once per sample rate. */
function noiseOf(context: BaseAudioContext): AudioBuffer {
  if (noise?.sampleRate !== context.sampleRate) {
    noise = new AudioBuffer({
      length: context.sampleRate,
      sampleRate: context.sampleRate,
    });
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noise;
}

/** An output placed left or right (-1..1) and as loud as `gain`. */
function place(
  { context, sfx }: AudioBus,
  pan: number,
  gain: number,
): GainNode {
  const level = new GainNode(context, { gain });
  const panner = new StereoPannerNode(context, {
    pan: Math.max(-1, Math.min(1, pan)),
  });
  level.connect(panner).connect(sfx);
  return level;
}

/** An envelope: quick attack, held, then a fall, all into `out`. */
function envelope(
  context: BaseAudioContext,
  out: AudioNode,
  start: number,
  attack: number,
  hold: number,
  release: number,
  peak = 1,
): GainNode {
  const gain = new GainNode(context, { gain: 0 });
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(peak, start + attack);
  gain.gain.setValueAtTime(peak, start + attack + hold);
  gain.gain.exponentialRampToValueAtTime(
    0.001,
    start + attack + hold + release,
  );
  gain.connect(out);
  return gain;
}

function oscillator(
  context: BaseAudioContext,
  type: OscillatorType,
  start: number,
  seconds: number,
  pitch: readonly (readonly [number, number])[], // [seconds from start, hz]
): OscillatorNode {
  const node = new OscillatorNode(context, { type, frequency: pitch[0]![1] });
  for (const [at, hz] of pitch) {
    node.frequency.exponentialRampToValueAtTime(
      hz,
      start + Math.max(at, 0.001),
    );
  }
  node.start(start);
  node.stop(start + seconds + 0.05);
  return node;
}

function hiss(
  context: BaseAudioContext,
  start: number,
  seconds: number,
  type: BiquadFilterType,
  hz: number,
  q = 1,
): BiquadFilterNode {
  const source = new AudioBufferSourceNode(context, {
    buffer: noiseOf(context),
    loop: true,
  });
  const filter = new BiquadFilterNode(context, { type, frequency: hz, Q: q });
  source.connect(filter);
  source.start(start, Math.random() * 0.5);
  source.stop(start + seconds + 0.05);
  return filter;
}

/** A sawtooth voice through vowel resonances: roars, bellows and oofs. */
function voice(
  context: BaseAudioContext,
  out: AudioNode,
  start: number,
  seconds: number,
  pitch: readonly (readonly [number, number])[],
  formants: readonly number[],
  rough = 0,
): void {
  const source = oscillator(context, "sawtooth", start, seconds, pitch);
  if (rough > 0) {
    // A fast wobble in pitch makes the voice growl.
    const wobble = new OscillatorNode(context, { frequency: 31 });
    const depth = new GainNode(context, { gain: pitch[0]![1] * rough });
    wobble.connect(depth).connect(source.frequency);
    wobble.start(start);
    wobble.stop(start + seconds + 0.05);
  }
  const shaped = envelope(
    context,
    out,
    start,
    0.04,
    seconds * 0.5,
    seconds * 0.5,
  );
  for (const hz of formants) {
    const formant = new BiquadFilterNode(context, {
      type: "bandpass",
      frequency: hz,
      Q: 6,
    });
    source.connect(formant).connect(shaped);
  }
}

/** A creature hit by the bike; `size` is 0..1 where it matters (dogs). */
export function playStruck(
  bus: AudioBus,
  theme: Theme,
  kind: Creature,
  pan: number,
  size = 0.5,
): void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, pan, 1.8); // up front, as loud as hitting a rock
  if (theme === "spring" && springStruck(context, out, now, kind, size)) return;
  if (theme === "autumn" && autumnStruck(context, out, now, kind, size)) return;
  if (kind === "rabbit") {
    // Two short, high squeaks.
    for (const at of [0, 0.11]) {
      const squeak = oscillator(context, "sine", now + at, 0.08, [
        [0, 1900],
        [0.03, 2700],
        [0.08, 2100],
      ]);
      squeak.connect(envelope(context, out, now + at, 0.005, 0.03, 0.05, 0.5));
    }
  } else if (kind === "owl") {
    // A screech, and wings flapping off.
    const screech = oscillator(context, "sawtooth", now, 0.45, [
      [0, 1500],
      [0.45, 900],
    ]);
    const harsh = new BiquadFilterNode(context, {
      type: "bandpass",
      frequency: 2600,
      Q: 2,
    });
    screech.connect(harsh).connect(
      envelope(context, out, now, 0.02, 0.15, 0.28, 0.4),
    );
    hiss(context, now, 0.45, "bandpass", 3000, 1.5)
      .connect(envelope(context, out, now, 0.02, 0.15, 0.28, 0.35));
    for (let i = 0; i < 6; i++) {
      const at = now + 0.1 + i * 0.09;
      hiss(context, at, 0.06, "bandpass", 700, 0.8)
        .connect(envelope(context, out, at, 0.01, 0.01, 0.05, 0.5));
    }
  } else if (kind === "bear") {
    // A rough, rising and falling roar.
    voice(context, out, now, 0.9, [[0, 95], [0.3, 140], [0.9, 70]], [
      380,
      750,
      1400,
    ], 0.12);
    hiss(context, now, 0.9, "lowpass", 900)
      .connect(envelope(context, out, now, 0.05, 0.4, 0.45, 0.3));
  } else if (kind === "moose") {
    // A long, mournful bellow.
    voice(
      context,
      out,
      now,
      1.2,
      [[0, 150], [0.2, 175], [1.2, 85]],
      [420, 820],
      0.03,
    );
  } else if (kind === "dog") {
    // Yelps: high for small dogs, lower for big ones.
    const base = 1300 - 600 * size;
    for (const at of [0, 0.16, 0.3]) {
      const yelp = oscillator(context, "triangle", now + at, 0.12, [
        [0, base],
        [0.03, base * 1.5],
        [0.12, base * 0.8],
      ]);
      yelp.connect(envelope(context, out, now + at, 0.005, 0.03, 0.08, 0.45));
    }
  } else {
    // A fan: an oof and the BlueCow popping open; the turbo has its own sound.
    voice(context, out, now, 0.3, [[0, 190], [0.3, 120]], [650, 1100]);
    hiss(context, now + 0.12, 0.25, "highpass", 4000)
      .connect(envelope(context, out, now + 0.12, 0.005, 0.05, 0.2, 0.5));
  }
}

/** A creature calling as it comes out, before anything has happened. */
export function playCall(
  bus: AudioBus,
  theme: Theme,
  kind: Creature,
  pan: number,
  gain: number,
  size = 0.5,
): void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, pan, gain);
  if (theme === "spring" && springCall(context, out, now, kind, size)) return;
  if (theme === "autumn" && autumnCall(context, out, now, kind, size)) return;
  if (kind === "owl") {
    // Hoo, hoo-hoo: soft, low and breathy.
    for (const [at, length] of [[0, 0.35], [0.5, 0.18], [0.72, 0.4]] as const) {
      const hoot = oscillator(context, "sine", now + at, length, [
        [0, 360],
        [length * 0.3, 400],
        [length, 330],
      ]);
      hoot.connect(
        envelope(context, out, now + at, 0.06, length * 0.4, length * 0.6, 0.5),
      );
      hiss(context, now + at, length, "bandpass", 380, 4)
        .connect(
          envelope(
            context,
            out,
            now + at,
            0.06,
            length * 0.4,
            length * 0.6,
            0.15,
          ),
        );
    }
  } else if (kind === "bear") {
    voice(context, out, now, 0.6, [[0, 80], [0.6, 65]], [300, 600], 0.15);
  } else if (kind === "moose") {
    voice(context, out, now, 1.4, [[0, 120], [0.5, 165], [1.4, 100]], [
      380,
      780,
    ], 0.02);
  } else if (kind === "rabbit") {
    // A soft thump as it lands from a hop.
    const thump = oscillator(context, "sine", now, 0.08, [[0, 140], [
      0.08,
      60,
    ]]);
    thump.connect(envelope(context, out, now, 0.003, 0.01, 0.07, 0.4));
  } else if (kind === "dog") {
    // Woof: a short burst of voice with a bark of noise; deeper when big.
    const base = 520 - 260 * size;
    voice(context, out, now, 0.14, [[0, base * 1.3], [0.14, base]], [
      base * 2.2,
      base * 4.5,
    ]);
    hiss(context, now, 0.1, "bandpass", base * 3, 2)
      .connect(envelope(context, out, now, 0.005, 0.03, 0.07, 0.6));
  } else {
    // A fan calls the rider over: hey!
    voice(context, out, now, 0.35, [[0, 260], [0.12, 330], [0.35, 240]], [
      700,
      1200,
      2600,
    ]);
  }
}

// Spring in Japan: the roles are played by a macaque (rabbit), a green
// pheasant (owl), a moon bear (bear), a sika deer (moose) and a Shiba Inu
// (dog). The moon bear and the fans sound as in summer.

/** Noise chopped by a fast flutter: wings beating. */
function whirr(
  context: BaseAudioContext,
  out: AudioNode,
  start: number,
  seconds: number,
  rate: number,
  peak: number,
): void {
  const chop = new GainNode(context, { gain: 0.5 });
  const flutter = new OscillatorNode(context, {
    type: "square",
    frequency: rate,
  });
  const depth = new GainNode(context, { gain: 0.5 });
  flutter.connect(depth).connect(chop.gain);
  flutter.start(start);
  flutter.stop(start + seconds + 0.05);
  hiss(context, start, seconds, "bandpass", 450, 0.9).connect(chop).connect(
    envelope(context, out, start, 0.03, seconds * 0.5, seconds * 0.5, peak),
  );
}

/** A macaque's "kya": a short, bright, rising and falling syllable. */
function kya(
  context: BaseAudioContext,
  out: AudioNode,
  start: number,
  hz: number,
  seconds = 0.09,
): void {
  voice(context, out, start, seconds, [
    [0, hz * 0.75],
    [seconds * 0.4, hz * 1.15],
    [seconds, hz * 0.85],
  ], [1700, 3300]);
}

/** A spring call; false if the kind sounds as in summer. */
function springCall(
  context: BaseAudioContext,
  out: AudioNode,
  now: number,
  kind: Creature,
  size: number,
): boolean {
  if (kind === "owl") {
    // Green pheasant: a sharp "ko-kyo!" crow, then a whirr of wings.
    voice(context, out, now, 0.11, [[0, 900], [0.11, 1000]], [1300, 2700]);
    voice(
      context,
      out,
      now + 0.16,
      0.2,
      [[0, 1150], [0.06, 1500], [
        0.2,
        1250,
      ]],
      [1600, 3000],
      0.03,
    );
    whirr(context, out, now + 0.45, 0.45, 19, 0.6);
  } else if (kind === "rabbit") {
    // Macaque: the soft landing of each hop, and now and then a chatter.
    const thump = oscillator(context, "sine", now, 0.08, [[0, 140], [
      0.08,
      60,
    ]]);
    thump.connect(envelope(context, out, now, 0.003, 0.01, 0.07, 0.4));
    if (Math.random() < 0.3) {
      for (const at of [0.05, 0.17, 0.29]) {
        kya(context, out, now + at, 1000 + Math.random() * 250);
      }
    }
  } else if (kind === "moose") {
    // Sika deer: a long, high, plaintive whistle, "fee-yoo".
    const whistle = oscillator(context, "triangle", now, 1.1, [
      [0, 1300],
      [0.3, 2300],
      [1.1, 1050],
    ]);
    const shake = new OscillatorNode(context, { frequency: 6 });
    const depth = new GainNode(context, { gain: 30 });
    shake.connect(depth).connect(whistle.frequency);
    shake.start(now);
    shake.stop(now + 1.15);
    whistle.connect(envelope(context, out, now, 0.12, 0.45, 0.5, 0.35));
    hiss(context, now, 1.1, "bandpass", 2000, 3)
      .connect(envelope(context, out, now, 0.12, 0.45, 0.5, 0.12));
  } else if (kind === "dog") {
    // Shiba Inu: a quick, high yip; lower when big.
    const base = 1000 - 350 * size;
    const yip = oscillator(context, "triangle", now, 0.1, [
      [0, base],
      [0.025, base * 1.4],
      [0.1, base * 0.9],
    ]);
    yip.connect(envelope(context, out, now, 0.004, 0.025, 0.07, 0.6));
    voice(context, out, now, 0.08, [[0, base * 0.6], [0.08, base * 0.5]], [
      base * 1.6,
      base * 3,
    ]);
  } else return false;
  return true;
}

/** A spring creature hit by the bike; false if it sounds as in summer. */
function springStruck(
  context: BaseAudioContext,
  out: AudioNode,
  now: number,
  kind: Creature,
  size: number,
): boolean {
  if (kind === "rabbit") {
    // Macaque: a shrieking "kyaaa!", then angry chatter.
    voice(context, out, now, 0.45, [[0, 900], [0.1, 1500], [0.45, 950]], [
      1800,
      3500,
    ], 0.05);
    for (const at of [0.5, 0.6, 0.7, 0.8]) kya(context, out, now + at, 1200);
  } else if (kind === "owl") {
    // Green pheasant: harsh "kek-kek-kek" and a loud burst of wings.
    for (const at of [0, 0.12, 0.24]) {
      voice(context, out, now + at, 0.08, [[0, 1400], [0.08, 1100]], [
        2000,
        3400,
      ], 0.06);
    }
    whirr(context, out, now + 0.1, 0.7, 23, 0.9);
  } else if (kind === "moose") {
    // Sika deer: a sharp alarm squeal, falling away.
    const squeal = oscillator(context, "sawtooth", now, 0.4, [
      [0, 2600],
      [0.05, 3000],
      [0.4, 1400],
    ]);
    const thin = new BiquadFilterNode(context, {
      type: "bandpass",
      frequency: 2400,
      Q: 3,
    });
    squeal.connect(thin).connect(
      envelope(context, out, now, 0.01, 0.12, 0.27, 0.5),
    );
  } else if (kind === "dog") {
    // Shiba Inu: the famous scream, a high, wailing "aaaah".
    const base = 750 - 200 * size;
    voice(
      context,
      out,
      now,
      0.8,
      [
        [0, base],
        [0.15, base * 1.4],
        [0.8, base * 0.8],
      ],
      [base * 1.5, base * 3.2],
      0.04,
    );
  } else return false;
  return true;
}

/**
 * A bonshō, the great temple bell: a soft wooden strike, then a deep,
 * wavering hum that fades over about eight seconds.
 */
export function playTempleBell(bus: AudioBus): void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, 0.6);
  hiss(context, now, 0.12, "lowpass", 350, 1)
    .connect(envelope(context, out, now, 0.003, 0.02, 0.1, 0.8));
  // Inharmonic partials; close pairs beat against each other to waver.
  for (
    const [hz, peak, seconds] of [
      [73, 0.5, 8],
      [74.2, 0.4, 8],
      [146, 0.3, 6],
      [189, 0.22, 5],
      [191, 0.18, 5],
      [281, 0.12, 3.5],
      [412, 0.08, 2.5],
      [597, 0.05, 1.5],
    ] as const
  ) {
    const partial = oscillator(context, "sine", now, seconds, [[0, hz]]);
    partial.connect(
      envelope(context, out, now, 0.004, 0.05, seconds - 0.06, peak),
    );
  }
}

// Autumn in Provence: the roles are played by a brown hare (rabbit), a rooster
// (owl), a wild boar (bear), a red deer stag (moose) and a poodle (dog). The
// fans sound as in summer.

/** A rooster's "co-co-ri-co": three short syllables and a long, falling one. */
function cocorico(
  context: BaseAudioContext,
  out: AudioNode,
  start: number,
  rough: number,
): void {
  for (
    const [at, seconds, from, to] of [
      [0, 0.09, 620, 680],
      [0.13, 0.09, 680, 720],
      [0.26, 0.16, 850, 950],
      [0.46, 0.5, 980, 640],
    ] as const
  ) {
    voice(context, out, start + at, seconds, [[0, from], [seconds, to]], [
      1100,
      2600,
    ], rough);
  }
}

/** An autumn call; false if the kind sounds as in summer. */
function autumnCall(
  context: BaseAudioContext,
  out: AudioNode,
  now: number,
  kind: Creature,
  size: number,
): boolean {
  if (kind === "rabbit") {
    // Brown hare: the thump of a bound, and now and then a thin squeak.
    const thump = oscillator(context, "sine", now, 0.08, [[0, 130], [
      0.08,
      55,
    ]]);
    thump.connect(envelope(context, out, now, 0.003, 0.01, 0.07, 0.4));
    if (Math.random() < 0.3) {
      const squeak = oscillator(context, "sine", now + 0.1, 0.1, [
        [0, 1600],
        [0.04, 2300],
        [0.1, 1800],
      ]);
      squeak.connect(envelope(context, out, now + 0.1, 0.005, 0.03, 0.07, 0.3));
    }
  } else if (kind === "owl") {
    cocorico(context, out, now, 0.03);
  } else if (kind === "bear") {
    // Wild boar: a few snuffling grunts.
    for (const at of [0, 0.22, 0.4]) {
      voice(context, out, now + at, 0.12, [[0, 110], [0.12, 85]], [
        350,
        900,
      ], 0.2);
      hiss(context, now + at, 0.1, "lowpass", 700, 2)
        .connect(envelope(context, out, now + at, 0.01, 0.03, 0.06, 0.3));
    }
  } else if (kind === "moose") {
    // Red deer stag: a deep, rasping roar, swelling and dying away.
    voice(context, out, now, 1.3, [[0, 95], [0.4, 125], [1.3, 75]], [
      280,
      650,
      1200,
    ], 0.18);
    hiss(context, now, 1.3, "bandpass", 500, 1.2)
      .connect(envelope(context, out, now, 0.15, 0.5, 0.6, 0.25));
  } else if (kind === "dog") {
    // Poodle: two quick, sharp yaps; lower when big.
    const base = 1250 - 500 * size;
    for (const at of [0, 0.14]) {
      voice(context, out, now + at, 0.07, [[0, base * 0.9], [
        0.07,
        base * 0.7,
      ]], [base * 1.8, base * 3.4]);
      const yap = oscillator(context, "triangle", now + at, 0.07, [
        [0, base],
        [0.02, base * 1.3],
        [0.07, base * 0.85],
      ]);
      yap.connect(envelope(context, out, now + at, 0.003, 0.02, 0.05, 0.5));
    }
  } else return false;
  return true;
}

/** An autumn creature hit by the bike; false if it sounds as in summer. */
function autumnStruck(
  context: BaseAudioContext,
  out: AudioNode,
  now: number,
  kind: Creature,
  size: number,
): boolean {
  if (kind === "rabbit") {
    // Brown hare: a piercing, wavering scream.
    const scream = oscillator(context, "sawtooth", now, 0.5, [
      [0, 1500],
      [0.08, 2400],
      [0.5, 1500],
    ]);
    const shake = new OscillatorNode(context, { frequency: 14 });
    const depth = new GainNode(context, { gain: 120 });
    shake.connect(depth).connect(scream.frequency);
    shake.start(now);
    shake.stop(now + 0.55);
    const thin = new BiquadFilterNode(context, {
      type: "bandpass",
      frequency: 2200,
      Q: 3,
    });
    scream.connect(thin).connect(
      envelope(context, out, now, 0.01, 0.2, 0.3, 0.6),
    );
  } else if (kind === "owl") {
    // Rooster: an outraged "bok-bok-BAWK" and a flurry of wings.
    for (
      const [at, hz, seconds] of [[0, 700, 0.07], [0.1, 750, 0.07], [
        0.2,
        1000,
        0.3,
      ]] as const
    ) {
      voice(context, out, now + at, seconds, [[0, hz], [seconds, hz * 0.8]], [
        1200,
        2800,
      ], 0.08);
    }
    whirr(context, out, now + 0.15, 0.6, 21, 0.8);
  } else if (kind === "bear") {
    // Wild boar: a shrill, rough squeal.
    voice(context, out, now, 0.7, [[0, 500], [0.12, 950], [0.7, 600]], [
      1100,
      2300,
    ], 0.1);
    hiss(context, now, 0.3, "lowpass", 800, 2)
      .connect(envelope(context, out, now, 0.01, 0.1, 0.2, 0.4));
  } else if (kind === "moose") {
    // Red deer stag: two gruff alarm barks.
    for (const at of [0, 0.3]) {
      voice(context, out, now + at, 0.18, [[0, 200], [0.18, 140]], [
        450,
        900,
      ], 0.12);
      hiss(context, now + at, 0.15, "bandpass", 700, 1.5)
        .connect(envelope(context, out, now + at, 0.005, 0.04, 0.1, 0.5));
    }
  } else if (kind === "dog") {
    // Poodle: a run of high, indignant yelps; lower when big.
    const base = 1400 - 500 * size;
    for (const at of [0, 0.1, 0.2, 0.32]) {
      const yelp = oscillator(context, "triangle", now + at, 0.08, [
        [0, base * 1.2],
        [0.02, base * 1.5],
        [0.08, base],
      ]);
      yelp.connect(envelope(context, out, now + at, 0.003, 0.02, 0.06, 0.45));
    }
  } else return false;
  return true;
}

/**
 * Italian church bells pealing: three bells swung in turn, each strike a
 * cluster of bell partials ringing out over about three seconds.
 */
export function playChurchBells(bus: AudioBus): void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, 0.35);
  const bells = [587, 494, 392]; // D, B, G: high to low, as they swing
  for (let i = 0; i < 9; i++) {
    const at = now + i * 0.28 + Math.random() * 0.04;
    const hz = bells[i % 3]!;
    const fade = 1 - i / 12;
    hiss(context, at, 0.03, "bandpass", hz * 4, 2)
      .connect(envelope(context, out, at, 0.001, 0.005, 0.03, 0.3 * fade));
    // Hum, prime, minor third, fifth and nominal: the sound of a bell.
    for (
      const [ratio, peak, seconds] of [
        [0.5, 0.25, 2.2],
        [1, 0.3, 1.6],
        [1.2, 0.18, 1.2],
        [1.5, 0.1, 0.9],
        [2, 0.12, 0.8],
      ] as const
    ) {
      const partial = oscillator(context, "sine", at, seconds, [[
        0,
        hz * ratio,
      ]]);
      partial.connect(
        envelope(context, out, at, 0.002, 0.02, seconds - 0.03, peak * fade),
      );
    }
  }
}

/** Riding into a pile of dry leaves: a crisp, crackling rustle. */
export function playRustle(bus: AudioBus): void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, 0.8);
  const swish = hiss(context, now, 0.5, "bandpass", 3000, 0.8);
  swish.frequency.exponentialRampToValueAtTime(1800, now + 0.5);
  swish.connect(envelope(context, out, now, 0.02, 0.12, 0.35, 0.35));
  // Crackles: leaves snapping and crumbling.
  for (let i = 0; i < 16; i++) {
    const at = now + Math.random() * 0.45;
    hiss(context, at, 0.02, "bandpass", 2000 + Math.random() * 4500, 3)
      .connect(
        envelope(
          context,
          out,
          at,
          0.001,
          0.003,
          0.02,
          0.3 + Math.random() * 0.4,
        ),
      );
  }
}

/** Riding into water: a splash with spray; strength is 0..1. */
export function playSplash(bus: AudioBus, strength: number): void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, 0.5 + 0.5 * strength);
  const body = hiss(context, now, 0.7, "lowpass", 1800);
  body.frequency.exponentialRampToValueAtTime(500, now + 0.7);
  body.connect(envelope(context, out, now, 0.01, 0.08, 0.6, 0.8));
  hiss(context, now + 0.05, 0.6, "highpass", 3500)
    .connect(envelope(context, out, now + 0.05, 0.02, 0.1, 0.45, 0.35));
  // Bubbly plops as the water falls back.
  for (let i = 0; i < 5; i++) {
    const at = now + 0.15 + Math.random() * 0.4;
    const hz = 500 + Math.random() * 600;
    const plop = oscillator(context, "sine", at, 0.06, [[0, hz], [
      0.06,
      hz * 2,
    ]]);
    plop.connect(envelope(context, out, at, 0.003, 0.01, 0.05, 0.25));
  }
}

/** Riding into mud: a deep, wet squelch. */
export function playSquelch(bus: AudioBus): void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, 0.9);
  const wet = hiss(context, now, 0.5, "bandpass", 300, 5);
  wet.frequency.setValueAtTime(220, now);
  wet.frequency.exponentialRampToValueAtTime(700, now + 0.15);
  wet.frequency.exponentialRampToValueAtTime(180, now + 0.5);
  wet.connect(envelope(context, out, now, 0.02, 0.15, 0.3, 1));
  const suck = oscillator(context, "sine", now + 0.25, 0.15, [[0, 90], [
    0.15,
    260,
  ]]);
  suck.connect(envelope(context, out, now + 0.25, 0.01, 0.04, 0.1, 0.5));
}

/** Ploughing into loose snow: a soft, crunchy whump and a powdery hiss. */
export function playPoof(bus: AudioBus, strength: number): void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, 0.5 + 0.5 * strength);
  const whump = hiss(context, now, 0.35, "lowpass", 600, 2);
  whump.frequency.exponentialRampToValueAtTime(160, now + 0.3);
  whump.connect(envelope(context, out, now, 0.005, 0.04, 0.3, 1));
  const powder = hiss(context, now + 0.03, 0.8, "bandpass", 5000, 0.7);
  powder.frequency.exponentialRampToValueAtTime(2500, now + 0.8);
  powder.connect(envelope(context, out, now + 0.03, 0.03, 0.15, 0.6, 0.35));
  // The crunch of packed crystals giving way.
  for (let i = 0; i < 6; i++) {
    const at = now + i * 0.025 + Math.random() * 0.02;
    hiss(context, at, 0.03, "bandpass", 1800 + Math.random() * 1500, 4)
      .connect(envelope(context, out, at, 0.001, 0.005, 0.03, 0.6));
  }
}

/** Sliding onto ice: a sharp crack and the scrape of a skidding tire. */
export function playIce(bus: AudioBus): void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, 0.7);
  const crack = hiss(context, now, 0.08, "highpass", 2500);
  crack.connect(envelope(context, out, now, 0.001, 0.01, 0.07, 1));
  const ring = oscillator(context, "triangle", now, 0.4, [[0, 1900], [
    0.4,
    1100,
  ]]);
  ring.connect(envelope(context, out, now, 0.002, 0.02, 0.35, 0.12));
  const scrape = hiss(context, now + 0.03, 0.7, "bandpass", 3200, 6);
  scrape.frequency.linearRampToValueAtTime(2200, now + 0.7);
  scrape.connect(envelope(context, out, now + 0.03, 0.05, 0.3, 0.35, 0.45));
}

/**
 * A quick 360° on ice: a tire scrape and a whoosh that swoop up and down once
 * as they whirl from left to right and back, ending in a short scrape.
 */
export function playSpin(bus: AudioBus): void {
  const { context, sfx } = bus;
  const now = context.currentTime;
  const out = new GainNode(context, { gain: 0.7 });
  const panner = new StereoPannerNode(context, { pan: -0.6 });
  panner.pan.setValueAtTime(-0.6, now);
  panner.pan.linearRampToValueAtTime(0.6, now + 0.3);
  panner.pan.linearRampToValueAtTime(0, now + 0.6);
  out.connect(panner).connect(sfx);
  const swoop = (param: AudioParam, from: number, top: number, to: number) => {
    param.setValueAtTime(from, now);
    param.exponentialRampToValueAtTime(top, now + 0.3);
    param.exponentialRampToValueAtTime(to, now + 0.6);
  };
  const scrape = hiss(context, now, 0.6, "bandpass", 1800, 5);
  swoop(scrape.frequency, 1800, 4200, 1600);
  scrape.connect(envelope(context, out, now, 0.04, 0.3, 0.26, 0.5));
  const whoosh = hiss(context, now, 0.6, "bandpass", 500, 1.5);
  swoop(whoosh.frequency, 500, 1800, 400);
  whoosh.connect(envelope(context, out, now, 0.12, 0.18, 0.3, 0.45));
  const whine = oscillator(context, "triangle", now, 0.6, [
    [0, 900],
    [0.3, 1700],
    [0.6, 800],
  ]);
  whine.connect(envelope(context, out, now, 0.05, 0.25, 0.3, 0.07));
  const stop = hiss(context, now + 0.55, 0.15, "bandpass", 2600, 3);
  stop.connect(envelope(context, out, now + 0.55, 0.005, 0.03, 0.12, 0.6));
}

/**
 * The BlueCow turbo: a whoosh that surges and swirls for as long as the turbo
 * lasts. Returns a function that fades it out.
 */
export function startTurbo(bus: AudioBus): () => void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, 0);
  out.gain.setTargetAtTime(0.55, now, 0.35);
  const source = new AudioBufferSourceNode(context, {
    buffer: noiseOf(context),
    loop: true,
  });
  const filter = new BiquadFilterNode(context, {
    type: "bandpass",
    frequency: 900,
    Q: 2.2,
  });
  // A slow sweep makes it swish; a faster one makes it swirl.
  const sweep = new OscillatorNode(context, { frequency: 0.55 });
  const sweepDepth = new GainNode(context, { gain: 550 });
  sweep.connect(sweepDepth).connect(filter.frequency);
  const swirl = new OscillatorNode(context, { frequency: 3.1 });
  const swirlDepth = new GainNode(context, { gain: 120 });
  swirl.connect(swirlDepth).connect(filter.frequency);
  const pulse = new GainNode(context, { gain: 0.75 });
  const pulseDepth = new GainNode(context, { gain: 0.25 });
  sweep.connect(pulseDepth).connect(pulse.gain);
  source.connect(filter).connect(pulse).connect(out);
  for (const node of [source, sweep, swirl]) node.start(now);
  return () => {
    const end = context.currentTime;
    out.gain.cancelScheduledValues(end);
    out.gain.setTargetAtTime(0, end, 0.35);
    for (const node of [source, sweep, swirl]) node.stop(end + 2);
  };
}

/**
 * The turbo is gone: a power-down that slides from a buzz to a low growl, with
 * a wobble that widens as it sinks and a puff of air going out of it.
 */
export function playTurboLost(bus: AudioBus): void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, 0.5);
  const tone = new OscillatorNode(context, { type: "sawtooth" });
  tone.frequency.setValueAtTime(740, now);
  tone.frequency.exponentialRampToValueAtTime(70, now + 0.75);
  const wobble = new OscillatorNode(context, { frequency: 9 });
  const wobbleDepth = new GainNode(context, { gain: 0 });
  wobbleDepth.gain.linearRampToValueAtTime(40, now + 0.75);
  wobble.connect(wobbleDepth).connect(tone.frequency);
  const muffle = new BiquadFilterNode(context, { type: "lowpass", Q: 6 });
  muffle.frequency.setValueAtTime(3200, now);
  muffle.frequency.exponentialRampToValueAtTime(260, now + 0.8);
  tone.connect(muffle).connect(envelope(context, out, now, 0.01, 0.45, 0.35));
  const air = new AudioBufferSourceNode(context, { buffer: noiseOf(context) });
  const hiss = new BiquadFilterNode(context, { type: "bandpass", Q: 1.5 });
  hiss.frequency.setValueAtTime(4000, now);
  hiss.frequency.exponentialRampToValueAtTime(600, now + 0.6);
  air.connect(hiss).connect(envelope(context, out, now, 0.02, 0.1, 0.5, 0.5));
  for (const node of [tone, wobble, air]) {
    node.start(now);
    node.stop(now + 0.9);
  }
}

/** A braking sound that follows the bike; see startBrake. */
export interface BrakeSound {
  /** Speed in m/s; a skid squeals harder. */
  set(speed: number, skid: boolean): void;
  stop(): void;
}

/**
 * Braking on gravel: a crackling crunch under a tire squeal that rises with
 * speed and screams in a skid. Fades out on stop.
 */
export function startBrake(bus: AudioBus): BrakeSound {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, 0);
  out.gain.setTargetAtTime(1, now, 0.02);
  // Crunch: gravel noise, chopped into crackle by a fast, uneven flutter.
  const crunch = new GainNode(context, { gain: 0 });
  const grit = new BiquadFilterNode(context, {
    type: "bandpass",
    frequency: 1400,
    Q: 0.9,
  });
  const source = new AudioBufferSourceNode(context, {
    buffer: noiseOf(context),
    loop: true,
  });
  const chop = new GainNode(context, { gain: 0.6 });
  const flutter = new OscillatorNode(context, {
    type: "square",
    frequency: 23,
  });
  const wobble = new OscillatorNode(context, { frequency: 7 });
  const wobbleDepth = new GainNode(context, { gain: 9 });
  wobble.connect(wobbleDepth).connect(flutter.frequency);
  const flutterDepth = new GainNode(context, { gain: 0.4 });
  flutter.connect(flutterDepth).connect(chop.gain);
  source.connect(grit).connect(chop).connect(crunch).connect(out);
  const rumble = new BiquadFilterNode(context, {
    type: "lowpass",
    frequency: 300,
  });
  const rumbleLevel = new GainNode(context, { gain: 0 });
  source.connect(rumble).connect(rumbleLevel).connect(out);
  // Squeal: two partials of a rubber whine, with a nervous vibrato.
  const squeal = new GainNode(context, { gain: 0 });
  const whine = new OscillatorNode(context, {
    type: "triangle",
    frequency: 2200,
  });
  const overtone = new OscillatorNode(context, {
    type: "sine",
    frequency: 3300,
  });
  const shake = new OscillatorNode(context, { frequency: 11 });
  const shakeDepth = new GainNode(context, { gain: 45 });
  shake.connect(shakeDepth).connect(whine.frequency);
  const overtoneLevel = new GainNode(context, { gain: 0.4 });
  whine.connect(squeal);
  overtone.connect(overtoneLevel).connect(squeal);
  squeal.connect(out);
  const sources = [source, flutter, wobble, whine, overtone, shake];
  for (const node of sources) node.start(now);
  return {
    set(speed, skid) {
      const t = context.currentTime;
      const fast = Math.min(1, speed / 25);
      crunch.gain.setTargetAtTime(0.25 + 0.55 * fast, t, 0.05);
      rumbleLevel.gain.setTargetAtTime(0.5 * fast, t, 0.05);
      squeal.gain.setTargetAtTime(fast * (skid ? 0.22 : 0.09), t, 0.06);
      whine.frequency.setTargetAtTime(1500 + 1100 * fast, t, 0.1);
      overtone.frequency.setTargetAtTime(2250 + 1650 * fast, t, 0.1);
    },
    stop() {
      const t = context.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setTargetAtTime(0, t, 0.08);
      for (const node of sources) node.stop(t + 0.6);
    },
  };
}

// The off-road crash: losing it, the rider landing and the bike sliding after.

/**
 * Losing it: the bike frame and chainring clang in a few inharmonic pings, the
 * rider grunts and thuds, and gravel (or powdery snow in winter) scatters.
 */
export function playCrash(bus: AudioBus, winter: boolean): void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, winter ? 0.5 : 0.7);
  // Clangs: a ping and a burst of noise each; fewer and duller in snow.
  const clangs = winter
    ? [[0, 1240, 0.12], [0.09, 1730, 0.08]] as const
    : [[0, 1240, 0.2], [0.04, 2730, 0.15], [0.11, 1870, 0.17], [
      0.19,
      3410,
      0.1,
    ]] as const;
  for (const [at, hz, peak] of clangs) {
    const ping = oscillator(context, "triangle", now + at, 0.25, [[0, hz], [
      0.25,
      hz * 0.97,
    ]]);
    ping.connect(envelope(context, out, now + at, 0.001, 0.005, 0.24, peak));
    const partial = oscillator(context, "sine", now + at, 0.15, [[
      0,
      hz * 2.76,
    ]]);
    partial.connect(
      envelope(context, out, now + at, 0.001, 0.003, 0.14, peak * 0.5),
    );
    hiss(context, now + at, 0.06, "bandpass", winter ? 2200 : 4200, 1.5)
      .connect(envelope(context, out, now + at, 0.001, 0.005, 0.05, 0.6));
  }
  // The rider: an oof over a body thud.
  const oof = new GainNode(context, { gain: 0.6 });
  oof.connect(out);
  voice(context, oof, now + 0.05, 0.25, [[0, 170], [0.25, 105]], [600, 1000]);
  const thud = oscillator(context, "sine", now + 0.03, 0.25, [[0, 120], [
    0.25,
    40,
  ]]);
  thud.connect(envelope(context, out, now + 0.03, 0.003, 0.02, 0.22, 0.9));
  // The rattle: grains of gravel, or a powdery crunch in snow.
  if (winter) {
    const powder = hiss(context, now + 0.04, 0.6, "bandpass", 4500, 0.8);
    powder.frequency.exponentialRampToValueAtTime(2200, now + 0.6);
    powder.connect(envelope(context, out, now + 0.04, 0.03, 0.1, 0.45, 0.4));
  }
  const grains = winter ? 7 : 12;
  for (let i = 0; i < grains; i++) {
    const at = now + 0.03 + i * 0.045 + Math.random() * 0.03;
    const hz = winter
      ? 1600 + Math.random() * 1400
      : 1800 + Math.random() * 2800;
    const fade = 1 - i / grains;
    hiss(context, at, 0.03, "bandpass", hz, winter ? 4 : 6)
      .connect(
        envelope(context, out, at, 0.001, 0.004, 0.03, 0.15 + 0.35 * fade),
      );
  }
}

/** The rider landing: a low body thump with a spray of gravel or snow. */
export function playThud(bus: AudioBus, winter: boolean): void {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, winter ? 0.55 : 0.7);
  const thump = oscillator(context, "sine", now, 0.25, [[0, 105], [0.25, 36]]);
  thump.connect(envelope(context, out, now, 0.003, 0.03, 0.22, 1));
  const body = hiss(context, now, 0.15, "lowpass", 450, 1.5);
  body.connect(envelope(context, out, now, 0.002, 0.02, 0.12, 0.5));
  if (winter) {
    hiss(context, now + 0.02, 0.28, "bandpass", 4000, 0.8)
      .connect(envelope(context, out, now + 0.02, 0.02, 0.05, 0.2, 0.25));
  }
  for (let i = 0; i < 5; i++) {
    const at = now + 0.01 + i * 0.035 + Math.random() * 0.02;
    const hz = winter
      ? 1500 + Math.random() * 1500
      : 2000 + Math.random() * 2200;
    hiss(context, at, 0.03, "bandpass", hz, winter ? 4 : 6)
      .connect(envelope(context, out, at, 0.001, 0.004, 0.03, 0.3));
  }
}

/** The bike sliding on its side; see startSlide. */
export interface SlideSound {
  /** Speed in m/s, 0..~22; 0 is silent. */
  set(speed: number): void;
  stop(): void;
}

/**
 * The bike sliding on its side: gravel grinding under a metal scrape, or a
 * hissing scrape over snow and ice in winter. Louder and brighter with speed.
 */
export function startSlide(bus: AudioBus, winter: boolean): SlideSound {
  const { context } = bus;
  const now = context.currentTime;
  const out = place(bus, 0, 0);
  out.gain.setTargetAtTime(winter ? 0.6 : 0.75, now, 0.02);
  const source = new AudioBufferSourceNode(context, {
    buffer: noiseOf(context),
    loop: true,
  });
  // Grind: low, broad noise chopped unevenly (gravel) or a soft whoosh (snow).
  const grind = new BiquadFilterNode(context, {
    type: winter ? "lowpass" : "bandpass",
    frequency: winter ? 500 : 700,
    Q: 0.8,
  });
  const chop = new GainNode(context, { gain: winter ? 1 : 0.6 });
  const flutter = new OscillatorNode(context, {
    type: "square",
    frequency: 17,
  });
  const wobble = new OscillatorNode(context, { frequency: 5 });
  const wobbleDepth = new GainNode(context, { gain: 7 });
  wobble.connect(wobbleDepth).connect(flutter.frequency);
  const flutterDepth = new GainNode(context, { gain: winter ? 0.1 : 0.4 });
  flutter.connect(flutterDepth).connect(chop.gain);
  const grindLevel = new GainNode(context, { gain: 0 });
  source.connect(grind).connect(chop).connect(grindLevel).connect(out);
  // Scrape: a narrow, ringing band (metal) or a bright hiss (snow and ice).
  const scrape = new BiquadFilterNode(context, {
    type: "bandpass",
    frequency: winter ? 3500 : 2400,
    Q: winter ? 1.2 : 7,
  });
  const scrapeLevel = new GainNode(context, { gain: 0 });
  source.connect(scrape).connect(scrapeLevel).connect(out);
  const sources = [source, flutter, wobble];
  for (const node of sources) node.start(now);
  let stopped = false;
  return {
    set(speed) {
      if (stopped) return;
      const t = context.currentTime;
      const fast = Math.max(0, Math.min(1, speed / 22));
      grindLevel.gain.setTargetAtTime((winter ? 0.5 : 0.9) * fast, t, 0.06);
      scrapeLevel.gain.setTargetAtTime(
        (winter ? 0.7 : 0.6) * Math.sqrt(fast),
        t,
        0.06,
      );
      grind.frequency.setTargetAtTime(
        (winter ? 300 : 450) + (winter ? 500 : 900) * fast,
        t,
        0.1,
      );
      scrape.frequency.setTargetAtTime(
        (winter ? 2500 : 1700) + (winter ? 3000 : 1600) * fast,
        t,
        0.1,
      );
      flutter.frequency.setTargetAtTime(8 + 20 * fast, t, 0.1);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      const t = context.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setTargetAtTime(0, t, 0.06);
      for (const node of sources) node.stop(t + 0.5);
    },
  };
}
