// Every window action the browser sends fits the server's protocol (owner report #139, 2026-11-27: "the Take button does
// not work for loot, but Take all does" — area looting added a `from` field to loot-take that js/net/protocol.js did not
// list, so the hub dropped every Take as a bad frame, silently). Reads every `app.act('name', { … })` / `go('name', { … })`
// in js/client and checks the action and each field against ACTS through the real parseFrame.
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ACTS, parseFrame } from '../../js/net/protocol.js';

const SAMPLE = { number: 1, array: [], object: {}, boolean: true };   // a value of each field type
const ROOT = fileURLToPath(new URL('../../js/client/', import.meta.url));
const files = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : []; });

test('every action the client sends is in ACTS, with only fields ACTS allows (a stray field drops the whole message)', () => {
  const seen = [];
  for (const f of files(ROOT)) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/(app\.act|\bgo)\('([a-z][a-z-]*)'(?:,\s*\{([^{}]*)\})?/g)) {
      const [, fn, a, body] = m;
      if (fn === 'go' && !Object.hasOwn(ACTS, a)) continue;          // go('worlds', …): a screen change, not an action
      const keys = (body || '').split(',').map(s => s.split(':')[0].trim()).filter(k => /^[a-z]\w*$/i.test(k));
      const where = `${f.slice(ROOT.length)}: ${fn}('${a}', { ${keys.join(', ')} })`;
      assert.ok(Object.hasOwn(ACTS, a), `${where} — no such action in js/net/protocol.js ACTS`);
      // the window helpers (`go`) add the box id; a string stands in for every value
      const msg = { t: 'act', a, ...(fn === 'go' ? { id: 'k1' } : {}), ...Object.fromEntries(keys.map(k => [k, SAMPLE[ACTS[a].find(x => x[0] === k)?.[1]] ?? 'x'])) };
      const r = parseFrame(JSON.stringify(msg));
      assert.ok(!r.bad, `${where} — the hub would drop it (${r.bad})`);
      seen.push(a);
    }
  }
  assert.ok(seen.includes('loot-take') && seen.length > 30, `found the client's actions (${seen.length})`);
});
