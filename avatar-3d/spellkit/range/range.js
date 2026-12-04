// Recipe Range — a small consumer of the Spell Kit's presentation recipes (../data/recipes.json) that is NOT a game:
// its own trivial rules (rules.json: mana, cooldowns, damage, a slow), its own lane of straw golems, and the recipes for
// everything you see and hear. It proves the recipe contract: an Icon Kit glyph on the button, the wind-up at the
// hands, a projectile from the hand or a marker on the ground, the impact at the true size, the linger, Sound Lab cues.
import * as THREE from 'three';
import { createSpellKit } from '../js/spellkit.js';
import { loadRecipes, recipeIconSpec, validateCatalogue, catalogueByElement } from '../js/recipes.js';
import { playRecipe, playCatalogue } from '../js/recipe-player.js';
import { loadKit as loadIconKit } from '../../../iconkit/js/iconkit.js';
import { stopPageZoom } from '../../../shared/no-zoom.js';

stopPageZoom();   // quick taps on the spell buttons must not zoom an iPhone page

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = window.__range = { ready: false, errors: [], casts: 0, impacts: 0 };
addEventListener('error', e => R.errors.push(String(e.message)));
addEventListener('unhandledrejection', e => R.errors.push(String(e.reason?.message || e.reason)));
const json = u => fetch(new URL(u, import.meta.url)).then(r => { if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); });
const whole = n => Math.round(n).toLocaleString();

// ---------------------------------------------------------------------------------------------- the ground
export function heightAt(x, z) { return 0.12 * Math.sin(x * 0.6) * Math.cos(z * 0.45) + 0.08 * Math.sin(x * 1.3 + z * 0.8); }
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x182030);
scene.fog = new THREE.Fog(0x182030, 22, 48);
const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
const CAM = new THREE.Vector3(0, 6.2, -7.2), LOOK = new THREE.Vector3(0, 0.6, 8.5);
scene.add(new THREE.HemisphereLight(0x8a98c8, 0x2c261c, 1.15));
const sun = new THREE.DirectionalLight(0xffdcb8, 1.35); sun.position.set(-6, 12, -5); scene.add(sun);
{
  const g = new THREE.PlaneGeometry(40, 50, 120, 150); g.rotateX(-Math.PI / 2); g.translate(0, 0, 10);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const grass = new THREE.Color(0x3d5a30), dry = new THREE.Color(0x5c6634), dirt = new THREE.Color(0x6e5a3c);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); p.setY(i, heightAt(x, z));
    c.copy(grass).lerp(dry, 0.5 + 0.5 * Math.sin(x * 1.9 + Math.sin(z * 1.3) * 2) * Math.cos(z * 1.7));
    c.lerp(dirt, Math.min(0.85, Math.exp(-(x * x) / 14) * 0.85));   // the lane
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  m.name = 'ground'; scene.add(m);
  const post = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.9 });
  for (const z of [2, 6, 10, 14, 18]) for (const x of [-5.2, 5.2]) {   // fence posts along the lane, for scale (1.2 m)
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.2, 7), post); f.position.set(x, heightAt(x, z) + 0.6, z); scene.add(f);
  }
}

