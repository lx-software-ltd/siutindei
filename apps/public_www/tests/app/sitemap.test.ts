import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import sitemap from '@/app/sitemap';
import { categoryLandingPath, staticActivityPath } from '@/lib/activities/activity-href';
import { areaPagesFrom } from '@/lib/activities/area-pages';
import {
  activityPathFor,
  catalogueCategories,
  catalogueListings,
  clearCatalogueCacheForTests,
} from '@/lib/activities/catalogue-snapshot';
import { SNAPSHOT_FIXTURE } from '../helpers/catalogue-fixture';

function urls(): string[] {
  return sitemap().map((entry) => entry.url);
}

describe('sitemap', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ORIGIN', 'https://example.com');
    vi.stubEnv('NEXT_PUBLIC_SEARCH_AREA_SCOPE', '');
    vi.stubEnv('PUBLIC_WWW_CATALOGUE_SNAPSHOT_PATH', '');
    vi.stubEnv('NEXT_PUBLIC_STAGING_SEARCH_DATA_ENABLED', 'false');
    clearCatalogueCacheForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    clearCatalogueCacheForTests();
  });

  it('lists the brand pages without the search shell when there is no catalogue', () => {
    vi.stubEnv('NEXT_PUBLIC_STAGING_SEARCH_DATA_ENABLED', 'false');

    expect(urls()).toEqual([
      'https://example.com/en/',
      'https://example.com/zh-HK/',
      'https://example.com/en/about/',
      'https://example.com/zh-HK/about/',
      'https://example.com/en/privacy/',
      'https://example.com/zh-HK/privacy/',
      'https://example.com/en/terms/',
      'https://example.com/zh-HK/terms/',
      'https://example.com/en/guides/',
      'https://example.com/zh-HK/guides/',
      'https://example.com/en/organisers/',
      'https://example.com/zh-HK/organisers/',
      'https://example.com/en/guides/rainy-day-stanley/',
      'https://example.com/zh-HK/guides/rainy-day-stanley/',
      'https://example.com/bot/',
    ]);
  });

  it('adds the hub, landing, and activity pages with hreflang alternates', () => {
    vi.stubEnv('PUBLIC_WWW_CATALOGUE_SNAPSHOT_PATH', SNAPSHOT_FIXTURE);
        const listing = catalogueListings()[0];
    const category = catalogueCategories()[0];
    const entries = sitemap();

    const pathname = activityPathFor(listing.activity.id)?.pathname ?? '';
    const activity = entries.find(
      (entry) => entry.url === `https://example.com${staticActivityPath('en', pathname)}`,
    );
    expect(activity?.alternates?.languages).toEqual({
      en: `https://example.com${staticActivityPath('en', pathname)}`,
      'zh-HK': `https://example.com${staticActivityPath('zh-HK', pathname)}`,
      'x-default': `https://example.com${staticActivityPath('en', pathname)}`,
    });
    expect(urls()).toContain('https://example.com/zh-HK/activities/');
    expect(urls()).toContain(
      `https://example.com${categoryLandingPath('en', category.typeId)}`,
    );
    const areaPages = areaPagesFrom(catalogueListings()).reduce(
      (sum, area) => sum + 1 + area.categories.length,
      0,
    );
    expect(entries).toHaveLength(
      2 * (7 + catalogueCategories().length + catalogueListings().length + areaPages) + 2 + 1,
    );
    expect(urls().some((url) => url.includes('/search'))).toBe(false);
  });

  it('dates the legal pages from their last update', () => {
    vi.stubEnv('NEXT_PUBLIC_STAGING_SEARCH_DATA_ENABLED', 'false');
    const privacy = sitemap().find((entry) => entry.url === 'https://example.com/en/privacy/');
    const about = sitemap().find((entry) => entry.url === 'https://example.com/en/about/');

    expect(privacy?.lastModified).toBeInstanceOf(Date);
    expect(about?.lastModified).toBeUndefined();
  });
});
