// Phaseglass sound engine: Tone.js (vendor/tone, MIT) voices that follow js/audio/score.js. Nothing plays before the
// first tap (browsers start audio only inside one); Tone.js itself (345 kB) is fetched then, not at page load.
// iPhone: the audio session is set to "playback" where Safari has the API, so the ring / silent switch does not mute
// the game; after a call or a tab switch the next tap resumes it (shared/audio-wake.js), or builds the voices again when the phone killed the sound.
import { keepAudioAwake } from '../../../../shared/audio-wake.js';
import { mixFor, grabNote, solveRoll, answerNote, stirGain, droneBeat, tuneNote, hueNote, cycleNote, voicing, DEFAULT_VOICING, VOLUME } from './score.js';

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
  const A = { ready: false, failed: false, volume, starting: null, chapter: DEFAULT_VOICING };
  let Tone = null, master = null, drone = null, droneFilter = null, buds = [], hollows = [], pluck = null, bell = null, loop = null;
  let delay = null, droneOsc = [], stir = null, stirFilter = null, beatOsc = [], beatHz = 0;
  let progress = 0, lastMix = 0, V = voicing(A.chapter);
  const hz = (note, semis = 0) => Tone.Frequency(note).transpose(semis).toFrequency();

  // iPhone only lets sound start inside a tap. Tone.js arrives a moment AFTER the first tap (it is fetched then), so the
  // tap itself makes and resumes a plain AudioContext, and Tone.js is handed that running context when it is ready.
  let raw = null;
  function wake() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older Safari */ }
    try { raw ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)({ latencyHint: 'interactive' }); if (raw.state !== 'running') raw.resume().catch(() => {}); } catch { /* no Web Audio */ }
  }
  async function build() {
    Tone = await loadTone();
    if (raw) Tone.setContext(raw, true);                              // (true: closes the one before: Tone's own spare, or the dead one)
    const out = new Tone.Limiter(-2).toDestination();
    master = new Tone.Gain(0).connect(out);
    const reverb = new Tone.Reverb({ decay: 7, wet: 0.5 }); reverb.connect(master);
    delay = new Tone.FeedbackDelay(V.echo[0], V.echo[1]); delay.wet.value = 0.3; delay.connect(reverb);
    // the drone: two low sines and a quiet saw, opened by a filter as the level nears solved
    droneFilter = new Tone.Filter(220, 'lowpass'); droneFilter.connect(reverb);
    drone = new Tone.Gain(0.0).connect(droneFilter);
    for (const [k, type, g] of [[0, 'sine', 0.5], [1, 'sine', 0.28], [2, 'sawtooth', 0.07]]) {
      const o = new Tone.Oscillator(V.drone[k], type).start(), og = new Tone.Gain(g).connect(drone); o.connect(og); droneOsc.push(o);
    }
    // the beat (chapter 3): a second voice beside the lowest and the highest drone voice, silent while the water is in tune
    for (const [k, g] of [[0, 0.42], [2, 0.26]]) {
      const o = new Tone.Oscillator(V.drone[k], 'sine').start(), og = new Tone.Gain(0).connect(drone); o.connect(og); beatOsc.push({ o, g: og, k, full: g });
    }
    // eight bud voices (a soft triangle + an octave shimmer) and four hollow voices (two saws a little apart: rough)
    for (let i = 0; i < 8; i++) {
      const g = new Tone.Gain(0).connect(reverb), sh = new Tone.Gain(0).connect(delay);
      const o = new Tone.Oscillator(V.buds[i], V.wave).start(); o.connect(g);
      const o2 = new Tone.Oscillator(hz(V.buds[i], V.shimmer), 'sine').start(); o2.connect(sh);
      buds.push({ o, o2, g, sh, note: V.buds[i] });
    }
    for (let i = 0; i < 4; i++) {
      const f = new Tone.Filter(380, 'lowpass').connect(reverb), g = new Tone.Gain(0).connect(f);
      const a = new Tone.Oscillator(V.hollows[0], 'sawtooth').start(), b = new Tone.Oscillator(V.hollows[0], 'sawtooth').start();
      b.detune.value = 62; a.connect(g); b.connect(g);
      hollows.push({ a, b, g, note: V.hollows[0] });
    }
    // the stir: a breath of filtered noise while a light is being moved, louder the faster it goes
    stirFilter = new Tone.Filter({ frequency: V.stir, type: 'bandpass', Q: 1.4 }); stirFilter.connect(reverb);
    stir = new Tone.Gain(0).connect(stirFilter);
    new Tone.Noise('pink').start().connect(stir);
    pluck = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.004, decay: 0.35, sustain: 0, release: 1.4 }, volume: -14 }); pluck.connect(delay);
    bell = new Tone.PolySynth(Tone.FMSynth, { harmonicity: 3.01, modulationIndex: 6, envelope: { attack: 0.002, decay: 1.6, sustain: 0, release: 2.5 }, modulationEnvelope: { attack: 0.002, decay: 0.5, sustain: 0, release: 1 }, volume: -17 }); bell.connect(reverb);
    // now and then a single pluck from the scale, more often as the level nears solved
    loop = new Tone.Loop(time => {
      if (Math.random() > 0.16 + 0.5 * progress) return;
      const n = V.scale[Math.floor(Math.random() * V.scale.length)], vel = 0.12 + 0.2 * Math.random(), back = answerNote(n, A.chapter);
      pluck.triggerAttackRelease(n, 0.3, time, vel);
      if (back && back !== n) pluck.triggerAttackRelease(back, 0.3, time + V.echo[0] * 2, vel * 0.7);        // its mirror image answers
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
  /** The phone killed the sound while we were away: every voice again, on a new context. */
  function revive() {
    if (!A.ready) return;
    const old = raw; A.ready = false; raw = null; beatHz = 0; buds = []; hollows = []; droneOsc = []; beatOsc = [];
    try { loop?.stop(); Tone.getTransport().stop(); } catch { /* it died with the context */ }
    wake(); A.starting = build().catch(() => { A.failed = true; });
    try { old?.close()?.catch?.(() => {}); } catch { /* already gone */ }
  }
  keepAudioAwake({ context: () => raw, wanted: () => A.volume !== 'off' && !A.failed, revive });
  A.setVolume = v => { A.volume = VOLUME[v] == null ? 'full' : v; if (A.ready) master.gain.rampTo(VOLUME[A.volume], 0.25); };
  A.hush = on => { if (A.ready) master.gain.rampTo(on ? 0 : VOLUME[A.volume], 0.3); };

  /** Follow the state of play (about 20 times a second is plenty). */
  /** The chapter whose voicing plays (score.js VOICINGS): the chord, the drone, the voice and the echo all move over. */
  A.setChapter = id => {
    if (id === A.chapter) return;
    A.chapter = id; V = voicing(id);
    if (!A.ready) return;
    try {
      droneOsc.forEach((o, k) => o.frequency.rampTo(hz(V.drone[k]), 1.5));
      beatOsc.forEach(v => v.o.frequency.rampTo(hz(V.drone[v.k]) + droneBeat(beatHz).offset, 1.5));
      for (const v of buds) { v.o.type = V.wave; v.note = null; }
      for (const v of hollows) v.note = null;
      delay.delayTime.rampTo(V.echo[0], 0.8); delay.feedback.rampTo(V.echo[1], 0.8);
      stirFilter.frequency.rampTo(V.stir, 0.8);
    } catch { /* a voice was busy */ }
  };
  /** The water beats `rate` times a second (0 = in tune): the drone's second voice sits that far off, so the sound swells with the picture. */
  A.beat = rate => {
    if (!A.ready || rate === beatHz) return;
    beatHz = rate;
    safe(() => { const b = droneBeat(rate); beatOsc.forEach(v => { if (b.gain) v.o.frequency.rampTo(hz(V.drone[v.k]) + b.offset, 0.4); v.g.gain.rampTo(b.gain * v.full, 0.7); }); });
  };
  /** The water stirs while a light moves: `speed` in field units a second (0 = still). */
  A.stir = speed => { if (A.ready) stir.gain.rampTo(stirGain(speed) * 0.05, 0.12); };

  A.follow = (results, charges, rules, now = performance.now(), tones = null) => {
    if (!A.ready || now - lastMix < 50) return;
    lastMix = now;
    const m = mixFor(results, charges, rules, A.chapter, tones);
    progress = m.progress;
    buds.forEach((v, i) => {
      const b = m.buds[i];
      if (b && b.note !== v.note) { v.note = b.note; v.o.frequency.rampTo(hz(b.note), 0.05); v.o2.frequency.rampTo(hz(b.note, b.over ?? V.shimmer), 0.05); if (b.wave && v.o.type !== b.wave) v.o.type = b.wave; }
      if (b) v.o.detune.rampTo(b.cents, 0.12);                               // flat in dark water, in tune as the light arrives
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
  A.rest = () => { if (!A.ready) return; progress = 0; stir.gain.rampTo(0, 0.3); for (const v of buds) { v.g.gain.rampTo(0, 0.4); v.sh.gain.rampTo(0, 0.4); } for (const v of hollows) v.g.gain.rampTo(0, 0.4); droneFilter.frequency.rampTo(260, 0.6); };

  const safe = f => { if (!A.ready) return; try { f(); } catch { /* a voice was busy */ } };
  const up = (note, semis) => Tone.Frequency(note).transpose(semis).toNote();
  A.grab = y => safe(() => pluck.triggerAttackRelease(grabNote(y, A.chapter), 0.25, undefined, 0.45));
  A.flip = () => safe(() => { const t = Tone.now(); pluck.triggerAttackRelease(up(V.drone[1], 24), 0.15, t, 0.5); pluck.triggerAttackRelease(up(V.drone[0], 24), 0.25, t + 0.09, 0.5); });
  A.fill = (i, still) => safe(() => bell.triggerAttackRelease(still ? up(V.drone[0], 24) : V.buds[i % V.buds.length], 1.2, undefined, 0.5));
  A.solved = nBuds => safe(() => { const t = Tone.now() + 0.05, roll = solveRoll(nBuds, A.chapter); roll.forEach((n, k) => bell.triggerAttackRelease(n, 2.2, t + k * (V.roll === 'tide' ? 0.24 : roll.length > 8 ? 0.13 : 0.16), k < 8 ? 0.42 : 0.3)); });
  A.tune = p => safe(() => { const t = Tone.now(); pluck.triggerAttackRelease(tuneNote(p, A.chapter), 0.3, t, 0.5); bell.triggerAttackRelease(up(tuneNote(p, A.chapter), 12), 0.8, t + 0.05, 0.25); });
  A.hue = tone => safe(() => { const t = Tone.now(), n = hueNote(tone, A.chapter); pluck.triggerAttackRelease(n, 0.3, t, 0.5); bell.triggerAttackRelease(up(n, tone === 2 ? 7 : 12), 0.8, t + 0.06, 0.25); });
  /** Chapter 5: one step of the level's own cycle — a soft note, the first of each round a little clearer. */
  A.cycle = k => safe(() => { const n = cycleNote(k, A.chapter); if (n) pluck.triggerAttackRelease(n, 0.5, undefined, k % 8 === 0 ? 0.2 : 0.11); });
  /** One bud of the ending waking: the i-th note of the chapter's chord. */
  A.wake = i => safe(() => bell.triggerAttackRelease(V.buds[i % V.buds.length], 1.6, undefined, 0.36));
  A.tap = () => safe(() => pluck.triggerAttackRelease(up(V.drone[0], 36), 0.08, undefined, 0.22));
  A.hint = () => safe(() => { const t = Tone.now(); pluck.triggerAttackRelease(up(V.drone[0], 38), 0.2, t, 0.35); pluck.triggerAttackRelease(up(V.drone[1], 24), 0.3, t + 0.12, 0.3); });
  /** Walking into a chapter: its chord, low and slow, one note after another. */
  A.passage = () => safe(() => { const t = Tone.now() + 0.3; [V.drone[0], V.drone[1], ...V.buds.slice(0, 4)].sort((a, b) => Tone.Frequency(a).toFrequency() - Tone.Frequency(b).toFrequency()).forEach((n, k) => bell.triggerAttackRelease(up(n, k < 2 ? 12 : 0), 3, t + k * 0.42, 0.3)); });
  return A;
}
