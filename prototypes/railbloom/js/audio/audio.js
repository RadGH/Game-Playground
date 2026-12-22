// Railbloom's sound: one-shots through the shared Sound Lab (playground/sfx — real CC0 recordings), the ambience beds that
// follow the camera (mix.js), our own stand-ins for what the Sound Lab has no recording of yet (voices.js) and the
// age-by-age music (music.js). Nothing plays before the first tap (browsers block it); every later tap wakes the audio
// again (iPhones pause it on any interruption — lessons rule 30). Only the ambience beds loop.
//
//   const audio = createAudio(app)     after app.mirror exists; listens to the mirror's events itself
//   audio.sound(kind, at?)              'build' | 'zone' | 'clear' | 'buy' | 'bad' | 'station' | 'horn' | 'fire' | 'age' | …
//                                       (mix.js SOUNDS); at = { x, z } or [x, z] in tiles — quieter and panned off-centre
//   audio.update(dt)                    once a frame (cheap: the beds are re-mixed 10 times a second)
//   audio.setVolumes(settings)          { volume, musicVol, sfxVol, ambVol, muted } (or master / music / effects / ambience)
//   audio.unlock()                      start sound from inside a tap (it also hooks the page's first tap itself)
//   audio.state()                       numbers for tests and bug reports
//   settingsHtml(settings) + bindSettings(el, settings, save, audio)   the Settings window's Sound section

import { Sfx } from '../../../../sfx/js/sfx.js';
import { fmt } from '../../../../shared/format.js';
import { effectsZoom, posGain, panOf, sampleArea, peopleNear, trainNear, bedMix, listenRadius, levelsFrom, createThrottle, pickHorn, SOUNDS, DEFAULTS } from './mix.js';
import { Music, pickMood } from './music.js';
import { createVoices } from './voices.js';

const SFX_BASE = new URL('../../../../sfx/', import.meta.url).href;
/** Each bed layer's gain at level 1. The Sound Lab's loops are mastered quiet (−40 LUFS) and are routed past its
 *  ambience bus into these layers, so they get a lift here; the synthesized layers are made at about the right level. */
const BED_GAIN = { traffic: 0.55, people: 1.6, birds: 2.2, insects: 2.0, sea: 0.6, river: 0.55, wind: 1.9, rumble: 0.7 };
/** Bed layers played by a Sound Lab loop (the rest are synthesized in voices.js), and a low-pass that puts them at a distance. */
const LOOPS = { people: ['ambience.arena', 1500], birds: ['ambience.forest', 0], insects: ['ambience.night', 0], wind: ['ambience.wind', 0] };
const LOOP_HOLD = 6;   // seconds a silent loop keeps running before it is stopped (no stop/start churn at a threshold)

