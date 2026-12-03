// Weapons round (2026-12-03, checklist items 4 + 7): the Chibi 2.6 originals of the weapons Tabard recreated, the piece
// alone, lit and framed on its own -> build/chibi_thumbs/<chibi id>.png, for the before / after sheet
// (tools/blender/tb_chibi_sheet.py). Built the Armory's way (avatar-3d/js/preview-kit.js): a Chibi 2.6 body with the item
// minus the same body without it (`extractAdded`), drawn as a static model on a grey background. (The Armory's own
// thumbnails mix a 2.5 dressed body with 2.6 base keys and come out as whole characters; its "piece alone" view draws
// metal nearly black.) Dev server 8401; one browser (the machine-wide lock).
//   node avatar-3d/tabard/tests/qa-chibi-thumbs.mjs [ids]
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('../build/chibi_thumbs/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const props = JSON.parse(readFileSync(new URL('../data/props.json', import.meta.url), 'utf8')).props;
const want = process.argv[2] ? process.argv[2].split(',') : [...new Set(Object.values(props).map(p => p.chibi).filter(Boolean))];
const browser = await chromium.launch({ args: ['--use-gl=angle'] });
const page = await browser.newPage({ viewport: { width: 600, height: 600 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto('http://localhost:8401/armory/?v=2.6');
await page.waitForFunction(() => window.armory?.state?.rows?.length > 50, null, { timeout: 120000 });
for (const id of want) {
  const url = await page.evaluate(async id => {
    const THREE = await import('three');
    const { createChibi26Character } = await import('/avatar-3d/js/chibi26.js');
    const pk = await import('/avatar-3d/js/preview-kit.js');
    const M = await import('/armory/js/model.js');
    const rows = window.armory.state.rows.filter(r => r.id === id);
    const row = rows.find(x => /^(held|offhand|decor)/.test(x.key)) || rows[0]; if (!row) return null;
    const body = M.baselineFor(row);
    const base = await createChibi26Character(body, { anims: ['idle'] }); const keys = pk.vertexKeys(base); base.dispose();
    const ch = await createChibi26Character(M.dress(body, row, {}), { anims: ['idle'] });
    const ex = pk.extractAdded(ch, keys); if (!ex.triangles) { ch.dispose(); return null; }
    const g = pk.poseForPicture(pk.staticModel(ex), ex, { diagonal: false });
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3a3d46);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.2)); const d = new THREE.DirectionalLight(0xffffff, 2.4); d.position.set(1, 2, 3); scene.add(d);
    scene.add(g); g.updateMatrixWorld(true);
    const cam = new THREE.PerspectiveCamera(26, 1, 0.01, 50); pk.frameBox(cam, new THREE.Box3().setFromObject(g), { yaw: 0.25, pitch: 0.1, pad: 1.02 });
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(400, 400); r.outputColorSpace = THREE.SRGBColorSpace;
    r.render(scene, cam); const u = r.domElement.toDataURL('image/png'); r.dispose(); ch.dispose(); ex.dispose();
    return u;
  }, id);
  if (!url) { console.log('MISS', id); continue; }
  writeFileSync(OUT + id + '.png', Buffer.from(url.split(',')[1], 'base64'));
  console.log('thumb', id);
}
console.log(errs.length ? 'ERRORS ' + errs.slice(0, 5).join(' | ') : 'no page errors');
await browser.close();
