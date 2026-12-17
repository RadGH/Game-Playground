// Render demo: bot heroes fight through a chapter with the real sim, drawn by js/render/view.js.
//   tests/render-demo.html?ch=thornwood&n=4&skip=20&foes=12&q=low&seed=3&pause=1
// gear / forms (below) · ch: chapter id · n: heroes (1–4) · sec: start at this section (the boss is the last) · skip: seconds simulated before
// drawing · foes: extra foes spawned at the first fight · q: quality · pause: stop the sim (the frame keeps drawing)
// · kinds=a,b,c: the extra foes' kinds · tough=1: nobody falls · exact=1: only the extra foes (the chapter's own are cleared when they arrive) · scenic: story-scene pan · out=1: the first hero is down and being revived · pickup=<id>: the first hero holds a ground
// weapon. window.demo exposes G, view, timing.
import { loadTuning } from '../../../../shared/tune.js';
import { createBrawl, step, spawnFoe, STEP, releaseHold } from '../../js/sim/brawl.js';
import { starterGear, chapterGear } from '../../js/sim/items.js';
import { createView } from '../../js/render/view.js';
import { mergeActs } from '../../js/sim/route.js';
import { skyPass } from '../../js/sim/big.js';
import { randomPreset } from '../../js/ui/looks.js';
import { rng } from '../../js/sim/rng.js';

const q = new URLSearchParams(location.search);
const info = document.getElementById('info');
const base = new URL('../../data/', import.meta.url);
const data = mergeActs(Object.fromEntries(await Promise.all([['classes', 'classes'], ['enemies', 'enemies'], ['chapters', 'chapters'], ['items', 'items'], ['story', 'story'], ['acts', 'acts'], ['storyActs', 'story-acts']].map(async ([k, f]) => [k, await (await fetch(new URL(f + '.json', base))).json()]))));   // Acts II/III too (js/sim/route.js)
const T = await loadTuning(new URL('tuning.json', base));
const chapter = q.get('ch') || 'millbrook';
const n = Math.max(1, Math.min(4, +(q.get('n') || 2)));
const ch = data.chapters.chapters.find(c => c.id === chapter) || data.chapters.chapters[0];
const classes = ['vanguard', 'arcanist', 'duelist', 'warden'];
const level = +(q.get('level') || ch.level || 1);
// gear=<chapter index>: that chapter's designed gear instead of the starter kit · forms=fem,masc,…: each hero's body
// form · every hero a fixed random Tabard look (the same on every run)
const gearAt = q.get('gear'), forms = (q.get('forms') || '').split(',');
const heroes = Array.from({ length: n }, (_, i) => ({ pid: 'p' + (i + 1), name: ['Ash', 'Wren', 'Corin', 'Isla'][i], cls: classes[i], level, xp: data.classes.levels[level - 1] || 0,
  gear: gearAt != null ? chapterGear(data.items, classes[i], +gearAt, 'rare') : starterGear(data.items, classes[i]), preset: { ...randomPreset(rng(11 + i)), ...(forms[i] ? { body: forms[i] === 'fem' ? 'female' : 'male' } : {}) }, ctrl: 'bot' }));
let G = createBrawl({ data, T, chapter: ch.id, heroes, seed: +(q.get('seed') || 3), section: Math.min(ch.sections.length - 1, +(q.get('sec') || 0)) });

const view = await createView({ canvas: document.getElementById('view'), data, quality: q.get('q') || 'high', T });
await view.setChapter(ch.id);

