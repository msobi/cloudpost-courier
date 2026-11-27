// Cloudpost Courier — the hand-in program (Node 22, standard library only).
//
// The game itself is the static site in game/: plain files a desktop browser
// loads with no build step and no network. This program packages an entry:
// it copies game/ and screenshots/ from beside this file into the output
// directory and writes dossier.json there with buildDossier from the vendored
// make.fun library, so the dossier is exactly the bytes the gate rebuilds.
//
// In the grader the output directory is /output; anywhere else the
// MAKEFUN_OUTPUT_DIR environment variable names it:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Copy the two payload trees. cpSync is deterministic for a fixed source
// tree, so the grader's two runs write identical bytes.
mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The dossier, under the scorer's own caps: the source text the judge reads
// is capped, screenshots are at most 4 files of at most 256 KiB, and game/
// holds at most 993 entries, 48 MiB in all, no path over 1,000 bytes.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