// ---------------------------------------------------------------------------------------------- the caster
// A plain robed caster (this page is about the spells): two hand anchors for the wind-up, and a body move on every
// cast — lean back with the hands up while it winds up, a push forward on the release (game-standards §14.1).
const caster = new THREE.Group(); caster.position.set(0, heightAt(0, 0), 0); scene.add(caster);
const body = new THREE.Group(); caster.add(body);
const robe = new THREE.MeshStandardMaterial({ color: 0x2a3a78, roughness: 0.8 }), skin = new THREE.MeshStandardMaterial({ color: 0xd8b090, roughness: 0.7 });
const trim = new THREE.MeshStandardMaterial({ color: 0xd8b84a, roughness: 0.5, metalness: 0.3 });
const part = (geo, mat, x, y, z, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
part(new THREE.CylinderGeometry(0.22, 0.42, 1.25, 14), robe, 0, 0.62, 0);
part(new THREE.CylinderGeometry(0.2, 0.22, 0.32, 12), robe, 0, 1.38, 0);
part(new THREE.SphereGeometry(0.19, 16, 12), skin, 0, 1.68, 0);
part(new THREE.ConeGeometry(0.27, 0.55, 14), robe, 0, 2.05, 0);
part(new THREE.TorusGeometry(0.22, 0.03, 6, 18), trim, 0, 1.82, 0).rotation.x = Math.PI / 2;
const arms = [-1, 1].map(s => {
  const shoulder = new THREE.Group(); shoulder.position.set(0.24 * s, 1.42, 0); body.add(shoulder);
  const sleeve = part(new THREE.CylinderGeometry(0.07, 0.09, 0.55, 8), robe, 0, -0.27, 0, shoulder);
  const hand = new THREE.Group(); hand.position.set(0, -0.56, 0); shoulder.add(hand);
  part(new THREE.SphereGeometry(0.07, 10, 8), skin, 0, 0, 0, hand);
  return { shoulder, sleeve, hand, s };
});
const hands = [arms[0].hand, arms[1].hand];
const pose = { raise: 0, lean: 0, push: 0, raiseTo: 0, leanTo: 0 };
function bodyMove(step, info) {
  if (step === 'windup') { pose.raiseTo = 1; pose.leanTo = -0.14; }
  if (step === 'release') { pose.raiseTo = 0.35; pose.leanTo = 0; pose.push = 1; }
  if (step === 'impact' || step === 'linger' || step === 'storm') { pose.raiseTo = 0; }
}
function animateCaster(dt, t) {
  const k = 1 - Math.exp(-dt * 9);
  pose.raise += (pose.raiseTo - pose.raise) * k; pose.lean += (pose.leanTo - pose.lean) * k;
  pose.push = Math.max(0, pose.push - dt * 3.2);
  body.rotation.x = pose.lean + 0.22 * pose.push * Math.sin(pose.push * Math.PI);
  body.position.z = 0.12 * pose.push;
  for (const a of arms) {
    // arms swing forward and up with the wind-up; a small idle sway otherwise
    a.shoulder.rotation.x = -(0.25 + 1.45 * pose.raise + 0.5 * pose.push);
    a.shoulder.rotation.z = a.s * (0.18 + 0.25 * pose.raise) + Math.sin(t * 1.6 + a.s) * 0.03;
  }
  body.position.y = Math.sin(t * 2) * 0.01;
}

// ---------------------------------------------------------------------------------------------- straw golems
function golemMesh() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2c, roughness: 0.9 });
  const straw = new THREE.MeshStandardMaterial({ color: 0xc8a860, roughness: 1 });
  const sack = new THREE.MeshStandardMaterial({ color: 0xb09a78, roughness: 1 });
  const add = (geo, mat, y, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.scale.set(sx, sy, sz); g.add(m); return m; };
  add(new THREE.CylinderGeometry(0.06, 0.08, 1.0, 8), wood, 0.5);
  add(new THREE.CapsuleGeometry(0.3, 0.55, 4, 12), straw, 1.15, 1, 1, 0.8);
  add(new THREE.SphereGeometry(0.21, 14, 10), sack, 1.74);
  add(new THREE.BoxGeometry(1.2, 0.08, 0.08), wood, 1.38);
  return g;
}
let rules, recipes, iconKit, kit, sfx = null, speed = 1;
let catalogue = null, catEl = 'fire', catPick = null;   // K10: Oathwild's spells as look recipes
const golems = [], zones = [], floaters = [];
const labels = $('labels');
function spawn(g, first = false) {
  const T = rules.targets;
  g.hp = T.hp; g.down = false; g.puff = 0;
  g.z = T.startZ + (first ? g.i * 2.2 : Math.random() * 2);
  g.mesh.visible = true; g.mesh.rotation.set(0, Math.PI, 0);
}
function makeGolems() {
  const T = rules.targets;
  for (let i = 0; i < T.count; i++) {
    const mesh = golemMesh(); scene.add(mesh);
    const bar = document.createElement('div'); bar.className = 'rr-hp'; bar.innerHTML = '<i></i>'; labels.append(bar);
    const g = { i, mesh, bar, x: T.lanes[i % T.lanes.length], z: 0, hp: T.hp, down: false, respawnAt: 0, puff: 0 };
    spawn(g, true); golems.push(g);
  }
}
const slowAt = (x, z, now) => { let f = 1; for (const zn of zones) if (zn.until > now && (x - zn.at.x) ** 2 + (z - zn.at.z) ** 2 <= zn.r * zn.r) f = Math.min(f, 1 - zn.slow); return f; };
function hit(g, dmg, from) {
  if (g.down) return;
  g.hp = Math.max(0, g.hp - dmg);
  g.puff = 1;
  const away = Math.sign(g.z - from.z) || 1;
  g.z += rules.targets.pushBack * away;   // pushed back ~0.3 m (§14.6)
  floater(`${whole(dmg)}`, g, 'dmg');
  if (g.hp <= 0) { g.down = true; g.respawnAt = kit.time + rules.targets.respawnSeconds; score.down++; floater('Down!', g, 'down'); drawScore(); }
}
function updateGolems(dt, now) {
  const T = rules.targets;
  for (const g of golems) {
    if (g.down) {
      g.mesh.rotation.x = Math.min(Math.PI / 2, g.mesh.rotation.x + dt * 5);   // topples over
      if (now >= g.respawnAt) spawn(g);
    } else {
      const f = slowAt(g.x, g.z, now);
      if (g.z > T.stopZ) g.z = Math.max(T.stopZ, g.z - T.speed * f * dt);
      g.mesh.rotation.z = Math.sin(now * 5 * f + g.i) * 0.06;   // a waddle, slower in the frost
      g.mesh.rotation.x = 0;
    }
    g.puff = Math.max(0, g.puff - dt * 5);
    g.mesh.scale.setScalar(1 + 0.15 * g.puff);
    g.mesh.position.set(g.x, heightAt(g.x, g.z), g.z);
  }
}

