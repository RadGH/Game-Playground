// Larkfield — the renderer's dev page (Lead): the test area through the real render door (js/client/render/index.js)
// before the app is wired (L6). Query: ?hour=21.5&season=spring&day=15&weather=rain&zoom=normal&x=-11&z=-4&panel=1
// &walk=1 (walks a loop for smoothness checks) &people=1 (Tabard farmer + townsfolk) &talk=agnes (portrait test).
// window.lfDev = { ready, set({ hour, weather, season, day, zoom, x, z }), stats(), R, input }
import { createRenderer } from '../js/client/render/index.js';
import { testArea } from '../js/client/render/test-area.js';
import { bakedWorld } from '../js/client/render/world-source.js';
import { weatherKinds } from '../../../biomekit/js/kit.js';
import { talkLayout } from '../js/client/ui/talk.js';
import { createInput } from '../js/client/input/index.js';
import { createSound, BEDS } from '../js/client/audio/sound.js';
import { loadData } from '../js/worker/sim-worker.js';
import { createFarm, tilesPatch, farmRect } from '../js/sim/farm.js';

const q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const get = p => fetch(new URL('../data/' + p, import.meta.url)).then(r => r.json());
const [palettes, sky, tuning, peopleData] = await Promise.all([get('palettes.json'), get('sky.json'), get('tuning.json'), get('people.json')]);
const quality = q.get('q') || (matchMedia('(pointer: coarse)').matches ? 'low' : 'medium');
const R = await createRenderer({ canvas: $('view'), data: { palettes, sky, tuning }, quality });
// ?world=test = the small stand-in corner; default = helper A's baked valley (data/world, A3)
const src = q.get('world') === 'test' ? testArea() : await bakedWorld();
const info = await R.loadWorld(src);
// a new farm's tiles from the real sim code (js/sim/farm.js createFarm: the 9 tilled tiles + the seeded scrub), so the
// debris, paths and yard look as they do in the game (&farm=0 = the bake's stand-in patch only)
if (src.kind === 'baked' && q.get('farm') !== '0') {
  const simData = await loadData(new URL('../data/', import.meta.url));
  const f = createFarm({ seed: +(q.get('seed') ?? 7), data: simData }), all = [];
  for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) all.push([i, j]);
  R.applyTiles({ farm: farmRect(f), patch: tilesPatch(f, all, simData) });
  await R.settle([]);
}

// ---- people (L4): the farmer + the six round-1 townsfolk, standing round the field. Looks from data/people.json; the
// ones helper C has not written yet (C7) get a dev stand-in here so the budget and the portrait can be looked at.
const STAND_IN = {
  mabel: { body: 'female', skin: '#d9a47e', hair: { color: '#7a3a22' }, round1: { outfit: 'sage', hair: 'bob' } },
  teodor: { body: 'male', skin: '#c58c64', hair: { color: '#2a1d14' }, round1: { outfit: 'leather', hair: 'side_part' } },
  june: { body: 'female', skin: '#f2d2b8', hair: { color: '#d8b060' }, round1: { outfit: 'cloth', hair: 'ponytail' } },
  otto: { body: 'male', skin: '#8a5a3c', hair: { color: '#1c1410' }, round1: { outfit: 'sage', hair: 'buzz' } },
};
const FOLK = ['agnes', 'ezra', 'mabel', 'teodor', 'june', 'otto'].map((id, k) => ({ id, look: peopleData[id]?.look || STAND_IN[id], spot: [src.spawn[0] + 3 + k * 2.6, src.spawn[1] + 5 + (k % 2) * 1.5] }));
const ME = { id: 'me', me: true, look: { body: q.get('body') || 'male', skin: '#e0b090', hair: { color: '#5a3a22' }, round1: { outfit: 'leather', hair: 'short' } } };
const withPeople = q.get('people') !== '0';
const talkId = q.get('talk');
if (withPeople) await R.settle(['me', ...FOLK.map(f => f.id)].slice(0, 1));

const S = {
  hour: +(q.get('hour') ?? 13), season: q.get('season') || 'spring', day: +(q.get('day') ?? 15),
  pos: [+(q.get('x') ?? (src.start || src.spawn)[0]), 0, +(q.get('z') ?? (src.start || src.spawn)[1])], vel: [0, 0, 0], clock: false, walk: q.get('walk') === '1',
};
S.pos[1] = src.heightAt(S.pos[0], S.pos[2]);
R.cam.jump(S.pos);
if (q.get('zoom')) R.setZoom(q.get('zoom'));
R.setWeather(q.get('weather') || 'clear', { seconds: 0 });