export function createAudio(app) {
  const st = {
    sfx: null, loading: null, want: false, ctx: null, music: null, voices: null, nodes: null,
    levels: levelsFrom(app.settings || {}), throttle: createThrottle(), moodMem: {}, hornMem: {}, ageSeen: null,
    beds: bedMix({}), area: null, people: 0, train: 0, trainKmh: 0, t: 0, moodT: 0, areaT: 0,
    loops: {}, loopWant: {}, loopIdle: {}, carT: 0, clackT: 0, heads: [], errors: 0,
  };

  // ---- the Sound Lab: fetch its catalog now (no AudioContext until a tap)
  function load() {
    st.loading ||= Sfx.create({ method: 'hybrid', volume: st.levels.master, base: SFX_BASE })
      .then(s => { st.sfx = s; if (st.want) start(); return s; })
      .catch(e => { console.info('[railbloom] sound unavailable', e?.message || e); return null; });
    return st.loading;
  }
  load();

  /** From inside a tap or key press: make the context (allowed now), resume it, build the mixer, start the music. */
  function unlock() { st.want = true; if (st.sfx) start(); else load(); }
  function start() {
    const s = st.sfx; if (!s) return;
    try { const ctx = s.context; if (st.ctx !== ctx) build(ctx); } catch (e) { console.info('[railbloom] sound could not start', e?.message || e); }
  }
  const onTap = () => { if (!st.ctx) unlock(); else st.sfx?.wake?.(); };
  for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, onTap, { capture: true, passive: true });
  // a hidden page makes no sound (and spends no battery on the music's clock); coming back, the Sound Lab resumes it
  document.addEventListener('visibilitychange', () => { if (document.hidden && st.ctx?.state === 'running') st.ctx.suspend().catch(() => {}); });

  /** The mixer: music, beds and our own effects all end in the Sound Lab's master (its volume and limiter). Built again
   *  if the Sound Lab had to make a new context (a phone back from a long time away). */
  function build(ctx) {
    const s = st.sfx;
    try { st.music?.stop(); } catch { /* old context */ }
    for (const id of Object.values(LOOPS).map(l => l[0])) { try { s.stopLoop(id, 0.1); } catch { /* none */ } }
    st.loops = {}; st.loopWant = {}; st.loopIdle = {};
    st.ctx = ctx;
    const g = (dest, v = 0) => { const n = ctx.createGain(); n.gain.value = v; n.connect(dest); return n; };
    const musicOut = g(s.master), bedOut = g(s.master), fxOut = g(s.bus.sfx, 1);
    const layers = {}; for (const k of Object.keys(BED_GAIN)) layers[k] = g(bedOut);
    st.nodes = { musicOut, bedOut, fxOut, layers };
    st.voices = createVoices(ctx, { fxOut });
    st.voices.beds(layers);
    st.music = new Music({ ctx, out: musicOut, seed: (Math.random() * 2 ** 31) >>> 0 });
    const m = pickMood({ screen: app.mode === 'play' ? 'play' : 'title', age: app.mirror?.age || 0, night: app.view?.night?.value || 0 }, st.moodMem);
    st.moodMem = m.memory; st.music.setMood(m.mood, m.night); st.music.start();
    st.ageSeen = app.mirror?.age ?? 0;
    apply();
  }

  function apply() {
    const s = st.sfx, L = st.levels; if (!s) return;
    s.setVolume(L.master);
    s.setBusVolume('sfx', L.effects); s.setBusVolume('ui', L.effects); s.setBusVolume('ambience', L.ambience * 0.6);
    if (!st.nodes || !st.ctx) return;
    const t = st.ctx.currentTime;
    st.nodes.musicOut.gain.setTargetAtTime(L.music * 0.9, t, 0.15);
    st.nodes.bedOut.gain.setTargetAtTime(L.ambience, t, 0.15);
  }
  function setVolumes(s) { st.levels = levelsFrom(s || {}); apply(); }

  // ---- one-shots
  const placeOf = at => Array.isArray(at) ? { x: at[0], z: at[1] } : at && Number.isFinite(at.x) && Number.isFinite(at.z) ? at : null;
  /** Play a game moment (mix.js SOUNDS). Quiet zoomed out; quieter and panned the further `at` is from the view's middle. */
  function sound(kind, at, extra = {}) {
    const R = SOUNDS[kind];
    if (!R || !st.ctx || !st.sfx || st.levels.master <= 0) return false;
    if (!st.throttle(kind, performance.now() / 1000)) return false;
    const rig = app.view?.rig, pos = placeOf(at);
    let gain = R.gain ?? 1, pan = 0;
    if (!R.global && rig) {
      gain *= effectsZoom(rig.dist);
      if (pos) { const dx = pos.x - rig.tx, dz = pos.z - rig.tz; gain *= posGain(dx, dz, rig.dist); pan = panOf(dx, dz, app.view.east?.() || [1, 0], rig.dist); }
    }
    if (gain < 0.02) return false;
    if (R.duck) st.music?.duck(R.duck[0], R.duck[1]);
    if (R.swell) st.music?.swell();
    const go = () => { try { playRecipe(R, gain, pan, extra); } catch (e) { if (st.errors++ < 3) console.warn('[railbloom] sound', kind, e); } };
    if (R.delay) setTimeout(go, R.delay * 1000); else go();
    if (R.then) sound(R.then, at, extra);
    return true;
  }
  function playRecipe(R, gain, pan, extra) {
    const s = st.sfx, id = R.ids.find(i => s.entry(i));
    if (!id) { st.voices?.[R.synth]?.({ gain, pan, age: app.mirror?.age || 0, ...extra }); return; }
    const pitch = R.pitch ? R.pitch[0] + Math.random() * (R.pitch[1] - R.pitch[0]) : undefined;
    if (!R.lp) { s.play(id, { gain, pan, pitch }).catch(() => {}); return; }
    // muffled / far away: route the take through a low-pass and our own panner (it starts 30 ms late so the re-route lands first)
    s.play(id, { gain, pitch, at: 0.03 }).then(h => {
      if (!h || !st.ctx) return;
      const c = st.ctx, f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = R.lp; f.Q.value = 0.6;
      let n = f; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; f.connect(p); n = p; }
      try { h.gain.disconnect(); h.gain.connect(f); n.connect(s.bus[s.busFor(id)] || s.master); } catch { /* the take already ended */ }
    }).catch(() => {});
  }

  // ---- the mirror's events → sounds at their place
  const stationAt = id => { try { const g = app.rails?.graph, s = g?.station?.(id), p = s && g.pointAt?.(s.edge, s.s); return p ? { x: p.x, z: p.z } : null; } catch { return null; } };
  function onEvent(e) {
    if (!e || !st.ctx) return;
    const M = app.mirror;
    if (e.kind === 'age') { if (e.age !== st.ageSeen) { st.ageSeen = e.age; sound('age'); } }
    else if (e.kind === 'milestone') sound(e.name === 'First link' ? 'link' : 'milestone');
    else if (e.kind === 'fire') sound('fire', { x: e.x, z: e.z });
    else if (e.kind === 'burnt') sound('burnt', { x: e.x, z: e.z });
    else if (e.kind === 'town') { const h = M?.towns?.[e.town]?.hall; sound('town', h ? { x: h[0], z: h[1] } : null); }
    else if (e.kind === 'station') sound('station', stationAt(e.station));
    else if (e.kind === 'line') { const L = (M?.lines || []).find(l => l.id === e.id); sound('line', L ? stationAt(L.stations[0]) : null, { kind: L?.kind }); }
  }
  app.mirror?.on?.('event', onEvent);

  // ---- every frame
  function trainHeads() {
    let poses = null;
    try { poses = app.rails?.poses?.(); } catch { poses = null; }
    st.heads.length = 0;
    if (poses) for (const p of poses) if (p.car === 0) st.heads.push(p);
    return st.heads;
  }
  function update(dt) {
    if (!st.ctx || !st.sfx) return;
    const live = st.sfx._ctx;
    if (live && live !== st.ctx && live.state !== 'closed') { build(live); return; }
    st.t += dt; if (st.t < 0.1) return;
    const step = st.t; st.t = 0;
    const v = app.view, M = app.mirror, rig = v?.rig, night = v?.night?.value || 0;
    if (rig && M?.world) {
      if ((st.areaT -= step) <= 0) {
        st.areaT = 0.3;
        const r = listenRadius(rig.dist);
        st.area = sampleArea(M.world, M.maps?.traffic, rig.tx, rig.tz, r);
        st.people = peopleNear(M.towns, rig.tx, rig.tz, r);
      }
      // the nearest train to the camera target (its rumble), and now and then a horn
      const heads = trainHeads();
      let best = Infinity, kmh = 0, hidden = false;
      for (const h of heads) { const d = Math.hypot(h.x - rig.tx, h.z - rig.tz); if (d < best) { best = d; kmh = h.v || 0; hidden = h.hidden; } }
      st.train = best < Infinity ? trainNear(best, rig.dist) * Math.min(1, kmh / 40) * (hidden ? 0.45 : 1) : 0;
      st.trainKmh = kmh;
      if (app.mode === 'play' && app.speed > 0) {
        const h = pickHorn(heads, rig, performance.now() / 1000, st.hornMem);
        if (h) sound('horn', { x: h.x, z: h.z }, { kind: h.kind });
      }
      st.beds = bedMix({ dist: rig.dist, night, area: st.area || {}, people: st.people, train: st.train });
    } else st.beds = bedMix({ dist: 520 });
    const t = st.ctx.currentTime, L = st.nodes.layers;
    for (const [k, gn] of Object.entries(L)) gn.gain.setTargetAtTime((st.beds[k] || 0) * BED_GAIN[k], t, 0.6);
    // the recorded beds: start one when it is wanted, stop it after it has been silent a while
    for (const [k, [id, lp]] of Object.entries(LOOPS)) {
      const want = st.beds[k] > 0.01 && st.levels.ambience > 0 && st.levels.master > 0;
      st.loopIdle[k] = want ? 0 : (st.loopIdle[k] || 0) + step;
      if (want && !st.loops[k] && !st.loopWant[k]) startLoop(k, id, lp);
      else if (!want && st.loops[k] && st.loopIdle[k] > LOOP_HOLD) { st.sfx.stopLoop(id, 1.5); st.loops[k] = null; st.loopWant[k] = false; }
    }
    if (st.ctx.state === 'running') {
      // cars passing on a busy street; the wheels of a near train over the rail joints
      if (st.beds.traffic > 0.05 && (st.carT -= step) <= 0) { st.carT = 0.5 + Math.random() * 2.4 / (0.3 + st.beds.traffic); st.voices.car(); }
      if (st.beds.rumble > 0.05 && (st.clackT -= step) <= 0) { st.clackT = Math.max(0.25, 18 / Math.max(20, st.trainKmh)); st.voices.clack(Math.min(1, st.beds.rumble * 1.5)); }
    }
    // the music: the age picks the style, night thins it
    if ((st.moodT -= step) <= 0 && st.music) {
      st.moodT = 0.5;
      const m = pickMood({ screen: app.mode === 'play' ? 'play' : 'title', age: M?.age || 0, night }, st.moodMem);
      st.moodMem = m.memory; st.music.setMood(m.mood, m.night);
    }
  }
  function startLoop(k, id, lp) {
    if (!st.sfx.entry(id)) return;
    st.loopWant[k] = true;
    const ctx = st.ctx;
    st.sfx.play(id, { loop: true, gain: 1 }).then(h => {
      if (!h || st.ctx !== ctx) { setTimeout(() => { st.loopWant[k] = false; }, 10000); return; }
      st.loops[k] = h;
      try {
        h.gain.disconnect();
        if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; h.gain.connect(f).connect(st.nodes.layers[k]); }
        else h.gain.connect(st.nodes.layers[k]);
      } catch { /* stays on the Sound Lab's ambience bus */ }
    }).catch(() => setTimeout(() => { st.loopWant[k] = false; }, 10000));
  }

  function state() {
    const r = n => Math.round(n * 1000) / 1000;
    return {
      ready: !!st.sfx, running: st.ctx?.state === 'running', ctx: st.ctx?.state || 'none', levels: { ...st.levels },
      beds: Object.fromEntries(Object.entries(st.beds).map(([k, x]) => [k, r(x)])), loops: Object.keys(st.loops).filter(k => st.loops[k]),
      area: st.area, people: r(st.people), train: r(st.train), music: st.music?.state() || null,
    };
  }

  return { sound, update, setVolumes, unlock, state, onEvent };
}

