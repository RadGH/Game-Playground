// Girderfall windows: the ☰ menu, Settings, How to play and the Sandbox site list (UI Kit windows in the game's theme).
// Report a bug and Send a lag report are the kit's own windows; What's new and Credits are the shared ones.
import { icon } from './icons.js';
import { SETTING_CHOICES, GFX_CHOICES } from '../save.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAMES = {
  sound: { off: 'Off', soft: 'Soft', full: 'Full' },
  quality: { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', custom: 'Custom' },
  fps: { 30: '30', 60: '60' },
  shake: { false: 'Off', true: 'On' },
  replay: { false: 'Off', true: 'On' },
};
const QUALITY_NOTES = { low: 'Sharp shadows and every effect, with fewer pieces. Easiest on the battery.', medium: 'Adds glow and a film-like colour grade.', high: 'Adds soft contact shading and smoother edges. For a strong phone or a computer.' };

export function openMenu(app) {
  const inJob = app.mode === 'play' || app.mode === 'sandbox';
  const row = (act, ico, label, extra = '') => `<button type="button" class="gf-row" data-act="${act}">${icon(ico, 20)}<span>${esc(label)}</span>${extra}</button>`;
  return app.windows.open({
    id: 'menu', title: 'Menu', size: 'narrow', cls: 'gf-menu',
    render(body) {
      body.innerHTML = `<div class="gf-rows">
        ${inJob ? row('resume', 'resume', 'Back to the job') + row('restart', 'restart', 'Start the job again') : ''}
        ${app.mode === 'sandbox' ? row('sites', 'sandbox', 'Change site') : ''}
        ${app.mode !== 'jobs' ? row('jobs', 'jobs', 'Jobs') : ''}
        ${app.mode !== 'sandbox' ? row('sandbox', 'sandbox', 'Sandbox') : ''}
        ${row('board', 'trophy', 'Leaderboards')}
        ${row('help', 'help', 'How to play')}
        ${row('settings', 'settings', 'Settings')}
        ${row('news', 'news', "What's new", `<i class="gf-dot" ${app.unread > 0 ? '' : 'hidden'}></i>`)}
        ${row('credits', 'credits', 'Credits')}
        <div class="gf-row-pair">${row('report', 'bug', 'Report a bug')}${row('lag', 'gauge', 'Send a lag report')}</div>
        ${app.mode !== 'title' ? row('title', 'home', 'Back to the title') : ''}
      </div>`;
      body.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.dataset.act;
        if (['resume', 'restart', 'jobs', 'title', 'sandbox', 'sites', 'help', 'board'].includes(act)) app.windows.find('menu')?.close();
        if (act !== 'resume') app.act(act, { from: 'menu' });
      };
    },
  });
}

/** R5 (owner 12-25, game-standards §16.4): ☰ → Settings → Graphics. The preset, one switch per costly feature (any
 *  switch makes it Custom, on top of the preset it started from), the frame rate limit, render scale and the frame time
 *  readout. Saved on this device. */
