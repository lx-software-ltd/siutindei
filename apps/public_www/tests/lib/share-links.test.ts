import { describe, expect, it } from 'vitest';

import {
  CLAIM_EMAIL,
  claimMailto,
  correctionMailto,
  taggedShareUrl,
  whatsappShareHref,
} from '@/lib/share-links';

describe('share links', () => {
  it('tags a page address for a WhatsApp forward', () => {
    expect(taggedShareUrl('https://siutindei.com/en/activity/abc/')).toBe(
      'https://siutindei.com/en/activity/abc/?utm_source=whatsapp&utm_medium=share',
    );
  });

  it('puts the title and the tagged address in the WhatsApp text', () => {
    const href = whatsappShareHref('Stanley library', 'https://siutindei.com/en/activity/abc/');
    const text = new URL(href).searchParams.get('text') ?? '';

    expect(href.startsWith('https://wa.me/?text=')).toBe(true);
    expect(text).toContain('Stanley library');
    expect(text).toContain('utm_source=whatsapp');
    expect(text).toContain('utm_medium=share');
  });

  it('names the listing in the correction and claim subjects', () => {
    const correction = correctionMailto('hello@siutindei.com', 'Stanley Public Library', 'id-1');
    const claim = claimMailto('Slime it', 'Slime it', 'id-2');

    expect(correction.startsWith('mailto:hello@siutindei.com?')).toBe(true);
    expect(decodeURIComponent(correction)).toContain('Correction: Stanley Public Library');
    expect(decodeURIComponent(correction)).toContain('Id: id-1');
    expect(claim.startsWith(`mailto:${CLAIM_EMAIL}?`)).toBe(true);
    expect(decodeURIComponent(claim)).toContain('I run Slime it');
  });
});
