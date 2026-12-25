// Cairnhollow — the town over years (R3a, PLAN §3). A year is four seasons (24 days).
//   Married couples have children (a couple of two women or two men takes in a foundling from the road).
//   Children grow up in a year and a half: they play, follow a parent about and learn that parent's trade, and when they
//   come of age they take up the work they learned. Everyone grows a year older each spring.
//   Elders work a little slower and their stories cheer the young. In the end they pass away peacefully (normal), or, on
//   calm (where nobody dies), they go to spend their last years with kin on the road.
//   LIFE(S, race) · isElder(S, p) · lifeDay(S, api) · lifeSeason(S, api) · newYear(S, api) · ageText(S, p)
import { KIND, SKILLS } from './consts.js';
import { makePerson, jobOf } from './people.js';
import { hash, makeRng } from './rng.js';
import { think } from './mind.js';
import { log, fx } from './ai.js';

export const DAYS_PER_YEAR = 24;
/** How long a childhood takes, in game days (the same for every people: the valley's years run quickly for the young). */
export const GROW_DAYS = 36;
const DEFAULT_LIFE = { adult: 18, elder: 60, span: 25, fertile: [18, 46], births: 1 };
export function LIFE(S, race) { return { ...DEFAULT_LIFE, ...(S.data.races.races[race]?.life || {}) }; }
export const isElder = (S, p) => !p.child && p.age >= LIFE(S, p.race).elder;
const citizens = S => S.people.filter(p => p.kind === KIND.CITIZEN && !p.gone && !p.leaving);
const familyOf = p => p.name.split(' ').slice(1).join(' ');

/** "7 years, a child" · "64 years, an elder" — for cards and lists. */
export function ageText(S, p) {
  if (p.child) return `${Math.max(1, Math.round(p.age))} years, a child (grown in ${Math.max(1, Math.ceil((1 - p.grow) * GROW_DAYS))} days)`;
  return `${Math.round(p.age)} years${isElder(S, p) ? ', an elder' : ''}`;
}

/** A child's body: small at first, the race's full size when grown. */
export function childScale(S, p) {
  const [h, w] = S.data.races.races[p.race]?.body || [1, 1];
  const g = Math.max(0, Math.min(1, p.grow));
  return [+(h * (0.52 + 0.48 * g)).toFixed(3), +(w * (0.78 + 0.22 * g)).toFixed(3)];
}

/** A new child of two parents (or of one, for a foundling): looks and nature from them, a name in their family. */
export function makeChild(S, a, b, { foundling = false } = {}) {
  const race = foundling ? (S.rng.chance(0.7) ? a.race : S.rng.pick(['human', 'dwarf', 'elf'])) : a.race;
  const seed = hash(S.seed, 'child', S.nextId + 1, Math.floor(S.day * 10));
  const r = makeRng(seed);
  const mother = [a, b].find(p => p?.sex === 'female') || a;
  const c = makePerson(S.data, { seed, race, kind: KIND.CITIZEN, id: ++S.nextId, names: S.data.names, adult: false });
  if (!foundling) {
    // the family's name: "son of Egil" style names follow the father (or the first parent) by the child's sex; a
    // family name ("Grudgebearer", "of the Deep Hall", "Miller") passes down as it is
    const father = [a, b].find(p => p?.sex === 'male') || a;
    const from = r.chance(0.5) ? a : b, tail = familyOf(from) || familyOf(a);
    if (/^(son|daughter) of /i.test(tail)) c.name = `${c.short} ${c.sex === 'female' ? 'daughter' : 'son'} of ${father.short}`;
    else if (tail) c.name = `${c.short} ${tail}`;
    // looks from one parent or the other
    const pa = () => (r.chance(0.5) ? a : b).look;
    c.look.skin = pa().skin; c.look.hair.color = pa().hair.color; c.look.face.eyeColor = pa().face.eyeColor;
    // nature: between the two, with a little of their own
    for (const s of Object.keys(c.stats)) c.stats[s] = Math.max(1, Math.min(10, Math.round((a.stats[s] + b.stats[s]) / 2 + r.int(-2, 2))));
  }
  c.look.face.beard = 'none'; c.look.face.age = 'none'; c.look.face.marks = [];
  c.age = foundling ? r.int(2, 5) * LIFE(S, race).adult / 18 : 0;
  c.child = true; c.grow = foundling ? c.age / LIFE(S, race).adult : 0;
  for (const s of SKILLS) c.skills[s] = Math.min(c.skills[s], 1);
  c.parents = [a.id, b?.id].filter(Boolean);
  c.mentor = (r.chance(0.5) || !b ? a : b).id;   // the parent they follow about and learn from
  c.job = 'villager'; c.born = S.day; c.bornDay = S.day;
  c.look.scale = childScale(S, c);
  c.origin = foundling ? S.rng.pick(S.data.talk.homes) : S.name;
  c.cell = mother.cell; c.from = c.cell;
  c.needs = { ...c.needs, food: 90, drink: 90, rest: 90, fun: 80, social: 80 };
  for (const p of [a, b].filter(Boolean)) { (p.kids ||= []).push(c.id); p.rel[c.id] = { warmth: 70, talks: 0, love: 0 }; c.rel[p.id] = { warmth: 70, talks: 0, love: 0 }; }
  for (const q of citizens(S)) if (!c.rel[q.id]) { c.rel[q.id] = { warmth: 5, talks: 0, love: 0 }; q.rel[c.id] ||= { warmth: 5, talks: 0, love: 0 }; }
  S.people.push(c);
  S.stats.born = (S.stats.born || 0) + 1;
  return c;
}

