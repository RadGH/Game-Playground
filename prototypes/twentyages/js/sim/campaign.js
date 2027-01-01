// The Long March (Enhanced): seven lands in a row. What comes next, what is won and lost, and what comes along.
// The same code for somebody alone (kept in the browser) and for a room (kept by the server). Everything here is plain data.
import { LAYOUTS, BIOMES } from './land.js'; import { cleanKnobs, KNOBS } from './options.js'; import { PROFILES, MACHINES } from './rules.js'; import { CLASSES, TYPES } from './hero-data.js'; import { scoreOf } from './goals.js'; import { nameFor } from './story.js'; import { itemOf } from './hero.js';
export const LANDS = 7, BANNERS = 3, VETS = 5, BRING = 3;
// A blessing is a set of steps added to the knobs of every land that follows (or a gift at its start). Each can be taken twice unless it says otherwise
export const BLESSINGS = {
  roads: { name: 'Busy Roads', what: '+25% gold and wood income', pic: 'trade', for: 'empire', knobs: { income: 25 } },
  barns: { name: 'Full Barns', what: '+25% food from farms', pic: 'po-granaries', for: 'empire', knobs: { harvest: 25 } },
  masons: { name: 'Master Masons', what: 'Buildings rise 50% faster', pic: 'po-masons', for: 'empire', knobs: { buildSpeed: 50 } },
  drill: { name: 'Drill Yards', what: 'Soldiers are trained 50% faster', pic: 'po-drill', for: 'empire', knobs: { trainSpeed: 50 } },
  books: { name: 'Old Books', what: 'New ages cost 25% less', pic: 'book', for: 'empire', knobs: { ageCost: -25 } },
  hands: { name: 'Many Hands', what: '4 more workers in the wagon', pic: 'factory', for: 'empire', knobs: { workers: 4 } },
  host: { name: 'A Great Host', what: 'Room for 10 more soldiers', pic: 'ev-great', for: 'empire', knobs: { popCap: 10 } },
  chest: { name: 'War Chest', what: '1,500 more gold and 8,000 more wood at the start', pic: 'ev-goldRush', for: 'empire', knobs: { gold: 1500, wood: 8000 } },
  ship: { name: 'Shipwrights', what: 'Your first harbour in every land comes with a warship', pic: 'ev-pirates', for: 'empire', knobs: {} },
  stone: { name: 'Stone Homes', what: 'Homes stand twice as long against raiders', pic: 'ta-stone', for: 'empire', knobs: { homeHealth: 300 } },
  elders: { name: 'Wise Elders', what: '+50% experience', pic: 'ev-omen', for: 'hero', max: 3, knobs: { xp: 50 } },
  lives: { name: 'Stubborn Luck', what: '4 more lives in every land', pic: 'ta-luck', for: 'hero', max: 3, knobs: { lives: 4 } },
  purse: { name: 'A Heavy Purse', what: '120 more trade points at the start', pic: 'trade', for: 'hero', max: 3, gift: { tp: 120 }, knobs: {} },
  herbs: { name: 'Healer’s Satchel', what: 'A Greater Healing Potion and a Greater Mana Potion at the start', pic: 'potion-heal', for: 'hero', gift: { bag: ['greater-healing-potion', 'greater-mana-potion'] }, knobs: {} },
  packs: { name: 'Larger Packs', what: '6 more places in the bag', pic: 'gift-power', for: 'hero', max: 1, knobs: { bagSize: 6 } },
  peace: { name: 'A Longer Peace', what: '3 more minutes before the armies come', pic: 'camp', for: 'any', knobs: { peace: 3 } },
};
export const PRIZES = { chest: { name: 'A full chest', what: '1,000 gold and 5,000 wood for every land after this', pic: 'ev-treasure' }, blessing: { name: 'Two blessings', what: 'You choose twice after this land', pic: 'ev-omen' }, banner: { name: 'A new banner', what: 'One lost banner comes back', pic: 'call' } };
// What has to be done. n: how much, by how far the march has come
export const TASKS = {
  hill: { name: 'Hold the centre', pic: 'go-hill', n: a => a < 3 ? 5 : 10, say: n => `Keep the ring in the middle for ${n} minutes` },
  reign: { name: 'Rule the land', pic: 'map', n: a => a < 3 ? 3 : 4, say: n => `Hold ${n} mines, camps, shrines or villages at once for 5 minutes` },
  lords: { name: 'Slay the lords of the wild', pic: 'q-slay', n: a => a < 2 ? 1 : a < 5 ? 2 : 3, say: n => n === 1 ? 'Kill a beast that rules a lair' : `Kill ${n} beasts that rule a lair` },
  survive: { name: 'Survive the winter', pic: 'ev-cold', n: a => a < 3 ? 30 : 40, say: n => `Still stand after ${n} minutes of snow and raids`, biome: ['snow'], more: { cold: 4, newsGap: 60 } },
  crowns: { name: 'Bring the crowns home', pic: 'go-crowns', n: a => a < 3 ? 3 : 4, say: n => `Carry ${n} lost crowns home` },
  sink: { name: 'Sink the pirates', pic: 'ev-pirates', n: a => 3 + a, say: n => `Sink ${n} pirate ships. They come once you have a harbour`, layout: ['islands', 'inland', 'twins'], for: 'empire' },
  emperor: { name: 'The Emperor’s seat', pic: 'go-emperor', n: () => 0, say: () => 'Kill the Emperor in his great fortress' },
};
const NAMES = { snow: ['Whitefall', 'The Frozen Ford', 'Northreach'], autumn: ['Copperleaf', 'The Rustling Hills', 'Foxwood'], green: ['Millbrook', 'Greenhollow', 'The Long Meadow'], marsh: ['Reedmere', 'The Sinking Road', 'Heron Fen'], jungle: ['Fernwall', 'The Lost Steps', 'High Canopy'], savanna: ['Goldgrass', 'The Red Mile', 'Sunwatch'], desert: ['Dry Wells', 'The Glass Dunes', 'Saltgate'], ash: ['Cinderfield', 'The Black Steps', 'Sootmarch'] };
const dice = s => () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, pull = (r, l) => l.splice(Math.floor(r() * l.length), 1)[0];
const roles = C => { const l = Object.values(C.folk).map(f => f.role); return { empire: l.includes('empire'), hero: l.includes('hero') }; };
export const newMarch = (seed = 1) => ({ v: 1, seed: seed >>> 0 || 1, at: 0, tries: 0, banners: BANNERS, diff: null, step: 'land', pick: 0, next: null, offers: [], left: 0, blessings: [], chest: [0, 0], folk: {}, done: [] });
// Two lands to choose from; the last one is always his
export function nextLands(C, who = roles(C)) {
  const r = dice(C.seed * 97 + C.at * 7919 + C.tries * 104729), at = C.at, seed = () => 1 + Math.floor(r() * 999999);
  if (at === LANDS - 1) return [{ name: 'The Emperor’s Seat', task: 'emperor', n: 0, prize: null, land: { layout: 'highlands', size: 'medium', biome: 'ash', fort: 'large', seed: seed() } }];
  const last = C.done.at(-1)?.task, tasks = Object.keys(TASKS).filter(k => k !== 'emperor' && k !== last && !(TASKS[k].for === 'empire' && (who.hero || !who.empire)) && !(at === 0 && k === 'sink')), climates = Object.keys(BIOMES).filter(k => k !== 'ash' && k !== 'snow'), prizes = ['chest', 'blessing', ...(C.banners < BANNERS ? ['banner'] : [])], out = [];
  for (let i = 0; i < 2; i++) { const task = pull(r, tasks), T = TASKS[task], biome = T.biome ? T.biome[0] : pull(r, climates), l = T.layout ?? Object.keys(LAYOUTS), calm = task === 'lords' || task === 'crowns' && at < 3; const names = NAMES[biome].filter(n => !C.done.some(d => d.name === n)); out.push({ name: names.length ? names[Math.floor(r() * names.length)] : NAMES[biome][0], task, n: T.n(at), prize: pull(r, prizes), land: { layout: l[Math.floor(r() * l.length)], size: 'small', biome, fort: calm ? 'none' : at < 3 ? 'small' : 'medium', seed: seed() } }); }
  return out;
}
// The knobs of a land: the march's own pace, the task, and every blessing so far
export function marchKnobs(C, q) {
  const k = { wonder: 0, buildSpeed: 150, trainSpeed: 150, ageCost: 75, xp: 150, peace: 5, ageStart: 1 + Math.round(C.at * 1.5), strength: 1 + C.at, gold: 1000 + 400 * C.at + C.chest[0], wood: 8000 + 2000 * C.at + C.chest[1], food: 30000 + 5000 * C.at, ...TASKS[q.task].more }; if (q.task !== 'emperor') k[q.task] = q.n; if (q.task === 'sink') k.pirates = 2;
  for (const b of C.blessings) for (const [n, v] of Object.entries(BLESSINGS[b].knobs)) k[n] = (k[n] ?? KNOBS[n].e) + v; return cleanKnobs('enhanced', k);
}
const packed = f => f?.carry ? f.carry.items ? { ...f.carry, items: (f.bring ?? [0, 1, 2]).map(i => f.carry.items[i]).filter(Boolean) } : f.carry : null;
// players: [{ key, slot }]. What a Match needs on top of who plays
export function marchMatch(C, players) { const q = C.next[C.pick] ?? C.next[0]; return { map: 'random', land: q.land, difficulty: C.diff ?? 2, options: { pvp: false, edition: 'enhanced', knobs: marchKnobs(C, q), ...(q.land.fort === 'none' ? { emperor: false } : {}), march: { id: C.seed, at: C.at, tries: C.tries, name: q.name, task: q.task, ship: C.blessings.filter(b => b === 'ship').length, gifts: C.blessings.filter(b => BLESSINGS[b].gift), carry: Object.fromEntries(players.map(p => [p.slot, packed(C.folk[p.key])])) } } }; }
// The march begins, or somebody new joins it: what they lead stays the same from here on
export function enlist(C, key, c) { const f = C.folk[key] ??= {}; if (!f.role || !f.fixed) Object.assign(f, { role: c.role === 'hero' ? 'hero' : 'empire', profile: PROFILES[c.profile] ? c.profile : 'infantry', hero: CLASSES[c.hero] ? c.hero : 'warrior', type: TYPES[c.type] ? c.type : 'freelancer' }); return f; }
export function setOut(C, diff) { C.diff ??= diff; for (const k in C.folk) C.folk[k].fixed = true; }
// A land is over. result: { win, score, folk: { key: what comes along } }
export function marchOn(C, { win, score = 0, folk = {} }) {
  const q = C.next[C.pick] ?? C.next[0]; if (!win) { C.banners--; C.tries++; C.pick = 0; C.step = C.banners > 0 ? 'land' : 'lost'; C.done.push({ name: q.name, task: q.task, win: false }); if (C.step === 'land') C.next = nextLands(C); return C; }
  for (const k in folk) if (C.folk[k] && folk[k]) { C.folk[k].carry = folk[k]; C.folk[k].bring = [0, 1, 2].filter(i => i < (folk[k].items?.length ?? 0)); } const extra = Math.min(1200, Math.round(score / 50) * 10); C.chest[0] += Math.round(extra / 100) * 100; C.chest[1] += Math.round(extra / 100) * 500; if (q.prize === 'chest') { C.chest[0] += 1000; C.chest[1] += 5000; } if (q.prize === 'banner') C.banners = Math.min(BANNERS, C.banners + 1);
  C.done.push({ name: q.name, task: q.task, win: true }); C.at++; C.tries = 0; C.pick = 0; if (C.at >= LANDS) { C.step = 'won'; return C; } C.left = q.prize === 'blessing' ? 2 : 1; C.step = 'bless'; offer(C); C.next = nextLands(C); return C;
}
function offer(C) { const r = dice(C.seed * 31 + C.at * 6151 + C.left * 389 + C.blessings.length), w = roles(C), l = Object.keys(BLESSINGS).filter(k => C.blessings.filter(b => b === k).length < (BLESSINGS[k].max ?? 2) && (BLESSINGS[k].for === 'any' || w[BLESSINGS[k].for])); C.offers = [0, 1, 2].map(() => pull(r, l)).filter(Boolean); }
export function bless(C, k) { if (C.step !== 'bless' || !C.offers.includes(k)) return; C.blessings.push(k); if (--C.left > 0) offer(C); else { C.offers = []; C.step = 'land'; } }
export function bring(C, key, l) { const f = C.folk[key], n = f?.carry?.items?.length ?? 0; if (!Array.isArray(l)) return; if (f) f.bring = [...new Set(l)].filter(i => Number.isInteger(i) && i >= 0 && i < n).slice(0, BRING); }

