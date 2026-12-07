import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { activityPathsFor } from '@/lib/activities/activity-paths';
import { catalogueListings, clearCatalogueCacheForTests } from '@/lib/activities/catalogue-snapshot';
import { guideBySlug, guideLinkHref, languagePathsFrom, listGuides } from '@/lib/guides';
import { SNAPSHOT_FIXTURE } from '../helpers/catalogue-fixture';

describe('guides', () => {
  it('reads the Stanley rainy-day guide in both languages', () => {
    const english = guideBySlug('en', 'rainy-day-stanley');
    const chinese = guideBySlug('zh-HK', 'rainy-day-stanley');

    expect(english?.title).toBe('A rainy day in Stanley');
    expect(english?.sections?.[0]?.links?.[0]?.href).toContain('/en/places/stanley/');
    const activityLinks = (english?.sections ?? []).flatMap((section) => section.links ?? []);
    expect(activityLinks.some((link) => /\/places\/stanley\/[^/]+/.test(link.href))).toBe(false);
    expect(chinese?.title).toContain('赤柱');
    expect(chinese?.intro.join(' ')).not.toContain('$');
    expect(listGuides('en').map((guide) => guide.slug)).toContain('rainy-day-stanley');
  });

  it('only links an activity page the catalogue exports', () => {
    vi.stubEnv('PUBLIC_WWW_CATALOGUE_SNAPSHOT_PATH', SNAPSHOT_FIXTURE);
    clearCatalogueCacheForTests();
    const exported = new Set(
      [...activityPathsFor(catalogueListings()).values()].map((path) => path.pathname),
    );
    const pattern = /\/(?:en|zh-HK)\/(?:classes|camps|places|nurseries|eat)\/[^/\s)]+\/[^/\s)]+/g;
    const root = join(process.cwd(), '../../content/guides');
    try {
      for (const locale of readdirSync(root)) {
        for (const file of readdirSync(join(root, locale))) {
          const markdown = readFileSync(join(root, locale, file), 'utf8');
          for (const match of markdown.matchAll(pattern)) {
            const pathname = new URL(match[0], 'https://siutindei.com').pathname.replace(/\/$/, '');
            expect(exported.has(pathname.replace(/^\/(?:en|zh-HK)/, ''))).toBe(true);
          }
        }
      }
    } finally {
      vi.unstubAllEnvs();
      clearCatalogueCacheForTests();
    }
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
