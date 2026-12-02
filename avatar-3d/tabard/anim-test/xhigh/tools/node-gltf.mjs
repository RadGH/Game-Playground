// Node only: load a .glb with three's GLTFLoader (no textures needed: Tabard bodies and anims.glb carry none).
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
export function loadGlb(path) {
  const b = readFileSync(path), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  return new Promise((ok, fail) => new GLTFLoader().parse(ab, '', ok, fail));
}
