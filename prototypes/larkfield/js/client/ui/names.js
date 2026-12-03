// Every id a player could see goes through here (lessons rule 2): items, people, places, skills, perks, weather,
// seasons, weekdays, quality grades, verbs. A missing name never shows the raw id: it falls back to plain words
// ("spinach_seed" → "Spinach seed"), and the names test makes sure no known id ever needs that fallback.
// Pure: setNames(data) once with the loaded data files (items, people, skills, weather-words, shops, crops, places).

let D = {};
export function setNames(data) { D = data || {}; }
export const nameData = () => D;

/** Last resort: never an underscore, never a lower-case code word. */
export function plain(id) {
  const s = String(id ?? '').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}
const row = (file, id) => (id && !String(id).startsWith('_') ? D[file]?.[id] : null);

export const SEASONS = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
export const WEEKDAYS = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
export const QUALITY = ['Fair', 'Good', 'Fine', 'Prize'];
export const SURE = { sure: 'sure', fairly: 'fairly sure', maybe: 'a maybe' };
export const BANDS = ['Stranger', 'Acquaintance', 'Acquaintance', 'Neighbour', 'Neighbour', 'Friend', 'Friend', 'Good friend', 'Good friend', 'Close friend', 'Close friend'];
export const MOODS = { cheerful: 'Cheerful', content: 'Content', fine: 'Fine', low: 'Low', cross: 'Cross' };
const VERBS = { auto: 'Use', till: 'Till', water: 'Water', plant: 'Plant', harvest: 'Harvest', scythe: 'Cut', clear: 'Clear', fertilise: 'Fertilise',
  place: 'Place', pick_up: 'Pick up', chop: 'Chop', split: 'Split', cast: 'Cast', reel: 'Reel in', forage: 'Pick', talk: 'Talk', pet: 'Pet',
  brush: 'Brush', milk: 'Milk', shear: 'Shear', collect: 'Collect', feed: 'Feed', open: 'Open', load: 'Load', unload: 'Unload', refill: 'Refill',
  read: 'Read', sit: 'Sit', search: 'Search' };
const TOOLS = { hoe: 'Hoe', watering_can: 'Watering can', axe: 'Axe', scythe: 'Scythe', fishing_rod: 'Fishing rod', maul: 'Splitting maul' };
const TIERS = { basic: 'Basic', copper: 'Copper', steel: 'Steel', gold: 'Gold' };
const KINDS = { crop: 'Crop', seed: 'Seeds', fish: 'Fish', forage: 'Forage', dish: 'Dish', staple: 'Pantry', product: 'Farm goods', wood: 'Wood',
  tool: 'Tool', placeable: 'Farm supplies', gift: 'Gift', junk: 'Junk', key: 'Key', bait: 'Bait',
  tree_seed: 'Tree seed', find: 'Dug find', lost: 'Lost thing', upgrade: 'Tool upgrade', fertiliser: 'Fertiliser',
  vehicle: 'Vehicle', attachment: 'Tractor attachment', animal: 'Animal', building: 'Farm building' };
const SKILLS = { farming: 'Farming', forestry: 'Forestry', ranching: 'Ranching', fishing: 'Fishing', foraging: 'Foraging', cooking: 'Cooking', trade: 'Trade' };
const BUFFS = { steady: 'Steady', well_fed: 'Well fed', warm: 'Warm start' };
const VEHICLES = { bicycle: 'Bicycle', hatchback: 'Hatchback', pickup: 'Pickup', jeep: 'Jeep', box_truck: 'Box truck', tractor: 'Tractor' };
const PLACES = { lark_hollow: 'Lark Hollow', coldwell: 'Coldwell farm', square: 'the square', post_office: 'the post office', store: 'Vance General Store',
  general: 'Vance General Store', feed_seed: 'Ostrander Feed & Seed', kettle: 'the Kettle', inn: 'the Sheaf & Lantern', market: 'the Saturday market',
  council: 'the council hall', chapel: 'the chapel hall', library: 'the library', radio: 'the radio shack', home: 'home', lake: 'Stillwater Lake', town: 'Larkfield' };
