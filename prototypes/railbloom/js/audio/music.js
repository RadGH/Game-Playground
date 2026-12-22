// Railbloom's music: calm city-builder music written live with Web Audio — no recordings, no third-party tunes. The
// region's AGE picks the style, and a new age cross-fades into the next one (8 s) under a slow swell:
//   Today      warm piano chords and a finger-picked guitar, round bass, brushes             (major / mixolydian, 78 bpm)
//   Smart Age  clean electric piano and soft pads, a bright plucked line, a light beat       (lydian / major, 90 bpm)
//   Green Age  airy breathy pads, marimba, a wooden flute, a shaker — no kick                (major / dorian, 68 bpm)
//   Neon Age   Arcline-style synthwave: saw pads, a square arpeggio, bass, kick and snare    (minor / dorian, 96 bpm)
// Night thins every style out (fewer drums, darker filters, more echo). Every 8 bars a seeded planner picks which
// layers play, the arpeggio's shape and a short motif; the progression changes every few phrases and now and then the
// key moves, so it keeps changing without wandering. Big moments duck it. (Structure from prototypes/arcline/js/audio/music.js.)
//
//   const m = new Music({ ctx, out, seed });  m.start(); m.setMood('smart', night); m.duck(0.4, 3); m.swell(); m.state(); m.stop();
//   pickMood({ screen, age, night }, memory) → { mood, night, memory }      planPhrase(rng, mood, phraseNo, night)   (pure)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const AGE_MOODS = ['today', 'smart', 'green', 'neon'];
export const NIGHT_ON = 0.62, NIGHT_OFF = 0.35;

/** The music's style for an age (0 Today … 3 Neon Age). */
export function moodForAge(age) { return AGE_MOODS[clamp(Math.floor(+age || 0), 0, AGE_MOODS.length - 1)]; }
/** Mood + night for the game right now. Night starts late in the dusk and ends early in the dawn (no flicker);
 *  off the map (title) it is never night music. */
export function pickMood({ screen = 'play', age = 0, night = 0 } = {}, mem = {}) {
  const m = { nightOn: !!mem.nightOn };
  m.nightOn = m.nightOn ? night > NIGHT_OFF : night >= NIGHT_ON;
  return { mood: moodForAge(age), night: screen === 'play' && m.nightOn, memory: m };
}

/** A small seeded random (mulberry32): same seed, same music. */
export function rng(seed) { let a = seed >>> 0 || 1; const f = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.int = n => Math.floor(f() * n); f.pick = a => a[Math.floor(f() * a.length)]; return f; }

export const SCALES = { ionian: [0, 2, 4, 5, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10] };
/** Each age's style: tempo, scales, progressions (scale steps), which instrument plays each part, the odds of each part in
 *  a phrase, the mix, arpeggio notes per beat, filter brightness and the bass key's lowest note (MIDI). */
