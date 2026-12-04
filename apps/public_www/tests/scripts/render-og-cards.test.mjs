import { describe, expect, it } from 'vitest';

import { cardsToRender } from '../../scripts/render-og-cards.mjs';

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

    expect(cards).toEqual([{ id: 'no-photo', title: 'Stanley Library' }]);
  });
});