// ---------------------------------------------------------------------------------------------- labels (HP + numbers)
const _p = new THREE.Vector3();
function project(v) {
  _p.copy(v).project(camera);
  return { x: (_p.x * 0.5 + 0.5) * stage.clientWidth, y: (-_p.y * 0.5 + 0.5) * stage.clientHeight, ok: _p.z < 1 };
}
function floater(text, g, cls) {
  const el = document.createElement('b'); el.className = `rr-float ${cls}`; el.textContent = text; labels.append(el);
  floaters.push({ el, g, t: 0 });
}
function drawLabels(dt) {
  for (const g of golems) {
    const s = project(_v.set(g.mesh.position.x, g.mesh.position.y + 2.15, g.mesh.position.z));
    g.bar.style.transform = `translate(${s.x}px, ${s.y}px)`;
    g.bar.hidden = g.down || !s.ok;
    g.bar.firstChild.style.width = `${(100 * g.hp) / rules.targets.hp}%`;
    g.bar.classList.toggle('slow', slowAt(g.x, g.z, kit.time) < 1);
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i]; f.t += dt;
    const s = project(_v.set(f.g.mesh.position.x, f.g.mesh.position.y + 2.4 + f.t * 0.9, f.g.mesh.position.z));
    f.el.style.transform = `translate(${s.x}px, ${s.y}px)`; f.el.style.opacity = String(Math.max(0, 1 - f.t / 1.1));
    if (f.t > 1.1) { f.el.remove(); floaters.splice(i, 1); }
  }
}
const _v = new THREE.Vector3();

// ---------------------------------------------------------------------------------------------- aiming
const aim = new THREE.Vector3(0, 0, 10);
let aimRing = null;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
stage.addEventListener('pointerdown', e => {
  const r = stage.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hitG = ray.intersectObject(scene.getObjectByName('ground'))[0];
  if (!hitG) return;
  aim.copy(hitG.point); aim.x = Math.max(-5, Math.min(5, aim.x)); aim.z = Math.max(2.5, Math.min(22, aim.z));
  showAim();
});
function showAim() {
  if (!kit) return;
  aimRing?.stop();
  aimRing = kit.indicator('circle', { at: aim, radius: 0.7, kind: 'neutral' });
}
const nearestTo = p => golems.filter(g => !g.down).sort((a, b) => a.mesh.position.distanceToSquared(p) - b.mesh.position.distanceToSquared(p))[0] || null;

