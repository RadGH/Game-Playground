// Girderfall — points for a won job (R5, owner 12-25: "Add a scoring system and show time taken because money isn't the
// only thing to compare"). Pure: the page, the node tests and (in its own copy, checked against the same numbers in
// levels.json `scoring`) the leaderboard server use it.
//
//   points = stars x star                                   (1000 a star: the job done well comes first)
//          + money x (budget - spent) / budget              (up to 2000 for money left over)
//          + speed: the full share at half the job's par time or quicker, 2/3 of it at par, nothing at twice par
//          + clean-up bonuses (up to 1000): nothing else hurt, debris kept on the site, few explosives, all in one go
//
// A fast, cheap, clean run scores about 6,500-7,500; a slow careful three-star run still scores 4,000-5,000.
// Time is the job's own clock: from the moment the job card closes to the moment the job is judged done (it stops while a
// menu or a card is open, and in slow motion it runs slow with the world), so a slow phone is never behind.
export const SCORING = { star: 1000, money: 2000, speed: 1500, clean: { others: 300, tidy: 300, few: 200, oneGo: 200 } };
export const cleanMax = (s = SCORING) => Object.values(s.clean).reduce((a, b) => a + b, 0);

/** Points for the speed part: time (s) against the job's par time (s). */
export function speedPoints(time, par, s = SCORING) {
  if (!(par > 0) || !(time >= 0)) return 0;
  return Math.round(s.speed * Math.max(0, Math.min(1, (2 * par - time) / (1.5 * par))));
}
/** Points for the money part. */
export const moneyPoints = (spent, budget, s = SCORING) => (budget > 0 ? Math.round(s.money * Math.max(0, Math.min(1, (budget - spent) / budget))) : 0);

/** The share of the rubble's volume that ended up off the site (beyond `half` metres from its middle, either way).
 *  pieces: [{ at: [x, y, z], home?: [x, y, z] (where it was built; none = a chunk), size }] of the job's buildings. */
export function offSite(pieces, half) {
  let all = 0, out = 0;
  for (const p of pieces) {
    if (p.home && Math.hypot(p.at[0] - p.home[0], p.at[1] - p.home[1], p.at[2] - p.home[2]) < 1) continue;
    const v = p.size[0] * p.size[1] * p.size[2]; all += v;
    if (Math.abs(p.at[0]) > half || Math.abs(p.at[2]) > half) out += v;
  }
  return all > 0 ? out / all : 0;
}

/** run: { stars, spent, time (s), others (true: nothing that was not a target got hurt), off (share off the site),
 *  explosives (charges, cutters and blasts set off), goes (how many times the detonator was pressed) }
 *  -> { total, parts: [{ id, label, points, max, note }] } */
export function scoreRun(job, run, s = SCORING) {
  const few = job.fewTools ?? Infinity, parts = [];
  parts.push({ id: 'stars', label: `${run.stars} ${run.stars === 1 ? 'star' : 'stars'}`, points: run.stars * s.star, max: 3 * s.star });
  parts.push({ id: 'money', label: 'Money left', points: moneyPoints(run.spent, job.budget, s), max: s.money, note: `${Math.round(Math.max(0, (job.budget - run.spent) / job.budget) * 100)} % of the budget` });
  parts.push({ id: 'speed', label: 'Speed', points: speedPoints(run.time, job.parTime, s), max: s.speed, note: `par ${clock(job.parTime)}` });
  const c = s.clean;
  parts.push({ id: 'others', label: 'Nothing else hurt', points: run.others ? c.others : 0, max: c.others, clean: true });
  parts.push({ id: 'tidy', label: 'Debris kept on the site', points: Math.round(c.tidy * Math.max(0, Math.min(1, 1 - (run.off || 0) * 10))), max: c.tidy, clean: true, note: `${Math.round((run.off || 0) * 100)} % off the site` });
  parts.push({ id: 'few', label: few === Infinity ? 'Few explosives' : `${few} explosives or fewer`, points: (run.explosives || 0) <= few ? c.few : 0, max: c.few, clean: true });
  parts.push({ id: 'oneGo', label: 'All in one go', points: (run.goes || 0) <= 1 ? c.oneGo : 0, max: c.oneGo, clean: true });
  return { total: parts.reduce((n, p) => n + p.points, 0), parts };
}
/** 75 -> "1:15". */
export const clock = sec => { if (!(sec >= 0)) return '–'; const t = Math.round(sec); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

/** A short hash of a job's data (a changed site = a changed hash): sent with a run so a later look can tell. FNV-1a over
 *  the job's JSON, twice with different seeds: 16 hex characters. (Moved here from the old replay packer, R5.) */
export function levelHash(job) {
  const s = JSON.stringify({ site: job.site, goals: job.goals, tools: job.tools, budget: job.budget });
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x0100019d); }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}
