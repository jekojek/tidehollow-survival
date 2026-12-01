// Tidehollow — the entrypoint (Node 22, standard library only).
// One job: hand the game in. Copy game/ and screenshots/ from beside this
// file to /output and write /output/dossier.json with the vendored
// make.fun library, byte for byte what the gate rebuilds. Runs twice;
// both runs must write the same bytes (they do: plain file copies).

import { cpSync, existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Never write into the source tree, and never let a previous run's files
// linger: a stale screenshot or dossier in a reused output directory
// would ship as if it were this run's.
if (resolve(out) === resolve(here)) {
  console.error('main.ts: refusing to write into the source directory');
  process.exitCode = 1;
} else {
  rmSync(join(out, 'game'), { recursive: true, force: true });
  rmSync(join(out, 'screenshots'), { recursive: true, force: true });
  rmSync(join(out, 'dossier.json'), { force: true });
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest
// refuse an entry the scorer would refuse.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
