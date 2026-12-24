// Chimneylight windows: the menu and Settings (UI Kit windows in the game's look). Report a bug and Send a lag report
// are the kit's own windows; What's new and Credits are the shared ones.
import { icon } from './icons.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const VOLUME = ['Off', 'Low', 'Medium', 'Full'];

export function openMenu(app) {
  const inPlay = app.mode === 'play';
  const row = (act, ico, label, extra = '') => `<button type="button" class="cl-row" data-act="${act}">${icon(ico)}<span>${esc(label)}</span>${extra}</button>`;
  return app.windows.open({
    id: 'menu', title: inPlay ? 'Paused' : 'Menu', size: 'narrow', cls: 'cl-menu-win',
    render(body) {
      const mute = app.save.settings.mute;
      body.innerHTML = `<div class="cl-rows">
        ${inPlay ? row('resume', 'resume', 'Keep flying') + row('restart', 'again', 'Start this village again') : ''}
        ${app.mode !== 'map' ? row('map', 'map', 'Villages') : ''}
        ${row('settings', 'settings', 'Settings')}
        ${row('mute', mute ? 'quiet' : 'sound', mute ? 'Sound is off' : 'Sound is on', `<em class="cl-row-note">${mute ? 'Turn on' : 'Turn off'}</em>`)}
        ${row('news', 'news', "What's new", `<i class="cl-dot" ${app.unread > 0 ? '' : 'hidden'}></i>`)}
        ${row('credits', 'credits', 'Credits')}
        <div class="cl-row-pair">${row('report', 'bug', 'Report a bug')}${row('lag', 'gauge', 'Send a lag report')}</div>
        ${app.mode !== 'title' ? row('title', 'home', 'Back to the title') : ''}
      </div>`;
      body.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.dataset.act;
        if (['resume', 'restart', 'map', 'title'].includes(act)) app.windows.find('menu')?.close();
        if (act !== 'resume') app.act(act);
        if (act === 'mute') app.windows.find('menu')?.render();
      };
    },
  });
}

export function openSettings(app) {
  const seg = (key, labels) => `<div class="cl-seg" role="group">${labels.map((l, v) => `<button type="button" data-set="${key}" data-v="${v}" aria-pressed="${Number(app.save.settings[key]) === v}">${l}</button>`).join('')}</div>`;
  return app.windows.open({
    id: 'settings', title: 'Settings', size: 'narrow', cls: 'cl-settings',
    render(body) {
      body.innerHTML = `
        <section class="cl-set"><h3>Music</h3>${seg('music', VOLUME)}</section>
        <section class="cl-set"><h3>Sound</h3>${seg('sound', VOLUME)}</section>
        <section class="cl-set"><h3>Aim line</h3>${seg('aim', ['Off', 'On'])}<p class="uk-dim">The dotted line that shows where a gift will fall.</p></section>
        <section class="cl-set"><h3>Screen shake</h3>${seg('shake', ['Off', 'On'])}</section>
        <section class="cl-set cl-set-end"><button type="button" class="uk-btn uk-ghost" data-clear>Clear progress</button></section>`;
      body.onclick = e => {
        const b = e.target.closest('[data-set]');
        if (b) { const k = b.dataset.set, v = Number(b.dataset.v); app.setSetting(k, k === 'aim' || k === 'shake' ? v === 1 : v); app.windows.find('settings')?.render(); return; }
        if (e.target.closest('[data-clear]')) app.act('clear');
      };
    },
  });
}
