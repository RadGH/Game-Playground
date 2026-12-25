// Cairnhollow — making a person from a seed (pure, PLAN §2.3): race, sex, age, name, a Tabard look, traits from the
// social stats, skills, likes, needs. Same seed → the same person, every time.
//   makePerson(data, { seed, race, kind, id, origin }) → person
//   traitsOf(stats, r) · bestSkill(p) · jobOf(p, race)
import { NEEDS, STATS, SKILLS, KIND } from './consts.js';
import { makeRng, hash } from './rng.js';

// fallback names (Name Forge gives the real ones; these keep node tests and a broken load going)
const SYL = { dwarf: [['Bra', 'Dor', 'Gim', 'Thra', 'Ka', 'Bur', 'Hel', 'Ori', 'Dag', 'Rur', 'Ul', 'Mor'], ['kka', 'rin', 'dal', 'gni', 'zad', 'dok', 'mira', 'li', 'thra', 'gun', 'ra', 'bek']],
  elf: [['Ae', 'Sil', 'Thal', 'Ely', 'Lia', 'Fen', 'Ith', 'Nae'], ['ren', 'wen', 'dris', 'lia', 'mir', 'thas', 'riel', 'is']],
  human: [['Ma', 'Jo', 'El', 'Ro', 'Wil', 'Ha', 'Ka', 'Tom'], ['ry', 'hn', 'len', 'bert', 'la', 'rold', 'te', 'mas']] };
const FAM = { dwarf: ['Stonefist', 'Ashbeard', 'Deepdelver', 'Ironbrow', 'Coppervein', 'Hammerhand', 'Goldbelt', 'Rockjaw'], elf: ['Moonleaf', 'Ashvine', 'Silverbough'], human: ['Miller', 'Fletcher', 'Brook', 'Hale'] };
export function fallbackName(race, sex, seed) {
  const r = makeRng(seed), S = SYL[race] || SYL.human;
  const given = r.pick(S[0]) + r.pick(S[1]) + (sex === 'female' && race === 'dwarf' ? r.pick(['', 'a']) : '');
  return { full: `${given} ${r.pick(FAM[race] || FAM.human)}`, short: given };
}

/** Lingo traits from the social stats (and a little chance): what colours how they speak. */
export function traitsOf(stats, r) {
  const t = [];
  if (stats.temper >= 8) t.push(r.chance(0.5) ? 'abrasive' : 'gruff');
  if (stats.kindness >= 8) t.push('kind');
  if (stats.courage >= 8) t.push('brave'); else if (stats.courage <= 2) t.push('coward');
  if (stats.greed >= 8) t.push('greedy');
  if (stats.faith >= 8) t.push('pious');
  if (stats.curiosity >= 8) t.push('scholar');
  if (stats.charm <= 2) t.push('shy'); else if (stats.charm >= 8 && stats.temper <= 5) t.push('jolly');
  const extra = ['romantic', 'nervous', 'loyal', 'honorable', 'cynical', 'sarcastic', 'drunkard', 'jolly', 'gruff'];
  while (t.length < 2) { const x = r.pick(extra); if (!t.includes(x)) t.push(x); }
  return t.slice(0, 3);
}

