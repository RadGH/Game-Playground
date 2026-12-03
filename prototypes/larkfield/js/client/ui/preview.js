// Screen preview from the mock snapshot (tests/fixtures/mock-state.json) — how tests/walk.mjs opens every screen
// before app.js feeds live state, and a quick look for anyone: index.html?ui=shop (once app.js forwards ?ui=, see the
// checklist) or from the console: (await import('./js/client/ui/preview.js')).preview('shop').
// It builds one UI over the page's #ui / #hud, feeds every mock message, then shows the asked screen.
import { createUi, loadUiData } from './index.js';
import { closeAll } from './kit.js';
import './screens.js';

// the other shop tabs and the bin, in the shapes the sim sends (checklist: UI ↔ app interface)
const sellRow = (item, q, n, price, bin, best, allCoins) => ({ item, q, n, price, bin, best, allCoins, ok: true, facts: {}, trend: 0 });
const PREVIEW_SHOP = {
  sell: { tab: 'sell', rows: [sellRow('radish', 1, 12, 55, 50, { where: 'the Kettle', price: 58 }, 660), sellRow('radish', 2, 3, 66, 60, null, 198), sellRow('dandelion', 0, 2, 20, 25, null, 40), { item: 'perch', q: 1, n: 1, ok: false, why: 'Mabel does not buy fish: try the Kettle', facts: {} }], basket: [] },
  buyback: { tab: 'buyback', rows: [sellRow('radish', 1, 4, 55, 50, null, 220)], basket: [] },
  orders: { tab: 'orders', rows: [{ item: 'lettuce_seed', price: 48, ok: true, facts: { deliver: 2, days: 7 }, trend: 0 }, { item: 'hay', price: 50, ok: false, why: 'Needs a barn or coop', facts: { deliver: 1 } }], basket: [] },
};
const PREVIEW_TALK = { person: 'agnes', hearts: 3, canGift: true, lines: [{ text: "Morning. You're the one Ezra put the ad in for. Well. Welcome." }, { text: 'Post goes out at four. If you have letters, I will take them.', g: 'nod' }] };
const PREVIEW_CHAT = { person: 'ezra', hearts: 2, lines: [{ text: 'Storm coming Thursday, Otto says. What do you do when the thunder starts?' }], choices: [{ id: 'love', text: 'Watch it from the porch' }, { id: 'hide', text: 'Hide under the bed' }, { id: 'sleep', text: 'Sleep right through it' }] };
const PREVIEW_TV = { channel: 'weather', channels: ['weather', 'market', 'cooking', 'news'], presenter: 'otto', lines: [{ text: 'Good evening, valley. Rain on Saturday, fairly sure: the gauge on my hill agrees.', g: 'point' }, { text: 'Sunday clears by noon. Monday, wind from the lake. A maybe.' }] };
const PREVIEW_RADIO = { station: 'Valley Radio', on: true, lines: [{ text: "Seven o'clock. Rain tomorrow, fairly sure. Spinach is cheap at the Feed & Seed." }] };
const PREVIEW_BIN = { binned: [{ item: 'radish', q: 1, n: 6, coins: 300 }], total: 300, rows: [{ item: 'radish', q: 1, n: 12, price: 50, allCoins: 600 }, { item: 'radish', q: 2, n: 3, price: 60, allCoins: 180 }, { item: 'dandelion', q: 0, n: 2, price: 25, allCoins: 50 }] };