// ---------------------------------------------------------------------------------------------- casting (the range's rules)
const caster$ = { mana: 0, cd: {}, busy: null };
const score = { down: 0, casts: 0 };
function canCast(sp) {
  if (caster$.busy) return 'busy';
  if ((caster$.cd[sp.recipe] || 0) > kit.time) return 'cooldown';
  if (caster$.mana < sp.mana) return 'mana';
  return '';
}
function cast(id) {
  const sp = rules.spells.find(s => s.recipe === id); const r = recipes[id];
  if (!sp || !r) return false;
  const why = canCast(sp);
  if (why) { nudge(id, why); return false; }
  caster$.mana -= sp.mana; caster$.cd[id] = kit.time + sp.cooldown;
  const tgt = r.delivery === 'projectile' ? nearestTo(aim) : null;
  if (r.delivery === 'projectile' && !tgt) { caster$.mana += sp.mana; caster$.cd[id] = 0; nudge(id, 'target'); return false; }
  const t0 = kit.time, log = [];
  score.casts++; R.casts++; drawScore();
  const run = playRecipe(kit, r, {
    caster, hands, target: tgt?.mesh || null, at: aim.clone(), sfx,
    pan: p => Math.max(-1, Math.min(1, p.x / 8)),
    onStep: (step, info) => { bodyMove(step, info); log.push({ step, at: kit.time - t0, info }); drawSteps(r, log); },
    onImpact: (p, _r, info = {}) => {
      R.impacts++;
      // a sky storm (2026-12-04): an even one hits everything under the cloud each tick and slows it; a marked one's
      // stone hits what stands in its own small blast
      if (r.delivery === 'storm') {
        const rad = info.radius || r.storm.radius;
        for (const g of golems) if (!g.down && (g.x - p.x) ** 2 + (g.z - p.z) ** 2 <= rad * rad) hit(g, sp.damage, p);
        if (info.tick && sp.slow) zones.push({ at: p.clone(), r: rad, slow: sp.slow, until: kit.time + 0.6 });
        return;
      }
      const rad = r.impact.radius;
      if (r.delivery === 'projectile') {
        hit(tgt, sp.damage, caster.position);
        for (const g of golems) if (g !== tgt && !g.down && (g.x - p.x) ** 2 + (g.z - p.z) ** 2 <= rad * rad) hit(g, sp.splash, p);
      } else {
        for (const g of golems) if (!g.down && (g.x - p.x) ** 2 + (g.z - p.z) ** 2 <= rad * rad) hit(g, sp.damage, p);
        zones.push({ at: p.clone(), r: r.linger?.radius ?? rad, slow: sp.slow || 0, until: kit.time + (r.linger?.seconds || 0) });
      }
    },
  });
  caster$.busy = run;
  run.done.finally(() => { if (caster$.busy === run) caster$.busy = null; });
  return true;
}
// ---------------------------------------------------------------------------------------------- the catalogue (K10)
const EL_NAME = { fire: 'Fire', ice: 'Frost', lightning: 'Lightning', arcane: 'Arcane', shadow: 'Shadow', holy: 'Holy', nature: 'Nature', poison: 'Poison', physical: 'Weapons' };
const DELIVERY_NAME = { projectile: 'Projectile', ground: 'Ground circle', storm: 'Sky storm', emitter: 'Totem / orb', cone: 'Cone', nova: 'Ring round you', line: 'Line', beam: 'Beam', charge: 'Charge', leap: 'Leap', self: 'On you', summon: 'Summon' };
const catEntries = () => catalogueByElement(catalogue);
function drawCatalogue() {
  const by = catEntries(), els = Object.keys(EL_NAME).filter(k => by[k]);
  if (!by[catEl]) catEl = els[0];
  $('cat-els').innerHTML = els.map(k => `<button type="button" class="rr-el" role="tab" data-el="${k}" aria-selected="${k === catEl}">${EL_NAME[k]}<b>${by[k].length}</b></button>`).join('');
  $('cat-list').innerHTML = by[catEl].map(r => {
    const who = r.classes?.[0] ? `${r.classes[0].cls.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())} ${r.classes[0].level}` : 'Oathwild';
    return `<button type="button" data-cat="${esc(r.id)}" aria-pressed="${r.id === catPick}">${iconKit.iconHtml({ ...iconKit.iconFor({ id: r.id, name: r.name, element: r.element }, r.classes?.[0]?.cls || null, { shape: 'circle', frame: 'thin' }).spec, glyph: r.icon.glyph, size: 34 })}<span>${esc(r.name)}<small>${esc(DELIVERY_NAME[r.delivery] || r.delivery)} · ${esc(who)}</small></span></button>`;
  }).join('');
}
function showCatInfo(r) {
  const S = r.shape || {}, size = [S.radius && `${S.radius} m radius`, S.reach && `${S.reach} m reach`, S.range && `${S.range} m range`, S.repeats && `${S.repeats} hits, ${S.every} s apart`, S.pieces && `each piece ${S.pieces.radius} m, marked ${S.pieces.warn} s first`].filter(Boolean).join(', ');
  const rows = [['Spell', esc(r.name)], ['Delivery', esc(DELIVERY_NAME[r.delivery] || r.delivery)], ['True size', esc(size || 'on the caster')], ['Look', esc(r.visual) + (r.school ? ` (${esc(r.school)})` : '')], ['Wind-up', `${r.windup.seconds} s`],
    ['Sounds', Object.entries(r.sounds).map(([k, v]) => `${k} ${esc(v)}`).join(' · ')]];
  $('cat-info').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join(''); $('cat-info').hidden = false;
}
function castCatalogue(id) {
  const r = catalogue?.recipes?.[id]; if (!r) return false;
  if (caster$.busy) { caster$.busy.cancel?.(); caster$.busy = null; }
  catPick = id; drawCatalogue(); showCatInfo({ id, ...r });
  const t0 = kit.time, log = [];
  const tgt = nearestTo(aim);
  const run = playCatalogue(kit, r, { caster, hands, target: tgt?.mesh || null, at: aim.clone(), sfx, pan: p => Math.max(-1, Math.min(1, p.x / 8)),
    onStep: (step, info) => { bodyMove(step === 'release' ? 'release' : step, info || {}); log.push({ step, at: kit.time - t0, info: info || {} }); }, onImpact: () => { R.impacts++; } });
  caster$.busy = run; score.casts++; R.casts++; drawScore();
  run.done.finally(() => { if (caster$.busy === run) caster$.busy = null; });
  return true;
}
document.addEventListener('click', e => {
  const el = e.target.closest?.('[data-el]'); if (el) { catEl = el.dataset.el; drawCatalogue(); return; }
  const b = e.target.closest?.('[data-cat]'); if (b) castCatalogue(b.dataset.cat);
});

