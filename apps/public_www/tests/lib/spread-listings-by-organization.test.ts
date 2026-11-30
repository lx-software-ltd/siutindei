import { describe, expect, it } from 'vitest';

import {
  POPULAR_CAROUSEL_LIMIT,
  POPULAR_ORGANIZATION_WINDOW,
  spreadListingsByOrganization,
} from '@/lib/activities/listing-utils';
import type { ActivityListing } from '@/lib/activities/types';

function listing(activityId: string, organizationId: string): ActivityListing {
  return {
    activity: {
      id: activityId,
      name: activityId,
      description: null,
      nameTranslations: {},
      descriptionTranslations: {},
      ageMin: null,
      ageMax: null,
      categoryId: null,
      kind: 'class',
      facts: {},
      categoryRootId: null,
      categoryName: null,
      categoryNameTranslations: {},
    },
    organization: {
      id: organizationId,
      name: organizationId,
      description: null,
      nameTranslations: {},
      mediaUrls: [],
      logoMediaUrl: null,
    },
    location: {
      id: `loc-${activityId}`,
      areaId: 'area-1',
      regionAreaId: 'area-1',
      address: null,
      lat: null,
      lng: null,
    },
    pricing: null,
    schedule: null,
  };
}

function organizationIds(listings: readonly ActivityListing[]): string[] {
  return listings.map((item) => item.organization.id);
}

function windowsAreDistinct(ids: readonly string[], windowSize: number): boolean {
  if (ids.length < windowSize) {
    return new Set(ids).size === ids.length;
  }
  for (let index = 0; index <= ids.length - windowSize; index += 1) {
    const window = ids.slice(index, index + windowSize);
    if (new Set(window).size !== windowSize) {
      return false;
    }
  }
  return true;
}

describe('spreadListingsByOrganization', () => {
  it('separates a run of one organisation with the next organisations', () => {
    const listings = [
      listing('a1', 'org-a'),
      listing('a2', 'org-a'),
      listing('a3', 'org-a'),
      listing('a4', 'org-a'),
      listing('b1', 'org-b'),
      listing('c1', 'org-c'),
      listing('d1', 'org-d'),
    ];

    expect(organizationIds(spreadListingsByOrganization(listings))).toEqual([
      'org-a',
      'org-b',
      'org-c',
      'org-d',
      'org-a',
    ]);
  });

  it('keeps every window of four tiles on different organisations', () => {
    const listings = ['org-a', 'org-b', 'org-c', 'org-d'].flatMap((organizationId) =>
      [1, 2, 3].map((copy) => listing(`${organizationId}-${copy}`, organizationId)),
    );

    const spread = spreadListingsByOrganization(listings);
    const ids = organizationIds(spread);

    expect(spread).toHaveLength(POPULAR_CAROUSEL_LIMIT);
    expect(windowsAreDistinct(ids, POPULAR_ORGANIZATION_WINDOW)).toBe(true);
    expect(ids.slice(0, 4)).toEqual(['org-a', 'org-b', 'org-c', 'org-d']);
    expect(spread.map((item) => item.activity.id)).toEqual([
      'org-a-1',
      'org-b-1',
      'org-c-1',
      'org-d-1',
      'org-a-2',
      'org-b-2',
      'org-c-2',
      'org-d-2',
      'org-a-3',
      'org-b-3',
      'org-c-3',
      'org-d-3',
    ]);
  });

  it('uses an organisation past the old first twelve to break a run', () => {
    const listings = [
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((copy) =>
        listing(`a${copy}`, 'org-a'),
      ),
      listing('b1', 'org-b'),
      listing('c1', 'org-c'),
      listing('d1', 'org-d'),
    ];

    expect(spreadListingsByOrganization(listings).map((item) => item.activity.id)).toEqual([
      'a1',
      'b1',
      'c1',
      'd1',
      'a2',
    ]);
  });

  it('stops after one tile when the page is a single organisation', () => {
    const listings = [1, 2, 3, 4, 5, 6].map((copy) => listing(`a${copy}`, 'org-a'));

    expect(spreadListingsByOrganization(listings).map((item) => item.activity.id)).toEqual([
      'a1',
    ]);
  });

  it('stops after one tile per organisation when fewer than four exist', () => {
    const listings = ['org-a', 'org-b'].flatMap((organizationId) =>
      [1, 2, 3].map((copy) => listing(`${organizationId}-${copy}`, organizationId)),
    );

    expect(organizationIds(spreadListingsByOrganization(listings))).toEqual([
      'org-a',
      'org-b',
    ]);
  });

  it('keeps an earlier listing of an organisation ahead of a later one', () => {
    const listings = [
      listing('a-early', 'org-a'),
      listing('b1', 'org-b'),
      listing('c1', 'org-c'),
      listing('d1', 'org-d'),
      listing('a-late', 'org-a'),
    ];

    const ids = spreadListingsByOrganization(listings).map((item) => item.activity.id);

    expect(ids.indexOf('a-early')).toBeLessThan(ids.indexOf('a-late'));
    expect(ids[0]).toBe('a-early');
  });

  it('returns an empty list for no listings or a zero limit', () => {
    expect(spreadListingsByOrganization([])).toEqual([]);
    expect(spreadListingsByOrganization([listing('a1', 'org-a')], 0)).toEqual([]);
  });
});
