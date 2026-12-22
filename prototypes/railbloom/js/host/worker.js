// The solo host: the sim in a Web Worker, speaking the same messages the room server speaks (js/net/protocol.js).
// Page → worker: { t: 'new', opts } | { t: 'load', save } | { t: 'cmd', id, pid, cmd } | { t: 'speed', s } |
//                { t: 'save', id } | { t: 'tune', T } | { t: 'map', name } | { t: 'join', pid, name }
// Worker → page: { t: 'snap', snap } | { t: 'chg', chg } | { t: 'res', id, r } | { t: 'save', id, data } |
//                { t: 'map', name, data } | { t: 'err', why }
// Lessons rule 108: a module worker sets its message handler BEFORE anything it imports can wait (the Transit Kit loads its
// data with a top-level await): messages that arrive while the imports load are kept and handled once they are in.
const early = [];
let handle = null;
onmessage = (e) => { if (handle) handle(e); else early.push(e); };
const { createSim } = await import('../sim/sim.js');
const { loadState } = await import('../sim/state.js');

let sim = null, data = null, tuning = null, speed = 0, timer = 0, last = 0, acc = 0;

const send = (m, transfer = []) => postMessage(m, transfer);
const transfers = o => { const out = []; const walk = v => { if (!v || typeof v !== 'object') return; if (ArrayBuffer.isView(v)) { if (!out.includes(v.buffer)) out.push(v.buffer); return; } if (Array.isArray(v)) v.forEach(walk); else for (const k in v) walk(v[k]); }; walk(o); return out; };

function sendChanges() {
  if (!sim) return;
  const chg = sim.changes();
  send({ t: 'chg', chg }, transfers(chg.tiles || null).concat(chg.maps ? [chg.maps.traffic.buffer] : []));
}

function loop() {
  const now = performance.now();
  const dt = Math.min(2000, now - last); last = now;
  if (!sim || !speed) return;
  acc += dt * speed;
  let n = 0;
  while (acc >= tuning.dayMs && n < 8) { acc -= tuning.dayMs; sim.day(); n++; }
  if (n) sendChanges();
  if (acc > tuning.dayMs * 8) acc = 0;           // fell behind (a slow phone): drop the backlog instead of racing
}

function start() { clearInterval(timer); last = performance.now(); timer = setInterval(loop, 50); }

function snapshot() {
  const snap = sim.snapshot();
  // copies so the worker keeps its own arrays
  const copy = JSON.parse(JSON.stringify({ ...snap, world: { ...snap.world, H: null, water: null, wl: null, land: null }, road: null, roadDir: null, struct: null, roadH: null, zone: null, bld: null, trees: null, util: null, railT: null, maps: null }));
  for (const k of ['road', 'roadDir', 'struct', 'roadH', 'zone', 'bld', 'trees', 'util', 'railT']) copy[k] = snap[k].slice();
  for (const k of ['H', 'water', 'wl', 'land']) copy.world[k] = snap.world[k].slice();
  copy.maps = { traffic: snap.maps.traffic.slice(), lv: snap.maps.lv.slice() };
  return copy;
}

handle = (e) => {
  const m = e.data;
  try {
    if (m.t === 'init') { data = m.data; tuning = m.tuning; return; }
    if (m.t === 'tune') { tuning = m.T; sim?.setTuning(tuning); return; }
    if (m.t === 'new') {
      sim = createSim({ data, tuning, opts: m.opts });
      sim.changes();                       // drop the start-up changes: the snapshot has them
      const snap = snapshot(); send({ t: 'snap', snap }, transfers(snap)); start(); return;
    }
    if (m.t === 'load') {
      sim = createSim({ data, tuning, state: loadState(m.save) });
      sim.changes();
      const snap = snapshot(); send({ t: 'snap', snap }, transfers(snap)); start(); return;
    }
    if (!sim) return;
    if (m.t === 'cmd') { const r = sim.command(m.pid, m.cmd); send({ t: 'res', id: m.id, r }); sendChanges(); return; }
    if (m.t === 'speed') { speed = Math.max(0, Math.min(4, +m.s || 0)); return; }
    if (m.t === 'save') { send({ t: 'save', id: m.id, data: sim.save() }); return; }
    if (m.t === 'map') { const d = sim.map(m.name); if (d) send({ t: 'map', name: m.name, data: d }, [d.buffer]); return; }
    if (m.t === 'join') { sim.addPlayer({ id: m.pid, name: m.name }); sendChanges(); return; }
    if (m.t === 'step') { for (let k = 0; k < (m.days || 1); k++) sim.day(); sendChanges(); send({ t: 'res', id: m.id, r: { ok: true } }); return; }
  } catch (err) {
    send({ t: 'err', why: String(err?.stack || err).slice(0, 800) });
  }
};
for (const e of early.splice(0)) handle(e);
