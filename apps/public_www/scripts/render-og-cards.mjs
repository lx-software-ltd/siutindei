// Writes a 1200×630 share card for each catalogue listing that has no photo.
// No snapshot means there is nothing to draw. The files are gitignored.

import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WIDTH = 1200;
const HEIGHT = 630;
const FONT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fonts/DroidSansFallbackFull.ttf');
const CJK = /[\u2e80-\u9fff\u3000-\u303f\uff00-\uffef]/;
const LINE_UNITS = 20;

function textOf(value) {
  return String(value ?? '').trim();
}

function units(char) {
  return CJK.test(char) ? 1 : 0.55;
}

/** Break a title so each line fits the card, at most three lines. */
export function wrapTitle(text, maxLines = 3) {
  let rest = textOf(text);
  const lines = [];
  while (rest && lines.length < maxLines) {
    let used = 0;
    let end = 0;
    let lastSpace = -1;
    for (let index = 0; index < rest.length; index += 1) {
      const next = used + units(rest[index]);
      if (rest[index] === ' ') {
        lastSpace = index;
      }
      if (next > LINE_UNITS && end > 0) {
        break;
      }
      used = next;
      end = index + 1;
    }
    let cut = end;
    if (end < rest.length && lastSpace > 0) {
      cut = lastSpace;
    }
    let line = rest.slice(0, cut).trim();
    rest = rest.slice(cut).trim();
    if (rest && lines.length === maxLines - 1) {
      line = `${line.replace(/[.,，。\s]+$/u, '')}…`;
      rest = '';
    }
    if (line) {
      lines.push(line);
    }
  }
  return lines;
}

function cardCopy(activity) {
  const translations = activity?.name_translations ?? {};
  const english = textOf(translations.en);
  const chinese = textOf(translations['zh-HK'] || translations.zh);
  const name = textOf(activity?.name);
  const primary = (english || chinese || name || 'Siu Tin Dei').slice(0, 90);
  const secondary = chinese && chinese !== primary ? chinese.slice(0, 90) : '';
  const primaryLines = wrapTitle(primary, secondary ? 2 : 3);
  const secondaryLines = secondary ? wrapTitle(secondary, 1) : [];
  return { title: primary, lines: [...primaryLines, ...secondaryLines].slice(0, 3) };
}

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
    const copy = cardCopy(item.activity);
    return [{ id, title: copy.title, lines: copy.lines }];
  });
}

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function cardSvg(lines) {
  const font = pathToFileURL(FONT).href;
  const tspans = lines.map((line, index) => (
    `<tspan x="96" dy="${index === 0 ? 0 : 64}">${escapeXml(line)}</tspan>`
  )).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <style type="text/css">
      @font-face { font-family: CardText; src: url("${font}"); }
    </style>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#fffaec"/>
  <rect x="48" y="48" width="1104" height="534" rx="24" fill="none" stroke="#f5c51b" stroke-width="8"/>
  <text x="96" y="180" font-family="CardText" font-size="36" fill="#6b4e0e">Siu Tin Dei</text>
  <text x="96" y="300" font-family="CardText" font-size="48" fill="#1c1917">${tspans}</text>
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
    await sharp(Buffer.from(cardSvg(card.lines))).png().toFile(path.join(outDir, `${card.id}.png`));
  }
  console.log(`Wrote ${cards.length} share cards`);
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isDirectRun) {
  await main();
}
