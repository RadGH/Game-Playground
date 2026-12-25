// Girderfall — every sound is made here with Web Audio: blasts with a sub drop and a crackling tail, glass that
// rings and tinkles, steel that groans as it bends and clangs when hit, concrete and brick that crumble, wood that
// cracks, ropes that creak and snap, the winch motor, the site horn, and a low rumble that follows how much is moving.
// Far sounds arrive late and duller. Nothing is loaded from a file.
const LEVEL = { off: 0, soft: 0.4, full: 1 };

export function createAudio({ volume = 'full' } = {}) {
  let ctx = null, master = null, comp = null, noise = null, brown = null, rumble = null, rumbleGain = null, wind = null, motor = null, level = LEVEL[volume] ?? 1, hidden = false;
  const last = {};                                                   // a sound of one kind at most every few ms
  const gate = (kind, ms) => { const t = performance.now(); if (t - (last[kind] || 0) < ms) return false; last[kind] = t; return true; };
  const audio = { played: {}, get running() { return !!ctx && ctx.state === 'running'; } };
  const count = k => { audio.played[k] = (audio.played[k] || 0) + 1; };

  function start() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22;
    master = ctx.createGain(); master.gain.value = level * 0.9; master.connect(comp); comp.connect(ctx.destination);
    const n = ctx.sampleRate * 2; noise = ctx.createBuffer(1, n, ctx.sampleRate); brown = ctx.createBuffer(1, n, ctx.sampleRate);
    const a = noise.getChannelData(0), b = brown.getChannelData(0); let l = 0;
    for (let i = 0; i < n; i++) { a[i] = Math.random() * 2 - 1; l = (l + a[i] * 0.04) / 1.04; b[i] = l * 6; }
    // the rumble of a collapse and a faint wind: two beds that play all the time, their loudness follows the game
    const bed = (buf, freq, type) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = ctx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(master); s.start(); return g; };
    rumbleGain = bed(brown, 90, 'lowpass'); wind = bed(noise, 520, 'bandpass'); wind.gain.value = 0.012;
  }
  audio.unlock = () => { start(); if (ctx && ctx.state !== 'running' && !hidden) ctx.resume().catch(() => {}); };
  audio.setVolume = v => { level = LEVEL[v] ?? 1; if (master) master.gain.setTargetAtTime(level * 0.9, ctx.currentTime, 0.05); if (level > 0) audio.unlock(); };
  audio.hush = h => { hidden = h; if (!ctx) return; if (h) ctx.suspend().catch(() => {}); else if (level > 0) ctx.resume().catch(() => {}); };

  // ---- building blocks
  const far = dist => ({ delay: Math.min(1.2, dist / 340), gain: 1 / (1 + (dist / 45) ** 1.5), cut: 16000 / (1 + dist / 60) });
  function out(dist = 0) { const f = far(dist), g = ctx.createGain(); g.gain.value = f.gain; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f.cut; g.connect(lp); lp.connect(master); return { node: g, t: ctx.currentTime + f.delay + 0.005 }; }
  function burst(dest, t, { dur = 0.3, freq = 1000, q = 0.8, type = 'lowpass', gain = 0.5, attack = 0.003, buf = noise, rate = 1, sweep = 0 }) {
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(30, sweep), t + dur); f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  function tone(dest, t, { f0 = 440, f1 = 0, dur = 0.3, gain = 0.3, type = 'sine', attack = 0.003 }) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  const ok = () => ctx && level > 0 && ctx.state === 'running';

  // ---- the sounds
  audio.boom = (power = 1, dist = 20) => {
    if (!ok()) return; count('boom');
    const o = out(dist), t = o.t, p = Math.min(2, power);
    tone(o.node, t, { f0: 95 + 30 * p, f1: 26, dur: 0.7 + p * 0.5, gain: 0.9, attack: 0.002 });
    burst(o.node, t, { dur: 0.16, freq: 5200, gain: 0.9, type: 'highpass', q: 0.3 });                       // the crack
    burst(o.node, t, { dur: 0.9 + p * 0.7, freq: 900 + p * 500, sweep: 90, gain: 0.8, q: 0.5 });             // the body
    burst(o.node, t + 0.12, { dur: 1.6 + p, freq: 240, sweep: 60, gain: 0.45, buf: brown, q: 0.4 });         // the roll
    for (let i = 0; i < 9 + p * 6; i++) burst(o.node, t + 0.25 + Math.random() * (1.2 + p), { dur: 0.04 + Math.random() * 0.07, freq: 1800 + Math.random() * 5000, type: 'bandpass', q: 2, gain: 0.07 + Math.random() * 0.1 });   // debris pattering down
  };
  audio.glass = (dist = 20, big = 1) => {
    if (!ok() || !gate('glass', 55)) return; count('glass');
    const o = out(dist), t = o.t;
    burst(o.node, t, { dur: 0.09, freq: 4200, type: 'highpass', gain: 0.5 * big, q: 0.4 });
    for (let i = 0; i < 6; i++) tone(o.node, t + Math.random() * 0.05, { f0: 2400 + Math.random() * 5200, dur: 0.12 + Math.random() * 0.3, gain: 0.05 + Math.random() * 0.06 });
    burst(o.node, t + 0.03, { dur: 0.5, freq: 7000, type: 'bandpass', q: 1.5, gain: 0.16 * big });
    for (let i = 0; i < 7; i++) tone(o.node, t + 0.35 + Math.random() * 0.9, { f0: 3000 + Math.random() * 6000, dur: 0.05 + Math.random() * 0.08, gain: 0.02 + Math.random() * 0.035 });   // shards landing
  };
  audio.groan = (power = 0.5, dist = 20) => {
    if (!ok() || !gate('groan', 260)) return; count('groan');
    const o = out(dist), t = o.t, dur = 0.9 + Math.random() * 1.3, f = 55 + Math.random() * 70;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9; bp.frequency.setValueAtTime(260 + Math.random() * 300, t); bp.frequency.exponentialRampToValueAtTime(500 + Math.random() * 900, t + dur * 0.7); bp.frequency.exponentialRampToValueAtTime(240, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * (0.5 + power), t + 0.12); g.gain.setValueAtTime(0.5 * (0.5 + power), t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    bp.connect(g); g.connect(o.node);
    for (const det of [1, 1.013, 1.5]) { const os = ctx.createOscillator(); os.type = 'sawtooth'; os.frequency.setValueAtTime(f * det, t); os.frequency.linearRampToValueAtTime(f * det * (0.8 + Math.random() * 0.5), t + dur); const lfo = ctx.createOscillator(); lfo.frequency.value = 5 + Math.random() * 9; const lg = ctx.createGain(); lg.gain.value = f * 0.06; lfo.connect(lg); lg.connect(os.frequency); os.connect(bp); os.start(t); lfo.start(t); os.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05); }
  };
  audio.clang = (power = 0.5, dist = 20) => {
    if (!ok() || !gate('clang', 70)) return; count('clang');
    const o = out(dist), t = o.t, f = 130 + Math.random() * 190;
    for (const [m, g, d] of [[1, 0.3, 0.9], [2.76, 0.2, 0.6], [5.4, 0.12, 0.4], [8.93, 0.07, 0.25]]) tone(o.node, t, { f0: f * m, dur: d * (0.6 + power), gain: g * (0.3 + power) });
    burst(o.node, t, { dur: 0.05, freq: 3000, type: 'highpass', gain: 0.3 * (0.3 + power) });
  };
  audio.crumble = (power = 0.5, m = 'concrete', dist = 20) => {
    if (!ok() || !gate('crumble', 80)) return; count('crumble');
    const o = out(dist), t = o.t, brick = m === 'brick', n = 5 + Math.round(power * 10);
    burst(o.node, t, { dur: 0.25 + power * 0.5, freq: brick ? 700 : 320, sweep: 110, gain: 0.5 * (0.4 + power), buf: brown, q: 0.6 });
    for (let i = 0; i < n; i++) burst(o.node, t + Math.random() * (0.3 + power * 0.9), { dur: 0.03 + Math.random() * 0.09, freq: (brick ? 1500 : 600) + Math.random() * (brick ? 2500 : 1400), type: 'bandpass', q: 1.6, gain: 0.1 + Math.random() * 0.14 });
  };
  audio.crack = (power = 0.5, dist = 20) => {
    if (!ok() || !gate('crack', 70)) return; count('crack');
    const o = out(dist), t = o.t;
    burst(o.node, t, { dur: 0.05, freq: 2400, type: 'bandpass', q: 1.2, gain: 0.55 * (0.4 + power) });
    burst(o.node, t + 0.02, { dur: 0.22, freq: 700, sweep: 240, type: 'bandpass', q: 2.5, gain: 0.35 * (0.4 + power) });
    for (let i = 0; i < 3; i++) burst(o.node, t + 0.05 + Math.random() * 0.2, { dur: 0.03, freq: 1800 + Math.random() * 2000, type: 'bandpass', q: 3, gain: 0.12 });
  };
  audio.thud = (power = 0.5, dist = 20) => {
    if (!ok() || !gate('thud', 60)) return; count('thud');
    const o = out(dist), t = o.t;
    tone(o.node, t, { f0: 80 + Math.random() * 30, f1: 38, dur: 0.22 + power * 0.3, gain: 0.5 * (0.3 + power) });
    burst(o.node, t, { dur: 0.12 + power * 0.2, freq: 420, sweep: 120, gain: 0.3 * (0.3 + power), buf: brown });
  };
  audio.snap = (dist = 20) => { if (!ok()) return; count('snap'); const o = out(dist), t = o.t; burst(o.node, t, { dur: 0.06, freq: 3500, type: 'highpass', gain: 0.6 }); tone(o.node, t, { f0: 900, f1: 120, dur: 0.18, gain: 0.3, type: 'triangle' }); };
  audio.creak = (dist = 20) => { if (!ok() || !gate('creak', 420)) return; count('creak'); const o = out(dist), t = o.t; for (let i = 0; i < 4; i++) tone(o.node, t + i * 0.06 + Math.random() * 0.02, { f0: 420 + Math.random() * 260, f1: 380, dur: 0.05, gain: 0.07, type: 'square' }); };
  audio.horn = (n = 1) => { if (!ok()) return; count('horn'); const o = out(0), t = o.t; for (let i = 0; i < n; i++) for (const f of [233, 311]) tone(o.node, t + i * 0.34, { f0: f, dur: 0.26, gain: 0.11, type: 'sawtooth', attack: 0.02 }); };
  audio.tick = (hi = false) => { if (!ok() || !gate('tick', 30)) return; count('tick'); const o = out(0); tone(o.node, o.t, { f0: hi ? 1250 : 820, dur: 0.045, gain: 0.12, type: 'triangle' }); };
  audio.place = () => { if (!ok()) return; count('place'); const o = out(0); burst(o.node, o.t, { dur: 0.04, freq: 1900, type: 'bandpass', q: 2, gain: 0.3 }); tone(o.node, o.t + 0.01, { f0: 210, f1: 150, dur: 0.09, gain: 0.25 }); };
  audio.deny = () => { if (!ok() || !gate('deny', 150)) return; count('deny'); const o = out(0); tone(o.node, o.t, { f0: 180, f1: 120, dur: 0.16, gain: 0.16, type: 'square' }); };
  audio.beep = () => { if (!ok() || !gate('beep', 90)) return; count('beep'); const o = out(0); tone(o.node, o.t, { f0: 1760, dur: 0.05, gain: 0.07, type: 'square' }); };
  audio.star = i => { if (!ok()) return; count('star'); const o = out(0); tone(o.node, o.t, { f0: 150, f1: 70, dur: 0.2, gain: 0.5 }); burst(o.node, o.t, { dur: 0.07, freq: 2600, type: 'bandpass', q: 1, gain: 0.3 }); tone(o.node, o.t + 0.02, { f0: 620 + i * 160, dur: 0.5, gain: 0.07 }); };
  /** The winch or crane motor: on while held. */
  audio.motor = on => {
    if (!ctx) return;
    if (on && !motor && ok()) { const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(); o1.type = 'sawtooth'; o2.type = 'square'; o1.frequency.value = 52; o2.frequency.value = 78.5; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0; g.gain.setTargetAtTime(0.09, ctx.currentTime, 0.08); o1.connect(f); o2.connect(f); f.connect(g); g.connect(master); o1.start(); o2.start(); motor = { o1, o2, g }; count('motor'); }
    else if (!on && motor) { const m = motor; motor = null; m.g.gain.setTargetAtTime(0, ctx.currentTime, 0.07); m.o1.stop(ctx.currentTime + 0.4); m.o2.stop(ctx.currentTime + 0.4); }
  };
  /** How much is moving (0..1): the rumble bed follows it. */
  audio.rumble = k => { if (rumbleGain) rumbleGain.gain.setTargetAtTime(Math.min(0.55, k * 0.55), ctx.currentTime, 0.18); };
  return audio;
}