// ---- the panel
$('panel').hidden = q.get('panel') !== '1';
$('toggle').onclick = () => { $('panel').hidden = !$('panel').hidden; };
for (const k of weatherKinds()) $('weather').append(new Option(k.label, k.id));
$('weather').value = q.get('weather') || 'clear';
$('weather').onchange = e => R.setWeather(e.target.value, { seconds: 4 });
$('hour').value = S.hour; $('season').value = S.season; $('day').value = S.day;
$('hour').oninput = e => { S.hour = +e.target.value; };
$('season').onchange = e => { S.season = e.target.value; };
$('day').oninput = e => { S.day = +e.target.value; };
$('zoom').value = q.get('zoom') || 'normal'; $('zoom').onchange = e => R.setZoom(e.target.value);
$('clock').onchange = e => { S.clock = e.target.checked; };

// ---- input (L5): the real input door — keys, mouse, touch stick + tap-to-walk, pad; a dev context button and stick
// drawing stand in for helper C's HUD (in the app, ui.on('hud') → I.press('act', down) and ui.input({ stick }) draw them)
const bindings = await get('bindings.json');
const I = createInput({ bindings, canvas: $('view'), stickZone: () => ({ x: 0, y: innerHeight * 0.35, w: innerWidth / 2, h: innerHeight * 0.65 }) });
const btn = document.createElement('button'); btn.id = 'actbtn'; btn.textContent = 'Use'; document.body.append(btn);
btn.addEventListener('pointerdown', e => { e.preventDefault(); I.press('act', true); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, () => I.press('act', false));
const knob = document.createElement('div'); knob.id = 'stick'; document.body.append(knob);
let marker = null, goTo = null, lastInput = null;
// ---- sound (L7): footfalls by the ground under you, the hoe on Use, beds from the hour and the weather
const snd = q.get('sound') === '0' ? null : await createSound({ data: await get('sounds.json') });
const wakeSound = () => snd?.wake();
addEventListener('pointerdown', wakeSound, { once: true }); addEventListener('keydown', wakeSound, { once: true });
let stride = 0;
const surfaceUnder = (x, z) => { const s = src.surfaceAt(x, z); return s[1] > 0.5 ? 'gravel' : s[0] > 0.5 || src.farm && x > src.farm.x0 && z > src.farm.z0 && x < src.farm.x0 + src.farm.w && z < src.farm.z0 + src.farm.h && (R.farm?.at(x, z)?.g === 1) ? 'dirt' : 'grass'; };
let last = performance.now(), walkT = 0, frames = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const f = I.poll(dt); lastInput = f;
  for (const id of f.actions) { if (id === 'zoom_in') R.zoomStep(-1); if (id === 'zoom_out') R.zoomStep(1); }
  if (f.tap) { const g = R.groundAt(f.tap.x, f.tap.y); if (g) goTo = g; }
  let [mx, mz] = f.move;
  if (mx || mz) goTo = null;
  else if (goTo) { const dx = goTo[0] - S.pos[0], dz = goTo[2] - S.pos[2], d = Math.hypot(dx, dz); if (d < 0.4) goTo = null; else { mx = dx / d; mz = dz / d; } }
  if (S.walk) { walkT += dt; mx = Math.cos(walkT * 0.25); mz = Math.sin(walkT * 0.25); }
  const sp = f.walk ? 2.2 : 5;
  S.vel = [mx * sp, 0, mz * sp];
  S.pos[0] += S.vel[0] * dt; S.pos[2] += S.vel[2] * dt; S.pos[1] = src.heightAt(S.pos[0], S.pos[2]);
  if (S.clock) { S.hour += dt / 8; if (S.hour > 26) S.hour = 5; $('hour').value = S.hour; }
  knob.style.display = f.stick.active ? 'block' : 'none';
  if (f.stick.active) knob.style.transform = `translate(${f.stick.x - 28}px, ${f.stick.y - 28}px)`;
  // the marker: the tile in front of the farmer (the way they face); held = a run of dots along the row
  const fx = Math.round(Math.sin(S.yaw || 0)), fz = Math.round(Math.cos(S.yaw || 0));
  const fi = Math.floor(S.pos[0] + fx * 0.9 - src.farm.x0), fj = Math.floor(S.pos[2] + fz * 0.9 - src.farm.z0);
  const row = f.act.row ? [1, 2, 3, 4].map(k => [src.farm.x0 + fi + 0.5 + fx * k, src.farm.z0 + fj + 0.5 + fz * k]) : [];
  marker = fi >= 0 && fj >= 0 && fi < src.farm.w && fj < src.farm.h ? { centre: [src.farm.x0 + fi + 0.5, src.farm.z0 + fj + 0.5], ok: true, row } : null;
  if (f.act.pressed && marker) { R.fx.soil(marker.centre[0], S.pos[1], marker.centre[1]); snd?.play('hoe'); }
  stride += Math.hypot(S.vel[0], S.vel[2]) * dt;
  if (stride > (f.walk ? 0.62 : 0.9)) { stride = 0; snd?.step(surfaceUnder(S.pos[0], S.pos[2])); }
  const minute = Math.round(S.hour * 60) % 1440;
  const spd = Math.hypot(S.vel[0], S.vel[2]);
  if (spd > 0.1) S.yaw = Math.atan2(S.vel[0], S.vel[2]);
  const folk = withPeople ? [{ ...ME, pos: S.pos, yaw: S.yaw || 0, speed: spd }, ...FOLK.map(f => ({ id: f.id, look: f.look, pos: [f.spot[0], src.heightAt(...f.spot), f.spot[1]], yaw: 0, clip: f.id === talkId ? 'talk' : 'idle' }))] : [];
  const st = R.frame(dt, { focus: { pos: S.pos, vel: S.vel }, clock: { minute, season: S.season, day: S.day }, act: marker, people: folk });
  if (talkId) drawTalk(dt);
  if (snd) { const sk = R.sky.state, c = R.weather.wx.state.conditions; snd.beds({ day: 1 - (sk?.night ?? 0), night: sk?.night ?? 0, rain: c.rain, storm: c.lightning > 0.3 ? c.rain : 0, wind: c.wind }, dt); }
  hooks.afterFrame?.(dt, st);
  if (++frames % 15 === 0) $('stats').textContent = JSON.stringify(st, null, 1) + '\n' + JSON.stringify(info);
  $('hourOut').textContent = `${String(Math.floor(S.hour) % 24).padStart(2, '0')}:${String(Math.floor((S.hour % 1) * 60)).padStart(2, '0')}`;
  requestAnimationFrame(frame);
}
const hooks = {};
// ---- a talk box (dev only: the real one is helper C's ui/talk.js, wired by app.js): talkLayout's rectangles, the 3D
// portrait drawn into its square every frame, a gesture every few seconds
const box = document.createElement('div'); box.id = 'talkbox'; document.body.append(box);
/** The sheet with a see-through hole where the portrait is (the canvas draws it underneath). */
const hole = (s, p) => { const x0 = p.x - s.x, y0 = p.y - s.y, x1 = x0 + p.w, y1 = y0 + p.h; return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x0}px ${y0}px, ${x1}px ${y0}px, ${x1}px ${y1}px, ${x0}px ${y1}px, ${x0}px ${y0}px)`; };
let gT = 0; const GEST = ['explain', 'nod', 'surprise', 'wave'];
function drawTalk(dt) {
  const w = innerWidth, h = innerHeight, L = talkLayout(w, h, { choices: 2 });
  const sh = L.sheet || L.band || L.box || { x: 0, y: h * 0.6, w, h: h * 0.4 };
  box.style.cssText = `position:fixed;left:${sh.x}px;top:${sh.y}px;width:${sh.w}px;height:${sh.h}px;background:#f3ead6;border:3px solid #6b4a2a;border-radius:6px;box-sizing:border-box;clip-path:${hole(sh, L.portrait)}`;
  box.innerHTML = `<div style="position:absolute;left:${L.name.x - sh.x}px;top:${L.name.y - sh.y}px;font:800 17px system-ui;color:#2f2618">${talkId} · ♥♥♥♡♡</div><div style="position:absolute;left:${L.text.x - sh.x}px;top:${L.text.y - sh.y}px;width:${L.text.w}px;font:17px/1.4 system-ui;color:#2f2618">You're up early! The kettle's been on since half past five.</div>`;
  R.drawPortrait(talkId, L.portrait);
  gT += dt; if (gT > 3) { gT = 0; R.people.gesture(talkId, GEST[Math.floor(Math.random() * GEST.length)]); }
  window.lfDev.talkRect = L.portrait;
}
requestAnimationFrame(frame);

window.lfDev = {
  R, S, src, hooks, ready: false,
  set(o) {
    if (o.hour != null) S.hour = o.hour;
    if (o.season) S.season = o.season;
    if (o.day != null) S.day = o.day;
    if (o.weather) R.setWeather(o.weather, { seconds: 0 });
    if (o.zoom) R.setZoom(o.zoom, true);
    if (o.x != null) { S.pos = [o.x, src.heightAt(o.x, o.z), o.z]; R.cam.jump(S.pos); }
  },
  stats: () => R.stats(),
  input: () => lastInput, get pos() { return S.pos.slice(); }, sound: () => snd?.stats(), snd: () => snd, BEDS,
  /** Let the ground catch up with the weather (wet soil, settled snow) as if `s` seconds had passed. */
  settle(s = 900) { for (let k = 0; k < 30; k++) R.weather.wx.state.update(s / 30); },
};
setTimeout(() => { window.lfDev.ready = true; }, 1500);
