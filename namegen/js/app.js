// Name Forge page. The engine is namegen.js; this page turns its knobs. T5 (tools overhaul, 2026-12-15): the tools'
// shared look (shared/tool-look.css), one column with one scroller on a phone, name cards (the name big, its meaning
// and how to say it under it, Keep / Copy / Library buttons — no browser tooltips), and Map labels: a small land named
// in the race's language (js/mapnames.js).
import { el, select, button, panel, toast, downloadJSON, copyText, textInput, knob } from '../../shared/ui.js';
import { makeStore } from '../../shared/store.js';
import { NameGen } from './namegen.js';
import { planMap } from './mapnames.js';
import { Library } from '../../library/js/library.js';
import { loadDeps, makeCharacter } from '../../library/js/make.js';
import { currentHeader } from '../../shared/tool-header.js';
const LIB = await Library.open('../library/'); let DEPS = null;

const store = makeStore('namegen', 1);
const gen = await NameGen.load('data/');
const status = document.getElementById('status');
const CATS = { 'person.full': 'Person (full name)', 'person.given': 'Given name', 'person.family': 'Family name', 'person.epithet': 'Epithet or title', faction: 'Faction', region: 'Region or realm', settlement: 'Settlement', landmark: 'Landmark', object: 'Artifact or object', motto: 'Motto' };
const FORM_WORDS = { short: 'Short', poss: 'Possessive', members: 'Members', member: 'A member', adj: 'Adjective', people: 'People', pl: 'Plural' };
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const raceWord = r => cap(r);
const state = { race: store.get('race', 'elf'), category: store.get('category', 'person.full'), gender: store.get('gender', 'any'), count: 12, seed: '', favs: store.get('favs', []), mapSeed: store.get('mapSeed', 1) };
// a shared link (the tool header's Share) opens on its race, kind of name, gender and seed
const Q = new URLSearchParams(location.search);
if (gen.races.includes(Q.get('race'))) state.race = Q.get('race');
if (CATS[Q.get('kind')]) state.category = Q.get('kind');
if (['any', 'm', 'f', 'n'].includes(Q.get('gender'))) state.gender = Q.get('gender');
if (Q.get('seed')) state.seed = Q.get('seed').slice(0, 40);
if (+Q.get('map') > 0) state.mapSeed = Math.floor(+Q.get('map'));
currentHeader()?.setState(() => ({ race: state.race, kind: state.category, gender: state.gender === 'any' ? null : state.gender, seed: state.seed.trim() || null, map: state.mapSeed }));

// ---------- left: controls ----------
const left = document.getElementById('left');
const raceChips = el('div', { class: 'chips race-chips', role: 'radiogroup', 'aria-label': 'Race' });
function renderRaces() {
  raceChips.replaceChildren(...gen.races.map(r => el('button', { type: 'button', class: 'chip' + (state.race === r ? ' on' : ''), role: 'radio', 'aria-checked': String(state.race === r), text: raceWord(r),
    onclick: () => { state.race = r; store.set('race', r); renderRaces(); renderLang(); go(); drawMap(); } })));
}
const catSel = select('Kind of name', Object.entries(CATS).map(([value, label]) => ({ value, label })), state.category, v => { state.category = v; store.set('category', v); go(); });
const genderSel = select('Gender', [{ value: 'any', label: 'Any' }, { value: 'm', label: 'Masculine' }, { value: 'f', label: 'Feminine' }, { value: 'n', label: 'Neutral' }], state.gender, v => { state.gender = v; store.set('gender', v); go(); });
const countK = knob('How many', { min: 1, max: 60, step: 1, value: 12 }, v => state.count = v);
const seedIn = textInput('Seed', state.seed, v => state.seed = v, { placeholder: 'Blank = new names each time' });
const langInfo = el('div');
function renderLang() {
  const L = gen.lang(state.race); const ph = L.phonology;
  const row = (k, v) => el('tr', {}, el('th', { text: k }), el('td', { text: v }));
  langInfo.replaceChildren(el('p', { class: 'ng-lang' }, el('b', { text: L.name }), ` — ${L.style.join(', ')}. ${L.notes || ''}`),
    el('table', { class: 'lang-info' }, el('tbody', {},
      row('Starts', Object.keys(ph.onsets).filter(Boolean).join(' ')),
      row('Vowels', Object.keys(ph.nuclei).join(' ')),
      row('Ends', Object.keys(ph.codas).filter(Boolean).join(' ')),
      row('Endings', `masculine ${ph.endings.m.filter(Boolean).join(' ')} · feminine ${ph.endings.f.filter(Boolean).join(' ')}`),
      row('Words', Object.entries(L.lexicon).slice(0, 12).map(([k, v]) => `${k} = ${v}`).join(', ') + (Object.keys(L.lexicon).length > 12 ? ' …' : '')))),
    el('p', { class: 'small muted', text: `${L.curated.given.m.length + L.curated.given.f.length + L.curated.given.n.length} hand-made given names · ${L.curated.familyNative.length} family names · ${L.curated.epithets.length} epithets` }));
}
const genBtn = () => button('Generate', () => go(), 'primary');
const whatGrid = el('div', { class: 'ng-what' }, catSel, genderSel);
const langPanel = panel('Language', langInfo);
left.append(panel('Race', raceChips), panel('What', whatGrid, countK, seedIn, genBtn()), langPanel);
if (matchMedia('(max-width: 900px)').matches) langPanel.querySelector('h3').click();   // closed on a phone: the names come first
renderRaces(); renderLang();

