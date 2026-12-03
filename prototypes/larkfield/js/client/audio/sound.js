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
  const api = {
    sfx, rows, blipOn: true,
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
    stats() { return { awake, beds: Object.fromEntries([...beds].map(([k, b]) => [k, +b.level.toFixed(2)])), loops: sfx.loopingIds() }; },
  };
  return api;
}
