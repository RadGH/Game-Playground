// Node only: resolve the browser import map ('three', 'three/addons/…') to the vendored copy, so the clip builder
// (../retarget.js) and the Chibi motion modules run in node for quick numbers. Use: node --import ./tools/three-hook.mjs …
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
const vendor = new URL('../../../../../vendor/three/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`
const V = ${JSON.stringify(vendor)};
export async function resolve(spec, ctx, next) {
  if (spec === 'three') return { url: V + 'three.module.js', shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: V + 'addons/' + spec.slice(13), shortCircuit: true };
  return next(spec, ctx);
}`), pathToFileURL('./'));