// ---------- middle: results, map labels, overview ----------
const main = document.getElementById('main');
const results = el('div', { class: 'names', 'aria-live': 'polite' }); let last = [];
const isFav = r => state.favs.some(f => f.text === r.text);
function card(r) {
  const forms = Object.entries(r.forms || {}).filter(([k]) => k !== 'sg').map(([k, v]) => `${FORM_WORDS[k] || cap(k)}: ${v}`).join(' · ');
  const kept = isFav(r);
  const keep = el('button', { type: 'button', class: 'ng-keep' + (kept ? ' on' : ''), 'aria-pressed': String(kept), 'aria-label': kept ? `Forget ${r.text}` : `Keep ${r.text}`,
    onclick: ev => { ev.stopPropagation(); toggleFav(r); } }, el('span', { class: 'ng-star', 'aria-hidden': 'true' }), el('span', { text: kept ? 'Kept' : 'Keep' }));
  const copy = el('button', { type: 'button', class: 'ng-copy', text: 'Copy', onclick: ev => { ev.stopPropagation(); copyText(r.text); toast(`Copied ${r.text}`); } });
  const lib = r.forms?.short && state.category === 'person.full' ? el('button', { type: 'button', class: 'ng-lib', text: 'Add to library', onclick: async ev => {
    ev.stopPropagation(); DEPS = DEPS || await loadDeps('../');
    const ch = makeCharacter({ name: r.text, race: r.race || state.race, gender: r.gender === 'm' || r.gender === 'f' ? r.gender : undefined, seed: r.seed }, DEPS);
    ch.respell = r.respell; ch.short = r.forms.short; ch.nameGloss = r.gloss?.join(' + '); LIB.putCharacter(ch, { source: 'namegen' }); toast(`${r.text} added to the library as a full character`);
  } }) : null;
  return el('article', { class: 'name' + (kept ? ' kept' : ''), tabindex: '0', role: 'button', 'aria-label': `${r.text}: tap to keep and copy`,
    onclick: () => { toggleFav(r); copyText(r.text); },
    onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleFav(r); copyText(r.text); } } },
    el('div', { class: 't', text: r.text }),
    r.gloss?.length ? el('div', { class: 'g' }, el('span', { class: 'ng-k', text: 'Means' }), r.gloss.join(' + ')) : null,
    r.respell ? el('div', { class: 'g' }, el('span', { class: 'ng-k', text: 'Say it' }), r.respell) : null,
    forms ? el('div', { class: 'f', text: forms }) : null,
    el('div', { class: 'ng-acts' }, keep, copy, lib));
}
function go() {
  const seed = state.seed.trim() ? [...state.seed.trim()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) : undefined;
  last = gen.batch(state.category, state.count, { race: state.race, gender: state.gender, seed });
  results.replaceChildren(...last.map(r => card(r))); renderJson();
  status.textContent = `${last.length} × ${CATS[state.category]} · ${raceWord(state.race)}`;
}