/** Each season: married couples at home may have a child. */
export function lifeSeason(S) {
  const C = citizens(S);
  if (S.stock.meals + S.stock.crops < 10) return [];
  const born = [];
  const seen = new Set();
  for (const a of C) {
    if (!a.married || !a.partner || seen.has(a.id) || a.child) continue;
    const b = C.find(q => q.id === a.partner); if (!b) continue;
    seen.add(a.id); seen.add(b.id);
    const L = LIFE(S, a.race), kids = (a.kids || []).filter(id => S.people.some(q => q.id === id && !q.gone && q.child)).length;
    if (kids >= 2) continue;
    const together = a.sex !== b.sex && a.race === b.race;
    const mother = together ? (a.sex === 'female' ? a : b) : null;
    if (mother && (mother.age < L.fertile[0] || mother.age > L.fertile[1])) continue;
    if (!a.bed && !b.bed) continue;   // a home first
    const chance = (together ? 0.34 : 0.18) * (L.births ?? 1) * (S.mode === 'calm' ? 1.1 : 1);
    if (!S.rng.chance(chance)) continue;
    const c = makeChild(S, a, b, { foundling: !together });
    const what = c.sex === 'female' ? 'daughter' : 'son';
    if (together) log(S, `${a.short} and ${b.short} have a ${what}: ${c.short}.`, 'good', c.cell, c.id);
    else log(S, `${a.short} and ${b.short} took in ${c.short}, a ${c.sex === 'female' ? 'girl' : 'boy'} found alone on the road from ${c.origin}.`, 'good', c.cell, c.id);
    think(S, a, 'new_child', c.short); think(S, b, 'new_child', c.short);
    for (const q of C) if (q !== a && q !== b) think(S, q, 'baby_born', c.short);
    fx(S, 'joy', c.cell, { who: c.id }); S.sound.push('crowd.cheer');
    born.push(c);
  }
  return born;
}

