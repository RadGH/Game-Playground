#!/usr/bin/env node
// Graphics memory per baked troop kind (PLAN "Performance budget": a phone cap on kinds on screen). Loads the game at a
// quality and adds up, per kind, what Fellhost's bake keeps on the graphics card: the vertex-animation textures
// (position + normal, half floats), the packed atlas (RGBA + mips) and the far-card atlases (colour + normal, + mips).
//   node prototypes/crownmarch/tools/kind-memory.mjs [--q low|medium|high]
import { chromium } from 'playwright';
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const Q = flag('--q', 'low');
const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.goto(`http://localhost:8401/prototypes/crownmarch/?q=${Q}`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 240000 });
  const kinds = await page.evaluate(() => [...window.crownmarch.units.army.kinds.values()].map(v => {
    const [aw, ah] = (v.vat.stats.atlas || '0×0').split('×').map(Number);
    return { kind: v.troop.name, tris: v.vat.stats.tris, verts: v.vat.stats.verts, frames: v.vat.stats.frames, vatMB: v.vat.stats.texBytes / 1048576, atlasMB: aw * ah * 4 * 1.33 / 1048576, cardsMB: 2 * v.imp.width * v.imp.height * 4 * 1.33 / 1048576, cards: `${v.imp.width}×${v.imp.height}` };
  }));
  for (const k of kinds) k.totalMB = +(k.vatMB + k.atlasMB + k.cardsMB).toFixed(1);
  for (const k of kinds) for (const f of ['vatMB', 'atlasMB', 'cardsMB']) k[f] = +k[f].toFixed(1);
  console.log(JSON.stringify({ quality: Q, kinds }, null, 1));
} finally { await browser.close(); }
