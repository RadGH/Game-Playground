// PATINA texture test page (2026-12-02). Everything here is a mock-up drawn in the browser: no Tabard or House Kit file
// is changed. window.__patina = { done, errors } for the screenshot script.
import * as THREE from 'three';
import { createTabard } from '../../tabard/js/tabard.js';

const state = window.__patina = { done: false, errors: [] };
addEventListener('error', e => state.errors.push(String(e.message)));

const P = await (await fetch('prompts.json')).json();
const spend = await (await fetch('../data/spend.json')).json();
const jobs = spend.jobs.filter(j => j.tag === 'patina-test');
const total = jobs.reduce((a, j) => a + j.price, 0);
document.getElementById('cost').textContent += ` Spent US$${total.toFixed(2)} of the US$1.50 cap (US$${jobs[0]?.price.toFixed(3)} each).`;

const img = src => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('missing ' + src)); i.src = src; });
const sw = {};
await Promise.all(P.swatches.map(async s => { sw[s.id] = await img(s.id + '.png'); }));

// ---- 1. swatches
const grid = document.getElementById('swatches');
for (const s of P.swatches) {
	const c = document.createElement('div'); c.className = 'card';
	c.innerHTML = `<div class="tile" style="background-image:url(${s.id}.png)"></div><div class="lbl">${s.label}</div><div class="sub">${s.group === 'cloth' ? 'cloth' : 'house wall'} · ${s.id}.png</div>`;
	grid.append(c);
}

// ---- 2. cloth on Tabard
// Pixels per cm of the painting in each body box (box width / rough circumference of that body part). By eye.
const PX_PER_CM = { torso_upper: 512 / 95, torso_lower: 512 / 90, arm_upper_l: 256 / 32, arm_upper_r: 256 / 32, arm_lower_l: 256 / 26, arm_lower_r: 256 / 26,
	leg_upper_l: 256 / 52, leg_upper_r: 256 / 52, leg_lower_l: 256 / 36, leg_lower_r: 256 / 36, robe: 512 / 130, bootcuff_l: 4, bootcuff_r: 4, glovecuff_l: 4, glovecuff_r: 4 };
const FABRIC_CM = 28;   // one swatch (1024 px) = 28 cm of cloth: plaid checks ≈ 3 cm, knit cables ≈ 4 cm
const R = await (await fetch('../../tabard/data/regions.json')).json();
const rects = Object.entries(PX_PER_CM).map(([k, ppc]) => ({ rect: (R.regions[k] || R.geosets[k]).rect, tile: Math.round(FABRIC_CM * ppc) }));

