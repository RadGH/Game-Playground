// The page's end of the sim: it starts the Worker, keeps a mirror of the visible town and turns the Worker's messages into
// promises. Everything the view knows about people comes through here, so a Node room can replace the Worker at M8.
//
//   const town = createTown({ onEvent });
//   const roster = await town.start({ townData, seed | save, awayMs });
//   town.mirror  town.roster  town.tick()  town.cmd(c)  town.setSpeed(x)  await town.inspect(id)  await town.save()  await town.health()
import { createMirror } from '../sim/snapshot.js';

export function createTown({ onEvent = () => {}, onError = e => console.error('[oddhaven sim]', e) } = {}) {
  const worker = new Worker(new URL('../sim/worker.js', import.meta.url), { type: 'module' });
  const waits = { inspected: [], saved: [], health: [] };
  let ready = null, stats = { ticks: 0, avgMs: 0, maxMs: 0, speed: 1 }, snapAt = performance.now(), speed = 1, snaps = 0, listeners = [];
  const self = {
    mirror: createMirror(), roster: null, caughtUp: 0, get stats() { return stats; }, get speed() { return speed; }, get snaps() { return snaps; }, turbo: 0,
    /** Snap listeners get each snapshot as it lands (the car rail keeps its own copy of the targets). */
    onSnap(fn) { listeners.push(fn); },
    start({ townData, seed, save = null, awayMs = 0 }) {
      return new Promise(res => { ready = res; worker.postMessage({ type: 'init', town: townData, seed, save, awayMs }); });
    },
    cmd: cmd => worker.postMessage({ type: 'cmd', cmd }),
    setSpeed(x) { speed = x; worker.postMessage({ type: 'speed', x }); },
    setTurbo(x) { self.turbo = x; worker.postMessage({ type: 'turbo', x }); },
    step: n => worker.postMessage({ type: 'step', n }),
    /** Interpolated sim tick: where the town is now, between snapshots. */
    tick() {
      const k = (self.turbo || speed) * (self.roster?.clock.ticksPerSecond ?? 4), ahead = (performance.now() - snapAt) / 1000 * k;
      return self.mirror.t + Math.min(ahead, 2 + k * 0.3);
    },
    inspect: id => new Promise(res => { waits.inspected.push(res); worker.postMessage({ type: 'inspect', id }); }),
    save: now => new Promise(res => { waits.saved.push(res); worker.postMessage({ type: 'save', id: 1, now }); }),
    health: () => new Promise(res => { waits.health.push(res); worker.postMessage({ type: 'health' }); }),
    stop() { worker.terminate(); },
  };
  worker.addEventListener('message', ({ data: m }) => {
    if (m.type === 'snap') {
      snapAt = performance.now(); snaps++;
      self.mirror.apply(m);
      for (const f of listeners) f(m);
      for (const e of m.events) onEvent(e);
    } else if (m.type === 'ready') {
      self.mirror = createMirror(); self.roster = m.roster; self.caughtUp = m.caughtUp || 0;
      for (const f of listeners) f(null);
      ready?.(m.roster); ready = null;
    } else if (m.type === 'stats') stats = m;
    else if (m.type === 'inspected') waits.inspected.shift()?.(m.person);
    else if (m.type === 'saved') waits.saved.shift()?.(m);
    else if (m.type === 'health') waits.health.shift()?.(m);
    else if (m.type === 'error') onError(m.message);
  });
  worker.addEventListener('error', e => onError(e.message));
  return self;
}
