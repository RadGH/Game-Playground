// Where each extra attack clip lands its blow — for games that time a hit or draw a swing trail (2026-12-03, the games
// wiring of the animation round). For every attack clip (js/anims-catalog.js WEAPON_ATTACKS + OFFHAND_ATTACKS + bare
// hands) a man holds a sample weapon of that kind (the first item of the kind in data/items.json; dual wield: the same
// sword in both hands), plays the clip from idle with a 0.12 s blend (as a game does), and the weapon holder of the
// striking hand is sampled 60 times a second in the body's own frame (holder origin = the grip, +Z = along the blade).
// Writes data/anims/strokes.json:
//   clips[name] = { kind, item, hand: 'r' | 'l', seconds, contact (s: the tip's fastest moment = the blow; the bow: the
//                   loose), path: [[t, gx, gy, gz, dx, dy, dz], …] (the stroke: from where the tip passes a quarter of its
//                   top speed until it drops under it again), blade: [back end, tip] metres from the grip }
// Same format as Oathwild's data/swing-visuals.json paths, so its trail code draws these unchanged.
//   node avatar-3d/tabard/tools/anim-strokes.mjs [port]      (dev server 8401; browser lock)
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const port = process.argv[2] || '8401';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto(`http://localhost:${port}/avatar-3d/tabard/index.html?tab=dress&body=male&set=bare`);
await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
const out = await page.evaluate(async () => {
  window.__tabard.__freeze = true;
  const THREE = await import('three');
  const { createTabard, loadTabardData } = await import('/avatar-3d/tabard/js/tabard.js');
  const { addAnims } = await import('/avatar-3d/tabard/js/anims-extra.js');
  const { weaponKind, WEAPON_ATTACKS, OFFHAND_ATTACKS, EXTRA } = await import('/avatar-3d/tabard/js/anims-catalog.js');
  const { BOW } = await import('/avatar-3d/tabard/js/anims-bow.js');
  const D = await loadTabardData(), items = D.items.items;
  const first = (slot, kind) => Object.keys(items).find(id => items[id].slot === slot && weaponKind(id, items[id].name) === kind);
  const jobs = [];
  for (const [kind, list] of Object.entries(WEAPON_ATTACKS)) for (const c of list) if (EXTRA[c]) jobs.push({ c, kind, main: kind === 'none' ? null : first('mainhand', kind), off: null });
  for (const [kind, list] of Object.entries(OFFHAND_ATTACKS)) for (const c of list) if (EXTRA[c]) {
    const main = kind === 'shield' ? first('mainhand', 'sword') : kind === 'orb' || kind === 'tome' ? first('mainhand', 'wand') : first('mainhand', kind);
    jobs.push({ c, kind: 'off-' + kind, main, off: kind === 'sword' || kind === 'dagger' ? 'copy' : first('offhand', kind) });
  }
  const res = {};
  for (const j of jobs) {
    if (res[j.c]) continue;
    const t = await createTabard({ body: 'male', items: [j.main, j.off !== 'copy' ? j.off : null].filter(Boolean), clip: 'idle', calm: 0.35 });
    new THREE.Scene().add(t.group);
    const x = await addAnims(t);
    if (j.off === 'copy') x.offhandCopy(true);
    await x.preload([j.c]);
    const holderOf = s => t.bones['hand_' + s].children.find(c => /@/.test(c.name) || c.userData.tbExtra === 'offcopy') || null;
    const blades = {};
    for (const s of ['r', 'l']) {
      const h = holderOf(s); if (!h) continue;
      t.update(0); h.updateMatrixWorld(true);
      const inv = h.matrixWorld.clone().invert(), bb = new THREE.Box3();
      h.traverse(m => { if (m.isMesh) { m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld).applyMatrix4(inv)); } });
      blades[s] = bb.isEmpty() ? [-0.06, 0.12] : [+bb.min.z.toFixed(2), +bb.max.z.toFixed(2)];
    }
    t.play('idle', 0); for (let i = 0; i < 30; i++) t.update(1 / 30);
    t.play(j.c, 0.12); t.update(0);
    const dur = t.duration();
    const S = { r: [], l: [] }, p = new THREE.Vector3(), q = new THREE.Vector3(), inv = new THREE.Matrix4();
    for (let i = 0; i <= Math.round(60 * dur); i++) {
      if (i) t.update(1 / 60);
      t.group.updateMatrixWorld(true); inv.copy(t.group.matrixWorld).invert();
      for (const s of ['r', 'l']) {
        const h = holderOf(s), from = h || t.bones['hand_' + s];
        p.setFromMatrixPosition(from.matrixWorld).applyMatrix4(inv);
        if (h) q.set(0, 0, 1).transformDirection(from.matrixWorld).transformDirection(inv); else q.set(0, 1, 0);
        S[s].push([i / 60, p.x, p.y, p.z, q.x, q.y, q.z]);
      }
    }
    const tipOf = (s, k) => { const b = (blades[s] || [0, 0.12])[1]; return [k[1] + k[4] * b, k[2] + k[5] * b, k[3] + k[6] * b]; };
    const speed = s => S[s].map((k, i) => (i ? Math.hypot(...tipOf(s, k).map((v, n) => v - tipOf(s, S[s][i - 1])[n])) * 60 : 0));
    const sp = { r: speed('r'), l: speed('l') };
    // not the first 0.2 s: the 0.12 s blend from idle swings the weapon round fast (100+ m/s at the tip) before the clip's own move
    const lo = Math.min(12, S.r.length - 3), hi = S.r.length - 2;
    const peak = s => { let pk = lo; for (let i = lo; i <= hi; i++) if (sp[s][i] > sp[s][pk]) pk = i; return pk; };
    const pr = peak('r'), pl = peak('l');
    const hand = /^off|L$/.test(j.c) ? 'l' : /R$/.test(j.c) ? 'r' : EXTRA[j.c].hands === 'dual' ? (sp.l[pl] > sp.r[pr] ? 'l' : 'r') : 'r';
    let pk = hand === 'r' ? pr : pl;
    if (j.c === 'bow') pk = Math.round(BOW.loose * 60);
    let a = pk, b = pk; const v = sp[hand], top = v[pk];
    while (a > lo && v[a - 1] > top * 0.25) a--; while (b < hi && v[b + 1] > top * 0.25) b++;
    a = Math.max(0, a - 1); b = Math.min(S[hand].length - 1, b + 1);
    const r3 = n => Math.round(n * 1000) / 1000;
    res[j.c] = { kind: j.kind, item: j.main || null, hand, seconds: r3(dur), contact: r3(S[hand][pk][0]), topSpeed: +top.toFixed(1),
      path: S[hand].slice(a, b + 1).map(k => k.map(r3)), blade: blades[hand] || [-0.06, 0.12] };
    t.dispose();
  }
  return res;
});
await browser.close();
const doc = 'Written by tools/anim-strokes.mjs: per extra attack clip, the striking hand, the clip length, `contact` (s into the clip where the blow lands: the weapon tip\'s fastest moment; the bow: the loose) and the stroke path [t, grip x y z, blade direction x y z] in the body\'s own frame (man, 0.12 s blend from idle, a sample weapon of the kind). Games: time hits to `contact`, draw trails along `path` (Oathwild swing-visuals format).';
const txt = JSON.stringify({ _doc: doc, clips: out }, null, 1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+),\s+(-?[\d.]+),\s+(-?[\d.]+),\s+(-?[\d.]+),\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2, $3, $4, $5, $6, $7]').replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2]');
writeFileSync(new URL('../data/anims/strokes.json', import.meta.url), txt + '\n');
for (const [k, c] of Object.entries(out)) console.log(k.padEnd(13), c.kind.padEnd(11), c.hand, 'len', c.seconds.toFixed(2), 'contact', c.contact.toFixed(2), 'top', c.topSpeed, 'm/s', 'stroke', c.path.length, 'samples');
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
