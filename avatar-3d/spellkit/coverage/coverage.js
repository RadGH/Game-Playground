// Spell Coverage (F4, 2026-12-28) — every Oathwild spell (Far Wilds uses the same catalogue) with the look the Spell Kit
// builds from its parts, played on a small practice ground. The list comes from ../data/parts-catalogue.json (written by
// tools/parts-catalogue.mjs from the game's rules): parts, palette, the talents that change the look, the Far Wilds
// buttons it sits on, and the pairs a player could mistake for each other (flagged "Close look").
import * as THREE from 'three';
import { createSpellKit } from '../js/spellkit.js';
import { KIT_VISUALS_URL } from '../js/visuals-data.js';
import { loadPartsLib, composeLook, PARTS_CATALOGUE_URL } from '../js/spellparts.js';
import { playParts } from '../js/parts-player.js';
import { paintedGround, rangeProps, trainingDummy } from '../js/range-dress.js';
import { stopPageZoom } from '../../../shared/no-zoom.js';

stopPageZoom();
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nice = id => String(id).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const W = { ready: false, errors: [], played: 0, last: null };
window.__coverage = W;
addEventListener('error', e => W.errors.push(String(e.message)));

// ---------------------------------------------------------------------------------------------- the stage
const heightAt = (x, z) => 0.1 * Math.sin(x * 0.6) * Math.cos(z * 0.45);
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x182030);
scene.fog = new THREE.Fog(0x182030, 20, 46);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight(0x8a98c8, 0x2c261c, 1.2));
const sun = new THREE.DirectionalLight(0xffdcb8, 1.4); sun.position.set(-6, 12, -5); scene.add(sun);
try { scene.add(paintedGround(heightAt)); } catch (e) { console.info('coverage: plain ground', e.message); const g = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3d5a30 })); scene.add(g); }
try { const props = rangeProps(heightAt); scene.add(props.group || props); } catch { /* dressing only */ }
// the caster: a plain robed figure with two hand anchors (this page is about the spells)
const caster = new THREE.Group(); caster.position.set(0, heightAt(0, 0), 0); scene.add(caster);
const robe = new THREE.MeshStandardMaterial({ color: 0x2a3a78, roughness: 0.8 }), skin = new THREE.MeshStandardMaterial({ color: 0xd8b090, roughness: 0.7 });
const part = (geo, mat, x, y, z, p = caster) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); p.add(m); return m; };
part(new THREE.CylinderGeometry(0.22, 0.42, 1.25, 14), robe, 0, 0.62, 0);
part(new THREE.CylinderGeometry(0.2, 0.22, 0.32, 12), robe, 0, 1.38, 0);
part(new THREE.SphereGeometry(0.19, 16, 12), skin, 0, 1.68, 0);
part(new THREE.ConeGeometry(0.27, 0.55, 14), robe, 0, 2.05, 0);
const hands = [-1, 1].map(s => { const h = new THREE.Group(); h.position.set(0.34 * s, 1.25, 0.3); caster.add(h); part(new THREE.SphereGeometry(0.07, 10, 8), skin, 0, 0, 0, h); return h; });
// three dummies down the lane (bolts aim at the first, chains hop through all three)
const dummies = [[0, 8], [2.4, 10.5], [-2.4, 11]].map(([x, z]) => {
  let d; try { d = trainingDummy(heightAt, x, z, 1); } catch { d = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1, 4, 10), new THREE.MeshStandardMaterial({ color: 0xc8a860 })); d.position.set(x, heightAt(x, z) + 0.8, z); }
  scene.add(d); const anchor = new THREE.Object3D(); anchor.position.set(x, heightAt(x, z), z); scene.add(anchor); return anchor;
});
camera.position.set(4.2, 6.4, -7.5); camera.lookAt(0, 0.8, 6);
function resize() { const r = stage.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------------------------------------- data
let kit, lib, cat, current = null, handle = null;
const filt = { q: '', delivery: null, element: null, fw: false, close: false, talent: false };
const closeOf = new Map();
async function load() {
  const [L, C] = await Promise.all([loadPartsLib(), fetch(PARTS_CATALOGUE_URL).then(r => r.json())]);
  lib = L; cat = C;
  for (const p of cat.alike) { (closeOf.get(p.a) || closeOf.set(p.a, []).get(p.a)).push(p.b); (closeOf.get(p.b) || closeOf.set(p.b, []).get(p.b)).push(p.a); }
  kit = await createSpellKit({ THREE, scene, camera, renderer, visuals: KIT_VISUALS_URL, heightAt, quality: matchMedia('(max-width: 700px)').matches ? 'low' : 'high' });
  kit.warm?.();
  $('loading').hidden = true;
  summary(); filters(); list();
  W.ready = true;
}
/** the spell's look, made from its parts on first use (kept in the kit) */
function lookOf(id) {
  const s = cat.spells[id];
  const p = { ...s.parts, id };
  const { id: vid, def } = composeLook(p, { visuals: kit.visuals, lib });
  if (!kit.visuals[vid]) kit.visuals[vid] = def;
  const pal = Object.fromEntries(Object.entries(s.palette).map(([k, v]) => [k, parseInt(v.slice(1), 16)]));
  const scale = lib.deliveries[p.delivery].scaled ? (lib.sizes[p.sizeIndex]?.scale ?? 1) : 1;
  return { visual: vid, school: def.school, palette: pal, scale, parts: p };
}

// ---------------------------------------------------------------------------------------------- the panels
function summary() {
  const c = cat.counts, fw = Object.values(cat.spells).filter(s => s.farwilds.length).length;
  $('sum').innerHTML = [[c.spells, 'spells'], [c.looks, 'looks built from parts'], [fw, 'on Far Wilds buttons'], [c.talentChanges, 'talents that change a look'], [c.alike, 'close looks', c.alike > 0]]
    .map(([n, t, warn]) => `<div class="cv-stat${warn ? ' is-warn' : ''}"><b>${n}</b><span>${t}</span></div>`).join('');
}
function chips(el, key, values, label) {
  const count = v => Object.values(cat.spells).filter(s => s.parts[key] === v).length;
  el.innerHTML = values.map(v => `<button type="button" class="cv-chip" data-${key}="${v}" aria-pressed="${filt[key] === v}">${esc(label(v))}<b>${count(v)}</b></button>`).join('');
}
function filters() {
  const del = Object.keys(lib.deliveries), els = [...new Set(Object.values(cat.spells).map(s => s.parts.element))];
  chips($('f-delivery'), 'delivery', del, v => lib.deliveries[v].label);
  chips($('f-element'), 'element', els, v => lib.elements[v]?.label || nice(v));
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.delivery) { filt.delivery = filt.delivery === b.dataset.delivery ? null : b.dataset.delivery; filters(); list(); }
  else if (b.dataset.element) { filt.element = filt.element === b.dataset.element ? null : b.dataset.element; filters(); list(); }
  else if (b.dataset.only) { filt[b.dataset.only] = !filt[b.dataset.only]; b.setAttribute('aria-pressed', String(filt[b.dataset.only])); list(); }
  else if (b.dataset.spell) play(b.dataset.spell);
  else if (b.id === 'again' && current) play(current);
});
$('q').addEventListener('input', e => { filt.q = e.target.value.trim().toLowerCase(); list(); });
addEventListener('keydown', e => { if (e.code === 'Space' && current && document.activeElement?.tagName !== 'INPUT') { e.preventDefault(); play(current); } });

