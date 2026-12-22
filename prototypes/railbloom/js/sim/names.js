// Town names (and later street and people names) from seeded parts. Original words only.
import { hash01 } from './rng.js';

const HEADS = ['Ash', 'Brook', 'Cedar', 'Clay', 'Elm', 'Fair', 'Fern', 'Glen', 'Hart', 'Hazel', 'High', 'Holly', 'Kings', 'Lake', 'Lark',
  'Maple', 'Marsh', 'Mill', 'North', 'Oak', 'Pine', 'Quarry', 'Red', 'River', 'Rose', 'Salt', 'Silver', 'South', 'Stone', 'Sun', 'Thorn',
  'West', 'East', 'Willow', 'Wren', 'Copper', 'Bright', 'Harbor', 'Juniper', 'Linden', 'Bay', 'Cliff', 'Clear', 'Iron', 'Gold'];
const TAILS = ['ford', 'field', 'ton', 'ville', 'wood', 'haven', 'port', 'dale', 'mouth', 'bridge', 'gate', 'stead', 'side', 'mere',
  'water', 'ridge', 'view', 'crest', 'hollow', 'bury', 'worth', 'wick', 'point', 'brook', 'vale', 'shore', 'park', 'heights'];
const BY_TRAIT = { port: ['port', 'mouth', 'haven', 'shore'], beach: ['shore', 'point', 'haven', 'bay'], mountain: ['ridge', 'crest', 'heights', 'view'],
  forest: ['wood', 'hollow', 'grove'], farm: ['field', 'stead', 'dale'], ore: ['gate', 'ridge', 'worth'], hills: ['view', 'crest', 'dale'] };

export function townName(seed, n, trait = 'plain', taken = []) {
  for (let t = 0; t < 40; t++) {
    const h = hash01(seed, n, t, 41), k = hash01(seed, n, t, 43);
    const head = HEADS[Math.floor(h * HEADS.length)];
    const tails = (BY_TRAIT[trait] && k < 0.55) ? BY_TRAIT[trait] : TAILS;
    let tail = tails[Math.floor(hash01(seed, n, t, 47) * tails.length)];
    if (head.toLowerCase().endsWith(tail.slice(0, 2))) continue;
    const name = tail.length > 4 && hash01(seed, n, t, 53) < 0.2 ? `${head} ${tail[0].toUpperCase()}${tail.slice(1)}` : head + tail;
    if (!taken.includes(name)) return name;
  }
  return `Town ${n + 1}`;
}

const FIRST = ['Ada', 'Ben', 'Cleo', 'Dev', 'Elena', 'Femi', 'Gus', 'Hana', 'Ivo', 'Jade', 'Kai', 'Lena', 'Milo', 'Nora', 'Omar', 'Pia',
  'Quinn', 'Rosa', 'Sami', 'Tess', 'Uma', 'Vik', 'Wren', 'Yara', 'Zane', 'Ari', 'Bea', 'Cal', 'Dina', 'Eli', 'Faye', 'Gio', 'Ines', 'Joel',
  'Kira', 'Leo', 'Maya', 'Nico', 'Olga', 'Paz', 'Ravi', 'Sia', 'Theo', 'Vera', 'Wes', 'Xia', 'Yusuf', 'Zoe', 'Amir', 'Bo', 'Chen', 'Dara'];
const LAST = ['Abara', 'Becker', 'Costa', 'Dahl', 'Eze', 'Ferro', 'Grant', 'Holm', 'Ibarra', 'Jansen', 'Kowal', 'Lund', 'Moreau', 'Nakai',
  'Ortiz', 'Price', 'Quist', 'Reyes', 'Sato', 'Tran', 'Ueda', 'Varga', 'Wolfe', 'Young', 'Zeller', 'Banks', 'Cole', 'Doyle', 'Ellis', 'Ford'];
/** A citizen: { name, handle } from a seed number. */
export function citizen(seed, n) {
  const f = FIRST[Math.floor(hash01(seed, n, 1, 61) * FIRST.length)], l = LAST[Math.floor(hash01(seed, n, 2, 67) * LAST.length)];
  const style = Math.floor(hash01(seed, n, 3, 71) * 4);
  const num = Math.floor(hash01(seed, n, 4, 73) * 90) + 10;
  const handle = style === 0 ? `${f.toLowerCase()}_${l.toLowerCase()}` : style === 1 ? `${f.toLowerCase()}${num}` : style === 2 ? `${f[0].toLowerCase()}${l.toLowerCase()}` : `${l.toLowerCase()}.${f.toLowerCase()}`;
  return { name: `${f} ${l}`, handle };
}
