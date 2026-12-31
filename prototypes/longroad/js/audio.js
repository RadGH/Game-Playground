// The Long Road: sound. World sounds from the shared Sound Lab, music from its medieval set by where you are, and two low sounds made here
// (the mountain, a great wing). Silent until the first tap; comes back after a phone was away.
import { keepAudioAwake } from '../../../shared/audio-wake.js';
export function createAudio(app) {
  let ctx = null, out = null, sfx = null, music = null, started = false, bed = '', mood = '', hushed = false; const last = new Map(), vol = () => ({ off: 0, soft: 0.4, full: 0.8 })[app.settings.sound];
  const open = () => { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; try { ctx?.close?.(); } catch { /* gone already */ } try { ctx = new AC(); out = ctx.createGain(); out.gain.value = vol(); out.connect(ctx.destination); } catch { ctx = null; } };
  keepAudioAwake({ context: () => ctx, wanted: () => started && vol() > 0, revive: open });
  const burst = (len, f0, f1, gain, q = 0.8) => { if (!ctx || !(vol() > 0)) return; try { const n = ctx.createBufferSource(), b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0), t = ctx.currentTime; let v = 0; for (let i = 0; i < d.length; i++) { v = v * 0.96 + (Math.random() * 2 - 1) * 0.04; d[i] = v * 9 * (1 - i / d.length); } n.buffer = b; const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(gain, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f); f.connect(g); g.connect(out); n.start(); } catch { /* no sound */ } };
  const A = {
    unlock() { if (started) return; started = true; open(); import('../../../sfx/js/sfx.js').then(m => m.Sfx.create({ method: 'hybrid', volume: vol() })).then(s => { sfx = s; A.setVolume(); A.bed(bed || 'ambience.wind', true); }).catch(e => console.warn('[longroad] no sound library', e)); import('../../../sfx/js/music.js').then(m => m.Music.create({ set: 'medieval', volume: 0.42 })).then(m => { music = m; A.setVolume(); if (mood) m.request('place', mood); }).catch(e => console.warn('[longroad] no music', e)); },
    play(id, o = {}) { if (id === 'wing') { burst(0.7, 420, 60, 0.9); setTimeout(() => burst(0.7, 380, 55, 0.8), 520); return; } if (!sfx || !(vol() > 0)) return; const n = performance.now(); if (n - (last.get(id) || 0) < 90) return; last.set(id, n); try { sfx.cue(id, o); } catch { /* an unknown id is a data slip, not a crash */ } },
    boom() { burst(4.6, 260, 32, 1.6, 1.2); },
    bed(id, force) { if (!sfx) { bed = id; return; } if (id === bed && !force) return; bed = id; try { sfx.ambience(id); sfx.setBusVolume?.('ambience', 0.3); } catch { /* no bed */ } },
    mood(m) { if (m === mood) return; mood = m; music?.request('place', m); }, sting(n) { if (app.settings.music) music?.stinger(n); }, hushMusic(on) { hushed = on; music?.duck('scene', on, 0.0); },
    setVolume() { const v = vol(); if (out) out.gain.value = v; try { sfx?.setVolume?.(v); music?.setVolume(v * 0.55); music?.setMuted(!(v > 0) || !app.settings.music); } catch { /* no sound */ } },
    away(on) { try { if (on) { sfx?.context?.suspend?.(); music?.setMuted(true); } else { sfx?.context?.resume?.(); A.setVolume(); } } catch { /* no sound */ } }, get hushed() { return hushed; },
  }; return A;
}
