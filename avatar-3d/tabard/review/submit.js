// Tabard art review: "Send to the owner" (games.radgh.com accounts, shared/rgs-account.js). Signed in, an artist sends
// the changed files of the zip he dropped (plus the kit's manifest) with a note and how to credit him; his sends and
// their status / the owner's comment are listed. Signed out, the page still compares locally.
// The server (rads-game-server api/src/art.js) keeps only files that differ from the kit and that he has not sent
// before. The owner opens a send here with ?submission=<id> (admin only): loadSubmission builds a compare source.
import { account } from '../../../shared/rgs-account.js';
import { openSignIn, accountButton } from '../../../shared/rgs-signin.js';
import { writeZip } from '../js/zip.js';

const GAME = 'tabard-review', GAME_NAME = 'Tabard art review';
const GITHUB = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
export const validGithub = s => GITHUB.test(s);
const MAX_ZIP = 10 * 1024 * 1024;
const STATUS = { pending: 'Waiting for the owner', approved: 'Approved', rejected: 'Not used' };

function h(tag, attrs = {}, ...kids) {
  const [t, ...cls] = tag.split('.'); const el = document.createElement(t || 'div'); if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'text') el.textContent = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v); }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k);
  return el;
}
function b64(u8) {
  let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
const when = v => new Date(v).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Binary GET from the API with the same sign-in as account.call (cookie on the real host, Bearer token elsewhere). */
async function rawGet(p) {
  const headers = {};
  try { const raw = localStorage.getItem('rgs.session'); if (raw) { let t = raw; try { t = JSON.parse(raw).access_token || raw; } catch { /* plain */ } headers.authorization = `Bearer ${t}`; } } catch { /* private mode */ }
  const r = await fetch(account.api + p, { headers, credentials: 'include' });
  if (!r.ok) throw new Error(`Could not load a file (${r.status})`);
  return new Uint8Array(await r.arrayBuffer());
}

/**
 * The send card + the "your sends" list.
 *   nav: where the account button goes; listSlot: the list under the drop box; cardSlot: the card in the side panel
 *   getZip(): { name, bytes, changes } of what to send (the page builds a small zip of the changed files), or null
 */
export function setupSubmit({ nav, listSlot, cardSlot, getZip }) {
  const S = window.__review ? (window.__review.submit = {}) : {};
  nav.prepend(accountButton({ game: GAME, gameName: GAME_NAME, onChange: () => draw() }));
  const card = h('div.tb-card.rv-send', { id: 'send-card' });
  const list = h('div.rv-sends', { id: 'my-sends' });
  cardSlot.replaceChildren(card); listSlot.replaceChildren(list);
  let credit = null, user = null;

  async function draw() {
    user = await account.user();
    S.user = user?.username || null;
    if (!user) {
      // shown before any zip is dropped (the send card only appears with a result): how to get an account, no game needed
      list.replaceChildren(h('p.tb-note', { id: 'account-hint' }, 'To send changes to the owner you need a free games.radgh.com account (no game needed). ',
        h('button.tb-chip', { type: 'button', id: 'hint-signup', text: 'Create an account', onclick: () => openSignIn({ game: GAME, gameName: GAME_NAME, mode: 'signup' }) }), ' ',
        h('button.tb-chip', { type: 'button', id: 'hint-signin', text: 'Sign in', onclick: () => openSignIn({ game: GAME, gameName: GAME_NAME }) })));
      card.replaceChildren(h('h2', { text: 'Send to the owner' }),
        h('p.tb-note', { text: 'Sign in to send your changes to the owner for review. No account yet? Make one here in a minute: just a username and password, no game needed (an email is optional). Comparing works without an account.' }),
        h('div.tb-chips', {},
          h('button.tb-chip', { type: 'button', id: 'send-signup', text: 'Create an account', onclick: () => openSignIn({ game: GAME, gameName: GAME_NAME, mode: 'signup' }) }),
          h('button.tb-chip', { type: 'button', id: 'send-signin', text: 'Sign in', onclick: () => openSignIn({ game: GAME, gameName: GAME_NAME }) })),
        h('p.tb-note', {}, 'Or use the account page: ', h('a', { href: 'https://games.radgh.com/account/', target: '_blank', rel: 'noopener', text: 'games.radgh.com/account' }), '.'));
      return;
    }
    if (!credit) {
      try { credit = await account.call('/art/credit'); }
      catch (e) {
        if (e.status === 404) {   // a server without art submissions yet (not deployed): say so, the page still compares
          S.off = true; list.replaceChildren();
          card.replaceChildren(h('h2', { text: 'Send to the owner' }),
            h('p.tb-note', { id: 'send-off', text: "Sending from this page isn't switched on yet. Please send your zip to the owner the way you got the kit." }));
          return;
        }
        credit = { name: user.username || '', github: null, public: true };
      }
    }
    drawCard(); drawList();
  }

  function drawCard() {
    const z = getZip();
    const note = h('textarea', { id: 'send-note', rows: 3, maxlength: 1000, placeholder: 'What did you change? (optional)', 'aria-label': 'Note for the owner' });
    const name = h('input', { id: 'credit-name', type: 'text', maxlength: 60, value: credit.name || user.username || '', 'aria-label': 'Credit me as' });
    const gh = h('input', { id: 'credit-github', type: 'text', maxlength: 39, value: credit.github || '', placeholder: 'optional', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'GitHub username' });
    const pub = h('input', { id: 'credit-public', type: 'checkbox', checked: credit.public !== false });
    const ghNote = h('span.rv-hint', { text: 'Your commits will show under your GitHub profile. Your email is never used.' });
    gh.addEventListener('input', () => { const v = gh.value.trim().replace(/^@/, ''); ghNote.textContent = !v || validGithub(v) ? 'Your commits will show under your GitHub profile. Your email is never used.' : 'Letters, numbers and single hyphens, up to 39.'; ghNote.classList.toggle('rv-bad', !!v && !validGithub(v)); });
    const msg = h('p.tb-note', { id: 'send-msg', 'aria-live': 'polite' });
    const btn = h('button.tb-chip.on', { type: 'button', id: 'send-btn', text: 'Send to the owner', disabled: !z });
    btn.addEventListener('click', async () => {
      const zz = getZip(); if (!zz) return;
      const ghv = gh.value.trim().replace(/^@/, '');
      if (ghv && !validGithub(ghv)) { msg.textContent = 'Fix the GitHub username first (or leave it empty).'; return; }
      if (zz.bytes.length > MAX_ZIP) { msg.textContent = `The changed files come to ${(zz.bytes.length / 1e6).toFixed(1)} MB; the limit is 10 MB. Send them in two parts.`; return; }
      btn.disabled = true; msg.textContent = 'Sending…';
      const c = { name: name.value.trim(), github: ghv || null, public: pub.checked };
      try {
        const r = await account.call('/art/submissions', { method: 'POST', body: { project: 'tabard', note: note.value, credit: c, zip: b64(zz.bytes) } });
        credit = r.credit || c; S.last = r;
        const sk = r.skipped || {};
        msg.textContent = `Sent (number ${r.id}): ${r.files.length} changed file${r.files.length === 1 ? '' : 's'} kept`
          + (sk.repeat?.length ? `, ${sk.repeat.length} you already sent left out` : '') + '. The owner will look at it.';
        drawList();
      } catch (e) { msg.textContent = e.message; S.error = e.code || e.message; }
      btn.disabled = false;
    });
    card.replaceChildren(h('h2', { text: 'Send to the owner' }),
      h('p.tb-note', { text: z ? `Sends only the ${z.changes} changed file${z.changes === 1 ? '' : 's'} from your zip (${(z.bytes.length / 1e6).toFixed(1)} MB) and the kit list. Files you already sent are skipped.` : 'Drop your zip first; then you can send its changed files here.' }),
      h('label.rv-field', {}, h('span', { text: 'Note' }), note),
      h('details.rv-credit', { open: !credit.saved },
        h('summary', { text: `Credit: ${credit.public === false ? 'Anonymous artist' : (credit.name || user.username)}${credit.github ? ` (GitHub ${credit.github})` : ''}` }),
        h('label.rv-field', {}, h('span', { text: 'Credit me as' }), name),
        h('label.rv-field', {}, h('span', { text: 'GitHub username' }), gh), ghNote,
        h('label.rv-check', {}, pub, h('span', { text: "I'm happy to be credited publicly" }))),
      h('div.tb-chips', {}, btn), msg);
  }

  async function drawList() {
    let r; try { r = await account.call('/art/submissions'); } catch (e) { list.replaceChildren(h('p.tb-note', { text: e.message })); return; }
    S.sends = r.submissions;
    if (!r.submissions.length) { list.replaceChildren(); return; }
    list.replaceChildren(h('h3', { text: 'Your sends' }), h('ul', {}, r.submissions.map(s => h('li.rv-sendrow', { 'data-id': s.id },
      h('span.rv-badge' + (s.status === 'approved' ? '.added' : s.status === 'rejected' ? '.warn' : ''), { text: STATUS[s.status] || s.status }),
      h('span', { text: `#${s.id} · ${when(s.created_at)} · ${s.files} file${s.files === 1 ? '' : 's'}${s.note ? ' · ' + s.note.slice(0, 60) : ''}` }),
      s.review_comment ? h('span.rv-comment', { text: `Owner: ${s.review_comment}` }) : null))));
  }

  account.onChange(() => { credit = null; draw(); });
  draw();
  return { refresh: () => draw() };
}

/** A zip of only the changed files + the manifest (what gets sent; the server checks again by sha1). */
export function changedZip(report, rootName) {
  const enc = new TextEncoder();
  const ch = report.changes.filter(c => c.status === 'changed');
  if (!ch.length) return null;
  const files = ch.map(c => ({ name: `${rootName}/${c.path}`, data: c.bytes, store: true }));
  files.push({ name: `${rootName}/manifest.json`, data: enc.encode(JSON.stringify(report.manifest)) });
  return { bytes: writeZip(files), changes: ch.length };
}

/** The owner opens a send from the admin page: its files from the server, as a compare source. */
export async function loadSubmission(id) {
  const s = await account.call(`/admin/art/${encodeURIComponent(id)}`);
  const files = new Map();
  for (const f of s.files) files.set(f.path, { size: f.bytes, bytes: () => rawGet(`/admin/art/blob/${f.sha1}`) });
  return { name: `send #${s.id} from ${s.who}`, files, manifest: s.manifest, submission: s };
}

/** Approve / reject from the compare page (owner). */
export async function reviewSubmission(id, status, comment) {
  return account.call(`/admin/art/${encodeURIComponent(id)}`, { method: 'POST', body: { status, comment } });
}
