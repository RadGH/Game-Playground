// data/tuning.json (PLAN §8, game-standards §12.3): every key in the panel's format, every §8 key present, the pending
// list a subset of the keys, and no key silently unread (a key is either read by code or listed as pending).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { makeTuning } from '../../../shared/tune.js';

const T = JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url), 'utf8'));
const pending = JSON.parse(readFileSync(new URL('./tuning-pending.json', import.meta.url), 'utf8')).keys;
const keys = Object.keys(T).filter(k => !k.startsWith('_'));

// PLAN §8, every row expanded (a/b/c rows are one key each); last line: keys added after the PLAN (round 2, B: animal care reach; round 3, B: dusk, vehicle mud)
const PLAN8 = `cal.daysPerSeason cal.realSecondsPerGameHour cal.dayStartHour cal.passOutHour day.passOutWakeHour day.passOutEnergyPct
save.resumeEverySec energy.max energy.lateBedPenaltyPerHalfHour energy.tiredActionTime energy.tiredWalk energy.hoe energy.water
energy.axe energy.maul energy.cast energy.scythe energy.benchPer10Min energy.warmStartBonus energy.napEnergy move.jog move.walk
move.tiredFactor crops.graceDays crops.giantChance crops.doubleChance crops.heirloomChance crops.volunteerChance
crops.untendedRevertDays crops.droughtRevertDays quality.waterWeight quality.soilWeight quality.levelWeight quality.random
quality.good quality.fine quality.prize quality.mul.good quality.mul.fine quality.mul.prize soil.start soil.startNew
soil.fallowPerDay soil.rotationBonus soil.sameFamilyPenalty soil.clover weather.biome weather.waterMm weather.lightningChance
weather.lightningTwoChance weather.lightningFruitTrees weather.rodRadius weather.bonusRadio weather.bonusLookout
tools.sturdyPrice tools.masterPrice tools.canSize.basic tools.canSize.sturdy tools.canSize.master tools.axeSwings.basic
tools.axeSwings.sturdy tools.axeSwings.master tools.maulSwings.basic tools.maulSwings.sturdy tools.maulSwings.master bag.slots
bag.stack vehicles.crateSize vehicles.speed.bicycle vehicles.speed.hatchback vehicles.speed.pickup vehicles.speed.jeep
vehicles.speed.horse vehicles.speed.boxtruck vehicles.speed.tractor vehicles.steerRate vehicles.reverseAngle
vehicles.reverseSpeed vehicles.laneAssist vehicles.bubbleMargin vehicles.stopGap tractor.rowSeconds trailer.jackknifeMax
forest.respawnDays forest.seasonDays forest.piecesPerLog forest.autumnMul forest.winterMul heat.seasonedPerNight
heat.greenPerNight animals.birthChance animals.pet animals.brush animals.outside animals.unfed animals.noWater animals.drift
animals.hayPrice pets.dogsPerPlayer pets.catsPerPlayer pets.maxPerFarm pets.leadDistance fish.waitMin fish.waitMax
fish.hookWindow fish.redSlipSeconds fish.junkChance fish.range.basic fish.range.sturdy fish.range.master forage.perArea.meadow
forage.perArea.wood forage.perArea.river forage.perArea.isle forage.perArea.upper forage.glintRange cook.minutes
econ.startCoins econ.indexPull econ.indexNoise econ.indexMin econ.indexMax econ.glutPer10 econ.glutFloor econ.stallMul
econ.stallPerHour econ.hallMul econ.contractMul econ.depotMul econ.orderMulMin econ.orderMulMax skills.curve
skills.perkChangeCost farm.pointsPerCoins farm.levelPoints farm.levelEarliestDay intro.perDay projects.buildDays
projects.maxOpen friend.levelPoints friend.firstTalk friend.giftLoved friend.giftLiked friend.giftNeutral friend.giftDisliked
friend.birthdayMul friend.giftsPerWeek friend.decayAfterDays friend.decayPerDay people.maxBodiesNear people.farCopyDistance
cam.pitch cam.zoomNear cam.zoomNormal cam.zoomFar cam.zoomDrive cam.portraitZoom cam.lookAhead cam.lookAheadDrive cam.ease pixel.cellsShort
pixel.portraitCellFactor pixel.dither talk.charsPerSecond notify.toastSeconds notify.queueMax notify.dedupeSeconds
notify.staleSeconds coop.pauseWhenAllInMenus coop.seatKeepMinutes coop.emptyCloseMinutes coop.guestSpendLimit
animals.reach animals.yardReach animals.dusk vehicles.mudPerMetre vehicles.mudRain`.split(/\s+/).filter(Boolean);

test('tuning.json parses and every entry has the panel format', () => {
  assert.equal(typeof T._doc, 'string');
  for (const k of keys) {
    const e = T[k];
    for (const f of ['value', 'label', 'group', 'unit']) assert.ok(f in e, `${k}.${f}`);
    if (typeof e.value === 'number') {
      for (const f of ['min', 'max', 'step']) assert.equal(typeof e[f], 'number', `${k}.${f}`);
      assert.ok(e.min <= e.value && e.value <= e.max, `${k}: ${e.min} ≤ ${e.value} ≤ ${e.max}`);
      assert.ok(e.step > 0 && e.step <= e.max - e.min, `${k} step`);
    } else {
      assert.equal(e.edit, 'text', `${k}: a text / array value says edit: 'text'`);
    }
  }
});

test('every PLAN §8 key is there, and nothing else', () => {
  assert.deepEqual([...keys].sort(), [...new Set(PLAN8)].sort());
});

test('the shared tuning panel reads it', () => {
  const live = makeTuning(T);
  assert.equal(live['cal.realSecondsPerGameHour'], 48);
  assert.equal(live['econ.startCoins'], 500);
  assert.equal(Object.keys(live).length, keys.filter(k => typeof T[k].value === 'number').length);
});

test('pending ⊆ keys; every key is either read by code or pending (never both)', () => {
  for (const k of Object.keys(pending)) assert.ok(k in T, `pending ${k} is a tuning key`);
  const src = [];
  const walk = d => { for (const n of readdirSync(d)) { const p = new URL(n, d); if (statSync(p).isDirectory()) walk(new URL(n + '/', d)); else if (/\.m?js$/.test(n)) src.push(readFileSync(p, 'utf8')); } };
  walk(new URL('../js/', import.meta.url));
  const code = src.join('\n');
  for (const k of keys) {
    const read = code.includes(`'${k}'`) || code.includes(`"${k}"`);
    if (pending[k]) assert.equal(read, false, `${k} is read now: remove it from tests/tuning-pending.json`);
    else assert.equal(read, true, `${k} has no reader: read it or list it in tests/tuning-pending.json`);
  }
});
