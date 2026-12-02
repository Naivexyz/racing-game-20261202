// SUNSET COAST GP — entry program (program/v1).
// Copies game/ and screenshots/ from this repository to /output and writes
// /output/dossier.json with buildDossier from the kit's vendored library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Written for this entry: it only shells out to `cp` and `node` through
// the standard library, and it refuses loudly instead of handing in a
// half-copied game.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function fail(message) {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

const gameDir = join(repoRoot, 'game');
const shotsDir = join(repoRoot, 'screenshots');
if (!existsSync(join(gameDir, 'index.html'))) fail('game/index.html is missing');
if (!existsSync(shotsDir)) fail('screenshots/ is missing');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, 'game'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

let dossier;
try {
  dossier = buildDossier(out, caps);
} catch (err) {
  fail(`no dossier.json written: buildDossier refuses this entry: ${err.message}`);
}
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`main.ts: wrote ${out}/dossier.json (${dossier.length} bytes), game/ + screenshots/ copied`);
