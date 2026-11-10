// The saved profile (js/game/profile.js), the shop file it is priced from (data/shop.json), the server's store
// (server/profiles.mjs) and the solo one (js/net/loopback.js localProfiles): a new player's start, buying, paying,
// broken saves repaired, one live copy per key, a guest's profile moving to their account once, and the file written
// with accounts.js's rows kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newProfile, cleanProfile, shopTable, buyRefusal, applyBuy, applyGrant, owns, START_GOLD, START_CLOTHES, MAX_GRANT, OWN_KINDS } from '../js/game/profile.js';
import { createProfileStore } from '../server/profiles.mjs';
import { localProfiles, PROFILE_KEY } from '../js/net/loopback.js';
import { partIds } from '../../../avatar-2d/js/parts/index.js';

const SHOP = JSON.parse(readFileSync(new URL('../data/shop.json', import.meta.url), 'utf8'));
const VEH = JSON.parse(readFileSync(new URL('../data/vehicles.json', import.meta.url), 'utf8')).vehicles;
const T = shopTable(SHOP);

test('a new player: 200 gold, the Trail Jeep, plain clothes, nothing else', () => {
  const p = newProfile({ race: 'elf' });
  assert.equal(p.v, 1); assert.equal(p.gold, START_GOLD); assert.equal(START_GOLD, 200);
  assert.deepEqual(p.owned.vehicles, ['trail_jeep']);
  assert.deepEqual(p.owned.clothes, START_CLOTHES);
  assert.deepEqual(p.owned.items, []); assert.deepEqual(p.owned.kits, []);
  assert.deepEqual(p.look, { race: 'elf' });
  assert.deepEqual(Object.keys(p).sort(), ['ach', 'gold', 'jobs', 'look', 'owned', 'seen', 'stats', 'v']);
  assert.ok(owns(p, 'vehicles', 'trail_jeep')); assert.ok(!owns(p, 'vehicles', 'tank'));
});

test('the shop: every released vehicle has a price, the rocket costs most, clothes are real parts, ids unique', () => {
  const ids = OWN_KINDS.flatMap(k => SHOP[k].map(r => r.id));
  assert.equal(new Set(ids).size, ids.length, 'ids unique across the shop');
  assert.equal(T.size, ids.length, 'every row is usable');
  // never sold on their own (M11): the landing pod comes with the rocket, the moon rovers are parked on the Moon
  const NOT_SOLD = ['landing_pod', 'moon_rover'];
  for (const v of VEH.filter(v => v.type !== 'prop' && !NOT_SOLD.includes(v.id))) assert.ok(T.get(v.id)?.kind === 'vehicles', 'priced: ' + v.id);
  assert.deepEqual(T.get('rocket').includes, ['landing_pod'], 'the pod comes with the rocket');
  for (const r of SHOP.vehicles) if (r.id !== 'rocket') assert.ok(VEH.some(v => v.id === r.id), 'a real vehicle: ' + r.id);
  const price = id => T.get(id).price;
  const top = Math.max(...SHOP.vehicles.map(r => r.price));
  assert.equal(price('rocket'), top); assert.ok(!T.get('rocket').soon, 'the rocket is for sale (M11)');
  for (const big of ['tank', 'helicopter', 'airplane']) assert.ok(price(big) >= 10 * price('sedan'), big + ' is expensive');
  const cars = SHOP.vehicles.filter(r => VEH.find(v => v.id === r.id)?.type === 'car');
  assert.equal(Math.min(...cars.map(r => r.price)), price('sedan'), 'the sedan is the cheapest car');
  for (const r of SHOP.clothes) { const [slot, id] = r.id.split(':'); assert.ok(partIds(slot).includes(id), 'a real part: ' + r.id); }
  for (const c of START_CLOTHES) assert.equal(price(c), 0, 'starting clothes are in the wardrobe at no cost: ' + c);
  assert.deepEqual(SHOP.items, []); assert.ok(SHOP.kits.length >= 5 && SHOP.kits.every(k => k.price > 0), 'M10: the survey kits are for sale');
});

test('buying: priced by the shop, gold taken once, owned for good, refusals say why', () => {
  const p = newProfile();
  assert.match(buyRefusal(p, T, 'nope'), /not for sale/);
  assert.match(buyRefusal(p, T, 'trail_jeep'), /already own/);
  assert.match(buyRefusal(p, T, 'rocket'), /need \d+ more gold/);
  assert.match(buyRefusal(p, T, 'tank'), /need \d+ more gold/);
  const r = applyBuy(p, T, 'bicycle');
  assert.ok(r.ok); assert.equal(p.gold, 200 - T.get('bicycle').price);
  assert.ok(owns(p, 'vehicles', 'bicycle'));
  assert.deepEqual(applyBuy(p, T, 'bicycle'), { ok: false, why: 'You already own that.' });
  const g = p.gold;
  assert.equal(applyBuy(p, T, 'tank').ok, false); assert.equal(p.gold, g, 'a refused buy costs nothing');
  applyBuy(p, T, 'hat:beanie'); assert.ok(owns(p, 'clothes', 'hat:beanie'));
});

