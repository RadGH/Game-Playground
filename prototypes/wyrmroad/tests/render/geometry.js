// Builds every chapter street of all three acts (js/render/themes.js) and hands back what was DRAWN: each building's wall and roof boxes
// (Batch.last, after the transform) and the surfaces things stand on. tests/render-geometry.mjs checks them (rule 22).
import { buildTheme } from '../../js/render/themes.js';

const chapters = await (await fetch(new URL('../../data/chapters.json', import.meta.url))).json();
const acts = await (await fetch(new URL('../../data/acts.json', import.meta.url))).json();
const out = [];
for (const [i, ch] of [...chapters.chapters, ...acts.chapters].entries()) {
  const th = await buildTheme(ch.theme, { length: ch.length, chIndex: i, quality: 'high', chapter: ch });
  out.push({ chapter: ch.id, theme: ch.theme, buildings: th.buildings, grounds: th.grounds, gap: th.gap, kitBoxes: th.kitBoxes || [], front: th.front || [] });
  th.dispose();
}
window.geometry = out;
document.getElementById('out').textContent = JSON.stringify(out.map(o => [o.chapter, o.buildings.length]));
