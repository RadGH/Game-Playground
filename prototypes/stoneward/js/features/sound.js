// Sound (M12): effects through the shared sound library (sfx/ — one logical id per meaning, one
// loudness for everything), an ambience bed that follows the view (town by day, night, an attack),
// and simple generated music beds that change at night and when the town is attacked (owner:
// "generated music beds change at night and during attacks"). Starts on the first tap — browsers
// refuse to make sound before that. Settings: Sound / Music on or off (☰ → Settings).

import { hooks, ui as UI } from '../ui/hooks.js';

let sfx = null, starting = false, music = null;
const on = k => UI.app?.prefs?.[k] !== false;

async function start() {
  if (sfx || starting) return; starting = true;
  try {
    const { Sfx } = await import('../../../../sfx/js/sfx.js');
    sfx = await Sfx.create({ method: 'hybrid', volume: 0.7 });
  } catch (e) { console.warn('[sound] no sound library', e); }
  try { music = createMusic(); } catch (e) { console.warn('[sound] no music', e); }
}
window.addEventListener('pointerdown', () => { start(); try { sfx?.wake?.(); } catch { /* fine */ } }, { passive: true });
window.addEventListener('keydown', start, { passive: true });

export function play(id, opts) { if (id && sfx && on('sound')) try { sfx.play(id, opts)?.catch?.(() => {}); } catch { /* an id this method lacks */ } }
UI.sound = play;

// ---- what the sim says → sounds
const MAP = { collapse: 'stone.crumble', fire: 'fire.whoosh', enemyDown: 'death.beast', guardDown: 'death.humanoid', power: 'thunder', node: 'loot.uncommon' };
let lastSay = 0;
hooks.tick.push(msg => {
  for (const s of msg.sounds || []) play(MAP[s]);
  for (const s of msg.said || []) {
    if (s.built) play('build.done');
    else if (s.warn) play('bell.toll');
    else if (s.defeated) play('night.ambush');
    else if (s.text && performance.now() - lastSay > 1500) { lastSay = performance.now(); play(s.kind === 'bad' ? 'ui.error' : 'ui.open'); }
  }
  if (msg.attack) { play('hvf.horn'); attackUntil = performance.now() + 30000; }
  const t = msg.clock?.tod ?? 0.3;
  mood = performance.now() < attackUntil ? 'attack' : (t > 0.55 && t < 0.95) ? 'night' : 'day';
  bed();
});
let attackUntil = 0, mood = 'day', bedNow = null;
function bed() {
  if (!sfx) return;
  const cam = UI.camera?.()?.cam;
  const close = cam && cam.ppc > 1.2;
  const want = !on('sound') ? null : mood === 'attack' ? 'ambience.storm' : mood === 'night' ? 'ambience.night' : close ? 'ambience.town' : 'ambience.wind';
  if (want !== bedNow) { bedNow = want; try { if (want) sfx.ambience(want); else sfx.stopLoops(); } catch { /* fine */ } }
  music?.set(on('music') ? mood : null);
}
document.addEventListener('click', e => { if (e.target.closest('button')) play('ui.click'); }, true);

// ---- music: three slow generated beds (day: warm major drone, night: soft minor, attack: low pulse)
function createMusic() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  const SETS = { day: [196, 246.9, 293.7, 392], night: [174.6, 207.7, 261.6, 311.1], attack: [110, 130.8, 164.8, 220] };
  const voices = [0, 1, 2, 3].map(k => {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = k === 0 ? 'triangle' : 'sine'; f.type = 'lowpass'; f.frequency.value = 900;
    g.gain.value = 0; o.connect(f); f.connect(g); g.connect(master); o.start();
    return { o, g };
  });
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.08; lg.gain.value = 0.02; lfo.connect(lg); lg.connect(master.gain); lfo.start();
  let cur = null;
  return {
    set(m) {
      if (m === cur) return; cur = m;
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t); master.gain.linearRampToValueAtTime(m ? (m === 'attack' ? 0.07 : 0.045) : 0, t + 3);
      if (!m) return;
      const notes = SETS[m];
      voices.forEach((v, k) => { v.o.frequency.linearRampToValueAtTime(notes[k] * (m === 'attack' ? 0.5 : 0.5), t + 4); v.g.gain.linearRampToValueAtTime(k === 0 ? 0.5 : 0.25, t + 4); });
      lfo.frequency.value = m === 'attack' ? 1.6 : 0.08; lg.gain.value = m === 'attack' ? 0.03 : 0.015;
    },
  };
}
