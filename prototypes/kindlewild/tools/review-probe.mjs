import { open } from './review-lib.mjs';
const g = await open();
await g.page.evaluate(() => window.gameEye.startLevel('1-1'));
await g.page.waitForTimeout(500);
console.log(await g.page.evaluate(() => JSON.stringify({ pad: Object.keys(window.gameEye.app.pad || {}), stage: Object.keys(window.gameEye.app.stage), set: window.gameEye.save.settings })));
await g.browser.close();
