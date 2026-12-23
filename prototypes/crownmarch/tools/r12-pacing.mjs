#!/usr/bin/env node
// R12: the pacing report's tables (docs/feel-log.md) from tools/r12-bots.mjs runs — by the minute: the Regent's Strength
// and what it makes (a lair's creeps, the hard lairs', the Rebels' level), the bot empires' ages (median, lowest–highest),
// the heroes' levels, towns standing; then the minute each age was first / mostly reached, hero level milestones, and the
// trade points each hero took in an hour (and from what).
//   node prototypes/crownmarch/tools/r12-pacing.mjs tests/shots/r12/bots-normal-before.json [more.json …]
import { readFileSync } from 'node:fs';
import { data } from '../tests/setup.mjs';
import { creepLevel, pickCreep } from '../js/sim/foes.js';
const L = data.rules.lairs, lv = k => data.foes[k]?.level ?? null, mean = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10;
/** what the Regent's Strength makes (the reference's tables): a lair's creeps, the hard lairs', the Rebels' level */
const rhythm = St => ({ creepLevel: mean([1, 2, 3, 4, 5].map(t => lv(pickCreep(L.tables[t], creepLevel(St, 0))))), hardLevel: mean([1, 2, 3, 4, 5].map(t => lv(pickCreep(L.tables[t], creepLevel(St, 3))))), rebelLevel: lv(pickCreep(L.rebels, creepLevel(St, 0))) });

const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
for (const f of process.argv.slice(2)) {
  const j = JSON.parse(readFileSync(f, 'utf8'));
  console.log(`\n### ${f.split(/[\\/]/).pop()} — ${j.seats} seats, ${j.mins} game min, difficulty ${j.difficulty}, room ${j.code}\n`);
  console.log('| min | Strength | lair creeps L | hard lairs L | Rebels L | empire age (median, low–high) | hero level (median, low–high) | towns standing |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const r of j.rows) {
    if (r.min % 10 && r.min !== 5) continue;
    const ages = r.seats.filter(s => !s.fallen && s.age != null).map(s => s.age), lv = r.seats.filter(s => s.hero).map(s => s.hero.lv);
    const R = rhythm(r.strength);
    console.log(`| ${r.min} | ${r.strength} | ${R.creepLevel ?? ''} | ${R.hardLevel ?? ''} | ${R.rebelLevel ?? ''} | ${ages.length ? `${med(ages)} (${Math.min(...ages)}–${Math.max(...ages)})` : '—'} | ${lv.length ? `${med(lv)} (${Math.min(...lv)}–${Math.max(...lv)})` : '—'} | ${ages.length} / ${r.seats.length} |`);
  }
  const ageAt = a => { const t = j.ages.map(x => x[a]).filter(x => x != null); return t.length ? `${med(t)} (${t.length}/${j.ages.length})` : '—'; };
  console.log(`\nAge reached, median game minute (seats that got there): ${[2, 4, 5, 6, 8, 10, 12].map(a => `age ${a} ${ageAt(a)}`).join(' · ')}`);
  const lvAt = l => { const t = j.heroLevels.map(x => x[l]).filter(x => x != null); return t.length ? `${med(t)} (${t.length})` : '—'; };
  console.log(`Hero level reached, median minute: ${[2, 5, 10, 15, 20, 25, 30].map(l => `L${l} ${lvAt(l)}`).join(' · ')}`);
  const tp = j.tp.map(t => (t.pay || 0) + (t.sold || 0) + (t.flow || 0) + (t.gift || 0));
  console.log(`Trade points taken in, per hero for the run: median ${med(tp)} (${Math.min(...tp)}–${Math.max(...tp)}); from pay ${med(j.tp.map(t => t.pay || 0))}, selling ${med(j.tp.map(t => t.sold || 0))}, the Trader's flow ${Math.max(...j.tp.map(t => t.flow || 0))} (one Trader); spent ${med(j.tp.map(t => t.spent || 0))}`);
  console.log(`Towns fallen: ${j.fell.length ? j.fell.map(x => `seat ${x.s} at ${x.at} min`).join(', ') : 'none'}; buildings lost (all seats): ${['keep', 'rebels', 'fire', 'creeps', 'other'].map(k => `${k} ${j.lostBy.reduce((a, x) => a + (x[k] || 0), 0)}`).join(', ')}`);
  console.log(`Most towers / soldiers a town stood with: ${med(j.peak.map(p => p.towers))} / ${med(j.peak.map(p => p.soldiers))} (median)`);
}
