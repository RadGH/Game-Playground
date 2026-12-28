// Eugene Drive — the ☰ menu, Settings, Graphics (game-standards §16.4) and How to play. Report a bug and Send a lag
// report are the UI Kit's windows; What's new and Credits the shared ones; the Map and the Roadmap their own files.
import { GFX_CHOICES } from './settings.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ONOFF = { false: 'Off', true: 'On' };

export function openMenu(app) {
  const play = app.mode === 'play';
  const row = (act, label, extra = '') => `<button type="button" class="eu-mrow" data-act="${act}"><span>${esc(label)}</span>${extra}</button>`;
  return app.windows.open({
    id: 'menu', title: 'Menu', size: 'narrow', cls: 'eu-win',
    render(body) {
      body.innerHTML = `<div class="eu-mrows">
        ${play ? row('resume', 'Back to the road') : row('play', 'Start')}
        ${row('map', 'Map')}
        ${row('roadmap', 'Roadmap', '<em>what is left to build</em>')}
        ${play ? row('home', 'Back to 5th and Pearl') : ''}
        <div class="eu-mpair">${row('time', 'Time of day', `<em>${timeLabel(app.settings.values.time)}</em>`)}${row('help', 'How to play')}</div>
        ${row('settings', 'Settings')}
        ${row('news', "What's new", `<i class="eu-dot" ${app.unread ? '' : 'hidden'}></i>`)}
        ${row('credits', 'Credits')}
        <div class="eu-mpair">${row('report', 'Report a bug')}${row('lag', 'Send a lag report')}</div>
        ${play ? row('title', 'Title screen') : ''}
      </div>`;
      body.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.dataset.act;
        if (act === 'time') { app.act('time'); app.windows.find('menu')?.render(); return; }
        app.windows.find('menu')?.close();
        if (act !== 'resume') app.act(act);
      };
    },
  });
}
export const timeLabel = t => (t === 'clock' ? 'Your clock' : t < 0.2 || t > 0.85 ? 'Night' : t < 0.38 ? 'Morning' : t < 0.55 ? 'Midday' : t < 0.7 ? 'Afternoon' : 'Evening');

const seg = (attr, values, names, cur) => `<div class="eu-seg" role="group">${values.map(v => `<button type="button" ${attr}="${v}" aria-pressed="${String(cur) === String(v)}">${names[v] ?? v}</button>`).join('')}</div>`;