let nudgeT = 0;
function nudge(id, why) {
  const b = document.querySelector(`[data-cast="${id}"]`); if (!b) return;
  b.dataset.why = { busy: 'Still casting', cooldown: 'Not ready', mana: 'Not enough mana', target: 'Nothing to hit' }[why] || '';
  b.classList.add('is-nudge'); clearTimeout(nudgeT); nudgeT = setTimeout(() => b.classList.remove('is-nudge'), 700);
}

// ---------------------------------------------------------------------------------------------- the panels
const STEP_NAME = { windup: 'Wind-up', release: 'Release', travel: 'Projectile', marker: 'Ground marker', impact: 'Impact', linger: 'Linger', storm: 'Storm opens', mark: 'Stone marked' };
function drawSteps(r, log) {
  $('steps').innerHTML = log.map(({ step, at, info }) => {
    const bits = [];
    if (info.visual) bits.push(`look: ${esc(info.visual)}`);
    if (info.seconds) bits.push(`${info.seconds.toFixed(2)} s`);
    if (info.radius) bits.push(`${info.radius} m radius`);
    if (info.sound) bits.push(`sound: ${esc(info.sound)}`);
    return `<li><b>${STEP_NAME[step] || step}</b> <span class="rr-t">${at.toFixed(2)} s</span><small>${bits.join(' · ')}</small></li>`;
  }).join('');
}
function drawRecipes() {
  $('recipes').innerHTML = Object.values(recipes).map(r => {
    const sp = rules.spells.find(s => s.recipe === r.id) || {};
    const rows = [
      ['Button', `Icon Kit glyph “${esc(iconKit.glyph(r.icon.glyph)?.name || r.icon.glyph)}”`],
      ['Wind-up', `${r.windup.seconds} s at the hands (${esc(r.windup.visual)}), sound ${esc(r.windup.sound)}`],
      ...(r.delivery === 'storm' ? [
        ['Storm', `a ${r.storm.radius} m ${r.storm.drops === 'marked' ? 'burning rift' : 'storm cloud'} for ${r.storm.seconds} s (${esc(r.storm.visual)}), sound ${esc(r.storm.sound)}`],
        r.storm.drops === 'marked'
          ? ['Stones', `${r.storm.pieces.count}, each on its own spot, marked ${r.storm.pieces.warn} s before, ${r.storm.pieces.radius} m blast`]
          : ['Hits', `everything under the cloud every ${r.storm.tick} s`],
        ['Range rules', `${whole(sp.mana)} mana, ${sp.cooldown} s cooldown, ${whole(sp.damage)} damage ${r.storm.drops === 'marked' ? 'a stone' : 'a tick'}${sp.slow ? `, ${Math.round(sp.slow * 100)}% slower under the cloud` : ''}`],
      ] : [
      r.delivery === 'projectile'
        ? ['Projectile', `from the hand at ${r.projectile.speed} m/s (${esc(r.projectile.visual)})${r.projectile.sound ? `, sound ${esc(r.projectile.sound)}` : ''}`]
        : ['Marker', `a ${r.marker.radius} m circle that fills for ${r.marker.seconds} s${r.marker.sound ? `, sound ${esc(r.marker.sound)}` : ''}`],
      ['Impact', `${r.impact.radius} m ${esc(r.impact.shape || 'disc')} (${esc(r.impact.visual)}), sound ${esc(r.impact.sound)}${r.impact.shake ? `, shake ${r.impact.shake}` : ''}`],
      ['Linger', `${r.linger.seconds} s (${esc(r.linger.visual)})${r.linger.sound ? `, sound ${esc(r.linger.sound)}` : ''}`],
      ['Range rules', `${whole(sp.mana)} mana, ${sp.cooldown} s cooldown, ${whole(sp.damage)} damage${sp.splash ? ` (+${whole(sp.splash)} to others in the blast)` : ''}${sp.slow ? `, ${Math.round(sp.slow * 100)}% slower in the frost` : ''}`],
      ]),
    ];
    return `<article class="rr-recipe"><header>${iconKit.iconHtml(recipeIconSpec(iconKit, r, { size: 44 }), { label: r.name })}<div><h3>${esc(r.name)}</h3><small>${r.delivery === 'projectile' ? 'Projectile spell' : r.delivery === 'storm' ? 'Sky storm' : 'Ground spell'} · key ${esc(sp.key)}</small></div></header>
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></article>`;
  }).join('');
}
function buildBar() {
  $('bar').innerHTML = rules.spells.map(sp => {
    const r = recipes[sp.recipe];
    return `<button type="button" class="rr-slot" data-cast="${esc(sp.recipe)}" aria-label="${esc(r.name)}, key ${esc(sp.key)}">
      ${iconKit.iconHtml(recipeIconSpec(iconKit, r, { size: 60 }))}<i class="rr-cd"></i><b class="rr-cdt"></b><kbd>${esc(sp.key)}</kbd><span class="rr-cost">${whole(sp.mana)}</span></button>`;
  }).join('');
  $('bar').addEventListener('click', e => { const b = e.target.closest('[data-cast]'); if (b) cast(b.dataset.cast); });
}
function drawHud() {
  const M = rules.caster.mana;
  $('mana-fill').style.width = `${(100 * caster$.mana) / M}%`;
  $('mana-text').textContent = `${whole(caster$.mana)} / ${whole(M)} mana`;
  for (const sp of rules.spells) {
    const b = document.querySelector(`[data-cast="${sp.recipe}"]`); if (!b) continue;
    const left = Math.max(0, (caster$.cd[sp.recipe] || 0) - kit.time);
    b.style.setProperty('--cd', `${(left / sp.cooldown) * 360}deg`);
    b.querySelector('.rr-cdt').textContent = left > 0.05 ? (left < 3 ? left.toFixed(1) : whole(Math.ceil(left))) : '';
    b.classList.toggle('is-low', caster$.mana < sp.mana);
  }
}
const drawScore = () => { $('score').innerHTML = `<b>${whole(score.down)}</b> golems knocked down · <b>${whole(score.casts)}</b> spells cast`; };

