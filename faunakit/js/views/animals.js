// Animals: every large animal model the kit has (data/rigs.json "models"), walking, trotting or grazing on the four-leg
// gait, filtered by where the model comes from (fal.ai / free CC0 / our code) and its role (scenery, farm, mount,
// monster). Horse and camel: plain or saddled.
import { loadAnimal, RIGS } from '../models.js';
import { WILD } from '../wild.js';

const SPEEDS = { stand: 0, graze: 0, walk: 1.0, trot: 2.6, gallop: 6.5 };
const SOURCE = { fal: 'fal.ai', cc0: 'Free CC0', procedural: 'Our code' };
const ROLE = { scenery: 'Wild', farm: 'Farm & village', mount: 'Mounts', monster: 'Monsters' };
export const sourceOf = m => (m.treat === 'cc0' || /CC0/.test(m.licence || '') ? 'cc0' : m.procedural ? 'procedural' : 'fal');

export async function mount(ctx) {
  const { THREE, scene, camera, controls, ui, frameSun, groundDisc, label, q } = ctx;
  // the code-built animals (T6: seal, monkey) show every look side by side
  const all = Object.entries(RIGS.models).flatMap(([id, m]) => (m.procedural === 'wild' && WILD[m.kind] ? Object.keys(WILD[m.kind].looks) : [null]).map(look => ({ id: look ? id + ':' + look : id, model: id, look, m, source: sourceOf(m), role: m.role || (m.kind === 'camel' ? 'mount' : 'scenery') })));
  const st = {
    source: ['all', 'fal', 'cc0', 'procedural'].includes(q.get('source')) ? q.get('source') : 'fal',
    role: ['all', 'scenery', 'farm', 'mount', 'monster'].includes(q.get('role')) ? q.get('role') : 'all',
    gait: SPEEDS[q.get('mode')] != null ? q.get('mode') : 'walk',
    dress: q.get('dress') === 'saddled' ? 'saddled' : 'plain',
  };
  let shown = [], token = 0;
  const c1 = ui.card('Animals', 'Every large animal model, on the same four-leg walking. fal.ai models are the default for regular animals now (owner 2026-11-30); free CC0 ones stay as a fallback; monsters keep their own fal models.');
  ui.seg(c1, 'Made by', [['fal', 'fal.ai'], ['cc0', 'Free CC0'], ['procedural', 'Our code'], ['all', 'All']], st.source, v => { st.source = v; build(); });
  ui.seg(c1, 'Kind', [['all', 'All'], ['scenery', 'Wild'], ['farm', 'Farm & village'], ['mount', 'Mounts'], ['monster', 'Monsters']], st.role, v => { st.role = v; build(); });
  ui.seg(c1, 'Gait', [['stand', 'Stand'], ['graze', 'Graze'], ['walk', 'Walk'], ['trot', 'Trot'], ['gallop', 'Gallop']], st.gait, v => { st.gait = v; });
  ui.seg(c1, 'Horse, camel', [['plain', 'Plain'], ['saddled', 'Saddled']], st.dress, v => { st.dress = v; build(); });
  const facts = ui.card('In this view');
  const listCard = ui.card('Models');
  scene.add(groundDisc(80, 'grass', 24));

  function frame(a) {
    const p = a.group.position, h = Math.max(a.def.height, 0.5);
    camera.position.set(p.x + h * 1.6, h * 1.1, p.z + h * 2.4); controls.target.set(p.x, h * 0.45, p.z); controls.update();
  }
  async function build() {
    const my = ++token;
    for (const a of shown) a.group.removeFromParent();
    shown = [];
    document.getElementById('labels').replaceChildren();
    const pick = all.filter(a => (st.source === 'all' || a.source === st.source) && (st.role === 'all' || a.role === st.role) && !(a.m.dress && a.m.dress !== st.dress));
    const loaded = (await Promise.all(pick.map(a => loadAnimal(a.model, a.look ? { look: a.look } : {}).then(x => { x.id = a.id; if (a.look) x.lookLabel = WILD[a.m.kind].looks[a.look].label; return x; }).catch(e => { console.warn(a.id, e.message); return null; })))).filter(Boolean);
    if (my !== token) return;
    // a grid, sized by the animals' real lengths
    const cols = Math.max(1, Math.ceil(Math.sqrt(loaded.length * 1.6)));
    let x = 0, z = 0, rowDepth = 0, col = 0, rowW = [];
    const rows = [[]];
    for (const a of loaded) { if (col === cols) { rows.push([]); col = 0; } rows[rows.length - 1].push(a); col++; }
    rows.forEach((row, ri) => {
      const w = row.reduce((s, a) => s + Math.max(1.2, a.def.height * 1.5) + 0.8, 0);
      x = -w / 2; rowDepth = Math.max(...row.map(a => a.def.height * 1.2)) + 1.5;
      for (const a of row) {
        const span = Math.max(1.2, a.def.height * 1.5) + 0.8;
        a.group.position.set(x + span / 2, 0, -z); a.group.rotation.y = Math.PI / 2 * 0.65;
        scene.add(a.group); shown.push(a);
        const at = new THREE.Vector3(x + span / 2, a.def.height + 0.35, -z);
        label(a.def.label.split(' (')[0] + (a.lookLabel ? ' · ' + a.lookLabel : ''), null, at);
        x += span;
      }
      z += rowDepth;
    });
    const R = Math.max(8, z, cols * 2.5) * Math.max(1, 1.3 / Math.max(0.3, camera.aspect));   // a tall phone view backs off to fit the rows
    camera.position.set(0, R * 0.55, R * 0.9); controls.target.set(0, 0.6, -z / 2); controls.update();
    frameSun(new THREE.Vector3(0, 0, -z / 2), R);
    ui.facts(facts, [['Models', ui.n0(shown.length)], ['fal.ai', ui.n0(shown.filter(a => sourceOf(a.def) === 'fal').length)], ['Free CC0', ui.n0(shown.filter(a => sourceOf(a.def) === 'cc0').length)], ['Our code', ui.n0(shown.filter(a => sourceOf(a.def) === 'procedural').length)]]);
    listCard.querySelector('.fk-list')?.remove();
    const foc = shown.find(s => s.id === q.get('model'));
    if (foc) frame(foc);
    ui.list(listCard, shown.map(a => ({ id: a.id, label: a.def.label.split(' (')[0] + (a.lookLabel ? ' · ' + a.lookLabel : ''), note: `${SOURCE[sourceOf(a.def)]} · ${ROLE[a.def.role || 'scenery'] || ''} · ${ui.n0(a.stats.triangles)} triangles` })), null, id => {
      const a = shown.find(s => s.id === id); if (a) frame(a);
    });
  }
  await build();
  return {
    tick(dt) {
      const sp = SPEEDS[st.gait];
      for (const a of shown) { a.gait.pose = st.gait === 'graze' ? 'graze' : st.gait === 'stand' ? 'idle' : 'auto'; a.update(dt, { speed: sp * Math.max(0.6, a.def.hip || 1) }); }
    },
    hud: () => [['Animals', ui.n0(shown.length)], ['Gait', st.gait]],
    stats: () => ({ source: st.source, role: st.role, animals: shown.map(a => ({ id: a.id, gait: a.gait.gait, missing: a.gait.missing, tris: a.stats.triangles, at: a.group.position.toArray(), yaw: a.group.rotation.y, h: a.def.height })) }),
    dispose() { token++; },
  };
}
