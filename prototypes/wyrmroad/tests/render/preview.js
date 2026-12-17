// Preview + portraits: one dressed hero on the preview stage (cycling clips) and a portrait for every hero class, story
// speaker, boss and a few creatures, each drawn from the real 3D model by renderPortrait. window.previewReady = true
// when all portraits are in.
import { createPreview, renderPortrait, portraitSpec } from '../../js/render/view.js';
import { starterGear } from '../../js/sim/items.js';
import { mergeActs } from '../../js/sim/route.js';

const base = new URL('../../data/', import.meta.url);
const data = mergeActs(Object.fromEntries(await Promise.all([['classes', 'classes'], ['enemies', 'enemies'], ['chapters', 'chapters'], ['items', 'items'], ['story', 'story'], ['acts', 'acts'], ['storyActs', 'story-acts']].map(async ([k, f]) => [k, await (await fetch(new URL(f + '.json', base))).json()]))));   // Acts II/III too (js/sim/route.js)
const q = new URLSearchParams(location.search);
const cls = q.get('cls') || 'warden';
const p = await createPreview(document.getElementById('preview'), { data });
await p.setHero({ cls, gear: starterGear(data.items, cls), preset: null });
p.setAnim(q.get('anim') || 'idle');
document.getElementById('who').textContent = `${data.classes.classes[cls].name} — starter gear`;
window.preview = p;

const faces = document.getElementById('faces');
const list = [
  ...Object.keys(data.classes.classes).map(c => [data.classes.classes[c].name, { hero: { cls: c, gear: starterGear(data.items, c), preset: null } }]),
  ...Object.keys(data.story.speakers).filter(k => k !== 'wyrm').map(k => [data.story.speakers[k].name, portraitSpec(data, k)]),
  ...['thug', 'knifer', 'guard', 'wolf', 'hound', 'wyrmling', 'ash_imp', 'drake'].map(k => [data.enemies.foes[k].name, portraitSpec(data, k)]),
  ...['brood_mother', 'ossmara_wrath', 'aldric_eternal', 'lantern_wraith', 'undermaw', 'maw_hand'].map(k => [data.enemies.bosses[k].name, portraitSpec(data, k)]),
];
for (const [name, spec] of list) {
  if (!spec) continue;
  const fig = document.createElement('figure'); fig.className = 'face';
  const img = document.createElement('img'); img.alt = name;
  const cap = document.createElement('span'); cap.textContent = name;
  fig.append(img, cap); faces.append(fig);
  img.src = (await renderPortrait(spec, { size: 192, data })) || '';
}
window.previewReady = true;
