// Cairnhollow — named artefacts and heirlooms (R3b, PLAN §3). A skilled crafter or smith sometimes makes a masterwork
// with a name in their own tongue. Its maker carries it; it helps whoever carries it (data/artefacts.json: weapons in a
// fight, armour, tools, instruments, treasures for the heart); it gathers a story; when its keeper dies or goes to kin it
// passes to their child, partner or closest friend; an unhappy keeper who leaves the town takes it with them. The player
// can give one to anyone, or put it on show in the hall for the whole town to be proud of.
//   maybeMasterwork(S, p, job) · makeArtefact(S, opts) · artefactOf(S, p) · settleArtefacts(S) · inherit(S, art, from)
//   giveArtefact(S, art, to) · showArtefact(S, art) · tell(S, art, text) · artLite(S, art) · BONUS
import { KIND } from './consts.js';
import { hash, makeRng } from './rng.js';
import { think } from './mind.js';
import { log, fx } from './ai.js';

const A = S => S.data.artefacts || { chance: { base: 0, perSkill: 0, minSkill: 99 }, kinds: { craft: [], smith: [] }, materials: { craft: [], smith: [] }, quality: [{ id: 'fine', word: 'fine', min: 0 }], fallback: { words: ['Brakkor'], glosses: ['stone'] } };
export const artefactOf = (S, p) => p?.heirloom ? (S.artefacts || []).find(a => a.id === p.heirloom) : null;
const live = (S, id) => S.people.find(q => q.id === id && !q.gone);
const cap = s => s[0].toUpperCase() + s.slice(1);

/** What carrying it does, in words (for cards) and in numbers (for the sim). */
export const BONUS = {
  weapon: { text: '+2 to hit and to damage in a fight' },
  armour: { text: '+8 health' },
  tool: { text: k => `${cap(k.skill)} 15% faster` },
  instrument: { text: '+2 music; a better evening for listeners' },
  treasure: { text: 'A happier keeper (+3 more mood)' },
};
export const bonusText = a => { const b = BONUS[a.type]?.text; return typeof b === 'function' ? b(a) : b || ''; };

/** A name in the maker's tongue (Name Forge when there is one) and what it means. */
function nameFor(S, race, seed) {
  const D = A(S), bad = new RegExp(D.gentleGloss || 'blood', 'i');
  const gen = S.data.names?.object;
  if (gen) for (let k = 0; k < 12; k++) {
    const r = gen(race, seed + k * 7919);
    if (r && r.word && !/\s/.test(r.word) && r.word.length >= 3 && r.gloss && !bad.test(r.gloss) && !S.data.names.banned?.test(r.word)) return { word: r.word, gloss: r.gloss };
  }
  const rr = makeRng(seed);
  return { word: rr.pick(D.fallback.words), gloss: rr.pick(D.fallback.glosses) };
}

/** A new artefact. opts: { maker (person), job: 'craft'|'smith', kind?, material?, quality?, owner?, gift? (from a visitor) } */
export function makeArtefact(S, { maker = null, job = 'craft', kind = null, material = null, skill = 6, owner, from = null } = {}) {
  const D = A(S), r = S.rng;
  const k = kind ? D.kinds[job].find(x => x.kind === kind) || D.kinds[job][0] : r.pick(D.kinds[job]);
  // the finest material the stores can spare (gold and gems are used up)
  let mat = material ? D.materials[job].find(m => m.id === material) : null;
  if (!mat) {
    const rich = D.materials[job].filter(m => m.uses && (S.stock[m.from] || 0) >= m.uses);
    mat = rich.length && r.chance(0.6) ? r.pick(rich) : r.pick(D.materials[job].filter(m => !m.uses));
    if (mat.uses) S.stock[mat.from] -= mat.uses;
  }
  const qv = skill + r.range(-0.5, 1.5);
  const q = [...D.quality].reverse().find(x => qv >= x.min) || D.quality[0];
  const race = maker?.race || S.race;
  const nm = nameFor(S, race, hash(S.seed, 'art', (S.nextArt || 0) + 1, Math.floor(S.day * 100)));
  const art = {
    id: ++S.nextArt, name: nm.word, gloss: nm.gloss, kind: k.kind, type: k.type, skill: k.skill || null, material: mat.word,
    quality: q.id, qualityWord: q.word, value: Math.round((q.id === 'legendary' ? 60 : q.id === 'masterwork' ? 30 : 15) * (mat.value || 1)),
    maker: maker ? maker.name : from || 'an unknown hand', makerId: maker?.id || 0, race, made: S.day,
    owner: owner ?? maker?.id ?? 0, shown: false, story: [], lost: false,
  };
  art.called = `${art.name}, ${/^[aeiou]/i.test(art.qualityWord) ? 'an' : 'a'} ${art.qualityWord} ${art.material} ${art.kind}`;
  (S.artefacts ||= []).push(art);
  tell(S, art, maker ? `Made by ${maker.short} in ${S.name}. Its name means “${nm.gloss}”.` : `Brought by ${from}. Its name means “${nm.gloss}”.`);
  const o = live(S, art.owner); if (o) { o.heirloom = art.id; applyBonus(S, o, art, true); }
  S.dirty.arts = true;
  return art;
}

