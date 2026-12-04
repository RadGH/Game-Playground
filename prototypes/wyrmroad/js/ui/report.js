// Report a bug (☰ menu, game-standards §4/§5): the player's words + a picture of the screen + the game's state (screen,
// chapter, fight, build, device) go to the playground report inbox — games.radgh.com's rgs-api `/api/report/wyrmroad`,
// or the LAN dev server's inbox. Sending, the picture and the waiting list are the playground UI Kit's reporter
// (uikit/js/report.js): saved on this device BEFORE sending, every try gives up after 8 s (lessons rule 66), unsent
// reports go next time. Ratings from the results screen use the same road.
import { icon } from './icons.js';
import { openSheet } from './kit.js';
import { createReporter } from '../../../../uikit/js/report.js';

let appRef = null;
const reporter = createReporter({ game: 'wyrmroad', context: () => (appRef ? { build: appRef.build, device: appRef.input?.last, who: appRef.user?.username || null } : {}) });

export function openReport(app) {
  appRef = app;
  const sh = openSheet({ title: 'Report a bug', cls: 'wr-report', body: `
    <textarea rows="5" maxlength="4000" placeholder="What went wrong, or what would you like? Plain words are perfect." aria-label="Your report"></textarea>
    <p class="wr-dim">Your note, a picture of the screen and where you are in the game go to the developer.</p>
    <div class="wr-row-btns"><button type="button" class="wr-btn wr-ghost" data-close>Cancel</button><button type="button" class="wr-btn wr-primary" data-act="send">${icon('next')}<span>Send</span></button></div>
    <p class="wr-report-msg" role="status"></p>` });
  const ta = sh.body.querySelector('textarea'), msg = sh.body.querySelector('.wr-report-msg');
  const shot = reporter.screenshot();            // taken as the box opens: the picture is of the game, not of this box
  sh.body.querySelector('[data-act="send"]').addEventListener('click', async e => {
    if (!ta.value.trim()) { msg.textContent = 'Write a few words first.'; ta.focus(); return; }
    e.currentTarget.disabled = true; msg.textContent = 'Sending…';
    const ok = await reporter.send(reporter.payload(ta.value, { kind: 'bug', shot }));
    msg.textContent = ok ? 'Thank you, your report was sent.' : 'Saved on this device. It will be sent when the game can reach the server.';
    setTimeout(() => sh.close(), 1500);
  });
  setTimeout(() => ta.focus(), 40);
  return sh;
}

/** The game's state for other senders (the results screen's ratings). */
export function context(app) {
  appRef = app;
  const p = reporter.payload('', {});
  delete p.kind; delete p.text; delete p.shot;
  return p;
}

/** Keep it on the device, then try to send it and anything older that is still waiting. True when all went. */
export const sendReport = rep => reporter.send(rep);
