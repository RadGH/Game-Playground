// Cairnhollow — needs, thoughts and mood (pure, PLAN §2.3; RimWorld-style "mood with reasons").
//   think(S, p, id, x?)       add a thought (stacks up to its limit; the same one again refreshes it)
//   moodOf(S, p) → { mood, parts: [[label, points]] }   every reason with its number
//   decayNeeds(S, p, days)    needs fall with time
//   wants(S, p) → [{ id, text }]   what this person asks for, most pressing first
import { NEEDS, NEED_NAMES, KIND } from './consts.js';

export function think(S, p, id, x = null) {
  const T = S.data.thoughts.thoughts[id]; if (!T) return null;
  const text = T.text.replace('{x}', x ?? '');
  const until = S.day + T.days;
  const same = p.thoughts.filter(t => t.id === id);
  const twin = same.find(t => t.text === text);
  if (twin) { twin.until = until; return twin; }
  if (same.length >= (T.stack || 1)) { same[0].until = until; same[0].text = text; return same[0]; }
  const t = { id, text, mood: T.mood, until };
  p.thoughts.push(t);
  return t;
}
export function forget(p, id) { p.thoughts = p.thoughts.filter(t => t.id !== id); }
export function pruneThoughts(S, p) { p.thoughts = p.thoughts.filter(t => t.until > S.day); }

export function moodOf(S, p) {
  const R = S.data.races.races[p.race] || {};
  const w = R.needWeight || {};
  const parts = [];
  let m = 50;
  for (const n of NEEDS) {
    if (p.kind !== KIND.CITIZEN && (n === 'room' || n === 'faith')) continue;
    if (p.child && (n === 'room' || n === 'faith' || n === 'drink')) continue;
    const v = Math.round(((p.needs[n] - 50) / 50) * 6 * (w[n] ?? 1));
    if (v) parts.push([NEED_NAMES[n], v]);
    m += v;
  }
  for (const t of p.thoughts) { parts.push([t.text, t.mood]); m += t.mood; }
  // traits that shift the baseline
  if (p.traits.includes('jolly')) { parts.push(['Cheerful by nature', 5]); m += 5; }
  if (p.traits.includes('cynical')) { parts.push(['Expects the worst', -3]); m -= 3; }
  return { mood: Math.max(0, Math.min(100, Math.round(m))), parts };
}

export function decayNeeds(S, p, days) {
  const T = S.T;
  const d = (n, k) => { p.needs[n] = Math.max(0, Math.min(100, p.needs[n] - k * days)); };
  d('food', T.foodDecay * (p.child ? 0.8 : 1)); if (!p.child) d('drink', T.drinkDecay * (p.race === 'dwarf' ? 1 : 0.8)); else p.needs.drink = Math.max(p.needs.drink, p.needs.food);
  if (p.task?.type !== 'sleep') d('rest', T.restDecay);
  d('fun', T.funDecay * (p.traits.includes('jolly') ? 1.2 : 1));
  d('social', T.socialDecay * (p.stats.charm >= 7 ? 1.3 : p.stats.charm <= 3 ? 0.7 : 1));
  if (!p.child) d('faith', T.faithDecay * (p.stats.faith / 5));
  // safety comes back by itself when nothing threatens
  p.needs.safety = Math.min(100, p.needs.safety + 40 * days);
}

/** What a person asks for (shown on their card), from their lowest needs and their situation. */
export function wants(S, p) {
  const out = [];
  const has = k => S.rooms.some(r => r.kind === k && r.works);
  if (p.child) {
    const fam = (p.parents || []).some(id => S.people.some(q => q.id === id && !q.gone && q.bed && S.rooms.find(r => r.id === S.items.get(q.bed)?.room)?.kind === 'bedroom'));
    if (!fam) out.push({ id: 'family_room', text: 'A family bedroom to sleep in' });
    if (p.needs.food < 40 && S.stock.meals + S.stock.crops < 3) out.push({ id: 'food', text: 'Food in the stores' });
    if (!S.rooms.some(r => r.works && S.data.rooms.kinds[r.kind]?.social && r.kind !== 'tavern')) out.push({ id: 'play', text: 'A hall or dining hall to play in' });
    if (p.needs.safety < 40) out.push({ id: 'safety', text: 'To feel safe' });
    return out;
  }
  if (p.kind === KIND.CITIZEN) {
    if (!p.bed) out.push({ id: 'bed', text: S.rooms.some(r => r.kind === 'bedroom') ? 'A bed of their own' : 'A bedroom' });
    else { const it = S.items.get(p.bed), room = it && S.rooms.find(r => r.id === it.room); if (room && room.kind !== 'bedroom') out.push({ id: 'own', text: 'A bedroom of their own' }); else if (room && room.quality < 28) out.push({ id: 'better', text: 'A nicer bedroom (more furniture, light)' }); }
    if (!has('dining')) out.push({ id: 'dining', text: 'A dining hall with tables' });
    if (p.needs.drink < 40 && S.stock.drink < 3) out.push({ id: 'drink', text: 'Ale in the stores' });
    if (p.needs.food < 40 && S.stock.meals + S.stock.crops < 3) out.push({ id: 'food', text: 'Food in the stores' });
    if (p.needs.fun < 45 && !has('tavern')) out.push({ id: 'tavern', text: 'A tavern to relax in' });
    if (p.needs.faith < 40 && !has('temple')) out.push({ id: 'temple', text: 'A shrine to pray at' });
    if (p.needs.safety < 40) out.push({ id: 'safety', text: 'To feel safe (soldiers, a shut gate)' });
    if (p.needs.social < 35) out.push({ id: 'social', text: 'Someone to talk to' });
    if (p.hp < p.maxHp * 0.6 && !has('infirmary')) out.push({ id: 'infirmary', text: 'An infirmary to heal in' });
  } else if (p.kind === KIND.VISITOR) {
    if (!p.rent) out.push({ id: 'room', text: S.rooms.some(r => r.kind === 'inn') ? 'A free inn room' : 'An inn room for the night' });
    if (!has('tavern')) out.push({ id: 'tavern', text: 'A tavern with a seat' });
    if (S.stock.drink < 2) out.push({ id: 'drink', text: 'Something to drink' });
    if (!S.people.some(q => q.task?.type === 'music' && q.kind === KIND.CITIZEN)) out.push({ id: 'music', text: 'Music in the evening' });
  } else if (p.kind === KIND.MERC) {
    out.push({ id: 'wage', text: `Their wage on time (${S.T.mercWage} coins a season)` });
  }
  return out;
}