const SLOT = { finisher: 'third hit', tap: 'Skill tap', hold: 'Skill hold', ult: 'Ultimate' };
function row(id, s) {
  const p = s.parts, sw = `background: radial-gradient(circle at 35% 35%, ${s.palette.hot}, ${s.palette.mid} 45%, ${s.palette.deep});`;
  const parts = [`<i class="cv-p-delivery">${esc(lib.deliveries[p.delivery].label)}</i>`, `<i>${esc(lib.elements[p.element]?.label || p.element)}</i>`, `<i>${esc(p.size)} · ${p.R} m</i>`, `<i>${esc(lib.impacts[p.impact]?.label || p.impact)}</i>`,
    p.count > 1 ? `<i>× ${p.count}</i>` : '', ...p.statuses.map(x => `<i>+ ${esc(lib.elements[x]?.label || x)}</i>`), p.theme ? `<i>${esc(lib.themes?.[p.theme]?.label || p.theme)}</i>` : '', p.ultimate ? '<i>Ultimate</i>' : '', `<i>${esc(lib.flourishes[p.variant]?.label || '')}</i>`].join('');
  const notes = [];
  if (s.farwilds.length) notes.push(`<span class="cv-fw">Far Wilds: ${s.farwilds.slice(0, 3).map(f => `${esc(nice(f.cls))} ${SLOT[f.slot]}`).join(', ')}${s.farwilds.length > 3 ? ` +${s.farwilds.length - 3}` : ''}</span>`);
  const tal = s.talents.filter(t => t.changed.length);
  if (tal.length) notes.push(`<span class="cv-tal">Talents: ${tal.map(t => `${esc(t.name)} (${t.changed.map(k => `${k} ${Array.isArray(t.parts[k]) ? t.parts[k].join('+') || 'none' : t.parts[k]}`).join(', ')})`).join('; ')}</span>`);
  const cl = closeOf.get(id);
  if (cl) notes.push(`<span class="cv-close">Close look: ${cl.map(c => esc(cat.spells[c]?.name || c)).join(', ')} (told apart by flourish and colour)</span>`);
  const by = s.classes.slice(0, 2).map(c => `${nice(c.cls)} ${c.level}`).join(', ');
  return `<button type="button" class="cv-spell${current === id ? ' is-on' : ''}" data-spell="${id}"><span class="cv-swatch" style="${sw}"></span>
    <h3>${esc(s.name)} <small>${esc(by)}</small></h3><div class="cv-parts">${parts}</div>${notes.length ? `<div class="cv-note">${notes.join(' · ')}</div>` : ''}</button>`;
}
function list() {
  const ids = Object.keys(cat.spells).filter(id => {
    const s = cat.spells[id], p = s.parts;
    if (filt.delivery && p.delivery !== filt.delivery) return false;
    if (filt.element && p.element !== filt.element) return false;
    if (filt.fw && !s.farwilds.length) return false;
    if (filt.close && !closeOf.has(id)) return false;
    if (filt.talent && !s.talents.some(t => t.changed.length)) return false;
    if (filt.q) { const hay = `${s.name} ${s.classes.map(c => c.cls).join(' ')} ${p.delivery} ${p.element} ${p.impact} ${p.size} ${p.theme || ''}`.toLowerCase().replace(/_/g, ' '); if (!hay.includes(filt.q)) return false; }
    return true;
  }).sort((a, b) => cat.spells[a].name.localeCompare(cat.spells[b].name));
  $('list').innerHTML = ids.length ? ids.map(id => row(id, cat.spells[id])).join('') : '<p class="cv-empty">No spell matches. Clear a filter.</p>';
  W.shown = ids.length;
}

