// Writes a 1200×630 share card for each catalogue listing that has no photo.
// No snapshot means there is nothing to draw. The files are gitignored.

import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WIDTH = 1200;
const HEIGHT = 630;

export function cardsToRender(items) {
  return items.flatMap((item) => {
    const id = item?.activity?.id;
    if (typeof id !== 'string' || id.includes('/') || id.includes('\\') || id.includes('..')) {
      return [];
    }
    const urls = item.organization?.media_urls ?? [];
    const logo = item.organization?.logo_media_url ?? null;
    const photos = urls.filter((url) => url && url !== logo);
    if (photos.length > 0) {
      return [];
    }
    const title = item.activity.name_translations?.en || item.activity.name || 'Siu Tin Dei';
    return [{ id, title: String(title).slice(0, 90) }];
  });
}

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function cardSvg(title) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#fffaec"/>
  <rect x="48" y="48" width="1104" height="534" rx="24" fill="none" stroke="#f5c51b" stroke-width="8"/>
  <text x="96" y="220" font-family="Georgia, serif" font-size="36" fill="#6b4e0e">Siu Tin Dei</text>
  <text x="96" y="340" font-family="Georgia, serif" font-size="48" fill="#1c1917">${escapeXml(title)}</text>
</svg>`;
}

async function main() {
  const snapshotPath = (process.env.PUBLIC_WWW_CATALOGUE_SNAPSHOT_PATH ?? '').trim();
  if (!snapshotPath) {
    return;
  }
  const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'));
  const cards = cardsToRender(snapshot.items ?? []);
  if (cards.length === 0) {
    return;
  }
  const sharp = (await import('sharp')).default;
  const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/images/og/listings');
  mkdirSync(outDir, { recursive: true });
  for (const card of cards) {
    await sharp(Buffer.from(cardSvg(card.title))).png().toFile(path.join(outDir, `${card.id}.png`));
  }
  console.log(`Wrote ${cards.length} share cards`);
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isDirectRun) {
  await main();
}