/** After a finished craft / forge job: maybe a masterwork. */
export function maybeMasterwork(S, p, job) {
  const D = A(S), sk = p.skills.crafting || 0;
  if (sk < D.chance.minSkill || p.heirloom && S.rng.chance(0.5)) return null;
  const silver = job === 'smith' && (S.stock.deepsilver || 0) > 0 ? 3 : 1;   // deepsilver in the stores: the smith's best work
  if (!S.rng.chance((D.chance.base + (sk - D.chance.minSkill) * D.chance.perSkill) * silver)) return null;
  const keeper = p.heirloom ? 0 : p.id;   // one each: a second goes on show
  const art = makeArtefact(S, { maker: p, job, skill: sk, owner: keeper });
  if (!keeper) { art.shown = true; tell(S, art, 'Put on show in the hall: its maker already carries one.'); }
  think(S, p, 'made_masterwork', art.name);
  for (const q of S.people) if (q !== p && q.kind === KIND.CITIZEN && !q.gone && !q.child) think(S, q, 'saw_masterwork', art.name);
  S.fame += art.quality === 'legendary' ? 6 : art.quality === 'masterwork' ? 3 : 1;
  log(S, `${p.short} made ${art.called}!`, 'good', p.cell, p.id);
  fx(S, 'joy', p.cell, { who: p.id }); S.sound.push('crowd.cheer');
  return art;
}

export function tell(S, art, text) { art.story.push({ day: S.day, text }); if (art.story.length > 10) art.story.splice(1, 1); S.dirty.arts = true; }

/** The keeper's bonus on or off (armour adds health; the rest is read where it is used). */
function applyBonus(S, p, art, on) {
  if (art.type === 'armour') { const d = on ? 8 : -8; p.maxHp += d; p.hp = Math.max(1, Math.min(p.maxHp, p.hp + d)); }
  if (art.type === 'instrument') p.skills.music = Math.max(0, Math.min(12, p.skills.music + (on ? 2 : -2)));
}
function setOwner(S, art, to) {
  const was = live(S, art.owner); if (was && was.heirloom === art.id) { was.heirloom = 0; applyBonus(S, was, art, false); }
  art.owner = to ? to.id : 0; art.shown = !to;
  if (to) { to.heirloom = art.id; applyBonus(S, to, art, true); }
  S.dirty.arts = true;
}

/** Who inherits: a child (grown first), the partner, then the closest friend in town. */
export function heirOf(S, from) {
  const C = S.people.filter(q => q.kind === KIND.CITIZEN && !q.gone && !q.leaving && q !== from && !q.heirloom);
  const kids = C.filter(q => (from.kids || []).includes(q.id)).sort((a, b) => (a.child - b.child) || b.age - a.age);
  if (kids.length) return [kids[0], 'child'];
  const partner = C.find(q => q.id === from.partner || q.id === from.widowed);
  if (partner) return [partner, 'partner'];
  const friend = C.filter(q => (from.rel?.[q.id]?.warmth || 0) > 20).sort((a, b) => (from.rel[b.id].warmth) - (from.rel[a.id].warmth))[0];
  if (friend) return [friend, 'friend'];
  return [null, 'hall'];
}
export function inherit(S, art, from) {
  const [heir, how] = heirOf(S, from);
  const what = how === 'child' ? `${from.short}'s ${heir.sex === 'female' ? 'daughter' : 'son'}` : how === 'partner' ? `${from.short}'s partner` : how === 'friend' ? `${from.short}'s friend` : '';
  setOwner(S, art, heir);
  if (heir) { tell(S, art, `Passed to ${heir.short}, ${what}, when ${from.short} ${from.dead ? 'died' : 'left for kin'}.`); think(S, heir, 'inherited', art.name); log(S, `${art.name} passed to ${heir.short}, ${what}.`, 'info', heir.cell, heir.id); }
  else { tell(S, art, `Put on show in the hall when ${from.short} ${from.dead ? 'died' : 'left for kin'}.`); log(S, `${art.name} is on show in the hall now, in memory of ${from.short}.`, 'info'); }
}

/** Artefacts on show each take a built stand that suits them: a display case for treasures and instruments, a weapon
 * rack for weapons and tools, an armour stand for armour (any free stand when none suits). The rest wait in the stores. */
