// Look-around page for reviewing scenery and props up close with a fixed camera (no fight):
//   tests/render/look.html?ch=saltmere&from=40,3,6&at=40,1,-14&fov=40&props=food
// ch: chapter id (or stage:<theme>) · from / at: camera position and target · props=food lays the four foods, a crate and
// a gold bag on the road in front of `at`. window.look.ready when drawn.
import { loadTuning } from '../../../../shared/tune.js';
import { createView } from '../../js/render/view.js';
import { mergeActs } from '../../js/sim/route.js';

const q = new URLSearchParams(location.search);
const base = new URL('../../data/', import.meta.url);
const data = mergeActs(Object.fromEntries(await Promise.all([['classes', 'classes'], ['enemies', 'enemies'], ['chapters', 'chapters'], ['items', 'items'], ['story', 'story'], ['acts', 'acts'], ['storyActs', 'story-acts']].map(async ([k, f]) => [k, await (await fetch(new URL(f + '.json', base))).json()]))));   // Acts II/III too (js/sim/route.js)
const T = await loadTuning(new URL('tuning.json', base));
const view = await createView({ canvas: document.getElementById('view'), data, quality: q.get('q') || 'high', T });
const chId = q.get('ch') || 'millbrook';
await view.setChapter(chId);
const nums = k => (q.get(k) || '').split(',').map(Number);
const at = q.get('at') ? nums('at') : [20, 1, 0], from = q.get('from') ? nums('from') : [at[0], at[1] + 2, at[2] + 8];
view.setShot({ pos: from, target: at, fov: +(q.get('fov') || 40) });
const ch = data.chapters.chapters.find(c => c.id === chId) || { id: chId, sections: [] };
const G = { t: 0, camX: at[0], phase: 'walk', secI: 0, ch, T, heroes: [], foes: [], props: [], shots: [], zones: [], quakeT: 0, over: false, events: [] };
if (q.get('props') === 'food') ['bread', 'apple', 'roast', 'pie'].forEach((kind, i) => G.props.push({ id: i + 1, type: 'food', kind, x: at[0] - 1.5 + i, z: at[2] + 0.6 }));
if (q.get('props') === 'food') { G.props.push({ id: 9, type: 'crate', x: at[0] - 2.8, z: at[2] - 0.4 }, { id: 10, type: 'gold', x: at[0] + 2.6, z: at[2] + 0.4 }); }
let last = performance.now(), frames = 0;
window.look = { view, G, ready: false };
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; G.t += dt;
  view.update(G, 1, dt);
  if (++frames > 20) { window.look.ready = true; document.getElementById('info').textContent = `${chId} · from ${from.join(', ')} → ${at.join(', ')}`; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
