// Ajoute l'en-tête copyright/licence à tous les fichiers source du projet.
// Usage : node scripts/add-headers.mjs
import { readdirSync, readFileSync, writeFileSync, statSync } from "fs";
import { join, extname } from "path";
import { fileURLToPath } from "url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const HEADER = "Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later";
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "standalone"]);
const EXTS = new Set([".ts", ".tsx", ".js", ".mjs", ".prisma", ".css"]);

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) yield* walk(full);
    else if (EXTS.has(extname(entry))) yield full;
  }
}

let count = 0;
for (const file of walk(ROOT)) {
  const content = readFileSync(file, "utf8");
  if (content.includes("SPDX-License-Identifier")) continue;
  const header = extname(file) === ".css" ? `/* ${HEADER} */\n\n` : `// ${HEADER}\n\n`;
  writeFileSync(file, header + content);
  count++;
}
console.log(`${count} fichier(s) mis à jour.`);
