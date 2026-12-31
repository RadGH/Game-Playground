// Girderfall's takes: the physics of each scene, played by the same scripted players the job tests use and written down
// step by step, so the camera can film it later from anywhere and at any speed.
//   node tools/trailer/girderfall/takes.mjs <take…> [--out D:/playground/trailers/girderfall/takes]
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { playJob, jobs, run } from '../../../prototypes/girderfall/tests/helpers.mjs';
import { SOLUTIONS, MACHINE_SOLUTIONS } from '../../../prototypes/girderfall/tests/solutions.mjs';
import { ACT2_PLAIN, ACT2_MACHINE } from '../../../prototypes/girderfall/tests/solutions-act2.mjs';
import { titleSite } from './title.mjs';

const low = (h, y = 2) => h[1] < y, col = pc => pc.tag === 'column';
const own = {
  // the opening: three charges on the near side, a second and a half of blinking first
  open: { job: 'glasstower', seconds: 14, plan(g) { g.wait(0.6); for (const c of g.parts('glass', (pc, h) => col(pc) && low(h) && h[0] > 3)) g.place('charge', c, [c.home[0], 1.45, c.home[2] + 0.3]); g.wait(2.2); g.detonate(); } },
  // the title: ten letters of painted concrete; it stands, then goes left to right
  title: { level: titleSite, seconds: 9, plan(g) {
    g.wait(7);
    const feet = g.parts('title', (pc, h) => h[1] < 1.2).sort((a, b) => a.home[0] - b.home[0]);
    for (const p of feet) { const id = g.sim.act({ type: 'place', tool: 'charge', piece: p.id, at: [p.home[0], 0.8, p.home[2] + 0.9] }); if (id) g.delay(id, 0.02 + (p.home[0] + 34) / 68 * 1.1); }
    g.detonate();
  } },
};
const plans = { ...SOLUTIONS, ...MACHINE_SOLUTIONS, ...ACT2_PLAIN, ...ACT2_MACHINE };
const args = process.argv.slice(2), oi = args.indexOf('--out'), out = oi >= 0 ? args.splice(oi, 2)[1] : 'D:/playground/trailers/girderfall/takes';
mkdirSync(out, { recursive: true });

for (const id of args) {
  const T = own[id] || {}, level = T.level || structuredClone(jobs.find(j => j.id === (T.job || id))), t0 = Date.now();
  level.budget = 1e9; if (level.tools) for (const k in level.tools) level.tools[k] = 99;      // (a film crew does not run out of money)
  const frames = [], chunks = []; let floats = 0, load = null, simRef = null;
  const onSim = sim => {
    simRef = sim; const drain = sim.drain, step = sim.step, act = sim.act; let held = [];
    sim.drain(); sim.load({ ...level.site, watch: level.goals.filter(g => g.type === 'below').map(g => ({ building: g.building, line: g.line })) });
    const put = p => { const a = Float32Array.from(p), at = floats; chunks.push(a); floats += a.length; return [at, a.length]; };
    load = { events: drain(), poses: put(sim.poses(true)), extras: sim.extras() };
    const keep = moved => { const ev = drain(); held.push(...ev); frames.push({ t: +sim.time.toFixed(5), poses: put(moved ? sim.poses() : []), events: ev, extras: sim.extras(), moving: sim.moving }); };
    sim.step = () => { step(); keep(true); };
    sim.act = cmd => { const r = act(cmd); keep(false); return r; };
    sim.drain = () => { const h = held; held = []; return h; };
  };
  // (the plan ends the take when the film has all it needs: long jobs are not played out)
  class Cut extends Error {}
  const cap = T.seconds || +(process.env.SECONDS_CAP || 40);
  try { await playJob(level, async g => { const s = g.sim.step; g.sim.step = () => { if (g.sim.time > cap) throw new Cut(); s(); }; await (T.plan || plans[id])(g); run(g.sim, Math.max(0, cap - g.sim.time)); }, { maxSeconds: 0.5, onSim }); }
  catch (e) { if (!(e instanceof Cut)) { console.log(id, 'FAILED', e.message.slice(0, 200)); if (!frames.length) continue; } }
  const all = new Float32Array(floats); let at = 0; for (const c of chunks) { all.set(c, at); at += c.length; }
  writeFileSync(join(out, `${id}.bin`), Buffer.from(all.buffer));
  writeFileSync(join(out, `${id}.json`), JSON.stringify({ id, level: { id: level.id, look: level.look, half: level.half, tall: level.tall, camera: level.camera, site: { zones: level.site.zones } }, load, frames }));
  // what happens when: how much moves each second, and the big events
  const sec = []; for (const f of frames) { const s = Math.floor(f.t); sec[s] = Math.max(sec[s] || 0, f.moving || 0); }
  const first = ty => [...new Set(frames.flatMap(f => f.events.filter(e => e.type === ty).map(() => f.t.toFixed(1))))].slice(0, 14).join(' ');
  const b = load.events.filter(e => e.type === 'building').map(e => `${e.id}[${e.bounds.min.map(Math.round)}|${e.bounds.max.map(Math.round)}]`).join(' ');
  console.log(`${id}: ${frames.at(-1).t.toFixed(1)} s, ${(floats * 4 / 1e6).toFixed(0)} MB, took ${((Date.now() - t0) / 1000).toFixed(0)} s\n  site ${b}\n  moving/s ${sec.join(' ')}\n  boom ${first('boom')} | smash ${first('smash')} | fire ${first('fire')} | hammer ${first('hammer')} | cut ${first('cut')}`);
}
process.exit(0);
