// Sound Lab music — the pure parts (no audio, no DOM), so node can test them.
//
// A game never says "play this file". It says what is going on, from as many places as it likes, and the music
// works out which mood wins:
//
//   director.request('place', 'town', now)      where you are      (town / explore / dungeon)
//   director.request('time', 'night', now)      what time it is
//   director.request('fight', 'combat', now)    a fight is on
//   director.request('boss', 'boss', now)       a boss is in it
//   director.release('fight', now)              the fight is over (combat music holds a few seconds first)
//   director.update(now) → { mood, changed }
//
// The highest PRIORITY among the live requests wins. Rising into a fight (combat, boss) switches at once; any other
// change has to stay wanted for `settle` seconds first, so walking along a town's edge does not flip the music back
// and forth. Then `transition()` says when the switch happens (on the next beat for a fight, the next bar otherwise)
// and how long each side fades.

/** Every mood a set may have. A set that lacks one falls back along FALLBACK (a playful set has no boss track). */
export const MOODS = Object.freeze(['menu', 'town', 'explore', 'night', 'dungeon', 'combat', 'boss']);
export const PRIORITY = Object.freeze({ boss: 100, combat: 80, menu: 60, dungeon: 50, night: 40, town: 20, explore: 10 });
export const URGENT = Object.freeze(new Set(['combat', 'boss']));
export const FALLBACK = Object.freeze({ boss: 'combat', combat: 'explore', dungeon: 'night', night: 'explore', town: 'explore', menu: 'explore', explore: null });
/** Seconds a released request still counts (combat holds on through the gap between two packs). */
export const HOLD = Object.freeze({ combat: 6, boss: 8 });
/** Seconds a calm change must stay wanted before it happens. */
export const SETTLE = 3;

/** The live mood for a set of requests: highest priority wins; a tie goes to the newest request. Pure. */
export function resolveMood(requests, now = 0, priority = PRIORITY) {
  let best = null;
  for (const r of requests.values ? requests.values() : Object.values(requests)) {
    if (!r || !r.mood) continue;
    if (r.until != null && now >= r.until) continue;
    const p = priority[r.mood] ?? 0;
    if (!best || p > best.p || (p === best.p && (r.at ?? 0) > (best.at ?? 0))) best = { mood: r.mood, p, at: r.at ?? 0 };
  }
  return best ? best.mood : null;
}

/** The mood a set can actually play for `mood`: itself, or the first one down its fallback chain that the set has. */
export function playableMood(set, mood) {
  const has = m => !!set?.moods?.[m]?.length;
  const chain = { ...FALLBACK, ...(set?.fallback || {}) };
  for (let m = mood, n = 0; m && n < 8; m = chain[m], n++) if (has(m)) return m;
  return null;
}

/**
 * The state machine. Time is passed in (seconds), never read, so tests can step it.
 *   new Director({ priority, settle, hold })
 */
export class Director {
  constructor({ priority = PRIORITY, settle = SETTLE, hold = HOLD } = {}) {
    this.priority = priority; this.settle = settle; this.hold = hold;
    this.requests = new Map();          // source → { mood, at, until }
    this.mood = null;                   // what is playing
    this.wanted = null; this.wantedSince = 0;
  }
  request(source, mood, now = 0) {
    if (!mood) return this.release(source, now, 0);
    const r = this.requests.get(source);
    if (r && r.mood === mood && r.until == null) return;          // nothing new (games call this every half second)
    this.requests.set(source, { mood, at: r && r.mood === mood ? r.at : now, until: null });
  }
  /** Drop a request. `hold` seconds (default: the mood's HOLD) it still counts — combat lingers after the last blow. */
  release(source, now = 0, hold = null) {
    const r = this.requests.get(source); if (!r) return;
    if (r.until != null) return;                                   // already letting go
    const h = hold ?? this.hold[r.mood] ?? 0;
    if (h <= 0) this.requests.delete(source); else r.until = now + h;
  }
  clear() { this.requests.clear(); }
  /** Which mood should play now. `changed` is true on the call where it switches. */
  update(now = 0) {
    for (const [k, r] of this.requests) if (r.until != null && now >= r.until) this.requests.delete(k);
    const want = resolveMood(this.requests, now, this.priority);
    if (want !== this.wanted) { this.wanted = want; this.wantedSince = now; }
    if (want === this.mood) return { mood: this.mood, changed: false };
    const rising = want && URGENT.has(want) && (this.priority[want] ?? 0) > (this.priority[this.mood] ?? -1);
    const first = this.mood == null;                                 // nothing playing yet: start straight away
    if (rising || first || now - this.wantedSince >= this.settle) { this.mood = want; return { mood: want, changed: true }; }
    return { mood: this.mood, changed: false };
  }
  snapshot(now = 0) {
    return { mood: this.mood, wanted: this.wanted, requests: [...this.requests].map(([source, r]) => ({ source, mood: r.mood, left: r.until == null ? null : +Math.max(0, r.until - now).toFixed(2) })) };
  }
}