// ---------------------------------------------------------------------------------------------- settings
function toggle(id, fn) {
  const b = $(id);
  b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); fn(on); });
}
toggle('t-sound', on => sfx?.setMuted(!on));
toggle('t-shake', on => { kit.shakeOn = on; });   // the setting really controls the shake (lessons: a toggle that does nothing is a bug)
toggle('t-slow', on => { speed = on ? 0.25 : 1; });
addEventListener('keydown', e => {
  if (e.target.closest?.('input, select, textarea')) return;
  const sp = rules?.spells.find(s => s.key === e.key);
  if (sp) { e.preventDefault(); cast(sp.recipe); }
});

// ---------------------------------------------------------------------------------------------- start
function resize() {
  const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w / h < 0.9 ? 62 : 48;   // a tall phone stage still shows the whole lane
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
const clock = new THREE.Clock();
let t = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta()) * speed; t += dt;
  if (!kit) return;
  kit.update(dt);
  caster$.mana = Math.min(rules.caster.mana, caster$.mana + rules.caster.manaPerSecond * dt);
  for (let i = zones.length - 1; i >= 0; i--) if (zones[i].until < kit.time) zones.splice(i, 1);
  animateCaster(dt, t);
  updateGolems(dt, kit.time);
  camera.position.copy(CAM).add(kit.shakeOffset); camera.lookAt(LOOK);
  renderer.render(scene, camera);
  drawLabels(dt); drawHud();
}

