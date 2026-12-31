// Report a bug (PLAN §3.23, in ☰ only): a text box + a picture of the screen + where you are in the game (screen, farm
// code, day and time, weather, position, device, build, the last 20 log lines). Saved on this device BEFORE sending;
// every try gives up after 8 s so it never hangs (lessons rule 66). The picture, the sending and the waiting list are the
// UI Kit's reporter (uikit/js/report.js); its own copy read the 3D view too late and sent black pictures (rule 121).
// (The RGS API must list `larkfield` in REPORT_GAMES before go-live — tools/go-live.sh checks it.)
import { openWin, esc } from './kit.js';
import { glyph } from './icons.js';
import { registerWindow } from './index.js';
import { createReporter } from '../../../../../uikit/js/report.js';

// on the LAN: the dev server's inbox (tools/serve.mjs POST /api/inbox/<name>); anywhere else: games.radgh.com's rgs-api
const LAN = typeof location !== 'undefined' && /^(localhost|127\.|192\.168\.|10\.|100\.)/.test(location.hostname);
const ROUTE = LAN ? new URL('../../../../../api/inbox/larkfield-report', import.meta.url).href : 'https://games.radgh.com/api/report/larkfield';
const reporter = createReporter({ game: 'larkfield', routes: [ROUTE] });

const NO_SHOT = 'Where you are in the game goes with it.';
function openReport(ui) {
  let shot = null; const picture = reporter.shoot().catch(() => null).then(s => { shot = s; const n = document.querySelector('.lf-rep-note'); if (n && !s) n.textContent = NO_SHOT; });
  return openWin({
    id: 'report', title: 'Report a bug', size: 'narrow', cls: 'lf-rep',
    render(body) {
      body.innerHTML = `<label class="lf-rep-label" for="lf-rep-text">What went wrong, or what would you like?</label>
        <textarea id="lf-rep-text" class="lf-rep-text" rows="6" maxlength="4000" placeholder="Plain words are perfect."></textarea>
        <p class="lf-dim lf-rep-note">A picture of your screen and where you are in the game go with it.</p>
        <p class="lf-rep-msg" role="status"></p>`;
      setTimeout(() => body.querySelector('textarea')?.focus(), 40);
    },
    foot(f, win) {
      f.innerHTML = `<button type="button" class="lf-b is-ghost" data-cancel>Cancel</button><button type="button" class="lf-b is-main" data-send>${glyph('next', 18)}<span>Send</span></button>`;
      f.querySelector('[data-cancel]').onclick = () => win.close();
      f.querySelector('[data-send]').onclick = async e => {
        const ta = win.body.querySelector('textarea'), msg = win.body.querySelector('.lf-rep-msg');
        if (!ta.value.trim()) { msg.textContent = 'Write a few words first.'; ta.focus(); return; }
        e.currentTarget.disabled = true; msg.textContent = 'Sending…';
        await picture;
        const ok = await sendReport({ kind: 'bug', text: ta.value.trim(), shot, ...reportContext(ui) });
        msg.textContent = ok ? 'Sent, thank you.' : "Saved on this device. We'll send it when the game can reach the server.";
        setTimeout(() => win.close(), 1500);
      };
    },
  });
}

/** Where the player is: everything a bug report needs to be found again. */
export function reportContext(ui) {
  const v = ui.state.v;
  return { page: 'larkfield', at: new Date().toISOString(), screen: ui.current(), farm: v.farm?.id || null, code: v.code || null,
    clock: v.clock || null, weather: v.weather?.kind || null, pos: v.me?.pos || null, place: v.me?.place || null,
    size: [innerWidth, innerHeight], ua: navigator.userAgent, device: ui.inputState?.device || null, build: ui.build || null,
    log: (v.log || []).slice(0, 20).map(e => e.text), perf: ui.perf?.() ?? null };
}

/** Keep it on the device, then try to send it and anything older still waiting. True when all went. */
export const sendReport = rep => reporter.send(rep);
registerWindow('report', openReport);
export { esc };
