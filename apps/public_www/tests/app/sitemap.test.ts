import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import sitemap from '@/app/sitemap';
import { categoryLandingPath } from '@/lib/activities/activity-href';
import { areaPagesFrom } from '@/lib/activities/area-pages';
import {
  catalogueCategories,
  catalogueListings,
  clearCatalogueCacheForTests,
} from '@/lib/activities/catalogue-snapshot';
import { activityIsIndexable } from '@/lib/activities/organiser-pages';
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
        const category = catalogueCategories()[0];
    const entries = sitemap();
    const classes = entries.find((entry) => entry.url === 'https://example.com/en/classes/');

    expect(classes?.alternates?.languages).toEqual({
      en: 'https://example.com/en/classes/',
      'zh-HK': 'https://example.com/zh-HK/classes/',
      'x-default': 'https://example.com/en/classes/',
    });
    expect(urls()).toContain('https://example.com/zh-HK/activities/');
    expect(urls()).toContain(
      `https://example.com${categoryLandingPath('en', category.typeId)}`,
    );
    const listings = catalogueListings();
    const areaPages = areaPagesFrom(listings).reduce(
      (sum, area) => sum + 1 + area.categories.length,
      0,
    );
    const activities = listings.filter(activityIsIndexable).length;
    expect(entries).toHaveLength(
      2 * (7 + catalogueCategories().length + areaPages + activities) + 2 + 1,
    );
    expect(urls().some((url) => url.includes('/kennedy-town/'))).toBe(true);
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
