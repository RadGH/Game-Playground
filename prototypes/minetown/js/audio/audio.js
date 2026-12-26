// Mine Town sound: the shared Sound Lab (sfx/, CC0 recordings with a synth fallback) for what happens in the world, and
// two tiny sounds made here (the pick's strike, a lump dropping into the bag) that the library has no recording for.
// Lessons rule 88: each sound is the thing that happened, no jingles. One loop only: the bed (cave air below, the
// town or the wind above).
const GAP = { 'stone.crumble': 0.16, 'fragment.crash.medium': 0.5, 'quake.rumble': 1.2, 'explosion.large': 0.4, 'steam.hiss': 0.6, 'build.place': 0.09, 'wood.chop': 0.12, 'build.done': 0.6, 'coin': 0.15, 'rope.creak': 1.1, 'ui.click': 0.04, 'ui.error': 0.5, 'equip': 0.3, 'lever.pull': 0.5, 'water.splash.small': 0.5, 'bell.toll': 2, 'fragment.crash.small': 0.3, 'crate.break': 0.3, 'lamp.relight': 0.2, 'lava.bubble': 2.5, 'water.pour': 1.5 };
export function createAudio(app) {
  let sfx = null, bed = '', wanted = false, ctx = null, out = null;
  const lastAt = new Map();
  const vol = () => ({ off: 0, soft: 0.45, full: 0.85 }[app.settings.sound] ?? 0.85);
  const tone = (make) => { if (!ctx || !(vol() > 0)) return; try { make(ctx, out, ctx.currentTime); } catch { /* sound is never worth a broken frame */ } };
  const A = {
    unlock() {
      if (wanted) { try { sfx?.context?.resume?.(); ctx?.resume?.(); } catch { /* no sound on this browser */ } return; }
      wanted = true; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try { ctx = new AC(); out = ctx.createGain(); out.gain.value = vol() * 0.5; out.connect(ctx.destination); } catch { ctx = null; }
      import('../../../../sfx/js/sfx.js').then(m => m.Sfx.create({ method: 'hybrid', volume: vol() })).then(s => { sfx = s; sfx.setBusVolume?.('ambience', 0.4); A.setVolume(); }).catch(e => console.warn('[minetown] no sound library', e));
    },
    play(id, opts = {}) {
      if (!sfx || !(vol() > 0)) return;
      const now = performance.now() / 1000; if (now - (lastAt.get(id) || 0) < (GAP[id] ?? 0.2)) return; lastAt.set(id, now);
      try { sfx.cue(id, opts); } catch { /* an unknown id is a data slip, not a crash */ }
    },
    setVolume() { try { if (out) out.gain.value = vol() * 0.5; if (!sfx) return; sfx.setVolume?.(vol()); if (!(vol() > 0)) { sfx.stopLoops?.(); bed = ''; } } catch { /* no sound */ } },
    /** The pick on rock: a short knock, brighter on ore and on harder rock. */
    strike(hard, ore) { tone((c, o, t) => { const n = c.createBufferSource(), len = 0.06, buf = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2); n.buffer = buf; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500 + hard * 260 + (ore ? 900 : 0); f.Q.value = 1.4; const g = c.createGain(); g.gain.value = 0.55; n.connect(f); f.connect(g); g.connect(o); n.start(t);
      if (ore || hard >= 3) { const os = c.createOscillator(), og = c.createGain(); os.type = 'triangle'; os.frequency.setValueAtTime(ore ? 2100 : 1500, t); os.frequency.exponentialRampToValueAtTime(ore ? 1500 : 900, t + 0.08); og.gain.setValueAtTime(0.12, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1); os.connect(og); og.connect(o); os.start(t); os.stop(t + 0.11); } }); },
    /** A lump into the bag. */
    pick() { tone((c, o, t) => { const os = c.createOscillator(), g = c.createGain(); os.type = 'sine'; os.frequency.setValueAtTime(320, t); os.frequency.exponentialRampToValueAtTime(190, t + 0.07); g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09); os.connect(g); g.connect(o); os.start(t); os.stop(t + 0.1); }); },
    /** The bed: cave air underground, the town (or the night) on the surface. Quiet in menus. */
    bed(depthRows, night, playing) {
      if (!sfx || !(vol() > 0)) return;
      const want = !playing ? 'ambience.wind' : depthRows > 2 ? 'ambience.cave' : night > 0.6 ? 'ambience.night' : 'ambience.town';
      try { if (want !== bed) { bed = want; sfx.ambience(want); } sfx.setBusVolume?.('ambience', playing ? 0.32 : 0.12); } catch { /* no sound */ }
    },
    events(evs, D) {
      for (const e of evs) switch (e.type) {
        case 'chip': A.strike(D.rocks[e.rock]?.hard || 1, !!e.ore); break;
        case 'dug': if (e.by !== 'miner') A.play('stone.crumble', { gain: 0.35 }); else A.play('stone.crumble', { gain: 0.5 }); break;
        case 'pick': A.pick(); break;
        case 'deliver': A.play('crate.break', { gain: 0.4 }); break;
        case 'coins': A.play('coin', { gain: 0.6 }); break;
        case 'creak': A.play('rope.creak', { gain: 0.7 }); break;
        case 'cavein': A.play('fragment.crash.medium', { gain: 0.8 }); A.play('quake.rumble', { gain: 0.4 }); break;
        case 'blast': A.play('explosion.large', { gain: e.gas ? 0.9 : 0.7 }); break;
        case 'steam': A.play('steam.hiss', { gain: 0.6 }); break;
        case 'placed': A.play('build.place', { gain: 0.6 }); break;
        case 'removed': A.play('wood.chop', { gain: 0.5 }); break;
        case 'wreck': A.play('crate.break', { gain: 0.6 }); break;
        case 'built': A.play(e.era || e.end ? 'bell.toll' : 'build.done', { gain: 0.7 }); break;
        case 'upgraded': A.play('equip', { gain: 0.6 }); break;
        case 'hoist': case 'called': A.play('rope.creak', { gain: 0.4 }); break;
        case 'cart': A.play('lever.pull', { gain: 0.3 }); break;
        case 'knock': A.play('fragment.crash.small', { gain: 0.7 }); break;
        case 'toohard': A.play('ui.error', { gain: 0.5 }); break;
        case 'shatter': A.play('crate.break', { gain: 0.3 }); break;
        case 'thud': A.play('fragment.crash.small', { gain: 0.25 }); break;
        default: break;
      }
    },
    tick() { A.play('ui.click', { gain: 0.5 }); },
    hush(on) { try { if (on) { sfx?.context?.suspend?.(); ctx?.suspend?.(); } else { sfx?.context?.resume?.(); ctx?.resume?.(); } } catch { /* no sound */ } },
  };
  return A;
}
