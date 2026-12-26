// Tower City sound: the shared Sound Lab (sfx/, CC0 recordings with a synth fallback). One-shots from what the
// simulation reports, each from the thing that happened (lessons rule 88: no jingles; a piece setting is a heavy place,
// a break is crumbling stone, a lost piece a crash or a splash), and ONE loop: the wind bed, louder as the wind rises.
const GAP = { 'build.place': 0.12, 'stone.crumble': 0.2, 'fragment.crash.small': 0.25, 'fragment.crash.medium': 0.3, 'fragment.crash.large': 0.5, 'water.splash.big': 0.4, 'rope.creak': 1.6, 'ui.click': 0.04, 'build.done': 0.5, 'door.grind': 0.8, 'bell.toll': 2 };
export function createAudio(app) {
  let sfx = null, bed = '', wanted = false;
  const lastAt = new Map();
  const vol = () => ({ off: 0, soft: 0.45, full: 0.85 }[app.save.settings.sound] ?? 0.85);
  const A = {
    unlock() {
      if (wanted) { try { sfx?.context?.resume?.(); } catch { /* no sound on this browser */ } return; }
      wanted = true;
      if (!(window.AudioContext || window.webkitAudioContext)) return;   // (a browser without Web Audio plays silent; never stop a tap)
      import('../../../../sfx/js/sfx.js').then(m => m.Sfx.create({ method: 'hybrid', volume: vol() })).then(s => { sfx = s; sfx.setBusVolume?.('ambience', 0.5); A.setVolume(); }).catch(e => console.warn('[towercity] no sound', e));
    },
    play(id, opts = {}) {
      if (!sfx || !(vol() > 0)) return;
      const now = performance.now() / 1000; if (now - (lastAt.get(id) || 0) < (GAP[id] ?? 0.2)) return; lastAt.set(id, now);
      try { sfx.cue(id, opts); } catch { /* an unknown id is a data slip, not a crash */ }
    },
    setVolume() { if (!sfx) return; try { sfx.setVolume?.(vol()); if (!(vol() > 0)) { sfx.stopLoops(); bed = ''; } } catch { /* no sound */ } },
    /** The wind bed for the wind at the top (m/s); quiet in menus. */
    wind(v, playing) {
      if (!sfx || !(vol() > 0)) return;
      const want = playing ? (v > 14 ? 'ambience.storm' : 'ambience.wind') : 'ambience.wind';
      try {
        if (want !== bed) { bed = want; sfx.ambience(want); }
        sfx.setBusVolume?.('ambience', Math.min(0.85, (playing ? 0.18 + v / 30 : 0.12)));
      } catch { /* sound is never worth a broken frame */ }
    },
    events(evs) {
      for (const e of evs) {
        if (e.type === 'set') A.play('build.place', { gain: e.chunk ? 0.6 : 0.9 });
        else if (e.type === 'land') A.play(e.speed > 10 ? 'fragment.crash.small' : 'build.place', { gain: 0.5 });
        else if (e.type === 'break') A.play('stone.crumble', { gain: 0.8 });
        else if (e.type === 'detach') A.play('fragment.crash.medium');
        else if (e.type === 'lost') A.play(e.why === 'water' ? 'water.splash.big' : 'fragment.crash.large', { gain: 0.8 });
        else if (e.type === 'merge') A.play('build.done');
        else if (e.type === 'drop') A.play('rope.creak', { gain: 0.5 });
        else if (e.type === 'toppled') A.play('quake.rumble');
        else if (e.type === 'end') A.play('bell.toll', { gain: 0.6 });
      }
    },
    tick() { A.play('ui.click', { gain: 0.5 }); },
    hush(on) { if (!sfx) return; try { if (on) sfx.context?.suspend?.(); else sfx.context?.resume?.(); } catch { /* no sound */ } },
  };
  return A;
}