// Map labels: the race's names on a small land
const mapCanvas = el('canvas', { class: 'ng-map', role: 'img', 'aria-label': 'A small map named in this language' });
const mapList = el('ul', { class: 'ng-maplist' });
let mapPlan = null;
function drawMap() {
  const W = 640, H = 420;
  mapPlan = planMap(gen, { race: state.race, seed: state.mapSeed, w: W, h: H });
  const css = Math.max(280, mapCanvas.clientWidth || main.clientWidth - 40), dpr = Math.min(2, devicePixelRatio || 1);
  const s = css / W;
  mapCanvas.width = Math.round(W * s * dpr); mapCanvas.height = Math.round(H * s * dpr); mapCanvas.style.height = `${Math.round(H * s)}px`;
  const g = mapCanvas.getContext('2d'); g.setTransform(s * dpr, 0, 0, s * dpr, 0, 0);
  // the land: parchment over a muted sea, hills shaded, the coast inked
  const cell = 4, img = g.createImageData(Math.ceil(W / cell), Math.ceil(H / cell)), L = mapPlan.land;
  for (let j = 0; j < img.height; j++) for (let i = 0; i < img.width; i++) {
    const h = L(i * cell + 2, j * cell + 2), k = (j * img.width + i) * 4;
    let c;
    if (h < 0.5) { const d = Math.min(1, (0.5 - h) / 0.3); c = [118 - d * 38, 146 - d * 40, 150 - d * 30]; }
    else { const t = Math.min(1, (h - 0.5) / 0.4); c = [224 - t * 40, 207 - t * 44, 162 - t * 42]; }
    img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
  }
  const tmp = document.createElement('canvas'); tmp.width = img.width; tmp.height = img.height; tmp.getContext('2d').putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.drawImage(tmp, 0, 0, W, H);
  g.fillStyle = 'rgba(64, 44, 20, .85)';
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const a = L(x, y) >= 0.5, b = L(x + 2, y) >= 0.5, c = L(x, y + 2) >= 0.5; if (a !== b || a !== c) g.fillRect(x, y, 1.6, 1.6); }
  // the high ground drawn as little inked peaks (an old map's hills), the highest darker
  g.lineWidth = 1.2;
  for (let y = 16; y < H - 10; y += 20) for (let x0 = 14 + ((y / 20) % 2) * 13; x0 < W - 10; x0 += 26) {
    const j = Math.sin(x0 * 12.9898 + y * 78.233) * 43758.5453 % 1, x = x0 + j * 8;   // a little scatter, so the hills don't march in rows
    const h = L(x, y); if (h < 0.77 || Math.abs(j) < 0.18) continue;
    const s2 = h > 0.86 ? 7 : 5; g.strokeStyle = h > 0.86 ? 'rgba(60, 40, 20, .75)' : 'rgba(80, 58, 30, .55)'; g.fillStyle = 'rgba(255, 248, 225, .35)';
    g.beginPath(); g.moveTo(x - s2, y + s2 * 0.6); g.lineTo(x, y - s2 * 0.8); g.lineTo(x + s2, y + s2 * 0.6); g.stroke();
    g.beginPath(); g.moveTo(x, y - s2 * 0.8); g.lineTo(x + s2, y + s2 * 0.6); g.lineTo(x + s2 * 0.2, y + s2 * 0.6); g.closePath(); g.fill();
  }
  // sea ripples beside the coast, a frame, a compass
  g.strokeStyle = 'rgba(40, 60, 66, .35)'; g.lineWidth = 1;
  for (let y = 6; y < H; y += 9) for (let x = 6; x < W; x += 14) { const h = L(x, y); if (h > 0.4 && h < 0.47) { g.beginPath(); g.moveTo(x - 4, y); g.quadraticCurveTo(x, y - 2.5, x + 4, y); g.stroke(); } }
  g.strokeStyle = '#4a3318'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, W - 3, H - 3); g.lineWidth = 1; g.strokeRect(6.5, 6.5, W - 13, H - 13);
  const cx = W - 38, cy = H - 40; g.fillStyle = '#4a3318'; g.beginPath(); g.moveTo(cx, cy - 20); g.lineTo(cx + 5, cy); g.lineTo(cx, cy + 20); g.lineTo(cx - 5, cy); g.closePath(); g.fill();
  g.font = 'bold 11px Georgia, serif'; g.textAlign = 'center'; g.fillText('N', cx, cy - 24);
  const label = (text, x, y, font, color = '#2b1d0c') => { g.font = font; g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = 'rgba(240, 228, 196, .85)'; g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y); };
  // places: a walled square for the city, a dot ringed for towns, a dot for villages
  for (const p of mapPlan.places) {
    g.fillStyle = '#5a2a14'; g.strokeStyle = '#2b1d0c'; g.lineWidth = 1.5;
    if (p.kind === 'city') { g.fillRect(p.x - 6, p.y - 6, 12, 12); g.strokeRect(p.x - 8.5, p.y - 8.5, 17, 17); }
    else if (p.kind === 'town') { g.beginPath(); g.arc(p.x, p.y, 4.5, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(p.x, p.y, 7.5, 0, Math.PI * 2); g.stroke(); }
    else { g.beginPath(); g.arc(p.x, p.y, 3.5, 0, Math.PI * 2); g.fill(); }
    label(p.name, p.x, p.y - 12, p.kind === 'city' ? 'bold 15px Georgia, serif' : p.kind === 'town' ? 'bold 13px Georgia, serif' : '12px Georgia, serif');
  }
  for (const m of mapPlan.marks) {   // a peak drawn in ink
    g.fillStyle = '#6b5638'; g.strokeStyle = '#2b1d0c'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(m.x - 8, m.y + 5); g.lineTo(m.x, m.y - 8); g.lineTo(m.x + 8, m.y + 5); g.closePath(); g.fill(); g.stroke();
    label(m.name, m.x, m.y + 19, 'italic 12px Georgia, serif', '#3d2a12');
  }
  label(mapPlan.region.name.toUpperCase(), W / 2, 34, 'bold 18px Georgia, serif', '#3a220c');
  // the faction's banner with its motto, lower left
  g.font = 'bold 12px Georgia, serif'; const fw = Math.max(g.measureText(mapPlan.faction.name).width, (g.font = 'italic 11px Georgia, serif', g.measureText(`“${mapPlan.motto}”`).width)) + 22;
  const bx = 16, by = H - 58, bw = Math.min(fw, W * 0.6);
  g.fillStyle = 'rgba(240, 228, 196, .92)'; g.strokeStyle = '#4a3318'; g.lineWidth = 1.5; g.fillRect(bx, by, bw, 42); g.strokeRect(bx, by, bw, 42);
  g.textAlign = 'left'; g.fillStyle = '#5a2a14'; g.font = 'bold 12px Georgia, serif'; g.fillText(mapPlan.faction.name, bx + 11, by + 17, bw - 18);
  g.fillStyle = '#3d2a12'; g.font = 'italic 11px Georgia, serif'; g.fillText(`“${mapPlan.motto}”`, bx + 11, by + 33, bw - 18);
  // the same names as a list (with meanings) under the map
  const li = (kind, n) => el('li', {}, el('span', { class: 'ng-k', text: kind }), el('b', { text: n.name }), n.gloss ? el('span', { class: 'muted', text: ` — ${n.gloss}` }) : null);
  mapList.replaceChildren(li('Region', mapPlan.region), li('Faction', mapPlan.faction), ...mapPlan.places.map(p => li(cap(p.kind), p)), ...mapPlan.marks.map(m => li('Landmark', m)));
}
const mapSeedV = el('b', { class: 'ng-mapseed', text: `Land ${state.mapSeed}` });
const stepMap = d => { state.mapSeed = Math.max(1, state.mapSeed + d); store.set('mapSeed', state.mapSeed); mapSeedV.textContent = `Land ${state.mapSeed}`; drawMap(); };
const mapPanel = panel('Map labels', el('p', { class: 'small muted', text: 'Its region, towns, landmarks and a faction, all named in this language, on a small land.' }),
  el('div', { class: 'row' }, button('Previous land', () => stepMap(-1), 'small'), mapSeedV, button('Next land', () => stepMap(1), 'small')),
  mapCanvas, mapList);
