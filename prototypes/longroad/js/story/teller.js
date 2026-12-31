// The Long Road: the storyteller. It decides what is on the road ahead by how things are going: trouble when you are doing well, a kindness when
// you are not, old choices coming back, and the milestones that always come. It also lets your people do things without asking you.
import { ROADS } from './events.js';
import { NIGHTS } from './camp.js';
import { FIRST_ENDS } from './secrets.js';
import { ctx } from './kit.js';
import { rnd, pick, here, has, member, land, inLand, apply, bond, bondOf, rivals, friends, withTalent, part, thing, travel, relicHere, goals, recruit, newJourney, act, ACTS, STOPS, PER_LAND, SECRETS } from '../rules.js';
/** Stops that are always the same kind of thing. */
export const MILESTONE = { 3: 'camp', 5: 'town', 8: 'crossing', 9: 'camp', 10: 'relic', 11: 'town', 13: 'sign', 15: 'camp', 17: 'town', 18: 'winter', 20: 'camp', 22: 'sign', 23: 'secret',
  24: 'arrive', 27: 'camp', 29: 'town', 32: 'camp', 34: 'listen', 35: 'bell', 36: 'after', 39: 'camp', 41: 'town', 44: 'camp', 45: 'calling', 46: 'eve', 47: 'quiet' };
const RELICS = { mother: 'ruin', giant: 'barrow', king: 'chapel', star: 'crater' }, FINAL = { mother: 'dragon', giant: 'giant', king: 'king', star: 'star' };
export const FINALS = [...Object.values(FINAL), 'bell', 'quiet'];
const mean = S => { const h = here(S); return h.reduce((n, p) => n + p.trust, 0) / Math.max(1, h.length); };
/** -1 (in a bad way) .. 1 (doing very well) */
export function comfort(S, D) { const h = here(S), hp = h.reduce((n, p) => n + p.hp / D.byId[p.id].hp, 0) / Math.max(1, h.length); return Math.max(-1, Math.min(1, (S.food - 7) / 9 + (hp - 0.75) * 1.6 + mean(S) * 0.18 + (S.wagon - 2) * 0.2 - (4 - Math.min(4, h.length)) * 0.2)); }
/** Events that look like each other from the road: after one, the other stays away for a while (owner report 368: mended a cart, then a 'wagon that isn't moving'). */
const ALIKE = { family: 'wreck', wreck: 'family' }, APART = 8;
function weight(S, D, id) { const e = ROADS[id], f = comfort(S, D), twin = S.usedAt?.[ALIKE[id]]; if (twin != null && S.stop - twin < APART) return 0; if (S.used.includes(id) || !e.lands.includes(land(S)) || (e.test && !e.test(S, D))) return 0; const k = { help: 1.15 - f * 0.9, trouble: 1.05 + f * 0.6, people: 1.1, strange: 1 }[e.kind]; return Math.max(0.1, k) * (e.w || 1); }
function draw(S, D, not) { const l = Object.keys(ROADS).filter(id => !not.includes(id)).map(id => [id, weight(S, D, id)]).filter(q => q[1] > 0); let r = rnd(S) * l.reduce((n, q) => n + q[1], 0); for (const [id, w] of l) if ((r -= w) <= 0) return id; return l[l.length - 1]?.[0] || 'goat'; }
/** Does the caravan know what is really on each road? */
export const sees = (S, D) => !!(withTalent(S, D, 'sky') || part(S, 'tower') || (S.flags.scouted || 0) >= S.stop);
/** What comes next: either a set place, or two or three roads to choose from. */
export function ahead(S, D) {
  const i = S.stop; S.fork = null; if (i >= STOPS) return; const m = MILESTONE[i];
  if (m) return arrive(S, D, m === 'relic' ? RELICS[S.truth.secret] : m === 'secret' ? FINAL[S.truth.secret] : m);
  S.debts = S.debts.filter(d => !S.route.includes(d.id));      // the past catches up with you once, not every week
  const due = S.debts.filter(d => d.at <= i).sort((a, b) => a.at - b.at)[0]; if (due) { S.debts.splice(S.debts.indexOf(due), 1); return arrive(S, D, due.id); }
  if (i === 0) return arrive(S, D, draw(S, D, ['wreck', 'meet', 'double']));
  // roads you were shown at the last fork and did not take are not shown again straight away (while there is enough else to show)
  let skip = S.offered || []; if (Object.keys(ROADS).filter(id => !skip.includes(id) && weight(S, D, id) > 0).length < 4) skip = [];
  const n = 2 + (rnd(S) < 0.45 ? 1 : 0), ids = []; while (ids.length < n) { const id = draw(S, D, [...ids, ...skip]); if (ids.includes(id)) break; ids.push(id); }
  S.fork = ids.map((id, k) => { const long = k > 0 && rnd(S) < 0.3, wrong = rnd(S) < 0.18; return { id, hint: wrong ? ROADS[draw(S, D, [...ids, ...skip])].hint : ROADS[id].hint, extra: long ? 1 : k > 0 && rnd(S) < 0.18 ? -1 : 0 }; }); }
