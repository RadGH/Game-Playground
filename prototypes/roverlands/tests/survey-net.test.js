// Expansion 1 M10 through the REAL server (server/main.mjs on a spare port) with real WebSocket clients made by the
// game's own js/net/client.js: a County room on a small made-up place (tests/survey-place.js, its survey grid sent as
// the room's test sites — plain JSON arrays, the way a file gives them). Ann buys a Weather Mast with her starting gold,
// spawns its crate, sets it up on the hill; Bo, in the same room, is told about the kit. Ann leaves and comes back (the
// same device): the kit is still standing — it came back from her saved profile — and Bo sees it again.
// Run: node --test prototypes/roverlands/tests/survey-net.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { connect } from '../js/net/client.js';
import { surveyGrid, placeView } from '../js/game/survey.js';
import { fakeWorld } from './survey-place.js';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8584, WS = `ws://127.0.0.1:${PORT}/ws`;
const G = surveyGrid(fakeWorld()), V = placeView(G);
const SITES = { home: { x: 0, z: 100, r: 20 }, flags: [], pads: [], places: fakeWorld().sites.places,
  surveyGrid: { ...G, h: [...G.h].map(v => Math.round(v * 100) / 100), road: [...G.road], water: [...G.water], ground: [...G.ground] } };
const Q = [0, 0, 0, 1];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 8000, what = 'condition') { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + (typeof what === 'function' ? what() : what)); await sleep(15); } }

let proc, dir;
const OPEN = new Set();
test.before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'roverlands-survey-'));
  writeFileSync(join(dir, 'sites.json'), JSON.stringify(SITES));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', join(dir, 'data'), '--build', 'svtest'],
    { env: { ...process.env, ROVERLANDS_TEST_SITES: join(dir, 'sites.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  await until(() => out.includes('roverlands svtest on'), 8000, 'server start');
});
test.after(() => { for (const n of OPEN) { try { n.close(); } catch { /* closed */ } } proc?.kill('SIGTERM'); try { rmSync(dir, { recursive: true, force: true }); } catch { /* tmp */ } });

async function client(opts) {
  const net = await connect({ online: true, url: WS, name: 'P', look: { race: 'human', seed: 3 }, ...opts });
  const got = [];
  net.on('msg', m => got.push(m)); net.on('room', m => got.push(m));
  net.got = got;
  net.wait = (t, pred = () => true, ms) => until(() => got.slice().reverse().find(m => m.t === t && pred(m)), ms, () => t + ' (denies: ' + got.filter(m => m.t === 'deny').map(m => m.why).join(' | ') + '; jobs: ' + got.filter(m => m.t === 'job').map(m => m.id + ':' + m.k).join(',') + ')');
  OPEN.add(net);
  return net;
}
const at = (x, z, lift = 0) => [x, V.heightAt(x, z) + lift, z];

test('a kit set up online: a friend sees it; leaving and coming back keeps it (saved in the profile)', { timeout: 60000 }, async () => {
  const a = await client({ name: 'Ann', device: 'device-sv-ann-00000001', create: { mode: 'county', seed: 7 } });
  const b = await client({ name: 'Bo', device: 'device-sv-bo-000000002', code: a.room.code });
  await a.wait('room', m => m.players.length === 2);
  a.send({ t: 'start' });
  await a.wait('room', m => m.phase === 'play');
  // Ann buys the Weather Mast with her starting gold (200) and spawns its crate on the hill
  a.send({ t: 'buy', item: 'weather_mast' });
  await a.wait('profile', m => m.profile.owned.kits.includes('weather_mast'));
  a.send({ t: 'pos', me: { p: at(398, -400), yaw: 0 } }); b.send({ t: 'pos', me: { p: at(0, 100), yaw: 0 } });
  await sleep(80);
  a.send({ t: 'job', id: 'survey', step: 'spawn', kit: 'weather_mast', p: at(400, -400) });
  const sp = await a.wait('job', m => m.id === 'survey' && m.k === 'spawned');
  await b.wait('job', m => m.k === 'crates' && m.list.some(c => c.id === sp.ent));
  // Ann's machine simulates the crate: it reports it on the hilltop; she holds E beside it for the setup time
  const pose = () => a.send({ t: 'pos', me: { p: at(398.5, -400), yaw: 0 }, ents: [{ id: sp.ent, p: at(400, -400, 0.4), q: Q, v: [0, 0, 0], w: [0, 0, 0] }] });
  pose(); await sleep(80);
  a.send({ t: 'job', id: 'survey', step: 'begin', to: sp.ent });
  await sleep(5200);
  pose(); await sleep(60);
  a.send({ t: 'job', id: 'survey', step: 'setup', to: sp.ent });
  const up = await a.wait('job', m => m.id === 'survey' && m.k === 'setup', 5000);
  assert.equal(up.kit, 'weather_mast');
  // Bo is told about the kit
  const seen = await b.wait('job', m => m.k === 'sites' && m.list.length === 1);
  assert.equal(seen.list[0].kit, 'weather_mast');
  // Ann's profile carries it
  const pa = await a.wait('profile', m => m.profile.sites?.length === 1);
  assert.equal(pa.profile.sites[0].paid, false);
  // Ann leaves; Bo stops seeing it (the kit belongs to Ann's profile)
  a.close(); OPEN.delete(a);
  await b.wait('job', m => m.k === 'sites' && m.list.length === 0, 15000);
  // Ann comes back on the same device: her kit is standing again, for her and for Bo
  const a2 = await client({ name: 'Ann', device: 'device-sv-ann-00000001', code: b.room.code });
  a2.send({ t: 'pos', me: { p: at(0, 100), yaw: 0 } });
  await sleep(60);
  a2.send({ t: 'job', id: 'survey', step: 'sync' });
  const back = await a2.wait('job', m => m.k === 'sites' && m.list.length === 1, 8000);
  assert.equal(back.list[0].kit, 'weather_mast');
  assert.equal(back.list[0].owner, a2.you);
  await b.wait('job', m => m.k === 'sites' && m.list.length === 1 && m.list[0].owner === a2.you, 8000);
});
