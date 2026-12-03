// Larkfield — sound, minimal and grounded (PLAN §7 L7; owner: no voice synthesis, G10 text-blip). The Sound Lab
// (sfx/js/sfx.js: CC0 recordings + synth, loudness normalised, sfx / ui / ambience buses) plays everything; this file
// only names Larkfield's sounds (data/sounds.json) and runs the beds. Nothing loops but the beds.
//
//   const snd = await createSound({ data: soundsJson, volume, muted })
//   snd.wake()                     on the first tap / key (browsers start audio only after a gesture)
//   snd.play(name, { pan, gain })  one-shot: hoe, water, harvest_pop, splash, coin_count, door, mailbox; round 2: chop, split,
//                                  tree_fall, splash_big, reel, sizzle, fire, thunder, call_hen / call_cow / call_sheep / call_pig
//   snd.step(surface)              footstep on grass | dirt | gravel | wood (the caller calls it on each footfall)
//   snd.blip()                     the dialog text blip (Settings: on by default; snd.blipOn = false turns it off)
//   snd.beds({ day, night, rain, storm, wind, indoors }, dt)   once a frame: the ambience beds fade to these levels
//   snd.engines([{ id, voice: car | truck | tractor | bike, rpm 0..1, load 0..1, d (metres away), mine }])   once a frame:
//                                  live engine voices (Roverlands-style synth: two detuned oscillators through a low-pass that
//                                  opens with the throttle, fake gears so the pitch drops back at each change; a tractor
//                                  adds a slow diesel knock). Only the 3 nearest (yours always). No jingles, no music.
//   snd.horn(kind)                 car / truck horn (two square tones), bicycle bell (a bright ping)
//   snd.setBus('effects' | 'ambience' | 'ui', 0..1) · snd.mute(on) · snd.stats()
import { Sfx } from '../../../../../sfx/js/sfx.js';

const BUS = { effects: 'sfx', ambience: 'ambience', ui: 'ui' };
export const BEDS = { day: 'bed_birds', night: 'bed_night', rain: 'bed_rain', storm: 'bed_storm', wind: 'bed_wind' };

/** Which beds should play how loud (pure; the dev check and app call it). */
export function bedLevels({ day = 1, night = 0, rain = 0, storm = 0, wind = 0, indoors = false } = {}) {
  const k = indoors ? 0.25 : 1, wet = Math.max(rain, storm);
  return {
    bed_birds: k * day * (1 - night) * (1 - wet * 0.85),
    bed_night: k * night * (1 - wet * 0.7),
    bed_rain: k * Math.max(0, rain - storm * 0.6),
    bed_storm: k * storm,
    bed_wind: k * Math.max(0, wind - 0.4) / 0.6 * (1 - wet * 0.5),
  };
}

