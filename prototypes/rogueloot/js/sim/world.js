// The world sim: pure, fixed 20 Hz step, seeded rng, time passed in. Runs in the solo Worker and on the room server.
//   const w = createWorld({ seed });  addPlayer(w, id, character);  setInput(w, id, { mx, mz, seq });  step(w);
//   snapshot(w) -> plain object the client draws.
import { makeRng } from './rng.js';
import { testField } from './area.js';
import { walk, PLAYER_RADIUS } from './move.js';

export const STEP_HZ = 20;
export const DT = 1 / STEP_HZ;

export function createWorld({ seed = 1, area = null } = {}) {
  return { seed, rng: makeRng(seed), tick: 0, area: area || testField(seed), players: new Map() };
}

export function addPlayer(w, id, character = {}) {
  const s = w.area.spawn, n = w.players.size;
  const p = { id, name: String(character.name || 'Wanderer').slice(0, 20), look: cleanLook(character.look),
    x: s.x + (n % 2 ? 1.2 : -1.2) * Math.ceil(n / 2), z: s.z, yaw: Math.PI, r: PLAYER_RADIUS, moving: false,
    input: { mx: 0, mz: 0, seq: 0 }, queue: [], seq: 0 };
  w.players.set(id, p);
  return p;
}
/** A look is drawn by other browsers: keep it small and plain (M3's light checks go further). */
function cleanLook(l) { if (!l || typeof l !== 'object') return null; const s = JSON.stringify(l); return s.length > 4000 ? null : JSON.parse(s); }
export const removePlayer = (w, id) => w.players.delete(id);

/** An input from a player's browser. The browser sends one per sim step (20 a second, numbered by `seq`); the sim
 *  walks EVERY input exactly once, from a short queue, so the browser's own prediction (the same walk(), the same
 *  inputs) lands exactly where the server does. Delivery is bursty: an empty queue = stand still this step (never
 *  guess — a guess is a step the browser did not take); a queue that has backed up past CATCH_UP walks two this step. */
export const MAX_QUEUE = 10, CATCH_UP = 3;
export function setInput(w, id, inp) {
  const p = w.players.get(id); if (!p) return;
  const f = v => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
  const i = { mx: f(inp.mx), mz: f(inp.mz), seq: Number.isFinite(inp.seq) ? inp.seq : null };
  if (i.seq == null) { p.queue.length = 0; p.input = { mx: 0, mz: 0, seq: p.seq }; return; }       // server-side stop (a dropped socket)
  if (i.seq <= p.seq || p.queue.some(q => q.seq === i.seq)) return;
  p.queue.push(i); if (p.queue.length > MAX_QUEUE) p.queue.shift();
}
function inputsThisStep(p) {
  if (!p.queue.length) return p.input.seq == null && (p.input.mx || p.input.mz) ? [p.input] : [];
  const n = p.queue.length > CATCH_UP ? 2 : 1, out = p.queue.splice(0, n);
  p.input = out[out.length - 1]; p.seq = p.input.seq;
  return out;
}

export function step(w) {
  w.tick++;
  for (const p of w.players.values()) {
    const list = inputsThisStep(p);
    if (!list.length) p.moving = false;
    for (const i of list) walk(w.area, p, i.mx, i.mz, DT);
  }
}

export function snapshot(w) {
  const players = [];
  for (const p of w.players.values()) players.push({ id: p.id, name: p.name, x: +p.x.toFixed(3), z: +p.z.toFixed(3), yaw: +p.yaw.toFixed(3), moving: p.moving, seq: p.seq });
  return { tick: w.tick, players };
}