// ---------------------------------------------------------------------------------------------- playing one
async function play(id) {
  if (!kit) return;
  current = id;
  for (const b of document.querySelectorAll('.cv-spell')) b.classList.toggle('is-on', b.dataset.spell === id);
  handle?.stop?.(); kit.clear?.();
  const s = cat.spells[id], look = lookOf(id);
  $('now').hidden = false; $('now-name').textContent = s.name;
  $('now-parts').textContent = `${lib.deliveries[s.parts.delivery].label} · ${lib.elements[s.parts.element]?.label} · ${s.parts.size} (${s.parts.R} m) · ${lib.impacts[s.parts.impact]?.label}${s.parts.count > 1 ? ` · × ${s.parts.count}` : ''}`;
  W.played++; W.last = { id, visual: look.visual };
  try { handle = await playParts(kit, look, { THREE, caster, hands, target: dummies[0], targets: dummies.slice(1), at: [0, heightAt(0, 8), 8], dir: { x: 0, z: 1 }, seconds: 3.5 }); }
  catch (e) { W.errors.push(`${id}: ${e.message}`); console.error('coverage', id, e); }
}
W.play = id => play(id);
W.state = () => ({ ready: W.ready, shown: W.shown, played: W.played, last: W.last, particles: kit?.stats?.().particles ?? 0, errors: W.errors.slice(0, 5) });

// ---------------------------------------------------------------------------------------------- the loop
let last = performance.now();
renderer.setAnimationLoop(() => {
  const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
  kit?.update(dt);
  renderer.render(scene, camera);
});
load().catch(e => { $('loading').textContent = `The spells could not load: ${e.message}`; W.errors.push(e.message); });