export function choose(S, D, k) { const f = S.fork[k]; S.offered = S.fork.filter(q => q !== f).map(q => q.id); S.fork = null; S.extra = f.extra; arrive(S, D, f.id); return f; }
/** Decide what is really going on at a place before anyone sees it. */
export function arrive(S, D, id) {
  S.route[S.stop] = id; const T = S.truth; if (ROADS[id]) { S.used.push(id); (S.usedAt ||= {})[id] = S.stop; } T[id] = id === 'crossing' ? rnd(S) : rnd(S) < 0.5;
  if (id === 'meet') T.meetWho = pick(S, D.people.filter(p => !S.party.some(q => q.id === p.id)).map(p => p.id)); if (id === 'double') T.doubleWho = pick(S, here(S)).id;
  if (id === 'bonesale') { const l = ['rope', 'bell', 'cloak', 'fiddle', 'whistle', 'salve'].filter(k => !thing(S, k)), a = pick(S, l); T.stock = [a, pick(S, l.filter(k => k !== a)) || 'salve']; }
  if (id === 'town') { T.hire = D.people.filter(p => !S.party.some(q => q.id === p.id)).map(p => p.id).sort((a, b) => (a + S.stop < b + S.stop ? -1 : 1)); T.hire = T.hire.length ? [pick(S, T.hire)] : []; const l = Object.keys(D.parts).filter(k => !part(S, k)), a = pick(S, l); T.parts = [a, pick(S, l.filter(k => k !== a))].filter(Boolean); }
  if (id === 'camp') { S.flags.jobs = 0; T.coin = rnd(S) < 0.5; planNight(S, D); } }
export function planNight(S, D) { const c = ctx(S, D), l = Object.entries(NIGHTS).filter(([k, n]) => !(S.nights ||= []).includes(k) && n.test(c)); const must = l.find(([k, n]) => k === 'leaving' || k === 'thief' || n.must === 2); let id = must?.[0]; if (!id) { let r = rnd(S) * l.reduce((n, q) => n + (q[1].w || 1), 0); id = l[l.length - 1]?.[0] || 'quiet'; for (const [k, n] of l) if ((r -= n.w || 1) <= 0) { id = k; break; } } S.truth.night = id; if (!['quarrel', 'dance', 'leaving'].includes(id)) (S.nights ||= []).push(id); }

// ---- people doing things without asking
const A = (id, test, say, note, fx) => ({ id, test, say, note, fx });
const HABITS = [
  A('hob', S => S.food >= 6, 'They looked hungry. I gave them the bread. All of the bread.', 'Hob gave food to strangers', [['food', -2], ['trust', 'hob', 1]]), A('pip', S => S.stop > 1, 'Look what fell into my pocket! Several times!', 'Pip has been busy', [['coin', 3], ['debt', 'guards', 4]]), A('grukka', S => S.stop > 1, 'Short cut! Trust me!', 'Grukka chose the road', [['food', -1], ['trust', 'all', -1]]),
  A('mara', (S, D) => here(S).some(p => p.hp < D.byId[p.id].hp), 'Sit. Sleeve up. Don\'t argue.', 'Mara dressed a wound on the move', [['heal', 'worst', 1]]), A('tobin', S => S.wagon < 3, 'Keep rolling! I can do it while she\'s rolling!', 'Tobin mended the wagon from underneath', [['wagon', 1]]), A('sael', () => 1, 'There\'s a stream behind that ridge. And a deer who has lived a full life.', 'Sael went off alone, and came back with supper', [['food', 3]]),
  A('rusk', S => S.coin >= 3, 'I made an investment. With our money. It went very well, or it will.', 'Rusk made an investment', S => (S.truth.coin ? [['coin', 4]] : [['coin', -2]])), A('zeth', () => 1, 'Stop the wagon! STOP THE WAGON! ...It\'s a very old gatepost.', 'Zeth found something carved on a gatepost', [['clue']]), A('odo', S => S.food >= 3, 'I found wild garlic. Everybody sit DOWN.', 'Odo made a second breakfast', [['trust', 'all', 1], ['food', -1]]),
  A('corra', () => 1, 'I flew ahead. You\'ll want to know what I saw.', 'Corra scouted the road', S => [['flag', 'scouted', S.stop + 1]]), A('luma', () => 1, 'Somebody left a light on in the hills. I turned it down for them.', 'Luma heard something in the light', [['clue']]), A('wendell', (S, D) => here(S).some(p => D.byId[p.id].hp > p.hp), 'I\'ll take the watch. All the watches. I\'m not using the time.', 'Wendell let everyone sleep in', [['heal', 'worst', 1]]),
];
/** One small thing that happened on this stretch, or null. { say:[id,text][], note, out } */
export function autonomy(S, D) {
  if (S.stop < 1 || rnd(S) > 0.62) return null; const r = rnd(S), rv = rivals(S), fr = friends(S), n = id => D.byId[id].short, low = here(S).find(p => p.trust <= -2);
  if (low && r < 0.3 && S.food > 3) return { say: [[low.id, 'I took my share. I\'d rather carry my own.']], note: `${n(low.id)} took a share of the food`, out: apply(S, D, [['food', -2]]) };
  if (rv && r < 0.34) { bond(S, rv[0], rv[1], -1); if (bondOf(S, ...rv) <= -3 && rnd(S) < 0.5) { const out = apply(S, D, [['hurt', rv[1], 1], ['trust', rv[0], -1]], null, 'in a fight on the road'); S.bonds[Object.keys(S.bonds).find(k => k.includes(rv[0]) && k.includes(rv[1]))] = -1; return { say: [[rv[0], 'That\'s IT.'], [rv[1], 'Go on, then!']], note: `${n(rv[0])} and ${n(rv[1])} came to blows`, out }; } return { say: [[rv[0], `Walk behind, ${n(rv[1])}. Further behind.`]], note: `${n(rv[0])} and ${n(rv[1])} aren't speaking`, out: [] }; }
  if (fr && r < 0.55) { bond(S, fr[0], fr[1], 1); return { say: [[fr[0], `${n(fr[1])} told me a joke. I can't repeat it. I'm going to repeat it.`]], note: `${n(fr[0])} and ${n(fr[1])} walked together all day`, out: [] }; }
  const l = HABITS.filter(a => has(S, a.id) && !(S.did ||= []).includes(a.id + land(S)) && a.test(S, D)); if (!l.length) return null; const a = pick(S, l); S.did.push(a.id + land(S)); return { say: [[a.id, a.say]], note: a.note, out: apply(S, D, typeof a.fx === 'function' ? a.fx(S) : a.fx) }; }
