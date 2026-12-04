// Report a bug (☰ menu, game-standards §4/§5) on the playground UI Kit's reporter (uikit/js/report.js): the player's
// words + a picture of the screen + where they are in the game (screen, world, position, build, device, the lag
// summary) go to games.radgh.com's rgs-api `/api/report/oathwild`, or the LAN dev server's inbox. Saved on this device
// BEFORE sending; every try gives up after 8 s (lessons rule 66); reports that could not go are sent next time.
// (No "Rate the game": owner 2026-11-25, ratings are for party minigames only.)
import { openWin } from './kit.js';
import { glyph } from './icons.js';
import { createReporter, openReport } from '../../../../../uikit/js/report.js';

let appRef = null;
const reporter = createReporter({ game: 'oathwild', context: () => gameContext(appRef) });

export function open(app) {
  appRef = app;
  return openReport({ reporter, open: openWin, prefix: 'ow', sendIcon: glyph('next', 18) });
}

/** Where the player is in the game (every report, lag report and tuning note carries it). */
function gameContext(app) {
  if (!app) return {};
  return { build: app.build, server: app.net?.build || null, world: app.world?.code || null, device: app.device, who: app.me?.char?.name || null, lag: app.lag?.summary?.() ?? null };   // every bug report carries the lag summary (lagmeter.js)
}

/** The full context as the other senders (lag report, tuning panel) post it. */
export function context(app) {
  appRef = app;
  const p = reporter.payload('', {});
  delete p.kind; delete p.text; delete p.shot;
  return p;
}

/** Keep it on the device, then try to send it and anything older that is still waiting. True when all went. */
export const sendReport = rep => reporter.send(rep);
