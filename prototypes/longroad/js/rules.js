// The Long Road: the rules, pure (no page, no drawing), so node tests can play whole journeys.
// A try = a 20-sided die + the person's skill + what helps or hurts them, against a number to beat. A 20 always works, a 1 never does.
export const PARTY = 4, FOOD0 = 9, COIN0 = 6, WAGON0 = 3, LEG_FOOD = 2;

export function makeData(json) { return { ...json, byId: Object.fromEntries(json.people.map(p => [p.id, p])) }; }

/** Seeded random kept inside the save, so a journey picks up exactly where it was. */
export function rnd(S) { let t = (S.r = (S.r + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
export const pick = (S, list) => list[Math.floor(rnd(S) * list.length)];

export function newJourney(D, ids, seed) {
  const S = { v: 1, seed: seed >>> 0, r: seed >>> 0, stop: 0, food: FOOD0, coin: COIN0, wagon: WAGON0, flags: {}, tale: [], rolls: [],
    party: ids.map(id => ({ id, hp: D.byId[id].hp, trust: 0, gone: null })) };
  const mix = [...ids]; for (let i = mix.length - 1; i > 0; i--) { const j = Math.floor(rnd(S) * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; }
  S.rivals = [mix[0], mix[1]]; S.friends = [mix[2], mix[3]];
  // what is really going on, fixed when the journey starts; the clues point at it
  S.truth = { family: rnd(S) < 0.5 ? 'trap' : 'true', merchant: rnd(S) < 0.5 ? 'bad' : 'good' };
  S.route = [rnd(S) < 0.5 ? 'family' : 'merchant', 'ruin', 'wolves', 'camp', 'troll', 'dragon'];
  S.nightMood = rnd(S) < 0.5 ? 'rivals' : 'friends';
  return S;
}
export const member = (S, id) => S.party.find(p => p.id === id);
export const here = S => S.party.filter(p => !p.gone);
export const has = (S, id) => !!member(S, id) && !member(S, id).gone;
export const withTalent = (S, D, t) => here(S).find(p => D.byId[p.id].talent.id === t)?.id || null;
export const hasEgg = S => !!(S.flags.egg || (S.flags.thief && has(S, S.flags.thief)));

/** Every reason a person's try is easier or harder, as [words, number]. The sum is what the die gets. */
export function reasons(S, D, id, o) {
  const p = D.byId[id], m = member(S, id), out = [[D.skills[o.skill].name, p.skills[o.skill]]];
  if (m.hp === 1) out.push(['Badly hurt', -2]);
  if (m.trust >= 2) out.push(['Believes in you', 2]);
  if (o.fear && p.fear === o.fear) out.push([`Afraid of ${{ beasts: 'beasts', water: 'deep water', fire: 'fire', dark: 'the dark', cold: 'the cold' }[o.fear]}`, -3]);
  if (S.flags.wolf && (o.skill === 'might' || o.skill === 'survival')) out.push(['The wolf helps', 2]);
  for (const b of o.bonus || []) if (b[1]) out.push(b);
  return out;
}
export const modifier = (S, D, id, o) => reasons(S, D, id, o).reduce((n, r) => n + r[1], 0);
export const chance = (S, D, id, o) => Math.max(1, Math.min(19, 21 + modifier(S, D, id, o) - o.dc)) * 5;
/** Someone who has stopped trusting you won't take your risks, unless it is the kind of thing they like. */
export const refuses = (S, D, id, o) => member(S, id).trust <= -2 && !(o.tags || []).includes(D.byId[id].likes);
export function roll(S, D, id, o) {
  const die = 1 + Math.floor(rnd(S) * 20), mod = modifier(S, D, id, o), ok = die === 20 || (die !== 1 && die + mod >= o.dc);
  S.rolls.push([id, o.skill, die, ok]); return { die, mod, total: die + mod, dc: o.dc, ok, crit: die === 20 ? 'high' : die === 1 ? 'low' : '' };
}
export function addTrust(S, id, n) { const m = member(S, id); if (!m || m.gone) return 0; const was = m.trust; m.trust = Math.max(-3, Math.min(3, m.trust + n)); return m.trust - was; }
/** What the people make of a choice: who likes it, who hates it. */
export function react(S, D, tags = []) { const out = []; for (const m of here(S)) { const p = D.byId[m.id], n = (tags.includes(p.likes) ? 1 : 0) - (tags.includes(p.hates) ? 1 : 0); if (n) { addTrust(S, m.id, n); out.push({ id: m.id, n, tag: n > 0 ? p.likes : p.hates }); } } return out; }

/** Apply a list of effects; returns what changed, for the screen. who = the person who tried. */
export function apply(S, D, fx = [], who = null) {
  const out = [], name = id => D.byId[id].short;
  const hurt = (id, n) => { const m = member(S, id); if (!m || m.gone) return; if (D.byId[id].talent.id === 'wall') n = Math.max(0, n - 1); n = Math.min(n, m.hp); if (!n) { out.push({ k: 'note', id, text: `${name(id)} shrugs it off` }); return; } m.hp -= n; out.push({ k: 'hp', id, n: -n, text: `${name(id)} −${n} ${n === 1 ? 'heart' : 'hearts'}` });
    if (m.hp <= 0) { m.gone = 'dead'; if (S.flags.thief === id) { S.flags.egg = true; S.flags.thief = null; } S.tale.push(`${name(id)} died on the road.`); out.push({ k: 'dead', id, text: `${name(id)} is gone` }); for (const f of here(S)) addTrust(S, f.id, S.friends.includes(id) && S.friends.includes(f.id) ? -2 : -1); } };
  for (const [op, a, b] of fx) switch (op) {
    case 'food': case 'coin': { const was = S[op]; S[op] = Math.max(0, was + a); if (S[op] !== was) out.push({ k: op, n: S[op] - was, text: `${op === 'food' ? 'Food' : 'Coins'} ${S[op] > was ? '+' : '−'}${Math.abs(S[op] - was)}` }); break; }
    case 'wagon': { const was = S.wagon; S.wagon = Math.max(0, Math.min(WAGON0, was + a)); if (S.wagon !== was) out.push({ k: 'wagon', n: S.wagon - was, text: `Wagon ${S.wagon > was ? '+' : '−'}${Math.abs(S.wagon - was)}` }); break; }
    case 'hurt': { const id = a === 'who' ? who : a === 'any' ? pick(S, here(S))?.id : a; if (id) hurt(id, b); break; }
    case 'heal': for (const m of a === 'all' ? here(S) : here(S).filter(p => p.id === (a === 'worst' ? worst(S, D) : a))) { const n = Math.min(b, D.byId[m.id].hp - m.hp); if (n > 0) { m.hp += n; out.push({ k: 'hp', id: m.id, n, text: `${name(m.id)} +${n} ${n === 1 ? 'heart' : 'hearts'}` }); } } break;
    case 'trust': { const ids = a === 'all' ? here(S).map(p => p.id) : [a === 'who' ? who : a]; let any = 0; for (const id of ids) { const d = addTrust(S, id, b); any += d; if (d && a !== 'all') out.push({ k: 'trust', id, n: d, text: `${name(id)} trusts you ${d > 0 ? 'more' : 'less'}` }); } if (a === 'all' && any) out.push({ k: 'trust', n: b, text: `Everyone trusts you ${b > 0 ? 'more' : 'less'}` }); break; }
    case 'flag': S.flags[a] = b ?? true; break;
    case 'leave': { const m = member(S, a); if (m && !m.gone) { m.gone = 'left'; if (S.flags.thief === a) S.flags.eggGone = true; out.push({ k: 'left', id: a, text: `${name(a)} leaves` }); } break; }
    case 'tale': S.tale.push(a); break;
    default: throw new Error(`unknown effect ${op}`);
  }
  return out;
}
export const worst = (S, D) => here(S).slice().sort((x, y) => (D.byId[y.id].hp - y.hp) - (D.byId[x.id].hp - x.hp))[0]?.id;
export const lowest = S => here(S).slice().sort((x, y) => x.trust - y.trust)[0];

/** What a stretch of road costs: food, and trouble when there is none. */
export function travel(S, D) { const fx = [['food', -LEG_FOOD]]; const short = S.food < LEG_FOOD; const out = apply(S, D, short ? [...fx, ['trust', 'all', -1], ['hurt', 'any', 1]] : fx); if (S.wagon === 0) out.push(...apply(S, D, [['food', -1]])); return { out, hungry: short }; }