export function makePerson(data, { seed, race = 'dwarf', kind = KIND.CITIZEN, id = 0, origin = null, names = null, sex = null, adult = true } = {}) {
  const R = data.races.races[race] || data.races.races.dwarf;
  const r = makeRng(hash(seed, 'person'));
  sex ||= r.chance(0.5) ? 'male' : 'female';
  const age = adult ? (race === 'dwarf' ? r.int(32, 138) : race === 'elf' ? r.int(64, 400) : r.int(18, 54)) : r.int(6, 14);
  const nm = names ? names(race, sex, seed) : null;
  const name = nm || fallbackName(race, sex, seed);
  // the social stats: 1-10, a bell curve with tails
  const stat = () => Math.max(1, Math.min(10, Math.round((r.next() + r.next() + r.next()) / 3 * 10 + 0.5 - 0.5 + (r.next() - 0.5))));
  const stats = Object.fromEntries(STATS.map(s => [s, stat()]));
  if (race === 'dwarf') { stats.temper = Math.min(10, stats.temper + 1); stats.courage = Math.min(10, stats.courage + 1); }
  const skills = Object.fromEntries(SKILLS.map(s => [s, r.int(0, 3)]));
  // one or two things they are good at
  const strong = r.shuffle([...SKILLS]).slice(0, 2);
  skills[strong[0]] = r.int(5, 9); skills[strong[1]] = r.int(3, 7);
  if (race === 'dwarf') { skills.mining = Math.max(skills.mining, r.int(2, 5)); skills.brewing = Math.max(skills.brewing, r.int(1, 3)); }
  const likes = { food: r.pick(R.likes.food), drink: r.pick(R.likes.drink), material: r.pick(R.likes.material), pastime: r.pick(R.likes.pastime) };
  // the look (a Tabard preset; clothes are picked on the page from the job, Tabard's trades wardrobe)
  const beardP = R.beardChance?.[sex === 'male' ? 0 : 1] ?? 0;
  const older = age > (race === 'dwarf' ? 100 : race === 'elf' ? 300 : 48);
  const look = {
    format: 'tabard-look', v: 5, body: sex,
    skin: r.pick(R.skins),
    hair: { id: r.pick(R.hairStyles), color: older && r.chance(0.6) ? r.pick(['#8a8a8a', '#c8c4bc', '#d8d4c8']) : r.pick(R.hairs) },
    face: { eyes: r.pick(['round', 'almond', 'narrow', 'sleepy', 'hooded', 'sharp', 'storybook']), eyeColor: r.pick(['#5a3a22', '#3a6a9a', '#4a7a4a', '#8a6a3a', '#6a6a7a', '#9a5a2a']),
      brows: r.pick(sex === 'male' ? ['bushy', 'thick', 'straight', 'slanted'] : ['thick', 'soft', 'arched', 'straight']),
      beard: beardP && r.chance(beardP) ? r.pick(R.beards) : 'none',
      marks: r.chance(0.3) ? [r.pick(['freckles', 'scar', 'scar_brow', 'beauty_mark', 'freckles_nose'])] : [],
      age: older ? 'older' : age > (race === 'dwarf' ? 70 : 38) ? 'lines' : 'none' },
    hairExtra: r.chance(0.35) ? { id: r.pick(['beads', 'rings', 'headband']), color: r.pick(['#d9a441', '#b87333', '#b8323a', '#3d6fb6']) } : { id: 'none', color: '#b8323a' },
    scale: R.body,
  };
  if (look.hair.id === 'bald' && sex === 'female') look.hair.id = 'braids';
  const p = {
    id, seed, kind, race, sex, age, name: name.full, short: name.short, look,
    traits: traitsOf(stats, r), stats, skills, likes,
    dislike: r.pick(['crowds', 'the dark', 'water', 'loud music', 'goblins', 'heights', 'mud']),
    needs: Object.fromEntries(NEEDS.map(n => [n, r.int(65, 90)])),
    thoughts: [], mood: 60, rel: {}, memory: [], talk: [],
    cell: -1, from: -1, prog: 0, path: null, task: null, facing: 0,
    hp: 30 + stats.courage, maxHp: 30 + stats.courage, down: 0,
    squad: 0, bed: 0, pin: null, job: null, unhappy: 0, origin, born: 0,
  };
  p.job = jobOf(p, R);
  return p;
}

export function bestSkill(p) { let b = SKILLS[0]; for (const s of SKILLS) if (p.skills[s] > p.skills[b]) b = s; return b; }
/** The Tabard trades job their clothes come from (by their best skill). */
export function jobOf(p, R) { return (R.jobs || {})[bestSkill(p)] || 'villager'; }
