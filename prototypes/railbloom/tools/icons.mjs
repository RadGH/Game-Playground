// Pulls the Lucide icons the game uses out of the vendored bundle into js/ui/icons.js (SVG strings; ISC licence).
//   node tools/icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('../../../vendor/lucide/lucide.min.js', import.meta.url), 'utf8');
const exp = {}; new Function('exports', 'module', 'define', src)(exp, { exports: exp }, undefined);
const L = exp.icons || exp;
const WANT = ['menu', 'landmark', 'zap', 'droplet', 'heart-pulse', 'graduation-cap', 'trees', 'bus', 'train-front', 'tram-front', 'route', 'map',
  'layers', 'car', 'plane', 'eraser', 'hand', 'house', 'store', 'factory', 'square-dashed', 'x', 'check', 'rotate-cw', 'pause', 'play', 'fast-forward',
  'chevron-down', 'chevron-left', 'chevron-right', 'users', 'message-circle', 'map-pin', 'heart', 'repeat-2', 'flame', 'fuel', 'wind', 'sun', 'atom',
  'waves', 'tower-control', 'building-2', 'building', 'warehouse', 'school', 'hospital', 'flask-conical', 'circle-help', 'settings', 'save', 'folder-open',
  'share-2', 'bug', 'activity', 'sparkles', 'info', 'coins', 'gift', 'key-round', 'lock', 'unlock', 'tent', 'mountain', 'sailboat', 'ship', 'eye',
  'gauge', 'trending-up', 'trending-down', 'circle-alert', 'thumbs-up', 'megaphone', 'baby', 'star', 'trophy', 'helicopter', 'navigation', 'timer',
  'volume-2', 'volume-x', 'log-out', 'user-plus', 'qr-code', 'link', 'minus', 'plus', 'grid-3x3', 'construction', 'shovel', 'circle-dollar-sign',
  'calendar', 'cpu', 'leaf', 'cloud', 'moon', 'traffic-cone', 'siren', 'tree-pine', 'circle', 'arrow-up', 'trash-2', 'newspaper', 'globe', 'link-2',
  'package', 'clipboard-list', 'camera', 'life-buoy', 'medal', 'car-front', 'arrow-down-to-line', 'chevrons-up', 'chevrons-down', 'circle-check', 'rotate-ccw', 'locate-fixed'];
const pascal = s => s.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join('');
const out = {}, miss = [];
const toSvg = node => { const [tag, attrs, kids = []] = node; const a = Object.entries(attrs || {}).map(([k, v]) => `${k}="${v}"`).join(' '); return `<${tag} ${a}>${kids.map(toSvg).join('')}</${tag}>`; };
for (const n of WANT) {
  const ic = L[pascal(n)] || L[n];
  if (!ic) { miss.push(n); continue; }
  const kids = Array.isArray(ic[0]) && typeof ic[0][0] === 'string' && ic[0][0] !== 'svg' ? ic : (ic[2] || []);
  out[n] = kids.map(toSvg).join('');
}
writeFileSync(new URL('../js/ui/icons.js', import.meta.url), `// Lucide icons (v0.468.0, ISC licence — vendor/lucide), the subset this game uses; made by tools/icons.mjs.
const P = ${JSON.stringify(out, null, 0)};
/** An icon as an inline SVG string (stroke = currentColor). */
export function icon(name, size = 20, extra = '') {
  const d = P[name] || P['circle'];
  return \`<svg class="ic \${extra}" width="\${size}" height="\${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\${d}</svg>\`;
}
export const ICON_NAMES = Object.keys(P);
`);
console.log('icons', Object.keys(out).length, 'missing', miss.join(' '));