export async function createSound({ data, volume = 0.8, muted = false } = {}) {
  const rows = Object.fromEntries(Object.entries(data).filter(([k]) => !k.startsWith('_')));
  const sfx = await Sfx.create({ method: 'hybrid', volume, muted });
  const last = new Map(), beds = new Map();       // name → { handle, level }
  let awake = false;
  const now = () => (typeof performance !== 'undefined' ? performance.now() / 1000 : 0);
  function play(name, { pan = 0, gain = 1 } = {}) {
    const r = rows[name]; if (!r || r.loop) return;
    if (!awake) return;
    const t = now();
    if (r.gap && t - (last.get(name) ?? -1) < r.gap) return;
    last.set(name, t);
    sfx.cue(r.sfx, { pan, gain: (r.vol ?? 1) * gain, pitch: r.pitch ? r.pitch * (0.97 + Math.random() * 0.06) : undefined });   // lint-ok: sound variety, not the sim
  }
  // ---- engine voices (made here: an engine is a continuous sound whose pitch follows the vehicle)
  const VOICE = { car: { base: 44, span: 105, gears: 4, gain: 0.22, cut: 850 }, truck: { base: 32, span: 70, gears: 5, gain: 0.26, cut: 600 },
    tractor: { base: 26, span: 40, gears: 3, gain: 0.28, cut: 520, knock: 1 }, bike: { base: 0, span: 0, gears: 1, gain: 0, cut: 0 } };
  const voices = new Map();
  let noise = null;
  const busOut = () => sfx.bus?.sfx || sfx.master || sfx.context.destination;
  function noiseBuf(ctx) {
    if (noise) return noise;
    const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
    let x = 1; for (let i = 0; i < d.length; i++) { x = (x * 16807) % 2147483647; d[i] = x / 1073741823.5 - 1; }   // seeded: the same hiss every time
    return (noise = b);
  }
  function makeVoice(P) {
    const ctx = sfx.context;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square';
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.6;
    const g = ctx.createGain(); g.gain.value = 0;
    const mix2 = ctx.createGain(); mix2.gain.value = 0.45;
    o1.connect(lp); o2.connect(mix2).connect(lp); lp.connect(g).connect(busOut());
    let knock = null, kg = null;
    if (P.knock) {     // a diesel's slow knock: the noise through a band-pass, gated by a low square wave
      const n = ctx.createBufferSource(); n.buffer = noiseBuf(ctx); n.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 220; bp.Q.value = 1.2;
      kg = ctx.createGain(); kg.gain.value = 0;
      knock = ctx.createOscillator(); knock.type = 'square'; knock.frequency.value = 6;
      const depth = ctx.createGain(); depth.gain.value = 0.5;
      knock.connect(depth).connect(kg.gain);
      n.connect(bp).connect(kg).connect(g); n.start(); knock.start(); knock.n = n;
    }
    o1.start(); o2.start();
    return { P, o1, o2, lp, g, knock, kg, stop() { try { o1.stop(); o2.stop(); knock?.stop(); knock?.n.stop(); } catch { /* done */ } } };
  }
  function engines(list = []) {
    if (!awake || !sfx.context) return;
    const ctx = sfx.context, t = ctx.currentTime, keep = new Set();
    const near = list.filter(e => e.mine || e.d < 60).sort((a, b) => (b.mine - a.mine) || a.d - b.d).slice(0, 3);
    for (const e of near) {
      const P = VOICE[e.voice] || VOICE.car; if (!P.gain) continue;
      keep.add(e.id);
      let v = voices.get(e.id);
      if (!v) { v = makeVoice(P); voices.set(e.id, v); }
      const gear = Math.min(P.gears - 1, Math.floor(e.rpm * P.gears)), inGear = e.rpm * P.gears - gear;
      const f = P.base * (1 + gear * 0.16) + P.span * (0.2 + inGear * 0.8) * (0.6 + e.load * 0.4);
      v.o1.frequency.setTargetAtTime(f, t, 0.06); v.o2.frequency.setTargetAtTime(f * 0.505, t, 0.06);
      v.lp.frequency.setTargetAtTime(P.cut * (0.45 + e.load * 0.8), t, 0.08);
      if (v.knock) { v.knock.frequency.setTargetAtTime(5 + f * 0.12, t, 0.1); v.kg.gain.setTargetAtTime(0.5, t, 0.1); }
      const dist = Math.max(0, 1 - e.d / 60);
      v.g.gain.setTargetAtTime(P.gain * (e.mine ? 1 : 0.7) * dist * (0.4 + e.load * 0.6), t, 0.08);
    }
    for (const [id, v] of voices) if (!keep.has(id) && !v.dying) { v.g.gain.setTargetAtTime(0, t, 0.12); v.dying = setTimeout(() => { v.stop(); voices.delete(id); }, 700); }
  }
  function horn(kind = 'car') {
    if (!awake || !sfx.context) return;
    const ctx = sfx.context, t = ctx.currentTime, gg = ctx.createGain(), bell = kind === 'bike';
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(bell ? 0.18 : 0.2, t + 0.01);
    if (bell) gg.gain.exponentialRampToValueAtTime(0.001, t + 0.7); else { gg.gain.setValueAtTime(0.2, t + 0.4); gg.gain.linearRampToValueAtTime(0, t + 0.5); }
    gg.connect(busOut());
    for (const fr of bell ? [2350, 3520] : kind === 'truck' ? [262, 330] : [392, 494]) {
      const o = ctx.createOscillator(); o.type = bell ? 'sine' : 'square'; o.frequency.value = fr;
      const lp = ctx.createBiquadFilter(); lp.frequency.value = bell ? 6000 : 1400; o.connect(lp).connect(gg); o.start(t); o.stop(t + (bell ? 0.75 : 0.55));
    }
  }
  const api = {
    sfx, rows, blipOn: true, engines, horn,
    wake() { if (awake) return; awake = true; void sfx.context; sfx.wake?.(); },   // touching the context creates / resumes it
    play,
    step(surface = 'grass') { play('step_' + (rows['step_' + surface] ? surface : 'grass')); },
    blip() { if (api.blipOn) play('text_blip'); },
    async beds(want = {}, dt = 1 / 60) {
      if (!awake) return;
      const L = bedLevels(want);
      for (const [name, level] of Object.entries(L)) {
        const r = rows[name]; if (!r) continue;
        let b = beds.get(name);
        if (level > 0.02 && !b) {
          b = { handle: null, level: 0, starting: true };
          beds.set(name, b);
          // the Sound Lab's loudness-normalising gain for this recording (cached by load), so our level sits on top of it
          Promise.all([sfx.play(r.sfx, { loop: true, gain: 0.0001 }), sfx.load(r.sfx, 0)]).then(([h, rec]) => { b.handle = h; b.base = rec?.gain ?? 1; b.starting = false; }).catch(() => beds.delete(name));
          continue;
        }
        if (!b || !b.handle) continue;
        b.level += (level - b.level) * Math.min(1, dt * 0.8);           // beds fade over a second or two
        const g = Math.max(0.0001, b.level * (r.vol ?? 1) * b.base);
        try { b.handle.gain.gain.setTargetAtTime(g, sfx.context.currentTime, 0.1); } catch { /* not started yet */ }
        if (level <= 0.02 && b.level < 0.03) { sfx.stopLoop(r.sfx, 0.5); beds.delete(name); }
      }
    },
    setBus(bus, v) { sfx.setBusVolume(BUS[bus] || bus, v); },
    mute(on) { sfx.setMuted(on); },
    stats() { return { awake, engines: voices.size, beds: Object.fromEntries([...beds].map(([k, b]) => [k, +b.level.toFixed(2)])), loops: sfx.loopingIds() }; },
  };
  return api;
}
