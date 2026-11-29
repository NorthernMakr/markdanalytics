// Lets `node --test tools/sdr-check/` work: Node 22 treats a directory argument as a module, so this
// file loads every unit test. (The browser test, test/e2e.test.mjs, runs only when the demo site is up.)
import { readdirSync } from 'node:fs';
const dir = new URL('./test/', import.meta.url);
for (const f of readdirSync(dir).filter((x) => x.endsWith('.test.mjs')).sort()) await import(new URL(f, dir));
