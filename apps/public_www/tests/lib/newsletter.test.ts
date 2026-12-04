import { describe, expect, it } from 'vitest';

import { newsletterSubscribeBody } from '@/lib/newsletter';

describe('newsletter subscribe body', () => {
  it('sends the list, email and language the board route reads', () => {
    expect(JSON.parse(newsletterSubscribeBody({
      list: 'parents',
      email: ' parent@example.com ',
      lang: 'zh-HK',
    }))).toEqual({
      list: 'parents',
      email: 'parent@example.com',
      lang: 'zh-HK',
    });
  });

  it('adds a neighbourhood only when the parent picked one', () => {
    const withArea = JSON.parse(newsletterSubscribeBody({
      list: 'parents',
      email: 'parent@example.com',
      lang: 'en',
      neighbourhood: 'southern-stanley',
    }));
    const without = JSON.parse(newsletterSubscribeBody({
      list: 'parents',
      email: 'parent@example.com',
      lang: 'en',
      neighbourhood: '  ',
    }));

    expect(withArea.neighbourhood).toBe('southern-stanley');
    expect(without.neighbourhood).toBeUndefined();
  });
});
