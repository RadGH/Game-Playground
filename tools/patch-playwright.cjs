// Hooks tools/browser-guard.cjs into node_modules/playwright-core (GPU drawing + one heavy job at a time).
// Safe to run more than once; package.json "postinstall" runs it after every npm install / Playwright upgrade.
// Check: node tools/patch-playwright.cjs --check  (exit 1 when the hook is missing)
'use strict';
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '../node_modules/playwright-core/lib/coreBundle.js');
const GUARD = 'require(require("path").join(__dirname, "../../../tools/browser-guard.cjs"))';
const MARK = '/* browser-guard */';

let src = fs.readFileSync(file, 'utf8');
if (src.includes(MARK)) { console.log('playwright: browser guard already in place'); process.exit(0); }
if (process.argv.includes('--check')) { console.error('playwright: browser guard MISSING — run node tools/patch-playwright.cjs'); process.exit(1); }

const steps = [
  // 1. every Chromium launch: software-GL flags -> GPU flags
  [/chromeArguments\.push\(\.\.\.args\);/g, `chromeArguments.push(...${GUARD}.args(args)); ${MARK}`, 2],
  // 2. every browser launch waits for the machine-wide heavy-job lock and holds it until the browser closes
  [/async _innerLaunchWithRetries\(progress2, options, persistent, protocolLogger, userDataDir\) \{/,
    `async _innerLaunchWithRetries(...a) { ${MARK} return ${GUARD}.guardLaunch(() => this._innerLaunchWithRetriesRaw(...a)); }\n` +
    '      async _innerLaunchWithRetriesRaw(progress2, options, persistent, protocolLogger, userDataDir) {', 1],
];
for (const [re, to, min] of steps) {
  const n = (src.match(re) || []).length;
  if (n < min) { console.error(`playwright: patch point not found (${re}) — Playwright changed; update tools/patch-playwright.cjs`); process.exit(1); }
  src = src.replace(re, to);
}
fs.writeFileSync(file, src);
console.log('playwright: browser guard installed (GPU drawing, one heavy job at a time)');