function fabricSheet(swatch) {     // the swatch laid into every cloth box at that box's scale
	const c = document.createElement('canvas'); c.width = c.height = 1024;
	const g = c.getContext('2d');
	for (const { rect: [x, y, w, h], tile } of rects) {
		const t = document.createElement('canvas'); t.width = t.height = tile;
		t.getContext('2d').drawImage(swatch, 0, 0, tile, tile);
		g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
		g.fillStyle = g.createPattern(t, 'repeat'); g.translate(x, y); g.fillRect(0, 0, w, h); g.restore();
	}
	return g.getImageData(0, 0, 1024, 1024).data;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// cloth = the outfit's main colour: hue within `width` degrees of `hue`, saturated, not black. Head box left out.
function maskOf(d, hue, width) {
	const m = new Float32Array(1024 * 1024);
	for (let i = 0, p = 0; p < m.length; p++, i += 4) {
		const x = p & 1023, y = p >> 10; if (x >= 512 && y < 448) continue;
		const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
		const mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn; if (mx < 0.06 || c < 0.02) continue;
		let h = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4; h = (h * 60 + 360) % 360;
		const dh = Math.min(Math.abs(h - hue), 360 - Math.abs(h - hue));
		m[p] = (1 - smooth(width, width + 14, dh)) * smooth(0.12, 0.25, c / mx);
	}
	return m;
}
// fabric × (painting brightness / the cloth's average brightness), blended in by the mask
function layCloth(canvas, swatch, hue, width) {
	const g = canvas.getContext('2d', { willReadFrequently: true });
	const im = g.getImageData(0, 0, 1024, 1024), d = im.data;
	const m = maskOf(d, hue, width), f = fabricSheet(swatch);
	const L = i => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
	let sum = 0, n = 0; for (let p = 0; p < m.length; p++) if (m[p] > 0.5) { sum += L(p * 4); n++; }
	const mean = sum / Math.max(1, n);
	for (let p = 0, i = 0; p < m.length; p++, i += 4) {
		if (!m[p]) continue;
		const s = Math.min(1.7, Math.max(0.15, 1 + (L(i) / mean - 1) * 0.9));
		for (let k = 0; k < 3; k++) d[i + k] = d[i + k] * (1 - m[p]) + Math.min(255, f[i + k] * s) * m[p];
	}
	g.putImageData(im, 0, 0);
}

const BODIES = [
	{ body: 'female', name: 'Woman · wanderer outfit (blue)', items: ['tunic_wanderer', 'wraps_wanderer', 'leggings_wanderer', 'shoes_wanderer'], hue: 228, width: 32, fabrics: ['denim', 'plaid-flannel', 'calico'] },
	{ body: 'male', name: 'Man · mossgrove robe (green)', items: ['robe_mossgrove', 'wraps_mossgrove', 'leggings_mossgrove', 'sandals_mossgrove'], hue: 75, width: 22, fabrics: ['tweed', 'green-wool', 'cable-knit'] },
];
const W = 360, H = 560;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H); renderer.setPixelRatio(1); renderer.outputColorSpace = THREE.SRGBColorSpace;
function shoot(actor, label, before) {
	const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3a342d);
	scene.add(new THREE.HemisphereLight(0xfff4e0, 0x4a3f33, 1.6));
	const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(-1.5, 3, 3); scene.add(sun);
	actor.group.rotation.y = -0.35; scene.add(actor.group); actor.update(0.016);
	const box = new THREE.Box3().setFromObject(actor.group); const ctr = box.getCenter(new THREE.Vector3()); const hgt = box.max.y - box.min.y;
	const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 50);
	cam.position.set(ctr.x, ctr.y + hgt * 0.04, ctr.z + hgt * 2.05); cam.lookAt(ctr.x, ctr.y, ctr.z);
	renderer.render(scene, cam);
	const fig = document.createElement('div'); fig.className = 'fig' + (before ? ' before' : '');
	const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(renderer.domElement, 0, 0);
	fig.append(c); fig.insertAdjacentHTML('beforeend', `<div class="lbl">${label}</div>`);
	scene.remove(actor.group);
	return fig;
}
function sheetFig(canvas, label) {
	const fig = document.createElement('div'); fig.className = 'fig';
	const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(canvas, 0, 0, 512, 512);
	fig.append(c); fig.insertAdjacentHTML('beforeend', `<div class="lbl">${label}</div>`); return fig;
}
const label = id => P.swatches.find(s => s.id === id).label;
for (const B of BODIES) {
	const h = document.createElement('h3'); h.textContent = B.name; document.getElementById('bodies').append(h);
	const row = document.createElement('div'); row.className = 'row'; document.getElementById('bodies').append(row);
	for (const fab of [null, ...B.fabrics]) {
		const a = await createTabard({ body: B.body, items: B.items, clip: 'idle', keepCanvas: true });
		await new Promise(r => setTimeout(r, 150));
		const before = fab === null;
		if (fab) {
			layCloth(a.canvas, sw[fab], B.hue, B.width);
			a.root.traverse(o => { if (o.isSkinnedMesh && o.material?.map?.image === a.canvas) o.material.map.needsUpdate = true; });
		}
		row.append(shoot(a, before ? 'Before (current painting)' : label(fab), before));
		if (fab === null || fab === B.fabrics[0]) document.getElementById('atlases').append(sheetFig(a.canvas, (before ? 'Before' : label(fab)) + ' · ' + B.body));
	}
}

