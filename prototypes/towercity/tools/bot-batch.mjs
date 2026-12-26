// Tower City — the builder on many seeds of every level: how often it topples, how tall it gets, how long a run takes
// in node. For difficulty checks after a change to the levels, the crane or the tuning.
//   node tools/bot-batch.mjs [--levels plain,pier] [--seeds 8] [--skill 0.6]
import { playRun, loadData } from './bot.mjs';
const arg = (n, d) => { const a = process.argv.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const { book } = loadData();
const levels = arg('levels', book.levels.map(l => l.id).join(',')).split(','), seeds = Number(arg('seeds', 8)), skill = Number(arg('skill', 0.6)), width = Number(arg('width', 40));
const rows = [];
for (const id of levels) {
  let toppled = 0, hs = [], ps = [], pts = [], dmg = [], ms = [], w = [];
  for (let s = 1; s <= seeds; s++) {
    const t0 = Date.now(), { result, sim } = playRun({ levelId: id, seed: s, skill, width });
    ms.push(Date.now() - t0);
    if (!result) continue;
    if (result.reason === 'toppled') toppled++;
    hs.push(result.height); ps.push(result.placed); pts.push(result.points); dmg.push(result.damage);
    const set = sim.cityPieces(); if (set.length) w.push(Math.max(...set.map(p => p.pose.x + p.w / 2)) - Math.min(...set.map(p => p.pose.x - p.w / 2)));
  }
  const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), r1 = v => Math.round(v * 10) / 10;
  rows.push({ level: id, toppled: `${toppled}/${seeds}`, height: r1(avg(hs)), best: r1(Math.max(0, ...hs)), placed: r1(avg(ps)), width: r1(avg(w)), points: Math.round(avg(pts)), damage: Math.round(avg(dmg)), msRun: Math.round(avg(ms)) });
  console.log(JSON.stringify(rows[rows.length - 1]));
}
