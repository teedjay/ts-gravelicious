import type { AudioBus } from "../contracts.ts";

/** Must be called from a user gesture. */
export function createAudioBus(): AudioBus {
  const context = new AudioContext();
  const limiter = new DynamicsCompressorNode(context);
  limiter.connect(context.destination);
  const sfx = new GainNode(context, { gain: 0.5 });
  const music = new GainNode(context, { gain: 0.25 });
  sfx.connect(limiter);
  music.connect(limiter);

  // Silence hidden tabs; this also freezes the music clock, so playback stays in sync.
  document.addEventListener("visibilitychange", () => {
    if (context.state === "closed") return;
    (document.hidden ? context.suspend() : context.resume()).catch(
      console.warn,
    );
  });
  return { context, sfx, music };
}
