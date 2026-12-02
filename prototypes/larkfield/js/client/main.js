// Larkfield — the page's entry module (Lead). Stops page zoom, then starts the app (js/client/app.js: title → creator
// → names → loading → farm, fed by the sim Worker through js/net/link.js; PLAN §6, §7 Round 1).
// `?ui=<screen>` shows one screen from the mock snapshot instead (js/client/ui/preview.js; quick looks and tests/walk.mjs).
import { stopPageZoom } from '../../../../shared/no-zoom.js';

stopPageZoom();
const screen = new URLSearchParams(location.search).get('ui');
if (screen) {
  const { preview } = await import('./ui/preview.js');
  await preview(screen);
} else {
  const { startApp } = await import('./app.js');
  await startApp();
}
