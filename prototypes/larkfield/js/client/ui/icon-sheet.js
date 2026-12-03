// The item-picture contact sheet (lessons rule 17, Part 3 "Icons": one style, reviewed as a sheet). Every item in
// data/items.json and every tool × tier, grouped by kind, at play size. Opened from the preview only: index.html?ui=icons
// (or preview('icons')); tests/walk.mjs walks it. Not in the ☰ menu — it is a review page, not a player screen.
import { openWin, esc } from './kit.js';
import { itemIcon, toolIcon } from './icons.js';
import { itemName, toolName } from './names.js';
import { allArtIds } from './item-art.js';
import { registerWindow } from './index.js';

const KIND_ORDER = ['seed', 'crop', 'fertiliser', 'product', 'forage', 'fish', 'bait', 'staple', 'dish', 'placeable', 'upgrade', 'vehicle', 'attachment', 'animal', 'building', 'wood', 'tree_seed', 'find', 'lost', 'gift', 'junk'];
const KIND_NAME = { seed: 'Seeds', crop: 'Crops', fertiliser: 'Fertiliser', product: 'Farm goods', forage: 'Forage', fish: 'Fish', bait: 'Bait', staple: 'Kitchen staples', dish: 'Dishes', placeable: 'Farm pieces', upgrade: 'Upgrades', vehicle: 'Vehicles', attachment: 'Attachments', animal: 'Animals', building: 'Buildings', wood: 'Wood', gift: 'Gifts', junk: 'Junk', tool: 'Tools', tree_seed: 'Tree seeds', find: 'Dug finds', lost: 'Lost things' };

/** Pure: the sheet's groups → [{ kind, name, cells: [{ html, label }] }]. */
export function sheetGroups(data) {
  const { items, tools } = allArtIds(data);
  const by = new Map();
  for (const id of items) { const k = data.items[id]?.kind || 'junk'; if (!by.has(k)) by.set(k, []); by.get(k).push({ html: itemIcon(id, 36, data), label: itemName(id) }); }
  const groups = [...by.keys()].sort((a, b) => (KIND_ORDER.indexOf(a) + 99) % 99 - (KIND_ORDER.indexOf(b) + 99) % 99).map(k => ({ kind: k, name: KIND_NAME[k] || k, cells: by.get(k) }));
  groups.push({ kind: 'tool', name: KIND_NAME.tool, cells: tools.map(t => ({ html: toolIcon(t.id, t.tier, 36, data), label: toolName(t.id, t.tier) })) });
  return groups;
}

function openSheet(ui) {
  return openWin({
    id: 'icons', title: 'Item pictures', size: 'wide', cls: 'lf-icons',
    render(body) {
      body.innerHTML = sheetGroups(ui.data).map(g => `<section class="lf-icons-group"><h3 class="lf-h3">${esc(g.name)} <small>${g.cells.length}</small></h3>
        <ul class="lf-icons-grid">${g.cells.map(c => `<li>${c.html}<span>${esc(c.label)}</span></li>`).join('')}</ul></section>`).join('');
    },
  });
}

registerWindow('icons', openSheet);
