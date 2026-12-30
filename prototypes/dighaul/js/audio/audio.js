// Dig and Haul sound: the shared Sound Lab (sfx/, CC0 recordings with a synth fallback) for what happens in the world,
// two tiny sounds made here (the drill biting, a lump landing in the intake), and a quiet drone that changes with the
// layer: one low chord per layer, brighter near the surface, darker in the deep (lessons rule 88: the sound of the
// place, no jingles). The only loops are the ambience bed and the drone.
import { keepAudioAwake } from '../../../../shared/audio-wake.js';

const GAP = { 'stone.crumble': 0.12, 'fragment.crash.medium': 0.5, 'quake.rumble': 1.2, 'explosion.large': 0.4, 'steam.hiss': 0.6, 'build.place': 0.07, 'wood.chop': 0.12, 'build.done': 0.6, 'coin': 0.12, 'ui.click': 0.04, 'ui.error': 0.5, 'equip': 0.3, 'lever.pull': 0.4, 'bell.toll': 2, 'fragment.crash.small': 0.25, 'crate.break': 0.3 };
const MOOD = [[110, 165, 220], [98, 147, 196], [87.3, 130.8, 207.7], [73.4, 110, 155.6], [82.4, 123.5, 247]];   // root, fifth, colour per layer (Hz)
export function createAudio(app) {
  let sfx = null, bed = '', wanted = false, ctx = null, out = null, drone = null, mood = -1;
  const lastAt = new Map();
  const vol = () => ({ off: 0, soft: 0.45, full: 0.85 }[app.settings.sound] ?? 0.85);
  const tone = make => { if (!ctx || !(vol() > 0)) return; try { make(ctx, out, ctx.currentTime); } catch { /* sound is never worth a broken frame */ } };
  function startDrone() {
    if (!ctx || drone) return;
    try { const g = ctx.createGain(); g.gain.value = 0; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; f.connect(g); g.connect(out);
      const os = [0, 1, 2].map(i => { const o = ctx.createOscillator(); o.type = i === 2 ? 'sine' : 'triangle'; o.frequency.value = MOOD[0][i]; const og = ctx.createGain(); og.gain.value = i === 2 ? 0.12 : 0.3; o.connect(og); og.connect(f); o.start(); return o; });
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 140; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
      drone = { g, f, os }; } catch { drone = null; }
  }
  /** This file's own context (drone, drill, knock), with the drone on it. Again after the phone killed the old one. */
  function openContext() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { ctx?.close?.()?.catch?.(() => {}); } catch { /* already gone */ }
    ctx = null; drone = null; mood = -1;
    try { ctx = new AC(); out = ctx.createGain(); out.gain.value = vol() * 0.5; out.connect(ctx.destination); startDrone(); } catch { ctx = null; }
  }
  // iPhone: back from another app, the next finished tap starts it again (the Sound Lab looks after its own context)
  keepAudioAwake({ context: () => ctx, wanted: () => vol() > 0, revive: openContext });
  const A = {
    unlock() {
      if (wanted) { try { sfx?.context?.resume?.(); } catch { /* no sound on this browser */ } return; }
      wanted = true; if (!(window.AudioContext || window.webkitAudioContext)) return;
      openContext();
      import('../../../../sfx/js/sfx.js').then(m => m.Sfx.create({ method: 'hybrid', volume: vol() })).then(s => { sfx = s; sfx.setBusVolume?.('ambience', 0.3); A.setVolume(); }).catch(e => console.warn('[dighaul] no sound library', e));
    },
    play(id, opts = {}) {
      if (!sfx || !(vol() > 0)) return;
      const now = performance.now() / 1000; if (now - (lastAt.get(id) || 0) < (GAP[id] ?? 0.2)) return; lastAt.set(id, now);
      try { sfx.cue(id, opts); } catch { /* an unknown id is a data slip, not a crash */ }
    },
    setVolume() { try { if (out) out.gain.value = vol() * 0.5; if (!sfx) return; sfx.setVolume?.(vol()); if (!(vol() > 0)) { sfx.stopLoops?.(); bed = ''; } } catch { /* no sound */ } },
    /** The drill biting: a short gritty buzz, higher in harder rock, with a ring when it is in ore. */
    bite(hard, ore) { tone((c, o, t) => { const n = c.createBufferSource(), len = 0.09, buf = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) * (0.6 + 0.4 * Math.sin(i * 0.09 * (1 + hard * 0.2))); n.buffer = buf; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 320 + hard * 210; f.Q.value = 1.1; const g = c.createGain(); g.gain.value = 0.5; n.connect(f); f.connect(g); g.connect(o); n.start(t);
      if (ore) { const os = c.createOscillator(), og = c.createGain(); os.type = 'triangle'; os.frequency.setValueAtTime(1900, t); os.frequency.exponentialRampToValueAtTime(1300, t + 0.08); og.gain.setValueAtTime(0.08, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1); os.connect(og); og.connect(o); os.start(t); os.stop(t + 0.11); } }); },
    /** A lump into the intake: a short knock, higher for dearer lumps. */
    clunk(value) { tone((c, o, t) => { const os = c.createOscillator(), g = c.createGain(); os.type = 'sine'; const f0 = 240 + Math.min(700, value * 5); os.frequency.setValueAtTime(f0, t); os.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + 0.07); g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1); os.connect(g); g.connect(o); os.start(t); os.stop(t + 0.11); }); },
    /** The bed and the drone: wind on the surface, cave air below; the drone's chord is the layer's. */
    bed(layer, under, playing) {
      if (drone && ctx) { const on = playing && app.settings.music && vol() > 0; try { drone.g.gain.setTargetAtTime(on ? (under ? 0.22 : 0.1) : 0, ctx.currentTime, 1.2); if (layer !== mood) { mood = layer; MOOD[layer].forEach((hz, i) => drone.os[i].frequency.setTargetAtTime(hz, ctx.currentTime, 2.5)); drone.f.frequency.setTargetAtTime(560 - layer * 70, ctx.currentTime, 2); } } catch { /* no drone */ } }
      if (!sfx || !(vol() > 0)) return;
      const want = !playing || !under ? 'ambience.wind' : 'ambience.cave';
      try { if (want !== bed) { bed = want; sfx.ambience(want); } sfx.setBusVolume?.('ambience', playing ? 0.26 : 0.1); } catch { /* no sound */ }
    },
    events(evs, D) {
      for (const e of evs) switch (e.type) {
        case 'chip': A.bite(D.rocks[e.rock]?.hard || 1, !!e.ore); break;
        case 'dug': A.play('stone.crumble', { gain: e.by === 'drill' ? 0.45 : 0.3 }); break;
        case 'deliver': A.clunk(e.v); break;
        case 'gravelfall': A.play('fragment.crash.medium', { gain: 0.6 }); break;
        case 'blast': A.play('explosion.large', { gain: 0.8 }); A.play('quake.rumble', { gain: 0.4 }); break;
        case 'placed': A.play('build.place', { gain: 0.55 }); break;
        case 'removed': A.play('wood.chop', { gain: 0.45 }); break;
        case 'wreck': case 'burnt': A.play('crate.break', { gain: 0.6 }); break;
        case 'upgraded': case 'newhead': A.play('equip', { gain: 0.6 }); break;
        case 'head': if (!e.auto) A.play('lever.pull', { gain: 0.4 }); break;
        case 'hq': A.play(e.done ? 'bell.toll' : 'build.done', { gain: 0.7 }); break;
        case 'land': if (e.n >= 2) A.play('fragment.crash.small', { gain: Math.min(0.7, 0.2 + e.n * 0.08) }); break;
        case 'overheat': case 'recall': A.play('steam.hiss', { gain: 0.6 }); break;
        case 'needcutter': case 'nosignal': case 'tooheavy': A.play('ui.error', { gain: 0.4 }); break;
        case 'charge': A.play('lever.pull', { gain: 0.5 }); break;
        default: break;
      }
    },
    tick() { A.play('ui.click', { gain: 0.5 }); },
    hush(on) { try { if (on) sfx?.context?.suspend?.(); else sfx?.context?.resume?.(); } catch { /* no sound */ } },
  };
  return A;
}
