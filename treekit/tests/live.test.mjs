// Tree Kit live channel, through the REAL server (lessons rule 35): start tools/live.mjs on a spare port with copies of
// the data files, listen on its event stream like the page does, and drive it with the real command line.
//   node --test treekit/tests/live.test.mjs
import { fileURLToPath } from 'node:url';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);

const HERE = fileURLToPath(new URL('.', import.meta.url));
const LIVE = path.join(HERE, '../tools/live.mjs'), CLI = path.join(HERE, '../tools/tree-edit.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'treekit-live-'));
const FILE = path.join(tmp, 'species.json');
fs.copyFileSync(path.join(HERE, '../data/species.json'), FILE);
const PORT = 18670 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;
let server;

before(async () => {
  server = spawn(process.execPath, [LIVE, '--port', String(PORT), '--host', '127.0.0.1', '--file', FILE, '--draft', path.join(tmp, 'draft.json'), '--notes', path.join(tmp, 'notes.json')], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((res, rej) => { server.stdout.on('data', d => /live channel on/.test(d) && res()); server.on('exit', c => rej(new Error('live server exited ' + c))); setTimeout(() => rej(new Error('live server did not start')), 20000); });
});
after(() => { server?.kill(); fs.rmSync(tmp, { recursive: true, force: true }); });

/** Listen on /events like the page: collects { event, data } until stopped. */
async function listen() {
  const ac = new AbortController(), got = [];
  const r = await fetch(BASE + '/events', { signal: ac.signal });
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = '';
  (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = /^event: (.*)$/m.exec(block)?.[1], data = /^data: (.*)$/m.exec(block)?.[1];
          if (ev) got.push({ event: ev, data: JSON.parse(data), at: Date.now() });
        }
      }
    } catch { /* stopped */ }
  })();
  const waitFor = async (pred, ms = 3000) => { const t0 = Date.now(); for (;;) { const f = got.find(pred); if (f) return f; if (Date.now() - t0 > ms) throw new Error('no such event within ' + ms + ' ms: ' + JSON.stringify(got.map(g => g.event))); await new Promise(r => setTimeout(r, 25)); } };
  return { got, waitFor, stop: () => ac.abort() };
}
const cli = (...a) => run(process.execPath, [CLI, ...a, '--port', String(PORT)], { timeout: 20000 });

test('a knob set from the command line reaches an open page within a second, marked as Claude\'s', async () => {
  const L = await listen();
  await L.waitFor(e => e.event === 'hello');
  const t0 = Date.now();
  const { stdout } = await cli('set', 'oak', 'trunk.radius', '1.3');
  assert.match(stdout, /oak trunk\.radius = 1\.3/);
  const ev = await L.waitFor(e => e.event === 'species' && e.data.id === 'oak');
  assert.ok(ev.at - t0 < 1000, `${ev.at - t0} ms`);
  assert.equal(ev.data.species.trunk.radius, 1.3);
  assert.equal(ev.data.last.by, 'claude');
  assert.deepEqual(ev.data.dirty, ['oak']);
  assert.equal((await cli('get', 'oak', 'trunk.radius')).stdout.trim(), '1.3');
  L.stop();
});

test('the page\'s own change (by the owner) shows in the command line; save writes the file and re-measures the game sizes', async () => {
  const r = await fetch(BASE + '/api/set', { method: 'POST', body: JSON.stringify({ id: 'oak', path: 'leaves.tint', value: [0.7, 1.1, 0.4], by: 'owner' }) }).then(r => r.json());
  assert.deepEqual(r.value, [0.7, 1.1, 0.4]);
  const st = (await cli('status')).stdout;
  assert.match(st, /unsaved: oak/);
  assert.match(st, /last change: owner — oak leaves\.tint/);
  const L = await listen();
  const { stdout } = await cli('save');
  assert.match(stdout, /saved/);
  assert.match(stdout, /oak-a trunk: 0\.\d+ → 1\.\d+ m/, 'a thicker oak trunk gives the game a thicker collider');
  await L.waitFor(e => e.event === 'saved');
  const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  assert.equal(saved.species.oak.trunk.radius, 1.3);
  assert.ok(saved.oathwild.trees['oak-a'].trunk > 1.5, `measured ${saved.oathwild.trees['oak-a'].trunk}`);
  assert.match((await cli('status')).stdout, /unsaved: nothing/);
  L.stop();
});

test('notes: the owner pins one on a tree, the command line lists it, done turns it done for the page', async () => {
  const L = await listen();
  const n = await fetch(BASE + '/api/notes', { method: 'POST', body: JSON.stringify({ species: 'birch', text: 'trunk too thin', at: [0.4, 3.2, 0.1], by: 'owner' }) }).then(r => r.json());
  assert.equal(n.note.status, 'open');
  const list = (await cli('notes')).stdout;
  assert.match(list, new RegExp(`#${n.note.id} \\[open\\] birch at 0\\.4, 3\\.2, 0\\.1 — owner: "trunk too thin"`));
  await cli('done', String(n.note.id), 'thickened', 'it');
  const ev = await L.waitFor(e => e.event === 'notes' && e.data.notes.some(x => x.id === n.note.id && x.status === 'done'));
  const done = ev.data.notes.find(x => x.id === n.note.id);
  assert.equal(done.reply, 'thickened it'); assert.equal(done.doneBy, 'claude');
  assert.doesNotMatch((await cli('notes')).stdout, /trunk too thin/, 'done notes leave the open list');
  assert.match((await cli('notes', '--all')).stdout, /\[done\].*trunk too thin/);
  L.stop();
});

test('bad requests get a reason a person can read; revert puts a tree back', async () => {
  await assert.rejects(cli('set', 'oak', 'trunk.colour', '2'), /no knob "trunk\.colour"/);
  await assert.rejects(cli('set', 'plaidwood', 'trunk.radius', '2'), /no tree "plaidwood"/);
  await cli('set', 'birch', 'crown.radius', '5');
  await cli('revert', 'birch');
  const saved = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  assert.equal(JSON.parse((await cli('get', 'birch', 'crown')).stdout).radius, saved.species.birch.crown.radius);
});

test('the server hands out the page itself, and refuses private paths', async () => {
  const r = await fetch(BASE + '/treekit/');
  assert.equal(r.status, 200); assert.match(await r.text(), /Tree Kit/);
  assert.equal((await fetch(BASE + '/.git/config')).status, 403);
});