const SPOTS = { counter: 'at the counter', booth_1: 'in a booth', booth_2: 'in a booth', armchair: 'in the armchair', bed: 'asleep', browse: 'browsing',
  flower_bed: 'by the flower bed', choir: 'in the choir', tea: 'having tea', chair: 'at the meeting', yard: 'in the yard', field: 'in the field', fence: 'at your fence',
  porch: 'on the porch', table: 'at the table', fireside: 'by the fire', desk: 'at the radio desk', kitchen: 'in the kitchen' };

export function itemName(id) { return row('items', id)?.name || plain(id); }
export function itemKind(id) { const k = row('items', id)?.kind; return k ? KINDS[k] || plain(k) : ''; }
export function personName(id, { full = false } = {}) { const p = row('people', id); return p ? (full ? p.name : p.short || p.name) : plain(id); }
export function personRole(id) { const p = row('people', id); return p?.role || (p?.job ? plain(p.job) : ''); }
export function seasonName(s) { return SEASONS[s] || plain(s); }
export function weekdayName(d, short = false) { const n = WEEKDAYS[d] || plain(d); return short ? n.slice(0, 3) : n; }
export function weatherWord(k) { return row('weather-words', k)?.word || plain(k); }
export function weatherLine(k) { return row('weather-words', k)?.line || weatherWord(k); }
export function qualityWord(q) { return QUALITY[Math.max(0, Math.min(3, q | 0))]; }
export function sureWord(s) { return SURE[s] || plain(s); }
export function skillName(id) { return row('skills', id)?.name || SKILLS[id] || plain(id); }
export function perkName(skill, perk) { return D.skills?.[skill]?.perkText?.[perk]?.name || findPerk(perk)?.name || plain(perk); }
export function perkText(skill, perk) { return D.skills?.[skill]?.perkText?.[perk]?.text || findPerk(perk)?.text || ''; }
function findPerk(perk) { for (const [k, s] of Object.entries(D.skills || {})) if (!k.startsWith('_') && s.perkText?.[perk]) return s.perkText[perk]; return null; }
export function verbName(v) { return VERBS[v] || plain(v); }
export function toolName(id, tier) { return `${tier && tier !== 'basic' ? (TIERS[tier] || plain(tier)) + ' ' : ''}${TOOLS[id] || itemName(id)}`; }
export function buffName(id) { return BUFFS[id] || plain(id); }
export function vehicleName(id) { return VEHICLES[id] || row('vehicles', id)?.name || plain(id); }
export function shopName(id) { return row('shops', id)?.name || PLACES[id] || plain(id); }
export function placeName(id) { const [p] = String(id || '').split(/[.:]/); return row('places', p)?.name || PLACES[p] || plain(p); }
/** "post_office:counter" → "at the post office, at the counter" style words for the People screen. */
export function spotWords(spec) {
  const [p, s] = String(spec || '').split(':');
  return s ? `${placeName(p)}, ${SPOTS[s] || plain(s).toLowerCase()}` : placeName(p);
}
export function bandName(level) { return BANDS[Math.max(0, Math.min(10, level | 0))]; }
export function moodWord(m) { return MOODS[m] || plain(m); }
export function cropName(id) { return row('crops', id)?.name || itemName(id); }

/** 0–1559 minutes from midnight → "9:40" (24-hour clock, past midnight wraps: 1500 → "1:00"). */
export function clockText(minute) {
  const m = ((Math.round(+minute || 0) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}
/** An hour number from shops.json (17, or 25 for 1 am) → "17:00". */
export function hourText(h) { return clockText(Math.round((+h || 0) * 60)); }
/** { season, day, year? } → "Spring 5" (with ", year 2" after year 1 when asked). */
export function dateText(d, { year = false } = {}) {
  if (!d) return '';
  return `${seasonName(d.season)} ${d.day}${year && d.year > 1 ? `, year ${d.year}` : ''}`;
}
