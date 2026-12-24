// Deepmark — "what now, and which way?" (round D14, fresh eyes: a new hero woke in Millbridge beside a well, was told once
// that "Reeve Aldous by the well has work", and the reeve stood 33 m away at ANOTHER well, off the screen; once the line had
// faded nothing on the screen said what to do or where. Lessons rule 67: every objective shows where it is, on the screen
// and off it.) Pure: the one place that decides the hero's next step from the quests and the road; the HUD's guide line
// and its pointer (js/client/guide.js) only draw it.
//
//   nextStep(D, TOWN, char, here, { npcName }) → { kind, text, to, quest } | null       (npcName: id → a person's name)
//     here: { kind: 'town' | 'fields' | 'dungeon', id (the town's or the zone's id; a dungeon: whose it is), deep, cleared, barred,
//             npcs: [{ id, name, x, z }], spots: [{ id, name, x, z }], start: { x, z } }
//     kind: 'hand' (tell someone it is done) | 'goal' (a taken quest's work) | 'take' (someone has work) | 'road' (go on)
//     to:   { x, z, name } in THIS place — the person, the door, the road's end — or null when there is nothing to point at
//           (inside a dungeon: finding the way is the game)
import { questList, stateOf } from './quests.js';
import { placeOf, hubOf, zoneState, clearedOf } from './zones.js';

const handTo = q => q.turnIn || q.giver;
/** Where a person stands: a town's people are that town's; a camp's is their quests' place. */
function npcPlace(D, TOWN, npcId) {
  if (npcId === 'reeve') return 'millbridge';
  for (const [id, T] of Object.entries(TOWN || {})) if (Array.isArray(T?.people) && T.people.some(p => p.id === npcId)) return id;
  return questList(D, TOWN).find(q => q.giver === npcId)?.place || null;
}
/** Places along the road, in order: each act's town, then its zones (Millbridge 0, the Mill Fields 1, …). */
export function roadOrder(D) {
  const out = [];
  for (const act of D.world.acts) { if (act.hub) out.push(act.hub.id); for (const z of act.zones || []) out.push(z.id); }
  return out;
}
const isWay = s => /^(west|east|road)$/.test(s.id);
const isDoor = s => !isWay(s) && !/^(waystone|stash|board)$/.test(s.id);
/** The end of this place that leads towards `placeId` (east = further along the road), or null. */
function wayTo(D, here, placeId) {
  const L = roadOrder(D), a = L.indexOf(here.id), b = L.indexOf(placeId);
  if (a < 0 || b < 0 || a === b) return null;
  const want = b > a ? ['east', 'road'] : ['west'];
  const sp = (here.spots || []).find(s => want.includes(s.id));
  return sp ? { x: sp.x, z: sp.z, name: sp.name } : null;
}
const nameOf = (D, id) => placeOf(D, id)?.name || hubOf(D, id)?.name || id;
const lc = s => String(s || '').replace(/^The /, 'the ');

