// Phaseglass sound engine: Tone.js (vendor/tone, MIT) voices that follow js/audio/score.js. Nothing plays before the
// first tap (browsers start audio only inside one); Tone.js itself (345 kB) is fetched then, not at page load.
// iPhone: the audio session is set to "playback" where Safari has the API, so the ring / silent switch does not mute
// the game; after a call or a tab switch the next tap resumes it.
import { mixFor, grabNote, solveRoll, VOLUME, PLUCK_SCALE, BUD_NOTES } from './score.js';

const TONE_URL = new URL('../../../../vendor/tone/Tone.js', import.meta.url).href;
let loading = null;
function loadTone() {
  if (globalThis.Tone) return Promise.resolve(globalThis.Tone);
  loading ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = TONE_URL; s.async = true;
    s.onload = () => (globalThis.Tone ? ok(globalThis.Tone) : fail(new Error('Tone.js did not load')));
    s.onerror = () => fail(new Error('Tone.js did not load'));
    document.head.append(s);
  });
  return loading;
}

export function createAudio({ volume = 'full' } = {}) {
  const A = { ready: false, failed: false, volume, starting: null };
  let Tone = null, master = null, drone = null, droneFilter = null, buds = [], hollows = [], pluck = null, bell = null, loop = null;
  let progress = 0, lastMix = 0;

  // iPhone only lets sound start inside a tap. Tone.js arrives a moment AFTER the first tap (it is fetched then), so the
  // tap itself makes and resumes a plain AudioContext, and Tone.js is handed that running context when it is ready.
  let raw = null;
  function wake() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older Safari */ }
    try { raw ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)({ latencyHint: 'interactive' }); if (raw.state !== 'running') raw.resume().catch(() => {}); } catch { /* no Web Audio */ }
  }
  async function build() {
    Tone = await loadTone();
    if (raw) Tone.setContext(raw);
    const out = new Tone.Limiter(-2).toDestination();
    master = new Tone.Gain(0).connect(out);
    const reverb = new Tone.Reverb({ decay: 7, wet: 0.5 }); reverb.connect(master);
    const delay = new Tone.FeedbackDelay(0.42, 0.38); delay.wet.value = 0.3; delay.connect(reverb);
    // the drone: two low sines and a quiet saw, opened by a filter as the level nears solved
    droneFilter = new Tone.Filter(220, 'lowpass'); droneFilter.connect(reverb);
    drone = new Tone.Gain(0.0).connect(droneFilter);
    for (const [note, type, g] of [['D2', 'sine', 0.5], ['A2', 'sine', 0.28], ['D3', 'sawtooth', 0.07]]) {
      const o = new Tone.Oscillator(note, type).start(), og = new Tone.Gain(g).connect(drone); o.connect(og);
    }
    // eight bud voices (a soft triangle + an octave shimmer) and four hollow voices (two saws a little apart: rough)
    for (let i = 0; i < 8; i++) {
      const g = new Tone.Gain(0).connect(reverb), sh = new Tone.Gain(0).connect(delay);
      const o = new Tone.Oscillator(BUD_NOTES[i], 'triangle').start(); o.connect(g);
      const o2 = new Tone.Oscillator(Tone.Frequency(BUD_NOTES[i]).transpose(12).toFrequency(), 'sine').start(); o2.connect(sh);
      buds.push({ o, o2, g, sh, note: BUD_NOTES[i] });
    }
    for (let i = 0; i < 4; i++) {
      const f = new Tone.Filter(380, 'lowpass').connect(reverb), g = new Tone.Gain(0).connect(f);
      const a = new Tone.Oscillator('D2', 'sawtooth').start(), b = new Tone.Oscillator('D2', 'sawtooth').start();
      b.detune.value = 62; a.connect(g); b.connect(g);
      hollows.push({ a, b, g, note: 'D2' });
    }
    pluck = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.004, decay: 0.35, sustain: 0, release: 1.4 }, volume: -14 }); pluck.connect(delay);
    bell = new Tone.PolySynth(Tone.FMSynth, { harmonicity: 3.01, modulationIndex: 6, envelope: { attack: 0.002, decay: 1.6, sustain: 0, release: 2.5 }, modulationEnvelope: { attack: 0.002, decay: 0.5, sustain: 0, release: 1 }, volume: -17 }); bell.connect(reverb);
    // now and then a single pluck from the scale, more often as the level nears solved
    loop = new Tone.Loop(time => {
      if (Math.random() > 0.16 + 0.5 * progress) return;
      const n = PLUCK_SCALE[Math.floor(Math.random() * PLUCK_SCALE.length)];
      pluck.triggerAttackRelease(n, 0.3, time, 0.12 + 0.2 * Math.random());
    }, 1.15).start(0);
    Tone.getTransport().start();
    master.gain.rampTo(VOLUME[A.volume] ?? 0.8, 1.2);
    drone.gain.rampTo(0.2, 3);
    A.ready = true;
  }

  /** Call from a tap / click / key handler. Safe to call every time: it starts once, and resumes after an interruption. */
  A.unlock = () => {
    if (A.failed || A.volume === 'off') return;
    wake();
    if (!A.starting) A.starting = build().catch(() => { A.failed = true; });
  };
  A.setVolume = v => { A.volume = VOLUME[v] == null ? 'full' : v; if (A.ready) master.gain.rampTo(VOLUME[A.volume], 0.25); };
  A.hush = on => { if (A.ready) master.gain.rampTo(on ? 0 : VOLUME[A.volume], 0.3); };

  /** Follow the state of play (about 20 times a second is plenty). */
  A.follow = (results, charges, rules, now = performance.now()) => {
    if (!A.ready || now - lastMix < 50) return;
    lastMix = now;
    const m = mixFor(results, charges, rules);
    progress = m.progress;
    buds.forEach((v, i) => {
      const b = m.buds[i];
      if (b && b.note !== v.note) { v.note = b.note; v.o.frequency.rampTo(Tone.Frequency(b.note).toFrequency(), 0.05); v.o2.frequency.rampTo(Tone.Frequency(b.note).transpose(12).toFrequency(), 0.05); }
      v.g.gain.rampTo(b ? b.gain * 0.11 : 0, 0.12); v.sh.gain.rampTo(b ? b.shimmer * 0.035 : 0, 0.5);
    });
    hollows.forEach((v, i) => {
      const h = m.hollows[i];
      if (h && h.note !== v.note) { v.note = h.note; const f = Tone.Frequency(h.note).toFrequency(); v.a.frequency.rampTo(f, 0.05); v.b.frequency.rampTo(f, 0.05); }
      v.g.gain.rampTo(h ? h.gain * 0.09 : 0, 0.15);
    });
    droneFilter.frequency.rampTo(200 + 1500 * m.open * m.open, 0.4);
  };
  /** Silence the level voices (title, level list). */
  A.rest = () => { if (!A.ready) return; progress = 0; for (const v of buds) { v.g.gain.rampTo(0, 0.4); v.sh.gain.rampTo(0, 0.4); } for (const v of hollows) v.g.gain.rampTo(0, 0.4); droneFilter.frequency.rampTo(260, 0.6); };

  const safe = f => { if (!A.ready) return; try { f(); } catch { /* a voice was busy */ } };
  A.grab = y => safe(() => pluck.triggerAttackRelease(grabNote(y), 0.25, undefined, 0.45));
  A.flip = () => safe(() => { const t = Tone.now(); pluck.triggerAttackRelease('A4', 0.15, t, 0.5); pluck.triggerAttackRelease('D4', 0.25, t + 0.09, 0.5); });
  A.fill = (i, still) => safe(() => bell.triggerAttackRelease(still ? 'D4' : BUD_NOTES[i % BUD_NOTES.length], 1.2, undefined, 0.5));
  A.solved = nBuds => safe(() => { const t = Tone.now() + 0.05; solveRoll(nBuds).forEach((n, k) => bell.triggerAttackRelease(n, 2.2, t + k * 0.16, 0.42)); });
  A.tap = () => safe(() => pluck.triggerAttackRelease('D5', 0.08, undefined, 0.22));
  A.hint = () => safe(() => { const t = Tone.now(); pluck.triggerAttackRelease('E5', 0.2, t, 0.35); pluck.triggerAttackRelease('B4', 0.3, t + 0.12, 0.3); });
  return A;
}