mapPanel.classList.add('ng-mappanel');

const allTable = el('div', { class: 'ng-all' });
const allBtn = button('One of everything, every race', () => {
  const cats = [['person.full', 'Person'], ['faction', 'Faction'], ['settlement', 'Settlement'], ['landmark', 'Landmark'], ['object', 'Artifact'], ['motto', 'Motto']];
  allTable.replaceChildren(el('table', { class: 'grid-all' }, el('thead', {}, el('tr', {}, el('th', { text: 'Race' }), ...cats.map(([, w]) => el('th', { text: w })))), el('tbody', {}, ...gen.races.map(race => el('tr', {}, el('th', { text: raceWord(race) }), ...cats.map(([c]) => el('td', { text: gen.generate(c, { race }).text })))))));
});
main.append(el('section', { class: 'panel ng-results' },
  el('div', { class: 'ng-bar' }, el('h3', { text: 'Names' }), el('span', { class: 'small muted ng-tip', text: 'Tap a name to keep it and copy it' }),
    el('div', { class: 'ng-exports' }, button('Save as JSON', () => downloadJSON(last, `${state.race}-${state.category}.json`), 'small'), button('Save for Lingo', () => downloadJSON({ entries: last.map(r => gen.toLexiconEntry(r)) }, `${state.race}-${state.category}-lexicon.json`), 'small'))),
  results), mapPanel, panel('Overview', allBtn, allTable));

