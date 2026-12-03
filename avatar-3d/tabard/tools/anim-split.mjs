// Split a sampled Chibi kit into one file per clip (2026-12-03, games wiring): data/anims/chibi-<kit>.json ->
// data/anims/chibi-<kit>/<clip>.json, each with the kit's rig and that one clip. js/anims-extra.js fetches the kits in
// its SPLIT list clip by clip, so a game that wants a stagger, a fall and riding does not download 1.3 MB of emotes,
// work and fishing. Run after tools/anim-bake.mjs re-samples a split kit.
//   node avatar-3d/tabard/tools/anim-split.mjs [kit=bare]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const kit = process.argv[2] || 'bare';
const dir = new URL('../data/anims/', import.meta.url);
const src = JSON.parse(readFileSync(new URL(`chibi-${kit}.json`, dir), 'utf8'));
const out = new URL(`chibi-${kit}/`, dir); mkdirSync(out, { recursive: true });
let n = 0, bytes = 0;
for (const [name, clip] of Object.entries(src.clips)) {
  const txt = JSON.stringify({ ...src, clips: { [name]: clip } });
  writeFileSync(new URL(`${name}.json`, out), txt); n++; bytes += txt.length;
}
console.log(`chibi-${kit}: ${n} clip files, ${(bytes / 1024).toFixed(0)} kB in all`);