test('paying: whole gold, positive only, one grant capped', () => {
  const p = newProfile();
  assert.deepEqual(applyGrant(p, 25.9), { ok: true, amount: 25 }); assert.equal(p.gold, 225);
  for (const bad of [0, -5, NaN, Infinity, 0.4]) assert.equal(applyGrant(p, bad).ok, false, String(bad));
  assert.equal(applyGrant(p, 1e9).amount, MAX_GRANT);
  assert.equal(p.gold, 225 + MAX_GRANT);
});

test('a broken or hand-edited save is repaired, and the starting things can never be lost', () => {
  assert.deepEqual(cleanProfile(null), newProfile());
  assert.deepEqual(cleanProfile('x'), newProfile());
  const p = cleanProfile({ gold: -50.5, owned: { vehicles: ['tank', 'tank', 7, '<b>'], clothes: [], items: 'x' }, jobs: { farming: { level: 3, done: [2, 1, 1, 'x'], upgrades: ['wide'], best: 12 }, 'BAD KEY': {} },
    ach: { first_job: 123, x: 'no' }, stats: { metres: 5000 }, seen: { jobs: ['farming'] }, look: [1], extra: 1 });
  assert.equal(p.gold, 0);
  assert.deepEqual(p.owned.vehicles, ['trail_jeep', 'tank']);
  assert.deepEqual(p.owned.clothes, START_CLOTHES);
  assert.deepEqual(p.jobs, { farming: { level: 3, done: [1, 2], upgrades: ['wide'], best: 12 } });
  assert.deepEqual(p.ach, { first_job: 123 }); assert.deepEqual(p.stats, { metres: 5000 }); assert.deepEqual(p.seen.jobs, ['farming']);
  assert.equal(p.look, null); assert.equal(p.extra, undefined);
  assert.equal(cleanProfile({ gold: 1e15 }).gold, 1e9);
});

test('server store: one live profile per key, a guest moves to their account once, accounts rows kept in the same file', () => {
  const writes = [];
  const store = createProfileStore({ initial: { 'acct:u1': { name: 'Ann', look: { race: 'elf' }, made: 1, rover: { gold: 999, owned: { vehicles: ['tank'] } } } }, persist: o => writes.push(JSON.parse(JSON.stringify(o))) });
  assert.equal(store.get('acct:u1').gold, 999, 'loaded from the file');
  assert.ok(store.get('acct:u1').owned.vehicles.includes('trail_jeep'), 'repaired on load');
  const a = store.get('dev:abc'), b = store.get('dev:abc');
  assert.equal(a, b, 'the same live object for every room');
  a.gold += 50; store.changed('dev:abc');
  assert.equal(store.adopt('acct:u1', 'dev:abc'), 'kept', 'an account that has a profile keeps it');
  assert.equal(store.adopt('acct:u2', 'dev:abc'), 'moved');
  assert.equal(store.peek('acct:u2'), a, 'the same object, so a room holding it keeps counting right');
  assert.equal(store.peek('dev:abc'), null, 'the guest copy is gone: the gold cannot be spent twice');
  assert.equal(store.adopt('acct:u3', 'dev:none'), 'new');
  store.accountsPersist({ 'acct:u1': { name: 'Ann B', look: { race: 'elf' }, made: 1, seen: 5, rover: { gold: 1 } }, 'acct:u9': { name: 'Zed', look: {} } });
  assert.ok(store.flush()); assert.equal(store.flush(), false, 'nothing new: no write');
  const f = writes.at(-1);
  assert.equal(f['acct:u1'].name, 'Ann B'); assert.equal(f['acct:u1'].rover.gold, 999, "accounts.js's stale copy never wins");
  assert.equal(f['acct:u9'].name, 'Zed'); assert.equal(f['acct:u9'].rover, undefined);
  assert.equal(f['acct:u2'].rover.gold, 250);
});

test('solo store: localStorage roverlands.profile, written on change, survives junk and a storage that throws', () => {
  const mem = new Map(), storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const s1 = localProfiles(storage);
  const p = s1.get('solo', { race: 'dwarf' });
  assert.equal(p.gold, 200); assert.deepEqual(p.look, { race: 'dwarf' });
  assert.ok(mem.has(PROFILE_KEY), 'a new profile is written at once');
  p.gold = 777; s1.changed();
  assert.equal(localProfiles(storage).get('solo').gold, 777, 'read back');
  mem.set(PROFILE_KEY, '{nope'); assert.equal(localProfiles(storage).get('solo').gold, 200);
  const boom = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const s2 = localProfiles(boom); assert.equal(s2.get('solo').gold, 200); s2.changed();
});
