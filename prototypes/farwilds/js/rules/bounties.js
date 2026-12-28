// Far Wilds — town bounty boards (F1). Pure. The ONE reader of data/bounties.json.
//
// Every town's board holds three jobs, one of each kind, made only from the world number, the town and the board's
// round, so the same board shows the same jobs on every device:
//   camp    — clear one particular pack near the town (a real pack of js/rules/packs.js: its id and spot)
//   collect — bring N trophies (pelts, badges…) from one kind of monster of the town's ring; each kill of that kind
//             drops one at `dropChance` while the job is taken
//   elite   — beat a named elite at a spot near the town (the page wakes it when you come near)
// Take a job at the board, do it, come back and hand it in: gold, XP and a piece of gear. When all three are handed in,
// the next round is posted.
//
//   boardJobs(D, T, seed, town, round, { start, monsterName })   → [job, job, job]
//   boardOf(fw, townId)                                         → the hero's state for that board (made if missing)
//   takeJob(board, job, now) / dropJob(board, jobId)
//   killed(board, jobs, monster, rng)  → [job ids that moved]   (collect)
//   cleared(board, jobs, packId, when) → [job ids done]          (camp)
//   eliteDown(board, jobs, jobId)      → [job ids done]          (elite)
//   progress(job, board)               → { taken, n, need, done, handed, text }
//   reward(D, job, xpForLevel)         → { gold, xp, rarity }
//   handIn(board, jobs, jobId)         → { ok, why, nextRound }
import { packsNear, hash01, pickWeighted } from './packs.js';
import { ringAt, levelAt, distanceOf } from './bands.js';

export function trophyWord(D, monster) {
  for (const t of D.bounties.trophies) if (!t.match || new RegExp(t.match).test(monster)) return t.word;
  return 'trophy';
}
const plural = (w, n) => (n === 1 ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(s|sh|ch)$/.test(w) ? w + 'es' : w + 's');

export function boardJobs(D, T, seed, town, round = 0, { start, monsterName = id => id } = {}) {
  const B = D.bounties, [n0, n1] = B.near, tid = Number(String(town.id).replace(/\D/g, '')) || 0;
  const h = k => hash01(seed, tid, round, k);
  const jobs = [];
  // camp: the nearest-to-a-seeded-distance pack round the town
  {
    const want = n0 + (n1 - n0) * h(1);
    const packs = packsNear(D, T, seed, town.x, town.z, n1, start).filter(p => Math.hypot(p.home[0] - town.x, p.home[1] - town.z) > n0 && p.members.length);
    packs.sort((a, b) => Math.abs(Math.hypot(a.home[0] - town.x, a.home[1] - town.z) - want) - Math.abs(Math.hypot(b.home[0] - town.x, b.home[1] - town.z) - want) || a.id.localeCompare(b.id));
    const p = packs[0];
    if (p) {
      const lead = p.members[p.members.length - 1];
      jobs.push({ id: `${town.id}-r${round}-camp`, kind: 'camp', town: town.id, level: p.level, at: [Math.round(p.home[0]), Math.round(p.home[1])], pack: p.id,
        title: `Clear the ${plural(monsterName(lead.monster).toLowerCase(), 2)}' camp`, text: `A pack of ${p.members.length} has made camp ${Math.round(Math.hypot(p.home[0] - town.x, p.home[1] - town.z) / 10) * 10} m out. Clear them all.` });
    }
  }
  // collect: one kind of the town's ring
  {
    const d = distanceOf(town.x, town.z, start), ring = ringAt(D, Math.max(d, T.safeRadius + 60));
    const kinds = ring.roster.filter(e => !e.with);
    const e = pickWeighted(kinds, h(2));
    const [c0, c1] = B.kinds.collect.count, need = c0 + Math.floor(h(3) * (c1 - c0 + 1));
    const word = trophyWord(D, e.monster), who = monsterName(e.monster);
    jobs.push({ id: `${town.id}-r${round}-collect`, kind: 'collect', town: town.id, level: levelAt(T, Math.max(d, T.safeRadius + n0)), monster: e.monster, need, trophy: word,
      title: `Bring ${need} ${who.toLowerCase()} ${plural(word, need)}`, text: `Every ${who.toLowerCase()} you beat may drop a ${word}. Bring ${need} back to this board.` });
  }
  // elite: a named one at a seeded spot
  {
    const a = h(4) * Math.PI * 2, r = n0 + (n1 - n0) * (0.4 + 0.6 * h(5));
    const x = town.x + Math.cos(a) * r, z = town.z + Math.sin(a) * r, d = distanceOf(x, z, start);
    const ring = ringAt(D, Math.max(d, T.safeRadius + 60));
    const e = pickWeighted(ring.roster.filter(q => !q.with), h(6));
    const name = `${B.names[Math.floor(h(7) * B.names.length)]} ${B.titles[Math.floor(h(8) * B.titles.length)]}`;
    jobs.push({ id: `${town.id}-r${round}-elite`, kind: 'elite', town: town.id, level: levelAt(T, Math.max(d, T.safeRadius + 1)) + (D.wilds.elite.levelUp || 0), at: [Math.round(x), Math.round(z)], monster: e.monster, name,
      title: `Hunt down ${name}`, text: `${name}, a ${monsterName(e.monster).toLowerCase()} stronger than the rest, prowls ${Math.round(r / 10) * 10} m out. Beat it.` });
  }
  return jobs;
}