const MOCK_FARMS = [
  { id: 'farm_mock', name: 'Lark Hollow', lines: ['Spring 5, year 1', '1,240 coins · Farm Level 2', 'Played 1 h 30 min · solo'], badges: ['device'] },
  { id: 'farm_two', name: 'Thistle Croft', lines: ['Summer 12, year 2', '48,210 coins · Farm Level 8', 'Played 31 h · 3 players'], badges: ['device', 'account'] },
];
let ui = null, mockMsgs = null;
// round 2 (helper C): what the skills / people / animals / journal / map screens read, in the shapes listed in the checklist
const PREVIEW_R2 = {
  me: { recipes: ['fried_egg', 'pancakes', 'radish_salad', 'spinach_omelette', 'leek_potato_soup'], skills: { farming: { level: 3, xp: 290 }, fishing: { level: 2, xp: 140 }, forestry: { level: 4, xp: 520, perks: { 3: 'woodsman' } }, foraging: { level: 1, xp: 60 }, cooking: { level: 1, xp: 15 } } },
  farmLevel: { level: 2, points: 410, next: 400 },
  woodpile: { capacity: 400, seasoned: 120, drying: [{ n: 48, ready: { season: 'spring', day: 8, year: 1 } }, { n: 20, ready: { season: 'spring', day: 11, year: 1 } }], logs: 3 },
  collection: { radish: { n: 41, first: { season: 'spring', day: 5, year: 1 }, best: 2 }, perch: { n: 3, first: { season: 'spring', day: 3, year: 1 }, best: 1, biggest: { cm: 31, kg: 0.42 } }, dandelion: { n: 6, first: { season: 'spring', day: 2, year: 1 }, best: 0 } },
  buildings: [{ id: 'coop_1', kind: 'coop', spaces: 4, raise: false, hopper: 6, water: true, out: false }, { id: 'barn_1', kind: 'barn', spaces: 4, raise: true, hopper: 0, water: false, out: true }],
  ranch: { hay: 42, cap: 240 },
  animals: [
    { id: 'a1', kind: 'chicken', name: 'Hettie', born: { season: 'spring', day: 1, year: 1 }, adult: true, content: 82, q: 2, value: 290, ready: ['egg_large'], home: 'coop_1', today: { fed: true, water: true, pet: true, collected: false } },
    { id: 'a2', kind: 'chicken', name: 'Pip', born: { season: 'spring', day: 2, year: 1 }, adult: false, content: 55, q: 1, value: 200, ready: [], home: 'coop_1', today: { fed: true, water: true, pet: false } },
    { id: 'a3', kind: 'cow', name: 'Clover', born: { season: 'spring', day: 1, year: 1 }, adult: true, content: 64, q: 1, value: 890, ready: ['milk'], home: 'barn_1', today: { fed: false, water: true, pet: true, brush: false } },
    { id: 'a4', kind: 'cow', name: 'Bramble', born: { season: 'spring', day: 1, year: 1 }, adult: true, content: 93, q: 3, value: 1180, ready: [], home: 'barn_1', out: true, today: { fed: true, water: true, pet: true, brush: true, out: true } },
  ],
  pets: [{ id: 'pet_1', species: 'dog', type: 'low_herder', coat: { pattern: 'bicolour', base: 'red', second: 'white' }, traits: ['brave', 'playful'], name: 'Biscuit', friend: 240, today: { pet: true } }],
  friends: {
    agnes: { level: 3, pts: 270, into: 30, need: 120, week: 1, met: true, mood: 'cheerful', reason: 'good_day', known: { loved: [], liked: ['dandelion'], disliked: [] }, lastGift: { item: 'dandelion', tier: 'liked', date: { season: 'spring', day: 4 } }, told: ['She has run the post office for thirty-one years', 'Thursday is council night'] },
    ezra: { level: 2, pts: 150, into: 10, need: 100, week: 0, met: true, mood: 'content', reason: 'weather_like' },
    mabel: { level: 1, pts: 70, into: 10, need: 80, week: 0, met: true, mood: 'fine' },
    june: { level: 0, pts: 8, into: 8, need: 60, week: 0, met: true },
  },
};
// What the mock snapshot does not carry yet (letters, requests, today, price history, a few log lines) so the journal
// screens show real content in the walk; the same shapes the sim sends in s.d (see the checklist interface).
const PREVIEW_EXTRA = { type: 's', t: 413, ack: 1881, d: {
  mail: [
    { id: 'mabel_welcome', from: 'mabel', subject: 'Seeds, and a cup of tea', date: { season: 'spring', day: 2 }, read: false, text: 'Agnes tells me the radishes are in. Come by the Feed & Seed when you have a minute. I keep the kettle on and the spinach seed cheap for newcomers.', attach: [{ item: 'spinach_seed', n: 5 }] },
    { id: 'council_ad', from: 'council', subject: 'Farm to let: the keys', date: { season: 'spring', day: 1 }, read: true, taken: true, text: 'Welcome to Larkfield. The field by the lane is yours to work, rent free for a year.\nThe council board is in the hall, if you have time to spare.' },
  ],
  requests: [
    { id: 'r1', from: 'agnes', kind: 'board', item: 'radish', n: 5, reward: { coins: 300, friendship: 40 }, daysLeft: 3, fresh: true },
    { id: 'r2', from: 'ezra', kind: 'personal', item: 'dandelion', n: 2, reward: { coins: 80, friendship: 60 }, daysLeft: 2, tracked: true },
  ],
  today: { shipped: [{ item: 'radish', q: 1, n: 6, coins: 300 }], earned: 300, gifts: [{ id: 'agnes', item: 'dandelion', tier: 'liked' }], friends: [{ id: 'agnes', delta: 33 }], skills: [{ skill: 'farming', xp: 24 }], intro: { title: "Mabel's Feed & Seed", text: 'Seeds for every season are sold in town, next to the post office.' } },
  prices: { history: { radish: [40, 41, 40, 42, 43, 41, 40, 39, 41, 44, 46, 45, 44, 47], dandelion: [25, 25, 24, 26, 25, 23, 22, 24, 25, 25, 26, 27, 26, 25] } },
  known: { agnes: { liked: ['strawberry', 'honey'], loved: [] }, ezra: { liked: ['perch'], loved: [] } },
  ...PREVIEW_R2,
} };

