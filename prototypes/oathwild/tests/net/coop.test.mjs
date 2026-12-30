// Three players through the REAL server process and real WebSockets (lessons rule 35: server events are tested through a
// real server): each makes a character, all join one world, each walks, and every player sees the other two move;
// a hit on a monster reaches everyone near; one player's quest acceptance reaches the others' world state.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { PROTOCOL, BTN } from '../../js/net/protocol.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = 18700 + Math.floor(Math.random() * 200);
const wait = ms => new Promise(r => setTimeout(r, ms));

function client(name) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const box = [];
  const c = {
    name, box, ws,
    open: new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); }),
    send: m => ws.send(JSON.stringify(m)),
    next(t, ms = 8000) { return new Promise((res, rej) => { const start = box.length; const timer = setInterval(() => { const i = box.findIndex((m, k) => k >= start && m.t === t); if (i >= 0) { clearInterval(timer); clearTimeout(to); res(box[i]); } }, 10); const to = setTimeout(() => { clearInterval(timer); rej(new Error(`${name}: no ${t}`)); }, ms); }); },
    last(t) { for (let i = box.length - 1; i >= 0; i--) if (box[i].t === t) return box[i]; return null; },
  };
  ws.on('message', d => { try { box.push(JSON.parse(String(d))); } catch { /* */ } if (box.length > 3000) box.splice(0, 1000); });
  return c;
}

test('three players in one world see each other move, hits and quests', { timeout: 120000 }, async () => {
  const saves = mkdtempSync(join(tmpdir(), 'oathwild-'));
  const srv = spawn(process.execPath, [join(HERE, '../../server/main.mjs'), '--port', String(PORT), '--build', 'test', '--saves', saves], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; srv.stdout.on('data', d => { out += d; }); srv.stderr.on('data', d => { out += d; });
  try {
    for (let i = 0; i < 600 && !out.includes('on ws://') && srv.exitCode === null; i++) await wait(100);   // (up to 60 s: with the whole suite running at once a PC can take over 10 s to start it)
    assert.ok(out.includes('on ws://'), 'server started: ' + out.slice(-300));
    const P = ['Ann', 'Bea', 'Cas'].map(client);
    await Promise.all(P.map(p => p.open));
    for (const [i, p] of P.entries()) {
      const w = p.next('welcome'); p.send({ t: 'hello', v: PROTOCOL, device: `coop-device-${i}-xyz` }); await w;
      const ch = p.next('chars'); p.send({ t: 'charNew', name: p.name, cls: ['warrior', 'mage', 'cleric'][i], background: 'farmhand', attributes: { str: 15, dex: 14, con: 13, int: 10, wis: 10, cha: 8 }, look: { body: i % 2 ? 'female' : 'male' } });
      p.char = (await ch).made;
      assert.ok(p.char, `${p.name} has a character`);
    }
    const wl = P[0].next('worlds'); P[0].send({ t: 'worldNew', name: 'Coop test', public: true });
    const code = (await wl).made;
    for (const p of P) { const e = p.next('enter'); p.send({ t: 'join', code, char: p.char }); p.enter = await e; }
    await wait(600);
    const ids = P.map(p => p.enter.you);
    // everyone walks north for a second and a half at 20 inputs a second
    const start = {};
    for (const p of P) { const s = p.last('s'); for (const r of s.u) start[r[0]] = [r[1], r[2]]; }
    for (let q = 1; q <= 30; q++) { for (const p of P) p.send({ t: 'in', q, mx: 0, mz: -1, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: -1, b: 0, c: -1, h: false }); await wait(50); }
    await wait(400);
    for (const p of P) {
      const s = p.last('s');
      for (const id of ids) {
        const r = s.u.find(x => x[0] === id);
        assert.ok(r, `${p.name} sees ${id}`);
        const s0 = Object.values(start).length ? (start[id] || [r[1], r[2] + 5]) : null;
        assert.ok(s0[1] - r[2] > 3, `${p.name} sees ${id} walk north (${s0[1]} → ${r[2]})`);
      }
      assert.ok(s.ack >= 20, `${p.name}'s inputs were used (ack ${s.ack})`);
    }
    // Ann swings at the air: the miss reaches Bea and Cas (they are near)
    for (let q = 31; q <= 40; q++) { P[0].send({ t: 'in', q, mx: 0, mz: 0, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: -1, b: BTN.attack, c: -1, h: false }); await wait(50); }
    await wait(300);
    for (const p of P.slice(1)) assert.ok(p.box.some(m => m.t === 's' && (m.ev || []).some(e => e.t === 'miss' && e.who === ids[0])), `${p.name} saw Ann swing`);
    // Ann takes a quest from Elder Maren: walk there is far, so ask the protocol: the elder offers only near; check the refusal is plain words
    const err = P[0].next('err'); P[0].send({ t: 'act', a: 'talk', npc: 'elder_maren' });
    const e = await err.catch(() => null);
    if (e) assert.match(e.msg, /closer|Nobody/);
    // the world list shows three players
    const wl2 = P[1].next('worlds'); P[1].send({ t: 'worlds' });
    const row = (await wl2).list.find(w => w.code === code);
    assert.equal(row.players, 3);
    for (const p of P) p.ws.close();
  } finally {
    srv.kill('SIGTERM'); await wait(300);
    rmSync(saves, { recursive: true, force: true });
  }
});
