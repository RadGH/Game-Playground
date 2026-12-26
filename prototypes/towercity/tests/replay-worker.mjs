// Tower City: replay a drop log in a worker thread (its own JavaScript world) and post the tower's hash back.
// Used by sim.test.mjs to show a run plays the same outside the page's own thread.
import { parentPort, workerData } from 'node:worker_threads';
import { loadData } from '../tools/bot.mjs';
import { createSim, CODES } from '../js/sim/sim.js';

const { book, data, tuning } = loadData(), { level, seed, log, until } = workerData;
const sim = createSim({ level: book.levels.find(l => l.id === level), book, data, tuning, seed }), by = new Map();
for (const [t, c] of log) by.set(t, [...(by.get(t) || []), c]);
const names = Object.fromEntries(Object.entries(CODES).map(([k, v]) => [v, k]));
while (sim.state.tick < until && !sim.result) { for (const c of by.get(sim.state.tick) || []) sim.act(names[c]); sim.step(); }
parentPort.postMessage(sim.hash());
