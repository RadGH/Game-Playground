// Sound: the playground's shared sound library (sfx/), driven by world events. Everything is
// optional — if the library fails to load the game is silent and nothing else changes.
let sfx = null, volume = 0.7, last = {};

export async function initAudio(vol) {
  volume = vol ?? 0.7;
  try {
    const { Sfx } = await import('../../../../sfx/js/sfx.js');
    sfx = await Sfx.create({ method: 'hybrid', volume, base: new URL('../../../../sfx/', import.meta.url).href });
  } catch (e) { console.warn('sound off:', e.message); sfx = null; }
}
export function setVolume(v) { volume = v; if (sfx) { sfx.setVolume(v); sfx.setMuted(v <= 0); } }

/** Play a sound, at most once per `gap` ms for the same id (a wildfire must not machine-gun). */
export function play(id, opts = {}, gap = 60) {
  if (!sfx || volume <= 0) return;
  const now = performance.now();
  if (last[id] && now - last[id] < gap) return;
  last[id] = now;
  try { sfx.cue(id, opts); } catch { /* unknown id */ }
}
export function ambience(id) { if (sfx) try { sfx.ambience(id); } catch { /* */ } }
export function stopAmbience() { if (sfx) try { sfx.stopLoops(); } catch { /* */ } }

/** Hook a session's world events to sounds. `panOf(x)` turns a world x into -1..1. */
export function wireSounds(sim, panOf) {
  const pan = (e) => ({ pan: e && e.x != null ? panOf(e.x) : 0 });
  sim.on('blast', (e) => {
    if (e.quiet) return;
    if (e.by === 'meteor' || e.power > 4) play('fragment.crash.large', pan(e), 120);
    else if (e.power > 2) play('spell.fire.impact', pan(e), 80);
    else play('fragment.crash.small', pan(e), 80);
  });
  sim.on('lightning', (e) => play('spell.lightning.impact', pan(e), 80));
  sim.on('cast', (e) => {
    const map = { fireball: 'spell.fire.launch', rain: 'ambience.rain.light', earth: 'stone.crumble', frost: 'spell.ice.impact', growth: 'spell.nature.impact', heal: 'heal', bless: 'spell.holy.launch', quake: 'fragment.crash.large', tornado: 'ambience.wind', smite: 'spell.holy.impact', void: 'spell.shadow.launch', firewall: 'fire.whoosh', spring: 'water.pour', sinkhole: 'stone.crumble', gale: 'ambience.wind', fireflies: 'spell.arcane.launch', holyrain: 'spell.holy.travel', acidrain: 'spell.poison.launch', storm: 'spell.lightning.launch', volcano: 'fragment.crash.large', chain: 'spell.lightning.launch', meteor: 'spell.fire.travel', shower: 'spell.fire.travel' };
    if (map[e.id] && !map[e.id].startsWith('ambience')) play(map[e.id], pan(e), 50);
  });
  sim.on('death', (e) => {
    if (e.tags?.has?.('swarm')) { play('melee.hit', pan(e), 90); return; }
    if (e.species === 'sheep') play('animal.sheep.bleat', pan(e), 400);
    else if (e.species === 'chicken') play('animal.hen.cluck', pan(e), 400);
    else if (e.c?.sp?.kind === 'person') play('death.humanoid', pan(e), 200);
    else if (e.species === 'dragon') play('fragment.crash.large', pan(e), 100);
    else play('death.beast', pan(e), 200);
  });
  sim.on('birth', (e) => { if (e.species === 'sheep') play('animal.sheep.bleat', pan(e), 700); else if (e.species === 'chicken') play('animal.hen.cluck', pan(e), 700); });
  sim.on('built', (e) => play('build.done', pan(e), 200));
  sim.on('chop', (e) => play('wood.chop', pan(e.c), 300));
  sim.on('building-lost', (e) => play('stone.crumble', pan(e), 200));
  sim.on('roar', (e) => play('fire.whoosh', pan(e.c), 300));
  sim.on('shoot', (e) => play('tower.shot', pan(e.c), 150));
  sim.on('sound', (e) => {
    const map = { hiss: 'steam.hiss', chime: 'spell.holy.impact', fizz: 'spell.poison.tick', frost: 'ice.form', quake: 'fragment.crash.medium', 'meteor-fall': 'spell.fire.travel' };
    if (map[e.id]) play(map[e.id], pan(e), 150);
  });
  sim.on('discover', () => play('loot.rare', {}, 300));
  sim.on('result', (r) => play(r.won ? 'quest.complete' : 'night.ambush', {}, 500));
}
