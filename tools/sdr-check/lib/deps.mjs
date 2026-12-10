// Finds the checker's two outside packages (Playwright, read-excel-file) wherever they are installed:
// 1) next to the checker (a normal npm install in this repository or in the checker's own folder),
// 2) in the folder named by SDR_CHECK_DEPS, the folder that holds node_modules (the Claude Code plugin
//    installs them in its data folder),
// 3) in the global npm folder.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function bases() {
  const out = [import.meta.url];
  if (process.env.SDR_CHECK_DEPS) out.push(pathToFileURL(path.resolve(process.env.SDR_CHECK_DEPS) + path.sep).href);
  try { out.push(pathToFileURL(execSync('npm root -g', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() + path.sep).href); } catch { /* no npm */ }
  return out;
}

export function requireDep(name, hint) {
  for (const base of bases()) {
    try { return createRequire(base)(name); } catch { /* try the next place */ }
  }
  throw new Error(hint || `${name} was not found.`);
}

// For packages that are ES modules: resolve the file, then import it (a bare import ignores SDR_CHECK_DEPS).
export async function importDep(name, hint) {
  for (const base of bases()) {
    let file;
    try { file = createRequire(base).resolve(name); } catch { continue; }
    return import(pathToFileURL(file).href);
  }
  throw new Error(hint || `${name} was not found.`);
}

export const INSTALL_HINT = 'Install the checker\'s two packages first: run "npm install" in tools/sdr-check (or set SDR_CHECK_DEPS to a folder where they are installed), then "npx playwright install chromium".';
