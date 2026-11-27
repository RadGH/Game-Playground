// The map editor through the REAL server process (lessons rule 35): an edit sent on /ws/edit is checked, written to the
// edit files, rebuilds the server's world (its colliders change), reaches every open editor AND every game page as
// 'worldEdit'; undo puts the file back; notes never rebuild the world; and a stable/live build refuses the editor line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, copyFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { PROTOCOL } from '../../js/net/protocol.js';

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = join(HERE, '../..');
const wait = ms => new Promise(r => setTimeout(r, ms));
const port = () => 18900 + Math.floor(Math.random() * 300);

function sock(url) {
  const ws = new WebSocket(url), box = [];
  const c = {
    ws, box, open: new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); ws.on('unexpected-response', (q, r) => rej(new Error('HTTP ' + r.statusCode))); }),
    send: m => ws.send(JSON.stringify(m)),
    // the first message not handed out before that matches (so one that came early is still found)
    used: new Set(),
    next(pred, ms = 30000) { return new Promise((res, rej) => { const t = setInterval(() => { const m = box.find(x => !c.used.has(x) && pred(x)); if (m) { c.used.add(m); clearInterval(t); clearTimeout(to); res(m); } }, 10); const to = setTimeout(() => { clearInterval(t); rej(new Error('timed out waiting: ' + pred)); }, ms); }); },
  };
  ws.on('message', d => box.push(JSON.parse(String(d))));
  return c;
}
async function server(args) {
  const srv = spawn(process.execPath, [join(GAME, 'server/main.mjs'), ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', d => { out += d; }); srv.stderr.on('data', d => { out += d; });
  for (let i = 0; i < 200 && !out.includes('on ws://'); i++) await wait(100);
  assert.ok(out.includes('on ws://'), 'server started: ' + out.slice(-400));
  return { srv, log: () => out };
}

test('an edit goes through the real dev server: written, world rebuilt, sent to editors and game pages, undone', { timeout: 240000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'oathwild-edit-')), saves = mkdtempSync(join(tmpdir(), 'oathwild-saves-'));
  copyFileSync(join(GAME, 'data/map.json'), join(dir, 'map.json'));
  copyFileSync(join(GAME, 'data/edits.json'), join(dir, 'edits.json'));
  const P = port();
  const { srv, log } = await server(['--port', String(P), '--build', 'dev', '--saves', saves, '--edit-dir', dir]);
  try {
    const ed = sock(`ws://127.0.0.1:${P}/ws/edit`), ed2 = sock(`ws://127.0.0.1:${P}/ws/edit`), game = sock(`ws://127.0.0.1:${P}/ws`);
    await Promise.all([ed.open, ed2.open, game.open]);
    ed.send({ t: 'hello', who: 'claude' }); ed2.send({ t: 'hello', who: 'owner' });
    game.send({ t: 'hello', v: PROTOCOL, device: 'dev-edit-test-0001' });
    const st = await ed.next(m => m.t === 'state');
    assert.equal(st.edits.zones.length >= 3, true, 'the starter zones come with the state');
    await game.next(m => m.t === 'welcome');
    // a spot in the open: plant a tree there
    const at = [60, -120];
    const before = await (ed.send({ t: 'probe', at, r: 1, rid: 1 }), ed.next(m => m.t === 'probe'));
    ed.send({ t: 'op', rid: 2, op: { op: 'tree.add', art: 'oak-b', at, scale: 1 } });
    const ok = await ed.next(m => m.t === 'ok' && m.rid === 2, 60000);
    assert.match(ok.id, /^a\d+$/);
    const seen = await ed2.next(m => m.t === 'edit');
    assert.equal(seen.touched, 'trees'); assert.equal(seen.by, 'claude');
    assert.deepEqual(seen.marker.at, at, "Claude's marker moves to where it acted");
    const live = await game.next(m => m.t === 'worldEdit');
    assert.equal(live.touched, 'trees'); assert.ok(live.edits.trees.add.some(t => t.id === ok.id), 'the game page gets the new layer');
    const file = JSON.parse(readFileSync(join(dir, 'edits.json'), 'utf8'));
    assert.ok(file.trees.add.some(t => t.id === ok.id), 'written to edits.json');
    const after = await (ed.send({ t: 'probe', at, r: 1, rid: 3 }), ed.next(m => m.t === 'probe' && m.rid === 3));
    assert.equal(after.solids, before.solids + 1, "the server's own colliders gained the trunk");
    assert.ok(after.trees.some(t => t.art === 'oak-b'));
    // a bad edit is refused with words, nothing written
    ed.send({ t: 'op', rid: 4, op: { op: 'tree.add', art: 'palm', at } });
    assert.match((await ed.next(m => m.rid === 4)).why, /palm/);
    // a note: no rebuild, game pages are not told
    const n0 = game.box.filter(m => m.t === 'worldEdit').length;
    ed2.send({ t: 'op', rid: 5, op: { op: 'note.add', at, text: 'more trees here' } });
    await ed2.next(m => m.rid === 5);
    await ed.next(m => m.t === 'edit' && m.touched === 'notes');
    await wait(300);
    assert.equal(game.box.filter(m => m.t === 'worldEdit').length, n0, 'a note is not a world change');
    // undo twice: the note, then the tree — the file is back as it was
    for (const rid of [6, 7]) { ed.send({ t: 'undo', rid }); await ed.next(m => m.rid === rid, 60000); }
    const back = JSON.parse(readFileSync(join(dir, 'edits.json'), 'utf8'));
    assert.equal(back.trees.add.length, 0); assert.equal(back.notes.length, 0);
    const gone = await (ed.send({ t: 'probe', at, r: 1, rid: 8 }), ed.next(m => m.rid === 8));
    assert.equal(gone.solids, before.solids, 'and the collider went with the undo');
    // a bridge change rewrites map.json in its own layout (one line) and reaches the game with the map
    ed.send({ t: 'op', rid: 9, op: { op: 'bridge.set', id: 'lark_bridge', deck: 5.9 } });
    await ed.next(m => m.rid === 9, 60000);
    const w2 = await game.next(m => m.t === 'worldEdit' && m.touched === 'map');
    assert.equal(w2.map.crossings.find(c => c.id === 'lark_bridge').deck, 5.9);
    const diff = spawnSync('diff', [join(GAME, 'data/map.json'), join(dir, 'map.json')], { encoding: 'utf8' }).stdout.split('\n').filter(l => /^[<>]/.test(l));
    assert.equal(diff.length, 2, 'one line out, one line in:\n' + diff.join('\n'));
    // the CLI talks the same line
    const cli = spawnSync(process.execPath, [join(GAME, 'tools/map-edit.mjs'), 'effect', 'list', '--server', `ws://127.0.0.1:${P}`], { encoding: 'utf8' });
    assert.match(cli.stdout, /fireflies/, cli.stderr);
    for (const c of [ed, ed2, game]) c.ws.close();
  } finally { srv.kill('SIGTERM'); await wait(400); rmSync(dir, { recursive: true, force: true }); rmSync(saves, { recursive: true, force: true }); if (process.env.DEBUG) console.log(log()); }
});

test('a stable (or live) build refuses the editor line', { timeout: 60000 }, async () => {
  const saves = mkdtempSync(join(tmpdir(), 'oathwild-saves-'));
  const P = port();
  const { srv } = await server(['--port', String(P), '--build', 'stable-abc123', '--saves', saves]);
  try {
    const ed = sock(`ws://127.0.0.1:${P}/ws/edit`);
    await assert.rejects(ed.open, /403/);
    const st = await (await fetch(`http://127.0.0.1:${P}/status`)).json();
    assert.equal(st.editor, false);
  } finally { srv.kill('SIGTERM'); await wait(300); rmSync(saves, { recursive: true, force: true }); }
});