export function openSettings(app) {
  return app.windows.open({
    id: 'settings', title: 'Settings', size: 'narrow', cls: 'eu-win',
    render(body) {
      const s = app.settings.values;
      body.innerHTML = `
        <section class="eu-set"><h3>Time of day</h3>${seg('data-time', [0.3, 0.45, 0.62, 0.78, 0.95, 'clock'], { 0.3: 'Morning', 0.45: 'Midday', 0.62: 'Afternoon', 0.78: 'Evening', 0.95: 'Night', clock: 'Your clock' }, s.time)}<p class="eu-dim">N cycles it while you play.</p></section>
        <section class="eu-set"><h3>Graphics</h3><p class="eu-dim">${esc(presetLabel(app))}.</p><button type="button" class="eu-wide" data-gfx>Graphics settings</button></section>`;
      body.onclick = e => {
        if (e.target.closest('[data-gfx]')) { openGraphics(app); return; }
        const b = e.target.closest('[data-time]'); if (!b) return;
        app.settings.set('time', b.dataset.time === 'clock' ? 'clock' : Number(b.dataset.time));
        app.windows.find('settings')?.render();
      };
    },
  });
}
const PRESET = { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', custom: 'Custom' };
const presetLabel = app => { const v = app.settings.values; return v.preset === 'auto' ? `Auto (${PRESET[app.settings.quality()]} on this device)` : v.preset === 'custom' ? `Custom, on top of ${PRESET[app.settings.quality()]}` : PRESET[v.preset]; };

const GFX = [
  ['shadows', 'Shadows', { off: 'Off', sharp: 'Sharp', soft: 'Soft' }, 'Sun shadows of buildings, trees, cars and you: crisp near you, softer further off. Sharp reaches 400 m, Soft 700 m.'],
  ['ao', 'Ambient shade', ONOFF, 'Soft shade where things meet: under eaves and bridges, in corners, round poles and kerbs. About a millisecond a frame on a desktop.'],
  ['mist', 'Valley mist', ONOFF, 'Haze lying along the river and in the low streets, thickest at dawn and dusk. Costs next to nothing.'],
  ['near', 'Detail distance', { 750: '750 m', 1000: '1 km', 1300: '1.3 km' }, 'How far round you the streets are built in full: roads, junctions, signs, buildings and trees.'],
  ['far', 'View distance', { 4500: '4.5 km', 6500: '6.5 km', 9000: '9 km' }, 'How far the ground and the big roads show before the haze.'],
  ['trees', 'Trees', ONOFF, 'Street, park and woodland trees.'],
  ['grass', 'Grass and flowers', ONOFF, 'Grass, wildflowers, ferns and reeds growing round you on lawns, parks, fields and woods.'],
  ['buildings', 'Buildings', ONOFF, 'Every building on its mapped outline.'],
  ['props', 'Street furniture', ONOFF, 'Street lights, signs, signals, hydrants, guard rail.'],
  ['traffic', 'Traffic and trains', ONOFF, 'Cars and trucks on the roads round you, stopping at the signals, and freight trains on the main lines.'],
  ['scale', 'Render scale', { 0.5: '50%', 0.75: '75%', 1: '100%' }, 'Fewer pixels drawn: softer, quicker on a phone.'],
];
export function openGraphics(app) {
  return app.windows.open({
    id: 'graphics', title: 'Graphics', size: 'narrow', cls: 'eu-win',
    render(body) {
      const S = app.settings, v = S.values, g = S.gfx;
      body.innerHTML = `
        <section class="eu-set"><h3>Preset</h3>${seg('data-preset', ['auto', 'low', 'medium', 'high', 'custom'], PRESET, v.preset)}<p class="eu-dim">${esc(presetLabel(app))}. Low is made for phones: no shadows, a shorter detail distance, fewer pixels.</p></section>
        ${GFX.map(([k, label, names, note]) => `<section class="eu-set"><h3>${label}</h3>${seg(`data-g="${k}" data-v`, GFX_CHOICES[k], names, g[k])}<p class="eu-dim">${note}</p></section>`).join('')}
        <section class="eu-set"><h3>Frame rate limit</h3>${seg('data-fps', [30, 60, 0], { 30: '30', 60: '60', 0: 'No limit' }, v.fps)}</section>
        <section class="eu-set"><h3>Show frame time</h3>${seg('data-ft', [false, true], ONOFF, v.frameTime)}<p class="eu-dim">A small readout: the usual and the slow frame in milliseconds, draw calls and triangles.</p></section>`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.preset) { S.set('preset', b.dataset.preset); if (b.dataset.preset !== 'custom') S.values.custom = null; }
        else if (b.dataset.g) { const k = b.dataset.g, raw = b.dataset.v; S.setGfx(k, raw === 'true' ? true : raw === 'false' ? false : k === 'shadows' ? raw : Number(raw)); }
        else if (b.dataset.fps) S.set('fps', Number(b.dataset.fps));
        else if (b.dataset.ft) S.set('frameTime', b.dataset.ft === 'true');
        else return;
        app.windows.find('graphics')?.render();
      };
    },
  });
}

export function openHelp(app) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const line = (head, text) => `<li><b>${head}</b><span>${text}</span></li>`;
  return app.windows.open({
    id: 'help', title: 'How to play', size: 'wide', cls: 'eu-win',
    render(body) {
      body.innerHTML = `<ul class="eu-help">
        ${line('Walk', coarse ? 'The stick on the left walks; push it all the way to run. Drag anywhere else to look round.' : 'W A S D or the arrows walk, Shift runs, Space jumps. Drag with the mouse to look round, the wheel zooms. Controller: left stick, right stick looks, X runs.')}
        ${line('The car', coarse ? 'Walk up to it and tap Get in. The stick steers and drives (up gas, down brake then reverse). Get out stops you on the spot.' : 'Walk up to it and press E (controller Y). W gas, S brake then reverse, A D steer, Space handbrake, C camera, E gets you out. G lifts the car back onto the nearest road.')}
        ${line('Map', `${coarse ? 'The Map button' : 'M'} opens the whole map: drag to move it, pinch or the wheel to zoom, tap a place to go there.`)}
        ${line('Roadmap', 'What is drawn simpler than the real thing, what is wrong and what is still to come, with a Go there for each.')}
        ${line('Time of day', `${coarse ? 'Settings' : 'N, or Settings,'} changes the time: morning to night, or your own clock.`)}
      </ul>
      <p class="eu-dim">A loose Eugene: the real streets, their names, kinds, lanes and bridges, the river and the rail lines come from OpenStreetMap. The buildings stand on their real outlines but are our own generic buildings, not copies of the real ones.</p>`;
    },
  });
}
