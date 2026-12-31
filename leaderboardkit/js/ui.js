// Leaderboard Kit — the screens around the board: the corner prompt that asks once, the name window, the Settings part and
// Privacy & data. attachUi() wires them to a leaderboard (kit.js) and a game's UI Kit windows.
//
//   const ui = attachUi(lb, { windows, icon, toast, signIn, place: 'bottom-right', tick });   place: 'inline' = in the host's own flow
//   ui.openBoard({ id, nav, measures, columns, device, ... })   the board screen (screen.js)
//   ui.mountSettings(el)                                          the Settings part, inside the game's Settings window
//   ui.openPrivacy()                                              Privacy & data
//   ui.ask()                                                      show the prompt now (lb.submit calls it on the first held run)
//   canShow: () => bool   the prompt waits until true (e.g. no window open, so it is not hidden behind one)
//   hint: () => text      a small line on the prompt (e.g. for a controller in play, where menus are not walked:
//                         "Controller: join any time from ☰ → Settings")
//
// The prompt is a small card in a corner (not a window, nothing behind it is blocked, no browser popup): "Join the
// leaderboard?" with Join and Not now, and "What's shared". It is shown once per game on this device (lessons: no
// browser popups, nothing that stops play). Join asks for a name when the player is not signed in and has none.
import { ask as askDialog } from '../../shared/dialog.js';
import { openSignIn } from '../../shared/rgs-signin.js';
import { iconWith } from './icons.js';
import { openBoardScreen } from './screen.js';
import { esc } from '../../shared/esc.js';

export const PRIVACY_URL = 'https://games.radgh.com/privacy/';
// 'inline' (2026-12-28, Far Wilds C4): no corner of its own — the card stands in the host's flow, so a game whose corner
// feed owns placement (achievement cards, messages) stacks it in one column with the rest instead of on top of them
const PLACES = ['bottom-right', 'bottom-left', 'top-right', 'top-left', 'inline'];

/** Load the kit's stylesheet once (a game may also link css/leaderboard.css itself). */
export function loadKitCss(doc = globalThis.document) {
  if (!doc || doc.querySelector('link[data-lb-css]')) return;
  const l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../css/leaderboard.css', import.meta.url).href; l.dataset.lbCss = '1'; doc.head.append(l);
}

/** How long the join card must have been on screen and uncovered before it counts as asked (2026-12-28). */
export const SEEN_MS = 3000;
const TICK_MS = 250;
/** Pure: time seen, counted only while visible; done once it reaches need. (Tested: leaderboardkit/tests/kit.test.mjs) */
export function seenClock(need = SEEN_MS) {
  let t = 0, done = false;
  return { tick(dt, visible) { if (!done && visible) { t += dt; if (t >= need) done = true; } return done; }, get seen() { return t; }, get done() { return done; } };
}
/** A UI Kit window (or its shade) is open? */
const windowOpen = (doc = globalThis.document) => !!doc?.querySelector?.('.uk-shade, .uk-win');
/** Nothing is drawn over the card's middle (a game's own overlay, a dialog)? */
function uncovered(el) {
  const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false;
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 24));
  return !!hit && (hit === el || el.contains(hit));
}

