// Deepmark — act 1's quests in the classic style (round D5; data/quests.json, the granary cellar from town.json). Pure.
// The ONE reader of quests.json. A quest is offered by a person once the quest before it is rewarded, and is done when
// its goal has happened — whenever it happened (lessons rule 41: a named foe, a found item, a visit count early):
//   clear → trip.cleared[zone]   slay → trip.slain[zone]   item → trip.found[item]   free → trip.freed[captive]
// States (stored on the hero, char.dm.trip.quests[id].state, as the cellar's always were): 'active' | 'done' | 'rewarded';
// shown states add 'locked' (its `after` not rewarded yet) and 'available' (it can be taken).
//
//   questList(D, TOWN)                     → every quest in act order (the cellar first)
//   questOf(D, TOWN, id)
//   stateOf(D, TOWN, char, id)             → 'locked' | 'available' | 'active' | 'done' | 'rewarded'
//   goalMet(char, q)
//   takeQuest(D, TOWN, char, id)           → { ok, why, done }   (done: its goal had already happened)
//   refreshQuests(D, TOWN, char)           → the quests whose goal has just been met (active → done)
//   noteFound(char, itemId) / noteFreed(char, captiveId)
//   markOf(D, TOWN, char, npcId)           → '?' something to hand in to them, '!' something to take, else ''
//   placeMarks(D, TOWN, char, placeId)     → { give, hand, goal } counts for the world map
//   questLog(D, TOWN, char)                → rows for the quest log window
//   wantsItem / wantsCaptive(D, TOWN, char, zone) → the quest item / captive a place's dungeon holds for this hero, or null
import { ensureTrip } from './journey.js';

const trip = char => ensureTrip(char);

export function questList(D, TOWN) {
  const C = TOWN?.quest;
  const cellar = C ? [{ ...C, giver: 'reeve', place: 'millbridge', kind: 'clear', target: { zone: 'millbridge' } }] : [];
  return [...cellar, ...(D.quests?.quests || [])];
}
export const questOf = (D, TOWN, id) => questList(D, TOWN).find(q => q.id === id) || null;

export function goalMet(char, q) {
  const t = trip(char), T = q.target || {};
  switch (q.kind) {
    case 'clear': return !!t.cleared?.[T.zone];
    case 'slay': return !!t.slain?.[T.zone];
    case 'item': return !!t.found?.[T.item];
    case 'free': return !!t.freed?.[T.captive];
    default: return false;
  }
}

export function stateOf(D, TOWN, char, id) {
  const q = questOf(D, TOWN, id); if (!q) return 'locked';
  const s = trip(char).quests[id]?.state;
  if (s === 'active' && goalMet(char, q)) return 'done';
  if (s) return s;
  if (q.after && trip(char).quests[q.after]?.state !== 'rewarded') return 'locked';
  return 'available';
}

export function takeQuest(D, TOWN, char, id) {
  const q = questOf(D, TOWN, id);
  if (!q) return { ok: false, why: 'There is no such task.' };
  if (stateOf(D, TOWN, char, id) !== 'available') return { ok: false, why: 'You cannot take that task now.' };
  trip(char).quests[id] = { state: 'active' };
  const done = goalMet(char, q);
  if (done) trip(char).quests[id].state = 'done';
  return { ok: true, why: null, done, quest: q };
}

export function refreshQuests(D, TOWN, char) {
  const out = [];
  for (const q of questList(D, TOWN)) {
    const s = trip(char).quests[q.id];
    if (s?.state === 'active' && goalMet(char, q)) { s.state = 'done'; out.push(q); }
  }
  return out;
}

export function noteFound(char, itemId) { (trip(char).found ||= {})[itemId] = true; }
export function noteFreed(char, captiveId) { (trip(char).freed ||= {})[captiveId] = true; }

const handTo = q => q.turnIn || q.giver;
export function markOf(D, TOWN, char, npcId) {
  let give = false;
  for (const q of questList(D, TOWN)) {
    const s = stateOf(D, TOWN, char, q.id);
    if (s === 'done' && handTo(q) === npcId) return '?';
    if (s === 'available' && q.giver === npcId) give = true;
  }
  return give ? '!' : '';
}

/** Where each person stands (their quests' `place`; the reeve is in town). */
function placeOfNpc(D, TOWN, npcId) {
  if (npcId === 'reeve') return 'millbridge';
  // (round D9) anyone who stands in a town (Stonecross's marshal): that town
  for (const [id, T] of Object.entries(TOWN || {})) if (Array.isArray(T?.people) && T.people.some(p => p.id === npcId)) return id;
  return questList(D, TOWN).find(q => q.giver === npcId)?.place || null;
}
export function placeMarks(D, TOWN, char, placeId) {
  const out = { give: 0, hand: 0, goal: 0 };
  for (const q of questList(D, TOWN)) {
    const s = stateOf(D, TOWN, char, q.id);
    if (s === 'available' && q.place === placeId) out.give++;
    if (s === 'done' && placeOfNpc(D, TOWN, handTo(q)) === placeId) out.hand++;
    if (s === 'active' && q.target?.zone === placeId) out.goal++;
  }
  return out;
}

export function questLog(D, TOWN, char) {
  return questList(D, TOWN).map(q => ({ q, state: stateOf(D, TOWN, char, q.id), giverPlace: q.place, handTo: handTo(q), handPlace: placeOfNpc(D, TOWN, handTo(q)) }))
    .filter(r => r.state !== 'locked');
}

/** The quest item this place's dungeon holds for the hero (an `item` quest not yet found; taken or not — rule 41). */
export function wantsItem(D, TOWN, char, zone) {
  const q = questList(D, TOWN).find(x => x.kind === 'item' && x.target?.zone === zone && !trip(char).found?.[x.target.item] && stateOf(D, TOWN, char, x.id) !== 'locked');
  return q ? { quest: q, item: q.item } : null;
}
/** The captive waiting in this place's dungeon (a `free` quest not yet done; taken or not). */
export function wantsCaptive(D, TOWN, char, zone) {
  const q = questList(D, TOWN).find(x => x.kind === 'free' && x.target?.zone === zone && !trip(char).freed?.[x.target.captive] && stateOf(D, TOWN, char, x.id) !== 'locked');
  return q ? { quest: q, captive: q.captive } : null;
}
