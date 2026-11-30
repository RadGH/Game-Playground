// Test helper: the fight runner for the combat sims (tests + tools/sim-levels.mjs, sim-fights.mjs, sim-arena.mjs).
// The player logic itself lives in js/rules/hero-ai.js (2026-11-27: grown into the arena champions' AI, so champions
// play like heroes and the bots keep using the very same code).
import { createWorld, addPlayer, spawnMonster, step } from '../../js/rules/combat.js';
import { botInput } from '../../js/rules/hero-ai.js';
export { BOT_TALENTS, botTalents, buildCharacter, fillBar, outfit, botInput } from '../../js/rules/hero-ai.js';

/** Run a fight: players (characters) vs monsters [{ id, level, rank }]. Returns { won, seconds, players, damage }. */
export function runFight(rules, chars, foes, { seed = 7, maxSeconds = 120, spread = 10, basic = false, dodge = false, dodgeSkill = 1 } = {}) {
  const world = createWorld(rules, { seed });
  const players = chars.map((c, i) => addPlayer(world, c, { at: [i * 1.5, 0] }));
  foes.forEach((f, i) => spawnMonster(world, f.id, f.level, [((i % 3) - 1) * 2, spread + Math.floor(i / 3) * 2], { rank: f.rank || 'normal', ...(f.affixes ? { affixes: f.affixes } : {}) }));   // f.affixes: an elite (D9, js/rules/foes.js)
  const dt = 1 / rules.data.combat.tickHz;
  let damage = 0, taken = 0, dodges = 0, contact = null;   // contact: the first blow either way (the fight, not the walk)
  for (let t = 0; t < maxSeconds; t += dt) {
    const inputs = {};
    for (const p of players) inputs[p.id] = botInput(world, p, { basic, dodge, dodgeSkill });
    const ev = step(world, dt, inputs);
    for (const e of ev) { if (e.t === 'dodge') dodges++; if (contact == null && (e.t === 'hit' || e.t === 'miss')) contact = t; }
    for (const e of ev) if (e.t === 'hit') { if (players.some(p => p.id === e.from) || world.units.get(e.from)?.owner) damage += e.amount; else taken += e.amount; } else if (e.t === 'tick') { if (!players.some(p => p.id === e.to)) damage += e.amount; }
    const monstersLeft = [...world.units.values()].some(m => m.kind === 'monster');
    if (!monstersLeft) return { won: true, seconds: Math.round(t * 10) / 10, players: players.map(p => ({ hp: Math.round(p.hp), maxHp: p.maxHp, downed: !!p.downed })), damage: Math.round(damage), taken: Math.round(taken), dodges, fight: Math.round((t - (contact ?? 0)) * 10) / 10, world };
    if (players.every(p => p.downed)) return { won: false, seconds: Math.round(t * 10) / 10, players: players.map(p => ({ hp: 0, maxHp: p.maxHp, downed: true })), damage: Math.round(damage), taken: Math.round(taken), world };
  }
  return { won: false, seconds: maxSeconds, timeout: true, players: players.map(p => ({ hp: Math.round(p.hp), maxHp: p.maxHp, downed: !!p.downed })), damage: Math.round(damage), taken: Math.round(taken), world };
}