/** Each day: children grow and learn; one may come of age. */
export function lifeDay(S) {
  const out = [];
  for (const c of S.people) {
    if (!c.child || c.gone) continue;
    const L = LIFE(S, c.race);
    c.grow = Math.min(1, c.grow + 1 / GROW_DAYS);
    c.age = Math.max(c.age, Math.round(c.grow * L.adult * 10) / 10);
    c.look.scale = childScale(S, c);
    // they learn the trade of the parent they follow (or, with them gone, of whoever is best at something)
    const m = S.people.find(q => q.id === c.mentor && !q.gone);
    if (m) { const best = SKILLS.reduce((x, s) => (m.skills[s] > m.skills[x] ? s : x), SKILLS[0]); c.skills[best] = Math.min(9, c.skills[best] + 0.16 + m.skills[best] * 0.012); c.learns = best; }
    const s2 = S.rng.pick(SKILLS); c.skills[s2] = Math.min(6, c.skills[s2] + 0.05);
    if (c.grow >= 1) { comeOfAge(S, c); out.push(c); }
  }
  return out;
}
export function comeOfAge(S, c) {
  const L = LIFE(S, c.race), R = S.data.races.races[c.race];
  c.child = false; c.grow = 1; c.age = Math.max(c.age, L.adult);
  c.look.scale = R?.body || [1, 1]; c.lookV = (c.lookV || 0) + 1;
  if (c.sex === 'male' && R?.beardChance && S.rng.chance(R.beardChance[0] * 0.6)) c.look.face.beard = S.rng.pick(R.beards);
  c.job = jobOf(c, R);
  think(S, c, 'came_of_age');
  for (const id of c.parents || []) { const p = S.people.find(q => q.id === id && !q.gone); if (p) think(S, p, 'child_grown', c.short); }
  const SK = { mining: 'mining', building: 'building', farming: 'farming', brewing: 'brewing', cooking: 'cooking', crafting: 'crafting', woodcutting: 'woodcutting', fighting: 'fighting', music: 'music', healing: 'healing', serving: 'serving' };
  log(S, `${c.short} has come of age${c.learns ? `, and is set on ${SK[c.learns] || c.learns}` : ''}.`, 'good', c.cell, c.id);
}

/** Each spring: everyone a year older; elders show it; some of the oldest leave this life (or the valley, on calm). */
export function newYear(S) {
  const year = Math.floor(S.day / DAYS_PER_YEAR) + 1;
  log(S, `Year ${year} begins in ${S.name}.`, 'info');
  const passed = [];
  for (const p of citizens(S)) {
    if (p.child) continue;
    const L = LIFE(S, p.race), was = isElder(S, p);
    p.age += 1;
    if (!was && isElder(S, p)) {
      p.look.face.age = 'older'; if (S.rng.chance(0.7)) p.look.hair.color = S.rng.pick(['#8a8a8a', '#c8c4bc', '#d8d4c8']); p.lookV = (p.lookV || 0) + 1;
      think(S, p, 'grown_old'); log(S, `${p.short} is counted among the elders now.`, 'info', p.cell, p.id);
    }
    if (!isElder(S, p)) continue;
    const over = (p.age - L.elder) / L.span;
    const chance = Math.min(0.75, 0.08 + 0.55 * over) * (p.age >= L.elder + 3 ? 1 : 0.4);
    if (S.rng.chance(chance)) passed.push(p);
  }
  for (const p of passed) passOn(S, p);
  return passed;
}

/** The end of a long life. Normal: they die peacefully, and the town may hold a funeral. Calm: they go to live with kin. */
export function passOn(S, p) {
  const C = citizens(S).filter(q => q !== p);
  const close = C.filter(q => (q.rel[p.id]?.warmth || 0) > 25 || q.partner === p.id || (p.kids || []).includes(q.id) || (q.kids || []).includes(p.id));
  if (S.mode === 'normal') {
    p.gone = true; p.dead = true; p.diedOld = true; fx(S, 'fall', p.cell, { who: p.id });
    log(S, `${p.name} died peacefully in their sleep, aged ${Math.round(p.age)}.`, 'bad', p.cell, p.id);
    for (const q of close) think(S, q, 'mourning', p.short);
    for (const q of C) if (!close.includes(q)) think(S, q, 'elder_passed', p.short);
    if (p.partner) { const q = S.people.find(x => x.id === p.partner); if (q) { q.partner = 0; q.married = false; q.widowed = p.id; } }
    (S.remembered ||= []).push({ id: p.id, name: p.name, short: p.short, race: p.race, age: Math.round(p.age), day: S.day, how: 'old age' });
    S.settleArtefacts?.();
    S.raiseFuneral?.(p);
  } else {
    p.leaving = true; p.task = null; p.path = null; p.retired = true;
    const home = S.rng.pick(S.data.talk.homes);
    S.settleArtefacts?.();
    log(S, `${p.short} has gone to spend their last years with kin in ${home}. They leave with a full pack and a long goodbye.`, 'info', p.cell, p.id);
    for (const q of close) think(S, q, 'elder_farewell', p.short);
    if (p.partner) { const q = S.people.find(x => x.id === p.partner); if (q && !isElder(S, q)) { q.partner = 0; q.married = false; } else if (q) { q.leaving = true; q.task = null; q.path = null; q.retired = true; } }
  }
}
