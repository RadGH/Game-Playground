// Larkfield — the solo game's sim, in a module Worker (PLAN §6.4). It runs js/sim/world.js at 20 Hz and speaks the same
// protocol messages the round-4 server will (js/net/protocol.js), so js/net/link.js can swap one for the other. The main
// thread only predicts the player and draws.
//
//   createSimHost({ data, save, seed, name, now, post, hz })   the host itself (pure apart from `now`; tests drive it):
//     host.receive(msg)        an UP message (validated + rate-limited here) → posts replies
//     host.tick(dt)            one sim step → posts `s` (delta), `tiles`, `ev`, and at day end `day` + a `__save`
//     host.save()              the save object now (resume points)
//   As a Worker (new Worker(url, { type: 'module' })): the first message is { type: '__boot', save?, seed, name, dataBase? };
//   the Worker loads data/*.json itself, then ticks on its own. `__save_now` asks for a `__save` (resume point, hidden tab).
//   Messages starting with `__` are between link.js and this file only — never on the wire.
import { createFarmWorld } from '../sim/world.js';
import { accept, createLimiter, validate } from '../net/protocol.js';
import { createSnapper } from '../net/snap.js';

export const DATA_FILES = Object.freeze(['tuning', 'weather', 'weather-words', 'items', 'crops', 'tools', 'trees', 'animals', 'buildings', 'pets', 'fish', 'forage',
  'recipes', 'shops', 'vehicles', 'implements', 'skills', 'farm-level', 'milestones', 'intros', 'projects', 'people', 'relations', 'schedules', 'festivals', 'mail',
  'lines', 'topics', 'sky']);
export const WORLD_FILES = Object.freeze(['brief', 'places', 'state-layer', 'town', 'nav']);

/** Load every data file (missing ones are skipped: a file a later round writes is simply not there yet). */
export async function loadData(base, fetchJson = async u => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json(); }) {
  const data = { world: {} };
  await Promise.all(DATA_FILES.map(async f => { try { data[f] = await fetchJson(new URL(`${f}.json`, base)); } catch { /* not written yet */ } }));
  await Promise.all(WORLD_FILES.map(async f => { try { data.world[f.replace('-', '_')] = await fetchJson(new URL(`world/${f}.json`, base)); } catch { /* not baked yet */ } }));
  return data;
}

export function createSimHost({ data, save = null, seed = 1, name = 'Farmer', now = () => 0, post, player = 'p1' }) {
  const world = createFarmWorld({ seed, save, data, now: now() });
  const limiter = createLimiter();
  const snapper = createSnapper();
  let inputs = [], joined = false, t = 0;

  const send = m => { const v = validate('down', m); if (v.ok) post(v.msg); else post({ type: 'err', why: 'sim', msg: `dropped ${m.type}: ${v.field || v.why}` }); };
  const flushEvents = () => { for (const e of world.events()) send(e); };

  function hello(msg) {
    if (!joined) { world.join(player, { name: msg.name || name }); joined = true; }
    send(world.welcome(player));
    snapper.reset();
    const s = snapper.next(world.snapshot(player));
    send({ type: 's', t, ack: world.ack(player), full: true, d: s.d });
    for (const m of world.farmTiles()) send(m);
    send({ type: 'room', players: [{ id: player, name: msg.name || name, host: true, away: false, here: true }], host: player, perms: {}, public: false });
    flushEvents();
  }

  function receive(raw) {
    const r = accept(raw, limiter, now());
    if (!r.ok) { if (r.why !== 'too many messages') send({ type: 'err', why: 'refused', msg: r.why }); return; }
    const m = r.msg;
    switch (m.type) {
      case 'hello': return hello(m);
      case 'in': inputs.push({ player, ...m }); return;
      case 'use': case 'ui': case 'drive': {
        if (!joined) return;
        const res = world.apply(player, m);
        for (const e of res.events || []) send(e);
        if (!res.ok && res.why && !(res.events || []).length) send({ type: 'err', why: m.type, msg: res.why });
        flushEvents();
        if (world.dayOver()) endDay();
        return;
      }
      case 'ping': return;
      default: send({ type: 'err', why: 'unknown', msg: `${m.type} is for the co-op server` });
    }
  }

  function endDay() {
    const r = world.endDay();
    for (const [id, summary] of Object.entries(r.summaries)) if (id === player) send({ type: 'day', summary });
    flushEvents();
    post({ type: '__save', kind: 'day', save: world.export() });
    snapper.reset();
  }

  function tick(dt) {
    if (!joined) return;
    t = Math.round((t + dt) * 1000) / 1000;
    world.step(dt, inputs); inputs = [];
    const s = snapper.next(world.snapshot(player));
    send({ type: 's', t, ack: world.ack(player), ...(s.full ? { full: true } : {}), d: s.d });
    const tl = world.tiles(); if (tl) send(tl);
    flushEvents();
    if (world.dayOver()) endDay();
  }

  return { receive, tick, save: () => world.export(), world };
}

// ------------------------------------------------------------------ the Worker shell (only when running as a Worker)
const isWorker = typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope;   // eslint-disable-line no-undef
if (isWorker) {
  let host = null, queue = [], timer = null, last = 0;
  const clock = () => (typeof performance !== 'undefined' ? performance.now() : 0);
  self.onmessage = async e => {
    const m = e.data;
    if (m?.type === '__boot') {
      const base = new URL(m.dataBase || '../../data/', import.meta.url);
      const data = await loadData(base);
      host = createSimHost({ data, save: m.save || null, seed: m.seed ?? 1, name: m.name || 'Farmer', now: () => (m.epoch || 0) + clock(), post: x => self.postMessage(x) });
      for (const q of queue) host.receive(q);
      queue = [];
      last = clock();
      timer = setInterval(() => { const n = clock(), dt = Math.min(0.25, (n - last) / 1000); last = n; host.tick(dt); }, 50);
      self.postMessage({ type: '__ready' });
      return;
    }
    if (m?.type === '__save_now') { if (host) self.postMessage({ type: '__save', kind: 'resume', save: host.save() }); return; }
    if (m?.type === '__stop') { clearInterval(timer); timer = null; return; }
    if (!host) { queue.push(m); return; }
    host.receive(m);
  };
  // the module is running (its imports have a top-level await, the Biome Kit data): messages posted before this line can be
  // dropped by the browser, so link.js holds them until it hears this
  self.postMessage({ type: '__loaded' });
}
