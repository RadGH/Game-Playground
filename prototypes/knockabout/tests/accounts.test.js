// games.radgh.com accounts in Knockabout (2026-10-23): the server's fighter save (server/accounts.js) with a pretend
// redeem, and the admin feed / action through a real server process (server/main.mjs + Tumblefair's server/rgs.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import http from 'node:http';
import { createAccounts } from '../server/accounts.js';

const look = (race = 'elf') => ({ race, seed: 5, v: 1, wear: { hat: { id: 'none' } } });
const users = { t1: { id: 'u-1', username: 'rad' }, t2: { id: 'u-1', username: 'rad' }, t3: { id: 'u-1', username: 'rad' }, t4: { id: 'u-1', username: 'rad' }, n1: { id: 'u-2', username: 'new' } };
const mk = () => { const used = new Set(); return createAccounts({ redeem: async t => { if (used.has(t)) return null; used.add(t); return users[t] || null; } }); };

test('sign-in: the guest fighter becomes the account one; a second device keeps the account one; saves stick', async () => {
  const A = mk();
  let r = await A.handle({ ticket: 't1', guest: { name: 'Bonk', look: look() } });
  assert.equal(r.code, 200); assert.equal(r.body.note, 'moved'); assert.equal(r.body.profile.name, 'Bonk'); assert.equal(r.body.account.username, 'rad');
  r = await A.handle({ ticket: 't2', guest: { name: 'Other', look: look('dwarf') } });
  assert.equal(r.body.note, 'kept'); assert.equal(r.body.profile.name, 'Bonk');
  r = await A.handle({ ticket: 't3', save: { name: 'Bonk II', look: look('human') } });
  assert.equal(r.code, 200); assert.equal(A.get('u-1').name, 'Bonk II'); assert.equal(A.get('u-1').look.race, 'human');
  r = await A.handle({ ticket: 't4', guest: { name: 'Bonk II', look: look('human') } });
  assert.equal(r.body.note, undefined, 'the same fighter: nothing to say');
  r = await A.handle({ ticket: 'n1' });
  assert.equal(r.body.note, 'new'); assert.equal(r.body.profile, null);
});

test('a used, unknown or missing ticket is refused; a user id from the browser is ignored', async () => {
  const A = mk();
  await A.handle({ ticket: 't1', guest: { name: 'Bonk', look: look() } });
  assert.equal((await A.handle({ ticket: 't1', save: { name: 'x', look: look() } })).code, 401);
  assert.equal((await A.handle({ ticket: 'zzz' })).code, 401);
  assert.equal((await A.handle({ id: 'u-1', save: { name: 'x', look: look() } })).code, 400);
  assert.equal(A.get('u-1').name, 'Bonk');
  assert.equal((await A.handle({ ticket: 't2', save: { name: 'x', look: 'not a look' } })).code, 400);
});

// ---- a real server: /account with a pretend rgs-api, and the admin feed -----------------------------------------
const HERE = dirname(fileURLToPath(import.meta.url));
// the server needs its own `ws` install; a bare checkout (the publish gate's `git archive` copy) has none — skip there
const NO_WS = (() => { try { createRequire(join(HERE, '../server/main.mjs')).resolve('ws'); return false; } catch { return 'no node_modules/ws in this copy'; } })();
async function server(env, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'ka-acct-'));
  mkdirSync(join(dir, 'feedback'), { recursive: true });
  writeFileSync(join(dir, 'feedback', '1.json'), JSON.stringify({ id: 1, at: '2026-10-23T10:00:00.000Z', kind: 'bug', name: 'Pip', text: 'fell through', state: 'new', debug: { screen: 'match' } }));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const p = spawn(process.execPath, [join(HERE, '../server/main.mjs'), '--port', String(port), '--host', '127.0.0.1', '--data', dir], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start')), 8000); p.stdout.on('data', d => { if (String(d).includes('on http://')) { clearTimeout(t); res(); } }); p.on('exit', c => rej(new Error('exit ' + c))); });
  try { await fn(`http://127.0.0.1:${port}`, dir); } finally { const gone = new Promise(r => p.once('exit', r)); p.kill('SIGTERM'); await gone; rmSync(dir, { recursive: true, force: true }); }
}

test('server: the admin feed is off without RGS_ADMIN_SECRET, locked with it, and marks reports', { skip: NO_WS }, async () => {
  await server({ RGS_ADMIN_SECRET: '' }, async base => {
    assert.equal((await fetch(base + '/internal/admin/feed', { headers: { 'x-rgs-admin': 'x' } })).status, 404);
  });
  await server({ RGS_ADMIN_SECRET: 'ka-secret' }, async (base, dir) => {
    assert.equal((await fetch(base + '/internal/admin/feed')).status, 403);
    assert.equal((await fetch(base + '/internal/admin/feed', { headers: { 'x-rgs-admin': 'wrong' } })).status, 403);
    const j = await (await fetch(base + '/internal/admin/feed', { headers: { 'x-rgs-admin': 'ka-secret' } })).json();
    assert.equal(j.game, 'knockabout'); assert.deepEqual(j.online, { rooms: 0, players: 0 });
    assert.equal(j.reports[0].id, 1); assert.equal(j.reports[0].page, 'match');
    assert.ok(Array.isArray(j.ratings)); assert.ok(j.counts && j.insights);
    const r = await fetch(base + '/internal/admin/action', { method: 'POST', headers: { 'x-rgs-admin': 'ka-secret' }, body: JSON.stringify({ action: 'report', ids: [1], state: 'declined', note: 'not a bug' }) });
    assert.deepEqual(await r.json(), { ok: true, changed: 1 });
    assert.equal(JSON.parse(readFileSync(join(dir, 'feedback', '1.json'), 'utf8')).state, 'declined');
  });
});

test('server: POST /account redeems the ticket with RGS_API and keeps the fighter', { skip: NO_WS }, async () => {
  const api = http.createServer((req, res) => { let b = ''; req.on('data', c => { b += c; }); req.on('end', () => {
    const { ticket } = JSON.parse(b || '{}');
    if (req.url === '/api/auth/redeem' && ticket === 'good') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ user: { id: 'u-5', username: 'zed' }, game: 'knockabout' })); return; }
    res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { code: 'bad_ticket' } }));
  }); });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  try {
    await server({ RGS_API: `http://127.0.0.1:${api.address().port}/api` }, async base => {
      const post = body => fetch(base + '/account', { method: 'POST', body: JSON.stringify(body) });
      const a = await post({ ticket: 'good', guest: { name: 'Zed', look: look() } });
      assert.equal(a.status, 200); const j = await a.json();
      assert.equal(j.note, 'moved'); assert.equal(j.profile.name, 'Zed');
      assert.equal((await post({ ticket: 'bad' })).status, 401);
    });
  } finally { api.close(); }
});
