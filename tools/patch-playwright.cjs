// Hooks tools/browser-guard.cjs into node_modules/playwright-core (GPU drawing + one heavy job at a time).
// Safe to run more than once (each hook carries its own marker); package.json "postinstall" runs it after every
// npm install / Playwright upgrade. Check: node tools/patch-playwright.cjs --check  (exit 1 when a hook is missing)
'use strict';
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '../node_modules/playwright-core/lib/coreBundle.js');
const GUARD = 'require(require("path").join(__dirname, "../../../tools/browser-guard.cjs"))';

const hooks = [
  // 1. every Chromium launch: software-GL flags -> GPU flags
  { mark: '/* browser-guard */', re: /chromeArguments\.push\(\.\.\.args\);/g, min: 2,
    to: () => `chromeArguments.push(...${GUARD}.args(args)); /* browser-guard */` },
  // 2. the browser process holds the machine-wide heavy-job lock until it closes (server side; re-entrant)
  { mark: '/* browser-guard launch */', also: '_innerLaunchWithRetriesRaw', re: /async _innerLaunchWithRetries\(progress2, options, persistent, protocolLogger, userDataDir\) \{/, min: 1,
    to: () => `async _innerLaunchWithRetries(...a) { /* browser-guard launch */ return ${GUARD}.guardLaunch(() => this._innerLaunchWithRetriesRaw(...a)); }\n` +
      '      async _innerLaunchWithRetriesRaw(progress2, options, persistent, protocolLogger, userDataDir) {' },
  // 3. the WAIT for the lock happens in the caller's launch(), before Playwright's launch timeout starts — so a long
  //    queue behind another job waits instead of failing "Timeout 180000ms exceeded" (2026-12-01)
  { mark: '/* browser-guard wait */', re: /return await this\._wrapApiCall\(async \(\) => \{\n(\s*)const browser = Browser2\.from\(\(await this\._channel\.launch\(/, min: 1,
    to: (m, ind) => `await ${GUARD}.acquire('browser'); /* browser-guard wait */\n        try {\n        return await this._wrapApiCall(async () => {\n${ind}const browser = Browser2.from((await this._channel.launch(` },
];

let src = fs.readFileSync(file, 'utf8');
const missing = hooks.filter((h) => !src.includes(h.mark) && !(h.also && src.includes(h.also)));   // `also`: how an older version of the hook reads
if (!missing.length) { console.log('playwright: browser guard already in place'); process.exit(0); }
if (process.argv.includes('--check')) { console.error('playwright: browser guard MISSING — run node tools/patch-playwright.cjs'); process.exit(1); }
for (const h of missing) {
  const n = (src.match(h.re) || []).length;
  if (n < h.min) { console.error(`playwright: patch point not found (${h.re}) — Playwright changed; update tools/patch-playwright.cjs`); process.exit(1); }
  src = src.replace(h.re, h.to);
  if (h.mark === '/* browser-guard wait */') {
    // close the try opened above: the caller's hold is let go once the launched browser holds its own
    const end = '          browser._connectToBrowserType(this, options, logger);\n          return browser;\n        });\n';
    if (!src.includes(end)) { console.error('playwright: launch() end not found — update tools/patch-playwright.cjs'); process.exit(1); }
    src = src.replace(end, end + `        } finally { ${GUARD}.release(); }\n`);
  }
}
fs.writeFileSync(file, src);
console.log(`playwright: browser guard installed (${missing.length} hook(s): GPU drawing, one heavy job at a time)`);
