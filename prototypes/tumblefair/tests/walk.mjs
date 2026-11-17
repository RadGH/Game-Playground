// Screens for tools/walk-screens.mjs (every screen, desktop + phone). Tumblefair has its own server, so the walk runs
// against the DEV server (tools/game-servers.sh start tumblefair-dev, port 8483). Each view hosts its own room and
// fills the empty seats with computer fairgoers, then plays through every kind of match screen:
// title menus → lobby + its sheets → board → vote → pick (Custom) → intro → arena game → results → final → UI game.
// `window.tumblefair` = { S, net, … } (js/client/main.js) is what the specs drive too.
const S = (page, f, a) => page.evaluate(f, a);
const phase = (page, p, timeout = 30000) => page.waitForFunction(x => [].concat(x).includes(window.tumblefair.S.phase), p, { timeout });
const send = (page, msg) => S(page, m => window.tumblefair.net.send(m), msg);
const opt = (page, key, value) => send(page, { t: 'opt', key, value });

// close whatever sheet is on top the way a player does (its own close button; Esc for the What's new list)
async function closeTop(page) {
  for (let i = 0; i < 5; i++) {
    const done = await S(page, () => {
      const top = [...document.querySelectorAll('.qr-big, .modal')].filter(e => e.offsetParent || getComputedStyle(e).position === 'fixed').pop();
      if (!top) return true;
      const x = top.matches('.qr-big') ? top : top.querySelector('[data-close], [data-x], [data-m="close"], .fb-cancel, .x-close, .gdlg-cancel');
      if (x) x.click(); else top.remove();
      return false;
    });
    if (done) return;
    await page.waitForTimeout(250);
  }
}
const sheet = (name, open, wait) => ({
  name,
  open: async page => { await open(page); if (wait) await page.waitForSelector(wait, { timeout: 10000 }); },
  close: closeTop,
});
const titleBtn = (name, act, wait) => sheet(name, p => p.click(`.title-panel [data-act=${act}]`), wait);
const menuItem = (name, m, wait) => sheet(name, async p => { await p.click('.menu-btn'); await p.click(`.menu-sheet [data-m=${m}]`); }, wait);
// back to the lobby from any phase (the host's End)
const toLobby = async page => { await closeTop(page); await send(page, { t: 'end' }); await phase(page, 'lobby'); };

export default {
  path: 'prototypes/tumblefair/?quality=low',
  base: 'http://localhost:8483',
  ignoreErrors: [/api\/(report|inbox)/, /WebSocket/],
  ready: async page => {
    await page.waitForFunction(() => window.tumblefair?.S.me && document.querySelector('.title-panel [data-act=host]'), null, { timeout: 60000 });
    await page.fill('#name', 'Walker'); await page.locator('#name').blur();
  },
  screens: [
    { name: 'title' },
    sheet('look-editor', p => p.click('.title-panel [data-act=edit]'), '.modal'),
    titleBtn('costumes', 'shop', '.modal.shop'),
    // the buy question is the game's own dialog now (QA pass: never a browser confirm())
    { name: 'buy-question', open: async page => {
      await page.click('.title-panel [data-act=shop]'); await page.waitForSelector('.modal.shop');
      await S(page, async () => { const { ask } = await import(new URL('../../shared/dialog.js', location.href).href); ask({ title: 'Buy Pumpkin Suit?', text: 'It costs 120 coins. You have 300.', ok: 'Buy it' }); });
      await page.waitForSelector('.gdlg-modal');
    }, close: closeTop },
    titleBtn('my-games', 'mygames', '.modal'),
    titleBtn('comfort', 'comfort', '.modal'),
    titleBtn('find-a-game', 'find', '.modal.find'),
    titleBtn('spectate', 'watch', '.modal.watch'),
    sheet('whats-new', p => p.click('.wn-slot button'), '.wn-modal'),
    sheet('report-form', p => p.click('.fb-btn'), '.fb-modal'),

    // ---- the lobby: host a room, three computer fairgoers in the empty seats
    { name: 'lobby', open: async page => {
      await page.click('.title-panel [data-act=host]'); await phase(page, 'lobby');
      await opt(page, 'cpus', 3); await page.waitForFunction(() => window.tumblefair.S.room.members.filter(m => m.seat != null).length === 4, null, { timeout: 10000 });
    } },
    sheet('menu', p => p.click('.menu-btn'), '.menu-sheet'),
    menuItem('fair-pass', 'pass', '.modal'),
    sheet('pool', p => p.click('[data-act=pool]'), '.modal.pool'),
    sheet('big-qr', p => p.locator('[data-act=bigqr]:visible, .qr-btn:visible').first().click(), '.qr-big'),
    sheet('chat', p => p.click('.chat-btn'), '.chat-sheet'),

    // ---- board mode: a round on the fairground
    { name: 'board', settle: 1500, open: async page => {
      await opt(page, 'mode', 'board'); await opt(page, 'rounds', 1);
      await page.click('[data-act=start]'); await phase(page, 'board');
      await page.waitForFunction(() => window.tumblefair.S.bd.pid != null, null, { timeout: 20000 });
    } },
    { name: 'board-roll', settle: 2000, open: async page => {
      // wait for my turn (the computers roll their own), then roll
      await page.waitForSelector('[data-act=roll]', { timeout: 60000 });
      await page.click('[data-act=roll]');
    }, close: toLobby },

    // ---- marathon: the vote for the next minigame
    { name: 'vote', open: async page => {
      await opt(page, 'mode', 'marathon'); await opt(page, 'rounds', 1); await opt(page, 'pool', ['paint-panic', 'tile-flip-race', 'balloon-stampede']);
      await page.click('[data-act=start]'); await phase(page, 'vote');
    }, close: toLobby },

    // ---- Custom: the host picks each game; an arena game played to its results, then the final standings
    { name: 'pick', open: async page => {
      await opt(page, 'mode', 'custom'); await opt(page, 'cpus', 1); await opt(page, 'pool', ['paint-panic', 'tile-flip-race']);
      await page.click('[data-act=start]'); await phase(page, 'pick');
    } },
    { name: 'intro', open: async page => {
      await page.click('[data-act=pickgame][data-id="paint-panic"]'); await phase(page, 'intro');
    } },
    { name: 'game-arena', settle: 1500, open: async page => {
      await send(page, { t: 'skip' }); await phase(page, 'game');
      await page.keyboard.down('KeyD'); await page.waitForTimeout(800); await page.keyboard.up('KeyD');
    } },
    { name: 'results', settle: 1200, open: page => phase(page, 'results', 90000) },
    { name: 'final', settle: 1200, open: async page => {
      await send(page, { t: 'skip' }); await phase(page, 'pick');
      await send(page, { t: 'pick', id: 'finish' }); await phase(page, 'final');
    } },
    // a game played on the phone's own screen (a "ui" minigame)
    { name: 'game-ui', settle: 1500, open: async page => {
      await send(page, { t: 'skip' }); await phase(page, 'lobby');
      await page.click('[data-act=start]'); await phase(page, 'pick');
      await send(page, { t: 'pick', id: 'tile-flip-race' }); await phase(page, 'intro');
      await send(page, { t: 'skip' }); await phase(page, 'game');
    }, close: toLobby },
    menuItem('back-to-title', 'home', '.title-panel'),
  ],
};
