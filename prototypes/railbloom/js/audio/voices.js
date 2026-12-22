// Railbloom's own synthesized sounds, for what the Sound Lab has no recording of yet (a train horn, a siren, a stamp, a
// brush stroke) and for the bed layers no single recording covers (traffic made of passing cars, the sea, a river, a
// train's rumble and its rail joints). All made here with Web Audio — original sounds, nothing to load or credit.
// mix.js SOUNDS names the Sound Lab id each stand-in is waiting for; once the catalog has it, the recording wins.
//
//   const v = createVoices(ctx, { fxOut, bedLayers })
//   v.horn({ age, kind, gain, pan }) · v.siren({ gain, pan }) · v.stamp({ gain }) · v.brush({ gain, pan })
//   v.car() (one car passing, into the traffic layer) · v.clack(level) (a bogie over a rail joint, into rumble)
//   v.beds(layers) builds the continuous layers (traffic wash, sea, river, rumble) into the given gain nodes.

export function createVoices(ctx, { fxOut }) {
  const c = ctx;
  const noise = (() => { const b = c.createBuffer(1, Math.floor(c.sampleRate * 3), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
  const brown = (() => { const b = c.createBuffer(1, Math.floor(c.sampleRate * 4), c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } return b; })();
  const filter = (type, f, q = 0.7) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const osc = (type, f) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; return o; };
  const panner = (p, dest) => { if (!c.createStereoPanner) return dest; const s = c.createStereoPanner(); s.pan.value = Math.max(-1, Math.min(1, p || 0)); s.connect(dest); return s; };
  const src = (buf, loop = false) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = loop; return s; };
  const lfo = (f, depth, param) => { const o = osc('sine', f), g = c.createGain(); g.gain.value = depth; o.connect(g).connect(param); o.start(); return o; };

  /** A train's horn, by age and kind: a diesel's three-note chord (Today; freight lower), a clean two-tone chime (Smart),
   *  a soft whistle (Green), a gliding synth chime (Neon); a tram rings its bell twice. */
  function horn({ age = 0, kind = 'regional', gain = 0.8, pan = 0 } = {}) {
    const t = c.currentTime + 0.02, out = c.createGain(); out.gain.value = gain; out.connect(panner(pan, fxOut));
    if (kind === 'tram') { for (const dt of [0, 0.32]) bell(t + dt, 1320, 0.22, out); return; }
    if (age <= 0 || kind === 'freight') {
      const low = kind === 'freight' ? 0.75 : 1, len = 0.9 + Math.random() * 0.7;
      const lp = filter('lowpass', 1700, 0.8), g = c.createGain(); lp.connect(g).connect(out);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.08); g.gain.setTargetAtTime(0.13, t + 0.1, 0.3); g.gain.setTargetAtTime(0.0001, t + len, 0.12);
      for (const f of [311, 370, 494]) for (const det of [-6, 5]) { const o = osc('sawtooth', f * low); o.detune.value = det; o.frequency.setValueAtTime(f * low * 0.97, t); o.frequency.linearRampToValueAtTime(f * low, t + 0.07); o.connect(lp); o.start(t); o.stop(t + len + 0.8); }
      return;
    }
    if (age === 1) { tone(t, 659, 0.35, 0.12, out, 'triangle'); tone(t + 0.38, 523, 0.55, 0.12, out, 'triangle'); return; }
    if (age === 2) {
      const o = osc('sine', 1046), g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.1, t + 0.12); g.gain.setTargetAtTime(0.0001, t + 0.9, 0.15);
      lfo(5.5, 9, o.frequency); o.connect(g).connect(out); o.start(t); o.stop(t + 1.8);
      const b = src(noise), bp = filter('bandpass', 1046, 12), bg = c.createGain(); bg.gain.value = 0.15; b.connect(bp).connect(bg).connect(g); b.start(t); b.stop(t + 1.8);
      return;
    }
    // Neon: a chord that glides up and blooms, square-ish through a resonant filter
    const lp = filter('lowpass', 900, 6), g = c.createGain(); lp.connect(g).connect(out);
    lp.frequency.setValueAtTime(700, t); lp.frequency.exponentialRampToValueAtTime(3200, t + 0.4); lp.frequency.exponentialRampToValueAtTime(1200, t + 1.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.05); g.gain.setTargetAtTime(0.0001, t + 0.9, 0.2);
    for (const f of [440, 554, 659]) { const o = osc('square', f * 0.94); o.frequency.exponentialRampToValueAtTime(f, t + 0.18); o.connect(lp); o.start(t); o.stop(t + 2); }
  }
  function tone(t, f, len, level, out, type = 'sine') {
    const o = osc(type, f), g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + 0.02); g.gain.setTargetAtTime(0.0001, t + len, 0.09);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.6);
  }
  function bell(t, f, level, out) {
    const car = osc('sine', f), mod = osc('sine', f * 2.76), mg = c.createGain(), g = c.createGain();
    mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + 0.004); g.gain.setTargetAtTime(0.0001, t + 0.02, 0.35);
    mod.connect(mg).connect(car.frequency); car.connect(g).connect(out); car.start(t); mod.start(t); car.stop(t + 2); mod.stop(t + 2);
  }

  /** A fire engine's siren: two rising-and-falling wails, about five seconds, fading in and out as it passes. */
  function siren({ gain = 0.75, pan = 0 } = {}) {
    const t = c.currentTime + 0.02, len = 5.2, out = c.createGain(); out.connect(panner(pan, fxOut));
    out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(gain * 0.09, t + 1.2); out.gain.setValueAtTime(gain * 0.09, t + len - 1.6); out.gain.linearRampToValueAtTime(0.0001, t + len);
    const o = osc('triangle', 700), o2 = osc('sawtooth', 700), lp = filter('lowpass', 2400, 0.7), g2 = c.createGain(); g2.gain.value = 0.25;
    o.connect(lp); o2.connect(g2).connect(lp); lp.connect(out);
    for (const p of [o.frequency, o2.frequency]) { p.setValueAtTime(640, t); for (let k = 0; k < 2; k++) { const s = t + k * 2.6; p.linearRampToValueAtTime(1280, s + 1.4); p.linearRampToValueAtTime(640, s + 2.6); } }
    o.start(t); o2.start(t); o.stop(t + len + 0.1); o2.stop(t + len + 0.1);
  }

  /** A rubber stamp on a deed: a firm low thud, the paper's slap and the stamp's wooden knock. */
  function stamp({ gain = 0.8 } = {}) {
    const t = c.currentTime + 0.02, out = c.createGain(); out.gain.value = gain; out.connect(fxOut);
    const o = osc('sine', 150), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.1);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.2);
    const n = src(noise), bp = filter('bandpass', 1100, 0.9), ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.35, t + 0.002); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    n.connect(bp).connect(ng).connect(out); n.start(t, Math.random()); n.stop(t + 0.1);
    const k = osc('triangle', 820), kg = c.createGain(); kg.gain.setValueAtTime(0.0001, t + 0.003); kg.gain.linearRampToValueAtTime(0.12, t + 0.005); kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    k.connect(kg).connect(out); k.start(t); k.stop(t + 0.06);
  }

  /** A light brush stroke (painting a zone): a soft swish of bristles sweeping across, sometimes two. */
  function brush({ gain = 0.55, pan = 0 } = {}) {
    const t0 = c.currentTime + 0.02, out = c.createGain(); out.gain.value = gain; out.connect(panner(pan, fxOut));
    const strokes = Math.random() < 0.35 ? 2 : 1;
    for (let i = 0; i < strokes; i++) {
      const t = t0 + i * 0.16, len = 0.2 + Math.random() * 0.08, n = src(noise), bp = filter('bandpass', 2600, 1.1), hp = filter('highpass', 900), g = c.createGain();
      bp.frequency.setValueAtTime(3200 - i * 400, t); bp.frequency.exponentialRampToValueAtTime(1500, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + len * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      n.connect(hp).connect(bp).connect(g).connect(out); n.start(t, Math.random() * 2); n.stop(t + len + 0.05);
    }
  }

  // ---------------------------------------------------------------- continuous bed layers
  let carBus = null, clackBus = null;
  /** Build the continuous layers into the mixer's layer gains: { traffic, sea, river, rumble }. */
  function beds(L) {
    // traffic: a soft wash of tyres on tarmac far off; the passing cars come from car()
    const w = src(noise, true), wbp = filter('bandpass', 480, 0.6), wlp = filter('lowpass', 1400), wg = c.createGain(); wg.gain.value = 0.22;
    w.connect(wbp).connect(wlp).connect(wg).connect(L.traffic); w.start(0, Math.random() * 2);
    const hum = src(brown, true), hlp = filter('lowpass', 160), hg = c.createGain(); hg.gain.value = 0.35; hum.connect(hlp).connect(hg).connect(L.traffic); hum.start(0, Math.random() * 3);
    carBus = L.traffic;
    // the sea: slow swells of surf (low roar) with a hiss on each wave's top
    const s = src(brown, true), slp = filter('lowpass', 520), sg = c.createGain(); sg.gain.value = 0.5;
    s.connect(slp).connect(sg).connect(L.sea); s.start(0, Math.random() * 3);
    lfo(0.11, 0.35, sg.gain); lfo(0.07, 140, slp.frequency);
    const hs = src(noise, true), hhp = filter('highpass', 2500), hsg = c.createGain(); hsg.gain.value = 0.05;
    hs.connect(hhp).connect(hsg).connect(L.sea); hs.start(0, Math.random() * 2); lfo(0.11, 0.05, hsg.gain);
    // a river: steady running water with quick burbles
    const r = src(noise, true), rbp = filter('bandpass', 850, 0.5), rlp = filter('lowpass', 2200), rg = c.createGain(); rg.gain.value = 0.18;
    r.connect(rbp).connect(rlp).connect(rg).connect(L.river); r.start(0, Math.random() * 2);
    const b = src(noise, true), bbp = filter('bandpass', 1400, 6), bg = c.createGain(); bg.gain.value = 0.12;
    b.connect(bbp).connect(bg).connect(L.river); b.start(0, Math.random() * 2); lfo(3.3, 500, bbp.frequency); lfo(1.7, 0.08, bg.gain);
    // a train rumbling past: low thunder of wheels and motor, the rail joints from clack()
    const m = src(brown, true), mlp = filter('lowpass', 130, 1.2), mg = c.createGain(); mg.gain.value = 0.9;
    m.connect(mlp).connect(mg).connect(L.rumble); m.start(0, Math.random() * 3);
    const m2 = src(noise, true), m2bp = filter('bandpass', 300, 1.5), m2g = c.createGain(); m2g.gain.value = 0.08;
    m2.connect(m2bp).connect(m2g).connect(L.rumble); m2.start(0, Math.random() * 2); lfo(0.6, 0.04, m2g.gain);
    clackBus = L.rumble;
  }

  /** One car passing: a filtered whoosh that swells and pans across. */
  function car() {
    if (!carBus) return;
    const t = c.currentTime, dur = 1.4 + Math.random() * 1.8, s = src(noise, true), f = filter('bandpass', 360 + Math.random() * 320, 1.1), g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25 + Math.random() * 0.35, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.frequency.setValueAtTime(f.frequency.value * 1.2, t); f.frequency.linearRampToValueAtTime(f.frequency.value * 0.8, t + dur);
    let n = s.connect(f).connect(g);
    if (c.createStereoPanner) { const p = c.createStereoPanner(), d = Math.random() < 0.5 ? -1 : 1; p.pan.setValueAtTime(-0.7 * d, t); p.pan.linearRampToValueAtTime(0.7 * d, t + dur); n = n.connect(p); }
    n.connect(carBus); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
  }
  /** A pair of wheel sets over a rail joint: da-dum. */
  function clack(level = 1) {
    if (!clackBus) return;
    const t = c.currentTime;
    for (const dt of [0, 0.11]) {
      const n = src(noise), bp = filter('bandpass', 700, 2.5), g = c.createGain();
      g.gain.setValueAtTime(0.0001, t + dt); g.gain.linearRampToValueAtTime(0.35 * level, t + dt + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.07);
      n.connect(bp).connect(g).connect(clackBus); n.start(t + dt, Math.random() * 2); n.stop(t + dt + 0.09);
    }
  }

  return { horn, siren, stamp, brush, beds, car, clack };
}