const extra = +(q.get('foes') || 0), exact = q.get('exact') === '1';   // exact=1: the extras are the only foes (frame-cost measures: tools/tabard-cost.mjs)
let extraDone = false;
function addExtras() {
  if (extraDone || !extra) return;
  extraDone = true;
  if (exact) { G.foes = G.foes.filter(f => f.team === 0); G.ch = { ...G.ch, sections: G.ch.sections.map((s, i) => (i === G.secI ? { ...s, waves: [], squads: [] } : s)) }; }
  // kinds=a,b,c: the foes to place (R4: a squad's mix — Model Library fodder + fal soldiers); else the R2 measure's twelve
  const kinds = q.get('kinds') ? q.get('kinds').split(',').filter(k => data.enemies.foes[k]) : Object.keys(data.enemies.foes).filter(k => ['thug', 'knifer', 'bruiser', 'wolf', 'guard', 'crossbow', 'priest', 'zealot', 'hound', 'wyrmling', 'sprite', 'golem'].includes(k));
  for (let i = 0; i < extra; i++) spawnFoe(G, kinds[i % kinds.length], G.camX + 3 + (i % 6) * 1.1, -2.2 + Math.floor(i / 6) * 1.6 + (i % 2) * 0.4).state = 'idle';
  // tough=1: nobody falls (a live fight held at this size for a frame measure)
  if (q.get('tough') === '1') { for (const f of G.foes) if (f.team === 1) f.max = f.hp = 1e6; for (const h of G.heroes) h.max = h.hp = 1e7; }
}
function simStep() {
  for (const e of [...G.heroes, ...G.foes]) { e.px = e.x; e.py = e.y; e.pz = e.z; }
  step(G, {});
  if (G.hold) releaseHold(G);          // a pre-boss story scene (played by the play screen in the game): the demo goes straight on
  if (G.phase === 'fight' && !exact) addExtras();
  return G.events;
}
// fast-forward (no drawing) so a screenshot can land mid-fight
const skip = +(q.get('skip') || 0);
for (let i = 0; i < skip * 60 && !G.over; i++) simStep();
if (G.phase === 'fight') addExtras();
if (q.get('pickup')) G.heroes[0].pickup = { id: q.get('pickup'), uses: 99 };
if (q.get('out') === '1') { const h = G.heroes[0]; Object.assign(h, { state: 'out', hp: 0, downClock: T.downTime * 0.6, reviveT: T.reviveTime * 0.45, ctrl: 'player' }); }

const paused = q.get('pause') === '1';
// sky=<s>: Ossmara's fire through the road is forced s seconds after the page is ready (review shots of the sky fire)
if (q.get('sky')) setTimeout(() => { skyPass(G, G.heroes[0]?.z ?? 0); view.handle(G.events.splice(0)); window.demo.skyAt = performance.now(); }, +q.get('sky') * 1000);   // outside a step: its events go straight to the view
if (q.get('scenic') === '1') view.scenic(true);
let acc = 0, last = performance.now(), frames = 0, cpu = 0, worst = 0, gap = 0;
const stamp = { frameMs: 0, cpuMs: 0, worstMs: 0, fps: 0 };
window.demo = { get G() { return G; }, view, data, T, stamp, ready: false, step: simStep };
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const t0 = performance.now();
  const events = [];
  if (!paused && !G.over) { acc += dt; while (acc >= STEP) { acc -= STEP; events.push(...simStep()); } }
  view.update(G, paused ? 1 : acc / STEP, dt);
  view.handle(events);
  const c = performance.now() - t0;
  cpu += c; worst = Math.max(worst, c); gap += dt; frames++;
  if (gap >= 1) {
    stamp.fps = frames / gap; stamp.cpuMs = cpu / frames; stamp.worstMs = worst; stamp.frameMs = (gap / frames) * 1000;
    const s = view.stats();
    info.textContent = `${ch.name} · ${G.phase} · section ${G.secI + 1} · heroes ${G.heroes.length} · foes ${G.foes.filter(f => f.state !== 'dead').length} · ${stamp.fps.toFixed(0)} fps · draw ${stamp.cpuMs.toFixed(1)} ms · ${s.calls} calls`;
    frames = 0; cpu = 0; worst = 0; gap = 0;
  }
  window.demo.ready = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