const GFX = [
  ['shadows', 'Shadows', { off: 'Off', sharp: 'Sharp', soft: 'Soft' }, 'Shadows of the buildings, machines and rubble. Soft costs the most.'],
  ['ao', 'Contact shade', { false: 'Off', true: 'On' }, 'Darkens corners and where things meet the ground.'],
  ['glow', 'Glow', { false: 'Off', true: 'On' }, 'Lit windows, lamps, neon and fire glow round their edges.'],
  ['grade', 'Colour grade', { false: 'Off', true: 'On' }, 'A film-like colour finish and soft vignette.'],
  ['aa', 'Smooth edges', { false: 'Off', true: 'On' }, 'Anti-aliasing: no jagged edges on beams and roofs.'],
  ['particles', 'Debris and sparks', { few: 'Few', normal: 'Normal', many: 'Many' }, 'How many flying bits, sparks, smoke puffs and glass shards at once.'],
  ['dust', 'Dust clouds', { false: 'Off', true: 'On' }, 'The rolling dust when things break and land.'],
  ['shards', 'Glass shards', { false: 'Off', true: 'On' }, 'Windows break into tumbling shards (off: a puff of glass dust).'],
  ['distance', 'Draw distance', { near: 'Near', far: 'Far' }, 'How far the city and its haze reach.'],
  ['scale', 'Render scale', { 0.5: '50%', 0.75: '75%', 1: '100%' }, 'Fewer pixels drawn: softer picture, much faster on a phone.'],
];
export function openGraphics(app) {
  return app.windows.open({
    id: 'graphics', title: 'Graphics', size: 'narrow', cls: 'gf-settings gf-gfx',
    render(body) {
      const s = app.save.settings, now = app.graphicsNow(), q = app.view.quality, eff = { shadows: q === 'high' ? 'soft' : 'sharp', ao: q === 'high', glow: q !== 'low', grade: q !== 'low', aa: q !== 'low', particles: 'normal', dust: true, shards: true, distance: 'far', scale: 1, ...now };
      const seg = (attr, values, names, cur) => `<div class="gf-seg" role="group">${values.map(v => `<button type="button" ${attr}="${v}" aria-pressed="${String(cur) === String(v)}">${names[v]}</button>`).join('')}</div>`;
      body.innerHTML = `
        <section class="gf-set"><h3>Preset</h3>${seg('data-preset', SETTING_CHOICES.quality, NAMES.quality, s.quality)}<p class="uk-dim">${s.quality === 'auto' ? `Auto picks for this device (now ${NAMES.quality[q]}) and steps down if frames get slow. ` : ''}${s.quality === 'custom' ? `Your switches below, on top of ${NAMES.quality[now.base]}.` : QUALITY_NOTES[q]}</p></section>
        ${GFX.map(([k, label, names, note]) => `<section class="gf-set"><h3>${label}</h3>${seg(`data-g="${k}" data-v`, GFX_CHOICES[k], names, eff[k])}<p class="uk-dim">${note}</p></section>`).join('')}
        <section class="gf-set"><h3>Frame rate limit</h3>${seg('data-fps', SETTING_CHOICES.fps, NAMES.fps, s.fps)}</section>
        <section class="gf-set"><h3>Show frame time</h3>${seg('data-ft', [false, true], NAMES.shake, s.frameTime)}<p class="uk-dim">A small readout in the corner: the usual and the slow frame in milliseconds, draw calls and triangles.</p></section>`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.preset) app.setSetting('quality', b.dataset.preset);
        else if (b.dataset.g) { const k = b.dataset.g, raw = b.dataset.v, v = raw === 'true' ? true : raw === 'false' ? false : k === 'scale' ? Number(raw) : raw; const was = app.save.settings, g = was.quality === 'custom' ? { ...was.gfx, base: was.gfx.base || q, [k]: v } : { base: q, [k]: v }; app.save.settings.gfx = g; app.setSetting('quality', 'custom'); }
        else if (b.dataset.fps) app.setSetting('fps', Number(b.dataset.fps));
        else if (b.dataset.ft) app.setSetting('frameTime', b.dataset.ft === 'true');
        else return;
        app.windows.find('graphics')?.render();
      };
    },
  });
}

