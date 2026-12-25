// Pulls the Lucide icons the game uses out of the vendored bundle into js/ui/icons.js (SVG strings; ISC licence).
//   node tools/icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('../../../vendor/lucide/lucide.min.js', import.meta.url), 'utf8');
const exp = {}; new Function('exports', 'module', 'define', src)(exp, { exports: exp }, undefined);
const L = exp.icons || exp;
const WANT = ['menu', 'x', 'check', 'pause', 'play', 'fast-forward', 'chevron-up', 'chevron-down', 'chevron-left', 'chevron-right', 'pickaxe', 'shovel', 'axe',
  'tree-pine', 'hammer', 'brick-wall', 'door-open', 'door-closed', 'shield', 'swords', 'users', 'user', 'user-plus', 'bed', 'bed-double', 'utensils', 'cooking-pot',
  'beer', 'sprout', 'package', 'key-round', 'flame-kindling', 'heart-pulse', 'landmark', 'coins', 'gem', 'crown', 'compass', 'music', 'skull', 'angry', 'heart',
  'thermometer', 'waves', 'mountain', 'cloud-lightning', 'store', 'info', 'settings', 'save', 'folder-open', 'bug', 'activity', 'sparkles', 'newspaper', 'trash-2',
  'eraser', 'layers', 'arrow-down-to-line', 'target', 'lock', 'lock-open', 'eye', 'message-circle', 'smile', 'frown', 'meh', 'droplet', 'flame', 'wheat', 'circle-help',
  'map-pin', 'list', 'scroll', 'clock', 'sun', 'moon', 'house', 'star', 'flag', 'castle', 'tent', 'footprints', 'log-out', 'rotate-ccw', 'rotate-cw', 'locate-fixed',
  'hand', 'book-open', 'volume-2', 'volume-x', 'trophy', 'square-dashed', 'circle', 'plus', 'minus', 'shield-alert', 'shield-check', 'sword', 'hand-coins', 'goal',
  'circle-alert', 'thumbs-up', 'thumbs-down', 'move', 'gauge', 'sparkle', 'wrench', 'anvil', 'drama', 'party-popper', 'scale', 'shapes', 'sofa', 'armchair', 'lamp',
  'warehouse', 'leaf', 'bird', 'dices', 'mic', 'scroll-text', 'stethoscope', 'flower', 'droplets', 'gavel', 'flag-triangle-right', 'route', 'magnet', 'grid-3x3'];
const pascal = s => s.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join('');
const out = {}, miss = [];
const toSvg = node => { const [tag, attrs, kids = []] = node; const a = Object.entries(attrs || {}).map(([k, v]) => `${k}="${v}"`).join(' '); return `<${tag} ${a}>${kids.map(toSvg).join('')}</${tag}>`; };
for (const n of WANT) {
  const ic = L[pascal(n)] || L[n];
  if (!ic) { miss.push(n); continue; }
  const kids = Array.isArray(ic[0]) && typeof ic[0][0] === 'string' && ic[0][0] !== 'svg' ? ic : (ic[2] || []);
  out[n] = kids.map(toSvg).join('');
}
writeFileSync(new URL('../js/ui/icons.js', import.meta.url), `// Lucide icons (ISC licence — vendor/lucide), the subset this game uses; made by tools/icons.mjs.
const P = ${JSON.stringify(out, null, 0)};
/** An icon as an inline SVG string (stroke = currentColor). */
export function icon(name, size = 20, extra = '') {
  const d = P[name] || P['circle'];
  return \`<svg class="ic \${extra}" width="\${size}" height="\${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\${d}</svg>\`;
}
export const ICONS = Object.keys(P);
`);
console.log('icons', Object.keys(out).length, 'missing', miss.join(' '));