// ---------- right: favourites + JSON ----------
const right = document.getElementById('right');
const favList = el('div', { class: 'names fav' });
function toggleFav(r) {
  const i = state.favs.findIndex(f => f.text === r.text);
  if (i >= 0) state.favs.splice(i, 1); else state.favs.push(r);
  store.set('favs', state.favs); renderFavs();
  results.replaceChildren(...last.map(x => card(x)));
}
function renderFavs() { favList.replaceChildren(...state.favs.map(r => card(r))); if (!state.favs.length) favList.append(el('p', { class: 'muted small', text: 'Names you keep collect here.' })); }
const jsonArea = el('textarea', { id: 'json', 'aria-label': 'The first three results as JSON', readonly: '' });
function renderJson() { jsonArea.value = JSON.stringify(last.slice(0, 3), null, 2); }
const jsonPanel = panel('Result JSON (first 3)', el('p', { class: 'small muted', text: 'Each result carries its parts, meanings, other forms (plural, adjective, people, possessive, short), how to say it and tags. toLexiconEntry() turns it into a Lingo dictionary entry.' }), jsonArea);
jsonPanel.querySelector('h3').click();   // closed until asked for
right.append(panel('Kept names', el('div', { class: 'row' }, button('Save for Lingo', () => downloadJSON({ entries: state.favs.map(r => gen.toLexiconEntry(r)) }, 'favourites-lexicon.json'), 'small'), button('Clear', () => { state.favs = []; store.set('favs', []); renderFavs(); results.replaceChildren(...last.map(x => card(x))); }, 'small')), favList), jsonPanel);
renderFavs(); go(); drawMap();
let rw = 0; new ResizeObserver(() => { const w = mapCanvas.clientWidth; if (w && Math.abs(w - rw) > 8) { rw = w; drawMap(); } }).observe(mapCanvas);
window.nameForge = { gen, state, go, last: () => last, map: () => mapPlan };
