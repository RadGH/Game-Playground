#!/usr/bin/env node
// Planet Kit — the multiplayer soak (M5): bot players on scripted paths in one room, measuring bytes per second per
// player at each height. Uses the real client (js/net.js) against a real server (started here, or --url).
//   node planetkit/tools/netsoak.mjs [--seconds 30] [--url ws://127.0.0.1:8700/ws] [--json]
// Groups (all in one room, so they also see each other across groups):
//   ground  4 walkers wandering within ~300 m of the pad + 1 ship landed on it
//   climb   1 ship from the pad to a 100 km orbit over the run
//   air50   3 ships at 50 km up, 1.5 km/s, 6–20 km apart
//   orbit   3 ships in a 100 km orbit, 40 km apart along it (+1 on the far side of the planet)
//   moon    2 ships in a 50 km orbit round Ossel, 2 km apart (+1 walker on Ossel's ground)
// Paths are scripted (exact circles, no flight sim): what matters here is the traffic, not the flying.
import { BODIES } from '../js/data.js';
import { makeSystem } from '../js/sim/system.js';
import { makePlanetGen } from '../js/planetgen.js';
import { makeMoonGen } from '../js/moongen.js';
import { makePlanetPass } from '../js/planetpass.js';
import { worldFingerprint, TIERS } from '../js/netcodec.js';
import { createNet } from '../js/net.js';
import { startServer } from '../server/server.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const SECONDS = +arg('seconds', 30), JSON_OUT = process.argv.includes('--json');
const sys = makeSystem(BODIES), R = sys.planet.R, RM = sys.moon.R;
const { fp } = worldFingerprint(BODIES, { makePlanetGen, makeMoonGen, makePlanetPass });
const srv = arg('url', null) ? null : await startServer({ port: 0, host: '127.0.0.1', quiet: true });
const url = arg('url', `ws://127.0.0.1:${srv?.port}/ws`);

// ---------------------------------------------------------------- paths: (t seconds since start, room time) → state
const PAD = [0.6, 0.0, 0.8];                                     // a direction on the equator-ish
const east = [0.8, 0, -0.6], north = [0, 1, 0];
const onPlanet = (alongM, sideM, alt) => { const a = alongM / R, b = sideM / R; const d = [0, 1, 2].map(k => PAD[k] * Math.cos(a) * Math.cos(b) + east[k] * Math.sin(a) * Math.cos(b) + north[k] * Math.sin(b)); return d.map(v => v * (R + alt)); };
const qYaw = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const circleOrbit = (r, mu, phase, t, tilt = 0) => {
  const n = Math.sqrt(mu / (r * r * r)), a = phase + n * t, c = Math.cos(a), s = Math.sin(a), ct = Math.cos(tilt), st = Math.sin(tilt);
  return { p: [r * c, r * s * st, r * s * ct], v: [-r * n * s, r * n * c * st, r * n * c * ct], q: qYaw(a) };
};
const muP = sys.planet.mu, muM = sys.moon.mu;
const bots = [];
for (let i = 0; i < 4; i++) bots.push({ group: 'ground', path: t => { const a = t * (0.02 + i * 0.01) + i; const rr = 80 + i * 60; return { mode: 'walk', body: 'planet', p: onPlanet(Math.cos(a) * rr, Math.sin(a) * rr, 0), heading: a, speed: i % 2 ? 5.2 : 1.6, run: !!(i % 2) }; } });
bots.push({ group: 'ground', path: () => ({ mode: 'ship', body: 'planet', p: onPlanet(30, 0, 0), v: [0, 0, 0], q: [0, 0, 0, 1], landed: true, throttle: 0 }) });
bots.push({ group: 'climb', path: t => { const f = Math.min(1, t / SECONDS), alt = 100000 * f * f, sp = 2400 * f; const along = 0.5 * sp * t; return { mode: 'ship', body: 'planet', p: onPlanet(along, 0, alt), v: east.map((e, k) => e * sp + PAD[k] * 200 * f), q: qYaw(f), throttle: 1, lift: 0 }; } });
for (let i = 0; i < 3; i++) bots.push({ group: 'air50', path: t => ({ mode: 'ship', body: 'planet', p: onPlanet(200000 + 1500 * t + i * 7000, i * 5000, 50000), v: east.map(e => e * 1500), q: qYaw(t * 0.01), throttle: 0.4 }) });
for (let i = 0; i < 3; i++) bots.push({ group: 'orbit', path: t => ({ mode: 'ship', body: 'planet', ...circleOrbit(R + 100000, muP, 2 + i * 40000 / (R + 100000), t), throttle: 0 }) });
bots.push({ group: 'orbit', path: t => ({ mode: 'ship', body: 'planet', ...circleOrbit(R + 100000, muP, 2 + Math.PI, t), throttle: 0 }) });
for (let i = 0; i < 2; i++) bots.push({ group: 'moon', path: t => ({ mode: 'ship', body: 'moon', ...circleOrbit(RM + 50000, muM, i * 2000 / (RM + 50000), t), throttle: 0 }) });
bots.push({ group: 'moon', path: t => ({ mode: 'walk', body: 'moon', p: [RM, 0.9 * t, 0], heading: 0, speed: 0.9 }) });

