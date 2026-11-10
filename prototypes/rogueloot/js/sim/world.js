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
    input: { mx: 0, mz: 0 }, seq: 0 };
  w.players.set(id, p);
  return p;
}
/** A look is drawn by other browsers: keep it small and plain (M3's light checks go further). */
function cleanLook(l) { if (!l || typeof l !== 'object') return null; const s = JSON.stringify(l); return s.length > 4000 ? null : JSON.parse(s); }
export const removePlayer = (w, id) => w.players.delete(id);

/** Latest input from a player; `seq` lets the client drop inputs the server has already applied. */
export function setInput(w, id, inp) {
  const p = w.players.get(id); if (!p) return;
  const f = v => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
  p.input = { mx: f(inp.mx), mz: f(inp.mz) };
  if (Number.isFinite(inp.seq)) p.seq = inp.seq;
}

export function step(w) {
  w.tick++;
  for (const p of w.players.values()) walk(w.area, p, p.input.mx, p.input.mz, DT);
}

export function snapshot(w) {
  const players = [];
  for (const p of w.players.values()) players.push({ id: p.id, name: p.name, x: +p.x.toFixed(3), z: +p.z.toFixed(3), yaw: +p.yaw.toFixed(3), moving: p.moving, seq: p.seq });
  return { tick: w.tick, players };
}