// ---------------------------------------------------------------- the Settings window's Sound section
const SLIDERS = [['volume', 'Volume'], ['musicVol', 'Music'], ['sfxVol', 'Effects'], ['ambVol', 'Ambience']];
const pctText = v => `${fmt(Math.round(v * 100), { decimals: 0 })}%`;
/** The Sound part of the Settings window: four sliders and Mute, in the game's own classes (rb-field, rb-slider, rb-seg). */
export function settingsHtml(settings = {}) {
  const val = k => { const x = settings[k]; return Number.isFinite(+x) && x !== null && x !== '' ? Math.max(0, Math.min(1, +x)) : DEFAULTS[k]; };
  const muted = !!settings.muted;
  return `<div class="rb-field"><label>Sound</label>
      ${SLIDERS.map(([k, name]) => `<div class="rb-slider"><span>${name}</span><input type="range" min="0" max="100" step="5" value="${Math.round(val(k) * 100)}" data-audio="${k}" aria-label="${name}"><b data-audio-val="${k}">${pctText(val(k))}</b></div>`).join('')}
    </div>
    <div class="rb-field"><label>Mute</label><div class="rb-seg">
      <button type="button" data-audio-mute="false" aria-pressed="${!muted}">Sound on</button><button type="button" data-audio-mute="true" aria-pressed="${muted}">Muted</button>
    </div></div>`;
}
/** Wire the section (delegated, so it survives the window re-rendering): changes go into `settings`, `save()` keeps
 *  them on this device (lessons rule 43), `audio.setVolumes` hears them at once. */
export function bindSettings(el, settings, save, audio) {
  if (!el || el._rbAudioBound) return;
  el._rbAudioBound = true;
  const commit = () => { try { save?.(); } catch { /* private mode */ } audio?.setVolumes?.(settings); };
  el.addEventListener('input', (e) => {
    const inp = e.target.closest?.('[data-audio]'); if (!inp) return;
    const k = inp.dataset.audio, v = Math.max(0, Math.min(1, (+inp.value || 0) / 100));
    settings[k] = v;
    const out = el.querySelector(`[data-audio-val="${k}"]`); if (out) out.textContent = pctText(v);
    audio?.setVolumes?.(settings);
  });
  el.addEventListener('change', (e) => { if (e.target.closest?.('[data-audio]')) commit(); });
  el.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-audio-mute]'); if (!b) return;
    settings.muted = b.dataset.audioMute === 'true';
    el.querySelectorAll('[data-audio-mute]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.audioMute === String(settings.muted))));
    audio?.unlock?.();
    commit();
  });
}
