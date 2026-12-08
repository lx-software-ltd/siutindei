import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { isKindPageSlug } from '@/lib/activities/activity-paths';
import {
  activityPathFor,
  catalogueListingByPath,
  catalogueListings,
  catalogueSegmentSlugs,
  clearCatalogueCacheForTests,
} from '@/lib/activities/catalogue-snapshot';
import { SNAPSHOT_FIXTURE } from '../helpers/catalogue-fixture';

describe('shared segment routes', () => {
  beforeAll(() => {
    vi.stubEnv('NEXT_PUBLIC_SEARCH_AREA_SCOPE', '');
    vi.stubEnv('PUBLIC_WWW_CATALOGUE_SNAPSHOT_PATH', SNAPSHOT_FIXTURE);
    clearCatalogueCacheForTests();
  });

  afterAll(() => {
    vi.unstubAllEnvs();
    clearCatalogueCacheForTests();
  });

  it('serves a kind and an organiser from the same first segment', () => {
    const slugs = catalogueSegmentSlugs();
    const listing = catalogueListings()[0];
    const path = activityPathFor(listing.activity.id);

    expect(slugs[0]).toBe('classes');
    expect(isKindPageSlug('classes')).toBe(true);
    expect(path).not.toBeNull();
    expect(isKindPageSlug(path?.orgSlug ?? '')).toBe(false);
    expect(slugs).toContain(path?.orgSlug);
    expect(catalogueListingByPath(path?.orgSlug ?? '', path?.areaSlug ?? '', path?.activitySlug)).toBeTruthy();
    expect(catalogueListingByPath('classes', path?.areaSlug ?? '', path?.activitySlug ?? '')).toBeNull();
  });
});
