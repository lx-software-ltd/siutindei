import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { activityPathsFor } from '@/lib/activities/activity-paths';
import {
  META_DESCRIPTION_MAX_LENGTH,
  activityBreadcrumbItems,
  activityMetaDescription,
  activityStructuredData,
  breadcrumbStructuredData,
  organiserActivityBreadcrumbs,
  serializeJsonLd,
} from '@/lib/activities/activity-page-data';
import { organiserPages } from '@/lib/activities/organiser-pages';
import {
  catalogueCategories,
  catalogueListings,
  clearCatalogueCacheForTests,
} from '@/lib/activities/catalogue-snapshot';
import type { ActivityListing } from '@/lib/activities/types';
import { SNAPSHOT_FIXTURE } from '../helpers/catalogue-fixture';
import { buildListing, buildPricing } from '../helpers/listing-fixture';

const copy = { homeLabel: 'Home', searchLabel: 'Activities' };

let listing: ActivityListing;

describe('activity page data', () => {
  beforeAll(() => {
    vi.stubEnv('NEXT_PUBLIC_SEARCH_AREA_SCOPE', '');
        vi.stubEnv('PUBLIC_WWW_CATALOGUE_SNAPSHOT_PATH', SNAPSHOT_FIXTURE);
    clearCatalogueCacheForTests();
    listing = catalogueListings()[0];
  });

  afterAll(() => {
    vi.unstubAllEnvs();
    clearCatalogueCacheForTests();
  });

  it('links the breadcrumb to the organiser, and to search when the page has no path', () => {
    const landingTypeIds = catalogueCategories().map((category) => category.typeId);
    const items = activityBreadcrumbItems('en', listing, copy, landingTypeIds);

    expect(items[0]).toEqual({ label: 'Home', href: '/en/' });
    expect(items[1].label).toBe(listing.organization.name);
    expect(items[1].href).toContain(`org=${listing.organization.id}`);

    const onPage = activityBreadcrumbItems(
      'en',
      listing,
      copy,
      landingTypeIds,
      '/harbour-club/stanley/saturday-sailing',
    );
    expect(onPage.map((item) => item.label)).toEqual([
      'Home',
      listing.organization.name,
      'Stanley',
    ]);
    expect(onPage[1].href).toBe('/en/harbour-club/');
    expect(onPage[2].href).toBe('/en/harbour-club/stanley/');
  });

  it('links a static activity to the canonical organiser page and skips a single area', () => {
    const sailing = buildListing({
      activity: { id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', name: 'Saturday sailing', kind: 'class' },
      organization: { id: 'org-harbour', name: 'Harbour Club' },
      location: { areaId: '8e20eb5e-f30a-5b98-b60c-6c9b4b4a81e3' },
    });
    const sunday = buildListing({
      activity: { id: 'bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', name: 'Sunday sailing', kind: 'class' },
      organization: { id: 'org-harbour', name: 'Harbour Club' },
      location: { areaId: '8e20eb5e-f30a-5b98-b60c-6c9b4b4a81e3' },
    });
    const paths = activityPathsFor([sailing, sunday]);
    const [page] = organiserPages([sailing, sunday], paths);
    const pathname = paths.get(sailing.activity.id)?.pathname ?? '';
    const items = organiserActivityBreadcrumbs(
      'en',
      sailing,
      copy,
      pathname,
      page,
      (activityId) => paths.get(activityId)?.pathname ?? pathname,
    );

    expect(items.map((item) => item.label)).toEqual(['Home', 'Harbour Club']);
    expect(items[1].href).toBe('/en/harbour-club/');

    const beach = buildListing({
      activity: { id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', name: 'Stanley Main Beach', kind: 'place' },
      organization: { id: 'org-beach', name: 'Stanley Main Beach' },
      location: { areaId: '8e20eb5e-f30a-5b98-b60c-6c9b4b4a81e3' },
    });
    const beachPaths = activityPathsFor([beach]);
    const [beachPage] = organiserPages([beach], beachPaths);
    const beachPath = beachPaths.get(beach.activity.id)?.pathname ?? '';
    const beachCrumbs = organiserActivityBreadcrumbs(
      'en',
      beach,
      copy,
      beachPath,
      beachPage,
      () => beachPath,
    );
    expect(beachCrumbs.map((item) => item.label)).toEqual(['Home']);
    const trail = breadcrumbStructuredData('https://example.com', beachCrumbs, {
      label: 'Stanley Main Beach',
      href: '/en/stanley-main-beach/stanley/',
    }) as { itemListElement: { name: string }[] };
    expect(trail.itemListElement.map((item) => item.name)).toEqual(['Home', 'Stanley Main Beach']);
  });

  it('keeps the organiser trail when the activity has no landing page', () => {
    const items = activityBreadcrumbItems('en', listing, copy, []);

    expect(items.map((item) => item.label)).toEqual(['Home', listing.organization.name]);
    expect(items[1].href).toContain('/en/search/');
  });

  it('writes a meta description from the listing facts within the length limit', () => {
    for (const locale of ['en', 'zh-HK'] as const) {
      const description = activityMetaDescription(locale, listing);
      expect(description.length).toBeGreaterThan(40);
      expect(description.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX_LENGTH);
    }
    expect(activityMetaDescription('en', listing)).toContain(listing.organization.name);
  });

  it('describes the activity as a Course with its provider, ages, and offer', () => {
    const data = activityStructuredData('en', listing, ['https://img.example/a.jpg'], 'https://example.com/en/activity/x/');

    expect(data).toMatchObject({
      '@type': 'Course',
      url: 'https://example.com/en/activity/x/',
      provider: { '@type': 'Organization', name: listing.organization.name },
      image: ['https://img.example/a.jpg'],
    });
    expect((data.hasCourseInstance as unknown[]).length).toBeGreaterThan(0);
    expect(data.offers).toMatchObject({ '@type': 'Offer', price: listing.pricing?.amount });
  });

  it('describes a price range as an aggregate offer', () => {
    const ranged = buildListing({
      pricing: buildPricing({ amount: 200, amountMax: 300 }),
    });
    const data = activityStructuredData('en', ranged, []);
    expect(data.offers).toEqual({
      '@type': 'AggregateOffer',
      lowPrice: 200,
      highPrice: 300,
      priceCurrency: 'HKD',
    });
  });

  it('numbers breadcrumb list items and makes them absolute', () => {
    const data = breadcrumbStructuredData(
      'https://example.com',
      [{ label: 'Home', href: '/en/' }],
      { label: 'Activities', href: '/en/activities/' },
    );

    expect(data.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://example.com/en/' },
      { '@type': 'ListItem', position: 2, name: 'Activities', item: 'https://example.com/en/activities/' },
    ]);
  });

  it('escapes < so JSON-LD cannot close its script element', () => {
    expect(serializeJsonLd({ name: '</script><b>' })).toBe('{"name":"\\u003c/script>\\u003cb>"}');
  });
});
