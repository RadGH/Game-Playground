// PLAN rule 8: the sim is pure. A module Worker has no importmap, so a bare import would throw there; this fails first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DATA_FILES } from '../../js/sim/data.js';

const dir = new URL('../../js/sim/', import.meta.url);
const files = readdirSync(dir).filter(f => f.endsWith('.js'));
const code = f => readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');

test('no clocks, randomness, DOM, network or timers in the sim', () => {
  const banned = /\b(Math\.random|Date\.now|new Date|performance\.|document\.|window\.|localStorage|setTimeout|setInterval|WebSocket|XMLHttpRequest|process\.|require\()/;
  const allowed = new Set(['worker.js']); // the wrapper is where real time comes in
  for (const f of files) {
    if (allowed.has(f)) continue;
    const hit = code(f).match(banned);
    assert.equal(hit, null, `${f}: ${hit?.[0]}`);
  }
});

test('only worker.js touches self, and data.js alone may fetch', () => {
  for (const f of files) {
    const text = code(f);
    if (f !== 'worker.js') assert.ok(!/\bself\./.test(text), f);
    if (f !== 'data.js') assert.ok(!/\bfetch\(/.test(text), f);
  }
});

test('every import is a relative file: nothing bare, no three, no node built-ins, no import attributes', () => {
  for (const f of files) {
    const text = code(f);
    for (const m of text.matchAll(/(?:import|from)\s*\(?['"]([^'"]+)['"]/g)) assert.ok(m[1].startsWith('./'), `${f}: ${m[1]}`);
    assert.ok(!/with\s*\{\s*type/.test(text), `${f}: import attributes break Safari and older Chrome`);
  }
});

test('the state is plain data: a tick leaves nothing JSON would lose', async () => {
  const { newSim, run } = await import('./helpers.js');
  const sim = newSim(1);
  run(sim, 2000);
  const walk = v => {
    if (v === undefined || typeof v === 'function' || (typeof v === 'number' && !Number.isFinite(v))) throw new Error('not plain data');
    if (v && typeof v === 'object') {
      assert.ok(Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype, 'a class instance in the state');
      for (const x of Object.values(v)) walk(x);
    }
  };
  walk(sim.state);
});

test('player-facing data uses no banned words', () => {
  const data = new URL('../../data/', import.meta.url);
  const text = DATA_FILES.map(f => readFileSync(new URL(`${f}.json`, data), 'utf8')).join('\n').toLowerCase();
  for (const word of ['ember', 'veil', 'muster', 'mythic', 'horde', 'hearthstone']) assert.ok(!new RegExp(`\\b${word}\\b`).test(text), word);   // whole words: 'members' is not a name
});