export function openSettings(app) {
  const seg = (key, values) => `<div class="gf-seg" role="group">${values.map(v => `<button type="button" data-set="${key}" data-v="${v}" aria-pressed="${String(app.save.settings[key]) === String(v)}">${NAMES[key][v]}</button>`).join('')}</div>`;
  return app.windows.open({
    id: 'settings', title: 'Settings', size: 'narrow', cls: 'gf-settings',
    render(body) {
      const s = app.save.settings, q = app.view.quality;
      body.innerHTML = `
        <section class="gf-set"><h3>Sound</h3>${seg('sound', SETTING_CHOICES.sound)}</section>
        <section class="gf-set"><h3>Graphics</h3><p class="uk-dim">${NAMES.quality[s.quality]}${s.quality === 'auto' ? `: ${NAMES.quality[q]} on this device` : ''}. ${s.quality === 'custom' ? 'Your own switches.' : QUALITY_NOTES[q]}</p><button type="button" class="uk-btn" data-gfx>Graphics settings</button></section>
        <section class="gf-set"><h3>Camera shake</h3>${seg('shake', [false, true])}</section>
        <section class="gf-set"><h3>Slow-motion replay after a job</h3>${seg('replay', [false, true])}</section>
        <section class="gf-set" data-lbset></section>
        <section class="gf-set gf-set-end"><button type="button" class="uk-btn uk-ghost" data-clear>Clear progress</button></section>`;
      app.lbui?.mountSettings(body.querySelector('[data-lbset]'));        // the leaderboard: join / leave, name, remove my scores (Leaderboard Kit)
      body.onclick = e => {
        if (e.target.closest('[data-gfx]')) { openGraphics(app); return; }
        const b = e.target.closest('[data-set]');
        if (b) { const k = b.dataset.set, raw = b.dataset.v; app.setSetting(k, k === 'fps' ? Number(raw) : raw === 'true' ? true : raw === 'false' ? false : raw); app.windows.find('settings')?.render(); return; }
        if (e.target.closest('[data-clear]')) app.act('clear');
      };
    },
  });
}

export function openHelp(app) {
  const d = app.screens.dev, touch = d === 'touch', pad = d === 'pad';
  const line = (ico, head, text) => `<li>${icon(ico, 22)}<div><b>${head}</b><span>${text}</span></div></li>`;
  return app.windows.open({
    id: 'help', title: 'How to play', size: 'narrow', cls: 'gf-help',
    render(body) {
      body.innerHTML = `<ul class="gf-helplist">
        ${line('charge', 'Place', touch ? 'Pick a tool, then tap a part of the building.' : pad ? 'Pick a tool with LB / RB, move the pointer with the left stick, press A on a part.' : 'Pick a tool (1 to 4), then click a part of the building.')}
        ${line('detonate', 'Detonate', `${touch ? 'Press Detonate' : pad ? 'Press X' : 'Press Space'}. Tap a charge's tag first to give it a longer fuse.`)}
        ${line('cutter', 'Steel bends', 'A charge breaks brick, concrete and wood but only bends steel. A cutter slices one part through.')}
        ${line('rope', 'Ropes', 'Tie two things together (or a thing to the ground). Tap the rope\'s tag to pull it in, let it out or cut it.')}
        ${line('crane', 'Crane', `Tap the crane's tag, then hold Swing${touch ? '' : pad ? ' (d-pad)' : ' (A / D, W / S for the rope)'}. Crane time costs money.`)}
        ${line('frame', 'Look around', touch ? 'Drag to turn, pinch to zoom, drag with two fingers to move.' : pad ? 'Right stick turns, the triggers zoom. Driving a machine or on a crane, click the right stick to change the view.' : 'Drag to turn, scroll to zoom, right-drag to move. Driving a machine or on a crane, V (or the View button) changes the view.')}
        ${line('star', 'Stars', 'One for the job done. More for money left over.')}
      </ul>`;
    },
  });
}

/** Sandbox: pick any site. Everything is free and nothing is judged. */
export function openSites(app) {
  return app.windows.open({
    id: 'sites', title: 'Sandbox site', size: 'narrow', cls: 'gf-sites',
    render(body) {
      body.innerHTML = `<div class="gf-rows">${[...(app.sandboxSites || []), ...app.jobs].map((j, i) => `<button type="button" class="gf-row" data-site="${j.id}" aria-pressed="${app.sandbox === j.id}">${icon('sandbox', 20)}<span>${esc(j.name)}</span><em>${j.site.buildings.length} building${j.site.buildings.length > 1 ? 's' : ''}${j.site.cranes ? ', a crane' : ''}${j.site.vehicles ? `, ${j.site.vehicles.length === 1 ? 'a machine' : `${j.site.vehicles.length} machines`}` : ''}${j.tall ? `, ${Math.round(j.tall)} m tall` : ''}</em></button>`).join('')}</div>`;
      body.onclick = e => { const b = e.target.closest('[data-site]'); if (!b) return; app.windows.find('sites')?.close(); app.act('sandbox', { site: b.dataset.site }); };
    },
  });
}
