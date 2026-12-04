// Tabard P1c: face expression close-ups — one sheet per body / beard group, one row per expression (+ talking frames),
// front / three-quarter / side. Runs tests/qa-face-shots.mjs (dev server 8401; takes the browser lock).
//   node avatar-3d/tabard/tests/qa-expression-shots.mjs [outDir]      → <outDir>/{man_<beard>,woman_<skin>}.png
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'avatar-3d/tabard/shots/expressions';
mkdirSync(out, { recursive: true });
const SKINS = { fair: '#f6d7bd', warm: '#e7b48f', olive: '#c98e66', brown: '#8d5a3c', deep: '#5e3b28' };
const EXPR = [['neutral', 0, 'Calm'], ['smile', 0, 'Smile'], ['angry', 0, 'Angry'], ['surprised', 0, 'Surprised'], ['sad', 0, 'Sad'], ['closed', 0, 'Eyes closed'],
  ['neutral', 0.5, 'Talking (half open)'], ['neutral', 1, 'Talking (open)'], ['smile', 1, 'Laughing']];
const man = (beard, skin, brows = 'straight') => ({ skin: { color: SKINS[skin] }, hair: { id: 'short', color: '#3b2618' }, facialHair: { id: beard }, brows: { id: brows }, eyes: { id: 'round', color: '#5a3a22' } });
const woman = (skin, brows = 'soft') => ({ skin: { color: SKINS[skin] }, hair: { id: 'ponytail', color: '#5a3a22' }, facialHair: { id: 'none' }, brows: { id: brows }, eyes: { id: 'almond', color: '#5a3a22' } });
const sheets = [
  ...['none', 'stubble', 'short_beard', 'full', 'goatee', 'mustache', 'mutton_chops'].map((b, i) => [`man_${b}`, 'male', man(b, ['warm', 'fair', 'warm', 'olive', 'brown', 'fair', 'deep'][i]), `Man · ${b.replace('_', ' ')}`]),
  ['woman_fair', 'female', woman('fair'), 'Woman · fair'], ['woman_deep', 'female', woman('deep', 'arched'), 'Woman · deep'],
];
const only = process.env.SHEETS ? process.env.SHEETS.split(',') : null;
for (const [name, body, look, who] of sheets) {
  if (only && !only.includes(name)) continue;
  const rows = EXPR.map(([expression, mouthOpen, label]) => ({ body, label: `${who} · ${label}`, look, expression, mouthOpen }));
  execFileSync('node', ['avatar-3d/tabard/tests/qa-face-shots.mjs', `${out}/${name}.png`, JSON.stringify({ rows, size: 260 })], { stdio: 'inherit' });
}
// portraits: the dialog frame of two sets on both bodies with each expression (as a game's dialog box shows them)
if (!only || only.includes('portraits')) {
  const { chromium } = await import('playwright');
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const tiles = [];
  for (const [body, set] of [['male', 'wayfarer'], ['female', 'grove'], ['male', 'ironjaw']]) {
    await p.goto(`http://localhost:8401/avatar-3d/tabard/index.html?tab=avatar&ap=dialog&abody=${body}&aset=${set}&ahelm=none`);
    await p.waitForFunction(() => window.__tabard?.ready && window.__tabard.portrait?.last && !window.__tabard.portrait.state.busy, null, { timeout: 120000 });
    tiles.push(...await p.evaluate(list => {
      const T = window.__tabard, t = T.actors[0];
      return list.map(([e, o, n]) => ({ n, src: T.portrait.rig.render(t, { preset: 'dialog', expression: e, mouthOpen: o, crop: 'head', zoom: 1.15 }).toDataURL() }));
    }, EXPR.filter(([e, o]) => !(e === 'neutral' && o === 0.5))));
  }
  await p.setContent(`<body style="margin:0;background:#1a1612;font:13px system-ui;color:#eee;display:grid;grid-template-columns:repeat(8,170px);gap:4px;padding:4px">${tiles.map(t => `<figure style="margin:0"><img src="${t.src}" style="width:170px;display:block"><figcaption>${t.n}</figcaption></figure>`).join('')}</body>`);
  await p.screenshot({ path: `${out}/portraits.png`, fullPage: true });
  console.log(`${out}/portraits.png`);
  await b.close();
}
