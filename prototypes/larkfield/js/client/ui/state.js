// The UI's picture of the game: every DOWN message (js/net/protocol.js) folded in order, the same way for the mock
// (tests/fixtures/mock-state.json) and for the live Worker stream. Screens read ONLY this object, never the sim.
// Pure (no DOM): tests fold the mock and render screens from it.
//
//   const st = createUiState();  st.feed(msg) → the kind of change ('me' | 'clock' | 'shop' | 'day' | …) or null
//   st.on(kind, fn) → off      kinds: 'any', 'welcome', 'clock', 'weather', 'me', 'people', 'tiles', 'shop', 'quote',
//                               'result', 'ui', 'day', 'ev', 'room', 'err'
//   st.v                       { you, farm, clock, weather, stateLayer, me, players, people, animals, pets, vehicles,
//                                crates, tiles, shop, quote, result, ui: { [op]: view }, summary, events: [], room,
//                                prices, known, log: [] }

const LOG_MAX = 200;

export function createUiState() {
  const v = {
    you: null, farm: null, clock: null, weather: null, stateLayer: null, me: null, players: [], people: [], animals: [], pets: [],
    vehicles: [], crates: [], tiles: null, shop: null, quote: null, result: null, ui: {}, summary: null, events: [], room: null,
    prices: null, known: {}, log: [], err: null, mail: [], requests: [], today: null,
    // round 2 (helper C screens; every one optional — see the checklist 'what the new screens read')
    soil: {}, farmLevel: null, friends: {}, collection: {}, woodpile: null, buildings: [], silo: null, ledger: [], tracked: null,
  };
  const subs = new Map();
  const emit = (kind, msg) => { for (const k of [kind, 'any']) for (const fn of subs.get(k) || []) { try { fn(msg, kind); } catch (e) { console.error(e); } } };
  const mergeList = (list, upd, gone) => {
    const by = new Map(list.map(x => [x.id, x]));
    for (const x of upd || []) by.set(x.id, { ...(by.get(x.id) || {}), ...x });
    for (const id of gone || []) by.delete(id);
    return [...by.values()];
  };
  const mergeMap = (a, b) => { const o = { ...a }; for (const [k, x] of Object.entries(b || {})) o[k] = x === null ? undefined : { ...(a[k] || {}), ...x }; for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]; return o; };
  const st = {
    v,
    on(kind, fn) { if (!subs.has(kind)) subs.set(kind, new Set()); subs.get(kind).add(fn); return () => subs.get(kind)?.delete(fn); },
    feed(msg) {
      if (!msg || typeof msg.type !== 'string') return null;
      switch (msg.type) {
        case 'welcome':
          if (msg.farm?.farmLevel) v.farmLevel = { ...msg.farm.farmLevel };
          Object.assign(v, { you: msg.you, farm: msg.farm, clock: msg.clock, weather: msg.weather, stateLayer: msg.stateLayer, code: msg.code ?? null });
          emit('welcome', msg); return 'welcome';
        case 's': {
          const d = msg.d || {};
          if (d.clock) { v.clock = { ...v.clock, ...d.clock }; emit('clock', d.clock); }
          if (d.weather) { v.weather = { ...v.weather, ...d.weather }; emit('weather', d.weather); }
          if (d.me) {
            v.me = msg.full ? { ...d.me } : { ...v.me, ...d.me };
            if (v.farm && d.me.purse != null) v.farm = { ...v.farm, purse: d.me.purse };
            emit('me', d.me);
          }
          for (const k of ['players', 'people', 'animals', 'pets', 'vehicles', 'crates']) {
            if (d[k]) { v[k] = msg.full ? [...d[k]] : mergeList(v[k], d[k], null); if (k === 'people') emit('people', d[k]); }
          }
          if (d.gone?.length) for (const k of ['players', 'people', 'animals', 'pets', 'vehicles', 'crates']) v[k] = mergeList(v[k], null, d.gone);
          if (d.prices) v.prices = { ...v.prices, ...d.prices };
          if (d.known) v.known = { ...v.known, ...d.known };
          if (d.mail) v.mail = d.mail;
          if (d.requests) v.requests = d.requests;
          if (d.today) v.today = d.today;
          const fl = d.farmLevel || d.me?.farmLevel;   // the sim sends it inside me (farm-level.js progress)
          if (fl) { v.farmLevel = msg.full || d.me?.farmLevel ? { ...fl } : { ...v.farmLevel, ...fl }; if (v.farm) v.farm = { ...v.farm, farmLevel: v.farmLevel }; }
          if (d.fishing !== undefined) v.fishing = d.fishing;
          if (d.stove !== undefined) v.stove = d.stove;
          if (d.friends) v.friends = msg.full ? { ...d.friends } : mergeMap(v.friends, d.friends);
          if (d.collection) v.collection = msg.full ? { ...d.collection } : { ...v.collection, ...d.collection };
          if (d.me?.collection) v.collection = { ...v.collection, ...d.me.collection };
          for (const k of ['woodpile', 'silo', 'ranch']) if (d[k] !== undefined) v[k] = d[k];
          for (const k of ['buildings', 'ledger']) if (d[k]) v[k] = d[k];
          if (d.tracked !== undefined) v.tracked = d.tracked;
          emit('s', msg); return 's';
        }
        case 'tiles':
          v.tiles = { farm: msg.farm, patch: msg.patch };
          // the journal's soil map keeps every tilled tile it has seen: 'i,j' → [ground, soil word | null, crop | null]
          for (const run of msg.patch || []) for (let k = 0; k < (run.n || 0); k++) {
            const key = `${run.i + k},${run.j}`;
            if (run.g?.[k] === 1) v.soil[key] = [1, run.p?.[k] ?? null, run.c?.[k] ?? null]; else delete v.soil[key];
          }
          emit('tiles', msg); return 'tiles';
        case 'ui':
          if (msg.op === 'close') { delete v.ui[msg.id || 'all']; if (!msg.id) v.ui = {}; v.shop = msg.id === v.shop?.shop ? null : v.shop; emit('ui', msg); return 'ui'; }
          if (msg.op === 'shop') { v.shop = msg.view; v.ui.shop = msg.view; emit('shop', msg); return 'shop'; }
          if (msg.op === 'quote') { v.quote = msg.quote; emit('quote', msg); return 'quote'; }
          if (msg.op === 'result') { v.result = msg.result; emit('result', msg); return 'result'; }
          v.ui[msg.op] = msg.view || msg.result || {}; emit('ui', msg); return 'ui';
        case 'day': v.summary = msg.summary; emit('day', msg); return 'day';
        case 'ev':
          v.events.push(msg); if (v.events.length > 50) v.events.shift();
          v.log.unshift({ kind: msg.kind, key: msg.key, text: msg.text || '', data: msg.data || null, clock: v.clock ? { day: v.clock.day, season: v.clock.season, minute: v.clock.minute } : null });
          if (v.log.length > LOG_MAX) v.log.length = LOG_MAX;
          emit('ev', msg); return 'ev';
        case 'room': v.room = msg; emit('room', msg); return 'room';
        case 'err': v.err = msg; emit('err', msg); return 'err';
        default: return null;
      }
    },
    feedAll(list) { for (const m of list || []) st.feed(m); return st; },
  };
  return st;
}

/** Bag helpers the screens share. */
export const bagUsed = me => (me?.bag || []).filter(Boolean).length;
export const bagSize = me => (me?.bag || []).length;
