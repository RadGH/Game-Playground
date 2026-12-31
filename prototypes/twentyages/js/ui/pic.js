// A painted icon from the sheet, and which one belongs to a spell or an item.
import { AT, COLS, ROWS } from './icon-map.js';
export const pic = (n, cls = '') => { const i = AT[n]; return i === undefined ? '' : `<i class="ic ${cls}" style="background-position:${(i % COLS) / (COLS - 1) * 100}% ${Math.floor(i / COLS) / (ROWS - 1) * 100}%"></i>`; };
export const spellPic = (cls, k) => ({ 'warrior:crit': 'w-crit', 'ranger:nova': 'r-nova', 'cleric:orbs': 'c-orbs' })[cls + ':' + k] ?? k;
const ITEM = [[/healing-potion/, 'potion-heal'], [/mana-potion/, 'potion-mana'], [/invisibility/, 'potion-shadow'], [/speed-potion/, 'potion-speed'], [/life-potion/, 'potion-life'], [/gift-of-(\w+)/, 'gift-$1'], [/wards/, 'ward'], [/scroll/, 'scroll'], [/horn/, 'horn'], [/old-map/, 'map'], [/medicine/, 'medicine'], [/magical/, 'magic-potion'], [/statue/, 'statue'], [/book/, 'book'], [/armor/, 'armor'], [/helm/, 'helm'], [/claymore/, 'claymore'], [/wand/, 'wand'], [/weapon/, 'weapon']];
export const itemPic = k => { if (AT[k] !== undefined) return k; for (const [re, to] of ITEM) { const m = re.exec(k); if (m) return to.replace('$1', m[1] ?? ''); } return 'trade'; };
