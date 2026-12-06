// The guest page's two "talk to Radley" cards (owner 2026-12-06: "a feedback tool so he can explain animation issues,
// he may also send a new zip"). Both go to games.radgh.com (rads-game-server api/src/guest.js):
//
//   feedback  POST /api/report/general, page 'guest-<token>', kind 'feedback'. It lands in the report inbox with the page's
//             live state (clip, moment, held item, toggles) and, if ticked, a picture of the stage (JPEG ≤ 400 kB, as
//             the in-game reports send). No account needed; a signed-in account names itself.
//   new zip   POST /api/art/submissions, project 'guest'. It needs a free games.radgh.com account (shared sign-in box,
//             QR sign-in from a phone). Only a .zip is taken; a .7z / .rar gets a friendly "zip it as a .zip" here, before
//             anything is sent (the server says the same). Radley approves it on the admin page.
import { account } from '../../shared/rgs-account.js';
import { openSignIn } from '../../shared/rgs-signin.js';

const PAGE = 'guest-' + (location.pathname.match(/guest\/([a-z0-9]{6,24})\//)?.[1] || '4u49q8dfs3');
const SIGN = { game: 'guest', gameName: 'the guest page' };
const MAX_ZIP = 10 * 1024 * 1024, MAX_SHOT = 400_000;
const $ = s => document.querySelector(s);

function h(tag, attrs = {}, ...kids) {
  const [t, ...cls] = tag.split('.'); const el = document.createElement(t || 'div'); if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'text') el.textContent = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v); }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k);
  return el;
}
const say = (el, text, kind = '') => { el.textContent = text; el.className = 'gm-msg' + (kind ? ' ' + kind : ''); };
const secs = n => `${(Math.round(n * 10) / 10).toFixed(1)} s`;

/** The stage as a JPEG data URL of at most 400 kB (smaller and plainer until it fits), or null. */
function picture(G) {
  try {
    const src = G.capture(), k = Math.min(1, 1280 / Math.max(src.width, src.height));
    const c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#171a22'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
    for (const [q, s] of [[0.8, 1], [0.6, 1], [0.6, 0.7], [0.45, 0.5]]) {
      let cv = c;
      if (s < 1) { cv = document.createElement('canvas'); cv.width = Math.round(c.width * s); cv.height = Math.round(c.height * s); cv.getContext('2d').drawImage(c, 0, 0, cv.width, cv.height); }
      const url = cv.toDataURL('image/jpeg', q);
      if (url.length <= MAX_SHOT) return url;
    }
  } catch { /* a lost canvas: send without */ }
  return null;
}
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }

