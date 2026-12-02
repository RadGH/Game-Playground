// Report a bug (PLAN §3.23, in ☰ only): a text box + a picture of the screen + where you are in the game (screen, farm
// code, day and time, weather, position, device, build, the last 20 log lines). Saved on this device BEFORE sending;
// every try gives up after 8 s so it never hangs (lessons rule 66). Copied from Oathwild win-report.js.
// (The RGS API must list `larkfield` in REPORT_GAMES before go-live — tools/go-live.sh checks it.)
import { openWin, esc } from './kit.js';
import { glyph } from './icons.js';
import { registerWindow } from './index.js';

const KEY = 'larkfield.reports';
// on the LAN: the dev server's inbox (tools/serve.mjs POST /api/inbox/<name>); anywhere else: games.radgh.com's rgs-api
const LAN = typeof location !== 'undefined' && /^(localhost|127\.|192\.168\.|10\.|100\.)/.test(location.hostname);
const ROUTE = LAN ? new URL('../../../../../api/inbox/larkfield-report', import.meta.url).href : 'https://games.radgh.com/api/report/larkfield';

function openReport(ui) {
  const shot = screenshot();
  return openWin({
    id: 'report', title: 'Report a bug', size: 'narrow', cls: 'lf-rep',
    render(body) {
      body.innerHTML = `<label class="lf-rep-label" for="lf-rep-text">What went wrong, or what would you like?</label>
        <textarea id="lf-rep-text" class="lf-rep-text" rows="6" maxlength="4000" placeholder="Plain words are perfect."></textarea>
        <p class="lf-dim lf-rep-note">${shot ? 'A picture of your screen and where you are in the game go with it.' : 'Where you are in the game goes with it.'}</p>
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

function screenshot() {
  const cvs = [...document.querySelectorAll('canvas')].filter(c => c.width > 50 && c.getBoundingClientRect().width > 50).sort((a, b) => b.width * b.height - a.width * a.height);
  for (const c of cvs) { try { let s = c.toDataURL('image/jpeg', 0.5); if (s.length > 400000) s = c.toDataURL('image/jpeg', 0.3); if (s.length <= 400000) return s; } catch { /* tainted or lost */ } }
  return null;
}

/** Keep it on the device, then try to send it and anything older still waiting. True when all went. */
export async function sendReport(rep) {
  let list = []; try { list = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { list = []; }
  list.push(rep);
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(-10))); } catch { /* blocked */ }
  const left = [];
  for (const r of list) {
    let ok = false;
    {
      try { const res = await fetch(ROUTE, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(r), signal: AbortSignal.timeout(8000) }); if (res.ok) ok = true; } catch { /* offline */ }
    }
    if (!ok) left.push(r);
  }
  try { if (left.length) localStorage.setItem(KEY, JSON.stringify(left.slice(-10))); else localStorage.removeItem(KEY); } catch { /* blocked */ }
  return !left.length;
}
registerWindow('report', openReport);
export { esc };
