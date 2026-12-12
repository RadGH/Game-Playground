// Farhaul — the page's side of the "server in a worker" (js/worker.js): sends commands stamped with the play-time clock,
// keeps the latest `view`, hands every event to the page.
//
//   const link = createSimLink({ onEvents })
//   await link.start({ op: 'new', opts } | { op: 'load', text }, tuning)  → { view, felled } (throws { code, message } on a bad save)
//   link.send(type, fields)        a command; `now` is added here (the play clock). Returns a promise of its events.
//   link.view                      the latest view (me, drops, piles, trees, sacks, clock, world)
//   link.tune(key, value)          a tuning number changed in the panel
//   link.snapshot()                → { text, describe } a save of everything (js/worker.js 'save')
//   link.clock                     { now(), run(on), advance(dt) }: play time in ms, running only while someone plays
//                                  (decision 6: the game clock stops on the title, in the menus that pause, and when hidden)
export function createSimLink({ onEvents = () => {} } = {}) {
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  let seq = 1, view = null, playMs = 0, running = false;
  const waiting = new Map();
  let started = null;

  worker.onmessage = ev => {
    const m = ev.data || {};
    if (m.op === 'ready') { view = m.view; playMs = Math.max(playMs, m.view.clock || 0); started?.resolve({ view: m.view, felled: m.felled }); started = null; return; }
    if (m.op === 'error') {
      if (started) { started.reject(m); started = null; return; }
      console.error('farhaul sim', m.message);
      return;
    }
    if (m.op === 'events') {
      if (m.view.bases === undefined) m.view.bases = view?.bases || {};   // the worker sends the bases only when they change
      else m.view.basesChanged = true;
      if (m.view.edits === undefined) m.view.edits = view?.edits || {};   // and the roads and pads (H5)
      else m.view.editsChanged = true;
      view = m.view;
      onEvents(m.events, view);
      const w = waiting.get(m.seq); if (w) { waiting.delete(m.seq); w(m.events); }
      return;
    }
    if (m.op === 'saved') { const w = waiting.get('save' + m.id); if (w) { waiting.delete('save' + m.id); w({ text: m.text, describe: m.describe }); } }
  };
  worker.onerror = e => { console.error('farhaul worker', e.message || e); started?.reject({ code: 'crash', message: String(e.message || e) }); started = null; };

  const clock = {
    now: () => Math.round(playMs),
    run(on) { running = !!on; },
    get running() { return running; },
    advance(dt) { if (running) playMs += Math.min(0.25, Math.max(0, dt)) * 1000; },
  };

  return {
    worker, clock,
    get view() { return view; },
    start(msg, tuning) {
      playMs = 0;
      return new Promise((resolve, reject) => { started = { resolve, reject }; worker.postMessage({ ...msg, tuning: { ...tuning } }); });
    },
    send(type, fields = {}) {
      const id = seq++;
      return new Promise(resolve => { waiting.set(id, resolve); worker.postMessage({ op: 'cmd', seq: id, cmd: { type, now: clock.now(), ...fields } }); });
    },
    tune(key, value) { worker.postMessage({ op: 'tune', key, value }); },
    snapshot() {
      const id = seq++;
      return new Promise(resolve => { waiting.set('save' + id, resolve); worker.postMessage({ op: 'save', id, savedAt: Date.now() }); });
    },
  };
}
