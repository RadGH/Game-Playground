// node prototypes/oathwild/tools/sim-press.mjs [--class warrior] [--levels 1,5,10] [--gear normal|magic]
// Report #192 / #225 / #228 (owner 2026-11-29..12-01: "All of my abilities do less damage than a regular auto attack";
// "Basic starting weapon does more damage than fireball"): for each class plan and level, the average damage of ONE
// weapon attack vs ONE press of every damaging spell on the bar (all its hits on one target, damage over time left
// out), against a level-matched training target with no armour. Prints the ratio press / auto attack.
import { bootRules } from '../js/rules/boot.js';
import { createWorld, addPlayer, spawnMonster, step, castSpell, castRefusal } from '../js/rules/combat.js';
import { buildCharacter } from '../js/rules/hero-ai.js';
import { castRow, barFor } from '../js/rules/classes.js';
import { PLANS, PLAN_SKILLS } from '../tests/rules/plans.mjs';

export function pressReport(rules, plan, level, { gear = 'magic', seed = 11, tries = 12, char = null, skills = null } = {}) {
  const ch = char || buildCharacter(rules, plan.slice(0, level), { seed, gearLevel: level > 1 ? level : null, gearRarity: gear, skills: skills || {} });
  level = ch.level || level;
  const runOne = (fn, seconds) => {
    let total = 0, n = 0;
    for (let k = 0; k < tries; k++) {
      const world = createWorld(rules, { seed: seed + k });
      const p = addPlayer(world, ch, { at: [0, 0] });
      p.mp = p.maxMp = 9999;
      const m = spawnMonster(world, 'road_thug', level, [0, 2.2]);
      m.maxHp = m.hp = 1e9; m.armor = 0; m.magicResist = 0; m.speed = 0; m.dmg = [0, 0]; m.windupSeconds = 999;
      p.facing = 0;
      const aim = { origin: [0, 1.5, 0], dir: [0, 0, 1] };
      fn(world, p, aim);
      const dt = 1 / rules.data.combat.tickHz;
      for (let t = 0; t < seconds; t += dt) {
        const ev = step(world, dt, { [p.id]: { aim, ...(t === 0 && fn.input ? fn.input : {}) } });
        for (const e of ev) if (e.t === 'hit' && e.from === p.id && e.to === m.id) { total += e.amount; }
        if (m.x !== 0 || m.z !== 2.2) { m.x = 0; m.z = 2.2; }
      }
      n++;
    }
    return total / n;
  };
  const autoFn = () => {}; autoFn.input = { attack: true };
  const auto = runOne(autoFn, 0.6);   // (one swing: the blow lands on its contact moment, up to 0.45 s in — report #215)
  const rows = [];
  for (const id of barFor(rules, ch).filter(Boolean)) {
    const row = castRow(rules, ch, id);
    if (!row || !row.mult || row.target === 'ally' || row.pet || row.summon || row.form) continue;
    const press = runOne((w, p, aim) => { const ok = castSpell(w, p, id, { aim, at: [0, 0, 2.2] }); if (!ok) throw new Error('refused ' + id); }, (row.cast || 0) + (row.delay || 0) + (row.repeats || 1) * (row.repeatEvery || 0.5) + 2.5);
    rows.push({ id, name: row.name, press: Math.round(press), ratio: Math.round(press / Math.max(1, auto) * 100) / 100, cd: row.cooldown, cast: row.cast || 0 });
  }
  return { weapon: ch.gear.weapon?.name || ch.gear.weapon?.baseKey, auto: Math.round(auto), rows };
}

if (process.argv[1]?.endsWith('sim-press.mjs') && !process.argv.includes('--ttk')) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const rules = await bootRules({ seed: 7 });
  if (arg('--char')) { const { readFileSync } = await import('node:fs'); const r = pressReport(rules, null, 1, { char: JSON.parse(readFileSync(arg('--char'), 'utf8')) }); console.log(`[${r.weapon}] auto ${r.auto}: ` + r.rows.map(x => `${x.name} ${x.press} (x${x.ratio})`).join(', ')); process.exit(0); }
  const classes = arg('--class') ? arg('--class').split(',') : Object.keys(PLANS);
  const levels = (arg('--levels') || '1,5,10').split(',').map(Number);
  for (const c of classes) for (const L of levels) {
    const r = pressReport(rules, PLANS[c], L, { gear: arg('--gear') || 'magic', skills: PLAN_SKILLS[c] });
    console.log(`${c} L${L} [${r.weapon}] auto ${r.auto}: ` + r.rows.map(x => `${x.name} ${x.press} (x${x.ratio})`).join(', '));
  }
}

/**
 * Time to kill (report #192 "Enemies I was fighting have 4000 hp and my weapon does 20"): seconds for this hero to kill
 * a still level-matched monster with the MEDIAN health of every monster kind at that level (no armour), weapon only
 * vs weapon + every damaging bar spell cast the moment it is ready (mana unlimited).
 */
export function ttkReport(rules, ch, level, { seed = 5, limit = 120 } = {}) {
  const probe = createWorld(rules, { seed });
  const hps = [];
  for (const id of Object.keys(rules.data.monsters.monsters)) { try { const m = spawnMonster(probe, id, level, [0, 0]); if (m) hps.push(m.maxHp); } catch { /* not a fighter */ } }
  hps.sort((a, b) => a - b);
  const hp = hps[hps.length >> 1];
  const bar = barFor(rules, ch).filter(Boolean).filter(id => { const r = castRow(rules, ch, id); return r && r.mult && r.target !== 'ally' && !r.pet && !r.summon && !r.form; });
  const run = useSpells => {
    const world = createWorld(rules, { seed });
    const p = addPlayer(world, ch, { at: [0, 0] });
    p.mp = p.maxMp = 1e6;
    const m = spawnMonster(world, 'road_thug', level, [0, 2.2]);
    m.maxHp = m.hp = hp; m.armor = 0; m.magicResist = 0; m.speed = 0; m.dmg = [0, 0]; m.windupSeconds = 999;
    const aim = { origin: [0, 1.5, 0], dir: [0, 0, 1] };
    const dt = 1 / rules.data.combat.tickHz;
    for (let t = 0; t < limit; t += dt) {
      if (useSpells && !p.casting && !p.channel && !p.rush) for (const id of bar) if (!castRefusal(world, p, id)) { castSpell(world, p, id, { aim, at: [0, 0, 2.2] }); break; }
      step(world, dt, { [p.id]: { aim, attack: true } });
      if (!m.alive) return Math.round(t * 10) / 10;
      m.x = 0; m.z = 2.2; p.x = 0; p.z = 0;
    }
    return limit;
  };
  return { hp, weapon: run(false), withSpells: run(true) };
}

if (process.argv[1]?.endsWith('sim-press.mjs') && process.argv.includes('--ttk')) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const rules = await bootRules({ seed: 7 });
  const classes = arg('--class') ? arg('--class').split(',') : Object.keys(PLANS);
  const levels = (arg('--levels') || '1,5,10').split(',').map(Number);
  for (const c of classes) {
    const cells = levels.map(L => {
      const ch = buildCharacter(rules, PLANS[c].slice(0, L), { seed: 11, gearLevel: L > 1 ? L : null, gearRarity: arg('--gear') || 'magic', skills: PLAN_SKILLS[c] || {} });
      const r = ttkReport(rules, ch, L);
      return `L${L} hp ${r.hp}: ${r.weapon}s / ${r.withSpells}s`;
    });
    console.log(`${c.padEnd(13)} ${cells.join(' | ')}`);
  }
}
