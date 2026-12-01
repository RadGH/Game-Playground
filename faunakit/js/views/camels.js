// Camel test (owner 2026-11-30: "Let me see your version, fal.ai, and one or more free cc0 models for a camel and we'll
// decide based on that"): three camels side by side, same light, same gait system, stats under each.
import { loadAnimal } from '../models.js';

const SPEEDS = { stand: 0, graze: 0, walk: 1.3, pace: 3.4, gallop: 8.5 };
export const VERDICTS = {
  camel_procedural: 'Ours, free, made in code. Smooth and painted, with a real hump, knobbly knees and two-toed pads, and it can come in any colour or size. Softer and simpler than the fal one up close — the painted detail is a brush picture, not a drawing.',
  camel_fal: 'fal.ai, US$0.50 (one Tripo model, rigged by our free four-leg rig). The closest to the hand-painted character look: drawn face, shaggy hump, a woven cloth with tassels. Plain version for scenery: the same drawing with the saddle edited out (US$0.04) and made again (US$0.50) — same size, rig and gait, so the two swap one for the other.',
  camel_cc0: 'Free CC0 base mesh from OpenGameArt (2013), 727 faces, no picture, no rig — we smoothed it, rigged it with our four-leg rig and painted it. Good outline but no face, eyes or hair: it reads as a grey-brown statue next to the other two.',
};

export async function mount(ctx) {
  const { THREE, scene, camera, controls, ui, frameSun, groundDisc, label, q } = ctx;
  const ids = ['camel_procedural', 'camel_fal', 'camel_cc0'];
  const camels = await Promise.all(ids.map(id => loadAnimal(id)));
  // the fal camel comes saddled or plain (same drawing with the saddle edited out, same rig): one swaps for the other
  const plain = await loadAnimal('camel_fal_plain');
  let dress = q.get('dress') === 'plain' ? 'plain' : 'saddled';
  const falSlot = () => (dress === 'plain' ? plain : camels[1]);
  const gap = 4.4;
  camels.forEach((c, i) => { c.group.position.set((i - 1) * gap, 0, 0); c.group.rotation.y = Math.PI / 2; scene.add(c.group); const at = new THREE.Vector3(); label(['Ours (code)', 'fal.ai ($0.50)', 'Free CC0'][i], null, () => at.set(c.group.position.x, 2.6, 0)); });
  plain.group.rotation.y = Math.PI / 2; scene.add(plain.group);
  const showDress = () => { camels[1].group.visible = dress === 'saddled'; plain.group.visible = dress === 'plain'; };
  showDress();
  const ground = groundDisc(40, 'sand', 10); scene.add(ground);
  frameSun(new THREE.Vector3(0, 0, 0), 9);
  const focus = q.get('focus');
  if (focus != null) { const x = (+focus - 1) * gap; camera.position.set(x + 2.2, 1.7, 3.6); controls.target.set(x, 1.05, 0); } else { camera.position.set(0.3, 2.2, 11); controls.target.set(0, 1.0, 0); }
  controls.update();
  ctx.setDay('day'); scene.background.set('#c9d9e6');

  let gait = ['stand', 'graze', 'walk', 'pace', 'gallop'].includes(q.get('mode')) ? q.get('mode') : 'walk';
  let move = q.get('move') === 'across' ? 'across' : 'spot';
  const c1 = ui.card('Camel test', 'Three camels on the same four-leg walking system, side by side in the same light. Pick a gait; "Walk across" lets them really travel so you can see the feet stay planted.');
  ui.seg(c1, 'Gait', [['stand', 'Stand'], ['graze', 'Graze'], ['walk', 'Walk'], ['pace', 'Pace'], ['gallop', 'Gallop']], gait, v => { gait = v; });
  ui.seg(c1, 'fal.ai camel', [['saddled', 'Saddled'], ['plain', 'Plain (scenery)']], dress, v => { dress = v; showDress(); });
  let travel = 0;
  ui.seg(c1, 'Move', [['spot', 'On the spot'], ['across', 'Walk across']], move, v => { move = v; travel = 0; });
  for (let i = 0; i < camels.length; i++) {
    const c = camels[i], card = ui.card(['Ours — procedural', 'fal.ai — Tripo P1', 'Free CC0 — OpenGameArt'][i]);
    ui.facts(card, [['Triangles', ui.n0(c.stats.triangles)], ['Picture', c.stats.texture], ['Licence', c.stats.licence], ['Cost', c.stats.cost ? 'US$' + c.stats.cost.toFixed(2) : 'free']]);
    const p = document.createElement('p'); p.className = 'fk-verdict'; p.textContent = VERDICTS[ids[i]]; card.appendChild(p);
  }
  const tick = (dt) => {
    const sp = SPEEDS[gait];
    if (move === 'across') travel += sp * dt;
    camels.forEach((c, i) => { const x = (i - 1) * gap + travel; c.group.position.x = ((x + 16) % 32 + 32) % 32 - 16; });
    plain.group.position.copy(camels[1].group.position);
    for (const c of [...camels, plain]) {
      c.gait.pose = gait === 'graze' ? 'graze' : gait === 'stand' ? 'idle' : 'auto';
      c.update(dt, { speed: sp });
    }
  };
  return {
    tick,
    hud: () => [['Gait', SPEEDS[gait] === 0 ? (gait === 'graze' ? 'grazing' : 'standing') : camels[0].gait.gait === 'pace' ? 'pace (both left legs, then both right)' : camels[0].gait.gait], ['Speed', `${ui.n1(SPEEDS[gait])} m/s`]],
    stats: () => ({ dress, camels: [...camels, plain].map(c => ({ id: c.id, ...c.stats, missing: c.gait.missing, legs: c.gait.legs.length })) }),
    dispose() {},
  };
}