/** Leaving a stop: count it, see who found what they came for, and look ahead. */
export function moveOn(S, D) { S.stop++; S.flags.seen = []; const g = goals(S, D); if (here(S).length && !S.flags.end) ahead(S, D); return g; }
/** An act is over and there is another one after it: what you did is remembered, everyone gets their breath back, and the road goes on. */
export function nextAct(S, D) {
  const a = act(S), end = S.flags.end; (S.acts ||= [])[a] = end; (S.allies ||= []); S.stop = ACTS[a].to + 1; S.debts = []; S.extra = 0; S.offered = [];
  for (const k of ['end', 'townDone', 'scouted', 'jobs', 'cursed']) delete S.flags[k]; S.flags.seen = [];
  if (S.truth.secret === 'mother' && (end === 'hatch' || relicHere(S))) { S.flags.hatchling = true; S.flags.relic = false; S.flags.thief = null; }
  for (const m of here(S)) m.dim = false; S.food = Math.max(S.food, 6) + 5; S.coin += 4; S.wagon = Math.max(S.wagon, 2); for (const m of here(S)) m.hp = Math.min(D.byId[m.id].hp, m.hp + 2); ahead(S, D); return S; }
/** A caravan from the Book of Roads that stopped after Act One sets out again: whoever got home, with fresh sacks. */
export const canGoOn = t => !!t && (t.ends?.length || 1) === 1 && FIRST_ENDS[t.end] && t.home > 0;
export function goOn(D, t, seed) {
  const dead = new Set((t.dead || []).map(d => d.id)), left = (t.people || t.names.filter(id => !dead.has(id)).slice(0, t.home)).filter(id => D.byId[id]), ids = [...left, ...t.names.filter(id => !left.includes(id))]; while (ids.length < 4) ids.push(D.people.find(p => !ids.includes(p.id)).id);
  const S = newJourney(D, ids.slice(0, 4), seed, { secret: FIRST_ENDS[t.end], way: t.way || 'long', food: 9, coin: 6 }); for (const id of ids.slice(4)) S.party.push(recruit(D, id)); if (t.seed != null) S.seed = t.seed;
  for (const p of S.party) { if (left.includes(p.id)) p.trust = 1; else { p.gone = dead.has(p.id) ? 'dead' : 'left'; p.at = t.dead?.find(d => d.id === p.id)?.stop ?? 23; } }
  S.stop = 23; S.route = Array(23).fill('camp'); S.parts = ['kitchen']; if (S.truth.secret === 'mother') S.things = ['whistle']; S.tale.push('We had come a long way already.'); S.when = [23]; S.flags.end = t.end; return nextAct(S, D); }
export const stretch = (S, D) => { const x = S.extra || 0; S.extra = 0; return travel(S, D, x); };
export { SECRETS, inLand, PER_LAND };
