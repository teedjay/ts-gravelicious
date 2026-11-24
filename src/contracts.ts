// Shared interfaces between modules. Owned by the lead architect.

/** Everything the renderer needs to draw one frame. */
export interface FrameState {
  readonly time: number; // seconds
  readonly angleX: number; // radians
  readonly angleY: number; // radians
  readonly pulse: number; // 0..1, decays after a hit
}

/** Interleaved vertices: position xyz, normal xyz, color rgb. */
export interface Mesh {
  readonly vertices: Float32Array<ArrayBuffer>;
  readonly indices: Uint16Array<ArrayBuffer>;
}

export const FLOATS_PER_VERTEX = 9;

export interface Renderer {
  render(state: FrameState): void;
}

/** Audio graph inputs. Sound effects and music each write to their own gain. */
export interface AudioBus {
  readonly context: AudioContext;
  readonly sfx: GainNode;
  readonly music: GainNode;
}
