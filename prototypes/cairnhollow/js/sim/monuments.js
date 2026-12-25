// Cairnhollow — monuments (R3d, PLAN §3). The town raises a memorial stone, a statue on a plinth, an obelisk or a
// victory cairn to remember something that happened here: its founding, someone who died, a battle won, a wedding, a
// visitor of rank. The builders put it up like furniture (data/furniture.json: monument, fame); when it stands the
// town is proud, the friends and family of whoever it remembers are comforted, and travellers stop to read it.
//   memories(S) · placeMonument(S, api, { kind, memory, cell }) · monumentRaised(S, it) · monumentGone(S, itemId) · monumentTick(S)
import { KIND } from './consts.js';
import { think } from './mind.js';
import { log, fx } from './ai.js';

const yearOf = d => Math.floor(d / 24) + 1;
const SEASON = ['spring', 'summer', 'autumn', 'winter'];
const when = d => `${SEASON[Math.floor(d / 6) % 4]} of year ${yearOf(d)}`;

/** Everything the town could raise a monument to, newest first; those already remembered are left out. */
export function memories(S) {
  const used = new Set((S.monuments || []).map(m => m.memory));
  const out = [{ id: 'founding', label: `The founding of ${S.name}`, text: `To the founders of ${S.name}, who came with a wagon and a hope.`, kind: 'founding', day: 0 }];
  for (const r of S.remembered || []) out.push({ id: `person:${r.id}`, label: `${r.name}`, text: r.how === 'battle' ? `In memory of ${r.name}, who fell defending ${S.name} in the ${when(r.day)}.` : `In memory of ${r.name}, who lived ${r.age} years and is missed.`, kind: 'person', who: r.id, day: r.day });
  for (const v of S.victories || []) out.push({ id: `victory:${v.day.toFixed(2)}`, label: v.what === 'siege warband' ? `The siege broken (${when(v.day)})` : `The ${v.what} beaten off (${when(v.day)})`, text: `Here ${S.name} stood firm against the ${v.what}, in the ${when(v.day)}.`, kind: 'victory', day: v.day });
  for (const w of S.weddings || []) out.push({ id: `wedding:${w.a}-${w.b}`, label: `The wedding of ${w.names}`, text: `For ${w.names}, wed here in the ${when(w.day)}.`, kind: 'wedding', who: [w.a, w.b], day: w.day });
  for (const h of S.honoured || []) if (h.met === h.of) out.push({ id: `visit:${h.day.toFixed(2)}`, label: `The visit of ${h.name}`, text: `Raised for the visit of ${h.name}, in the ${when(h.day)}.`, kind: 'visit', day: h.day });
  for (const a of S.artefacts || []) if (a.quality === 'legendary' && a.makerId) out.push({ id: `art:${a.id}`, label: `${a.name}, and its maker ${a.maker}`, text: `For ${a.maker}, who made ${a.name} here.`, kind: 'art', who: a.makerId, day: a.made });
  return out.filter(m => !used.has(m.id)).sort((a, b) => b.day - a.day);
}

/** A monument planned on a floor tile: the builders put it up when the stone is there. */
export function placeMonument(S, api, { kind, memory, cell }) {
  const F = S.data.furniture.items[kind];
  if (!F?.monument) return { ok: false, why: 'Not a monument' };
  const m = memories(S).find(x => x.id === memory);
  if (!m) return { ok: false, why: 'That is remembered already' };
  api._monument = true; const r = api.place({ kind, cell }); api._monument = false;
  if (!r.ok) return r;
  const it = S.items.get(S.itemAt.get(cell));
  (S.monuments ||= []).push({ id: (S.nextMon = (S.nextMon || 0) + 1), item: it.id, cell, kind, name: F.name, memory: m.id, label: m.label, text: m.text, mkind: m.kind, who: m.who ?? null, built: false, planned: S.day });
  S.dirty.items = true;
  return { ok: true, item: it.id };
}

/** The builders finished it. */
export function monumentRaised(S, it) {
  const m = (S.monuments || []).find(x => x.item === it.id); if (!m || m.built) return;
  const F = S.data.furniture.items[m.kind];
  m.built = true; m.day = S.day;
  S.fame += F.fame || 4;
  log(S, `${S.name} raised a ${F.name.toLowerCase()}: “${m.text}”`, 'good', m.cell);
  fx(S, 'joy', m.cell); S.sound.push('crowd.cheer');
  const C = S.people.filter(q => q.kind === KIND.CITIZEN && !q.gone && !q.child);
  for (const q of C) think(S, q, 'monument_raised', F.name.toLowerCase());
  const close = new Set([].concat(m.who ?? []));
  if (close.size) for (const q of C) if (close.has(q.id) || [...close].some(id => (q.rel[id]?.warmth || 0) > 25 || (q.kids || []).includes(id) || q.partner === id || q.widowed === id || (q.parents || []).includes(id))) think(S, q, 'remembered_well', m.label);
}

/** A monument taken down (its item removed). */
export function monumentGone(S, itemId) {
  const i = (S.monuments || []).findIndex(x => x.item === itemId); if (i < 0) return;
  const m = S.monuments[i]; S.monuments.splice(i, 1);
  if (m.built) { log(S, `The ${m.name.toLowerCase()} to ${m.label} was taken down.`, 'bad', m.cell); for (const q of S.people) if (q.kind === KIND.CITIZEN && !q.gone && !q.child) think(S, q, 'monument_down', m.name.toLowerCase()); }
}

/** Now and then: the town's pride in its monuments; travellers who read them think well of the place. */
export function monumentTick(S) {
  const n = (S.monuments || []).filter(m => m.built).length; if (!n) return;
  for (const q of S.people) {
    if (q.gone || q.child) continue;
    if (q.kind === KIND.CITIZEN) think(S, q, n >= 3 ? 'proud_monuments_many' : 'proud_monuments', String(n));
    else if (q.kind === KIND.VISITOR) think(S, q, 'saw_monument', S.name);
  }
}

export const monumentLite = m => ({ id: m.id, item: m.item, cell: m.cell, kind: m.kind, name: m.name, label: m.label, text: m.text, mkind: m.mkind, built: m.built, day: m.day ?? null });
