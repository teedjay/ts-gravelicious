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
