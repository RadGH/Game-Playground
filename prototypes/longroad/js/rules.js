// The Long Road: the rules, pure (no page, no drawing), so node tests can play whole journeys.
// A try = a 20-sided die + the person's skill + what helps or hurts them, against a number to beat. A 20 always works, a 1 never does.
export const PARTY = 4, MOST = 6, WAGON0 = 3, SLOTS = 3, LANDS = 8, PER_LAND = 6, STOPS = LANDS * PER_LAND;
/** The three acts: which stops, which lands. The last stop of each has a great scene. */
export const ACTS = [{ name: 'Act One', title: 'The Road North', from: 0, to: 23, lands: [0, 1, 2, 3] }, { name: 'Act Two', title: 'The Far Side', from: 24, to: 35, lands: [4, 5] }, { name: 'Act Three', title: 'The Last Light', from: 36, to: 47, lands: [6, 7] }];
export const act = S => (S.stop >= 36 ? 2 : S.stop >= 24 ? 1 : 0);
export const LAND_NAMES = ['The Green Miles', 'The Red Woods', 'The Long Moor', 'The High Cold', 'The Warm Side', 'The Glass Flats', 'The Grey', 'The Last Shore'];
export const SECRETS = ['mother', 'giant', 'king', 'star'], RELIC = { mother: 'egg', giant: 'flute', king: 'crown', star: 'shard' };
export function makeData(json) { return { ...json, byId: Object.fromEntries(json.people.map(p => [p.id, p])) }; }
/** Seeded random kept inside the save, so a journey picks up exactly where it was. */
export function rnd(S) { let t = (S.r = (S.r + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
export const pick = (S, list) => list[Math.floor(rnd(S) * list.length)];
export const recruit = (D, id, trust = 0) => ({ id, hp: D.byId[id].hp, trust, gone: null, wins: {}, up: {}, scar: null, goal: false, rose: false });
export function newJourney(D, ids, seed, o = {}) {
  const S = { v: 2, seed: seed >>> 0, r: seed >>> 0, stop: 0, food: 12, coin: 8, wagon: WAGON0, parts: [], things: [], flags: {}, truth: {}, tale: [], rolls: [], route: [], used: [], debts: [], fork: null, bonds: {}, met: [], acts: [], allies: [], party: ids.map(id => recruit(D, id)) };
  for (let i = 0; i < 4; i++) rnd(S); S.truth.secret = o.secret || pick(S, SECRETS); if (o.past) S.past = o.past; for (const k of ['food', 'coin', 'wagon']) if (o[k] != null) S[k] = o[k]; S.way = o.way || 'long'; const l = [...ids]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd(S) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } bond(S, l[0], l[1], -1); bond(S, l[2], l[3], 1); return S; }
const note = (S, t) => { S.tale.push(t); (S.when ||= [])[S.tale.length - 1] = S.stop; };
export const land = S => Math.min(LANDS - 1, Math.floor(S.stop / PER_LAND)), inLand = S => S.stop % PER_LAND;
export const member = (S, id) => S.party.find(p => p.id === id), here = S => S.party.filter(p => !p.gone), has = (S, id) => !!member(S, id) && !member(S, id).gone;
export const withTalent = (S, D, t) => here(S).find(p => D.byId[p.id].talent.id === t)?.id || null, part = (S, k) => S.parts.includes(k), thing = (S, k) => S.things.includes(k);
export const skillOf = (S, D, id, k) => D.byId[id].skills[k] + (member(S, id)?.up[k] || 0);
/** The strange thing found on the road is in the wagon, or in somebody's pack. */
export const relicHere = S => !!(S.flags.relic || (S.flags.thief && has(S, S.flags.thief)));
// ---- bonds between people, from -3 to 3, moving with what they live through
const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`); export const bondOf = (S, a, b) => S.bonds[key(a, b)] || 0;
export function bond(S, a, b, n) { if (!a || !b || a === b) return; const k = key(a, b); S.bonds[k] = Math.max(-3, Math.min(3, (S.bonds[k] || 0) + n)); }
export function pairs(S) { const h = here(S).map(p => p.id), out = []; for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) out.push([h[i], h[j], bondOf(S, h[i], h[j])]); return out; }
export const rivals = S => { const p = pairs(S).filter(q => q[2] < 0).sort((a, b) => a[2] - b[2])[0]; return p ? [p[0], p[1]] : null; }, friends = S => { const p = pairs(S).filter(q => q[2] > 0).sort((a, b) => b[2] - a[2])[0]; return p ? [p[0], p[1]] : null; };

export const FEARS = { beasts: 'beasts', water: 'deep water', fire: 'fire', dark: 'the dark', cold: 'the cold', height: 'heights' };
/** Every reason a person's try is easier or harder, as [words, number]. The sum is what the die gets. */
export function reasons(S, D, id, o) {
  const p = D.byId[id], m = member(S, id), out = [[D.skills[o.skill].name, skillOf(S, D, id, o.skill)]]; if (m.hp === 1 && p.talent.id !== 'bones') out.push(['Badly hurt', -2]); if (m.trust >= 2) out.push(['Believes in you', 2]); if (m.goal) out.push(['Found what they came for', 1]);
  if (o.fear && (p.fear === o.fear || m.scar === o.fear) && !(o.fear === 'dark' && (part(S, 'lamps') || withTalent(S, D, 'lamp')))) out.push([`Afraid of ${FEARS[o.fear]}`, -3]);
  if (S.flags.wolf && (o.skill === 'might' || o.skill === 'survival')) out.push(['The wolf helps', 2]); if (o.skill === 'craft' && part(S, 'workshop')) out.push(['Workshop', 2]); if (o.camp && o.skill === 'stealth' && part(S, 'lamps')) out.push(['Storm lamps', 2]);
  const pal = here(S).find(q => q.id !== id && bondOf(S, id, q.id) >= 2); if (pal) out.push([`${D.byId[pal.id].short} is watching their back`, 1]); for (const b of o.bonus || []) if (b && b[1]) out.push(b); return out; }
export const modifier = (S, D, id, o) => reasons(S, D, id, o).reduce((n, r) => n + r[1], 0), chance = (S, D, id, o) => Math.max(1, Math.min(19, 21 + modifier(S, D, id, o) - o.dc)) * 5;
/** Someone who has stopped trusting you won't take your risks, unless it is the kind of thing they like. */
export const refuses = (S, D, id, o) => !o.final && member(S, id).trust <= -2 && !(o.tags || []).includes(D.byId[id].likes);
export function roll(S, D, id, o) { const die = 1 + Math.floor(rnd(S) * 20), mod = modifier(S, D, id, o), ok = die === 20 || (die !== 1 && die + mod >= o.dc), m = member(S, id); S.rolls.push([id, o.skill, die, ok ? 1 : 0]); let rose = null; if (ok) { m.wins[o.skill] = (m.wins[o.skill] || 0) + 1; if (m.wins[o.skill] % 3 === 0 && (m.up[o.skill] || 0) < 3) { m.up[o.skill] = (m.up[o.skill] || 0) + 1; rose = o.skill; } if (o.skill === 'might' && o.dc >= 15) S.flags.song = id; } return { die, mod, total: die + mod, dc: o.dc, ok, rose, crit: die === 20 ? 'high' : die === 1 ? 'low' : '' }; }
export function addTrust(S, id, n) { const m = member(S, id); if (!m || m.gone) return 0; const was = m.trust; m.trust = Math.max(-3, Math.min(3, m.trust + n)); return m.trust - was; }
/** What the people make of a choice: who likes it, who hates it. Those who agree grow closer; those who don't, drift. */
export function react(S, D, tags = []) { const out = []; for (const m of here(S)) { const p = D.byId[m.id], n = (tags.includes(p.likes) ? 1 : 0) - (tags.includes(p.hates) ? 1 : 0); if (n) { addTrust(S, m.id, n); out.push({ id: m.id, n, tag: n > 0 ? p.likes : p.hates }); } } for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) if (rnd(S) < 0.4) bond(S, out[i].id, out[j].id, out[i].n === out[j].n ? 1 : -1); return out; }
export const worst = (S, D) => here(S).slice().sort((x, y) => (D.byId[y.id].hp - y.hp) - (D.byId[x.id].hp - x.hp))[0]?.id, lowest = S => here(S).slice().sort((x, y) => x.trust - y.trust)[0], highest = S => here(S).slice().sort((x, y) => y.trust - x.trust)[0];

/** Apply a list of effects; returns what changed, for the screen. who = the person who tried. */
export function apply(S, D, fx = [], who = null, why = null) {
  const out = [], name = id => D.byId[id].short, hearts = n => `${n} ${n === 1 ? 'heart' : 'hearts'}`;
  const hurt = (id, n) => { const m = member(S, id), p = D.byId[id]; if (!m || m.gone) return; if (p.talent.id === 'wall') n = Math.max(0, n - 1); n = Math.min(n, m.hp); if (!n) { out.push({ k: 'note', id, text: `${name(id)} shrugs it off` }); return; } m.hp -= n; out.push({ k: 'hp', id, n: -n, text: `${name(id)} −${hearts(n)}` });
    if (m.hp <= 0 && p.talent.id === 'bones' && !m.rose) { m.rose = true; m.hp = 2; note(S, `${name(id)} fell to pieces, and put himself back together.`); out.push({ k: 'note', id, text: `${name(id)} gets back up` }); return; }
    if (m.hp <= 0) { m.gone = 'dead'; m.at = S.stop; if (S.flags.thief === id) { S.flags.relic = true; S.flags.thief = null; } note(S, why ? `${name(id)} died ${why}.` : `${name(id)} died on the road.`); out.push({ k: 'dead', id, text: `${name(id)} is gone` }); for (const f of here(S)) addTrust(S, f.id, bondOf(S, id, f.id) >= 2 ? -2 : -1); return; }
    if (m.hp === 1 && !m.scar && p.talent.id !== 'bones' && rnd(S) < 0.35) { m.scar = pick(S, ['beasts', 'water', 'fire', 'dark', 'height'].filter(f => f !== p.fear)); out.push({ k: 'scar', id, text: `${name(id)} is now afraid of ${FEARS[m.scar]}` }); } };
  for (const [op, a, b] of fx) switch (op) {
    case 'food': case 'coin': { const was = S[op]; S[op] = Math.max(0, was + a); if (S[op] !== was) out.push({ k: op, n: S[op] - was, text: `${op === 'food' ? 'Food' : 'Coins'} ${S[op] > was ? '+' : '−'}${Math.abs(S[op] - was)}` }); break; }
    case 'steal': { if (part(S, 'strongbox')) { out.push({ k: 'note', n: 1, text: 'The strongbox holds' }); break; } const was = S.coin; S.coin = Math.max(0, was - a); if (was !== S.coin) out.push({ k: 'coin', n: S.coin - was, text: `Coins −${was - S.coin}` }); break; }
    case 'wagon': { const was = S.wagon; S.wagon = Math.max(0, Math.min(WAGON0, was + a)); if (S.wagon !== was) out.push({ k: 'wagon', n: S.wagon - was, text: `Wagon ${S.wagon > was ? '+' : '−'}${Math.abs(S.wagon - was)}` }); break; }
    case 'part': if (!part(S, a) && S.parts.length < SLOTS) { S.parts.push(a); out.push({ k: 'part', part: a, n: 1, text: `Built: ${D.parts[a].name}` }); } break;
    case 'gain': if (!thing(S, a)) { S.things.push(a); out.push({ k: 'thing', n: 1, thing: a, text: `Found: ${D.things[a].name}` }); } break;
    case 'lose': if (thing(S, a)) { S.things.splice(S.things.indexOf(a), 1); out.push({ k: 'thing', n: -1, thing: a, text: `Gone: ${D.things[a].name}` }); } break;
    case 'hurt': { const id = a === 'who' ? who : a === 'any' ? pick(S, here(S))?.id : a; if (id) hurt(id, b); break; } case 'hurtall': for (const m of here(S)) hurt(m.id, a); break;
    case 'heal': for (const m of a === 'all' ? here(S) : here(S).filter(p => p.id === (a === 'worst' ? worst(S, D) : a === 'who' ? who : a))) { const n = Math.min(b, D.byId[m.id].hp - m.hp); if (n > 0) { m.hp += n; out.push({ k: 'hp', id: m.id, n, text: `${name(m.id)} +${hearts(n)}` }); } } break;
    case 'trust': { const ids = a === 'all' ? here(S).map(p => p.id) : [a === 'who' ? who : a]; let any = 0; for (const id of ids) { const d = addTrust(S, id, b); any += d; if (d && a !== 'all') out.push({ k: 'trust', id, n: d, text: `${name(id)} trusts you ${d > 0 ? 'more' : 'less'}` }); } if (a === 'all' && any) out.push({ k: 'trust', n: b, text: `Everyone trusts you ${b > 0 ? 'more' : 'less'}` }); break; }
    case 'bond': { const [x, y] = a; bond(S, x, y, b); if (has(S, x) && has(S, y)) out.push({ k: 'bond', id: x, n: b, text: `${name(x)} and ${name(y)}: ${b > 0 ? 'closer' : 'further apart'}` }); break; }
    case 'join': if (!member(S, a) && here(S).length < MOST) { S.party.push(recruit(D, a, b || 0)); out.push({ k: 'join', id: a, n: 1, text: `${name(a)} joins the caravan` }); } break;
    case 'flag': S.flags[a] = b === undefined ? true : b === 'who' ? who : b; break; case 'debt': if (S.stop < 24) S.debts.push({ id: a, at: S.stop + b }); break;
    case 'clue': { const k = S.stop < 24 ? 'clues' : 'hush'; S.flags[k] = (S.flags[k] || 0) + 1; out.push({ k: 'clue', n: 1, text: `You learn something about the ${S.stop < 24 ? 'mountain' : 'Quiet'}` }); break; }
    case 'ally': if (!(S.allies ||= []).includes(a)) { S.allies.push(a); out.push({ k: 'ally', n: 1, text: 'They will remember this' }); } break;
    // what the Quiet does to people: they forget who they like, and who they don't
    case 'forget': { const id = a === 'who' ? who : a === 'any' ? pick(S, here(S))?.id : a, m = member(S, id); if (!m || m.gone) break; const worse = m.trust > 0; m.trust = 0; for (const k in S.bonds) if (k.split('|').includes(id)) S.bonds[k] = 0; out.push({ k: 'forget', id, n: worse ? -1 : 1, text: `${name(id)} has forgotten how you met` });
      if (m.dim) { m.gone = 'left'; m.at = S.stop; if (S.flags.thief === id) S.flags.relicGone = true; note(S, `${name(id)} forgot us, and walked away smiling.`); out.push({ k: 'left', id, text: `${name(id)} walks away, and doesn't look back` }); } else m.dim = true; break; }
    case 'remind': { const m = member(S, a); if (m && !m.gone && m.dim) { m.dim = false; addTrust(S, a, 2); out.push({ k: 'trust', id: a, n: 1, text: `${name(a)} remembers` }); } break; }
    case 'leave': { const m = member(S, a); if (m && !m.gone) { m.gone = 'left'; m.at = S.stop; if (S.flags.thief === a) S.flags.relicGone = true; out.push({ k: 'left', id: a, text: `${name(a)} leaves` }); } break; }
    case 'goal': { const m = member(S, a); if (m && !m.gone && !m.goal) { m.goal = true; addTrust(S, a, 2); out.push({ k: 'goal', id: a, n: 1, text: `${name(a)} has found what they came for` }); } break; }
    case 'tale': note(S, a); break; default: throw new Error(`unknown effect ${op}`); }
  return out; }

