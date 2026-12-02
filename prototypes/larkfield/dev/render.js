// Larkfield — the renderer's dev page (Lead): the test area through the real render door (js/client/render/index.js)
// before the app is wired (L6). Query: ?hour=21.5&season=spring&day=15&weather=rain&zoom=normal&x=-11&z=-4&panel=1
// &walk=1 (walks a loop for smoothness checks) &people=1 (Tabard farmer + townsfolk) &talk=agnes (portrait test).
// window.lfDev = { ready, set({ hour, weather, season, day, zoom, x, z }), stats(), R, input }
import { createRenderer } from '../js/client/render/index.js';
import { testArea } from '../js/client/render/test-area.js';
import { weatherKinds } from '../../../biomekit/js/kit.js';

const q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const get = p => fetch(new URL('../data/' + p, import.meta.url)).then(r => r.json());
const [palettes, sky, tuning] = await Promise.all([get('palettes.json'), get('sky.json'), get('tuning.json')]);
const quality = q.get('q') || (matchMedia('(pointer: coarse)').matches ? 'low' : 'medium');
const R = await createRenderer({ canvas: $('view'), data: { palettes, sky, tuning }, quality });
const src = testArea();
const info = await R.loadWorld(src);

const S = {
  hour: +(q.get('hour') ?? 13), season: q.get('season') || 'spring', day: +(q.get('day') ?? 15),
  pos: [+(q.get('x') ?? src.spawn[0]), 0, +(q.get('z') ?? src.spawn[1])], vel: [0, 0, 0], clock: false, walk: q.get('walk') === '1',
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

// ---- a stand-in walker (L5's input replaces this in the app): WASD / arrows, W = up the screen (north)
const keys = new Set();
addEventListener('keydown', e => { keys.add(e.code); if (e.code === 'KeyZ') R.zoomStep(-1); if (e.code === 'KeyX') R.zoomStep(1); });
addEventListener('keyup', e => keys.delete(e.code));
let marker = null;
let last = performance.now(), walkT = 0, frames = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  let mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  let mz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  if (S.walk) { walkT += dt; mx = Math.cos(walkT * 0.25); mz = Math.sin(walkT * 0.25); }
  const l = Math.hypot(mx, mz) || 1, sp = keys.has('ShiftLeft') ? 2.2 : 5;
  S.vel = [mx / l * sp * (mx || mz ? 1 : 0), 0, mz / l * sp * (mx || mz ? 1 : 0)];
  S.pos[0] += S.vel[0] * dt; S.pos[2] += S.vel[2] * dt; S.pos[1] = src.heightAt(S.pos[0], S.pos[2]);
  if (S.clock) { S.hour += dt / 8; if (S.hour > 26) S.hour = 5; $('hour').value = S.hour; }
  // the marker on the tile in front (south of the walker by default)
  const fi = Math.floor(S.pos[0] - src.farm.x0), fj = Math.floor(S.pos[2] - 1 - src.farm.z0);
  marker = fi >= 0 && fj >= 0 && fi < src.farm.w && fj < src.farm.h ? { centre: [src.farm.x0 + fi + 0.5, src.farm.z0 + fj + 0.5], ok: true, row: [] } : null;
  const minute = Math.round(S.hour * 60) % 1440;
  const st = R.frame(dt, { focus: { pos: S.pos, vel: S.vel }, clock: { minute, season: S.season, day: S.day }, act: marker });
  hooks.afterFrame?.(dt, st);
  if (++frames % 15 === 0) $('stats').textContent = JSON.stringify(st, null, 1) + '\n' + JSON.stringify(info);
  $('hourOut').textContent = `${String(Math.floor(S.hour) % 24).padStart(2, '0')}:${String(Math.floor((S.hour % 1) * 60)).padStart(2, '0')}`;
  requestAnimationFrame(frame);
}
const hooks = {};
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
  /** Let the ground catch up with the weather (wet soil, settled snow) as if `s` seconds had passed. */
  settle(s = 900) { for (let k = 0; k < 30; k++) R.weather.wx.state.update(s / 30); },
};
setTimeout(() => { window.lfDev.ready = true; }, 1500);
