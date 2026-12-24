// Chimneylight — sound, all of it played by code (Web Audio): a three-voice chip player for the carols in tunes.js
// (a pulse-wave lead, a triangle bass, soft broken chords, sleigh bells on the beat) and the game's own effects.
// Music and sound each have a volume; nothing plays until the first tap (browsers require it).
import { arrange, hz } from './tunes.js';

const VOL = [0, 0.3, 0.6, 1];

export function createAudio({ music = 2, sound = 3, mute = false } = {}) {
  const A = { ready: false, tune: null, wanted: null };
  let ctx = null, master = null, musicBus = null, sfxBus = null, pulse = null, noise = null, timer = 0, song = null, nextBeat = 0, startAt = 0, levels = { music, sound, mute };

  function build() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; master.connect(comp); comp.connect(ctx.destination);
    musicBus = ctx.createGain(); sfxBus = ctx.createGain(); musicBus.connect(master); sfxBus.connect(master);
    const n = 24, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25);       // a 25 % pulse wave
    pulse = ctx.createPeriodicWave(re, im);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    apply(); return true;
  }
  function apply() {
    if (!ctx) return;
    const t = ctx.currentTime;
    musicBus.gain.setTargetAtTime(levels.mute ? 0 : VOL[levels.music] * 0.5, t, 0.05);
    sfxBus.gain.setTargetAtTime(levels.mute ? 0 : VOL[levels.sound] * 0.8, t, 0.05);
  }
  A.setLevels = l => { levels = { ...levels, ...l }; apply(); };
  A.unlock = () => {
    if (!ctx && !build()) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (!A.ready) { A.ready = true; if (A.wanted) { const w = A.wanted; A.wanted = null; A.play(w); } }
  };
  A.hush = hidden => { if (!ctx) return; if (hidden) ctx.suspend(); else if (A.ready) ctx.resume(); };

  // ---- one note
  function tone(bus, { type = 'square', freq, at, len, vol = 0.2, attack = 0.005, decay = null, slide = 0, wave = null }) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    if (wave) o.setPeriodicWave(wave); else o.type = type;
    o.frequency.setValueAtTime(freq, at); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), at + len);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + attack);
    if (decay) g.gain.exponentialRampToValueAtTime(0.0001, at + decay); else { g.gain.setValueAtTime(vol, at + Math.max(attack, len - 0.03)); g.gain.linearRampToValueAtTime(0.0001, at + len); }
    o.connect(g); g.connect(bus); o.start(at); o.stop(at + (decay || len) + 0.05);
  }
  function hiss(bus, { at, len, vol = 0.2, freq = 6000, q = 1, type = 'highpass' }) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    s.connect(f); f.connect(g); g.connect(bus); s.start(at, Math.random() * 0.5); s.stop(at + len + 0.02);
  }
  const bell = (bus, freq, at, vol = 0.2, ring = 1.2) => { tone(bus, { type: 'sine', freq, at, len: ring, vol, decay: ring }); tone(bus, { type: 'sine', freq: freq * 2.76, at, len: ring * 0.5, vol: vol * 0.35, decay: ring * 0.5 }); tone(bus, { type: 'sine', freq: freq * 5.4, at, len: ring * 0.2, vol: vol * 0.18, decay: ring * 0.25 }); };

  // ---- the tune player: schedules a little ahead of the clock, loops for ever
  function schedule() {
    if (!song || !ctx) return;
    const spb = 60 / song.bpm, ahead = ctx.currentTime + 0.25;
    while (startAt + nextBeat * spb < ahead) {
      const loop = Math.floor(nextBeat / song.beats), inLoop = nextBeat - loop * song.beats, base = startAt + loop * song.beats * spb;
      const each = (list, fn) => { for (const n of list) if (n.midi != null && n.at >= inLoop - 1e-6 && n.at < inLoop + 0.5 - 1e-6) fn(n, base + n.at * spb, n.len * spb); };
      if (song.voice === 'bell') {
        each(song.lead, (n, at) => bell(musicBus, hz(n.midi), at, 0.2, 1.6));
        each(song.bass, (n, at, len) => tone(musicBus, { type: 'triangle', freq: hz(n.midi), at, len, vol: 0.16 }));
        each(song.arp, (n, at) => bell(musicBus, hz(n.midi), at, 0.05, 0.9));
      } else {
        each(song.lead, (n, at, len) => tone(musicBus, { wave: pulse, freq: hz(n.midi), at, len: Math.max(0.05, len * 0.92), vol: 0.13 }));
        each(song.bass, (n, at, len) => tone(musicBus, { type: 'triangle', freq: hz(n.midi), at, len: len * 0.9, vol: 0.22 }));
        each(song.arp, (n, at, len) => tone(musicBus, { type: 'square', freq: hz(n.midi), at, len: len * 0.6, vol: 0.028 }));
        const b = inLoop - song.pickup;
        if (b >= 0) hiss(musicBus, { at: base + inLoop * spb, len: 0.05, vol: Math.abs(b % 1) < 1e-6 ? 0.05 : 0.02, freq: 7500 });       // sleigh bells
      }
      nextBeat += 0.5;
    }
  }
  A.play = id => {
    if (A.tune === id && song) return;
    if (!A.ready) { A.wanted = id; return; }
    A.stop(); song = arrange(id); A.tune = id; if (!song) return;
    startAt = ctx.currentTime + 0.12; nextBeat = 0; schedule(); timer = setInterval(schedule, 60);
  };
  A.stop = () => { clearInterval(timer); timer = 0; song = null; A.tune = null; A.wanted = null; if (ctx) { const t = ctx.currentTime; musicBus.gain.cancelScheduledValues(t); musicBus.gain.setValueAtTime(0, t); musicBus.gain.setTargetAtTime(levels.mute ? 0 : VOL[levels.music] * 0.5, t + 0.3, 0.05); } };

  // ---- effects
  const FX = {
    tap: t => tone(sfxBus, { wave: pulse, freq: 660, at: t, len: 0.05, vol: 0.12 }),
    drop: t => tone(sfxBus, { type: 'triangle', freq: 900, at: t, len: 0.16, vol: 0.2, slide: 0.35 }),
    deliver: (t, { combo = 1 } = {}) => { const up = Math.min(combo - 1, 7), f = hz(72 + [0, 2, 4, 5, 7, 9, 11, 12][up]); bell(sfxBus, f, t, 0.22, 0.6); bell(sfxBus, f * 1.5, t + 0.07, 0.16, 0.7); },
    perfect: (t, o) => { FX.deliver(t, o); [0, 4, 7, 12, 16].forEach((s, k) => tone(sfxBus, { wave: pulse, freq: hz(84 + s), at: t + 0.1 + k * 0.045, len: 0.08, vol: 0.07 })); },
    mixup: t => { tone(sfxBus, { type: 'square', freq: 330, at: t, len: 0.09, vol: 0.1 }); tone(sfxBus, { type: 'square', freq: 262, at: t + 0.09, len: 0.14, vol: 0.1 }); },
    extra: t => tone(sfxBus, { type: 'triangle', freq: 500, at: t, len: 0.08, vol: 0.1 }),
    miss: t => { hiss(sfxBus, { at: t, len: 0.16, vol: 0.2, freq: 900, type: 'lowpass' }); tone(sfxBus, { type: 'triangle', freq: 160, at: t, len: 0.12, vol: 0.2, slide: 0.5 }); },
    bump: t => { hiss(sfxBus, { at: t, len: 0.3, vol: 0.4, freq: 1400, type: 'lowpass' }); tone(sfxBus, { type: 'square', freq: 140, at: t, len: 0.25, vol: 0.2, slide: 0.4 }); [0, 1, 2].forEach(k => bell(sfxBus, 1900 - k * 260, t + 0.05 + k * 0.07, 0.07, 0.3)); },
    knock: t => { hiss(sfxBus, { at: t, len: 0.25, vol: 0.22, freq: 500, type: 'lowpass' }); tone(sfxBus, { type: 'sine', freq: 200, at: t, len: 0.2, vol: 0.2, slide: 2.2 }); },
    gust: t => hiss(sfxBus, { at: t, len: 1.1, vol: 0.1, freq: 700, q: 2, type: 'bandpass' }),
    bell: t => { bell(sfxBus, 2093, t, 0.14, 0.35); bell(sfxBus, 2637, t + 0.05, 0.1, 0.4); },
    star: (t, { n = 0 } = {}) => { bell(sfxBus, hz(79 + n * 4), t, 0.24, 0.9); tone(sfxBus, { wave: pulse, freq: hz(91 + n * 4), at: t + 0.04, len: 0.1, vol: 0.06 }); },
    fanfare: t => [0, 4, 7, 12].forEach((s, k) => bell(sfxBus, hz(72 + s), t + k * 0.11, 0.2, 0.8)),
    again: t => { tone(sfxBus, { type: 'triangle', freq: 392, at: t, len: 0.2, vol: 0.18 }); tone(sfxBus, { type: 'triangle', freq: 330, at: t + 0.2, len: 0.35, vol: 0.18 }); },
    toll: t => { bell(sfxBus, 131, t, 0.55, 3.4); bell(sfxBus, 196, t, 0.2, 2.6); tone(sfxBus, { type: 'sine', freq: 65, at: t, len: 2, vol: 0.3, decay: 2 }); },
    firework: t => { tone(sfxBus, { type: 'sine', freq: 500, at: t, len: 0.3, vol: 0.05, slide: 3 }); hiss(sfxBus, { at: t + 0.3, len: 0.5, vol: 0.28, freq: 1800, type: 'lowpass' }); hiss(sfxBus, { at: t + 0.34, len: 0.9, vol: 0.07, freq: 5000 }); },
  };
  A.count = {};
  A.sfx = (name, opts) => { A.count[name] = (A.count[name] || 0) + 1; if (!ctx || !A.ready || !FX[name]) return; FX[name](ctx.currentTime + 0.005, opts); };
  return A;
}
