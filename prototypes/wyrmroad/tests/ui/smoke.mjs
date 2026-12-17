import { chromium } from 'playwright';
const [w, h] = (process.argv[2] || '1280x800').split('x').map(Number);
const out = process.argv[3] || '/tmp/claude-1000/-home-radgh-claude-playground/2d297c2f-3527-402c-83aa-49f793ab1c09/scratchpad/shot.png';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: w < 600, hasTouch: w < 600, deviceScaleFactor: 1 });

p.on('pageerror', e => console.log('PAGEERR', e.message));
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 300)); });
await p.goto('http://localhost:8401/prototypes/wyrmroad/');
await p.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 60000 });
await p.waitForTimeout(4000);
console.log(JSON.stringify(await p.evaluate(() => window.gameEye.state())));
await p.screenshot({ path: out });
await b.close();