export async function previewUi() {
  if (ui) return ui;
  const data = await loadUiData();
  ui = createUi({ data, send: msg => {
    (window.larkfieldSent ||= []).push(msg);
    // a pretend counter so the walk can switch shop tabs without the sim
    if (msg.op === 'open' && msg.tab && ui.state.v.shop) setTimeout(() => ui.state.feed({ type: 'ui', op: 'shop', id: msg.shop, view: { ...BUY, ...(PREVIEW_SHOP[msg.tab] || BUY), tab: msg.tab } }), 0);
  } });
  let BUY = null;
  mockMsgs = (await (await fetch(new URL('../../../tests/fixtures/mock-state.json', import.meta.url))).json()).messages;
  // the shop / summary / talk windows open from their own messages: feed the world first, open those on request
  for (const m of mockMsgs) if (!['ui', 'day'].includes(m.type)) ui.feed(m);
  for (const m of mockMsgs) if (m.type === 'ui' || m.type === 'day') ui.state.feed(m);
  BUY = ui.state.v.shop;
  ui.state.feed({ type: 'ui', op: 'bin', view: PREVIEW_BIN });
  ui.state.feed({ type: 'ui', op: 'tv', view: PREVIEW_TV });
  ui.state.feed({ type: 'ui', op: 'radio', view: PREVIEW_RADIO });
  ui.state.feed({ type: 'ui', op: 'talk', view: PREVIEW_TALK });
  ui.feed(PREVIEW_EXTRA);
  for (const [kind, text] of [['harvested', 'Picked 3 Radish (Good)'], ['gift', 'Agnes liked the Dandelion'], ['sold', 'Shipped 6 Radish: 300 coins tomorrow morning'], ['mail', 'A letter from Mabel']]) ui.feed({ type: 'ev', kind, key: `preview:${kind}`, text });
  const loop = t => { ui.frame(t); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  document.querySelectorAll('.lf-title').forEach(n => n.remove());     // main.js's round-0 card (app.js replaces it in L6)
  window.larkfield = { ...(window.larkfield || {}), screen: () => ui.current(), ui };
  return ui;
}

/** Show one screen from the mock: front screens by name, windows by name, 'play' = the HUD. */
export async function preview(name, opts = {}) {
  const u = await previewUi();
  closeAll();
  const front = { title: { farms: MOCK_FARMS, last: 'farm_mock' }, farms: { farms: MOCK_FARMS }, creator: {}, naming: {}, loading: { farm: 'Lark Hollow' } };
  if (name in front) {
    const r = u.show(name, { ...front[name], ...opts });
    if (name === 'loading') { r.done('valley'); r.set('farm', 0.6); }
    return u;
  }
  u.show('play');
  // the fishing meter (no window): ?ui=fish-aim | fish-bite | fish-reel | fish-done
  const FISH = { 'fish-aim': { phase: 'aim', power: 0.62 }, 'fish-bite': { phase: 'bite', bite: true }, 'fish-reel': { phase: 'reel', tension: 0.78, line: 9.4, lineMax: 13, bar: 1.25, red: false },
    'fish-done': { phase: 'done', result: 'caught', fish: 'perch', q: 2, n: 1, size: { cm: 31 } } };
  if (FISH[name]) { u.state.feed({ type: 's', t: 2, ack: 2, d: { me: { fish: FISH[name] } } }); u.fish.place(innerWidth / 2, innerHeight * 0.42); return u; }
  if (name === 'cook') {
    const bag = (u.state.v.me?.bag || []).slice(); const put = (item, n) => { const i = bag.findIndex(x => !x); if (i >= 0) bag[i] = { item, q: 1, n }; };
    if (!bag.some(x => x?.item === 'egg')) { put('egg', 4); put('oil', 2); put('flour', 3); put('milk', 2); put('salt', 5); }
    u.state.feed({ type: 's', t: 3, ack: 3, d: { me: { bag } } });
    u.state.feed({ type: 'ui', op: 'cook', view: { where: 'stove', slots: 3 } });
  }
  if (name === 'animals') u.state.feed({ type: 'tiles', farm: { x0: -480, z0: 0, w: 240, h: 120 }, patch: [] });
  if (name === 'talk') u.state.feed({ type: 'ui', op: 'talk', view: opts.chat ? PREVIEW_CHAT : PREVIEW_TALK });
  if (name !== 'play' && name !== 'hud') u.open(name, opts);
  return u;
}
