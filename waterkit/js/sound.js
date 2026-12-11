// Water Kit — the SOUND of water (S7, 2026-12-11): a river's murmur (louder the faster and nearer), a waterfall's roar
// (by its drop × flow and how near), and surf on a shore (rising and falling with the swell). Made in code from noise
// through filters (Web Audio): no recordings, no files, nothing to load. One small graph for a whole page.
//
//   const snd = createWaterSound({ volume: 0.6 })
//   snd.start()                     on a tap / key (browsers only allow sound after one); safe to call again
//   snd.set({ murmur, roar, surf }) 0..1 each, every frame (smoothed inside: no clicks)
//   snd.setVolume(v) · snd.stop() · snd.on
//   waterLevels(world, x, z, { falls })  → { murmur, roar, surf } for a listener at (x, z) in a Water Kit world
//                                          (falls: [{ x, z, strength 0..1 }] — a game's waterfalls)
// Pure numbers in waterLevels (Node-tested); the audio part only runs in a browser.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** 1 near, 0 far: full within `near` metres, gone past `far` (a soft inverse-square-ish fall-off). */
export const falloff = (d, near, far) => (d <= near ? 1 : d >= far ? 0 : Math.pow(1 - (d - near) / (far - near), 2));

/** How loud each kind of water is at (x, z): the nearest flowing water (its speed), the sea's surf, the waterfalls. */
export function waterLevels(world, x, z, { falls = [], t = 0 } = {}) {
  let murmur = 0, surf = 0, roar = 0;
  // a few rings of points round the listener: the nearest wet point of each kind
  for (const r of [0, 4, 9, 16, 26, 40]) {
    const n = r ? 10 : 1;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + r, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      const w = world.waterAt(px, pz, t);
      if (!w || (w.body?.style?.ice || 0) >= 0.5) continue;
      if (w.kind === 'river') murmur = Math.max(murmur, clamp(0.25 + w.speed / 1.6, 0, 1) * falloff(r, 3, 45));
      else if (w.kind === 'sea') surf = Math.max(surf, clamp(0.4 + (w.body.wave?.waves ?? 0) * 2, 0, 1) * falloff(r + Math.max(0, w.shore - 3), 6, 60));
    }
  }
  for (const f of falls) roar = Math.max(roar, clamp(f.strength ?? 0.6, 0, 1) * falloff(Math.hypot(f.x - x, f.z - z), 6, f.reach ?? 110));
  return { murmur, roar, surf };
}

/** The sound graph. Three voices over looping noise: murmur (a bubbling band), roar (deep broad rumble + hiss), surf. */
export function createWaterSound({ volume = 0.6 } = {}) {
  let ctx = null, master = null, V = null, on = false, vol = volume;
  const target = { murmur: 0, roar: 0, surf: 0 };
  function noise(seconds, brown) {
    const n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0, s = 12345;
    for (let i = 0; i < n; i++) {
      s = (s * 1664525 + 1013904223) >>> 0; const w = s / 4294967296 * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    // a seamless loop: fade the ends into each other
    const f = Math.floor(ctx.sampleRate * 0.05); for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); }
    return b;
  }
  function voice(buf, filters, lfo) {
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    let node = src;
    for (const [type, freq, q] of filters) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; node.connect(f); node = f; }
    const g = ctx.createGain(); g.gain.value = 0; node.connect(g); g.connect(master);
    if (lfo) { const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = lfo[0]; og.gain.value = lfo[1]; o.connect(og); og.connect(g.gain); o.start(); }
    src.start(0, Math.random() * buf.duration);
    return g;
  }
  return {
    get on() { return on; },
    start() {
      if (typeof AudioContext === 'undefined' && typeof webkitAudioContext === 'undefined') return false;
      if (!ctx) {
        ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination);
        const white = noise(4, false), brown = noise(4, true);
        V = {
          murmur: voice(white, [['bandpass', 900, 0.6], ['lowpass', 2600, 0.5]], [0.7, 0.0]),
          roar: [voice(brown, [['lowpass', 420, 0.4]]), voice(white, [['bandpass', 1500, 0.4]])],
          surf: voice(brown, [['lowpass', 900, 0.5]]),
        };
      }
      if (ctx.state === 'suspended') ctx.resume();
      on = true;
      return true;
    },
    stop() { on = false; if (ctx && ctx.state === 'running') ctx.suspend(); },
    setVolume(v) { vol = clamp(v, 0, 1); if (master) master.gain.setTargetAtTime(vol, ctx.currentTime, 0.1); },
    /** Levels 0..1 (smoothed over ~0.3 s). */
    set(levels = {}) {
      Object.assign(target, levels);
      if (!ctx || !on) return;
      const t = ctx.currentTime, k = 0.3;
      V.murmur.gain.setTargetAtTime(target.murmur * 0.5, t, k);
      V.roar[0].gain.setTargetAtTime(target.roar * 1.1, t, k); V.roar[1].gain.setTargetAtTime(target.roar * 0.22, t, k);
      // surf: the swell breaking every ~7 s
      const swell = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(t * 0.9)), 3);
      V.surf.gain.setTargetAtTime(target.surf * 0.9 * swell, t, 0.25);
    },
    levels: () => ({ ...target }),
  };
}
