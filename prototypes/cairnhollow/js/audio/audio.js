// Cairnhollow — sound through the Sound Lab (CC0 recordings, synth fallback): one-shots from the sim's events (picks,
// felling, building, coins, steam, fights, horns, bells) with a repeat limit, and one ambience bed by where you look
// (the caverns' drip below ground, birds and wind on the surface, the storm, the night).
import { GROUND } from '../sim/consts.js';

export function createAudio(app) {
  let sfx = null, bed = '', lastAt = new Map();
  import('../../../../sfx/js/sfx.js').then(async ({ Sfx }) => { sfx = await Sfx.create({ method: 'hybrid', volume: app.settings.sound ?? 0.8 }); }).catch(e => console.warn('[cairnhollow] sound', e));
  const gap = { 'stone.crumble': 0.35, 'wood.chop': 0.4, coin: 0.25, 'melee.swing': 0.12, 'melee.hit': 0.1, 'steam.hiss': 0.8, 'fire.whoosh': 1, 'build.place': 0.2, 'build.done': 0.4, 'ui.click': 0.05 };
  return {
    play(id, opts = {}) {
      if (!sfx || !(app.settings.sound > 0) || (app.mode !== 'play' && !id.startsWith('ui.'))) return;
      const now = performance.now() / 1000, g = gap[id] ?? 0.3;
      if (now - (lastAt.get(id) || 0) < g) return;
      lastAt.set(id, now);
      try { sfx.cue(id, { gain: id.startsWith('ui.') ? 0.6 : 0.8, ...opts }); } catch { /* an unknown id is a data problem, not a crash */ }
    },
    setVolume(v) { sfx?.setVolume(v); if (!(v > 0)) { sfx?.stopLoops(); bed = ''; } },
    update() {
      if (!sfx || !(app.settings.sound > 0)) return;
      const M = app.mirror;
      const want = app.mode !== 'play' ? 'ambience.forest' : M.weather === 'storm' && app.level >= GROUND ? 'ambience.storm' : app.level < GROUND ? 'ambience.cave' : (M.day % 1) > 0.88 || (M.day % 1) < 0.24 ? 'ambience.night' : 'ambience.forest';
      if (want !== bed) { bed = want; try { sfx.ambience(want); } catch { /* fine */ } }
    },
  };
}