/** Is this a .zip? null when it is, else the sentence to show. */
export function zipProblem(name, head) {
  const ext = (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
  const how = 'In Windows: select the files, right-click → Send to → Compressed (zipped) folder.';
  if (ext === '7z') return `That is a 7-Zip (.7z) file. Please zip it as a .zip instead. ${how}`;
  if (ext === 'rar') return `That is a RAR (.rar) file. Please zip it as a .zip instead. ${how}`;
  if (ext !== 'zip') return `Please send a .zip file (with your .glb inside). ${how}`;
  if (head && !(head[0] === 0x50 && head[1] === 0x4b)) return `That file is named .zip but isn't one. Please zip it again. ${how}`;
  return null;
}

export function setupSend(G) {
  const S = G.send = { sent: [], uploads: [] };
  // ---------------------------------------------------------------- feedback
  const form = $('#fb-form'), text = $('#fb-text'), msg = $('#fb-msg'), btn = $('#fb-send'), stateEl = $('#fb-state');
  const drawState = () => {
    const s = G.pageState();
    stateEl.replaceChildren('Sent with it: ', h('b', { text: s.clipLabel }), ` at ${secs(s.time)}`, s.clipSeconds ? ` of ${secs(s.clipSeconds)}` : '',
      ' · ', h('b', { text: s.weapon }), s.gripMoved ? ' · grip moved' : '', s.besideTabard ? ' · Tabard man beside' : '', s.skeleton ? ' · skeleton' : '',
      s.speed !== 1 ? ` · speed ${s.speed}×` : '', s.paused ? ' · paused' : '');
  };
  drawState(); setInterval(drawState, 500);
  for (const ev of ['focus', 'input']) text.addEventListener(ev, drawState);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const words = text.value.trim();
    if (!words) { say(msg, 'Write a few words first.', 'bad'); text.focus(); return; }
    btn.disabled = true; say(msg, 'Sending…');
    const state = G.pageState(); drawState();
    const body = { page: PAGE, kind: 'feedback', text: words, state, website: $('#fb-website').value,
      who: $('#fb-name').value.trim() || undefined, contact: $('#fb-contact').value.trim() || undefined,
      ua: navigator.userAgent, size: [innerWidth, innerHeight], from: location.pathname };
    if ($('#fb-shot').checked) body.shot = picture(G);
    try {
      const r = await account.call('/report/general', { method: 'POST', body });
      S.sent.push({ id: r.id, body }); S.last = body;
      say(msg, 'Thanks — sent to Radley.', 'ok'); text.value = '';
    } catch (x) { say(msg, x.message || 'Could not send. Try again in a minute.', 'bad'); S.error = x.code || x.message; }
    btn.disabled = false;
  });

  // ---------------------------------------------------------------- new version
  const box = $('#up-body');
  let file = null;
  async function draw() {
    const user = await account.user();
    $('#fb-who').hidden = !!user;           // signed in: the account says who it is
    if (!user) {
      box.replaceChildren(
        h('p.gm-hint', { id: 'up-why', text: 'Sending files needs a free games.radgh.com account (a username and password, no game needed), so only you can send to this page.' }),
        h('div.gm-row2', {},
          h('button.gm-btn.gm-btn-main', { type: 'button', id: 'up-signin', text: 'Sign in', onclick: () => openSignIn(SIGN) }),
          h('button.gm-btn', { type: 'button', id: 'up-signup', text: 'Create an account', onclick: () => openSignIn({ ...SIGN, mode: 'signup' }) })));
      return;
    }
    const input = h('input', { type: 'file', id: 'up-file', accept: '.zip,application/zip' });
    const name = h('p.gm-file', { id: 'up-name' });
    const note = h('textarea', { id: 'up-note', rows: 2, maxlength: 1000, placeholder: 'What did you change? (optional)', 'aria-label': 'What did you change' });
    const send = h('button.gm-btn.gm-btn-main', { type: 'button', id: 'up-send', text: 'Send the zip', disabled: true });
    const out = h('p.gm-msg', { id: 'up-msg', 'aria-live': 'polite' });
    const drop = h('label.gm-drop', { id: 'up-drop' }, input, h('b', { text: 'Choose your .zip' }), h('span', { text: 'or drop it here' }));
    const take = async f => {
      file = null; send.disabled = true; name.textContent = '';
      if (!f) return;
      const head = new Uint8Array(await f.slice(0, 4).arrayBuffer());
      const bad = zipProblem(f.name, head);
      if (bad) { say(out, bad, 'bad'); return; }
      if (f.size > MAX_ZIP) { say(out, `That zip is ${(f.size / 1e6).toFixed(1)} MB; the limit is 10 MB. Leave the .blend1 backups out, or send the .glb on its own.`, 'bad'); return; }
      file = f; name.textContent = `${f.name} · ${(f.size / 1e6).toFixed(2)} MB`; say(out, ''); send.disabled = false;
    };
    input.addEventListener('change', () => take(input.files[0]));
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files[0]); });
    send.addEventListener('click', async () => {
      if (!file) return;
      send.disabled = true; say(out, 'Sending…');
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const r = await account.call('/art/submissions', { method: 'POST', body: { project: 'guest', page: PAGE, note: note.value, zip: b64(bytes) } });
        S.uploads.push(r);
        const left = r.skipped?.ignored?.length ? ` (${r.skipped.ignored.length} other file${r.skipped.ignored.length === 1 ? '' : 's'} left out)` : '';
        say(out, `Thanks — Radley will load it in. Got ${r.files.length} file${r.files.length === 1 ? '' : 's'}${left}.`, 'ok');
        file = null; name.textContent = ''; input.value = ''; note.value = '';
      } catch (x) { say(out, x.message || 'Could not send. Try again in a minute.', 'bad'); S.error = x.code || x.message; send.disabled = false; }
    });
    box.replaceChildren(h('p.gm-signed', { text: `Signed in as ${user.username || user.name}.` }), drop, name, note, send, out);
  }
  account.onChange(() => draw());
  draw().then(() => { S.ready = true; });
}
