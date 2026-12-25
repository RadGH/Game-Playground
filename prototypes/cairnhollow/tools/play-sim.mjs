// A scripted overseer in node: digs a hall, paints rooms, furnishes them, runs N days and prints what happened.
//   node tools/play-sim.mjs [days] [seed] [mode]
import { newSim, run, mountainBox } from '../tests/helpers.mjs';
const days = +(process.argv[2] || 6), seed = +(process.argv[3] || 7), mode = process.argv[4] || 'calm';
const sim = newSim({ seed, mode }); const S = sim.S;
const t0 = Date.now();
const box = mountainBox(S, 8, 6);
console.log('dig', sim.command({ type: 'dig', cells: box }));
let painted = false;
for (let d = 0; d < days; d++) {
  for (let k = 0; k < S.T.dayTicks; k++) {
    sim.step();
    for (const c of S.cards.slice()) sim.command({ type: 'choose', card: c.id, choice: c.choices.find(x => x.ok).id });
    if (!painted && box.filter(c => !S.g.mat[c]).length >= box.length - 2) {
      painted = true;
      const open = box.filter(c => !S.g.mat[c]);
      const parts = [['dormitory', open.slice(0, 12)], ['brewery', open.slice(12, 16)], ['farm', open.slice(16, 22)], ['dining', open.slice(22, 28)], ['tavern', open.slice(28)]];
      for (const [kind, cells] of parts) { const r = sim.command({ type: 'room', kind, cells }); console.log('room', kind, r); if (r.ok) console.log(' furnish', sim.command({ type: 'furnish', room: r.room })); }
    }
  }
  const cit = S.people.filter(p => p.kind === 'citizen' && !p.gone);
  console.log(`day ${d + 1}: people ${cit.length}, visitors ${S.people.filter(p => p.kind === 'visitor' && !p.gone).length}, mood ${Math.round(cit.reduce((a, p) => a + p.mood, 0) / cit.length)}, dug ${S.dug}, orders ${S.orders.length}, stock ${JSON.stringify(S.stock)}, rooms ${S.rooms.map(r => r.kind + (r.works ? '' : '!')).join(',')}, talks ${S.stats.talks}`);
}
console.log('log:'); for (const l of S.log.slice(-25)) console.log(' ', l.day.toFixed(2), l.text);
console.log('a talk:', JSON.stringify(S.talks[S.talks.length - 1]?.lines));
console.log('tasks:', S.people.filter(p => !p.gone).map(p => p.short + ':' + sim.taskText(p)).join(' | '));
console.log('ms', Date.now() - t0);
