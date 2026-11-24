/** Call once per frame with a timestamp in ms; returns a new FPS value every 500 ms. */
export function createFpsCounter(): (now: number) => number | undefined {
  let start: number | undefined;
  let frames = 0;
  return (now) => {
    if (start === undefined) {
      start = now;
      return undefined;
    }
    frames++;
    const elapsed = now - start;
    if (elapsed < 500) return undefined;
    const fps = Math.round(frames * 1000 / elapsed);
    start = now;
    frames = 0;
    return fps;
  };
}