export function attachUi(lb, { windows, icon: gameIcon = null, hasIcon = null, toast = null, signIn = null, place = 'bottom-right', tick = null, host = null, promptDelay = 900, canShow = null, hint = null } = {}) {
  loadKitCss();
  const icon = iconWith(gameIcon, hasIcon);
  const say = (text, kind) => { if (toast) toast(text, kind); };
  let promptEl = null;

  const ui = {
    windows, icon, tick, place,
    signIn: () => (signIn ? signIn() : openSignIn({ game: lb.game, gameName: lb.gameName })),

    /** The name window: typed once, checked by the server. Resolves the name, or null for Not now. */
    askName({ now = lb.name, why = '' } = {}) {
      return new Promise(resolve => {
        let done = false;
        const finish = v => { if (done) return; done = true; windows.find('lb-name')?.close(); resolve(v); };
        const w = windows.open({
          id: 'lb-name', title: 'Your name on the leaderboard', size: 'narrow', cls: 'lb-name-win', onClose: () => finish(null),
          render(body) {
            body.innerHTML = `<form class="lb-form" novalidate>
              <p>${esc(why || 'Shown next to your runs. 3 to 20 letters or numbers; kept on this device.')}</p>
              <input class="uk-input lb-input" name="name" type="text" maxlength="20" autocomplete="nickname" spellcheck="false" value="${esc(now)}" aria-label="Your name" placeholder="Your name">
              <p class="lb-err" role="alert" aria-live="polite"></p>
              <div class="lb-btns lb-end"><button type="button" class="lb-mid" data-cancel>${icon('x', 18)}<span>Not now</span></button><button type="submit" class="lb-mid lb-on">${icon('check', 18)}<span>Save</span></button></div>
              <p class="lb-note">${icon('verified', 15)} Signed-in players use their account name and get the verified mark.</p></form>`;
            const form = body.querySelector('form'), input = body.querySelector('input'), err = body.querySelector('.lb-err');
            body.querySelector('[data-cancel]').onclick = () => finish(null);
            form.onsubmit = async ev => {
              ev.preventDefault(); const save = form.querySelector('[type="submit"]'); save.disabled = true; err.textContent = 'Checking…';
              const c = await lb.rename(input.value); save.disabled = false;
              if (!c.ok) { err.textContent = c.message; input.focus(); return; }
              err.textContent = ''; finish(c.name);
            };
            setTimeout(() => input.focus(), 60);
          },
        });
        if (!w) finish(null);
      });
    },

    /** After joining: say what happened (runs kept on the device went up). */
    joined(r) {
      if (!r?.ok) return;
      say(r.sent ? `You're on the leaderboard: ${r.sent === 1 ? 'your run went up' : `${r.sent} runs went up`}.` : r.waiting ? "You're on the leaderboard: your runs go up when it can be reached." : "You're on the leaderboard: your next runs go up.", 'good');
    },

    /** The corner prompt (once per game on this device). (2026-12-28, owner: "be sure people see that prompt at least
     *  once, even if they previously had an account") It counts as asked only once it has really been seen: on screen,
     *  uncovered (no window or shade over it), for SEEN_MS in all — or answered. Taken away sooner (hidePrompt, a run
     *  starting) or never uncovered, it asks again next time. It waits while any window is open, on top of canShow. */
    ask({ force = false } = {}) {
      if (!force && !lb.shouldAsk()) return null;
      if (promptEl && !promptEl.dataset.gone) return promptEl;
      const el = promptEl = document.createElement('aside');
      el.className = `lb-prompt lb-at-${PLACES.includes(ui.place) ? ui.place : 'bottom-right'}`;
      el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Join the leaderboard');
      el.innerHTML = `<div class="lb-prompt-top">${icon('trophy', 22)}<div><b>Join the leaderboard?</b><span data-lb-who>Show your best runs with a name you pick. Nothing is shared unless you join.</span></div></div>
        ${(h => (h ? `<p class="lb-prompt-hint">${esc(h)}</p>` : ''))(typeof hint === 'function' ? hint() : hint)}
        <div class="lb-prompt-btns"><button type="button" class="lb-link" data-lb-p="privacy">What's shared</button><span></span><button type="button" class="lb-mini" data-lb-p="no">Not now</button><button type="button" class="lb-mini lb-on" data-lb-p="join">${icon('check', 15)}Join</button></div>`;
      // (2026-12-31, owner: "does not seem to recognize I am signed in") a signed-in player is asked under their account name
      lb.user().then(u => { const who = u && (u.username || u.name), at = el.querySelector('[data-lb-who]'); if (who && at) at.innerHTML = `Signed in as <b>${esc(who)}</b>: your best runs show under that name with the verified mark. Nothing is shared unless you join.`; }).catch(() => {});
      const clock = seenClock();
      let watch = null;
      const gone = () => { el.dataset.gone = '1'; clearInterval(watch); if (promptEl === el) promptEl = null; };
      const close = () => { gone(); el.classList.add('lb-out'); setTimeout(() => el.remove(), 260); };
      el._lbClose = close;
      el.addEventListener('click', async e => {
        const b = e.target.closest('button[data-lb-p]'); if (!b) return;
        tick?.();
        if (b.dataset.lbP === 'privacy') { ui.openPrivacy(); return; }
        if (b.dataset.lbP === 'no') { lb.decline(); close(); say('Not on the leaderboard. Join any time from the leaderboard or Settings.'); return; }
        el.querySelectorAll('button').forEach(x => { x.disabled = true; });
        const r = await lb.join({ from: 'prompt' });
        if (r.ok) { clearInterval(watch); el.classList.add('lb-done'); el.querySelector('.lb-prompt-top span').textContent = r.sent ? `You're on it: ${r.sent === 1 ? 'your run went up' : `${r.sent} runs went up`}.` : "You're on it: your runs go up from now on."; el.querySelector('.lb-prompt-btns').remove(); setTimeout(close, 2600); ui.joined(r); }
        else el.querySelectorAll('button').forEach(x => { x.disabled = false; });
      });
      const show = () => {
        if (el.dataset.gone || (!force && !lb.shouldAsk())) { gone(); return; }
        if (windowOpen() || (canShow && !canShow())) { setTimeout(show, 500); return; }
        (host || document.body).append(el); requestAnimationFrame(() => el.classList.add('lb-in'));
        // seen: counted only while it is on screen and nothing covers it (a window's shade sits above it)
        watch = setInterval(() => {
          if (el.dataset.gone || !el.isConnected) { clearInterval(watch); return; }
          if (clock.tick(TICK_MS, el.classList.contains('lb-in') && !windowOpen() && uncovered(el))) { lb.markAsked(); clearInterval(watch); }
        }, TICK_MS);
      };
      setTimeout(show, promptDelay);
      return el;
    },
    /** Take the prompt away (a run starts, the game leaves the result screen). The answer is not changed; if it had not
     *  been seen long enough, it asks again next time. */
    hidePrompt() { const el = promptEl; if (!el) return; if (el._lbClose) el._lbClose(); else { el.classList.add('lb-out'); setTimeout(() => el.remove(), 260); promptEl = null; } },
    /** (2026-12-28) Offer the prompt at a calm moment on start: once the kit is ready (a player from before is known),
     *  after `delay` ms, the first time calm() says so (a title or menu, no window, nothing happening), if it should still
     *  ask — a signed-in player on a new device sees it without first setting a best. → a promise of the card | null */
    offer({ calm = () => true, delay = 4000, every = 1000, until = 10 * 60 * 1000 } = {}) {
      return lb.ready.then(() => new Promise(resolve => {
        const t0 = Date.now();
        const tryNow = () => {
          if (!lb.shouldAsk() || Date.now() - t0 > until) { resolve(null); return; }
          let ok = false; try { ok = !windowOpen() && !!calm(); } catch { ok = false; }
          if (ok) resolve(ui.ask()); else setTimeout(tryNow, every);
        };
        setTimeout(tryNow, delay);
      }));
    },

    /** Privacy & data: what is shared, what stays on the device, and the buttons to leave and remove. */
    openPrivacy() {
      return windows.open({
        id: 'lb-privacy', title: 'Privacy & data', size: 'narrow', cls: 'lb-privacy',
        render(body) {
          body.innerHTML = privacyHtml(lb, icon);
          ui.mountSettings(body.querySelector('.lb-set-wrap'), { privacyLink: false });
        },
      });
    },

    /** The Settings part: join / leave, the public name, remove my scores, Privacy & data. Redraws itself on changes. */
    mountSettings(el, { privacyLink = true } = {}) {
      if (!el) return;
      el.classList.add('lb-set');
      let busy = '';
      const draw = async () => {
        const u = await lb.user(), waiting = lb.pending().length, j = lb.joined;
        if (!el.isConnected && el.dataset.lbDrawn) { off(); return; }
        el.dataset.lbDrawn = '1';
        const status = j ? (lb.consent.from === 'before' ? 'Your runs go up (you were on it before joining became a choice).' : 'Your runs go up under your name.')
          : lb.state === 'unset' ? 'Not joined. Your runs stay on this device.' : 'Off. Your runs stay on this device.';
        el.innerHTML = `<h3>Leaderboard</h3>
          <div class="lb-set-row"><span><b>On the leaderboard</b><small>${esc(status)}${!j && waiting ? ` ${waiting === 1 ? 'One run is' : `${waiting} runs are`} waiting to go up if you join.` : ''}</small></span>
            <button type="button" class="lb-switch" role="switch" aria-checked="${j}" data-lb-s="toggle" ${busy ? 'disabled' : ''}><i></i><span>${j ? 'On' : 'Off'}</span></button></div>
          <div class="lb-set-row"><span><b>Public name</b><small>${u ? `Signed in as <b>${esc(u.username || u.name)}</b> (the verified mark)` : lb.name ? esc(lb.name) : 'None yet: you pick one when you join'}</small></span>
            ${u ? '' : `<span class="lb-btns">${lb.name ? `<button type="button" class="lb-mini" data-lb-s="rename">${icon('pencil', 15)}Change</button>` : ''}<button type="button" class="lb-mini" data-lb-s="signin">${icon('verified', 15)}Sign in</button></span>`}</div>
          <div class="lb-set-row"><span><b>Your scores</b><small>Take every run of yours off this game's leaderboard${u ? ' (this device and your account)' : ''}.</small></span>
            <button type="button" class="lb-mini lb-danger" data-lb-s="forget" ${busy ? 'disabled' : ''}>${icon('trash', 15)}${busy === 'forget' ? 'Removing…' : 'Remove my scores'}</button></div>
          ${privacyLink ? `<button type="button" class="lb-link lb-set-more" data-lb-s="privacy">${icon('shield', 15)}Privacy & data</button>` : ''}`;
      };
      el.onclick = async e => {
        const b = e.target.closest('button[data-lb-s]'); if (!b || b.disabled) return;
        tick?.();
        switch (b.dataset.lbS) {
          case 'toggle':
            if (lb.joined) { lb.leave(); say('Off the leaderboard: new runs stay on this device. Your runs already up stay until you remove them.'); }
            else { busy = 'join'; draw(); const r = await lb.join({ from: 'settings' }); busy = ''; ui.joined(r); }
            draw(); return;
          case 'rename': await ui.askName({ now: lb.name }); draw(); return;
          case 'signin': { const u = await ui.signIn(); if (u) await lb.signedIn(); draw(); return; }
          case 'privacy': ui.openPrivacy(); return;
          case 'forget': {
            const ok = await askDialog({ title: 'Remove my scores?', text: `Every run of yours comes off ${lb.gameName}'s leaderboard, and you leave it (join again any time). Your saves and the runs on This device stay.`, ok: 'Remove', cancel: 'Keep them', danger: true });
            if (!ok) return;
            busy = 'forget'; draw();
            try { const r = await lb.forget(); say(r.removed ? 'Your scores are off the leaderboard.' : 'Nothing of yours was on the leaderboard. You have left it.', 'good'); }
            catch (err) { say(err.code === 'network' ? "Couldn't reach the leaderboard. Try again when you're online." : err.message || 'That did not work. Try again later.', 'bad'); }
            busy = ''; draw(); return;
          }
          default:
        }
      };
      const off = lb.onChange(() => { if (el.isConnected) draw(); else off(); });
      draw();
    },

    /** The board screen (screen.js) with this UI. */
    openBoard: opts => openBoardScreen(lb, ui, opts),
  };
  lb.ui = ui;
  return ui;
}

