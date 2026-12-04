import { describe, expect, it } from 'vitest';
import sharp from 'sharp';

import { cardSvg, cardsToRender, wrapTitle } from '../../scripts/render-og-cards.mjs';

describe('share cards', () => {
  it('skips a listing that already has a photo and keeps one that does not', () => {
    const cards = cardsToRender([
      {
        activity: { id: 'with-photo', name: 'Beach' },
        organization: { media_urls: ['https://example.com/a.jpg'], logo_media_url: null },
      },
      {
        activity: { id: 'no-photo', name: 'Library', name_translations: { en: 'Stanley Library' } },
        organization: { media_urls: ['https://example.com/logo.png'], logo_media_url: 'https://example.com/logo.png' },
      },
      { activity: { id: '../nope', name: 'Bad' }, organization: { media_urls: [] } },
    ]);

    expect(cards).toEqual([{ id: 'no-photo', title: 'Stanley Library', lines: ['Stanley Library'] }]);
  });

  it('wraps a long title and keeps a Chinese name', () => {
    const lines = wrapTitle('A '.repeat(40).trim());
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.length).toBeLessThanOrEqual(3);
    const cards = cardsToRender([
      {
        activity: { id: 'zh-only', name: '圖書館', name_translations: { 'zh-HK': '赤柱圖書館' } },
        organization: { media_urls: [] },
      },
    ]);
    expect(cards[0].lines).toEqual(['赤柱圖書館']);
  });

  it('draws Chinese glyphs instead of empty boxes', async () => {
    async function darkTitlePixels(lines) {
      const { data, info } = await sharp(Buffer.from(cardSvg(lines))).raw().toBuffer({ resolveWithObject: true });
      let dark = 0;
      for (let y = 260; y < 340; y += 1) {
        for (let x = 96; x < 420; x += 1) {
          const index = (y * info.width + x) * info.channels;
          if (data[index] < 80) {
            dark += 1;
          }
        }
      }
      return dark;
    }

    const written = await darkTitlePixels(['赤柱圖書館']);
    const empty = await darkTitlePixels(['']);
    expect(written).toBeGreaterThan(empty + 30);
  });
});
