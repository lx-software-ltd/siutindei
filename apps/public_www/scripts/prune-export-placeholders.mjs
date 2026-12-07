// Next.js static export needs at least one param for each dynamic route.
// With an empty catalogue the build passes a placeholder id, then this step
// removes those pages so the published site has no fictional activity or
// landing pages. Real ids and activity type slugs are never this value.

import { existsSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

const PLACEHOLDER_ID = '__export_placeholder__';
const outDir = path.resolve('out');

function removePlaceholders(dir) {
  if (!existsSync(dir)) {
    return;
  }
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.name === PLACEHOLDER_ID) {
      rmSync(full, { recursive: true, force: true });
      console.log(`Removed export placeholder ${path.relative(outDir, full)}`);
      continue;
    }
    removePlaceholders(full);
  }
}

removePlaceholders(outDir);
