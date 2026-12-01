// Small animals view: every kind and its looks side by side, moving in place, or living in groups round a pond.
import { CRITTERS } from '../critters.js';
import { makeCritterOne, makeCritter } from '../draw.js';

const GROUP = { rabbit: 8, hare: 3, moon_hare: 3, squirrel: 4, rat: 8, frog: 10, spore_toad: 4, fish: 30, butterfly: 14, moth: 10, glow_moth: 8, firefly: 40, dragonfly: 5, midges: 60, snake: 2, lizard: 4, ember_salamander: 3, crab: 10, beetle: 8, crystal_beetle: 4, scorpion: 3, sky_ray: 3 };

export async function mount(ctx) {
  const { THREE, scene, camera, controls, ui, frameSun, groundDisc, label, q, setDay } = ctx;
  const kinds = Object.keys(CRITTERS);
  const st = { kind: kinds.includes(q.get('kind')) ? q.get('kind') : 'all', view: q.get('mode') === 'groups' ? 'groups' : 'lineup', quality: 'high', moving: true };
  let items = [], groups = [], t = 0;
  const root = new THREE.Group(); scene.add(root);
  const c1 = ui.card('Small animals', 'Built in code in the same painted style as the birds, animated on the graphics card: hopping, scurrying, swimming in shoals, fluttering, slithering, scuttling. The fantasy ones glow where it makes sense — always on a real body.');
  ui.seg(c1, 'Show', [['lineup', 'Line-up'], ['groups', 'Living in groups']], st.view, v => { st.view = v; rebuild(); });
  ui.seg(c1, 'Moving', [['1', 'Moving'], ['0', 'Resting']], '1', v => { st.moving = v === '1'; });
  ui.seg(c1, 'Detail', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], st.quality, v => { st.quality = v; rebuild(); });
  const facts = ui.card('This kind');
  const c2 = ui.card('Every kind');
  ui.list(c2, [{ id: 'all', label: 'All of them', note: `${kinds.length} kinds` }, ...kinds.map(k => ({ id: k, label: CRITTERS[k].label, note: `${CRITTERS[k].looks.length} looks`, fant: !!CRITTERS[k].fantasy }))], st.kind, id => { st.kind = id; rebuild(); });

  function clear() {
    for (const it of items) it.dispose(); items = [];
    for (const g of groups) g.dispose(); groups = [];
    for (const c of [...root.children]) root.remove(c);
    document.getElementById('labels').replaceChildren();
  }
  function rebuild() {
    clear();
    setDay(st.kind !== 'all' && ['firefly', 'glow_moth', 'moth'].includes(st.kind) && st.view === 'groups' ? 'night' : 'day');
    root.add(groundDisc(40, st.view === 'groups' ? 'grass' : 'dirt', 14));
    if (st.view === 'lineup') {
      const list = st.kind === 'all' ? kinds : [st.kind];
      const cols = st.kind === 'all' ? 6 : CRITTERS[st.kind].looks.length;
      list.forEach((k, i) => {
        const n = st.kind === 'all' ? 1 : CRITTERS[k].looks.length;
        for (let li = 0; li < n; li++) {
          const idx = st.kind === 'all' ? i : li;
          const it = makeCritterOne(k, { seed: 4 + li, look: st.kind === 'all' ? 0 : li, quality: st.quality });
          const K = CRITTERS[k], disp = st.kind === 'all' ? 0.85 : 1.3, len = Math.max(K.len, K.span || 0) * it.spec.size;
          const flyer = K.build === 'flutter' || K.build === 'ray';
          it.base = { at: [((idx % cols) - (cols - 1) / 2) * (st.kind === 'all' ? 1.7 : 1.9), flyer ? 0.6 : K.move === 'swim' ? 0.35 : 0, -Math.floor(idx / cols) * 1.8], scale: disp / len, yaw: 0.6 };
          root.add(it.object); items.push(it);
          label(st.kind === 'all' ? K.label : K.looks[li].name, null, new THREE.Vector3(it.base.at[0], it.base.at[1] + 0.75, it.base.at[2] + 0.2));
        }
      });
      if (st.kind === 'all') { camera.position.set(0, 4.6, 6.4); controls.target.set(0, 0.2, -2.6); } else { camera.position.set(0.5, 1.8, 4.2); controls.target.set(0, 0.35, 0); }
      frameSun(new THREE.Vector3(0, 0, -2), 10);
    } else {
      const pond = new THREE.Mesh(new THREE.CircleGeometry(4.5, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2e5a68', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.72 }));
      pond.position.set(4, 0.02, 2); root.add(pond);
      const list = st.kind === 'all' ? kinds.filter(k => !['firefly', 'glow_moth', 'moth', 'midges'].includes(k)) : [st.kind];
      list.forEach((k, i) => {
        const K = CRITTERS[k], wet = K.move === 'swim' || k === 'frog' || k === 'dragonfly' || k === 'crab';
        const a = i * 2.39, r = st.kind === 'all' ? 6 + (i % 4) * 2 : 0;
        const area = wet ? { x: 4, z: 2, r: K.move === 'swim' ? 3.5 : 5 } : { x: Math.cos(a) * r - 2, z: Math.sin(a) * r - 2, r: K.move === 'glide' ? 25 : 4 };
        const g = makeCritter(k, { count: GROUP[k] || 6, area, seed: 3 + i, quality: st.quality, looks: 2, water: { y: 0.02 } });
        root.add(g.group); groups.push(g);
      });
      camera.position.set(st.kind === 'all' ? 9 : 6, st.kind === 'all' ? 9 : 4, st.kind === 'all' ? 15 : 8); controls.target.set(0, 0.3, 0);
      frameSun(new THREE.Vector3(0, 0, 0), 20);
    }
    controls.update();
    const k = st.kind === 'all' ? null : st.kind;
    facts.querySelector('h2').textContent = k ? CRITTERS[k].label : 'All small animals';
    if (k) { const K = CRITTERS[k], it = items[0]; ui.facts(facts, [['Looks', ui.n0(K.looks.length)], ['Length', `${ui.n2(K.len)} m`], ['Moves by', K.move], ['Speed', `${ui.n1(K.speed)} m/s`], ['Triangles', it ? ui.n0(it.triangles) : ui.n0(groups[0]?.stats().triangles / Math.max(1, groups[0]?.stats().animals))]]); }
    else ui.facts(facts, [['Kinds', ui.n0(kinds.length)], ['Looks', ui.n0(kinds.reduce((a, x) => a + CRITTERS[x].looks.length, 0))], ['Fantasy kinds', ui.n0(kinds.filter(x => CRITTERS[x].fantasy).length)]]);
  }
  rebuild();
  return {
    tick(dt) { t += dt; for (const it of items) it.pose({ t: t + it.spec.seed * 0.3, at: it.base.at, scale: it.base.scale, yaw: it.base.yaw, moving: st.moving }); },
    hud: () => st.view === 'groups' ? [['Animals', ui.n0(groups.reduce((a, g) => a + g.stats().animals, 0))], ['Draw calls', ui.n0(groups.reduce((a, g) => a + g.stats().draws, 0))]] : [['Animals', ui.n0(items.length)]],
    stats: () => ({ view: st.view, kind: st.kind, items: items.length, groups: groups.map(g => g.stats()) }),
    dispose() { clear(); },
  };
}
