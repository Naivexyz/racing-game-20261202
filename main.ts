// SUNSET COAST GP — entry program (program/v1).
// Copies game/ and screenshots/ from this repository to /output and writes
// /output/dossier.json with buildDossier from the kit's vendored library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Written for this entry: it only shells out to `cp` and `node` through
// the standard library, and it refuses loudly instead of handing in a
// half-copied game.

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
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

// /output is a mount point the grader owns: never remove, rename, recreate
// or chmod it — only write inside it (it starts empty per execution).
// rmSync(out, { recursive: true }) fails with EACCES and exits 1.
mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, 'game'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });
// cpSync copies the read-only (0444) modes from /bot: make the copies
// world-readable/writable-by-owner so the grader (another user) can read
// them and a second run can overwrite them.
function chmodTree(dir) {
  // chmod the directory itself first: cpSync copies the read-only modes
  // from /bot, and the grader reads /output as another user.
  chmodSync(dir, 0o755);
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      chmodTree(p);
    } else {
      chmodSync(p, 0o644);
    }
  }
}
chmodTree(join(out, 'game'));
chmodTree(join(out, 'screenshots'));

let dossier;
try {
  dossier = buildDossier(out, caps);
} catch (err) {
  fail(`no dossier.json written: buildDossier refuses this entry: ${err.message}`);
}
writeFileSync(join(out, 'dossier.json'), dossier);
chmodSync(join(out, 'dossier.json'), 0o644);
console.log(`main.ts: wrote ${out}/dossier.json (${dossier.length} bytes), game/ + screenshots/ copied`);