export const legCost = (S, D) => Math.max(1, Math.ceil(here(S).length / 2) - (part(S, 'kitchen') ? 1 : 0) - (withTalent(S, D, 'cook') ? 1 : 0));
/** What a stretch of road costs: food, and trouble when there is none. extra = a longer or shorter way. */
export function travel(S, D, extra = 0) { const need = Math.max(0, legCost(S, D) + extra), short = S.food < need, out = apply(S, D, [['food', -need]]); if (short) out.push(...apply(S, D, [['trust', 'all', -1], ['hurt', 'any', 1]], null, 'of hunger')); if (S.wagon === 0 && rnd(S) < 0.6) out.push(...apply(S, D, [['food', -1]])); return { out, hungry: short }; }
/** Has somebody just got what they came for? Checked after every stop. */
export function goals(S, D) { const out = []; for (const m of here(S)) { if (m.goal) continue; const ok = { nodead: S.stop >= 14 && !S.party.some(p => p.gone), parts: S.parts.length >= SLOTS, forest: !!S.flags.forest, song: S.flags.song === m.id, trusted: m.trust >= 3, deal: !!S.flags.honestDeal, birthday: !!S.flags.birthday, secret: !!S.flags.sawSecret, full: here(S).length >= 5 && S.food >= 10, letter: !!S.flags.letterDone, finish: !!S.flags.finished }[D.byId[m.id].goal]; if (ok) { out.push(...apply(S, D, [['goal', m.id], ['tale', `${D.byId[m.id].short} found what they came for.`]])); } } return out; }
