#!/usr/bin/env node
// What a chapter's fights look like with squads (R4, owner 2026-12-16: "fights with 12 enemies … predictable"):
//   node tools/fights.mjs [chapter=saltmere] [heroes=1] [seed=3]
// Bots play the chapter (the previous chapter's set at Fine, as tools/botrun.mjs). Prints: won, time, kills, the most
// foes on screen at once and the average in a fight, melee wind-ups started on a hero and the shortest gap between two
// on one hero (never under T.beat), volleys and how many fired together, the closest two bodies stood (z counts 1.6×;
// fleeing fodder pass through), officers, squads broken, fodder that fled, heroes down, each hero's KOs.
import { loadData, loadT } from './botrun.mjs';
import { createBrawl, step, releaseHold, alive } from '../js/sim/brawl.js';
import { chapterGear } from '../js/sim/items.js';
import { RANGED } from '../js/sim/foes.js';

const data = loadData(), T = loadT();
const [chapter = 'saltmere', n = '1', seed = '3'] = process.argv.slice(2);
const ch = data.chapters.chapters.find(c => c.id === chapter), cls = ['vanguard', 'arcanist', 'duelist', 'warden'];
const G = createBrawl({ data, T, chapter, seed: +seed, heroes: Array.from({ length: +n }, (_, i) => ({ pid: 'p' + i, cls: cls[i % 4], level: ch.level, gear: chapterGear(data.items, cls[i % 4], Math.max(0, ch.tier - 1)), ctrl: 'bot' })) });
const cnt = {}, lastStart = {}, vol = [];
let most = 0, sum = 0, frames = 0, minGap = 99, viol = 0, starts = 0, minD = 9, worst = '';
while (!G.over && G.t < 900) {
  if (G.hold) releaseHold(G);
  step(G, {});
  for (const e of G.events) {
    cnt[e.type] = (cnt[e.type] || 0) + 1;
    if (e.type === 'volley') vol.push(e.n);
    if (e.type === 'move' && e.kind === 'foe') {
      const f = G.foes.find(x => x.id === e.id); if (!f || f.boss || f.team !== 1 || !f.mv || RANGED(f.mv)) continue;
      const t = f.ai.target; starts++;
      if (lastStart[t] != null) { const g = G.t - lastStart[t]; minGap = Math.min(minGap, g); if (g < T.beat - 1e-6) viol++; }
      lastStart[t] = G.t;
    }
  }
  if (G.phase !== 'fight') continue;
  const on = G.foes.filter(f => f.team === 1 && alive(f) && Math.abs(f.x - G.camX) < T.viewWidth / 2 + 0.5);
  most = Math.max(most, on.length); sum += on.length; frames++;
  for (let a = 0; a < on.length; a++) for (let b = a + 1; b < on.length; b++) {
    const p = on[a], q = on[b]; if (['move', 'air', 'flee'].includes(p.state) || ['move', 'air', 'flee'].includes(q.state)) continue;
    const d = Math.hypot(p.x - q.x, (p.z - q.z) * 1.6); if (d < minD) { minD = d; worst = `${p.kind} ${p.state} / ${q.kind} ${q.state} z ${p.z.toFixed(2)},${q.z.toFixed(2)} t ${G.t.toFixed(1)}`; }
  }
}
console.log(`${chapter} heroes ${n}: ${G.outcome || 'timeout'} in ${G.t.toFixed(0)} s, ${G.stats.kills} kills`);
console.log(`  on screen: most ${most}, average in a fight ${(sum / Math.max(1, frames)).toFixed(1)}`);
console.log(`  melee wind-ups ${starts}, shortest gap on one hero ${minGap.toFixed(2)} s (beat ${T.beat}), under the beat: ${viol}`);
console.log(`  volleys ${vol.length}, ${(vol.reduce((a, b) => a + b, 0) / Math.max(1, vol.length)).toFixed(1)} shooters each`);
console.log(`  closest two standing: ${minD.toFixed(2)} m (${worst})`);
console.log(`  officers ${cnt.officer || 0}, squads broken ${cnt.squadBreak || 0}, fodder fled ${cnt.fled || 0}, squads ${cnt.squad || 0}, heroes down ${cnt.heroDown || 0}, KOs ${G.heroes.map(h => h.kills).join(' / ')}`);