/**
 * Seconds into a track of the next beat or bar at or after `pos`.
 *   grid: { bpm, offset (s of the first beat), beatsPerBar }   — no bpm → null (the track has no trusted beat)
 */
export function nextGridTime(pos, grid, unit = 'beat') {
  if (!grid?.bpm) return null;
  const beat = 60 / grid.bpm, len = unit === 'bar' ? beat * (grid.beatsPerBar || 4) : beat, off = grid.offset || 0;
  if (pos <= off) return off;
  const n = Math.ceil((pos - off) / len - 1e-6);
  return off + n * len;
}

/**
 * How a switch from mood `from` to mood `to` happens, given where the outgoing track is.
 *   transition('explore', 'combat', { pos, grid }) → { wait, align, fadeOut, fadeIn }
 * Into a fight: on the next beat (never more than 0.75 s away), quick fades. Out of a fight or calm to calm: on the next
 * bar (never more than 3 s away), slow fades. With no trusted beat the switch is immediate.
 */
export function transition(from, to, { pos = 0, grid = null } = {}) {
  if (!from) return { wait: 0, align: 'none', fadeOut: 0, fadeIn: to === 'menu' ? 1.5 : 2.5 };
  if (!to) return { wait: 0, align: 'none', fadeOut: 2, fadeIn: 0 };
  const urgent = URGENT.has(to) && !(from === 'boss' && to === 'combat');
  const unit = urgent ? 'beat' : 'bar', max = urgent ? 0.75 : 3;
  const at = nextGridTime(pos, grid, unit);
  const wait = at == null || at - pos > max ? 0 : +(at - pos).toFixed(3);
  if (urgent) return { wait, align: wait > 0 || at === pos ? unit : 'none', fadeOut: 1.5, fadeIn: to === 'boss' ? 0.6 : 0.9 };
  const fromFight = URGENT.has(from);
  return { wait, align: wait > 0 || at === pos ? unit : 'none', fadeOut: fromFight ? 3.5 : 4, fadeIn: fromFight ? 4 : 4 };
}

/** The bed's level under every ducker at once: the deepest one wins (1 = not ducked). */
export function duckLevel(duckers) {
  let g = 1;
  for (const d of duckers.values ? duckers.values() : Object.values(duckers)) if (d != null && d < g) g = d;
  return Math.max(0, g);
}
/** How far each kind of ducker pushes the bed down (linear gain). A voice line needs more room than an open dialog. */
export const DUCK = Object.freeze({ voice: 0.3, dialog: 0.55, stinger: 0.18 });

/** The next track of a mood's playlist (they take turns; one track just repeats). Pure. */
export function nextTrack(tracks, last = null) {
  if (!tracks?.length) return null;
  const i = tracks.indexOf(last);
  return tracks[(i + 1) % tracks.length];
}

/** Where a track should start: back where it was if it was heard less than `keep` s ago (the walk music picks up again
 *  after a fight), else at its start. Positions near the end start over. Pure. */
export function resumeAt(memo, track, now, { keep = 90, end = Infinity } = {}) {
  const m = memo?.[track];
  if (!m || now - m.at > keep || m.pos >= end - 8) return 0;
  return m.pos;
}

/** Linear gain for a 0..1 slider: a curve, so the bottom half of the slider is still usable. */
export const sliderGain = v => { const x = Math.max(0, Math.min(1, +v || 0)); return x * x; };
