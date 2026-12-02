import { describe, expect, it } from 'vitest';

import { extendVenueGroups, groupListingsByVenue } from '@/lib/activities/group-by-venue';
import type { ActivityListing, ActivityListingVariant } from '@/lib/activities/types';

import { buildListing, buildLocation, buildPricing } from '../helpers/listing-fixture';

function at(
  listing: ActivityListing,
  venues: readonly ActivityListingVariant[],
): ActivityListing {
  const first = venues[0];
  return {
    ...listing,
    location: first.location,
    pricing: first.pricing,
    schedule: first.schedule,
    variants: venues,
  };
}

describe('groupListingsByVenue', () => {
  it('groups activities that share a location in one organisation', () => {
    const location = buildLocation({ id: 'studio' });
    const groups = groupListingsByVenue([
      buildListing({
        activity: { id: 'art', name: 'Art' },
        organization: { id: 'org' },
        location,
        pricing: buildPricing({ amount: 100 }),
      }),
      buildListing({
        activity: { id: 'music', name: 'Music' },
        organization: { id: 'org' },
        location,
        pricing: buildPricing({ amount: 80 }),
      }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]?.listings.map((listing) => listing.activity.id)).toEqual(['art', 'music']);
    expect(groups[0]?.listings.map((listing) => listing.pricing?.amount)).toEqual([100, 80]);
  });

  it('keeps separate locations of one organisation apart, in first-seen order', () => {
    const wanChai = buildLocation({ id: 'wan-chai' });
    const causeway = buildLocation({ id: 'causeway' });
    const groups = groupListingsByVenue([
      buildListing({
        activity: { id: 'art', name: 'Art' },
        organization: { id: 'org' },
        location: causeway,
      }),
      buildListing({
        activity: { id: 'music', name: 'Music' },
        organization: { id: 'org' },
        location: wanChai,
      }),
    ]);

    expect(groups.map((group) => group.key)).toEqual(['org|causeway', 'org|wan-chai']);
    expect(groups.map((group) => group.listings.map((listing) => listing.activity.name))).toEqual([
      ['Art'],
      ['Music'],
    ]);
  });

  it('does not group different organisations that share a location id', () => {
    const location = buildLocation({ id: 'shared-address' });
    const groups = groupListingsByVenue([
      buildListing({
        activity: { id: 'art' },
        organization: { id: 'org-a', name: 'Alpha' },
        location,
      }),
      buildListing({
        activity: { id: 'music' },
        organization: { id: 'org-b', name: 'Beta' },
        location,
      }),
    ]);

    expect(groups.map((group) => group.listings[0]?.organization.name)).toEqual(['Alpha', 'Beta']);
  });

  it('puts an activity in each location where that organisation offers it', () => {
    const wanChai = buildLocation({ id: 'wan-chai' });
    const causeway = buildLocation({ id: 'causeway' });
    const schedule = buildListing().schedule;
    const art = at(
      buildListing({
        activity: { id: 'art', name: 'Art' },
        organization: { id: 'org' },
      }),
      [
        { location: wanChai, pricing: buildPricing({ amount: 100 }), schedule },
        { location: causeway, pricing: buildPricing({ amount: 250 }), schedule },
      ],
    );
    const music = buildListing({
      activity: { id: 'music', name: 'Music' },
      organization: { id: 'org' },
      location: wanChai,
      pricing: buildPricing({ amount: 80 }),
    });

    const groups = groupListingsByVenue([art, music]);

    expect(groups.map((group) => group.key)).toEqual(['org|wan-chai', 'org|causeway']);
    expect(groups[0]?.listings.map((listing) => [listing.activity.name, listing.pricing?.amount])).toEqual([
      ['Art', 100],
      ['Music', 80],
    ]);
    expect(groups[1]?.listings.map((listing) => [listing.activity.name, listing.pricing?.amount])).toEqual([
      ['Art', 250],
    ]);
    expect(groups[1]?.listings[0]?.location.id).toBe('causeway');
  });
});

describe('extendVenueGroups', () => {
  it('keeps the first card and adds a later activity at the end', () => {
    const location = buildLocation({ id: 'studio' });
    const art = buildListing({
      activity: { id: 'art', name: 'Art' },
      organization: { id: 'org' },
      location,
      pricing: buildPricing({ amount: 100 }),
    });
    const music = buildListing({
      activity: { id: 'music', name: 'Music' },
      organization: { id: 'org' },
      location,
      pricing: buildPricing({ amount: 80 }),
    });
    const first = groupListingsByVenue([art]);
    const next = extendVenueGroups(first, [art, music]);

    expect(next).toHaveLength(2);
    expect(next[0]?.listings.map((listing) => listing.activity.id)).toEqual(['art']);
    expect(next[1]?.listings.map((listing) => listing.activity.id)).toEqual(['music']);
    expect(extendVenueGroups(next, [art, music])).toHaveLength(2);
  });
});
