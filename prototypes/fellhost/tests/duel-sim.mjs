// A small fight played by a script (tests/balance.test.mjs, F1.10): your company + hero against a stronger band, the
// hero either SPAMS one ability or plays a skilled MIX (keeps his distance on horseback, shoots, casts every ability
// when it pays, pulls out when hurt). Pure node; no page.
import { setup } from './helpers.mjs';
import { createBattle, SIDE_FOE, SIDE_PLAYER, STEP } from '../js/sim/battle.js';
import { createHero } from '../js/sim/hero.js';
import { fieldBattle } from '../js/sim/field.js';
import { newCompany, heroStats } from '../js/sim/company.js';

export async function duel({ cls = 'stormcaller', level = 1, mine = { militia: 8 }, band = { reaver: 22, reaver_bow: 11, reaver_rider: 7 }, seed = 1, play = 'spam', slot = 0, seconds = 240, mount = true } = {}) {
  const { R, T, troops } = await setup();
  const c = newCompany({ T, cls }); c.roster = Object.fromEntries(Object.entries(mine).map(([id, n]) => [id, { n, wounded: 0, xp: 0 }]));
  for (let l = 1; l < level; l++) c.hero.xp += T.heroXpPerLevel * l;
  const hs = { ...heroStats(c, T), mount };
  const F = fieldBattle({ company: c, band, troops, T, cap: 300, seed, hero: hs });
  const b = createBattle({ ...F.opts });
  const h = createHero(b, { cls: R.byClass[cls], stats: hs, T, overlay: R.overlay });
  const me = b.hero, A = R.byClass[cls].abilities;
  const foes = () => b.soldiers.filter(s => s.side === SIDE_FOE && s.alive && !s.fled);
  let casts = 0, low = 1, shotAt = 0;
  for (let k = 0; k < seconds / STEP; k++) {
    const F2 = foes(); if (!F2.length || !me.alive) break;
    let near = null, nd = Infinity; for (const s of F2) { const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < nd) { nd = d; near = s; } }
    const to = Math.atan2(near.x - me.x, near.z - me.z);
    const st = h.state();
    const inp = { yaw: to, mx: 0, mz: 0, attack: false, cast: null, dodge: false, aim: null };
    if (play === 'spam') {
      // ride up to casting range of the nearest foes and press the same ability again and again
      const range = A[slot].range || 8;
      if (nd > range * 0.8) { inp.mx = Math.sin(to); inp.mz = Math.cos(to); }
      if (st.cds[slot] <= 0 && st.mana >= st.costs[slot]) { inp.cast = slot; casts++; }
    } else {
      // skilled: keep 12-18 m from the nearest foe (ride away when they close), shoot all the time, cast what pays
      const want = st.hp < st.max * 0.35 ? 40 : 15;
      if (nd < want - 3) { inp.mx = -Math.sin(to); inp.mz = -Math.cos(to); } else if (nd > want + 4) { inp.mx = Math.sin(to); inp.mz = Math.cos(to); }
      inp.attack = true;
      const crowd = r => F2.filter(s => Math.hypot(s.x - me.x, s.z - me.z) < r).length;
      for (let q = 0; q < A.length; q++) {
        const a = A[q]; if (st.cds[q] > 0 || st.mana < st.costs[q]) continue;
        if (a.kind === 'heal') { if (st.hp < st.max * 0.6) { inp.cast = q; break; } continue; }
        if (a.kind === 'around' || a.kind === 'melee') { if (crowd((a.radius || a.reach || 4) + 1) >= 3) { inp.cast = q; break; } continue; }
        if (nd <= (a.range || 20)) { inp.cast = q; inp.aim = { x: near.x, z: near.z }; break; }
      }
      if (inp.cast != null) casts++;
    }
    h.step(inp); b.step();
    low = Math.min(low, me.hp / me.max);
  }
  const left = foes().length, mineLeft = b.soldiers.filter(s => s.side === SIDE_PLAYER && !s.hero && s.alive && !s.fled).length;
  return { won: left === 0, heroAlive: me.alive, foesLeft: left, foesStart: Object.values(F.foes).reduce((a, n) => a + n, 0), mineLeft, casts, time: Math.round(b.time), lowHp: Math.round(low * 100) };
}

if (process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) {
  for (const play of ['spam', 'mix']) for (let seed = 1; seed <= 6; seed++) console.log(play, seed, JSON.stringify(await duel({ play, seed })));
}
