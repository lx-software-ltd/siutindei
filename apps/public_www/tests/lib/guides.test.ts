import { describe, expect, it } from 'vitest';

import { guideBySlug, guideLinkHref, languagePathsFrom, listGuides } from '@/lib/guides';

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

  it('keeps site links and drops anything else', () => {
    expect(guideLinkHref('/en/activity/abc/')).toBe('/en/activity/abc/');
    expect(guideLinkHref('https://siutindei.com/en/areas/')).toBe('https://siutindei.com/en/areas/');
    expect(guideLinkHref('https://evil.example/x')).toBeNull();
    expect(guideLinkHref('javascript:alert(1)')).toBeNull();
  });

  it('omits a language that has no guide', () => {
    const paths = languagePathsFrom(['zh-HK'], 'only-chinese');
    expect(paths).toEqual({
      'zh-HK': '/zh-HK/guides/only-chinese/',
      'x-default': '/zh-HK/guides/only-chinese/',
    });
    expect(paths).not.toHaveProperty('en');
  });
});
