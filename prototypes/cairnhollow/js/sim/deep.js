// Cairnhollow — the Deep Hall (R4b, PLAN §3). Under the west of the mountain, on the cavern level, lies a hall of the
// old kings no one has walked in a thousand years: dressed ancient stone, rows of pillars, tombs and statues, braziers
// still burning with cold fire, deepsilver seams in the rock around it, and a sealed vault.
//   planDeep(g, seed)                  world generation (called last by generateWorld, its own random numbers)
//   furnishDeep(S, addItem)            a new game: the hall's statues, tombs, braziers; the vault's gold and throne
//   deepBreach(S, c, p)                a dig opened the hall (or its ancient stone): the story card
//   wakeGuardians(S) · openVault(S) · claimVault(S)
import { W, D, M, S as ST, KIND, xOf, yOf, zOf, idx } from './consts.js';
import { makeRng, hash } from './rng.js';
import { makePerson } from './people.js';
import { log, fx } from './ai.js';
import { think } from './mind.js';

export { planDeep } from './deepgen.js';

/** A new game: what has waited in the hall all this time. */
export function furnishDeep(S, addItem) {
  const d = S.g.spots.deep; if (!d) return;
  const at = (dx, dz) => idx(d.x0 + dx, d.y, d.z0 + dz);
  const put = (kind, c) => { if (!S.g.mat[c] && !S.itemAt.has(c)) addItem(kind, c, true); };
  put('statue', at(0, 0)); put('statue', at(8, 0)); put('statue', at(0, 5)); put('statue', at(8, 5));
  put('sarcophagus', at(3, 2)); put('sarcophagus', at(5, 3));
  put('brazier', at(1, 2)); put('brazier', at(7, 3)); put('urn', at(4, 0)); put('urn', at(4, 5)); put('banner', at(0, 3));
  for (const [k, dx, dz] of [['chest_gold', 10, 1], ['chest_gold', 13, 1], ['gold_pile', 11, 3], ['throne', 13, 2]]) put(k, at(dx, dz));
}

/** Did this dig open the hall? (ancient stone dug, or open hall beside it) */
export function deepBreach(S, c, mat, p, raise) {
  if (S.deepOpen) return false;
  const d = S.g.spots.deep; if (!d) return false;
  const inHall = new Set(d.hall);
  const L = W * D, around = [1, -1, W, -W, L, -L];
  if (!around.some(k => inHall.has(c + k) && !S.g.mat[c + k])) {
    if (mat === M.ANCIENT && !S.deepSeen) { S.deepSeen = true; log(S, `${p?.short || 'A miner'} struck stone that was cut and dressed by hands long gone.`, 'warn', c); }
    return false;
  }
  S.deepOpen = true;
  log(S, 'The miners broke into a hall under the mountain: pillars, tombs, and cold fire still burning.', 'warn', c);
  raise(S, 'deep', { a: p || null, breach: [c], n: S.mode === 'calm' ? 3 : 4 });
  return true;
}

const GUARD = [['skeleton_warrior', 'Restless guard'], ['skeleton_archer', 'Restless guard']];
/** The hall's guardians rise among the tombs. */
export function wakeGuardians(S, n) {
  const d = S.g.spots.deep; if (!d) return [];
  const spots = d.hall.filter(c => !S.g.mat[c] && !S.itemAt.has(c));
  const out = [];
  for (let k = 0; k < n; k++) {
    const p = makePerson(S.data, { seed: hash(S.seed, 'restless', S.nextId + 1), race: 'human', kind: KIND.LURKER, id: ++S.nextId });
    [p.model, p.name] = GUARD[k % 2]; p.short = p.name; p.deep = true;
    p.skills.fighting = S.rng.int(4, 6) + (S.mode === 'normal' ? 1 : 0); p.hp = p.maxHp = 26;
    p.cell = spots[(k * 7) % spots.length]; p.from = p.cell;
    S.people.push(p); out.push(p);
  }
  S.threat = true;
  log(S, `${n} of the hall's old guards rise from among the tombs!`, 'fight', out[0]?.cell ?? -1);
  S.sound.push('arena.horn');
  return out;
}

/** Break the vault's seal: its warden wakes; beating it opens the old kings' treasure. */
export function openVault(S, api) {
  const d = S.g.spots.deep; if (!d) return { ok: false, why: 'No vault here' };
  if (!S.deepOpen) return { ok: false, why: 'Nobody has found the way in yet' };
  if (S.g.vaultOpen) return { ok: false, why: 'The vault is open already' };
  if (S.people.some(p => p.deep && !p.gone && !p.warden)) return { ok: false, why: 'The hall\'s guards still stand' };
  S.g.vaultOpen = true; S.dirty.cells.add(d.door);
  fx(S, 'collapse', d.door); S.sound.push('quake.rumble');
  const p = makePerson(S.data, { seed: hash(S.seed, 'warden'), race: 'human', kind: KIND.LURKER, id: ++S.nextId });
  p.model = 'ogre'; p.name = p.short = 'The Deep Warden'; p.deep = true; p.warden = true;
  p.skills.fighting = S.mode === 'normal' ? 8 : 6; p.hp = p.maxHp = S.mode === 'normal' ? 80 : 60;
  p.cell = d.vault[Math.floor(d.vault.length / 2)]; p.from = p.cell;
  S.people.push(p); S.threat = true;
  log(S, 'The seal breaks. Something huge stirs in the vault: the Deep Warden!', 'fight', d.door);
  void api;
  return { ok: true };
}

/** The Warden has fallen: the old kings' treasure is the town's. */
export function claimVault(S) {
  if (S.vaultClaimed) return;
  S.vaultClaimed = true;
  S.stock.gold += 20; S.stock.gems += 8; S.fame += 12;
  const from = 'the old kings under the mountain';
  for (const [job, kind, material] of [['gift', 'crown', 'gilded'], ['smith', 'warhammer', 'deepsilver']]) { const a = S.makeArtefact({ job, kind, material, skill: 10, owner: 0, from }); a.shown = true; }
  for (const q of S.people) if (q.kind === KIND.CITIZEN && !q.gone && !q.child) think(S, q, 'deep_treasure');
  (S.victories ||= []).push({ day: S.day, what: 'Deep Warden' });
  log(S, 'The Deep Warden has fallen! The old kings\' vault gives up 20 gold, 8 gems, a crown and a deepsilver warhammer.', 'good');
  S.sound.push('victory.horn');
}
export const isDeepCell = (S, c) => !!S.g.spots.deep && (S.g.spots.deep.hall.includes(c) || S.g.spots.deep.vault.includes(c));
void xOf; void yOf; void zOf;
