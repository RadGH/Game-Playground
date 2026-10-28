// M1 determinism (PLAN §4.3): no clock, no Math.random, no DOM under js/sim and js/world, and the
// same seed with the same orders gives the same world after 2,000 ticks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadData } from '../tools/lib-data.mjs';
import { createWorld } from '../js/world/world.js';
import { createRng } from '../js/sim/rng.js';

function files(dir) {
  const out = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...files(p));
    else if (f.endsWith('.js')) out.push(p);
  }
  return out;
}
const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

test('no Math.random, clock, DOM, fetch or engine-dependent maths under js/sim and js/world', () => {
  const bad = /Math\.random|\bDate\b|performance\.|\bdocument\.|\bwindow\.|\bfetch\(|setTimeout|setInterval|requestAnimationFrame|Math\.(sin|cos|tan|atan2?|exp|pow|log|hypot)\(/;
  const list = [...files(join(ROOT, 'js/world')), ...(() => { try { return files(join(ROOT, 'js/sim')); } catch { return []; } })()];
  assert.ok(list.length >= 10);
  for (const f of list) {
    const src = strip(readFileSync(f, 'utf8'));
    const m = src.match(bad);
    assert.equal(m, null, `${f.replace(ROOT, '')} uses ${m && m[0]}`);
  }
});

function scripted(seed) {
  const w = createWorld(loadData(), { seed, size: 'small' });
  const r = createRng(seed).split('test-orders');
  const { g, meta } = w;
  w.setWind(1, 2);
  for (let t = 0; t < 2000; t++) {
    if (t % 50 === 0) {
      const x = meta.hq.x + r.range(-200, 200), y = meta.hq.y + r.range(-200, 200);
      switch (r.int(6)) {
        case 0: w.blast(x, y, r.range(5, 16), 1 + r.int(2)); break;
        case 1: w.igniteArea(x, y, 3); break;
        case 2: w.frost(x, y, 10); break;
        case 3: w.lightning(meta.fords[0].x, meta.fords[0].y); break;
        case 4: w.rain(x, y, 40, 200); break;
        default: w.paint(x, y, 4, 'dry_grass'); w.ignite(x, y);
      }
    }
    if (t === 900) w.setWind(5, 1);
    w.step();
    w.drainEvents();
  }
  return { hash: w.hash(), tick: w.tick, burning: w.fire.burning, debris: w.debris.stats.spawned, g };
}

test('same seed + same orders = same world after 2,000 ticks', () => {
  const a = scripted(31337), b = scripted(31337), c = scripted(31338);
  assert.equal(a.tick, 2000);
  assert.ok(a.debris > 0, 'the run had blasts in it');
  assert.equal(a.hash, b.hash);
  assert.notEqual(a.hash, c.hash);
});

test('rng streams are named: adding a stream never shifts another', () => {
  const r1 = createRng(5);
  const fire1 = r1.split('fire').next();
  const r2 = createRng(5);
  r2.split('newsystem').next();
  assert.equal(r2.split('fire').next(), fire1);
  const s = createRng(9); s.next(); const saved = s.save(); const v = s.next();
  const t = createRng(0, saved); assert.equal(t.next(), v, 'save/load continues the stream');
});
