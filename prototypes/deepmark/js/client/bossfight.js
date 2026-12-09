// Deepmark — a designed boss fight in the page (round D5): js/rules/bossfight.js runs it beside the page's sim (the co-op
// room server runs the same file beside the room's); this keeps the boss bar (name, health, the phase marks, the phase's
// name) and says the boss's words.
//
//   const F = createBossFight({ app, world, rules, D, walk, bossId, hero, scale })   → null when the boss has no designed fight
//   F.tick()   after every sim step          F.state()  → { phase, name, adds }          F.dispose()
import { runBossFight } from '../rules/bossfight.js';

export function createBossFight({ app, world, rules, D, walk, bossId, hero, scale = { hp: 0.35, dmg: 0.45 }, spawnAdd = null }) {
  document.body.classList.remove('dm-bossfight');
  const F = runBossFight({ world, rules, D, walk, bossId, heroes: () => [hero], scale, on: bossLook(app), spawnAdd });
  if (!F) return null;
  return { tick: F.tick, state: F.state, dispose() { app.hud.boss(null); document.body.classList.remove('dm-bossfight'); } };
}

/** The page's side of a boss fight: its bar, its words, the fight's sound (solo, and co-op from the room's moments). */
export function bossLook(app) {
  return {
    start({ say }) { document.body.classList.add('dm-bossfight'); app.toast(say, 'bad', 4200); },
    phase({ n, say }) { if (n > 0 && say) { app.toast(say, 'bad', 4200); app.cue('kill.elite', { gain: 0.6 }); } },
    bar(b) { app.hud.boss(b); },
    over() { app.hud.boss(null); document.body.classList.remove('dm-bossfight'); },
  };
}
