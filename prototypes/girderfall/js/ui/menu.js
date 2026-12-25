// Girderfall windows: the ☰ menu, Settings, How to play and the Sandbox site list (UI Kit windows in the game's theme).
// Report a bug and Send a lag report are the kit's own windows; What's new and Credits are the shared ones.
import { icon } from './icons.js';
import { SETTING_CHOICES } from '../save.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAMES = {
  sound: { off: 'Off', soft: 'Soft', full: 'Full' },
  quality: { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High' },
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

export function openSettings(app) {
  const seg = (key, values) => `<div class="gf-seg" role="group">${values.map(v => `<button type="button" data-set="${key}" data-v="${v}" aria-pressed="${String(app.save.settings[key]) === String(v)}">${NAMES[key][v]}</button>`).join('')}</div>`;
  return app.windows.open({
    id: 'settings', title: 'Settings', size: 'narrow', cls: 'gf-settings',
    render(body) {
      const s = app.save.settings, q = app.view.quality;
      body.innerHTML = `
        <section class="gf-set"><h3>Sound</h3>${seg('sound', SETTING_CHOICES.sound)}</section>
        <section class="gf-set"><h3>Picture quality</h3>${seg('quality', SETTING_CHOICES.quality)}<p class="uk-dim">${s.quality === 'auto' ? `Auto is using ${NAMES.quality[q]} on this device. ` : ''}${QUALITY_NOTES[q]}</p></section>
        <section class="gf-set"><h3>Frames a second</h3>${seg('fps', SETTING_CHOICES.fps)}</section>
        <section class="gf-set"><h3>Camera shake</h3>${seg('shake', [false, true])}</section>
        <section class="gf-set"><h3>Slow-motion replay after a job</h3>${seg('replay', [false, true])}</section>
        <section class="gf-set gf-set-end"><button type="button" class="uk-btn uk-ghost" data-clear>Clear progress</button></section>`;
      body.onclick = e => {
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