export function boardOf(fw, townId) {
  fw.boards ||= {};
  return (fw.boards[townId] ||= { round: 0, taken: {} });
}
export function takeJob(board, job, now = Date.now()) {
  if (board.taken[job.id]) return false;
  board.taken[job.id] = { n: 0, at: now, done: false, handed: false };
  return true;
}
export function dropJob(board, jobId) { delete board.taken[jobId]; }

const active = (board, jobs, kind) => jobs.filter(j => j.kind === kind && board.taken[j.id] && !board.taken[j.id].done);

export function killed(board, jobs, monster, rng = Math.random, dropChance = 0.6) {
  const moved = [];
  for (const j of active(board, jobs, 'collect')) {
    if (j.monster !== monster || rng() >= dropChance) continue;
    const s = board.taken[j.id]; s.n = Math.min(j.need, s.n + 1); if (s.n >= j.need) s.done = true;
    moved.push(j.id);
  }
  return moved;
}
export function cleared(board, jobs, packId, when = Date.now()) {
  const out = [];
  for (const j of active(board, jobs, 'camp')) if (j.pack === packId && when >= board.taken[j.id].at) { board.taken[j.id].done = true; board.taken[j.id].n = 1; out.push(j.id); }
  return out;
}
export function eliteDown(board, jobs, jobId) {
  const j = active(board, jobs, 'elite').find(x => x.id === jobId);
  if (!j) return [];
  board.taken[j.id].done = true; board.taken[j.id].n = 1;
  return [j.id];
}

export function progress(job, board) {
  const s = board.taken[job.id];
  const need = job.kind === 'collect' ? job.need : 1, n = s ? s.n : 0;
  const text = !s ? 'Not taken' : s.handed ? 'Handed in' : s.done ? 'Done: hand it in at the board' : job.kind === 'collect' ? `${n} of ${need} ${plural(job.trophy, need)}` : job.kind === 'camp' ? 'Camp not cleared yet' : 'Not beaten yet';
  return { taken: !!s, n, need, done: !!s?.done, handed: !!s?.handed, text };
}

export function reward(D, job, xpForLevel) {
  const K = D.bounties.kinds[job.kind];
  return { gold: Math.round(K.gold * Math.max(1, job.level)), xp: Math.round(K.xp * xpForLevel(job.level)), rarity: K.rarity };
}

export function handIn(board, jobs, jobId) {
  const s = board.taken[jobId];
  if (!s) return { ok: false, why: 'Take the job first.' };
  if (s.handed) return { ok: false, why: 'Already handed in.' };
  if (!s.done) return { ok: false, why: 'The job is not done yet.' };
  s.handed = true;
  const all = jobs.every(j => board.taken[j.id]?.handed);
  if (all) { board.round++; board.taken = {}; }
  return { ok: true, why: null, nextRound: all };
}
