// Lets `node --test prototypes/kindlewild/tests/` work on Node 22, which resolves a directory
// argument as a module (this file) rather than searching it. It loads every *.test.mjs here.
// The usual way is still a glob: node --test 'prototypes/kindlewild/tests/*.test.mjs'
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.test.mjs')).sort()) await import(pathToFileURL(path.join(dir, f)).href);
