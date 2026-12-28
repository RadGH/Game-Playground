// Eugene Drive — settings kept on this device (localStorage, wrapped): sound-free game, so graphics, time of day,
// frame rate limit and the frame-time readout. The Graphics menu (game-standards §16.4): a preset (Auto / Low / Medium /
// High) and one switch per costly part; changing a switch makes the preset Custom.
export const GFX_PRESETS = {
  low: { shadows: 'off', trees: true, props: true, buildings: true, traffic: true, grass: true, near: 750, far: 4500, scale: 0.75, aa: false, ao: false, mist: true },
  medium: { shadows: 'sharp', trees: true, props: true, buildings: true, traffic: true, grass: true, near: 1000, far: 6500, scale: 1, aa: true, ao: false, mist: true },
  high: { shadows: 'soft', trees: true, props: true, buildings: true, traffic: true, grass: true, near: 1300, far: 9000, scale: 1, aa: true, ao: true, mist: true },
};
export const GFX_CHOICES = {
  shadows: ['off', 'sharp', 'soft'], trees: [false, true], props: [false, true], buildings: [false, true], traffic: [false, true], grass: [false, true],
  near: [750, 1000, 1300], far: [4500, 6500, 9000], scale: [0.5, 0.75, 1], aa: [false, true], ao: [false, true], mist: [false, true],
};
const KEY = 'eugene.settings';

export function createSettings({ coarse = false } = {}) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { saved = {}; }
  const values = { preset: 'auto', custom: null, time: 0.45, fps: 60, frameTime: false, ...saved };
  const listeners = new Set();
  const auto = () => (coarse || Math.min(innerWidth, innerHeight) < 600 ? 'low' : 'high');
  const quality = () => (values.preset === 'auto' ? auto() : values.preset === 'custom' ? values.custom?.base || auto() : values.preset);
  const gfx = () => ({ ...GFX_PRESETS[quality()], ...(values.preset === 'custom' ? values.custom || {} : {}) });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(values)); } catch { /* blocked storage */ } };
  const api = {
    values, quality, get gfx() { return gfx(); }, auto,
    set(k, v) { values[k] = v; save(); for (const f of listeners) f(k, v); },
    setGfx(k, v) { const base = quality(); values.custom = { ...(values.preset === 'custom' ? values.custom : {}), base, [k]: v }; values.preset = 'custom'; save(); for (const f of listeners) f('gfx', k); },
    onChange(f) { listeners.add(f); },
  };
  return api;
}
