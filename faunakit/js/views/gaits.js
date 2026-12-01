// Four-leg walking: the cause and the fix, side by side. Left: the fal dire wolf on its old motion (avatar-3d/fal/js/beast.js,
// what Oathwild and Wyrmroad play today). Right: the same model on the Fauna Kit gait (js/gait.js). Below: every rigged
// four-legged model we have, on the new gait.
import { loadAnimal, RIGS } from '../models.js';
import { createBeastMotion } from '../../../avatar-3d/fal/js/beast.js';
import { GAITS, gaitSpeeds } from '../gait-core.js';

export async function mount(ctx) {
  const { THREE, scene, camera, controls, ui, frameSun, groundDisc, label, q } = ctx;
  const only = q.get('only');
  const set = q.get('set') === 'cc0' ? 'cc0' : 'fal';
  const ids = only && RIGS.models[only] ? [only] : set === 'cc0' ? Object.keys(RIGS.models).filter(k => RIGS.models[k].treat === 'cc0') : ['wolf_fal', 'bear_fal', 'boar_fal', 'lion_fal', 'horse_fal', 'camel_fal', 'stag_quaternius'];
  const st = { speed: ['stand', 'walk', 'trot', 'canter', 'gallop'].includes(q.get('mode')) ? q.get('mode') : 'trot', move: 'spot' };
  const animals = await Promise.all(ids.map(id => loadAnimal(id)));
  // the old motion on a second wolf
  const old = await loadAnimal('wolf_fal');
  const bones = {}; old.group.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const oldMotion = createBeastMotion(old.group.children[0], bones);
  oldMotion.play('idle', 0);
  scene.add(groundDisc(40, 'dirt', 12));
  old.group.position.set(-1.6, 0, 4); old.group.rotation.y = Math.PI / 2; scene.add(old.group);
  animals[0].group.position.set(1.6, 0, 4); animals[0].group.rotation.y = Math.PI / 2;
  if (set === 'cc0') old.group.visible = false;
  if (!q.get('only') && set !== 'cc0') { label('Before: old motion', null, new THREE.Vector3(-1.6, 1.5, 4)); label('After: Fauna Kit gait', null, new THREE.Vector3(1.6, 1.5, 4)); }
  if (only) { animals[0].group.position.set(0, 0, 0); old.group.visible = false; }
  animals.forEach((a, i) => {
    if ((i > 0 || set === 'cc0') && !only) { a.group.position.set((i - (ids.length) / 2) * 3.2, 0, -1.5); a.group.rotation.y = Math.PI / 2; label(RIGS.models[a.id].label.replace(/^fal\.ai /, ''), null, new THREE.Vector3((i - ids.length / 2) * 3.2, a.def.height + 0.4, -1.5)); }
    scene.add(a.group);
  });
  if (only) { const h = animals[0].def.height; camera.position.set(0, h * 0.55, h * 2.6); controls.target.set(0, h * 0.45, 0); } else if (set === 'cc0') camera.position.set(0, 4, 19), controls.target.set(0, 0.8, -1.5); else camera.position.set(0, 3.2, 11.5), controls.target.set(0, 0.8, 1.5);
  controls.update();
  frameSun(new THREE.Vector3(0, 0, 1), 14);

  const c1 = ui.card('Four-leg walking', 'The owner saw fal.ai four-legged animals "move both front legs together at the same time and look like it\'s bending". Cause: their old motion runs as a bound (both fronts, then both hinds, back flexing) and swings legs by angle, so feet slide. Fix: every foot is placed on the ground in the right order for the gait, the back stays level.');
  ui.seg(c1, 'Gait', [['stand', 'Stand'], ['walk', 'Walk'], ['trot', 'Trot'], ['canter', 'Canter'], ['gallop', 'Gallop']], st.speed, v => { st.speed = v; });
  ui.seg(c1, 'Animals', [['fal', 'fal.ai monsters'], ['cc0', 'Free CC0 scenery animals']], set, v => { const u = new URL(location.href); u.searchParams.set('set', v); u.searchParams.delete('only'); location.href = u.href; });
  ui.seg(c1, 'Move', [['spot', 'On the spot'], ['across', 'Travel']], st.move, v => { st.move = v; travel = 0; });
  const c2 = ui.card('Footfalls');
  ui.facts(c2, [['Walk', 'left hind, left fore, right hind, right fore'], ['Trot', 'diagonal pairs'], ['Pace (camels)', 'both left, then both right'], ['Canter', '3 beats: hind, diagonal pair, lead fore'], ['Gallop', '4 beats, no two feet together']]);
  const p = document.createElement('p'); p.className = 'fk-small';
  p.textContent = 'Old motion (beast.js): walk = the right order but legs swung by angle (feet slide); run = a bound — hinds at 0 and 0.1 of the stride, fronts at 0.5 and 0.6 — with the spine bent ±0.2 rad. Oathwild plays run from 3.6 m/s and for every lunge; Wyrmroad uses the same file for its wolf and drake.';
  c2.appendChild(p);
  let travel = 0;
  const speedOf = (a) => { const s = gaitSpeeds(a.gait.hip); return { stand: 0, walk: s.trot * 0.6, trot: (s.trot + s.canter) / 2, canter: (s.canter + s.gallop) / 2, gallop: s.gallop * 1.15 }[st.speed]; };
  return {
    tick(dt) {
      for (const a of animals) {
        const sp = speedOf(a);
        if (st.move === 'across') { a.group.position.x += sp * dt; if (a.group.position.x > 16) a.group.position.x -= 32; }
        a.update(dt, { speed: sp });
      }
      const wantOld = st.speed === 'stand' ? 'idle' : st.speed === 'walk' ? 'walk' : 'run';
      if (oldMotion.clip !== wantOld) oldMotion.play(wantOld, 0.2);
      if (st.move === 'across') { old.group.position.x += speedOf(animals[0]) * dt; if (old.group.position.x > 16) old.group.position.x -= 32; }
      oldMotion.update(dt);
    },
    hud: () => [['New gait', st.speed === 'stand' ? 'standing' : animals[0].gait.gait], ['Old clip', st.speed === 'stand' ? 'idle' : st.speed === 'walk' ? 'walk' : 'run (a bound)']],
    stats: () => ({ animals: animals.map(a => ({ id: a.id, gait: a.gait.gait, missing: a.gait.missing, legs: a.gait.legs.length })) }),
    dispose() {},
  };
}
