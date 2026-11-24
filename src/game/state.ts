// Pure simulation: no DOM, GPU or audio access.
import type { FrameState } from "../contracts.ts";

export const initialState: FrameState = {
  time: 0,
  angleX: 0.5,
  angleY: 0,
  pulse: 0,
};

export function step(state: FrameState, dt: number): FrameState {
  const boost = 1 + state.pulse * 4;
  return {
    time: state.time + dt,
    angleX: state.angleX + dt * 0.4 * boost,
    angleY: state.angleY + dt * 0.7 * boost,
    pulse: Math.max(0, state.pulse - dt * 2),
  };
}

export function hit(state: FrameState): FrameState {
  return { ...state, pulse: 1 };
}
