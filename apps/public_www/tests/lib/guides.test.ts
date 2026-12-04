import { describe, expect, it } from 'vitest';

import { guideBySlug, listGuides } from '@/lib/guides';

describe('guides', () => {
  it('reads the Stanley rainy-day guide in both languages', () => {
    const english = guideBySlug('en', 'rainy-day-stanley');
    const chinese = guideBySlug('zh-HK', 'rainy-day-stanley');

    expect(english?.title).toBe('A rainy day in Stanley');
    expect(english?.sections?.[0]?.links?.[0]?.href).toContain(
      '/en/activity/4fcd1d6e-839a-4f6f-a2b4-129578d3671c/',
    );
    expect(chinese?.title).toContain('赤柱');
    expect(chinese?.intro.join(' ')).not.toContain('$');
    expect(listGuides('en').map((guide) => guide.slug)).toContain('rainy-day-stanley');
  });
});