export const STAND_FOR = { treasure: 'treasure', instrument: 'treasure', weapon: 'weapon', tool: 'weapon', armour: 'armour' };
export function placeOnStands(S) {
  const F = S.data.furniture.items;
  const stands = [...S.items.values()].filter(it => it.built && F[it.kind]?.display);
  const free = new Set(stands.map(it => it.id));
  const arts = (S.artefacts || []).filter(a => a.shown && !a.lost);
  // keep those already standing (their stand still there)
  for (const a of arts) { if (a.stand && free.has(a.stand)) free.delete(a.stand); else a.stand = 0; }
  for (const a of arts.filter(x => !x.stand).sort((x, y) => y.value - x.value)) {
    const want = STAND_FOR[a.type];
    const pick = stands.find(it => free.has(it.id) && F[it.kind].display === want) || stands.find(it => free.has(it.id));
    if (pick) { a.stand = pick.id; free.delete(pick.id); S.dirty.arts = true; }
  }
  for (const a of S.artefacts || []) if ((!a.shown || a.lost) && a.stand) { a.stand = 0; S.dirty.arts = true; }
}

/** Now and then: artefacts whose keeper has gone find a new home (or leave with them). */
export function settleArtefacts(S) {
  for (const art of S.artefacts || []) {
    if (art.lost || !art.owner) continue;
    const p = S.people.find(q => q.id === art.owner);
    if (p && !p.gone && !p.leaving) continue;
    if (p && (p.dead || p.retired)) { inherit(S, art, p); continue; }
    if (p && p.leaving) {   // an unhappy keeper takes it away
      art.lost = true; art.owner = 0; p.heirloom = 0; tell(S, art, `Taken away by ${p.short} when they left ${S.name}.`);
      log(S, `${p.short} took ${art.name} with them.`, 'bad', p.cell, p.id); S.dirty.arts = true; continue;
    }
    // the keeper is not in the town at all any more (an old save): on show
    setOwner(S, art, null); tell(S, art, 'Put on show in the hall.');
  }
  // the hall's pride: things on show cheer the whole town (and a keeper is proud of theirs)
  placeOnStands(S);
  const shown = (S.artefacts || []).filter(a => a.shown && !a.lost && a.stand);
  const hall = shown.length > 0;
  if (shown.length) for (const q of S.people) if (q.kind === KIND.VISITOR && !q.gone && q.cell >= 0) think(S, q, 'saw_treasures', String(shown.length));
  for (const q of S.people) {
    if (q.kind !== KIND.CITIZEN || q.gone || q.child) continue;
    if (shown.length && hall) think(S, q, 'treasures_on_show', String(shown.length));
    const a = artefactOf(S, q); if (a) think(S, q, a.type === 'treasure' ? 'treasures_own' : 'carries_artefact', a.name);
  }
}

export function giveArtefact(S, art, to) {
  if (!art || art.lost) return { ok: false, why: 'That is not in the town' };
  if (!to || to.kind !== KIND.CITIZEN || to.gone) return { ok: false, why: 'Only townsfolk can keep it' };
  if (to.heirloom && to.heirloom !== art.id) return { ok: false, why: `${to.short} already carries ${artefactOf(S, to)?.name}` };
  if (art.owner === to.id) return { ok: false, why: 'They already have it' };
  const was = live(S, art.owner);
  setOwner(S, art, to);
  tell(S, art, `Given to ${to.short}${was ? ` (from ${was.short})` : ' from the hall'}.`);
  think(S, to, 'given_artefact', art.name);
  if (was) think(S, was, 'gave_away', art.name);
  log(S, `${to.short} now keeps ${art.name}.`, 'good', to.cell, to.id);
  return { ok: true };
}
export function showArtefact(S, art) {
  if (!art || art.lost) return { ok: false, why: 'That is not in the town' };
  if (art.shown) return { ok: false, why: 'It is on show already' };
  const was = live(S, art.owner);
  setOwner(S, art, null);
  tell(S, art, `Put on show in the hall${was ? ` by ${was.short}` : ''}.`);
  if (was) think(S, was, 'gave_to_hall', art.name);
  return { ok: true };
}

/** For the page: everything the Treasures list and a card show. */
export function artLite(S, a) {
  const o = S.people.find(q => q.id === a.owner);
  return { id: a.id, name: a.name, called: a.called, gloss: a.gloss, kind: a.kind, type: a.type, material: a.material, quality: a.quality, qualityWord: a.qualityWord, value: a.value,
    maker: a.maker, makerId: a.makerId, owner: o && !o.gone ? o.id : 0, ownerName: o && !o.gone ? o.short : '', shown: a.shown, stand: a.stand || 0, standCell: a.stand ? S.items.get(a.stand)?.cell ?? -1 : -1, lost: a.lost, bonus: bonusText(a), story: a.story, made: a.made };
}
