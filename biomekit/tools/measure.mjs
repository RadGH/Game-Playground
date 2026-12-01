// Biome Kit — measure the drawn models so colliders are what you see (lessons rule 22). Writes:
//   data/props.json  `looks` of every prop kind: [{ h, cols: [[x, z, r]] }] — height (High detail) and body-height colliders of each
//                    look holding what all three detail levels draw, divided by the kind's ref size (js/props/index.js measureModel)
//   data/trunks.json every Tree Kit species' drawn trunk radius 1 m up, as a share of its height (treekit measureTree)
// Run after changing a builder or a ref size:  node biomekit/tools/measure.mjs
// tests/props.test.mjs re-measures every look at all three detail levels and fails if the saved numbers drift.
import fs from 'node:fs';
import { register } from 'node:module';
register('../../avatar-3d/tests/three-loader.mjs', import.meta.url);
const { propGeometry, measureModel } = await import('../js/props/index.js');
const { LOOKS } = await import('../js/data.js');
const { measureTree } = await import('../../treekit/js/measure.js');
const { SPECIES } = await import('../../treekit/js/species.js');

const propsFile = new URL('../data/props.json', import.meta.url);
const data = JSON.parse(fs.readFileSync(propsFile, 'utf8'));
for (const [kind, P] of Object.entries(data.kinds)) {
  P.looks = [];
  for (let look = 0; look < LOOKS; look++) {
    const gs = [0, 1, 2].map(lod => propGeometry(kind, { look, lod, fresh: true }).geometry);
    P.looks.push(measureModel(gs, P.ref)); for (const g of gs) g.dispose();
  }
}
// one kind per line, so a re-measure is a small diff
const lines = Object.entries(data.kinds).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
const head = { ...data }; delete head.kinds;
let out = '{\n' + Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n') + '\n  "kinds": {\n' + lines.join(',\n') + '\n  }\n}\n';
fs.writeFileSync(propsFile, out);
console.log(`props.json: ${Object.keys(data.kinds).length} kinds × ${LOOKS} looks measured`);

const trunks = {};
for (const [id, sp] of Object.entries(SPECIES)) {
  if (!sp || typeof sp !== 'object' || !sp.size) continue;
  try { const h = sp.size.height || 10, m = measureTree(sp, h); trunks[id] = Math.round(m.trunk / h * 10000) / 10000; }
  catch (e) { console.warn('trunk', id, e.message); }
}
fs.writeFileSync(new URL('../data/trunks.json', import.meta.url), JSON.stringify(trunks, null, 0).replace(/,"/g, ',\n  "').replace('{', '{\n  ').replace(/}$/, '\n}\n'));
console.log(`trunks.json: ${Object.keys(trunks).length} species`);
