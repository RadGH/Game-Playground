#!/usr/bin/env node
// Spell items in play (R3, lessons rule 81: tune with the per-class sim): node tools/spellsim.mjs [chapter|act1] [seeds=3]
// Every class plays with its own spell, then with each spell trinket it can wear (the class's two that replace the
// spell, the six that change it) — bots, the chapter's fair gear. Prints won, time, kills, spell casts, the damage
// share the spell did, downs and knock-downs a minute, so a charm that is far stronger or weaker than the plain spell
// shows. Pure numbers; no browser.
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createBrawl, step, releaseHold } from '../js/sim/brawl.js';
import { chapterGear } from '../js/sim/items.js';
import { loadData, loadT } from './botrun.mjs';

export function runOne({ data, T, chapter, cls, trinket = null, seed = 1, maxT = 900 }) {
  const ch = data.chapters.chapters.find(c => c.id === chapter);
  const gear = chapterGear(data.items, cls, Math.max(0, (ch.tier ?? 1) - 1));
  if (trinket) gear.trinket = { uid: 't', base: trinket, rarity: 'fine', bonus: [] };
  const G = createBrawl({ data, T, chapter, heroes: [{ pid: 'p0', cls, level: ch.level, xp: data.classes.levels[ch.level - 1], gear, ctrl: 'bot' }], seed, ally: false });
  const h = G.heroes[0]; let casts = 0, spellDmg = 0, all = 0, downs = 0, kd = 0;
  while (!G.over && G.t < maxT) {
    if (G.hold) releaseHold(G);
    step(G, {});
    for (const e of G.events) {
      if (e.type === 'spell' && e.pid === 'p0' && !e.echo) casts++;
      if (e.type === 'heroDown') downs++;
      if (e.type === 'land' && e.hard) kd++;
    }
  }
  all = G.stats.damage.p0 || 0; spellDmg = G.stats.spellDamage.p0 || 0;
  return { won: G.outcome === 'won', t: G.t, kills: G.stats.kills, casts, share: all ? spellDmg / all : 0, downs, kdMin: kd / (G.t / 60), spell: h.spell };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const [which = 'act1', seedsArg = '3'] = process.argv.slice(2);
  const data = loadData(), T = loadT();
  const chs = data.chapters.chapters.filter(c => (which === 'act1' ? (c.act || 1) === 1 : which === 'all' ? true : c.id === which));
  const charms = data.items.items.filter(b => b.slot === 'trinket' && (b.spell || b.mod));
  for (const cls of ['vanguard', 'duelist', 'arcanist', 'warden']) {
    const opts = [null, ...charms.filter(b => b.cls.includes(cls)).map(b => b.id)];
    for (const t of opts) {
      const rows = [];
      for (const ch of chs) for (let s = 1; s <= +seedsArg; s++) rows.push(runOne({ data, T, chapter: ch.id, cls, trinket: t, seed: s }));
      const avg = k => rows.reduce((a, r) => a + r[k], 0) / rows.length;
      console.log(`${cls.padEnd(9)} ${(t || '(own spell)').padEnd(26)} won ${rows.filter(r => r.won).length}/${rows.length}  t ${avg('t').toFixed(0)}s  kills ${avg('kills').toFixed(0)}  casts ${avg('casts').toFixed(1)}  spell share ${(avg('share') * 100).toFixed(0)}%  downs ${avg('downs').toFixed(1)}  knock-downs/min ${avg('kdMin').toFixed(1)}`);
    }
  }
}