export const MOODS = {
  today: { name: 'Today', bpm: 78, scales: ['ionian', 'mixolydian'], barsPerChord: 1, swing: 0.08, keyBase: 43,
    progs: [[0, 4, 5, 3], [0, 5, 3, 4], [3, 0, 4, 5], [0, 3, 1, 4], [5, 3, 0, 4], [0, 2, 3, 4]],
    parts: { pad: null, comp: 'piano', arp: 'guitar', bass: 'round', drums: 'brush', lead: 'piano' },
    odds: { comp: 0.9, arp: 0.75, bass: 0.8, drums: 0.55, lead: 0.4, rest: 0.1 },
    mix: { pad: 0, comp: 0.075, arp: 0.12, bass: 0.15, lead: 0.07, kick: 0.15, snare: 0.05, hat: 0.03 }, arpRate: 2, cutoff: 2400 },
  smart: { name: 'Smart Age', bpm: 90, scales: ['lydian', 'ionian'], barsPerChord: 1, swing: 0, keyBase: 45,
    progs: [[0, 1, 4, 3], [0, 4, 5, 1], [3, 4, 0, 0], [0, 5, 1, 4], [0, 2, 5, 4]],
    parts: { pad: 'clean', comp: 'epiano', arp: 'pluck', bass: 'round', drums: 'light', lead: 'fmbell' },
    odds: { comp: 0.85, arp: 0.8, bass: 0.85, drums: 0.65, lead: 0.4, rest: 0.1 },
    mix: { pad: 0.06, comp: 0.08, arp: 0.08, bass: 0.15, lead: 0.05, kick: 0.22, snare: 0.07, hat: 0.03 }, arpRate: 4, cutoff: 2600 },
  green: { name: 'Green Age', bpm: 68, scales: ['ionian', 'dorian'], barsPerChord: 2, swing: 0.1, keyBase: 46,
    progs: [[0, 3, 0, 4], [0, 5, 3, 4], [5, 3, 0, 0], [0, 1, 3, 0]],
    parts: { pad: 'air', comp: null, arp: 'marimba', bass: 'sub', drums: 'shaker', lead: 'flute' },
    odds: { comp: 0, arp: 0.75, bass: 0.6, drums: 0.35, lead: 0.55, rest: 0.18 },
    mix: { pad: 0.11, comp: 0, arp: 0.1, bass: 0.13, lead: 0.06, kick: 0, snare: 0, hat: 0.03 }, arpRate: 2, cutoff: 1600 },
  neon: { name: 'Neon Age', bpm: 96, scales: ['aeolian', 'dorian'], barsPerChord: 1, swing: 0, keyBase: 45,
    progs: [[0, 5, 2, 6], [0, 3, 5, 4], [5, 3, 0, 6], [0, 6, 5, 6], [3, 4, 0, 0], [0, 2, 5, 4]],
    parts: { pad: 'saw', comp: null, arp: 'square', bass: 'saw', drums: 'synth', lead: 'fmbell' },
    odds: { comp: 0, arp: 0.8, bass: 0.85, drums: 0.7, lead: 0.45, rest: 0.1 },
    mix: { pad: 0.15, comp: 0, arp: 0.075, bass: 0.18, lead: 0.055, kick: 0.3, snare: 0.11, hat: 0.035 }, arpRate: 2, cutoff: 1500 },
};
/** What night does to a style: fewer drums, fewer arpeggios, darker, more echo. */
export const NIGHT = { drums: 0.4, arp: 0.8, rest: 1.6, cutoff: 0.72, kick: 0.5, verb: 1.5 };

/** What the next 8 bars do. Pure: same rng state, same plan. Something always holds the harmony (a pad, or the comping
 *  instrument in a style without one); a "rest" phrase is that alone, to breathe. */
export function planPhrase(r, mood, phraseNo = 0, night = false) {
  const M = MOODS[mood] || MOODS.today, o = M.odds, P = M.parts;
  const rest = phraseNo > 1 && r() < o.rest * (night ? NIGHT.rest : 1);
  const intro = phraseNo === 0;
  const layers = {
    pad: !!P.pad,
    comp: !!P.comp && (rest || !P.pad || r() < o.comp),
    arp: !rest && r() < o.arp * (night ? NIGHT.arp : 1),
    bass: !rest && !intro && r() < o.bass,
    drums: !rest && !intro && !!P.drums && r() < o.drums * (night ? NIGHT.drums : 1),
    lead: !rest && r() < o.lead,
  };
  const arp = { shape: r.pick(['up', 'updown', 'pattern', 'down']), octaves: 1 + r.int(2), pattern: Array.from({ length: 8 }, () => r.int(4)), gate: Array.from({ length: 16 }, () => r() < 0.7) };
  const motif = Array.from({ length: 8 }, () => (r() < 0.45 ? null : r.int(5)));
  return { layers, arp, motif, rest };
}
/** The notes of chord `deg` in a scale (MIDI, root `key`): a triad, sometimes with the 7th. */
export function chordNotes(key, scale, deg, seventh = false) {
  const s = SCALES[scale] || SCALES.ionian, at = i => key + s[(deg + i) % 7] + 12 * Math.floor((deg + i) / 7);
  return seventh ? [at(0), at(2), at(4), at(6)] : [at(0), at(2), at(4)];
}
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

