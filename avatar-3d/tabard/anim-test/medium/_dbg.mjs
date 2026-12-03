import { chromium } from 'playwright';
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('pageerror', e.message));
  await page.goto('http://localhost:8401/avatar-3d/tabard/anim-test/medium/harness.html');
  await page.waitForFunction(() => window.H?.ready, null, { timeout: 120000 });
  const code = process.argv[2];
  console.log(JSON.stringify(await page.evaluate(new Function('return (async () => {' + code + '})()')), null, 0));
} finally { await browser.close(); }