// ---------------------------------------------------------------- run
const moonState = t => sys.moonState(t);
const nets = bots.map((b, i) => createNet({ url, name: `${b.group}-${i}`, fingerprint: fp, moonState }));
const room = await nets[0].create({ st: 0 });
for (const n of nets.slice(1)) await n.join(room.code);
for (const n of nets) n.event('reset');                          // first states may be anywhere
const t0 = performance.now() / 1000;
const pump = setInterval(() => { const t = performance.now() / 1000 - t0; bots.forEach((b, i) => nets[i].send(b.path(t))); }, 16);
const warm = Math.min(8, SECONDS / 3);
await new Promise(r => setTimeout(r, warm * 1000));
const mark = nets.map(n => ({ in: n.stats.totalIn, out: n.stats.totalOut }));
const wireOf = () => { const out = new Map(); if (!srv) return out; for (const Rm of srv.hub.rooms.values()) for (const P of Rm.players.values()) out.set(P.name, { in: P.conn?.wire?.().in ?? 0, out: P.conn?.wire?.().out ?? 0 }); return out; };
const wire0 = wireOf();
const markT = performance.now() / 1000;
await new Promise(r => setTimeout(r, (SECONDS - warm) * 1000));
const dt = performance.now() / 1000 - markT;
const wire1 = wireOf();
clearInterval(pump);

const rows = bots.map((b, i) => {
  const n = nets[i], name = `${b.group}-${i}`, w0 = wire0.get(name), w1 = wire1.get(name);
  const tiers = [0, 0, 0, 0]; for (const P of n.players.values()) if (P.Q) tiers[P.tier]++; tiers[3] += n.blips.size;
  return {
    name, group: b.group,
    downBps: Math.round((n.stats.totalIn - mark[i].in) / dt), upBps: Math.round((n.stats.totalOut - mark[i].out) / dt),
    wireDownBps: w0 && w1 ? Math.round((w1.out - w0.out) / dt) : null, wireUpBps: w0 && w1 ? Math.round((w1.in - w0.in) / dt) : null,
    sees: Object.fromEntries(TIERS.map((T, k) => [T.id, tiers[k]])), sendHz: n.sendHz,
  };
});
const groups = {};
for (const r of rows) { const g = groups[r.group] ||= { n: 0, down: 0, up: 0, wireDown: 0, wireUp: 0 }; g.n++; g.down += r.downBps; g.up += r.upBps; g.wireDown += r.wireDownBps || 0; g.wireUp += r.wireUpBps || 0; }
for (const g of Object.values(groups)) for (const k of ['down', 'up', 'wireDown', 'wireUp']) g[k] = Math.round(g[k] / g.n);

if (JSON_OUT) console.log(JSON.stringify({ seconds: SECONDS, measured: Math.round(dt), players: bots.length, rows, groups }, null, 2));
else {
  console.log(`Planet Kit soak: ${bots.length} players in room ${room.code}, measured over the last ${dt.toFixed(1)} s (bytes per second; "wire" = after compression, with framing)`);
  console.log('player        down    up  wire down  wire up  send Hz  sees near/mid/far/dot');
  for (const r of rows) console.log(`${r.name.padEnd(12)} ${String(r.downBps).padStart(5)} ${String(r.upBps).padStart(5)}  ${String(r.wireDownBps ?? '-').padStart(9)}  ${String(r.wireUpBps ?? '-').padStart(7)}  ${String(r.sendHz).padStart(7)}  ${Object.values(r.sees).join('/')}`);
  console.log('\nper group (average per player):');
  for (const [k, g] of Object.entries(groups)) console.log(`  ${k.padEnd(7)} down ${g.down} B/s · up ${g.up} B/s · wire down ${g.wireDown} · wire up ${g.wireUp}`);
}
for (const n of nets) n.close();
await srv?.close();
process.exit(0);