export function nextStep(D, TOWN, char, here, { npcName = () => null } = {}) {
  if (!char || !here || here.deep) return null;
  const Q = questList(D, TOWN).map(q => ({ q, s: stateOf(D, TOWN, char, q.id) }));
  const person = id => (here.npcs || []).find(n => n.id === id) || null;
  const inDungeon = here.kind === 'dungeon';

  // inside a dungeon: its own work first
  if (inDungeon) {
    const mine = Q.find(r => r.s === 'active' && r.q.target?.zone === here.id);
    if (here.cleared) return { kind: 'road', text: 'Its master is beaten. Take what fell, then leave by the way in.', to: here.start ? { x: here.start.x, z: here.start.z, name: 'The way out' } : null, quest: mine?.q || null };
    // (a clearing's goal is written for the road there — "the cellar under the old granary across the bridge" — so down here it is said plainly)
    if (mine && mine.q.kind !== 'clear') return { kind: 'goal', text: mine.q.goal, to: null, quest: mine.q };
    // (round D16) the master's hall is shut behind a gate: before the hero has stood at it the words only hint; once he has,
    // the arrow shows its lever (the one arrow inside a dungeon: a lever in a dark side room is not "finding the way")
    if (here.barred) {
      const nm = lc(here.name || 'this place');
      return here.barred.seen
        ? { kind: 'goal', text: 'The gate is shut. Find its lever: walk up to it and it is pulled.', to: { x: here.barred.lever.x, z: here.barred.lever.z, name: 'The lever' }, quest: mine?.q || null }
        : { kind: 'goal', text: `Fight down to the master of ${nm}. A lever in a side room opens his gate.`, to: null, quest: mine?.q || null };
    }
    return { kind: 'goal', text: `Fight down to the master of ${lc(here.name || 'this place')}.`, to: null, quest: mine?.q || null };
  }
  // 1. something to hand in
  for (const r of Q) {
    if (r.s !== 'done') continue;
    const who = handTo(r.q), p = person(who), at = npcPlace(D, TOWN, who);
    if (p) return { kind: 'hand', text: `${r.q.name}: done. Tell ${p.name}.`, to: { x: p.x, z: p.z, name: p.name }, quest: r.q };
    return { kind: 'hand', text: `${r.q.name}: done. Tell ${npcName(who) || 'the one who asked'} in ${nameOf(D, at)}.`, to: wayTo(D, here, at), quest: r.q };
  }
  // 2. a taken quest: its place, or the way there
  for (const r of Q) {
    if (r.s !== 'active') continue;
    const zone = r.q.target?.zone;
    if (zone === here.id) {
      // here: a clearing goes down this place's door; the rest happen out in the open (the named foe) or below (an item, a captive)
      const door = (here.spots || []).find(isDoor);
      const below = r.q.kind === 'clear' || r.q.kind === 'item' || r.q.kind === 'free';
      return { kind: 'goal', text: r.q.goal, to: below && door ? { x: door.x, z: door.z, name: door.name } : null, quest: r.q };
    }
    const st = zone ? zoneState(D, char, zone) : { state: 'open' };
    if (st.state !== 'open') continue;                       // its place is not open yet: another step comes first
    return { kind: 'goal', text: r.q.goal, to: wayTo(D, here, zone), quest: r.q };
  }
  // 3. somebody here has work
  for (const r of Q) {
    if (r.s !== 'available') continue;
    const p = person(r.q.giver);
    if (p) return { kind: 'take', text: `${p.name} has work for you.`, to: { x: p.x, z: p.z, name: p.name }, quest: r.q };
  }
  // 4. the road goes on: the first open place from here on whose dungeon is not cleared yet (never back to one skipped long ago)
  const cleared = clearedOf(char), order = roadOrder(D);
  for (const id of order.slice(Math.max(0, order.indexOf(here.id)))) {
    const P = placeOf(D, id); if (!P || !(P.dungeons || []).length || cleared[id]) continue;
    if (zoneState(D, char, id).state !== 'open') break;
    const dn = P.dungeons[0].name || 'its dungeon';
    if (id === here.id) { const door = (here.spots || []).find(isDoor); return { kind: 'road', text: `${dn} is not cleared yet.`, to: door ? { x: door.x, z: door.z, name: door.name } : null, quest: null }; }
    return { kind: 'road', text: `The road goes on: ${lc(P.name)}.`, to: wayTo(D, here, id), quest: null };
  }
  // 5. somebody elsewhere has work (nothing nearer to do)
  for (const r of Q) {
    if (r.s !== 'available') continue;
    const at = r.q.place; if (!at || zoneState(D, char, at).state !== 'open') continue;
    return { kind: 'take', text: `${npcName(r.q.giver) || 'Someone'} in ${nameOf(D, at)} has work for you.`, to: wayTo(D, here, at), quest: r.q };
  }
  return null;
}

