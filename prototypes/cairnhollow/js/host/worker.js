// Cairnhollow — the sim in a worker (solo host). Sets its message handler first and imports everything inside it
// (lessons rule 108: a worker's imports must never delay its onmessage).
let sim = null, speed = 0, acc = 0, last = 0, lastFrame = 0, loop = null, ready = null, queue = [];
const post = (m, tr) => self.postMessage(m, tr || []);

self.onmessage = (e) => { queue.push(e.data); pump(); };

async function boot(init) {
  const [{ createSim }, { makeLingo, makeNames }, lingoMod, nameMod, { makeTuning }] = await Promise.all([
    import('../sim/sim.js'), import('../sim/lingo-bridge.js'), import('../../../../lingo/js/lingo.js'), import('../../../../namegen/js/namegen.js'), import('../../../../shared/tune.js'),
  ]);
  const get = (u) => fetch(new URL(u, import.meta.url)).then(r => r.json());
  const [races, rooms, furniture, thoughts, talk, events, artefacts, fame, lexicon, grammar, traits, languages, concepts, patterns] = await Promise.all([
    '../../data/races.json', '../../data/rooms.json', '../../data/furniture.json', '../../data/thoughts.json', '../../data/talk.json', '../../data/events.json', '../../data/artefacts.json', '../../data/fame.json',
    '../../../../lingo/data/lexicon.json', '../../../../lingo/data/grammar.json', '../../../../lingo/data/traits.json',
    '../../../../namegen/data/languages.json', '../../../../namegen/data/concepts.json', '../../../../namegen/data/patterns.json',
  ].map(get));
  const data = { races, rooms, furniture, thoughts, talk, events, artefacts, fame };
  try { data.lingo = makeLingo({ lexicon, grammar, traits }, lingoMod); } catch (err) { console.warn('lingo', err); }
  try { data.names = makeNames(new nameMod.NameGen({ languages, concepts, patterns })); } catch (err) { console.warn('names', err); }
  const T = makeTuning(init.tuning || {});
  sim = createSim(data, T);
  sim.data = data;
}

async function pump() {
  if (pump.busy) return; pump.busy = true;
  try {
    while (queue.length) {
      const m = queue.shift();
      if (m.t === 'init') { ready = boot(m); await ready; post({ t: 'ready' }); continue; }
      if (ready) await ready;
      handle(m);
    }
  } catch (err) { post({ t: 'error', why: String(err?.stack || err) }); }
  pump.busy = false;
}

function handle(m) {
  const reply = (result, tr) => post({ t: 'reply', id: m.id, result }, tr);
  switch (m.t) {
    case 'new': sim.newGame(m.opts); reply(true); post(sim.full()); start(); break;
    case 'load': try { sim.load(m.save); reply(true); post(sim.full()); start(); } catch (err) { reply({ error: String(err?.message || err) }); } break;
    case 'cmd': { const r = sim.command(m.cmd); reply(r); post(sim.frame()); break; }
    case 'speed': speed = m.s; break;
    case 'save': reply(sim.S ? sim.save() : null); break;
    case 'person': reply(sim.S ? sim.person(m.pid) : null); break;
    case 'talks': reply(sim.S ? sim.S.talks.slice(-40) : []); break;
    case 'log': reply(sim.S ? sim.S.log.slice() : []); break;
    case 'chronicle': reply(sim.chronicle()); break;
    case 'memories': reply(sim.memories()); break;
    case 'room': { const S = sim.S, r = S?.rooms.find(x => x.id === m.rid); if (!r) { reply(null); break; } reply({ ...r, cells: r.cells, sleepers: S.people.filter(p => !p.gone && p.bed && S.items.get(p.bed)?.room === r.id).map(p => ({ id: p.id, name: p.short })), workers: S.people.filter(p => !p.gone && p.task?.room === r.id).map(p => ({ id: p.id, name: p.short, task: sim.taskText(p) })), guests: S.people.filter(p => !p.gone && p.rent === r.id).map(p => ({ id: p.id, name: p.short })) }); break; }
    case 'tune': if (sim.S) Object.assign(sim.S.T, m.T); break;
    case 'step': for (let i = 0; i < (m.n || 1); i++) sim.step(); post(sim.frame()); reply(true); break;
    default: reply({ error: 'unknown ' + m.t });
  }
}

function start() {
  if (loop) return;
  last = performance.now();
  loop = setInterval(() => {
    const now = performance.now(), dt = Math.min(250, now - last); last = now;
    if (!sim.S) return;
    if (speed > 0) {
      acc += dt * speed * 10 / 1000;              // 10 steps a game second at 1×
      let n = 0; while (acc >= 1 && n < 60) { sim.step(); acc -= 1; n++; }
      if (acc > 5) acc = 0;
    }
    if (now - lastFrame >= 95) { lastFrame = now; post(sim.frame()); }
  }, 16);
}