// ---- 3. house walls at the same world scale
const A = await (await fetch('../../../housekit/data/atlas.json')).json();
const atlas = await img('../../../housekit/textures/' + A.file);
const PATCH_M = 4, PX = 512;
function wallCard(source, metres, title, sub) {
	const c = document.createElement('canvas'); c.width = c.height = PX;
	const g = c.getContext('2d'); const t = Math.round(PX * metres / PATCH_M);
	const tc = document.createElement('canvas'); tc.width = tc.height = t;
	source(tc.getContext('2d'), t);
	g.fillStyle = g.createPattern(tc, 'repeat'); g.fillRect(0, 0, PX, PX);
	const card = document.createElement('div'); card.className = 'card';
	c.style.width = '100%'; c.style.borderRadius = '4px'; card.append(c);
	card.insertAdjacentHTML('beforeend', `<div class="lbl">${title}</div><div class="sub">${sub}</div>`); return card;
}
const kit = id => { const T = A.tiles[id]; const [u, v, w, h] = T.rect; return { metres: T.metres, draw: (g, t) => g.drawImage(atlas, u * A.width, v * A.height, w * A.width, h * A.height, 0, 0, t, t) }; };
const walls = document.getElementById('walls');
for (const [kid, fid, fm] of [['plaster', 'plaster', 2.4], ['planks', 'wood-planks', 2]]) {
	const k = kit(kid);
	walls.append(wallCard(k.draw, k.metres, `House Kit today: ${kid}`, `Codex painting · ${k.metres} m repeat`));
	walls.append(wallCard((g, t) => g.drawImage(sw[fid], 0, 0, t, t), fm, `PATINA: ${label(fid)}`, `fal.ai · ${fm} m repeat (assumed)`));
}
// ---- Round 2: bold cloth patterns, each on both outfits (same mask + light method as section 2)
const P2 = await (await fetch('prompts-2.json')).json();
const jobs2 = spend.jobs.filter(j => j.tag === 'patina-bold-2');
const cap2 = spend.rounds.find(r => r.tag === 'patina-bold-2')?.cap ?? 1;
document.getElementById('cost2').insertAdjacentHTML('beforeend', ` <b>Spent US$${jobs2.reduce((a, j) => a + j.price, 0).toFixed(2)} of the US$${cap2.toFixed(2)} cap</b> (${jobs2.length} jobs, US$${jobs2[0]?.price.toFixed(3)} each).`);
const sw2 = {};
await Promise.all(P2.swatches.map(async s => { sw2[s.id] = await img(s.id + '.png'); }));
async function dressed(B, swatch) {
	const a = await createTabard({ body: B.body, items: B.items, clip: 'idle', keepCanvas: true });
	await new Promise(r => setTimeout(r, 150));
	if (swatch) {
		layCloth(a.canvas, swatch, B.hue, B.width);
		a.root.traverse(o => { if (o.isSkinnedMesh && o.material?.map?.image === a.canvas) o.material.map.needsUpdate = true; });
	}
	return shoot(a, '', !swatch).querySelector('canvas');
}
function r2card(title, sub, tileSrc, canvases, verdict) {
	const c = document.createElement('div'); c.className = 'r2';
	const trio = document.createElement('div'); trio.className = 'trio';
	const t = document.createElement('div'); t.className = 'tile';
	if (tileSrc) t.style.backgroundImage = `url(${tileSrc})`; else t.style.visibility = 'hidden';
	trio.append(t, ...canvases); c.append(trio);
	c.insertAdjacentHTML('beforeend', `<div class="lbl">${title}</div><div class="sub">${sub}</div>`);
	if (verdict) c.insertAdjacentHTML('beforeend', `<div class="verdict ${verdict.call}"><b>${verdict.call}</b>${verdict.why}</div>`);
	return c;
}
document.getElementById('r2before').append(r2card('Before (current paintings)', 'woman · wanderer (blue) | man · mossgrove (green)', null, [await dressed(BODIES[0]), await dressed(BODIES[1])]));
for (const s of P2.swatches) {
	const cs = [await dressed(BODIES[0], sw2[s.id]), await dressed(BODIES[1], sw2[s.id])];
	document.getElementById('r2').append(r2card(s.label, `${s.group} · ${s.id}.png · “${s.pattern}”`, s.id + '.png', cs, s.verdict));
}
state.done = true;
