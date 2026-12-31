// The frame time readout in Settings (game-standards §16): a smoothed time between frames, and its words.
export function smoothFrame(avg, ms) {
  if (!(ms > 0) || ms >= 250) return avg || 0;       // a hidden tab or a long stall is not what a frame costs
  return avg ? avg + (ms - avg) * 0.05 : ms;
}
export const frameText = avg => (avg > 0 ? `Frame ${avg.toFixed(1)} ms (${Math.round(1000 / avg)} a second)` : 'Frame time: measuring…');
