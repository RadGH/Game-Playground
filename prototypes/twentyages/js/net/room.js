// A room before and during a match: who sits where, what they chose, the votes. The same code runs in the page (alone) and on the server.
import { DIFFICULTY, PROFILES } from '../sim/rules.js';
import { CLASSES, TYPES } from '../sim/hero-data.js'; import { EDITIONS, cleanKnobs } from '../sim/options.js'; import { MAPS } from '../sim/maps.js'; import { LAND, cleanLand } from '../sim/land.js';
export const SEATS = 12, NAME = 20;
export const cleanName = n => String(n ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME);
export class Room {
  constructor({ code = '', map = 'first-land', pvp = false, edition = 'enhanced', knobs = {} } = {}) { this.code = code; this.map = map; this.land = { ...LAND }; this.pvp = pvp; this.edition = edition; this.knobs = cleanKnobs(edition, knobs); this.phase = 'lobby'; this.seats = Array(SEATS).fill(null); this.host = -1; this.made = Date.now(); }
  sit(token, name, choice = {}) { // the seat number; rejoining gives the old seat back
    const old = this.seats.findIndex(s => s?.token === token); if (old >= 0) { this.seats[old].on = true; return old; } if (this.phase !== 'lobby') return -1; const i = this.seats.indexOf(null); if (i < 0) return -1; this.seats[i] = { token, name: this.free(cleanName(name) || 'Player', i), role: 'empire', profile: 'infantry', hero: 'warrior', type: 'freelancer', vote: null, ready: false, on: true }; this.choose(i, choice); if (this.host < 0) this.host = i; return i;
  }
  away() { return this.phase === 'play' ? this.seats.map((s, i) => s && !s.on ? { seat: i, name: s.name, role: s.role, hero: s.hero, profile: s.profile } : null).filter(Boolean) : []; }
  claim(i, token) { const s = this.seats[i]; if (this.phase !== 'play' || !s || s.on) return -1; s.token = token; s.on = true; return i; }   // back from another browser or device: take the seat nobody sits in
  free(name, i) { let n = name, k = 2; while (this.seats.some((s, j) => s && j !== i && s.name === n)) n = `${name.slice(0, NAME - 3)} ${k++}`; return n; }
  choose(i, c) { const s = this.seats[i]; if (!s || this.phase !== 'lobby') return; if (['hero', 'empire'].includes(c.role)) s.role = c.role; if (PROFILES[c.profile]) s.profile = c.profile; if (CLASSES[c.hero]) s.hero = c.hero; if (TYPES[c.type]) s.type = c.type; if (c.vote === null || (Number.isInteger(c.vote) && c.vote >= 0 && c.vote < DIFFICULTY.length)) s.vote = c.vote; if (typeof c.ready === 'boolean') s.ready = c.ready; if (typeof c.name === 'string' && cleanName(c.name)) s.name = this.free(cleanName(c.name), i); }
  set(i, c) { if (i !== this.host || this.phase !== 'lobby') return; if (typeof c.pvp === 'boolean') this.pvp = c.pvp; if (Object.hasOwn(MAPS, String(c.map))) this.map = c.map; if (c.land) this.land = cleanLand(c.land, this.land); if (Object.hasOwn(EDITIONS, String(c.edition))) { this.edition = c.edition; this.knobs = cleanKnobs(c.edition, this.knobs); } if (c.knobs) this.knobs = cleanKnobs(this.edition, c.knobs); }
  leave(i) { const s = this.seats[i]; if (!s) return; if (this.phase === 'lobby') this.seats[i] = null; else s.on = false; this.newHost(); }
  newHost() { if (this.seats[this.host]?.on) return; const i = this.seats.findIndex(s => s?.on); if (i >= 0) this.host = i; else if (!this.seats[this.host]) this.host = this.seats.findIndex(Boolean); }
  votes() { return this.seats.filter(s => s && s.vote !== null).map(s => s.vote); }
  difficulty() { const v = this.votes(); return v.length ? Math.floor(v.reduce((a, b) => a + b, 0) / v.length) : 0; }     // the average, rounded down
  canStart() { return this.phase === 'lobby' && !this.making && this.seats.every((s, i) => !s || !s.on || s.ready || i === this.host); }
  setup(seed) { this.phase = 'play'; return { map: this.map, land: MAPS[this.map].random ? this.land : undefined, seed, difficulty: this.difficulty(), options: { pvp: this.pvp, edition: this.edition, knobs: this.knobs, ...(this.land.fort === 'none' ? { emperor: false } : {}) }, players: this.seats.map((s, slot) => s && { slot, name: s.name, role: s.role, profile: s.profile, hero: s.hero, heroType: s.type }).filter(Boolean) }; }
  view(you) { return { t: 'room', code: this.code, phase: this.phase, pvp: this.pvp, map: this.map, land: this.land, making: this.making, edition: this.edition, knobs: this.knobs, host: this.host, you, difficulty: this.difficulty(), voted: this.votes().length, canStart: this.canStart(), seats: this.seats.map(s => s && { name: s.name, role: s.role, profile: s.profile, hero: s.hero, type: s.type, vote: s.vote, ready: s.ready, on: s.on }) }; }
}