try {
  const [rulesJson, doc, visualsDoc, ik] = await Promise.all([
    json('./rules.json'), json('../data/recipes.json'), json('../data/visuals.json')   /* the kit's own visuals (K10): the Range uses no game's mapping */, loadIconKit(),
  ]);
  catalogue = await json('../data/oathwild-catalogue.json');
  rules = rulesJson; iconKit = ik;
  try { const { Sfx } = await import('../../../sfx/js/sfx.js'); sfx = await Sfx.create({ method: 'hybrid', volume: 0.7 }); } catch (e) { console.warn('range: no sound', e); }
  const loaded = loadRecipes(doc, { visuals: visualsDoc.visuals, glyphs: ik.data.glyphs.glyphs.map(g => g.id), sounds: sfx ? sfx.ids() : null });
  if (loaded.errors.length) throw new Error(`the recipes break the look rules: ${loaded.errors.join('; ')}`);
  recipes = loaded.recipes;
  kit = await createSpellKit({ THREE, scene, camera, renderer, visuals: visualsDoc, heightAt, quality: matchMedia('(pointer: coarse)').matches ? 'low' : 'high' });
  kit.warm();
  caster$.mana = rules.caster.mana;
  const catErr = validateCatalogue(catalogue, { visuals: visualsDoc.visuals, glyphs: ik.data.glyphs.glyphs.map(g => g.id), sounds: sfx ? sfx.ids() : null });
  if (catErr.length) throw new Error(`the Oathwild catalogue breaks the look rules: ${catErr.slice(0, 5).join('; ')}`);
  makeGolems(); buildBar(); drawRecipes(); drawScore(); showAim(); resize(); drawCatalogue();
  $('loading').hidden = true;
  Object.assign(R, { ready: true, kit, cast, castCatalogue, catalogue, state: () => ({ mana: caster$.mana, golems: golems.map(g => ({ hp: g.hp, z: +g.z.toFixed(2), down: g.down })), busy: !!caster$.busy, zones: zones.length, stats: kit.stats() }) });
  frame();
} catch (err) {
  console.error(err);
  R.errors.push(String(err.message));
  $('loading').textContent = `Could not start the range: ${err.message}`;
}