// ---- inside a match ----
const LEAVE = new Set(['unit', 'quest', 'quests', 'payer', 'camp', 'cd', 'on', 'bag', 'crate', 'bounty', 'pet', 'lives', 'tp', 'make', 'orbs']);
const price = k => itemOf(k)?.price ?? (itemOf(k)?.sell ?? 0) * 2;
export const campaign = {
  comeAlong(p, a) { // right after somebody has joined: what the last land left them
    const M = this.options.march; if (!M) return; const c = M.carry?.[p.id]; if (p.h) for (const b of M.gifts ?? []) p.h.tp += BLESSINGS[b]?.gift?.tp ?? 0; if (p.h) this.packFor(p, M, c); if (!c) return; if (p.h && c.h) { Object.assign(p.h, structuredClone(c.h)); p.h.tp += c.tp ?? 0; if (c.pet) p.h.pet = { k: c.pet, id: 0, back: 3 }; }
    else if (!p.h && c.vets) c.vets.slice(0, VETS).forEach((v, i) => { if (!this.D[v.type]) return; const u = this.spawn(v.type, p.id, a.x - 130 + i * 65, a.y - 150, { kills: v.kills, nom: v.nom }); this.restat(u, true); u.hp = u.max; });
  },
  packFor(p, M, c) { const l = [...(c?.items ?? []).slice(0, BRING).map(q => ({ ...q })), ...(M.gifts ?? []).flatMap(b => BLESSINGS[b]?.gift?.bag ?? []).map(k => ({ k, n: itemOf(k)?.uses ?? 1 }))]; l.forEach((q, i) => { if (i < p.h.bag.length) p.h.bag[i] = q; }); },
  // What goes on to the next land: the five who have done most, or the hero with the best of the bag (the page asks which three)
  goAlong() {
    const M = this.options.march; if (!M) return undefined; const folk = {}; let score = 0; for (const p of this.players) { if (!p.active || p.computer || p.out) continue; score = Math.max(score, scoreOf(p)); if (p.h) { const h = {}; for (const k in p.h) if (!LEAVE.has(k)) h[k] = structuredClone(p.h[k]); const items = p.h.bag.filter(Boolean).map(q => ({ ...q })).sort((a, b) => (price(b.k) - price(a.k)) || (a.k < b.k ? -1 : 1)).slice(0, 18); folk[p.id] = { h, tp: Math.min(300, Math.round(p.h.tp / 4)), items, pet: p.h.pet?.k, level: p.h.level }; }
      else folk[p.id] = { vets: this.list.filter(u => u.own === p.id && !u.dead && !u.bld && !u.hero && !u.pet && !u.servant && u.type !== 'worker' && u.type !== 'king' && u.d.weapon && u.d.food && !u.d.sea && !MACHINES.has(u.type)).sort((a, b) => b.kills - a.kills || b.max - a.max || a.id - b.id).slice(0, VETS).map(u => ({ type: u.type, kills: u.kills, nom: u.nom ?? nameFor(u.id) })) }; }
    return { id: M.id, score, folk };
  },
  shipFor(u) { const n = this.options.march?.ship; if (!n || u.type !== 'harbour' || u.own > 11) return; const p = this.players[u.own]; if (p.gotShip) return; p.gotShip = true; const d = this.dockOf(u), l = (this.D.harbour.trains ?? []).filter(t => this.D[t].weapon), t = l.filter(t => this.D[t].age <= p.age).sort((a, b) => this.D[b].age - this.D[a].age)[0] ?? l[0]; if (!d || !t) return; for (let i = 0; i < n; i++) { const s = this.spawn(t, p.id, d.x + i * 90, d.y); s.hp = s.max; } this.tell(p.id, `Your shipwrights bring a ${this.D[t].name}`, 'good', [u.x, u.y]); },
};
