import type { AudioBus } from "../contracts.ts";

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