/** Privacy & data, in plain words (the full page: games.radgh.com/privacy/). */
export function privacyHtml(lb, icon) {
  const item = (ico, head, text) => `<li>${icon(ico, 20)}<div><b>${head}</b><span>${text}</span></div></li>`;
  return `<ul class="lb-plist">
      ${item('board', 'The leaderboard', `Only if you join: the name you pick (or your account name with the verified mark), your best runs' numbers and the day. Everyone can see these. ${lb.joined ? 'You have joined.' : 'You have not joined, so nothing is shared.'}`)}
      ${item('device', 'On this device', 'Your saves, settings, a random leaderboard id and any runs waiting to be sent are kept in this browser. They never leave it unless you join the leaderboard or sign in.')}
      ${item('shield', 'No tracking', 'No ads, no tracking cookies, nothing that follows you to other sites. The only cookie is the sign-in one, and only if you sign in.')}
      ${item('info', 'Bug reports', 'Only when you send one: your words, the picture, the game\'s numbers and your browser and screen size.')}
      ${item('trash', 'Take it back', 'Leave the leaderboard or remove your scores below at any time. To delete an account, ask through Send feedback on games.radgh.com.')}
    </ul>
    <div class="lb-set-wrap"></div>
    <p class="lb-note"><a href="${PRIVACY_URL}" target="_blank" rel="noopener">The full privacy page</a> on games.radgh.com.</p>`;
}
