#!/usr/bin/env node
// R10: a saved world exactly as a room server writes it (the "week-old save" check): one room on the real room code with a
// player's seat (a browser token, an empire and a hero, played by the empire + hero bots as a person would) and a bot
// player, run for some game minutes, then written by the real store (gzipped JSON + its index card). The files are kept in
// git (tests/fixtures/room-<tag>.json.gz + room-<tag>.meta.json): every later build must load them on a room server,
// give the token its own seat back and carry the world on (tests/longrun.test.mjs).
//   node prototypes/crownmarch/tools/make-room-fixture.mjs [--tag r9] [--mins 6]
import { mkdtempSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { data } from '../tests/setup.mjs';
import { buildMarch } from '../js/sim/march.js';
import { createRoom } from '../server/room.js';
import { createStore } from '../server/store.js';
import { createEmpireBot, createHeroBot } from '../js/sim/bot.js';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const TAG = flag('--tag', 'r9'), MINS = +flag('--mins', 6);
const M0 = buildMarch(data.spec);
let clock = Date.parse('2026-12-18T12:00:00Z');
const now = () => clock;
const room = createRoom({ code: 'WEEK', M0, data, now, opts: { name: 'Week-old world', bots: 1, botRole: 'both', care: 'bot', difficulty: 2 } });
const sent = [];
const client = { send: s => sent.push(s), bin: () => {}, kick: () => {} };
const res = room.attach(client, { token: 'fixture-token-r10-week-old', pname: 'Ann', role: 'both' });
if (res.error) throw new Error(res.error);
const S = room.S;
const eb = createEmpireBot(S, res.seat, {}), hb = createHeroBot(S, res.seat, { home: () => (eb.hall ? [eb.hall.x, eb.hall.z] : S.march.places.crossing.at) });
for (let k = 0; k < MINS * 60 * 20; k++) { clock += 50; eb.step(); hb.step(); room.step(); }
room.detach(client);
const dir = mkdtempSync(join(tmpdir(), 'cm-fixture-'));
const store = createStore(dir);
const bytes = store.write(room.code, room.save(), room.meta());
const out = new URL('../tests/fixtures/', import.meta.url);
copyFileSync(join(dir, 'rooms', room.code + '.json.gz'), new URL(`room-${TAG}.json.gz`, out));
writeFileSync(new URL(`room-${TAG}.meta.json`, out), JSON.stringify(JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'))[0], null, 1));
console.log(JSON.stringify({ tag: TAG, code: room.code, seat: res.seat, gameSecs: Math.round(S.time), units: S.units.length, buildings: S.works.town.buildings.size, gz: bytes, format: room.save().sim.format }));