// ------------------------------------------------------------------ the player
export class Music {
  constructor({ ctx, out, seed = 1 }) {
    this.ctx = ctx; this.out = out; this.seed = seed >>> 0; this.r = rng(this.seed);
    this.mood = null; this.night = false; this.players = []; this.timer = null; this.notes = 0; this.playing = false; this._plucks = new Map();
    const c = ctx;
    this.duckG = c.createGain(); this.duckG.connect(out);
    this.glue = c.createDynamicsCompressor(); this.glue.threshold.value = -18; this.glue.ratio.value = 3; this.glue.attack.value = 0.02; this.glue.release.value = 0.3;
    this.glue.connect(this.duckG);
    this.bus = c.createGain(); this.bus.connect(this.glue);
    this.verb = c.createConvolver(); this.verb.buffer = this._impulse(3.2); const vg = c.createGain(); vg.gain.value = 0.55; this.verb.connect(vg).connect(this.bus);
    this.echo = c.createDelay(2); const fb = c.createGain(); fb.gain.value = 0.34; const elp = c.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 2600;
    this.echo.connect(elp).connect(fb).connect(this.echo); const eg = c.createGain(); eg.gain.value = 0.45; elp.connect(eg).connect(this.bus); eg.connect(this.verb);
    this.noise = this._noiseBuf();
  }
  start() { if (this.playing) return; this.playing = true; this.timer = setInterval(() => this._tick(), 50); if (!this.mood) this.setMood('today'); }
  stop() { this.playing = false; clearInterval(this.timer); this.timer = null; for (const p of this.players) p.fade(0, 0.5); this.players = []; this.mood = null; }
  /** Cross-fade to an age's style (8 s), or just tell the playing one it is night / day (it thins out from the next phrase). */
  setMood(mood, night = this.night) {
    if (!MOODS[mood]) return;
    this.night = !!night;
    if (mood === this.mood) { for (const p of this.players) if (p.mood === mood) p.night = this.night; return; }
    const t = this.ctx.currentTime, first = !this.mood;
    for (const p of this.players) { p.fade(0, 6); p.dieAt = t + 8; }
    const p = new MoodPlayer(this, mood, (this.seed + this.r.int(1e9)) >>> 0, this.night);
    p.fade(1, first ? 4 : 8);
    this.players.push(p); this.mood = mood;
  }
  /** Push the music down to `depth` (0..1) for about `sec` seconds — under a siren, a cheer, an age's swell. */
  duck(depth = 0.4, sec = 2) {
    const g = this.duckG.gain, t = this.ctx.currentTime;
    if (this._duckUntil > t && depth >= this._duckDepth) return;
    this._duckUntil = t + sec; this._duckDepth = depth;
    g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.08); g.setTargetAtTime(1, t + sec * 0.6, sec * 0.25);
  }
  /** A new age: a slow string-like swell on the home chord (no fanfare, no brass), a soft low roll under it, the rest of
   *  the music ducked while it blooms. About 8 seconds. */
  swell() {
    const c = this.ctx, t = c.currentTime + 0.05, p = this.players[this.players.length - 1];
    const key = (p?.key ?? 45) + 12, scale = p?.scale ?? 'ionian', notes = [...chordNotes(key, scale, 0), key + 12, key + 19];
    const out = c.createGain(); out.connect(this.out);
    const vs = c.createGain(); vs.gain.value = 0.6; out.connect(vs).connect(this.verb);
    out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(0.05, t + 1.5); out.gain.linearRampToValueAtTime(0.2, t + 3.8);
    out.gain.setValueAtTime(0.2, t + 4.6); out.gain.linearRampToValueAtTime(0.0001, t + 8.5);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.9; f.connect(out);
    f.frequency.setValueAtTime(220, t); f.frequency.exponentialRampToValueAtTime(2600, t + 4); f.frequency.exponentialRampToValueAtTime(900, t + 8.5);
    for (const n of notes) for (const det of [-11, 0, 10]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det + (Math.random() - 0.5) * 4;
      const v = c.createOscillator(); v.frequency.value = 4.6 + Math.random(); const vg2 = c.createGain(); vg2.gain.value = 3; v.connect(vg2).connect(o.detune);
      const og = c.createGain(); og.gain.value = 1 / (notes.length * 3); o.connect(og).connect(f); o.start(t); v.start(t); o.stop(t + 9); v.stop(t + 9);
    }
    const sub = c.createOscillator(); sub.type = 'sine'; sub.frequency.value = hz(key - 24); const sg = c.createGain(); sg.gain.value = 0.35; sub.connect(sg).connect(f); sub.start(t); sub.stop(t + 9);
    const roll = c.createBufferSource(); roll.buffer = this.noise; roll.loop = true; const rl = c.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 160; const rg = c.createGain();
    rg.gain.setValueAtTime(0.0001, t); rg.gain.linearRampToValueAtTime(0.5, t + 3.6); rg.gain.linearRampToValueAtTime(0.0001, t + 5.5);
    roll.connect(rl).connect(rg).connect(out); roll.start(t); roll.stop(t + 6);
    this.duck(0.35, 7);
  }
  state() {
    const p = this.players[this.players.length - 1];
    return { playing: this.playing, mood: this.mood, night: this.night, players: this.players.length, notes: this.notes, bpm: p?.M.bpm ?? 0, key: p?.key ?? null, scale: p?.scale ?? null, bar: p?.bar ?? 0, phrase: p?.phraseNo ?? 0, layers: p?.plan?.layers ?? null, duck: +this.duckG.gain.value.toFixed(3) };
  }

  _tick() {
    if (!this.playing) return;
    const t = this.ctx.currentTime;
    this.players = this.players.filter(p => { if (p.dieAt && t > p.dieAt) { p.out.disconnect(); return false; } return true; });
    for (const p of this.players) p.schedule(t + 0.25);
  }
  _impulse(sec) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) { const k = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 2.6) * (k < 0.01 ? k * 100 : 1); } }
    return b;
  }
  _noiseBuf() { const c = this.ctx, b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  /** A plucked string (Karplus-Strong), made once per note and brightness and kept. */
  pluckBuf(n, bright) {
    const k = n + (bright ? 'b' : 'w'); let b = this._plucks.get(k); if (b) return b;
    const c = this.ctx, sr = c.sampleRate, len = Math.floor(sr * 1.6), P = Math.max(2, Math.round(sr / hz(n)));
    b = c.createBuffer(1, len, sr); const d = b.getChannelData(0), decay = bright ? 0.997 : 0.994;
    for (let i = 0; i < P; i++) d[i] = Math.random() * 2 - 1;
    if (!bright) for (let i = 1; i < P; i++) d[i] = (d[i] + d[i - 1]) * 0.5;
    for (let i = P; i < len; i++) d[i] = (d[i - P] + d[i - P - 1 < 0 ? 0 : i - P - 1]) * 0.5 * decay;
    for (let i = len - 2000; i < len; i++) d[i] *= (len - i) / 2000;
    this._plucks.set(k, b); return b;
  }
}

/** One style playing: its own clock, key, progression and phrase plan, through its own fade gain. */
class MoodPlayer {
  constructor(music, mood, seed, night) {
    this.m = music; this.ctx = music.ctx; this.mood = mood; this.M = MOODS[mood]; this.r = rng(seed); this.night = !!night;
    this.out = this.ctx.createGain(); this.out.gain.value = 0.0001; this.out.connect(music.bus);
    this.sendVerb = this.ctx.createGain(); this.sendVerb.gain.value = mood === 'green' ? 0.6 : 0.38; this.sendVerb.connect(music.verb);
    this.sendEcho = this.ctx.createGain(); this.sendEcho.gain.value = mood === 'neon' ? 0.32 : 0.2; this.sendEcho.connect(music.echo);
    this.key = this.M.keyBase + this.r.int(7);
    this.scale = this.r.pick(this.M.scales); this.prog = this.r.pick(this.M.progs);
    this.step = 0; this.bar = 0; this.phraseNo = 0; this.next = this.ctx.currentTime + 0.1;
    this.beat = 60 / this.M.bpm; this.sixteenth = this.beat / 4;
    music.echo.delayTime.setValueAtTime(this.beat * 0.75, this.ctx.currentTime);   // dotted 8th
    this.plan = planPhrase(this.r, mood, 0, this.night);
  }
  fade(v, sec) { const g = this.out.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t); g.linearRampToValueAtTime(Math.max(0.0001, v), t + sec); }
  cut() { return this.M.cutoff * (this.night ? NIGHT.cutoff : 1); }

  schedule(until) {
    const now = this.ctx.currentTime;
    if (this.next < now - 0.1) { const skip = Math.ceil((now - this.next) / this.sixteenth); this.step += skip; this.next += skip * this.sixteenth; }   // back from a hidden tab: skip, never catch up
    while (this.next < until) { this._step(this.step, this.next); this.step++; this.next += this.sixteenth; }
  }

  _step(step, t) {
    const s16 = step % 16;
    if (s16 === 0 || !this.chord) this._bar(step / 16 | 0, t);   // a clock that skipped can land mid-bar: always have a chord
    const M = this.M, P = M.parts, L = this.plan.layers, mix = M.mix, chord = this.chord, mood = this.mood;
    const swing = (s16 % 2 === 1) ? M.swing * this.sixteenth : 0, ts = t + swing;
    // comping (the chords played in rhythm)
    if (L.comp && P.comp) {
      if (P.comp === 'piano') {
        if (s16 === 0) this._chordHit(t, chord, mix.comp, this.beat * 1.8);
        else if (s16 === 6 && !this.plan.rest) this._chordHit(ts, chord.slice(1), mix.comp * 0.65, this.beat * 0.9);
        else if (s16 === 10 && !this.plan.rest && this.r() < 0.7) this._chordHit(t, chord, mix.comp * 0.6, this.beat * 1.4);
      } else if (P.comp === 'epiano') {
        if (s16 === 0) this._chordHit(t, chord, mix.comp, this.beat * 2.2);
        else if (s16 === 7 && !this.plan.rest) this._chordHit(ts, chord, mix.comp * 0.6, this.beat * 0.8);
        else if (s16 === 12 && !this.plan.rest && this.r() < 0.4) this._chordHit(t, chord.slice(1), mix.comp * 0.5, this.beat);
      }
    }
    // drums
    if (L.drums) this._drums(s16, t, ts);
    // bass
    if (L.bass) {
      const root = chord[0] - 12 - (chord[0] - 12 - this.key >= 7 ? 12 : 0);
      if (P.bass === 'sub') { if (s16 === 0 && this.bar % M.barsPerChord === 0) this._bass(t, root, this.beat * 4 * M.barsPerChord * 0.95, mix.bass); }
      else if (P.bass === 'round') {
        if (s16 === 0) this._bass(t, root, this.beat * 1.6, mix.bass);
        else if (s16 === 8) this._bass(t, this.r() < 0.4 ? root + 7 : root, this.beat * 1.2, mix.bass * 0.85);
        else if (s16 === 14 && this.r() < 0.35) this._bass(ts, root + (this.r() < 0.5 ? 5 : -1), this.beat * 0.4, mix.bass * 0.6);
        else if (mood === 'smart' && s16 === 6 && this.r() < 0.5) this._bass(ts, root, this.beat * 0.4, mix.bass * 0.6);
      } else if (this.night) { if (s16 === 0) this._bass(t, root, this.beat * 3.5, mix.bass); }
      else if (s16 % 4 === 0 || s16 === 6 || s16 === 14) this._bass(t, s16 === 8 && this.r() < 0.4 ? root + 7 : root, this.sixteenth * (s16 % 4 === 0 ? 3 : 1.6), mix.bass * (s16 % 4 === 0 ? 1 : 0.7));
    }
    // arpeggio / picked line
    const rate = M.arpRate;
    if (L.arp && s16 % (4 / rate) === 0) {
      const tones = []; for (let o = 0; o < this.plan.arp.octaves + 1; o++) for (const n of chord) tones.push(n + 12 * o + (P.arp === 'guitar' ? 0 : 12));
      const i = (s16 / (4 / rate)) | 0, a = this.plan.arp, N = tones.length;
      const idx = a.shape === 'up' ? i % N : a.shape === 'down' ? N - 1 - (i % N) : a.shape === 'updown' ? (() => { const k = i % (2 * N - 2 || 1); return k < N ? k : 2 * N - 2 - k; })() : a.pattern[i % 8] % N;
      const gateOk = P.arp === 'pluck' || P.arp === 'marimba' ? a.gate[s16] : true;
      if (gateOk) this._arp(ts, tones[idx], mix.arp * (i % 4 === 0 ? 1 : 0.75));
    }
    // the motif: a short tune on chord tones, two bars long, repeated through the phrase
    const leadEvery = P.lead === 'flute' ? 4 : 2;
    if (L.lead && s16 % leadEvery === 0) {
      const slot = ((this.bar % 2) * 8 + s16 / 2) | 0, v = this.plan.motif[slot % 8];
      if (v != null && (slot < 8 || this.r() < 0.8)) { const tone = chord[v % chord.length] + 12 + (v >= 3 ? 12 : 0); this._lead(ts, tone, mix.lead); }
    }
    this.m.notes++;
  }

  _bar(bar, t) {
    this.bar = bar;
    if (bar > 0 && bar % 8 === 0) {
      this.phraseNo++;
      if (this.phraseNo % 4 === 0) this.prog = this.r.pick(this.M.progs);
      if (this.phraseNo % 6 === 0 && this.r() < 0.6) { this.key = this.M.keyBase + ((this.key - this.M.keyBase + this.r.pick([5, 7, -2, 3])) % 7 + 7) % 7; this.scale = this.r.pick(this.M.scales); }
      this.plan = planPhrase(this.r, this.mood, this.phraseNo, this.night);
      this.sendVerb.gain.setTargetAtTime((this.mood === 'green' ? 0.6 : 0.38) * (this.night ? NIGHT.verb : 1), t, 2);
    }
    const ci = Math.floor(bar / this.M.barsPerChord) % this.prog.length, deg = this.prog[ci];
    this.chord = chordNotes(this.key + 12, this.scale, deg, this.r() < 0.35);
    if (this.plan.layers.pad && bar % this.M.barsPerChord === 0) this._pad(t, this.chord, this.beat * 4 * this.M.barsPerChord, this.M.mix.pad * (this.plan.rest ? 1.25 : 1));
  }

  // ---------------------------------------------------------------- parts
  _drums(s16, t, ts) {
    const kind = this.M.parts.drums, mix = this.M.mix, nk = this.night ? NIGHT.kick : 1;
    if (kind === 'brush') {
      if (s16 === 0 || (s16 === 8 && this.r() < 0.8)) this._kick(t, mix.kick * nk, 90);
      if (s16 === 4 || s16 === 12) this._brush(t, mix.snare);
      if (s16 % 2 === 0) this._shaker(ts, mix.hat * (s16 % 4 === 2 ? 1.1 : 0.6));
    } else if (kind === 'light') {
      if (s16 === 0 || s16 === 8 || (s16 === 10 && this.r() < 0.25)) this._kick(t, mix.kick * nk, 110);
      if (s16 === 4 || s16 === 12) this._rim(t, mix.snare);
      if (s16 % 2 === 0) this._hat(ts, mix.hat * (s16 % 4 === 2 ? 1.1 : 0.6), false);
    } else if (kind === 'shaker') {
      if (s16 % 4 === 2) this._shaker(ts, mix.hat);
      else if (s16 === 0 && this.bar % 2 === 0) this._shaker(t, mix.hat * 0.5);
    } else {   // synth: Arcline's beat
      if (mix.kick && !this.night && (s16 === 0 || s16 === 8 || (s16 === 10 && this.r() < 0.3))) this._kick(t, mix.kick, 140);
      if (s16 === 4 || s16 === 12) this._snare(t, mix.snare * (this.night ? 0.6 : 1));
      if (s16 % 2 === 0) this._hat(ts, mix.hat * (s16 % 4 === 2 ? 1.2 : 0.7), s16 === 14 && this.r() < 0.3);
    }
  }
  _chordHit(t, notes, level, dur) {
    const kind = this.M.parts.comp;
    for (const n of notes) kind === 'epiano' ? this._epiano(t, n, level / notes.length * 2, dur) : this._piano(t + this.r() * 0.012, n, level / notes.length * 2, dur);
  }
  _arp(t, n, level) {
    const kind = this.M.parts.arp;
    if (kind === 'guitar') this._pluck(t, n, level, false);
    else if (kind === 'pluck') this._pluck(t, n, level, true);
    else if (kind === 'marimba') this._marimba(t, n, level);
    else this._square(t, n, level);
  }
  _lead(t, n, level) {
    const kind = this.M.parts.lead;
    if (kind === 'piano') this._piano(t, n, level, this.beat);
    else if (kind === 'flute') this._flute(t, n, level, this.beat * 1.7);
    else this._bell(t, n, level);
  }

  // ---------------------------------------------------------------- instruments
  _env(g, t, a, peak, d, sustain, rel, end) {
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
    if (d) g.gain.setTargetAtTime(peak * sustain, t + a, d);
    g.gain.setTargetAtTime(0.0001, end, rel);
  }
  _voice(verb = 0, echo = 0) {
    const g = this.ctx.createGain(); g.connect(this.out);
    if (verb) { const s = this.ctx.createGain(); s.gain.value = verb; g.connect(s).connect(this.sendVerb); }
    if (echo) { const s = this.ctx.createGain(); s.gain.value = echo; g.connect(s).connect(this.sendEcho); }
    return g;
  }
  /** A warm piano: a few slightly stretched partials, the high ones dying first, felt-soft through a low-pass. */
  _piano(t, n, level, dur) {
    const c = this.ctx, f = c.createBiquadFilter(), g = this._voice(0.5); f.type = 'lowpass'; f.frequency.value = Math.min(5000, this.cut() * 1.5); f.connect(g);
    const decay = clamp(1.6 - (n - 60) * 0.03, 0.5, 2.2), end = t + dur;
    for (const [ratio, amp, dk] of [[1, 1, 1], [2, 0.42, 0.6], [3, 0.2, 0.4], [4, 0.1, 0.3], [5, 0.05, 0.2]]) {
      const o = c.createOscillator(), og = c.createGain(); o.frequency.value = hz(n) * ratio * (1 + 0.0004 * ratio * ratio);
      og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(amp * level, t + 0.005); og.gain.setTargetAtTime(0.0001, t + 0.005, decay * dk); og.gain.setTargetAtTime(0.0001, end, 0.1);
      o.connect(og).connect(f); o.start(t); o.stop(end + 0.8);
    }
    g.gain.value = 1;
  }
  /** A clean electric piano (two-operator FM): a soft bell-like bark that settles into a round tone. */
  _epiano(t, n, level, dur) {
    const c = this.ctx, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = this._voice(0.45, 0.25);
    car.frequency.value = hz(n); mod.frequency.value = hz(n);
    mg.gain.setValueAtTime(hz(n) * 1.4, t); mg.gain.exponentialRampToValueAtTime(hz(n) * 0.15, t + 0.7);
    const tine = c.createOscillator(), tg = c.createGain(); tine.frequency.value = hz(n) * 14; tg.gain.setValueAtTime(hz(n) * 0.6, t); tg.gain.exponentialRampToValueAtTime(1, t + 0.06);
    mod.connect(mg).connect(car.frequency); tine.connect(tg).connect(car.frequency); car.connect(g);
    this._env(g, t, 0.004, level, 0.9, 0.35, 0.12, t + dur);
    for (const o of [car, mod, tine]) { o.start(t); o.stop(t + dur + 0.8); }
  }
  _pluck(t, n, level, bright) {
    const c = this.ctx, s = c.createBufferSource(), g = this._voice(0.35, bright ? 0.6 : 0.15), f = c.createBiquadFilter();
    s.buffer = this.m.pluckBuf(n, bright); f.type = 'lowpass'; f.frequency.value = bright ? this.cut() * 2.4 : this.cut() * 1.2;
    g.gain.value = level * 1.6; s.connect(f).connect(g); s.start(t); s.stop(t + 1.7);
  }
  _marimba(t, n, level) {
    const c = this.ctx, g = this._voice(0.6, 0.2), end = t + 0.7;
    for (const [ratio, amp, d] of [[1, 1, 0.32], [4, 0.28, 0.05], [9.9, 0.06, 0.02]]) {
      const o = c.createOscillator(), og = c.createGain(); o.frequency.value = hz(n) * ratio;
      og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(amp * level, t + 0.003); og.gain.setTargetAtTime(0.0001, t + 0.003, d);
      o.connect(og).connect(g); o.start(t); o.stop(end);
    }
  }
  /** A wooden flute: a pure tone with a breath of noise, easing into a gentle vibrato. */
  _flute(t, n, level, dur) {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = this._voice(0.9, 0.3), g2 = c.createGain();
    o.frequency.value = hz(n); o2.frequency.value = hz(n) * 2; g2.gain.value = 0.12; o2.connect(g2).connect(g);
    const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 5.2; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(hz(n) * 0.007, t + 0.4);
    v.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    const b = c.createBufferSource(), bf = c.createBiquadFilter(), bg = c.createGain(); b.buffer = this.m.noise; b.loop = true; bf.type = 'bandpass'; bf.frequency.value = hz(n); bf.Q.value = 6; bg.gain.value = 0.6;
    b.connect(bf).connect(bg).connect(g);
    o.connect(g); this._env(g, t, 0.09, level, 0, 1, 0.18, t + dur);
    for (const x of [o, o2, v, b]) { x.start(t); x.stop(t + dur + 1); }
  }
  _bell(t, n, level) {
    const c = this.ctx, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = this._voice(0.8, 0.6);
    car.type = 'sine'; mod.type = 'sine'; car.frequency.value = hz(n); mod.frequency.value = hz(n) * 3.5;
    mg.gain.setValueAtTime(hz(n) * 2.2, t); mg.gain.exponentialRampToValueAtTime(hz(n) * 0.05, t + 0.9);
    mod.connect(mg).connect(car.frequency); car.connect(g); this._env(g, t, 0.005, level, 0.25, 0.4, 0.35, t + 0.3);
    car.start(t); mod.start(t); car.stop(t + 2.4); mod.stop(t + 2.4);
  }
  _square(t, n, level) {
    const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = this._voice(0.3, 1);
    o.type = this.night ? 'triangle' : 'square'; o.frequency.value = hz(n);
    f.type = 'lowpass'; f.frequency.setValueAtTime(this.cut() * 2.2, t); f.frequency.exponentialRampToValueAtTime(this.cut() * 0.6, t + 0.16);
    o.connect(f).connect(g); this._env(g, t, 0.004, level, 0.05, 0.3, 0.06, t + 0.12);
    o.start(t); o.stop(t + 0.6);
  }
  _pad(t, notes, dur, level) {
    const kind = this.M.parts.pad, c = this.ctx, f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8;
    const cut = this.cut();
    f.frequency.setValueAtTime(cut * 0.5, t); f.frequency.linearRampToValueAtTime(cut, t + dur * 0.5); f.frequency.linearRampToValueAtTime(cut * 0.6, t + dur);
    const g = this._voice(kind === 'air' ? 1.2 : 0.9); f.connect(g);
    const end = t + dur, stopAt = end + 3;
    this._env(g, t, Math.min(kind === 'air' ? 2 : 1.2, dur * 0.35), level, 0, 1, 0.7, end);
    const types = kind === 'saw' ? ['sawtooth', 'sawtooth'] : kind === 'clean' ? ['sine', 'triangle'] : ['triangle', 'sine'];
    for (const n of notes) types.forEach((type, k) => {
      const o = c.createOscillator(); o.type = type; o.frequency.value = hz(n); o.detune.value = (k ? 7 : -8) + (this.r() - 0.5) * 4;
      const og = c.createGain(); og.gain.value = 1 / (notes.length * 2.4); o.connect(og).connect(f); o.start(t); o.stop(stopAt);
    });
    if (kind === 'air') for (const n of notes) {   // breath: noise tuned to each chord note
      const b = c.createBufferSource(), bf = c.createBiquadFilter(), bg = c.createGain(); b.buffer = this.m.noise; b.loop = true;
      bf.type = 'bandpass'; bf.frequency.value = hz(n + 12); bf.Q.value = 22; bg.gain.value = 0.5 / notes.length;
      b.connect(bf).connect(bg).connect(g); b.start(t, Math.random() * 0.5); b.stop(stopAt);
    }
    const sub = c.createOscillator(); sub.type = 'sine'; sub.frequency.value = hz(notes[0] - 12); const sg = c.createGain(); sg.gain.value = 0.22; sub.connect(sg).connect(f); sub.start(t); sub.stop(stopAt);
  }
  _bass(t, n, dur, level) {
    const kind = this.M.parts.bass, c = this.ctx, g = this._voice();
    if (kind === 'saw') {
      const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g2 = c.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = hz(n); o2.frequency.value = hz(n - 12); g2.gain.value = 0.35; o2.connect(g2).connect(f);
      f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(900, t); f.frequency.setTargetAtTime(220, t, dur * 0.35);
      o.connect(f).connect(g); this._env(g, t, 0.008, level, 0.15, 0.7, 0.05, t + dur);
      o.start(t); o2.start(t); o.stop(t + dur + 0.4); o2.stop(t + dur + 0.4);
      return;
    }
    // round (Today, Smart) / sub (Green): a sine with a soft triangle an octave up, warm and short-ish
    const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g2 = c.createGain();
    o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = hz(n); o2.frequency.value = hz(n + 12); g2.gain.value = kind === 'sub' ? 0.08 : 0.22;
    f.type = 'lowpass'; f.frequency.value = kind === 'sub' ? 300 : 650; o2.connect(g2).connect(f); o.connect(f).connect(g);
    this._env(g, t, kind === 'sub' ? 0.15 : 0.01, level, kind === 'sub' ? 0 : 0.4, 0.6, 0.08, t + dur);
    o.start(t); o2.start(t); o.stop(t + dur + 0.6); o2.stop(t + dur + 0.6);
  }
  _kick(t, level, f0 = 140) {
    if (!level) return;
    const c = this.ctx, o = c.createOscillator(), g = this._voice();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(g); o.start(t); o.stop(t + 0.4);
  }
  _noiseHit(t, level, type, f, q, len, verb = 0.2, offset = true) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = this._voice(verb);
    s.buffer = this.m.noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + Math.min(0.02, len * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(fl).connect(g); s.start(t, offset ? Math.random() * 0.5 : 0); s.stop(t + len + 0.02);
  }
  _snare(t, level) {
    this._noiseHit(t, level, 'bandpass', 1900, 0.7, 0.2, 1.2);
    const c = this.ctx, o = c.createOscillator(), og = this._voice(); o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    og.gain.setValueAtTime(level * 0.5, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(og); o.start(t); o.stop(t + 0.12);
  }
  _brush(t, level) { this._noiseHit(t, level, 'bandpass', 3200, 0.5, 0.22, 0.6); }
  _rim(t, level) {
    this._noiseHit(t, level * 0.6, 'bandpass', 2200, 3, 0.05, 0.4);
    const c = this.ctx, o = c.createOscillator(), g = this._voice(0.3); o.type = 'triangle'; o.frequency.value = 1700;
    g.gain.setValueAtTime(level * 0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04); o.connect(g); o.start(t); o.stop(t + 0.05);
  }
  _shaker(t, level) { this._noiseHit(t, level, 'highpass', 6500, 0.7, 0.07, 0.2); }
  _hat(t, level, open) { this._noiseHit(t, level, 'highpass', 7200, 0.7, open ? 0.22 : 0.045, 0.15); }
}
